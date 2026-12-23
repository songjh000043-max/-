// 재효의 PC: party, 18 boxes and the cross-region bank.

import {
  PARTY_CAPACITY,
  PC_BOX_CAPACITY,
  PC_BOX_COUNT,
  PC_BOX_NAME_MAX,
  getMonAt,
  giveHeldItem,
  moveOrSwapSlot,
  multiMovePC,
  releasePokemon,
  renameBox,
  reorderMoves,
  searchPC,
  sortBox,
  swapHeldItems,
  takeHeldItem,
  toggleMonMarking,
} from '../engine/state.mjs';
import { withJosa } from '../engine/story.mjs';
import { statNature } from '../engine/pokemon.mjs';
import {
  MARK_GLYPHS,
  MARK_KO,
  TYPE_COLORS,
  assetUrl,
  attachDrag,
  createNotice,
  eggHatchLine,
  el,
  fluidSprite,
  formatNature,
  getAbility,
  getBank,
  getItem,
  getParty,
  getSpecies,
  getTypeKo,
  heldItemOf,
  holdableBagItems,
  iconLock,
  isEggMon,
  itemImg,
  lvText,
  menuFastAnim,
  monHp,
  monKey,
  monName,
  monSprite,
  regionNameKo,
  shakeNode,
} from './menu_kit.mjs';
import { createPtModal, ptBall, ptButton, ptGender, ptHoldMark, ptHpBar, ptMessage, ptShiny, ptStatus, ptType } from './pt_kit.mjs';
import { beginMoveDrag, acceptsMoveDrop, createDetailLayer } from './pt_detail.mjs';

// ---------------------------------------------------------------------------
// 6. PC Box + Cross-Region Bank
// ---------------------------------------------------------------------------

const MARKS_ART = `url("${assetUrl('ui/pc/marks.png')}")`;
const SEAT_ART = `url("${assetUrl('ui/pc/party_seat.png')}")`;

/** One of the six pixel markings; its colour comes from `background-color`. */
function markArt(i) {
  return el('i', {
    className: 'pk-pcx-markart',
    'aria-hidden': 'true',
    style: { maskImage: MARKS_ART, webkitMaskImage: MARKS_ART, maskPosition: `${i * 20}% 0`, webkitMaskPosition: `${i * 20}% 0` },
  });
}

/** PC icons are rebuilt after every move: decode synchronously so a cached sprite never blinks. */
function pcIcon(db, mon, cls = 'pk-pcx-icon') {
  // As in the party, the menu icon has one colouring: the star tells a shiny one.
  const node = fluidSprite(monSprite(db, isEggMon(mon) ? mon : { ...mon, shiny: false }, 'box', 32), cls);
  if (node instanceof HTMLImageElement) node.decoding = 'sync';
  return node;
}

/** Region tabs: `<지방> PC` (this region's 18 boxes) and `전국 PC` (cross-region bank). */
function pcModes(regionId) {
  const short = regionNameKo(regionId || 'sinnoh').replace(/지방$/, '');
  return [
    ['region', `${short} PC`],
    ['bank', '전국 PC'],
  ];
}
// The two headers. `multi` (다중 선택) is a state of 포켓몬 정리, switched from the bottom bar.
const PC_TOOLS = [
  ['move', '포켓몬 정리'],
  ['items', '지닌 물건 정리'],
];
const PC_SORTS = [
  ['dex', '도감순'],
  ['level', '레벨순'],
  ['name', '이름순'],
  ['type', '타입순'],
];
// Session-only UI memory (not save data): the PC opens again where it was left.
const pcMemory = { mode: 'region', boxIdx: 0, sort: '' };

// Dragging over 지닌 포켓몬 this long pulls the drawer out.
const DRAWER_DWELL_MS = 220;

/**
 * 재효의 PC, laid out as in Platinum: the chosen Pokémon on the left, the open box on the right, and the party in a
 * drawer that 지닌 포켓몬 pulls out. Every change is applied to `regionState` right here and `onChange()` then saves it.
 * `onDepositBank` / `onWithdrawBank` do the save themselves and resolve to `{ ok, reason }`.
 */
export function renderPCBox(
  db,
  regionState,
  saveState,
  { devMode = false, onChange, onDepositBank, onWithdrawBank, onClose } = {},
) {
  const rs = regionState;
  getMonAt(rs, { area: 'box', boxIdx: 0, slotIdx: 0 }); // brings an old save to the 18 × 30 shape
  const bankUnlocked = Boolean(rs?.championCleared) && !devMode;

  const PC_MODES = pcModes(rs?.regionId || saveState?.currentRegion || 'sinnoh');
  let mode = pcMemory.mode === 'bank' ? 'bank' : 'region';
  let boxIdx = pcMemory.boxIdx;
  let bankPage = 0;
  let selected = null; // the Pokémon object itself, so a move or sort never loses the selection
  let tool = 'move'; // 'move' | 'items' | 'multi'
  let lift = null; // 이동한다: the Pokémon in the fist, put down by the next tap
  let handLoc = null; // slot under the glove; null = on the selection
  let drawer = false; // 지닌 포켓몬 is pulled out
  let menu = null; // { mon, page: 'root' | 'item' | 'mark' }
  let menuShutFor = null; // the Pokémon whose menu this very press has just closed
  let carry = null; // 지닌 물건 정리: the item picked up by a tap, { slug, mon } (mon: null = from the bag)
  const picked = new Set(); // Pokémon objects, may span several boxes
  let subPanel = null; // 'boxes' | 'sort'
  let filterOpen = false;
  let renaming = false;
  let confirmClose = null;
  const filter = { query: '', type: '', marking: '', shinyOnly: false, heldOnly: false };
  let found = null; // last searchPC result while a filter is active

  const boxes = () => rs.boxes;
  const boxName = (i) => rs.boxMeta?.[i]?.name || `박스 ${i + 1}`;
  const usedIn = (i) => boxes()[i].filter(Boolean).length;
  const boxTotal = () => boxes().reduce((n, box) => n + box.filter(Boolean).length, 0);

  function locate(mon) {
    if (!mon) return null;
    const idx = getParty(rs).indexOf(mon);
    if (idx >= 0) return { area: 'party', idx };
    for (let b = 0; b < PC_BOX_COUNT; b++) {
      const slotIdx = boxes()[b].indexOf(mon);
      if (slotIdx >= 0) return { area: 'box', boxIdx: b, slotIdx };
    }
    const bankIdx = getBank(saveState).indexOf(mon);
    return bankIdx >= 0 ? { area: 'bank', idx: bankIdx } : null;
  }

  function locOf(node) {
    const d = node.dataset;
    if (d.pkDropArea === 'party') return { area: 'party', idx: Number(d.pkIdx) };
    if (d.pkDropArea === 'bank') return { area: 'bank', idx: Number(d.pkIdx) };
    return { area: 'box', boxIdx: Number(d.pkBox), slotIdx: Number(d.pkSlot) };
  }

  const monAt = (loc) => (loc?.area === 'bank' ? getBank(saveState)[loc.idx] || null : getMonAt(rs, loc));
  const ableToFight = (mon) => Boolean(mon) && !isEggMon(mon) && monHp(mon).cur > 0;
  /** True when the party would be left without anyone who can battle (`joins` come in at the same time). */
  const strandsParty = (leaves, joins = []) => {
    const party = getParty(rs);
    return party.some(ableToFight) && ![...party.filter((m) => !leaves.includes(m)), ...joins].some(ableToFight);
  };
  const STRAND_REASON = '싸울 수 있는 포켓몬이 파티에 한 마리는 있어야 해요.';
  const nameOf = (mon) => (isEggMon(mon) ? '알' : monName(db, mon));
  const itemName = (slug) => getItem(db, slug)?.nameKo || slug;
  const whereOf = (loc) => (loc.area === 'party' ? `파티 ${loc.idx + 1}번` : loc.area === 'bank' ? '전국 PC' : boxName(loc.boxIdx));

  // --- static skeleton -------------------------------------------------------

  const modesEl = el('div', { className: 'pk-pcx-modes', role: 'group', 'aria-label': 'PC 기능' });
  const tabsEl = el('div', { className: 'pk-pcx-tabs', role: 'group', 'aria-label': 'PC 종류' });
  const countEl = el('span', { className: 'pk-pcx-count', dataset: { pkPc: 'count' } });
  // These three lie over the mode bar, so nothing below ever moves.
  const holdEl = el('div', { className: 'pk-pcx-over pk-pcx-hold' });
  const searchEl = el('div', { className: 'pk-pcx-over pk-pcx-search' });
  const multiEl = el('div', { className: 'pk-pcx-over pk-pcx-multi' });
  const topEl = el('div', { className: 'pk-pcx-top' }, [modesEl, tabsEl, countEl, multiEl, searchEl, holdEl]);
  const navEl = el('div', { className: 'pk-pcx-navbar' });
  const gridEl = el('div', { className: 'pk-pcx-grid' });
  const lockEl = el('div', { className: 'pk-pcx-lock' });
  const boxEl = el('div', { className: 'pk-pcx-box' }, [gridEl, lockEl]);
  const partyEl = el('div', { className: 'pk-pcx-party', role: 'group', 'aria-label': '지닌 포켓몬' });
  const barEl = el('div', { className: 'pk-pcx-bar' });
  const subEl = el('div', { className: 'pk-pcx-subwrap' });
  const itemsEl = el('div', { className: 'pk-pcx-items', role: 'group', 'aria-label': '가방 도구', dataset: { pkDropArea: 'bag' } });
  const detailEl = el('div', { className: 'pk-pcx-cardslot pk-pt-scroll' });
  const carryEl = el('span', { className: 'pk-pcx-carry' });
  const handEl = el('div', { className: 'pk-pcx-hand', 'aria-hidden': 'true', hidden: true, dataset: { pkHand: 'point' } }, [carryEl]);
  const menuEl = el('div', { className: 'pk-pcx-menu', role: 'menu', hidden: true });
  const sortEl = el('div', { className: 'pk-pcx-menu pk-pcx-sortmenu', role: 'menu', 'aria-label': '정렬', hidden: true });
  const wrapEl = el('div', { className: 'pk-pcx' }, [detailEl, itemsEl, topEl, navEl, boxEl, partyEl, barEl, subEl, handEl, sortEl, menuEl]);

  const { backdrop, panel, body, close: closePC } = createPtModal({
    cls: 'pk-pcx-modal',
    name: 'pc-box',
    title: '재효의 PC',
    size: 'pk-modal-lg',
    onClose,
    bodyChildren: [wrapEl],
  });
  const panelNotice = createNotice(panel);
  // While the detail layer is open its own notice speaks (the panel's sits under the layer).
  const notice = (text, bad = false) => (detail?.isOpen ? detail.notice(text, bad) : panelNotice(text, bad));
  const refuse = (reason, node) => {
    notice(reason, true);
    shakeNode(node);
    return false;
  };

  /** Saves and repaints after a successful change. */
  function commit(message) {
    onChange?.();
    if (message) notice(message);
    refresh();
  }

  // --- search & filter -------------------------------------------------------

  const hasFilter = () => Boolean(filter.query.trim() || filter.type || filter.marking !== '' || filter.shinyOnly || filter.heldOnly);

  const foundBtn = el('button', {
    type: 'button',
    className: 'pk-pcx-found',
    hidden: true,
    dataset: { pkPc: 'found' },
    onClick: () => {
      // Jumps to the next box that has a match.
      for (let step = 1; step <= PC_BOX_COUNT; step++) {
        const b = (boxIdx + step) % PC_BOX_COUNT;
        if (found?.counts[b]) {
          showBox(b);
          return;
        }
      }
    },
  });
  const searchInput = el('input', {
    type: 'search',
    className: 'pk-input',
    placeholder: '이름·도감 번호',
    'aria-label': 'PC 포켓몬 검색',
    dataset: { pkPc: 'search' },
    onInput: (e) => {
      filter.query = e.target.value;
      applyFilter();
    },
  });
  const filterSelect = (key, label, options) => el('select', {
    className: 'pk-input',
    'aria-label': `${label} 고르기`,
    dataset: { pkPcFilter: key },
    onChange: (e) => {
      filter[key] = e.target.value;
      applyFilter();
    },
  }, [el('option', { value: '', text: label }), ...options.map(([value, text]) => el('option', { value, text }))]);
  const filterToggle = (key, label) => el('button', {
    type: 'button',
    className: 'pk-pcx-chip',
    'aria-pressed': 'false',
    dataset: { pkPcFilter: key },
    text: label,
    onClick: (e) => {
      filter[key] = !filter[key];
      e.currentTarget.setAttribute('aria-pressed', String(filter[key]));
      applyFilter();
    },
  });
  const typeSelect = filterSelect('type', '타입', Object.keys(TYPE_COLORS).map((t) => [t, getTypeKo(db, t)]));
  const markSelect = filterSelect('marking', '마킹', MARK_GLYPHS.map((g, i) => [String(i), `${g} ${MARK_KO[i]}`]));
  const toggles = [filterToggle('shinyOnly', '이로치'), filterToggle('heldOnly', '도구 지님')];
  searchEl.append(
    el('div', { className: 'pk-pcx-searchline' }, [searchInput, foundBtn]),
    el('div', { className: 'pk-pcx-filters' }, [typeSelect, markSelect, ...toggles, el('button', {
      type: 'button',
      className: 'pk-pcx-chip',
      dataset: { pkPcFilter: 'reset' },
      text: '초기화',
      onClick: () => {
        Object.assign(filter, { query: '', type: '', marking: '', shinyOnly: false, heldOnly: false });
        searchInput.value = '';
        typeSelect.value = '';
        markSelect.value = '';
        toggles.forEach((t) => t.setAttribute('aria-pressed', 'false'));
        applyFilter();
      },
    })]),
  );

  function updateFound() {
    found = hasFilter() && mode !== 'bank' ? searchPC(rs, db, filter) : null;
    // An egg must not give its species away.
    if (found && (filter.query.trim() || filter.type)) {
      found.matches = found.matches.filter(({ mon }) => !isEggMon(mon));
      found.total = found.matches.length;
      found.counts = boxes().map((_, i) => found.matches.filter((m) => m.boxIdx === i).length);
    }
    foundBtn.hidden = !found;
    if (found) {
      foundBtn.textContent = `${found.total}마리`;
      foundBtn.classList.toggle('is-go', found.total > 0);
      foundBtn.title = found.total ? '일치하는 다음 박스로' : '일치하는 포켓몬이 없어요';
      foundBtn.disabled = !found.total;
    }
  }

  function applyFilter() {
    updateFound();
    paintBar();
    paintNav();
    paintMarks();
    if (subPanel === 'boxes') paintSub();
  }

  // --- navigation ------------------------------------------------------------

  function showBox(i) {
    boxIdx = (i + PC_BOX_COUNT) % PC_BOX_COUNT;
    pcMemory.boxIdx = boxIdx;
    renaming = false;
    refresh();
  }

  function setMode(next) {
    if (mode === next) return;
    mode = next;
    pcMemory.mode = next;
    subPanel = null;
    filterOpen = false;
    renaming = false;
    handLoc = null;
    resetTool();
    const loc = locate(selected);
    if (!loc || (loc.area === 'bank') !== (mode === 'bank')) selected = null;
    refresh();
  }

  function resetTool() {
    tool = 'move';
    carry = null;
    lift = null;
    picked.clear();
  }

  /** Pressing the active mode again goes back to 포켓몬 정리. */
  function setTool(next) {
    if (mode === 'bank' && next !== 'move') return;
    const to = tool === next ? 'move' : next;
    resetTool();
    tool = to;
    if (to === 'multi') filterOpen = false;
    refresh();
    if (drawer) showDrawer();
  }

  /** No room for a docked drawer: it shares its place with 박스 일람. */
  const isTight = () => panel.clientWidth < 780;

  function toggleSub(name) {
    subPanel = subPanel === name ? null : name;
    if (subPanel === 'boxes' && drawer && isTight()) setDrawer(false);
    paintBar();
    paintSub();
    paintSort();
  }

  /** Pulls the party drawer out or pushes it back. The box is not rebuilt, so a running drag goes on. */
  function setDrawer(open) {
    if (drawer === open) return;
    drawer = open;
    if (open && subPanel === 'boxes' && isTight()) {
      subPanel = null;
      paintSub();
    }
    partyEl.hidden = !open;
    if (open && !menuFastAnim()) {
      partyEl.animate?.([{ transform: 'translateY(28px)', opacity: 0.3 }, { transform: 'none', opacity: 1 }], { duration: 150, easing: 'ease-out' });
    }
    if (!open && handLoc?.area === 'party') handLoc = null;
    paintBar();
    showDrawer();
    placeHand();
  }

  /** Low windows: moves up just enough to have the whole drawer and the whole box on screen together. */
  function showDrawer() {
    if (!drawer) {
      body.scrollTop = 0;
      return;
    }
    const view = body.getBoundingClientRect();
    const hidden = Math.ceil(partyEl.getBoundingClientRect().bottom - view.bottom);
    const room = Math.floor(boxEl.getBoundingClientRect().top - view.top) - 3;
    if (hidden > 0 && room > 0) body.scrollTop += Math.min(hidden, room);
  }

  function toggleSearch() {
    filterOpen = !filterOpen;
    paintBar();
    paintOver();
    if (filterOpen) searchInput.focus({ preventScroll: true });
  }

  // --- painting --------------------------------------------------------------

  function refresh() {
    closeMenu();
    if (selected && !locate(selected)) selected = null;
    if (lift && !locate(lift)) lift = null;
    for (const mon of picked) if (!locate(mon)) picked.delete(mon);
    if (carry && (carry.mon ? !locate(carry.mon) || carry.mon.heldItem !== carry.slug : !(rs.bag?.[carry.slug] > 0))) carry = null;
    if (!selected) {
      const slots = mode === 'bank' ? getBank(saveState).slice(bankPage * 30, bankPage * 30 + 30) : boxes()[boxIdx];
      selected = slots.find(Boolean) || getParty(rs)[0] || null;
    }
    updateFound();
    paintTabs();
    paintLock();
    paintParty();
    paintBar();
    paintNav();
    paintSub();
    paintSort();
    paintGrid();
    paintMulti();
    paintOver();
    paintMarks();
    paintItems();
    paintDetail();
    paintDetailLayer();
  }

  function paintTabs() {
    const isBank = mode === 'bank';
    panel.dataset.pkPcToolMode = tool;
    panel.dataset.pkPcView = mode;
    modesEl.replaceChildren(...PC_TOOLS.map(([id, label]) => {
      const on = (tool === 'items') === (id === 'items');
      return el('button', {
        type: 'button',
        className: `pk-pcx-mode ${on ? 'is-on' : ''}`,
        'aria-pressed': String(on),
        disabled: isBank && id !== 'move',
        title: isBank && id !== 'move' ? '전국 PC에서는 쓸 수 없어요' : null,
        dataset: { pkPc: id },
        text: label,
        onClick: () => {
          if (tool !== id) setTool(id);
        },
      });
    }));
    tabsEl.replaceChildren(...PC_MODES.map(([id, label]) => el('button', {
      type: 'button',
      'aria-pressed': String(mode === id),
      className: `pk-pcx-tab ${mode === id ? 'is-active' : ''}`,
      dataset: { pkPcMode: id },
      onClick: () => setMode(id),
    }, [label, id === 'bank' && !bankUnlocked ? iconLock(12) : null])));
    countEl.replaceChildren(
      el('strong', { text: isBank ? String(getBank(saveState).length) : String(boxTotal()) }),
      el('span', { text: isBank ? '마리' : `\u00a0/ ${PC_BOX_COUNT * PC_BOX_CAPACITY}` }),
    );
    countEl.title = isBank ? '전국 PC 보관 수' : '18박스 보관 수';
  }

  function paintLock() {
    const locked = mode === 'bank' && !bankUnlocked;
    lockEl.hidden = !locked;
    lockEl.replaceChildren(...(locked ? [
      iconLock(18),
      el('div', {}, [
        el('strong', { text: devMode ? '개발자 모드에서는 전국 PC가 잠겨요' : '전국 PC는 아직 잠겨 있어요' }),
        el('span', {
          text: devMode
            ? '원래 세이브를 지키기 위해 개발자 모드에서는 전국 PC를 쓸 수 없어요.'
            : '신오지방 챔피언을 꺾으면 다른 지방에서 데려온 포켓몬을 꺼내 쓸 수 있어요!',
        }),
      ]),
    ] : []));
  }

  /** Shared attributes of a party / box / bank slot. */
  function slotButton(loc, mon, className, children) {
    const held = mon ? heldItemOf(db, mon) : null;
    const draggable = Boolean(mon) && (tool === 'items' ? Boolean(held) : mode !== 'bank' || bankUnlocked);
    return el('button', {
      type: 'button',
      className: `${className} ${mon ? 'is-filled' : 'is-empty'} ${draggable ? 'is-drag' : ''} ${mon && !held ? 'is-bare' : ''}`,
      title: mon ? `${nameOf(mon)}${isEggMon(mon) ? '' : ` ${lvText(mon)}`}` : null,
      'aria-label': mon ? `${nameOf(mon)}${isEggMon(mon) ? '' : ` ${lvText(mon)}`}${held ? `, ${held.nameKo}` : ''}` : '빈 슬롯',
      dataset: {
        pkDropArea: loc.area,
        pkIdx: loc.idx,
        pkBox: loc.boxIdx,
        pkSlot: loc.slotIdx,
        pkDrag: draggable ? '1' : null,
      },
      onClick: (e) => tapSlot(loc, e.currentTarget, e.detail === 0),
    }, children);
  }

  /** Held item of a slot: the small party-menu mark, or the item itself while held items are being sorted. */
  function heldMark(mon) {
    const held = heldItemOf(db, mon);
    if (!held) return null;
    return el('span', { className: 'pk-pcx-helddot', title: held.nameKo }, [tool === 'items' ? fluidSprite(itemImg(held, 30), 'pk-pcx-heldart') : ptHoldMark(held.nameKo)]);
  }

  function tileMarks(mon) {
    const on = MARK_GLYPHS.map((_, i) => i).filter((i) => mon.markings?.[i] === true);
    return on.length ? el('span', { className: 'pk-pcx-markdot' }, on.map(markArt)) : null;
  }

  /** The drawer: six places in 2 × 3, the right column half a step lower. */
  function paintParty() {
    const party = getParty(rs);
    partyEl.hidden = !drawer;
    partyEl.replaceChildren(
      el('div', { className: 'pk-pcx-party-slots' }, Array.from({ length: PARTY_CAPACITY }, (_, idx) => {
        const mon = party[idx] || null;
        const egg = isEggMon(mon);
        return slotButton({ area: 'party', idx }, mon, 'pk-pcx-pslot', [
          el('span', { className: 'pk-pcx-picon', style: { backgroundImage: SEAT_ART } }, mon ? [pcIcon(db, mon), egg ? null : ptShiny(mon), heldMark(mon)] : []),
          mon ? el('span', { className: 'pk-pcx-ptext' }, [
            el('span', { className: 'pk-pcx-pname', text: nameOf(mon) }),
            tool === 'items'
              ? el('span', { className: 'pk-pcx-pitem', text: heldItemOf(db, mon)?.nameKo || '도구 없음' })
              : egg ? null : el('span', { className: 'pk-pcx-plv' }, [lvText(mon), ptGender(mon.gender)]),
            egg || tool === 'items' ? null : ptHpBar(mon, { nums: false }),
          ]) : null,
        ]);
      })),
      el('button', {
        type: 'button',
        className: 'pk-pcx-exit',
        dataset: { pkPc: 'party-close' },
        text: '그만두다',
        onClick: () => setDrawer(false),
      }),
    );
  }

  /** A slanted key of the bottom bar. `end`: 'l' | 'm' | 'r' decides which sides slant. */
  function barKey(id, end, label, onClick, { cls = '', ...props } = {}) {
    return el('button', {
      type: 'button',
      className: `pk-pcx-key is-${end} ${cls}`,
      onClick,
      ...props,
      dataset: { pkPc: id, ...props.dataset },
    }, label);
  }

  function paintBar() {
    const isBank = mode === 'bank';
    const on = !isBank && hasFilter();
    const focused = barEl.contains(document.activeElement) ? document.activeElement.dataset.pkPc : '';
    barEl.replaceChildren(
      barKey('party', 'l', [ptBall(drawer), '지닌 포켓몬', el('span', { className: 'pk-pcx-partyn', text: `(${getParty(rs).length}/${PARTY_CAPACITY})` })], () => setDrawer(!drawer), {
        cls: `is-party ${drawer ? 'is-on' : ''}`,
        'aria-expanded': String(drawer),
        dataset: { pkDropArea: 'partybtn' },
      }),
      el('div', { className: 'pk-pcx-tools' }, [
        barKey('boxes', 'm', '박스 일람', () => toggleSub('boxes'), { cls: subPanel === 'boxes' ? 'is-on' : '', disabled: isBank, 'aria-pressed': String(subPanel === 'boxes') }),
        barKey('multi', 'm', '다중 선택', () => setTool('multi'), { cls: tool === 'multi' ? 'is-on' : '', disabled: isBank, 'aria-pressed': String(tool === 'multi') }),
        barKey('sort', 'm', '정렬', () => toggleSub('sort'), { cls: subPanel === 'sort' ? 'is-on' : '', disabled: isBank, 'aria-expanded': String(subPanel === 'sort'), 'aria-haspopup': 'menu' }),
        barKey('filter', 'm', ['검색', on ? el('b', { text: String(found?.total ?? 0) }) : null], toggleSearch, { cls: filterOpen ? 'is-on' : '', disabled: isBank, 'aria-expanded': String(filterOpen) }),
      ]),
      barKey('close', 'r', '닫기', closePC, { cls: 'is-close' }),
    );
    if (focused) barEl.querySelector(`[data-pk-pc="${focused}"]`)?.focus({ preventScroll: true });
  }

  function paintSort() {
    sortEl.hidden = subPanel !== 'sort' || mode === 'bank';
    if (sortEl.hidden) {
      sortEl.replaceChildren();
      return;
    }
    sortEl.replaceChildren(...PC_SORTS.map(([id, label]) => menuItem(label, () => {
      const res = sortBox(rs, boxIdx, id, db);
      if (!res.ok) {
        refuse(res.reason);
        return;
      }
      subPanel = null;
      pcMemory.sort = id;
      commit(`${boxName(boxIdx)} — ${withJosa(label, '으로', '로')} 정렬했어요.`);
    }, { cls: id === pcMemory.sort ? 'is-on' : '', dataset: { pkPcSort: id } })));
    placeFloat(sortEl, barEl.querySelector('[data-pk-pc="sort"]'), true);
  }

  /** What lies over the mode bar: the lifted Pokémon, the search, or the multi-select tools. */
  function paintOver() {
    holdEl.hidden = !lift;
    searchEl.hidden = Boolean(lift) || !filterOpen || mode === 'bank';
    multiEl.hidden = Boolean(lift) || tool !== 'multi' || !searchEl.hidden;
    // The covered mode bar must not be reachable with the keyboard.
    for (const part of [modesEl, tabsEl]) part.inert = !(holdEl.hidden && searchEl.hidden && multiEl.hidden);
    holdEl.replaceChildren(...(lift ? [
      ptMessage(`${withJosa(nameOf(lift), '을', '를')} 어디로 옮길까요?`, { dataset: { pkPc: 'hold-msg' } }),
      ptButton('그만두다', { dataset: { pkPc: 'hold-cancel' }, onClick: () => setLift(null) }),
    ] : []));
  }

  function navButton(dir) {
    const isBank = mode === 'bank';
    const to = (boxIdx + dir + PC_BOX_COUNT) % PC_BOX_COUNT;
    const hits = !isBank && found ? found.counts[to] : 0;
    return el('button', {
      type: 'button',
      className: 'pk-pcx-nav',
      'aria-label': dir < 0 ? '이전 박스' : '다음 박스',
      title: isBank ? null : `${boxName(to)} (끌어다 놓으면 이 박스로 옮겨요)`,
      dataset: isBank ? {} : { pkDropArea: 'nav', pkBox: to },
      onClick: () => {
        if (!isBank) {
          showBox(to);
          return;
        }
        const pages = Math.max(1, Math.ceil(getBank(saveState).length / 30));
        bankPage = (bankPage + dir + pages) % pages;
        refresh();
      },
    }, [el('span', { className: 'pk-pcx-arrow', 'aria-hidden': 'true' }), hits ? el('span', { className: 'pk-pcx-hit', text: String(hits) }) : null]);
  }

  function nameLabel() {
    if (mode === 'bank') {
      const bank = getBank(saveState);
      const pages = Math.max(1, Math.ceil(bank.length / 30));
      bankPage = Math.min(bankPage, pages - 1);
      return el('span', { className: 'pk-pcx-name' }, ['전국 PC', el('small', { text: ` ${bankPage + 1}/${pages}` })]);
    }
    if (renaming) {
      let done = false;
      const target = boxIdx;
      const save = (keep) => {
        if (done) return;
        done = true;
        renaming = false;
        if (keep && input.value.trim() && input.value.trim() !== boxName(target)) {
          const res = renameBox(rs, target, input.value);
          if (res.ok) onChange?.();
          else refuse(res.reason);
        }
        paintNav();
        if (subPanel === 'boxes') paintSub();
        paintMulti();
      };
      const input = el('input', {
        type: 'text',
        className: 'pk-pcx-rename',
        maxlength: PC_BOX_NAME_MAX,
        'aria-label': '박스 이름',
        dataset: { pkPc: 'rename-input' },
        onBlur: () => save(true),
        onKeyDown: (e) => {
          if (e.isComposing) return;
          if (e.key === 'Enter') save(true);
          else if (e.key === 'Escape') save(false);
          else return;
          e.preventDefault();
          e.stopPropagation();
        },
      });
      input.value = boxName(boxIdx);
      requestAnimationFrame(() => {
        input.focus({ preventScroll: true });
        input.select();
      });
      return input;
    }
    return el('button', {
      type: 'button',
      className: 'pk-pcx-name',
      title: '눌러서 이름 바꾸기',
      'aria-label': `${boxName(boxIdx)} 이름 바꾸기`,
      dataset: { pkPc: 'rename' },
      text: boxName(boxIdx),
      onClick: () => {
        renaming = true;
        paintNav();
      },
    });
  }

  function paintNav() {
    navEl.replaceChildren(
      navButton(-1),
      mode === 'bank'
        ? el('div', { className: 'pk-pcx-title' }, [nameLabel()])
        : el('div', { className: 'pk-pcx-title', dataset: { pkDropArea: 'nav', pkBox: boxIdx } }, [
          nameLabel(),
          el('span', { className: 'pk-pcx-boxn', text: `${usedIn(boxIdx)}/${PC_BOX_CAPACITY}` }),
        ]),
      navButton(1),
    );
  }

  /** Miniature of a box: one dot per Pokémon in its type colour (an egg stays cream). */
  function boxMap(i) {
    const dots = boxes()[i].flatMap((mon, slot) => {
      if (!mon) return [];
      const color = isEggMon(mon) ? '#f8f0c8' : TYPE_COLORS[getSpecies(db, monKey(mon))?.types?.[0]] || '#8a8d82';
      return [`linear-gradient(${color} 0 0) calc(var(--u) * ${(slot % 6) * 5 + 1}) calc(var(--u) * ${Math.floor(slot / 6) * 5 + 1}) / calc(var(--u) * 4) calc(var(--u) * 4) no-repeat`];
    });
    return el('span', { className: 'pk-pcx-boxmap', 'aria-hidden': 'true', style: { background: [...dots, '#94dee7'].join(', ') } });
  }

  function paintSub() {
    subEl.hidden = subPanel !== 'boxes' || mode === 'bank';
    if (subEl.hidden) {
      subEl.replaceChildren();
      return;
    }
    subEl.replaceChildren(el('div', { className: 'pk-pcx-boxtag', text: boxName(boxIdx) }), el('div', { className: 'pk-pcx-boxes', role: 'group', 'aria-label': '박스 일람' }, boxes().map((_, i) => {
      const used = usedIn(i);
      const hits = found?.counts[i] || 0;
      return el('button', {
        type: 'button',
        className: `pk-pcx-boxcell ${i === boxIdx ? 'is-on' : ''} ${used >= PC_BOX_CAPACITY ? 'is-full' : ''} ${found && !hits ? 'is-dim' : ''}`,
        title: boxName(i),
        dataset: { pkDropArea: 'boxcell', pkBox: i },
        onClick: () => showBox(i),
      }, [
        el('span', { className: 'pk-pcx-boxcell-name', text: boxName(i) }),
        boxMap(i),
        el('span', { className: 'pk-pcx-boxcell-n', text: `${used}/${PC_BOX_CAPACITY}` }),
        hits ? el('span', { className: 'pk-pcx-hit', text: String(hits) }) : null,
      ]);
    })));
  }

  function paintGrid() {
    const isBank = mode === 'bank';
    const bank = getBank(saveState);
    gridEl.replaceChildren(...Array.from({ length: PC_BOX_CAPACITY }, (_, i) => {
      const loc = isBank ? { area: 'bank', idx: bankPage * 30 + i } : { area: 'box', boxIdx, slotIdx: i };
      const mon = isBank ? bank[loc.idx] || null : boxes()[boxIdx][i];
      return slotButton(loc, mon, `pk-pcx-slot ${isBank && !bankUnlocked && mon ? 'is-dim' : ''}`, mon ? [
        pcIcon(db, mon),
        isEggMon(mon) ? null : ptShiny(mon),
        tileMarks(mon),
        heldMark(mon),
      ] : []);
    }));
  }

  /** Selection, multi-select and search highlights: classes only, so nothing is rebuilt on a tap. */
  function paintMarks() {
    const hits = found ? new Set(found.matches.map((m) => m.mon)) : null;
    for (const node of backdrop.querySelectorAll('.pk-pcx-slot, .pk-pcx-pslot')) {
      const mon = monAt(locOf(node));
      node.classList.toggle('is-selected', Boolean(mon) && tool !== 'multi' && mon === selected);
      node.classList.toggle('is-lifted', Boolean(mon) && mon === lift);
      node.classList.toggle('is-picked', Boolean(mon) && (picked.has(mon) || carry?.mon === mon));
      if (!node.classList.contains('pk-pcx-slot')) continue;
      node.classList.toggle('is-match', Boolean(hits && mon && hits.has(mon)));
      node.classList.toggle('is-miss', Boolean(hits && mon && !hits.has(mon)));
    }
    paintCarry();
    placeHand();
  }

  function tapSlot(loc, node, byKey = false) {
    const mon = monAt(loc);
    handLoc = loc;
    if (lift) {
      // Put down where it came from, on an empty place, or in exchange for who is there.
      if (mon === lift) setLift(null);
      else if (loc.area !== 'bank') moveMon(locate(lift), loc, node);
      return;
    }
    if (!mon) {
      placeHand();
      return;
    }
    selected = mon;
    if (tool === 'items') {
      if (carry && carry.mon !== mon) {
        placeItem(carry, loc, node);
        return;
      }
      carry = !carry && mon.heldItem ? { slug: mon.heldItem, mon } : null;
      paintItems();
    } else if (tool === 'multi') {
      if (loc.area === 'box') {
        if (picked.has(mon)) picked.delete(mon);
        else picked.add(mon);
        paintMulti();
      }
    } else if (menuShutFor !== mon) {
      menu = { mon, page: 'root' };
    }
    paintMarks();
    paintDetail();
    paintMenu(byKey);
  }

  // --- glove -----------------------------------------------------------------

  function slotNode(loc) {
    if (!loc) return null;
    if (loc.area === 'party') return drawer ? partyEl.querySelector(`[data-pk-idx="${loc.idx}"]`) : null;
    if (loc.area === 'bank') return gridEl.querySelector(`[data-pk-idx="${loc.idx}"]`);
    return mode !== 'bank' && loc.boxIdx === boxIdx ? gridEl.querySelector(`[data-pk-slot="${loc.slotIdx}"]`) : null;
  }

  /** Puts the glove on the hovered slot, else on the selection. It never takes part in the layout. */
  function placeHand() {
    // Turning the page keeps the glove on the same place of the new box.
    if (handLoc?.area === 'box') handLoc = { ...handLoc, boxIdx };
    const node = slotNode(handLoc) || slotNode(locate(lift || selected)) || (lift ? gridEl.firstElementChild : null);
    handEl.hidden = !node;
    if (!node) return;
    const held = lift || (carry && tool === 'items' ? carry : null);
    handEl.dataset.pkHand = held ? 'fist' : 'point';
    const box = wrapEl.getBoundingClientRect();
    const r = node.getBoundingClientRect();
    handEl.style.left = `${Math.round(r.left - box.left + r.width / 2)}px`;
    handEl.style.top = `${Math.round(r.top - box.top + r.height * 0.36)}px`;
  }

  function paintCarry() {
    if (lift) carryEl.replaceChildren(pcIcon(db, lift, 'pk-pcx-carrymon'));
    else if (carry && tool === 'items') carryEl.replaceChildren(fluidSprite(itemImg(getItem(db, carry.slug), 30), 'pk-pcx-carryitem'));
    else carryEl.replaceChildren();
  }

  function setLift(mon) {
    lift = mon;
    menu = null;
    paintMenu();
    paintOver();
    paintMarks();
  }

  const hoverSlot = (ev) => {
    const node = ev.target.closest?.('.pk-pcx-slot, .pk-pcx-pslot');
    if (!node || menu) return;
    handLoc = locOf(node);
    placeHand();
  };
  for (const area of [gridEl, partyEl]) {
    area.addEventListener('pointerover', hoverSlot);
    area.addEventListener('focusin', hoverSlot);
    area.addEventListener('pointerleave', (ev) => {
      if (menu || lift || ev.pointerType === 'touch') return;
      handLoc = null;
      placeHand();
    });
  }
  new ResizeObserver(() => {
    placeHand();
    if (menu) placeFloat(menuEl, slotNode(locate(menu.mon)));
    if (!sortEl.hidden) placeFloat(sortEl, barEl.querySelector('[data-pk-pc="sort"]'), true);
  }).observe(wrapEl);

  // --- menu of a Pokémon ------------------------------------------------------

  function menuItem(label, onClick, { cls = '', ...props } = {}) {
    return el('button', { type: 'button', role: 'menuitem', className: `pk-pcx-menuitem ${cls}`, text: label, onClick, ...props });
  }

  /** Beside `anchor` (or above it), inside the part of the window that is on screen. */
  function placeFloat(node, anchor, above = false) {
    const box = wrapEl.getBoundingClientRect();
    const view = body.getBoundingClientRect();
    if (!box.width) return;
    const a = (anchor || boxEl).getBoundingClientRect();
    const min = { x: Math.max(box.left, view.left) + 3, y: Math.max(box.top, view.top) + 3 };
    const max = { x: Math.min(box.right, view.right) - 3, y: Math.min(box.bottom, view.bottom) - 3 };
    node.style.maxHeight = `${Math.floor(max.y - min.y)}px`;
    const w = node.offsetWidth;
    const h = node.offsetHeight;
    let x = above ? a.left : a.right + 2;
    if (!above && x + w > max.x) x = a.left - w - 2 >= min.x ? a.left - w - 2 : max.x - w;
    const y = above ? a.top - h - 4 : a.top + a.height / 4;
    node.style.left = `${Math.round(Math.max(min.x, Math.min(x, max.x - w)) - box.left)}px`;
    node.style.top = `${Math.round(Math.max(min.y, Math.min(y, max.y - h)) - box.top)}px`;
  }

  function closeMenu() {
    if (!menu) return;
    menu = null;
    paintMenu();
  }

  function setMenuPage(page) {
    menu.page = page;
    paintMenu(true);
  }

  function rootMenu(mon, loc) {
    const egg = isEggMon(mon);
    const full = getParty(rs).length >= PARTY_CAPACITY;
    const item = (id, label, run, props = {}) => menuItem(label, run, {
      ...props,
      // The preview already has the one `detail` button.
      dataset: { pkPcMenu: id, pkPc: id === 'detail' ? null : id },
    });
    const summary = item('detail', '능력치를 본다', () => {
      closeMenu();
      openDetailLayer(mon);
    });
    const cancel = item('cancel', '그만두다', closeMenu);
    if (loc.area === 'bank') {
      return [item('bank-withdraw', bankUnlocked ? '꺼내기' : '챔피언 클리어 후 꺼내기', () => withdrawBank(loc.idx), { disabled: !bankUnlocked }), summary, cancel];
    }
    const toBank = bankUnlocked && !egg ? item('bank-deposit', '전국 PC에 보관', () => depositBank(mon)) : null;
    if (mode === 'bank') return [toBank, summary, cancel];
    return [
      item('lift', '이동한다', () => setLift(mon)),
      summary,
      loc.area === 'box'
        ? item('withdraw', full ? '파티가 가득 참' : '파티로 꺼내기', () => moveMon(loc, { area: 'party', idx: getParty(rs).length }), { disabled: full })
        : item('deposit', '박스로 보내기', () => moveToBox(loc, boxIdx, slotNode(loc))),
      toBank,
      egg ? null : item('give-item', '지닌 물건', () => setMenuPage('item')),
      egg ? null : item('mark', '마킹', () => setMenuPage('mark')),
      egg ? null : item('release', '놓아준다', () => {
        closeMenu();
        askRelease([mon]);
      }),
      cancel,
    ];
  }

  function paintMenu(focus = false) {
    const mon = menu?.mon;
    const loc = locate(mon);
    if (!loc) menu = null;
    menuEl.hidden = !menu;
    if (!menu) {
      menuEl.replaceChildren();
      return;
    }
    const back = () => menuItem('그만두다', () => setMenuPage('root'), { dataset: { pkPcMenu: 'back' } });
    const pages = {
      root: () => rootMenu(mon, loc),
      item: () => [
        el('strong', { className: 'pk-pcx-menuhead', text: heldItemOf(db, mon)?.nameKo || '지닌 물건 없음' }),
        mon.heldItem ? menuItem('가방에 넣는다', () => takeItem(loc), { dataset: { pkPcMenu: 'take' } }) : null,
        giveList(mon, loc),
        back(),
      ],
      mark: () => [markBar(mon, loc), back()],
    };
    menuEl.dataset.pkPage = menu.page;
    menuEl.setAttribute('aria-label', nameOf(mon));
    menuEl.replaceChildren(...pages[menu.page]().filter(Boolean));
    placeFloat(menuEl, slotNode(loc));
    if (focus) menuEl.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
  }

  // ▲▼ walk through an open menu.
  for (const list of [menuEl, sortEl]) {
    list.addEventListener('keydown', (ev) => {
      const step = { ArrowDown: 1, ArrowUp: -1 }[ev.key];
      if (!step) return;
      const items = [...list.querySelectorAll('button:not(:disabled)')];
      items[(items.indexOf(document.activeElement) + step + items.length) % items.length]?.focus();
      ev.preventDefault();
      ev.stopPropagation();
    });
  }
  // A press anywhere else closes what is open; the same slot does not open it again.
  backdrop.addEventListener('pointerdown', (ev) => {
    menuShutFor = null;
    if (menu && !menuEl.contains(ev.target)) {
      menuShutFor = menu.mon;
      closeMenu();
    }
    if (subPanel === 'sort' && !ev.target.closest('.pk-pcx-sortmenu, [data-pk-pc="sort"]')) toggleSub('sort');
  }, true);

  // --- item mode -------------------------------------------------------------

  /** Moves an item: bag → Pokémon, Pokémon → bag (`to.area === 'bag'`), or between two Pokémon (exchanged when both hold one). */
  function placeItem({ slug, mon: from }, to, node) {
    const name = itemName(slug);
    if (to.area === 'bag') {
      const res = from ? takeHeldItem(rs, locate(from), { devMode }) : { ok: false };
      if (!res.ok) return refuse(res.reason, node);
      carry = null;
      commit(`${withJosa(name, '을', '를')} 가방에 넣었어요.`);
      return true;
    }
    const target = monAt(to);
    if (!target || target === from) return false;
    const had = target.heldItem;
    if (!from && had === slug) return refuse(`${withJosa(nameOf(target), '은', '는')} 이미 ${withJosa(name, '을', '를')} 지니고 있어요.`, node);
    const res = from ? swapHeldItems(rs, locate(from), to) : giveHeldItem(rs, to, slug, { devMode });
    if (!res.ok) return refuse(res.reason, node);
    carry = null;
    selected = target;
    if (from) commit(had ? `${nameOf(from)}의 ${withJosa(name, '과', '와')} ${nameOf(target)}의 ${withJosa(itemName(had), '을', '를')} 맞바꿨어요.` : `${withJosa(name, '을', '를')} ${nameOf(target)}에게 옮겼어요.`);
    else commit(`${nameOf(target)}에게 ${withJosa(name, '을', '를')} 지니게 했어요.${had ? ` ${withJosa(itemName(had), '은', '는')} 가방에 넣었어요.` : ''}`);
    return true;
  }

  function paintItems() {
    itemsEl.hidden = tool !== 'items';
    if (itemsEl.hidden) {
      itemsEl.replaceChildren();
      return;
    }
    const old = itemsEl.querySelector('.pk-pcx-bag');
    const keep = [old?.scrollLeft || 0, old?.scrollTop || 0];
    const entries = holdableBagItems(db, rs);
    const list = el('div', { className: 'pk-pcx-bag pk-pt-scroll' }, entries.length
      ? entries.map(({ slug, cnt, item }) => {
        const on = Boolean(carry) && !carry.mon && carry.slug === slug;
        return el('button', {
          type: 'button',
          className: `pk-pcx-bagrow ${on ? 'is-on' : ''}`,
          title: item.effectKo || '',
          'aria-pressed': String(on),
          dataset: { pkPcItem: slug, pkDrag: '1' },
          onClick: () => {
            carry = on ? null : { slug, mon: null };
            paintItems();
            paintMarks();
          },
        }, [itemImg(item, 30), el('span', { className: 'pk-pcx-bagname', text: item.nameKo }), el('span', { className: 'pk-pcx-bagn', text: `×${cnt}` })]);
      })
      : [el('div', { className: 'pk-pcx-bagempty', text: '가방에 지니게 할 도구가 없어요.' })]);
    itemsEl.replaceChildren(
      el('div', { className: 'pk-pcx-items-head' }, [
        el('strong', { text: '가방 도구' }),
        ptMessage(carry ? `${withJosa(itemName(carry.slug), '을', '를')} 어디로 옮길까요?` : '옮길 도구를 선택하세요.', { dataset: { pkPc: 'item-msg' } }),
        ptButton('가방에 넣기', {
          disabled: !carry?.mon,
          dataset: { pkPc: 'item-store' },
          onClick: () => placeItem(carry, { area: 'bag' }, itemsEl),
        }),
      ]),
      list,
    );
    [list.scrollLeft, list.scrollTop] = keep;
  }

  // --- multi select ----------------------------------------------------------

  const multiSelect = el('select', { className: 'pk-input', 'aria-label': '옮길 박스', dataset: { pkPc: 'multi-target' } });

  function paintMulti() {
    if (tool !== 'multi') {
      multiEl.replaceChildren();
      return;
    }
    const keep = multiSelect.value;
    multiSelect.replaceChildren(...boxes().map((_, i) => el('option', { value: String(i), text: `${boxName(i)} (${usedIn(i)}/${PC_BOX_CAPACITY})` })));
    multiSelect.value = keep || String((boxIdx + 1) % PC_BOX_COUNT);
    const here = boxes()[boxIdx].filter(Boolean);
    const allHere = here.length > 0 && here.every((m) => picked.has(m));
    const none = picked.size === 0;
    multiEl.replaceChildren(
      el('strong', { className: 'pk-pcx-multi-n', text: `${picked.size}마리 선택` }),
      ptButton(allHere ? '이 박스 해제' : '이 박스 모두', {
        disabled: !here.length,
        dataset: { pkPc: 'multi-all' },
        onClick: () => {
          for (const m of here) {
            if (allHere) picked.delete(m);
            else picked.add(m);
          }
          paintMulti();
          paintMarks();
        },
      }),
      multiSelect,
      ptButton('옮기기', {
        tone: 'main',
        disabled: none,
        dataset: { pkPc: 'multi-move' },
        onClick: () => movePicked(Number(multiSelect.value)),
      }),
      ptButton('놓아주기', {
        tone: 'warn',
        disabled: none,
        dataset: { pkPc: 'multi-release' },
        onClick: () => askRelease([...picked]),
      }),
    );
  }

  function movePicked(target, node) {
    const sources = [...picked].map(locate).filter((l) => l?.area === 'box')
      .sort((a, b) => a.boxIdx - b.boxIdx || a.slotIdx - b.slotIdx);
    const res = multiMovePC(rs, sources, target);
    if (!res.ok) return refuse(res.reason, node);
    for (const m of res.moves) picked.delete(getMonAt(rs, m.to));
    commit(res.full
      ? `${res.moved}마리를 옮겼어요. ${withJosa(boxName(target), '이', '가')} 가득 차 나머지는 그대로예요.`
      : `${res.moved}마리를 ${withJosa(boxName(target), '으로', '로')} 옮겼어요.`);
    return true;
  }

  // --- moving ----------------------------------------------------------------

  function moveMon(from, to, node) {
    const goes = getMonAt(rs, from);
    const comes = getMonAt(rs, to);
    if (from.area !== to.area && (from.area !== 'party' || comes || getParty(rs).length > 1)
      && (from.area === 'party' ? strandsParty([goes], [comes]) : comes && strandsParty([comes], [goes]))) return refuse(STRAND_REASON, node);
    const res = moveOrSwapSlot(rs, from, to);
    if (!res.ok) return refuse(res.reason, node);
    if (res.action === 'none') return false;
    selected = res.mon;
    lift = null;
    let msg = '';
    if (res.action === 'swap') msg = `${nameOf(res.mon)} ↔ ${nameOf(res.other)}`;
    else if (from.area !== res.to.area) {
      msg = res.to.area === 'party'
        ? `${withJosa(nameOf(res.mon), '을', '를')} 파티로 데려왔어요.`
        : `${withJosa(nameOf(res.mon), '을', '를')} ${boxName(res.to.boxIdx)}에 맡겼어요.`;
    } else if (from.area === 'box' && from.boxIdx !== res.to.boxIdx) {
      msg = `${withJosa(nameOf(res.mon), '을', '를')} ${withJosa(boxName(res.to.boxIdx), '으로', '로')} 옮겼어요.`;
    }
    commit(msg);
    return true;
  }

  /** Arrow / box-list drops land in the first free slot of that box. */
  function moveToBox(from, target, node) {
    if (from.area === 'box' && from.boxIdx === target) return false;
    const slotIdx = boxes()[target].findIndex((m) => !m);
    if (slotIdx < 0) return refuse(`${withJosa(boxName(target), '이', '가')} 가득 찼어요.`, node);
    return moveMon(from, { area: 'box', boxIdx: target, slotIdx }, node);
  }

  /** Move order change from the inspector or the detail layer (saved right away, battle copy synced by onChange). */
  function reorderMonMoves(mon, from, to, node) {
    const loc = locate(mon);
    if (!loc || loc.area === 'bank') return refuse('전국 PC의 포켓몬은 기술 순서를 바꿀 수 없어요.', node);
    const res = reorderMoves(rs, loc, from, to);
    if (!res.ok) return refuse(res.reason, node);
    commit(`${nameOf(mon)}의 기술 순서를 바꿨어요.`);
    return true;
  }

  async function bankAction(run, okText, node) {
    const res = await run?.();
    if (!backdrop.isConnected) return;
    if (!res?.ok) {
      refuse(res?.reason || '지금은 할 수 없어요.', node);
      return;
    }
    notice(okText);
    refresh();
  }

  const withdrawBank = (idx, node) => bankAction(() => onWithdrawBank?.(idx), '전국 PC에서 꺼냈어요!', node);
  function depositBank(mon, node) {
    const loc = locate(mon);
    if (loc?.area === 'party' && getParty(rs).length > 1 && strandsParty([mon])) return refuse(STRAND_REASON, node);
    bankAction(() => onDepositBank?.(loc.area === 'party' ? loc.idx : { source: 'box', boxIdx: loc.boxIdx, slotIdx: loc.slotIdx, mon }), '전국 PC에 보관했어요!', node);
    return true;
  }

  /** Drops on the 지닌 포켓몬 key join the end of the party. */
  function moveToParty(from, node) {
    if (from.area === 'party') return false;
    if (getParty(rs).length >= PARTY_CAPACITY) return refuse('파티가 가득 찼어요. 서랍에서 바꿀 포켓몬 위에 놓아 주세요.', node);
    if (from.area === 'bank') {
      withdrawBank(from.idx, node);
      return true;
    }
    return moveMon(from, { area: 'party', idx: getParty(rs).length }, node);
  }

  // The bag list scrolls along one axis by touch: a swipe along it scrolls, any other move or a short hold picks the item up.
  const HOLD_MS = 250;
  let swipe = null;
  backdrop.addEventListener('pointerdown', (ev) => {
    swipe = ev.pointerType === 'touch' ? { x: ev.clientX, y: ev.clientY, dx: 0, dy: 0, at: ev.timeStamp, held: false } : null;
  }, true);
  backdrop.addEventListener('pointermove', (ev) => {
    if (!swipe) return;
    if (!swipe.dx && !swipe.dy) swipe.held = ev.timeStamp - swipe.at > HOLD_MS;
    swipe.dx = Math.abs(ev.clientX - swipe.x);
    swipe.dy = Math.abs(ev.clientY - swipe.y);
  }, true);
  itemsEl.addEventListener('touchmove', (ev) => {
    if (ev.cancelable && backdrop.classList.contains('is-dnd')) ev.preventDefault();
  }, { passive: false });
  function scrollsBag(row) {
    if (!swipe || swipe.held) return false;
    const list = row.parentElement;
    return getComputedStyle(row).touchAction === 'pan-x'
      ? list.scrollWidth > list.clientWidth && swipe.dy < swipe.dx / 2
      : list.scrollHeight > list.clientHeight && swipe.dx < swipe.dy / 2;
  }
  const fistOf = (id) => el('span', { className: 'pk-pcx-fist', dataset: { pkPcToolMode: id } });
  const dragItem = (slug, mon) => ({
    data: { kind: 'item', slug, mon },
    ghost: [el('span', { className: 'pk-pcx-dragitem' }, [itemImg(getItem(db, slug), 30)]), fistOf('items')],
  });

  let dwell = 0;
  /** The window scrolls under a drag only while some place to drop on is still out of sight. */
  function pcScroller() {
    const view = body.getBoundingClientRect();
    const last = (drawer ? partyEl : barEl.firstElementChild).getBoundingClientRect();
    return boxEl.getBoundingClientRect().top >= view.top && last.bottom <= view.bottom + 1 ? null : body;
  }

  const dnd = attachDrag(backdrop, {
    scroller: () => detail.card() || pcScroller(),
    begin(node) {
      const moveDrag = beginMoveDrag(db, node);
      if (moveDrag !== undefined) return moveDrag;
      if (lift) setLift(null);
      if (node.dataset.pkPcItem) return scrollsBag(node) ? null : dragItem(node.dataset.pkPcItem, null);
      const loc = locOf(node);
      const mon = monAt(loc);
      if (!mon) return null;
      if (tool === 'items') return mon.heldItem ? dragItem(mon.heldItem, mon) : null;
      const group = tool === 'multi' && picked.has(mon) && picked.size > 1;
      return {
        data: { loc, mon, kind: group ? 'group' : 'mon' },
        ghost: [pcIcon(db, mon, 'pk-drag-sprite'), fistOf(tool), group ? el('span', { className: 'pk-drag-n', text: String(picked.size) }) : null],
      };
    },
    accepts(data, area) {
      const kind = area.dataset.pkDropArea;
      if (data.kind === 'move') return acceptsMoveDrop(data, area);
      clearTimeout(dwell);
      if (kind === 'partybtn') {
        if (data.kind === 'group') return false;
        if (!drawer) {
          dwell = setTimeout(() => {
            if (backdrop.classList.contains('is-dnd') && area.matches('.is-drop, .is-nodrop')) setDrawer(true);
          }, DRAWER_DWELL_MS);
        }
        return data.kind === 'item' || (data.loc.area !== 'party' && getParty(rs).length < PARTY_CAPACITY);
      }
      if (data.kind === 'item') {
        if (kind === 'bag') return Boolean(data.mon);
        const target = kind === 'party' || kind === 'box' ? monAt(locOf(area)) : null;
        return Boolean(target) && target !== data.mon && !isEggMon(target);
      }
      if (kind === 'move' || kind === 'bag') return false;
      if (kind === 'nav' || kind === 'boxcell') {
        const target = Number(area.dataset.pkBox);
        return usedIn(target) < PC_BOX_CAPACITY
          && (data.kind === 'group' ? [...picked].some((m) => locate(m)?.boxIdx !== target) : data.loc.boxIdx !== target);
      }
      if (data.kind === 'group') return kind === 'box';
      if (data.loc.area === 'bank' || kind === 'bank') return data.loc.area !== kind;
      return !(data.loc.area === 'party' && kind === 'box' && getParty(rs).length <= 1 && !monAt(locOf(area)));
    },
    drop(data, area, node) {
      const kind = area.dataset.pkDropArea;
      if (data.kind === 'move') {
        if (!acceptsMoveDrop(data, area)) return false;
        return reorderMonMoves(data.mon, data.idx, Number(area.dataset.pkMove), node);
      }
      if (data.kind === 'item') {
        if (data.mon && data.mon.heldItem !== data.slug) return false;
        if (kind === 'bag') return data.mon ? placeItem(data, { area: 'bag' }, node) : false;
        return kind === 'party' || kind === 'box' ? placeItem(data, locOf(area), node) : false;
      }
      if (kind === 'move' || kind === 'bag') return false;
      // The Pokémon is looked up again: something else may have changed the save mid-drag.
      const from = locate(data.mon);
      if (!from) return false;
      if (kind === 'nav' || kind === 'boxcell') {
        const target = Number(area.dataset.pkBox);
        return data.kind === 'group' ? movePicked(target, node) : moveToBox(from, target, node);
      }
      if (kind === 'partybtn' && data.kind !== 'group') return moveToParty(from, node);
      if (data.kind === 'group') {
        if (kind !== 'box') return refuse('여러 마리는 박스로만 옮길 수 있어요.', node);
        return movePicked(Number(area.dataset.pkBox), node);
      }
      const to = locOf(area);
      if (from.area === 'bank' || to.area === 'bank') {
        if (from.area === to.area) return false;
        if (from.area !== 'bank') return depositBank(data.mon, node);
        withdrawBank(from.idx, node);
        return true;
      }
      return moveMon(from, to, node);
    },
  });

  // --- release (two confirmations) --------------------------------------------

  function askRelease(mons) {
    const list = mons.filter((m) => locate(m));
    if (!list.length) return;
    if (list.some((m) => locate(m).area === 'party') && getParty(rs).length <= 1) {
      refuse('파티에 최소 1마리는 남아 있어야 합니다.', partyEl);
      return;
    }
    if (getParty(rs).length > 1 && strandsParty(list)) {
      refuse(STRAND_REASON, partyEl);
      return;
    }
    const who = list.length === 1 ? `${nameOf(list[0])}${isEggMon(list[0]) ? '' : ` ${lvText(list[0])}`}` : `${list.length}마리`;
    const hasItems = list.some((m) => m.heldItem);
    const layer = el('div', { className: 'pk-pcx-confirm', role: 'alertdialog', 'aria-label': '놓아주기 확인' });
    const close = () => {
      layer.remove();
      confirmClose = null;
    };
    confirmClose = close;
    const btn = (id, text, tone, onClick) => ptButton(text, { tone, dataset: { pkPc: id }, onClick });
    const show = (title, text, buttons) => {
      layer.replaceChildren(el('div', { className: 'pk-pcx-confirm-card' }, [
        el('div', { className: 'pk-pcx-confirm-mons' }, list.slice(0, 6).map((m) => pcIcon(db, m, 'pk-pcx-confirm-mon'))),
        el('strong', { text: title }),
        el('span', { text }),
        el('div', { className: 'pk-pcx-confirm-btns' }, buttons),
      ]));
      buttons.find((b) => b.dataset.pkPc === 'release-cancel')?.focus({ preventScroll: true });
    };
    const finalStep = () => show(
      '정말로 놓아줄까요?',
      '한 번 놓아준 포켓몬은 다시 돌아오지 않아요.',
      // Swapped order: a double click on the first step lands on "취소".
      [
        btn('release-confirm', '놓아주기', 'warn', () => {
          let done = 0;
          let reason = '';
          for (const m of list) {
            const loc = locate(m);
            const res = loc ? releasePokemon(rs, loc) : { ok: false };
            if (res.ok) done += 1;
            else reason = res.reason || reason;
          }
          close();
          if (!done) {
            refuse(reason || '놓아줄 수 없어요.');
            return;
          }
          selected = null;
          closeDetailLayer();
          commit(`${withJosa(who, '을', '를')} 놓아주었어요. 바이바이!${hasItems ? ' (지닌 도구는 가방으로)' : ''}`);
        }),
        btn('release-cancel', '취소', '', close),
      ],
    );
    show(`${withJosa(who, '을', '를')} 놓아줄까요?`, hasItems ? '지닌 도구는 가방으로 돌아와요.' : '박스에서 떠나보내요.', [
      btn('release-cancel', '취소', '', close),
      btn('release-next', '계속', '', finalStep),
    ]);
    panel.appendChild(layer);
    layer.querySelector('[data-pk-pc="release-cancel"]').focus({ preventScroll: true });
  }

  // --- "상세 보기" layer: the shared Pokémon detail (same as the party modal) ---

  const detail = createDetailLayer(db, rs, backdrop, {
    devMode,
    locate,
    whereOf,
    onChange: () => {
      onChange?.();
      paintParty();
      paintGrid();
      paintMarks();
      paintDetail();
    },
  });
  const closeDetailLayer = () => detail.close();
  const openDetailLayer = (mon, opts) => detail.open(mon, opts);
  const paintDetailLayer = () => detail.paint();

  // --- inspector -------------------------------------------------------------

  function takeItem(loc) {
    const res = takeHeldItem(rs, loc, { devMode });
    if (res.ok) commit(`${withJosa(itemName(res.itemId), '을', '를')} 가방에 넣었어요.`);
    else refuse(res.reason);
  }

  /** The bag's holdable items for one Pokémon. */
  function giveList(mon, loc) {
    const entries = holdableBagItems(db, rs);
    return el('div', { className: 'pk-pcx-bag pk-pt-scroll' }, entries.length
      ? entries.map(({ slug, cnt, item }) => el('button', {
        type: 'button',
        className: 'pk-pcx-bagrow',
        title: item.effectKo || '',
        dataset: { pkPcGive: slug },
        onClick: () => {
          const res = giveHeldItem(rs, loc, slug, { devMode });
          if (!res.ok) {
            refuse(res.reason);
            return;
          }
          commit(`${nameOf(mon)}에게 ${withJosa(item.nameKo, '을', '를')} 지니게 했어요.`);
        },
      }, [itemImg(item, 30), el('span', { className: 'pk-pcx-bagname', text: item.nameKo }), el('span', { className: 'pk-pcx-bagn', text: `×${cnt}` })]))
      : [el('div', { className: 'pk-pcx-bagempty', text: '가방에 지니게 할 도구가 없어요.' })]);
  }

  /** The six markings; a tap saves right away and the tile follows. */
  function markBar(mon, loc) {
    return el('div', { className: 'pk-pcx-marks', role: 'group', 'aria-label': '마킹' }, MARK_KO.map((ko, i) => el('button', {
      type: 'button',
      className: `pk-pcx-mark ${mon.markings?.[i] === true ? 'is-on' : ''}`,
      disabled: loc.area === 'bank',
      'aria-pressed': String(mon.markings?.[i] === true),
      'aria-label': `${ko} 마킹`,
      dataset: { pkPcMark: i },
      onClick: (e) => {
        const at = locate(mon);
        const res = at ? toggleMonMarking(rs, at, i) : { ok: false };
        if (!res.ok) return;
        e.currentTarget.classList.toggle('is-on', res.markings[i]);
        e.currentTarget.setAttribute('aria-pressed', String(res.markings[i]));
        onChange?.();
        if (menu) paintDetail();
        if (loc.area === 'box' && loc.boxIdx === boxIdx && mode !== 'bank') {
          paintGrid();
          paintMarks();
        }
        if (filter.marking !== '') applyFilter();
      },
    }, [markArt(i)])));
  }

  /** Left side: name plate, checkered stage, facts, the held item's window and 능력치를 본다. */
  function paintDetail() {
    const mon = selected;
    const loc = locate(mon);
    if (!mon || !loc) {
      detailEl.replaceChildren(el('div', { className: 'pk-pcx-card is-none' }, [
        el('div', { className: 'pk-pcx-plate' }),
        el('div', { className: 'pk-pcx-stage' }),
        el('div', { className: 'pk-pcx-slate' }, [el('p', { className: 'pk-pcx-eggline', text: '포켓몬을 선택하면 정보가 표시돼요.' })]),
      ]));
      return;
    }
    const egg = isEggMon(mon);
    const sp = getSpecies(db, monKey(mon));
    const ability = getAbility(db, mon.ability || sp?.abilities?.[0]);
    const held = heldItemOf(db, mon);
    const fact = (label, children) => el('div', { className: 'pk-pcx-fact' }, [el('span', { text: label }), el('strong', {}, children)]);

    detailEl.replaceChildren(el('div', { className: `pk-pcx-card ${egg ? 'is-egg' : ''}`, dataset: { pkPcDetail: loc.area, pkEgg: egg ? '1' : null } }, [
      el('div', { className: 'pk-pcx-plate' }, [
        el('div', { className: 'pk-pcx-nameline' }, [
          ptBall(true),
          el('strong', { className: 'pk-pcx-monname', text: nameOf(mon) }),
          ...(egg ? [] : [ptGender(mon.gender), ptShiny(mon), ptStatus(monHp(mon).cur > 0 ? mon.status : 'fnt')]),
        ]),
        el('div', { className: 'pk-pcx-lvline' }, [
          el('span', { className: 'pk-pcx-ilv', text: egg ? '' : lvText(mon) }),
          el('span', { className: 'pk-pcx-iwhere', text: whereOf(loc) }),
        ]),
      ]),
      el('div', { className: 'pk-pcx-stage' }, [fluidSprite(monSprite(db, mon, 'front', 96), 'pk-pcx-front')]),
      el('div', { className: 'pk-pcx-slate' }, egg ? [
        el('p', { className: 'pk-pcx-eggline', text: eggHatchLine(mon) }),
      ] : [
        el('div', { className: 'pk-pcx-fact is-kind' }, [
          el('span', { className: 'pk-pcx-species', text: sp?.nameKo || nameOf(mon) }),
          el('span', { className: 'pk-pcx-itypes' }, (sp?.types || []).map((t) => ptType(db, t))),
        ]),
        fact('특성', [el('span', { title: ability?.descKo || null, text: ability?.nameKo || '-' })]),
        fact('성격', [formatNature(db, statNature(mon))]),
      ]),
      egg ? null : el('div', { className: 'pk-pcx-markrow' }, [markBar(mon, loc)]),
      egg ? null : el('div', { className: 'pk-pcx-heldwin' }, [
        held ? itemImg(held, 30) : null,
        el('strong', { title: held?.effectKo || null, text: held?.nameKo || '지닌 물건 없음' }),
        held && loc.area !== 'bank' ? el('button', {
          type: 'button',
          className: 'pk-pcx-take',
          dataset: { pkPc: 'take-item' },
          text: '빼기',
          onClick: () => takeItem(loc),
        }) : null,
      ]),
      el('button', {
        type: 'button',
        className: 'pk-pcx-summary',
        dataset: { pkPc: 'detail' },
        text: '능력치를 본다',
        onClick: () => openDetailLayer(mon),
      }),
    ]));
  }

  refresh();

  // Escape steps back one layer at a time (drag → confirmation → detail → menu → lifted Pokémon → open list → search → picked-up item → mode → drawer) before closing.
  backdrop.pkEscape = () => {
    if (dnd.cancel()) return true;
    if (confirmClose) confirmClose();
    else if (detail.isOpen) closeDetailLayer();
    else if (menu?.page === 'root') closeMenu();
    else if (menu) setMenuPage('root');
    else if (lift) setLift(null);
    else if (subPanel) toggleSub(subPanel);
    else if (filterOpen) toggleSearch();
    else if (carry) {
      carry = null;
      refresh();
    } else if (tool !== 'move') setTool('move');
    else if (drawer) setDrawer(false);
    else return false;
    return true;
  };
  return backdrop;
}
