import { el, getItemIcon } from './assets.mjs';
import { estimateMoveDamage, moveBlockReason, resolveMoveType } from '../engine/battle.mjs';
import { withJosa } from '../engine/story.mjs';
import { buildBattleBag, discIcon } from './pt_bag.mjs';
import { renderPartyPicker } from './pt_party.mjs';
import { renderAskControls } from './pt_intro.mjs';
import { ptButton, ptCategory, ptHead, ptSwitch, ptType } from './pt_kit.mjs';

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
  if (mult === 0) return { text: '무효', short: '0×', cls: 'pk-eff-immune', label: '효과 없음 (0배)' };
  if (mult >= 2) {
    const n = mult >= 4 ? 4 : 2;
    return { text: '효과 굉장', short: `${n}×`, cls: 'pk-eff-super', label: `효과가 굉장함 (${n}배)` };
  }
  if (mult > 0 && mult < 1) {
    const quarter = mult <= 0.25;
    return {
      text: '별로',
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

/** Story lines advance by clicking the dialogue box itself: no bottom buttons (dev strip only). */
function renderDialogueControls(ctx) {
  const devRow = renderDevRow(ctx);
  // Road story lines keep the road's open gates below (back to the last town / road).
  const gates = Array.isArray(ctx.gates) && ctx.gates.length ? renderGateSection(ctx) : null;
  if (gates || ctx.onLeaveGym) return el('div', { class: 'pk-ctrl-panel pk-ctrl-dialogue-gates' }, [gates, gymExit(ctx), devRow]);
  return devRow ? el('div', { class: 'pk-ctrl-panel pk-ctrl-devonly' }, [devRow]) : null;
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
    ctx.canSearch ? searchButton(ctx) : null,
    moreTrainersButton(ctx),
    ctx.onLeaveGym ? gymExit(ctx) : centerButton(ctx),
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
    el('p', { class: 'pk-ctrl-hint' }, ['신오지방에서 함께할 첫 파트너 포켓몬을 골라 보세요.']),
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
  lab: { label: '마박사 연구소', sub: '도감 평가' },
  fossil: { label: '화석 복원소', sub: '화석 되살리기' },
  flower: { label: '플라워숍', sub: '열매' },
  herb: { label: '한방약 상점', sub: '한방약' },
  name_rater: { label: '작명가', sub: '이름 바꾸기' },
  daycare: { label: '포켓몬 키우미집', sub: '맡기기' },
  dept_store: { label: '장막 백화점', sub: '쇼핑' },
  game_corner: { label: '게임코너', sub: '찌리리공 뒤집기' },
  massage: { label: '마사지', sub: '친밀도' },
  move_reminder: { label: '기술 매니아', sub: '기술 떠올리기' },
  move_deleter: { label: '기술 잊기', sub: '기술 지우기' },
  amity_square: { label: '상호교류광장', sub: '포켓몬과 산책' },
  bebe: { label: '비비의 집', sub: '이야기하기' },
  porygon_house: { label: '연구원의 집', sub: '이야기하기' },
  rotom_room: { label: '로토무의 방', sub: '폼 체인지' },
  shop: { label: '프렌들리숍', sub: '상점' },
  safari: { label: '대습초원', sub: '사파리 게임' },
  honey_shop: { label: '꿀 가게', sub: '달콤한꿀' },
  underground_man: { label: '지하 아저씨의 집', sub: '지하통로' },
  frontier: { label: '배틀프런티어', sub: '배틀타워 등 5대 시설 도전', feature: true },
  battleground: { label: '승부처', sub: '톱 트레이너 카페' },
  survival_tutor: { label: '기술가르침 집', sub: '고급 기술' },
  meister: { label: '마이스터의 집', sub: '도감 이야기' },
  ultimate_tutor: { label: '궁극기 전수자의 집', sub: '궁극 기술' },
  villa: { label: '별장', sub: '가구 · 손님' },
  ribbon_syndicate: { label: '리본신디케이트', sub: '리본 · 스파' },
  resort_pond: { label: '연못 낚시', sub: '대단한낚싯대' },
  map: { label: '타운맵', sub: '공중날기' },
};

/** Quarter turns of the ▶ on a travel button (the pixel cursor of the menus, `.pk-gate-arrow`). */
const GATE_TURN = {
  north: -90, up: -90, south: 90, down: 90, west: 180, east: 0, back: 180, forward: 0,
  northeast: -45, northwest: -135, southeast: 45, southwest: 135,
};

const LOCK_SVG = '<svg viewBox="0 0 12 12" aria-hidden="true" focusable="false">'
  + '<path d="M3.6 5.4V3.9a2.4 2.4 0 0 1 4.8 0v1.5" fill="none" stroke="currentColor" stroke-width="1.3"/>'
  + '<rect x="2.3" y="5.3" width="7.4" height="5.2" rx="1.2" fill="currentColor"/>'
  + '</svg>';

/** The small padlock in front of a lock reason (travel buttons, a locked gym). */
function lockMark() {
  const lock = el('span', { class: 'pk-gate-lock', 'aria-hidden': 'true' });
  lock.innerHTML = LOCK_SVG;
  return lock;
}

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
  else if (id === 'map') (ctx.onOpenMap ? ctx.onOpenMap() : ctx.onOpenMenu?.('map'));
}

/** A button of the road's line: the name with how it stands below it, so that all of them fit (read out as one line). */
function chipText(name, state = '', join = ' · ') {
  return state ? [el('span', {}, [name]), el('span', { class: 'pk-chip-join' }, [join]), el('small', {}, [state])] : [name];
}

function facilityButton(ctx, id, { compact = false } = {}) {
  const meta = ctx.extraFacilities?.find((f) => f.id === id) || FACILITY_META[id];
  return el('button', {
    type: 'button',
    class: compact ? 'pk-btn pk-btn-sm pk-facility-chip'
      : `pk-btn pk-facility-btn${meta.feature ? ' is-feature pk-btn-primary' : ''}`,
    disabled: Boolean(ctx.busy),
    dataset: { pkFacility: id, pkAction: id === 'center' ? 'center' : null },
    onClick: () => openFacility(ctx, id),
  }, compact
    ? chipText(...meta.label.split(' · '))
    : [el('strong', {}, [meta.label]), el('small', {}, [meta.sub])]);
}

/**
 * A way back: an open gate that is not the story's next stop and leads to a place already been to
 * (or is marked `direction: 'back'`). Drawn with its own open style; the arrow keeps its direction.
 */
function isReturnGate(gate) {
  if (!gate || gate.unlocked === false || gate.isStoryNext) return false;
  return gate.direction === 'back' || gate.cleared === true || gate.visited === true;
}

/** `이동할 곳`: every gate of this place; a locked one is disabled and says why. */
function renderGateSection(ctx) {
  const gates = Array.isArray(ctx.gates) ? ctx.gates.filter((g) => g && g.to) : [];
  if (!gates.length) return null;
  const buttons = gates.map((gate) => {
    const open = gate.unlocked !== false;
    const back = isReturnGate(gate);
    const label = gate.labelKo || gate.to;
    // The arrow says where the place lies, visited or not: only a way out of a building points back.
    const turn = GATE_TURN[gate.direction] || 0;
    let sub = null;
    if (!open) {
      sub = el('small', { class: 'pk-gate-sub' }, [lockMark(), el('span', {}, [gate.lockReasonKo || '아직 갈 수 없어요'])]);
    } else if (gate.subKo || gate.lead) {
      sub = el('small', { class: 'pk-gate-sub' }, [gate.subKo || '소문이 있는 곳']);
    } else if (gate.isStoryNext) {
      sub = el('small', { class: 'pk-gate-sub' }, ['다음 목적지']);
    } else if (back && gate.kind !== 'ferry') {
      // A ferry home already reads "…로 돌아가기".
      sub = el('small', { class: 'pk-gate-sub' }, ['돌아가기']);
    } else if (gate.cleared) {
      sub = el('small', { class: 'pk-gate-sub' }, ['다녀온 곳']);
    }
    return el('button', {
      type: 'button',
      class: `pk-btn pk-gate-btn ${open ? 'is-open' : 'is-locked'}${open && gate.isStoryNext ? ' is-story-next' : ''}${back ? ' is-return' : ''}`,
      disabled: !open || Boolean(ctx.busy),
      'aria-label': open
        ? gate.kind === 'ferry' ? label : `${withJosa(label, '으로', '로')} ${back ? '돌아가기' : '이동'}`
        : `${label}, 아직 못 가요: ${gate.lockReasonKo || '아직 갈 수 없어요'}`,
      dataset: {
        pkGate: gate.to,
        pkGateState: open ? 'open' : 'locked',
        pkGateDir: back ? 'back' : 'forward',
      },
      onClick: () => ctx.onTravelGate?.(gate.to),
    }, [
      el('span', { class: 'pk-gate-arrow', 'aria-hidden': 'true', style: `rotate: ${turn}deg` }),
      el('span', { class: 'pk-gate-text' }, [el('strong', {}, [label]), sub]),
    ]);
  });
  return el('div', { class: 'pk-gates', role: 'group', 'aria-label': '이동할 곳' }, [
    el('div', { class: 'pk-ctrl-section-title' }, ['이동할 곳']),
    el('div', { class: 'pk-gate-grid' }, buttons),
  ]);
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
  const facilities = listFacilities(ctx);
  // Without town data the old center rule (`canCenter`) still decides.
  const legacyCenter = ctx.town ? null : centerButton(ctx, 'pk-facility-btn');
  const hasStoryGate = gates.some((g) => g && g.isStoryNext && g.unlocked !== false);
  const showNext = ctx.showNext === undefined ? !hasStoryGate : Boolean(ctx.showNext);

  return el('div', { class: 'pk-ctrl-panel pk-ctrl-town' }, [
    showNext
      ? el('button', {
        type: 'button',
        class: 'pk-btn pk-btn-primary pk-btn-wide',
        disabled: Boolean(ctx.busy),
        dataset: { pkAction: 'next' },
        onClick: () => ctx.onNext?.(),
      }, [ctx.nextLabel || '다음 스토리 ▶'])
      : null,
    // More than one row of them (the map is always there)
    el('div', { class: `pk-facility-grid${(ctx.visits?.length || 0) + facilities.length + (legacyCenter ? 1 : 0) + (ctx.moreTrainers ? 1 : 0) > 2 ? ' is-many' : ''}` }, [
      ...(ctx.visits || []).map(v => el('button', {
        type: 'button', class: 'pk-btn pk-facility-btn' + (v.locked ? ' is-locked' : v.done ? '' : ' pk-btn-primary'),
        disabled: Boolean(ctx.busy || v.locked), dataset: { pkFacility: v.gym ? 'gym' : 'visit' },
        onClick: v.action,
      }, [el('strong', {}, [v.label]), el('small', {}, [v.locked ? lockMark() : null, el('span', {}, [v.subtitle])])])),
      ...facilities.map((id) => facilityButton(ctx, id)),
      legacyCenter,
      facilityButton(ctx, 'map'),
      moreTrainersButton(ctx, 'pk-facility-btn'), // in the grid: a row of its own would shrink the picture
    ]),
    renderGateSection(ctx),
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

/** `찾은 도구 n/N`: every item of the road (lying + hidden) picked up so far; opens the whole list. */
function collectibleBadge(ctx) {
  const c = ctx.collectibles;
  if (!c || typeof c !== 'object') return null;
  const n = (v) => Math.max(0, Math.floor(Number(v) || 0));
  const fieldTotal = n(c.fieldTotal);
  const hiddenTotal = n(c.hiddenTotal);
  if (!fieldTotal && !hiddenTotal) return null;
  const fieldDone = Math.min(fieldTotal, n(c.fieldDone));
  const hiddenDone = Math.min(hiddenTotal, n(c.hiddenDone));
  const done = fieldDone === fieldTotal && hiddenDone === hiddenTotal;
  return el('button', {
    type: 'button',
    class: `pk-btn pk-btn-sm pk-facility-chip pk-road-collect${done ? ' is-done' : ''}`,
    disabled: Boolean(ctx.busy),
    onClick: () => openFacility(ctx, 'finds'),
    title: `일반 도구 ${fieldDone}/${fieldTotal} · 숨은 도구 ${hiddenDone}/${hiddenTotal}`,
    dataset: { pkCollect: `${fieldDone}/${fieldTotal}-${hiddenDone}/${hiddenTotal}` },
  }, chipText('찾은 도구', `${fieldDone + hiddenDone}/${fieldTotal + hiddenTotal}`, ' '));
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

/**
 * The road's main button: its label always names the battle `onExplore` really opens
 * (`ctx.nextAction` from the engine's `getStageNextAction`). A waiting trainer is never called a wild search.
 */
function roadMainAction(ctx) {
  const na = ctx.nextAction && typeof ctx.nextAction === 'object' ? ctx.nextAction : null;
  const repelRemaining = Math.max(0, Math.floor(Number(ctx.repelRemaining) || 0));
  const devBlock = Boolean(ctx.devMode && ctx.devNoWild);
  if (na?.opensBattle === 'trainer') {
    const name = na.trainer?.fullNameKo || na.trainer?.nameKo || '트레이너';
    const idx = Math.max(0, Math.floor(Number(na.trainerIdx) || 0));
    const total = Math.max(idx + 1, idx + Math.floor(Number(na.trainersLeft) || 0));
    return {
      opens: 'trainer',
      label: '트레이너와 승부',
      sub: `${name} · 트레이너 ${idx + 1}/${total}`,
      // Same text, but a narrow window breaks it only between the name and the count.
      subParts: [`${name} ·`, ' ', `트레이너 ${idx + 1}/${total}`],
    };
  }
  const cleared = Boolean(ctx.routeCleared);
  return {
    opens: 'wild',
    label: '야생 포켓몬 찾기',
    sub: ctx.searchSpotKo && !devBlock && !(repelRemaining > 0) ? ctx.searchSpotKo : cleared
      ? (ctx.routeJustCleared ? '이 길은 다 지나왔어요' : `지금은 ${ctx.dayKo || '낮'}`)
      : devBlock
        ? '야생 포켓몬 차단 중'
        : repelRemaining > 0 ? '스프레이를 뿌린 상태' : (na?.subLabelKo || '야생 · 트레이너'),
  };
}

/** The `스프레이` switch: on = no wild Pokémon until the next trainers. Switched off, what is left stays for later. */
function spraySwitch(ctx) {
  const left = Math.max(0, Math.floor(Number(ctx.repelRemaining) || 0));
  const held = Math.max(0, Math.floor(Number(ctx.repelHeld) || 0));
  const on = ctx.devMode ? Boolean(ctx.devNoWild) : left > 0;
  const sub = ctx.devMode ? '야생 피하기'
    : on ? `트레이너 ${left}명 남음`
      : held ? `트레이너 ${held}명 남겨 둠` : '야생 피하기';
  return el('button', {
    type: 'button',
    role: 'switch',
    'aria-checked': String(on),
    'aria-label': '스프레이',
    class: `pk-btn pk-cmd-btn pk-spray-switch${on ? ' is-on' : ''}`,
    disabled: Boolean(ctx.busy),
    dataset: { pkAction: 'repel', pkRepelLeft: left },
    onClick: () => ctx.onToggleSpray?.(),
  }, [
    el('strong', {}, ['스프레이']),
    el('small', {}, [sub]),
    el('span', { class: 'pk-switch-track', 'aria-hidden': 'true' }),
  ]);
}

/** `야생 포켓몬 찾기` beside a battle that waits: a trainer, a rival or a legend does not end the search. */
function searchButton(ctx) {
  return el('button', {
    type: 'button',
    class: 'pk-btn pk-cmd-btn',
    disabled: Boolean(ctx.busy || ctx.searchBlocked),
    dataset: { pkAction: 'search' },
    onClick: () => ctx.onSearch?.(),
  }, [el('strong', {}, ['야생 포켓몬 찾기']), el('small', {}, [ctx.searchBlocked
    ? (ctx.devMode ? '야생 포켓몬 차단 중' : '스프레이를 뿌린 상태') : ctx.searchSpotKo || '승부는 나중에 해도 돼요'])]);
}

/** `트레이너 더 만나기`: those who stand here beside the story's own. All met: whoever has no place on screen is asked again. */
function moreTrainersButton(ctx, extraClass = '') {
  const more = ctx.moreTrainers;
  if (!more) return null;
  return el('button', {
    type: 'button',
    class: `pk-btn pk-more-trainers ${extraClass}`.trim(),
    disabled: Boolean(ctx.busy),
    dataset: { pkAction: 'more-trainers', pkMore: more.left },
    onClick: () => ctx.onMoreTrainers?.(),
  }, [more.left ? `트레이너 더 만나기 · ${more.left}명` : '트레이너와 재대결']);
}

/** Road / dungeon hub: wild search (always on), spray, collected items, nearby facilities, gates. */
function renderRouteControls(ctx) {
  if (!Array.isArray(ctx.gates) && !ctx.collectibles && !ctx.town) return renderLegacyRouteControls(ctx);
  const cleared = Boolean(ctx.routeCleared);
  const gates = Array.isArray(ctx.gates) ? ctx.gates : [];
  const main = roadMainAction(ctx);
  const facilities = listFacilities(ctx);
  // A battle in the middle of town: its Pokémon Center is a few steps away.
  if (ctx.noWild && ctx.canCenter && !facilities.includes('center')) facilities.unshift('center');
  const badge = collectibleBadge(ctx);
  // Three buttons fill the line: the items stay in the list their count opens.
  const chips = facilities.length > 2 ? null : itemChips(ctx.collectibles, { recent: 2 });
  const search = ctx.canSearch && main.opens === 'trainer';
  const spray = ctx.noWild || ctx.noSpray ? null : spraySwitch(ctx);

  return el('div', { class: 'pk-ctrl-panel pk-ctrl-road' }, [
    el('div', { class: `pk-ctrl-grid-2${spray || ctx.onLeaveGym ? '' : ' is-single'}` }, [
      el('button', {
        type: 'button',
        class: `pk-btn pk-cmd-btn ${cleared ? '' : 'pk-cmd-fight'}${search ? ' pk-btn-span-2' : ''}`.trim(),
        disabled: Boolean(ctx.busy),
        // `wild` is the explore handler's id; `pkOpens` is the battle it really starts.
        dataset: { pkAction: 'wild', pkOpens: main.opens },
        onClick: () => ctx.onExplore?.(),
      }, [el('strong', {}, [main.label]), el('small', {}, main.subParts
        ? main.subParts.map((t) => (t.trim() ? el('span', { class: 'pk-nobr' }, [t]) : t))
        : [main.sub])]),
      search ? searchButton(ctx) : null,
      spray,
    ]),
    moreTrainersButton(ctx),
    // Under the commands: progress badge, nearby facilities (a second row when there are many), items.
    badge || facilities.length || chips
      ? el('div', { class: 'pk-road-strip' }, [
        badge || facilities.length
          ? el('div', { class: 'pk-road-meta' }, [
            badge,
            ...facilities.map((id) => facilityButton(ctx, id, { compact: true })),
          ])
          : null,
        chips,
      ])
      : null,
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

function renderBattleRoot(ctx, isWild) {
  const disabled = Boolean(ctx.busy);
  const lowPoints = Boolean(ctx.lowPointsMsg);
  const fightHint = ctx.devMode ? '기술 선택 · 0 P' : (lowPoints ? '포인트가 모자라요' : '기술 선택 · 1 P');

  // Facility battles without a bag (`battle.special.noBag`) and with a retire button (`onForfeit`).
  const noBag = ctx.battle?.special?.noBag === true;
  const forfeit = noBag && typeof ctx.onForfeit === 'function';
  const canThrow = ctx.battle?.catchable === true;

  const pad = el('div', { class: 'pk-ctrl-grid-2 pk-cmd-pad' }, [
    commandButton('싸우기', fightHint, 'pk-cmd-fight', { disabled, onClick: () => ctx.onSetSubView?.('moves') }),
    commandButton('가방', noBag ? '여기서는 쓸 수 없어요' : canThrow ? '볼 · 회복 · 배틀' : '회복 · 배틀', 'pk-cmd-bag', {
      disabled: disabled || noBag,
      onClick: () => ctx.onSetSubView?.('bag'),
    }),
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

function renderBattleMoves(ctx) {
  const pMon = resolvePlayerMon(ctx);
  const enemyTypes = resolveEnemyTypes(ctx);
  const rawMoves = Array.isArray(pMon?.moves) ? pMon.moves : [];
  const moves = rawMoves.map((m) => lookupMove(ctx.db, m)).filter(Boolean);
  const live = ctx.battle?.playerSide && ctx.battle?.enemySide;
  const reasons = moves.map(m => live && !ctx.devMode ? moveBlockReason(ctx.db, ctx.battle, 'player', m.slug) : null);
  const allEmpty = moves.length > 0 && moves.every((m, i) => Number(m.pp) <= 0 || reasons[i]);
  const disabled = Boolean(ctx.busy || ctx.lowPointsMsg);
  const header = ptHead('싸우기', { note: ctx.devMode ? 'DEV · 0 P · 원킬' : '1 P 사용', onBack: () => ctx.onSetSubView?.('root') });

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
      const typeKey = (live ? resolveMoveType(ctx.battle, m, ctx.db) : m.type) || 'normal';
      const isDamaging = m.category !== 'status' && Number(m.power || 0) > 0;
      const mult = live && isDamaging ? estimateMoveDamage(ctx.db, ctx.battle, 'player', m).eff
        : typeof m.effectiveness === 'number'
        ? m.effectiveness
        : typeof ctx.getEffectiveness === 'function'
          ? ctx.getEffectiveness(typeKey, enemyTypes)
          : calcEffectiveness(ctx.db, typeKey, enemyTypes);
      const eff = isDamaging ? effectivenessBadge(mult) : null;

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
            el('span', { class: 'pk-move-meta' }, [reasons[idx] ? '지금은 못 써요' : `PP ${pp}/${maxPp}`]),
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

  return el('div', { class: 'pk-subctrl pk-pt' }, [header, grid]);
}

function renderBattleBag(slot, ctx) {
  return buildBattleBag({
    battle: ctx.battle,
    items: normalizeBagItems(ctx),
    tab: ctx.bagTab || localBagTab,
    busy: Boolean(ctx.busy),
    recentSlug: ctx.recentItem,
    onTab: (id) => {
      localBagTab = id;
      if (typeof ctx.onSetBagTab === 'function') ctx.onSetBagTab(id);
      else renderControls(slot, { ...ctx, bagTab: id });
    },
    onUse: (slug) => ctx.onBattleAction?.({ type: 'item', itemSlug: slug, slug }),
    onBack: () => ctx.onSetSubView?.('root'),
  });
}

/** The party board: whom to send out, or (`target`) who gets the chosen item. */
function renderBattleParty(ctx, { target = false } = {}) {
  const item = target ? ctx.db.items[ctx.battleItem] : null;
  return renderPartyPicker(ctx.db, resolveParty(ctx).slice(0, 6), {
    battle: ctx.battle,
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
  else if (subView === 'bag') panel.appendChild(renderBattleBag(slot, ctx));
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
    }, ['파이트에리어 · 재도전']),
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

function renderWhiteoutControls(ctx) {
  const msg = ctx.whiteoutMsg || '5 P가 없어도 가까운 포켓몬센터에서 회복해 줘요.';
  return el('div', { class: 'pk-ctrl-panel pk-ctrl-whiteout' }, [
    el('p', { class: 'pk-ctrl-hint' }, [msg]),
    el('button', {
      type: 'button',
      class: 'pk-btn pk-btn-primary pk-btn-lg',
      disabled: Boolean(ctx.busy),
      onClick: () => (ctx.onWhiteoutRecover ? ctx.onWhiteoutRecover() : ctx.onCenter?.()),
    }, [ctx.whiteoutLabel || '포켓몬센터로 이동하기']),
  ]);
}

export function renderControls(slot, ctx = {}) {
  if (!slot) return;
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
  if (node && TAP_THROUGH_FROM.has(prevKey) && !TAP_THROUGH_FROM.has(key)) armTapGuard(slot);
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
  if (fade && typeof node.animate === 'function') {
    slot.pkCtlFade = node.animate([{ opacity: 0.3 }, { opacity: 1 }], { duration: 140, easing: 'ease-out' });
  }
}

const TAP_THROUGH_FROM = new Set(['story', 'dialogue']);
const TAP_GUARD_MS = 300;
const TAP_RECENT_MS = 400;
/** Remembers the last two taps on the game (stage, dialogue box, buttons): two close together = rapid tapping. */
function watchTaps(slot) {
  if (slot.pkTapWatch) return;
  slot.pkTapWatch = true;
  const win = slot.ownerDocument?.defaultView;
  (slot.closest?.('.pk-root') || slot).addEventListener('pointerdown', (ev) => {
    if (!ev.isTrusted || !win) return;
    slot.pkPrevTap = slot.pkLastTap;
    slot.pkLastTap = win.performance.now();
  }, true);
}
/** Swallows pointer taps on a freshly swapped-in panel for a moment while taps keep coming. */
function armTapGuard(slot) {
  const win = slot.ownerDocument?.defaultView;
  if (!win || win.__pkFastAnim) return;
  const now = win.performance.now();
  // Only while the player is tapping rapidly: one deliberate tap (or a panel that appears by itself)
  // leaves the new buttons free at once.
  const last = slot.pkLastTap ?? -Infinity;
  if (!(now - last < TAP_RECENT_MS && last - (slot.pkPrevTap ?? -Infinity) < TAP_RECENT_MS)) return;
  slot.pkTapGuardUntil = now + TAP_GUARD_MS;
  if (slot.pkTapGuard) return;
  slot.pkTapGuard = true;
  slot.addEventListener('click', (ev) => {
    const now = win.performance.now();
    // Script clicks and Enter/Space on a focused button (detail 0) are deliberate.
    if (!ev.isTrusted || ev.detail === 0 || !(now < slot.pkTapGuardUntil)) return;
    slot.pkTapGuardUntil = now + TAP_GUARD_MS;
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
