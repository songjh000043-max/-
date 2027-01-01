// Platinum parts shared by the party, bag, PC and detail screens (styles: pt_kit_style.mjs).
// Their colours are the game's own and stay the same in the light and the dark theme.

import { withJosa } from '../engine/josa.mjs';
import { isContagious, isOverPokerus } from '../engine/pokerus.mjs';
import { STATUS_META, assetUrl, createModal, el, getTypeKo, itemImg, monHp } from './menu_kit.mjs';

const art = (rel) => `url("${assetUrl(rel)}")`;

/**
 * Head line of a screen inside the controls (moves, bag, switch): title on the left, `뒤로` always in the same place
 * on the right (no `onBack` = no way back). `extra` stands between them.
 */
export function ptHead(title, { note = '', extra = null, onBack } = {}) {
  return el('div', { className: 'pk-pt-head' }, [
    el('strong', { className: 'pk-pt-head-title', text: title }),
    note ? el('span', { className: 'pk-pt-head-note', text: note }) : null,
    ...[extra].flat(),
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

/**
 * White window with one command per line and the ▶ cursor: the one menu window of the game. `rows`: [text, props, parts],
 * where `parts` may add an `icon` before and a `tail` after the text. `say` is a question on top of the commands.
 */
export const ptMenu = (label, rows, { cls = '', say = '' } = {}) => el('div', { className: `pk-ptp-menu pk-pt-win ${cls}`.trim(), role: 'group', 'aria-label': label }, [
  say ? el('p', { className: 'pk-ptp-ask', text: say }) : null,
  ...rows.filter(Boolean).map(([text, props, { icon, tail } = {}]) => (icon || tail
    ? el('button', { type: 'button', ...props, className: `pk-ptp-cmd has-parts ${props?.className || ''}`.trim() }, [icon || null, el('span', { className: 'pk-ptp-what', text }), tail ? el('small', { className: 'pk-ptp-tail', text: tail }) : null])
    : el('button', { type: 'button', ...props, className: `pk-ptp-cmd ${props?.className || ''}`.trim(), text }))),
]);

/** The message window of the field: "포켓몬을 선택해 주세요." */
export const ptSay = (text, props = {}) => el('div', { className: 'pk-ptp-say pk-pt-talk', role: 'status', ...props }, [el('span', { text })]);

/** The blue round-cornered button: 돌아가기. */
export const ptRound = (text, props = {}) => el('button', { type: 'button', ...props, className: `pk-ptp-end pk-pt-round ${props.className || ''}`.trim(), text });

/**
 * `ptMenu` floating beside `anchor`, inside `host` (a positioned box: the modal panel). ▲▼ walk through it, a press
 * outside closes it and gives the focus back to `anchor`. Rows close it before they run, unless `keep: true` is in their
 * props. `at` picks the focused row, `above` opens it over the anchor, `under` below it with their right edges in line. Returns `{ node, close, place }`; the screen's `pkEscape` should call `close()` (true when
 * it was open).
 */
export function openPtMenu({ host, anchor, label, rows, say = '', cls = '', focus = true, at = 0, above = false, under = false, onClose }) {
  let open = true;
  const node = ptMenu(label, rows.filter(Boolean).map(([text, { onClick, keep = false, ...props } = {}, parts]) => [text, {
    ...props,
    onClick: (ev) => {
      if (!keep) close();
      onClick?.(ev);
    },
  }, parts]), { cls: `pk-pt-float ${cls}`.trim(), say });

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

  /** Right of the anchor when there is room, else left of it, else over it (a wide row: over its end); never outside the host. */
  function place() {
    const box = host.getBoundingClientRect();
    const a = anchor.getBoundingClientRect();
    const pad = 6;
    const floor = under ? Math.max(box.bottom, window.innerHeight) : box.bottom; // that one may hang out of a low host
    node.style.maxHeight = `${Math.floor(floor - box.top - pad * 2)}px`;
    const w = node.offsetWidth;
    const h = node.offsetHeight;
    let x = a.right + 4;
    if (x + w > box.right - pad) {
      if (a.width >= w * 2) x = Math.min(box.right - pad, a.right - 4) - w;
      else x = a.left - w - 4 >= box.left + pad ? a.left - w - 4 : box.right - pad - w;
    }
    if (above) x = Math.min(a.left, box.right - pad - w);
    if (under) x = a.right - w;
    const y = above ? a.top - h - 4 : Math.min(under ? a.bottom + 4 : a.top, floor - pad - h);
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
  if (focus) {
    const items = [...node.querySelectorAll('button:not(:disabled)')];
    (items[at] || items[0])?.focus({ preventScroll: true });
  }
  return { node, close, place };
}

/** Before an item takes the place of the one a Pokémon already holds. */
export const askHeldSwap = ({ who, held, item, onYes, ...menu }) => openPtMenu({
  ...menu,
  label: '지닌 물건 바꾸기',
  say: `${withJosa(who, '은', '는')} 이미 ${withJosa(held, '을', '를')} 지니고 있어요. ${withJosa(item, '으로', '로')} 바꿀까요?`,
  rows: [['바꾼다', { dataset: { pkSwap: 'yes' }, onClick: onYes }], ['그만두다', { dataset: { pkSwap: 'no' } }]],
});

/** Plain gauge in the bezel of the HP bar. Any value above 0 shows at least a sliver; `tone`: 'iv' | 'ev' | 'egg'. */
export function ptGauge(pct, tone = '', props = {}) {
  const width = Math.max(0, Math.min(100, Number(pct) || 0));
  return el('span', { 'aria-hidden': 'true', ...props, className: `pk-pt-gauge is-plain ${tone ? `is-${tone}` : ''}`.trim() }, [
    el('span', { className: 'pk-pt-gauge-track' }, [el('i', { style: { width: width ? `max(2px, ${width}%)` : '0' } })]),
  ]);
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

/** The gender to show beside the name; Nidoran♀ and Nidoran♂ carry it in the name already. */
export const shownGender = (mon) => (/^(29|32)$/.test(mon?.key) && !/[^♀♂]$/.test(mon.nickname || '') ? '' : mon?.gender || '');

export function ptGender(mon) {
  const g = String(shownGender(mon)).toLowerCase()[0];
  if (g !== 'm' && g !== 'f') return null;
  return el('span', { className: `pk-pt-gender is-${g}`, 'aria-label': g === 'm' ? '수컷' : '암컷', text: g === 'm' ? '♂' : '♀' });
}

/** Red shiny star of the summary screen. */
export function ptShiny(mon) {
  if (mon?.shiny !== true) return null;
  return el('span', { className: 'pk-pt-shiny', role: 'img', title: '이로치', 'aria-label': '이로치' });
}

/** Pokérus on the summary screen: the badge of the status place while it spreads (a real ailment goes first), a small face once it is over. */
export function ptPokerus(mon) {
  if (isContagious(mon) && !ptStatus(monStatus(mon))) {
    const badge = ptStatus('pkrs');
    badge.title = '배틀에서 노력치를 두 배로 받아요. 옆의 포켓몬에게 옮기도 해요.';
    return badge;
  }
  if (!isOverPokerus(mon)) return null;
  return el('span', {
    className: 'pk-pt-shiny is-pokerus',
    role: 'img',
    title: '포켓러스가 나은 포켓몬 · 배틀에서 노력치를 두 배로 받아요.',
    'aria-label': '포켓러스가 나은 포켓몬',
    style: { backgroundImage: art('ui/summary/shiny_and_pokerus_cured_icon.png') },
  });
}

/** Bevelled type badge with the full Korean name. */
export function ptType(db, type) {
  return el('span', { className: 'pk-pt-type', dataset: { pkType: type }, text: getTypeKo(db, type) });
}

const CATEGORY_NAME = { physical: '물리', special: '특수', status: '변화' };

/** `a · b · c`: each fact stays in one piece (`PP 10` never splits), a line breaks only between them. */
export function ptFacts(text) {
  return String(text || '').split(' · ').flatMap((fact, i, all) => [i ? ' ' : null, el('span', { style: { display: 'inline-block' }, text: i < all.length - 1 ? `${fact} ·` : fact })]);
}

/** Small 물리 / 특수 / 변화 badge of a move. */
export function ptCategory(category) {
  const name = CATEGORY_NAME[category];
  return name ? el('span', { className: 'pk-pt-cat', dataset: { pkCategory: category }, text: name }) : null;
}

/** Party Poké Ball: closed, or open for the chosen Pokémon. */
export function ptBall(open = false) {
  return el('span', {
    className: `pk-pt-ball ${open ? 'is-open' : ''}`,
    'aria-hidden': 'true',
    style: { backgroundImage: art('ui/party/member_ball.png') },
  });
}

/** The held item itself, small, beside its Pokémon. `mega`: a dot on it, for the Mega Stone of that very Pokémon. */
export function ptHoldMark(item, { mega = false } = {}) {
  return el('span', { className: 'pk-pt-hold', role: 'img', title: item.nameKo, 'aria-label': `지닌 물건 ${item.nameKo}` }, [itemImg(item, 24), mega ? el('i', { className: 'pk-pt-megadot', 'aria-hidden': 'true' }) : null]);
}
