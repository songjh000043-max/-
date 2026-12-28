// Shop and facility windows: the counter (person, talk window, wallet), square tabs, the bag-like shop list with
// its detail window, and the party choice. Styles: pt_fac_style.mjs.

import { fullKo, machineCount, TM_PRICE } from '../engine/machines.mjs';
import { withJosa } from '../engine/story.mjs';
import { el, formatMoney, getMoney, getParty, isEggMon, itemImg, lvText, makeImg, createNotice, QTY_MAX, qtyPicker, scrollChildIntoView, tapOnce } from './menu_kit.mjs';
import { discIcon, findByWords, searchWords } from './pt_bag.mjs';
import { createPtModal, ptButton, ptCategory, ptFacts, ptMenu, ptSay, ptType } from './pt_kit.mjs';
import { partyCard } from './pt_party.mjs';

/** `createPtModal` on the slate floor of the facilities. `cls` adds the screen's own class to the panel. */
export function facModal({ cls = '', ...options }) {
  return createPtModal({ cls: `pk-fx ${cls}`.trim(), ...options });
}

/**
 * Whom to talk to, one line for each: the face, the name and where that person is, and at the end what is waiting there.
 * `rows` = `{ id, sprite, nameKo, placeKo, noteKo, fresh }` (`fresh`: something new can be had); `onPick(id)`. Returns the backdrop.
 */
export function facPeople(rows, { title, onPick, onClose }) {
  return facModal({
    cls: 'pk-fx-people',
    name: 'arrival',
    title,
    size: 'pk-modal-sm',
    onClose,
    bodyChildren: [el('div', { className: 'pk-fx-whos', role: 'group', 'aria-label': title }, rows.map((p) => el('button', {
      type: 'button', className: 'pk-fx-who', dataset: { pkDestination: p.id }, onClick: () => onPick(p.id),
    }, [
      makeImg(p.sprite, '', { size: 40, pixel: true }),
      el('span', {}, [el('strong', { text: p.nameKo }), el('small', { text: p.placeKo })]),
      p.noteKo ? el('em', { className: p.fresh ? 'is-new' : '', text: p.noteKo }) : null,
    ])))],
  }).backdrop;
}

/** The plate of what was just handed over: its pictures and one line beside them. It is read out by itself. */
export const facGot = (pictures, text, props = {}) => el('div', { role: 'status', ...props, className: `pk-fx-got pk-pt-win ${props.className || ''}`.trim() }, [...pictures.filter(Boolean), el('strong', { text })]);

/** Small white window with one figure in it: money, points, BP. Returns `{ node, set(text) }`. */
export function ptCoin(text = '', props = {}) {
  const node = el('span', { ...props, className: `pk-fx-coin pk-pt-win ${props.className || ''}`.trim(), text });
  return { node, set: (next) => { node.textContent = next; } };
}

/**
 * The counter of a facility: the person, one sentence in the talk window, and what the player has beside it.
 * `sprite` is an asset path (none: only the window). Returns `{ node, say(text), line }`.
 */
export function facCounter({ sprite = '', name = '', line = '', coins = [] }) {
  const say = ptSay(line, { dataset: { pkFacSay: '1' } });
  const lineEl = say.firstChild;
  lineEl.classList.add('pk-fac-line');
  const node = el('div', { className: 'pk-fx-top' }, [
    sprite ? el('span', { className: 'pk-fx-npc' }, [makeImg(sprite, name, { pixel: true })]) : el('span'),
    say,
    coins.length ? el('div', { className: 'pk-fx-wallet' }, coins.map((coin) => coin.node || coin)) : null,
  ]);
  return { node, line: lineEl, say: (text) => { if (text) lineEl.textContent = text; } };
}

/**
 * Square tabs, the pockets of the battle bag: `tabs` = [id, text, props?]. Returns `{ node, set(id) }`; `onPick(id)`
 * runs only when another tab is pressed. `set(null)` leaves none of them on, and then every one can be pressed.
 */
export function ptTabs(label, tabs, active, onPick, { data = 'pkTab', cls = '' } = {}) {
  let current = active;
  const buttons = tabs.filter(Boolean).map(([id, text, props = {}]) => el('button', {
    type: 'button',
    role: 'tab',
    ...props,
    className: `pk-pt-tab ${props.className || ''}`.trim(),
    dataset: { [data]: id, ...(props.dataset || {}) },
    text,
    onClick: () => {
      if (current === id) return;
      set(id);
      onPick?.(id);
    },
  }));
  function set(id) {
    current = id;
    buttons.forEach((btn) => {
      const on = btn.dataset[data] === String(id);
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', String(on));
    });
  }
  set(active);
  return { node: el('div', { className: `pk-pt-tabs ${cls}`.trim(), role: 'tablist', 'aria-label': label }, buttons), set };
}

/**
 * Party choice of a facility: the slots of the party screen. `check(mon, idx)` → `{ ok, label }`; the label takes the
 * place of the HP numbers.
 */
export function facPartyPicker(db, rs, { check, selected = -1, onPick, label = '지닌 포켓몬' } = {}) {
  const party = getParty(rs);
  if (!party.length) return el('div', { className: 'pk-empty', text: '지닌 포켓몬이 없어요.' });
  return el('div', { className: 'pk-fx-party pk-ptx pk-ptp' }, [el('div', { className: 'pk-ptx-grid pk-fac-party', role: 'group', 'aria-label': label }, Array.from({ length: 6 }, (_, idx) => {
    const mon = party[idx];
    if (!mon) return partyCard(db, null, { idx });
    const res = check ? check(mon, idx) : { ok: !isEggMon(mon), label: isEggMon(mon) ? '알' : lvText(mon) };
    const card = partyCard(db, mon, {
      idx,
      tag: 'button',
      open: idx === selected,
      cls: `pk-target-card ${res.label ? 'has-hint' : ''} ${idx === selected ? 'is-active is-picked' : ''}`,
      props: { type: 'button', disabled: !res.ok, 'aria-pressed': String(idx === selected), dataset: { pkFacPick: idx }, onClick: () => onPick?.(idx) },
    });
    if (res.label) {
      card.append(el('span', { className: 'pk-fx-hint', text: res.label }));
      card.setAttribute('aria-label', `${card.getAttribute('aria-label')}, ${res.label}`);
    }
    return card;
  }))]);
}

/** Most room kept for a description. On a short phone three lines: more would hide the button of every row for the sake of a few. */
const aboutMax = () => (window.innerHeight < 700 ? 104 : 152);

/**
 * What whoever stands behind the counter says while something is bought or sold: `pick` a row, `count` = another amount of it, `paid`.
 * `money` = the sum in words, `single` = one at a time. `shop` = a clerk, `elder` = somebody older than the player.
 */
const COUNTER_SAYS = {
  shop: {
    pick: ({ name, money, single, once, sell, broke, full }) => `${withJosa(name, '이군요', '군요')}! 하나에 ${sell ? `${withJosa(money, '으로', '로')} 쳐 드리겠습니다` : `${money}입니다`}. ${
      broke ? '돈이 부족하시군요!' : full ? (once ? '이미 가지고 계시네요!' : '더는 가지고 다니실 수 없어요!') : sell ? '몇 개 파시겠습니까?' : single ? '드릴까요?' : '몇 개 드릴까요?'}`,
    count: ({ name, n, money, sell }) => (sell ? `${name} ${n}개, 모두 ${withJosa(money, '으로', '로')} 쳐 드리겠습니다.` : `${name} ${n}개, 합계 ${money}입니다.`),
    paid: ({ name, n, money, sell }) => (sell ? `${name} ${n}개, 여기 ${money} 드리겠습니다. 감사합니다!` : '네, 여기 있습니다. 대단히 감사합니다!'),
  },
  elder: {
    pick: ({ name, money, broke, full }) => `${withJosa(name, '이구나', '구나')}! 하나에 ${money}이란다. ${broke ? '돈이 모자라는구나!' : full ? '더는 못 들고 가겠구나!' : '몇 개 줄까?'}`,
    count: ({ name, n, money }) => `${name} ${n}개면 모두 ${money}이란다.`,
    paid: () => '자, 여기 있다. 고맙구나!',
  },
};

/**
 * The list of a shop and the window below it. A row is `{ key, icon(size), name, unit, count(), max(), meta?(),
 * text, tip, badges?, sec?, data, btnData, gone?(), full?(), once? }` (`once`: a TM, had once and for good): `unit` is the price of one, `count()` how many the player
 * has, `max()` how many can be traded now. Choosing a row shows its description, the amount picker and the one
 * button (`산다` / `판다`). `onTrade(row, qty, total, done)` trades; `done(ok)` puts the amount back to 1.
 * `price(n)` writes an amount (money by default, BP elsewhere), `short` is said when nothing can be traded (a text, or `(row)` → text; without one the bag is full, `full()`, or the money is short), `single` trades one at a time without the picker.
 * `room()`: the rows the description keeps room for, when more can come than are listed now. An entry with `floor` says on which floor it is sold.
 * `voice` = how the person at the counter of the window talks about it (`COUNTER_SAYS`; null = not at all). `done(ok, moreKo)` adds a sentence to the thanks.
 * Returns `{ node, listEl, detailEl, row(entry), set(rows), adopt(rows), sync(), chosen(), qty(), pick(entry, qty) }`.
 */
export function shopPane({ sell = false, enabled = true, empty = '', onTrade, label = '물건', price = formatMoney, single = false, verb = sell ? '판다' : '산다', short = '', room, voice = 'shop' }) {
  const listEl = el('div', { className: 'pk-shopx-list pk-pt-scroll', role: 'listbox', 'aria-label': label });
  const detailEl = el('div', { className: 'pk-shopx-detail pk-pt-win' });
  let rows = [];
  let current = null;
  let picker = null;
  let quiet = false; // the amount goes back by itself: nothing to say about it
  let fitted = null; // what the room was measured for: the rows and the width

  /** The sentence of the person at the counter, null where nobody stands there. */
  const talkEl = () => (voice && listEl.closest('[data-pk-modal]')?.querySelector('[data-pk-fac-say] .pk-fac-line')) || null;
  function talk(kind, entry, n = 1, moreKo = '') {
    const line = talkEl();
    if (!line) return;
    const none = !sell && entry.max() < 1;
    const full = none && Boolean(entry.full?.());
    const text = COUNTER_SAYS[voice][kind]({ name: entry.name, n, money: price(entry.unit * n), single: single || entry.once, once: entry.once, sell, full, broke: none && !full && !short });
    line.textContent = [text, moreKo].filter(Boolean).join(' ');
  }

  function row(entry) {
    if (entry.node) return entry.node;
    entry.priceEl = el('span', { className: 'pk-shopx-price' });
    entry.countEl = el('span', { className: 'pk-shopx-count' });
    entry.node = el('button', {
      type: 'button',
      role: 'option',
      className: 'pk-shopx-row',
      'aria-selected': 'false',
      dataset: entry.data,
      onClick: () => { select(entry); talk('pick', entry); },
      onFocus: () => select(entry),
    }, [el('span', { className: 'pk-shopx-ico' }, [entry.icon(30)]), el('span', { className: 'pk-shopx-name', text: entry.name }), entry.floor ? el('span', { className: 'pk-shopx-floor', text: entry.floor }) : null, entry.priceEl, entry.countEl]);
    paintRow(entry);
    return entry.node;
  }

  function paintRow(entry) {
    entry.priceEl.textContent = price(entry.unit);
    const n = entry.count();
    entry.countEl.textContent = n > 0 ? (entry.once ? '있음' : `×${n}`) : '';
  }

  function select(entry) {
    if (current === entry) return;
    current = entry || null;
    for (const r of rows) {
      r.node?.classList.toggle('is-peek', r === current);
      r.node?.setAttribute('aria-selected', String(r === current));
    }
    paintDetail();
  }

  const aboutOf = (entry, meta) => el('div', { className: 'pk-shopx-about' }, [
    el('div', { className: 'pk-shopx-head' }, [el('strong', { text: entry.name }), entry.badges ? el('span', { className: 'pk-shopx-types' }, entry.badges()) : null]),
    meta,
    entry.text ? el('span', { className: 'pk-shopx-text', text: entry.text }) : null,
    entry.tip ? el('span', { className: 'pk-shopx-tip', text: entry.tip }) : null,
  ]);

  /** Keeps the room of the longest description, so the button stays where it is whichever row is chosen. */
  function fit() {
    const width = detailEl.querySelector('.pk-shopx-about')?.clientWidth;
    const all = room?.() || rows;
    if (!width || (fitted?.rows === all && fitted.width === width)) return;
    fitted = { rows: all, width };
    // Only the longest texts can be the tallest; a counter has hundreds.
    const length = (entry) => (entry.text?.length || 0) + (entry.tip ? entry.tip.length + 20 : 0);
    const longest = all.length > 24 ? [...all].sort((a, b) => length(b) - length(a)).slice(0, 16) : all;
    const ruler = el('div', { className: 'pk-shopx-ruler', 'aria-hidden': 'true', style: { width: `${width}px` } }, longest.map((entry) => aboutOf(entry, el('span', { className: 'pk-shopx-meta' }, ptFacts(metaKo(entry))))));
    detailEl.append(ruler);
    const tallest = Math.max(0, ...[...ruler.children].map((n) => n.offsetHeight));
    ruler.remove();
    detailEl.style.setProperty('--about', `${Math.min(tallest, aboutMax())}px`);
  }
  if (typeof ResizeObserver === 'function') new ResizeObserver(fit).observe(detailEl);

  function paintDetail() {
    picker = null;
    const entry = current;
    if (!entry) {
      detailEl.replaceChildren();
      return;
    }
    const meta = el('span', { className: 'pk-shopx-meta' });
    const sum = el('span', { className: 'pk-shopx-sum' });
    const btn = ptButton(verb, {
      tone: 'main',
      dataset: entry.btnData,
      onClick: tapOnce(() => {
        const qty = picker.qty();
        if (entry.max() < qty) return;
        const before = talkEl()?.textContent;
        onTrade(entry, qty, entry.unit * qty, (ok = true, moreKo = '') => {
          quiet = true;
          if (ok && current === entry && picker?.qty() === qty) picker.reset();
          sync();
          quiet = false;
          // A counter with thanks of its own has said them already.
          if (ok && talkEl()?.textContent === before) talk('paid', entry, qty, moreKo);
        });
      }),
    });
    let said = 1;
    const mine = qtyPicker({
      label: `${entry.name} 개수`,
      allLabel: sell ? '전부' : '최대',
      max: entry.max,
      onChange: (n) => {
        if (n !== said && !quiet) talk('count', entry, n);
        said = n;
        const ok = entry.max() >= n;
        const shortKo = (entry.once && entry.full() ? fullKo(entry.key) : '') || (typeof short === 'function' ? short(entry) : short) || (entry.full?.() ? fullKo(entry.key) : '돈이 모자라요');
        btn.disabled = !enabled || !ok;
        sum.classList.toggle('is-short', !ok);
        sum.textContent = !ok && !sell ? (n > 1 ? `${price(entry.unit * n)} · ${shortKo}` : shortKo) : single || entry.once ? price(entry.unit) : `${sell ? '받는 돈' : '합계'} ${price(entry.unit * n)}`;
      },
    });
    picker = mine;
    entry.metaEl = meta;
    detailEl.replaceChildren(
      el('span', { className: 'pk-shopx-pad' }, [entry.icon(48)]),
      aboutOf(entry, meta),
      el('div', { className: 'pk-shopx-pay' }, [single || entry.once ? null : mine.node, el('div', { className: 'pk-shopx-go' }, [sum, btn])]),
    );
    paintMeta(entry);
  }

  const metaKo = (entry) => [`${sell ? '파는 값' : '값'} ${price(entry.unit)}`, entry.once ? '' : `가진 수 ${entry.count()}`, entry.meta?.()].filter(Boolean).join(' · ');

  function paintMeta(entry) {
    entry.metaEl?.replaceChildren(...ptFacts(metaKo(entry)).filter(Boolean));
  }

  /** Takes over rows drawn by someone else (a searched list): keeps the chosen one when it is still listed. */
  function adopt(next) {
    rows = next;
    const keep = rows.find((r) => r === current) || rows[0] || null;
    current = undefined;
    select(keep);
    fit();
  }

  function set(next) {
    const parts = [];
    for (const entry of next) {
      if (entry.sec) parts.push(el('p', { className: `pk-shopx-sec ${entry.data?.pkShopItem && /-mint$/.test(entry.key) ? 'pk-shop-mints' : ''}`.trim(), text: entry.sec }));
      parts.push(row(entry));
    }
    listEl.replaceChildren(...(parts.length ? parts : [el('div', { className: 'pk-empty', text: empty })]));
    adopt(next);
  }

  /** After money or the bag changed: counts, the amount picker, and rows that ran out. */
  function sync() {
    const left = rows.filter((entry) => !entry.gone?.());
    if (left.length !== rows.length) {
      const at = rows.indexOf(current);
      for (const entry of rows) if (!left.includes(entry)) entry.node?.remove();
      const next = left.includes(current) ? current : left[Math.min(at, left.length - 1)] || null;
      rows = left;
      if (!rows.length) listEl.replaceChildren(el('div', { className: 'pk-empty', text: empty }));
      if (next !== current) select(next);
    }
    for (const entry of rows) if (entry.node) paintRow(entry);
    if (current) paintMeta(current);
    picker?.sync();
  }

  /** Chooses `entry` again, with the amount it had, after the list was drawn anew. */
  function pick(entry, qty) {
    if (!rows.includes(entry)) return;
    select(entry);
    const box = picker.node.querySelector('[data-pk-qty="input"]');
    box.value = String(qty);
    box.dispatchEvent(new Event('input')); // the picker takes an amount as if it was typed
  }

  return { node: el('div', { className: 'pk-shopx' }, [listEl, detailEl]), listEl, detailEl, row, set, adopt, sync, chosen: () => current, qty: () => picker?.qty() || 1, pick };
}

/** Row of `shopPane` for a bag item. */
export function shopItemRow(rs, item, { unit, max, sell = false, tip = '', sec = '', data, btnData, text } = {}) {
  const count = () => Number(rs?.bag?.[item.slug] || 0);
  return {
    key: item.slug,
    words: searchWords(item),
    icon: (size) => itemImg(item, size, { lazy: true }),
    name: item.nameKo || item.slug,
    unit,
    count,
    max: max || (sell ? count : () => Math.min(Math.floor(getMoney(rs) / unit), QTY_MAX - count())),
    full: () => count() >= QTY_MAX,
    text: text ?? (item.effectKo || ''),
    tip,
    sec,
    data,
    btnData,
    gone: sell ? () => count() <= 0 : null,
  };
}

/** Row of `shopPane` for a TM (`tm` = its move); `tip()` is the last line of the description. */
export function shopMachineRow(db, rs, move, { tip } = {}) {
  const count = () => machineCount(rs, move.slug);
  const name = move.nameKo || move.slug;
  return {
    key: `tm-${move.slug}`, // a move and an item can have the same slug
    tm: move.slug,
    words: [...searchWords(move), `기술머신 ${name}`],
    icon: () => discIcon(move.type),
    name,
    unit: TM_PRICE,
    count,
    once: true,
    max: () => (count() < 1 && getMoney(rs) >= TM_PRICE ? 1 : 0),
    full: () => count() > 0,
    badges: () => [ptType(db, move.type), ptCategory(move.category)],
    meta: () => `위력 ${move.power || '-'} · 명중 ${move.accuracy ?? '-'} · PP ${move.pp ?? '-'}`,
    text: String(move.descKo || '').split(' | ')[1] || '',
    get tip() { return tip?.() || ''; },
    data: { pkTm: move.slug },
    btnData: { pkBuyTm: move.slug },
  };
}

/**
 * The search of a department store: one box below the floor tabs that looks through every floor. The first letter puts the found goods in
 * the place of the floor (`paneEl`) and switches the floor tabs off (`tabs.set(null)`); an empty box brings the floor back (`onLeave()`).
 * `goods()` = `[[floor, entries], …]`, what is sold to the player now; `onTrade` as in `shopPane`; `links` = `{ words, floor, icon, text, data, onPick }`,
 * a line that leads to a counter whose goods are not in the list. Returns `{ node, clear() }`; call `clear()` when a floor tab is pressed.
 */
export function storeSearch({ goods, links = [], tabs, paneEl, say, onTrade, onLeave }) {
  let all = []; // everything on sale, each thing once
  let searching = false;
  let width = 0;
  let tall = 0;
  const pane = shopPane({ label: '찾은 물건', empty: '그런 이름의 도구는 이 백화점에 없어요.', onTrade, room: () => all });
  pane.node.classList.add('pk-fac-stock', 'pk-fx-found');
  const input = el('input', {
    type: 'search',
    className: 'pk-input',
    placeholder: '백화점에서 도구 찾기',
    'aria-label': '백화점에서 도구 찾기',
    dataset: { pkStoreSearch: '1' },
    onInput: () => {
      if (input.value.trim()) {
        if (!searching) begin();
        show();
      } else if (searching) {
        searching = false;
        onLeave();
      }
    },
  });

  function begin() {
    searching = true;
    const seen = new Set();
    all = goods().flatMap(([floor, entries]) => entries.map((entry) => Object.assign(entry, { floor })))
      .filter((entry) => !seen.has(entry.key) && seen.add(entry.key));
    tabs.set(null);
    paneEl.replaceChildren(pane.node);
    say('찾으시는 물건을 모아 봤어요.');
    measure();
    keepRoom();
  }

  /** The room of the window below the list, taken from any one thing: it stays when nothing is found. */
  function measure() {
    width = pane.node.offsetWidth;
    tall = 0;
    pane.detailEl.style.minHeight = '';
    pane.set(all.slice(0, 1));
  }

  function show() {
    const found = new Set(findByWords([...all, ...links], input.value));
    pane.set(all.filter((entry) => found.has(entry)));
    const ways = links.filter((link) => found.has(link)).map((link) => el('button', {
      type: 'button', role: 'option', 'aria-selected': 'false', className: 'pk-shopx-row', dataset: link.data, onClick: link.onPick,
    }, [el('span', { className: 'pk-shopx-ico' }, [link.icon()]), el('span', { className: 'pk-shopx-name', text: link.text }), el('span', { className: 'pk-shopx-floor', text: link.floor })]));
    if (ways.length) {
      pane.listEl.querySelector('.pk-empty')?.remove();
      pane.listEl.append(...ways);
    }
    pane.listEl.scrollTop = 0;
    keepRoom();
  }

  function keepRoom() {
    if (pane.chosen()) tall = Math.max(tall, pane.detailEl.offsetHeight);
    pane.detailEl.style.minHeight = tall ? `${tall}px` : '';
  }

  new ResizeObserver(() => {
    if (!searching || !pane.node.offsetWidth || pane.node.offsetWidth === width) return;
    const [entry, qty, top] = [pane.chosen(), pane.qty(), pane.listEl.scrollTop];
    measure();
    keepRoom();
    show();
    pane.pick(entry, qty);
    pane.listEl.scrollTop = top;
    scrollChildIntoView(pane.listEl, entry?.node); // a phone has a lower list
  }).observe(pane.node);

  return {
    node: el('div', { className: 'pk-fx-find' }, [input]),
    clear() {
      input.value = '';
      searching = false;
    },
  };
}

/**
 * The one question window of the facilities: a sentence in the talk window, then the answers as commands (the last
 * one is the way out). `rows` = [text, props] as in `ptMenu`; `extra` nodes stand between them.
 */
export function facAsk({ name, title, say, extra = [], rows, label = title, onClose }) {
  return facModal({
    cls: 'pk-fx-ask',
    name,
    title,
    size: 'pk-modal-sm',
    onClose,
    bodyChildren: [ptSay(say, { dataset: { pkAskSay: '1' } }), ...extra.filter(Boolean), el('div', { className: 'pk-fx-acts' }, [ptMenu(label, rows)])],
  });
}

/** A sentence to read and one `확인` button. */
export function facTell({ name, title, say, extra = [], okData, onClose }) {
  const modal = facModal({
    cls: 'pk-fx-ask',
    name,
    title,
    size: 'pk-modal-sm',
    onClose,
    bodyChildren: [ptSay(say, { dataset: { pkAskSay: '1' } }), ...extra.filter(Boolean)],
  });
  modal.body.append(el('div', { className: 'pk-fx-acts' }, [ptButton('확인', { tone: 'main', cls: 'pk-fx-ok', dataset: okData, onClick: () => modal.close() })]));
  return modal;
}

export { createNotice };
