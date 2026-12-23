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
  markBadge,
  monHp,
  monName,
  monSprite,
  shakeNode,
} from './menu_kit.mjs';
import { createPtModal, ptBall, ptButton, ptGender, ptHoldMark, ptHpBar, ptMessage, ptShiny, ptStatus } from './pt_kit.mjs';
import { beginMoveDrag, acceptsMoveDrop, createDetailLayer } from './pt_detail.mjs';

const PARTY_SIZE = 6;

/** Name shown for a party slot; an egg never tells its species. */
const slotName = (db, mon) => (isEggMon(mon) ? '알' : monName(db, mon));

// Cards are rebuilt after each change: decode synchronously so the cached sprites never blink.
function partyIcon(db, mon) {
  const node = monSprite(db, mon, 'box', 48);
  if (node instanceof HTMLImageElement) {
    node.decoding = 'sync';
    node.alt = '';
  }
  return fluidSprite(node, 'pk-ptc-icon');
}

const plate = () => el('span', { className: 'pk-ptc-plate', 'aria-hidden': 'true' }, [el('i')]);

/**
 * One slot of the 2-column party board: round-sided for the lead, cut corner for the others, sunken when empty.
 * `tag` / `props` make it a button or a drag card; `open` opens the ball and bounces the icon; `out` flags the
 * Pokémon already in battle. A narrow board draws the short version by itself.
 */
export function partyCard(db, mon, { idx = 0, tag = 'div', cls = '', open = false, out = false, grip = false, props = {} } = {}) {
  const shape = idx === 0 ? 'is-lead' : '';
  if (!mon) {
    return el('div', { className: `pk-ptc is-empty ${shape} ${cls}`, 'aria-label': '빈 칸' }, [plate()]);
  }
  const egg = isEggMon(mon);
  const { cur, max } = monHp(mon);
  const fainted = !egg && (cur <= 0 || mon.status === 'fnt');
  const held = egg ? null : heldItemOf(db, mon);
  const status = egg ? null : ptStatus(fainted ? 'fnt' : mon.status);
  const name = slotName(db, mon);
  return el(tag, {
    'aria-label': [name, egg ? null : `${lvText(mon)}, HP ${cur} / ${max}`, status?.textContent, out ? '출전 중' : null].filter(Boolean).join(', '),
    ...props,
    className: `pk-ptc ${shape} ${fainted ? 'is-fainted' : ''} ${egg ? 'is-egg' : ''} ${open ? 'is-open' : ''} ${cls}`,
  }, [
    plate(),
    el('span', {
      className: 'pk-ptc-mon',
      title: grip ? '끌어서 순서 바꾸기' : null,
      dataset: { pkGrip: grip ? '1' : null },
    }, [ptBall(open), partyIcon(db, mon), held ? ptHoldMark(held.nameKo) : null]),
    el('span', { className: 'pk-ptc-name' }, [
      el('strong', { text: name }),
      egg ? null : ptGender(mon.gender),
      egg ? null : ptShiny(mon),
      egg ? null : markBadge(mon),
    ]),
    status,
    egg ? el('span', { className: 'pk-ptc-egg', text: eggHatchLine(mon) }) : el('span', { className: 'pk-ptc-lv', text: lvText(mon) }),
    egg ? null : ptHpBar(mon),
    held ? el('span', { className: 'pk-ptc-item', text: held.nameKo }) : null,
    out ? el('span', { className: 'pk-ptc-out', text: '출전 중' }) : null,
  ]);
}

export function renderParty(db, regionState, { onSelectLead, onReorder, onReorderMoves, onDepositPC, onChange, devMode = false, onClose } = {}) {
  const party = getParty(regionState);
  const canDrag = party.length > 1 && typeof onReorder === 'function';
  let picked = null; // the Pokémon whose command menu is open
  let swapping = false; // `picked` waits for the slot to trade places with

  const board = el('div', { className: 'pk-ptx-grid', role: 'group', 'aria-label': '지닌 포켓몬' });
  const desk = el('div', { className: 'pk-ptp-desk' });

  const { backdrop, panel: modalPanel, body: modalBody, close } = createPtModal({
    name: 'party',
    title: '포켓몬 파티',
    subtitle: `${party.length} / ${PARTY_SIZE}`,
    size: 'pk-modal-lg',
    cls: 'pk-ptp',
    onClose,
    bodyChildren: [board],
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
    if (swapping && mon !== picked) trade(party.indexOf(picked), idx);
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
    const egg = isEggMon(mon);
    const row = (text, props) => el('button', { type: 'button', className: 'pk-ptp-cmd', text, ...props });
    return el('div', { className: 'pk-ptp-menu', role: 'group', 'aria-label': `${slotName(db, mon)} 메뉴` }, [
      row('상세 보기', { dataset: { pkPartyDetail: idx }, onClick: () => detail.open(mon) }),
      row('선두로', {
        dataset: { pkPartyCmd: 'lead' },
        disabled: idx === 0 || egg || typeof onSelectLead !== 'function',
        onClick: () => onSelectLead?.(idx),
      }),
      row('순서 바꾸기', { dataset: { pkPartyCmd: 'swap' }, disabled: !canDrag, onClick: () => choose(mon, { swap: true }) }),
      row('도구', { dataset: { pkPartyCmd: 'item' }, disabled: egg, onClick: () => detail.open(mon, { giving: true }) }),
      row('PC로 보내기', {
        dataset: { pkPartyCmd: 'deposit' },
        disabled: party.length <= 1 || typeof onDepositPC !== 'function',
        onClick: () => onDepositPC?.(idx),
      }),
      row('취소', { dataset: { pkPartyCmd: 'cancel' }, onClick: () => choose(null) }),
    ]);
  }

  function paintDesk() {
    const say = (text) => ptMessage(text, { className: 'pk-ptp-say', role: 'status' });
    if (!picked) {
      desk.replaceChildren(
        say(party.length ? '포켓몬을 선택하세요.' : '파티에 포켓몬이 없어요.'),
        ptButton('닫기', { tone: 'main', cls: 'pk-ptp-end', onClick: close }),
      );
    } else if (swapping) {
      desk.replaceChildren(
        say(`${withJosa(slotName(db, picked), '과', '와')} 자리를 바꿀 포켓몬을 고르세요.`),
        ptButton('취소', { tone: 'main', cls: 'pk-ptp-end', dataset: { pkPartyCmd: 'swap-cancel' }, onClick: () => choose(picked) }),
      );
    } else {
      desk.replaceChildren(say(`${withJosa(slotName(db, picked), '을', '를')} 어떻게 할까요?`), commands(party.indexOf(picked)));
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
 * The Pokémon in battle, fainted ones and eggs cannot be chosen; a forced switch has no way back.
 */
export function renderPartyPicker(db, party, { activeIdx = -1, forced = false, busy = false, onPick, onBack } = {}) {
  return el('div', { className: 'pk-subctrl pk-pt pk-ptb', dataset: { pkBattleParty: forced ? 'forced' : 'free' } }, [
    el('div', { className: 'pk-ptb-head' }, [
      ptMessage(forced ? '다음에 내보낼 포켓몬을 선택하세요.' : '포켓몬을 선택하세요.'),
      forced ? null : ptButton('← 뒤로', { onClick: () => onBack?.() }),
    ]),
    el('div', { className: 'pk-ptx-grid', role: 'group', 'aria-label': '교체할 포켓몬' }, Array.from({ length: PARTY_SIZE }, (_, idx) => {
      const mon = party[idx];
      if (!mon) return partyCard(db, null, { idx });
      const out = idx === activeIdx;
      const barred = out || isEggMon(mon) || mon.fainted === true || mon.status === 'fnt' || monHp(mon).cur <= 0;
      return partyCard(db, mon, {
        idx,
        tag: 'button',
        out,
        cls: 'pk-party-btn',
        props: { type: 'button', disabled: busy || barred, dataset: { pkIdx: idx }, onClick: () => onPick?.(idx) },
      });
    })),
  ]);
}
