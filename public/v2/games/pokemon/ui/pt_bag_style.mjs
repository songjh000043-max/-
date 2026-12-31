// Styles: the bag (modal and battle) and the TM list. Injected with the other menu styles by `ensureMenuStyles()`.
// Slate, windows and buttons are those of the party screen; --u is one pixel of the bag art.
import { assetUrl } from './assets.mjs';

/** One-step pixel corner of `n`. */
const notch = (n) => `polygon(${n} 0, calc(100% - ${n}) 0, calc(100% - ${n}) ${n}, 100% ${n}, 100% calc(100% - ${n}), calc(100% - ${n}) calc(100% - ${n}), calc(100% - ${n}) 100%, ${n} 100%, ${n} calc(100% - ${n}), 0 calc(100% - ${n}), 0 ${n}, ${n} ${n})`;
const WINDOW = `url("${assetUrl('ui/party/window.png')}")`;

export const PT_BAG_CSS = String.raw`
/* ------------------------------ Bag modal ------------------------------- */
.game-host[data-game="pokemon"] .pk-modal.pk-bagx-win { max-height: calc(100dvh - 24px); }
.game-host[data-game="pokemon"] .pk-bagx-win > .pk-modal-body { padding: 0; gap: 0; background: #414152; }
.game-host[data-game="pokemon"] .pk-bagx {
  --u: 3px;
  --ink: #283038;
  flex: 1 0 auto;
  display: grid;
  grid-template: minmax(0, 1fr) auto / calc(var(--u) * 104) minmax(0, 1fr);
  gap: 8px;
  min-width: 0;
  height: calc(var(--u) * 192);
  padding: 8px;
  color: var(--ink);
}
.game-host[data-game="pokemon"] .pk-bagx :focus-visible { outline: 3px solid #f05800; outline-offset: -3px; }

/* Left: the bag in a window, then the pockets */
.game-host[data-game="pokemon"] .pk-bagx-side { display: flex; flex-direction: column; gap: 8px; min-width: 0; min-height: 0; }
.game-host[data-game="pokemon"] .pk-bagx-scene {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  place-items: center;
  overflow: hidden;
  border: 6px solid #4a627b;
  border-image: ${WINDOW} 6 / 6px stretch;
  background: linear-gradient(#83b4f6 50%, #a4cdff 50%);
}
/* Shadow: the stepped ellipse of the art */
.game-host[data-game="pokemon"] .pk-bagx-scene::before {
  content: "";
  position: absolute;
  left: 50%;
  top: calc(50% + var(--cell) / 2 - var(--cell) / 64 * 7);
  width: calc(var(--cell) / 64 * 50);
  height: calc(var(--cell) / 64 * 10);
  margin-left: calc(var(--cell) / 64 * -25);
  background: #5a83d6;
  clip-path: polygon(30% 0, 70% 0, 70% 10%, 86% 10%, 86% 20%, 94% 20%, 94% 30%, 100% 30%, 100% 70%, 94% 70%, 94% 80%, 86% 80%, 86% 90%, 70% 90%, 70% 100%, 30% 100%, 30% 90%, 14% 90%, 14% 80%, 6% 80%, 6% 70%, 0 70%, 0 30%, 6% 30%, 6% 20%, 14% 20%, 14% 10%, 30% 10%);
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
.game-host[data-game="pokemon"] .pk-bagx-pocket { flex: none; display: grid; gap: 6px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-bagx-tabs { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); border: 2px solid; border-color: #a4cdff #3152a4 #3152a4 #a4cdff; background: #5a83d6; }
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
.game-host[data-game="pokemon"] .pk-bagx-tabs button.is-active { background: #ffffff; box-shadow: inset 0 0 0 3px #f05800; }
.game-host[data-game="pokemon"] .pk-bagx-tabs b { color: #ffffff; font-size: 15px; line-height: 1; text-shadow: 1px 1px 0 #213a7b, -1px 1px 0 #213a7b, 1px -1px 0 #213a7b, -1px -1px 0 #213a7b; }
.game-host[data-game="pokemon"] .pk-bagx-tabs button.is-active b { color: var(--ink); text-shadow: none; }
.game-host[data-game="pokemon"] .pk-bagx-tabs button:focus-visible { outline: 2px solid #ffffff; outline-offset: -2px; }
.game-host[data-game="pokemon"] .pk-bagx-ico { display: block; flex: none; width: 30px; height: 30px; background-repeat: no-repeat; image-rendering: pixelated; }
.game-host[data-game="pokemon"] .pk-bagx-dial {
  display: grid;
  grid-template-columns: 40px minmax(0, 1fr) 40px;
  align-items: center;
  height: 48px;
  border: 6px solid #4a627b;
  border-image: ${WINDOW} 6 fill / 6px stretch;
  background: #fff padding-box;
}
.game-host[data-game="pokemon"] .pk-bagx-dial button { display: grid; place-items: center; height: 40px; margin: -2px; min-height: 0; padding: 0; border: 0; border-radius: 0; background: none; box-shadow: none; cursor: pointer; }
.game-host[data-game="pokemon"] .pk-bagx-dial button::before {
  content: "";
  width: 10px;
  height: 20px;
  background: #283038;
  clip-path: polygon(0 0, 20% 0, 20% 10%, 40% 10%, 40% 20%, 60% 20%, 60% 30%, 80% 30%, 80% 40%, 100% 40%, 100% 60%, 80% 60%, 80% 70%, 60% 70%, 60% 80%, 40% 80%, 40% 90%, 20% 90%, 20% 100%, 0 100%);
}
.game-host[data-game="pokemon"] .pk-bagx-dial button.is-prev::before { transform: scaleX(-1); }
.game-host[data-game="pokemon"] .pk-bagx-pocketname { min-width: 0; font-size: 16px; line-height: 1.2; text-align: center; word-break: keep-all; }

/* Right: the list in a white window */
.game-host[data-game="pokemon"] .pk-bagx-main {
  position: relative;
  display: grid;
  grid-template: minmax(0, 1fr) auto / minmax(0, 1fr);
  gap: 8px;
  min-width: 0;
  min-height: 0;
}
.game-host[data-game="pokemon"] .pk-bagx-list,
.game-host[data-game="pokemon"] .pk-bagx-picker {
  grid-area: 1 / 1;
  min-width: 0;
  min-height: 0;
  padding: 2px;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  border: 6px solid #4a627b;
  border-image: ${WINDOW} 6 / 6px stretch;
  background: #ffffff;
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
  cursor: pointer;
}
/* Only the rows in sight are laid out and drawn: a full bag has some three hundred. */
.game-host[data-game="pokemon"] .pk-bagx-list > .pk-bagx-row { content-visibility: auto; contain-intrinsic-size: auto 40px; }
/* The chosen row: the same frame as in the PC */
.game-host[data-game="pokemon"] .pk-bagx-row.is-peek::before {
  content: "";
  position: absolute;
  inset: 0;
  border: 3px solid #f05800;
  pointer-events: none;
}
@media (hover: hover) {
  .game-host[data-game="pokemon"] .pk-bagx-row:not(.is-peek):hover { background: #e4f4f8; }
}
.game-host[data-game="pokemon"] .pk-bagx-rowicon { flex: none; display: grid; place-items: center; width: 30px; }
.game-host[data-game="pokemon"] .pk-bagx-name { flex: 1 1 auto; min-width: 0; font-size: 15px; font-weight: 700; line-height: 1.2; word-break: keep-all; }
.game-host[data-game="pokemon"] .pk-bagx-count { flex: none; min-width: 40px; font-size: 15px; font-weight: 700; text-align: right; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-bagx-state { flex: none; color: #585868; font-size: 12px; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-bagx-state.is-on { color: #186838; }
.game-host[data-game="pokemon"] .pk-bagx .pk-empty { margin: 0; padding: 24px 16px; border: 0; background: none; color: #585868; }

/* The last used item: a second small window */
.game-host[data-game="pokemon"] .pk-bagx-recent {
  grid-row: 2;
  display: grid;
  grid-template-columns: 30px minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
  height: 52px;
  padding: 0 0 0 6px;
  border: 6px solid #4a627b;
  border-image: ${WINDOW} 6 fill / 6px stretch;
  background: #fff padding-box;
}
.game-host[data-game="pokemon"] .pk-bagx-recent[hidden] { display: none; }
.game-host[data-game="pokemon"] .pk-bagx-recent-name { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 10px; min-width: 0; font-size: 14px; line-height: 1.25; }
.game-host[data-game="pokemon"] .pk-bagx-recent-name small { color: #505870; font-size: 12px; }

/* The search over the list, and the one of the TMs */
.game-host[data-game="pokemon"] .pk-bagx-find { position: sticky; top: -2px; z-index: 2; display: flex; gap: 6px; padding: 4px 4px 6px; background: #ffffff; }
.game-host[data-game="pokemon"] .pk-bagx-find .pk-input { flex: 1 1 0; width: 0; min-width: 0; }
/* The order of the list: two keys side by side, the chosen one like the open pocket */
.game-host[data-game="pokemon"] .pk-bagx-sort { flex: none; display: grid; grid-template-columns: repeat(2, 52px); }
.game-host[data-game="pokemon"] .pk-bagx-sort[hidden] { display: none; }
.game-host[data-game="pokemon"] .pk-bagx-sort button { min-width: 0; height: 40px; min-height: 0; margin: 0; padding: 0; border: 0; border-radius: 0; background: #5a83d6; box-shadow: inset 0 0 0 2px #3152a4; color: #ffffff; font: inherit; font-size: 13px; font-weight: 700; line-height: 1; white-space: nowrap; text-shadow: 1px 1px 0 #213a7b, -1px 1px 0 #213a7b, 1px -1px 0 #213a7b, -1px -1px 0 #213a7b; cursor: pointer; }
.game-host[data-game="pokemon"] .pk-bagx-sort button.is-active { background: #ffffff; box-shadow: inset 0 0 0 3px #f05800; color: var(--ink); text-shadow: none; }
.game-host[data-game="pokemon"] .pk-bagx-sort button:focus-visible { outline: 2px solid #ffffff; outline-offset: -4px; }
.game-host[data-game="pokemon"] .pk-bagx-sort button.is-active:focus-visible { outline-color: var(--ink); outline-offset: -5px; }
.game-host[data-game="pokemon"] .pk-tm-pocket { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-tm-tools { display: grid; gap: 8px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-bagx .pk-tm-pocket { gap: 0; }
.game-host[data-game="pokemon"] .pk-bagx .pk-tm-tools { position: sticky; top: 0; z-index: 2; gap: 0; padding: 6px 8px 0; border-bottom: 2px solid #acbdc5; background: #ffffff; }
.game-host[data-game="pokemon"] .pk-bagx .pk-tm-tools .pk-dev-filter { grid-template-columns: minmax(0, 2fr) auto minmax(0, 1fr) minmax(0, 1fr); gap: 4px; }
.game-host[data-game="pokemon"] .pk-bagx .pk-tm-tools .pk-dev-filter > .pk-input:first-child { grid-column: auto; }
.game-host[data-game="pokemon"] .pk-bagx :is(.pk-tm-tools, .pk-bagx-find) .pk-input { min-height: 40px; padding: 4px 8px; border: 2px solid #5a5a6b; border-radius: 0; background: #ffffff; box-shadow: none; color: var(--ink); font-size: 13px; }
.game-host[data-game="pokemon"] .pk-bagx :is(.pk-tm-tools, .pk-bagx-find) .pk-input::placeholder { color: #585868; opacity: 1; }
.game-host[data-game="pokemon"] .pk-bagx .pk-tm-tools .pk-dev-check { min-height: 40px; color: var(--ink); font-size: 12px; }
.game-host[data-game="pokemon"] .pk-bagx .pk-tm-tools .pk-dev-check input { width: 18px; height: 18px; accent-color: #28707c; }
.game-host[data-game="pokemon"] .pk-bagx .pk-tm-tools .pk-muted { color: #505870; }
.game-host[data-game="pokemon"] .pk-bagx .pk-tm-list { display: block; }
.game-host[data-game="pokemon"] .pk-bagx .pk-tm-list .pk-bagx-row { content-visibility: auto; contain-intrinsic-size: auto 40px; }

/* TM rows of the department store */
.game-host[data-game="pokemon"] .pk-tm-list .pk-item-row { flex-wrap: nowrap; gap: 6px; padding: 8px; }
.game-host[data-game="pokemon"] .pk-tm-list .pk-item-actions { width: auto; }
.game-host[data-game="pokemon"] .pk-tm-list .pk-item-info { flex: 1 1 0; }
.game-host[data-game="pokemon"] .pk-tm-list .pk-item-info > span { line-height: 1.4; }

/* Party choice over the list: the slots of the party screen */
.game-host[data-game="pokemon"] .pk-bagx-picker { z-index: 3; grid-row: 1 / 3; padding: 0; border: 0; background: #414152; }
.game-host[data-game="pokemon"] .pk-bagx-picker[hidden] { display: none; }
.game-host[data-game="pokemon"] .pk-modal .pk-bagx-picker .pk-ptx-grid { --u: 2px; }
.game-host[data-game="pokemon"] .pk-bagx-picker .pk-ptc.pk-target-card { cursor: pointer; touch-action: manipulation; }
.game-host[data-game="pokemon"] .pk-bagx-picker .pk-ptc.pk-target-card:hover { background: none; }
.game-host[data-game="pokemon"] .pk-bagx-picker .pk-ptc.pk-target-card:disabled { opacity: 1; background: none; cursor: default; }
.game-host[data-game="pokemon"] .pk-bagx-picker .pk-ptc.pk-target-card:disabled > :is(.pk-ptc-plate, .pk-ptc-mon) { filter: grayscale(0.85) brightness(0.72); }
/* As in the original the words take the place of the HP: its bar would lie under the second line of them. */
.game-host[data-game="pokemon"] .pk-bagx-picker .has-hint > :is(.pk-pt-hp-n, .pk-ptc-hp), .game-host[data-game="pokemon"] .pk-bagx-picker .no-hp > .pk-ptc-hp { display: none; }
.game-host[data-game="pokemon"] .pk-bagx-hint { right: 14px; bottom: 9px; left: 78px; color: #fff; font-size: 14px; font-weight: 700; line-height: 1.2; text-align: right; word-break: keep-all; overflow-wrap: anywhere; }
.game-host[data-game="pokemon"] .is-lead > .pk-bagx-hint { left: 96px; } /* its level stands further in */
.game-host[data-game="pokemon"] .pk-bagx-picker .is-egg > .pk-ptc-egg { display: none; }

/* Bottom: the desk of the party screen with the description, or the question of the party choice */
.game-host[data-game="pokemon"] .pk-bagx-detail {
  grid-column: 1 / -1;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-items: center;
  gap: 8px;
  min-height: 108px;
}
.game-host[data-game="pokemon"] .pk-bagx-detail:has(> .pk-ptp-end) { grid-template-columns: minmax(0, 1fr) auto; align-items: center; }
.game-host[data-game="pokemon"] .pk-bagx-detail > .pk-ptp-end { align-self: center; }
/* How many at once: − [n] ＋ ＋10 최대, as in the shops */
.game-host[data-game="pokemon"] .pk-bagx-detail:has(> .pk-qty-group) { grid-template-columns: minmax(0, 1fr) auto auto; }
.game-host[data-game="pokemon"] .pk-bagx .pk-qty-group { border: 2px solid #5a5a6b; border-radius: 0; background: #fff; }
.game-host[data-game="pokemon"] .pk-bagx .pk-qty-input { border-right: 2px solid #acbdc5; background: #fff; color: #283038; }
.game-host[data-game="pokemon"] .pk-bagx .pk-qty-input:focus { outline: 3px solid #f05800; outline-offset: -3px; }
.game-host[data-game="pokemon"] .pk-bagx .pk-qty-btn { border-right: 2px solid #acbdc5; background: #e4ecf0; color: #283038; font-size: 14px; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-bagx .pk-qty-btn:last-child { border-right: 0; }
.game-host[data-game="pokemon"] .pk-bagx .pk-qty-btn:disabled { opacity: 1; color: #5f6b73; }
@media (hover: hover) { .game-host[data-game="pokemon"] .pk-bagx .pk-qty-btn:hover:not(:disabled) { background: #fff; } }
.game-host[data-game="pokemon"] .pk-bagx-about { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 12px; min-width: 0; height: 108px; padding: 0 4px; }
.game-host[data-game="pokemon"] .pk-bagx-pad { display: grid; place-items: center; width: 68px; height: 68px; }
.game-host[data-game="pokemon"] .pk-bagx-pad .pk-bagx-ico { transform: scale(2); }
.game-host[data-game="pokemon"] .pk-bagx .pk-item-icon.pk-muted { background: transparent !important; border-color: transparent !important; color: #505870; }
.game-host[data-game="pokemon"] .pk-bagx-detail-body { display: grid; align-content: safe center; gap: 3px; min-width: 0; max-height: 90px; overflow-x: hidden; overflow-y: auto; }
.game-host[data-game="pokemon"] .pk-bagx-detail-head { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; font-size: 17px; line-height: 1.3; }
.game-host[data-game="pokemon"] .pk-bagx-detail-meta { color: #505870; font-size: 13px; line-height: 1.35; }
.game-host[data-game="pokemon"] .pk-bagx-detail-text { font-size: 15px; font-weight: 600; line-height: 1.4; word-break: keep-all; overflow-wrap: anywhere; text-wrap: pretty; }
.game-host[data-game="pokemon"] .pk-bagx-detail-note { color: #505870; font-size: 13px; line-height: 1.35; word-break: keep-all; }

/* Low windows: the art at 2x, the board takes what is left */
@container pk-modal (min-width: 681px) {
  @media (max-height: 669px) {
    .game-host[data-game="pokemon"] .pk-bagx { --u: 2px; grid-template-columns: 232px minmax(0, 1fr); flex: 1 1 auto; height: calc(100dvh - 92px); min-height: 400px; }
  }
}
@container pk-modal (max-width: 860px) {
  /* TMs: the sort beside the search as in the other pockets, the filters below */
  .game-host[data-game="pokemon"] .pk-bagx .pk-tm-tools .pk-dev-filter { display: flex; flex-wrap: wrap; }
  .game-host[data-game="pokemon"] .pk-bagx .pk-tm-tools .pk-dev-filter > .pk-input { flex: 1 1 calc(50% - 4px); width: 0; min-width: 0; }
  .game-host[data-game="pokemon"] .pk-bagx .pk-tm-tools .pk-dev-filter > .pk-input:first-child { flex-basis: calc(100% - 112px); }
}
/* Compact: bag and folder side by side, then the board, then the bar */
@container pk-modal (max-width: 680px) {
  .game-host[data-game="pokemon"] .pk-bagx { --u: 2px; grid-template: auto minmax(0, 1fr) auto / minmax(0, 1fr); gap: 6px; padding: 6px; flex: 1 1 auto; height: auto; min-height: 400px; }
  .game-host[data-game="pokemon"] .pk-bagx-side { display: grid; grid-template-columns: 144px minmax(0, 1fr); }
  .game-host[data-game="pokemon"] .pk-bagx-pocket { align-content: center; gap: 4px; }
  .game-host[data-game="pokemon"] .pk-bagx-main { gap: 6px; }
  .game-host[data-game="pokemon"] .pk-bagx-row { gap: 6px; height: 42px; padding: 0 9px; }
  .game-host[data-game="pokemon"] .pk-bagx-count { min-width: 34px; }
  .game-host[data-game="pokemon"] .pk-bagx :is(.pk-tm-tools, .pk-bagx-find) { position: static; }
  .game-host[data-game="pokemon"] .pk-bagx-detail { min-height: 0; }
  .game-host[data-game="pokemon"] .pk-bagx-detail:has(> .pk-qty-group) { grid-template-columns: minmax(0, 1fr) auto; gap: 6px; }
  .game-host[data-game="pokemon"] .pk-bagx-detail:has(> .pk-qty-group) > .pk-ptp-say { grid-column: 1 / -1; min-height: 48px; }
  .game-host[data-game="pokemon"] .pk-bagx .pk-qty-group { display: flex; min-width: 0; }
  .game-host[data-game="pokemon"] .pk-bagx .pk-qty-input { flex: 1 1 0; width: 0; }
  .game-host[data-game="pokemon"] .pk-bagx-detail:has(> .pk-qty-group) > .pk-ptp-end { width: 92px; min-height: 44px; }
  .game-host[data-game="pokemon"] .pk-bagx-about { --px: 1; height: 118px; gap: 8px; }
  .game-host[data-game="pokemon"] .pk-bagx-pad { width: 60px; height: 60px; }
  .game-host[data-game="pokemon"] .pk-bagx-detail-body { max-height: 104px; }
  .game-host[data-game="pokemon"] .pk-bagx-detail-head { font-size: 16px; }
  .game-host[data-game="pokemon"] .pk-bagx-detail-text { font-size: 14px; }
  .game-host[data-game="pokemon"] .pk-bagx-picker { padding: 0; }
  .game-host[data-game="pokemon"] .pk-bagx-hint { right: 10px; left: 62px; font-size: 13px; }
  .game-host[data-game="pokemon"] .is-lead > .pk-bagx-hint { left: 73px; }
}
@container pk-modal (max-width: 340px) {
  .game-host[data-game="pokemon"] .pk-bagx-side { grid-template-columns: 76px minmax(0, 1fr); }
  .game-host[data-game="pokemon"] .pk-bagx-scene { --cell: 64px; }
  .game-host[data-game="pokemon"] .pk-bagx-row .pk-pt-cat { display: none; }
  .game-host[data-game="pokemon"] .pk-bagx-about { height: 134px; }
  .game-host[data-game="pokemon"] .pk-bagx-detail-body { max-height: 121px; }
  .game-host[data-game="pokemon"] .pk-bagx-hint { right: 7px; bottom: 6px; left: 58px; font-size: 12px; line-height: 1.15; letter-spacing: -0.4px; }
  .game-host[data-game="pokemon"] .is-lead > .pk-bagx-hint { left: 69px; }
  .game-host[data-game="pokemon"] .pk-bagx-picker .has-hint > .pk-ptc-lv { font-size: 12px; }
}
/* Short and narrow: a 1x bag, less text at once, and the party choice takes the header's room too. */
@container pk-modal (max-width: 680px) {
  @media (max-height: 700px) {
    .game-host[data-game="pokemon"] .pk-bagx-side { grid-template-columns: 76px minmax(0, 1fr); }
    .game-host[data-game="pokemon"] .pk-bagx-scene { --cell: 64px; }
    .game-host[data-game="pokemon"] .pk-bagx-detail-body { gap: 2px; }
    .game-host[data-game="pokemon"] .pk-bagx.is-picking { grid-template-rows: minmax(0, 1fr) auto; }
    .game-host[data-game="pokemon"] .pk-bagx.is-picking .pk-bagx-side { display: none; }
    /* The list gets the room: flatter pocket window and last item, the TM search in one line, the icon at 1x */
    .game-host[data-game="pokemon"] .pk-bagx { gap: 4px; padding: 4px; }
    .game-host[data-game="pokemon"] .pk-bagx-main { gap: 4px; }
    .game-host[data-game="pokemon"] .pk-bagx-dial { height: 42px; }
    .game-host[data-game="pokemon"] .pk-bagx-row { height: 40px; padding: 0 8px; }
    .game-host[data-game="pokemon"] .pk-bagx-recent { height: 48px; }
    .game-host[data-game="pokemon"] .pk-bagx-recent > .pk-pt-btn { position: relative; min-height: 34px; padding-block: 0; }
    .game-host[data-game="pokemon"] .pk-bagx-recent > .pk-pt-btn::after { content: ""; position: absolute; inset: -5px 0; } /* 44px for the finger */
    .game-host[data-game="pokemon"] .pk-bagx .pk-tm-tools { padding: 4px 4px 0; }
    /* Two lines in all: search and filters, then the switch, the count and the sort */
    .game-host[data-game="pokemon"] .pk-bagx .pk-tm-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 0 4px; }
    .game-host[data-game="pokemon"] .pk-bagx .pk-tm-tools > :is(.pk-dev-filter, .pk-row-between) { display: contents; }
    .game-host[data-game="pokemon"] .pk-bagx .pk-tm-tools .pk-dev-filter > .pk-input { flex: 0 0 72px; }
    .game-host[data-game="pokemon"] .pk-bagx .pk-tm-tools .pk-dev-filter > .pk-input:first-child { flex: 1 1 calc(100% - 153px); }
    .game-host[data-game="pokemon"] .pk-bagx .pk-tm-tools .pk-dev-check { order: 1; flex: 1 1 calc(100% - 164px); min-width: 0; margin: 0; line-height: 1.2; white-space: normal; word-break: keep-all; }
    .game-host[data-game="pokemon"] .pk-bagx .pk-tm-tools .pk-dev-check input { flex: none; }
    .game-host[data-game="pokemon"] .pk-bagx .pk-tm-tools .pk-row-between > .pk-muted { order: 2; flex: none; white-space: nowrap; }
    .game-host[data-game="pokemon"] .pk-bagx .pk-tm-tools .pk-bagx-sort { order: 3; grid-template-columns: repeat(2, 44px); }
    .game-host[data-game="pokemon"] .pk-bagx .pk-tm-tools .pk-bagx-sort button { font-size: 12px; }
    .game-host[data-game="pokemon"] .pk-bagx .pk-tm-tools .pk-input { padding: 4px; font-size: 12px; letter-spacing: -0.3px; }
    .game-host[data-game="pokemon"] .pk-bagx-detail-text { font-size: 13px; line-height: 1.35; }
    .game-host[data-game="pokemon"] .pk-bagx-pad { width: 36px; height: 36px; }
    .game-host[data-game="pokemon"] .pk-bagx-pad .pk-bagx-ico { transform: none; }
    .game-host[data-game="pokemon"] .pk-bagx-pad > img { width: 30px !important; height: 30px !important; }
  }
}
@container pk-modal (min-width: 341px) and (max-width: 680px) {
  @media (max-height: 700px) {
    .game-host[data-game="pokemon"] .pk-bagx-about { height: 128px; }
    .game-host[data-game="pokemon"] .pk-bagx-detail-body { max-height: 115px; }
  }
}
@media (max-width: 720px) {
  .game-host[data-game="pokemon"] .pk-modal.pk-bagx-win { height: min(92dvh, 760px); }
}
/* The study pane: one height too, or the window jumps with every letter of a search */
.study-game-pane .game-host[data-game="pokemon"] .pk-modal.pk-bagx-win { height: min(100% - 4px, 760px); }

/* ------------------------------ Battle bag ------------------------------ */
.game-host[data-game="pokemon"] .pk-bagb { gap: 6px; }
.game-host[data-game="pokemon"] .pk-bagb .pk-pt-head-title { flex: none; white-space: nowrap; }
.game-host[data-game="pokemon"] .pk-bag-tabs { display: flex; flex: none; border: 2px solid #c56a41; background: #f6ac52; }
.game-host[data-game="pokemon"] .pk-bag-tabs button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-height: 32px;
  min-width: 40px;
  padding: 0 11px 0 7px;
  border: 0;
  border-radius: 0;
  background: #6b738c;
  box-shadow: inset 0 0 0 1px #ffcd62;
  color: #ffffff;
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  text-shadow: 1px 1px 0 #303850;
  white-space: nowrap;
  cursor: pointer;
}
.game-host[data-game="pokemon"] .pk-bag-tabs button { position: relative; }
.game-host[data-game="pokemon"] .pk-bag-tabs button::after { content: ""; position: absolute; inset: -5px 0 -4px; }
.game-host[data-game="pokemon"] .pk-bag-tabs button:not(.is-active) { background: #5c6480; }
.game-host[data-game="pokemon"] .pk-bag-tabs button.is-active { background: #ffffff; box-shadow: inset 0 0 0 3px #e83820; color: #282840; text-shadow: none; }
.game-host[data-game="pokemon"] .pk-bag-tabs button:focus-visible { outline: 2px solid #ffffff; outline-offset: -3px; }
.game-host[data-game="pokemon"] .pk-bagb .pk-bag-recent::after { content: ""; position: absolute; inset: -4px 0; }
.game-host[data-game="pokemon"] .pk-bagb .pk-bag-recent { position: relative; flex: none; min-height: 36px; margin-left: auto; padding: 2px 10px 2px 7px; font-size: 13px; }
.game-host[data-game="pokemon"] .pk-bagb .pk-bag-recent + .pk-pt-back { margin-left: 0; }
@container pk-ctrl (max-width: 340px) { /* The title stays in one line beside three pockets, the last tool and the way back */
  .game-host[data-game="pokemon"] .pk-bagb .pk-bag-recent { margin-right: -3px; padding: 2px 4px 2px 1px; }
}
.game-host[data-game="pokemon"] .pk-bag-recent i { font-style: normal; }
.game-host[data-game="pokemon"] .pk-bag-frame { padding: 6px; border: 2px solid #949494; background: linear-gradient(#8be662 52%, #5acd52 52%); }
.game-host[data-game="pokemon"] .pk-bag-list {
  --row: 34.5px;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr)); /* only names: what a thing does is said in the talk window */
  grid-auto-rows: max-content;
  align-content: start;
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
  min-height: var(--row);
  margin: 0;
  padding: 2px 10px 2px 8px;
  border: 0;
  border-radius: 0;
  background: none;
  box-shadow: none;
  color: #282840;
  text-align: left;
  white-space: normal;
  cursor: pointer;
}
.game-host[data-game="pokemon"] .pk-bag-item:focus-visible { outline: 3px solid #e83820; outline-offset: -3px; }
@media (hover: hover) {
  .game-host[data-game="pokemon"] .pk-bag-item:hover:not(:disabled) { background: #ffffff; box-shadow: inset 0 0 0 3px #e83820; }
}
.game-host[data-game="pokemon"] .pk-bag-item:active:not(:disabled) { background: #deeeee; }
.game-host[data-game="pokemon"] .pk-bag-item:disabled { opacity: 1; color: #585868; cursor: default; }
.game-host[data-game="pokemon"] .pk-bag-item:disabled > img { opacity: 0.5; }
.game-host[data-game="pokemon"] .pk-bag-item > strong { flex: 1 1 auto; min-width: 0; font-size: 13px; line-height: 1.2; word-break: keep-all; overflow-wrap: anywhere; }
.game-host[data-game="pokemon"] .pk-bag-qty { flex: none; font-size: 13px; font-weight: 700; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-bag-list > .pk-ctrl-empty { grid-column: 1 / -1; color: #585868; }
@media (pointer: coarse) { .game-host[data-game="pokemon"] .pk-bag-list { --row: 40px; } } /* a tablet: a finger, as on a phone */
.game-host[data-game="pokemon"] .is-turned .pk-bag-list { --row: 40px; }
@container pk-ctrl (max-width: 480px) {
  .game-host[data-game="pokemon"] .pk-bag-list { --row: 40px; }
  .game-host[data-game="pokemon"] .pk-bag-recent i { display: none; }
}
@container pk-ctrl (max-width: 440px) {
  .game-host[data-game="pokemon"] .pk-bag-tabs button { padding: 0 9px; }
  .game-host[data-game="pokemon"] .pk-bag-tabs .pk-bagx-ico { display: none; }
}
@container pk-ctrl (max-width: 340px) {
  .game-host[data-game="pokemon"] .pk-bag-tabs { margin-left: -3px; }
  .game-host[data-game="pokemon"] .pk-bag-tabs button { min-width: 40px; padding: 0 6px; }
}
@container pk-ctrl (max-width: 480px) {
  .game-host[data-game="pokemon"] .pk-bag-list { grid-template-columns: repeat(2, minmax(0, 1fr)); } /* three would break 기력의덩어리 */
}
@container pk-ctrl (max-width: 440px) {
  .game-host[data-game="pokemon"] .pk-bag-item { gap: 5px; padding: 2px 6px 2px 4px; }
}
@container pk-ctrl (max-width: 480px) {
  .game-host[data-game="pokemon"] .is-low.is-lower:not(.is-roomy) .pk-bag-list { height: calc(var(--row) * 2 + 8px); }
}
/* is-short: on this screen three rows would push the battle too small (stage.mjs syncFit). */
.game-host[data-game="pokemon"] .pk-root.is-short .pk-bag-list { height: calc(var(--row) * 2 + 8px); }
/* The question about one of them, in the place of the list */
.game-host[data-game="pokemon"] .pk-bag-list.is-asking { display: flex; align-items: center; gap: 8px; padding: 2px 8px; color: #282840; }
.game-host[data-game="pokemon"] .pk-bag-list.is-asking > img { flex: none; }
.game-host[data-game="pokemon"] .pk-bag-list.is-asking > strong { flex: 1 1 auto; min-width: 0; font-size: 15px; line-height: 1.25; word-break: keep-all; overflow-wrap: anywhere; }
.game-host[data-game="pokemon"] .pk-bag-list.is-asking > .pk-pt-btn { flex: none; min-height: 44px; }
@container pk-ctrl (max-width: 440px) {
  .game-host[data-game="pokemon"] .pk-bag-list.is-asking { gap: 5px; padding: 2px 5px; }
  .game-host[data-game="pokemon"] .pk-bag-list.is-asking > .pk-pt-btn { padding-inline: 8px; }
}
/* A small phone: the talk window stands above it, so it is as low as its buttons. */
.game-host[data-game="pokemon"] .pk-root.is-pocket:not(.is-roomy, .is-turned) .pk-bag-list.is-asking { height: 58px; }
`;
