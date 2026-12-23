// The bag: Platinum bag modal, its TM pocket (the department store shows the same search) and the battle bag.

import { battleItemKind, isBattleItem } from '../engine/battle.mjs';
import { withJosa } from '../engine/josa.mjs';
import { MACHINE_MAX, TM_PRICE, machineBlock, machineCatalog, machineCount } from '../engine/machines.mjs';
import { giveHeldItem, isHoldable } from '../engine/state.mjs';
import {
  CATEGORY_KO,
  assetUrl,
  el,
  scrollChildIntoView,
  itemImg,
  getItem,
  getRules,
  getTypeKo,
  typePill,
  monName,
  isEggMon,
  isHmUnlocked,
  getMoney,
  formatMoney,
  getParty,
  getPlayerGender,
  heldItemOf,
  isEvolutionItem,
  isTargetedItem,
  isUsableItem,
  getTargetHint,
  createNotice,
  menuFastAnim,
  qtyPicker,
} from './menu_kit.mjs';
import { askHeldSwap, createPtModal, openPtMenu, ptButton, ptCategory, ptHead, ptRound, ptSay, ptType } from './pt_kit.mjs';
import { partyCard } from './pt_party.mjs';

// ---------------------------------------------------------------------------
// Pockets
// ---------------------------------------------------------------------------

// id, name, frame of bag_sprite_<gender>.png (its order is the Platinum pocket order: items, medicine, balls,
// TMs & HMs, berries, mail, battle items, key items). The list order is also the order of pockets.png.
export const POCKETS = [
  ['all', '전체', 0],
  ['medicine', '회복', 1],
  ['balls', '볼', 2],
  ['battle', '배틀용 도구', 6],
  ['held', '도구', 0],
  ['berries', '열매', 4],
  ['key', '중요한 도구', 7],
  ['tms', '기술머신', 3],
  ['hms', '비전머신', 3],
];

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
const pocketIcon = (id) => sheetIcon('pockets', POCKETS.findIndex(([pocket]) => pocket === id));
export const discIcon = (type) => sheetIcon('tm_discs', Math.max(0, DISC_TYPES.indexOf(type)));

const moveFacts = (m) => `위력 ${m.power || '-'} · 명중 ${m.accuracy ?? '-'} · PP ${m.pp ?? '-'}`;

// ---------------------------------------------------------------------------
// TM search
// ---------------------------------------------------------------------------

/**
 * Search, filters and list of the TMs. The department store sells them (`onBuy`); the bag draws its own rows
 * (`machineRow(move)`) and hears about every new list through `onList(moves)`.
 */
export function buildTmPocket(db, regionState, { devMode = false, tmState = {}, onBuy, machineRow, onList }) {
  const catalog = devMode ? null : machineCatalog(db);
  const allMoves = Object.values(db.moves)
    .filter(m => devMode || (catalog.has(m.slug) && (onBuy || machineCount(regionState, m.slug) > 0)))
    .sort((a, b) => String(a.nameKo || a.slug).localeCompare(String(b.nameKo || b.slug), 'ko'));
  const types = [...new Set(allMoves.map((m) => m.type).filter(Boolean))];
  // `tmState` lives in the caller so search/filters survive the modal being rebuilt after teaching.
  let query = String(tmState.query || '').trim().toLowerCase();
  let typeFilter = tmState.type || '';
  let catFilter = tmState.cat || '';
  let pickingMove = null;

  if (!allMoves.length) {
    onList?.([]);
    return el('div', { className: 'pk-empty', text: '가지고 있는 기술머신이 없어요. 장막백화점 3층에서 살 수 있어요.' });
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
      query = tmState.query.trim().toLowerCase();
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

  function matches(m) {
    if (typeFilter && m.type !== typeFilter) return false;
    if (catFilter && m.category !== catFilter) return false;
    if (!query) return true;
    return String(m.nameKo || '').toLowerCase().includes(query)
      || String(m.nameEn || '').toLowerCase().includes(query)
      || String(m.slug).includes(query);
  }

  /** Store row: the buy panel opens under it. */
  function storeRow(m, party) {
    const isOpen = pickingMove === m.slug;
    return el('div', { className: 'pk-stack', style: { gap: '6px' } }, [
      el('div', { className: 'pk-item-row', dataset: { pkTm: m.slug } }, [
        m.type ? typePill(db, m.type) : null,
        el('div', { className: 'pk-item-info' }, [
          el('div', { className: 'pk-row', style: { gap: '6px' } }, [
            el('strong', { text: m.nameKo || m.slug }),
            el('span', { className: 'pk-pill', text: `×${machineCount(regionState, m.slug)}` }),
          ]),
          el('span', { className: 'pk-xs pk-muted', text: `${CATEGORY_KO[m.category] || '-'} · ${moveFacts(m)}` }),
        ]),
        el('div', { className: 'pk-item-actions' }, [
          el('button', {
            type: 'button',
            className: `pk-btn pk-btn-sm ${isOpen ? '' : 'pk-btn-primary'}`,
            text: isOpen ? '취소' : '구매 보기',
            onClick: () => {
              pickingMove = isOpen ? null : m.slug;
              renderList();
              const current = listEl.querySelector(`[data-pk-tm="${m.slug}"]`);
              if (!isOpen) scrollChildIntoView(listEl.closest('.pk-modal-body'), current?.parentElement);
            },
          }),
        ]),
      ]),
      isOpen ? buyPanel(m, party) : null,
    ]);
  }

  function buyPanel(m, party) {
    const learners = party.filter((mon) => !machineBlock(db, regionState, mon, m.slug)).map((mon) => monName(db, mon));
    const buyBtn = el('button', {
      type: 'button',
      className: 'pk-btn pk-btn-primary',
      dataset: { pkBuyTm: m.slug },
      onClick: () => {
        if (onBuy(m, picker.qty())) pickingMove = null;
        renderList();
      },
    });
    const picker = qtyPicker({
      label: `${m.nameKo} 기술머신 개수`,
      max: () => Math.min(getMoney(regionState) / TM_PRICE, MACHINE_MAX - machineCount(regionState, m.slug)),
      onChange: (n) => {
        const poor = getMoney(regionState) < TM_PRICE * n;
        buyBtn.disabled = poor;
        buyBtn.textContent = poor ? `${formatMoney(TM_PRICE * n)} · 돈 부족` : `${formatMoney(TM_PRICE * n)} 구매`;
      },
    });
    return el('div', { className: 'pk-card-sub pk-stack pk-tm-buy' }, [
      el('span', { className: 'pk-xs pk-muted', text: m.descKo }),
      el('span', { className: 'pk-small', text: learners.length ? `배울 수 있는 포켓몬 · ${learners.join(', ')}` : '지금 파티에서 새로 배울 포켓몬이 없어요.' }),
      el('div', { className: 'pk-item-actions' }, [picker.node, buyBtn]),
    ]);
  }

  function renderList() {
    const party = getParty(regionState);
    const shown = allMoves.filter((m) => matches(m) && (!compatible.checked
      || party.some((mon) => !machineBlock(db, regionState, mon, m.slug, devMode))));
    countEl.textContent = `${shown.length} / ${allMoves.length}종`;
    listEl.replaceChildren(...(shown.length
      ? shown.map((m) => (onBuy ? storeRow(m, party) : machineRow(m)))
      : [el('div', { className: 'pk-empty', text: '조건에 맞는 기술이 없어요.' })]));
    onList?.(shown);
  }

  searchInput.value = tmState.query || '';
  typeSelect.value = typeFilter;
  catSelect.value = catFilter;
  renderList();
  return el('div', { className: 'pk-tm-pocket' }, [
    el('div', { className: 'pk-tm-tools' }, [
      el('div', { className: 'pk-dev-filter' }, [searchInput, typeSelect, catSelect]),
      el('div', { className: 'pk-row-between' }, [
        el('label', { className: 'pk-dev-check pk-xs' }, [compatible, '파티가 배울 수 있는 기술만']),
        countEl,
      ]),
    ]),
    listEl,
  ]);
}

// ---------------------------------------------------------------------------
// Bag modal
// ---------------------------------------------------------------------------

const ASK = { use: '누구에게 사용할까요?', give: '누구에게 건네줄까요?', teach: '누구에게 가르칠까요?' };

const EXP_SHARE = 'exp-share'; // switched on and off from its row

// Session-only: the pocket that was open last, and the chosen row of each pocket.
let bagLastTab = 'all';
const bagLastRow = {};

/**
 * @param {object} options
 *   onUseItem(slug, partyIdx|null, mon|null, { recent }?)  uses an item
 *   onTeachMove(moveSlug, partyIdx)                         teaches a TM
 *   onChange()                                              saves after an item was given to a Pokémon (without it `건네준다` is hidden)
 *   recentOpen                                              opens the target choice of the last used item right away
 */
export function renderBag(db, regionState, { onUseItem, onClose, onChange, devMode = false, onTeachMove, initialTab, tmState, recentOpen = false } = {}) {
  const pocketIndex = (id) => POCKETS.findIndex(([pocket]) => pocket === id);
  let activeTab = [initialTab, bagLastTab].find((id) => pocketIndex(id) >= 0) || 'all';
  let rows = []; // { key, node, info() } of the open pocket
  let menu = null; // the open command window (openPtMenu)
  let picker = null; // { kind: 'use' | 'give' | 'teach', slug, recent }
  let tmPocket = null;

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
  }, [pocketIcon(id)])));
  const contentEl = el('div', { className: 'pk-bagx-list pk-pt-scroll' });
  const pickerEl = el('div', { className: 'pk-bagx-picker pk-ptp pk-pt-scroll', hidden: true });
  const detailEl = el('div', { className: 'pk-bagx-detail' });
  const recentEl = el('div', { className: 'pk-bagx-recent', hidden: true });

  const chosen = () => rows.find((row) => row.key === bagLastRow[activeTab]?.key) || null;

  function openPocket(id) {
    if (activeTab === id && !picker) return;
    menu?.close();
    picker = null;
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
    choose(key);
    const row = chosen();
    const { title, acts = [] } = row.info();
    if (!acts.length) return;
    menu = openPtMenu({
      host: modal.panel,
      anchor: row.node,
      label: `${title} 메뉴`,
      rows: [
        ...acts.map((act) => [act.text, { dataset: { pkBagAct: act.id }, onClick: act.run }]),
        ['그만두다', { dataset: { pkBagAct: 'cancel' } }],
      ],
    });
  }

  function choose(key) {
    bagLastRow[activeTab] = { key, idx: rows.findIndex((row) => row.key === key) };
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
    const last = bagLastRow[activeTab];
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

  const machineRows = new Map();
  function machineRow(m) {
    if (!machineRows.has(m.slug)) {
      machineRows.set(m.slug, bagRow(`tm:${m.slug}`, {
        icon: discIcon(m.type),
        name: m.nameKo || m.slug,
        data: { pkTm: m.slug },
        tail: [
          ptType(db, m.type),
          ptCategory(m.category),
          el('span', { className: 'pk-bagx-count', text: devMode ? '×999' : `×${machineCount(regionState, m.slug)}` }),
        ],
      }));
    }
    return machineRows.get(m.slug);
  }

  function renderContent() {
    if (activeTab === 'tms') {
      // Built once so the search box keeps focus and its text while the list filters.
      if (!tmPocket) {
        tmPocket = buildTmPocket(db, regionState, {
          devMode,
          tmState,
          machineRow,
          onList: (moves) => setRows(moves.map((m) => ({ key: `tm:${m.slug}`, node: machineRow(m), info: () => machineInfo(m) }))),
        });
      } else {
        setRows([...tmPocket.querySelectorAll('[data-pk-tm]')].map((node) => {
          const m = db.moves[node.dataset.pkTm];
          return { key: `tm:${m.slug}`, node, info: () => machineInfo(m) };
        }));
      }
      contentEl.replaceChildren(tmPocket);
      return;
    }
    let next;
    if (activeTab === 'hms') {
      next = (getRules(db).hms || []).map((hm) => {
        const open = isHmUnlocked(regionState, hm);
        const state = open ? '쓸 수 있어요' : `배지 ${hm.unlockBadge}개를 모으면 열려요`;
        const key = `hm:${hm.id}`;
        return {
          key,
          node: bagRow(key, {
            icon: pocketIcon('hms'),
            name: `${hm.code} ${hm.nameKo}`,
            tail: [el('span', { className: `pk-bagx-state ${open ? 'is-on' : ''}`, text: state })],
          }),
          info: () => ({
            icon: pocketIcon('hms'),
            title: `${hm.code} ${hm.nameKo}`,
            meta: [state],
            text: hm.fieldEffectKo || '',
            note: '기술 칸을 쓰지 않아요. 배지를 모으고 이야기를 진행하면 저절로 열려요.',
          }),
        };
      });
    } else {
      next = Object.keys(regionState?.bag || {})
        .map((slug) => ({ slug, item: getItem(db, slug), count: bagCount(slug) }))
        .filter(({ item, count }) => item && count > 0 && matchesPocket(item))
        .map(({ slug, item, count }) => ({
          key: `item:${slug}`,
          node: bagRow(`item:${slug}`, {
            icon: itemImg(item, 30),
            name: item.nameKo || slug,
            tail: [slug === EXP_SHARE
              ? el('span', { className: `pk-bagx-state ${expShareOn() ? 'is-on' : ''}`, text: expShareOn() ? '켜짐' : '꺼짐' })
              : el('span', { className: 'pk-bagx-count', text: `×${count}` })],
          }),
          info: () => itemInfo(item),
        }));
    }
    contentEl.replaceChildren(...(next.length
      ? next.map((row) => row.node)
      : [el('div', { className: 'pk-empty', text: '이 주머니는 비어 있어요.' })]));
    setRows(next);
  }

  // --- Description bar --------------------------------------------------------

  function toggleExpShare() {
    regionState.expShareOff = expShareOn();
    onChange();
    renderContent();
    chosen()?.node.focus({ preventScroll: true });
  }

  function itemInfo(item) {
    const { slug } = item;
    const meta = [item.category];
    if (!isUsableItem(db, item) && ['balls', 'battle'].includes(item.pocket)) meta.push('배틀용');
    if (Number(item.sellPrice) > 0) meta.push(`팔 때 ${formatMoney(item.sellPrice)}`);
    const acts = [];
    if (typeof onUseItem === 'function' && isUsableItem(db, item)) {
      acts.push({ id: 'use', text: slug === 'town-map' ? '타운맵을 본다' : '사용한다', run: () => (isTargetedItem(db, item) ? openPicker({ kind: 'use', slug }) : onUseItem(slug, null, null)) });
    }
    if (typeof onChange === 'function' && isHoldable(item)) {
      acts.push({ id: 'give', text: '건네준다', run: () => openPicker({ kind: 'give', slug }) });
    }
    let text = item.effectKo || '설명이 없는 도구예요.';
    if (slug === EXP_SHARE) {
      meta.length = 0; // the row tells 켜짐 / 꺼짐
      text = expShareOn() ? '배틀에 나가지 않은 포켓몬도 경험치를 절반 받아요.' : '배틀에 나간 포켓몬만 받는 대신, 경험치를 조금 더 많이 받아요.';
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
      text: String(m.descKo || '').split(' | ')[1] || '', // the first half repeats `meta`
      note: devMode ? '개발자 모드 · 몇 번이든 가르칠 수 있어요.' : '가르치면 1개가 줄어들어요.',
      acts: typeof onTeachMove === 'function' ? [{ id: 'teach', text: '가르친다', run: () => openPicker({ kind: 'teach', slug: m.slug }) }] : [],
    };
  }

  /** Below the list: the chosen item's description, or the question of the open party choice. */
  function renderDetail() {
    if (picker) {
      const name = (picker.kind === 'teach' ? db.moves[picker.slug] : getItem(db, picker.slug))?.nameKo || picker.slug;
      detailEl.replaceChildren(
        ptSay(`${withJosa(name, '을', '를')} ${ASK[picker.kind]}`),
        ptRound('돌아가기', { dataset: { pkBagAct: 'cancel' }, onClick: closePicker }),
      );
      return;
    }
    const info = chosen()?.info() || { icon: pocketIcon(activeTab), title: nameEl.textContent, text: rows.length ? '' : '비어 있어요.' };
    detailEl.replaceChildren(el('div', { className: 'pk-bagx-about pk-pt-win' }, [
      el('span', { className: 'pk-bagx-pad' }, [info.icon]),
      el('div', { className: 'pk-bagx-detail-body pk-pt-scroll' }, [
        el('div', { className: 'pk-bagx-detail-head' }, [el('strong', { text: info.title }), ...(info.badges || [])]),
        info.meta?.length ? el('span', { className: 'pk-bagx-detail-meta', text: info.meta.filter(Boolean).join(' · ') }) : null,
        info.text ? el('span', { className: 'pk-bagx-detail-text', text: info.text }) : null,
        info.note ? el('span', { className: 'pk-bagx-detail-note', text: info.note }) : null,
      ].filter(Boolean)),
    ]));
  }

  // --- Party choice -----------------------------------------------------------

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
    closePicker();
    renderContent();
    renderRecent();
    notice(`${monName(db, mon)}에게 ${withJosa(getItem(db, slug)?.nameKo || slug, '을', '를')} 건네줬어요.${back ? ` ${withJosa(back, '은', '는')} 가방에 넣었어요.` : ''}`);
    onChange();
  }

  /** What the open choice means for one party member: { ok, label, run }. */
  function pickFor(mon, idx) {
    const { kind, slug, recent } = picker;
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
    const hint = getTargetHint(db, mon, getItem(db, slug), regionState);
    // The HP numbers are already on the card.
    return { ok: hint.ok, label: hint.label.startsWith('HP ') ? '' : hint.label, run: () => onUseItem(slug, idx, mon, recent ? { recent: true } : undefined) };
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
    const party = getParty(regionState);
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
    pickerEl.scrollTop = 0;
  }

  /** The last used item, one tap away in every pocket; its choice stays open while the same item is used again. */
  function renderRecent() {
    const slug = regionState?.recentItem;
    const item = slug ? getItem(db, slug) : null;
    recentEl.hidden = Boolean(picker) || !item || bagCount(slug) <= 0 || !isUsableItem(db, item) || typeof onUseItem !== 'function';
    if (recentEl.hidden) return;
    const targeted = isTargetedItem(db, item);
    recentEl.replaceChildren(
      itemImg(item, 30),
      el('span', { className: 'pk-bagx-recent-name' }, [
        el('small', { text: '마지막에 쓴 도구' }),
        el('strong', { text: `${item.nameKo} ×${bagCount(slug)}` }),
      ]),
      ptButton('또 사용한다', {
        dataset: { pkBagRecent: slug },
        onClick: () => {
          if (!targeted) onUseItem(slug, null, null, { recent: true });
          else openPicker({ kind: 'use', slug, recent: true });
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

  renderPocket();
  renderContent();
  renderRecent();
  if (recentOpen && !recentEl.hidden && isTargetedItem(db, getItem(db, regionState.recentItem))) {
    picker = { kind: 'use', slug: regionState.recentItem, recent: true };
    renderPicker();
    renderDetail();
  }
  return modal.backdrop;
}

// ---------------------------------------------------------------------------
// Battle bag
// ---------------------------------------------------------------------------

const BATTLE_POCKETS = [
  ['balls', '볼', ['ball']],
  ['medicine', '회복', ['heal', 'revive', 'pp']],
  ['battle', '배틀', ['boost', 'side', 'flee']],
];

/**
 * The bag inside the battle controls. It lists only what works against this opponent (`isBattleItem`), so a trainer
 * battle has no ball pocket. One tap on a row uses the item (medicine: on a Pokémon chosen next). `items` = item data + `slug`, `count`.
 */
export function buildBattleBag({ battle, items, tab, busy = false, recentSlug, onTab, onUse, onBack }) {
  const usable = items.filter((item) => isBattleItem(battle, item));
  const pockets = BATTLE_POCKETS.filter(([id]) => id !== 'balls' || battle?.catchable === true);
  const [activeId, , kinds] = pockets.find(([id]) => id === tab) || pockets[0];
  const shown = usable.filter((item) => kinds.includes(battleItemKind(item)));

  const hint = !shown.length ? '다른 주머니를 골라 주세요.'
    : activeId === 'medicine' ? '도구를 누르고, 쓸 포켓몬을 골라 주세요.' : '도구를 누르면 바로 써요.';
  const descEl = el('p', { className: 'pk-bag-desc', text: hint });
  const describe = (item) => { descEl.textContent = item?.effectKo ? `${item.nameKo} · ${item.effectKo}` : hint; };

  // The item used last in a battle, one tap away in every pocket.
  const recent = usable.find((item) => item.slug === recentSlug);

  return el('div', { className: 'pk-subctrl pk-pt pk-bagb' }, [
    ptHead('가방', {
      onBack,
      extra: el('div', { className: 'pk-bag-tabs' }, pockets.map(([id, label]) => el('button', {
        type: 'button',
        className: id === activeId ? 'is-active' : '',
        'aria-pressed': String(id === activeId),
        dataset: { pkBattlePocket: id },
        onClick: () => onTab(id),
      }, [pocketIcon(id), el('span', { text: label })]))),
    }),
    el('div', { className: 'pk-bag-frame' }, [
      el('div', { className: 'pk-bag-list pk-pt-scroll' }, shown.length
        ? shown.map((item) => el('button', {
          type: 'button',
          className: 'pk-bag-item',
          disabled: busy,
          dataset: { pkBattleItem: item.slug },
          onClick: () => onUse(item.slug),
          onMouseEnter: () => describe(item),
          onMouseLeave: () => describe(null),
          onFocus: () => describe(item),
          onBlur: () => describe(null),
        }, [
          itemImg(item, 24),
          el('span', { className: 'pk-bag-info' }, [
            el('strong', { text: item.nameKo || item.slug }),
            el('span', { className: 'pk-bag-eff', text: item.effectKo || item.category || '' }),
          ]),
          el('span', { className: 'pk-bag-qty', text: `×${item.count}` }),
        ]))
        : [el('p', { className: 'pk-ctrl-empty', text: '이 칸에 사용할 수 있는 도구가 없어요.' })]),
    ]),
    el('div', { className: 'pk-bag-foot' }, [
      descEl,
      recent ? ptButton('', {
        cls: 'pk-bag-recent',
        disabled: busy,
        title: '최근에 쓴 도구 바로 쓰기',
        'aria-label': `최근 ${recent.nameKo} ×${recent.count}`,
        dataset: { pkBagRecent: recent.slug },
        onClick: () => onUse(recent.slug),
      }, [itemImg(recent, 20), el('span', {}, ['최근 ', el('i', { text: `${recent.nameKo} ` }), `×${recent.count}`])]) : null,
    ]),
  ]);
}
