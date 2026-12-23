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
import { TM_PRICE, buyMachine } from '../engine/machines.mjs';
import {
  CATEGORY_KO,
  el,
  iconLock,
  makeImg,
  trainerImg,
  itemImg,
  getSpecies,
  getMove,
  getItem,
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
  getMoney,
  formatMoney,
  getParty,
  createModal,
  createNotice,
  typeIcon,
  fluidSprite,
  qtyPicker,
} from './menu_kit.mjs';
import { DEPT_FLOORS, HERB_STOCK, TM_FLOOR, deptStock, flowerStock } from '../engine/item_sources.mjs';
import { buildTmPocket } from './pt_bag.mjs';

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
export {
  renderStarterPicker,
  renderTownMap,
  renderMoveLearnModal,
  renderEvolutionChoice,
  renderEvolutionModal,
  renderHallOfFameModal,
  renderDevPanel,
  renderSprayPickerModal,
  renderSaveChoiceModal,
  renderSprayExpireModal,
  renderArrivalChoices,
  renderJourneyLog,
  renderSpeedConfirm,
} from './pt_windows.mjs';

// ---------------------------------------------------------------------------
// 9. Friendly Shop (Buy / Sell + Premier Ball x10 bonus)
// ---------------------------------------------------------------------------

/**
 * One line of a shop: picture, name, price, `qtyPicker`, trade button. Rows live as long as the list: a trade only
 * calls their `sync()`, so a number being typed in another row keeps its caret. Returns `{ node, sync }`.
 */
function tradeRow({ item, iconSize = 36, unit, sell = false, max, headTail, note, extra, data, btnData, enabled = true, onTrade }) {
  const btn = el('button', {
    type: 'button',
    className: `pk-btn pk-btn-sm pk-trade-btn ${sell ? '' : 'pk-btn-primary'}`.trim(),
    dataset: btnData,
    onClick: () => {
      const qty = picker.qty();
      if (max() >= qty) onTrade(qty, unit * qty, () => { if (picker.qty() === qty) picker.reset(); }); // not over a number typed meanwhile
    },
  });
  const picker = qtyPicker({
    label: `${item.nameKo} 개수`,
    allLabel: sell ? '전부' : '최대',
    max,
    onChange: (n) => {
      const ok = max() >= n;
      btn.disabled = !enabled || !ok;
      btn.textContent = sell ? `+${formatMoney(unit * n)} 판매` : ok ? `${formatMoney(unit * n)} 구매` : `${formatMoney(unit * n)} · 돈 부족`;
    },
  });
  const tail = el('span', { className: 'pk-xs pk-muted' });
  const sync = () => {
    tail.textContent = headTail();
    picker.sync();
  };
  const node = el('div', { className: 'pk-item-row pk-trade-row', dataset: data }, [
    itemImg(item, iconSize),
    el('div', { className: 'pk-item-info' }, [
      el('div', { className: 'pk-row', style: { gap: '6px' } }, [el('strong', { text: item.nameKo }), tail]),
      note ? el('span', { className: 'pk-xs pk-muted', text: note }) : null,
      extra || null,
    ]),
    el('div', { className: 'pk-item-actions' }, [picker.node, btn]),
  ]);
  sync();
  return { node, sync };
}

const ownedText = (rs, slug) => (Number(rs?.bag?.[slug]) > 0 ? ` (보유 ${rs.bag[slug]})` : '');

/** Buy / sell panel shared by the Friendly Shop modal and the Pokémon Center's shop tab. */
function buildShopPanel(db, regionState, stock, { onBuy, onSell } = {}) {
  let tab = 'buy';
  let rows = [];
  const moneyEl = el('span', { className: 'pk-pill' });
  const tabsEl = el('div', { className: 'pk-tabs' });
  const listEl = el('div', { className: 'pk-item-list' });
  const owned = (slug) => Number(regionState?.bag?.[slug] || 0);

  const buyEntries = (Array.isArray(stock) ? stock : [])
    .map((entry) => {
      const slug = typeof entry === 'string' ? entry : entry?.slug;
      const item = getItem(db, slug);
      if (!item) return null;
      const price = Number(entry?.price ?? item.buyPrice ?? 0);
      return price > 0 ? { slug, price, item } : null;
    })
    .filter(Boolean);

  function sync() {
    moneyEl.textContent = `보유 금액: ${formatMoney(getMoney(regionState))}`;
    if (tab === 'sell') {
      rows = rows.filter((row) => {
        if (owned(row.slug) > 0) return true;
        row.node.remove();
        return false;
      });
      if (!rows.length && !listEl.querySelector('.pk-empty')) listEl.append(el('div', { className: 'pk-empty', text: '판매할 수 있는 도구가 없어요.' }));
    }
    for (const row of rows) row.sync();
  }

  /** The bag and the money change at once; `onBuy` / `onSell` finish after saving (the modal may be gone by then). */
  const trade = (fn, slug) => (qty, total, reset) => {
    const done = (res) => {
      if (res?.ok) reset();
      sync();
    };
    const res = fn?.(slug, qty, total);
    if (res && typeof res.then === 'function') res.then(done, () => {});
    else done(res);
  };

  function renderTabs() {
    tabsEl.replaceChildren(...[['buy', '구매'], ['sell', '판매']].map(([id, text]) => el('button', {
      type: 'button',
      className: `pk-tab ${tab === id ? 'is-active' : ''}`,
      text,
      onClick: () => { tab = id; renderTabs(); renderList(); },
    })));
  }

  function renderList() {
    listEl.replaceChildren();
    rows = [];
    if (tab === 'buy') {
      if (!buyEntries.length) listEl.append(el('div', { className: 'pk-empty', text: '현재 구매 가능한 도구가 없어요.' }));
      for (const { slug, price, item } of buyEntries) {
        if (item.mint && !listEl.querySelector('.pk-shop-mints')) {
          listEl.appendChild(el('div', { className: 'pk-ctrl-section-title pk-shop-mints', text: '이 마을에서 파는 성격 민트' }));
        }
        const row = tradeRow({
          item,
          unit: price,
          max: () => Math.floor(getMoney(regionState) / price),
          headTail: () => formatMoney(price) + ownedText(regionState, slug),
          note: item.effectKo || '',
          extra: slug === MART_BONUS.buys ? el('span', { className: 'pk-xs pk-shop-bonus', text: `${MART_BONUS.per}개 살 때마다 ${getItem(db, MART_BONUS.gives)?.nameKo || '프레미어볼'} 1개를 덤으로 드려요!` }) : null,
          data: { pkShopItem: slug },
          btnData: { pkShopBuy: slug },
          enabled: typeof onBuy === 'function',
          onTrade: trade(onBuy, slug),
        });
        rows.push(row);
        listEl.append(row.node);
      }
    } else {
      for (const slug of Object.keys(regionState?.bag || {})) {
        const item = getItem(db, slug);
        const unit = Number(item?.sellPrice ?? Math.floor(Number(item?.buyPrice || 0) / 2));
        if (!item || !(owned(slug) > 0) || !(unit > 0) || item.pocket === 'key') continue;
        const row = tradeRow({
          item,
          unit,
          sell: true,
          max: () => owned(slug),
          headTail: () => `×${owned(slug)}`,
          note: `판매가 개당 ${formatMoney(unit)} (50%)`,
          data: { pkShopItem: slug },
          btnData: { pkShopSell: slug },
          enabled: typeof onSell === 'function',
          onTrade: trade(onSell, slug),
        });
        rows.push({ ...row, slug });
        listEl.append(row.node);
      }
    }
    sync();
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
      nurseLine.textContent = result.msg || `회복에는 학습 포인트 ${withJosa(costLabel, '이', '가')} 필요해요.`;
      nurseSub.textContent = '카드 학습으로 포인트를 모은 뒤 다시 들러 주세요.';
    } else {
      nurseLine.textContent = '안녕하세요! 포켓몬센터입니다. 포켓몬을 쉬게 해 드릴까요?';
      nurseSub.textContent = devMode
        ? '개발자 모드에서는 포인트가 들지 않아요.'
        : `회복 한 번에 학습 포인트 ${withJosa(costLabel, '이', '가')} 들어요.`;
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
  rotom: ['pokemon/front/479.png', '로토무의 방'],
};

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
  const rows = slugs.map((slug) => {
    const item = getItem(db, slug);
    const price = Number(priceOf?.(slug) ?? item?.buyPrice ?? 0);
    if (!item || !(price > 0)) return null;
    return tradeRow({
      item,
      iconSize: 34,
      unit: price,
      max: () => Math.floor(getMoney(rs) / price),
      headTail: () => formatMoney(price) + ownedText(rs, slug),
      note: item.effectKo || '',
      data: { pkFacItem: slug },
      btnData: { pkFacBuy: slug },
      onTrade: (qty, total, reset) => {
        const res = buyFacilityItem(db, rs, slug, qty, priceOf ? price : null);
        if (!res.ok) {
          notice?.(res.reason, true);
          return;
        }
        notice?.(`${res.nameKo} ×${withJosa(res.qty, '을', '를')} 샀어요!`);
        reset();
        paint();
        onBought?.(res);
      },
    });
  }).filter(Boolean);
  const listEl = el('div', { className: 'pk-item-list pk-fac-stock' }, rows.length ? rows.map((row) => row.node)
    : el('div', { className: 'pk-empty', text: '지금은 파는 물건이 없어요.' }));
  function paint() {
    for (const row of rows) row.sync();
  }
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
  const stock = facilityStockList(db, rs, flowerStock(db), {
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
    const [f, label] = DEPT_FLOORS[floor];
    const { listEl } = facilityStockList(db, rs, deptStock(db, f), {
      notice: shell.notice,
      onBought: () => {
        onChange?.();
        shell.syncMoney();
      },
    });
    paneEl.replaceChildren(listEl);
    if (f === TM_FLOOR) {
      const note = el('div', { className: 'pk-fac-note pk-xs pk-muted' });
      const sections = el('div', { className: 'pk-tabs' });
      let machines;
      function show(machinesOn) {
        if (machinesOn && !machines) {
          machines = buildTmPocket(db, rs, { onBuy: (move, qty) => {
            const result = buyMachine(db, rs, move.slug, qty);
            if (result.ok) {
              shell.syncMoney();
              onChange?.();
            }
            shell.notice(result.ok ? `${move.nameKo} 기술머신 ${qty}개를 가방에 넣었어요.` : result.reason, !result.ok);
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
