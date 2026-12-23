// 포켓몬 신오지방 — 오버레이 메뉴 & 모달 UI 모듈
// Daily Cards TASTE.md 기준: 무채색·둥근 평면 카드, 1px 테두리, 다크모드 옅은 회색, 도트 스프라이트 선명하게.

import { hasNationalDex } from '../engine/state.mjs';
import {
  buyFacilityItem,
  claimFlowerBerry,
  deleteMonMove,
  evaluatePokedex,
  getLearnablePastMoves,
  massageMon,
  remindMove,
  renameMon,
  restoreFossil,
  withJosa,
} from '../engine/story.mjs';
import { collectDaycareEgg, depositToDaycare, getDaycareStatus, withdrawFromDaycare } from '../engine/daycare.mjs';
import { ROTOM_FORMS, changeRotomForm, claimGift, isGiftClaimed, isRotom } from '../engine/gifts.mjs';
import { habitatLines } from './habitats.mjs';
import { TM_PRICE, buyMachine } from '../engine/machines.mjs';
import { FACILITIES, FACILITY_IDS, PRINT_KO } from '../engine/frontier.mjs';
import { TRAINER_IDS } from '../engine/battleground.mjs';
import { resortSummary } from '../engine/resort.mjs';
import { createPkSwitch } from './stage.mjs';
import { createTownMapView } from './town_map.mjs';
import {
  TYPE_COLORS,
  STAT_META,
  CATEGORY_KO,
  assetUrl,
  el,
  scrollChildIntoView,
  iconLock,
  makeImg,
  trainerImg,
  itemImg,
  getSpeciesMap,
  getSpecies,
  getSinnohOrder,
  getMove,
  getItem,
  getAbility,
  getRules,
  getTypeKo,
  typePill,
  statusPill,
  genderBadge,
  monKey,
  monName,
  monHp,
  hpFillClass,
  shinyStar,
  isEggMon,
  lvText,
  monSprite,
  normalizeMoves,
  toSet,
  getBadgeCount,
  hasBadge,
  isHmUnlocked,
  getDexSets,
  getWonBattles,
  getTotalTurns,
  getPointsSpent,
  getMoney,
  formatMoney,
  getParty,
  getPlayerGender,
  getPlayerName,
  regionNameKo,
  createModal,
  createNotice,
  typeIcon,
  fluidSprite,
} from './menu_kit.mjs';
import { buildTmPocket } from './pt_bag.mjs';

// Every screen keeps being imported from here, whichever module draws it.
export {
  ensureMenuStyles,
  removeMenuStyles,
  el,
  makeImg,
  itemImg,
  getSpecies,
  getMove,
  getItem,
  getTypeKo,
  typePill,
  genderBadge,
  monName,
  monHp,
  hpBar,
  shinyStar,
  isEggMon,
  lvText,
  monSprite,
  normalizeMoves,
  getMoney,
  formatMoney,
  createModal,
  createNotice,
  typeBadge,
} from './menu_kit.mjs';
export {
  renderBag,
} from './pt_bag.mjs';
export {
  renderParty,
} from './pt_party.mjs';
export {
  renderPokemonDetail,
} from './pt_detail.mjs';
export {
  renderPCBox,
} from './pt_pc.mjs';

// assets/ui/badge_case.png (256x192) 각 음각 홈의 실측 중심 좌표
const BADGE_SLOTS = [
  { x: 44, y: 60, w: 42 },
  { x: 100, y: 60, w: 44 },
  { x: 156, y: 60, w: 44 },
  { x: 212, y: 60, w: 42 },
  { x: 44, y: 116, w: 44 },
  { x: 100, y: 116, w: 42 },
  { x: 156, y: 116, w: 42 },
  { x: 212, y: 116, w: 42 },
];

const STARTER_FLAVOR = {
  '387': '단단한 등껍질과 높은 내구력을 지닌 풀 타입 파트너',
  '390': '민첩한 스피드와 강력한 격투·불꽃 기술의 어태커',
  '393': '강철 타입으로 진화해 탄탄한 상성을 자랑하는 파트너',
};

// ---------------------------------------------------------------------------
// 1. Region Hub
// ---------------------------------------------------------------------------

export function renderRegionHub(regions, saveState, {
  onSelectRegion,
  onClose,
  allowClose = true,
  currentRegionId = null,
  onResetRegion,
  onResetAll,
} = {}) {
  const list = Array.isArray(regions) ? regions : (regions?.regions || []);
  const grid = el('div', { className: 'pk-region-grid' });

  for (const r of list) {
    const rState = saveState?.regions?.[r.id] || (saveState?.regionId === r.id ? saveState : null);
    const playable = Boolean(r.playable);
    const badgeCount = playable ? getBadgeCount(rState) : 0;
    const dexCaught = playable ? getDexSets(rState).caught.size : 0;
    const started = Boolean(rState && (getParty(rState).length > 0 || rState.started || rState.currentStageId));
    const cleared = Boolean(rState?.championCleared);

    const card = el('div', {
      className: `pk-region-card ${playable ? 'is-active' : 'is-locked'}`,
    }, [
      el('div', { className: 'pk-row-between' }, [
        el('div', { className: 'pk-row', style: { gap: '6px' } }, [
          !playable ? el('span', { className: 'pk-muted', style: { display: 'inline-flex' } }, iconLock(14)) : null,
          el('strong', { text: r.nameKo || r.id, style: { fontSize: '15px' } }),
        ]),
        el('span', {
          className: `pk-pill ${cleared ? 'pk-pill-good' : ''}`,
          text: playable ? (cleared ? '챔피언 클리어!' : `${r.gen}세대`) : '준비 중',
        }),
      ]),
      el('div', { className: 'pk-xs pk-muted', text: r.subtitle || '' }),
      playable
        ? el('div', { className: 'pk-region-stats' }, [
            el('span', null, ['배지 ', el('strong', { text: `${badgeCount}/${r.totalBadges || 8}` })]),
            el('span', null, ['도감 ', el('strong', { text: `${dexCaught}/210` })]),
          ])
        : el('div', { className: 'pk-xs pk-muted', text: `${r.gen}세대 지방 · 업데이트 예정` }),
      el('button', {
        type: 'button',
        className: `pk-btn pk-btn-sm ${playable ? 'pk-btn-primary' : ''}`,
        style: { marginTop: 'auto', width: '100%' },
        disabled: !playable,
        text: playable ? (started ? '모험 계속하기' : '신오 모험 시작') : '준비 중',
        onClick: playable ? () => onSelectRegion?.(r.id) : undefined,
      }),
    ]);
    grid.appendChild(card);
  }

  const note = el('div', {
    className: 'pk-note',
    text: '지방을 클리어한 뒤 다른 지방으로 떠나면 처음부터 다시 키우며, 해당 지방 챔피언을 꺾으면 이전 지방 포켓몬을 꺼내 쓸 수 있어요.',
  });

  const { backdrop } = createModal({
    name: 'region-hub',
    title: '지방 선택',
    subtitle: '포켓몬 모험 허브',
    size: 'pk-modal-lg',
    allowClose,
    onClose,
    bodyChildren: [note, grid],
    footChildren: [buildResetZone(list, saveState, { currentRegionId, onResetRegion, onResetAll })],
  });
  return backdrop;
}

/** Hub footer: reset this region / reset everything, each behind a two-step confirmation. */
function buildResetZone(list, saveState, { currentRegionId, onResetRegion, onResetAll } = {}) {
  const zone = el('div', { className: 'pk-reset-zone' });
  const regionId = currentRegionId && saveState?.regions?.[currentRegionId] ? currentRegionId : null;
  const regionName = regionId
    ? ((list.find((r) => r.id === regionId) || {}).nameKo || regionNameKo(regionId))
    : '';
  let busy = false;

  const btn = (text, kind, onClick, cls = '') => el('button', {
    type: 'button',
    className: `pk-btn pk-btn-sm ${cls}`.trim(),
    dataset: { pkReset: kind },
    text,
    onClick,
  });

  function show(step, target) {
    if (step === 0) {
      zone.replaceChildren(
        el('span', { className: 'pk-xs pk-muted pk-reset-text', text: '초기화는 게임 진행만 지워요. 카드 학습 기록과 학습 포인트는 그대로예요.' }),
        el('div', { className: 'pk-reset-actions' }, [
          el('button', {
            type: 'button',
            className: 'pk-btn pk-btn-sm',
            dataset: { pkReset: 'region' },
            disabled: !regionId || typeof onResetRegion !== 'function',
            text: '현재 지방 초기화',
            onClick: () => show(1, 'region'),
          }),
          el('button', {
            type: 'button',
            className: 'pk-btn pk-btn-sm',
            dataset: { pkReset: 'all' },
            disabled: typeof onResetAll !== 'function',
            text: '전체 초기화',
            onClick: () => show(1, 'all'),
          }),
        ]),
      );
      return;
    }
    const what = target === 'region'
      ? `${regionName}의 포켓몬·배지·도구·스토리 진행`
      : '모든 지방의 진행과 전국 PC의 포켓몬';
    if (step === 1) {
      zone.replaceChildren(
        el('span', { className: 'pk-xs pk-reset-text', text: `${what}을 처음 상태로 되돌릴까요?` }),
        el('div', { className: 'pk-reset-actions' }, [
          btn('취소', 'cancel', () => show(0)),
          btn('계속', 'next', () => show(2, target)),
        ]),
      );
      return;
    }
    // Step 2 swaps the button order, so a double click on "계속" lands on "취소", never on the reset.
    zone.replaceChildren(
      el('span', { className: 'pk-xs pk-reset-text pk-reset-warn', text: `정말 초기화할까요? ${target === 'region' ? regionName : '전체'} 초기화는 되돌릴 수 없어요.` }),
      el('div', { className: 'pk-reset-actions' }, [
        btn('초기화하기', 'confirm', () => {
          if (busy) return;
          busy = true;
          if (target === 'region') onResetRegion?.(regionId);
          else onResetAll?.();
        }, 'pk-btn-danger'),
        btn('취소', 'cancel', () => show(0)),
      ]),
    );
  }

  show(0);
  return zone;
}

// ---------------------------------------------------------------------------
// 2. Starter Picker
// ---------------------------------------------------------------------------

export function renderStarterPicker(db, { onPick, onClose } = {}) {
  const starterIds = db?.pokedex?.starters || ['387', '390', '393'];
  let gender = 'male';
  let customName = false;
  let playerName = '광휘';
  let selectedKey = starterIds[0];

  const nameInput = el('input', {
    type: 'text',
    className: 'pk-input',
    maxlength: 12,
    value: playerName,
    placeholder: '주인공 이름 (최대 12자)',
    'aria-label': '주인공 이름',
    onInput: (e) => {
      playerName = e.target.value;
      customName = true;
    },
  });

  const maleBtn = el('button', {
    type: 'button',
    className: 'pk-gender-btn is-selected',
    onClick: () => setGender('male'),
  }, [
    trainerImg('male_front', '광휘', 64),
    el('div', { className: 'pk-stack', style: { gap: '2px' } }, [
      el('strong', { text: '남자 주인공 (광휘)' }),
      el('span', { className: 'pk-xs pk-muted', text: '신오지방 트레이너' }),
    ]),
  ]);

  const femaleBtn = el('button', {
    type: 'button',
    className: 'pk-gender-btn',
    onClick: () => setGender('female'),
  }, [
    trainerImg('female_front', '빛나', 64),
    el('div', { className: 'pk-stack', style: { gap: '2px' } }, [
      el('strong', { text: '여자 주인공 (빛나)' }),
      el('span', { className: 'pk-xs pk-muted', text: '신오지방 트레이너' }),
    ]),
  ]);

  function setGender(next) {
    gender = next;
    maleBtn.classList.toggle('is-selected', gender === 'male');
    femaleBtn.classList.toggle('is-selected', gender === 'female');
    if (!customName || playerName.trim() === '' || playerName === '광휘' || playerName === '빛나') {
      playerName = gender === 'female' ? '빛나' : '광휘';
      nameInput.value = playerName;
      customName = false;
    }
  }

  const starterCards = new Map();
  const starterGrid = el('div', { className: 'pk-starter-grid' });

  for (const key of starterIds) {
    const sp = getSpecies(db, key);
    if (!sp) continue;
    const bs = sp.baseStats || {};
    const statRows = STAT_META.map(([statKey, label]) => {
      const val = Number(bs[statKey] || 0);
      return el('div', { className: 'pk-mini-stat-row' }, [
        el('span', { className: 'pk-muted', text: label }),
        el('div', { className: 'pk-bar-track', style: { height: '5px' } }, [
          el('div', {
            className: 'pk-bar-fill',
            style: {
              width: `${Math.min(100, Math.round((val / 100) * 100))}%`,
              backgroundColor: TYPE_COLORS[sp.types?.[0]] || 'var(--brand)',
            },
          }),
        ]),
        el('span', { text: String(val), style: { textAlign: 'right' } }),
      ]);
    });

    const card = el('button', {
      type: 'button',
      className: `pk-starter-card ${key === selectedKey ? 'is-selected' : ''}`,
      onClick: () => {
        selectedKey = key;
        for (const [k, node] of starterCards) node.classList.toggle('is-selected', k === selectedKey);
      },
    }, [
      makeImg(sp.sprites?.front || `pokemon/front/${key}.png`, sp.nameKo, { size: 88, pixel: true }),
      el('strong', { text: sp.nameKo, style: { fontSize: '15px' } }),
      el('div', { className: 'pk-row', style: { justifyContent: 'center', gap: '4px' } }, (sp.types || []).map((t) => typePill(db, t))),
      el('div', { className: 'pk-xs pk-muted', text: STARTER_FLAVOR[key] || '' }),
      el('div', { className: 'pk-mini-stats' }, statRows),
    ]);
    starterCards.set(key, card);
    starterGrid.appendChild(card);
  }

  const confirmBtn = el('button', {
    type: 'button',
    className: 'pk-btn pk-btn-primary',
    text: '이 파트너와 모험 시작!',
    onClick: () => {
      const cleanName = (playerName || '').trim().slice(0, 12) || (gender === 'female' ? '빛나' : '광휘');
      onPick?.({ starterKey: selectedKey, gender, playerName: cleanName });
    },
  });

  const { backdrop } = createModal({
    name: 'starter-picker',
    title: '마박사의 가방 · 파트너 선택',
    subtitle: '신오지방 시작',
    size: 'pk-modal-lg',
    allowClose: Boolean(onClose),
    onClose,
    bodyChildren: [
      el('div', { className: 'pk-card-sub pk-stack', style: { gap: '8px' } }, [
        el('div', { className: 'pk-row', style: { gap: '10px' } }, [
          trainerImg('rowan', '마박사', 52),
          el('div', { className: 'pk-stack', style: { gap: '2px', flex: '1', minWidth: '0' } }, [
            el('strong', { text: '모험을 떠날 준비를 하자꾸나!' }),
            el('span', { className: 'pk-xs pk-muted', text: '주인공 모습과 이름을 정하고, 첫 번째 파트너 포켓몬을 골라 보세요.' }),
          ]),
        ]),
        el('div', { className: 'pk-gender-row' }, [maleBtn, femaleBtn]),
        el('label', { className: 'pk-stack', style: { gap: '4px' } }, [
          el('span', { className: 'pk-xs pk-muted', text: '주인공 이름' }),
          nameInput,
        ]),
      ]),
      starterGrid,
    ],
    footChildren: [confirmBtn],
  });
  return backdrop;
}

// ---------------------------------------------------------------------------
// 3. Town Map (Fly)
// ---------------------------------------------------------------------------

export function renderTownMap(db, regionState, { onFly, onLead, onClose, leads = [], currentMapId = null, playerGender = null, devMode = false } = {}) {
  const rules = getRules(db);
  const flyHm = (rules.hms || []).find((h) => h.id === 'fly');
  const flyUnlocked = devMode || (flyHm ? isHmUnlocked(regionState, flyHm) : Boolean(regionState?.flyUnlocked));
  const visited = toSet(regionState?.visitedFlyIds || regionState?.visitedLocations || regionState?.visitedTowns || regionState?.unlockedFly);
  let currentId = String(regionState?.currentLocation || regionState?.currentFlyId || regionState?.flyId || '');
  if (!currentId && !devMode) {
    // Standing in a town hub counts as "here"; routes, gyms and dungeons stay flyable-to-town.
    const stageId = regionState?.currentStageId || regionState?.stageId;
    const stage = (db?.story?.stages || []).find((s) => s.id === stageId);
    if (stage?.type === 'town') currentId = String(stage.flyId || stage.unlockFly || '');
  }
  if (currentId) visited.add(currentId);

  const mapId = currentMapId
    || regionState?.currentFlyId
    || db?.world?.stageToMapId?.[regionState?.currentStageId || regionState?.stageId]
    || null;
  const view = createTownMapView({
    visited,
    currentId,
    currentMapId: mapId,
    playerGender: playerGender || getPlayerGender(regionState),
    flyUnlocked,
    devMode,
    onFly,
    leads,
    currentStageId: regionState?.currentFlyId ? '' : regionState?.stageId,
    onLead,
  });

  const { backdrop } = createModal({
    name: 'town-map',
    title: '타운맵 · 공중날기',
    subtitle: devMode ? 'DEV · 모든 지역' : '',
    size: 'pk-modal-md',
    onClose,
    bodyChildren: [
      // The fly status (locked / ready) is the banner at the top of the map view itself.
      !devMode && el('div', { className: 'pk-row-between pk-tmap-legend-row' }, [
        el('div', { className: 'pk-tmap-legend pk-xs pk-muted' }, [
          el('span', { className: 'pk-tmap-swatch is-red', 'aria-hidden': 'true' }),
          el('span', { className: 'pk-tmap-swatch is-blue', 'aria-hidden': 'true' }),
          el('span', { text: '방문' }),
          el('span', { className: 'pk-tmap-swatch is-green', 'aria-hidden': 'true' }),
          el('span', { text: '명소' }),
          el('span', { className: 'pk-tmap-swatch is-locked', 'aria-hidden': 'true' }),
          el('span', { text: '미방문' }),
        ]),
      ]),
      view,
    ],
  });
  return backdrop;
}

// ---------------------------------------------------------------------------
// 7. Pokedex (Sinnoh 210 + extra caught forms)
// ---------------------------------------------------------------------------

const GROWTH_KO = {
  slow: '느림',
  medium: '보통',
  fast: '빠름',
  'medium-slow': '조금 느림',
  'slow-then-very-fast': '불규칙',
  'fast-then-very-slow': '변동',
};

/** Official category (e.g. 어린잎포켓몬); falls back to the rarity class. */
function dexClassKo(sp) {
  if (sp?.genusKo) return sp.genusKo;
  if (sp?.isMythical) return '환상의 포켓몬';
  if (sp?.isLegendary) return '전설의 포켓몬';
  return '일반 포켓몬';
}

function evolutionHint(db, rule) {
  const parts = [];
  if (rule.gender) parts.push(rule.gender === 'female' ? '암컷' : '수컷');
  if (rule.timeOfDay) parts.push(rule.timeOfDay === 'day' ? '낮(04~20시)' : '밤(20~04시)');
  if (rule.happiness) parts.push('친밀도 ' + rule.happiness + ' 이상');
  if (rule.knownMove) parts.push(getMove(db, rule.knownMove).nameKo + ' 습득');
  if (rule.heldItem) parts.push(getItem(db, rule.heldItem).nameKo + ' 지니기');
  if (rule.partyKey) parts.push(getSpecies(db, rule.partyKey).nameKo + ' 동행');
  if (rule.stageId) parts.push(db.story?.stages.find(s => s.id === rule.stageId)?.locationKo);
  if (rule.trigger === 'use-item') parts.push(getItem(db, rule.item).nameKo + ' 사용');
  else parts.push(rule.minLevel ? 'Lv.' + rule.minLevel + ' 이상' : '레벨업');
  return parts.filter(Boolean).join(' · ');
}

/** Fallback entry for species without an official text, composed only from recorded data (types, abilities, evolution, capture rate). */
function dexSummaryKo(db, sp) {
  const types = (sp.types || []).map((t) => getTypeKo(db, t)).join('·');
  const abilities = (sp.abilities || []).map((slug) => getAbility(db, slug)?.nameKo || slug).join(' / ');
  const parts = [`${types} 타입 포켓몬.`];
  if (abilities) parts.push(`특성은 ${abilities}.`);
  const evos = (sp.evolutions || []).map((ev) => {
    const to = getSpecies(db, ev.toKey)?.nameKo;
    if (!to) return null;
    if (ev.item) return `${withJosa(getItem(db, ev.item)?.nameKo || ev.item, '으로', '로')} ${to}`;
    if (ev.minLevel) return `Lv.${ev.minLevel}에 ${to}`;
    if (ev.happiness) return `친밀도가 높으면 ${to}`;
    return `특수한 조건으로 ${to}`;
  }).filter(Boolean);
  parts.push(evos.length ? `${withJosa(evos.join(', '), '으로', '로')} 진화한다.` : '더 진화하지 않는다.');
  parts.push(`포획률 ${sp.captureRate ?? '-'} · 성장 ${GROWTH_KO[sp.growthRate] || sp.growthRate || '-'}.`);
  return parts.join(' ');
}

/** Species met or owned as shiny (`rs.shinySeen` is recorded when a shiny shows up in battle). */
function getShinyKeys(regionState) {
  const owned = [
    ...getParty(regionState),
    ...(regionState?.boxes || []).flat(),
    ...(regionState?.activeBattle?.enemySide?.team || []),
  ].filter((m) => m?.shiny === true).map(monKey);
  return new Set([...(regionState?.shinySeen || []).map(String), ...owned]);
}

/** Every bundled species (232, forms included) in National Dex order; the base form comes before its other forms. */
function getNationalOrder(db) {
  return Object.entries(getSpeciesMap(db))
    .map(([key, sp]) => ({ key, dexId: Number(sp?.dexId) || 9999, base: key === String(sp?.dexId) ? 0 : 1 }))
    .sort((a, b) => a.dexId - b.dexId || a.base - b.base || a.key.localeCompare(b.key))
    .map((e) => e.key);
}

// Session-only: the Pokédex opens on the list that was open last.
const dexMemory = { mode: 'sinnoh' };

export function renderPokedex(db, regionState, { devMode = false, onClose } = {}) {
  const { seen, caught } = getDexSets(regionState);
  const shinyKeys = getShinyKeys(regionState);
  let shinyView = false;
  const national = hasNationalDex(regionState, devMode);
  const sinnohOrder = getSinnohOrder(db);
  const nationalOrder = national ? getNationalOrder(db) : [];
  let dexMode = national && dexMemory.mode === 'national' ? 'national' : 'sinnoh';
  const keysFor = (m) => (m === 'national' ? nationalOrder : sinnohOrder);
  let allKeys = keysFor(dexMode);

  let filter = 'all';
  let query = '';
  let selectedKey = allKeys.find((k) => seen.has(k)) || allKeys[0] || null;

  const countFor = (m) => {
    const keys = keysFor(m);
    return {
      seen: keys.filter((k) => seen.has(k)).length,
      caught: keys.filter((k) => caught.has(k)).length,
      total: keys.length || (m === 'national' ? 232 : 210),
    };
  };
  const ballUrl = `url("${assetUrl('ui/party/member_ball.png')}")`;
  const dexLabel = (m) => (m === 'national' ? '전국 도감' : '신오 도감');
  const subtitleFor = (m) => {
    const c = countFor(m);
    return `발견 ${c.seen} / ${c.total} · 포획 ${c.caught} / ${c.total}`;
  };

  const searchInput = el('input', {
    type: 'search',
    className: 'pk-input',
    placeholder: '이름 또는 번호 검색 (예: 모부기, Garchomp, 1)',
    'aria-label': '도감 검색',
    onInput: (e) => {
      query = e.target.value.trim().toLowerCase();
      renderList();
    },
  });

  const filterBar = el('div', { className: 'pk-tabs' });
  const listEl = el('div', { className: 'pk-dexx-list' });
  const detailEl = el('div', { className: 'pk-dexx-detail' });
  const rowByKey = new Map();

  const FILTERS = [
    ['all', '전체'],
    ['seen', '발견'],
    ['caught', '포획'],
    ['unseen', '미발견'],
  ];

  function renderFilters() {
    filterBar.replaceChildren(...FILTERS.map(([id, label]) =>
      el('button', {
        type: 'button',
        className: `pk-tab ${filter === id ? 'is-active' : ''}`,
        text: label,
        onClick: () => {
          filter = id;
          renderFilters();
          renderList();
        },
      }),
    ));
  }

  function selectKey(key, { reveal = false } = {}) {
    rowByKey.get(selectedKey)?.classList.remove('is-selected');
    selectedKey = key;
    shinyView = false;
    const row = rowByKey.get(key);
    row?.classList.add('is-selected');
    if (reveal && row) scrollChildIntoView(listEl, row);
    renderDetail();
  }

  function renderDetail() {
    detailEl.replaceChildren();
    const key = selectedKey;
    const sp = getSpecies(db, key);
    if (!sp) {
      detailEl.appendChild(el('div', { className: 'pk-empty', text: '도감 항목을 선택하세요.' }));
      return;
    }
    const isCaught = caught.has(key);
    const isSeen = seen.has(key);
    const noText = dexMode === 'sinnoh' && sp.sinnohNo
      ? `No.${String(sp.sinnohNo).padStart(3, '0')}`
      : `전국 No.${String(sp.dexId).padStart(3, '0')}`;
    const known = isSeen || isCaught;

    const canShiny = known && (devMode || shinyKeys.has(String(key)));
    const shinyOn = canShiny && shinyView;
    const places = known ? habitatLines(db, regionState, key) : [];

    const stage = el('div', { className: `pk-dexx-stage ${known && !isCaught && !shinyOn ? 'is-seen' : ''}`, dataset: { pkDexShiny: shinyOn ? '1' : null } }, [
      shinyOn ? el('span', { className: 'pk-shiny-star pk-dexx-shinymark', 'aria-hidden': 'true', text: '★' }) : null,
      known
        ? fluidSprite(monSprite(db, { key, shiny: shinyOn }, 'front', 96), 'pk-dexx-big')
        : fluidSprite(makeImg('ui/pokedex/unseen_icon.png', '미발견', { size: 64, pixel: true }), 'pk-dexx-unseen'),
    ]);

    const head = el('div', { className: 'pk-dexx-head' }, [
      el('div', { className: 'pk-row-between', style: { gap: '6px' } }, [
        el('span', { className: 'pk-dexx-no', text: noText }),
        el('span', {
          className: `pk-pill ${isCaught ? 'pk-pill-good' : ''}`,
        }, [
          isCaught ? el('span', { className: 'pk-ball-mark pk-px', 'aria-hidden': 'true', style: { backgroundImage: ballUrl } }) : null,
          el('span', { text: isCaught ? '포획' : known ? '발견' : '미발견' }),
        ]),
      ]),
      el('strong', { className: 'pk-dexx-name', text: known ? `${sp.nameKo}${sp.formKo ? ` (${sp.formKo})` : ''}` : '???' }),
      el('span', { className: 'pk-xs pk-muted', text: known ? (sp.nameEn || '') : '아직 발견하지 못한 포켓몬이에요.' }),
      el('div', { className: 'pk-row', style: { gap: '4px' } }, known ? (sp.types || []).map((t) => typePill(db, t)) : []),
      canShiny
        ? el('button', {
            type: 'button',
            className: 'pk-btn pk-btn-sm pk-dexx-shinybtn',
            'aria-pressed': String(shinyOn),
            dataset: { pkDex: 'shiny' },
            text: shinyOn ? '★ 이로치 보는 중' : '★ 이로치 보기',
            onClick: () => {
              shinyView = !shinyView;
              renderDetail();
            },
          })
        : null,
    ]);

    const facts = el('div', { className: 'pk-dexx-facts' }, [
      ['분류', isCaught ? dexClassKo(sp) : '???'],
      ['키', isCaught ? `${sp.heightM ?? '-'} m` : '??? m'],
      ['몸무게', isCaught ? `${sp.weightKg ?? '-'} kg` : '??? kg'],
    ].map(([k, v]) => el('div', { className: 'pk-dexx-fact' }, [
      el('span', { className: 'pk-xs pk-muted', text: k }),
      el('strong', { text: v }),
    ])));

    const bs = sp.baseStats || {};
    const bst = STAT_META.reduce((s, [k]) => s + Number(bs[k] || 0), 0);
    const statsEl = el('div', { className: 'pk-dexx-stats' }, [
      el('div', { className: 'pk-row-between pk-xs' }, [
        el('strong', { text: '종족값' }),
        el('span', { className: 'pk-muted', text: isCaught ? `합계 ${bst}` : '포획하면 공개' }),
      ]),
      ...STAT_META.map(([k, label]) => {
        const val = Number(bs[k] || 0);
        return el('div', { className: 'pk-dexx-stat' }, [
          el('span', { className: 'pk-muted', text: label }),
          el('div', { className: 'pk-bar-track' }, [
            el('div', {
              className: 'pk-bar-fill',
              style: { width: isCaught ? `${Math.min(100, Math.round((val / 160) * 100))}%` : '0%', backgroundColor: 'var(--brand)' },
            }),
          ]),
          el('span', { className: 'pk-dexx-stat-val', text: isCaught ? String(val) : '?' }),
        ]);
      }),
    ]);

    const desc = el('p', {
      className: 'pk-dexx-desc',
      text: isCaught
        ? (sp.flavorKo || dexSummaryKo(db, sp))
        : known
          ? '포획하면 분류·종족값·진화 정보가 도감에 기록돼요.'
          : '만나면 모습과 타입이 도감에 기록돼요.',
    });

    const routes = new Map();
    for (const rule of (isCaught ? sp.evolutions || [] : [])) {
      if (!getSpecies(db, rule.toKey) || rule.trigger === 'trade' || rule.minBeauty) continue;
      if (!routes.has(rule.toKey)) routes.set(rule.toKey, []);
      routes.get(rule.toKey).push(evolutionHint(db, rule));
    }
    const evoRow = routes.size
      ? el('div', { className: 'pk-stack', style: { gap: '4px' } }, [...routes].map(([key, hints]) => el('button', {
          type: 'button', className: 'pk-btn pk-btn-sm', style: { flexWrap: 'wrap', whiteSpace: 'normal' },
          onClick: () => selectKey(key, { reveal: true }),
        }, [
          el('strong', { text: '→ ' + getSpecies(db, key).nameKo }),
          el('span', { className: 'pk-xs pk-muted', text: hints.join(' 또는 ') }),
        ])))
      : null;

    detailEl.append(
      el('div', { className: 'pk-dexx-top' }, [stage, head]),
      facts,
      el('section', { className: 'pk-dexx-habitat', 'aria-label': '출현 지역과 획득 방법' }, [
        el('strong', { text: '출현 지역 · 획득 방법' }),
        ...(known ? places : ['발견하면 출현 정보를 볼 수 있어요.']).map(text => el('span', { text })),
      ]),
      statsEl,
      desc,
    );
    if (evoRow) detailEl.appendChild(evoRow);
  }

  function renderList() {
    listEl.replaceChildren();
    rowByKey.clear();
    const filtered = allKeys.filter((key) => {
      const sp = getSpecies(db, key);
      if (!sp) return false;
      const isCaught = caught.has(key);
      const isSeen = seen.has(key);
      if (filter === 'seen' && !isSeen) return false;
      if (filter === 'caught' && !isCaught) return false;
      if (filter === 'unseen' && isSeen) return false;
      if (!query) return true;
      const noStr = dexMode === 'sinnoh' && sp.sinnohNo ? String(sp.sinnohNo) : String(sp.dexId || '');
      const matchSeen = isSeen && (
        (sp.nameKo || '').toLowerCase().includes(query) ||
        (sp.nameEn || '').toLowerCase().includes(query)
      );
      return matchSeen || noStr.includes(query) || noStr.padStart(3, '0').includes(query);
    });

    if (!filtered.length) {
      listEl.appendChild(el('div', { className: 'pk-empty', text: '조건에 맞는 포켓몬이 없어요.' }));
      return;
    }

    for (const key of filtered) {
      const sp = getSpecies(db, key);
      const isCaught = caught.has(key);
      const isSeen = seen.has(key);
      const noText = String(dexMode === 'sinnoh' && sp.sinnohNo ? sp.sinnohNo : sp.dexId).padStart(3, '0');
      const row = el('button', {
        type: 'button',
        className: `pk-dexx-row ${!isSeen ? 'is-unseen' : isCaught ? 'is-caught' : 'is-seen'} ${selectedKey === key ? 'is-selected' : ''}`,
        dataset: { pkDexKey: key },
        onClick: () => selectKey(key),
      }, [
        el('span', { className: 'pk-dexx-no', text: noText }),
        isSeen
          ? makeImg(sp.sprites?.box || `pokemon/box/${key}.png`, sp.nameKo, { size: 32, pixel: true })
          : makeImg('ui/pokedex/unseen_icon.png', '', { size: 24, pixel: true, cls: 'pk-dexx-row-unseen' }),
        el('span', { className: 'pk-dexx-row-name', text: isSeen ? sp.nameKo : '???' }),
        isCaught
          ? el('span', { className: 'pk-ball-mark pk-px', title: '포획함', role: 'img', 'aria-label': '포획함', style: { backgroundImage: ballUrl } })
          : null,
      ]);
      rowByKey.set(key, row);
      listEl.appendChild(row);
    }
  }

  const bannerEl = el('div', { className: 'pk-dexx-banner' });

  function setDexMode(next) {
    if (dexMode === next) return;
    dexMode = next;
    dexMemory.mode = next;
    allKeys = keysFor(dexMode);
    if (!allKeys.includes(selectedKey)) selectedKey = allKeys.find((k) => seen.has(k)) || allKeys[0] || null;
    shinyView = false;
    paintBanner();
    renderList();
    renderDetail();
    scrollChildIntoView(listEl, rowByKey.get(selectedKey));
  }

  function paintBanner() {
    const head = national
      ? el('div', { className: 'pk-dexx-modes', role: 'group', 'aria-label': '도감 종류' }, ['sinnoh', 'national'].map((m) => el('button', {
          type: 'button',
          className: `pk-dexx-mode ${dexMode === m ? 'is-active' : ''}`,
          'aria-pressed': String(dexMode === m),
          dataset: { pkDexMode: m },
          text: dexLabel(m),
          onClick: () => setDexMode(m),
        })))
      : el('strong', { text: '신오 도감' });
    bannerEl.replaceChildren(
      makeImg('ui/pokedex/banner.png', '', { size: 20, pixel: true }),
      head,
      // The seen / caught counts are in the window subtitle; they are not repeated here.
      ...(national ? [] : [el('span', { className: 'pk-dexx-lockhint', dataset: { pkDexLock: '1' } }, [iconLock(12), el('span', { text: '전당 등록 후 전국 도감 해금' })])]),
    );
    const titleEl = panel?.querySelector('.pk-modal-title');
    const subEl = panel?.querySelector('.pk-modal-sub');
    if (titleEl) titleEl.textContent = dexLabel(dexMode);
    if (subEl) subEl.textContent = subtitleFor(dexMode);
  }

  let panel = null;
  renderFilters();
  renderList();
  renderDetail();

  const modal = createModal({
    name: 'pokedex',
    title: dexLabel(dexMode),
    subtitle: subtitleFor(dexMode),
    size: 'pk-modal-lg',
    onClose,
    bodyChildren: [
      el('div', { className: 'pk-dexx-bar' }, [
        bannerEl,
        el('div', { className: 'pk-dexx-search' }, [searchInput]),
        filterBar,
      ]),
      el('div', { className: 'pk-dexx' }, [listEl, detailEl]),
    ],
  });
  panel = modal.panel;
  paintBanner();
  return modal.backdrop;
}

// ---------------------------------------------------------------------------
// 8. Trainer Card (8 Badges on authentic Pt Badge Case + HoF)
// ---------------------------------------------------------------------------

function cardRank(badgeCount, cleared) {
  if (cleared) return { cls: 'rank-black', label: '신오 챔피언' };
  if (badgeCount >= 8) return { cls: 'rank-gold', label: '골드 카드' };
  if (badgeCount >= 6) return { cls: 'rank-silver', label: '실버 카드' };
  if (badgeCount >= 3) return { cls: 'rank-bronze', label: '브론즈 카드' };
  return { cls: 'rank-normal', label: '도전자' };
}

/** Silver / gold commemorative print (`none` = not yet); styled by ui/frontier.mjs. */
export function printMedal(print) {
  const text = PRINT_KO[print] ? `${PRINT_KO[print]}프린트` : '아직 없음';
  return el('span', { className: `pk-fr-medal is-${print}` }, [el('i', { 'aria-hidden': 'true' }), text]);
}

/** Battle Frontier commemorative prints (hidden until the Frontier has been open to this player). */
function frontierPrints(regionState) {
  const f = regionState?.frontier;
  if (!f?.prints || !(regionState.championCleared || Object.values(f.best || {}).some(Boolean))) return null;
  return el('div', { className: 'pk-stack', style: { gap: '6px' }, dataset: { pkPrints: '1' } }, [
    el('strong', { text: '배틀프런티어 기념프린트', style: { fontSize: '14px' } }),
    el('div', { className: 'pk-fr-prints' }, FACILITY_IDS.map((id) => {
      const print = f.prints[id] || 'none';
      return el('div', { dataset: { pkPrint: `${id}:${print}` } }, [
        el('span', { className: 'pk-xs pk-muted', text: FACILITIES[id].nameKo }),
        printMedal(print),
      ]);
    })),
  ]);
}

/** Other Battle Zone records, one line each: `{ id, label, value, medal? }` (medal = text of a gold medal). */
function battleZoneRows(regionState) {
  const rows = [];
  const stamps = regionState?.battleground?.defeatedIds?.length || 0;
  if (regionState?.championCleared || stamps) {
    rows.push({ id: 'battleground', label: '승부처 도장', value: `${stamps}/${TRAINER_IDS.length}`, medal: stamps === TRAINER_IDS.length ? '올클리어 트로피' : '' });
  }
  const resort = resortSummary(regionState);
  if (resort?.villa) rows.push({ id: 'villa', label: '별장 가구', value: `${resort.placed}/${resort.total}` });
  if (resort) rows.push({ id: 'ribbons', label: '포켓몬 리본', value: `${resort.ribbons}개` });
  return rows;
}

function battleZoneSummary(regionState) {
  const rows = battleZoneRows(regionState);
  return rows.length ? el('div', { className: 'pk-stack', style: { gap: '6px' }, dataset: { pkZoneSummary: '1' } }, rows.map((r) => el('div', {
    className: 'pk-row-between pk-card-sub', style: { padding: '8px 12px' }, dataset: { pkZone: `${r.id}:${r.value}` },
  }, [
    el('strong', { text: r.label, style: { fontSize: '13px' } }),
    el('span', { className: 'pk-row', style: { gap: '8px' } }, [
      r.medal ? el('span', { className: 'pk-fr-medal is-gold' }, [el('i', { 'aria-hidden': 'true' }), r.medal]) : null,
      el('strong', { text: r.value, style: { fontSize: '13px', fontVariantNumeric: 'tabular-nums' } }),
    ]),
  ]))) : null;
}

export function renderTrainerCard(db, regionState, { onClose } = {}) {
  const badges = getRules(db).badges || [];
  const badgeCount = getBadgeCount(regionState);
  const cleared = Boolean(regionState?.championCleared);
  const rank = cardRank(badgeCount, cleared);
  const gender = getPlayerGender(regionState);
  const name = getPlayerName(regionState);
  const dexCaught = getDexSets(regionState).caught.size;

  const badgeCaption = el('div', { className: 'pk-xs pk-muted', style: { textAlign: 'center', minHeight: '18px' }, text: '배지를 눌러 관장 정보를 확인하세요.' });

  const badgeCase = el('div', { className: 'pk-badge-case' }, [
    makeImg('ui/badge_case.png', '신오 배지 케이스', { cls: 'pk-map-img', pixel: true }),
  ]);

  badges.slice(0, 8).forEach((badge, i) => {
    const slot = BADGE_SLOTS[i];
    if (!slot) return;
    const earned = hasBadge(regionState, badge);
    badgeCase.appendChild(el('button', {
      type: 'button',
      className: `pk-badge-slot-btn ${earned ? 'is-earned' : 'is-missing'}`,
      style: {
        left: `${(slot.x / 256) * 100}%`,
        top: `${(slot.y / 192) * 100}%`,
        width: `${(slot.w / 256) * 100}%`,
        height: `${(slot.w / 192) * 100}%`,
      },
      'aria-label': badge.nameKo,
      onClick: () => {
        badgeCaption.textContent = earned
          ? `${badge.nameKo} · ${badge.cityKo} 관장 ${badge.leaderNameKo}`
          : `미획득 배지 · ${badge.cityKo} 관장 ${badge.leaderNameKo} 격파 시 획득`;
      },
    }, [makeImg(badge.icon || `ui/badge_${badge.index}.png`, badge.nameKo, { pixel: true })]));
  });

  const stats = [
    ['보유 금액', formatMoney(getMoney(regionState))],
    ['승리 배틀', `${getWonBattles(regionState)}회`],
    ['총 배틀 턴', `${getTotalTurns(regionState)}턴`],
    ['사용 학습 포인트', `${getPointsSpent(regionState)} P`],
    ['도감 포획', `${dexCaught}종`],
    ['획득 배지', `${badgeCount}/8`],
  ];

  const cardEl = el('div', { className: `pk-tcard ${rank.cls}` }, [
    el('div', { className: 'pk-stack', style: { gap: '10px', minWidth: '0' } }, [
      el('div', { className: 'pk-row-between' }, [
        el('div', { className: 'pk-stack', style: { gap: '2px' } }, [
          el('strong', { text: name, style: { fontSize: '20px' } }),
          el('span', { className: 'pk-xs pk-muted', text: `${regionNameKo(regionState?.regionId || 'sinnoh')} · ${rank.label}` }),
        ]),
        el('span', { className: `pk-pill ${cleared ? 'pk-pill-good' : ''}`, text: cleared ? '챔피언' : '도전자' }),
      ]),
      el('div', { className: 'pk-tcard-stats' }, stats.map(([label, value]) =>
        el('div', { className: 'pk-stack', style: { gap: '1px' } }, [
          el('span', { className: 'pk-xs pk-muted', text: label }),
          el('strong', { text: value, style: { fontSize: '14px' } }),
        ]),
      )),
    ]),
    el('div', { style: { display: 'flex', justifyContent: 'center' } }, [
      trainerImg(gender === 'female' ? 'female_front' : 'male_front', name, 108),
    ]),
  ]);

  const rawHof = regionState?.hallOfFame || regionState?.hofHistory || regionState?.hof || [];
  const hofList = Array.isArray(rawHof) ? rawHof : [];
  const hofEl = el('div', { className: 'pk-stack', style: { gap: '8px' } }, [
    el('strong', { text: '전당 등록 기록', style: { fontSize: '14px' } }),
  ]);

  if (!hofList.length) {
    hofEl.appendChild(el('div', { className: 'pk-empty', text: '아직 전당 등록 기록이 없어요.' }));
  } else {
    hofList.slice().reverse().forEach((entry, idx) => {
      const partyArr = Array.isArray(entry) ? entry : (entry?.party || []);
      const rawDate = entry?.clearedAt || entry?.date || '';
      const formatted = typeof rawDate === 'number'
        ? new Date(rawDate).toLocaleDateString('ko-KR')
        : rawDate ? String(rawDate).slice(0, 10) : '';
      hofEl.appendChild(el('div', { className: 'pk-card-sub pk-stack', style: { gap: '6px' } }, [
        el('div', { className: 'pk-row-between pk-xs pk-muted' }, [
          el('strong', { text: `${hofList.length - idx}회차 챔피언`, style: { color: 'var(--ink)' } }),
          el('span', { text: formatted }),
        ]),
        el('div', { className: 'pk-row', style: { gap: '8px' } }, partyArr.map((mon) =>
          el('div', { className: 'pk-row', style: { gap: '4px' } }, [
            monSprite(db, mon, 'box', 32),
            el('span', { className: 'pk-xs', text: `${monName(db, mon)} Lv.${mon.level || 1}` }),
          ]),
        )),
      ]));
    });
  }

  const { backdrop } = createModal({
    name: 'trainer-card',
    title: '트레이너 카드',
    subtitle: `배지 ${badgeCount}/8`,
    size: 'pk-modal-md',
    onClose,
    bodyChildren: [
      cardEl,
      el('div', { className: 'pk-stack', style: { gap: '6px' } }, [
        el('strong', { text: '배지 케이스', style: { fontSize: '14px' } }),
        badgeCase,
        badgeCaption,
      ]),
      frontierPrints(regionState),
      battleZoneSummary(regionState),
      hofEl,
    ],
  });
  return backdrop;
}

// ---------------------------------------------------------------------------
// 9. Friendly Shop (Buy / Sell + Premier Ball x10 bonus)
// ---------------------------------------------------------------------------

/** Buy / sell panel shared by the Friendly Shop modal and the Pokémon Center's shop tab. */
function buildShopPanel(db, regionState, stock, { onBuy, onSell } = {}) {
  let tab = 'buy';
  const buyQtys = new Map();
  const sellQtys = new Map();

  const moneyEl = el('span', { className: 'pk-pill', text: `보유 금액: ${formatMoney(getMoney(regionState))}` });
  const tabsEl = el('div', { className: 'pk-tabs' });
  const listEl = el('div', { className: 'pk-item-list' });

  const buyEntries = (Array.isArray(stock) ? stock : [])
    .map((entry) => {
      const slug = typeof entry === 'string' ? entry : entry?.slug;
      const item = getItem(db, slug);
      if (!item) return null;
      const price = Number(entry?.price ?? item.buyPrice ?? 0);
      return price > 0 ? { slug, price, item } : null;
    })
    .filter(Boolean);

  /** Refreshes the list in place once the purchase/sale has been saved (the modal may be gone by then). */
  function afterTrade(result) {
    if (result && typeof result.then === 'function') {
      result.then(() => {
        if (listEl.isConnected) renderList();
      }, () => {});
    }
  }

  function renderTabs() {
    tabsEl.replaceChildren(
      el('button', {
        type: 'button',
        className: `pk-tab ${tab === 'buy' ? 'is-active' : ''}`,
        text: '구매',
        onClick: () => { tab = 'buy'; renderTabs(); renderList(); },
      }),
      el('button', {
        type: 'button',
        className: `pk-tab ${tab === 'sell' ? 'is-active' : ''}`,
        text: '판매',
        onClick: () => { tab = 'sell'; renderTabs(); renderList(); },
      }),
    );
  }

  function renderList() {
    listEl.replaceChildren();
    const money = getMoney(regionState);
    moneyEl.textContent = `보유 금액: ${formatMoney(money)}`;

    if (tab === 'buy') {
      if (!buyEntries.length) {
        listEl.appendChild(el('div', { className: 'pk-empty', text: '현재 구매 가능한 도구가 없어요.' }));
        return;
      }
      for (const { slug, price, item } of buyEntries) {
        if (item.mint && !listEl.querySelector('.pk-shop-mints')) {
          listEl.appendChild(el('div', { className: 'pk-ctrl-section-title pk-shop-mints', text: '이 마을에서 파는 성격 민트' }));
        }
        const qty = buyQtys.get(slug) || 1;
        const total = price * qty;
        const canAfford = money >= total;
        const ownedCount = Number(regionState?.bag?.[slug] || 0);
        const qtyGroup = el('div', { className: 'pk-qty-group' }, [1, 5, 10].map((n) =>
          el('button', {
            type: 'button',
            className: `pk-qty-btn ${qty === n ? 'is-active' : ''}`,
            text: String(n),
            onClick: () => { buyQtys.set(slug, n); renderList(); },
          }),
        ));

        listEl.appendChild(el('div', { className: 'pk-item-row' }, [
          itemImg(item, 36),
          el('div', { className: 'pk-item-info' }, [
            el('div', { className: 'pk-row', style: { gap: '6px' } }, [
              el('strong', { text: item.nameKo }),
              el('span', { className: 'pk-xs pk-muted', text: `${formatMoney(price)}` }),
              ownedCount > 0 ? el('span', { className: 'pk-xs pk-muted', text: `(보유 ${ownedCount})` }) : null,
            ]),
            el('span', { className: 'pk-xs pk-muted', text: item.effectKo || '' }),
            slug === 'poke-ball'
              ? el('span', { className: 'pk-xs', style: { color: 'var(--brand)', fontWeight: '600' }, text: '몬스터볼 10개 구매 시 프레미어볼 +1 증정!' })
              : null,
          ]),
          el('div', { className: 'pk-item-actions' }, [
            qtyGroup,
            el('button', {
              type: 'button',
              className: 'pk-btn pk-btn-sm pk-btn-primary',
              disabled: !canAfford || typeof onBuy !== 'function',
              text: canAfford ? `${formatMoney(total)} 구매` : `${formatMoney(total)} · 돈 부족`,
              onClick: () => afterTrade(onBuy?.(slug, qty, total)),
            }),
          ]),
        ]));
      }
      return;
    }

    const bag = regionState?.bag || {};
    const sellEntries = Object.entries(bag)
      .filter(([, count]) => Number(count) > 0)
      .map(([slug, count]) => {
        const item = getItem(db, slug);
        if (!item) return null;
        const unitSell = Number(item.sellPrice ?? Math.floor(Number(item.buyPrice || 0) / 2));
        return unitSell > 0 ? { slug, count: Number(count), unitSell, item } : null;
      })
      .filter(Boolean);

    if (!sellEntries.length) {
      listEl.appendChild(el('div', { className: 'pk-empty', text: '판매할 수 있는 도구가 없어요.' }));
      return;
    }

    for (const { slug, count, unitSell, item } of sellEntries) {
      const sel = sellQtys.get(slug) || 1;
      const qty = sel === 'all' ? count : Math.min(count, Number(sel));
      const total = unitSell * qty;
      const qtyGroup = el('div', { className: 'pk-qty-group' }, [
        [1, '1'],
        [5, '5'],
        ['all', '전체'],
      ].map(([v, label]) =>
        el('button', {
          type: 'button',
          className: `pk-qty-btn ${sel === v ? 'is-active' : ''}`,
          text: label,
          onClick: () => { sellQtys.set(slug, v); renderList(); },
        }),
      ));

      listEl.appendChild(el('div', { className: 'pk-item-row' }, [
        itemImg(item, 36),
        el('div', { className: 'pk-item-info' }, [
          el('div', { className: 'pk-row', style: { gap: '6px' } }, [
            el('strong', { text: item.nameKo }),
            el('span', { className: 'pk-pill', text: `×${count}` }),
          ]),
          el('span', { className: 'pk-xs pk-muted', text: `판매가 개당 ${formatMoney(unitSell)} (50%)` }),
        ]),
        el('div', { className: 'pk-item-actions' }, [
          qtyGroup,
          el('button', {
            type: 'button',
            className: 'pk-btn pk-btn-sm',
            disabled: typeof onSell !== 'function',
            text: `+${formatMoney(total)} 판매`,
            onClick: () => afterTrade(onSell?.(slug, qty, total)),
          }),
        ]),
      ]));
    }
  }

  renderTabs();
  renderList();
  return { moneyEl, tabsEl, listEl };
}

export function renderShop(db, regionState, stock, { onBuy, onSell, onClose } = {}) {
  const { moneyEl, tabsEl, listEl } = buildShopPanel(db, regionState, stock, { onBuy, onSell });

  const { backdrop } = createModal({
    name: 'shop',
    title: '프렌들리숍',
    size: 'pk-modal-lg',
    onClose,
    bodyChildren: [
      el('div', { className: 'pk-card-sub pk-row-between' }, [
        el('div', { className: 'pk-row', style: { gap: '10px' } }, [
          trainerImg('nurse', '간호순', 48),
          el('div', { className: 'pk-stack', style: { gap: '2px' } }, [
            el('strong', { text: '어서 오세요! 무엇을 도와드릴까요?' }),
            el('span', { className: 'pk-xs pk-muted', text: '배지가 늘어날수록 더 다양한 볼과 회복 도구가 입고돼요.' }),
          ]),
        ]),
        moneyEl,
      ]),
      tabsEl,
      listEl,
    ],
  });
  return backdrop;
}

// ---------------------------------------------------------------------------
// 9b. Pokémon Center (towns · cities · Pokémon League): nurse + heal tab + Friendly Shop tab
// ---------------------------------------------------------------------------

function monNeedsHeal(mon) {
  const { cur, max } = monHp(mon);
  if (cur < max || mon?.status) return true;
  return (mon?.moves || []).some((m) => m && typeof m === 'object' && Number(m.pp ?? 0) < Number(m.maxPp ?? m.pp ?? 0));
}

export function renderPokemonCenter(db, regionState, stock, {
  tab: initialTab = 'heal',
  locationKo = '',
  healCost = 5,
  devMode = false,
  getPoints,
  onHeal,
  onBuy,
  onSell,
  onClose,
} = {}) {
  let tab = initialTab === 'shop' ? 'shop' : 'heal';
  let healing = false;
  const cost = Math.max(0, Math.floor(Number(healCost) || 0));
  const costLabel = `${cost} P`;

  const shop = buildShopPanel(db, regionState, stock, { onBuy, onSell });
  const nurseLine = el('strong', { className: 'pk-center-line' });
  const nurseSub = el('span', { className: 'pk-xs pk-muted' });
  const pointsEl = el('span', { className: 'pk-pill' });
  const tabsEl = el('div', { className: 'pk-tabs pk-center-tabs', role: 'tablist' });
  const paneEl = el('div', { className: 'pk-center-pane' });

  // --- Heal tab (rows are built once and updated in place so the HP bars glide instead of popping)
  const partyEl = el('div', { className: 'pk-center-party' });
  const rows = getParty(regionState).map((mon) => {
    const fill = el('div', { className: 'pk-hp-fill' });
    const hpText = el('span', { className: 'pk-xs pk-muted' });
    const statusSlot = el('span', { className: 'pk-center-status' });
    partyEl.appendChild(el('div', { className: 'pk-center-mon' }, [
      monSprite(db, mon, 'box', 36),
      el('div', { className: 'pk-center-mon-info' }, [
        el('div', { className: 'pk-row-between', style: { flexWrap: 'nowrap' } }, [
          el('span', { className: 'pk-center-mon-name' }, [
            el('strong', { text: monName(db, mon) }),
            shinyStar(mon),
            el('span', { className: 'pk-xs pk-muted', text: ` Lv.${mon?.level ?? 1}` }),
          ]),
          statusSlot,
        ]),
        el('div', { className: 'pk-hp-track' }, [fill]),
        hpText,
      ]),
    ]));
    return { mon, fill, hpText, statusSlot };
  });
  if (!rows.length) {
    partyEl.appendChild(el('div', { className: 'pk-empty', text: '아직 함께하는 포켓몬이 없어요.' }));
  }
  const healBtn = el('button', {
    type: 'button',
    className: 'pk-btn pk-btn-primary pk-center-heal-btn',
    dataset: { pkAction: 'center-heal' },
    onClick: async () => {
      if (healing || typeof onHeal !== 'function') return;
      healing = true;
      syncHeal();
      let res = null;
      try {
        res = await onHeal();
      } finally {
        healing = false;
      }
      if (!paneEl.isConnected) return;
      syncHeal(res);
    },
  });
  const healPane = el('div', { className: 'pk-center-heal' }, [partyEl, healBtn]);

  function syncHeal(result) {
    let needs = false;
    for (const r of rows) {
      const { cur, max, pct } = monHp(r.mon);
      r.fill.className = `pk-hp-fill ${hpFillClass(pct)}`;
      r.fill.style.width = `${pct}%`;
      r.hpText.textContent = `HP ${cur} / ${max}`;
      const fainted = cur <= 0;
      const pill = fainted ? statusPill('fnt') : (r.mon?.status ? statusPill(r.mon.status) : null);
      r.statusSlot.replaceChildren(...(pill ? [pill] : []));
      if (monNeedsHeal(r.mon)) needs = true;
    }
    const points = Math.max(0, Math.floor(Number(getPoints?.() ?? 0)));
    pointsEl.textContent = devMode ? '★ DEV · 0 P' : `★ ${points.toLocaleString('ko-KR')} P`;
    healBtn.disabled = healing || !rows.length || !needs;
    healBtn.textContent = !rows.length
      ? '회복할 포켓몬이 없어요'
      : !needs
        ? '모두 건강해요'
        : `포켓몬을 쉬게 하기 · ${costLabel}`;
    if (tab !== 'heal') return;
    if (result?.ok) {
      nurseLine.textContent = '오래 기다리셨습니다! 맡겨 주신 포켓몬이 모두 건강해졌어요.';
      nurseSub.textContent = '또 이용해 주세요!';
    } else if (result && result.ok === false) {
      nurseLine.textContent = result.msg || `회복에는 학습 포인트 ${costLabel}가 필요해요.`;
      nurseSub.textContent = '카드 학습으로 포인트를 모은 뒤 다시 들러 주세요.';
    } else {
      nurseLine.textContent = '안녕하세요! 포켓몬센터입니다. 포켓몬을 쉬게 해 드릴까요?';
      nurseSub.textContent = devMode
        ? '개발자 모드에서는 포인트가 들지 않아요.'
        : `회복 한 번에 학습 포인트 ${costLabel}가 들어요.`;
    }
  }

  function renderTabs() {
    tabsEl.replaceChildren(...[
      ['heal', `회복 (${costLabel})`],
      ['shop', '프렌들리숍'],
    ].map(([id, label]) => el('button', {
      type: 'button',
      className: `pk-tab ${tab === id ? 'is-active' : ''}`,
      role: 'tab',
      'aria-selected': tab === id ? 'true' : 'false',
      dataset: { pkTab: id },
      text: label,
      onClick: () => {
        if (tab === id) return;
        tab = id;
        renderTabs();
        renderPane();
      },
    })));
  }

  function renderPane() {
    if (tab === 'heal') {
      paneEl.replaceChildren(healPane);
      syncHeal();
      return;
    }
    nurseLine.textContent = '프렌들리숍도 이곳에서 함께 이용하실 수 있어요.';
    nurseSub.textContent = '배지가 늘어날수록 더 다양한 볼과 회복 도구가 입고돼요.';
    paneEl.replaceChildren(shop.tabsEl, shop.listEl);
  }

  renderTabs();
  renderPane();
  if (tab === 'shop') syncHeal();

  const { backdrop } = createModal({
    name: 'center',
    title: '포켓몬센터',
    subtitle: locationKo || '',
    size: 'pk-modal-lg',
    onClose,
    bodyChildren: [
      el('div', { className: 'pk-card-sub pk-center-nurse' }, [
        trainerImg('nurse', '간호순', 64),
        el('div', { className: 'pk-stack pk-center-nurse-text', style: { gap: '3px' } }, [
          el('span', { className: 'pk-xs pk-muted', text: '간호순' }),
          nurseLine,
          nurseSub,
        ]),
        el('div', { className: 'pk-center-wallet' }, [pointsEl, shop.moneyEl]),
      ]),
      tabsEl,
      paneEl,
    ],
  });
  return backdrop;
}

// ---------------------------------------------------------------------------
// 10. Move Learn Modal
// ---------------------------------------------------------------------------

export function renderMoveLearnModal(db, mon, newMoveSlug, { onReplace, onSkip } = {}) {
  const newMove = getMove(db, newMoveSlug);
  const existing = normalizeMoves(db, mon);

  const newCard = el('div', { className: 'pk-move-card is-new' }, [
    el('div', { className: 'pk-row-between' }, [
      el('div', { className: 'pk-row', style: { gap: '6px' } }, [
        el('span', { className: 'pk-pill pk-pill-good', text: '새 기술' }),
        el('strong', { text: newMove?.nameKo || newMoveSlug }),
      ]),
      newMove?.type ? typePill(db, newMove.type) : null,
    ]),
    el('div', { className: 'pk-row pk-xs pk-muted', style: { gap: '8px' } }, [
      el('span', { text: CATEGORY_KO[newMove?.category] || '-' }),
      el('span', { text: `위력 ${newMove?.power ?? '-'}` }),
      el('span', { text: `명중 ${newMove?.accuracy ?? '-'}` }),
      el('span', { text: `PP ${newMove?.pp ?? '-'}` }),
    ]),
    el('span', { className: 'pk-xs pk-muted', text: newMove?.descKo || '' }),
  ]);

  const existingGrid = el('div', { className: 'pk-move-grid' }, existing.map((m, idx) =>
    el('button', {
      type: 'button',
      className: 'pk-move-card is-pick',
      onClick: () => onReplace?.(idx),
    }, [
      el('div', { className: 'pk-row-between', style: { width: '100%', gap: '6px' } }, [
        el('strong', { text: m.info?.nameKo || m.slug }),
        m.info?.type ? typePill(db, m.info.type) : null,
      ]),
      el('div', { className: 'pk-row pk-xs pk-muted', style: { gap: '8px' } }, [
        el('span', { text: CATEGORY_KO[m.info?.category] || '-' }),
        el('span', { text: `위력 ${m.info?.power ?? '-'}` }),
        el('span', { text: `명중 ${m.info?.accuracy ?? '-'}` }),
        el('span', { text: `PP ${m.pp}/${m.maxPp}` }),
      ]),
      el('span', { className: 'pk-xs pk-muted', text: m.info?.descKo || '' }),
      el('span', { className: 'pk-xs', style: { color: 'var(--bad)', fontWeight: '650', marginTop: '2px' }, text: '이 기술을 잊고 배우기' }),
    ]),
  ));

  const { backdrop } = createModal({
    name: 'move-learn',
    title: '기술 배우기',
    subtitle: `${monName(db, mon)} · Lv.${mon?.level || 1}`,
    size: 'pk-modal-md',
    allowClose: true,
    onClose: onSkip,
    bodyChildren: [
      el('div', { className: 'pk-row', style: { gap: '10px' } }, [
        monSprite(db, mon, 'box', 48),
        el('span', {
          className: 'pk-small',
          text: `${withJosa(monName(db, mon), '이', '가')} 새 기술을 배우려고 해요. 잊게 할 기술을 선택하세요.`,
        }),
      ]),
      newCard,
      existingGrid,
    ],
    footChildren: [
      el('button', {
        type: 'button',
        className: 'pk-btn',
        text: '배우지 않기',
        onClick: () => onSkip?.(),
      }),
    ],
  });
  return backdrop;
}

// ---------------------------------------------------------------------------
// 11. Evolution Modal
// ---------------------------------------------------------------------------

function evoFastAnim() {
  const win = globalThis.window;
  if (!win) return true;
  if (win.__pkFastAnim) return true;
  try {
    return Boolean(win.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  } catch {
    return false;
  }
}

// Each entry is how long one silhouette stays up before swapping to the other: the swaps accelerate.
// An odd number of swaps ends on the evolved form.
const EVO_PULSE_MS = [460, 400, 340, 290, 240, 200, 165, 135, 110, 95, 85, 80, 80];

/** Several evolutions are ready at once (Eevee): the player picks one or cancels. */
export function renderEvolutionChoice(db, mon, candidates, onChoose, onCancel) {
  return createModal({
    name: 'evolution-choice', title: monName(db, mon) + '의 진화', subtitle: '진화할 모습을 선택하세요',
    size: 'pk-modal-sm', allowClose: true, onClose: onCancel,
    bodyChildren: candidates.map(({ toKey, nameKo }) => {
      const target = getSpecies(db, toKey);
      return el('button', {
        type: 'button', className: 'pk-btn pk-target-card', 'aria-label': nameKo,
        onClick: () => onChoose(toKey),
      }, [
        monSprite(db, { key: toKey, shiny: mon.shiny }, 'box', 36),
        el('strong', { text: nameKo }),
        el('span', { className: 'pk-xs pk-muted', text: target.types.map(t => getTypeKo(db, t)).join(' · ') }),
      ]);
    }),
    footChildren: [el('button', { type: 'button', className: 'pk-btn', text: '진화 취소', onClick: onCancel })],
  }).backdrop;
}

/**
 * DS (Gen 4) style evolution scene: sky-blue radial light stage, white glowing silhouettes that
 * swap faster and faster, a white flash, then the evolved Pokémon.
 * `onConfirm` applies the evolution (after the scene); `onCancel` stops it while it is still playing.
 */
export function renderEvolutionModal(db, mon, toKey, { onConfirm, onCancel } = {}) {
  const fromSp = getSpecies(db, monKey(mon));
  const toSp = getSpecies(db, toKey);
  const fromName = fromSp?.nameKo || monName(db, mon);
  const toName = toSp?.nameKo || String(toKey);
  const displayName = monName(db, mon);

  const fromImg = monSprite(db, mon, 'front', 160);
  fromImg.classList.add('pk-evo-mon', 'pk-evo-from');
  const toImg = monSprite(db, { key: toKey, shiny: mon.shiny }, 'front', 160);
  toImg.classList.add('pk-evo-mon', 'pk-evo-to');

  const stars = [[12, 22], [27, 70], [40, 14], [63, 80], [76, 24], [88, 62], [52, 90], [8, 52]].map(([x, y], idx) =>
    el('span', {
      className: 'pk-evo-star',
      style: { left: `${x}%`, top: `${y}%`, animationDelay: `${(idx * 0.37).toFixed(2)}s` },
    }));
  const stageEl = el('div', { className: 'pk-evo-stage', dataset: { phase: 'intro', show: 'from' } }, [
    el('div', { className: 'pk-evo-rays' }),
    el('div', { className: 'pk-evo-glow' }),
    ...stars,
    fromImg,
    toImg,
    el('div', { className: 'pk-evo-flash' }),
  ]);
  const msgEl = el('p', {
    className: 'pk-evo-msg',
    role: 'status',
    text: `어라……? ${displayName}의 상태가……!`,
  });

  let done = false;
  let settled = false;
  const timers = new Set();
  const stop = () => {
    for (const id of timers) clearTimeout(id);
    timers.clear();
  };
  const later = (ms, fn) => {
    const id = setTimeout(() => {
      timers.delete(id);
      if (settled || !backdrop.isConnected) return;
      fn();
    }, ms);
    timers.add(id);
  };
  const cancel = () => {
    if (settled) return;
    settled = true;
    stop();
    onCancel?.();
  };
  const confirm = () => {
    if (settled) return;
    settled = true;
    stop();
    onConfirm?.();
  };

  const actionBtn = el('button', {
    type: 'button',
    className: 'pk-btn pk-evo-action',
    dataset: { pkEvo: 'cancel' },
    text: '진화 취소',
    onClick: () => (done ? confirm() : cancel()),
  });

  function finish() {
    done = true;
    stageEl.dataset.phase = 'done';
    stageEl.dataset.show = 'to';
    msgEl.textContent = `축하해요! ${withJosa(displayName, '은', '는')} ${withJosa(toName, '으로', '로')} 진화했어요!`;
    actionBtn.textContent = '확인';
    actionBtn.dataset.pkEvo = 'confirm';
    actionBtn.classList.add('pk-btn-primary');
  }

  function pulse(idx) {
    if (idx >= EVO_PULSE_MS.length) {
      stageEl.dataset.phase = 'flash';
      later(380, finish);
      return;
    }
    const ms = EVO_PULSE_MS[idx];
    stageEl.style.setProperty('--pk-evo-step', `${ms}ms`);
    stageEl.dataset.show = stageEl.dataset.show === 'to' ? 'from' : 'to';
    later(ms, () => pulse(idx + 1));
  }

  if (evoFastAnim()) {
    // Reduced motion / fast animation: no pulsing — a short still moment (cancel stays possible), then the result.
    stageEl.dataset.phase = 'still';
    later(600, finish);
  } else {
    later(750, () => { stageEl.dataset.phase = 'glow'; });
    later(1200, () => {
      stageEl.dataset.phase = 'morph';
      pulse(0);
    });
  }

  const { backdrop } = createModal({
    name: 'evolution',
    title: '진화',
    subtitle: `${fromName} → ${toName}`,
    size: 'pk-modal-sm',
    allowClose: true,
    // Once the scene has finished the Pokémon has visibly evolved: closing then confirms it.
    onClose: () => (done ? confirm() : cancel()),
    bodyChildren: [stageEl, msgEl],
    footChildren: [actionBtn],
  });
  return backdrop;
}

// ---------------------------------------------------------------------------
// 12. Hall of Fame Modal
// ---------------------------------------------------------------------------

export function renderHallOfFameModal(db, regionState, { onContinue, onOpenRegions } = {}) {
  const rawHof = regionState?.hallOfFame || regionState?.hofHistory || regionState?.hof || [];
  const latest = Array.isArray(rawHof) && rawHof.length ? rawHof[rawHof.length - 1] : null;
  const party = Array.isArray(latest) ? latest : (Array.isArray(latest?.party) && latest.party.length ? latest.party : getParty(regionState));
  const gender = getPlayerGender(regionState);
  const name = getPlayerName(regionState);

  const partyGrid = el('div', { className: 'pk-hof-party' }, party.map((mon) =>
    el('div', { className: 'pk-hof-mon' }, [
      monSprite(db, mon, 'front', 64),
      el('strong', { style: { fontSize: '13px' } }, [monName(db, mon), shinyStar(mon)]),
      el('span', { className: 'pk-xs pk-muted', text: lvText(mon) }),
    ]),
  ));

  const { backdrop } = createModal({
    name: 'hall-of-fame',
    title: '신오지방 챔피언 등극!',
    subtitle: '전당 등록 완료',
    size: 'pk-modal-md',
    allowClose: Boolean(onContinue),
    onClose: onContinue,
    bodyChildren: [
      el('div', { className: 'pk-card-sub pk-row', style: { gap: '12px' } }, [
        trainerImg(gender === 'female' ? 'female_front' : 'male_front', name, 64),
        el('div', { className: 'pk-stack', style: { gap: '4px', minWidth: '0' } }, [
          el('strong', { text: `축하합니다, ${name} 챔피언!`, style: { fontSize: '16px' } }),
          el('span', { className: 'pk-xs pk-muted', text: '신오지방의 모든 시련을 넘어 전당에 이름을 새겼습니다.' }),
          el('span', { className: 'pk-pill pk-pill-good', style: { alignSelf: 'flex-start' }, text: '전국 PC(다른 지방 포켓몬 연동) 해금됨!' }),
        ]),
      ]),
      partyGrid,
    ],
    footChildren: [
      typeof onOpenRegions === 'function'
        ? el('button', {
            type: 'button',
            className: 'pk-btn',
            text: '지방 선택',
            onClick: () => onOpenRegions(),
          })
        : null,
      el('button', {
        type: 'button',
        className: 'pk-btn pk-btn-primary',
        text: '모험 계속하기',
        onClick: () => onContinue?.(),
      }),
    ],
  });
  return backdrop;
}

// ---------------------------------------------------------------------------
// 13. Developer panel (admin accounts only — the caller gates rendering)
// ---------------------------------------------------------------------------

export function renderDevPanel(db, regionState, {
  devMode = false,
  canSkipBattle = false,
  canGoBack = false,
  backLabel = '',
  onBack,
  onToggleDev,
  onJump,
  onToggleWild,
  onSkipBattle,
  onOpenTMs,
  onCreateMon,
  onClose,
} = {}) {
  const body = [];

  body.push(el('div', { className: 'pk-dev-section' }, [
    createPkSwitch({
      label: '개발자 모드',
      checked: devMode,
      dataAttr: 'dev-modal',
      title: '개발자 모드 켜기·끄기',
      onChange: (next) => onToggleDev?.(next),
    }),
    el('span', {
      className: 'pk-xs pk-muted',
      text: devMode
        ? '끄면 켜기 전 진행 상태로 그대로 돌아갑니다.'
        : '켜도 지금 진행 상태는 따로 보관되어 그대로 남아요.',
    }),
    devMode
      ? el('div', { className: 'pk-row', style: { gap: '5px' } },
        ['Lv.100 이로치 아르세우스', '0 P', '원킬', '무적', 'PP 무한', '도구 ×999', '전 지역 공중날기'].map((t) =>
          el('span', { className: 'pk-pill', text: t })))
      : null,
    devMode
      ? el('div', { className: 'pk-dev-line pk-dev-back-line' }, [
        el('button', {
          type: 'button',
          className: 'pk-btn',
          dataset: { pkDev: 'back' },
          disabled: !canGoBack || typeof onBack !== 'function',
          title: '직전 진행 상태로 되돌리기',
          text: '← 직전으로',
          onClick: () => onBack?.(),
        }),
        el('span', {
          className: 'pk-xs pk-muted',
          text: canGoBack
            ? `직전 진행 상태로 바로 돌아갑니다${backLabel ? ` (${backLabel} 전)` : ''}.`
            : '되돌릴 진행 기록이 아직 없어요.',
        }),
      ])
      : null,
  ]));

  if (devMode) {
    // --- Story jump
    const stages = db?.story?.stages || [];
    const stageSelect = el('select', {
      className: 'pk-input pk-dev-select',
      'aria-label': '이동할 스토리',
      dataset: { pkDev: 'stage-select' },
    }, stages.map((st, i) => el('option', {
      value: st.id,
      selected: st.id === regionState?.stageId,
      text: `${String(i + 1).padStart(2, '0')} · ${st.nameKo || st.id}`,
    })));
    if (regionState?.stageId) stageSelect.value = regionState.stageId;
    body.push(el('div', { className: 'pk-dev-section' }, [
      el('strong', { text: `스토리 이동 (${stages.length}개)` }),
      el('div', { className: 'pk-dev-line' }, [
        stageSelect,
        el('button', {
          type: 'button',
          className: 'pk-btn pk-btn-primary',
          dataset: { pkDev: 'jump' },
          text: '이동',
          onClick: () => onJump?.(stageSelect.value),
        }),
      ]),
    ]));

    // --- Battle tools
    const wildSwitch = createPkSwitch({
      label: '야생 조우 차단 (스프레이)',
      checked: regionState?.devNoWild === true,
      dataAttr: 'dev-spray',
      title: '켜 두면 야생 포켓몬이 나오지 않아요 (스프레이는 쓰지 않아요)',
      onChange: async () => {
        wildSwitch.setChecked((await onToggleWild?.()) === true);
      },
    });
    body.push(el('div', { className: 'pk-dev-section' }, [
      el('strong', { text: '배틀' }),
      wildSwitch,
      el('div', { className: 'pk-dev-line pk-dev-line-2' }, [
        el('button', {
          type: 'button',
          className: 'pk-btn',
          dataset: { pkDev: 'skip-battle' },
          disabled: !canSkipBattle,
          title: canSkipBattle ? '지금 배틀을 바로 이겨요' : '지금은 스킵할 배틀이 없어요',
          text: '배틀 스킵',
          onClick: () => onSkipBattle?.(),
        }),
        el('button', {
          type: 'button',
          className: 'pk-btn',
          dataset: { pkDev: 'open-tms' },
          text: '기술머신 ×999',
          onClick: () => onOpenTMs?.(),
        }),
      ]),
    ]));

    // --- Pokémon generator
    const speciesList = Object.values(getSpeciesMap(db))
      .filter((sp) => sp && sp.key != null)
      .sort((a, b) => (a.dexId || 0) - (b.dexId || 0) || String(a.key).localeCompare(String(b.key)));
    const speciesSelect = el('select', {
      className: 'pk-input pk-dev-select',
      'aria-label': '포켓몬 선택',
      dataset: { pkDev: 'species-select' },
    });
    function fillSpecies(q) {
      const query = String(q || '').trim().toLowerCase();
      const num = query.replace(/^(no\.?|#)/, '');
      const hits = speciesList.filter((sp) => {
        if (!query) return true;
        return String(sp.nameKo || '').toLowerCase().includes(query)
          || String(sp.nameEn || '').toLowerCase().includes(query)
          || String(sp.slug || '').toLowerCase().includes(query)
          || (/^\d+$/.test(num) && Number(sp.dexId) === Number(num));
      });
      speciesSelect.replaceChildren(...hits.map((sp) => el('option', {
        value: String(sp.key),
        text: `No.${String(sp.dexId ?? sp.key).padStart(3, '0')} ${sp.nameKo}${sp.formKo ? ` (${sp.formKo})` : ''} · ${sp.nameEn || sp.slug || ''}`,
      })));
      if (!hits.length) {
        speciesSelect.appendChild(el('option', { value: '', text: '검색 결과 없음' }));
      }
    }
    fillSpecies('');
    const searchInput = el('input', {
      type: 'search',
      className: 'pk-input',
      placeholder: '이름·영문·도감 번호',
      'aria-label': '포켓몬 검색',
      dataset: { pkDev: 'species-search' },
      onInput: (e) => fillSpecies(e.target.value),
    });
    const levelInput = el('input', {
      type: 'number',
      className: 'pk-input pk-dev-level',
      min: '1',
      max: '100',
      value: '50',
      'aria-label': '레벨',
      dataset: { pkDev: 'level' },
    });
    const shinyInput = el('input', { type: 'checkbox', dataset: { pkDev: 'shiny' } });
    const submit = (dest) => {
      const key = speciesSelect.value;
      if (!key) return;
      const lv = Math.max(1, Math.min(100, Math.floor(Number(levelInput.value) || 50)));
      levelInput.value = String(lv);
      onCreateMon?.({ key, level: lv, shiny: shinyInput.checked, dest });
    };
    body.push(el('div', { className: 'pk-dev-section' }, [
      el('strong', { text: '포켓몬 생성' }),
      el('div', { className: 'pk-dev-line' }, [searchInput, speciesSelect]),
      el('div', { className: 'pk-dev-line pk-dev-line-gen' }, [
        el('label', { className: 'pk-dev-field' }, [el('span', { className: 'pk-xs pk-muted', text: 'Lv.' }), levelInput]),
        el('label', { className: 'pk-dev-check' }, [shinyInput, el('span', {}, ['이로치 ', el('span', { className: 'pk-shiny-star', text: '★' })])]),
        el('button', {
          type: 'button',
          className: 'pk-btn pk-btn-primary',
          dataset: { pkDev: 'add-party' },
          text: '파티에 추가',
          onClick: () => submit('party'),
        }),
        el('button', {
          type: 'button',
          className: 'pk-btn',
          dataset: { pkDev: 'add-pc' },
          text: 'PC 박스에 추가',
          onClick: () => submit('pc'),
        }),
      ]),
    ]));
  }

  const { backdrop } = createModal({
    name: 'dev',
    title: 'DEV',
    subtitle: '관리자 전용',
    size: 'pk-modal-md',
    onClose,
    bodyChildren: [el('div', { className: 'pk-stack', style: { gap: '10px' } }, body)],
  });
  return backdrop;
}

// ---------------------------------------------------------------------------
// 12. Town facilities (sinnoh_world.json `towns[].facilities`) + spray modals
// ---------------------------------------------------------------------------

const FACILITY_NPC = {
  daycare: ['trainers/hiker.png', '키우미집 할아버지'],
  herb: ['trainers/clerk.png', '한방약 가게 주인'],
  flower: ['trainers/lass.png', '꽃집 아가씨'],
  dept: ['trainers/clerk.png', '백화점 점원'],
  fossil: ['trainers/scientist.png', '화석 연구원'],
  reminder: ['trainers/ruin_maniac.png', '기술 매니아'],
  deleter: ['trainers/hiker.png', '기술 잊기 할아버지'],
  rater: ['trainers/psychic_male.png', '작명가'],
  lab: ['trainers/rowan.png', '마박사'],
  massage: ['trainers/picnicker.png', '마사지 아가씨'],
  bebe: ['trainers/lady.png', '비비'],
  porygon_house: ['trainers/scientist.png', '연구원'],
  safari: ['trainers/pokemoncenterlady.png', '대습초원 안내원'],
  honey: ['trainers/hiker.png', '꿀 파는 아저씨'],
  underground: ['trainers/hiker.png', '지하 아저씨'],
  rotom: ['pokemon/front/479.png', '로토무의 방'],
};

const HERB_STOCK = ['energy-powder', 'energy-root', 'heal-powder', 'revival-herb'];
const DEPT_FLOORS = [
  ['1F', '기본', ['poke-ball', 'great-ball', 'ultra-ball', 'potion', 'super-potion', 'hyper-potion', 'full-heal', 'revive', 'escape-rope', 'repel', 'super-repel', 'max-repel', 'poke-doll']],
  ['2F', '배틀 · 회복', ['x-attack', 'x-defense', 'x-sp-atk', 'x-sp-def', 'x-speed', 'x-accuracy', 'dire-hit', 'guard-spec', 'max-potion', 'full-restore', 'max-revive', 'ether', 'max-ether', 'elixir']],
  ['3F', '기술머신 · 타입 강화', ['silk-scarf', 'charcoal', 'mystic-water', 'miracle-seed', 'magnet', 'never-melt-ice', 'black-belt', 'poison-barb', 'soft-sand', 'sharp-beak', 'spell-tag', 'dragon-fang', 'black-glasses']],
  ['4F', '영양제 · 진화 도구', ['hp-up', 'protein', 'iron', 'calcium', 'zinc', 'carbos']],
  ['5F', '음료 자판기', ['fresh-water', 'soda-pop', 'lemonade']],
  ['B1F', '성격 민트', null], // every item with `mint`
];
const FOSSILS = [['skull-fossil', '408'], ['armor-fossil', '410']];
const REMINDER_PRICE = 2000;
let deptLastFloor = 0;

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Common facility shell: NPC card (sprite · name · line · money) above the body.
 * Returns `{ backdrop, panel, body, notice, say(text), syncMoney() }`.
 */
export function facilityShell(rs, { name, title, subtitle = '', npc, line = '', size = 'pk-modal-md', onClose }) {
  const [sprite, npcName] = FACILITY_NPC[npc] || ['trainers/clerk.png', ''];
  const lineEl = el('strong', { className: 'pk-fac-line', text: line });
  const moneyEl = el('span', { className: 'pk-pill pk-fac-money' });
  const content = el('div', { className: 'pk-fac-content' });
  const { backdrop, panel, body } = createModal({
    name,
    title,
    subtitle,
    size,
    onClose,
    bodyChildren: [
      el('div', { className: 'pk-card-sub pk-fac-npc' }, [
        makeImg(sprite, npcName, { size: 56, pixel: true, cls: 'pk-fac-npc-img' }),
        el('div', { className: 'pk-fac-npc-text' }, [el('span', { className: 'pk-xs pk-muted', text: npcName }), lineEl]),
        moneyEl,
      ]),
      content,
    ],
  });
  panel.classList.add('pk-fac-modal');
  const notice = createNotice(panel);
  const syncMoney = () => { moneyEl.textContent = formatMoney(getMoney(rs)); };
  syncMoney();
  return {
    backdrop,
    panel,
    body,
    content,
    notice,
    say: (text) => { if (text) lineEl.textContent = text; },
    syncMoney,
  };
}

/** Party chooser for facilities: `check(mon)` → `{ ok, label }`. */
export function facilityPartyPicker(db, rs, { check, selected = -1, onPick }) {
  const party = getParty(rs);
  if (!party.length) return el('div', { className: 'pk-empty', text: '파티에 포켓몬이 없어요.' });
  return el('div', { className: 'pk-target-grid pk-fac-party' }, party.map((mon, idx) => {
    const res = check ? check(mon, idx) : { ok: !isEggMon(mon), label: isEggMon(mon) ? '알' : lvText(mon) };
    return el('button', {
      type: 'button',
      className: `pk-target-card ${idx === selected ? 'is-active' : ''}`,
      disabled: !res.ok,
      'aria-pressed': String(idx === selected),
      dataset: { pkFacPick: idx },
      onClick: () => onPick?.(idx),
    }, [
      monSprite(db, mon, 'box', 36),
      el('div', { className: 'pk-stack', style: { gap: '2px', flex: '1', minWidth: '0' } }, [
        el('div', { className: 'pk-row-between', style: { gap: '4px', flexWrap: 'nowrap' } }, [
          el('strong', { style: { fontSize: '12px' } }, [monName(db, mon), shinyStar(mon)]),
          el('span', { className: 'pk-xs pk-muted', text: lvText(mon) }),
        ]),
        el('span', { className: 'pk-xs', style: { color: res.ok ? 'var(--muted)' : 'var(--bad)' }, text: res.label || '' }),
      ]),
    ]);
  }));
}

/** Buy-only stock list for a facility counter (`buyFacilityItem`). */
export function facilityStockList(db, rs, slugs, { onBought, notice, priceOf } = {}) {
  const qtys = new Map();
  const listEl = el('div', { className: 'pk-item-list pk-fac-stock' });
  function paint() {
    const money = getMoney(rs);
    const rows = slugs.map((slug) => {
      const item = getItem(db, slug);
      const price = Number(priceOf?.(slug) ?? item?.buyPrice ?? 0);
      if (!item || !(price > 0)) return null;
      const qty = qtys.get(slug) || 1;
      const total = price * qty;
      const owned = Number(rs?.bag?.[slug] || 0);
      return el('div', { className: 'pk-item-row', dataset: { pkFacItem: slug } }, [
        itemImg(item, 34),
        el('div', { className: 'pk-item-info' }, [
          el('div', { className: 'pk-row', style: { gap: '6px' } }, [
            el('strong', { text: item.nameKo }),
            el('span', { className: 'pk-xs pk-muted', text: formatMoney(price) }),
            owned > 0 ? el('span', { className: 'pk-xs pk-muted', text: `(보유 ${owned})` }) : null,
          ]),
          el('span', { className: 'pk-xs pk-muted', text: item.effectKo || '' }),
        ]),
        el('div', { className: 'pk-item-actions' }, [
          el('div', { className: 'pk-qty-group' }, [1, 5, 10].map((n) => el('button', {
            type: 'button',
            className: `pk-qty-btn ${qty === n ? 'is-active' : ''}`,
            text: String(n),
            onClick: () => {
              qtys.set(slug, n);
              paint();
            },
          }))),
          el('button', {
            type: 'button',
            className: 'pk-btn pk-btn-sm pk-btn-primary',
            disabled: money < total,
            dataset: { pkFacBuy: slug },
            text: money < total ? `${formatMoney(total)} · 돈 부족` : `${formatMoney(total)} 구매`,
            onClick: () => {
              const res = buyFacilityItem(db, rs, slug, qty, priceOf ? price : null);
              if (!res.ok) {
                notice?.(res.reason, true);
                return;
              }
              notice?.(`${res.nameKo} ×${withJosa(res.qty, '을', '를')} 샀어요!`);
              onBought?.(res);
              paint();
            },
          }),
        ]),
      ]);
    }).filter(Boolean);
    listEl.replaceChildren(...(rows.length ? rows : [el('div', { className: 'pk-empty', text: '지금은 파는 물건이 없어요.' })]));
  }
  paint();
  return { listEl, paint };
}

/** 신수마을 키우미집: 2 slots, compatibility, egg pickup. */
export function renderDaycareModal(db, regionState, { devMode = false, onChange, onClose } = {}) {
  const rs = regionState;
  let picking = false;
  const shell = facilityShell(rs, {
    name: 'daycare',
    title: '포켓몬 키우미집',
    subtitle: '신수마을',
    npc: 'daycare',
    line: '어서 오너라! 포켓몬을 맡아서 키워 주마.',
    onClose,
  });
  const changed = (msg, bad = false) => {
    if (msg) shell.notice(msg, bad);
    if (!bad) onChange?.();
    shell.syncMoney();
    paint();
  };

  function slotCard(slot, slotIdx) {
    if (!slot) {
      return el('div', { className: 'pk-dc-slot is-empty', dataset: { pkDcSlot: slotIdx } }, [
        el('div', { className: 'pk-dc-sprite is-empty', 'aria-hidden': 'true' }),
        el('strong', { className: 'pk-muted', text: '빈 자리' }),
        el('button', {
          type: 'button',
          className: 'pk-btn pk-btn-sm pk-btn-primary',
          disabled: devMode,
          dataset: { pkDc: 'deposit' },
          text: picking ? '고르는 중…' : '파티에서 맡기기',
          onClick: () => {
            picking = !picking;
            paint();
          },
        }),
      ]);
    }
    const { mon, levelsGained, fee } = slot;
    return el('div', { className: 'pk-dc-slot', dataset: { pkDcSlot: slotIdx } }, [
      el('div', { className: 'pk-dc-sprite' }, [fluidSprite(monSprite(db, mon, 'front', 72), 'pk-dc-img')]),
      el('div', { className: 'pk-row', style: { gap: '5px', justifyContent: 'center' } }, [
        el('strong', {}, [monName(db, mon), shinyStar(mon)]),
        genderBadge(mon.gender),
      ]),
      el('span', { className: 'pk-xs', text: `${lvText(mon)}${levelsGained ? ` · +${levelsGained}레벨 성장` : ''}` }),
      el('span', { className: 'pk-xs pk-muted', dataset: { pkDcFee: slotIdx }, text: `수수료 ${formatMoney(fee)}` }),
      el('button', {
        type: 'button',
        className: 'pk-btn pk-btn-sm',
        disabled: devMode || getMoney(rs) < fee,
        dataset: { pkDc: 'withdraw' },
        text: '찾기',
        onClick: () => {
          const res = withdrawFromDaycare(db, rs, slotIdx, { devMode });
          if (!res.ok) changed(res.reason, true);
          else changed(res.msg);
        },
      }),
    ]);
  }

  function paint() {
    const status = getDaycareStatus(db, rs);
    const compat = status.compatibility;
    const free = status.slots.some((s) => !s);
    if (!free) picking = false;
    const parts = [];
    if (devMode) {
      parts.push(el('div', { className: 'pk-fac-lock', dataset: { pkDc: 'dev-lock' } }, [
        el('span', { className: 'pk-muted', style: { display: 'inline-flex' } }, iconLock(16)),
        el('span', { text: '개발자 모드에서는 키우미집을 이용할 수 없어요. (원래 세이브 보호)' }),
      ]));
    }
    if (status.hasEgg) {
      parts.push(el('div', { className: 'pk-dc-egg', dataset: { pkDc: 'egg' } }, [
        makeImg('eggs/egg_front.png', '알', { size: 64, pixel: true }),
        el('div', { className: 'pk-stack', style: { gap: '3px', flex: '1', minWidth: '0' } }, [
          el('strong', { text: '맡긴 포켓몬이 알을 가지고 있었단다!' }),
          el('span', { className: 'pk-xs pk-muted', text: '알은 파티(가득 차면 PC)로 보내져요. 배틀하거나 도로를 이동하면 부화해요.' }),
        ]),
        el('button', {
          type: 'button',
          className: 'pk-btn pk-btn-primary',
          disabled: devMode,
          dataset: { pkDc: 'egg-take' },
          text: '받기',
          onClick: () => {
            const res = collectDaycareEgg(db, rs);
            if (!res.ok) changed(res.reason, true);
            else {
              shell.say('소중히 키워 주거라!');
              changed(res.destination === 'box' ? `${res.msg} (파티가 가득 차 PC로 보냈어요)` : res.msg);
            }
          },
        }),
      ]));
    }
    parts.push(el('div', { className: 'pk-dc-slots' }, status.slots.map(slotCard)));
    parts.push(el('div', { className: `pk-dc-compat ${compat.pair ? '' : 'is-none'}`, dataset: { pkDc: 'compat', pkDcLevel: compat.level } }, [
      el('span', { className: 'pk-xs pk-muted', text: '할아버지의 한마디' }),
      el('strong', {
        text: compat.pair
          ? compat.messageKo || ''
          : status.slots.some(Boolean) ? '한 마리만으로는 심심해하는 것 같구나.' : '아직 아무도 맡기지 않았단다.',
      }),
    ]));
    if (picking && free && !devMode) {
      parts.push(el('span', { className: 'pk-xs pk-muted', text: '맡길 포켓몬을 고르세요. (배틀할 수 있는 포켓몬이 1마리는 남아야 해요)' }));
      parts.push(facilityPartyPicker(db, rs, {
        check: (mon) => (isEggMon(mon) ? { ok: false, label: '알은 맡길 수 없어요' } : { ok: true, label: '맡기기' }),
        onPick: (idx) => {
          const res = depositToDaycare(db, rs, idx, { devMode });
          if (!res.ok) changed(res.reason, true);
          else {
            picking = false;
            changed(res.msg);
          }
        },
      }));
    }
    parts.push(el('span', { className: 'pk-xs pk-muted', text: '맡긴 포켓몬은 배틀 턴마다 경험치를 얻어요. 찾을 때 수수료 100원 + 오른 레벨 × 100원.' }));
    shell.content.replaceChildren(...parts);
  }
  paint();
  return shell.backdrop;
}

/** 영원시티 한방약 상점. */
export function renderHerbShopModal(db, regionState, { onChange, onClose } = {}) {
  const shell = facilityShell(regionState, {
    name: 'herb',
    title: '한방약 상점',
    subtitle: '영원시티',
    npc: 'herb',
    line: '값싸고 잘 듣는 한방약이야. 조금 쓰긴 하지만!',
    onClose,
  });
  const { listEl } = facilityStockList(db, regionState, HERB_STOCK, {
    notice: shell.notice,
    onBought: () => {
      onChange?.();
      shell.syncMoney();
    },
  });
  shell.content.replaceChildren(listEl);
  return shell.backdrop;
}

/** 꽃향기마을 플라워숍: one free berry a day + berry counter. */
export function renderFlowerShopModal(db, regionState, { gracidea = false, onChange, onClose } = {}) {
  const rs = regionState;
  const shell = facilityShell(rs, {
    name: 'flower',
    title: '플라워숍 「꽃향기」',
    subtitle: '꽃향기마을',
    npc: 'flower',
    line: gracidea
      ? '어머, 쉐이미잖아요! 이 그라시데아꽃을 드릴게요. 낮에 쉐이미에게 써 보세요!'
      : '어서 오세요! 오늘의 열매를 하나 드릴게요.',
    onClose,
  });
  const berries = Object.values(db?.items || {}).filter((it) => it?.pocket === 'berries' && Number(it.buyPrice) > 0).map((it) => it.slug);
  const stock = facilityStockList(db, rs, berries, {
    notice: shell.notice,
    onBought: () => {
      onChange?.();
      shell.syncMoney();
    },
  });
  const freeBox = el('div', { className: 'pk-fac-free' });
  function paintFree() {
    const claimed = rs.flowerClaimedStamp === todayKey();
    freeBox.replaceChildren(
      el('div', { className: 'pk-stack', style: { gap: '2px', flex: '1', minWidth: '0' } }, [
        el('strong', { text: '오늘의 무료 열매' }),
        el('span', { className: 'pk-xs pk-muted', text: claimed ? '오늘은 이미 받았어요. 내일 또 와 주세요!' : '하루에 한 번, 열매 하나를 무료로 받을 수 있어요.' }),
      ]),
      el('button', {
        type: 'button',
        className: 'pk-btn pk-btn-primary',
        disabled: claimed,
        dataset: { pkFlower: 'free' },
        text: claimed ? '받음' : '무료 열매 받기',
        onClick: () => {
          const res = claimFlowerBerry(db, rs);
          if (!res.ok) {
            shell.notice(res.reason, true);
            return;
          }
          shell.say(res.msg);
          shell.notice(`${withJosa(res.nameKo, '을', '를')} 받았다!`);
          onChange?.();
          paintFree();
          stock.paint();
        },
      }),
    );
  }
  paintFree();
  if (gracidea) shell.notice('그라시데아꽃을 받았다!');
  shell.content.replaceChildren(freeBox, el('div', { className: 'pk-ctrl-section-title', text: '열매 판매' }), stock.listEl);
  return shell.backdrop;
}

/** 장막시티 백화점: 1F–5F and B1F floor tabs. */
export function renderDeptStoreModal(db, regionState, { onChange, onClose } = {}) {
  const rs = regionState;
  let floor = Math.min(deptLastFloor, DEPT_FLOORS.length - 1);
  const shell = facilityShell(rs, {
    name: 'dept-store',
    title: '장막 백화점',
    subtitle: '장막시티',
    npc: 'dept',
    line: '장막 백화점에 어서 오세요! 층을 골라 주세요.',
    size: 'pk-modal-lg',
    onClose,
  });
  const tabsEl = el('div', { className: 'pk-tabs pk-fac-floors', role: 'tablist' });
  const paneEl = el('div', { className: 'pk-fac-floor' });
  function paint() {
    tabsEl.replaceChildren(...DEPT_FLOORS.map(([f, label], i) => el('button', {
      type: 'button',
      role: 'tab',
      className: `pk-tab ${i === floor ? 'is-active' : ''}`,
      'aria-selected': String(i === floor),
      dataset: { pkFloor: f },
      text: `${f} ${label}`,
      onClick: () => {
        if (floor === i) return;
        floor = i;
        deptLastFloor = i;
        paint();
      },
    })));
    const [f, label, slugs] = DEPT_FLOORS[floor];
    const extras = Object.values(db.items).filter(item =>
      (f === '4F' && item.evoItem) || (f === '3F' && item.numbers?.arceus_type));
    const stock = slugs ? [...slugs, ...extras.map(item => item.slug)] : Object.values(db.items).filter(item => item.mint).map(item => item.slug);
    const { listEl } = facilityStockList(db, rs, stock, {
      notice: shell.notice,
      onBought: () => {
        onChange?.();
        shell.syncMoney();
      },
    });
    paneEl.replaceChildren(listEl);
    if (f === '3F') {
      const note = el('div', { className: 'pk-fac-note pk-xs pk-muted' });
      const sections = el('div', { className: 'pk-tabs' });
      let machines;
      function show(machinesOn) {
        if (machinesOn && !machines) {
          machines = buildTmPocket(db, rs, { onBuy: move => {
            const result = buyMachine(db, rs, move.slug);
            if (result.ok) {
              shell.syncMoney();
              onChange?.();
            }
            shell.notice(result.ok ? `${move.nameKo} 기술머신 1개를 가방에 넣었어요.` : result.reason, !result.ok);
            return result.ok;
          } });
        }
        sections.replaceChildren(...['타입 강화 도구', '기술머신'].map((name, i) => el('button', {
          type: 'button', className: 'pk-tab' + (machinesOn === Boolean(i) ? ' is-active' : ''),
          text: name, 'aria-pressed': String(machinesOn === Boolean(i)), onClick: () => show(Boolean(i)),
        })));
        note.textContent = machinesOn ? `한 개에 ${formatMoney(TM_PRICE)} · 가방에서 한 번씩 사용할 수 있어요.`
          : '플레이트를 지니면 해당 타입 기술이 강해져요. 멀티타입 특성의 아르세우스는 타입도 바뀌어요.';
        paneEl.replaceChildren(sections, note, machinesOn ? machines : listEl);
      }
      show(false);
    }
    shell.say(`${f} ${label} 매장입니다.`);
  }
  paint();
  shell.content.replaceChildren(tabsEl, paneEl);
  return shell.backdrop;
}

/** 무쇠시티 화석 복원소. */
export function renderFossilModal(db, regionState, { onChange, onClose } = {}) {
  const rs = regionState;
  const shell = facilityShell(rs, {
    name: 'fossil',
    title: '화석 복원소',
    subtitle: '무쇠시티 탄갱박물관',
    npc: 'fossil',
    line: '화석을 가져오면 옛날 포켓몬으로 되살려 주지!',
    onClose,
  });
  let revived = null;
  function paint() {
    const rows = FOSSILS.map(([slug, key]) => {
      const item = getItem(db, slug);
      const sp = getSpecies(db, key);
      const have = Number(rs?.bag?.[slug] || 0);
      return el('div', { className: 'pk-item-row', dataset: { pkFossil: slug } }, [
        itemImg(item, 34),
        el('div', { className: 'pk-item-info' }, [
          el('strong', { text: `${item?.nameKo || slug} → ${sp?.nameKo || key}` }),
          el('span', { className: 'pk-xs pk-muted', text: have ? `보유 ${have}개 · Lv.20으로 되살아나요` : '가지고 있지 않아요' }),
        ]),
        makeImg(sp?.sprites?.box || `pokemon/box/${key}.png`, sp?.nameKo || '', { size: 40, pixel: true }),
        el('button', {
          type: 'button',
          className: 'pk-btn pk-btn-sm pk-btn-primary',
          disabled: !have,
          dataset: { pkFossilRestore: slug },
          text: '복원',
          onClick: () => {
            const res = restoreFossil(db, rs, slug);
            if (!res.ok) {
              shell.notice(res.reason, true);
              return;
            }
            revived = res.mon;
            shell.say(res.msg);
            shell.notice(res.destination === 'box' ? `${res.msg} (파티가 가득 차 PC로 보냈어요)` : res.msg);
            onChange?.();
            paint();
          },
        }),
      ]);
    });
    shell.content.replaceChildren(
      revived ? el('div', { className: 'pk-fac-result' }, [
        fluidSprite(monSprite(db, revived, 'front', 80), 'pk-fac-result-img'),
        el('strong', { text: `${monName(db, revived)} ${lvText(revived)}` }),
      ]) : null,
      el('div', { className: 'pk-item-list' }, rows),
    );
  }
  paint();
  return shell.backdrop;
}

/** A townsperson's gift Pokémon (`world.gifts[].facility`): received once, then just a chat. */
export function renderGiftModal(db, regionState, gift, { onChange, onClose } = {}) {
  const rs = regionState;
  const sp = getSpecies(db, gift.key);
  const claimed = isGiftClaimed(rs, gift.id);
  const shell = facilityShell(rs, {
    name: `gift-${gift.id}`,
    title: gift.titleKo,
    subtitle: gift.placeKo,
    npc: gift.facility,
    line: claimed ? gift.thanksKo : gift.offerKo,
    onClose,
  });
  if (claimed) return shell.backdrop;
  const showMon = (mon) => el('div', { className: 'pk-fac-result' }, [
    fluidSprite(monSprite(db, mon, 'front', 80), 'pk-fac-result-img'),
    el('strong', { text: `${sp.nameKo} Lv.${gift.level}` }),
  ]);
  shell.content.replaceChildren(
    showMon({ key: gift.key }),
    el('button', {
      type: 'button',
      className: 'pk-btn pk-btn-primary',
      style: { width: '100%' },
      dataset: { pkGift: gift.id },
      text: `${withJosa(sp.nameKo, '을', '를')} 받는다`,
      onClick: () => {
        const res = claimGift(db, rs, gift);
        if (!res.ok) {
          shell.notice(res.reason, true);
          return;
        }
        shell.say(gift.thanksKo);
        shell.notice(res.msg);
        shell.content.replaceChildren(showMon(res.mon));
        onChange?.();
      },
    }),
  );
  return shell.backdrop;
}

/** 영원시티 로토무의 방: pick a Rotom, then the appliance it enters (and a move to forget when all four are full). */
export function renderRotomRoomModal(db, regionState, { onChange, onClose } = {}) {
  const rs = regionState;
  let pick = getParty(rs).findIndex(isRotom);
  let waiting = null; // form waiting for a move to forget
  const shell = facilityShell(rs, {
    name: 'rotom-room',
    title: '로토무의 방',
    subtitle: '영원시티 · 갤럭시단 영원빌딩',
    npc: 'rotom',
    line: pick >= 0 ? '전자 제품이 줄지어 있다. 어디에 들여보낼까?' : '전자 제품이 줄지어 있다. 로토무를 데려오면 무슨 일이 생길 것 같다.',
    onClose,
  });
  const change = (key, replaceIdx = null) => {
    const res = changeRotomForm(db, rs, getParty(rs)[pick], key, replaceIdx);
    if (res.needsReplace) {
      waiting = key;
      shell.say(`${withJosa(getMove(db, res.move)?.nameKo, '을', '를')} 배우려면 기술 하나를 잊어야 해요.`);
      paint();
      return;
    }
    waiting = null;
    if (!res.ok) shell.notice(res.reason, true);
    else {
      shell.say(res.msg);
      shell.notice(res.msg);
      onChange?.();
    }
    paint();
  };
  function paint() {
    const mon = getParty(rs)[pick];
    const parts = [facilityPartyPicker(db, rs, {
      selected: pick,
      check: (m) => (isRotom(m) ? { ok: true, label: getSpecies(db, m.key).formKo } : { ok: false, label: isEggMon(m) ? '알' : '로토무가 아니에요' }),
      onPick: (idx) => { pick = idx; waiting = null; paint(); },
    })];
    if (isRotom(mon) && waiting) {
      parts.push(
        el('div', { className: 'pk-ctrl-section-title', text: '잊을 기술' }),
        el('div', { className: 'pk-fac-moves' }, normalizeMoves(db, mon).map((m, idx) => el('button', {
          type: 'button',
          className: 'pk-fac-move',
          dataset: { pkRotomForget: idx },
          text: getMove(db, m.slug)?.nameKo || m.slug,
          onClick: () => change(waiting, idx),
        }))),
        el('button', { type: 'button', className: 'pk-btn pk-btn-sm', text: '취소', onClick: () => { waiting = null; paint(); } }),
      );
    } else if (isRotom(mon)) {
      parts.push(
        el('div', { className: 'pk-ctrl-section-title', text: '들어갈 전자 제품' }),
        el('div', { className: 'pk-item-list' }, ROTOM_FORMS.map((form) => {
          const sp = getSpecies(db, form.key);
          const here = String(mon.key) === form.key;
          return el('div', { className: 'pk-item-row' }, [
            makeImg(sp.sprites.box, sp.nameKo, { size: 40, pixel: true }),
            el('div', { className: 'pk-item-info' }, [
              el('strong', { text: form.move ? `${form.appliance} → ${sp.formKo}` : form.appliance }),
              el('span', { className: 'pk-xs pk-muted', text: form.move ? `${getMove(db, form.move)?.nameKo} 습득` : '폼 전용 기술을 잊어요' }),
            ]),
            el('button', {
              type: 'button',
              className: 'pk-btn pk-btn-sm pk-btn-primary',
              disabled: here,
              dataset: { pkRotomForm: form.key },
              text: here ? '지금 모습' : '바꾸기',
              onClick: () => change(form.key),
            }),
          ]);
        })),
      );
    }
    shell.content.replaceChildren(...parts);
  }
  paint();
  return shell.backdrop;
}

/** 들판시티 기술 매니아: heart scale (or 2,000원) → a forgotten level-up move. */
export function renderMoveReminderModal(db, regionState, { onChange, onClose } = {}) {
  const rs = regionState;
  let pick = -1;
  let moveSlug = null;
  let payWith = Number(rs?.bag?.['heart-scale'] || 0) > 0 ? 'heart-scale' : 'money';
  const shell = facilityShell(rs, {
    name: 'move-reminder',
    title: '기술 매니아',
    subtitle: '들판시티',
    npc: 'reminder',
    line: '하트비늘 1개(또는 2,000원)면 잊어버린 기술을 떠올리게 해 주지!',
    onClose,
  });
  const learn = (replaceIdx) => {
    const res = remindMove(db, rs, { area: 'party', idx: pick }, moveSlug, replaceIdx, { payWith });
    if (!res.ok) {
      shell.notice(res.reason, true);
      return;
    }
    shell.say(res.msg);
    shell.notice(res.msg);
    moveSlug = null;
    if (!(Number(rs?.bag?.['heart-scale'] || 0) > 0)) payWith = 'money';
    onChange?.();
    shell.syncMoney();
    paint();
  };
  function paint() {
    const scales = Number(rs?.bag?.['heart-scale'] || 0);
    const parts = [
      el('div', { className: 'pk-fac-pay', role: 'group', 'aria-label': '지불 방법' }, [
        el('button', {
          type: 'button',
          className: `pk-fac-chip ${payWith === 'heart-scale' ? 'is-on' : ''}`,
          'aria-pressed': String(payWith === 'heart-scale'),
          disabled: !scales,
          dataset: { pkPay: 'heart-scale' },
          text: `하트비늘 1개 (보유 ${scales})`,
          onClick: () => { payWith = 'heart-scale'; paint(); },
        }),
        el('button', {
          type: 'button',
          className: `pk-fac-chip ${payWith === 'money' ? 'is-on' : ''}`,
          'aria-pressed': String(payWith === 'money'),
          dataset: { pkPay: 'money' },
          text: `${formatMoney(REMINDER_PRICE)}`,
          onClick: () => { payWith = 'money'; paint(); },
        }),
      ]),
      facilityPartyPicker(db, rs, {
        selected: pick,
        check: (mon) => {
          if (isEggMon(mon)) return { ok: false, label: '알' };
          const n = getLearnablePastMoves(db, mon).length;
          return { ok: n > 0, label: n ? `떠올릴 기술 ${n}개` : '떠올릴 기술 없음' };
        },
        onPick: (idx) => {
          pick = idx;
          moveSlug = null;
          paint();
        },
      }),
    ];
    const mon = getParty(rs)[pick];
    if (mon && !isEggMon(mon)) {
      const list = getLearnablePastMoves(db, mon);
      parts.push(el('div', { className: 'pk-ctrl-section-title', text: `${withJosa(monName(db, mon), '이', '가')} 떠올릴 수 있는 기술` }));
      parts.push(el('div', { className: 'pk-fac-moves' }, list.map((m) => {
        const info = getMove(db, m.slug);
        return el('button', {
          type: 'button',
          className: `pk-fac-move ${moveSlug === m.slug ? 'is-active' : ''}`,
          dataset: { pkRemind: m.slug },
          onClick: () => {
            moveSlug = m.slug;
            if ((mon.moves || []).length < 4) learn(null);
            else paint();
          },
        }, [
          typeIcon(db, info?.type),
          el('span', { className: 'pk-fac-move-name', text: m.nameKo }),
          el('span', { className: 'pk-xs pk-muted', text: `${m.level ? `Lv.${m.level}` : '진화 기술'} · ${CATEGORY_KO[info?.category] || '-'} · 위력 ${info?.power ?? '-'}` }),
        ]);
      })));
      if (moveSlug && (mon.moves || []).length >= 4) {
        parts.push(el('div', { className: 'pk-ctrl-section-title', text: `${getMove(db, moveSlug)?.nameKo || moveSlug} 대신 잊을 기술` }));
        parts.push(el('div', { className: 'pk-fac-moves' }, (mon.moves || []).map((mv, i) => {
          const info = getMove(db, mv?.slug || mv);
          return el('button', {
            type: 'button',
            className: 'pk-fac-move is-forget',
            dataset: { pkReplace: i },
            onClick: () => learn(i),
          }, [typeIcon(db, info?.type), el('span', { className: 'pk-fac-move-name', text: info?.nameKo || mv?.slug }), el('span', { className: 'pk-xs pk-muted', text: '잊고 배우기' })]);
        })));
      }
    }
    shell.content.replaceChildren(...parts);
  }
  paint();
  return shell.backdrop;
}

/** 운하시티 기술 잊기 할아버지 (a Pokémon always keeps one move). */
export function renderMoveDeleterModal(db, regionState, { onChange, onClose } = {}) {
  const rs = regionState;
  let pick = -1;
  let confirmIdx = -1;
  const shell = facilityShell(rs, {
    name: 'move-deleter',
    title: '기술 잊기',
    subtitle: '운하시티',
    npc: 'deleter',
    line: '어느 포켓몬의 기술을 잊게 해 줄까?',
    onClose,
  });
  function paint() {
    const parts = [facilityPartyPicker(db, rs, {
      selected: pick,
      check: (mon) => (isEggMon(mon)
        ? { ok: false, label: '알' }
        : { ok: (mon.moves || []).length > 1, label: (mon.moves || []).length > 1 ? `기술 ${(mon.moves || []).length}개` : '기술이 1개뿐' }),
      onPick: (idx) => {
        pick = idx;
        confirmIdx = -1;
        paint();
      },
    })];
    const mon = getParty(rs)[pick];
    if (mon && !isEggMon(mon)) {
      const only = (mon.moves || []).length <= 1;
      parts.push(el('div', { className: 'pk-ctrl-section-title', text: `${monName(db, mon)}의 기술` }));
      parts.push(el('div', { className: 'pk-fac-moves' }, (mon.moves || []).map((mv, i) => {
        const info = getMove(db, mv?.slug || mv);
        const asking = confirmIdx === i;
        return el('button', {
          type: 'button',
          className: `pk-fac-move ${asking ? 'is-confirm' : ''}`,
          disabled: only,
          dataset: { pkForget: i },
          onClick: () => {
            if (!asking) {
              confirmIdx = i;
              paint();
              return;
            }
            const res = deleteMonMove(rs, { area: 'party', idx: pick }, i);
            confirmIdx = -1;
            if (!res.ok) {
              shell.notice(res.reason, true);
              paint();
              return;
            }
            const msg = `${withJosa(monName(db, mon), '은', '는')} ${withJosa(getMove(db, res.removed)?.nameKo || res.removed, '을', '를')} 깨끗이 잊었다!`;
            shell.say(msg);
            shell.notice(msg);
            onChange?.();
            paint();
          },
        }, [
          typeIcon(db, info?.type),
          el('span', { className: 'pk-fac-move-name', text: info?.nameKo || mv?.slug }),
          el('span', { className: 'pk-xs', style: { color: asking ? 'var(--bad)' : 'var(--muted)' }, text: only ? '최소 1개는 남아야 해요' : asking ? '한 번 더 누르면 잊어요' : '잊게 하기' }),
        ]);
      })));
    }
    shell.content.replaceChildren(...parts);
  }
  paint();
  return shell.backdrop;
}

/** 영원시티 / 연고시티 작명가. */
export function renderNameRaterModal(db, regionState, { locationKo = '', onChange, onClose } = {}) {
  const rs = regionState;
  let pick = -1;
  const shell = facilityShell(rs, {
    name: 'name-rater',
    title: '작명가',
    subtitle: locationKo,
    npc: 'rater',
    line: '포켓몬에게 더 멋진 이름을 지어 주겠나?',
    onClose,
  });
  function paint() {
    const parts = [facilityPartyPicker(db, rs, {
      selected: pick,
      check: (mon) => (isEggMon(mon) ? { ok: false, label: '알' } : { ok: true, label: '이름 바꾸기' }),
      onPick: (idx) => {
        pick = idx;
        paint();
      },
    })];
    const mon = getParty(rs)[pick];
    if (mon && !isEggMon(mon)) {
      const speciesName = getSpecies(db, monKey(mon))?.nameKo || mon.nickname;
      const apply = (name) => {
        const res = renameMon(rs, { area: 'party', idx: pick }, name);
        if (!res.ok) {
          shell.notice(res.reason, true);
          return;
        }
        shell.say(res.msg);
        shell.notice(`${withJosa(res.nickname, '으로', '로')} 이름을 바꿨어요.`);
        onChange?.();
        paint();
      };
      const input = el('input', {
        type: 'text',
        className: 'pk-input',
        maxlength: 10,
        'aria-label': '새 이름',
        placeholder: '새 이름 (10자까지)',
        dataset: { pkRater: 'input' },
        onKeyDown: (e) => {
          if (e.isComposing || e.key !== 'Enter') return;
          e.preventDefault();
          e.stopPropagation();
          apply(input.value);
        },
      });
      input.value = monName(db, mon);
      parts.push(el('div', { className: 'pk-fac-rename' }, [
        input,
        el('button', { type: 'button', className: 'pk-btn pk-btn-primary', dataset: { pkRater: 'save' }, text: '이름 바꾸기', onClick: () => apply(input.value) }),
        el('button', { type: 'button', className: 'pk-btn', disabled: mon.nickname === speciesName, dataset: { pkRater: 'reset' }, text: '원래 이름으로', onClick: () => apply(speciesName) }),
      ]));
    }
    shell.content.replaceChildren(...parts);
  }
  paint();
  return shell.backdrop;
}

/** 잔모래마을 마박사 연구소: Pokédex evaluation. */
export function renderLabEvalModal(db, regionState, { onClose } = {}) {
  const res = evaluatePokedex(db, regionState);
  const shell = facilityShell(regionState, {
    name: 'lab',
    title: '마박사 연구소',
    subtitle: '잔모래마을',
    npc: 'lab',
    line: res.commentKo,
    onClose,
  });
  const meter = (label, n, key) => el('div', { className: 'pk-fac-meter', dataset: { pkLab: key } }, [
    el('div', { className: 'pk-row-between pk-xs' }, [el('strong', { text: label }), el('span', { text: `${n} / ${res.total}` })]),
    el('div', { className: 'pk-bar-track' }, [el('div', { className: 'pk-bar-fill', style: { width: `${Math.round((n / Math.max(1, res.total)) * 100)}%` } })]),
  ]);
  shell.content.replaceChildren(
    el('div', { className: 'pk-card pk-stack', style: { gap: '10px' } }, [
      el('strong', { text: '신오도감 평가' }),
      meter('발견한 포켓몬', res.seen, 'seen'),
      meter('잡은 포켓몬', res.caught, 'caught'),
      res.complete ? el('span', { className: 'pk-pill pk-pill-good', text: '신오도감 완성!' }) : null,
    ]),
  );
  return shell.backdrop;
}

/** 장막시티 마사지 (friendship +10, once a day). */
export function renderMassageModal(db, regionState, { onChange, onClose } = {}) {
  const rs = regionState;
  const shell = facilityShell(rs, {
    name: 'massage',
    title: '포켓몬 마사지',
    subtitle: '장막시티',
    npc: 'massage',
    line: '하루에 한 마리, 정성껏 마사지해 드려요!',
    onClose,
  });
  function paint() {
    const done = rs.massageStamp === todayKey();
    shell.content.replaceChildren(
      done ? el('div', { className: 'pk-fac-note pk-xs pk-muted', text: '오늘은 이미 마사지를 받았어요. 내일 또 오세요!' }) : null,
      facilityPartyPicker(db, rs, {
        check: (mon) => (isEggMon(mon) ? { ok: false, label: '알' } : { ok: !done, label: `친밀도 ${Math.min(255, Number(mon.happiness ?? 70))}` }),
        onPick: (idx) => {
          const res = massageMon(rs, idx);
          if (!res.ok) {
            shell.notice(res.reason, true);
            return;
          }
          shell.say(res.msg);
          shell.notice(res.msg);
          onChange?.();
          paint();
        },
      }),
    );
  }
  paint();
  return shell.backdrop;
}

/** Spray choice when two or more kinds are in the bag: `repels` = getOwnedRepels(). */
export function renderSprayPickerModal(db, repels, { onPick, onClose } = {}) {
  const list = Array.isArray(repels) ? repels : [];
  const { backdrop } = createModal({
    name: 'spray-picker',
    title: '스프레이 선택',
    subtitle: '야생 포켓몬 없이 트레이너에게 직행',
    size: 'pk-modal-sm',
    onClose,
    bodyChildren: [
      el('div', { className: 'pk-spray-list' }, list.map((r) => el('button', {
        type: 'button',
        className: 'pk-spray-btn',
        dataset: { pkSpray: r.slug },
        onClick: () => onPick?.(r.slug),
      }, [
        itemImg(getItem(db, r.slug), 32),
        el('span', { className: 'pk-spray-name', text: `${r.nameKo} (${r.trainers}명)` }),
        el('span', { className: 'pk-spray-qty', text: `×${r.qty}` }),
      ]))),
      el('span', { className: 'pk-xs pk-muted', text: '괄호 안의 수만큼 트레이너를 만날 때까지 야생 포켓몬이 나오지 않아요.' }),
    ],
  });
  return backdrop;
}

/** Spray ran out after a road trainer, more of the same kind in the bag: 예 / 아니오. */
/** Both devices went on separately: pick the progress to keep (closing = decide next time). */
export function renderSaveChoiceModal(db, options, { onPick, onClose } = {}) {
  const when = (at) => (at ? new Date(at).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');
  const card = ({ id, titleKo, save, at }) => {
    const rs = save.regions?.[save.currentRegion || 'sinnoh'] || {};
    const stage = (db.story?.stages || []).find((s) => s.id === rs.stageId);
    const top = Math.max(0, ...getParty(rs).map((m) => Number(m.level) || 0));
    return el('div', { className: 'pk-card-sub pk-stack', style: { gap: '8px', padding: '14px' }, dataset: { pkSave: id } }, [
      el('div', { className: 'pk-stack', style: { gap: '2px' } }, [
        el('strong', { text: titleKo }),
        el('span', { className: 'pk-xs pk-muted', text: when(at) }),
      ]),
      el('span', { style: { fontSize: '13px' }, text: stage?.locationKo || stage?.nameKo || '신오지방' }),
      el('span', { className: 'pk-xs pk-muted', text: `배지 ${rs.badges?.length || 0}개 · 잡은 포켓몬 ${rs.pokedexCaught?.length || 0}종 · 최고 Lv.${top}` }),
      el('button', {
        type: 'button',
        className: 'pk-btn pk-btn-primary',
        dataset: { pkSavePick: id },
        text: '이 진행으로 계속',
        onClick: () => onPick?.(id),
      }),
    ]);
  };
  const { backdrop } = createModal({
    name: 'save-choice',
    title: '어느 진행으로 이어 할까요?',
    size: 'pk-modal-md',
    onClose,
    bodyChildren: [
      el('p', { className: 'pk-muted', style: { margin: '0 0 12px', fontSize: '13px' }, text: '두 기기에서 따로 진행했어요. 고르지 않은 쪽은 이 기기에 따로 보관해요.' }),
      el('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px' } }, options.map(card)),
    ],
  });
  return backdrop;
}

export function renderSprayExpireModal(db, expired, { onYes, onNo } = {}) {
  const item = getItem(db, expired?.slug);
  const { backdrop } = createModal({
    name: 'spray-expire',
    title: '스프레이',
    size: 'pk-modal-sm',
    onClose: () => onNo?.(),
    bodyChildren: [
      el('div', { className: 'pk-spray-expire' }, [
        itemImg(item, 40),
        el('div', { className: 'pk-stack', style: { gap: '3px', minWidth: '0' } }, [
          el('strong', { dataset: { pkSprayMsg: '1' }, text: expired?.messageKo || '스프레이의 효과가 떨어졌다! 또 쓰시겠습니까?' }),
          el('span', { className: 'pk-xs pk-muted', dataset: { pkSprayLeft: '1' }, text: `남은 ${expired?.nameKo || item?.nameKo || '스프레이'} ×${expired?.remainingInBag ?? 0}` }),
        ]),
      ]),
      el('div', { className: 'pk-spray-yesno' }, [
        el('button', { type: 'button', className: 'pk-btn pk-btn-primary', dataset: { pkSprayAnswer: 'yes' }, text: '예', onClick: () => onYes?.() }),
        el('button', { type: 'button', className: 'pk-btn', dataset: { pkSprayAnswer: 'no' }, text: '아니오', onClick: () => onNo?.() }),
      ]),
    ],
  });
  return backdrop;
}

export function renderArrivalChoices(leads, { onPick, onClose, title = '어디로 향할까요?', stayLabel = '', onStay = onClose }) {
  return createModal({
    name: 'arrival',
    title,
    onClose,
    bodyChildren: [el('div', { className: 'pk-stack', style: { gap: '10px' } },
      leads.map(lead => el('button', {
        type: 'button', className: 'pk-btn pk-btn-wide',
        dataset: { pkDestination: lead.stageId },
        text: lead.titleKo, onClick: () => onPick(lead.stageId),
      })).concat(stayLabel ? [el('button', {
        type: 'button', className: 'pk-btn pk-btn-wide', dataset: { pkDestination: 'stay' },
        text: stayLabel, onClick: onStay,
      })] : []))],
  }).backdrop;
}

export function renderJourneyLog(db, rs, goal, { onClose }) {
  const byId = new Map(db.story.stages.map(s => [s.id, s]));
  const entries = [...new Set(rs.completedStages)].reverse().map(id => byId.get(id)).filter(Boolean);
  const records = entries.map(s => el('li', { className: 'pk-journey-record' }, [
    s.side || s.postgame ? el('span', { className: 'pk-xs pk-muted', text: s.side ? '곁길' : '전당 등록 후' }) : null,
    el('strong', { text: s.nameKo }),
    s.descKo ? el('div', { className: 'pk-xs pk-muted', text: s.descKo }) : null,
  ]));
  return createModal({
    name: 'journey', title: '스토리 가이드', onClose, size: 'pk-modal-md',
    bodyChildren: [
      el('div', { className: 'pk-card-sub pk-stack' }, [
        el('span', { className: 'pk-xs pk-muted', text: '다음 목표' }), el('strong', { text: goal }),
      ]),
      el('h3', { text: `완료한 이야기 · ${entries.length}개` }),
      entries.length ? el('ol', { className: 'pk-journey-log' }, records)
        : el('p', { className: 'pk-muted', text: '첫 이야기를 마치면 여기에 기록돼요.' }),
    ],
  }).backdrop;
}
