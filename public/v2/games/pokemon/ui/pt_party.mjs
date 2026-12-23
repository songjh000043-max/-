// The party screen: the field modal with its command menu, and the battle switch picker.

import { withJosa } from '../engine/story.mjs';
import {
  attachDrag,
  createNotice,
  eggHatchLine,
  el,
  fluidSprite,
  getParty,
  heldItemOf,
  isEggMon,
  lvText,
  menuFastAnim,
  monHp,
  monName,
  monSprite,
  shakeNode,
} from './menu_kit.mjs';
import { createPtModal, ptBall, ptGender, ptHoldMark, ptShiny, ptStatus } from './pt_kit.mjs';
import { beginMoveDrag, acceptsMoveDrop, createDetailLayer, renderPokemonDetail } from './pt_detail.mjs';

const PARTY_SIZE = 6;

/** Name shown for a party slot; an egg never tells its species. */
const slotName = (db, mon) => (isEggMon(mon) ? '알' : monName(db, mon));

// Cards are rebuilt after each change: decode synchronously so the cached sprites never blink.
function partyIcon(db, mon) {
  // The menu icon has one colouring in the original too: the star tells a shiny one.
  const node = monSprite(db, isEggMon(mon) ? mon : { ...mon, shiny: false }, 'box', 32);
  if (node instanceof HTMLImageElement) {
    node.decoding = 'sync';
    node.alt = '';
  }
  return fluidSprite(node, 'pk-ptc-icon');
}

/** The HP frame of the original with its two-tone gauge, and `cur / max` below it. */
function hpGauge(mon) {
  const { cur, max, pct } = monHp(mon);
  const tone = pct > 50 ? 'high' : pct > 20 ? 'mid' : 'low';
  return [
    el('span', { className: 'pk-ptc-hp', role: 'img', 'aria-label': `HP ${cur} / ${max}`, dataset: { pkHpTone: tone } }, [
      el('i', { style: { width: `${cur > 0 ? Math.max(2, pct) : 0}%` } }),
    ]),
    el('span', { className: 'pk-pt-hp-n', text: `${cur} / ${max}` }),
  ];
}

/** Long names shrink to stay in the name window of the slot (about six letters wide). */
const nameLen = (name) => [...name].reduce((n, ch) => n + (ch.charCodeAt(0) < 128 ? 0.55 : 1), 0);
const nameFit = (name) => Math.max(0.62, Math.min(1, 6 / nameLen(name)));

/**
 * One slot of the 2-column party board, laid out on the 128 × 48 grid of the original: round-sided for the lead,
 * cut corner for the others, striped when empty. `tag` / `props` make it a button or a drag card; `open` opens the
 * ball and bounces the icon; `out` flags the Pokémon already in battle.
 */
export function partyCard(db, mon, { idx = 0, tag = 'div', cls = '', open = false, out = false, grip = false, props = {} } = {}) {
  const shape = idx === 0 ? 'is-lead' : '';
  const plate = el('span', { className: 'pk-ptc-plate', 'aria-hidden': 'true' });
  if (!mon) return el('div', { className: `pk-ptc is-empty ${cls}`, 'aria-label': '빈 칸' }, [plate]);
  const egg = isEggMon(mon);
  const { cur, max } = monHp(mon);
  const fainted = !egg && (cur <= 0 || mon.status === 'fnt');
  const held = egg ? null : heldItemOf(db, mon);
  const status = egg ? null : ptStatus(fainted ? 'fnt' : mon.status);
  const name = slotName(db, mon);
  const label = el('strong', { text: name });
  label.style.setProperty('--fit', String(nameFit(name)));
  label.style.setProperty('--len', String(nameLen(name)));
  return el(tag, {
    'aria-label': [name, egg ? null : `${lvText(mon)}, HP ${cur} / ${max}`, status?.textContent, out ? '출전 중' : null].filter(Boolean).join(', '),
    ...props,
    className: `pk-ptc ${shape} ${fainted ? 'is-fainted' : ''} ${egg ? 'is-egg' : ''} ${open ? 'is-open' : ''} ${cls}`,
  }, [
    plate,
    el('span', {
      className: 'pk-ptc-mon',
      title: grip ? '끌어서 순서 바꾸기' : null,
      dataset: { pkGrip: grip ? '1' : null },
    }, [ptBall(open), partyIcon(db, mon), held ? ptHoldMark(held.nameKo) : null]),
    el('span', { className: 'pk-ptc-name' }, [
      label,
      egg ? null : ptGender(mon.gender),
      egg ? null : ptShiny(mon),
    ]),
    // As in the original, a status badge takes the place of the level.
    status || (egg ? el('span', { className: 'pk-ptc-egg', text: eggHatchLine(mon) }) : el('span', { className: 'pk-ptc-lv', text: lvText(mon) })),
    ...(egg ? [] : hpGauge(mon)),
    out ? el('span', { className: 'pk-ptc-out', text: '출전 중' }) : null,
  ]);
}

/** White window with one command per line and the ▶ cursor. `rows`: [text, props]. */
const commandMenu = (label, rows) => el('div', { className: 'pk-ptp-menu pk-pt-win', role: 'group', 'aria-label': label },
  rows.map(([text, props]) => el('button', { type: 'button', className: 'pk-ptp-cmd', text, ...props })));

const sayBox = (text, props = {}) => el('div', { className: 'pk-ptp-say pk-pt-talk', role: 'status', ...props }, [el('span', { text })]);

const roundButton = (text, props = {}) => el('button', { type: 'button', ...props, className: `pk-ptp-end pk-pt-round ${props.className || ''}`.trim(), text });

export function renderParty(db, regionState, { onReorder, onReorderMoves, onChange, devMode = false, onClose } = {}) {
  const party = getParty(regionState);
  const canDrag = party.length > 1 && typeof onReorder === 'function';
  let picked = null; // the Pokémon whose command menu is open
  let swapping = false; // `picked` waits for the slot to trade places with

  const board = el('div', { className: 'pk-ptx-grid', role: 'group', 'aria-label': '지닌 포켓몬' });
  const desk = el('div', { className: 'pk-ptp-desk' });

  const { backdrop, panel: modalPanel, body: modalBody, close } = createPtModal({
    name: 'party',
    title: '포켓몬',
    subtitle: `${party.length} / ${PARTY_SIZE}`,
    size: 'pk-modal-lg',
    cls: 'pk-ptp',
    onClose,
    bodyChildren: [el('div', { className: 'pk-ptx' }, [board])],
    footChildren: [desk],
  });
  modalBody.classList.add('pk-pt-scroll');
  const panelNotice = createNotice(modalPanel);
  const notice = (text, bad = false) => (detail.isOpen ? detail.notice(text, bad) : panelNotice(text, bad));

  function choose(mon, { swap = false } = {}) {
    picked = mon;
    swapping = Boolean(mon) && swap;
    paint();
  }

  /** The traded slots come back in from their own side of the screen, as in the original. */
  function slideIn(...slots) {
    if (menuFastAnim()) return;
    for (const idx of slots) {
      board.children[idx]?.animate?.(
        [{ transform: `translateX(${idx % 2 ? 104 : -104}%)` }, { transform: 'none' }],
        { duration: 220, easing: 'steps(11, end)' },
      );
    }
  }

  /** Trades two slots and saves; false when refused. */
  function trade(from, to) {
    const res = onReorder(from, to);
    if (!res?.ok) {
      notice(res?.reason || '순서를 바꿀 수 없어요.', true);
      return false;
    }
    if (to === 0 || from === 0) notice(`${withJosa(slotName(db, party[0]), '이', '가')} 선두가 되었어요!`);
    choose(null);
    return true;
  }

  function pressCard(idx) {
    const mon = party[idx];
    if (swapping && mon !== picked) {
      const from = party.indexOf(picked);
      if (trade(from, idx)) slideIn(from, idx);
    }
    else choose(mon === picked ? null : mon);
  }

  function paintBoard() {
    const focused = board.contains(document.activeElement) ? document.activeElement.dataset.pkIdx : null;
    board.replaceChildren(...Array.from({ length: PARTY_SIZE }, (_, idx) => {
      const mon = party[idx];
      const on = Boolean(mon) && mon === picked;
      return partyCard(db, mon, {
        idx,
        open: on,
        grip: canDrag,
        cls: `pk-party-card pk-ptx-card ${on ? (swapping ? 'is-swap' : 'is-picked') : ''}`,
        props: mon ? {
          role: 'button',
          tabindex: '0',
          'aria-pressed': String(on),
          dataset: { pkDropArea: 'party', pkIdx: idx, pkDrag: canDrag ? '1' : null, pkEgg: isEggMon(mon) ? '1' : null },
          onClick: () => pressCard(idx),
          onKeydown: (ev) => {
            if (ev.key !== 'Enter' && ev.key !== ' ') return;
            ev.preventDefault();
            pressCard(idx);
            if (picked && !swapping) desk.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
          },
        } : {},
      });
    }));
    if (focused != null) board.querySelector(`[data-pk-idx="${focused}"]`)?.focus({ preventScroll: true });
  }

  function commands(idx) {
    const mon = party[idx];
    return commandMenu(`${slotName(db, mon)} 메뉴`, [
      ['능력치를 본다', { dataset: { pkPartyDetail: idx }, onClick: () => detail.open(mon) }],
      ['순서바꾸기', { dataset: { pkPartyCmd: 'swap' }, disabled: !canDrag, onClick: () => choose(mon, { swap: true }) }],
      ['지닌 물건', { dataset: { pkPartyCmd: 'item' }, disabled: isEggMon(mon), onClick: () => detail.open(mon, { giving: true }) }],
      ['그만두다', { dataset: { pkPartyCmd: 'cancel' }, onClick: () => choose(null) }],
    ]);
  }

  function paintDesk() {
    if (!picked) {
      desk.replaceChildren(
        sayBox(party.length ? '포켓몬을 선택해 주세요.' : '파티에 포켓몬이 없어요.'),
        roundButton('돌아가기', { onClick: close }),
      );
    } else if (swapping) {
      desk.replaceChildren(
        sayBox('어디로 바꿀까요?'),
        roundButton('돌아가기', { dataset: { pkPartyCmd: 'swap-cancel' }, onClick: () => choose(picked) }),
      );
    } else {
      desk.replaceChildren(sayBox(`${withJosa(slotName(db, picked), '을', '를')} 어떻게 할까요?`), commands(party.indexOf(picked)));
    }
  }

  function paint() {
    if (picked && !party.includes(picked)) {
      picked = null;
      swapping = false;
    }
    paintBoard();
    paintDesk();
  }

  const detail = createDetailLayer(db, regionState, backdrop, {
    devMode,
    locate: (mon) => {
      const idx = party.indexOf(mon);
      return idx >= 0 ? { area: 'party', idx } : null;
    },
    whereOf: (loc) => `파티 ${loc.idx + 1}번`,
    onChange: () => {
      onChange?.();
      paint();
    },
    onClosed: () => choose(null),
  });
  paint();

  const dnd = attachDrag(backdrop, {
    scroller: () => detail.card() || modalBody,
    begin(node) {
      const moveDrag = beginMoveDrag(db, node);
      if (moveDrag !== undefined) return moveDrag;
      const mon = party[Number(node.dataset.pkIdx)];
      return mon ? { data: { kind: 'mon', mon }, ghost: [fluidSprite(partyIcon(db, mon), 'pk-drag-sprite')] } : null;
    },
    accepts: (data, area) => (data.kind === 'move' ? acceptsMoveDrop(data, area) : area.dataset.pkDropArea === 'party'),
    drop(data, area, node) {
      const { mon } = data;
      const from = party.indexOf(mon);
      if (data.kind === 'move') {
        if (from < 0 || !acceptsMoveDrop(data, area)) return false;
        const res = onReorderMoves?.(from, data.idx, Number(area.dataset.pkMove));
        if (!res?.ok) {
          notice(res?.reason || '기술 순서를 바꿀 수 없어요.', true);
          shakeNode(node);
          return false;
        }
        notice(`${monName(db, mon)}의 기술 순서를 바꿨어요.`);
        detail.paint();
        return true;
      }
      if (area.dataset.pkDropArea !== 'party') return false;
      const to = Number(area.dataset.pkIdx);
      return from >= 0 && from !== to && trade(from, to);
    },
  });
  backdrop.pkEscape = () => {
    if (dnd.cancel()) return true;
    if (detail.isOpen) {
      detail.close();
      return true;
    }
    if (!picked) return false;
    choose(swapping ? picked : null);
    return true;
  };
  return backdrop;
}

/**
 * The switch screen inside the battle controls: the same six slots, short enough for the page to stay on one screen.
 * A slot opens the 교체한다 / 능력치를 본다 / 그만두다 window. The Pokémon in battle, fainted ones and eggs answer why they
 * cannot be sent out; a forced switch has no way back.
 */
export function renderPartyPicker(db, party, { activeIdx = -1, forced = false, busy = false, onPick, onDetail, onBack } = {}) {
  let picked = -1;
  const board = el('div', { className: 'pk-ptx-grid', role: 'group', 'aria-label': '교체할 포켓몬' });
  const desk = el('div', { className: 'pk-ptb-desk' });

  function whyNot(idx) {
    const mon = party[idx];
    const name = slotName(db, mon);
    if (isEggMon(mon)) return '알은 싸울 수 없어요!';
    if (idx === activeIdx && !forced) return `${withJosa(name, '은', '는')} 이미 나와 있어요!`;
    if (mon.fainted === true || mon.status === 'fnt' || monHp(mon).cur <= 0) return `${withJosa(name, '은', '는')} 싸울 힘이 남아 있지 않아요!`;
    return '';
  }

  function choose(idx, say = '') {
    picked = idx;
    paint(say);
  }

  function paint(say = '') {
    board.replaceChildren(...Array.from({ length: PARTY_SIZE }, (_, idx) => {
      const mon = party[idx];
      if (!mon) return partyCard(db, null, { idx });
      const on = idx === picked;
      return partyCard(db, mon, {
        idx,
        tag: 'button',
        out: idx === activeIdx,
        open: on,
        cls: `pk-party-btn ${on ? 'is-picked' : ''}`,
        props: { type: 'button', disabled: busy, 'aria-pressed': String(on), dataset: { pkIdx: idx }, onClick: () => press(idx) },
      });
    }));
    const mon = party[picked];
    desk.replaceChildren(...(mon ? [
      sayBox(say || `${withJosa(slotName(db, mon), '을', '를')} 어떻게 할까요?`),
      commandMenu(`${slotName(db, mon)} 메뉴`, [
        ['교체한다', {
          disabled: busy,
          dataset: { pkBattleCmd: 'switch' },
          onClick: () => {
            const reason = whyNot(picked);
            if (reason) choose(picked, reason);
            else onPick?.(picked);
          },
        }],
        ['능력치를 본다', { dataset: { pkBattleCmd: 'detail' }, onClick: () => onDetail?.(mon) }],
        ['그만두다', { dataset: { pkBattleCmd: 'cancel' }, onClick: () => { const at = picked; choose(-1); board.children[at]?.focus({ preventScroll: true }); } }],
      ]),
    ] : [
      sayBox(forced ? '다음에 내보낼 포켓몬을 선택해 주세요.' : '포켓몬을 선택해 주세요.'),
      forced ? null : roundButton('돌아가기', { onClick: () => onBack?.() }),
    ]).filter(Boolean));
  }

  /** The first command takes the focus, so a second Enter (or tap on 교체한다) sends the Pokémon out. */
  function press(idx) {
    if (idx === picked) {
      choose(-1);
      board.children[idx]?.focus({ preventScroll: true });
      return;
    }
    choose(idx);
    desk.querySelector('.pk-ptp-cmd')?.focus({ preventScroll: true });
  }

  paint();
  return el('div', { className: 'pk-subctrl pk-pt pk-ptb', dataset: { pkBattleParty: forced ? 'forced' : 'free' } }, [
    el('div', { className: 'pk-ptx' }, [board]),
    desk,
  ]);
}

/** `능력치를 본다` during a battle: the shared detail, read only. */
export function renderBattleDetail(db, regionState, mon, { onClose } = {}) {
  const { backdrop, body } = createPtModal({ name: 'mon-detail', title: '능력치를 본다', subtitle: slotName(db, mon), size: 'pk-modal-lg', onClose });
  body.classList.add('pk-pt-scroll');
  body.append(renderPokemonDetail(db, regionState, mon, { canEdit: false }));
  return backdrop;
}
