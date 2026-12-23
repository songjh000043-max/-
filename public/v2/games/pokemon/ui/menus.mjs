// 포켓몬 신오지방 — 오버레이 메뉴 & 모달 UI 모듈
// Daily Cards TASTE.md 기준: 무채색·둥근 평면 카드, 1px 테두리, 다크모드 옅은 회색, 도트 스프라이트 선명하게.

import {
  MART_BONUS,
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
import { MACHINE_MAX, TM_PRICE, buyMachine, machineBlock, machineCount } from '../engine/machines.mjs';
import { createPkSwitch } from './stage.mjs';
import { createTownMapView } from './town_map.mjs';

import {
  TYPE_COLORS,
  STAT_META,
  CATEGORY_KO,
  el,
  makeImg,
  trainerImg,
  itemImg,
  getSpeciesMap,
  getSpecies,
  getMove,
  getItem,
  getRules,
  getTypeKo,
  typePill,
  genderBadge,
  monKey,
  monName,
  monHp,
  shinyStar,
  isEggMon,
  lvText,
  monSprite,
  normalizeMoves,
  toSet,
  isHmUnlocked,
  getMoney,
  formatMoney,
  getParty,
  getPlayerGender,
  getPlayerName,
  createModal,
  createNotice,
  fluidSprite,
} from './menu_kit.mjs';
import { DEPT_FLOORS, HERB_STOCK, TM_FLOOR, deptStock, flowerStock } from '../engine/item_sources.mjs';
import { buildTmPocket, discIcon } from './pt_bag.mjs';
import { facCounter, facModal, facPartyPicker, ptCoin, ptTabs, shopItemRow, shopPane } from './pt_fac.mjs';
import { ptButton, ptCategory, ptGauge, ptGender, ptMenu, ptMessage, ptSay, ptShiny, ptType } from './pt_kit.mjs';
import { playLearn } from './pt_learn.mjs';
import { partyCard } from './pt_party.mjs';


// Every screen keeps being imported from here, whichever module draws it.
export {
  assetUrl,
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
  renderBattleDetail,
  renderParty,
} from './pt_party.mjs';
export {
  renderPokemonDetail,
} from './pt_detail.mjs';
export {
  renderPokedex,
} from './pt_dex.mjs';
export {
  renderPCBox,
} from './pt_pc.mjs';
export {
  printMedal,
  renderTrainerCard,
} from './pt_card.mjs';
export {
  renderRegionHub,
} from './pt_hub.mjs';

const STARTER_FLAVOR = {
  '387': '단단한 등껍질과 높은 내구력을 지닌 풀 타입 파트너',
  '390': '민첩한 스피드와 강력한 격투·불꽃 기술의 어태커',
  '393': '강철 타입으로 진화해 탄탄한 상성을 자랑하는 파트너',
};

// ---------------------------------------------------------------------------
// 2. Starter Picker
// ---------------------------------------------------------------------------

export function renderStarterPicker(db, { onPick, onClose } = {}) {
  const starterIds = db?.pokedex?.starters || ['387', '390', '393'];
  let selectedKey = starterIds[0];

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
    onClick: () => onPick?.({ starterKey: selectedKey }),
  });

  const { backdrop } = createModal({
    name: 'starter-picker',
    title: '마박사의 가방 · 파트너 선택',
    size: 'pk-modal-lg',
    allowClose: Boolean(onClose),
    onClose,
    bodyChildren: [
      el('div', { className: 'pk-card-sub pk-stack', style: { gap: '8px' } }, [
        el('div', { className: 'pk-row', style: { gap: '10px' } }, [
          trainerImg('rowan', '마박사', 52),
          el('div', { className: 'pk-stack', style: { gap: '2px', flex: '1', minWidth: '0' } }, [
            el('strong', { text: '마음이 끌리는 포켓몬을 고르거라!' }),
            el('span', { className: 'pk-xs pk-muted', text: '함께 여행을 떠날 첫 번째 파트너 포켓몬이에요.' }),
          ]),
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
// 9. Friendly Shop (Buy / Sell + Premier Ball x10 bonus)
// ---------------------------------------------------------------------------

/**
 * Buy and sell lists shared by the Friendly Shop modal and the Pokémon Center. Returns `{ node, coin, show(tab) }`:
 * `tab` is 'buy' | 'sell', `coin` the money window for the counter.
 */
function buildShopPanel(db, regionState, stock, { onBuy, onSell } = {}) {
  const rs = regionState;
  const coin = ptCoin('', { dataset: { pkShopMoney: '1' } });
  const node = el('div', { className: 'pk-shop-pane' });
  let shown = null;

  const syncMoney = () => coin.set(formatMoney(getMoney(rs)));

  /** The bag and the money change at once; `onBuy` / `onSell` finish after saving (the modal may be gone by then). */
  const trade = (fn) => (entry, qty, total, done) => {
    const end = (res) => {
      done(Boolean(res?.ok));
      syncMoney();
    };
    const res = fn?.(entry.key, qty, total);
    if (res && typeof res.then === 'function') res.then(end, () => {});
    else end(res);
  };

  const buy = shopPane({ label: '파는 물건', empty: '지금은 파는 물건이 없어요.', enabled: typeof onBuy === 'function', onTrade: trade(onBuy) });
  const sell = shopPane({ label: '팔 도구', sell: true, empty: '팔 수 있는 도구가 없어요.', enabled: typeof onSell === 'function', onTrade: trade(onSell) });

  let mints = false;
  buy.set((Array.isArray(stock) ? stock : []).map((entry) => {
    const slug = typeof entry === 'string' ? entry : entry?.slug;
    const item = getItem(db, slug);
    const price = Number(entry?.price ?? item?.buyPrice ?? 0);
    if (!item || !(price > 0)) return null;
    const sec = item.mint && !mints ? '이 마을에서 파는 성격 민트' : '';
    if (sec) mints = true;
    return shopItemRow(rs, item, {
      unit: price,
      sec,
      tip: slug === MART_BONUS.buys ? `${MART_BONUS.per}개를 살 때마다 ${getItem(db, MART_BONUS.gives)?.nameKo || '프레미어볼'} 1개를 덤으로 드려요.` : '',
      data: { pkShopItem: slug },
      btnData: { pkShopBuy: slug },
    });
  }).filter(Boolean));

  function sellRows() {
    return Object.keys(rs?.bag || {}).map((slug) => {
      const item = getItem(db, slug);
      const unit = Number(item?.sellPrice ?? Math.floor(Number(item?.buyPrice || 0) / 2));
      if (!item || !(Number(rs.bag[slug]) > 0) || !(unit > 0) || item.pocket === 'key') return null;
      return shopItemRow(rs, item, { unit, sell: true, data: { pkShopItem: slug }, btnData: { pkShopSell: slug } });
    }).filter(Boolean);
  }

  function show(tab) {
    shown = tab === 'sell' ? sell : buy;
    if (shown === sell) sell.set(sellRows());
    else buy.sync();
    node.replaceChildren(shown.node);
    syncMoney();
  }

  syncMoney();
  return { node, coin, show };
}

const SHOP_TABS = [['buy', '사기'], ['sell', '팔기']];

export function renderShop(db, regionState, stock, { onBuy, onSell, onClose } = {}) {
  const shop = buildShopPanel(db, regionState, stock, { onBuy, onSell });
  const counter = facCounter({ sprite: 'trainers/clerk.png', name: '점원', line: '어서 오세요! 무엇을 찾으세요?', coins: [shop.coin] });
  const tabs = ptTabs('사기와 팔기', SHOP_TABS, 'buy', (id) => {
    counter.say(id === 'sell' ? '무엇을 파시겠어요?' : '어서 오세요! 무엇을 찾으세요?');
    shop.show(id);
  }, { data: 'pkShopTab' });
  shop.show('buy');

  const { backdrop } = facModal({
    name: 'shop',
    title: '프렌들리숍',
    size: 'pk-modal-md',
    onClose,
    bodyChildren: [counter.node, tabs.node, shop.node],
  });
  return backdrop;
}

// ---------------------------------------------------------------------------
// 9b. Pokémon Center (towns · cities · Pokémon League): nurse + heal tab + Friendly Shop tabs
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
  const points = ptCoin('', { dataset: { pkCenterPoints: '1' } });
  const counter = facCounter({ sprite: 'trainers/pokemoncenterlady.png', name: '간호순', coins: [points, shop.coin] });
  counter.line.classList.add('pk-center-line');
  const paneEl = el('div', { className: 'pk-center-pane' });

  // --- Heal tab: the slots of the party screen, redrawn after the rest
  const party = getParty(regionState);
  const partyEl = el('div', { className: 'pk-fx-party pk-ptx pk-ptp pk-center-party' });
  const healBtn = ptButton('', {
    tone: 'main',
    cls: 'pk-fx-wide pk-center-heal-btn',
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
    partyEl.replaceChildren(party.length
      ? el('div', { className: 'pk-ptx-grid', role: 'group', 'aria-label': '지닌 포켓몬' }, Array.from({ length: 6 }, (_, idx) => partyCard(db, party[idx] || null, { idx, cls: 'pk-center-mon' })))
      : el('div', { className: 'pk-empty', text: '아직 함께하는 포켓몬이 없어요.' }));
    const needs = party.some(monNeedsHeal);
    const have = Math.max(0, Math.floor(Number(getPoints?.() ?? 0)));
    points.set(devMode ? '0 P' : `${have.toLocaleString('ko-KR')} P`);
    healBtn.disabled = healing || !party.length || !needs;
    healBtn.textContent = !party.length
      ? '회복할 포켓몬이 없어요'
      : !needs
        ? '모두 건강해요'
        : `포켓몬을 쉬게 한다 · ${costLabel}`;
    if (tab !== 'heal') return;
    if (result?.ok) counter.say('오래 기다리셨습니다! 맡겨 주신 포켓몬이 모두 건강해졌어요.');
    else if (result && result.ok === false) counter.say(result.msg || `회복하려면 학습 포인트 ${withJosa(costLabel, '이', '가')} 있어야 해요.`);
    else counter.say(devMode ? '안녕하세요! 포켓몬센터입니다. 지금은 포인트 없이 쉬게 해 드려요.' : '안녕하세요! 포켓몬센터입니다. 포켓몬을 쉬게 해 드릴까요?');
  }

  function renderPane() {
    if (tab === 'heal') {
      paneEl.replaceChildren(healPane);
      syncHeal();
      return;
    }
    counter.say(tab === 'sell' ? '무엇을 파시겠어요?' : '프렌들리숍도 이곳에서 이용하실 수 있어요.');
    shop.show(tab === 'sell' ? 'sell' : 'buy');
    paneEl.replaceChildren(shop.node);
  }

  const tabs = ptTabs('포켓몬센터', [['heal', `회복 ${costLabel}`], ['shop', '사기'], ['sell', '팔기']], tab, (id) => {
    tab = id;
    renderPane();
  }, { cls: 'pk-center-tabs' });

  renderPane();
  if (tab !== 'heal') syncHeal();

  const { backdrop } = facModal({
    name: 'center',
    title: '포켓몬센터',
    subtitle: locationKo || '',
    size: 'pk-modal-md',
    onClose,
    bodyChildren: [counter.node, tabs.node, paneEl],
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
  amity: ['trainers/pokemoncenterlady.png', '광장 안내원'],
  underground: ['trainers/hiker.png', '지하 아저씨'],
  rotom: ['', ''],
};

const FOSSILS = [['skull-fossil', '408'], ['armor-fossil', '410']];
let deptLastFloor = 0;

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Common facility shell: the counter (person · one sentence · money) above the body.
 * `money: false` leaves the money window out where nothing is paid.
 * Returns `{ backdrop, panel, body, content, notice, say(text), syncMoney() }`.
 */
export function facilityShell(rs, { name, title, subtitle = '', npc, line = '', size = 'pk-modal-md', money = true, coins = [], who, onClose }) {
  const [sprite, npcName] = who || FACILITY_NPC[npc] || ['trainers/clerk.png', ''];
  const coin = ptCoin('', { className: 'pk-fac-money' });
  const counter = facCounter({ sprite, name: npcName, line, coins: [...coins, ...(money ? [coin] : [])] });
  const content = el('div', { className: 'pk-fac-content' });
  const { backdrop, panel, body } = facModal({
    cls: 'pk-fac-modal',
    name,
    title,
    subtitle,
    size,
    onClose,
    bodyChildren: [counter.node, content],
  });
  const notice = createNotice(panel);
  const syncMoney = () => coin.set(formatMoney(getMoney(rs)));
  syncMoney();
  return { backdrop, panel, body, content, notice, say: counter.say, syncMoney };
}

/** Party chooser for facilities: `check(mon)` → `{ ok, label }`. */
export const facilityPartyPicker = facPartyPicker;

/** Buy-only stock list for a facility counter (`buyFacilityItem`). Returns `{ listEl, paint() }`. */
export function facilityStockList(db, rs, slugs, { onBought, notice, priceOf } = {}) {
  const pane = shopPane({
    label: '파는 물건',
    empty: '지금은 파는 물건이 없어요.',
    onTrade: (entry, qty, total, done) => {
      const res = buyFacilityItem(db, rs, entry.key, qty, priceOf ? entry.unit : null);
      if (!res.ok) {
        notice?.(res.reason, true);
        done(false);
        return;
      }
      notice?.(`${res.nameKo} ${res.qty}개를 샀어요.`);
      done(true);
      onBought?.(res);
    },
  });
  pane.set(slugs.map((slug) => {
    const item = getItem(db, slug);
    const price = Number(priceOf?.(slug) ?? item?.buyPrice ?? 0);
    if (!item || !(price > 0)) return null;
    return shopItemRow(rs, item, { unit: price, data: { pkFacItem: slug }, btnData: { pkFacBuy: slug } });
  }).filter(Boolean));
  pane.node.classList.add('pk-fac-stock');
  return { listEl: pane.node, paint: pane.sync };
}

/** A Pokémon on the blue plate: front sprite and one line. */
function showMon(db, mon, text) {
  return el('div', { className: 'pk-fx-show pk-fac-result' }, [
    fluidSprite(monSprite(db, mon, 'front', 80), 'pk-fac-result-img'),
    el('strong', { text }),
  ]);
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
        el('div', { className: 'pk-dc-sprite', 'aria-hidden': 'true' }),
        el('strong', { text: '빈 자리' }),
        ptButton(picking ? '그만두다' : '맡긴다', {
          tone: picking ? '' : 'main',
          disabled: devMode,
          dataset: { pkDc: 'deposit' },
          onClick: () => {
            picking = !picking;
            shell.say(picking ? '어느 포켓몬을 맡기겠느냐?' : '어서 오너라! 포켓몬을 맡아서 키워 주마.');
            paint();
          },
        }),
      ]);
    }
    const { mon, levelsGained, fee } = slot;
    return el('div', { className: 'pk-dc-slot', dataset: { pkDcSlot: slotIdx } }, [
      el('div', { className: 'pk-dc-sprite' }, [fluidSprite(monSprite(db, mon, 'front', 80), 'pk-dc-img')]),
      el('strong', {}, [monName(db, mon), ' ', ptGender(mon.gender), ptShiny(mon)]),
      el('span', { className: 'pk-dc-line', text: `${lvText(mon)}${levelsGained ? ` · ${levelsGained}레벨 올랐어요` : ''}` }),
      el('span', { className: 'pk-dc-line', dataset: { pkDcFee: slotIdx }, text: `찾는 값 ${formatMoney(fee)}` }),
      ptButton('찾는다', {
        disabled: devMode || getMoney(rs) < fee,
        dataset: { pkDc: 'withdraw' },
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
      parts.push(el('p', { className: 'pk-fx-note pk-fac-lock', dataset: { pkDc: 'dev-lock' }, text: '개발자 모드에서는 키우미집을 쓸 수 없어요. 원래 세이브를 지키기 위해서예요.' }));
    }
    if (status.hasEgg) {
      parts.push(el('div', { className: 'pk-fx-paper pk-dc-egg', dataset: { pkDc: 'egg' } }, [
        makeImg('eggs/egg_front.png', '알', { size: 64, pixel: true }),
        el('div', { className: 'pk-dc-egg-text' }, [
          el('strong', { text: '맡긴 포켓몬이 알을 가지고 있었단다!' }),
          el('span', { text: '알은 지닌 포켓몬으로 가고, 자리가 없으면 PC로 가요. 배틀하거나 길을 걸으면 태어나요.' }),
        ]),
        ptButton('받는다', {
          tone: 'main',
          disabled: devMode,
          dataset: { pkDc: 'egg-take' },
          onClick: () => {
            const res = collectDaycareEgg(db, rs);
            if (!res.ok) changed(res.reason, true);
            else {
              shell.say('소중히 키워 주거라!');
              changed(res.destination === 'box' ? `${res.msg} 지닌 포켓몬이 가득 차서 PC로 보냈어요.` : res.msg);
            }
          },
        }),
      ]));
    }
    parts.push(el('div', { className: 'pk-dc-slots' }, status.slots.map(slotCard)));
    parts.push(ptMessage(compat.pair
      ? compat.messageKo || ''
      : status.slots.some(Boolean) ? '한 마리만으로는 심심해하는 것 같구나.' : '아직 아무도 맡기지 않았단다.',
    { className: `pk-dc-compat ${compat.pair ? '' : 'is-none'}`, dataset: { pkDc: 'compat', pkDcLevel: compat.level } }));
    if (picking && free && !devMode) {
      parts.push(facilityPartyPicker(db, rs, {
        check: (mon) => (isEggMon(mon) ? { ok: false, label: '못 맡겨요' } : { ok: true, label: '맡긴다' }),
        onPick: (idx) => {
          const res = depositToDaycare(db, rs, idx, { devMode });
          if (!res.ok) changed(res.reason, true);
          else {
            picking = false;
            shell.say('잘 맡아 두마. 가끔 보러 오너라!');
            changed(res.msg);
          }
        },
      }));
      parts.push(el('p', { className: 'pk-fx-note', text: '배틀할 수 있는 포켓몬이 한 마리는 남아 있어야 해요.' }));
    }
    else parts.push(el('p', { className: 'pk-fx-note', text: '맡긴 포켓몬은 배틀 턴마다 경험치를 얻어요. 찾을 때 100원에 오른 레벨마다 100원을 더 내요.' }));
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
  const stock = facilityStockList(db, rs, flowerStock(db), {
    notice: shell.notice,
    onBought: () => {
      onChange?.();
      shell.syncMoney();
    },
  });
  const freeBox = el('div', { className: 'pk-fx-paper pk-fac-free' });
  function paintFree() {
    const claimed = rs.flowerClaimedStamp === todayKey();
    freeBox.replaceChildren(
      el('div', { className: 'pk-fac-free-text' }, [
        el('strong', { text: '오늘의 열매' }),
        el('span', { text: claimed ? '오늘은 이미 받았어요. 내일 또 와 주세요.' : '하루에 한 번, 열매 하나를 그냥 받을 수 있어요.' }),
      ]),
      ptButton(claimed ? '받았어요' : '받는다', {
        tone: 'main',
        disabled: claimed,
        dataset: { pkFlower: 'free' },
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
  shell.content.replaceChildren(freeBox, el('h3', { className: 'pk-fx-title', text: '파는 열매' }), stock.listEl);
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
    line: '장막 백화점에 어서 오세요!',
    onClose,
  });
  const bought = () => {
    onChange?.();
    shell.syncMoney();
  };
  const paneEl = el('div', { className: 'pk-fac-floor' });
  const tabs = ptTabs('층', DEPT_FLOORS.map(([f, label]) => [f, f, { 'aria-label': `${f} ${label}` }]), DEPT_FLOORS[floor][0], (f) => {
    floor = DEPT_FLOORS.findIndex(([id]) => id === f);
    deptLastFloor = floor;
    paint();
  }, { data: 'pkFloor', cls: 'pk-fac-floors' });

  /** The TM counter: the searched list of the bag with the shop's detail window below it. */
  function machineShop() {
    const pane = shopPane({
      label: '기술머신',
      empty: '',
      onTrade: (entry, qty, total, done) => {
        const result = buyMachine(db, rs, entry.key, qty);
        if (result.ok) bought();
        shell.notice(result.ok ? `${entry.name} 기술머신 ${qty}개를 샀어요.` : result.reason, !result.ok);
        done(result.ok);
      },
    });
    const entries = new Map();
    const entryOf = (m) => {
      if (!entries.has(m.slug)) {
        const learners = () => getParty(rs).filter((mon) => !machineBlock(db, rs, mon, m.slug)).map((mon) => monName(db, mon));
        entries.set(m.slug, {
          key: m.slug,
          icon: () => discIcon(m.type),
          name: m.nameKo || m.slug,
          unit: TM_PRICE,
          count: () => machineCount(rs, m.slug),
          max: () => Math.floor(Math.min(getMoney(rs) / TM_PRICE, MACHINE_MAX - machineCount(rs, m.slug))),
          badges: () => [ptType(db, m.type), ptCategory(m.category)],
          meta: () => `위력 ${m.power || '-'} · 명중 ${m.accuracy ?? '-'} · PP ${m.pp ?? '-'}`,
          text: String(m.descKo || '').split(' | ')[1] || '',
          get tip() {
            const names = learners();
            return names.length ? `배울 수 있는 포켓몬 · ${names.join(', ')}` : '지금 지닌 포켓몬 가운데 새로 배울 포켓몬이 없어요.';
          },
          data: { pkTm: m.slug },
          btnData: { pkBuyTm: m.slug },
        });
      }
      return entries.get(m.slug);
    };
    const list = buildTmPocket(db, rs, { store: true, machineRow: (m) => pane.row(entryOf(m)), onList: (moves) => pane.adopt(moves.map(entryOf)) });
    return el('div', { className: 'pk-shopx' }, [list, pane.detailEl]);
  }

  function paint() {
    const [f, label] = DEPT_FLOORS[floor];
    const { listEl } = facilityStockList(db, rs, deptStock(db, f), { notice: shell.notice, onBought: bought });
    paneEl.replaceChildren(listEl);
    if (f === TM_FLOOR) {
      const note = el('p', { className: 'pk-fac-note pk-fx-note' });
      let machines;
      const show = (id) => {
        if (id === 'tm' && !machines) machines = machineShop();
        note.textContent = id === 'tm' ? `기술머신은 한 개에 ${formatMoney(TM_PRICE)}이고, 한 번 가르치면 없어져요.`
          : '플레이트를 지니면 같은 타입 기술이 강해져요. 멀티타입 특성인 아르세우스는 타입도 바뀌어요.';
        paneEl.replaceChildren(sections.node, note, id === 'tm' ? machines : listEl);
      };
      const sections = ptTabs('매장', [['items', '타입 강화 도구'], ['tm', '기술머신']], 'items', show, { data: 'pkDeptPart' });
      show('items');
    }
    shell.say(`${f} ${label} 매장입니다.`);
  }
  paint();
  shell.content.replaceChildren(tabs.node, paneEl);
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
    money: false,
    onClose,
  });
  let revived = null;
  function paint() {
    const rows = FOSSILS.map(([slug, key]) => {
      const item = getItem(db, slug);
      const sp = getSpecies(db, key);
      const have = Number(rs?.bag?.[slug] || 0);
      return el('div', { className: 'pk-item-row', dataset: { pkFossil: slug } }, [
        itemImg(item, 30),
        el('div', { className: 'pk-item-info' }, [
          el('strong', { text: item?.nameKo || slug }),
          el('span', { className: 'pk-small pk-muted', text: have ? `가진 수 ${have} · Lv.20 ${withJosa(sp?.nameKo || key, '으로', '로')} 되살아나요` : `${withJosa(sp?.nameKo || key, '이', '가')} 되는 화석이에요. 아직 없어요.` }),
        ]),
        makeImg(sp?.sprites?.box || `pokemon/box/${key}.png`, sp?.nameKo || '', { size: 40, pixel: true }),
        ptButton('되살린다', {
          tone: 'main',
          disabled: !have,
          dataset: { pkFossilRestore: slug },
          onClick: () => {
            const res = restoreFossil(db, rs, slug);
            if (!res.ok) {
              shell.notice(res.reason, true);
              return;
            }
            revived = res.mon;
            shell.say(res.msg);
            shell.notice(res.destination === 'box' ? `${res.msg} 지닌 포켓몬이 가득 차서 PC로 보냈어요.` : res.msg);
            onChange?.();
            paint();
          },
        }),
      ]);
    });
    shell.content.replaceChildren(...[
      revived ? showMon(db, revived, `${monName(db, revived)} ${lvText(revived)}`) : null,
      el('div', { className: 'pk-item-list' }, rows),
    ].filter(Boolean));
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
    money: false,
    onClose,
  });
  if (claimed) return shell.backdrop;
  shell.content.replaceChildren(
    showMon(db, { key: gift.key }, `${sp.nameKo} Lv.${gift.level}`),
    ptButton(`${withJosa(sp.nameKo, '을', '를')} 받는다`, {
      tone: 'main',
      cls: 'pk-fx-wide',
      dataset: { pkGift: gift.id },
      onClick: () => {
        const res = claimGift(db, rs, gift);
        if (!res.ok) {
          shell.notice(res.reason, true);
          return;
        }
        shell.say(gift.thanksKo);
        shell.notice(res.msg);
        shell.content.replaceChildren(showMon(db, res.mon, `${sp.nameKo} Lv.${gift.level}`));
        onChange?.();
      },
    }),
  );
  return shell.backdrop;
}

/** One line of a move list: type, name, a short note. */
function moveLine(db, slug, note, props = {}) {
  const info = getMove(db, slug);
  return el('button', { type: 'button', ...props, className: `pk-fx-move pk-fac-move ${props.className || ''}`.trim() }, [
    info?.type ? ptType(db, info.type) : el('span'),
    el('strong', { className: 'pk-fac-move-name', text: info?.nameKo || slug }),
    el('small', { text: note }),
  ]);
}

/** 영원시티 로토무의 방: pick a Rotom, then the appliance it enters (and a move to forget when all four are full). */
export function renderRotomRoomModal(db, regionState, { onChange, onClose } = {}) {
  const rs = regionState;
  let pick = getParty(rs).findIndex(isRotom);
  let waiting = null; // form waiting for a move to forget
  const idle = () => (pick >= 0 ? '전자 제품이 줄지어 있다. 어디에 들여보낼까?' : '전자 제품이 줄지어 있다. 로토무를 데려오면 무슨 일이 생길 것 같다.');
  const shell = facilityShell(rs, {
    name: 'rotom-room',
    title: '로토무의 방',
    subtitle: '영원시티',
    npc: 'rotom',
    line: idle(),
    money: false,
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
      check: (m) => (isRotom(m) ? { ok: true, label: getSpecies(db, m.key).formKo } : { ok: false, label: isEggMon(m) ? '알' : '못 들어가요' }),
      onPick: (idx) => { pick = idx; waiting = null; shell.say(idle()); paint(); },
    })];
    if (isRotom(mon) && waiting) {
      parts.push(
        el('h3', { className: 'pk-fx-title', text: '잊을 기술' }),
        el('div', { className: 'pk-fx-moves pk-fac-moves' }, normalizeMoves(db, mon).map((m, idx) => moveLine(db, m.slug, '잊고 배운다', {
          dataset: { pkRotomForget: idx },
          onClick: () => change(waiting, idx),
        }))),
        el('div', { className: 'pk-fx-acts' }, [ptButton('그만두다', { onClick: () => { waiting = null; shell.say(idle()); paint(); } })]),
      );
    } else if (isRotom(mon)) {
      parts.push(
        el('h3', { className: 'pk-fx-title', text: '들어갈 전자 제품' }),
        el('div', { className: 'pk-item-list' }, ROTOM_FORMS.map((form) => {
          const sp = getSpecies(db, form.key);
          const here = String(mon.key) === form.key;
          return el('div', { className: 'pk-item-row' }, [
            makeImg(sp.sprites.box, sp.nameKo, { size: 40, pixel: true }),
            el('div', { className: 'pk-item-info' }, [
              el('strong', { text: form.move ? `${form.appliance} · ${sp.formKo}` : form.appliance }),
              el('span', { className: 'pk-small pk-muted', text: form.move ? `${withJosa(getMove(db, form.move)?.nameKo, '을', '를')} 배워요` : '모습에 딸린 기술을 잊어요' }),
            ]),
            ptButton(here ? '지금 모습' : '들여보낸다', {
              tone: here ? '' : 'main',
              disabled: here,
              dataset: { pkRotomForm: form.key },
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

/** 들판시티 기술 매니아: one heart scale → a forgotten level-up move. */
export function renderMoveReminderModal(db, regionState, { onChange, onClose } = {}) {
  const rs = regionState;
  let pick = -1;
  let moveSlug = null;
  const scales = () => Number(rs?.bag?.['heart-scale'] || 0);
  const HAVE = '하트비늘 하나만 주면 잊어버린 기술을 떠올리게 해 주지!';
  const NONE = '하트비늘이 없구먼. 하나 가져오면 잊어버린 기술을 떠올리게 해 주지!';
  const purse = ptCoin('', { className: 'pk-fac-scales', dataset: { pkScales: '1' } });
  const shell = facilityShell(rs, {
    name: 'move-reminder',
    title: '기술 매니아',
    subtitle: '들판시티',
    npc: 'reminder',
    line: scales() ? HAVE : NONE,
    money: false,
    coins: [purse],
    onClose,
  });
  let busy = false;
  const learn = async (replaceIdx) => {
    if (busy) return;
    const mon = getParty(rs)[pick];
    const res = remindMove(db, rs, { area: 'party', idx: pick }, moveSlug, replaceIdx);
    if (!res.ok) {
      shell.notice(res.reason, true);
      return;
    }
    moveSlug = null;
    busy = true;
    onChange?.();
    paint();
    // The scene says what was forgotten and learned.
    await playLearn(shell.panel, db, mon, { forgot: res.replaced || null, learned: res.learned });
    busy = false;
    shell.say(scales() ? HAVE : NONE);
  };
  function paint() {
    const have = scales();
    purse.set(`하트비늘 ${have}개`);
    if (!have) pick = -1;
    const parts = [
      facilityPartyPicker(db, rs, {
        selected: pick,
        check: (mon) => {
          if (isEggMon(mon)) return { ok: false, label: '알' };
          const n = getLearnablePastMoves(db, mon).length;
          return { ok: have > 0 && n > 0, label: n ? `기술 ${n}개` : '없어요' };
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
      parts.push(el('h3', { className: 'pk-fx-title', text: `${withJosa(monName(db, mon), '이', '가')} 떠올릴 수 있는 기술` }));
      parts.push(el('div', { className: 'pk-fx-moves pk-fac-moves' }, list.map((m) => {
        const info = getMove(db, m.slug);
        return moveLine(db, m.slug, `${m.level ? `Lv.${m.level}` : '진화하며 배우는 기술'} · ${CATEGORY_KO[info?.category] || '-'} · 위력 ${info?.power || '-'}`, {
          className: moveSlug === m.slug ? 'is-active' : '',
          dataset: { pkRemind: m.slug },
          onClick: () => {
            moveSlug = m.slug;
            if ((mon.moves || []).length < 4) learn(null);
            else paint();
          },
        });
      })));
      if (moveSlug && (mon.moves || []).length >= 4) {
        parts.push(el('h3', { className: 'pk-fx-title', text: `${getMove(db, moveSlug)?.nameKo || moveSlug} 대신 잊을 기술` }));
        parts.push(el('div', { className: 'pk-fx-moves pk-fac-moves' }, (mon.moves || []).map((mv, i) => moveLine(db, mv?.slug || mv, '잊고 배운다', {
          className: 'is-forget',
          dataset: { pkReplace: i },
          onClick: () => learn(i),
        }))));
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
    money: false,
    onClose,
  });
  function paint() {
    const parts = [facilityPartyPicker(db, rs, {
      selected: pick,
      check: (mon) => (isEggMon(mon)
        ? { ok: false, label: '알' }
        : { ok: (mon.moves || []).length > 1, label: (mon.moves || []).length > 1 ? `기술 ${(mon.moves || []).length}개` : '하나뿐이에요' }),
      onPick: (idx) => {
        pick = idx;
        confirmIdx = -1;
        paint();
      },
    })];
    const mon = getParty(rs)[pick];
    if (mon && !isEggMon(mon)) {
      const only = (mon.moves || []).length <= 1;
      parts.push(el('h3', { className: 'pk-fx-title', text: `${monName(db, mon)}의 기술` }));
      parts.push(el('div', { className: 'pk-fx-moves pk-fac-moves' }, (mon.moves || []).map((mv, i) => {
        const asking = confirmIdx === i;
        return moveLine(db, mv?.slug || mv, only ? '기술 하나는 남아 있어야 해요' : asking ? '한 번 더 누르면 잊어요' : '잊게 한다', {
          className: asking ? 'is-confirm' : '',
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
            onChange?.();
            paint();
            playLearn(shell.panel, db, mon, { forgot: res.removed });
          },
        });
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
    money: false,
    onClose,
  });
  function paint() {
    const parts = [facilityPartyPicker(db, rs, {
      selected: pick,
      check: (mon) => (isEggMon(mon) ? { ok: false, label: '알' } : { ok: true, label: '' }),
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
        ptButton('이름을 바꾼다', { tone: 'main', dataset: { pkRater: 'save' }, onClick: () => apply(input.value) }),
        ptButton('원래 이름으로', { disabled: mon.nickname === speciesName, dataset: { pkRater: 'reset' }, onClick: () => apply(speciesName) }),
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
    money: false,
    onClose,
  });
  const meter = (label, n, key) => el('div', { className: 'pk-fac-meter', dataset: { pkLab: key } }, [
    el('strong', { text: label }),
    ptGauge((n / Math.max(1, res.total)) * 100),
    el('span', { text: `${n} / ${res.total}` }),
  ]);
  shell.content.replaceChildren(
    el('div', { className: 'pk-fx-paper pk-fac-eval' }, [
      el('strong', { text: res.complete ? '신오도감 평가 · 완성!' : '신오도감 평가' }),
      meter('발견한 포켓몬', res.seen, 'seen'),
      meter('잡은 포켓몬', res.caught, 'caught'),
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
    money: false,
    onClose,
  });
  function paint() {
    const done = rs.massageStamp === todayKey();
    if (done) shell.say('오늘은 여기까지예요. 내일 또 오세요!');
    shell.content.replaceChildren(
      facilityPartyPicker(db, rs, {
        check: (mon) => (isEggMon(mon) ? { ok: false, label: '알' } : { ok: !done, label: `친밀도 ${Math.min(255, Number(mon.happiness ?? 70))}` }),
        onPick: (idx) => {
          const res = massageMon(rs, idx);
          if (!res.ok) {
            shell.notice(res.reason, true);
            return;
          }
          shell.notice(res.msg);
          onChange?.();
          paint();
          shell.say(res.msg);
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
  const { backdrop } = facModal({
    name: 'spray-picker',
    title: '스프레이',
    size: 'pk-modal-sm',
    onClose,
    bodyChildren: [
      ptSay('어느 스프레이를 쓸까요?'),
      ptMenu('스프레이', [
        ...list.map((r) => [`${r.nameKo} · ${r.trainers}명`, { dataset: { pkSpray: r.slug }, onClick: () => onPick?.(r.slug) }, { icon: itemImg(getItem(db, r.slug), 30), tail: `×${r.qty}` }]),
        ['그만두다', { dataset: { pkSpray: 'cancel' }, onClick: () => onClose?.() }, { icon: el('span'), tail: '' }],
      ], { cls: 'pk-spray-list' }),
      el('p', { className: 'pk-fx-note', text: '적힌 수만큼 트레이너를 만날 때까지 야생 포켓몬이 나오지 않아요.' }),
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
  const { backdrop } = facModal({
    name: 'spray-expire',
    title: '스프레이',
    size: 'pk-modal-sm',
    onClose: () => onNo?.(),
    bodyChildren: [
      ptSay(expired?.messageKo || '스프레이의 효과가 떨어졌다! 또 쓰시겠습니까?', { dataset: { pkSprayMsg: '1' } }),
      el('div', { className: 'pk-spray-expire' }, [
        el('span', { className: 'pk-fx-coin pk-pt-win pk-spray-left' }, [
          itemImg(item, 30),
          el('span', { dataset: { pkSprayLeft: '1' }, text: `남은 ${expired?.nameKo || item?.nameKo || '스프레이'} ×${expired?.remainingInBag ?? 0}` }),
        ]),
        ptMenu('또 쓸까요?', [
          ['예', { dataset: { pkSprayAnswer: 'yes' }, onClick: () => onYes?.() }],
          ['아니오', { dataset: { pkSprayAnswer: 'no' }, onClick: () => onNo?.() }],
        ], { cls: 'pk-spray-yesno' }),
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
