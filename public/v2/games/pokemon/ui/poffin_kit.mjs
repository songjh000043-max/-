/** Parts of the Poffin windows that the department store shares: the picture, the words, the list with its detail, the counter. */
import { buyPoffin, caseRoom, FLAVOR_KO, hasCase, POFFIN_KO, POFFIN_PRICE, poffinLevel, poffinNameKo, samePoffin, STORE_POFFINS } from '../engine/poffin.mjs';
import { withJosa } from '../engine/josa.mjs';
import { assetUrl, el, getMoney, scrollChildIntoView } from './menu_kit.mjs';
import { shopPane } from './pt_fac.mjs';
import { ptFacts } from './pt_kit.mjs';

export const CASE_FROM_KO = '포핀케이스는 연고시티 포켓몬 애호가 클럽의 회장이 줘요.';

export function ensurePoffinStyle() {
  if (document.getElementById('pk-poffin-style')) return;
  const R = '.game-host[data-game="pokemon"]';
  const art = (name) => `url("${assetUrl(`ui/poffin/${name}.png`)}")`;
  const style = document.createElement('style');
  style.id = 'pk-poffin-style';
  style.textContent = `
${R} .pk-pof-ico { display: inline-block; flex: none; width: calc(var(--w) * 1px); height: calc(var(--w) * .75px); background: ${art('poffins')} calc(var(--t) * var(--w) * -1px) 0 / calc(var(--w) * ${POFFIN_KO.length}px) 100% no-repeat; }
${R} .pk-pof-ico.is-px { image-rendering: pixelated; }
${R} .pk-pof { display: grid; gap: 8px; min-width: 0; }
${R} .pk-pof-lv { flex: none; font-size: 14px; font-weight: 700; color: #506070; white-space: nowrap; font-variant-numeric: tabular-nums; }
${R} .pk-pof-acts { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
${R} .pk-pof .pk-shopx-list { max-height: min(40dvh, 284px); }
${R} .pk-pof .pk-shopx-pay { display: flex; flex-wrap: wrap; justify-content: flex-end; }
${R} .pk-pof-done { display: grid; justify-items: center; gap: 4px; padding: 12px 14px; text-align: center; }
${R} .pk-pof-done > strong { font-size: 18px; }
${R} .pk-pof-done > small { font-size: 14px; }
${R} .pk-pot { --k: 1; position: relative; justify-self: center; width: calc(var(--k) * 256px); height: calc(var(--k) * 192px); overflow: hidden; border: 2px solid #314a62; box-sizing: content-box; background: ${art('table')} 0 0 / 100% 100%; image-rendering: pixelated; cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; outline: 0; }
${R} .pk-pot:focus-visible { border-color: #f05800; }
${R} .pk-pot.is-held { cursor: grabbing; }
${R} .pk-pot > i { position: absolute; inset: 0; pointer-events: none; }
${R} .pk-pot-fire { background: ${art('flames')} 0 0 / 100% 100%; animation: pk-pot-fire .5s steps(2, jump-none) infinite; }
@keyframes pk-pot-fire { to { opacity: .55; } }
${R} .pk-pot-ring { background: ${art('pot')} 0 0 / 100% 100%; }
${R} .pk-pot > .pk-pot-dough { inset: auto; left: calc(var(--k) * 46px); top: calc(var(--k) * 14px); width: calc(var(--k) * 164px); height: calc(var(--k) * 164px); border-radius: 50%; background: ${art('batter')} calc(var(--step) * var(--k) * -164px) 0 / calc(var(--k) * 492px) 100%; }
${R} .pk-pot.is-spill > .pk-pot-dough { z-index: 1; width: calc(var(--k) * 192px); height: calc(var(--k) * 192px); left: calc(var(--k) * 32px); top: 0; background-size: calc(var(--k) * 576px) 100%; background-position-x: calc(var(--step) * var(--k) * -192px); }
${R} .pk-pot.is-burn > .pk-pot-dough { filter: brightness(.55); }
${R} .pk-pot > .pk-pot-arrow { z-index: 2; inset: auto; left: calc(var(--k) * 80px); top: calc(var(--k) * 52px); width: calc(var(--k) * 96px); height: calc(var(--k) * 88px); background: ${art('arrow')} 0 0 / 100% 100%; }
${R} .pk-pot[data-pk-dir="1"] > .pk-pot-arrow { transform: scaleX(-1); }
${R} .pk-pot-steps { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; justify-self: center; width: min(100%, 260px); }
${R} .pk-pot-steps > i { height: 10px; border: 2px solid #314a62; background: linear-gradient(90deg, #f6ac52 calc(var(--p) * 1%), #fff 0); }
@container pk-modal (min-width: 536px) { @media (min-height: 700px) { ${R} .pk-pot { --k: 2; } } }
@container pk-modal (max-width: 520px) { @media (max-height: 700px) {
  ${R} .pk-pof .pk-shopx-list { max-height: 30dvh; }
  ${R} .pk-pof-store .pk-shopx-list { max-height: max(88px, calc(100dvh - 542px)); }
} }
@media (prefers-reduced-motion: reduce) { ${R} .pk-pot-fire { animation: none; } }
`;
  document.head.append(style);
}

export function poffinIcon(poffin, width = 30) {
  const node = el('i', { className: `pk-pof-ico ${width % 48 ? '' : 'is-px'}`.trim(), 'aria-hidden': 'true' });
  node.style.setProperty('--t', poffin.type);
  node.style.setProperty('--w', width);
  return node;
}

/** `떫은맛 32 · 단맛 32` */
export const tastesKo = (f) => f.map((v, i) => (v ? `${FLAVOR_KO[i]} ${v}` : '')).filter(Boolean).join(' · ');

/**
 * The list of the shops without a price: `{ icon(size), name, side, count, title?, meta, text, data, acts() }`. Choosing
 * a row shows it below with its buttons. `at` = the row to start on.
 */
export function choicePane(label, rows, { at = 0 } = {}) {
  const detailEl = el('div', { className: 'pk-shopx-detail pk-pt-win' });
  const select = (i) => {
    nodes.forEach((n, j) => {
      n.classList.toggle('is-peek', i === j);
      n.setAttribute('aria-selected', String(i === j));
    });
    const row = rows[i];
    detailEl.replaceChildren(
      el('span', { className: 'pk-shopx-pad' }, [row.icon(48)]),
      el('div', { className: 'pk-shopx-about' }, [
        el('div', { className: 'pk-shopx-head' }, [el('strong', { text: row.title || row.name })]),
        el('span', { className: 'pk-shopx-meta' }, ptFacts(row.meta)),
        row.text ? el('span', { className: 'pk-shopx-text', text: row.text }) : null,
      ].filter(Boolean)),
      el('div', { className: 'pk-shopx-pay' }, row.acts()),
    );
  };
  const nodes = rows.map((row, i) => el('button', {
    type: 'button', role: 'option', className: 'pk-shopx-row', 'aria-selected': 'false', dataset: row.data,
    onClick: () => select(i), onFocus: () => select(i),
    onKeyDown: (ev) => {
      const next = nodes[i + ({ ArrowDown: 1, ArrowUp: -1 }[ev.key] || 0)];
      if (!next || next === nodes[i]) return;
      ev.preventDefault();
      reach(next);
    },
  }, [el('span', { className: 'pk-shopx-ico' }, [row.icon(30)]), el('span', { className: 'pk-shopx-name', text: row.name }),
    el('span', { className: 'pk-pof-lv', text: row.side }), el('span', { className: 'pk-shopx-count', text: `×${row.count}` })]));
  const listEl = el('div', { className: 'pk-shopx-list pk-pt-scroll', role: 'listbox', 'aria-label': label }, nodes);
  /** Only the list moves to the row, never the window or the page. */
  const reach = (row) => {
    if (!row) return;
    row.focus({ preventScroll: true });
    scrollChildIntoView(listEl, row);
  };
  const first = Math.min(at, rows.length - 1);
  select(first);
  return { node: el('div', { className: 'pk-shopx' }, [listEl, detailEl]), focus: () => reach(nodes[first]) };
}

/** Veilstone Department Store B1F: the ten Poffins, straight into the case. */
export function poffinShop(rs, { notice, onBought }) {
  ensurePoffinStyle();
  const owns = hasCase(rs);
  const pane = shopPane({
    label: '포핀',
    enabled: owns,
    short: owns ? '살 수 없어요' : '케이스가 없어요',
    onTrade: (entry, qty, total, done) => {
      const res = buyPoffin(rs, entry.poffin, qty);
      notice(res.ok ? `${entry.name} ${withJosa(`${qty}개`, '을', '를')} 포핀케이스에 담았어요.` : res.reason, !res.ok);
      if (res.ok) onBought();
      done(res.ok);
    },
  });
  pane.set(STORE_POFFINS.map((poffin) => ({
    key: String(poffin.type),
    poffin,
    icon: (size) => poffinIcon(poffin, size),
    name: poffinNameKo(poffin),
    unit: POFFIN_PRICE,
    count: () => (rs.poffins || []).filter((p) => samePoffin(p, poffin)).length,
    max: () => Math.min(Math.floor(getMoney(rs) / POFFIN_PRICE), caseRoom(rs)),
    meta: () => (owns ? `빈자리 ${caseRoom(rs)}` : ''),
    text: `Lv.${poffinLevel(poffin)} · ${tastesKo(poffin.f)}`,
    data: { pkPoffin: poffin.type },
    btnData: { pkPoffinBuy: poffin.type },
  })));
  return el('div', { className: 'pk-pof-store' }, [pane.node]);
}
