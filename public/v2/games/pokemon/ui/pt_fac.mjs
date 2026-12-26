// Shop and facility windows: the counter (person, talk window, wallet), square tabs, the bag-like shop list with
// its detail window, and the party choice. Styles: pt_fac_style.mjs.

import { el, formatMoney, getMoney, getParty, isEggMon, itemImg, lvText, makeImg, createNotice, qtyPicker } from './menu_kit.mjs';
import { createPtModal, ptButton, ptFacts, ptMenu, ptSay } from './pt_kit.mjs';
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
 * runs only when another tab is pressed.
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
 * The list of a shop and the window below it. A row is `{ key, icon(size), name, unit, count(), max(), meta?(),
 * text, tip, badges?, sec?, data, btnData, gone?() }`: `unit` is the price of one, `count()` how many the player
 * has, `max()` how many can be traded now. Choosing a row shows its description, the amount picker and the one
 * button (`산다` / `판다`). `onTrade(row, qty, total, done)` trades; `done(ok)` puts the amount back to 1.
 * `price(n)` writes an amount (money by default, BP elsewhere), `short` is said when nothing can be traded (a text, or `(row)` → text), `single` trades one at a time without the picker.
 * Returns `{ node, listEl, detailEl, row(entry), set(rows), adopt(rows), sync() }`.
 */
export function shopPane({ sell = false, enabled = true, empty = '', onTrade, label = '물건', price = formatMoney, single = false, verb = sell ? '판다' : '산다', short = '돈이 모자라요' }) {
  const listEl = el('div', { className: 'pk-shopx-list pk-pt-scroll', role: 'listbox', 'aria-label': label });
  const detailEl = el('div', { className: 'pk-shopx-detail pk-pt-win' });
  let rows = [];
  let current = null;
  let picker = null;
  let fitted = null; // what the room was measured for: the rows and the width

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
      onClick: () => select(entry),
      onFocus: () => select(entry),
    }, [el('span', { className: 'pk-shopx-ico' }, [entry.icon(30)]), el('span', { className: 'pk-shopx-name', text: entry.name }), entry.priceEl, entry.countEl]);
    paintRow(entry);
    return entry.node;
  }

  function paintRow(entry) {
    entry.priceEl.textContent = price(entry.unit);
    const n = entry.count();
    entry.countEl.textContent = n > 0 ? `×${n}` : '';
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
    if (!width || (fitted?.rows === rows && fitted.width === width)) return;
    fitted = { rows, width };
    const ruler = el('div', { className: 'pk-shopx-ruler', 'aria-hidden': 'true', style: { width: `${width}px` } }, rows.map((entry) => aboutOf(entry, el('span', { className: 'pk-shopx-meta' }, ptFacts(metaKo(entry))))));
    detailEl.append(ruler);
    const room = Math.max(0, ...[...ruler.children].map((n) => n.offsetHeight));
    ruler.remove();
    detailEl.style.setProperty('--about', `${Math.min(room, aboutMax())}px`);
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
      onClick: () => {
        const qty = picker.qty();
        if (entry.max() >= qty) onTrade(entry, qty, entry.unit * qty, (ok = true) => { if (ok && current === entry && picker?.qty() === qty) picker.reset(); sync(); });
      },
    });
    const mine = qtyPicker({
      label: `${entry.name} 개수`,
      allLabel: sell ? '전부' : '최대',
      max: entry.max,
      onChange: (n) => {
        const ok = entry.max() >= n;
        const shortKo = typeof short === 'function' ? short(entry) : short;
        btn.disabled = !enabled || !ok;
        sum.classList.toggle('is-short', !ok);
        sum.textContent = !ok && !sell ? (n > 1 ? `${price(entry.unit * n)} · ${shortKo}` : shortKo) : single ? price(entry.unit) : `${sell ? '받는 돈' : '합계'} ${price(entry.unit * n)}`;
      },
    });
    picker = mine;
    entry.metaEl = meta;
    detailEl.replaceChildren(
      el('span', { className: 'pk-shopx-pad' }, [entry.icon(48)]),
      aboutOf(entry, meta),
      el('div', { className: 'pk-shopx-pay' }, [single ? null : mine.node, el('div', { className: 'pk-shopx-go' }, [sum, btn])]),
    );
    paintMeta(entry);
  }

  const metaKo = (entry) => [`${sell ? '파는 값' : '값'} ${price(entry.unit)}`, `가진 수 ${entry.count()}`, entry.meta?.()].filter(Boolean).join(' · ');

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

  return { node: el('div', { className: 'pk-shopx' }, [listEl, detailEl]), listEl, detailEl, row, set, adopt, sync, chosen: () => current };
}

/** Row of `shopPane` for a bag item. */
export function shopItemRow(rs, item, { unit, max, sell = false, tip = '', sec = '', data, btnData, text } = {}) {
  const count = () => Number(rs?.bag?.[item.slug] || 0);
  return {
    key: item.slug,
    icon: (size) => itemImg(item, size),
    name: item.nameKo || item.slug,
    unit,
    count,
    max: max || (sell ? count : () => Math.floor(getMoney(rs) / unit)),
    text: text ?? (item.effectKo || ''),
    tip,
    sec,
    data,
    btnData,
    gone: sell ? () => count() <= 0 : null,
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
