// Styles of the apricorn windows (ui/apricorn.mjs): the trees, the box, Kurt's counter and the shaker.

import { assetUrl } from './menu_kit.mjs';

const G = '.game-host[data-game="pokemon"]';
const FRAME = 'border: 2px solid #314a62; border-radius: 0; background: #fff; box-shadow: inset 0 0 0 2px #acbdc5;';
const RING = 'outline: 3px solid #f05800; outline-offset: -3px;';

/** The trees are sheets of three 32 × 32 frames; the first one is the tree at rest. */
export const treeArt = (color) => `url("${assetUrl(`ui/johto/apricorn_tree_${color}.png`)}")`;

const CSS = `
${G} .pk-apr { display: grid; gap: 8px; min-width: 0; }
${G} .pk-apr-list { ${FRAME} display: grid; min-width: 0; padding: 4px; color: #283038; }
${G} .pk-apr-row { display: flex; align-items: center; gap: 10px; min-width: 0; min-height: 72px; padding: 4px 8px; border-bottom: 2px solid #dee6ea; }
${G} .pk-apr-row:last-child { border-bottom: 0; }
${G} .pk-apr-tree { flex: none; width: 64px; height: 64px; background-size: 64px 192px; background-repeat: no-repeat; image-rendering: pixelated; }
${G} .pk-apr-tree.is-small { width: 32px; height: 32px; background-size: 32px 96px; }
${G} .pk-apr-row.is-bare .pk-apr-tree { filter: grayscale(1); opacity: .55; }
${G} .pk-apr-row > div { flex: 1 1 auto; display: grid; gap: 2px; min-width: 0; }
${G} .pk-apr-row strong { font-size: 15px; line-height: 1.25; word-break: keep-all; }
${G} .pk-apr-row small { color: #506070; font-size: 13px; line-height: 1.35; word-break: keep-all; font-variant-numeric: tabular-nums; }
${G} .pk-fx .pk-apr-row > .pk-pt-btn { flex: none; min-width: 84px; min-height: 44px; }
${G} .pk-apr-where { grid-template-columns: repeat(2, minmax(0, 1fr)); }
${G} .pk-apr-where .pk-apr-row { min-height: 44px; gap: 6px; padding: 2px 4px; }
${G} .pk-apr-where .pk-apr-row strong { font-size: 14px; }
${G} .pk-apr-where .pk-apr-row small { font-size: 12px; }
${G} .pk-apr-box { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px; min-width: 0; }
${G} .pk-apr-cell { ${FRAME} display: grid; justify-items: center; align-content: center; gap: 1px; min-width: 0; min-height: 76px; margin: 0; padding: 4px 2px; color: #283038; font: inherit; font-size: 13px; font-weight: 700; line-height: 1.2; text-align: center; font-variant-numeric: tabular-nums; }
${G} button.pk-apr-cell { cursor: pointer; touch-action: manipulation; }
${G} button.pk-apr-cell:disabled { opacity: 1; background: #e4ecf0; color: #505a68; cursor: default; }
${G} button.pk-apr-cell:disabled img { opacity: .5; }
${G} .pk-apr-cell[aria-pressed="true"] { box-shadow: inset 0 0 0 3px #e83820; }
${G} .pk-apr-cell:focus-visible { ${RING} }
${G} .pk-apr-cell > img { image-rendering: pixelated; }
/* The fruit is drawn in the upper left of its 32 × 32 picture. */
${G} .pk-apr-cell > img, ${G} .pk-apr-shaker img { transform: translate(4px, 4px); }
${G} .pk-apr-make { ${FRAME} display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 8px 12px; padding: 10px 12px; color: #283038; }
${G} .pk-apr-swap { display: flex; align-items: center; gap: 6px; font-weight: 700; }
${G} .pk-apr-make p { margin: 0; font-size: 13px; line-height: 1.45; word-break: keep-all; }
${G} .pk-apr-make strong { font-size: 15px; }
${G} .pk-apr-pay { grid-column: 1 / -1; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
${G} .pk-fx .pk-apr-pay > .pk-pt-btn { flex: 1 1 140px; min-height: 44px; }
${G} .pk-apr-shaker { ${FRAME} display: grid; justify-items: center; gap: 6px; padding: 10px 12px; color: #283038; text-align: center; }
${G} .pk-apr-shaker > span { display: flex; gap: 4px; }
${G} .pk-apr-shaker i { display: grid; place-items: center; width: 40px; height: 40px; border: 2px dashed #98a8b4; }
${G} .pk-apr-shaker i.is-full { border: 2px solid #314a62; background: #e4f4f8; }
${G} .pk-apr-shaker strong { font-size: 16px; }
${G} .pk-apr-shaker small { font-size: 13px; line-height: 1.4; word-break: keep-all; }
${G} .pk-apr-acts { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 8px; }
${G} .pk-fx .pk-apr-acts > .pk-pt-btn { min-width: 0; min-height: 44px; }
@container pk-modal (max-width: 420px) {
  ${G} .pk-apr-box { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  ${G} .pk-apr-row { gap: 6px; padding: 4px; }
  ${G} .pk-apr-make { grid-template-columns: minmax(0, 1fr); }
}
`;

export function ensureApricornStyle() {
  if (document.getElementById('pk-apricorn-style')) return;
  const style = document.createElement('style');
  style.id = 'pk-apricorn-style';
  style.textContent = CSS;
  document.head.append(style);
}
