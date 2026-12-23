// Platinum parts shared by the party, bag, PC and detail screens (styles: pt_kit_style.mjs).
// Their colours are the game's own and stay the same in the light and the dark theme.

import { STATUS_META, assetUrl, createModal, el, getTypeKo, monHp } from './menu_kit.mjs';

const art = (rel) => `url("${assetUrl(rel)}")`;

/**
 * Head line of a screen inside the controls (moves, bag, switch): title on the left, `뒤로` always in the same place
 * on the right (no `onBack` = no way back). `extra` stands between them.
 */
export function ptHead(title, { note = '', extra = null, onBack } = {}) {
  return el('div', { className: 'pk-pt-head' }, [
    el('strong', { className: 'pk-pt-head-title', text: title }),
    note ? el('span', { className: 'pk-pt-head-note', text: note }) : null,
    extra,
    onBack ? ptButton('뒤로', { cls: 'pk-pt-back', onClick: onBack }) : null,
  ]);
}

/** Labelled on / off switch for the dark boards. */
export function ptSwitch(label, on, onToggle, { dataset, disabled = false } = {}) {
  return el('button', {
    type: 'button',
    role: 'switch',
    className: `pk-pt-switch ${on ? 'is-on' : ''}`,
    'aria-checked': String(on),
    disabled,
    dataset,
    onClick: onToggle,
  }, [el('span', { text: label }), el('i', { 'aria-hidden': 'true' })]);
}

/** `createModal` with Platinum colours below the common title bar. `cls` adds the screen's own class to the panel. */
export function createPtModal({ cls = '', ...options }) {
  const modal = createModal(options);
  modal.panel.classList.add('pk-pt', 'pk-pt-modal', ...cls.split(' ').filter(Boolean));
  return modal;
}

/** Window button. `tone`: '' (steel) | 'main' (teal) | 'warn' (red) | 'mint' | 'quiet'. */
export function ptButton(text, { tone = '', cls = '', ...props } = {}, children) {
  return el('button', {
    type: 'button',
    className: `pk-pt-btn ${tone ? `is-${tone}` : ''} ${cls}`.trim(),
    ...props,
  }, children || [text]);
}

/** White window with a double border: "포켓몬을 선택하세요." */
export function ptMessage(text, props = {}) {
  return el('div', { ...props, className: `pk-pt-msg ${props.className || ''}`.trim() }, [el('span', { text })]);
}

/** White window with one command per line and the ▶ cursor: the one menu window of the game. `rows`: [text, props]. */
export const ptMenu = (label, rows, { cls = '' } = {}) => el('div', { className: `pk-ptp-menu pk-pt-win ${cls}`.trim(), role: 'group', 'aria-label': label },
  rows.filter(Boolean).map(([text, props]) => el('button', { type: 'button', className: 'pk-ptp-cmd', text, ...props })));

/** The message window of the field: "포켓몬을 선택해 주세요." */
export const ptSay = (text, props = {}) => el('div', { className: 'pk-ptp-say pk-pt-talk', role: 'status', ...props }, [el('span', { text })]);

/** The blue round-cornered button: 돌아가기. */
export const ptRound = (text, props = {}) => el('button', { type: 'button', ...props, className: `pk-ptp-end pk-pt-round ${props.className || ''}`.trim(), text });

/**
 * `ptMenu` floating beside `anchor`, inside `host` (a positioned box: the modal panel). ▲▼ walk through it, a press
 * outside closes it and gives the focus back to `anchor`. Rows close it before they run, unless `keep: true` is in their
 * props. Returns `{ node, close, place }`; the screen's `pkEscape` should call `close()` (true when it was open).
 */
export function openPtMenu({ host, anchor, label, rows, cls = '', focus = true, onClose }) {
  let open = true;
  const node = ptMenu(label, rows.filter(Boolean).map(([text, { onClick, keep = false, ...props } = {}]) => [text, {
    ...props,
    onClick: (ev) => {
      if (!keep) close();
      onClick?.(ev);
    },
  }]), { cls: `pk-pt-float ${cls}`.trim() });

  function outside(ev) {
    if (node.contains(ev.target)) return;
    // The press on the anchor itself only closes: its click must not open the same menu again.
    if (node.isConnected && anchor?.contains(ev.target)) {
      const swallow = (click) => { if (anchor.contains(click.target)) { click.stopPropagation(); click.preventDefault(); } };
      document.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => document.removeEventListener('click', swallow, true), 600);
    }
    close();
  }

  function close() {
    if (!open) return false;
    open = false;
    document.removeEventListener('pointerdown', outside, true);
    const inside = node.contains(document.activeElement);
    node.remove();
    if (inside && anchor?.isConnected) anchor.focus?.({ preventScroll: true });
    onClose?.();
    return true;
  }

  /** Right of the anchor when there is room, else left of it, else over it; never outside the host. */
  function place() {
    const box = host.getBoundingClientRect();
    const a = anchor.getBoundingClientRect();
    const pad = 6;
    node.style.maxHeight = `${Math.floor(box.height - pad * 2)}px`;
    const w = node.offsetWidth;
    const h = node.offsetHeight;
    let x = a.right + 4;
    if (x + w > box.right - pad) x = a.left - w - 4 >= box.left + pad ? a.left - w - 4 : box.right - pad - w;
    const y = Math.min(a.top, box.bottom - pad - h);
    node.style.left = `${Math.round(Math.max(pad, x - box.left) - host.clientLeft)}px`;
    node.style.top = `${Math.round(Math.max(pad, y - box.top) - host.clientTop)}px`;
  }

  node.addEventListener('keydown', (ev) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[ev.key];
    if (!step) return;
    const items = [...node.querySelectorAll('button:not(:disabled)')];
    items[(items.indexOf(document.activeElement) + step + items.length) % items.length]?.focus({ preventScroll: true });
    ev.preventDefault();
    ev.stopPropagation();
  });
  host.append(node);
  place();
  document.addEventListener('pointerdown', outside, true);
  if (focus) node.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
  return { node, close, place };
}

/** Gen 4 HP bar: gold HP label, dark bezel, green / yellow / red gauge, `cur / max` on the right. */
export function ptHpBar(mon, { nums = true } = {}) {
  const { cur, max, pct } = monHp(mon);
  const tone = pct > 50 ? 'high' : pct > 20 ? 'mid' : 'low';
  return el('div', { className: 'pk-pt-hp', role: 'img', 'aria-label': `HP ${cur} / ${max}` }, [
    el('span', { className: 'pk-pt-gauge is-hp', dataset: { pkHpTone: tone } }, [
      el('b', { text: 'HP' }),
      el('span', { className: 'pk-pt-gauge-track' }, [el('i', { className: `is-${tone}`, style: { width: `${cur > 0 ? Math.max(3, pct) : 0}%` } })]),
    ]),
    nums ? el('span', { className: 'pk-pt-hp-n', text: `${cur} / ${max}` }) : null,
  ]);
}

/** Cyan EXP gauge in the same bezel. */
export function ptExpBar(pct) {
  return el('span', { className: 'pk-pt-gauge is-exp', role: 'img', 'aria-label': `경험치 ${Math.round(pct)}%` }, [
    el('b', { text: 'EXP' }),
    el('span', { className: 'pk-pt-gauge-track' }, [el('i', { style: { width: `${Math.max(0, Math.min(100, pct))}%` } })]),
  ]);
}

/** What the status place of a Pokémon shows: no HP left is 기절, whatever it had before. */
export const monStatus = (mon) => (mon && !mon.isEgg && (mon.fainted === true || monHp(mon).cur <= 0) ? 'fnt' : mon?.status);

/** Bevelled status badge (독 · 맹독 · 화상 · 마비 · 잠듦 · 얼음 · 기절), null when healthy. */
export function ptStatus(status) {
  const key = String(status || '').toLowerCase();
  if (!STATUS_META[key]) return null;
  return el('span', { className: 'pk-pt-status', dataset: { pkStatus: key }, text: STATUS_META[key].label });
}

export function ptGender(gender) {
  const g = String(gender || '').toLowerCase()[0];
  if (g !== 'm' && g !== 'f') return null;
  return el('span', { className: `pk-pt-gender is-${g}`, 'aria-label': g === 'm' ? '수컷' : '암컷', text: g === 'm' ? '♂' : '♀' });
}

/** Red shiny star of the summary screen. */
export function ptShiny(mon) {
  if (mon?.shiny !== true) return null;
  return el('span', {
    className: 'pk-pt-shiny',
    role: 'img',
    title: '이로치',
    'aria-label': '이로치',
    style: { backgroundImage: art('ui/summary/shiny_and_pokerus_cured_icon.png') },
  });
}

/** Bevelled type badge with the full Korean name. */
export function ptType(db, type) {
  return el('span', { className: 'pk-pt-type', dataset: { pkType: type }, text: getTypeKo(db, type) });
}

const CATEGORY_NAME = { physical: '물리', special: '특수', status: '변화' };

/** The 32×16 물리 / 특수 / 변화 icon of the move page. */
export function ptCategory(category) {
  const name = CATEGORY_NAME[category];
  if (!name) return null;
  return el('span', {
    className: 'pk-pt-cat',
    role: 'img',
    title: name,
    'aria-label': name,
    dataset: { pkCategory: category },
    style: { backgroundImage: art(`ui/summary/cat_${category}.png`) },
  });
}

/** Party Poké Ball: closed, or open for the chosen Pokémon. */
export function ptBall(open = false) {
  return el('span', {
    className: `pk-pt-ball ${open ? 'is-open' : ''}`,
    'aria-hidden': 'true',
    style: { backgroundImage: art('ui/party/member_ball.png') },
  });
}

/** Small "holds an item" mark of the party menu. */
export function ptHoldMark(name = '') {
  return el('span', {
    className: 'pk-pt-hold',
    role: 'img',
    title: name || null,
    'aria-label': name ? `지닌 도구 ${name}` : '도구를 지님',
    style: { backgroundImage: art('ui/party/hold_icons.png') },
  });
}
