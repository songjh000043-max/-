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
  FOSSIL_SPECIES,
  restoreFossil,
  withJosa,
} from '../engine/story.mjs';
import { collectDaycareEgg, depositToDaycare, getDaycareStatus, withdrawFromDaycare } from '../engine/daycare.mjs';
import { ROTOM_FORMS, changeRotomForm, claimGift, isGiftClaimed, isRotom } from '../engine/gifts.mjs';
import { MACHINE_MAX, TM_PRICE, buyMachine, machineBlock, machineCount } from '../engine/machines.mjs';
import {
  CATEGORY_KO,
  el,
  makeImg,
  itemImg,
  getSpecies,
  getMove,
  getItem,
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
  getMoney,
  formatMoney,
  getParty,
  createModal,
  createNotice,
  fluidSprite,
} from './menu_kit.mjs';
import { DEPT_FLOORS, HERB_STOCK, TM_FLOOR, deptStock, flowerStock } from '../engine/item_sources.mjs';
import { buildTmPocket, discIcon } from './pt_bag.mjs';
import { facCounter, facModal, facPartyPicker, ptCoin, ptTabs, shopItemRow, shopPane } from './pt_fac.mjs';
import { ptButton, ptCategory, ptGauge, ptGender, ptMessage, ptShiny, ptType } from './pt_kit.mjs';
import { playLearn } from './pt_learn.mjs';
import { CASE_FROM_KO, poffinShop } from './poffin_kit.mjs';
import { hasCase } from '../engine/poffin.mjs';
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
    if (result?.pokerus) counter.say('어머, 포켓러스에 걸린 포켓몬이 있네요! 해로운 건 아니니 걱정하지 마세요. 배틀에서 노력치를 두 배로 받아 훨씬 잘 자란답니다.');
    else if (result?.ok) counter.say('오래 기다리셨습니다! 맡겨 주신 포켓몬이 모두 건강해졌어요.');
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
      el('strong', {}, [monName(db, mon), ' ', ptGender(mon), ptShiny(mon)]),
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
    if (status.handedOn.length) {
      parts.push(el('p', { className: 'pk-fx-note', dataset: { pkDc: 'handed-on' }, text: `새끼에게 이어질 기술 · ${status.handedOn.map((slug) => db.moves[slug].nameKo).join(', ')}` }));
    }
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
    const { listEl } = facilityStockList(db, rs, deptStock(db, f, rs), { notice: shell.notice, onBought: bought });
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
    if (f === 'B1F') {
      const show = (id) => {
        const poffin = id === 'poffin';
        shell.say(!poffin ? `${f} ${label} 매장입니다.` : hasCase(rs) ? '산 포핀은 바로 포핀케이스에 담아 드려요.' : CASE_FROM_KO);
        paneEl.replaceChildren(sections.node, poffin ? poffinShop(rs, { notice: shell.notice, onBought: bought }) : listEl);
      };
      const sections = ptTabs('매장', [['items', '명물 · 민트'], ['poffin', '포핀']], 'items', show, { data: 'pkDeptPart' });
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
    const rows = Object.entries(FOSSIL_SPECIES).map(([slug, key]) => {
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
            shell.content.firstElementChild.scrollIntoView({ block: 'nearest' }); // the revived one is above the list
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
