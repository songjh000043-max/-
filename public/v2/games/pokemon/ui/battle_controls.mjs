import { el, getItemIcon, getPokemonSprite, STATUS_LABELS, TYPE_COLORS, TYPE_LABELS } from './assets.mjs';
import { estimateMoveDamage, moveBlockReason, resolveMoveType } from '../engine/battle.mjs';
import { withJosa } from '../engine/story.mjs';

const CAT_LABELS = {
  physical: '물리',
  special: '특수',
  status: '변화',
};

const BAG_TABS = [
  { id: 'balls', label: '볼' },
  { id: 'medicine', label: '회복' },
  { id: 'battle', label: '배틀' },
];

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

function hpColor(pct) {
  if (pct > 50) return '#34a853';
  if (pct > 20) return '#f0ad26';
  return '#df4840';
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

function matchesBagTab(item, tabId) {
  const pocket = String(item.pocket || '').toLowerCase();
  if (tabId === 'balls') return pocket === 'balls';
  if (tabId === 'medicine') return (pocket === 'medicine' && !item.mint) || pocket === 'berries';
  if (tabId === 'battle') return pocket === 'battle';
  return false;
}

function buildLowPointsBanner(ctx, isWild) {
  const msg = ctx.lowPointsMsg || '학습 포인트가 부족해요 (1 P 필요) — 카드 학습으로 포인트를 모으면 바로 이어서 싸울 수 있어요!';
  const actions = [
    el('button', {
      type: 'button',
      class: 'pk-btn pk-btn-sm',
      onClick: () => ctx.onOpenMenu?.('party'),
    }, ['상태 확인']),
    el('button', {
      type: 'button',
      class: 'pk-btn pk-btn-sm pk-btn-primary',
      onClick: () => ctx.onOpenMenu?.('study'),
    }, ['카드 학습']),
  ];
  if (isWild) {
    actions.push(
      el('button', {
        type: 'button',
        class: 'pk-btn pk-btn-sm',
        disabled: Boolean(ctx.busy),
        onClick: () => ctx.onBattleAction?.({ type: 'run' }),
      }, ['도망']),
    );
  }
  return el('div', { class: 'pk-low-points-banner', role: 'status' }, [
    el('p', { class: 'pk-low-points-text' }, [msg]),
    el('div', { class: 'pk-low-points-actions' }, actions),
  ]);
}

/** Dev mode strip (admin only): step back, instant battle win, wild-encounter block toggle. */
function renderDevRow(ctx, { skip = false, wild = false } = {}) {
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
    }, ['← 직전으로']));
  }
  if (skip && ctx.onDevSkipBattle) {
    btns.push(el('button', {
      type: 'button',
      class: 'pk-btn pk-btn-dev',
      disabled: Boolean(ctx.busy),
      dataset: { pkDev: 'skip-battle' },
      onClick: () => ctx.onDevSkipBattle(),
    }, ['DEV 배틀 스킵']));
  }
  if (wild && ctx.onDevToggleWild) {
    btns.push(el('button', {
      type: 'button',
      class: `pk-btn pk-btn-dev ${ctx.devNoWild ? 'is-on' : ''}`,
      disabled: Boolean(ctx.busy),
      dataset: { pkDev: 'toggle-wild' },
      'aria-pressed': ctx.devNoWild ? 'true' : 'false',
      onClick: () => ctx.onDevToggleWild(),
    }, [ctx.devNoWild ? '야생 차단 ON' : '야생 차단 OFF']));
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
  mom: { label: '엄마의 집', sub: '무료 회복' },
  center: { label: '포켓몬센터', sub: '회복 · 상점' },
  lab: { label: '마박사 연구소', sub: '도감 평가' },
  fossil: { label: '화석 복원소', sub: '화석 되살리기' },
  flower: { label: '플라워숍', sub: '열매' },
  herb: { label: '한방약 상점', sub: '한방약' },
  name_rater: { label: '작명가', sub: '이름 바꾸기' },
  daycare: { label: '포켓몬 키우미집', sub: '맡기기 · 알' },
  dept_store: { label: '장막 백화점', sub: '쇼핑' },
  massage: { label: '마사지', sub: '친밀도' },
  move_reminder: { label: '기술 매니아', sub: '기술 떠올리기' },
  move_deleter: { label: '기술 잊기', sub: '기술 지우기' },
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

const GATE_ARROWS = {
  north: '↑',
  up: '↑',
  south: '↓',
  down: '↓',
  west: '←',
  east: '→',
  northeast: '↗',
  northwest: '↖',
  southeast: '↘',
  southwest: '↙',
  forward: '▶',
  back: '◀',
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
    ? [meta.label]
    : [el('strong', {}, [meta.label]), el('small', {}, [meta.sub])]);
}

/**
 * A way back: an open gate that is not the story's next stop and leads to a place already cleared
 * (or is marked `direction: 'back'`). Drawn with a return arrow and its own open style.
 */
function isReturnGate(gate) {
  if (!gate || gate.unlocked === false || gate.isStoryNext) return false;
  return gate.direction === 'back' || gate.cleared === true;
}

/** `이동 게이트`: every gate of this place; a locked one is disabled and says why. */
function renderGateSection(ctx) {
  const gates = Array.isArray(ctx.gates) ? ctx.gates.filter((g) => g && g.to) : [];
  if (!gates.length) return null;
  const buttons = gates.map((gate) => {
    const open = gate.unlocked !== false;
    const back = isReturnGate(gate);
    const label = gate.labelKo || gate.to;
    // A plain "forward" gate that leads back still points back.
    const arrow = back && (!gate.direction || gate.direction === 'forward')
      ? GATE_ARROWS.back
      : (GATE_ARROWS[gate.direction] || '▶');
    let sub = null;
    if (!open) {
      sub = el('small', { class: 'pk-gate-sub' }, [lockMark(), el('span', {}, [gate.lockReasonKo || '아직 갈 수 없어요'])]);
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
        : `${label} — 잠김: ${gate.lockReasonKo || '아직 갈 수 없어요'}`,
      dataset: {
        pkGate: gate.to,
        pkGateState: open ? 'open' : 'locked',
        pkGateDir: back ? 'back' : 'forward',
      },
      onClick: () => ctx.onTravelGate?.(gate.to),
    }, [
      el('span', { class: 'pk-gate-arrow', 'aria-hidden': 'true' }, [arrow]),
      el('span', { class: 'pk-gate-text' }, [el('strong', {}, [label]), sub]),
    ]);
  });
  return el('div', { class: 'pk-gates', role: 'group', 'aria-label': '이동 게이트' }, [
    el('div', { class: 'pk-ctrl-section-title' }, ['이동 게이트']),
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
    }, ['타운맵 / 공중날기']),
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
    el('div', { class: 'pk-facility-grid' }, [
      ...(ctx.visits || []).map(v => el('button', {
        type: 'button', class: 'pk-btn pk-facility-btn' + (v.locked ? ' is-locked' : v.done ? '' : ' pk-btn-primary'),
        disabled: Boolean(ctx.busy || v.locked), dataset: { pkFacility: v.gym ? 'gym' : 'visit' },
        onClick: v.action,
      }, [el('strong', {}, [v.label]), el('small', {}, [v.locked ? lockMark() : null, el('span', {}, [v.subtitle])])])),
      ...facilities.map((id) => facilityButton(ctx, id)),
      legacyCenter,
      facilityButton(ctx, 'map'),
    ]),
    renderGateSection(ctx),
    renderDevRow(ctx),
  ]);
}

/** Pre-world road layout (no `gates` / `collectibles` in ctx). */
function renderLegacyRouteControls(ctx) {
  const repelRemaining = Number(ctx.repelRemaining || 0);
  const main = roadMainAction(ctx);
  const cleared = Boolean(ctx.routeCleared || ctx.canAdvance);

  return el('div', { class: 'pk-ctrl-panel' }, [
    el('div', { class: 'pk-ctrl-grid-2' }, [
      el('button', {
        type: 'button',
        class: `pk-btn pk-cta-stack ${cleared ? '' : 'pk-btn-primary'}`,
        disabled: Boolean(ctx.busy),
        dataset: { pkAction: 'wild', pkOpens: main.opens },
        onClick: () => ctx.onExplore?.(),
      }, [el('strong', {}, [main.label]), main.sub ? el('small', {}, [main.sub]) : null]),
      ctx.onLeaveGym ? gymExit(ctx) : el('button', {
        type: 'button',
        class: 'pk-btn',
        disabled: Boolean(ctx.busy),
        onClick: () => ctx.onUseRepel?.(),
      }, [repelRemaining > 0 ? `스프레이 사용 (${repelRemaining}명 남음)` : '스프레이 사용']),
    ]),
    cleared
      ? el('button', {
        type: 'button',
        class: 'pk-btn pk-btn-primary pk-btn-wide',
        disabled: Boolean(ctx.busy),
        onClick: () => ctx.onNext?.(),
      }, ['다음 구역 ▶'])
      : null,
    renderDevRow(ctx, { skip: Boolean(ctx.devCanSkipBattle), wild: true }),
  ]);
}

// Kind marks of the road item chips (monochrome): a ball lying on the road / a hidden find (magnifier).
const FIELD_ITEM_SVG = '<svg viewBox="0 0 12 12" aria-hidden="true" focusable="false">'
  + '<circle cx="6" cy="6" r="4.6" fill="none" stroke="currentColor" stroke-width="1.2"/>'
  + '<path d="M1.4 6h9.2" stroke="currentColor" stroke-width="1.2"/>'
  + '<circle cx="6" cy="6" r="1.5" fill="var(--pk-card-bg, #fff)" stroke="currentColor" stroke-width="1.1"/>'
  + '</svg>';
const HIDDEN_ITEM_SVG = '<svg viewBox="0 0 12 12" aria-hidden="true" focusable="false">'
  + '<circle cx="5" cy="5" r="3.4" fill="none" stroke="currentColor" stroke-width="1.3"/>'
  + '<path d="M7.5 7.5l3 3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>'
  + '</svg>';

/** `도구 획득 n/N`: every road item (lying + hidden) picked up so far. */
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
  return el('span', {
    class: `pk-road-collect${done ? ' is-done' : ''}`,
    title: `일반 도구 ${fieldDone}/${fieldTotal} · 숨김 도구 ${hiddenDone}/${hiddenTotal}`,
    dataset: { pkCollect: `${fieldDone}/${fieldTotal}-${hiddenDone}/${hiddenTotal}` },
  }, [`도구 획득 ${fieldDone + hiddenDone}/${fieldTotal + hiddenTotal}`]);
}

/**
 * Every item of this road, lying ones first: a picked-up item shows its icon, name and ×N; one still
 * on the road is a faded `???`. A ball mark = lying on the road, a magnifier + `숨김` = hidden find.
 */
function collectedItemChips(ctx) {
  const c = ctx.collectibles;
  const all = Array.isArray(c?.items) ? c.items.filter(Boolean) : null;
  const list = all || (Array.isArray(c?.collected) ? c.collected.filter(Boolean).map((it) => ({ ...it, collected: true })) : []);
  if (!list.length) return null;
  return el('div', {
    class: 'pk-road-items',
    role: 'list',
    'aria-label': '이 도로의 도구',
    dataset: { pkRoadItems: list.filter((it) => it.collected).length },
  }, list.map((it) => {
    const got = it.collected !== false;
    const name = got ? (it.nameKo || it.slug || '도구') : '???';
    const qty = Math.max(1, Math.floor(Number(it.qty) || 1));
    const src = got ? getItemIcon(it.icon || it.slug) : '';
    const kind = el('span', { class: 'pk-road-item-kind', 'aria-hidden': 'true' });
    kind.innerHTML = it.hidden ? HIDDEN_ITEM_SVG : FIELD_ITEM_SVG;
    const kindKo = it.hidden ? '숨김 도구' : '일반 도구';
    return el('span', {
      class: `pk-road-item${it.hidden ? ' is-hidden-item' : ''}${got ? ' is-got' : ' is-missing'}`,
      role: 'listitem',
      title: got ? `${name} — ${kindKo} · 획득` : `${kindKo} · 아직 못 찾음`,
      'aria-label': got ? `${name} ${qty}개 — ${kindKo} 획득` : `${kindKo} — 아직 못 찾음`,
      dataset: {
        pkRoadItem: got ? (it.slug || '') : null,
        pkRoadItemMissing: got ? null : '1',
        pkRoadItemHidden: it.hidden ? '1' : null,
      },
    }, [
      kind,
      src
        ? el('img', { class: 'pk-road-item-icon', src, alt: '', decoding: 'async', draggable: 'false' })
        : null,
      el('span', { class: 'pk-road-item-name' }, [name]),
      got ? el('span', { class: 'pk-road-item-qty' }, [`×${qty}`]) : null,
      it.hidden ? el('span', { class: 'pk-road-item-tag' }, ['숨김']) : null,
    ]);
  }));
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
    sub: cleared
      ? (ctx.routeJustCleared ? '클리어 · 계속 탐험' : '자유 탐험')
      : devBlock
        ? 'DEV 야생 차단'
        : repelRemaining > 0 ? '스프레이 중' : (na?.subLabelKo || '야생 · 트레이너'),
  };
}

/** Road / dungeon hub: wild search (always on), spray, collected items, nearby facilities, gates. */
function renderRouteControls(ctx) {
  if (!Array.isArray(ctx.gates) && !ctx.collectibles && !ctx.town) return renderLegacyRouteControls(ctx);
  const repelRemaining = Math.max(0, Math.floor(Number(ctx.repelRemaining) || 0));
  const cleared = Boolean(ctx.routeCleared);
  const gates = Array.isArray(ctx.gates) ? ctx.gates : [];
  const main = roadMainAction(ctx);
  const facilities = listFacilities(ctx);
  const badge = collectibleBadge(ctx);
  const chips = collectedItemChips(ctx);

  return el('div', { class: 'pk-ctrl-panel pk-ctrl-road' }, [
    el('div', { class: 'pk-ctrl-grid-2' }, [
      el('button', {
        type: 'button',
        class: `pk-btn pk-cmd-btn ${cleared ? '' : 'pk-cmd-fight'}`.trim(),
        disabled: Boolean(ctx.busy),
        // `wild` is the explore handler's id; `pkOpens` is the battle it really starts.
        dataset: { pkAction: 'wild', pkOpens: main.opens },
        onClick: () => ctx.onExplore?.(),
      }, [el('strong', {}, [main.label]), el('small', {}, main.subParts
        ? main.subParts.map((t) => (t.trim() ? el('span', { class: 'pk-nobr' }, [t]) : t))
        : [main.sub])]),
      el('button', {
        type: 'button',
        class: `pk-btn pk-cmd-btn${repelRemaining > 0 ? ' is-repel-on' : ''}`,
        disabled: Boolean(ctx.busy),
        dataset: { pkAction: 'repel', pkRepelLeft: repelRemaining },
        onClick: () => ctx.onUseRepel?.(),
      }, [
        el('strong', {}, ['스프레이']),
        el('small', {}, [repelRemaining > 0 ? `트레이너 ${repelRemaining}명 남음` : '야생 포켓몬 피하기']),
      ]),
    ]),
    // One line under the commands (scrolls sideways when long): progress badge, nearby facilities, items.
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
    renderDevRow(ctx, { skip: Boolean(ctx.devCanSkipBattle), wild: true }),
  ]);
}

function renderBattleRoot(ctx, isWild) {
  const disabled = Boolean(ctx.busy);
  const lowPoints = Boolean(ctx.lowPointsMsg);
  const fightHint = ctx.devMode ? '기술 선택 · 0 P' : (lowPoints ? '1 P 필요' : '기술 선택 · 1 P');

  // Facility battles without a bag (`battle.special.noBag`) and with a retire button (`onForfeit`).
  const noBag = ctx.battle?.special?.noBag === true;
  const forfeit = noBag && typeof ctx.onForfeit === 'function';

  const pad = el('div', { class: 'pk-ctrl-grid-2 pk-cmd-pad' }, [
    el('button', {
      type: 'button',
      class: 'pk-btn pk-cmd-btn pk-cmd-fight',
      disabled,
      onClick: () => ctx.onSetSubView?.('moves'),
    }, [
      el('strong', {}, ['싸우기']),
      el('small', {}, [fightHint]),
    ]),
    el('button', {
      type: 'button',
      class: 'pk-btn pk-cmd-btn',
      disabled: disabled || noBag,
      onClick: () => ctx.onSetSubView?.('bag'),
    }, [
      el('strong', {}, ['가방']),
      el('small', {}, [noBag ? '여기서는 쓸 수 없음' : '볼 · 회복']),
    ]),
    el('button', {
      type: 'button',
      class: 'pk-btn pk-cmd-btn',
      disabled,
      onClick: () => ctx.onSetSubView?.('party'),
    }, [
      el('strong', {}, ['포켓몬']),
      el('small', {}, ['교체 · 상태']),
    ]),
    el('button', {
      type: 'button',
      class: 'pk-btn pk-cmd-btn',
      disabled: disabled || (!isWild && !forfeit),
      title: forfeit ? '이번 도전을 그만두기' : isWild ? '야생 배틀에서 도망치기' : '트레이너 배틀에서는 도망칠 수 없어요',
      onClick: () => (forfeit ? ctx.onForfeit() : ctx.onBattleAction?.({ type: 'run' })),
    }, [
      el('strong', {}, [forfeit ? '기권' : '도망']),
      el('small', {}, [forfeit ? '도전 그만두기' : isWild ? '야생 이탈' : '도망칠 수 없음']),
    ]),
  ]);
  const devRow = renderDevRow(ctx, { skip: true });
  return devRow ? el('div', { class: 'pk-dev-stack' }, [pad, devRow]) : pad;
}

function renderBattleMoves(ctx) {
  const pMon = resolvePlayerMon(ctx);
  const enemyTypes = resolveEnemyTypes(ctx);
  const typesKo = ctx.db?.rules?.typesKo || TYPE_LABELS;
  const rawMoves = Array.isArray(pMon?.moves) ? pMon.moves : [];
  const moves = rawMoves.map((m) => lookupMove(ctx.db, m)).filter(Boolean);
  const live = ctx.battle?.playerSide && ctx.battle?.enemySide;
  const reasons = moves.map(m => live && !ctx.devMode ? moveBlockReason(ctx.db, ctx.battle, 'player', m.slug) : null);
  const allEmpty = moves.length > 0 && moves.every((m, i) => Number(m.pp) <= 0 || reasons[i]);
  const disabled = Boolean(ctx.busy || ctx.lowPointsMsg);

  const header = el('div', { class: 'pk-subctrl-head' }, [
    el('div', { class: 'pk-subctrl-title' }, [
      el('strong', {}, ['기술 선택']),
      el('span', { class: 'pk-cost-hint' }, [ctx.devMode ? 'DEV · 0 P · 원킬' : '1 P 소모']),
    ]),
    el('button', {
      type: 'button',
      class: 'pk-btn pk-btn-sm',
      onClick: () => ctx.onSetSubView?.('root'),
    }, ['← 뒤로']),
  ]);

  if (!moves.length || allEmpty) {
    return el('div', { class: 'pk-subctrl' }, [
      header,
      el('button', {
        type: 'button',
        class: 'pk-btn pk-btn-primary pk-btn-wide',
        disabled,
        onClick: () => ctx.onBattleAction?.({ type: 'move', index: 0, struggle: true }),
      }, [reasons.some(Boolean) ? '발버둥 (사용 가능한 기술 없음)' : '발버둥 (남은 PP 없음)']),
    ]);
  }

  const grid = el(
    'div',
    { class: 'pk-ctrl-grid-2 pk-moves-grid' },
    moves.slice(0, 4).map((m, idx) => {
      const pp = Math.max(0, Number(m.pp ?? 0));
      const maxPp = Math.max(1, Number(m.maxPp ?? m.pp ?? 1));
      const typeKey = (live ? resolveMoveType(ctx.battle, m, ctx.db) : m.type) || 'normal';
      const typeColor = TYPE_COLORS[typeKey] || TYPE_COLORS.normal;
      const typeKo = typesKo[typeKey] || TYPE_LABELS[typeKey] || typeKey;
      const catKo = CAT_LABELS[m.category] || '';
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
          class: 'pk-btn pk-move-btn',
          disabled: disabled || pp <= 0 || Boolean(reasons[idx]),
          title: reasons[idx] || '',
          onClick: () => ctx.onBattleAction?.({ type: 'move', index: idx, moveSlug: m.slug }),
        },
        [
          el('div', { class: 'pk-move-top' }, [
            el('span', { class: 'pk-move-name' }, [m.nameKo || m.slug || '기술']),
            el('span', { class: 'pk-type-chip', style: { backgroundColor: typeColor } }, [typeKo]),
          ]),
          el('div', { class: 'pk-move-bottom' }, [
            el('span', { class: 'pk-move-meta' }, [reasons[idx] ? '사용 불가' : `${catKo} · PP ${pp}/${maxPp}`]),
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

  return el('div', { class: 'pk-subctrl' }, [header, grid]);
}

function renderBattleBag(slot, ctx, isWild) {
  const activeTab = ctx.bagTab || localBagTab;
  const allItems = normalizeBagItems(ctx);
  const filtered = allItems.filter((it) => matchesBagTab(it, activeTab));
  const disabled = Boolean(ctx.busy);

  const tabBar = el(
    'div',
    { class: 'pk-bag-tabs' },
    BAG_TABS.map((t) =>
      el('button', {
        type: 'button',
        class: `pk-btn pk-btn-sm ${activeTab === t.id ? 'is-active' : ''}`,
        onClick: () => {
          localBagTab = t.id;
          if (typeof ctx.onSetBagTab === 'function') ctx.onSetBagTab(t.id);
          else renderControls(slot, { ...ctx, bagTab: t.id });
        },
      }, [t.label]),
    ),
  );

  // The item used last in a battle, one tap away on every tab.
  const recent = allItems.find((it) => it.slug === ctx.recentItem);
  const recentBlocked = recent?.pocket === 'balls' && !isWild;
  const header = el('div', { class: 'pk-subctrl-head' }, [
    tabBar,
    recent && !recentBlocked ? el('button', {
      type: 'button',
      class: 'pk-btn pk-btn-sm pk-bag-recent',
      disabled,
      title: '최근에 쓴 도구 바로 쓰기',
      dataset: { pkBagRecent: recent.slug },
      onClick: () => ctx.onBattleAction?.({ type: 'item', itemSlug: recent.slug, slug: recent.slug }),
    }, [
      getItemIcon(recent) ? el('img', { class: 'pk-bag-icon', src: getItemIcon(recent), alt: '' }) : null,
      el('span', {}, [`최근 ${recent.nameKo} ×${recent.count}`]),
    ]) : null,
    el('button', {
      type: 'button',
      class: 'pk-btn pk-btn-sm',
      onClick: () => ctx.onSetSubView?.('root'),
    }, ['← 뒤로']),
  ]);

  if (!filtered.length) {
    return el('div', { class: 'pk-subctrl' }, [
      header,
      el('p', { class: 'pk-ctrl-empty' }, ['이 칸에 사용할 수 있는 도구가 없어요.']),
    ]);
  }

  const list = el(
    'div',
    { class: 'pk-bag-list' },
    filtered.map((item) => {
      const iconUrl = getItemIcon(item);
      const isBall = activeTab === 'balls';
      const ballBlocked = isBall && !isWild;
      return el(
        'button',
        {
          type: 'button',
          class: 'pk-btn pk-bag-item',
          disabled: disabled || ballBlocked,
          title: ballBlocked ? '트레이너의 포켓몬은 잡을 수 없어요' : (item.effectKo || ''),
          onClick: () => ctx.onBattleAction?.({ type: 'item', itemSlug: item.slug, slug: item.slug }),
        },
        [
          iconUrl
            ? el('img', { class: 'pk-bag-icon', src: iconUrl, alt: '', loading: 'lazy' })
            : el('span', { class: 'pk-bag-icon pk-bag-icon-empty' }),
          el('div', { class: 'pk-bag-info' }, [
            el('div', { class: 'pk-bag-name-row' }, [
              el('strong', {}, [item.nameKo || item.slug]),
              el('span', { class: 'pk-bag-qty' }, [`×${item.count}`]),
            ]),
            el('span', { class: 'pk-bag-eff' }, [
              ballBlocked ? '트레이너 배틀 사용 불가' : (item.effectKo || item.category || ''),
            ]),
          ]),
        ],
      );
    }),
  );

  return el('div', { class: 'pk-subctrl' }, [header, list]);
}

function renderBattleParty(ctx) {
  const party = resolveParty(ctx);
  const activeIdx = resolveActiveIndex(ctx);
  const forced = Boolean(ctx.forcedSwitch || ctx.battle?.forcedSwitch);
  const disabled = Boolean(ctx.busy);

  const header = el('div', { class: 'pk-subctrl-head' }, [
    el('strong', { class: 'pk-subctrl-title' }, [
      forced ? '교체할 포켓몬 선택' : '포켓몬 교체',
    ]),
    forced
      ? el('span', { class: 'pk-cost-hint' }, ['필수 교체'])
      : el('button', {
        type: 'button',
        class: 'pk-btn pk-btn-sm',
        onClick: () => ctx.onSetSubView?.('root'),
      }, ['← 뒤로']),
  ]);

  const grid = el(
    'div',
    { class: 'pk-party-grid' },
    party.slice(0, 6).map((mon, idx) => {
      const sp = lookupSpecies(ctx.db, mon);
      const maxHp = Math.max(1, Math.round(Number(mon?.maxHp ?? mon?.stats?.hp ?? 1)));
      const hp = Math.max(0, Math.min(maxHp, Math.round(Number(mon?.hp ?? maxHp))));
      const pct = Math.max(0, Math.min(100, (hp / maxHp) * 100));
      const fainted = hp <= 0 || Boolean(mon?.fainted) || mon?.status === 'fnt';
      const status = fainted ? 'fnt' : (mon?.status ? String(mon.status).toLowerCase() : null);
      const isActive = idx === activeIdx;
      const boxUrl = sp ? getPokemonSprite(sp, 'box', mon.shiny === true) : '';
      const name = mon?.nickname || mon?.nameKo || sp?.nameKo || '포켓몬';

      return el(
        'button',
        {
          type: 'button',
          class: `pk-btn pk-party-btn ${isActive ? 'is-active' : ''} ${fainted ? 'is-fainted' : ''}`,
          disabled: disabled || isActive || fainted,
          onClick: () => ctx.onBattleAction?.({ type: 'switch', index: idx }),
        },
        [
          boxUrl
            ? el('img', { class: 'pk-party-icon', src: boxUrl, alt: '' })
            : el('span', { class: 'pk-party-icon' }),
          el('div', { class: 'pk-party-info' }, [
            el('div', { class: 'pk-party-top' }, [
              el('span', { class: 'pk-party-name' }, [name]),
              el('span', { class: 'pk-party-lv' }, [`Lv.${mon?.level ?? mon?.lv ?? 1}`]),
            ]),
            el('div', { class: 'pk-hp-track pk-hp-track-sm' }, [
              el('div', {
                class: 'pk-hp-fill',
                style: { width: `${pct.toFixed(1)}%`, backgroundColor: hpColor(pct) },
              }),
            ]),
            el('div', { class: 'pk-party-bottom' }, [
              el('span', { class: 'pk-party-hp' }, [`${hp}/${maxHp}`]),
              status
                ? el('span', { class: `pk-status-chip pk-status-${status === 'tox' ? 'psn' : status}` }, [
                  STATUS_LABELS[status] || status,
                ])
                : isActive
                  ? el('span', { class: 'pk-active-tag' }, ['출전 중'])
                  : null,
            ]),
          ]),
        ],
      );
    }),
  );

  return el('div', { class: 'pk-subctrl' }, [header, grid]);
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
  else if (subView === 'bag') panel.appendChild(renderBattleBag(slot, ctx, isWild));
  else if (subView === 'party') panel.appendChild(renderBattleParty(ctx));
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
    }, ['파이트에리어 / 재도전']),
    el('button', {
      type: 'button',
      class: 'pk-btn',
      disabled: Boolean(ctx.busy),
      onClick: () => ctx.onNext?.(),
    }, ['다음 단계 ▶']),
    centerButton(ctx, 'pk-btn-span-2'),
    renderDevRow(ctx, { skip: Boolean(ctx.devCanSkipBattle), wild: true }),
  ]);
}

function renderWhiteoutControls(ctx) {
  const msg = ctx.whiteoutMsg || '5 P 미만이어도 가까운 포켓몬센터에서 안전하게 회복해 줘요.';
  return el('div', { class: 'pk-ctrl-panel pk-ctrl-whiteout' }, [
    el('p', { class: 'pk-ctrl-hint' }, [msg]),
    el('button', {
      type: 'button',
      class: 'pk-btn pk-btn-primary pk-btn-lg',
      disabled: Boolean(ctx.busy),
      onClick: () => (ctx.onWhiteoutRecover ? ctx.onWhiteoutRecover() : ctx.onCenter?.()),
    }, ['포켓몬센터로 이동하기']),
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
  const key = mode === 'battle' ? `battle:${forced ? 'party' : (ctx.subView || 'root')}` : String(mode);
  const prevKey = slot.dataset.pkCtl || '';
  slot.dataset.pkCtl = key;
  const fade = Boolean(node) && prevKey !== '' && prevKey !== key && slot.childElementCount > 0 && !quickControls(slot);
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

/** Test hook / reduced motion / speed mode: panels swap without the fade. */
function quickControls(slot) {
  const win = slot.ownerDocument?.defaultView;
  if (!win || win.__pkFastAnim) return true;
  if (slot.closest?.('.pk-root')?.classList.contains('is-speed')) return true;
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
