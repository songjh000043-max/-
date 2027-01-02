// 포켓몬 — 오버레이 메뉴 & 모달 UI 모듈
// Daily Cards TASTE.md 기준: 무채색·둥근 평면 카드, 1px 테두리, 다크모드 옅은 회색, 도트 스프라이트 선명하게.

import {
  MART_BONUS,
  buyFacilityItem,
  claimFlowerBerry,
  evaluatePokedex,
  massageMon,
  FOSSIL_SPECIES,
  fossilLevel,
  restoreFossil,
  withJosa,
} from '../engine/story.mjs';
import { configOf, professorKo, regionOf } from '../engine/region.mjs';
import { collectDaycareEgg, DAYCARES, depositToDaycare, getDaycareStatus, withdrawFromDaycare } from '../engine/daycare.mjs';
import { ROTOM_FORMS, changeRotomForm, claimGift, claimGracidea, GRACIDEA, gracideaWaits, isRotom } from '../engine/gifts.mjs';
import { costTag } from '../engine/points.mjs';
import { TM_PRICE, buyMachine, machineBlock, machineCatalog } from '../engine/machines.mjs';
import {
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
  isOpen,
  fluidSprite,
  scrollChildIntoView,
  deptStoreKo,
  facilityTownKo,
  tapOnce,
} from './menu_kit.mjs';
import { deptFloors, HERB_STOCK, isFoundHere, itemNameKo, TM_FLOOR, deptStock, flowerStock } from '../engine/item_sources.mjs';
import { buildTmPocket } from './pt_bag.mjs';
import { facCounter, facModal, facPartyPicker, ptCoin, ptTabs, shopItemRow, shopMachineRow, shopPane, storeSearch } from './pt_fac.mjs';
import { ptButton, ptGauge, ptGender, ptMessage, ptShiny, ptType } from './pt_kit.mjs';
import { CASE_FROM_KO, ensurePoffinStyle, poffinIcon, poffinShop } from './poffin_kit.mjs';
import { hasCase, poffinNameKo, STORE_POFFINS } from '../engine/poffin.mjs';
import { partyCard } from './pt_party.mjs';
import { presentButton } from './present.mjs';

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
      done(Boolean(res?.ok), res?.bonusQty ? `${getItem(db, res.bonusItem)?.nameKo || '프레미어볼'} ${res.bonusQty}개는 서비스로 드리겠습니다!` : '');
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

/** Windows with tabs keep the height of the tallest pane seen so far, so the tabs stay under the finger. */
function keepTallest(node) {
  let tallest = 0;
  let width = 0;
  new ResizeObserver(() => {
    const body = node.closest('.pk-modal-body');
    if (!body) return;
    if (node.offsetWidth !== width) {
      width = node.offsetWidth;
      tallest = 0;
      node.style.minHeight = '';
    }
    // A pane that scrolls sets no measure: the shorter ones would only gain empty floor to scroll over.
    if (node.offsetHeight <= tallest || body.scrollHeight > body.clientHeight + 1) return;
    tallest = node.offsetHeight;
    node.style.minHeight = `${tallest}px`;
  }).observe(node);
  return node;
}

const SHOP_TABS = [['buy', '사기'], ['sell', '팔기']];

export function renderShop(db, regionState, stock, { onBuy, onSell, onClose } = {}) {
  const shop = buildShopPanel(db, regionState, stock, { onBuy, onSell });
  const counter = facCounter({ sprite: 'trainers/reporter.png', name: '점원', line: '어서 오세요! 무엇을 찾으세요?', coins: [shop.coin] });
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
  healCost = 1,
  devMode = false,
  getPoints,
  onHeal,
  onBuy,
  onSell,
  onClose,
} = {}) {
  const party = getParty(regionState);
  // With nobody to heal, the visit is for the shop.
  let tab = initialTab === 'shop' || !party.some(monNeedsHeal) ? 'shop' : 'heal';
  let healing = false;
  const cost = Math.max(0, Math.floor(Number(healCost) || 0));
  const costLabel = `${cost} P`;

  const shop = buildShopPanel(db, regionState, stock, { onBuy, onSell });
  const points = ptCoin('', { dataset: { pkCenterPoints: '1' } });
  const counter = facCounter({ sprite: 'trainers/pokemoncenterlady.png', name: '간호순', coins: [points, shop.coin] });
  counter.line.classList.add('pk-center-line');
  const paneEl = keepTallest(el('div', { className: 'pk-center-pane' }));

  // --- Heal tab: the slots of the party screen, redrawn after the rest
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
      if (!isOpen(paneEl)) return;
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
    counter.say(tab === 'sell' ? '무엇을 파시겠어요?' : '무엇을 사시겠어요?');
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
// 12. Town facilities (`towns[].facilities` of the region's world file) + spray modals
// ---------------------------------------------------------------------------

const FACILITY_NPC = {
  daycare: ['trainers/gentleman.png', '키우미집 할아버지'],
  herb: ['trainers/socialite.png', '한방약 가게 주인'],
  flower: ['trainers/aroma_lady.png', '꽃집 아가씨'],
  dept: ['trainers/reporter.png', '백화점 점원'],
  fossil: ['trainers/scientist.png', '화석 연구원'],
  massage: ['trainers/picnicker.png', '마사지 아가씨'],
  bebe: ['trainers/lady.png', '비비'],
  porygon_house: ['trainers/scientist.png', '연구원'],
  honey: ['trainers/hiker.png', '꿀 파는 아저씨'],
  amity: ['trainers/pokemoncenterlady.png', '광장 안내원'],
  underground: ['trainers/hiker.png', '지하 아저씨'],
  rotom: ['', ''],
};

let deptLastFloor = 0;
const POFFIN_FLOOR = 'B1F';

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
  const [sprite, npcName] = who || FACILITY_NPC[npc] || ['trainers/reporter.png', ''];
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

/** The rows of a facility counter and what `산다` does with one (`onTrade` of `shopPane`). */
const stockRows = (db, rs, slugs, priceOf) => slugs.map((slug) => {
  const item = getItem(db, slug);
  const price = Number(priceOf?.(slug) ?? item?.buyPrice ?? 0);
  if (!item || !(price > 0)) return null;
  return shopItemRow(rs, item, { unit: price, data: { pkFacItem: slug }, btnData: { pkFacBuy: slug } });
}).filter(Boolean);
const stockTrade = (db, rs, { onBought, notice, priceOf } = {}) => (entry, qty, total, done) => {
  const res = buyFacilityItem(db, rs, entry.key, qty, priceOf ? entry.unit : null);
  if (!res.ok) {
    notice?.(res.reason, true);
    done(false);
    return;
  }
  notice?.(`${res.nameKo} ${res.qty}개를 샀어요.`);
  done(true);
  onBought?.(res);
};

/** Buy-only stock list for a facility counter (`buyFacilityItem`). Returns `{ listEl, paint() }`. */
export function facilityStockList(db, rs, slugs, options = {}) {
  const pane = shopPane({ label: '파는 물건', empty: '지금은 파는 물건이 없어요.', onTrade: stockTrade(db, rs, options), voice: options.voice });
  pane.set(stockRows(db, rs, slugs, options.priceOf));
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

/** 키우미집: 2 slots, compatibility, egg pickup. `mode: 'raise'` = the house with one slot and no eggs, `'second'` = another one like the first (`DAYCARES`). */
export function renderDaycareModal(db, regionState, { devMode = false, mode = 'breed', onChange, onClose } = {}) {
  const rs = regionState;
  const house = DAYCARES[mode] || DAYCARES.breed;
  const solo = house.slots === 1;
  const facility = mode === 'raise' ? 'daycare_solo' : mode === 'second' ? 'daycare_second' : 'daycare';
  const HELLO = '어서 오너라! 포켓몬을 맡아서 키워 주마.';
  let picking = -1; // the empty place whose Pokémon is being chosen
  const shell = facilityShell(rs, {
    name: facility,
    title: '포켓몬 키우미집',
    subtitle: facilityTownKo(db, facility),
    npc: 'daycare',
    line: HELLO,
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
        ptButton(picking === slotIdx ? '그만두다' : '맡긴다', {
          tone: picking === slotIdx ? '' : 'main',
          disabled: devMode,
          dataset: { pkDc: 'deposit' },
          onClick: () => {
            picking = picking === slotIdx ? -1 : slotIdx;
            shell.say(picking >= 0 ? '어느 포켓몬을 맡기겠느냐?' : HELLO);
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
      el('span', { className: 'pk-dc-line', dataset: { pkDcFee: slotIdx }, text: `찾는 값 ${formatMoney(fee)}${!devMode && getMoney(rs) < fee ? ' · 돈이 모자라요' : ''}` }),
      ptButton('찾는다', {
        disabled: devMode || getMoney(rs) < fee,
        dataset: { pkDc: 'withdraw' },
        onClick: tapOnce(() => {
          const res = withdrawFromDaycare(db, rs, slotIdx, { devMode, ...house });
          if (!res.ok) changed(res.reason, true);
          else {
            shell.say('건강하게 잘 자랐지? 언제든 또 맡기러 오너라!');
            changed(res.msg);
          }
        }),
      }),
    ]);
  }

  function paint() {
    const status = getDaycareStatus(db, rs, house);
    const compat = status.compatibility;
    const free = status.slots.some((s) => !s);
    if (!free) picking = -1;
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
            const res = collectDaycareEgg(db, rs, house);
            if (!res.ok) changed(res.reason, true);
            else {
              shell.say('소중히 키워 주거라!');
              changed(res.destination === 'box' ? `${res.msg} 지닌 포켓몬이 가득 차서 PC로 보냈어요.` : res.msg);
            }
          },
        }),
      ]));
    }
    parts.push(el('div', { className: 'pk-dc-slots', ...(solo && { style: { gridTemplateColumns: 'minmax(0, 1fr)' } }) }, status.slots.map(slotCard)));
    // One place only: nobody to get along with.
    if (!solo) parts.push(ptMessage(compat.pair
      ? compat.messageKo || ''
      : status.slots.some(Boolean) ? '한 마리만으로는 심심해하는 것 같구나.' : '아직 아무도 맡기지 않았단다.',
    { className: `pk-dc-compat ${compat.pair ? '' : 'is-none'}`, dataset: { pkDc: 'compat', pkDcLevel: compat.level } }));
    if (status.handedOn.length) {
      parts.push(el('p', { className: 'pk-fx-note', dataset: { pkDc: 'handed-on' }, text: `새끼에게 이어질 기술 · ${status.handedOn.map((slug) => db.moves[slug].nameKo).join(', ')}` }));
    }
    if (picking >= 0 && free && !devMode) {
      // Whoever would be the last one able to battle stays with the player.
      const able = rs.party.filter((mon) => !isEggMon(mon) && mon.hp > 0);
      const lastOne = able.length === 1 ? able[0] : null;
      parts.push(facilityPartyPicker(db, rs, {
        check: (mon) => ({ ok: !isEggMon(mon) && mon !== lastOne, label: isEggMon(mon) || mon === lastOne ? '못 맡겨요' : '맡긴다' }),
        onPick: tapOnce((idx) => {
          const res = depositToDaycare(db, rs, idx, { devMode, ...house });
          if (!res.ok) changed(res.reason, true);
          else {
            picking = -1;
            shell.say(`${withJosa(monName(db, res.mon), '을', '를')} 잘 맡아 두마. 가끔 보러 오너라!`);
            changed();
          }
        }),
      }));
      parts.push(el('p', { className: 'pk-fx-note', text: '배틀할 수 있는 포켓몬이 한 마리는 남아 있어야 해요.' }));
    }
    else parts.push(el('p', { className: 'pk-fx-note', text: `${solo ? '한 마리만 맡아 줘요. ' : ''}맡긴 포켓몬은 배틀 턴마다 경험치를 얻어요. 찾을 때 100원에 오른 레벨마다 100원을 더 내요.` }));
    shell.content.replaceChildren(...parts);
  }
  paint();
  return shell.backdrop;
}

/** 한방약 상점. */
export function renderHerbShopModal(db, regionState, { onChange, onClose } = {}) {
  const shell = facilityShell(regionState, {
    name: 'herb',
    title: '한방약 상점',
    subtitle: facilityTownKo(db, 'herb'),
    npc: 'herb',
    line: '값싸고 잘 듣는 한방약이야. 조금 쓰긴 하지만!',
    onClose,
  });
  const { listEl } = facilityStockList(db, regionState, HERB_STOCK, {
    voice: 'elder',
    notice: shell.notice,
    onBought: () => {
      onChange?.();
      shell.syncMoney();
    },
  });
  shell.content.replaceChildren(listEl);
  return shell.backdrop;
}

/** 플라워숍: a berry a day + berry counter. `ctx` = `{ priceOf, payFor, persist, updateHeader }` for what is handed over (ui/present.mjs). */
export function renderFlowerShopModal(db, regionState, { ctx, onChange, onClose } = {}) {
  const rs = regionState;
  const gracidea = gracideaWaits(rs);
  const shell = facilityShell(rs, {
    name: 'flower',
    title: '플라워숍 「꽃향기」',
    subtitle: facilityTownKo(db, 'flower'),
    npc: 'flower',
    line: gracidea
      ? '어머, 쉐이미잖아요! 이 그라시데아꽃을 드릴게요. 낮에 쉐이미에게 써 보세요!'
      : rs.flowerClaimedStamp === todayKey() ? '어서 오세요! 천천히 둘러보세요.' : '어서 오세요! 오늘의 열매를 하나 드릴게요.',
    onClose,
  });
  const stock = facilityStockList(db, rs, flowerStock(db), {
    notice: shell.notice,
    onBought: () => {
      onChange?.();
      shell.syncMoney();
    },
  });
  /** One present on its paper: what it is, and the button that takes it. */
  const paper = (title, text, button, data) => el('div', { className: 'pk-fx-paper pk-fac-free', dataset: data }, [
    el('div', { className: 'pk-fac-free-text' }, [el('strong', { text: title }), el('span', { text })]),
    button,
  ]);
  const presents = el('div', { className: 'pk-fac-presents' });
  function paintPresents() {
    const claimed = rs.flowerClaimedStamp === todayKey();
    presents.replaceChildren(...[
      gracideaWaits(rs) ? paper(itemNameKo(db, GRACIDEA), '낮에 쉐이미에게 쓰면 모습이 바뀌어요.', presentButton(ctx, {
        notice: shell.notice, dataset: { pkFlower: 'gracidea' }, run: (r) => ({ ok: claimGracidea(r) }),
        got: () => { shell.say('소중히 여겨 주세요!'); shell.notice(`${withJosa(itemNameKo(db, GRACIDEA), '을', '를')} 받았다!`); paintPresents(); },
      })) : null,
      paper('오늘의 열매', claimed ? '오늘은 이미 받았어요. 내일 또 와 주세요.' : '하루에 한 번, 열매 하나를 받을 수 있어요.', claimed ? ptButton('받았어요', { tone: 'main', disabled: true, dataset: { pkFlower: 'free' } }) : presentButton(ctx, {
        notice: shell.notice, dataset: { pkFlower: 'free' }, run: (r) => claimFlowerBerry(db, r),
        got: ({ nameKo }) => { shell.say(`오늘의 선물이에요! ${withJosa(nameKo, '을', '를')} 받았다!`); paintPresents(); stock.paint(); },
      })),
    ].filter(Boolean));
  }
  paintPresents();
  shell.content.replaceChildren(presents, el('h3', { className: 'pk-fx-title', text: '파는 열매' }), stock.listEl);
  return shell.backdrop;
}

/** 백화점: 1F–5F and B1F floor tabs. */
export function renderDeptStoreModal(db, regionState, { onChange, onClose } = {}) {
  const rs = regionState;
  const floors = deptFloors(db);
  let floor = Math.min(deptLastFloor, floors.length - 1);
  const shell = facilityShell(rs, {
    name: 'dept-store',
    title: deptStoreKo(db),
    subtitle: facilityTownKo(db, 'dept_store'),
    npc: 'dept',
    line: `${deptStoreKo(db)}에 어서 오세요!`,
    onClose,
  });
  const bought = () => {
    onChange?.();
    shell.syncMoney();
  };
  let part = 'items'; // the counter of a floor that has two
  const paneEl = keepTallest(el('div', { className: 'pk-fac-floor' }));
  const tabs = ptTabs('층', floors.map(([f, label]) => [f, f, { 'aria-label': `${f} ${label}` }]), floors[floor][0], (f) => {
    floor = floors.findIndex(([id]) => id === f);
    deptLastFloor = floor;
    part = 'items';
    finder.clear();
    paint();
  }, { data: 'pkFloor', cls: 'pk-fac-floors' });

  const buyTm = (entry, qty, total, done) => {
    const result = buyMachine(db, rs, entry.tm);
    if (result.ok) bought();
    shell.notice(result.ok ? `${entry.name} 기술머신을 샀어요. 몇 번이든 가르칠 수 있어요.` : result.reason, !result.ok);
    done(result.ok);
  };
  const tmRow = (m) => shopMachineRow(db, rs, m, {
    tip: () => {
      const names = getParty(rs).filter((mon) => !machineBlock(db, rs, mon, m.slug)).map((mon) => monName(db, mon));
      return names.length ? `배울 수 있는 포켓몬 · ${names.join(', ')}` : '지금 지닌 포켓몬 가운데 새로 배울 포켓몬이 없어요.';
    },
  });

  /** The TM counter: the searched list of the bag with the shop's detail window below it. */
  function machineShop() {
    const pane = shopPane({ label: '기술머신', empty: '', onTrade: buyTm });
    const entries = new Map();
    const entryOf = (m) => {
      if (!entries.has(m.slug)) entries.set(m.slug, tmRow(m));
      return entries.get(m.slug);
    };
    const list = buildTmPocket(db, rs, { store: true, machineRow: (m) => pane.row(entryOf(m)), onList: (moves) => pane.adopt(moves.map(entryOf)) });
    return el('div', { className: 'pk-shopx pk-shopx-tm' }, [list, pane.detailEl]);
  }

  const stock = { notice: shell.notice, onBought: bought };
  const buyItem = stockTrade(db, rs, stock);
  const machineRows = () => [...machineCatalog(db)].map((slug) => tmRow(db.moves[slug])).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  const finder = storeSearch({
    goods: () => floors.map(([f]) => [f, [...stockRows(db, rs, deptStock(db, f, rs)), ...(f === TM_FLOOR ? machineRows() : [])]]),
    links: floors.some(([f]) => f === POFFIN_FLOOR) ? [{
      words: ['포핀', ...STORE_POFFINS.map(poffinNameKo)],
      floor: POFFIN_FLOOR,
      icon: () => {
        ensurePoffinStyle();
        return poffinIcon(STORE_POFFINS[0], 30);
      },
      text: '포핀 매장으로 가기',
      data: { pkStoreLink: 'poffin' },
      onPick: () => {
        floor = floors.findIndex(([f]) => f === POFFIN_FLOOR);
        deptLastFloor = floor;
        part = 'poffin';
        finder.clear();
        backToFloor();
        tabs.node.querySelector('[aria-selected="true"]')?.focus({ preventScroll: true });
      },
    }] : [],
    tabs,
    paneEl,
    say: shell.say,
    onTrade: (entry, ...rest) => (entry.tm ? buyTm : buyItem)(entry, ...rest),
    onLeave: backToFloor,
  });
  function backToFloor() {
    tabs.set(floors[floor][0]);
    paint();
  }

  function paint() {
    const [f, label] = floors[floor];
    const { listEl } = facilityStockList(db, rs, deptStock(db, f, rs), stock);
    paneEl.replaceChildren(listEl);
    shell.say((floor === 0 && configOf(db).departmentStore?.lineKo) || `${f} ${label} 매장이에요.`);
    if (f === TM_FLOOR) {
      const note = el('p', { className: 'pk-fac-note pk-fx-note' });
      let machines;
      const show = (id) => {
        part = id;
        if (id === 'tm' && !machines) machines = machineShop();
        note.textContent = id === 'tm' ? `기술머신은 하나에 ${formatMoney(TM_PRICE)}이고, 한 번 사면 몇 번이든 가르칠 수 있어요.`
          : '플레이트를 지니면 같은 타입 기술이 강해져요. 멀티타입 특성인 아르세우스는 타입도 바뀌어요.';
        paneEl.replaceChildren(sections.node, note, id === 'tm' ? machines : listEl);
      };
      const sections = ptTabs('매장', [['items', '타입 강화 도구'], ['tm', '기술머신']], part, show, { data: 'pkDeptPart' });
      show(part);
    }
    if (f === POFFIN_FLOOR) {
      const show = (id) => {
        part = id;
        const poffin = id === 'poffin';
        shell.say(!poffin ? `${f} ${label} 매장이에요.` : hasCase(rs) ? '산 포핀은 바로 포핀케이스에 담아 드려요.' : CASE_FROM_KO);
        paneEl.replaceChildren(sections.node, poffin ? poffinShop(rs, stock) : listEl);
      };
      const sections = ptTabs('매장', [['items', '명물 · 민트'], ['poffin', '포핀']], part, show, { data: 'pkDeptPart' });
      show(part);
    }
  }
  paint();
  shell.content.replaceChildren(tabs.node, finder.node, paneEl);
  return shell.backdrop;
}

/** The fossil laboratory of the region. `cost` = its price in points, `pay({ cost, reasonKo, whatKo, run })` takes them and runs it. */
export function renderFossilModal(db, regionState, { onChange, onClose, cost = 0, pay = async ({ run }) => run(regionState) } = {}) {
  const rs = regionState;
  const shell = facilityShell(rs, {
    name: 'fossil',
    title: '화석 복원소',
    subtitle: facilityTownKo(db, 'fossil'),
    npc: 'fossil',
    line: `화석을 가져오면 옛날 포켓몬으로 되살려 주지! 레벨은 모두 ${withJosa(String(fossilLevel(db)), '이야', '야')}.`,
    money: false,
    onClose,
  });
  let revived = null;
  function paint() {
    // A fossil of another region is shown only to whoever brought it.
    const rows = Object.entries(FOSSIL_SPECIES).filter(([slug]) => rs?.bag?.[slug] > 0 || isFoundHere(db, slug)).map(([slug, key]) => {
      const item = getItem(db, slug);
      const sp = getSpecies(db, key);
      const have = Number(rs?.bag?.[slug] || 0);
      return el('div', { className: 'pk-item-row', dataset: { pkFossil: slug } }, [
        itemImg(item, 30),
        el('div', { className: 'pk-item-info' }, [
          el('strong', { text: `${item?.nameKo || slug}${have ? ` ×${have}` : ''}` }),
          el('span', { className: 'pk-small pk-muted', text: have ? `${withJosa(sp?.nameKo || key, '으로', '로')} 되살아나요${costTag(cost)}` : `${withJosa(sp?.nameKo || key, '이', '가')} 되는 화석이에요. 아직 없어요.` }),
        ]),
        makeImg(sp?.sprites?.box || `pokemon/box/${key}.png`, sp?.nameKo || '', { size: 40, pixel: true }),
        ptButton('되살린다', {
          tone: 'main',
          disabled: !have,
          dataset: { pkFossilRestore: slug },
          onClick: tapOnce(async () => {
            const res = await pay({ cost, reasonKo: '포켓몬 화석 복원', whatKo: '화석을 되살리려면', run: (r) => restoreFossil(db, r, slug) });
            if (!res) return;
            if (!res.ok) {
              shell.notice(res.reason, true);
              return;
            }
            revived = res.mon;
            shell.say(res.destination === 'box' ? `${res.msg} 지닌 포켓몬이 가득 차서 PC로 보냈어요.` : res.msg);
            onChange?.();
            paint();
            scrollChildIntoView(shell.content.closest('.pk-modal-body'), shell.content.firstElementChild); // the revived one is above the list
          }),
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

/** A townsperson's gift Pokémon (`offer` of `giftOffer`): one to take or a few to choose from, received once, then just a chat. */
export function renderGiftModal(db, regionState, offer, { onChange, onClose } = {}) {
  const rs = regionState;
  const { open, last, waitKo } = offer;
  const gift = open[0] || last;
  const shell = facilityShell(rs, {
    name: `gift-${gift.id}`,
    title: gift.titleKo,
    subtitle: gift.placeKo,
    npc: gift.facility,
    who: gift.sprite ? [gift.sprite, gift.giverKo] : null,
    line: !open.length ? gift.thanksKo : open.length > 1 ? gift.askKo : gift.offerKo,
    money: false,
    onClose,
  });
  const nameOf = (g) => (g.egg ? '포켓몬의 알' : getSpecies(db, g.key).nameKo);
  const show = (g, mon = { key: g.key, isEgg: g.egg === true }) => showMon(db, mon, `${nameOf(g)}${g.egg ? '' : ` Lv.${g.level}`}`);
  const choose = () => {
    shell.say(gift.askKo);
    shell.content.replaceChildren(...open.flatMap((g) => [show(g), ptButton(`${withJosa(nameOf(g), '을', '를')} 고른다`, {
      cls: 'pk-fx-wide',
      dataset: { pkGiftPick: g.id },
      onClick: () => { shell.say(g.offerKo); offerOne(g); },
    })]));
  };
  const offerOne = (g) => shell.content.replaceChildren(...[
    show(g),
    ptButton(`${withJosa(nameOf(g), '을', '를')} 받는다`, {
      tone: 'main',
      cls: 'pk-fx-wide',
      dataset: { pkGift: g.id },
      onClick: tapOnce(() => {
        const res = claimGift(db, rs, g);
        if (!res.ok) {
          shell.notice(res.reason, true);
          return;
        }
        shell.say(g.thanksKo);
        shell.content.replaceChildren(show(g, res.mon), ptMessage(res.msg));
        onChange?.();
      }),
    }),
    open.length > 1 ? ptButton('다시 고른다', { tone: 'quiet', cls: 'pk-fx-wide', dataset: { pkGiftBack: '1' }, onClick: choose }) : null,
  ].filter(Boolean));
  if (open.length > 1) choose();
  else if (open.length) offerOne(gift);
  else if (waitKo) shell.content.replaceChildren(ptMessage(waitKo));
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

/** 로토무의 방: pick a Rotom, then the appliance it enters (and a move to forget when all four are full). */
export function renderRotomRoomModal(db, regionState, { onChange, onClose } = {}) {
  const rs = regionState;
  let pick = getParty(rs).findIndex(isRotom);
  let waiting = null; // form waiting for a move to forget
  const idle = () => (pick >= 0 ? '전자 제품이 줄지어 있다. 어디에 들여보낼까?' : '전자 제품이 줄지어 있다. 로토무를 데려오면 무슨 일이 생길 것 같다.');
  const shell = facilityShell(rs, {
    name: 'rotom-room',
    title: '로토무의 방',
    subtitle: facilityTownKo(db, 'rotom_room'),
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
      onChange?.();
    }
    paint();
  };
  function paint() {
    const mon = getParty(rs)[pick];
    const parts = [facilityPartyPicker(db, rs, {
      selected: pick,
      check: (m) => (isRotom(m) ? { ok: true, label: getSpecies(db, m.key).formKo } : { ok: false, label: '못 들어가요' }),
      onPick: (idx) => { pick = idx; waiting = null; shell.say(idle()); paint(); },
    })];
    if (isRotom(mon) && waiting) {
      parts.push(
        el('h3', { className: 'pk-fx-title', text: '잊을 기술' }),
        el('div', { className: 'pk-fx-moves pk-fac-moves' }, normalizeMoves(db, mon).map((m, idx) => moveLine(db, m.slug, '잊고 배운다', {
          dataset: { pkRotomForget: idx },
          onClick: tapOnce(() => change(waiting, idx)),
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

/** The professor's laboratory: Pokédex evaluation. */
export function renderLabEvalModal(db, regionState, { onClose } = {}) {
  const res = evaluatePokedex(db, regionState);
  const shell = facilityShell(regionState, {
    name: 'lab',
    title: `${professorKo(db)} 연구소`,
    subtitle: facilityTownKo(db, 'lab'),
    who: [regionOf(db).professor?.sprite, professorKo(db)],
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
      el('strong', { text: `${regionOf(db).dexNameKo} 평가${res.complete ? ' · 완성!' : ''}` }),
      meter('발견한 포켓몬', res.seen, 'seen'),
      meter('잡은 포켓몬', res.caught, 'caught'),
    ]),
  );
  return shell.backdrop;
}

/** 마사지 (friendship +10, once a day). */
export function renderMassageModal(db, regionState, { onChange, onClose } = {}) {
  const rs = regionState;
  const shell = facilityShell(rs, {
    name: 'massage',
    title: '포켓몬 마사지',
    subtitle: facilityTownKo(db, 'massage'),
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
        check: (mon) => (isEggMon(mon) ? { ok: false, label: '못 받아요' } : { ok: !done, label: `친밀도 ${Math.min(255, Number(mon.happiness ?? 70))}` }),
        onPick: (idx) => {
          const res = massageMon(rs, idx);
          if (!res.ok) {
            shell.notice(res.reason, true);
            return;
          }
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
