import { el, getItemIcon } from './assets.mjs';
import { canMega, hasKeystone, viewMega } from '../engine/mega.mjs';
import { estimateMoveDamage, isBattleItem, pickBlockReason, resolveMoveType, usableMoves } from '../engine/battle.mjs';
import { costTag } from '../engine/points.mjs';
import { professorKo, regionOf } from '../engine/region.mjs';
import { safariPlace } from '../engine/safari.mjs';
import { withJosa } from '../engine/story.mjs';
import { deptStoreKo } from './menu_kit.mjs';
import { buildBattleBag, discIcon } from './pt_bag.mjs';
import { renderPartyPicker } from './pt_party.mjs';
import { renderAskControls } from './pt_intro.mjs';
import { ptButton, ptCategory, ptHead, ptSwitch, ptType } from './pt_kit.mjs';
import { hubButton, hubGroup, hubRow, resetHub, withTip } from './hub.mjs';

let localBagTab = 'balls';

function getSpeciesMap(db) {
  if (!db?.pokedex) return {};
  return db.pokedex.species || db.pokedex;
}

function lookupSpecies(db, mon) {
  if (!mon) return null;
  if (mon.sprites && mon.nameKo) return mon;
  const key = mon.speciesKey ?? mon.key ?? mon.dexId;
  const map = getSpeciesMap(db);
  return map[String(key)] || map[key] || mon.species || null;
}

function lookupMove(db, entry) {
  if (!entry) return null;
  if (typeof entry === 'string') {
    const def = db?.moves?.[entry];
    return def ? { ...def, slug: entry, pp: def.pp ?? 1, maxPp: def.pp ?? 1 } : null;
  }
  const slug = entry.slug || entry.id || entry.name;
  const def = slug ? db?.moves?.[slug] : null;
  const maxPp = entry.maxPp ?? def?.pp ?? entry.pp ?? 1;
  const pp = entry.pp ?? maxPp;
  return {
    ...(def || {}),
    ...entry,
    slug,
    pp,
    maxPp,
  };
}

function calcEffectiveness(db, moveType, enemyTypes) {
  if (!moveType || !Array.isArray(enemyTypes) || !enemyTypes.length) return 1;
  const row = db?.rules?.typeChart?.[moveType];
  if (!row) return 1;
  let mult = 1;
  for (const t of enemyTypes) {
    const f = row[t];
    if (typeof f === 'number') mult *= f;
  }
  return mult;
}

/** Micro badge for a damaging move vs the current target: full word + a short form for narrow panes. */
function effectivenessBadge(mult) {
  if (!Number.isFinite(mult) || mult === 1) return null;
  if (mult === 0) return { text: '효과 없음', short: '0×', cls: 'pk-eff-immune', label: '효과 없음 (0배)' };
  if (mult >= 2) {
    const n = mult >= 4 ? 4 : 2;
    return { text: '효과 굉장', short: `${n}×`, cls: 'pk-eff-super', label: `효과가 굉장함 (${n}배)` };
  }
  if (mult > 0 && mult < 1) {
    const quarter = mult <= 0.25;
    return {
      text: '효과 별로',
      short: quarter ? '¼' : '½',
      cls: 'pk-eff-resist',
      label: `효과가 별로 (${quarter ? '0.25' : '0.5'}배)`,
    };
  }
  return null;
}

function resolveBattle(ctx) {
  return ctx.battle || null;
}

function resolveIsWild(ctx) {
  if (typeof ctx.isWild === 'boolean') return ctx.isWild;
  const b = resolveBattle(ctx);
  if (!b) return true;
  if (typeof b.isWild === 'boolean') return b.isWild;
  if (b.kind) return b.kind === 'wild';
  return !b.trainer && !b.enemyTrainer;
}

function resolvePlayerMon(ctx) {
  if (ctx.playerMon) return ctx.playerMon;
  const b = resolveBattle(ctx);
  if (!b) return null;
  if (b.playerMon) return b.playerMon;
  if (b.playerActive) return b.playerActive;
  if (Array.isArray(b.playerParty)) {
    return b.playerParty[b.playerIndex ?? b.activeIndex ?? 0] || b.playerParty[0] || null;
  }
  return null;
}

function resolveEnemyTypes(ctx) {
  if (Array.isArray(ctx.enemyTypes) && ctx.enemyTypes.length) return ctx.enemyTypes;
  const b = resolveBattle(ctx);
  const eMon = ctx.enemyMon || b?.enemyMon || b?.enemyActive || b?.enemyParty?.[b?.enemyIndex ?? 0];
  if (Array.isArray(eMon?.types) && eMon.types.length) return eMon.types;
  const sp = lookupSpecies(ctx.db, eMon);
  return sp?.types || [];
}

function resolveParty(ctx) {
  if (Array.isArray(ctx.party)) return ctx.party;
  const b = resolveBattle(ctx);
  if (Array.isArray(b?.playerParty)) return b.playerParty;
  return [];
}

function resolveActiveIndex(ctx) {
  if (typeof ctx.activeIndex === 'number') return ctx.activeIndex;
  const b = resolveBattle(ctx);
  if (typeof b?.playerIndex === 'number') return b.playerIndex;
  if (typeof b?.activeIndex === 'number') return b.activeIndex;
  return 0;
}

function normalizeBagItems(ctx) {
  const bag = ctx.bag || ctx.items || {};
  const itemDefs = ctx.db?.items || {};
  const entries = [];

  if (Array.isArray(bag)) {
    for (const row of bag) {
      const slug = row.slug || row.id;
      const count = Number(row.count ?? row.qty ?? 0);
      if (!slug || count <= 0) continue;
      const def = itemDefs[slug] || row;
      entries.push({ ...def, slug, count });
    }
  } else if (typeof bag === 'object') {
    for (const [slug, rawQty] of Object.entries(bag)) {
      const count = Number(rawQty);
      if (!slug || !Number.isFinite(count) || count <= 0) continue;
      const def = itemDefs[slug];
      if (!def) continue;
      entries.push({ ...def, slug, count });
    }
  }
  return entries;
}

function buildLowPointsBanner(ctx, isWild) {
  return el('div', { class: 'pk-low-points-banner pk-pt', role: 'status' }, [
    el('p', { class: 'pk-low-points-text' }, [ctx.lowPointsMsg]),
    el('div', { class: 'pk-low-points-actions' }, [
      ptButton('상태 확인', { onClick: () => ctx.onOpenMenu?.('party') }),
      ptButton('카드 학습', { tone: 'main', onClick: () => ctx.onOpenMenu?.('study') }),
      isWild ? ptButton('도망', { disabled: Boolean(ctx.busy), onClick: () => ctx.onBattleAction?.({ type: 'run' }) }) : null,
    ]),
  ]);
}

/** Dev mode strip (admin only): step back, instant battle win, wild-encounter block toggle. */
function renderDevRow(ctx, { skip = false } = {}) {
  if (!ctx.devMode) return null;
  const btns = [];
  if (ctx.onDevBack) {
    btns.push(el('button', {
      type: 'button',
      class: 'pk-btn pk-btn-dev',
      disabled: Boolean(ctx.busy) || !ctx.devCanGoBack,
      dataset: { pkDev: 'back' },
      title: '직전 진행 상태로 되돌리기',
      onClick: () => ctx.onDevBack(),
    }, ['직전으로 되돌리기']));
  }
  if (skip && ctx.onDevSkipBattle) {
    btns.push(el('button', {
      type: 'button',
      class: 'pk-btn pk-btn-dev',
      disabled: Boolean(ctx.busy),
      dataset: { pkDev: 'skip-battle' },
      onClick: () => ctx.onDevSkipBattle(),
    }, ['배틀 건너뛰기']));
  }
  if (!btns.length) return null;
  return el('div', { class: 'pk-dev-row' }, btns);
}

/** Pokémon Center entry — only where a center exists (towns, cities, Pokémon League). */
function centerButton(ctx, extraClass = '') {
  if (!ctx.canCenter) return null;
  return el('button', {
    type: 'button',
    class: `pk-btn ${extraClass}`.trim(),
    disabled: Boolean(ctx.busy),
    dataset: { pkAction: 'center' },
    onClick: () => ctx.onCenter?.(),
  }, ['포켓몬센터']);
}

/** Story lines: a tap on the talk window or on the plate below it goes on. */
function renderDialogueControls(ctx) {
  // Road story lines keep the road's open gates below (back to the last town / road).
  const gates = Array.isArray(ctx.gates) && ctx.gates.length ? renderGateSection(ctx) : null;
  return el('div', { class: `pk-ctrl-panel pk-ctrl-dialogue${gates || ctx.onLeaveGym ? ' pk-ctrl-dialogue-gates' : ''}` }, [
    nextPlate(ctx.onAdvance), gates, gymExit(ctx), renderDevRow(ctx),
  ]);
}

/** The one button under a line: it does what a tap on the talk window does. */
export function nextPlate(onClick) {
  return el('button', {
    type: 'button', class: 'pk-next-plate', dataset: { pkAction: 'advance' }, onClick: () => onClick?.(),
  }, [el('strong', {}, ['다음']), el('span', { class: 'pk-next-mark', 'aria-hidden': 'true' })]);
}

/** A moment the player must act on: start a boss battle / move on to the next area. */
function gymExit(ctx) {
  return ctx.onLeaveGym ? el('button', {
    type: 'button', class: 'pk-btn', dataset: { pkAction: 'leave-gym' },
    disabled: Boolean(ctx.busy), onClick: ctx.onLeaveGym,
  }, ['체육관 나가기']) : null;
}

function renderStoryControls(ctx) {
  return el('div', { class: 'pk-ctrl-panel pk-ctrl-story' }, [
    el('button', {
      type: 'button',
      class: `pk-btn pk-btn-primary pk-btn-lg${ctx.nextSub ? ' pk-cta-stack' : ''}`,
      disabled: Boolean(ctx.busy),
      dataset: { pkAction: 'next', pkOpens: ctx.nextOpens || null },
      onClick: () => ctx.onNext?.(),
    }, ctx.nextSub
      ? [el('strong', {}, [ctx.nextLabel || '다음 ▶']), el('small', {}, [ctx.nextSub])]
      : [ctx.nextLabel || '다음 ▶']),
    hubRow([
      ctx.canSearch ? searchButton(ctx) : moreTrainersButton(ctx),
      ctx.onLeaveGym ? gymExit(ctx) : centerButton(ctx),
    ]),
    renderGateSection(ctx),
    renderDevRow(ctx, { skip: Boolean(ctx.devCanSkipBattle) }),
  ]);
}

function renderChoiceControls(ctx) {
  const choices = Array.isArray(ctx.choices) ? ctx.choices : [];
  return el('div', { class: 'pk-ctrl-panel pk-ctrl-choices' }, choices.map((choice, idx) => {
    const label = typeof choice === 'string'
      ? choice
      : (choice?.label ?? choice?.text ?? choice?.labelKo ?? `선택 ${idx + 1}`);
    return el('button', {
      type: 'button',
      class: 'pk-btn pk-btn-choice',
      disabled: Boolean(ctx.busy),
      onClick: () => ctx.onChoice?.(idx),
    }, [String(label)]);
  }).concat(renderDevRow(ctx) || []));
}

function renderStarterControls(ctx) {
  return el('div', { class: 'pk-ctrl-panel pk-ctrl-starter' }, [
    el('p', { class: 'pk-ctrl-hint' }, [`${regionOf(ctx.db).nameKo}에서 함께할 첫 파트너 포켓몬을 골라 보세요.`]),
    el('button', {
      type: 'button',
      class: 'pk-btn pk-btn-primary pk-btn-lg',
      disabled: Boolean(ctx.busy),
      onClick: () => ctx.onOpenStarter?.(),
    }, ['파트너 선택하기']),
    renderDevRow(ctx),
  ]);
}

const FACILITY_META = {
  mom: { label: '내 집에서 쉬기', sub: '무료 회복' },
  center: { label: '포켓몬센터', sub: '회복 · 상점' },
  lab: { label: '연구소', sub: '도감 평가' },
  fossil: { label: '화석 복원소', sub: '화석 되살리기' },
  flower: { label: '플라워숍', sub: '열매' },
  herb: { label: '한방약 상점', sub: '한방약' },
  daycare: { label: '포켓몬 키우미집', sub: '맡기기' },
  daycare_solo: { label: '포켓몬 키우미집', sub: '한 마리 맡기기' },
  dept_store: { label: '백화점', sub: '쇼핑' },
  game_corner: { label: '게임코너', sub: '찌리리공 뒤집기' },
  massage: { label: '마사지', sub: '친밀도' },
  amity_square: { label: '상호교류광장', sub: '포켓몬과 산책' },
  bebe: { label: '비비의 집', sub: '이야기하기' },
  poffin_house: { label: '포핀하우스', sub: '포핀 굽기' },
  porygon_house: { label: '연구원의 집', sub: '이야기하기' },
  rotom_room: { label: '로토무의 방', sub: '폼 체인지' },
  shop: { label: '프렌들리숍', sub: '상점' },
  safari: { label: '사파리', sub: '사파리 게임' },
  honey_shop: { label: '꿀 가게', sub: '달콤한꿀' },
  underground_man: { label: '지하 아저씨의 집', sub: '지하통로' },
  frontier: { label: '배틀프런티어', sub: '배틀타워 등 5대 시설 도전', feature: true },
  battleground: { label: '승부처', sub: '톱 트레이너 카페' },
  survival_tutor: { label: '기술가르침 집', sub: '고급 기술' },
  meister: { label: '마이스터의 집', sub: '도감 이야기' },
  ultimate_tutor: { label: '궁극기 전수자의 집', sub: '궁극 기술' },
  villa: { label: '별장', sub: '가구 · 손님' },
  ribbon_syndicate: { label: '리본신디케이트', sub: '리본 · 스파' },
  resort_pond: { label: '연못 낚시', sub: '낚시' },
};

/** Has this facility a button of its own here? The other houses come from their features. */
export const isNamedFacility = (id) => Object.hasOwn(FACILITY_META, id);

/** Name and note of a button that stands here, for a feature that puts it on a road. */
export const facilityMeta = (id) => FACILITY_META[id];

/** Facilities named after their region. */
const FACILITY_NAME = { lab: (db) => `${professorKo(db)} 연구소`, dept_store: deptStoreKo, safari: safariPlace };

/** Quarter turns of the ▶ on a travel button (the pixel cursor of the menus, `.pk-gate-arrow`). */
const GATE_TURN = {
  north: -90, up: -90, south: 90, down: 90, west: 180, east: 0, back: 180, forward: 0,
  northeast: -45, northwest: -135, southeast: 45, southwest: 135,
};

/** Buttons added by the facility features (`{ id, label, sub }`): honey trees, the Underground… */
const extraIds = (ctx) => (ctx.extraFacilities || []).map((f) => f.id);

/** Facility ids that really exist here, in data order. A town without a center never lists one. */
function listFacilities(ctx) {
  const town = ctx.town;
  if (!town || !Array.isArray(town.facilities)) return extraIds(ctx);
  const seen = new Set();
  const out = [];
  for (const raw of town.facilities) {
    const id = String(raw || '');
    if (!FACILITY_META[id] || seen.has(id)) continue;
    if (id === 'center' && town.hasCenter === false) continue;
    seen.add(id);
    out.push(id);
  }
  return [...out, ...extraIds(ctx)];
}

/** `onOpenFacility(id)` when wired; otherwise the old center / shop / map entry points. */
function openFacility(ctx, id) {
  if (typeof ctx.onOpenFacility === 'function') {
    ctx.onOpenFacility(id);
    return;
  }
  if (id === 'center' || id === 'shop') ctx.onCenter?.();
}

/** What is done outside, in this order. It opens out of `야외 활동`; everything else a feature adds is a house: `마을 시설`. */
const OUTDOORS = ['wild_fish', 'resort_pond', 'wild_surf', /^wild_walk_/, 'headbutt_trees', 'alph_rocks', 'finds', 'berries', 'honey_trees', 'radar', 'gear_radio', 'vs-seeker', 'underground', 'wild_swarm'];
const outdoorRank = (id) => OUTDOORS.findIndex((x) => (typeof x === 'string' ? x === id : x.test(id)));
/** On a road these stand on the board itself. */
const ON_THE_ROAD = ['finds'];

/** One facility as an entry of the board. A feature may join a state to its label (`꿀나무 · 빈 나무`): that is the note. */
function facilityEntry(ctx, id) {
  const meta = ctx.extraFacilities?.find((f) => f.id === id) || FACILITY_META[id];
  const [label, ...state] = (meta === FACILITY_META[id] && FACILITY_NAME[id]?.(ctx.db) || meta.label).split(' · ');
  return {
    id, label, note: state.join(' · '), tip: meta.sub || '', primary: Boolean(meta.feature),
    data: { pkFacility: id, pkAction: id === 'center' ? 'center' : null },
    onClick: () => openFacility(ctx, id),
  };
}

/** `{ center, people, road, houses, outdoors }`: the facilities of this place, sorted onto the board. */
function sortFacilities(ctx, ids, { road = false } = {}) {
  const out = { center: [], people: [], road: [], houses: [], outdoors: [] };
  for (const id of ids) {
    const e = facilityEntry(ctx, id);
    if (id === 'center' || e.primary) out.center.push(e);
    else if (id === 'people') out.people.push(e);
    else if (road && ON_THE_ROAD.includes(id)) out.road.push(e);
    else out[outdoorRank(id) >= 0 ? 'outdoors' : 'houses'].push(e);
  }
  if (ctx.moreTrainers && !ctx.moreTrainers.must && !road) {
    out.outdoors.push({ label: '트레이너와 승부', note: `${ctx.moreTrainers.left}명`, data: { pkAction: 'more-trainers', pkMore: ctx.moreTrainers.left }, onClick: () => ctx.onMoreTrainers?.() });
  }
  const rank = (e) => (e.id ? outdoorRank(e.id) : OUTDOORS.length);
  out.outdoors.sort((a, b) => rank(a) - rank(b));
  return out;
}

const hubState = (ctx) => ({ busy: Boolean(ctx.busy), onWhy: (text) => ctx.onWhy?.(text) });

/**
 * A way back: an open gate that is not `marked` as the story's next stop and leads to a place already been to
 * (or is marked `direction: 'back'`). Drawn with its own open style; the arrow keeps its direction.
 */
function isReturnGate(gate, marked) {
  if (!gate || gate.unlocked === false || marked) return false;
  return gate.direction === 'back' || gate.cleared === true || gate.visited === true;
}

/** One gate as an entry of the board, with the class and the arrow of its own button. */
function gateEntry(ctx, gate) {
  const open = gate.unlocked !== false;
  const marked = Boolean(ctx.guideOn && gate.isStoryNext);
  const back = isReturnGate(gate, marked);
  return {
    label: gate.labelKo || gate.to,
    lockKo: open ? '' : gate.lockReasonKo || '아직 갈 수 없어요',
    // The buttons are narrow: the price is told by the tip and to screen readers only.
    tip: `${gate.subKo || (gate.lead ? '소문이 있는 곳' : marked ? '다음 목적지' : '')}${costTag(gate.cost)}`.replace(/^ · /, ''),
    cls: `pk-gate-btn ${open ? 'is-open' : ''}${open && marked ? ' is-story-next' : ''}${back ? ' is-return' : ''}`,
    // The arrow says where the place lies, visited or not: only a way out of a building points back.
    before: gateArrow(gate.direction),
    data: { pkGate: gate.to, pkGateState: open ? 'open' : 'locked', pkGateDir: back ? 'back' : 'forward' },
    onClick: () => ctx.onTravelGate?.(gate.to),
  };
}
const gateArrow = (direction) => el('span', { class: 'pk-gate-arrow', 'aria-hidden': 'true', style: `rotate: ${GATE_TURN[direction] || 0}deg` });

/**
 * `이동할 곳`: every gate of this place, by name. With the guide on, where the story goes next is the coloured one; a closed one says why.
 * `first` stands before them. Doors of one kind (`gates[].groupKo`, the chambers of a ruin) open out of one button where the first of them is.
 */
function renderGateSection(ctx, first = null) {
  const gates = Array.isArray(ctx.gates) ? ctx.gates.filter((g) => g && g.to) : [];
  if (!gates.length) return null;
  const single = (gate) => {
    const entry = gateEntry(ctx, gate);
    const node = hubButton(entry, hubState(ctx));
    const { label, lockKo } = entry;
    const { pkGateDir } = entry.data;
    node.setAttribute('aria-label', lockKo
      ? `${label}, 아직 못 가요: ${lockKo}`
      : `${gate.kind === 'ferry' ? label : `${withJosa(label, '으로', '로')} ${pkGateDir === 'back' ? '돌아가기' : '이동'}${ctx.guideOn && gate.isStoryNext ? ', 다음 목적지' : ''}`}${gate.cost ? `, ${gate.cost} P` : ''}`);
    return node;
  };
  const buttons = gates.map((gate, i) => {
    const kin = gate.groupKo ? gates.filter((g) => g.groupKo === gate.groupKo) : [];
    if (kin.length < 2) return single(gate);
    if (gates.indexOf(kin[0]) !== i) return null;
    const marked = ctx.guideOn && kin.some((g) => g.isStoryNext && g.unlocked !== false);
    return hubGroup(gate.groupKo, kin.map((g) => gateEntry(ctx, g)), {
      ...hubState(ctx), id: 'gates', before: gateArrow(gate.direction), cls: `pk-gate-btn is-open${marked ? ' is-story-next' : ''}`,
    });
  });
  return el('div', { class: 'pk-gates', role: 'group', 'aria-label': '이동할 곳' }, [first, ...buttons]);
}

/** Pre-world layout (no `town` / `gates` in ctx): next story, center, town map. */
function renderLegacyTownControls(ctx) {
  const center = centerButton(ctx);
  return el('div', { class: 'pk-ctrl-panel pk-ctrl-grid-2' }, [
    el('button', {
      type: 'button',
      class: 'pk-btn pk-btn-primary pk-btn-span-2',
      disabled: Boolean(ctx.busy),
      onClick: () => ctx.onNext?.(),
    }, ['다음 스토리 ▶']),
    center,
    el('button', {
      type: 'button',
      class: `pk-btn ${center ? '' : 'pk-btn-span-2'}`.trim(),
      disabled: Boolean(ctx.busy),
      onClick: () => (ctx.onOpenMap ? ctx.onOpenMap() : ctx.onOpenMenu?.('map')),
    }, ['타운맵 · 공중날기']),
    renderDevRow(ctx),
  ]);
}

function renderTownControls(ctx) {
  if (!ctx.town && !Array.isArray(ctx.gates)) return renderLegacyTownControls(ctx);
  const gates = Array.isArray(ctx.gates) ? ctx.gates : [];
  const state = hubState(ctx);
  const has = sortFacilities(ctx, listFacilities(ctx));
  // Without town data the old center rule (`canCenter`) still decides.
  if (!ctx.town && ctx.canCenter && !has.center.length) has.center.push(facilityEntry(ctx, 'center'));
  const hasStoryGate = gates.some((g) => g && g.isStoryNext && g.unlocked !== false);
  const showNext = ctx.showNext === undefined ? !hasStoryGate : Boolean(ctx.showNext);
  // The way on (or back to where the story waits) is one more way out.
  const next = showNext ? hubButton({
    label: ctx.nextLabel || '다음 스토리 ▶', primary: true, cls: 'pk-gate-next', data: { pkAction: 'next' }, onClick: () => ctx.onNext?.(),
  }, state) : null;
  const visits = (ctx.visits || []).map((v) => ({
    label: v.label, tip: v.locked ? '' : v.subtitle, lockKo: v.locked ? v.subtitle : '', primary: !v.done,
    data: { pkFacility: v.gym ? 'gym' : 'visit' }, onClick: v.action,
  }));

  // Those in the streets who have to be beaten before the town lets the player go on.
  const must = ctx.moreTrainers?.must ? hubButton({
    label: '승부하기', note: `${ctx.moreTrainers.must}명 남음`, tip: '이곳의 트레이너를 모두 이겨야 앞으로 갈 수 있어요', primary: true,
    data: { pkAction: 'more-trainers', pkMore: ctx.moreTrainers.must }, onClick: () => ctx.onMoreTrainers?.(),
  }, state) : null;

  return el('div', { class: 'pk-ctrl-panel pk-ctrl-town' }, [
    gates.length ? null : next,
    hubRow([
      must,
      ...visits.map((e) => hubButton(e, state)),
      ...has.center.map((e) => hubButton(e, state)),
      hubGroup('마을 시설', has.houses, { ...state, id: 'houses' }),
      ...has.people.map((e) => hubButton(e, state)),
      hubGroup('야외 활동', has.outdoors, { ...state, id: 'outdoors' }),
    ]),
    renderGateSection(ctx, next),
    renderDevRow(ctx),
  ]);
}

/** Pre-world road layout (no `gates` / `collectibles` in ctx). */
function renderLegacyRouteControls(ctx) {
  const main = roadMainAction(ctx);
  const cleared = Boolean(ctx.routeCleared || ctx.canAdvance);

  return el('div', { class: 'pk-ctrl-panel' }, [
    el('div', { class: `pk-ctrl-grid-2${ctx.noWild && !ctx.onLeaveGym ? ' is-single' : ''}` }, [
      el('button', {
        type: 'button',
        class: `pk-btn pk-cta-stack ${cleared ? '' : 'pk-btn-primary'}`,
        disabled: Boolean(ctx.busy),
        dataset: { pkAction: 'wild', pkOpens: main.opens },
        onClick: () => ctx.onExplore?.(),
      }, [el('strong', {}, [main.label]), main.sub ? el('small', {}, [main.sub]) : null]),
      ctx.onLeaveGym ? gymExit(ctx) : ctx.noWild ? null : spraySwitch(ctx),
    ]),
    moreTrainersButton(ctx),
    cleared
      ? el('button', {
        type: 'button',
        class: 'pk-btn pk-btn-primary pk-btn-wide',
        disabled: Boolean(ctx.busy),
        onClick: () => ctx.onNext?.(),
      }, ['다음 구역 ▶'])
      : null,
    renderDevRow(ctx, { skip: Boolean(ctx.devCanSkipBattle) }),
  ]);
}

/** `도구 찾기 n/N`: every item of the road (lying + hidden) picked up so far; opens the whole list. */
function findsEntry(ctx) {
  const c = ctx.collectibles;
  if (!c || typeof c !== 'object') return null;
  const n = (v) => Math.max(0, Math.floor(Number(v) || 0));
  const fieldTotal = n(c.fieldTotal);
  const hiddenTotal = n(c.hiddenTotal);
  if (!fieldTotal && !hiddenTotal) return null;
  const fieldDone = Math.min(fieldTotal, n(c.fieldDone));
  const hiddenDone = Math.min(hiddenTotal, n(c.hiddenDone));
  const done = fieldDone === fieldTotal && hiddenDone === hiddenTotal;
  return {
    id: 'finds', label: '도구 찾기', note: `${fieldDone + hiddenDone}/${fieldTotal + hiddenTotal}`,
    tip: `떨어진 도구 ${fieldDone}/${fieldTotal} · 숨은 도구 ${hiddenDone}/${hiddenTotal}`,
    cls: `pk-road-collect${done ? ' is-done' : ''}`,
    data: { pkFacility: 'finds', pkCollect: `${fieldDone}/${fieldTotal}-${hiddenDone}/${hiddenTotal}` },
    onClick: () => openFacility(ctx, 'finds'),
  };
}

/**
 * The items of a place (`countFinds`): what is still there first — one chip for the lying ones (`???` with the ball they lie in),
 * one for the hidden ones — then the items picked up with icon, name and ×N (`recent`: only the last few of each kind).
 */
export function itemChips(c, { label = '이 도로의 도구', recent = 0 } = {}) {
  const all = (c?.items || []).filter(Boolean);
  if (!all.length) return null;
  const chip = (it, got, qty) => {
    const name = got ? it.nameKo || it.slug || '도구' : '???';
    const kindKo = it.hidden ? '숨은 도구' : '일반 도구';
    const src = got ? getItemIcon(it.icon || it.slug) : it.hidden ? '' : getItemIcon('poke-ball');
    const where = got && it.labelKo ? ` · ${it.labelKo}` : '';
    return el('span', {
      class: `pk-road-item${it.hidden ? ' is-hidden-item' : ''}${got ? ' is-got' : ' is-missing'}`,
      role: 'listitem',
      title: got ? `${name} · ${kindKo}${where}` : `${kindKo} ${qty}개 · 아직 못 찾았어요`,
      'aria-label': got ? `${name} ${qty}개, 찾은 ${kindKo}${where}` : `${kindKo} ${qty}개, 아직 못 찾았어요`,
      dataset: { pkRoadItem: got ? (it.slug || '') : null, pkRoadItemMissing: got ? null : qty, pkRoadItemHidden: it.hidden ? '1' : null },
    }, [
      got && it.tmType ? discIcon(it.tmType) : src ? el('img', { class: 'pk-road-item-icon', src, alt: '', decoding: 'async', draggable: 'false' }) : null,
      el('span', { class: 'pk-road-item-name' }, [name]),
      got || qty > 1 ? el('span', { class: 'pk-road-item-qty' }, [`×${qty}`]) : null,
      it.hidden ? el('span', { class: 'pk-road-item-tag' }, ['숨은 도구']) : null,
    ]);
  };
  const left = (hidden) => {
    const list = all.filter((it) => !it.collected && Boolean(it.hidden) === hidden);
    return list.length ? chip(list[0], false, list.length) : null;
  };
  const done = all.filter((it) => it.collected);
  const lately = (hidden) => done.filter((it) => Boolean(it.hidden) === hidden).sort((a, b) => a.order - b.order).slice(-recent);
  const got = recent ? [...lately(false), ...lately(true)] : done;
  return el('div', { class: 'pk-road-items', role: 'list', 'aria-label': label, dataset: { pkRoadItems: done.length } },
    [left(false), left(true), ...got.map((it) => chip(it, true, Math.max(1, Math.floor(Number(it.qty) || 1))))]);
}

/** The trainer in front of the player outside a road (a gym, a building): the button names the battle. */
function roadMainAction(ctx) {
  const na = ctx.nextAction && typeof ctx.nextAction === 'object' ? ctx.nextAction : null;
  if (na?.opensBattle === 'trainer') {
    return { opens: 'trainer', label: '트레이너와 승부', sub: `${na.trainer?.nameKo || '트레이너'} · ${na.trainerNo}/${na.trainerTotal}` };
  }
  return { opens: 'wild', label: '모험하기', sub: '' };
}

/** Nobody comes at all: the spray (or the wild block of the dev tools) is on and no trainer is left. */
const sprayOnKo = (ctx) => (ctx.devMode ? '야생 포켓몬 차단이 켜져 있어요' : '스프레이가 켜져 있어요');

/** Whoever is left on a road that is over already, or those who are only there now and then. */
const moreKo = ({ left, regular }) => (regular ? `트레이너 ${regular}명 남음` : `트레이너 ${left}명 더 있음`);

/**
 * `모험하기`: wild Pokémon and trainers come out of the same button, with a spray on only the trainers. Its note counts those
 * the road still asks for, then those beside it. Null where nobody is left to meet.
 */
function adventureAction(ctx) {
  const own = Math.max(0, Math.floor(Number(ctx.nextAction?.trainersLeft) || 0));
  const left = own || ctx.moreTrainers?.left || 0;
  const wildOff = ctx.noWild || (ctx.devMode && ctx.devNoWild) || ctx.repelRemaining > 0;
  if (ctx.noWild && !left) return null;
  const who = own ? `트레이너 ${own}명 남음` : left ? moreKo(ctx.moreTrainers) : '';
  return {
    opens: ctx.nextAction?.opensBattle === 'trainer' ? 'trainer' : wildOff && left ? 'trainer' : 'wild',
    label: '모험하기',
    note: ctx.searchNoteKo && !wildOff ? ctx.searchNoteKo : who || (wildOff ? sprayOnKo(ctx) : ''),
    tip: ctx.noWild ? '트레이너를 만나요' : wildOff ? `${sprayOnKo(ctx)}. ${left ? '트레이너만 만나요' : '끄면 야생 포켓몬을 만나요'}`
      : [left ? '야생 포켓몬이나 트레이너를 만나요' : '야생 포켓몬을 만나요', ctx.dayKo ? `지금은 ${ctx.dayKo}` : ''].filter(Boolean).join(' · '),
  };
}

/** The `스프레이` switch: on = no wild Pokémon until the next trainers. Switched off, what is left stays for later. */
function spraySwitch(ctx) {
  const left = Math.max(0, Math.floor(Number(ctx.repelRemaining) || 0));
  const held = Math.max(0, Math.floor(Number(ctx.repelHeld) || 0));
  const on = ctx.devMode ? Boolean(ctx.devNoWild) : left > 0;
  const sub = ctx.devMode ? '' : on ? `${left}명 동안` : held ? `${held}명 남겨 둠` : '';
  const tip = '켜면 야생 포켓몬을 피하고 트레이너만 만나요';
  return withTip(el('button', {
    type: 'button',
    role: 'switch',
    'aria-checked': String(on),
    'aria-label': '스프레이',
    class: `pk-btn pk-cmd-btn pk-hub-go pk-spray-switch${on ? ' is-on' : ''}`,
    disabled: Boolean(ctx.busy),
    dataset: { pkAction: 'repel', pkRepelLeft: left },
    onClick: () => ctx.onToggleSpray?.(),
  }, [
    el('strong', {}, ['스프레이']),
    sub ? el('small', {}, [sub]) : null,
    el('span', { class: 'pk-switch-track', 'aria-hidden': 'true' }),
  ]), tip);
}

/** `모험하기` beside a battle that waits: a rival or a legend does not end the walk. */
function searchButton(ctx) {
  const more = ctx.moreTrainers?.left || 0;
  const closed = ctx.searchBlocked && !more;
  return hubButton({
    label: '모험하기',
    note: more ? moreKo(ctx.moreTrainers) : ctx.searchBlocked ? '' : ctx.searchNoteKo,
    lockKo: closed ? sprayOnKo(ctx) : '',
    tip: '승부는 나중에 해도 돼요',
    data: { pkAction: 'search' },
    onClick: () => ctx.onSearch?.(),
  }, hubState(ctx));
}

/** Those who stand here beside the story's own, where there is no road to walk. */
function moreTrainersButton(ctx) {
  const more = ctx.moreTrainers;
  return more ? hubButton({
    label: '트레이너와 승부', note: `${more.left}명`, data: { pkAction: 'more-trainers', pkMore: more.left }, onClick: () => ctx.onMoreTrainers?.(),
  }, hubState(ctx)) : null;
}

/** Road / dungeon hub: `모험하기` and the spray, what can be done here, the ways out. */
function renderRouteControls(ctx) {
  if (!Array.isArray(ctx.gates) && !ctx.collectibles && !ctx.town) return renderLegacyRouteControls(ctx);
  const cleared = Boolean(ctx.routeCleared);
  const gates = Array.isArray(ctx.gates) ? ctx.gates : [];
  const main = adventureAction(ctx);
  const state = hubState(ctx);
  const ids = listFacilities(ctx).filter((id) => id !== 'finds');
  // A battle in the middle of town: its Pokémon Center is a few steps away.
  if (ctx.noWild && ctx.canCenter && !ids.includes('center')) ids.unshift('center');
  const has = sortFacilities(ctx, ids, { road: true });
  const finds = findsEntry(ctx);
  const spray = ctx.noWild || ctx.noSpray ? null : spraySwitch(ctx);
  const go = main ? withTip(el('button', {
    type: 'button',
    class: 'pk-btn pk-cmd-btn pk-hub-go pk-cmd-fight',
    disabled: Boolean(ctx.busy),
    // `wild` is the explore handler's id; `pkOpens` is what waits next on this road.
    dataset: { pkAction: 'wild', pkOpens: main.opens },
    onClick: () => ctx.onExplore?.(),
  }, [el('strong', {}, [main.label]), main.note ? el('small', {}, [main.note]) : null]), main.tip) : null;

  return el('div', { class: 'pk-ctrl-panel pk-ctrl-road' }, [
    go || spray ? el('div', { class: `pk-ctrl-grid-2${go && (spray || ctx.onLeaveGym) ? '' : ' is-single'}` }, [go, spray, ctx.onLeaveGym ? gymExit(ctx) : null]) : null,
    hubRow([
      ...has.center.map((e) => hubButton(e, state)),
      finds ? hubButton(finds, state) : null,
      ...has.road.map((e) => hubButton(e, state)),
      hubGroup('근처 시설', has.houses, { ...state, id: 'houses' }),
      ...has.people.map((e) => hubButton(e, state)),
      hubGroup('야외 활동', has.outdoors, { ...state, id: 'outdoors' }),
    ]),
    renderGateSection(ctx),
    cleared && !gates.length && ctx.onNext
      ? el('button', {
        type: 'button',
        class: 'pk-btn pk-btn-primary pk-btn-wide',
        disabled: Boolean(ctx.busy),
        onClick: () => ctx.onNext(),
      }, ['다음 구역 ▶'])
      : null,
    renderDevRow(ctx, { skip: Boolean(ctx.devCanSkipBattle) }),
  ]);
}

/** One of the four commands (also the shape of the facility pads: `.pk-cmd-pad > .pk-cmd-btn`). */
function commandButton(title, sub, cls, props) {
  return el('button', { type: 'button', class: `pk-cmd-btn ${cls}`, ...props }, [
    el('strong', {}, [title]),
    sub ? el('small', {}, [sub]) : null,
  ]);
}

const askSwitchToggle = (ctx) => ptSwitch('교체할지 묻기', ctx.askSwitchOn !== false, () => ctx.onToggleAskSwitch?.(), { dataset: { pkAskSwitch: '1' } });

/** The trainer is about to send out the next Pokémon: switch first, or fight on (the question stands in the dialogue box). */
function renderBattleAsk(ctx) {
  const disabled = Boolean(ctx.busy);
  return el('div', { class: 'pk-subctrl pk-pt', dataset: { pkBattleAsk: '1' } }, [
    el('div', { class: 'pk-ctrl-grid-2 pk-ask-pad' }, [
      commandButton('포켓몬을 교체한다', '', 'pk-cmd-mon', { disabled, onClick: () => ctx.onSetSubView?.('party') }),
      commandButton('그대로 싸운다', '', 'pk-cmd-fight', { disabled, onClick: () => ctx.onBattleAction?.({ type: 'stay' }) }),
    ]),
    askSwitchToggle(ctx),
  ]);
}

/** Nobody can tell what it is (`battle.disguise`): its turns are free, and no button says what works on it. */
const isVeiled = (ctx) => Boolean(ctx.battle?.disguise);

const DOUBLE_TAP_MS = 500;
let thrownAt = -Infinity;

function renderBattleRoot(ctx, isWild) {
  const disabled = Boolean(ctx.busy);
  const lowPoints = Boolean(ctx.lowPointsMsg);
  const fightHint = ctx.devMode || isVeiled(ctx) ? '기술 선택 · 0 P' : (lowPoints ? '포인트가 모자라요' : '기술 선택 · 1 P');

  // Facility battles without a bag (`battle.special.noBag`) and with a retire button (`onForfeit`).
  const noBag = ctx.battle?.special?.noBag === true;
  const forfeit = noBag && typeof ctx.onForfeit === 'function';
  const canThrow = ctx.battle?.catchable === true;
  // The ball thrown last, one tap away beside the bag, while there are some left.
  const ball = canThrow && !noBag ? normalizeBagItems(ctx).find((item) => item.slug === ctx.lastBall && isBattleItem(ctx.battle, item)) : null;
  const bag = commandButton('가방', noBag ? '여기서는 쓸 수 없어요' : ball ? '볼 · 도구' : canThrow ? '볼 · 회복 · 배틀' : '회복 · 배틀', 'pk-cmd-bag', {
    disabled: disabled || noBag,
    onClick: () => ctx.onSetSubView?.('bag'),
  });

  const pad = el('div', { class: 'pk-ctrl-grid-2 pk-cmd-pad' }, [
    commandButton('싸우기', fightHint, 'pk-cmd-fight', { disabled, onClick: () => ctx.onSetSubView?.('moves') }),
    ball ? el('div', { class: 'pk-cmd-duo' }, [bag, el('button', {
      type: 'button',
      class: 'pk-cmd-btn pk-cmd-bag pk-cmd-ball',
      disabled,
      title: `${withJosa(ball.nameKo, '을', '를')} 던진다`,
      'aria-label': `${ball.nameKo} 던지기, ${ball.count}개 남음`,
      dataset: { pkLastBall: ball.slug },
      onClick: () => {
        // Without the animations the turn is over before the second tap of a double tap lands: that one is not another ball.
        if (performance.now() - thrownAt < DOUBLE_TAP_MS) return;
        thrownAt = performance.now();
        ctx.onBattleAction?.({ type: 'item', itemSlug: ball.slug, slug: ball.slug });
      },
    }, [el('img', { src: getItemIcon(ball.icon || ball.slug), alt: '', draggable: 'false' }), el('small', {}, [`×${ball.count}`])])]) : bag,
    commandButton('포켓몬', '교체 · 상태', 'pk-cmd-mon', { disabled, onClick: () => ctx.onSetSubView?.('party') }),
    commandButton(forfeit ? '기권' : '도망', forfeit ? '도전 그만두기' : isWild ? '배틀에서 벗어나기' : '지금은 도망칠 수 없어요', 'pk-cmd-run', {
      disabled: disabled || (!isWild && !forfeit),
      title: forfeit ? '이번 도전을 그만두기' : isWild ? '야생 배틀에서 도망치기' : '트레이너 배틀에서는 도망칠 수 없어요',
      onClick: () => (forfeit ? ctx.onForfeit() : ctx.onBattleAction?.({ type: 'run' })),
    }),
  ]);
  const devRow = renderDevRow(ctx, { skip: true });
  return devRow ? el('div', { class: 'pk-dev-stack' }, [pad, devRow]) : pad;
}

const MEGA_STYLE_ID = 'pk-mega-btn-style';
const G = '.game-host[data-game="pokemon"]';
const HEAD = `${G} .pk-subctrl > .pk-pt-head`;
const POCKET_HEAD = `${G} .is-pocket .pk-subctrl.has-moves > .pk-pt-head`;
/** On a phone the switch shares the column of `뒤로`: 58 + 4 + 54 = the 116 px the column has always had. */
const MEGA_CSS = `
${HEAD} > .pk-pt-switch.pk-mega-btn { justify-content: center; gap: 6px; padding: 0 10px; border: 2px solid #292929; background: #f8f8f8; color: #283038; font-size: 14px; text-shadow: none; }
${HEAD} > .pk-pt-switch.pk-mega-btn > i { width: 10px; height: 10px; border: 0; border-radius: 50%; background: #98a4ac; box-shadow: none; }
${HEAD} > .pk-pt-switch.pk-mega-btn > i::after { content: none; }
${HEAD} > .pk-pt-switch.pk-mega-btn.is-on { border-color: #d8a010; box-shadow: inset 0 0 0 1px #f8d030; }
${HEAD} > .pk-pt-switch.pk-mega-btn.is-on > i { background: #d8a010; box-shadow: none; }
${HEAD} > .pk-pt-switch.pk-mega-btn[aria-disabled="true"] { color: #6c7880; cursor: default; }
${HEAD} > .pk-pt-switch.pk-mega-btn.is-used { font-size: 12px; }
${HEAD} > .pk-pt-switch.pk-mega-btn .is-short { display: none; }
${POCKET_HEAD} > :not(.pk-pt-back, .pk-mega-btn) { display: none; }
${POCKET_HEAD}:has(> .pk-mega-btn) { flex-direction: column; gap: 4px; }
${POCKET_HEAD}:has(> .pk-mega-btn) > :is(.pk-pt-back, .pk-mega-btn)::after { inset: 0; }
${POCKET_HEAD} > .pk-pt-switch.pk-mega-btn { display: inline-flex; flex: 0 0 58px; flex-direction: column; gap: 5px; width: 42px; min-width: 0; min-height: 0; margin: 0; padding: 0; font-size: 13px; }
${POCKET_HEAD} > .pk-pt-switch.pk-mega-btn.is-used { font-size: 12px; }
${POCKET_HEAD} > .pk-pt-switch.pk-mega-btn .is-long { display: none; }
${POCKET_HEAD} > .pk-pt-switch.pk-mega-btn .is-short { display: inline; }
`;

/** The Mega Evolution switch beside `뒤로`: always in the same place once the Mega Bracelet is there, with a word on why it does nothing. */
function megaSwitch(ctx, can) {
  if (can.hidden || !ctx.onToggleMega) return null;
  if (!document.getElementById(MEGA_STYLE_ID)) document.head.append(el('style', { id: MEGA_STYLE_ID }, [MEGA_CSS]));
  const on = can.ok && ctx.battle.megaQueued === true;
  const label = can.used ? [el('span', {}, ['썼어요'])] : [el('span', { class: 'is-long' }, ['메가진화']), el('span', { class: 'is-short' }, ['메가'])];
  return el('button', {
    type: 'button',
    role: 'switch',
    class: `pk-pt-switch pk-mega-btn${on ? ' is-on' : ''}${can.used ? ' is-used' : ''}`,
    'aria-checked': String(on),
    'aria-disabled': can.ok ? null : 'true',
    'aria-label': can.ok ? '메가진화' : `메가진화 · ${can.why}`,
    title: can.why,
    disabled: Boolean(ctx.busy),
    dataset: { pkMega: can.used ? 'used' : !can.ok ? 'off' : on ? 'on' : 'ready' },
    onClick: () => (can.ok ? ctx.onToggleMega() : ctx.onSay?.(can.why)),
  }, [...label, can.used ? null : el('i', { 'aria-hidden': 'true' })]);
}

function renderBattleMoves(ctx) {
  const pMon = resolvePlayerMon(ctx);
  const enemyTypes = resolveEnemyTypes(ctx);
  const rawMoves = Array.isArray(pMon?.moves) ? pMon.moves : [];
  const moves = rawMoves.map((m) => lookupMove(ctx.db, m)).filter(Boolean);
  const live = ctx.battle?.playerSide && ctx.battle?.enemySide;
  const mega = live ? canMega(ctx.db, ctx, ctx.battle, 'player') : { hidden: true };
  // What the moves would do once it has mega evolved, while the switch is on.
  const asMega = mega.ok && ctx.battle.megaQueued ? viewMega(ctx.db, ctx.battle, 'player', mega.key) : ctx.battle;
  const reasons = moves.map(m => live && !ctx.devMode ? pickBlockReason(ctx.db, ctx.battle, 'player', m.slug) : null);
  const allEmpty = moves.length > 0 && (live && !ctx.devMode ? !usableMoves(ctx.db, ctx.battle, 'player').length : moves.every((m) => Number(m.pp) <= 0));
  const disabled = Boolean(ctx.busy || ctx.lowPointsMsg);
  const header = ptHead('싸우기', { note: ctx.devMode ? 'DEV · 0 P · 원킬' : isVeiled(ctx) ? '0 P' : '1 P 사용', extra: megaSwitch(ctx, mega), onBack: () => ctx.onSetSubView?.('root') });

  if (!moves.length || allEmpty) {
    return el('div', { class: 'pk-subctrl pk-pt' }, [
      header,
      ptButton(reasons.some(Boolean) ? '발버둥 · 쓸 수 있는 기술이 없어요' : '발버둥 · 남은 PP가 없어요', {
        tone: 'warn',
        disabled,
        onClick: () => ctx.onBattleAction?.({ type: 'move', index: 0, struggle: true }),
      }),
    ]);
  }

  const grid = el(
    'div',
    { class: 'pk-ctrl-grid-2 pk-moves-grid' },
    moves.slice(0, 4).map((m, idx) => {
      const pp = Math.max(0, Number(m.pp ?? 0));
      const maxPp = Math.max(1, Number(m.maxPp ?? m.pp ?? 1));
      const typeKey = (live ? resolveMoveType(asMega, m, ctx.db) : m.type) || 'normal';
      const isDamaging = m.category !== 'status' && Number(m.power || 0) > 0;
      const mult = live && isDamaging ? estimateMoveDamage(ctx.db, asMega, 'player', m).eff
        : typeof m.effectiveness === 'number'
        ? m.effectiveness
        : typeof ctx.getEffectiveness === 'function'
          ? ctx.getEffectiveness(typeKey, enemyTypes)
          : calcEffectiveness(ctx.db, typeKey, enemyTypes);
      const eff = isDamaging && !isVeiled(ctx) ? effectivenessBadge(mult) : null;

      return el(
        'button',
        {
          type: 'button',
          class: 'pk-move-btn',
          disabled: disabled || pp <= 0 || Boolean(reasons[idx]),
          title: reasons[idx] || '',
          onClick: () => ctx.onBattleAction?.({ type: 'move', index: idx, moveSlug: m.slug }),
        },
        [
          el('div', { class: 'pk-move-top' }, [
            el('span', { class: 'pk-move-name' }, [m.nameKo || m.slug || '기술']),
            ptType(ctx.db, typeKey),
          ]),
          el('div', { class: 'pk-move-bottom' }, [
            ptCategory(m.category),
            el('span', { class: `pk-move-meta ${reasons[idx] ? 'is-why' : ''}`.trim() }, reasons[idx] ? ['지금은 못 써요'] : [el('span', { class: 'pk-move-pp' }, ['PP ']), `${pp}/${maxPp}`]),
            eff
              ? el('span', {
                class: `pk-eff-badge ${eff.cls}`,
                title: eff.label,
                'aria-label': eff.label,
                dataset: { eff: String(mult) },
              }, [
                el('span', { class: 'pk-eff-full', 'aria-hidden': 'true' }, [eff.text]),
                el('span', { class: 'pk-eff-short', 'aria-hidden': 'true' }, [eff.short]),
              ])
              : null,
          ]),
        ],
      );
    }),
  );

  return el('div', { class: 'pk-subctrl pk-pt has-moves' }, [header, grid]);
}

function renderBattleBag(slot, ctx) {
  return buildBattleBag({
    battle: ctx.battle,
    items: normalizeBagItems(ctx),
    tab: ctx.bagTab || localBagTab,
    busy: Boolean(ctx.busy),
    recentSlug: ctx.recentItem,
    picked: ctx.subView === 'item' ? ctx.battleItem : '',
    onPick: (slug) => ctx.onSetSubView?.(slug ? 'item' : 'bag', slug),
    onTab: (id) => {
      localBagTab = id;
      if (ctx.subView === 'item') ctx.onSetSubView?.('bag');
      if (typeof ctx.onSetBagTab === 'function') ctx.onSetBagTab(id);
      else renderControls(slot, { ...ctx, bagTab: id });
    },
    onUse: (slug) => ctx.onBattleAction?.({ type: 'item', itemSlug: slug, slug }),
    onBack: () => ctx.onSetSubView?.(ctx.subView === 'item' ? 'bag' : 'root'),
  });
}

/** The party board: whom to send out, or (`target`) who gets the chosen item. */
function renderBattleParty(ctx, { target = false } = {}) {
  const item = target ? ctx.db.items[ctx.battleItem] : null;
  return renderPartyPicker(ctx.db, resolveParty(ctx).slice(0, 6), {
    battle: ctx.battle,
    keystone: hasKeystone(ctx),
    item,
    activeIdx: resolveActiveIndex(ctx),
    forced: Boolean(ctx.forcedSwitch || ctx.battle?.forcedSwitch),
    busy: Boolean(ctx.busy),
    extra: item || ctx.battle?.special || !ctx.onToggleAskSwitch ? null : askSwitchToggle(ctx),
    onPick: (index, moveIdx) => ctx.onBattleAction?.(item
      ? { type: 'item', itemSlug: item.slug, partyIdx: index, moveIdx }
      : { type: 'switch', index }),
    onDetail: ctx.onShowMon,
    onSay: ctx.onSay,
    onBack: () => ctx.onSetSubView?.(item ? 'bag' : 'root'),
  });
}

function renderBattleControls(slot, ctx) {
  const isWild = resolveIsWild(ctx);
  const forced = Boolean(ctx.forcedSwitch || ctx.battle?.forcedSwitch);
  const subView = forced ? 'party' : (ctx.subView || 'root');

  const panel = el('div', { class: 'pk-ctrl-panel pk-ctrl-battle' });
  if (ctx.lowPointsMsg) {
    panel.appendChild(buildLowPointsBanner(ctx, isWild));
  }

  if (ctx.battleNode) panel.appendChild(ctx.battleNode);
  else if (subView === 'moves') panel.appendChild(renderBattleMoves(ctx));
  else if (subView === 'bag' || subView === 'item') panel.appendChild(renderBattleBag(slot, ctx));
  else if (subView === 'target' && ctx.db?.items?.[ctx.battleItem]) panel.appendChild(renderBattleParty(ctx, { target: true }));
  else if (subView === 'party') panel.appendChild(renderBattleParty(ctx));
  else if (ctx.battle?.askSwitch) panel.appendChild(renderBattleAsk(ctx));
  else panel.appendChild(renderBattleRoot(ctx, isWild));

  return panel;
}

function renderPostgameControls(ctx) {
  return el('div', { class: 'pk-ctrl-panel pk-ctrl-grid-2' }, [
    el('button', {
      type: 'button',
      class: 'pk-btn pk-btn-primary',
      disabled: Boolean(ctx.busy),
      onClick: () => (ctx.onExplore ? ctx.onExplore() : ctx.onNext?.()),
    }, ['이곳에서 재도전']),
    el('button', {
      type: 'button',
      class: 'pk-btn',
      disabled: Boolean(ctx.busy),
      onClick: () => ctx.onNext?.(),
    }, ['다음 단계 ▶']),
    centerButton(ctx, 'pk-btn-span-2'),
    moreTrainersButton(ctx),
    renderDevRow(ctx, { skip: Boolean(ctx.devCanSkipBattle) }),
  ]);
}

/** After a defeat: one more line in the dark, then the Pokémon Center. */
const renderWhiteoutControls = (ctx) => el('div', { class: 'pk-ctrl-panel pk-ctrl-dialogue pk-ctrl-whiteout' }, [
  nextPlate(() => ctx.onWhiteoutRecover?.()),
]);

export function renderControls(slot, ctx = {}) {
  if (!slot) return;
  resetHub();
  const mode = ctx.mode || 'story';
  let node;
  switch (mode) {
    case 'starter':
      node = renderStarterControls(ctx);
      break;
    case 'town':
      node = renderTownControls(ctx);
      break;
    case 'route':
    case 'road':
    case 'field':
    case 'dungeon':
    case 'galactic':
      node = renderRouteControls(ctx);
      break;
    case 'custom':
      node = ctx.node;
      break;
    case 'battle':
      node = renderBattleControls(slot, ctx);
      break;
    case 'postgame':
      node = renderPostgameControls(ctx);
      break;
    case 'whiteout':
      node = renderWhiteoutControls(ctx);
      break;
    case 'choice':
      node = renderChoiceControls(ctx);
      break;
    case 'ask':
      node = renderAskControls(ctx, renderDevRow(ctx));
      break;
    case 'dialogue':
      node = renderDialogueControls(ctx);
      break;
    case 'story':
    default:
      node = renderStoryControls(ctx);
      break;
  }
  // A different panel (road → battle, command → moves, battle → road…) is swapped in whole, already
  // filled, and eases in over the old one's place; a re-render of the same panel (busy → ready,
  // points changed) just swaps without any fade.
  const forced = mode === 'battle' && Boolean(ctx.forcedSwitch || ctx.battle?.forcedSwitch);
  const key = mode === 'battle' ? `battle:${forced ? 'party' : (ctx.battle?.askSwitch && ctx.subView === 'root' ? 'ask' : ctx.subView || 'root')}` : String(mode);
  const prevKey = slot.dataset.pkCtl || '';
  slot.dataset.pkCtl = key;
  const fade = Boolean(node) && prevKey !== '' && prevKey !== key && slot.childElementCount > 0 && !quickControls(slot);
  // Lines were being tapped on: the buttons that take the place of "next" (a choice, battle commands,
  // a town's places) must not be pressed by a tap that was meant for the line.
  watchTaps(slot);
  if (node && (TAP_THROUGH_FROM.has(prevKey) || slot.inert) && !TAP_THROUGH_FROM.has(key)) armTapGuard(slot);
  if (slot.pkCtlFade) {
    try { slot.pkCtlFade.finish(); } catch { /* gone */ }
    slot.pkCtlFade = null;
  }
  keepScroll(slot, () => {
    // Removing a focused button without blurring it makes iOS Safari jump to the top of the page.
    const active = slot.ownerDocument?.activeElement;
    if (active && active !== slot && slot.contains(active)) active.blur?.();
    if (node) slot.replaceChildren(node);
    else slot.replaceChildren();
  });
  // Only what lies on the board eases in: the board itself stays, or the page shines through for a moment.
  if (fade && typeof node.animate === 'function') {
    const parts = [...node.children].map((part) => part.animate([{ opacity: 0.3 }, { opacity: 1 }], { duration: 140, easing: 'ease-out' }));
    slot.pkCtlFade = { finish: () => parts.forEach((part) => part.finish()) };
  }
}

const TAP_THROUGH_FROM = new Set(['story', 'dialogue']);
const TAP_GUARD_MS = 320; // sooner than this after a board appears nobody has seen it yet
const TAP_RECENT_MS = 400;
const TAP_SPOT_PX = 30;
/** Remembers the last two taps on the game (stage, dialogue box, buttons): two close together = rapid tapping. */
function watchTaps(slot) {
  if (slot.pkTapWatch) return;
  slot.pkTapWatch = true;
  const win = slot.ownerDocument?.defaultView;
  (slot.closest?.('.pk-root') || slot).addEventListener('pointerdown', (ev) => {
    if (!ev.isTrusted || !win) return;
    slot.pkPrevTap = slot.pkLastTap;
    slot.pkLastTap = { at: win.performance.now(), x: ev.clientX, y: ev.clientY };
  }, true);
}
/**
 * Swallows the taps that were on their way to the line before: at the very spot being tapped, in the first moment of the
 * new board. The moment is never made longer (whoever presses again because nothing happened must get through), and a
 * press anywhere else is meant for the button under it.
 */
function armTapGuard(slot) {
  const win = slot.ownerDocument?.defaultView;
  if (!win || win.__pkFastAnim) return;
  const now = win.performance.now();
  // Only while the player is tapping rapidly: one deliberate tap (or a panel that appears by itself)
  // leaves the new buttons free at once.
  const last = slot.pkLastTap;
  if (!last || now - last.at >= TAP_RECENT_MS || last.at - (slot.pkPrevTap?.at ?? -Infinity) >= TAP_RECENT_MS) return;
  const armed = Boolean(slot.pkTapGuard);
  slot.pkTapGuard = { until: now + TAP_GUARD_MS, x: last.x, y: last.y };
  if (armed) return;
  slot.addEventListener('click', (ev) => {
    const { until, x, y } = slot.pkTapGuard;
    // Script clicks and Enter/Space on a focused button (detail 0) are deliberate.
    if (!ev.isTrusted || ev.detail === 0 || win.performance.now() >= until) return;
    if (Math.hypot(ev.clientX - x, ev.clientY - y) > TAP_SPOT_PX) return;
    ev.stopPropagation();
    ev.preventDefault();
  }, true);
}

/** Test hook / reduced motion: panels swap without the fade. */
function quickControls(slot) {
  const win = slot.ownerDocument?.defaultView;
  if (!win || win.__pkFastAnim) return true;
  try {
    return Boolean(win.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  } catch {
    return false;
  }
}

/**
 * Runs a DOM swap without letting the page (or a scrollable ancestor such as the study side pane)
 * lose its scroll position. Restores right after the swap, and once more on the next frame unless
 * the player touched, clicked, scrolled or typed in between.
 */
export function keepScroll(anchor, mutate) {
  const doc = anchor?.ownerDocument;
  const win = doc?.defaultView;
  if (!win || typeof win.scrollTo !== 'function') {
    mutate();
    return;
  }
  const x = win.scrollX;
  const y = win.scrollY;
  const boxes = [];
  for (let p = anchor.parentElement; p && p !== doc.documentElement && p !== doc.body; p = p.parentElement) {
    boxes.push([p, p.scrollTop, p.scrollLeft]);
  }
  const restore = () => {
    for (const [box, top, left] of boxes) {
      if (!box.isConnected) continue;
      if (box.scrollTop !== top) box.scrollTop = top;
      if (box.scrollLeft !== left) box.scrollLeft = left;
    }
    if (win.scrollX !== x || win.scrollY !== y) win.scrollTo(x, y);
  };
  try {
    mutate();
  } finally {
    restore();
    if (typeof win.requestAnimationFrame === 'function') {
      let touched = false;
      const mark = () => { touched = true; };
      // Any input in between means the player (or a site navigation they tapped) owns the scroll now.
      const events = ['touchstart', 'touchmove', 'touchend', 'wheel', 'pointerdown', 'click', 'keydown'];
      const opts = { capture: true, passive: true };
      for (const type of events) win.addEventListener(type, mark, opts);
      win.requestAnimationFrame(() => {
        for (const type of events) win.removeEventListener(type, mark, opts);
        if (!touched && anchor.isConnected) restore();
      });
    }
  }
}
