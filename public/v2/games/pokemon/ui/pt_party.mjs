// The party modal.

import { withJosa } from '../engine/story.mjs';
import {
  assetUrl,
  el,
  itemImg,
  statusPill,
  genderBadge,
  monName,
  monHp,
  hpFillClass,
  shinyStar,
  isEggMon,
  eggHatchLine,
  lvText,
  monSprite,
  getParty,
  createModal,
  shakeNode,
  attachDrag,
  createNotice,
  markBadge,
  heldItemOf,
  fluidSprite,
} from './menu_kit.mjs';
import { beginMoveDrag, acceptsMoveDrop, createDetailLayer } from './pt_detail.mjs';

// ---------------------------------------------------------------------------
// 5. Party + 4-Tab Summary
// ---------------------------------------------------------------------------

export function renderParty(db, regionState, { onSelectLead, onReorder, onReorderMoves, onDepositPC, onChange, devMode = false, onClose } = {}) {
  const party = getParty(regionState);

  // Rebuilt after each reorder: decode synchronously so the cached sprites never blink.
  const partyIcon = (mon) => {
    const node = monSprite(db, mon, 'box', 44);
    if (node instanceof HTMLImageElement) node.decoding = 'sync';
    return node;
  };

  const container = el('div', { className: 'pk-stack', style: { gap: '12px' } });

  function renderList() {
    if (!party.length) {
      container.replaceChildren(el('div', { className: 'pk-empty', text: '파티에 포켓몬이 없어요.' }));
      return;
    }
    const ballUrl = `url("${assetUrl('ui/party/member_ball.png')}")`;
    const canDrag = party.length > 1 && typeof onReorder === 'function';
    const grid = el('div', { className: 'pk-party-grid pk-ptx-grid' });
    for (let idx = 0; idx < 6; idx++) {
      const mon = party[idx];
      if (!mon) {
        grid.appendChild(el('div', { className: 'pk-party-card pk-ptx-card is-empty' }, [
          el('span', { className: 'pk-ball-mark pk-px is-off', 'aria-hidden': 'true', style: { backgroundImage: ballUrl } }),
          el('span', { className: 'pk-xs pk-muted', text: '빈 슬롯' }),
        ]));
        continue;
      }
      const egg = isEggMon(mon);
      const heldItem = egg ? null : heldItemOf(db, mon);
      const isLead = idx === 0;
      const { cur, max, pct } = monHp(mon);
      const fainted = !egg && cur <= 0;
      grid.appendChild(el('div', {
        className: `pk-party-card pk-ptx-card ${isLead ? 'is-lead' : ''} ${fainted ? 'is-fainted' : ''} ${egg ? 'is-egg' : ''} ${canDrag ? 'is-drag' : ''}`,
        dataset: { pkDropArea: 'party', pkIdx: idx, pkDrag: canDrag ? '1' : null, pkEgg: egg ? '1' : null },
      }, [
        el('div', { className: 'pk-party-top' }, [
          el('span', {
            className: `pk-ball-mark pk-px ${fainted || egg ? 'is-off' : ''}`,
            'aria-hidden': 'true',
            style: { backgroundImage: ballUrl },
          }),
          el('div', {
            className: 'pk-ptx-sprite',
            title: canDrag ? '끌어서 순서 바꾸기' : null,
            dataset: { pkGrip: canDrag ? '1' : null },
          }, [partyIcon(mon)]),
          el('div', { className: 'pk-stack', style: { gap: '3px', flex: '1', minWidth: '0' } }, [
            el('div', { className: 'pk-row-between', style: { gap: '4px', flexWrap: 'nowrap' } }, [
              el('div', { className: 'pk-row pk-ptx-name', style: { gap: '5px', minWidth: '0', flexWrap: 'nowrap' } }, [
                el('strong', {}, [monName(db, mon), shinyStar(mon)]),
                egg ? null : genderBadge(mon.gender),
                isLead ? el('span', { className: 'pk-pill pk-pill-good', text: '선두' }) : null,
              ]),
              el('span', { className: 'pk-ptx-lv', text: lvText(mon) }),
            ]),
            egg
              ? el('span', { className: 'pk-xs pk-muted pk-ptx-eggline', text: eggHatchLine(mon) })
              : el('div', { className: 'pk-ptx-hp' }, [
                el('span', { className: 'pk-ptx-hp-label', text: 'HP' }),
                el('div', { className: 'pk-hp-track' }, [
                  el('div', { className: `pk-hp-fill ${hpFillClass(pct)}`, style: { width: `${pct}%` } }),
                ]),
                el('span', { className: 'pk-ptx-hp-num', text: `${cur} / ${max}` }),
              ]),
          ]),
        ]),
        el('div', { className: 'pk-ptx-meta' }, egg ? [el('span', { className: 'pk-xs pk-muted', text: '배틀에 나갈 수 없어요' })] : [
          fainted ? el('span', { className: 'pk-pill pk-pill-bad', text: '기절' }) : statusPill(mon.status),
          heldItem
            ? el('span', { className: 'pk-pill' }, [itemImg(heldItem, 14), el('span', { text: heldItem.nameKo })])
            : el('span', { className: 'pk-xs pk-muted', text: '지닌 도구 없음' }),
          markBadge(mon),
        ]),
        el('div', { className: 'pk-ptx-actions' }, [
          el('button', {
            type: 'button',
            className: 'pk-btn pk-btn-sm',
            disabled: isLead || egg || typeof onSelectLead !== 'function',
            text: '선두로',
            onClick: () => onSelectLead?.(idx),
          }),
          el('button', {
            type: 'button',
            className: 'pk-btn pk-btn-sm pk-btn-primary',
            text: '상세 보기',
            dataset: { pkPartyDetail: idx },
            onClick: () => detail.open(mon),
          }),
          el('button', {
            type: 'button',
            className: 'pk-btn pk-btn-sm',
            disabled: party.length <= 1 || typeof onDepositPC !== 'function',
            text: '박스로 보내기',
            onClick: () => onDepositPC?.(idx),
          }),
        ]),
      ]));
    }
    container.replaceChildren(grid);
  }

  renderList();

  const { backdrop, panel: modalPanel, body: modalBody } = createModal({
    name: 'party',
    title: '포켓몬 파티',
    subtitle: `${party.length} / 6`,
    size: 'pk-modal-lg',
    onClose,
    bodyChildren: [container],
  });
  const panelNotice = createNotice(modalPanel);
  const notice = (text, bad = false) => (detail.isOpen ? detail.notice(text, bad) : panelNotice(text, bad));
  const detail = createDetailLayer(db, regionState, backdrop, {
    devMode,
    locate: (mon) => {
      const idx = party.indexOf(mon);
      return idx >= 0 ? { area: 'party', idx } : null;
    },
    whereOf: (loc) => `파티 ${loc.idx + 1}번`,
    onChange: () => {
      onChange?.();
      renderList();
    },
  });
  const dnd = attachDrag(backdrop, {
    scroller: () => detail.card() || modalBody,
    begin(node) {
      const moveDrag = beginMoveDrag(db, node);
      if (moveDrag !== undefined) return moveDrag;
      const mon = party[Number(node.dataset.pkIdx)];
      return mon ? { data: { kind: 'mon', mon }, ghost: [fluidSprite(partyIcon(mon), 'pk-drag-sprite')] } : null;
    },
    accepts: (data, area) => (data.kind === 'move' ? acceptsMoveDrop(data, area) : area.dataset.pkDropArea === 'party'),
    drop(data, area, node) {
      const { mon } = data;
      if (data.kind === 'move') {
        const idx = party.indexOf(mon);
        if (idx < 0 || !acceptsMoveDrop(data, area)) return false;
        const res = onReorderMoves?.(idx, data.idx, Number(area.dataset.pkMove));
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
      const from = party.indexOf(mon);
      const to = Number(area.dataset.pkIdx);
      if (from < 0 || from === to) return false;
      const res = onReorder(from, to);
      if (!res?.ok) {
        notice(res?.reason || '순서를 바꿀 수 없어요.', true);
        return false;
      }
      if (to === 0 || from === 0) notice(`${withJosa(monName(db, party[0]), '이', '가')} 선두가 되었어요!`);
      renderList();
      return true;
    },
  });
  backdrop.pkEscape = () => {
    if (dnd.cancel()) return true;
    if (detail.isOpen) {
      detail.close();
      return true;
    }
    return false;
  };
  return backdrop;
}
