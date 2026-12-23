// 재효의 PC: party, 18 boxes and the cross-region bank.

import {
  EV_STAT_MAX,
  EV_TOTAL_MAX,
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
  takeHeldItem,
  toggleMonMarking,
} from '../engine/state.mjs';
import { getLearnablePastMoves, withJosa } from '../engine/story.mjs';
import { statNature } from '../engine/pokemon.mjs';
import {
  MARK_GLYPHS,
  MARK_KO,
  STAT_FULL_KO,
  STAT_META,
  TYPE_COLORS,
  assetUrl,
  attachDrag,
  clampInt,
  createModal,
  createNotice,
  eggHatchLine,
  el,
  fluidSprite,
  genderBadge,
  getAbility,
  getBank,
  getItem,
  getNatureObj,
  getParty,
  getSpecies,
  getTypeKo,
  heldItemOf,
  holdableBagItems,
  iconLock,
  isEggMon,
  itemImg,
  lvText,
  monKey,
  monName,
  monSprite,
  natureArrow,
  natureMark,
  regionNameKo,
  shakeNode,
  shinyStar,
  statIcon,
  statValue,
  statusPill,
  svgEl,
  typeBadge,
} from './menu_kit.mjs';
import { moveList, beginMoveDrag, acceptsMoveDrop, createDetailLayer } from './pt_detail.mjs';

// ---------------------------------------------------------------------------
// 6. PC Box + Cross-Region Bank
// ---------------------------------------------------------------------------

/** Champions-style stat card: icon + name | nature arrow + stat | orange EV bar | EV. */
function evCard(db, mon) {
  const nature = getNatureObj(db, statNature(mon));
  const evs = mon?.evs || {};
  let total = 0;
  const rows = STAT_META.map(([key]) => {
    const ev = clampInt(evs[key], EV_STAT_MAX);
    total += ev;
    return el('div', { className: 'pk-evrow', dataset: { pkStat: key } }, [
      el('span', { className: 'pk-evrow-label' }, [statIcon(key), el('span', { text: STAT_FULL_KO[key] })]),
      el('span', { className: 'pk-evrow-val' }, [natureArrow(natureMark(nature, key)), el('strong', { text: String(statValue(mon, key)) })]),
      el('span', { className: 'pk-evbar', role: 'img', 'aria-label': `노력치 ${ev} / ${EV_STAT_MAX}` }, [
        el('span', { className: 'pk-evbar-fill', style: { width: `${(ev / EV_STAT_MAX) * 100}%` } }),
      ]),
      el('span', { className: 'pk-evrow-ev', dataset: { pkEv: key }, text: String(ev) }),
    ]);
  });
  return el('div', { className: 'pk-evcard' }, [
    ...rows,
    el('div', { className: 'pk-evcard-total', text: `노력치 합계 ${total} / ${EV_TOTAL_MAX}` }),
  ]);
}

/** Ability as a two-tone pill: [특성 | 맹화]. */
function abilityPill(ability) {
  return el('div', { className: 'pk-abil', title: ability?.descKo || '' }, [
    el('span', { className: 'pk-abil-k', text: '특성' }),
    el('span', { className: 'pk-abil-v', text: ability?.nameKo || '-' }),
  ]);
}

/** Pokéball glyph for the inspector header. */
function ballIcon() {
  return el('span', {
    className: 'pk-ball-mark pk-px',
    'aria-hidden': 'true',
    style: { backgroundImage: `url("${assetUrl('ui/party/member_ball.png')}")` },
  });
}

/** PC icons are rebuilt after every move: decode synchronously so a cached sprite never blinks. */
function pcIcon(db, mon, cls = 'pk-pcx-icon') {
  const node = fluidSprite(monSprite(db, mon, 'box', 32), cls);
  if (node instanceof HTMLImageElement) node.decoding = 'sync';
  return node;
}

/** Top tabs: `<지방> PC` (this region's 18 boxes) and `전국 PC` (cross-region bank). */
function pcModes(regionId) {
  const short = regionNameKo(regionId || 'sinnoh').replace(/지방$/, '');
  return [
    ['region', `${short} PC`],
    ['bank', '전국 PC'],
  ];
}
const PC_SORTS = [
  ['dex', '도감순'],
  ['level', '레벨순'],
  ['name', '이름순'],
  ['type', '타입순'],
];
// Session-only UI memory (not save data): the PC opens again where it was left.
const pcMemory = { mode: 'region', boxIdx: 0, sort: '' };

const iconBox = (size = 16) => svgEl(['M4 8l8-4 8 4v8l-8 4-8-4z', 'M4 8l8 4 8-4', 'M12 12v8'], size);

/**
 * 재효의 PC (Champions style): party | 18 boxes | selected Pokémon, on one screen.
 * Every change is applied to `regionState` right here and `onChange()` then saves it.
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
  let multi = false;
  const picked = new Set(); // Pokémon objects, may span several boxes
  let subPanel = null; // 'boxes' | 'sort'
  let filterOpen = false;
  let givingItem = false;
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
  const nameOf = (mon) => monName(db, mon);
  const whereOf = (loc) => (loc.area === 'party' ? `파티 ${loc.idx + 1}번` : loc.area === 'bank' ? '전국 PC' : boxName(loc.boxIdx));

  // --- static skeleton -------------------------------------------------------

  const tabsEl = el('div', { className: 'pk-pcx-tabs', role: 'group', 'aria-label': 'PC 모드' });
  const countEl = el('span', { className: 'pk-pcx-count', dataset: { pkPc: 'count' } });
  const partyEl = el('div', { className: 'pk-pcx-party' });
  const pillsEl = el('div', { className: 'pk-pcx-pills' });
  const searchEl = el('div', { className: 'pk-pcx-search', hidden: true });
  const navEl = el('div', { className: 'pk-pcx-navbar' });
  const subEl = el('div', { className: 'pk-pcx-subwrap' });
  const gridEl = el('div', { className: 'pk-pcx-grid' });
  const boxEl = el('div', { className: 'pk-pcx-box' }, [gridEl]);
  const multiEl = el('div', { className: 'pk-pcx-multi' });
  const detailEl = el('div', { className: 'pk-pcx-cardslot' });
  const lockEl = el('div', { className: 'pk-pcx-lock' });

  const { backdrop, panel, body } = createModal({
    name: 'pc-box',
    title: '재효의 PC',
    subtitle: '포켓몬 보관 시스템',
    size: 'pk-modal-lg',
    onClose,
    bodyChildren: [
      el('div', { className: 'pk-pcx-top' }, [tabsEl, countEl]),
      lockEl,
      el('div', { className: 'pk-pcx' }, [
        partyEl,
        el('div', { className: 'pk-pcx-main' }, [pillsEl, searchEl, navEl, subEl, boxEl, multiEl]),
        detailEl,
      ]),
    ],
  });
  panel.classList.add('pk-pcx-modal');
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
    placeholder: '이름·도감 번호로 18박스 검색',
    'aria-label': 'PC 포켓몬 검색',
    dataset: { pkPc: 'search' },
    onInput: (e) => {
      filter.query = e.target.value;
      applyFilter();
    },
  });
  const filterSelect = (key, label, options) => el('select', {
    className: 'pk-input',
    'aria-label': label,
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
  const typeSelect = filterSelect('type', '모든 타입', Object.keys(TYPE_COLORS).map((t) => [t, getTypeKo(db, t)]));
  const markSelect = filterSelect('marking', '모든 마킹', MARK_GLYPHS.map((g, i) => [String(i), `${g} ${MARK_KO[i]}`]));
  const toggles = [filterToggle('shinyOnly', '★ 이로치'), filterToggle('heldOnly', '도구 지님')];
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
    foundBtn.hidden = !found;
    if (found) {
      foundBtn.textContent = found.total ? `${found.total}마리 ▸` : '0마리';
      foundBtn.title = found.total ? '일치하는 다음 박스로' : '일치하는 포켓몬이 없어요';
      foundBtn.disabled = !found.total;
    }
  }

  function applyFilter() {
    updateFound();
    paintPills();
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
    renaming = false;
    givingItem = false;
    endMulti();
    const loc = locate(selected);
    if (!loc || (loc.area === 'bank') !== (mode === 'bank')) selected = null;
    refresh();
  }

  function endMulti() {
    multi = false;
    picked.clear();
  }

  function toggleSub(name) {
    subPanel = subPanel === name ? null : name;
    paintPills();
    paintNav();
    paintSub();
  }

  // --- painting --------------------------------------------------------------

  function refresh() {
    if (selected && !locate(selected)) selected = null;
    for (const mon of picked) if (!locate(mon)) picked.delete(mon);
    if (!selected) {
      const slots = mode === 'bank' ? getBank(saveState).slice(bankPage * 30, bankPage * 30 + 30) : boxes()[boxIdx];
      selected = slots.find(Boolean) || getParty(rs)[0] || null;
    }
    updateFound();
    paintTabs();
    paintLock();
    paintParty();
    paintPills();
    paintNav();
    paintSub();
    paintGrid();
    paintMarks();
    paintMulti();
    paintDetail();
    paintDetailLayer();
  }

  function paintTabs() {
    tabsEl.replaceChildren(...PC_MODES.map(([id, label]) => el('button', {
      type: 'button',
      'aria-pressed': String(mode === id),
      className: `pk-pcx-tab ${mode === id ? 'is-active' : ''}`,
      dataset: { pkPcMode: id },
      onClick: () => setMode(id),
    }, [label, id === 'bank' && !bankUnlocked ? iconLock(12) : null])));
    const isBank = mode === 'bank';
    countEl.replaceChildren(
      iconBox(15),
      el('strong', { text: isBank ? String(getBank(saveState).length) : String(boxTotal()) }),
      el('span', { text: isBank ? '마리' : `/ ${PC_BOX_COUNT * PC_BOX_CAPACITY}` }),
    );
    countEl.title = isBank ? '전국 PC 보관 수' : '18박스 보관 수';
  }

  function paintLock() {
    const locked = mode === 'bank' && !bankUnlocked;
    lockEl.hidden = !locked;
    lockEl.replaceChildren(...(locked ? [
      el('span', { className: 'pk-muted', style: { display: 'inline-flex' } }, iconLock(18)),
      el('div', { className: 'pk-stack', style: { gap: '2px' } }, [
        el('strong', { text: devMode ? '개발자 모드에서는 전국 PC가 잠겨요' : '전국 PC는 아직 잠겨 있어요' }),
        el('span', {
          className: 'pk-xs pk-muted',
          text: devMode
            ? '원래 세이브를 지키기 위해 개발자 모드에서는 전국 PC를 쓸 수 없어요.'
            : '신오지방 챔피언을 꺾으면 다른 지방에서 데려온 포켓몬을 꺼내 쓸 수 있어요!',
        }),
      ]),
    ] : []));
  }

  /** Shared attributes of a party / box / bank slot. */
  function slotButton(loc, mon, className, children) {
    const draggable = Boolean(mon) && (mode !== 'bank' || bankUnlocked);
    return el('button', {
      type: 'button',
      className: `${className} ${mon ? 'is-filled' : 'is-empty'} ${draggable ? 'is-drag' : ''}`,
      'aria-label': mon ? `${nameOf(mon)} ${lvText(mon)}${mon.heldItem ? `, ${heldItemOf(db, mon).nameKo}` : ''}` : '빈 슬롯',
      dataset: {
        pkDropArea: loc.area,
        pkIdx: loc.idx,
        pkBox: loc.boxIdx,
        pkSlot: loc.slotIdx,
        pkDrag: draggable ? '1' : null,
      },
      onClick: () => tapSlot(loc),
    }, children);
  }

  /** Top-left mini icons of a box tile: shiny / held item / markings. */
  function tileBadges(mon) {
    const held = heldItemOf(db, mon);
    const marks = MARK_GLYPHS.filter((_, i) => mon.markings?.[i] === true);
    if (!held && mon.shiny !== true && !marks.length) return null;
    return el('span', { className: 'pk-pcx-badges' }, [
      mon.shiny === true ? el('span', { className: 'pk-pcx-shiny', 'aria-hidden': 'true', text: '★' }) : null,
      held ? el('span', { className: 'pk-pcx-helddot' }, [itemImg(held, 14)]) : null,
      marks.length ? el('span', { className: 'pk-pcx-markdot', 'aria-hidden': 'true', text: marks.join('') }) : null,
    ]);
  }

  function paintParty() {
    const party = getParty(rs);
    partyEl.replaceChildren(
      el('div', { className: 'pk-pcx-party-head' }, [
        el('strong', { text: '파티' }),
        el('span', { text: `${party.length} / 6` }),
      ]),
      el('div', { className: 'pk-pcx-party-slots' }, Array.from({ length: 6 }, (_, idx) => {
        const mon = party[idx] || null;
        const held = mon ? heldItemOf(db, mon) : null;
        return slotButton({ area: 'party', idx }, mon, 'pk-pcx-pslot', mon ? [
          el('span', { className: 'pk-pcx-pinfo' }, [
            el('span', { className: 'pk-pcx-pname' }, [nameOf(mon), shinyStar(mon)]),
            el('span', { className: 'pk-pcx-plv', text: lvText(mon) }),
          ]),
          el('span', { className: `pk-pcx-pheld ${held ? 'is-on' : ''}`, title: held?.nameKo || '지닌 도구 없음' }, held ? [itemImg(held, 18)] : ['+']),
          el('span', { className: 'pk-pcx-picon' }, [pcIcon(db, mon)]),
        ] : []);
      })),
    );
  }

  function paintPills() {
    const isBank = mode === 'bank';
    pillsEl.hidden = isBank;
    searchEl.hidden = isBank || !filterOpen;
    if (isBank) return;
    const on = hasFilter();
    pillsEl.replaceChildren(
      el('div', { className: 'pk-pcx-pillwrap' }, [
        el('button', {
          type: 'button',
          className: `pk-pcx-pill ${subPanel === 'sort' ? 'is-open' : ''}`,
          'aria-expanded': String(subPanel === 'sort'),
          'aria-haspopup': 'true',
          dataset: { pkPc: 'sort' },
          onClick: () => toggleSub('sort'),
        }, [
          el('span', { className: 'pk-pcx-pill-k', text: '정렬' }),
          el('span', { className: 'pk-pcx-pill-v', text: (PC_SORTS.find(([id]) => id === pcMemory.sort) || [])[1] || '기준 선택' }),
          el('span', { 'aria-hidden': 'true', text: '▾' }),
        ]),
        subPanel === 'sort' ? el('div', { className: 'pk-pcx-sortmenu', role: 'menu' }, PC_SORTS.map(([id, label]) => el('button', {
          type: 'button',
          role: 'menuitem',
          dataset: { pkPcSort: id },
          text: label,
          onClick: () => {
            const res = sortBox(rs, boxIdx, id, db);
            if (!res.ok) {
              refuse(res.reason);
              return;
            }
            subPanel = null;
            pcMemory.sort = id;
            commit(`${boxName(boxIdx)} — ${withJosa(label, '으로', '로')} 정렬했어요.`);
          },
        }))) : null,
      ]),
      el('button', {
        type: 'button',
        className: `pk-pcx-pill ${on ? 'is-on' : ''} ${filterOpen ? 'is-open' : ''}`,
        'aria-expanded': String(filterOpen),
        dataset: { pkPc: 'filter' },
        onClick: () => {
          filterOpen = !filterOpen;
          paintPills();
          if (filterOpen) searchInput.focus({ preventScroll: true });
        },
      }, [
        el('span', { className: 'pk-pcx-pill-k', text: '필터' }),
        el('span', { text: on ? `ON (${found?.total ?? 0})` : 'OFF' }),
      ]),
    );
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
    }, [dir < 0 ? '◀' : '▶', hits ? el('span', { className: 'pk-pcx-hit', text: String(hits) }) : null]);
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
    const isBank = mode === 'bank';
    const tool = (id, label, on, onClick) => el('button', {
      type: 'button',
      className: `pk-pcx-tool ${on ? 'is-on' : ''}`,
      'aria-pressed': String(Boolean(on)),
      dataset: { pkPc: id },
      text: label,
      onClick,
    });
    navEl.replaceChildren(...[
      el('div', { className: 'pk-pcx-title' }, [navButton(-1), nameLabel(), navButton(1)]),
      isBank ? null : el('span', { className: 'pk-pcx-boxn', text: `${usedIn(boxIdx)}/${PC_BOX_CAPACITY}` }),
      isBank ? null : tool('boxes', '전체 박스', subPanel === 'boxes', () => toggleSub('boxes')),
      mode === 'region' ? tool('multi', '여러 마리', multi, () => {
        if (multi) endMulti();
        else multi = true;
        refresh();
      }) : null,
    ].filter(Boolean));
  }

  function paintSub() {
    subEl.hidden = subPanel !== 'boxes' || mode === 'bank';
    if (subEl.hidden) {
      subEl.replaceChildren();
      return;
    }
    subEl.replaceChildren(el('div', { className: 'pk-pcx-sub pk-pcx-boxes', role: 'group', 'aria-label': '전체 박스 목록' }, boxes().map((_, i) => {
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
        tileBadges(mon),
        isEggMon(mon) ? null : el('span', { className: 'pk-pcx-lv', text: `${mon.level || 1}` }),
      ] : []);
    }));
  }

  /** Selection, multi-select and search highlights: classes only, so nothing is rebuilt on a tap. */
  function paintMarks() {
    const hits = found ? new Set(found.matches.map((m) => m.mon)) : null;
    for (const node of backdrop.querySelectorAll('.pk-pcx-slot, .pk-pcx-pslot')) {
      const mon = monAt(locOf(node));
      node.classList.toggle('is-selected', Boolean(mon) && !multi && mon === selected);
      node.classList.toggle('is-picked', Boolean(mon) && picked.has(mon));
      if (!node.classList.contains('pk-pcx-slot')) continue;
      node.classList.toggle('is-match', Boolean(hits && mon && hits.has(mon)));
      node.classList.toggle('is-miss', Boolean(hits && mon && !hits.has(mon)));
    }
  }

  function tapSlot(loc) {
    const mon = monAt(loc);
    if (!mon) return;
    if (multi && loc.area === 'box') {
      if (picked.has(mon)) picked.delete(mon);
      else picked.add(mon);
      paintMulti();
    }
    selected = mon;
    givingItem = false;
    paintMarks();
    paintDetail();
  }

  // --- multi select ----------------------------------------------------------

  const multiSelect = el('select', { className: 'pk-input', 'aria-label': '옮길 박스', dataset: { pkPc: 'multi-target' } });

  function paintMulti() {
    multiEl.hidden = !multi;
    if (!multi) {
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
      el('button', {
        type: 'button',
        className: 'pk-btn pk-btn-sm',
        disabled: !here.length,
        dataset: { pkPc: 'multi-all' },
        text: allHere ? '이 박스 해제' : '이 박스 모두',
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
      el('button', {
        type: 'button',
        className: 'pk-btn pk-btn-sm pk-btn-primary',
        disabled: none,
        dataset: { pkPc: 'multi-move' },
        text: '옮기기',
        onClick: () => movePicked(Number(multiSelect.value)),
      }),
      el('button', {
        type: 'button',
        className: 'pk-btn pk-btn-sm pk-btn-danger',
        disabled: none,
        dataset: { pkPc: 'multi-release' },
        text: '놓아주기',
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
    const res = moveOrSwapSlot(rs, from, to);
    if (!res.ok) return refuse(res.reason, node);
    if (res.action === 'none') return false;
    selected = res.mon;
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

  const dnd = attachDrag(backdrop, {
    scroller: () => detail.card() || body,
    begin(node) {
      const moveDrag = beginMoveDrag(db, node);
      if (moveDrag !== undefined) return moveDrag;
      const loc = locOf(node);
      const mon = monAt(loc);
      if (!mon) return null;
      const group = multi && picked.has(mon) && picked.size > 1;
      return {
        data: { loc, mon, kind: group ? 'group' : 'mon' },
        ghost: [pcIcon(db, mon, 'pk-drag-sprite'), group ? el('span', { className: 'pk-drag-n', text: String(picked.size) }) : null],
      };
    },
    accepts(data, area) {
      const kind = area.dataset.pkDropArea;
      if (data.kind === 'move') return acceptsMoveDrop(data, area);
      if (kind === 'move') return false;
      if (kind === 'nav' || kind === 'boxcell') {
        const target = Number(area.dataset.pkBox);
        return usedIn(target) < PC_BOX_CAPACITY && (data.kind === 'group' || data.loc.boxIdx !== target);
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
      if (kind === 'move') return false;
      // The Pokémon is looked up again: something else may have changed the save mid-drag.
      const from = locate(data.mon);
      if (!from) return false;
      if (kind === 'nav' || kind === 'boxcell') {
        const target = Number(area.dataset.pkBox);
        return data.kind === 'group' ? movePicked(target, node) : moveToBox(from, target, node);
      }
      if (data.kind === 'group') {
        if (kind !== 'box') return refuse('여러 마리는 박스로만 옮길 수 있어요.', node);
        return movePicked(Number(area.dataset.pkBox), node);
      }
      const to = locOf(area);
      if (from.area === 'bank' || to.area === 'bank') {
        if (from.area === to.area) return false;
        if (from.area === 'bank') bankAction(() => onWithdrawBank?.(from.idx), '전국 PC에서 꺼냈어요!', node);
        else bankAction(() => onDepositBank?.(from.idx), '전국 PC에 보관했어요!', node);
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
    const who = list.length === 1 ? `${nameOf(list[0])} Lv.${list[0].level || 1}` : `${list.length}마리`;
    const hasItems = list.some((m) => m.heldItem);
    const layer = el('div', { className: 'pk-pcx-confirm', role: 'alertdialog', 'aria-label': '놓아주기 확인' });
    const close = () => {
      layer.remove();
      confirmClose = null;
    };
    confirmClose = close;
    const btn = (id, text, cls, onClick) => el('button', {
      type: 'button', className: `pk-btn ${cls}`, dataset: { pkPc: id }, text, onClick,
    });
    const show = (title, text, buttons) => {
      layer.replaceChildren(el('div', { className: 'pk-pcx-confirm-card' }, [
        el('div', { className: 'pk-pcx-confirm-mons' }, list.slice(0, 6).map((m) => pcIcon(db, m, 'pk-pcx-confirm-mon'))),
        el('strong', { text: title }),
        el('span', { className: 'pk-small pk-muted', text }),
        el('div', { className: 'pk-pcx-confirm-btns' }, buttons),
      ]));
      buttons.find((b) => b.dataset.pkPc === 'release-cancel')?.focus({ preventScroll: true });
    };
    const finalStep = () => show(
      '정말로 놓아줄까요?',
      '한 번 놓아준 포켓몬은 다시 돌아오지 않아요.',
      // Swapped order: a double click on the first step lands on "취소".
      [
        btn('release-confirm', '놓아주기', 'pk-btn-danger', () => {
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

  function actionButton(id, text, onClick, { cls = '', disabled = false } = {}) {
    return el('button', { type: 'button', className: `pk-pcx-act ${cls}`, disabled, dataset: { pkPc: id }, text, onClick });
  }

  function detailActions(mon, loc) {
    const party = getParty(rs);
    const detail = actionButton('detail', '상세 보기', () => openDetailLayer(mon));
    if (loc.area === 'bank') {
      return [detail, actionButton('bank-withdraw', bankUnlocked ? '꺼내기' : '챔피언 클리어 후 꺼내기',
        () => bankAction(() => onWithdrawBank?.(loc.idx), '전국 PC에서 꺼냈어요!'),
        { cls: 'is-primary', disabled: !bankUnlocked })];
    }
    const toBank = bankUnlocked && !isEggMon(mon)
      ? actionButton('bank-deposit', '전국 PC에 보관', () => bankAction(
        () => onDepositBank?.(loc.area === 'party' ? loc.idx : { source: 'box', boxIdx: loc.boxIdx, slotIdx: loc.slotIdx, mon }),
        '전국 PC에 보관했어요!',
      ))
      : null;
    if (mode === 'bank') return [detail, toBank];
    if (isEggMon(mon)) {
      return [
        detail,
        loc.area === 'box'
          ? actionButton('withdraw', party.length < PARTY_CAPACITY ? '파티로 꺼내기' : '파티가 가득 참',
            () => moveMon(loc, { area: 'party', idx: party.length }),
            { cls: 'is-primary', disabled: party.length >= PARTY_CAPACITY })
          : actionButton('deposit', '박스로 보내기', () => moveToBox(loc, boxIdx), { cls: 'is-primary' }),
      ];
    }
    return [
      detail,
      loc.area === 'box'
        ? actionButton('withdraw', party.length < PARTY_CAPACITY ? '파티로 꺼내기' : '파티가 가득 참',
          () => moveMon(loc, { area: 'party', idx: party.length }),
          { cls: 'is-primary', disabled: party.length >= PARTY_CAPACITY })
        : actionButton('deposit', '박스로 보내기', () => moveToBox(loc, boxIdx), { cls: 'is-primary' }),
      actionButton('give-item', givingItem ? '닫기' : '지닌 도구', () => {
        givingItem = !givingItem;
        paintDetail();
      }, { cls: givingItem ? 'is-on' : '' }),
      actionButton('remind', '기술 떠올리기', () => openDetailLayer(mon, { remind: true }), { disabled: !getLearnablePastMoves(db, mon).length }),
      actionButton('release', '놓아주기', () => askRelease([mon]), { cls: 'is-danger' }),
      toBank,
    ];
  }

  function heldSection(mon, loc) {
    const held = heldItemOf(db, mon);
    const canEdit = loc.area !== 'bank';
    const open = canEdit && givingItem;
    if (!held && !open) return null;
    const entries = open ? holdableBagItems(db, rs) : [];
    return el('div', { className: 'pk-pcx-heldbox' }, [
      el('div', { className: 'pk-pcx-held' }, [
        held ? itemImg(held, 22) : null,
        el('span', { className: 'pk-pcx-held-name', text: held ? held.nameKo : '지닌 도구 없음' }),
        canEdit && held ? el('button', {
          type: 'button',
          className: 'pk-pcx-chip',
          dataset: { pkPc: 'take-item' },
          text: '빼기',
          onClick: () => {
            const res = takeHeldItem(rs, loc, { devMode });
            if (res.ok) commit(`${withJosa(getItem(db, res.itemId)?.nameKo || res.itemId, '을', '를')} 가방에 넣었어요.`);
            else refuse(res.reason);
          },
        }) : null,
      ]),
      held?.effectKo ? el('span', { className: 'pk-xs pk-pcx-held-eff', text: held.effectKo }) : null,
      open ? el('div', { className: 'pk-pcx-bag' }, entries.length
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
              givingItem = false;
              commit(`${nameOf(mon)}에게 ${withJosa(item.nameKo, '을', '를')} 지니게 했어요.`);
            },
          }, [itemImg(item, 22), el('span', { text: item.nameKo }), el('span', { className: 'pk-muted', text: `×${cnt}` })]))
        : el('div', { className: 'pk-pcx-card-empty pk-muted', text: '가방에 지니게 할 도구가 없어요.' })) : null,
    ]);
  }

  function paintDetail() {
    const mon = selected;
    const loc = locate(mon);
    if (!mon || !loc) {
      detailEl.replaceChildren(el('div', { className: 'pk-pcx-card' }, [
        el('div', { className: 'pk-pcx-card-empty', text: '포켓몬을 선택하면 정보가 표시돼요.' }),
      ]));
      return;
    }
    const keepScroll = detailEl.querySelector('.pk-pcx-bag')?.scrollTop || 0;
    const sp = getSpecies(db, monKey(mon));
    const ability = getAbility(db, mon.ability || sp?.abilities?.[0]);
    const nature = getNatureObj(db, statNature(mon));

    const head = el('div', { className: 'pk-pcx-ihead' }, [
      ballIcon(),
      el('strong', { className: 'pk-pcx-monname', text: nameOf(mon) }),
      genderBadge(mon.gender),
      mon.shiny === true ? el('span', { className: 'pk-pcx-ishiny', title: '이로치', 'aria-label': '이로치', text: '★' }) : null,
      el('div', { className: 'pk-pcx-marks', role: 'group', 'aria-label': '마킹' }, MARK_GLYPHS.map((g, i) => el('button', {
        type: 'button',
        className: `pk-pcx-mark ${mon.markings?.[i] === true ? 'is-on' : ''}`,
        disabled: loc.area === 'bank',
        'aria-pressed': String(mon.markings?.[i] === true),
        'aria-label': `${MARK_KO[i]} 마킹`,
        dataset: { pkPcMark: i },
        text: g,
        onClick: (e) => {
          const at = locate(mon);
          const res = at ? toggleMonMarking(rs, at, i) : { ok: false };
          if (!res.ok) return;
          e.currentTarget.classList.toggle('is-on', res.markings[i]);
          e.currentTarget.setAttribute('aria-pressed', String(res.markings[i]));
          onChange?.();
          // The tile's mini marking icon follows right away.
          if (loc.area === 'box' && loc.boxIdx === boxIdx && mode !== 'bank') {
            paintGrid();
            paintMarks();
          }
          if (filter.marking !== '') applyFilter();
        },
      }))),
    ]);

    const sub = el('div', { className: 'pk-pcx-isub' }, [
      el('div', { className: 'pk-pcx-isub-line' }, [
        el('span', { className: 'pk-pcx-species', text: sp?.nameKo || nameOf(mon) }),
        el('span', { className: 'pk-pcx-ilv', text: lvText(mon) }),
        el('span', { className: 'pk-pcx-inature', text: nature ? (nature.name_ko || nature.nameKo || '') : '' }),
        statusPill(mon.status),
        el('span', { className: 'pk-pcx-iwhere', text: whereOf(loc) }),
      ]),
      el('div', { className: 'pk-pcx-itypes' }, (sp?.types || []).map((t) => typeBadge(db, t))),
    ]);

    const actions = detailActions(mon, loc).filter(Boolean);
    if (isEggMon(mon)) {
      detailEl.replaceChildren(el('div', { className: 'pk-pcx-card is-egg', dataset: { pkPcDetail: loc.area, pkEgg: '1' } }, [
        el('div', { className: 'pk-pcx-ihead' }, [ballIcon(), el('strong', { className: 'pk-pcx-monname', text: '알' })]),
        el('div', { className: 'pk-pcx-eggart' }, [fluidSprite(monSprite(db, mon, 'front', 80), 'pk-pcx-eggimg')]),
        el('span', { className: 'pk-small pk-pcx-eggline', text: eggHatchLine(mon) }),
        el('span', { className: 'pk-pcx-iwhere', text: whereOf(loc) }),
        actions.length ? el('div', { className: 'pk-pcx-actions' }, actions) : null,
      ]));
      return;
    }
    const info = [
      evCard(db, mon),
      moveList(db, mon, { canDrag: loc.area !== 'bank', variant: 'pc' }),
      abilityPill(ability),
    ];

    detailEl.replaceChildren(el('div', { className: 'pk-pcx-card', dataset: { pkPcDetail: loc.area } }, [
      head,
      sub,
      ...info,
      heldSection(mon, loc),
      actions.length ? el('div', { className: 'pk-pcx-actions' }, actions) : null,
    ]));
    const bagList = detailEl.querySelector('.pk-pcx-bag');
    if (bagList) bagList.scrollTop = keepScroll;
  }

  refresh();

  // Escape steps back one layer at a time (drag → confirmation → detail → open list → filter → multi select) before closing.
  backdrop.pkEscape = () => {
    if (dnd.cancel()) return true;
    if (confirmClose) confirmClose();
    else if (detail.isOpen) closeDetailLayer();
    else if (subPanel) toggleSub(subPanel);
    else if (multi) {
      endMulti();
      refresh();
    } else return false;
    return true;
  };
  return backdrop;
}
