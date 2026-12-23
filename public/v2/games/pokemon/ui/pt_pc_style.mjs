// Styles: 재효의 PC. Injected with the other menu styles by `ensureMenuStyles()`.
// Colours are read from the box screen of Platinum itself, so they are the same in both themes.
const HANDS = new URL('../assets/ui/pc/hands.png', import.meta.url).href;

export const PT_PC_CSS = String.raw`
/* Window. Everything below the common title bar is the Platinum box screen; one DS pixel is 2px here (3px for the art where there is room). */
.game-host[data-game="pokemon"] .pk-modal.pk-pcx-modal {
  --rim: #737384;
  --edge: #5a5a6b;
  --hand: 56px;
  --hand-row: 0;
  --ring-deep: 1px 0 0 #31525a, -1px 0 0 #31525a, 0 1px 0 #31525a, 0 -1px 0 #31525a, 1px 1px 0 #31525a, -1px 1px 0 #31525a, 1px -1px 0 #31525a, -1px -1px 0 #31525a;
  --top-a: #94dee7;
  --top-b: #7bb5c6;
  width: min(1100px, 100%);
  height: min(92dvh, 790px);
  max-height: min(92dvh, 790px);
  font-size: 13px;
}
.game-host[data-game="pokemon"] .pk-drag-ghost { --hand: 56px; --hand-row: 0; }
.game-host[data-game="pokemon"] :is(.pk-modal.pk-pcx-modal, .pk-drag-ghost .pk-pcx-fist)[data-pk-pc-tool-mode="items"] { --hand-row: 1; }
.game-host[data-game="pokemon"] :is(.pk-modal.pk-pcx-modal, .pk-drag-ghost .pk-pcx-fist)[data-pk-pc-tool-mode="multi"] { --hand-row: 2; }
.game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="items"] { --top-a: #f7d66b; --top-b: #d69c31; }
.game-host[data-game="pokemon"] .pk-pcx-modal [hidden] { display: none !important; }
.game-host[data-game="pokemon"] .pk-pcx-modal button:disabled { opacity: 1; }
.game-host[data-game="pokemon"] .pk-pcx-modal > .pk-modal-body {
  padding: 0;
  gap: 0;
  color: #283038;
  background: repeating-linear-gradient(#adb5ff 0 4px, #94e7ef 4px 8px);
}

/* Left: the chosen Pokémon | right: mode bar, name plate, box (+ drawer), keys */
.game-host[data-game="pokemon"] .pk-pcx {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  grid-template: "card top top" auto "card nav nav" auto "card box party" minmax(0, 1fr) "card bar bar" auto / minmax(0, 31%) minmax(0, 1fr) auto;
  padding: 8px 10px 8px 0;
}
.game-host[data-game="pokemon"] .pk-pcx-cardslot { grid-area: card; margin-right: 12px; }
.game-host[data-game="pokemon"] .pk-pcx-top { grid-area: top; }
.game-host[data-game="pokemon"] .pk-pcx-navbar { grid-area: nav; }
.game-host[data-game="pokemon"] .pk-pcx-box { grid-area: box; }
.game-host[data-game="pokemon"] .pk-pcx-party { grid-area: party; }
.game-host[data-game="pokemon"] .pk-pcx-bar { grid-area: bar; }
.game-host[data-game="pokemon"] .pk-pcx-items { grid-area: 1 / 1 / 5 / 2; align-self: end; height: calc(100% - 276px); min-height: 180px; margin: 0 12px 0 8px; z-index: 2; }
.game-host[data-game="pokemon"] .pk-pcx-subwrap { grid-area: 1 / 1 / 5 / 2; margin: 0 12px 0 8px; z-index: 3; }

/* Mode bar */
.game-host[data-game="pokemon"] .pk-pcx-top {
  position: relative;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 6px;
  height: 52px;
  padding: 0 8px 0 2px;
  border: 4px solid var(--rim);
  border-radius: 4px;
  background: linear-gradient(var(--top-a) 50%, var(--top-b) 50%);
}
.game-host[data-game="pokemon"] .pk-pcx-modes,
.game-host[data-game="pokemon"] .pk-pcx-tabs { display: flex; min-width: 0; }
.game-host[data-game="pokemon"] .pk-pcx-modes { gap: 4px; }
.game-host[data-game="pokemon"] .pk-pcx-tabs { margin-left: auto; }
.game-host[data-game="pokemon"] .pk-pcx-mode,
.game-host[data-game="pokemon"] .pk-pcx-tab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-width: 0;
  min-height: 0;
  height: 40px;
  margin: 0;
  padding: 0 14px;
  border: 2px solid var(--edge);
  border-radius: 2px;
  background: #d6e6ef;
  box-shadow: inset 2px 2px 0 #fff, inset -2px -2px 0 #94adbd;
  color: #42525a;
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  line-height: 1.2;
  white-space: nowrap;
  cursor: pointer;
  touch-action: manipulation;
}
.game-host[data-game="pokemon"] .pk-pcx-mode.is-on[data-pk-pc="move"] { background: #ce4a42; box-shadow: inset 2px 2px 0 #f79c8c, inset -2px -2px 0 #942929; color: #fff; text-shadow: 1px 1px 0 #6b1821; }
.game-host[data-game="pokemon"] .pk-pcx-mode.is-on[data-pk-pc="items"] { background: #a56308; box-shadow: inset 2px 2px 0 #f7ce63, inset -2px -2px 0 #734200; color: #fff; text-shadow: 1px 1px 0 #4a2900; }
.game-host[data-game="pokemon"] .pk-pcx-mode:disabled { background: #a5b5bd; box-shadow: none; color: #42525a; cursor: default; }
.game-host[data-game="pokemon"] .pk-pcx-tab { padding: 0 10px; font-size: 12px; }
.game-host[data-game="pokemon"] .pk-pcx-tab:first-child { border-radius: 2px 0 0 2px; }
.game-host[data-game="pokemon"] .pk-pcx-tab:last-child { margin-left: -2px; border-radius: 0 2px 2px 0; }
.game-host[data-game="pokemon"] .pk-pcx-tab.is-active { background: #31525a; box-shadow: inset 2px 2px 0 #526b73, inset -2px -2px 0 #213942; color: #fff; }
.game-host[data-game="pokemon"] .pk-pcx-count { flex: none; color: #10212a; font-size: 13px; font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; }

/* Laid over the mode bar: search · multi select · lifted Pokémon */
.game-host[data-game="pokemon"] .pk-pcx-over {
  position: absolute;
  inset: 0;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 0 4px;
  border-radius: 0;
  background: #94dee7;
}
.game-host[data-game="pokemon"] .pk-pcx-multi { background: #adb5ff; }
.game-host[data-game="pokemon"] .pk-pcx-hold { padding: 0 2px; background: #7bb5c6; }
.game-host[data-game="pokemon"] .pk-pcx-hold > .pk-pt-msg { flex: 1 1 auto; min-height: 0; height: 40px; padding: 0 12px; font-size: 13px; }
.game-host[data-game="pokemon"] .pk-pcx-modal .pk-pt-btn { border-color: var(--edge); }
.game-host[data-game="pokemon"] .pk-pcx-over .pk-pt-btn { flex: none; min-height: 40px; padding: 2px 10px; font-size: 12px; }
.game-host[data-game="pokemon"] .pk-pcx-searchline { display: flex; flex: 1 1 0; gap: 5px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-pcx-filters { display: flex; flex: none; gap: 4px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-pcx-modal .pk-input {
  min-width: 0;
  min-height: 0;
  height: 40px;
  margin: 0;
  padding: 0 6px;
  border: 2px solid var(--edge);
  border-radius: 0;
  background-color: #fff;
  color: #283038;
  font-size: 13px;
}
.game-host[data-game="pokemon"] .pk-pcx-modal .pk-input::placeholder { color: #506070; opacity: 1; }
.game-host[data-game="pokemon"] .pk-pcx-searchline .pk-input { flex: 1 1 0; width: 0; }
.game-host[data-game="pokemon"] .pk-pcx-filters select { flex: 0 1 88px; width: 88px; font-size: 12px; }
.game-host[data-game="pokemon"] .pk-pcx-chip,
.game-host[data-game="pokemon"] .pk-pcx-found {
  flex: none;
  min-height: 0;
  height: 40px;
  margin: 0;
  padding: 0 7px;
  border: 2px solid var(--edge);
  border-radius: 2px;
  background: #d6e6ef;
  box-shadow: inset 2px 2px 0 #fff, inset -2px -2px 0 #94adbd;
  color: #283038;
  font: inherit;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
}
.game-host[data-game="pokemon"] .pk-pcx-found,
.game-host[data-game="pokemon"] .pk-pcx-chip[aria-pressed="true"] { background: #31525a; box-shadow: inset 2px 2px 0 #526b73, inset -2px -2px 0 #213942; color: #fff; }
.game-host[data-game="pokemon"] .pk-pcx-found.is-go::after { content: ""; display: inline-block; width: 8px; height: 12px; margin-left: 5px; background: currentColor; clip-path: polygon(0 0, 2px 0, 2px 2px, 4px 2px, 4px 4px, 6px 4px, 6px 5px, 8px 5px, 8px 7px, 6px 7px, 6px 8px, 4px 8px, 4px 10px, 2px 10px, 2px 12px, 0 12px); }
.game-host[data-game="pokemon"] .pk-pcx-found:disabled { background: #a8b4bc; color: #384850; cursor: default; }
.game-host[data-game="pokemon"] .pk-pcx-multi-n { flex: none; font-size: 13px; white-space: nowrap; }
.game-host[data-game="pokemon"] .pk-pcx-multi > select { flex: 1 1 0; width: 0; }

/* ◀ [ 박스 1 ] ▶ */
.game-host[data-game="pokemon"] .pk-pcx-navbar { display: flex; align-items: center; justify-content: center; gap: 6px; min-width: 0; padding: 6px 0; }
.game-host[data-game="pokemon"] .pk-pcx-nav {
  position: relative;
  flex: none;
  width: 44px;
  height: 44px;
  min-height: 0;
  margin: 0;
  padding: 0;
  border: 0;
  background: none;
  color: #fff;
  font: inherit;
  cursor: pointer;
  touch-action: manipulation;
}
.game-host[data-game="pokemon"] .pk-pcx-arrow {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 24px;
  height: 36px;
  margin: -18px 0 0 -12px;
  background: var(--edge);
  clip-path: polygon(0 0, 8px 0, 8px 4px, 12px 4px, 12px 8px, 16px 8px, 16px 12px, 20px 12px, 20px 16px, 24px 16px, 24px 20px, 20px 20px, 20px 24px, 16px 24px, 16px 28px, 12px 28px, 12px 32px, 8px 32px, 8px 36px, 0 36px);
}
.game-host[data-game="pokemon"] .pk-pcx-arrow::before {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(#efe7ff 8px, #a5adef 8px 20px, #848cd6 20px);
  clip-path: polygon(4px 4px, 8px 4px, 8px 8px, 12px 8px, 12px 12px, 16px 12px, 16px 16px, 20px 16px, 20px 20px, 16px 20px, 16px 24px, 12px 24px, 12px 28px, 8px 28px, 8px 32px, 4px 32px);
}
.game-host[data-game="pokemon"] .pk-pcx-nav:first-child .pk-pcx-arrow { scale: -1 1; }
.game-host[data-game="pokemon"] .pk-pcx-title {
  position: relative;
  flex: 0 1 420px;
  min-width: 0;
  height: 48px;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 14px;
  border: 4px solid var(--rim);
  border-radius: 6px;
  background: linear-gradient(#94dee7 calc(100% - 8px), #9cde94 calc(100% - 8px) calc(100% - 4px), #8cce84 calc(100% - 4px));
  box-shadow: inset 0 0 0 2px #fff;
}
.game-host[data-game="pokemon"] .pk-pcx-name {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  height: 40px;
  margin: 0;
  padding: 0 2px;
  border: 0;
  background: none;
  color: #283038;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: center;
  font: inherit;
  font-size: 17px;
  font-weight: 800;
  line-height: 36px;
}
.game-host[data-game="pokemon"] .pk-pcx-name small { font-size: 12px; font-weight: 700; color: #283038; }
.game-host[data-game="pokemon"] button.pk-pcx-name { cursor: text; }
.game-host[data-game="pokemon"] input.pk-pcx-rename {
  flex: 1 1 0;
  width: 0;
  min-width: 0;
  height: 28px;
  min-height: 0;
  margin: 0;
  padding: 0 6px;
  border: 2px solid var(--edge);
  border-radius: 0;
  background: #fff;
  color: #283038;
  font: inherit;
  font-size: 15px;
  font-weight: 700;
  text-align: center;
}
.game-host[data-game="pokemon"] .pk-pcx-boxn { flex: none; font-size: 12px; font-weight: 700; color: #283038; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-pcx-hit {
  position: absolute;
  top: -2px;
  right: -2px;
  z-index: 1;
  min-width: 18px;
  padding: 0 4px;
  border: 1px solid var(--edge);
  border-radius: 0;
  background: #f8d030;
  color: #283038;
  font-size: 11px;
  font-weight: 800;
  line-height: 15px;
  text-align: center;
}

/* Box: bevelled frame, one fixed sky floor whose checks are the 6 × 5 places */
.game-host[data-game="pokemon"] .pk-pcx-box {
  position: relative;
  min-width: 0;
  min-height: 0;
  padding: 0;
  border: 6px solid;
  border-color: #ceffff #5aa5ad #5aa5ad #ceffff;
  border-radius: 2px;
  margin: 4px;
  outline: 4px solid var(--rim);
  background: #94dee7;
  overflow: clip;
}
.game-host[data-game="pokemon"] .pk-pcx-grid {
  height: 100%;
  display: grid;
  grid-template: repeat(5, minmax(0, 1fr)) / repeat(6, minmax(0, 1fr));
  gap: 0;
  background: repeating-conic-gradient(#94e7ef 0 25%, #8cdee7 0 50%) 0 0 / calc(100% / 3) 40%;
  overflow: clip;
}
.game-host[data-game="pokemon"] .pk-pcx-slot {
  position: relative;
  min-width: 0;
  min-height: 0;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template: 100% / 100%;
  place-items: center;
  border: 0;
  border-radius: 0;
  background: none;
  color: #283038;
  font: inherit;
  cursor: default;
}
.game-host[data-game="pokemon"] .pk-pcx-slot.is-filled,
.game-host[data-game="pokemon"] .pk-pcx-pslot.is-filled { cursor: pointer; }
.game-host[data-game="pokemon"] .pk-pcx-modal .pk-pt-msg { color: #283038; }
.game-host[data-game="pokemon"] .pk-pcx-icon { position: relative; display: block; flex: none; width: 64px; height: 64px; max-width: none; max-height: none; min-height: 0; pointer-events: none; image-rendering: pixelated; }
/* As on the DS the icons are wider than their places; the outer columns keep them inside the box */
.game-host[data-game="pokemon"] .pk-pcx-slot:nth-child(6n + 1) { justify-items: start; }
.game-host[data-game="pokemon"] .pk-pcx-slot:nth-child(6n) { justify-items: end; }
.game-host[data-game="pokemon"] .pk-pcx-slot > .pk-pt-shiny { z-index: 1; position: absolute; left: 2px; top: 2px; }
.game-host[data-game="pokemon"] .pk-pcx-picon > .pk-pt-shiny { position: absolute; z-index: 1; left: -6px; top: -6px; }
.game-host[data-game="pokemon"] .pk-pcx-markart { display: block; aspect-ratio: 1; mask-size: 600% 100%; -webkit-mask-size: 600% 100%; mask-repeat: no-repeat; -webkit-mask-repeat: no-repeat; image-rendering: pixelated; background-color: currentColor; }
.game-host[data-game="pokemon"] .pk-pcx-markdot { position: absolute; right: 2px; top: 3px; display: flex; flex-wrap: wrap; justify-content: flex-end; max-width: 26px; color: #31637b; pointer-events: none; }
.game-host[data-game="pokemon"] .pk-pcx-markdot > i { width: 8px; }
.game-host[data-game="pokemon"] .pk-pcx-helddot { position: absolute; right: 3px; bottom: 3px; display: grid; place-items: center; pointer-events: none; }
.game-host[data-game="pokemon"] .pk-pcx-slot.is-miss > * { opacity: 0.25; }
.game-host[data-game="pokemon"] .pk-pcx-slot.is-dim .pk-pcx-icon { opacity: 0.5; }
.game-host[data-game="pokemon"] .pk-pcx-slot.is-selected { background: #ceffff; box-shadow: inset 0 0 0 2px #5aa5ad; }
.game-host[data-game="pokemon"] .pk-pcx-slot.is-match { background: #ffefbd; box-shadow: inset 0 0 0 2px #ce8c73; }
.game-host[data-game="pokemon"] .pk-pcx-slot.is-picked { background: #adb5ff; box-shadow: inset 0 0 0 4px #efe7ff, inset 0 0 0 6px #5a5a6b; }
.game-host[data-game="pokemon"] .pk-pcx-slot:is(.is-lifted, .is-dragging) > *,
.game-host[data-game="pokemon"] .pk-pcx-pslot:is(.is-lifted, .is-dragging) .pk-pcx-icon { opacity: 0.3; }
.game-host[data-game="pokemon"] .pk-pcx-slot:focus-visible { outline-offset: -2px; }
/* 지닌 물건 정리: holders stand out with their item, the others fade. */
.game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="items"] .pk-pcx-slot.is-bare > *,
.game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="items"] .pk-pcx-pslot.is-bare .pk-pcx-icon { opacity: 0.35; }
.game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="items"] .pk-pcx-slot.is-filled:not(.is-bare) { background: #ffefbd; }
.game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="items"] .pk-pcx-slot.is-picked:not(.is-bare) { background: #f7ce63; box-shadow: inset 0 0 0 2px #a56b10; }
.game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="items"] .pk-pcx-helddot { right: 0; bottom: 0; width: 34px; height: 34px; border: 2px solid #ad7339; background: #fff; }
.game-host[data-game="pokemon"] .pk-pcx-heldart { width: 30px; height: 30px; image-rendering: pixelated; }
.game-host[data-game="pokemon"] .pk-pcx-lock {
  position: absolute;
  left: 8px;
  right: 8px;
  bottom: 8px;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  border: 2px solid #314a62;
  background: #fff;
  box-shadow: inset 0 0 0 2px #4a627b, inset 0 0 0 4px #acbdc5;
  word-break: keep-all;
}
.game-host[data-game="pokemon"] .pk-pcx-lock > svg { flex: none; }
.game-host[data-game="pokemon"] .pk-pcx-lock > div { display: grid; gap: 1px; font-size: 12px; line-height: 1.4; }
.game-host[data-game="pokemon"] .pk-pcx-lock strong { font-size: 13px; }

/* Drag targets */
.game-host[data-game="pokemon"] .pk-pcx-modal .is-drop,
.game-host[data-game="pokemon"] .pk-pcx-modal .is-nodrop { outline: 0; }
.game-host[data-game="pokemon"] .pk-pcx-slot.is-drop,
.game-host[data-game="pokemon"] .pk-pcx-boxcell.is-drop { box-shadow: inset 0 0 0 3px #18a048; }
.game-host[data-game="pokemon"] .pk-pcx-slot.is-nodrop,
.game-host[data-game="pokemon"] .pk-pcx-boxcell.is-nodrop { box-shadow: inset 0 0 0 3px #c02838; }
.game-host[data-game="pokemon"] .pk-pcx-title.is-drop,
.game-host[data-game="pokemon"] .pk-pcx-items.is-drop { box-shadow: inset 0 0 0 4px #18a048; }
.game-host[data-game="pokemon"] .pk-pcx-title.is-nodrop,
.game-host[data-game="pokemon"] .pk-pcx-items.is-nodrop { box-shadow: inset 0 0 0 4px #c02838; }
.game-host[data-game="pokemon"] .pk-pcx-nav.is-drop .pk-pcx-arrow { background: #18a048; }
.game-host[data-game="pokemon"] .pk-pcx-nav.is-nodrop .pk-pcx-arrow { background: #c02838; }
@media (hover: hover) {
  .game-host[data-game="pokemon"] .pk-pcx-slot.is-filled:not(.is-picked, .is-match):hover { background: #ceffff; }
  .game-host[data-game="pokemon"] .pk-pcx-nav:hover,
  .game-host[data-game="pokemon"] .pk-pcx-mode:hover:not(:disabled),
  .game-host[data-game="pokemon"] .pk-pcx-tab:hover,
  .game-host[data-game="pokemon"] .pk-pcx-key:hover:not(:disabled),
  .game-host[data-game="pokemon"] .pk-pcx-summary:hover,
  .game-host[data-game="pokemon"] .pk-pcx-boxcell:hover { filter: brightness(1.06); }
}

/* The glove: its box starts at the point it touches */
.game-host[data-game="pokemon"] .pk-pcx-hand { position: absolute; z-index: 4; width: 0; height: 0; pointer-events: none; }
.game-host[data-game="pokemon"] .is-dnd .pk-pcx-hand { visibility: hidden; }
.game-host[data-game="pokemon"] .pk-pcx-hand::after,
.game-host[data-game="pokemon"] .pk-pcx-fist {
  content: "";
  position: absolute;
  left: calc(var(--hand) * -0.24);
  top: calc(var(--hand) * -0.8);
  width: var(--hand);
  height: var(--hand);
  background: url("${HANDS}") 0 calc(var(--hand) * -1 * var(--hand-row)) / calc(var(--hand) * 4) calc(var(--hand) * 3) no-repeat;
  image-rendering: pixelated;
}
.game-host[data-game="pokemon"] .pk-pcx-hand[data-pk-hand="point"]::after { animation: pk-pcx-tap 0.8s steps(1) infinite; }
.game-host[data-game="pokemon"] .pk-pcx-hand[data-pk-hand="fist"]::after,
.game-host[data-game="pokemon"] .pk-pcx-fist { background-position-x: calc(var(--hand) * -3); }
.game-host[data-game="pokemon"] .pk-pcx-hand[data-pk-hand="fist"]::after { left: calc(var(--hand) * -0.5); top: calc(var(--hand) * -0.9); }
@keyframes pk-pcx-tap { 50% { background-position-x: calc(var(--hand) * -1); } }
@media (prefers-reduced-motion: reduce) {
  .game-host[data-game="pokemon"] .pk-pcx-hand::after { animation: none !important; }
}
.game-host[data-game="pokemon"] .pk-pcx-carry { position: absolute; left: 0; top: 0; }
.game-host[data-game="pokemon"] .pk-pcx-carry > * { position: absolute; left: -32px; top: -32px; width: 64px; height: 64px; object-fit: contain; }
.game-host[data-game="pokemon"] .pk-pcx-carry > .pk-pcx-carryitem { left: -18px; top: -18px; width: 36px; height: 36px; }
.game-host[data-game="pokemon"] .pk-pcx-carry:not(:empty)::before { content: ""; position: absolute; left: -22px; top: 22px; width: 44px; height: 14px; border-radius: 50%; background: rgba(24, 40, 56, 0.4); }
/* The same fist over a dragged Pokémon */
.game-host[data-game="pokemon"] .pk-drag-ghost > .pk-pcx-fist { --hand: 56px; left: calc(50% - 28px); top: -26px; }
.game-host[data-game="pokemon"] .pk-pcx-dragitem { display: grid; place-items: center; width: 48px; height: 48px; }

/* Menu of a Pokémon, 정렬 */
.game-host[data-game="pokemon"] .pk-pcx-menu {
  position: absolute;
  z-index: 5;
  left: 0;
  top: 0;
  min-width: 148px;
  max-width: 220px;
  display: flex;
  flex-direction: column;
  overflow: hidden auto;
  padding: 6px;
  border: 2px solid #314a62;
  border-radius: 0;
  background: #fff;
  box-shadow: inset 0 0 0 2px #4a627b, inset 0 0 0 4px #acbdc5;
}
.game-host[data-game="pokemon"] .pk-pcx-menuitem {
  position: relative;
  flex: none;
  min-height: 40px;
  margin: 0;
  padding: 0 12px 0 24px;
  border: 0;
  border-radius: 0;
  background: none;
  color: #283038;
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  text-align: left;
  white-space: nowrap;
  cursor: pointer;
  touch-action: manipulation;
}
.game-host[data-game="pokemon"] .pk-pcx-menuitem::before { content: ""; position: absolute; left: 8px; top: 50%; width: 10px; height: 16px; margin-top: -8px; background: currentColor; clip-path: polygon(0 0, 2px 0, 2px 2px, 4px 2px, 4px 4px, 6px 4px, 6px 6px, 8px 6px, 8px 7px, 10px 7px, 10px 9px, 8px 9px, 8px 10px, 6px 10px, 6px 12px, 4px 12px, 4px 14px, 2px 14px, 2px 16px, 0 16px); opacity: 0; }
.game-host[data-game="pokemon"] .pk-pcx-menu:not(:hover) > .pk-pcx-menuitem:first-child::before,
.game-host[data-game="pokemon"] .pk-pcx-menu > .pk-pcx-menuitem:is(:hover, :focus-visible, .is-on)::before { opacity: 1; }
.game-host[data-game="pokemon"] .pk-pcx-menu:has(> :focus-visible, > .is-on) > .pk-pcx-menuitem:first-child:not(:focus-visible, :hover, .is-on)::before { opacity: 0; }
.game-host[data-game="pokemon"] .pk-pcx-menuitem:is(:hover, :focus-visible) { background: #ceffff; outline: 0; }
.game-host[data-game="pokemon"] .pk-pcx-menuitem:disabled { background: none; color: #5a6b73; cursor: default; }
.game-host[data-game="pokemon"] .pk-pcx-menuhead { padding: 4px 8px 6px; font-size: 13px; }
.game-host[data-game="pokemon"] .pk-pcx-menu .pk-pcx-marks { padding: 2px 4px; }
.game-host[data-game="pokemon"] .pk-pcx-menu .pk-pcx-bag { flex: 0 1 auto; max-height: 204px; }

/* Bottom keys */
.game-host[data-game="pokemon"] .pk-pcx-bar { display: flex; min-width: 0; padding-top: 8px; }
.game-host[data-game="pokemon"] .pk-pcx-tools { display: flex; flex: 1 1 auto; min-width: 0; margin: 0 -10px; }
.game-host[data-game="pokemon"] .pk-pcx-key {
  --hi: #ceffff;
  --sh: #638c9c;
  --face: #7bb5c6;
  --slant: 16px;
  position: relative;
  isolation: isolate;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  height: 44px;
  margin: 0;
  padding: 0 18px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  border: 0;
  border-radius: 0;
  background: var(--rim);
  clip-path: polygon(var(--slant) 0, 100% 0, calc(100% - var(--slant)) 100%, 0 100%);
  color: #182028;
  font: inherit;
  font-size: 14px;
  font-weight: 800;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  touch-action: manipulation;
}
.game-host[data-game="pokemon"] .pk-pcx-key::before,
.game-host[data-game="pokemon"] .pk-pcx-key::after { content: ""; position: absolute; inset: 4px 6px; clip-path: inherit; }
.game-host[data-game="pokemon"] .pk-pcx-key::before { z-index: -2; background: linear-gradient(var(--hi) 0 0) 0 0 / 100% 4px no-repeat, linear-gradient(var(--sh) 0 0) 0 100% / 100% 4px no-repeat, linear-gradient(90deg, var(--hi) 50%, var(--sh) 50%); }
.game-host[data-game="pokemon"] .pk-pcx-key::after { z-index: -1; inset: 8px 11px; background: var(--face); }
.game-host[data-game="pokemon"] .pk-pcx-tools > .pk-pcx-key + .pk-pcx-key { margin-left: -10px; }
.game-host[data-game="pokemon"] .pk-pcx-key.is-l { clip-path: polygon(0 0, 100% 0, calc(100% - var(--slant)) 100%, 0 100%); }
.game-host[data-game="pokemon"] .pk-pcx-key.is-r { clip-path: polygon(var(--slant) 0, 100% 0, 100% 100%, 0 100%); }
.game-host[data-game="pokemon"] .pk-pcx-key.is-party { --face: #a5adef; --sh: #848cd6; --hi: #efe7ff; flex: 0 0 auto; padding: 0 26px 0 12px; z-index: 1; }
.game-host[data-game="pokemon"] .pk-pcx-key.is-close { --face: #e7a5a5; --sh: #ce7373; --hi: #efe7ff; flex: 0 0 auto; min-width: 96px; z-index: 1; }
.game-host[data-game="pokemon"] .pk-pcx-key:is(.is-on, :active:not(:disabled))::before { background: linear-gradient(var(--sh) 0 0) 0 0 / 100% 4px no-repeat, linear-gradient(var(--hi) 0 0) 0 100% / 100% 4px no-repeat, linear-gradient(90deg, var(--sh) 50%, var(--hi) 50%); }
.game-host[data-game="pokemon"] .pk-pcx-key:is(.is-on, :active:not(:disabled)) { --face: #5a94a5; }
.game-host[data-game="pokemon"] .pk-pcx-key.is-party:is(.is-on, :active) { --face: #9ca5de; }
.game-host[data-game="pokemon"] .pk-pcx-key.is-close:active { --face: #d69494; }
.game-host[data-game="pokemon"] .pk-pcx-key:disabled { --hi: #bdc5ce; --sh: #8c949c; --face: #a5adb5; cursor: default; }
.game-host[data-game="pokemon"] .pk-pcx-key:focus-visible { outline: 0; background: #f8d830; }
.game-host[data-game="pokemon"] .pk-pcx-key.is-drop { background: #18a048; }
.game-host[data-game="pokemon"] .pk-pcx-key.is-nodrop { background: #c02838; }
.game-host[data-game="pokemon"] .pk-pcx-key .pk-pt-ball { width: 32px; height: 32px; margin: 0 -4px 0 -2px; }
.game-host[data-game="pokemon"] .pk-pcx-key b { min-width: 18px; padding: 2px 4px; border-radius: 3px; background: #f8d030; color: #283038; font-size: 11px; text-shadow: none; }
.game-host[data-game="pokemon"] .pk-pcx-partyn { font-variant-numeric: tabular-nums; }

/* The drawer (지닌 포켓몬) */
.game-host[data-game="pokemon"] .pk-pcx-party {
  --cut: polygon(0 4px, 4px 0, calc(100% - 4px) 0, 100% 4px, 100% 100px, calc(100% - 10px) 112px, calc(100% - 10px) 100%, 0 100%);
  position: relative;
  isolation: isolate;
  width: 238px;
  min-height: 0;
  margin: 0 0 -8px 8px;
  padding: 16px 24px 14px 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  background: var(--rim);
  clip-path: var(--cut);
}
.game-host[data-game="pokemon"] .pk-pcx-party::before,
.game-host[data-game="pokemon"] .pk-pcx-party::after { content: ""; position: absolute; z-index: -2; inset: 3px 3px 0; background: linear-gradient(#efb584 0 0) calc(100% - 4px) 4px / 10px 92px no-repeat, #ffefbd; clip-path: var(--cut); }
.game-host[data-game="pokemon"] .pk-pcx-party::after { z-index: -1; inset: 8px 18px 0 8px; border: 4px solid #ce8c73; border-bottom: 0; background: repeating-linear-gradient(#efb584 0 2px, #dea584 2px 4px); clip-path: none; }
.game-host[data-game="pokemon"] .pk-pcx-party-slots {
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  grid-template: repeat(3, minmax(0, 1fr)) / repeat(2, minmax(0, 1fr));
  gap: 0 6px;
  padding: 7px 2px 19px;
  border: 1px solid;
  border-color: #efc694 #ce8c73 #ce8c73 #efc694;
  border-width: 2px;
  border-radius: 0;
}
.game-host[data-game="pokemon"] .pk-pcx-pslot {
  position: relative;
  min-width: 0;
  min-height: 0;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  border: 0;
  border-radius: 0;
  background: none;
  color: #42211a;
  font: inherit;
}
.game-host[data-game="pokemon"] .pk-pcx-pslot:nth-child(even) { top: 16px; }
.game-host[data-game="pokemon"] .pk-pcx-picon { position: relative; flex: none; width: 72px; height: 56px; background-size: 100% 100%; background-repeat: no-repeat; image-rendering: pixelated; }
.game-host[data-game="pokemon"] .pk-pcx-picon .pk-pcx-icon { position: absolute; left: 50%; bottom: 8px; width: 64px; height: 64px; max-width: none; max-height: none; translate: -50% 0; }
.game-host[data-game="pokemon"] .pk-pcx-ptext { width: 100%; min-width: 0; display: grid; justify-items: center; }
.game-host[data-game="pokemon"] .pk-pcx-pname,
.game-host[data-game="pokemon"] .pk-pcx-pitem { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; font-weight: 800; line-height: 1.25; }
.game-host[data-game="pokemon"] .pk-pcx-pitem { font-size: 12px; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-pcx-plv { display: flex; align-items: center; gap: 4px; font-size: 12px; font-weight: 700; line-height: 1.3; white-space: nowrap; }
.game-host[data-game="pokemon"] .pk-pcx-ptext > .pk-pt-hp { width: 78px; }
.game-host[data-game="pokemon"] .pk-pcx-pslot.is-selected { background: #ffefbd; }
.game-host[data-game="pokemon"] .pk-pcx-pslot.is-picked { background: #f7ce63; }
.game-host[data-game="pokemon"] .pk-pcx-pslot.is-drop { box-shadow: inset 0 0 0 3px #18a048; }
.game-host[data-game="pokemon"] .pk-pcx-pslot.is-nodrop { box-shadow: inset 0 0 0 3px #c02838; }
.game-host[data-game="pokemon"] .pk-pcx-exit,
.game-host[data-game="pokemon"] .pk-pcx-summary {
  flex: none;
  min-height: 0;
  height: 40px;
  margin: 0;
  padding: 0 14px;
  border: 4px solid var(--rim);
  border-radius: 4px;
  background: #a5adef;
  box-shadow: inset 4px 4px 0 #efe7ff, inset -4px -4px 0 #848cd6;
  color: #182028;
  font: inherit;
  font-size: 13px;
  font-weight: 800;
  line-height: 1;
  cursor: pointer;
}
.game-host[data-game="pokemon"] .pk-pcx-exit { align-self: flex-end; }
.game-host[data-game="pokemon"] :is(.pk-pcx-exit, .pk-pcx-summary):active { background: #9ca5de; box-shadow: inset 4px 4px 0 #848cd6; }

/* 박스 일람: the orange strip with the pink tag */
.game-host[data-game="pokemon"] .pk-pcx-subwrap {
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 8px;
  border: 4px solid var(--edge);
  border-radius: 2px;
  background: #e7a55a;
  box-shadow: inset 0 2px 0 #ffe7a5, inset 0 -2px 0 #ad7339;
}
.game-host[data-game="pokemon"] .pk-pcx-boxtag { position: relative; flex: none; align-self: center; max-width: 100%; min-width: 130px; margin-top: 4px; padding: 5px 12px; border: 4px solid var(--rim); border-radius: 2px; background: #e7a5a5; box-shadow: inset 2px 2px 0 #efe7ff, inset -2px -2px 0 #ce7373; color: #311010; font-size: 14px; font-weight: 800; line-height: 1.3; text-align: center; overflow-wrap: anywhere; }
.game-host[data-game="pokemon"] .pk-pcx-boxtag::after { content: ""; position: absolute; left: 50%; bottom: -10px; margin-left: -8px; border: 8px solid transparent; border-top-color: var(--rim); border-bottom: 0; }
.game-host[data-game="pokemon"] .pk-pcx-boxes { flex: 1 1 auto; min-height: 0; display: grid; grid-template: repeat(6, minmax(0, 1fr)) / repeat(3, minmax(0, 1fr)); gap: 5px; }
.game-host[data-game="pokemon"] .pk-pcx-boxcell {
  --u: 2px;
  position: relative;
  min-width: 0;
  min-height: 0;
  margin: 0;
  padding: 2px 1px;
  display: grid;
  align-content: center;
  justify-items: center;
  gap: 2px;
  border: 2px solid #ad7339;
  border-radius: 0;
  background: #fff;
  box-shadow: inset 0 0 0 2px #ffe7a5;
  color: #283038;
  font: inherit;
  line-height: 1.2;
  cursor: pointer;
}
.game-host[data-game="pokemon"] .pk-pcx-boxmap { width: calc(var(--u) * 31); height: calc(var(--u) * 26); border: 1px solid var(--rim); box-sizing: content-box; }
.game-host[data-game="pokemon"] .pk-pcx-boxcell-name { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-pcx-boxcell-n { font-size: 11px; font-weight: 600; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-pcx-boxcell.is-full .pk-pcx-boxcell-n { color: #b02838; }
.game-host[data-game="pokemon"] .pk-pcx-boxcell.is-on { border-color: #ee5a00; background: #ffefbd; box-shadow: inset 0 0 0 2px #ee5a00; }
.game-host[data-game="pokemon"] .pk-pcx-boxcell.is-on.is-full .pk-pcx-boxcell-n { color: #283038; }
.game-host[data-game="pokemon"] .pk-pcx-boxcell.is-dim .pk-pcx-boxmap { opacity: 0.35; }

/* 가방 도구 (지닌 물건 정리) */
.game-host[data-game="pokemon"] .pk-pcx-items {
  position: relative;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  border: 4px solid var(--edge);
  border-radius: 2px;
  background: #e7a55a;
  box-shadow: inset 0 2px 0 #ffe7a5;
}
.game-host[data-game="pokemon"] .pk-pcx-items-head { flex: none; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 5px 6px; color: #311808; font-size: 14px; }
.game-host[data-game="pokemon"] .pk-pcx-items-head > strong { padding-left: 2px; }
.game-host[data-game="pokemon"] .pk-pcx-items-head > .pk-pt-msg { order: 1; flex: 1 1 100%; min-height: 40px; padding: 4px 12px; font-size: 13px; }
.game-host[data-game="pokemon"] .pk-pcx-items-head > .pk-pt-btn { min-height: 40px; }
.game-host[data-game="pokemon"] .pk-pcx-bag { min-height: 0; overflow-y: auto; border: 2px solid; border-color: #ad7339 #ffe7a5 #ffe7a5 #ad7339; background: #fff; }
.game-host[data-game="pokemon"] .pk-pcx-items > .pk-pcx-bag { flex: 1 1 auto; }
.game-host[data-game="pokemon"] .pk-pcx-bagrow {
  width: 100%;
  min-height: 40px;
  margin: 0;
  padding: 4px 8px;
  display: grid;
  grid-template-columns: 30px minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
  border: 0;
  border-bottom: 2px solid #ffe7a5;
  border-radius: 0;
  background: none;
  color: #283038;
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  line-height: 1.25;
  text-align: left;
  cursor: pointer;
}
.game-host[data-game="pokemon"] .pk-pcx-modal button.pk-pcx-bagrow { touch-action: pan-y; }
.game-host[data-game="pokemon"] .pk-pcx-bagrow.is-on { background: #f7d68c; box-shadow: inset 0 0 0 2px #a56b10; }
.game-host[data-game="pokemon"] .pk-pcx-bagrow.is-dragging { opacity: 0.4; }
.game-host[data-game="pokemon"] .pk-pcx-bagn { font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-pcx-bagempty { padding: 14px 10px; color: #485058; text-align: center; word-break: keep-all; }

/* Preview: plate, stage, slate, markings and item window of pc_box_main_frame.png; it runs off the left edge */
.game-host[data-game="pokemon"] .pk-pcx-cardslot { min-width: 0; min-height: 0; overflow: hidden auto; }
.game-host[data-game="pokemon"] .pk-pcx-card { min-width: 0; min-height: 100%; display: flex; flex-direction: column; }
.game-host[data-game="pokemon"] .pk-pcx-plate { position: relative; isolation: isolate; flex: none; min-width: 0; height: 86px; padding: 10px 14px 0 12px; background: var(--edge); clip-path: polygon(0 0, calc(100% - 8px) 0, 100% 8px, 100% calc(100% - 8px), calc(100% - 8px) 100%, 0 100%); }
.game-host[data-game="pokemon"] .pk-pcx-plate::before { content: ""; position: absolute; z-index: -1; inset: 6px 6px 0 0; background: #7bb5c6; clip-path: inherit; }
.game-host[data-game="pokemon"] .pk-pcx-nameline { display: flex; align-items: center; gap: 6px; min-width: 0; height: 36px; color: #182028; }
.game-host[data-game="pokemon"] .pk-pcx-nameline .pk-pt-ball { margin-left: -4px; background-position: 0 0; }
.game-host[data-game="pokemon"] .pk-pcx-monname { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 19px; line-height: 1.3; }
.game-host[data-game="pokemon"] .pk-pcx-nameline .pk-pt-gender { font-size: 18px; line-height: 1; text-shadow: 1px 0 0 #fff, -1px 0 0 #fff, 0 1px 0 #fff, 0 -1px 0 #fff, 1px 1px 0 #fff, -1px 1px 0 #fff, 1px -1px 0 #fff, -1px -1px 0 #fff; }
.game-host[data-game="pokemon"] .pk-pcx-nameline .pk-pt-status { margin-left: auto; height: 20px; font-size: 12px; }
.game-host[data-game="pokemon"] .pk-pcx-lvline { display: flex; align-items: center; justify-content: space-between; gap: 8px; height: 36px; margin: 4px 0 0 -12px; }
.game-host[data-game="pokemon"] .pk-pcx-ilv { position: relative; isolation: isolate; align-self: stretch; flex: none; min-width: 116px; padding: 5px 38px 0 16px; background: var(--rim); clip-path: polygon(0 0, calc(100% - 36px) 0, 100% 100%, 0 100%); color: #fff; font-size: 17px; font-weight: 800; line-height: 30px; text-shadow: var(--ring-deep); }
.game-host[data-game="pokemon"] .pk-pcx-ilv::before { content: ""; position: absolute; z-index: -1; inset: 4px 7px 0 0; background: #638c9c; clip-path: inherit; }
.game-host[data-game="pokemon"] .pk-pcx-iwhere { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #182028; font-size: 13px; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-pcx-stage {
  position: relative;
  flex: 1 1 0;
  min-height: 172px;
  max-height: 330px;
  margin: 0;
  display: grid;
  place-items: center;
  border: 2px solid var(--edge);
  border-radius: 6px;
  background: #218cce;
  box-shadow: inset 0 0 0 4px var(--rim), inset 0 0 0 6px var(--edge);
  overflow: hidden;
}
.game-host[data-game="pokemon"] .pk-pcx-stage::before,
.game-host[data-game="pokemon"] .pk-pcx-stage::after { content: ""; position: absolute; left: 10px; right: 10px; height: calc(50% - 10px); }
.game-host[data-game="pokemon"] .pk-pcx-stage::before { top: 10px; background: repeating-conic-gradient(#429cd6 0 25%, #3194ce 0 50%) 0 100% / 16px 16px; }
.game-host[data-game="pokemon"] .pk-pcx-stage::after { bottom: 10px; background: repeating-conic-gradient(#5aadde 0 25%, #4aa5d6 0 50%) 0 0 / 16px 16px; }
.game-host[data-game="pokemon"] .pk-pcx-front { position: relative; z-index: 1; width: 160px; height: 160px; object-fit: contain; }
.game-host[data-game="pokemon"] .pk-pcx-slate,
.game-host[data-game="pokemon"] .pk-pcx-markrow { flex: none; min-width: 0; margin-right: 4px; border-right: 4px solid var(--edge); background: #638c9c; }
.game-host[data-game="pokemon"] .pk-pcx-slate { display: grid; align-content: start; padding: 4px 10px 2px 12px; color: #fff; text-shadow: var(--ring-deep); }
.game-host[data-game="pokemon"] .pk-pcx-fact { display: flex; align-items: center; gap: 8px; min-width: 0; min-height: 30px; padding: 2px 0; border-bottom: 2px solid #7bb5c6; font-size: 14px; line-height: 1.3; word-break: keep-all; }
.game-host[data-game="pokemon"] .pk-pcx-fact > span:first-child { flex: none; color: #ceffff; font-size: 13px; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-pcx-fact > strong { min-width: 0; margin-left: auto; text-align: right; }
.game-host[data-game="pokemon"] .pk-pcx-fact.is-kind > span:first-child { flex: 0 1 auto; min-width: 0; color: #fff; font-size: 14px; }
.game-host[data-game="pokemon"] .pk-pcx-itypes { display: flex; flex: none; gap: 4px; margin-left: auto; }
.game-host[data-game="pokemon"] .pk-pcx-markrow { padding: 2px 6px 4px 8px; }
.game-host[data-game="pokemon"] .pk-pcx-marks { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 2px; }
.game-host[data-game="pokemon"] .pk-pcx-mark { display: grid; place-items: center; height: 40px; min-width: 0; min-height: 0; margin: 0; padding: 0; border: 0; border-radius: 0; background: none; color: #42525f; cursor: pointer; }
.game-host[data-game="pokemon"] .pk-pcx-mark .pk-pcx-markart { width: 24px; }
.game-host[data-game="pokemon"] .pk-pcx-mark:disabled { cursor: default; }
.game-host[data-game="pokemon"] .pk-pcx-mark.is-on { background: #31525a; color: #f8e060; }
.game-host[data-game="pokemon"] .pk-pcx-menu .pk-pcx-mark { width: 40px; color: #737384; }
.game-host[data-game="pokemon"] .pk-pcx-menu .pk-pcx-mark.is-on { color: #f8e060; }
.game-host[data-game="pokemon"] .pk-pcx-eggline { margin: 0; padding: 14px 0; font-size: 14px; font-weight: 600; line-height: 1.5; word-break: keep-all; }
.game-host[data-game="pokemon"] .pk-pcx-heldwin {
  flex: none;
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  height: 54px;
  margin: 0 0 0 4px;
  padding: 0 8px 0 14px;
  position: relative;
  border: 4px solid var(--rim);
  border-radius: 4px;
  background: #adb5ff;
  box-shadow: inset 0 0 0 4px #7bb5c6, inset 0 0 0 6px #638c9c;
}
.game-host[data-game="pokemon"] .pk-pcx-heldwin > strong { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #182028; font-size: 14px; }
.game-host[data-game="pokemon"] .pk-pcx-take { flex: none; min-width: 48px; min-height: 0; height: 40px; margin: 0 -2px 0 0; padding: 0 10px; border: 2px solid var(--edge); border-radius: 2px; background: #a5adef; box-shadow: inset 2px 2px 0 #efe7ff, inset -2px -2px 0 #848cd6; color: #182028; font: inherit; font-size: 13px; font-weight: 700; cursor: pointer; }
.game-host[data-game="pokemon"] .pk-pcx-summary { height: 44px; margin: 6px 0 0 4px; font-size: 15px; }
.game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="items"] .pk-pcx-card > :is(.pk-pcx-slate, .pk-pcx-markrow, .pk-pcx-heldwin, .pk-pcx-summary) { display: none; }
.game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="items"] .pk-pcx-stage { flex: 0 0 182px; }

/* 놓아주기 */
.game-host[data-game="pokemon"] .pk-pcx-confirm {
  position: absolute;
  inset: 0;
  z-index: 4;
  display: grid;
  place-items: center;
  padding: 16px;
  background: rgba(8, 24, 32, 0.6);
}
.game-host[data-game="pokemon"] .pk-pcx-confirm-card {
  width: min(330px, 100%);
  display: grid;
  justify-items: center;
  gap: 8px;
  padding: 18px 16px 14px;
  border: 2px solid #314a62;
  background: #fff;
  box-shadow: inset 0 0 0 2px #4a627b, inset 0 0 0 4px #acbdc5;
  color: #283038;
  font-size: 13px;
  text-align: center;
  word-break: keep-all;
}
.game-host[data-game="pokemon"] .pk-pcx-confirm-card > strong { font-size: 15px; }
.game-host[data-game="pokemon"] .pk-pcx-confirm-mons { display: flex; justify-content: center; }
.game-host[data-game="pokemon"] .pk-pcx-confirm-mon { width: 64px; height: 64px; margin: 0 -7px; }
.game-host[data-game="pokemon"] .pk-pcx-confirm-btns { width: 100%; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 4px; }
.game-host[data-game="pokemon"] .pk-pcx-layer { z-index: 3; }
.game-host[data-game="pokemon"] .pk-pcx-layer-card { width: min(560px, 100%); max-height: 100%; overflow-y: auto; }
.game-host[data-game="pokemon"] .pk-pcx-modal > .pk-notice {
  border: 2px solid #314a62;
  border-radius: 0;
  background: #fff;
  box-shadow: inset 0 0 0 2px #acbdc5;
  color: #283038;
}
/* On phones the message lies over the mode buttons: a tap goes through to them. */
.game-host[data-game="pokemon"] .pk-pcx-modal > .pk-notice.is-on { pointer-events: none; }
.game-host[data-game="pokemon"] .pk-pcx-modal > .pk-notice.is-bad { background: #a83040; box-shadow: inset 0 0 0 2px #e898a0; color: #fff; }

@container pk-modal (min-width: 600px) {
  /* The list takes the place of the preview. */
  .game-host[data-game="pokemon"] .pk-pcx:has(> .pk-pcx-subwrap:not([hidden])) > .pk-pcx-cardslot { visibility: hidden; }
}
/* Room for whole pixels at 3×: the art fills the stage and the places, as on the DS. */
@media (min-width: 1000px) and (min-height: 770px) {
  @container pk-modal (min-width: 980px) {
    .game-host[data-game="pokemon"] .pk-pcx-slot > .pk-pcx-icon { width: 96px; height: 96px; }
    .game-host[data-game="pokemon"] .pk-pcx-modal:not([data-pk-pc-tool-mode="items"]) .pk-pcx-stage::before,
    .game-host[data-game="pokemon"] .pk-pcx-modal:not([data-pk-pc-tool-mode="items"]) .pk-pcx-stage::after { background-size: 24px 24px; }
    .game-host[data-game="pokemon"] .pk-pcx-modal:not([data-pk-pc-tool-mode="items"]) .pk-pcx-front { width: 240px; height: 240px; }
    .game-host[data-game="pokemon"] .pk-pcx-hand .pk-pcx-carrymon { left: -48px; top: -44px; width: 96px; height: 96px; }
    .game-host[data-game="pokemon"] .pk-pcx-carry:not(:empty)::before { top: 38px; }
  }
}
/* Low windows keep the box; the drawer gives up its gauges, the stage its height. */
@media (max-height: 739px) {
  .game-host[data-game="pokemon"] .pk-pcx-ptext > .pk-pt-hp { display: none; }
  .game-host[data-game="pokemon"] .pk-pcx-plate { height: 80px; padding-top: 6px; }
  .game-host[data-game="pokemon"] .pk-pcx-stage { min-height: 116px; }
  .game-host[data-game="pokemon"] .pk-pcx-items { height: calc(100% - 270px); }
}
@media (max-height: 679px) {
  .game-host[data-game="pokemon"] .pk-pcx-exit { display: none; }
  .game-host[data-game="pokemon"] .pk-pcx-picon { width: 36px; height: 28px; }
  .game-host[data-game="pokemon"] .pk-pcx-picon .pk-pcx-icon { bottom: 4px; width: 32px; height: 32px; }
  .game-host[data-game="pokemon"] .pk-pcx-party { padding-top: 14px; }
}
@container pk-modal (max-width: 979px) {
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-key { padding: 0 14px; font-size: 13px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-key.is-party { padding: 0 22px 0 10px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-key.is-close { min-width: 76px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-party { width: 214px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-mode { padding: 0 9px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-tab { padding: 0 7px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-filters select { flex-basis: 76px; width: 76px; }
}
/* Middle width: the drawer comes out over the preview, never over the box */
@container pk-modal (max-width: 779px) {
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx { grid-template-columns: 226px minmax(0, 1fr) 0; padding-right: 8px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-cardslot { margin-right: 8px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-party { grid-area: 1 / 1 / 5 / 2; z-index: 3; width: auto; margin: 0 8px -8px 4px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-items { margin: 0 8px 0 4px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-subwrap { margin: 0 8px 0 4px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-top { height: 94px; flex-wrap: wrap; align-content: center; gap: 4px 6px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-modes { flex: 1 1 100%; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-mode { flex: 1 1 0; padding: 0 4px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-tabs { margin-left: 0; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-count { margin-left: auto; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-over { flex-wrap: wrap; align-content: center; gap: 4px 5px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-searchline,
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-filters { flex: 1 1 100%; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-filters select { flex: 1 1 0; width: 0; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-hold { flex-wrap: nowrap; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-hold > .pk-pt-msg { height: 56px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-multi-n { flex: 1 1 auto; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-multi > select { order: 1; flex: 1 1 60%; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-multi > [data-pk-pc="multi-move"] { order: 2; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-bar { flex-wrap: wrap; gap: 4px 0; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-tools { order: 3; flex: 1 1 100%; margin: 0; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-key { height: 44px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-key.is-party { flex: 1 1 auto; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-key.is-close { margin-left: -10px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-ilv { min-width: 92px; }
}
@container pk-modal (min-width: 600px) and (max-width: 779px) {
  .game-host[data-game="pokemon"] .pk-pcx-cardslot .pk-pcx-marks { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@container pk-modal (min-width: 600px) and (max-width: 779px) {
  .game-host[data-game="pokemon"] .pk-pcx:has(> .pk-pcx-party:not([hidden])) > .pk-pcx-cardslot { visibility: hidden; }
}
/* Narrow: box first, the drawer opens right under its key, the preview comes last */
@container pk-modal (max-width: 599px) {
  .game-host[data-game="pokemon"] .pk-pcx-modal .pk-modal-body .pk-pcx {
    flex: none;
    grid-template: "top top" auto "nav nav" auto "box box" auto "items items" auto "key close" auto "party party" auto "sub sub" auto "tools tools" auto "card card" auto / minmax(0, 1fr) auto;
    padding: 6px;
  }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-modal, .game-host[data-game="pokemon"] .pk-modal.pk-pcx-modal { --hand: 56px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-navbar { padding: 4px 0; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-title { flex: 1 1 0; height: 48px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-nav { height: 40px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-name { font-size: 16px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-box { border-width: 4px; margin: 4px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-grid { --row: clamp(44px, calc((100dvh - 466px) / 5), 58px); height: auto; grid-template-rows: repeat(5, var(--row)); }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-bar { display: contents; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-key { padding: 0 8px; margin-top: 4px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-key.is-party { grid-area: key; padding: 0 20px 0 8px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-key.is-close { grid-area: close; min-width: 84px; padding-left: 20px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-tools { grid-area: tools; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-key { --slant: 12px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-tools > .pk-pcx-key + .pk-pcx-key { margin-left: -7px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-party {
    --cut: polygon(0 4px, 4px 0, calc(100% - 4px) 0, 100% 4px, 100% calc(100% - 4px), calc(100% - 4px) 100%, 4px 100%, 0 calc(100% - 4px));
    grid-area: party;
    margin: 4px 0 0;
    padding: 9px;
  }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-party::before { inset: 2px; background: #ffefbd; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-party::after { inset: 5px; border: 3px solid #ce8c73; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-party-slots { grid-template-rows: repeat(3, 40px); padding: 0 2px 9px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-pslot { flex-direction: row; justify-content: flex-start; gap: 5px; padding: 0 2px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-pslot:nth-child(even) { top: 8px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-picon { width: 36px; height: 28px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-picon .pk-pcx-icon { bottom: 4px; width: 32px; height: 32px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-ptext { flex: 1 1 0; width: 0; justify-items: start; text-align: left; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-ptext > .pk-pt-hp,
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-exit { display: none; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-subwrap { grid-area: sub; margin: 4px 0 0; padding: 7px 5px; gap: 11px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-boxtag { padding: 2px 12px; margin-top: 2px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-boxes { grid-template: none / repeat(6, minmax(0, 1fr)); gap: 4px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-boxcell { --u: 1px; }
  /* The bag becomes one strip that scrolls sideways, so a drag towards a Pokémon starts at once. */
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-items { grid-area: items; position: static; align-self: auto; height: auto; min-height: 0; margin: 4px 0 0; padding: 4px; gap: 4px; }
  /* Its message takes the second line of the mode bar, so the box stays where it is and the drawer still fits. */
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-items-head { position: absolute; z-index: 2; left: 10px; right: 10px; top: 54px; height: 40px; flex-wrap: nowrap; background: #d69c31; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-items-head > strong { display: none; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-items-head > .pk-pt-msg { order: 0; flex: 1 1 0; }
  .game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="items"] .pk-modal-body .pk-pcx-cardslot { display: none; }
  .game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="items"] .pk-pcx-slot .pk-pcx-helddot { width: 30px; height: 30px; border: 0; background: none; }
  .game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="items"] .pk-pcx-pslot .pk-pcx-helddot { right: -10px; bottom: -4px; width: 30px; height: 30px; border: 0; background: none; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-items > .pk-pcx-bag { display: flex; overflow: auto hidden; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-items > .pk-pcx-bag > .pk-pcx-bagrow { flex: none; width: 74px; min-height: 66px; padding: 3px 3px; grid-template-columns: 1fr; justify-items: center; align-content: start; gap: 1px; border-right: 2px solid #ffe7a5; border-bottom: 0; font-size: 11px; text-align: center; touch-action: pan-x; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-items .pk-pcx-bagname { overflow-wrap: anywhere; }
  /* Preview: stage beside the facts */
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-cardslot { margin: 6px 0 0; overflow: visible; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-card { display: grid; grid-template-columns: 124px minmax(0, 1fr); }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-card > * { grid-column: 1 / -1; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-card > .pk-pcx-stage { grid-column: 1; min-height: 128px; margin: 0; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-front { width: 80px; height: 80px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-card > .pk-pcx-slate { grid-column: 2; margin: 0; padding: 2px 6px 2px 8px; border: 4px solid var(--edge); border-width: 4px 4px 0 0; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-markrow { margin: 0; border-left: 4px solid var(--edge); }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-fact { font-size: 13px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-fact.is-kind { flex-wrap: wrap; gap: 2px 4px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-heldwin { margin: 0; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-summary { margin: 6px 0 0; }
}
@container pk-modal (max-width: 359px) {
  .game-host[data-game="pokemon"] .pk-pcx-modal .pk-modal-body .pk-pcx { padding: 4px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-items-head { left: 8px; right: 8px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-key { font-size: 12px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-tools > .pk-pcx-key { padding: 0 4px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-mode { font-size: 12px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-tab { padding: 0 6px; font-size: 11px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-count { font-size: 12px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-chip { padding: 0 4px; font-size: 11px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-over .pk-pt-btn { padding: 2px 6px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-pslot { gap: 3px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-pname { font-size: 12px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-pitem { font-size: 11px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-card { grid-template-columns: 104px minmax(0, 1fr); }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-itypes { margin-left: 0; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-title { padding: 0 10px; }
}
/* Low phones: thinner frames, so the box and the whole drawer share the first screen */
@media (max-height: 679px) {
  @container pk-modal (max-width: 599px) {
    .game-host[data-game="pokemon"] .pk-pcx-modal .pk-modal-body .pk-pcx { padding: 4px; }
    .game-host[data-game="pokemon"] .pk-modal .pk-pcx-top { height: 86px; gap: 2px 6px; border-width: 2px; }
    .game-host[data-game="pokemon"] .pk-modal .pk-pcx-items-head { left: 6px; right: 6px; top: 48px; }
    .game-host[data-game="pokemon"] .pk-modal .pk-pcx-navbar { padding: 0; }
    .game-host[data-game="pokemon"] .pk-modal .pk-pcx-title { height: 44px; }
    .game-host[data-game="pokemon"] .pk-modal .pk-pcx-name { height: 44px; margin: -4px 0; line-height: 40px; }
    .game-host[data-game="pokemon"] .pk-modal .pk-pcx-grid { --row: 43px; }
    .game-host[data-game="pokemon"] .pk-modal .pk-pcx-key { height: 40px; margin-top: 2px; }
    .game-host[data-game="pokemon"] .pk-modal .pk-pcx-party { margin-top: 2px; padding: 5px; }
    .game-host[data-game="pokemon"] .pk-modal .pk-pcx-party::before { inset: 2px; }
    .game-host[data-game="pokemon"] .pk-modal .pk-pcx-party::after { inset: 3px; border-width: 2px; }
    .game-host[data-game="pokemon"] .pk-modal .pk-pcx-party-slots { grid-template-rows: repeat(3, 40px); padding-bottom: 5px; }
    .game-host[data-game="pokemon"] .pk-modal .pk-pcx-pslot:nth-child(even) { top: 4px; }
  }
}
/* Tall phones: the seats at 2× too */
@media (min-height: 800px) {
  @container pk-modal (max-width: 599px) {
    .game-host[data-game="pokemon"] .pk-modal .pk-pcx-party-slots { grid-template-rows: repeat(3, 62px); }
    .game-host[data-game="pokemon"] .pk-modal .pk-pcx-picon { width: 72px; height: 56px; }
    .game-host[data-game="pokemon"] .pk-modal .pk-pcx-picon .pk-pcx-icon { bottom: 8px; width: 64px; height: 64px; }
  }
}
/* Phones use the whole height, so the box, the keys and the drawer share the first screen. */
@media (max-width: 720px) {
  .game-host[data-game="pokemon"] .pk-modal.pk-pcx-modal { height: calc(100dvh - 16px); max-height: calc(100dvh - 16px); }
}
`;
