// Styles: the bag (modal and battle) and the TM list. Injected with the other menu styles by `ensureMenuStyles()`.
// Colours and pixel sizes are read off assets/ui/bag/bag_ui_main.png (256×192); --u is one of its pixels.

/** Hard-edged stripes, one [colour, art pixels] per band. The first band also covers `start`, the last one the rest. */
function bands(list, start = '0px') {
  let at = 0;
  return `linear-gradient(${list.map(([color, size], i) => {
    const from = i ? `calc(${start} + var(--u) * ${at}) ` : '0 ';
    at += size || 0;
    return `${color} ${from}${i < list.length - 1 ? `calc(${start} + var(--u) * ${at})` : '100%'}`;
  }).join(', ')})`;
}

// The 84 rows of the blue stage.
const STAGE = bands([
  ['#acd5ff', 7], ['#b4d5ff', 1], ['#b4deff', 1], ['#b4d5ff', 6], ['#b4deff', 1], ['#b4e6ff', 1], ['#b4deff', 6], ['#b4e6ff', 2],
  ['#b4deff', 6], ['#b4e6ff', 1], ['#bdeef6', 1], ['#b4e6ff', 6], ['#bdeef6', 2], ['#b4e6ff', 6], ['#bdeef6', 2], ['#b4e6ff', 6],
  ['#bdeef6', 1], ['#b4e6ff', 1], ['#b4deff', 6], ['#b4e6ff', 1], ['#b4deff', 1], ['#b4d5ff', 6], ['#b4deff', 1], ['#b4d5ff', 1],
  ['#acd5ff', 6], ['#b4d5ff', 1], ['#acd5ff', 1], ['#a4cdf6'],
]);
const mix = (a, b) => [[a, 0], [b, 2], [a, 1], [b, 2], [a, 1], [b, 2], [a, 1], [b]];
const GREEN = bands(mix('#8be662', '#5acd52'), '52%');
const ORANGE = bands(mix('#f6ac52', '#ffcd62'), '46%');

/** One-step pixel corner of `n`. */
const notch = (n) => `polygon(${n} 0, calc(100% - ${n}) 0, calc(100% - ${n}) ${n}, 100% ${n}, 100% calc(100% - ${n}), calc(100% - ${n}) calc(100% - ${n}), calc(100% - ${n}) 100%, ${n} 100%, ${n} calc(100% - ${n}), 0 calc(100% - ${n}), 0 ${n}, ${n} ${n})`;
const FOLDER = 'polygon(0 0, 100% 0, 100% 100%, calc(var(--cut) + var(--u) * 8) 100%, var(--cut) calc(100% - var(--u) * 8), 0 calc(100% - var(--u) * 8))';

export const PT_BAG_CSS = String.raw`
/* ------------------------------ Bag modal ------------------------------- */
.game-host[data-game="pokemon"] .pk-modal.pk-bagx-win { max-height: calc(100dvh - 24px); }
.game-host[data-game="pokemon"] .pk-bagx-win > .pk-modal-body { padding: 0; gap: 0; background: #7352f6; }
.game-host[data-game="pokemon"] .pk-bagx {
  --u: 3px;
  --ink: #282840;
  flex: 1 0 auto;
  display: grid;
  grid-template: minmax(0, 1fr) auto / calc(var(--u) * 104) minmax(0, 1fr);
  min-width: 0;
  height: calc(var(--u) * 192);
  color: var(--ink);
}
.game-host[data-game="pokemon"] .pk-bagx :focus-visible { outline: 2px solid #d02020; outline-offset: -4px; }

/* Left: blue stage with the bag, then the orange pocket folder */
.game-host[data-game="pokemon"] .pk-bagx-side { display: flex; flex-direction: column; min-width: 0; min-height: 0; background: #a4cdf6; }
.game-host[data-game="pokemon"] .pk-bagx-scene {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  place-items: center;
  overflow: hidden;
  background: ${STAGE} 0 100% / 100% calc(var(--u) * 84);
}
/* Shadow: the stepped grey ellipse of the art */
.game-host[data-game="pokemon"] .pk-bagx-scene::before {
  content: "";
  position: absolute;
  left: 50%;
  top: calc(50% + var(--cell) / 2 - var(--cell) / 64 * 7);
  width: calc(var(--cell) / 64 * 50);
  height: calc(var(--cell) / 64 * 10);
  margin-left: calc(var(--cell) / 64 * -25);
  background: #949494;
  clip-path: polygon(30% 0, 70% 0, 70% 10%, 86% 10%, 86% 20%, 94% 20%, 94% 30%, 100% 30%, 100% 70%, 94% 70%, 94% 80%, 86% 80%, 86% 90%, 70% 90%, 70% 100%, 30% 100%, 30% 90%, 14% 90%, 14% 80%, 6% 80%, 6% 70%, 0 70%, 0 30%, 6% 30%, 6% 20%, 14% 20%, 14% 10%, 30% 10%);
}
.game-host[data-game="pokemon"] .pk-bagx-plate {
  position: absolute;
  z-index: 1;
  left: var(--u);
  top: var(--u);
  display: grid;
  place-items: center;
  width: calc(var(--u) * 46);
  height: 32px;
  border: var(--u) solid #6aacc5;
  background: repeating-linear-gradient(#9cdee6 0 var(--u), #7bd5de var(--u) calc(var(--u) * 4));
  clip-path: ${notch('var(--u)')};
  color: #38288c;
  font-size: 15px;
  font-weight: 800;
  line-height: 1;
  letter-spacing: 3px;
  text-indent: 3px;
  text-shadow: 1px 1px 0 #f8ffff;
}
.game-host[data-game="pokemon"] .pk-bagx-scene { --cell: calc(var(--u) * 64); }
.game-host[data-game="pokemon"] .pk-bagx-sprite {
  position: relative;
  width: var(--cell);
  height: var(--cell);
  background-size: var(--cell) calc(var(--cell) * 8);
  background-position: 0 calc(var(--cell) * var(--frame, 0) * -1);
  background-repeat: no-repeat;
  image-rendering: pixelated;
  transform-origin: 50% 90%;
}
.game-host[data-game="pokemon"] .pk-bagx-pocket {
  --cut: 45%;
  position: relative;
  flex: none;
  display: grid;
  gap: 6px;
  min-width: 0;
  padding: 10px 10px 0;
  background: #c56a41;
  clip-path: ${FOLDER};
}
.game-host[data-game="pokemon"] .pk-bagx-pocket::before { content: ""; position: absolute; inset: var(--u) var(--u) var(--u) 0; background: ${ORANGE}; clip-path: ${FOLDER}; }
.game-host[data-game="pokemon"] .pk-bagx-pocket > * { position: relative; }
.game-host[data-game="pokemon"] .pk-bagx-tabs { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); border: 2px solid #ffcd62; background: #737b94; }
.game-host[data-game="pokemon"] .pk-bagx-tabs button {
  position: relative;
  display: grid;
  place-items: center;
  height: 40px;
  min-width: 0;
  min-height: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: none;
  box-shadow: none;
  cursor: pointer;
}
.game-host[data-game="pokemon"] .pk-bagx-tabs button.is-active { background: #c5dee6; box-shadow: inset 0 0 0 3px #e83820, inset 0 0 0 5px #ffffff; }
.game-host[data-game="pokemon"] .pk-bagx-tabs button:focus-visible { outline: 2px solid #ffffff; outline-offset: -2px; }
.game-host[data-game="pokemon"] .pk-bagx-ico { display: block; flex: none; width: 26px; height: 26px; background-repeat: no-repeat; image-rendering: pixelated; }
.game-host[data-game="pokemon"] .pk-bagx-dial {
  display: grid;
  grid-template-columns: 40px minmax(0, 1fr) 40px;
  align-items: center;
  height: 48px;
  border: 4px solid #bd8b8b;
  background: #ffffff;
  box-shadow: inset 2px 0 0 #c5dee6, inset -2px 0 0 #c5dee6;
  clip-path: ${notch('2px')};
}
.game-host[data-game="pokemon"] .pk-bagx-dial button { display: grid; place-items: center; height: 40px; min-height: 0; padding: 0; border: 0; border-radius: 0; background: none; box-shadow: none; cursor: pointer; }
.game-host[data-game="pokemon"] .pk-bagx-dial button::before {
  content: "";
  width: 10px;
  height: 20px;
  background: #d83820;
  clip-path: polygon(0 0, 20% 0, 20% 10%, 40% 10%, 40% 20%, 60% 20%, 60% 30%, 80% 30%, 80% 40%, 100% 40%, 100% 60%, 80% 60%, 80% 70%, 60% 70%, 60% 80%, 40% 80%, 40% 90%, 20% 90%, 20% 100%, 0 100%);
}
.game-host[data-game="pokemon"] .pk-bagx-dial button.is-prev::before { transform: scaleX(-1); }
.game-host[data-game="pokemon"] .pk-bagx-pocketname { min-width: 0; font-size: 16px; line-height: 1.2; text-align: center; text-shadow: 1px 1px 0 #c8d0d8; word-break: keep-all; }
.game-host[data-game="pokemon"] .pk-bagx-pocketmark { justify-self: end; height: 24px; color: #6a3418; font-size: 14px; font-weight: 900; line-height: 20px; letter-spacing: 4px; }

/* Right: green board, white window */
.game-host[data-game="pokemon"] .pk-bagx-main {
  position: relative;
  display: grid;
  grid-template: minmax(0, 1fr) auto / minmax(0, 1fr);
  gap: 6px;
  min-width: 0;
  min-height: 0;
  padding: calc(var(--u) * 4);
  padding-left: calc(var(--u) * 3);
  border: solid #949494;
  border-width: var(--u) 0 var(--u) var(--u);
  background: ${GREEN};
}
.game-host[data-game="pokemon"] .pk-bagx-main::before,
.game-host[data-game="pokemon"] .pk-bagx-main::after {
  content: "";
  position: absolute;
  top: calc(var(--u) * -1);
  left: calc(var(--u) * -8);
  width: calc(var(--u) * 9);
  height: calc(var(--u) * 41);
  background: #949494;
  clip-path: polygon(0 0, 100% 0, 100% 100%, calc(100% - var(--u)) 100%, 0 calc(100% - var(--u) * 8));
  pointer-events: none;
}
.game-host[data-game="pokemon"] .pk-bagx-main::after { top: 0; left: calc(var(--u) * -7); height: calc(var(--u) * 39); background: #8be662; }
.game-host[data-game="pokemon"] .pk-bagx-list,
.game-host[data-game="pokemon"] .pk-bagx-picker {
  grid-area: 1 / 1;
  min-width: 0;
  min-height: 0;
  padding: calc(var(--u) * 2);
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  border: calc(var(--u) * 2) solid #737b94;
  background: #ffffff;
  box-shadow: inset 0 0 0 var(--u) #bdd5de, inset 0 0 0 calc(var(--u) * 2) #deeeee;
  clip-path: ${notch('var(--u)')};
  scrollbar-color: #737b94 #deeeee;
}
.game-host[data-game="pokemon"] .pk-bagx-row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: 40px;
  min-height: 0;
  margin: 0;
  padding: 0 12px;
  border: 0;
  border-radius: 0;
  background: none;
  box-shadow: none;
  color: var(--ink);
  text-align: left;
  text-shadow: 1px 1px 0 #d0d4dc;
  cursor: pointer;
}
/* The red frame cursor */
.game-host[data-game="pokemon"] .pk-bagx-row.is-peek::before {
  content: "";
  position: absolute;
  inset: 0;
  border: 3px solid #e83820;
  box-shadow: inset 0 0 0 1px #ffb0a0;
  clip-path: ${notch('3px')};
  pointer-events: none;
}
@media (hover: hover) {
  .game-host[data-game="pokemon"] .pk-bagx-row:not(.is-peek):hover { background: #e4f4f8; }
}
.game-host[data-game="pokemon"] .pk-bagx-rowicon { flex: none; display: grid; place-items: center; width: 28px; }
.game-host[data-game="pokemon"] .pk-bagx-name { flex: 1 1 auto; min-width: 0; font-size: 15px; font-weight: 700; line-height: 1.2; word-break: keep-all; }
.game-host[data-game="pokemon"] .pk-bagx-count { flex: none; min-width: 40px; font-size: 15px; font-weight: 700; text-align: right; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-bagx-state { flex: none; color: #585868; font-size: 12px; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-bagx-state.is-on { color: #186838; }
.game-host[data-game="pokemon"] .pk-bagx .pk-empty { margin: 0; padding: 24px 16px; border: 0; background: none; color: #585868; }

/* The last used item: a second small window on the board */
.game-host[data-game="pokemon"] .pk-bagx-recent {
  grid-row: 2;
  display: grid;
  grid-template-columns: 28px minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
  padding: 0 0 0 10px;
  border: 4px solid #737b94;
  background: #deeeee;
  clip-path: ${notch('2px')};
}
.game-host[data-game="pokemon"] .pk-bagx-recent[hidden] { display: none; }
.game-host[data-game="pokemon"] .pk-bagx-recent-name { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 10px; min-width: 0; font-size: 14px; line-height: 1.25; }
.game-host[data-game="pokemon"] .pk-bagx-recent-name small { color: #505870; font-size: 12px; }

/* TM search inside the bag */
.game-host[data-game="pokemon"] .pk-tm-pocket { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-tm-tools { display: grid; gap: 8px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-bagx .pk-tm-pocket { gap: 0; }
.game-host[data-game="pokemon"] .pk-bagx .pk-tm-tools { position: sticky; top: 0; z-index: 2; gap: 0; padding: 6px 8px 0; border-bottom: 2px solid #737b94; background: #deeeee; }
.game-host[data-game="pokemon"] .pk-bagx .pk-tm-tools .pk-dev-filter { gap: 4px; }
.game-host[data-game="pokemon"] .pk-bagx .pk-tm-tools .pk-input { min-height: 40px; padding: 4px 8px; border: 2px solid #737b94; border-radius: 0; background: #ffffff; box-shadow: none; color: var(--ink); font-size: 13px; }
.game-host[data-game="pokemon"] .pk-bagx .pk-tm-tools .pk-input::placeholder { color: #585868; opacity: 1; }
.game-host[data-game="pokemon"] .pk-bagx .pk-tm-tools .pk-dev-check { min-height: 40px; color: var(--ink); font-size: 12px; }
.game-host[data-game="pokemon"] .pk-bagx .pk-tm-tools .pk-dev-check input { width: 18px; height: 18px; accent-color: #7352f6; }
.game-host[data-game="pokemon"] .pk-bagx .pk-tm-tools .pk-muted { color: #505870; }
.game-host[data-game="pokemon"] .pk-bagx .pk-tm-list { display: block; }
.game-host[data-game="pokemon"] .pk-bagx .pk-tm-list .pk-bagx-row { content-visibility: auto; contain-intrinsic-size: auto 40px; }

/* TM rows of the department store */
.game-host[data-game="pokemon"] .pk-tm-list .pk-item-row { flex-wrap: nowrap; gap: 6px; padding: 8px; }
.game-host[data-game="pokemon"] .pk-tm-list .pk-item-actions { width: auto; }
.game-host[data-game="pokemon"] .pk-tm-list .pk-item-info { flex: 1 1 0; }
.game-host[data-game="pokemon"] .pk-tm-list .pk-item-info > span { line-height: 1.4; }

/* Party choice over the list */
.game-host[data-game="pokemon"] .pk-bagx-picker { z-index: 3; display: grid; align-content: start; gap: 6px; background: #deeeee; box-shadow: none; }
.game-host[data-game="pokemon"] .pk-bagx-picker[hidden] { display: none; }
.game-host[data-game="pokemon"] .pk-bagx-picker .pk-pt-msg { min-height: 44px; }
.game-host[data-game="pokemon"] .pk-modal .pk-bagx-picker .pk-target-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; }
.game-host[data-game="pokemon"] .pk-bagx-picker .pk-target-card {
  gap: 6px;
  min-height: 64px;
  padding: 6px 8px;
  border: 2px solid #737b94;
  border-radius: 0;
  background: #ffffff;
  box-shadow: inset -2px -2px 0 #c5dee6;
  clip-path: ${notch('2px')};
  color: var(--ink);
}
.game-host[data-game="pokemon"] .pk-bagx-picker .pk-target-card:disabled { opacity: 1; background: #c8ccd8; box-shadow: none; }
.game-host[data-game="pokemon"] .pk-bagx-picker .pk-target-card:disabled > img { opacity: 0.55; }
@media (hover: hover) {
  .game-host[data-game="pokemon"] .pk-bagx-picker .pk-target-card:hover:not(:disabled) { border-color: #e83820; background: #ffffff; box-shadow: inset 0 0 0 1px #e83820; }
}
.game-host[data-game="pokemon"] .pk-bagx-mon { flex: 1 1 auto; display: grid; gap: 2px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-bagx-montop { display: flex; flex-wrap: wrap; align-items: center; gap: 1px 6px; min-width: 0; font-size: 11px; line-height: 1.25; }
.game-host[data-game="pokemon"] .pk-bagx-montop strong { font-size: 13px; overflow-wrap: anywhere; }
.game-host[data-game="pokemon"] .pk-bagx-hint { color: #186038; font-size: 12px; font-weight: 700; line-height: 1.25; word-break: keep-all; overflow-wrap: anywhere; }
.game-host[data-game="pokemon"] .pk-target-card:disabled .pk-bagx-hint { color: #383848; }

/* Bottom: violet description bar */
.game-host[data-game="pokemon"] .pk-bagx-detail {
  grid-column: 1 / -1;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 14px;
  min-height: calc(var(--u) * 48);
  padding: calc(var(--u) * 3 + 6px) 14px 8px 10px;
  background: ${bands([['#a4cdf6', 1], ['#52629c', 2], ['#a4acf6', 1], ['#7352f6']])};
  color: #ffffff;
}
.game-host[data-game="pokemon"] .pk-bagx-pad {
  display: grid;
  place-items: center;
  width: calc(var(--u) * 32);
  height: calc(var(--u) * 32);
  border: calc(var(--u) * 2) solid;
  border-color: #737b94 #a4acf6 #a4acf6 #737b94;
  background: #ffffff;
  clip-path: ${notch('var(--u)')};
}
.game-host[data-game="pokemon"] .pk-bagx-pad .pk-bagx-ico { transform: scale(2); }
.game-host[data-game="pokemon"] .pk-bagx .pk-item-icon.pk-muted { background: transparent !important; border-color: transparent !important; color: #505870; }
.game-host[data-game="pokemon"] .pk-bagx-detail-body { display: grid; align-content: safe center; gap: 3px; min-width: 0; max-height: 112px; overflow-x: hidden; overflow-y: auto; scrollbar-color: #ffffff #52629c; text-shadow: 1px 1px 0 #3c2898; }
.game-host[data-game="pokemon"] .pk-bagx-detail-head { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; padding: 1px; font-size: 17px; line-height: 1.3; }
.game-host[data-game="pokemon"] .pk-bagx-detail-meta { font-size: 13px; line-height: 1.35; }
.game-host[data-game="pokemon"] .pk-bagx-detail-text { font-size: 15px; font-weight: 600; line-height: 1.45; word-break: keep-all; overflow-wrap: anywhere; }
.game-host[data-game="pokemon"] .pk-bagx-detail-note { color: #ffffcd; font-size: 12px; line-height: 1.35; word-break: keep-all; }
.game-host[data-game="pokemon"] .pk-bagx-acts { display: flex; gap: 6px; }

/* Buttons of the bag: flat plates with a hard bevel, in the folder / board / plate colours */
.game-host[data-game="pokemon"] :is(.pk-bagx, .pk-bagb) .pk-pt-btn {
  --hi: #d8f8f8;
  --lo: #6aacc5;
  min-height: 40px;
  padding: 6px 14px;
  border: 2px solid #404868;
  border-radius: 0;
  background: #9cdee6;
  box-shadow: inset 2px 2px 0 var(--hi), inset -2px -2px 0 var(--lo);
  clip-path: ${notch('2px')};
  color: #202048;
  font-size: 14px;
  text-shadow: none;
  white-space: nowrap;
}
.game-host[data-game="pokemon"] :is(.pk-bagx, .pk-bagb) .pk-pt-btn.is-main { --hi: #fff0b0; --lo: #f6ac52; background: #ffcd62; color: #402008; }
.game-host[data-game="pokemon"] :is(.pk-bagx, .pk-bagb) .pk-pt-btn.is-mint { --hi: #d8ffc0; --lo: #5acd52; background: #8be662; color: #103818; }
.game-host[data-game="pokemon"] :is(.pk-bagx, .pk-bagb) .pk-pt-btn:active:not(:disabled) { transform: none; box-shadow: inset 2px 2px 0 var(--lo), inset -2px -2px 0 var(--hi); }
.game-host[data-game="pokemon"] :is(.pk-bagx, .pk-bagb) .pk-pt-btn:disabled { background: #b4b8c8; box-shadow: none; color: #383848; }

/* Low windows: the art at 2x, the board takes what is left */
@container pk-modal (min-width: 681px) {
  @media (max-height: 669px) {
    .game-host[data-game="pokemon"] .pk-bagx { --u: 2px; grid-template-columns: 232px minmax(0, 1fr); flex: 1 1 auto; height: calc(100dvh - 92px); min-height: 400px; }
  }
}
/* Compact: bag and folder side by side, then the board, then the bar */
@container pk-modal (max-width: 680px) {
  .game-host[data-game="pokemon"] .pk-bagx { --u: 2px; grid-template: auto minmax(0, 1fr) auto / minmax(0, 1fr); flex: 1 1 auto; height: auto; min-height: 400px; }
  .game-host[data-game="pokemon"] .pk-bagx-side { display: grid; grid-template-columns: 136px minmax(0, 1fr); }
  .game-host[data-game="pokemon"] .pk-bagx-plate,
  .game-host[data-game="pokemon"] .pk-bagx-pocketmark,
  .game-host[data-game="pokemon"] .pk-bagx-main::before,
  .game-host[data-game="pokemon"] .pk-bagx-main::after { display: none; }
  .game-host[data-game="pokemon"] .pk-bagx-pocket { align-content: center; gap: 4px; padding: 6px; clip-path: none; }
  .game-host[data-game="pokemon"] .pk-bagx-pocket::before { inset: 0 0 0 2px; clip-path: none; }
  .game-host[data-game="pokemon"] .pk-bagx-main { padding: 6px; border-width: 2px 0; }
  .game-host[data-game="pokemon"] .pk-bagx-row { gap: 6px; height: 42px; padding: 0 9px; }
  .game-host[data-game="pokemon"] .pk-bagx-count { min-width: 34px; }
  .game-host[data-game="pokemon"] .pk-bagx .pk-tm-tools { position: static; }
  .game-host[data-game="pokemon"] .pk-bagx-detail { grid-template-columns: auto minmax(0, 1fr); gap: 7px 10px; min-height: 0; padding: 14px 8px 8px; }
  .game-host[data-game="pokemon"] .pk-bagx-pad { align-self: start; }
  .game-host[data-game="pokemon"] .pk-bagx-detail-body { min-height: 64px; max-height: 96px; }
  .game-host[data-game="pokemon"] .pk-bagx-detail-head { font-size: 15px; }
  .game-host[data-game="pokemon"] .pk-bagx-detail-meta { font-size: 12px; }
  .game-host[data-game="pokemon"] .pk-bagx-detail-text { font-size: 13px; }
  .game-host[data-game="pokemon"] .pk-bagx-acts { grid-column: 1 / -1; }
  .game-host[data-game="pokemon"] .pk-bagx-acts .pk-pt-btn { flex: 1 1 0; padding: 6px; }
  .game-host[data-game="pokemon"] .pk-bagx-picker .pk-pt-msg { min-height: 36px; padding: 5px 10px; font-size: 13px; }
  .game-host[data-game="pokemon"] .pk-bagx-picker .pk-target-card { gap: 4px; padding: 5px 6px; }
}
@container pk-modal (max-width: 340px) {
  .game-host[data-game="pokemon"] .pk-bagx-side { grid-template-columns: 76px minmax(0, 1fr); }
  .game-host[data-game="pokemon"] .pk-bagx-row .pk-pt-cat { display: none; }
}
/* Short and narrow: a 1x bag, less text at once, and the party choice takes the header's room too. */
@container pk-modal (max-width: 680px) {
  @media (max-height: 700px) {
    .game-host[data-game="pokemon"] .pk-bagx-side { grid-template-columns: 76px minmax(0, 1fr); }
    .game-host[data-game="pokemon"] .pk-bagx-scene { --cell: 64px; }
    .game-host[data-game="pokemon"] .pk-bagx-detail-body { max-height: 72px; }
    .game-host[data-game="pokemon"] .pk-bagx.is-picking { grid-template-rows: minmax(0, 1fr) auto; }
    .game-host[data-game="pokemon"] .pk-bagx.is-picking .pk-bagx-side { display: none; }
  }
}
@media (max-width: 720px) {
  .game-host[data-game="pokemon"] .pk-modal.pk-bagx-win { height: min(92dvh, 760px); }
}

/* ------------------------------ Battle bag ------------------------------ */
.game-host[data-game="pokemon"] .pk-bagb { gap: 6px; }
.game-host[data-game="pokemon"] .pk-bag-head { display: flex; align-items: center; gap: 6px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-bag-tabs { display: flex; flex: none; border: 2px solid #c56a41; background: #f6ac52; }
.game-host[data-game="pokemon"] .pk-bag-tabs button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-height: 40px;
  min-width: 40px;
  padding: 0 11px 0 7px;
  border: 0;
  border-radius: 0;
  background: #737b94;
  box-shadow: inset 0 0 0 1px #ffcd62;
  color: #ffffff;
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  text-shadow: 1px 1px 0 #303850;
  white-space: nowrap;
  cursor: pointer;
}
.game-host[data-game="pokemon"] .pk-bag-tabs button:not(.is-active) { background: #5c6480; }
.game-host[data-game="pokemon"] .pk-bag-tabs button.is-active { background: #ffffff; box-shadow: inset 0 0 0 3px #e83820; color: #282840; text-shadow: none; }
.game-host[data-game="pokemon"] .pk-bag-tabs button:focus-visible { outline: 2px solid #ffffff; outline-offset: -3px; }
.game-host[data-game="pokemon"] .pk-bag-back { flex: none; margin-left: auto; }
.game-host[data-game="pokemon"] .pk-bag-recent { flex: 0 1 auto; margin-left: auto; }
.game-host[data-game="pokemon"] .pk-bagb .pk-bag-recent { padding: 4px 10px 4px 7px; }
.game-host[data-game="pokemon"] .pk-bag-recent + .pk-bag-back { margin-left: 0; }
.game-host[data-game="pokemon"] .pk-bag-recent i { font-style: normal; }
.game-host[data-game="pokemon"] .pk-bag-frame { padding: 6px; border: 2px solid #949494; background: linear-gradient(#8be662 52%, #5acd52 52%); }
.game-host[data-game="pokemon"] .pk-bag-list {
  --row: 44px;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-auto-rows: var(--row);
  height: calc(var(--row) * 3 + 8px);
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  border: 4px solid #737b94;
  background: #ffffff;
  clip-path: ${notch('2px')};
  scrollbar-color: #737b94 #deeeee;
}
.game-host[data-game="pokemon"] .pk-bag-item {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  min-height: 0;
  margin: 0;
  padding: 0 10px 0 8px;
  border: 0;
  border-radius: 0;
  background: none;
  box-shadow: none;
  color: #282840;
  text-align: left;
  cursor: pointer;
}
.game-host[data-game="pokemon"] .pk-bag-item:focus-visible { outline: 3px solid #e83820; outline-offset: -3px; }
@media (hover: hover) {
  .game-host[data-game="pokemon"] .pk-bag-item:hover:not(:disabled) { background: #ffffff; box-shadow: inset 0 0 0 3px #e83820; }
}
.game-host[data-game="pokemon"] .pk-bag-item:active:not(:disabled) { background: #deeeee; }
.game-host[data-game="pokemon"] .pk-bag-item:disabled { opacity: 1; color: #585868; cursor: default; }
.game-host[data-game="pokemon"] .pk-bag-item:disabled > img { opacity: 0.5; }
.game-host[data-game="pokemon"] .pk-bag-info { flex: 1 1 auto; display: grid; min-width: 0; line-height: 1.2; }
.game-host[data-game="pokemon"] .pk-bag-info strong { font-size: 13px; }
.game-host[data-game="pokemon"] .pk-bag-eff { color: #505870; font-size: 11px; word-break: keep-all; }
.game-host[data-game="pokemon"] .pk-bag-qty { flex: none; font-size: 13px; font-weight: 700; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-bag-list > .pk-ctrl-empty { grid-column: 1 / -1; color: #585868; }
.game-host[data-game="pokemon"] .pk-bag-desc {
  margin: 0;
  padding: 7px 10px 5px;
  border-top: 4px solid #52629c;
  background: linear-gradient(#a4acf6 2px, #7352f6 2px);
  color: #ffffff;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.4;
  text-shadow: 1px 1px 0 #3c2898;
  word-break: keep-all;
}
@container pk-ctrl (max-width: 480px) {
  .game-host[data-game="pokemon"] .pk-bag-list { grid-template-columns: minmax(0, 1fr); }
  .game-host[data-game="pokemon"] .pk-bag-recent i { display: none; }
}
@container pk-ctrl (max-width: 400px) {
  .game-host[data-game="pokemon"] .pk-bag-tabs button { padding: 0 9px; }
  .game-host[data-game="pokemon"] .pk-bag-tabs .pk-bagx-ico { display: none; }
  .game-host[data-game="pokemon"] .pk-bag-head { gap: 5px; }
  .game-host[data-game="pokemon"] .pk-bagb .pk-bag-head .pk-pt-btn { padding-inline: 7px; font-size: 12px; }
}
@media (max-height: 700px) {
  .game-host[data-game="pokemon"] .pk-bag-list { height: calc(var(--row) * 2 + 8px); }
}
`;
