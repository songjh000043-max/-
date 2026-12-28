// 재효의 PC: party, 18 boxes and the cross-region bank.

import {
  PARTY_CAPACITY,
  PC_BOX_CAPACITY,
  PC_BOX_COUNT,
  PC_BOX_NAME_MAX,
  contestHoldKo,
  getMonAt,
  giveHeldItem,
  moveOrSwapSlot,
  multiMovePC,
  partyLeaveKo,
  releasePokemon,
  renameBox,
  reorderMoves,
  searchPC,
  sortAllBoxes,
  sortBox,
  swapHeldItems,
  takeHeldItem,
  takeHeldItems,
  toggleMonMarking,
} from '../engine/state.mjs';
import { settleOrbForm } from '../engine/gifts.mjs';
import { configOf, regionOf, regionShortKo } from '../engine/region.mjs';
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
  monHp,
  monKey,
  monName,
  monSprite,
  shakeNode, isOpen,
} from './menu_kit.mjs';
import { askHeldSwap, createPtModal, monStatus, openPtMenu, ptButton, ptGender, ptHoldMark, ptHpBar, ptSay, ptShiny, ptStatus, ptType } from './pt_kit.mjs';
import { beginMoveDrag, acceptsMoveDrop, createDetailLayer } from './pt_detail.mjs';

// ---------------------------------------------------------------------------
// 6. PC Box + Cross-Region Bank
// ---------------------------------------------------------------------------

const MARKS_ART = `url("${assetUrl('ui/pc/marks.png')}")`;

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

/** A long item name breaks before its last word (벌레회피 / 스프레이), not in the middle of it. */
const breakable = (name) => {
  const [, head, tail] = String(name).match(/^(.{2,}?)(스프레이|플레이트|치료제|갈고리손톱|민트)$/) || [];
  return head ? [head, el('wbr'), tail] : [name];
};

/** Region tabs: `<지방> PC` (this region's 18 boxes) and `전국 PC` (cross-region bank). */
function pcModes(db) {
  return [
    ['region', `${regionShortKo(db)} PC`],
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

/**
 * 재효의 PC, laid out as in Platinum: the chosen Pokémon on the left, the open box on the right, and the party
 * always beside it (under it where there is no room). Every change is applied to `regionState` right here and `onChange()` then saves it.
 * `onDepositBank` / `onWithdrawBank` and the two for several (`onDepositMany(locs)`, `onWithdrawMany(idxs, boxIdx)`) do the save themselves and
 * resolve to `{ ok, reason }`.
 */
export function renderPCBox(
  db,
  regionState,
  saveState,
  { devMode = false, onChange, onDepositBank, onWithdrawBank, onDepositMany, onWithdrawMany, payRename, payItem, onClose } = {},
) {
  const rs = regionState;
  getMonAt(rs, { area: 'box', boxIdx: 0, slotIdx: 0 }); // brings an old save to the 18 × 30 shape
  const bankUnlocked = Boolean(rs?.championCleared) && !devMode;

  const PC_MODES = pcModes(db);
  let mode = pcMemory.mode === 'bank' ? 'bank' : 'region';
  let boxIdx = pcMemory.boxIdx;
  let bankPage = 0;
  let selected = null; // the Pokémon object itself, so a move or sort never loses the selection
  let tool = 'move'; // 'move' | 'items' | 'multi'
  let lift = null; // 이동한다: the Pokémon put down by the next tap
  let menu = null; // { mon, page: 'root' | 'item' | 'mark' | 'swap', win }
  let sortMenu = null; // open 정렬 window
  let sorted = null; // the last sort of this window, { before, after }: undone while nothing has moved since
  let carry = null; // 지닌 물건 정리: the item picked up by a tap, { slug, mon } (mon: null = from the bag)
  const picked = new Set(); // Pokémon objects, may span several boxes
  let subPanel = null; // 'boxes'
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
  const lockEl = el('div', { className: 'pk-pcx-lock pk-pt-win' });
  const boxEl = el('div', { className: 'pk-pcx-box' }, [gridEl, lockEl]);
  const partyEl = el('div', { className: 'pk-pcx-party', role: 'group', 'aria-label': '지닌 포켓몬' });
  const barEl = el('div', { className: 'pk-pcx-bar' });
  const subEl = el('div', { className: 'pk-pcx-subwrap pk-pt-win' });
  const itemsEl = el('div', { className: 'pk-pcx-items', role: 'group', 'aria-label': '가방 도구', dataset: { pkDropArea: 'bag' } });
  const detailEl = el('div', { className: 'pk-pcx-cardslot pk-pt-scroll' });
  const wrapEl = el('div', { className: 'pk-pcx' }, [detailEl, itemsEl, topEl, navEl, boxEl, partyEl, barEl, subEl]);

  const { backdrop, panel, body, close: closePC } = createPtModal({
    cls: 'pk-pcx-modal',
    name: 'pc-box',
    title: '재효의 PC',
    size: 'pk-modal-lg',
    onClose,
    bodyChildren: [wrapEl],
  });
  body.classList.add('pk-pt-slate');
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

  const foundBtn = ptButton('', {
    cls: 'pk-pcx-found',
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
    placeholder: '이름이나 도감 번호',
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
  const filterToggle = (key, label) => ptButton(label, {
    cls: 'pk-pcx-chip',
    'aria-pressed': 'false',
    dataset: { pkPcFilter: key },
    onClick: (e) => {
      filter[key] = !filter[key];
      e.currentTarget.setAttribute('aria-pressed', String(filter[key]));
      applyFilter();
    },
  });
  const typeSelect = filterSelect('type', '타입', Object.keys(TYPE_COLORS).map((t) => [t, getTypeKo(db, t)]));
  const markSelect = filterSelect('marking', '마킹', MARK_GLYPHS.map((g, i) => [String(i), `${g} ${MARK_KO[i]}`]));
  const toggles = [filterToggle('shinyOnly', '이로치'), filterToggle('heldOnly', '도구 지닌')];
  searchEl.append(
    el('div', { className: 'pk-pcx-searchline' }, [searchInput, foundBtn]),
    el('div', { className: 'pk-pcx-filters' }, [typeSelect, markSelect, ...toggles, ptButton('초기화', {
      cls: 'pk-pcx-chip',
      dataset: { pkPcFilter: 'reset' },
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
      foundBtn.title = found.total ? '찾은 포켓몬이 있는 다음 박스로 가요' : '조건에 맞는 포켓몬이 없어요';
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
    resetTool();
    multiSelect.replaceChildren(); // the other list has other targets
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
    if (mode === 'bank' && next !== 'move' && !(next === 'multi' && bankUnlocked)) return;
    const to = tool === next ? 'move' : next;
    resetTool();
    tool = to;
    if (to === 'multi') filterOpen = false;
    refresh();
    if (tool === 'items') reveal(partyEl);
    else body.scrollTop = 0;
  }

  function toggleSub(name) {
    subPanel = subPanel === name ? null : name;
    paintBar();
    paintSub();
    if (subPanel) reveal(subEl);
    else body.scrollTop = 0;
  }

  /** Low windows: moves up just enough to have the whole box and all of `node` on screen together. */
  function reveal(node) {
    const view = body.getBoundingClientRect();
    const hidden = Math.ceil(node.getBoundingClientRect().bottom - view.bottom);
    const room = Math.floor(boxEl.getBoundingClientRect().top - view.top) - 3;
    if (hidden > 0 && room > 0) body.scrollTop += Math.min(hidden, room);
  }

  function toggleSearch() {
    filterOpen = !filterOpen;
    paintBar();
    paintOver();
    if (filterOpen) body.scrollTop = 0;
    if (filterOpen) searchInput.focus({ preventScroll: true });
  }

  // --- painting --------------------------------------------------------------

  function refresh() {
    closeMenu();
    sortMenu?.close();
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
      return ptButton(label, {
        cls: 'pk-pcx-mode',
        'aria-pressed': String(on),
        disabled: isBank && id !== 'move',
        title: isBank && id !== 'move' ? '전국 PC에서는 쓸 수 없어요' : null,
        dataset: { pkPc: id },
        onClick: () => {
          if (tool !== id) setTool(id);
        },
      });
    }));
    tabsEl.replaceChildren(...PC_MODES.map(([id, label]) => ptButton('', {
      'aria-pressed': String(mode === id),
      cls: 'pk-pcx-tab',
      dataset: { pkPcMode: id },
      onClick: () => setMode(id),
    }, [label, id === 'bank' && !bankUnlocked ? iconLock(12) : null])));
    countEl.replaceChildren(
      el('strong', { text: isBank ? String(getBank(saveState).length) : String(boxTotal()) }),
      el('span', { text: isBank ? '마리' : `\u00a0/ ${PC_BOX_COUNT * PC_BOX_CAPACITY}` }),
    );
    countEl.title = isBank ? '전국 PC에 있는 포켓몬 수' : '박스에 있는 포켓몬 수';
  }

  function paintLock() {
    const locked = mode === 'bank' && !bankUnlocked;
    const bare = mode === 'bank' && bankUnlocked && !getBank(saveState).length;
    lockEl.hidden = !locked && !bare;
    lockEl.replaceChildren(...(bare ? [
      el('div', {}, [
        el('strong', { text: '전국 PC가 비어 있어요' }),
        el('span', { text: '포켓몬을 누르고 「전국 PC에 맡긴다」를 고르면 여기로 와요. 다른 지방에서도 꺼낼 수 있어요.' }),
      ]),
    ] : locked ? [
      iconLock(18),
      el('div', {}, [
        el('strong', { text: devMode ? '개발자 모드에서는 전국 PC가 잠겨요' : '전국 PC는 아직 잠겨 있어요' }),
        el('span', {
          text: devMode
            ? '원래 저장을 지키려고 막아 두었어요.'
            : configOf(db).bankLockKo || `${regionOf(db).nameKo} 챔피언이 되면 다른 지방의 포켓몬을 꺼낼 수 있어요.`,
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
      'aria-label': mon ? `${nameOf(mon)}${isEggMon(mon) ? '' : ` ${lvText(mon)}`}${held ? `, ${held.nameKo}` : ''}` : '빈 칸',
      dataset: {
        pkDropArea: loc.area,
        pkIdx: loc.idx,
        pkBox: loc.boxIdx,
        pkSlot: loc.slotIdx,
        pkDrag: draggable ? '1' : null,
      },
      onClick: (e) => tapSlot(loc, e.currentTarget),
    }, children);
  }

  /** Held item of a slot: small, or larger while held items are being sorted. */
  function heldMark(mon) {
    const held = heldItemOf(db, mon);
    if (!held) return null;
    return el('span', { className: 'pk-pcx-helddot', title: held.nameKo }, [tool === 'items' ? fluidSprite(itemImg(held, 30), 'pk-pcx-heldart') : ptHoldMark(held)]);
  }

  function tileMarks(mon) {
    const on = MARK_GLYPHS.map((_, i) => i).filter((i) => mon.markings?.[i] === true);
    return on.length ? el('span', { className: 'pk-pcx-markdot' }, on.map(markArt)) : null;
  }

  /** The party: six places, two columns beside the box or three under it. */
  function paintParty() {
    const party = getParty(rs);
    partyEl.replaceChildren(
      el('div', { className: 'pk-pcx-party-head' }, [el('strong', { text: '지닌 포켓몬' }), el('span', { text: `${party.length} / ${PARTY_CAPACITY}` })]),
      el('div', { className: 'pk-pcx-party-slots' }, Array.from({ length: PARTY_CAPACITY }, (_, idx) => {
        const mon = party[idx] || null;
        const egg = isEggMon(mon);
        return slotButton({ area: 'party', idx }, mon, 'pk-pcx-pslot', [
          el('span', { className: 'pk-pcx-picon' }, mon ? [pcIcon(db, mon), egg ? null : ptShiny(mon), heldMark(mon)] : []),
          mon ? el('span', { className: 'pk-pcx-ptext' }, [
            el('span', { className: `pk-pcx-pname ${nameOf(mon).length > 4 ? 'is-long' : ''}`, text: nameOf(mon) }),
            tool === 'items'
              ? el('span', { className: `pk-pcx-pitem ${heldItemOf(db, mon)?.nameKo.length > 5 ? 'is-long' : ''}`, text: heldItemOf(db, mon)?.nameKo || '도구 없음' })
              : egg ? null : el('span', { className: 'pk-pcx-plv' }, [lvText(mon), ptGender(mon)]),
            egg || tool === 'items' ? null : ptHpBar(mon, { nums: false }),
          ]) : null,
        ]);
      })),
    );
  }

  function paintBar() {
    const isBank = mode === 'bank';
    const on = !isBank && hasFilter();
    const focused = barEl.contains(document.activeElement) ? document.activeElement.dataset.pkPc : '';
    const key = (id, label, onClick, props = {}) => ptButton(label, { ...props, cls: 'pk-pcx-key', dataset: { pkPc: id, ...props.dataset }, onClick });
    barEl.replaceChildren(
      el('div', { className: 'pk-pcx-tools' }, [
        key('boxes', '박스 목록', () => toggleSub('boxes'), { disabled: isBank, 'aria-pressed': String(subPanel === 'boxes') }),
        key('multi', '다중 선택', () => setTool('multi'), { disabled: isBank && tool !== 'multi' && !(bankUnlocked && getBank(saveState).length), 'aria-pressed': String(tool === 'multi') }),
        key('sort', '정렬', openSort, { disabled: isBank, 'aria-expanded': 'false', 'aria-haspopup': 'true' }),
        key('filter', on ? `검색 ${found?.total ?? 0}` : '검색', toggleSearch, { disabled: isBank, 'aria-pressed': String(filterOpen) }),
      ]),
      key('close', '닫기', closePC),
    );
    if (focused) barEl.querySelector(`[data-pk-pc="${focused}"]`)?.focus({ preventScroll: true });
  }

  const layOut = () => boxes().map((box) => [...box]);
  const canUnsort = () => Boolean(sorted) && boxes().every((box, b) => box.every((mon, i) => mon === sorted.after[b][i]));

  /** `all`: every box as one, packed from the first box on. */
  function sortBy(id, label, all) {
    const before = layOut();
    const res = all ? sortAllBoxes(rs, id, db) : sortBox(rs, boxIdx, id, db);
    if (!res.ok) {
      refuse(res.reason);
      return;
    }
    sorted = { before, after: layOut() };
    pcMemory.sort = id;
    commit(`${withJosa(all ? '모든 박스' : boxName(boxIdx), '을', '를')} ${withJosa(label, '으로', '로')} 정렬했어요.${all ? ' 정렬에서 되돌릴 수 있어요.' : ''}`);
  }

  function unsort() {
    if (!canUnsort()) return;
    sorted.before.forEach((box, b) => { boxes()[b] = box; });
    sorted = null;
    commit('정렬하기 전으로 되돌렸어요.');
  }

  const openSort = (ev) => sortWindow(ev.currentTarget, false);

  function sortWindow(anchor, all) {
    anchor.setAttribute('aria-expanded', 'true');
    sortMenu = openPtMenu({
      host: panel,
      anchor,
      above: true,
      label: all ? '모든 박스 정렬' : '정렬',
      say: all ? '모든 박스를 앞에서부터 채워요.' : '',
      at: Math.max(0, PC_SORTS.findIndex(([id]) => id === pcMemory.sort)),
      onClose: () => {
        sortMenu = null;
        anchor.setAttribute('aria-expanded', 'false');
      },
      rows: [
        ...PC_SORTS.map(([id, label]) => [label, {
          dataset: { pkPcSort: id },
          onClick: () => sortBy(id, label, all),
        }]),
        all ? null : ['모든 박스 정렬…', { dataset: { pkPcSort: 'all' }, onClick: () => sortWindow(anchor, true) }],
        !all && canUnsort() ? ['정렬 되돌리기', { dataset: { pkPcSort: 'undo' }, onClick: unsort }] : null,
        ['그만두다', { dataset: { pkPcSort: 'cancel' } }],
      ],
    });
  }

  /** What lies over the mode bar: the lifted Pokémon, the search, or the multi-select tools. */
  function paintOver() {
    holdEl.hidden = !lift;
    searchEl.hidden = Boolean(lift) || !filterOpen || mode === 'bank';
    multiEl.hidden = Boolean(lift) || tool !== 'multi' || !searchEl.hidden;
    // The covered mode bar must not be reachable with the keyboard.
    for (const part of [modesEl, tabsEl]) part.inert = !(holdEl.hidden && searchEl.hidden && multiEl.hidden);
    holdEl.replaceChildren(...(lift ? [
      pcIcon(db, lift, 'pk-pcx-holdicon'),
      ptSay(`${withJosa(nameOf(lift), '을', '를')} 어디로 옮길까요?`, { dataset: { pkPc: 'hold-msg' } }),
      ptButton('그만두다', { dataset: { pkPc: 'hold-cancel' }, onClick: () => setLift(null) }),
    ] : []));
  }

  function navButton(dir) {
    const isBank = mode === 'bank';
    const to = (boxIdx + dir + PC_BOX_COUNT) % PC_BOX_COUNT;
    const hits = !isBank && found ? found.counts[to] : 0;
    return ptButton('', {
      cls: 'pk-pcx-nav',
      'aria-label': dir < 0 ? '이전 박스' : '다음 박스',
      disabled: isBank && getBank(saveState).length <= 30,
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
        ? el('div', { className: 'pk-pcx-title pk-pt-win' }, [nameLabel()])
        : el('div', { className: 'pk-pcx-title pk-pt-win', dataset: { pkDropArea: 'nav', pkBox: boxIdx } }, [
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
    subEl.replaceChildren(el('div', { className: 'pk-pcx-boxtag', text: boxName(boxIdx) }), el('div', { className: 'pk-pcx-boxes', role: 'group', 'aria-label': '박스 목록' }, boxes().map((_, i) => {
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
  }

  function tapSlot(loc, node) {
    const mon = monAt(loc);
    if (lift) {
      // Put down where it came from, on an empty place, or in exchange for who is there.
      if (mon === lift) setLift(null);
      else if (loc.area !== 'bank') moveMon(locate(lift), loc, node);
      return;
    }
    if (!mon) return;
    selected = mon;
    if (tool === 'items') {
      if (carry && carry.mon !== mon) {
        placeItem(carry, loc, node);
        return;
      }
      carry = !carry && mon.heldItem ? { slug: mon.heldItem, mon } : null;
      paintItems();
    } else if (tool === 'multi') {
      if (loc.area !== 'party') {
        if (picked.has(mon)) picked.delete(mon);
        else picked.add(mon);
        paintMulti();
      }
    }
    paintMarks();
    paintDetail();
    if (tool === 'move') openMenu(mon);
  }

  function slotNode(loc) {
    if (!loc) return null;
    if (loc.area === 'party') return partyEl.querySelector(`[data-pk-idx="${loc.idx}"]`);
    if (loc.area === 'bank') return gridEl.querySelector(`[data-pk-idx="${loc.idx}"]`);
    return mode !== 'bank' && loc.boxIdx === boxIdx ? gridEl.querySelector(`[data-pk-slot="${loc.slotIdx}"]`) : null;
  }

  function setLift(mon) {
    lift = mon;
    closeMenu();
    paintOver();
    paintMarks();
  }

  new ResizeObserver(() => {
    menu?.win.place();
    sortMenu?.place();
  }).observe(wrapEl);

  // --- menu of a Pokémon ------------------------------------------------------

  function closeMenu() {
    const win = menu?.win;
    menu = null;
    win?.close();
  }

  /** The command window beside the Pokémon; 지닌 물건 and 마킹 are pages of it. */
  function openMenu(mon, page = 'root', { at = 0 } = {}) {
    closeMenu();
    const loc = locate(mon);
    const anchor = slotNode(loc);
    if (!anchor) return;
    const options = { root: rootPage, item: itemPage, mark: markPage }[page](mon, loc);
    menu = { mon, page };
    menu.win = openPtMenu({ host: panel, anchor, at, label: `${nameOf(mon)} 메뉴`, onClose: dropMenu(menu), ...options });
  }
  const dropMenu = (mine) => () => { if (menu === mine) menu = null; };
  const backRow = (mon) => ['그만두다', { dataset: { pkPcMenu: 'back' }, onClick: () => openMenu(mon) }];

  function rootPage(mon, loc) {
    const egg = isEggMon(mon);
    const full = getParty(rs).length >= PARTY_CAPACITY; // nobody can join it: the row is left out
    // The preview already has the one `detail` button.
    const row = (id, label, onClick, props = {}) => [label, { ...props, onClick, dataset: { pkPcMenu: id, pkPc: id === 'detail' ? null : id } }];
    const summary = row('detail', '능력치를 본다', () => openDetailLayer(mon));
    const cancel = row('cancel', '그만두다');
    const toBank = bankUnlocked && !egg && row('bank-deposit', '전국 PC에 맡긴다', () => depositBank(mon));
    if (loc.area === 'bank') return { rows: [row('bank-withdraw', bankUnlocked ? '데려온다' : '챔피언이 되면 데려올 수 있어요', () => withdrawBank(loc.idx), { disabled: !bankUnlocked }), summary, cancel] };
    if (mode === 'bank') return { rows: [toBank, summary, cancel] };
    return {
      rows: [
        row('lift', '이동한다', () => setLift(mon)),
        summary,
        loc.area === 'box'
          ? !full && row('withdraw', '파티로 데려온다', () => moveMon(loc, { area: 'party', idx: getParty(rs).length }))
          : row('deposit', '박스에 맡긴다', () => storeMon(loc, slotNode(loc))),
        toBank,
        !egg && row('give-item', '지닌 물건', () => openMenu(mon, 'item')),
        !egg && payRename && row('nickname', '별명 바꾸기', () => openDetailLayer(mon, { rename: true })),
        !egg && row('mark', '마킹', () => openMenu(mon, 'mark')),
        !egg && row('release', '놓아준다', () => askRelease([mon])),
        cancel,
      ],
    };
  }

  /** 가방에 넣는다, then everything in the bag that can be held. */
  function itemPage(mon, loc) {
    const held = heldItemOf(db, mon);
    const entries = holdableBagItems(db, rs);
    return {
      cls: 'is-long',
      say: `${held ? `${withJosa(held.nameKo, '을', '를')} 지니고 있어요.` : '지닌 물건이 없어요.'} ${entries.length ? '무엇을 건네줄까요?' : '가방에도 건네줄 도구가 없어요.'}`,
      rows: [
        held && ['가방에 넣는다', { dataset: { pkPcMenu: 'take' }, onClick: () => takeItem(loc) }],
        ...entries.map(({ slug, cnt, item }) => [item.nameKo, { title: item.effectKo || '', dataset: { pkPcGive: slug }, onClick: () => giveItem(mon, slug) }, { icon: itemImg(item, 30, { lazy: true }), tail: `×${cnt}` }]),
        backRow(mon),
      ],
    };
  }

  function giveItem(mon, slug) {
    const loc = locate(mon);
    const held = heldItemOf(db, mon);
    const give = () => placeItem({ slug, mon: null }, loc, slotNode(loc));
    if (!held || held.slug === slug) {
      give();
      return;
    }
    menu = { mon, page: 'swap' };
    menu.win = askHeldSwap({ host: panel, anchor: slotNode(loc), who: nameOf(mon), held: held.nameKo, item: itemName(slug), onYes: give, onClose: dropMenu(menu) });
  }

  const markPage = (mon) => ({
    say: '어떤 마킹을 붙일까요?',
    rows: [
      ...MARK_KO.map((ko, i) => [ko, {
        keep: true,
        className: mon.markings?.[i] === true ? 'is-on' : '',
        'aria-pressed': String(mon.markings?.[i] === true),
        dataset: { pkPcMark: i },
        onClick: () => toggleMark(mon, i),
      }, { icon: markArt(i) }]),
      backRow(mon),
    ],
  });

  // --- item mode -------------------------------------------------------------

  /** Giratina turns with its orb: ` 기라티나가 … 모습을 바꿨다!`, '' for the others. */
  function turn(mon) {
    const line = settleOrbForm(db, rs, mon);
    return line && ` ${line}`;
  }

  /** Moves an item: bag → Pokémon, Pokémon → bag (`to.area === 'bag'`), or between two Pokémon (exchanged when both hold one). */
  function placeItem({ slug, mon: from }, to, node) {
    const name = itemName(slug);
    if (to.area === 'bag') {
      const res = from ? takeHeldItem(rs, locate(from), { devMode }) : { ok: false };
      if (!res.ok) return refuse(res.reason, node);
      carry = null;
      commit(`${withJosa(name, '을', '를')} 가방에 넣었어요.${turn(from)}`);
      return true;
    }
    const target = monAt(to);
    if (!target || target === from) return false;
    const had = target.heldItem;
    if (!from && had === slug) return refuse(`${withJosa(nameOf(target), '은', '는')} 이미 ${withJosa(name, '을', '를')} 지니고 있어요.`, node);
    const res = from ? swapHeldItems(rs, locate(from), to) : giveHeldItem(rs, to, slug, { devMode, item: getItem(db, slug) });
    if (!res.ok) return refuse(res.reason, node);
    carry = null;
    selected = target;
    const turned = (from ? turn(from) : '') + turn(target);
    if (from) commit((had ? `${nameOf(from)}의 ${withJosa(name, '과', '와')} ${nameOf(target)}의 ${withJosa(itemName(had), '을', '를')} 맞바꿨어요.` : `${withJosa(name, '을', '를')} ${nameOf(target)}에게 옮겼어요.`) + turned);
    else commit(`${nameOf(target)}에게 ${withJosa(name, '을', '를')} 건네줬어요.${had ? ` ${withJosa(itemName(had), '은', '는')} 가방에 넣었어요.` : ''}${turned}`);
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
        }, [itemImg(item, 30, { lazy: true }), el('span', { className: 'pk-pcx-bagname' }, breakable(item.nameKo)), el('span', { className: 'pk-pcx-bagn', text: `×${cnt}` })]);
      })
      : [el('div', { className: 'pk-pcx-bagempty', text: '가방에 건네줄 도구가 없어요.' })]);
    itemsEl.replaceChildren(
      el('div', { className: 'pk-pcx-items-head' }, [
        el('strong', { text: '가방' }),
        ptSay(carry ? `${withJosa(itemName(carry.slug), '을', '를')} 어디로 옮길까요?` : '옮길 도구를 골라 주세요.', { dataset: { pkPc: 'item-msg' } }),
        ptButton('가방에 넣는다', {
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
    const isBank = mode === 'bank';
    const keep = multiSelect.value;
    multiSelect.replaceChildren(
      ...boxes().map((_, i) => el('option', { value: String(i), text: `${boxName(i)} (${usedIn(i)}/${PC_BOX_CAPACITY})` })),
      ...(bankUnlocked && !isBank ? [el('option', { value: 'bank', text: `전국 PC (${getBank(saveState).length}마리)` })] : []),
    );
    // Out of the bank: the first box with room.
    multiSelect.value = keep || String(isBank ? Math.max(0, boxes().findIndex((_, i) => usedIn(i) < PC_BOX_CAPACITY)) : (boxIdx + 1) % PC_BOX_COUNT);
    const here = isBank ? getBank(saveState).slice(bankPage * 30, bankPage * 30 + 30) : boxes()[boxIdx].filter(Boolean);
    const allHere = here.length > 0 && here.every((m) => picked.has(m));
    const none = picked.size === 0;
    const used = multiEl.contains(document.activeElement) ? document.activeElement.dataset.pkPc : null;
    multiEl.replaceChildren(
      el('strong', { className: 'pk-pcx-multi-n', text: none ? '포켓몬을 골라 주세요' : `${picked.size}마리 골랐어요` }),
      ptButton(allHere ? '모두 빼기' : '모두 고르기', {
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
        onClick: () => {
          if (isBank) withdrawPicked(Number(multiSelect.value));
          else if (multiSelect.value === 'bank') depositPicked();
          else movePicked(Number(multiSelect.value));
        },
      }),
      ...(isBank ? [] : [ptButton('도구 회수', {
        disabled: ![...picked].some((m) => m.heldItem),
        dataset: { pkPc: 'multi-take' },
        onClick: takePicked,
      }), ptButton('놓아주기', {
        tone: 'warn',
        disabled: none,
        dataset: { pkPc: 'multi-release' },
        onClick: () => askRelease([...picked]),
      })]),
    );
    // The button just pressed is a new one now, and may have nothing left to do. (Focus on the list of boxes could open it on a phone.)
    if (used && used !== 'multi-target') (multiEl.querySelector(`[data-pk-pc="${used}"]:enabled`) || multiEl.querySelector('button:enabled'))?.focus({ preventScroll: true });
  }

  /** What the chosen ones hold goes into the bag; they stay chosen, to be moved next. */
  function takePicked() {
    const res = takeHeldItems(rs, [...picked].map(locate).filter((l) => l?.area === 'box'), { devMode });
    if (!res.ok) return refuse(res.reason);
    commit(`도구 ${res.taken.length}개를 가방에 넣었어요.${res.taken.map(({ mon }) => turn(mon)).join('')}`);
    return true;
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
    const held = from.area !== to.area && contestHoldKo(rs, from.area === 'party' ? goes : comes);
    if (held) return refuse(held, node);
    if (from.area !== to.area && (from.area !== 'party' || comes || getParty(rs).length > 1)
      && (from.area === 'party' ? strandsParty([goes], [comes]) : comes && strandsParty([comes], [goes]))) return refuse(STRAND_REASON, node);
    const res = moveOrSwapSlot(rs, from, to);
    if (!res.ok) return refuse(res.reason, node);
    if (res.action === 'none') return false;
    selected = res.mon;
    lift = null;
    let msg = '';
    if (res.action === 'swap') msg = `${withJosa(nameOf(res.mon), '과', '와')} ${nameOf(res.other)}의 자리를 바꿨어요.`;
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

  /** `박스에 맡긴다`: into the open box, or the next one with room when it is full. A drop names its box itself (`moveToBox`). */
  function storeMon(from, node) {
    const target = boxes().map((_, i) => (boxIdx + i) % PC_BOX_COUNT).find((i) => usedIn(i) < PC_BOX_CAPACITY);
    if (target == null) return refuse('박스가 모두 가득 찼어요.', node);
    const name = nameOf(getMonAt(rs, from));
    if (!moveToBox(from, target, node)) return false;
    if (target !== boxIdx) notice(`${withJosa(boxName(boxIdx), '이', '가')} 가득 차 ${withJosa(name, '을', '를')} ${boxName(target)}에 맡겼어요.`);
    return true;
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

  let banking = false;

  /** Done with these: they are not chosen any more. */
  const unpick = (mons) => {
    for (const mon of mons) picked.delete(mon);
    if (mons.includes(selected)) selected = null;
  };

  /** The chosen ones into the bank. An egg stays, as it does one at a time. */
  function depositPicked() {
    const mons = [...picked].filter((m) => !isEggMon(m));
    if (!mons.length) return refuse('알은 전국 PC에 맡길 수 없어요.');
    const locs = mons.map(locate).filter((l) => l?.area === 'box').sort((a, b) => a.boxIdx - b.boxIdx || a.slotIdx - b.slotIdx);
    const eggs = picked.size - mons.length;
    bankAction(() => onDepositMany?.(locs), (res) => {
      unpick(res.mons);
      return `${res.mons.length}마리를 전국 PC에 맡겼어요.${res.left ? ` ${res.reason}` : ''}${eggs ? ' 알은 맡길 수 없어 그대로예요.' : ''}`;
    });
    return true;
  }

  function withdrawPicked(target) {
    const bank = getBank(saveState);
    bankAction(() => onWithdrawMany?.([...picked].map((m) => bank.indexOf(m)), target), (res) => {
      unpick(res.mons);
      return res.left
        ? `${res.mons.length}마리를 데려왔어요. ${withJosa(boxName(target), '이', '가')} 가득 차 나머지는 그대로예요.`
        : `${res.mons.length}마리를 ${withJosa(boxName(target), '으로', '로')} 데려왔어요.`;
    });
  }

  /** One at a time: until the save is written and the bank drawn again, its places still have the old numbers, and a second press would take the Pokémon next to it. */
  async function bankAction(run, okText, node) {
    if (banking) return;
    banking = true;
    try {
      const res = await run?.();
      if (!isOpen(backdrop)) return;
      if (!res?.ok) {
        refuse(res?.reason || '지금은 할 수 없어요.', node);
        return;
      }
      notice(typeof okText === 'function' ? okText(res) : okText);
      refresh();
    } finally {
      banking = false;
    }
  }

  const withdrawBank = (idx, node) => bankAction(() => onWithdrawBank?.(idx), '전국 PC에서 데려왔어요!', node);
  function depositBank(mon, node) {
    const loc = locate(mon);
    const held = contestHoldKo(rs, mon);
    if (held) return refuse(held, node);
    if (loc?.area === 'party' && getParty(rs).length > 1 && strandsParty([mon])) return refuse(STRAND_REASON, node);
    bankAction(() => onDepositBank?.(loc.area === 'party' ? loc.idx : { source: 'box', boxIdx: loc.boxIdx, slotIdx: loc.slotIdx, mon }), '전국 PC에 맡겼어요!', node);
    return true;
  }

  /** Drops on the 지닌 포켓몬 key join the end of the party. */
  function moveToParty(from, node) {
    if (from.area === 'party') return false;
    if (getParty(rs).length >= PARTY_CAPACITY) return refuse('파티가 가득 찼어요. 바꿀 포켓몬 위에 놓아 주세요.', node);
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
  const dragItem = (slug, mon) => ({
    data: { kind: 'item', slug, mon },
    ghost: [el('span', { className: 'pk-pcx-dragitem' }, [itemImg(getItem(db, slug), 30)])],
  });

  /** The window scrolls under a drag only while some place to drop on is still out of sight. */
  function pcScroller() {
    const view = body.getBoundingClientRect();
    const last = partyEl.getBoundingClientRect();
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
        ghost: [pcIcon(db, mon, 'pk-drag-sprite'), group ? el('span', { className: 'pk-drag-n', text: String(picked.size) }) : null],
      };
    },
    accepts(data, area) {
      const kind = area.dataset.pkDropArea;
      if (data.kind === 'move') return acceptsMoveDrop(data, area);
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
    // One that has to stay stops them all: nothing is asked and nobody goes.
    const held = list.map((m) => contestHoldKo(rs, m)).find(Boolean);
    if (held) {
      refuse(held, partyEl);
      return;
    }
    if (list.some((m) => locate(m).area === 'party') && getParty(rs).length <= 1) {
      refuse('파티에 한 마리는 남아 있어야 해요.', partyEl);
      return;
    }
    if (getParty(rs).length > 1 && strandsParty(list)) {
      refuse(STRAND_REASON, partyEl);
      return;
    }
    const inParty = list.filter((m) => locate(m).area === 'party');
    const why = inParty.length ? partyLeaveKo(rs, inParty) : '';
    if (why) {
      refuse(why, partyEl);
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
      layer.replaceChildren(el('div', { className: 'pk-pcx-confirm-card pk-pt-win' }, [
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
      // Swapped order: a double click on the first step lands on "그만두다".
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
          commit(`${withJosa(who, '을', '를')} 놓아줬어요. 바이바이!${hasItems ? ' 지닌 물건은 가방에 넣었어요.' : ''}`);
        }),
        btn('release-cancel', '그만두다', '', close),
      ],
    );
    show(`${withJosa(who, '을', '를')} 놓아줄까요?`, hasItems ? '지닌 물건은 가방으로 돌아와요.' : '놓아준 포켓몬은 야생으로 돌아가요.', [
      btn('release-cancel', '그만두다', '', close),
      btn('release-next', '계속', '', finalStep),
    ]);
    panel.appendChild(layer);
    layer.querySelector('[data-pk-pc="release-cancel"]').focus({ preventScroll: true });
  }

  // --- "상세 보기" layer: the shared Pokémon detail (same as the party modal) ---

  const detail = createDetailLayer(db, rs, backdrop, {
    devMode,
    payRename,
    payItem,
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
    if (res.ok) commit(`${withJosa(itemName(res.itemId), '을', '를')} 가방에 넣었어요.${turn(res.mon)}`);
    else refuse(res.reason);
  }

  /** The six markings; a tap saves right away and the tile follows. */
  function markBar(mon, loc) {
    return el('div', { className: 'pk-pcx-marks', role: 'group', 'aria-label': '마킹' }, MARK_KO.map((ko, i) => el('button', {
      type: 'button',
      className: `pk-pcx-mark ${mon.markings?.[i] === true ? 'is-on' : ''}`,
      disabled: loc.area === 'bank',
      'aria-pressed': String(mon.markings?.[i] === true),
      'aria-label': `${ko} 마킹`,
      title: `${ko} 마킹`,
      dataset: { pkPcMark: i },
      onClick: () => toggleMark(mon, i),
    }, [markArt(i)])));
  }

  /** Saves one marking; its buttons and the tile follow without being rebuilt. */
  function toggleMark(mon, i) {
    const at = locate(mon);
    const res = at ? toggleMonMarking(rs, at, i) : { ok: false };
    if (!res.ok) return;
    for (const node of panel.querySelectorAll(`[data-pk-pc-mark="${i}"]`)) {
      node.classList.toggle('is-on', res.markings[i]);
      node.setAttribute('aria-pressed', String(res.markings[i]));
    }
    if (at.area === 'box') {
      const tile = slotNode(at);
      tile?.querySelector('.pk-pcx-markdot')?.remove();
      tile?.append(...[tileMarks(mon)].filter(Boolean));
    }
    onChange?.();
    if (filter.marking !== '') applyFilter();
  }

  /** Left side: name plate, checkered stage, facts, the held item's window and 능력치를 본다. */
  function paintDetail() {
    const mon = selected;
    const loc = locate(mon);
    if (!mon || !loc) {
      detailEl.replaceChildren(el('div', { className: 'pk-pcx-card is-none' }, [
        el('div', { className: 'pk-pcx-plate' }),
        el('div', { className: 'pk-pcx-stage' }),
        el('div', { className: 'pk-pcx-slate' }, [el('p', { className: 'pk-pcx-eggline', text: '포켓몬을 고르면 여기에 정보가 나와요.' })]),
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
          el('strong', { className: 'pk-pcx-monname', text: nameOf(mon) }),
          ...(egg ? [] : [ptGender(mon), ptShiny(mon), ptStatus(monStatus(mon))]),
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
        fact('종류', [sp?.nameKo || nameOf(mon)]),
        fact('타입', [el('span', { className: 'pk-pcx-itypes' }, (sp?.types || []).map((t) => ptType(db, t)))]),
        fact('특성', [el('span', { title: ability?.descKo || null, text: ability?.nameKo || '-' })]),
        // Name first, the two stats behind it as one piece: `특방↓` never splits.
        fact('성격', [el('span', {}, formatNature(db, statNature(mon)).split(/ (?=\()/).flatMap((part, i) => [i ? ' ' : null, el('span', { style: { whiteSpace: 'nowrap' }, text: part })]))]),
      ]),
      egg ? null : el('div', { className: 'pk-pcx-markrow' }, [markBar(mon, loc)]),
      egg ? null : el('div', { className: 'pk-pcx-heldwin pk-pt-win' }, [
        held ? itemImg(held, 30) : null,
        el('strong', { title: held?.effectKo || null, text: held?.nameKo || '지닌 물건 없음' }),
        held && loc.area !== 'bank' ? ptButton('빼기', { cls: 'pk-pcx-take', dataset: { pkPc: 'take-item' }, onClick: () => takeItem(loc) }) : null,
      ]),
      ptButton('능력치를 본다', { cls: 'pk-pcx-summary', dataset: { pkPc: 'detail' }, onClick: () => openDetailLayer(mon) }),
    ]));
  }

  refresh();

  // Escape steps back one layer at a time (drag → confirmation → detail → menu → lifted Pokémon → open list → search → picked-up item → mode) before closing.
  backdrop.pkEscape = () => {
    if (dnd.cancel()) return true;
    if (confirmClose) confirmClose();
    else if (detail.isOpen) closeDetailLayer();
    else if (menu?.page === 'root') closeMenu();
    else if (menu) openMenu(menu.mon);
    else if (sortMenu) sortMenu.close();
    else if (lift) setLift(null);
    else if (subPanel) toggleSub(subPanel);
    else if (filterOpen) toggleSearch();
    else if (carry) {
      carry = null;
      refresh();
    } else if (tool !== 'move') setTool('move');
    else return false;
    return true;
  };
  return backdrop;
}
