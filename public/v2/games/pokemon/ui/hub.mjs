/**
 * The board under the stage while nobody fights: every place of a town or road on at most three rows, so the picture keeps
 * the size it has in a battle. Names only; what stands behind a button shows at once under the mouse (`tip`), and what
 * belongs together opens out of one button (`마을 시설`, `야외 활동`).
 */
import { el } from './assets.mjs';
import { openPtMenu } from './pt_kit.mjs';

let menu = null;
/** The open list of a group closes with the board it came from. */
export function closeHubMenu() {
  const was = menu;
  menu = null;
  return Boolean(was?.close());
}

/* ------------------------------------------------------------------ tips */

let tipNode = null;
function hideTip() {
  tipNode?.remove();
  tipNode = null;
}
function showTip(node, text) {
  hideTip();
  const root = node.closest('.pk-root');
  if (!root || !text) return;
  tipNode = el('div', { class: 'pk-tip', role: 'tooltip' }, [text]);
  root.append(tipNode);
  const box = root.getBoundingClientRect();
  const a = node.getBoundingClientRect();
  const x = Math.min(Math.max(4, a.left + a.width / 2 - tipNode.offsetWidth / 2 - box.left), box.width - tipNode.offsetWidth - 4);
  tipNode.style.left = `${Math.round(x)}px`;
  tipNode.style.top = `${Math.round(a.top - box.top - tipNode.offsetHeight - 4)}px`;
}
/** Says `text` over the button as soon as the mouse or the keyboard is on it. Returns the button. */
export function withTip(node, text) {
  if (!text) return node;
  node.dataset.pkTip = text;
  // On the first move, not on `enter`: a board drawn anew under a resting mouse says nothing.
  let over = false;
  node.addEventListener('pointermove', (ev) => {
    if (over || ev.pointerType !== 'mouse' || ev.buttons) return;
    over = true;
    showTip(node, text);
  });
  node.addEventListener('pointerleave', () => {
    over = false;
    hideTip();
  });
  node.addEventListener('pointerdown', hideTip);
  node.addEventListener('focus', () => { if (node.matches(':focus-visible')) showTip(node, text); });
  node.addEventListener('blur', hideTip);
  return node;
}
/** The board is drawn anew: nothing of the old one stays up. */
export function resetHub() {
  hideTip();
  closeHubMenu();
}

/* ------------------------------------------------------------------ buttons */

const LOCK_SVG = '<svg viewBox="0 0 12 12" aria-hidden="true" focusable="false">'
  + '<path d="M3.6 5.4V3.9a2.4 2.4 0 0 1 4.8 0v1.5" fill="none" stroke="currentColor" stroke-width="1.3"/>'
  + '<rect x="2.3" y="5.3" width="7.4" height="5.2" rx="1.2" fill="currentColor"/>'
  + '</svg>';
/** The small padlock of a closed way or gym. */
export function lockMark() {
  const lock = el('span', { class: 'pk-gate-lock', 'aria-hidden': 'true' });
  lock.innerHTML = LOCK_SVG;
  return lock;
}

/** A long name on a narrow plate breaks where it is made of two words (`사이클링 | 로드`), never inside one. */
function nameParts(label) {
  const at = String(label).search(/(?<=^[^ ]{3,})(로드|에리어|발전소|키우미집)(?= |$)/);
  return at > 0 ? [label.slice(0, at), el('wbr'), label.slice(at)] : [label];
}

/**
 * One plate: `{ label, note, tip, lockKo, primary, cls, data, before, onClick }`. `note` is a short state worth a glance (a count).
 * A locked one still answers a press: it says why (`onWhy`), as there is no mouse on a phone.
 */
export function hubButton({ label, note = '', tip = '', lockKo = '', primary = false, cls = '', data = {}, before = null, onClick }, { busy = false, onWhy } = {}) {
  const node = el('button', {
    type: 'button',
    class: `pk-btn pk-hub-btn ${primary && !lockKo ? 'pk-btn-primary ' : ''}${lockKo ? 'is-locked ' : ''}${cls}`.trim(),
    disabled: busy,
    'aria-disabled': lockKo ? 'true' : null,
    'aria-label': lockKo ? `${label}, ${lockKo}` : null,
    dataset: data,
    onClick: () => (lockKo ? onWhy?.(lockKo) : onClick?.()),
  }, [before, el('strong', {}, nameParts(label)), lockKo ? lockMark() : note ? el('small', {}, [note]) : null]);
  return withTip(node, lockKo || tip);
}

/** `label ▾`: its entries (same shape) open in a menu window over the button. A single entry is a button of its own. */
export function hubGroup(label, entries, { busy = false, onWhy, id } = {}) {
  if (entries.length < 2) return entries.length ? hubButton(entries[0], { busy, onWhy }) : null;
  const node = hubButton({
    label,
    // What calls for the player (`흔들려요!`, `3명 !!`) is not hidden behind the group.
    note: entries.find((e) => e.note?.endsWith('!'))?.note || '',
    tip: entries.map((e) => e.label).join(' · '),
    data: { pkHubGroup: id, pkHubHolds: entries.map((e) => e.data?.pkFacility || e.data?.pkAction).join(' ') },
    onClick: () => {
      hideTip();
      if (closeHubMenu()) return;
      const root = node.closest('.pk-root');
      menu = openPtMenu({
        host: root,
        anchor: node,
        label,
        above: true,
        cls: 'pk-hub-menu',
        rows: entries.map((e) => [e.label, {
          'aria-disabled': e.lockKo ? 'true' : null,
          dataset: e.data,
          keep: Boolean(e.lockKo),
          onClick: () => {
            if (e.lockKo) {
              onWhy?.(e.lockKo);
              return;
            }
            menu = null;
            e.onClick?.();
          },
        }, { tail: e.lockKo || e.note || (e.label.includes(e.tip) ? '' : e.tip) }]),
        onClose: () => {
          menu = null;
          node.setAttribute('aria-expanded', 'false');
        },
      });
      node.setAttribute('aria-expanded', 'true');
      menu.node.addEventListener('keydown', (ev) => {
        if (ev.key !== 'Escape') return;
        ev.stopPropagation();
        ev.preventDefault();
        closeHubMenu();
      });
    },
  }, { busy });
  node.classList.add('is-group');
  node.setAttribute('aria-haspopup', 'menu');
  node.setAttribute('aria-expanded', 'false');
  return node;
}

/** One row of plates of the same width; what does not fit goes on in an even second row. */
export function hubRow(buttons, cls = '') {
  const list = buttons.filter(Boolean);
  return list.length ? el('div', { class: `pk-hub-row ${cls}`.trim(), dataset: { pkCols: Math.min(list.length, 6) } }, list) : null;
}
