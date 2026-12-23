// Platinum parts shared by the party, bag, PC and detail screens (styles: pt_kit_style.mjs).
// Their colours are the game's own and stay the same in the light and the dark theme.

import { STATUS_META, assetUrl, createModal, el, getTypeKo, monHp } from './menu_kit.mjs';

const art = (rel) => `url("${assetUrl(rel)}")`;

/** `createModal` in a Platinum window: slate title bar, square frame. `cls` adds the screen's own class to the panel. */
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
