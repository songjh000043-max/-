// The bag: Platinum bag modal, its TM pocket (the department store shows the same search) and the battle bag.

import { COIN_CASE, coinsOf } from '../engine/game_corner.mjs';
import { bagSortOf, noteBagOrder, setBagSort, sortBag } from '../engine/bag_order.mjs';
import { battleItemKind, isBattleItem } from '../engine/battle.mjs';
import { withJosa } from '../engine/josa.mjs';
import { costTag, itemUseCost } from '../engine/points.mjs';
import { settleOrbForm } from '../engine/gifts.mjs';
import { machineFloor } from '../engine/item_sources.mjs';
import { stoneOwner } from '../engine/mega.mjs';
import { machineBlock, machineCatalog, machineCount } from '../engine/machines.mjs';
import { PP_UPS_MAX, trainableStats } from '../engine/pokemon.mjs';
import { POKE_RADAR } from '../engine/radar.mjs';
import { giveHeldItem, isHoldable } from '../engine/state.mjs';
import { hmBadgeLockKo } from '../engine/region.mjs';
import { itemUsesFor } from '../engine/story.mjs';
import { seekerTextKo } from '../engine/trainers.mjs';
import {
  CATEGORY_KO,
  categoryKo,
  assetUrl,
  el,
  itemImg,
  getItem,
  getMove,
  getRules,
  getTypeKo,
  monName,
  isEggMon,
  isHmUnlocked,
  formatMoney,
  getParty,
  getPlayerGender,
  heldItemOf,
  isEvolutionItem,
  isTargetedItem,
  isUsableItem,
  getTargetHint,
  createNotice,
  deptStoreKo,
  menuFastAnim,
  qtyPicker,
  STAT_FULL_KO,
  STAT_META,
  tapOnce,
} from './menu_kit.mjs';
import { askHeldSwap, createPtModal, openPtMenu, ptButton, ptCategory, ptFacts, ptHead, ptRound, ptSay, ptType } from './pt_kit.mjs';
import { partyCard } from './pt_party.mjs';


// ---------------------------------------------------------------------------
// Pockets
// ---------------------------------------------------------------------------

// id, name, frame of bag_sprite_<gender>.png (its order is the Platinum pocket order: items, medicine, balls,
// TMs & HMs, berries, mail, battle items, key items), frame of pockets.png. 전체 has a word instead of a picture:
// none of them says "everything".
export const POCKETS = [
  ['all', '전체', 0, 0],
  ['medicine', '회복', 1, 1],
  ['balls', '볼', 2, 2],
  ['battle', '배틀용 도구', 6, 3],
  ['held', '도구', 0, 0],
  ['berries', '열매', 4, 5],
  ['key', '중요한 도구', 7, 6],
  ['tms', '기술머신', 3, 7],
  ['hms', '비전머신', 3, 8],
];

/** What an empty pocket is for. */
const POCKET_HINT = {
  all: '길에서 줍거나 가게에서 산 도구가 여기에 모여요.',
  medicine: '상처약처럼 포켓몬을 낫게 하는 도구가 들어가요.',
  balls: '포켓몬을 잡는 볼이 들어가요.',
  battle: '배틀 중에 능력을 올리는 도구가 들어가요.',
  held: '포켓몬에게 지니게 하거나 진화에 쓰는 도구가 들어가요.',
  berries: '열매가 들어가요. 포켓몬에게 지니게 할 수도 있어요.',
  key: '모험하며 받은 중요한 도구가 들어가요.',
  tms: '포켓몬에게 기술을 가르치는 기술머신이 들어가요.',
};

// Order of tm_discs.png.
const DISC_TYPES = ['normal', 'fire', 'water', 'grass', 'electric', 'ice', 'fighting', 'poison', 'ground', 'flying',
  'psychic', 'bug', 'rock', 'ghost', 'dragon', 'dark', 'steel', 'fairy'];

const ICON_CELL = 30;

function sheetIcon(sheet, index) {
  return el('span', {
    className: 'pk-bagx-ico',
    'aria-hidden': 'true',
    style: { backgroundImage: `url("${assetUrl(`ui/bag/${sheet}.png`)}")`, backgroundPosition: `${-ICON_CELL * index}px 0` },
  });
}
const pocketIcon = (id) => sheetIcon('pockets', POCKETS.find(([pocket]) => pocket === id)[3]);
export const discIcon = (type) => sheetIcon('tm_discs', Math.max(0, DISC_TYPES.indexOf(type)));

// ---------------------------------------------------------------------------
// Search words: the bag, its TM pocket and the department store look things up by the same rules
// ---------------------------------------------------------------------------

/** What an item or a move (a TM) is looked up by. */
export const searchWords = (thing) => [thing.nameKo, thing.nameEn, thing.slug, ...(thing.aliasKo || [])];

const HANGUL = /[ㄱ-ㅎㅏ-ㅣ가-힣]/;
/** The words of a name, or of what was typed: spaces and hyphens part them. */
const splitWords = (text) => String(text || '').normalize('NFC').toLowerCase().split(/[\s-]+/).filter(Boolean);

/**
 * Whether one of `words` holds `query`, spaces and hyphens or not. Letters that run on over a space or a hyphen
 * count from the start of a word only: `firestone` finds the Fire Stone, `tm` does not find the Adamant Mint.
 */
export function wordsMatch(words, query) {
  const wanted = splitWords(query).join('');
  if (!wanted) return !String(query || '').trim();
  const anywhere = HANGUL.test(wanted);
  return words.some((word) => {
    const parts = splitWords(word);
    if (anywhere) return parts.join('').includes(wanted);
    return parts.some((part, i) => part.includes(wanted) || parts.slice(i).join('').startsWith(wanted));
  });
}

const LEADS = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'];
const VOWELS = [...'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'];
const TAILS = ['', ...'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ'];
/** Letters typed with two keys. */
const TWO_KEYS = {
  ㅘ: 'ㅗㅏ', ㅙ: 'ㅗㅐ', ㅚ: 'ㅗㅣ', ㅝ: 'ㅜㅓ', ㅞ: 'ㅜㅔ', ㅟ: 'ㅜㅣ', ㅢ: 'ㅡㅣ',
  ㄳ: 'ㄱㅅ', ㄵ: 'ㄴㅈ', ㄶ: 'ㄴㅎ', ㄺ: 'ㄹㄱ', ㄻ: 'ㄹㅁ', ㄼ: 'ㄹㅂ', ㄽ: 'ㄹㅅ', ㄾ: 'ㄹㅌ', ㄿ: 'ㄹㅍ', ㅀ: 'ㄹㅎ', ㅄ: 'ㅂㅅ',
};
/** One character as the keys it is typed with: 약 → ㅇㅑㄱ. */
function keysOf(char) {
  const n = char.charCodeAt(0) - 0xac00;
  const letters = n >= 0 && n < 11172 ? [LEADS[Math.floor(n / 588)], VOWELS[Math.floor(n / 28) % 21], TAILS[n % 28]] : [char];
  return letters.map((letter) => TWO_KEYS[letter] || letter).join('');
}

/** Whether `query` is a name on the way: its keys are the first ones from some character of a word on (`상ㅊ` → 상처약). */
function keysMatch(words, query) {
  const wanted = splitWords(query).join('');
  if (!HANGUL.test(wanted)) return false;
  const keys = [...wanted].map(keysOf).join('');
  return words.some((word) => {
    const name = splitWords(word).join('');
    if (!HANGUL.test(name)) return false;
    const chars = [...name].map(keysOf);
    return chars.some((_, i) => chars.slice(i).join('').startsWith(keys));
  });
}

/** The things of `list` that `query` names. Only when there are none, those whose name is still being typed. */
export function findByWords(list, query, wordsOf = (thing) => thing.words) {
  const found = list.filter((thing) => wordsMatch(wordsOf(thing), query));
  return found.length ? found : list.filter((thing) => keysMatch(wordsOf(thing), query));
}

/** `5F` as it is said: 5층, `B1F`: 지하 1층. */
const floorKo = (id) => id.replace(/^(B?)(\d+)F$/, (_, below, n) => `${below ? '지하 ' : ''}${n}층`);

const moveFacts = (m) => `위력 ${m.power || '-'} · 명중 ${m.accuracy ?? '-'} · PP ${m.pp ?? '-'}`;

// ---------------------------------------------------------------------------
// TM search
// ---------------------------------------------------------------------------

/**
 * Search, filters and list of the TMs: every one for sale in the department store (`store`), the owned ones in the
 * bag. The caller draws the rows (`machineRow(move)`) and hears about every new list through `onList(moves)`.
 * The bag adds its sort buttons (`sortEl`) and its order (`arrange(moves)`); `pkRenew()` of the result lists again.
 */
export function buildTmPocket(db, regionState, { devMode = false, tmState = {}, store = false, machineRow, onList, sortEl = null, arrange = (moves) => moves }) {
  const catalog = devMode ? null : machineCatalog(db);
  const allMoves = Object.values(db.moves)
    .filter(m => devMode || (catalog.has(m.slug) && (store || machineCount(regionState, m.slug) > 0)))
    .sort((a, b) => String(a.nameKo || a.slug).localeCompare(String(b.nameKo || b.slug), 'ko'));
  const types = [...new Set(allMoves.map((m) => m.type).filter(Boolean))];
  // `tmState` lives in the caller so search/filters survive the modal being rebuilt after teaching.
  let query = tmState.query || '';
  let typeFilter = tmState.type || '';
  let catFilter = tmState.cat || '';
  let pickingMove = null;

  if (!allMoves.length) {
    onList?.([]);
    return el('div', { className: 'pk-empty', text: `가지고 있는 기술머신이 없어요. ${[deptStoreKo(db), floorKo(machineFloor(db))].filter(Boolean).join(' ')}에서 살 수 있어요.` });
  }
  const countEl = el('span', { className: 'pk-xs pk-muted' });
  const compatible = el('input', { type: 'checkbox', checked: tmState.compatible, onChange: e => {
    tmState.compatible = e.target.checked;
    pickingMove = null;
    renderList();
  } });
  const listEl = el('div', { className: 'pk-item-list pk-tm-list', dataset: { pkTmList: '1' } });

  const searchInput = el('input', {
    type: 'search',
    className: 'pk-input',
    placeholder: '기술 이름으로 찾기',
    'aria-label': '기술머신 검색',
    dataset: { pkTmSearch: '1' },
    onInput: (e) => {
      tmState.query = String(e.target.value || '');
      query = tmState.query;
      pickingMove = null;
      renderList();
    },
  });
  const typeSelect = el('select', {
    className: 'pk-input pk-dev-select',
    'aria-label': '타입 필터',
    onChange: (e) => {
      typeFilter = e.target.value;
      tmState.type = typeFilter;
      pickingMove = null;
      renderList();
    },
  }, [
    el('option', { value: '', text: '모든 타입' }),
    ...types.map((t) => el('option', { value: t, text: getTypeKo(db, t) })),
  ]);
  const catSelect = el('select', {
    className: 'pk-input pk-dev-select',
    'aria-label': '분류 필터',
    onChange: (e) => {
      catFilter = e.target.value;
      tmState.cat = catFilter;
      pickingMove = null;
      renderList();
    },
  }, [
    el('option', { value: '', text: '모든 분류' }),
    ...Object.entries(CATEGORY_KO).map(([k, v]) => el('option', { value: k, text: v })),
  ]);

  function fits(m) {
    if (typeFilter && m.type !== typeFilter) return false;
    if (catFilter && m.category !== catFilter) return false;
    return true;
  }

  function renderList() {
    const party = getParty(regionState);
    const shown = arrange(findByWords(allMoves, query, searchWords).filter((m) => fits(m) && (!compatible.checked
      || party.some((mon) => !machineBlock(db, regionState, mon, m.slug, devMode)))));
    countEl.textContent = `${shown.length} / ${allMoves.length}종`;
    listEl.replaceChildren(...(shown.length
      ? shown.map((m) => machineRow(m))
      : [el('div', { className: 'pk-empty', text: '조건에 맞는 기술이 없어요.' })]));
    onList?.(shown);
  }

  searchInput.value = tmState.query || '';
  typeSelect.value = typeFilter;
  catSelect.value = catFilter;
  renderList();
  const pocket = el('div', { className: 'pk-tm-pocket' }, [
    el('div', { className: 'pk-tm-tools' }, [
      el('div', { className: 'pk-dev-filter' }, [searchInput, sortEl, typeSelect, catSelect].filter(Boolean)),
      el('div', { className: 'pk-row-between' }, [
        el('label', { className: 'pk-dev-check pk-xs' }, [compatible, '파티가 배울 수 있는 기술만']),
        countEl,
      ]),
    ]),
    listEl,
  ]);
  pocket.pkRenew = renderList;
  return pocket;
}

// ---------------------------------------------------------------------------
// Bag modal
// ---------------------------------------------------------------------------

const SORTS = [['new', '최신순'], ['name', '이름순']];
const FIND_KO = '가방에서 도구 찾기';
const FIND_WIDTH = 146; // the narrowest box these words fit in

const ASK = { use: '누구에게 사용할까요?', give: '누구에게 건네줄까요?', teach: '누구에게 가르칠까요?' };

const EXP_SHARE = 'exp-share'; // switched on and off from its row

// Session-only: the pocket that was open last, and the chosen row of each pocket ({ key, idx, picked, follow }).
// `follow`: the player pressed this row, or the one whose place it took.
let bagLastTab = 'all';
const bagLastRow = {};

/**
 * @param {object} options
 *   onUseItem(slug, partyIdx|null, mon|null, { moveIdx, stat, qty }?)  uses an item (`moveIdx`: the move for a PP Up, `stat`: the one for a Bottle Cap, `qty`: how many)
 *   onTeachMove(moveSlug, partyIdx)                         teaches a TM
 *   onChange()                                              saves after an item was given to a Pokémon (without it `건네준다` is hidden)
 *   onSort()                                                saves after the order of the list was changed
 *   recentOpen                                              opens the target choice of the last used item right away, while someone can still use it
 */
export function renderBag(db, regionState, { onUseItem, onClose, onChange, onSort, devMode = false, onTeachMove, initialTab, tmState, recentOpen = false, getPoints = () => Infinity } = {}) {
  const pocketIndex = (id) => POCKETS.findIndex(([pocket]) => pocket === id);
  let activeTab = [initialTab, bagLastTab].find((id) => pocketIndex(id) >= 0) || 'all';
  let rows = []; // { key, node, info() } of the open pocket
  let menu = null; // the open command window (openPtMenu)
  let picker = null; // { kind: 'use' | 'give' | 'teach', slug }
  let tmPocket = null;
  let query = ''; // the words in the search box: they look through the whole bag, whatever pocket was open

  const spriteEl = el('div', {
    className: 'pk-bagx-sprite',
    'aria-hidden': 'true',
    style: { backgroundImage: `url("${assetUrl(`ui/bag/bag_sprite_${getPlayerGender(regionState)}.png`)}")` },
  });
  const nameEl = el('strong', { className: 'pk-bagx-pocketname', 'aria-live': 'polite' });
  const tabsEl = el('div', { className: 'pk-bagx-tabs' }, POCKETS.map(([id, label]) => el('button', {
    type: 'button',
    dataset: { pkBagTab: id },
    title: label,
    'aria-label': label,
    onClick: () => openPocket(id),
  }, [id === 'all' ? el('b', { text: label }) : pocketIcon(id)])));
  const contentEl = el('div', { className: 'pk-bagx-list pk-pt-scroll' });
  const searchInput = el('input', {
    type: 'search',
    className: 'pk-input',
    placeholder: FIND_KO,
    'aria-label': FIND_KO,
    dataset: { pkBagSearch: '1' },
    onInput: () => search(searchInput.value),
  });
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(() => {
      const width = searchInput.offsetWidth;
      if (width) searchInput.placeholder = width < FIND_WIDTH ? '도구 찾기' : FIND_KO;
    }).observe(searchInput);
  }
  const sortEls = []; // one beside each search box
  function sortBox() {
    const box = el('div', { className: 'pk-bagx-sort', role: 'group', 'aria-label': '가방 정렬' }, SORTS.map(([id, label]) => el('button', {
      type: 'button',
      dataset: { pkBagSort: id },
      text: label,
      onClick: () => sortBy(id),
    })));
    sortEls.push(box);
    paintSort();
    return box;
  }
  const shelfSortEl = sortBox();
  const rowsEl = el('div');
  const shelfEl = el('div', {}, [el('div', { className: 'pk-bagx-find' }, [searchInput, shelfSortEl]), rowsEl]); // stays in place while typing, or the box loses the focus
  const pickerEl = el('div', { className: 'pk-bagx-picker pk-ptp pk-pt-scroll', hidden: true });
  const detailEl = el('div', { className: 'pk-bagx-detail' });
  const recentEl = el('div', { className: 'pk-bagx-recent', hidden: true });

  const shelf = () => (query ? 'search' : activeTab);
  const chosen = () => rows.find((row) => row.key === bagLastRow[shelf()]?.key) || null;

  function search(text) {
    query = text.trim();
    delete bagLastRow.search; // the best answer is the first one
    if (query && activeTab !== 'all') {
      activeTab = 'all';
      renderPocket();
    }
    contentEl.scrollTop = 0;
    renderContent();
  }

  function paintSort() {
    for (const button of sortEls.flatMap((box) => [...box.children])) {
      const on = button.dataset.pkBagSort === bagSortOf(regionState);
      button.classList.toggle('is-active', on);
      button.setAttribute('aria-pressed', String(on));
    }
  }

  /** Another order of the same list: a row the player pressed stays chosen and comes into view; otherwise the list starts again at its first row. */
  function sortBy(sort) {
    if (sort === bagSortOf(regionState)) return;
    menu?.close();
    const follow = Boolean(bagLastRow[shelf()]?.picked);
    if (!follow) delete bagLastRow[shelf()];
    setBagSort(regionState, sort);
    paintSort();
    if (activeTab === 'tms') tmPocket.pkRenew();
    else renderContent();
    const node = follow && chosen()?.node;
    if (!node) contentEl.scrollTop = 0;
    else toMiddle(node);
    onSort?.();
  }

  function toMiddle(node) {
    const [box, list] = [node.getBoundingClientRect(), contentEl.getBoundingClientRect()];
    contentEl.scrollTop += box.top - list.top - (list.height - box.height) / 2;
  }

  /** For a bag that has just been opened: the row the player used last is not left somewhere below. */
  function showChosen() {
    const node = bagLastRow[shelf()]?.follow && chosen()?.node;
    if (!node) return;
    const [box, list] = [node.getBoundingClientRect(), contentEl.getBoundingClientRect()];
    if (box.top < list.top || box.bottom > list.bottom) toMiddle(node);
  }

  const inOrder = (list, slugOf, nameOf) => sortBag(regionState, list, { slugOf, nameOf, devMode });

  function openPocket(id) {
    if (activeTab === id && !picker && !query) return;
    menu?.close();
    picker = null;
    query = '';
    searchInput.value = '';
    activeTab = id;
    contentEl.scrollTop = 0;
    renderPocket();
    renderContent();
    renderPicker();
    if (!menuFastAnim()) {
      spriteEl.animate?.([{ transform: 'rotate(0)' }, { transform: 'rotate(-5deg)' }, { transform: 'rotate(4deg)' }, { transform: 'rotate(0)' }], { duration: 220 });
    }
  }

  const stepPocket = (by) => openPocket(POCKETS[(pocketIndex(activeTab) + by + POCKETS.length) % POCKETS.length][0]);

  function renderPocket() {
    bagLastTab = activeTab;
    const [, label, frame] = POCKETS[pocketIndex(activeTab)];
    nameEl.textContent = label;
    spriteEl.style.setProperty('--frame', frame);
    for (const tab of tabsEl.children) {
      const on = tab.dataset.pkBagTab === activeTab;
      tab.className = on ? 'is-active' : '';
      tab.setAttribute('aria-pressed', String(on));
    }
  }

  // --- List -----------------------------------------------------------------

  /** One line of the list: `key` is the row's `data-pk-bag-peek`. */
  function bagRow(key, { icon, name, tail = [], data = {} }) {
    return el('button', {
      type: 'button',
      className: 'pk-bagx-row',
      dataset: { pkBagPeek: key, ...data },
      onClick: () => pressRow(key),
    }, [
      el('span', { className: 'pk-bagx-rowicon' }, [icon]),
      el('strong', { className: 'pk-bagx-name', text: name }),
      ...tail,
    ]);
  }

  function pressRow(key) {
    choose(key, true);
    const row = chosen();
    const { title, acts = [] } = row.info();
    if (!acts.length) return;
    menu = openPtMenu({
      host: modal.panel,
      anchor: row.node,
      label: `${title} 메뉴`,
      rows: [
        ...acts.map((act) => [act.text, { dataset: { pkBagAct: act.id }, onClick: act.run }, { tail: act.cost ? `${act.cost} P` : '' }]),
        ['그만두다', { dataset: { pkBagAct: 'cancel' } }],
      ],
    });
  }

  /** `picked`: the player pressed this row. It stays so while the same row is drawn again. */
  function choose(key, picked = false) {
    const last = bagLastRow[shelf()];
    bagLastRow[shelf()] = { key, idx: rows.findIndex((row) => row.key === key), picked: picked || (last?.key === key && last.picked), follow: picked || Boolean(last?.follow) };
    for (const row of rows) {
      const on = row.key === key;
      row.node.classList.toggle('is-peek', on);
      if (on) row.node.setAttribute('aria-current', 'true');
      else row.node.removeAttribute('aria-current');
    }
    renderDetail();
  }

  /** Shows a new list; keeps the chosen row, or the one that took its place. */
  function setRows(next) {
    rows = next;
    const last = bagLastRow[shelf()];
    const row = chosen() || rows[Math.min(last?.idx || 0, rows.length - 1)];
    if (row) choose(row.key);
    else renderDetail();
  }

  const expShareOn = () => regionState?.expShareOff !== true;
  const bagCount = (slug) => Number(regionState?.bag?.[slug] || 0);

  function matchesPocket(item) {
    if (activeTab === 'all') return true;
    // 도구 also takes in whatever has no pocket of its own.
    if (activeTab === 'held') return item.pocket === 'held' || isEvolutionItem(db, item.slug) || pocketIndex(item.pocket) < 0;
    return item.pocket === activeTab;
  }

  /** A row whose line is drawn when it is shown: a search goes through the whole bag for a few of them. */
  const drawnLater = (row, draw) => {
    let node = null;
    return Object.defineProperty(row, 'node', { get: () => (node ??= draw()) });
  };

  const machineRows = new Map();
  function machineRow(m) {
    if (!machineRows.has(m.slug)) {
      machineRows.set(m.slug, bagRow(`tm:${m.slug}`, {
        icon: discIcon(m.type),
        name: m.nameKo || m.slug,
        data: { pkTm: m.slug },
        tail: [
          ptType(db, m.type),
          ptCategory(m.category), // no amount: a TM is there for good
        ],
      }));
    }
    return machineRows.get(m.slug);
  }

  const hmRows = () => [...(getRules(db).hms || [])].sort((a, b) => String(a.code).localeCompare(String(b.code))).map((hm) => {
    const open = isHmUnlocked(regionState, hm);
    const state = open ? '쓸 수 있어요' : hmBadgeLockKo(db, regionState, hm.id) || (hm.unlockBadge ? `배지 ${hm.unlockBadge}개를 모으면 열려요` : '아직 받지 못했어요');
    const key = `hm:${hm.id}`;
    const name = `${hm.code} ${hm.nameKo}`;
    return {
      key,
      words: [name],
      node: bagRow(key, {
        icon: pocketIcon('hms'),
        name,
        tail: [el('span', { className: `pk-bagx-state ${open ? 'is-on' : ''}`, text: state })],
      }),
      info: () => ({
        icon: pocketIcon('hms'),
        title: name,
        text: hm.fieldEffectKo || '',
        note: open ? '가르치지 않아도 쓸 수 있어서 기술 칸을 차지하지 않아요.' : '이야기를 진행하면 저절로 받아요. 포켓몬에게 가르치지 않아도 돼요.',
      }),
    };
  });

  const itemRows = () => Object.keys(regionState?.bag || {})
    .map((slug) => ({ slug, item: getItem(db, slug), count: bagCount(slug) }))
    .filter(({ item, count }) => item && !item.distributionOnly && count > 0 && matchesPocket(item))
    .map(({ slug, item, count }) => drawnLater({
      key: `item:${slug}`,
      slug,
      name: item.nameKo || slug,
      words: searchWords(item),
      info: () => itemInfo(item),
    }, () => bagRow(`item:${slug}`, {
      icon: itemImg(item, 30, { lazy: true }),
      name: item.nameKo || slug,
      tail: [slug === EXP_SHARE
        ? el('span', { className: `pk-bagx-state ${expShareOn() ? 'is-on' : ''}`, text: expShareOn() ? '켜짐' : '꺼짐' })
        : item.pocket === 'key' && count === 1 ? null
          : el('span', { className: 'pk-bagx-count', text: `×${count}` })],
    })));

  const machineLine = (m) => drawnLater({ key: `tm:${m.slug}`, slug: `tm-${m.slug}`, name: m.nameKo || m.slug, words: searchWords(m), info: () => machineInfo(m) }, () => machineRow(m));

  const sortRows = (list) => inOrder(list, (row) => row.slug, (row) => row.name);

  /** Everything in the bag whose name holds the words, spaces or not. The HMs come last, by their number. */
  function foundRows() {
    const machines = Object.values(db.moves).filter((m) => machineCount(regionState, m.slug) > 0).map(machineLine);
    return findByWords([...sortRows([...itemRows(), ...machines]), ...hmRows()], query);
  }

  function renderContent() {
    if (!devMode) noteBagOrder(regionState);
    shelfSortEl.hidden = activeTab === 'hms'; // always by their number
    if (activeTab === 'tms') {
      // Built once so the search box keeps focus and its text while the list filters.
      if (!tmPocket) {
        tmPocket = buildTmPocket(db, regionState, {
          devMode,
          tmState,
          machineRow,
          sortEl: sortBox(),
          arrange: (moves) => inOrder(moves, (m) => `tm-${m.slug}`, (m) => m.nameKo || m.slug),
          onList: (moves) => setRows(moves.map(machineLine)),
        });
      } else if (tmPocket.pkRenew) tmPocket.pkRenew(); // the search may have taken its rows, and the order may be another one
      else setRows([]);
      contentEl.replaceChildren(tmPocket);
      return;
    }
    const next = query ? foundRows() : activeTab === 'hms' ? hmRows() : sortRows(itemRows());
    rowsEl.replaceChildren(...(next.length
      ? next.map((row) => row.node)
      : [el('div', { className: 'pk-empty', text: query ? '그런 이름의 도구는 가방에 없어요.' : '이 주머니는 비어 있어요.' })]));
    if (shelfEl.parentNode !== contentEl) contentEl.replaceChildren(shelfEl);
    setRows(next);
  }

  // --- Description bar --------------------------------------------------------

  function toggleExpShare() {
    regionState.expShareOff = expShareOn();
    onChange();
    renderContent();
    chosen()?.node.focus({ preventScroll: true });
  }

  /** The radar takes its point by itself, unless the grass still shakes. */
  const useCost = (slug) => (devMode ? 0 : slug === POKE_RADAR ? (regionState.radar?.patches?.length ? 0 : getRules(db).pointCosts?.field ?? 0) : itemUseCost(db, slug));

  /** The Vs. Seeker lists who can be fought again here. */
  const canUse = (item) => item?.slug === 'vs-seeker' || isUsableItem(db, item);

  function itemInfo(item) {
    const { slug } = item;
    const meta = [categoryKo(item)];
    if (!canUse(item) && ['balls', 'battle'].includes(item.pocket)) meta.push('배틀용');
    const owner = stoneOwner(db, slug);
    if (owner) meta.push(`${owner.nameKo} 전용`);
    if (Number(item.sellPrice) > 0) meta.push(`팔 때 ${formatMoney(item.sellPrice)}`);
    const acts = [];
    if (typeof onUseItem === 'function' && canUse(item)) {
      acts.push({ id: 'use', cost: useCost(slug), text: { 'town-map': '타운맵을 본다', 'poffin-case': '열어 본다', 'apricorn-box': '열어 본다' }[slug] || '사용한다', run: () => (isTargetedItem(db, item) ? openPicker(useOf(slug)) : onUseItem(slug, null, null)) });
    }
    if (typeof onChange === 'function' && isHoldable(item)) {
      acts.push({ id: 'give', text: '건네준다', run: () => openPicker({ kind: 'give', slug }) });
    }
    let text = item.effectKo || '설명이 없는 도구예요.';
    if (slug === 'vs-seeker') text = seekerTextKo(regionState, db);
    if (slug === COIN_CASE) meta.push(`코인 ${coinsOf(regionState).toLocaleString('ko-KR')}개`);
    if (slug === EXP_SHARE) {
      meta.length = 0; // the row tells 켜짐 / 꺼짐
      text = expShareOn() ? '배틀에 나가지 않은 포켓몬도 경험치를 절반 받아요.' : '배틀에 나간 포켓몬만 경험치를 받아요.';
      if (typeof onChange === 'function') acts.push({ id: 'exp-share', text: expShareOn() ? '끈다' : '켠다', run: toggleExpShare });
    }
    return { icon: itemImg(item, 60), title: item.nameKo || slug, meta, text, acts };
  }

  function machineInfo(m) {
    return {
      icon: discIcon(m.type),
      title: m.nameKo || m.slug,
      badges: [ptType(db, m.type), ptCategory(m.category)],
      meta: [moveFacts(m)],
      text: m.descKo || '',
      note: devMode ? '개발자 모드 · 몇 번이든 가르칠 수 있어요.' : '가르치면 1개가 줄어들어요.',
      acts: typeof onTeachMove === 'function' ? [{ id: 'teach', cost: useCost(`tm-${m.slug}`), text: '가르친다', run: () => openPicker({ kind: 'teach', slug: m.slug }) }] : [],
    };
  }

  /** Below the list: the chosen item's description, or the question of the open party choice. */
  function renderDetail() {
    if (picker) {
      const name = (picker.kind === 'teach' ? db.moves[picker.slug] : getItem(db, picker.slug))?.nameKo || picker.slug;
      const most = mostAtOnce();
      const each = most > 1 ? useCost(picker.slug) : 0;
      detailEl.replaceChildren(
        ptSay(`${withJosa(name, '을', '를')} ${ASK[picker.kind]}${each ? ` 1개에 ${each} P예요.` : ''}`),
        ...(most > 1 ? [qtyPicker({
          max: () => most,
          label: '쓸 개수',
          onChange: (qty) => {
            if (qty === picker.qty) return;
            picker.qty = qty;
            paintTargets();
          },
        }).node] : []),
        ptRound('돌아가기', { dataset: { pkBagAct: 'cancel' }, onClick: closePicker }),
      );
      return;
    }
    const info = chosen()?.info() || { icon: pocketIcon(activeTab), title: nameEl.textContent,
      text: query ? '찾는 말을 바꿔 보세요.' : activeTab === 'tms' && tmPocket?.querySelector('[data-pk-tm-search]') ? '찾는 말이나 타입, 분류를 바꿔 보세요.' : POCKET_HINT[activeTab] || '' };
    detailEl.replaceChildren(el('div', { className: 'pk-bagx-about pk-pt-win' }, [
      el('span', { className: 'pk-bagx-pad' }, [info.icon]),
      el('div', { className: 'pk-bagx-detail-body pk-pt-scroll' }, [
        el('div', { className: 'pk-bagx-detail-head' }, [el('strong', { text: info.title }), ...(info.badges || [])]),
        info.meta?.length ? el('span', { className: 'pk-bagx-detail-meta' }, ptFacts(info.meta.filter(Boolean).join(' · '))) : null,
        info.text ? el('span', { className: 'pk-bagx-detail-text', text: info.text }) : null,
        info.note ? el('span', { className: 'pk-bagx-detail-note', text: info.note }) : null,
      ].filter(Boolean)),
    ]));
  }

  // --- Party choice -----------------------------------------------------------

  const useOf = (slug) => ({ kind: 'use', slug, qty: 1 });

  /** The most of the open choice's item that is of use to anyone here, in the bag and paid for: more than one brings the amount to the question. */
  function mostAtOnce() {
    if (picker.kind !== 'use') return 1;
    const item = getItem(db, picker.slug);
    const each = useCost(picker.slug);
    return Math.min(bagCount(picker.slug), each ? Math.floor(getPoints() / each) : Infinity,
      Math.max(1, ...getParty(regionState).filter((mon) => getTargetHint(db, mon, item, regionState).ok).map((mon) => itemUsesFor(item, mon))));
  }

  function openPicker(next) {
    picker = next;
    renderPicker();
    renderDetail();
    (pickerEl.querySelector('button:not(:disabled)') || detailEl.querySelector('button'))?.focus({ preventScroll: true });
  }

  function closePicker() {
    if (!picker) return false;
    picker = null;
    renderPicker();
    renderDetail();
    showChosen(); // the list had no room of its own behind the choice
    chosen()?.node.focus({ preventScroll: true });
    return true;
  }

  function give(slug, idx) {
    const mon = getParty(regionState)[idx];
    const res = giveHeldItem(regionState, { area: 'party', idx }, slug, { devMode, item: getItem(db, slug) });
    if (!res.ok) {
      notice(res.reason, true);
      return;
    }
    const back = res.returned ? getItem(db, res.returned)?.nameKo || res.returned : '';
    const turned = settleOrbForm(db, regionState, mon);
    closePicker();
    renderContent();
    renderRecent();
    notice(`${monName(db, mon)}에게 ${withJosa(getItem(db, slug)?.nameKo || slug, '을', '를')} 건네줬어요.${back ? ` ${withJosa(back, '은', '는')} 가방에 넣었어요.` : ''}${turned && ` ${turned}`}`);
    onChange();
  }

  /** What the open choice means for one party member: { ok, label, run }. */
  function pickFor(mon, idx) {
    const { kind, slug } = picker;
    if (kind === 'teach') {
      const blocked = machineBlock(db, regionState, mon, slug, devMode);
      return { ok: !blocked, label: blocked === '이미 배운 기술' ? '이미 배웠어요' : blocked || '배울 수 있어요', run: () => onTeachMove(slug, idx) };
    }
    if (kind === 'give') {
      if (isEggMon(mon)) return { ok: false, label: '알은 지닐 수 없어요' };
      const held = heldItemOf(db, mon);
      if (held?.slug === slug) return { ok: false, label: '이미 지니고 있어요' };
      return {
        ok: true,
        label: held ? held.nameKo : '지닌 물건 없음',
        run: (ev) => {
          if (!held) {
            give(slug, idx);
            return;
          }
          menu = askHeldSwap({
            host: modal.panel,
            anchor: ev.currentTarget,
            who: monName(db, mon),
            held: held.nameKo,
            item: getItem(db, slug)?.nameKo || slug,
            onYes: () => give(slug, idx),
          });
        },
      };
    }
    const item = getItem(db, slug);
    // Of the amount asked for, as many as this one can take.
    const qty = Math.min(picker.qty, itemUsesFor(item, mon));
    const hint = getTargetHint(db, mon, item, regionState, qty);
    // PP Up: which of its moves.
    if (item.ppUp) {
      return { ok: hint.ok, label: hint.label, run: (ev) => {
        menu = openPtMenu({
          host: modal.panel,
          anchor: ev.currentTarget,
          label: `${withJosa(item.nameKo, '을', '를')} 쓸 기술`,
          say: '어느 기술의 PP를 늘릴까요?',
          rows: [...mon.moves.map((m, moveIdx) => [getMove(db, m.slug)?.nameKo || m.slug, {
            disabled: (m.ppUps || 0) >= PP_UPS_MAX || (getMove(db, m.slug)?.pp || 0) < 5,
            dataset: { pkPpUp: moveIdx },
            onClick: () => onUseItem(slug, idx, mon, { moveIdx }),
          }, { tail: `PP ${m.maxPp}${(m.ppUps || 0) < PP_UPS_MAX ? '' : ' · 최대'}` }]), ['그만두다', { dataset: { pkPpUp: 'cancel' } }]],
        });
      } };
    }
    // Bottle Cap: which stat.
    if (item.bottleCap === 1) {
      return { ok: hint.ok, label: hint.label, run: (ev) => {
        const open = trainableStats(mon);
        menu = openPtMenu({
          host: modal.panel,
          anchor: ev.currentTarget,
          label: '특훈할 능력',
          say: '어느 능력을 특훈할까요?',
          rows: [...STAT_META.map(([stat]) => [STAT_FULL_KO[stat], {
            disabled: !open.includes(stat),
            dataset: { pkCap: stat },
            onClick: () => onUseItem(slug, idx, mon, { stat }),
          }, { tail: mon.hyper?.includes(stat) ? '특훈 마침' : `개체값 ${mon.ivs?.[stat] ?? 0}` }]), ['그만두다', { dataset: { pkCap: 'cancel' } }]],
        });
      } };
    }
    // The HP numbers are already on the card.
    // Fewer than asked for: how many, in the one line a phone has.
    const label = hint.ok && qty < picker.qty ? `${hint.label.replace(/^노력치 /, '')} · ${qty}개` : hint.label;
    return { ok: hint.ok, label: label.startsWith('HP ') ? '' : label, run: () => onUseItem(slug, idx, mon, { qty }) };
  }

  /** The board of the party screen; a card says in place of its HP numbers what the item does for it. */
  function renderPicker() {
    pickerEl.hidden = !picker;
    bagEl.classList.toggle('is-picking', Boolean(picker));
    contentEl.inert = Boolean(picker);
    renderRecent();
    if (!picker) {
      pickerEl.replaceChildren();
      return;
    }
    paintTargets();
    pickerEl.scrollTop = 0;
  }

  function paintTargets() {
    const party = getParty(regionState);
    const at = pickerEl.scrollTop;
    pickerEl.replaceChildren(party.length
      ? el('div', { className: 'pk-ptx' }, [el('div', { className: 'pk-ptx-grid', role: 'group', 'aria-label': '지닌 포켓몬' }, Array.from({ length: 6 }, (_, idx) => {
        const mon = party[idx];
        if (!mon) return partyCard(db, null, { idx });
        const pick = pickFor(mon, idx);
        const card = partyCard(db, mon, {
          idx,
          tag: 'button',
          cls: `pk-target-card ${pick.label ? 'has-hint' : ''} ${picker.kind === 'use' ? '' : 'no-hp'}`,
          props: { type: 'button', disabled: !pick.ok, onClick: pick.run },
        });
        if (pick.label) {
          card.append(el('span', { className: 'pk-bagx-hint', text: pick.label }));
          card.setAttribute('aria-label', `${card.getAttribute('aria-label')}, ${pick.label}`);
        }
        return card;
      }))])
      : el('div', { className: 'pk-empty', text: '파티에 포켓몬이 없어요.' }));
    pickerEl.scrollTop = at;
  }

  /** The last used item, one tap away in every pocket. */
  function renderRecent() {
    const slug = regionState?.recentItem;
    const item = slug ? getItem(db, slug) : null;
    recentEl.hidden = Boolean(picker) || !item || bagCount(slug) <= 0 || !canUse(item) || typeof onUseItem !== 'function';
    if (recentEl.hidden) return;
    const targeted = isTargetedItem(db, item);
    recentEl.replaceChildren(
      itemImg(item, 30),
      el('span', { className: 'pk-bagx-recent-name' }, [
        el('small', { text: `마지막에 쓴 도구${costTag(useCost(slug))}` }),
        el('strong', { text: `${item.nameKo} ×${bagCount(slug)}` }),
      ]),
      ptButton('또 사용한다', {
        dataset: { pkBagRecent: slug },
        onClick: () => {
          if (!targeted) onUseItem(slug, null, null);
          else openPicker(useOf(slug));
        },
      }),
    );
  }

  const bagEl = el('div', { className: 'pk-bagx pk-pt-slate' }, [
    el('div', { className: 'pk-bagx-side' }, [
      el('div', { className: 'pk-bagx-scene' }, [
        spriteEl,
      ]),
      el('div', { className: 'pk-bagx-pocket' }, [
        tabsEl,
        el('div', { className: 'pk-bagx-dial' }, [
          el('button', { type: 'button', className: 'is-prev', 'aria-label': '이전 주머니', onClick: () => stepPocket(-1) }),
          nameEl,
          el('button', { type: 'button', className: 'is-next', 'aria-label': '다음 주머니', onClick: () => stepPocket(1) }),
        ]),
      ]),
    ]),
    el('div', { className: 'pk-bagx-main' }, [contentEl, pickerEl, recentEl]),
    detailEl,
  ]);
  const modal = createPtModal({
    name: 'bag',
    title: '가방',
    subtitle: devMode ? '개발자 모드 · 모든 도구를 마음껏 쓸 수 있어요' : '',
    size: 'pk-modal-lg',
    cls: 'pk-bagx-win',
    onClose,
    bodyChildren: [bagEl],
  });
  const notice = createNotice(modal.panel);
  modal.backdrop.pkEscape = () => Boolean(menu?.close()) || closePicker();
  modal.backdrop.pkShowChosen = showChosen;

  renderPocket();
  renderContent();
  renderRecent();
  const again = recentOpen && !recentEl.hidden ? getItem(db, regionState.recentItem) : null;
  if (again && isTargetedItem(db, again) && getParty(regionState).some((mon) => getTargetHint(db, mon, again, regionState).ok)) {
    picker = useOf(again.slug);
    // The second press of a double tap would use up another one.
    pickerEl.style.pointerEvents = 'none';
    setTimeout(() => { pickerEl.style.pointerEvents = ''; }, 350);
    renderPicker();
    renderDetail();
  }
  return modal.backdrop;
}

// ---------------------------------------------------------------------------
// Battle bag
// ---------------------------------------------------------------------------

/** What an item does, its first sentence. */
export const itemBrief = (item) => (item?.effectKo || item?.category || '').replace(/(\.) .*$/, '$1');

const BATTLE_POCKETS = [
  ['balls', '볼', ['ball']],
  ['medicine', '회복', ['heal', 'revive', 'pp']],
  ['battle', '배틀', ['boost', 'side', 'flee']],
];

/**
 * The bag inside the battle controls. It lists only what works against this opponent (`isBattleItem`), so a trainer
 * battle has no ball pocket. A tap on a row picks the item (`onPick(slug)`): the talk window then says what it does (`itemBrief`), and the place of
 * the list asks whether to use it (`picked`; medicine: on a Pokémon chosen next). `items` = item data + `slug`, `count`.
 */
export function buildBattleBag({ battle, items, tab, busy = false, recentSlug, picked = '', onTab, onPick, onUse, onBack }) {
  const usable = items.filter((item) => isBattleItem(battle, item));
  const pockets = BATTLE_POCKETS.filter(([id]) => id !== 'balls' || battle?.catchable === true);
  const [activeId, , kinds] = pockets.find(([id]) => id === tab) || pockets[0];
  const shown = usable.filter((item) => kinds.includes(battleItemKind(item)));

  // The item used last in a battle, one tap away in every pocket.
  const recent = usable.find((item) => item.slug === recentSlug);
  const chosen = usable.find((item) => item.slug === picked);

  return el('div', { className: 'pk-subctrl pk-pt pk-bagb' }, [
    ptHead('가방', {
      onBack,
      extra: [
        el('div', { className: 'pk-bag-tabs' }, pockets.map(([id, label]) => el('button', {
          type: 'button',
          className: id === activeId ? 'is-active' : '',
          'aria-pressed': String(id === activeId),
          dataset: { pkBattlePocket: id },
          onClick: () => onTab(id),
        }, [pocketIcon(id), el('span', { text: label })]))),
        recent ? ptButton('', {
          cls: 'pk-bag-recent',
          disabled: busy,
          title: `최근에 쓴 도구 바로 쓰기 · ${recent.nameKo}`,
          'aria-label': `최근 ${recent.nameKo} ×${recent.count}`,
          dataset: { pkBagRecent: recent.slug },
          onClick: () => onUse(recent.slug),
        }, [itemImg(recent, 20), el('span', {}, [el('i', { text: '최근 ' }), `×${recent.count}`])]) : null,
      ],
    }),
    el('div', { className: 'pk-bag-frame' }, [
      chosen ? el('div', { className: 'pk-bag-list is-asking', role: 'group', 'aria-label': chosen.nameKo, dataset: { pkBagAsk: chosen.slug } }, [
        itemImg(chosen, 32),
        el('strong', {}, [chosen.nameKo, ' ', el('span', { className: 'pk-bag-qty', text: `×${chosen.count}` })]),
        ptButton('사용한다', { tone: 'main', disabled: busy, dataset: { pkBagUse: chosen.slug }, onClick: tapOnce(() => onUse(chosen.slug)) }),
        ptButton('그만두다', { dataset: { pkBagUse: 'no' }, onClick: tapOnce(() => onPick('')) }),
      ]) : el('div', { className: 'pk-bag-list pk-pt-scroll' }, shown.length
        ? shown.map((item) => el('button', {
          type: 'button',
          className: 'pk-bag-item',
          disabled: busy,
          title: item.effectKo || '',
          dataset: { pkBattleItem: item.slug },
          onClick: tapOnce(() => onPick(item.slug)),
        }, [
          itemImg(item, 24, { lazy: true }),
          el('strong', { text: item.nameKo || item.slug }),
          el('span', { className: 'pk-bag-qty', text: `×${item.count}` }),
        ]))
        : [el('p', { className: 'pk-ctrl-empty', text: '이 칸에 사용할 수 있는 도구가 없어요.' })]),
    ]),
  ]);
}
