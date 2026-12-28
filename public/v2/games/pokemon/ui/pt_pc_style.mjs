// Styles: 재효의 PC. Injected with the other menu styles by `ensureMenuStyles()`.
// Slate, windows and buttons are those of the party screen, so the same colours show in both themes.
import { assetUrl } from './assets.mjs';
import { RING } from './pt_kit_style.mjs';

const WINDOW = `url("${assetUrl('ui/party/window.png')}")`;
const HALO = RING.replaceAll('#292929', '#fff');

export const PT_PC_CSS = String.raw`
/* Window. Everything below the common title bar stands on the slate of the party screen. */
.game-host[data-game="pokemon"] .pk-modal.pk-pcx-modal {
  --mark: #f05800;
  width: min(1100px, 100%);
  height: min(92dvh, 790px);
  max-height: min(92dvh, 790px);
  font-size: 14px;
}
.game-host[data-game="pokemon"] .pk-pcx-modal [hidden] { display: none !important; }
.game-host[data-game="pokemon"] .pk-pcx-modal button:disabled { opacity: 1; }
.game-host[data-game="pokemon"] .pk-pcx-modal > .pk-modal-body { padding: 0; gap: 0; color: #283038; }
/* No hand anywhere in the PC: the chosen place is told by its frame. */
.game-host[data-game="pokemon"] [data-pk-modal="pc-box"],
.game-host[data-game="pokemon"] [data-pk-modal="pc-box"] * { cursor: default !important; }
.game-host[data-game="pokemon"] [data-pk-modal="pc-box"] input:is([type="text"], [type="search"]) { cursor: text !important; }

/* Left: the chosen Pokémon | right: mode bar, box name, box and party, keys */
.game-host[data-game="pokemon"] .pk-pcx {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  grid-template: "card top top" auto "card nav nav" auto "card box party" minmax(0, 1fr) "card bar bar" auto / minmax(0, 28.5%) minmax(0, 1fr) auto;
  row-gap: 8px;
  padding: 8px;
}
.game-host[data-game="pokemon"] .pk-pcx-cardslot { grid-area: card; margin-right: 8px; }
.game-host[data-game="pokemon"] .pk-pcx-top { grid-area: top; }
.game-host[data-game="pokemon"] .pk-pcx-navbar { grid-area: nav; }
.game-host[data-game="pokemon"] .pk-pcx-box { grid-area: box; }
.game-host[data-game="pokemon"] .pk-pcx-party { grid-area: party; }
.game-host[data-game="pokemon"] .pk-pcx-bar { grid-area: bar; }
.game-host[data-game="pokemon"] .pk-pcx-items { grid-area: 1 / 1 / -1 / 2; align-self: end; height: calc(100% - 272px); min-height: 180px; margin-right: 8px; z-index: 2; }
.game-host[data-game="pokemon"] .pk-pcx-subwrap { grid-area: 1 / 1 / -1 / 2; margin-right: 8px; z-index: 3; }
.game-host[data-game="pokemon"] .pk-pcx-modal :is(.pk-pcx-mode, .pk-pcx-tab, .pk-pcx-key, .pk-pcx-chip, .pk-pcx-found) { flex: none; white-space: nowrap; }
.game-host[data-game="pokemon"] .pk-pcx-modal .pk-ptp-say { --px: 1; min-height: 40px; height: 40px; font-size: 15px; }

/* Mode bar */
.game-host[data-game="pokemon"] .pk-pcx-top { position: relative; min-width: 0; display: flex; align-items: center; gap: 6px; height: 40px; }
.game-host[data-game="pokemon"] .pk-pcx-modes,
.game-host[data-game="pokemon"] .pk-pcx-tabs { display: flex; gap: 6px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-pcx-tabs { margin-left: auto; }
.game-host[data-game="pokemon"] .pk-pcx-count { flex: none; padding: 0 2px 0 6px; color: #fff; font-size: 14px; font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; }

/* Laid over the mode bar: search · multi select · lifted Pokémon */
.game-host[data-game="pokemon"] .pk-pcx-over { position: absolute; inset: 0; z-index: 1; display: flex; align-items: center; gap: 6px; background: #414152; color: #fff; }
.game-host[data-game="pokemon"] .pk-pcx-over .pk-pt-btn { flex: none; }
.game-host[data-game="pokemon"] .pk-pcx-hold > .pk-ptp-say { flex: 1 1 auto; }
.game-host[data-game="pokemon"] .pk-pcx-holdicon { flex: none; width: 40px; height: 40px; image-rendering: pixelated; }
.game-host[data-game="pokemon"] .pk-pcx-searchline { display: flex; flex: 1 1 0; gap: 6px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-pcx-filters { display: flex; flex: none; gap: 6px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-pcx-modal .pk-input {
  min-width: 0;
  min-height: 0;
  height: 40px;
  margin: 0;
  padding: 0 6px;
  border: 2px solid #5a5a6b;
  border-radius: 0;
  background-color: #fff;
  color: #283038;
  font-size: 14px;
}
.game-host[data-game="pokemon"] .pk-pcx-modal .pk-input::placeholder { color: #506070; opacity: 1; }
.game-host[data-game="pokemon"] .pk-pcx-searchline .pk-input { flex: 1 1 0; width: 0; }
.game-host[data-game="pokemon"] .pk-pcx-filters select { flex: 0 1 84px; width: 84px; }
.game-host[data-game="pokemon"] .pk-pcx-modal .pk-pcx-filters .pk-pcx-chip { padding: 4px 8px; }
.game-host[data-game="pokemon"] .pk-pcx-found.is-go::after { content: ""; width: 8px; height: 12px; background: currentColor; clip-path: polygon(0 0, 2px 0, 2px 2px, 4px 2px, 4px 4px, 6px 4px, 6px 5px, 8px 5px, 8px 7px, 6px 7px, 6px 8px, 4px 8px, 4px 10px, 2px 10px, 2px 12px, 0 12px); }
.game-host[data-game="pokemon"] .pk-pcx-multi-n { flex: none; font-size: 14px; white-space: nowrap; }
.game-host[data-game="pokemon"] .pk-pcx-multi > select { flex: 1 1 0; width: 0; }

/* ◀ [ 박스 1 ] ▶ */
.game-host[data-game="pokemon"] .pk-pcx-navbar { display: flex; align-items: center; justify-content: center; gap: 6px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-pcx-modal .pk-pcx-nav { position: relative; flex: none; width: 44px; height: 40px; padding: 0; }
.game-host[data-game="pokemon"] .pk-pcx-arrow { width: 10px; height: 20px; background: currentColor; clip-path: polygon(0 0, 20% 0, 20% 10%, 40% 10%, 40% 20%, 60% 20%, 60% 30%, 80% 30%, 80% 40%, 100% 40%, 100% 60%, 80% 60%, 80% 70%, 60% 70%, 60% 80%, 40% 80%, 40% 90%, 20% 90%, 20% 100%, 0 100%); }
.game-host[data-game="pokemon"] .pk-pcx-nav:first-child .pk-pcx-arrow { scale: -1 1; }
.game-host[data-game="pokemon"] .pk-pcx-title { --px: 1; position: relative; flex: 1 1 auto; min-width: 0; height: 40px; display: flex; align-items: center; gap: 6px; padding: 0 8px; }
.game-host[data-game="pokemon"] .pk-pcx-name {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  height: 40px;
  margin: -6px 0;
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
  font-weight: 700;
  line-height: 40px;
}
.game-host[data-game="pokemon"] .pk-pcx-name small { font-size: 13px; font-weight: 700; }
.game-host[data-game="pokemon"] input.pk-pcx-rename {
  flex: 1 1 0;
  width: 0;
  min-width: 0;
  height: 40px;
  min-height: 0;
  margin: -6px 0; /* the whole height of the title window, as the name it stands for */
  padding: 0 6px;
  border: 2px solid #5a5a6b;
  border-radius: 0;
  background: #fff;
  color: #283038;
  font: inherit;
  font-size: 16px;
  font-weight: 700;
  text-align: center;
}
.game-host[data-game="pokemon"] .pk-pcx-boxn { flex: none; font-size: 14px; font-weight: 700; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-pcx-hit {
  position: absolute;
  top: -4px;
  right: -4px;
  z-index: 1;
  min-width: 18px;
  padding: 0 4px;
  border: 1px solid #5a5a6b;
  background: #f8d030;
  color: #283038;
  font-size: 11px;
  font-weight: 800;
  line-height: 15px;
  text-align: center;
  text-shadow: none;
}

/* Box: the frame of the windows round one sky floor whose checks are the 6 × 5 places */
.game-host[data-game="pokemon"] .pk-pcx-box {
  position: relative;
  min-width: 0;
  min-height: 0;
  padding: 0;
  border: 6px solid #4a627b;
  border-image: ${WINDOW} 6 / 6px stretch;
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
}
.game-host[data-game="pokemon"] .pk-pcx-icon { position: relative; display: block; flex: none; width: 64px; height: 64px; max-width: none; max-height: none; min-height: 0; pointer-events: none; image-rendering: pixelated; }
/* As on the DS the icons are wider than their places; the outer columns keep them inside the box */
.game-host[data-game="pokemon"] .pk-pcx-slot:nth-child(6n + 1) { justify-items: start; }
.game-host[data-game="pokemon"] .pk-pcx-slot:nth-child(6n) { justify-items: end; }
.game-host[data-game="pokemon"] .pk-pcx-slot > .pk-pt-shiny { z-index: 1; position: absolute; left: 4px; top: 4px; }
.game-host[data-game="pokemon"] .pk-pcx-picon > .pk-pt-shiny { position: absolute; z-index: 1; left: -4px; top: -4px; }
.game-host[data-game="pokemon"] .pk-pcx-markart { display: block; aspect-ratio: 1; mask-size: 600% 100%; -webkit-mask-size: 600% 100%; mask-repeat: no-repeat; -webkit-mask-repeat: no-repeat; image-rendering: pixelated; background-color: currentColor; }
.game-host[data-game="pokemon"] .pk-pcx-markdot { position: absolute; right: 5px; top: 5px; display: flex; flex-wrap: wrap; justify-content: flex-end; max-width: 26px; color: #31637b; pointer-events: none; }
.game-host[data-game="pokemon"] .pk-pcx-markdot > i { width: 8px; }
/* A white rim, so the marks show on any icon. The rim is on the row: a filter on the mark itself would be cut off by its mask. */
.game-host[data-game="pokemon"] .pk-pcx-markdot { filter: drop-shadow(1px 0 #fff) drop-shadow(-1px 0 #fff) drop-shadow(0 1px #fff) drop-shadow(0 -1px #fff); }
.game-host[data-game="pokemon"] .pk-pcx-helddot { position: absolute; right: 6px; bottom: 5px; display: grid; place-items: center; pointer-events: none; }
.game-host[data-game="pokemon"] .pk-pcx-slot.is-miss > * { opacity: 0.25; }
.game-host[data-game="pokemon"] .pk-pcx-slot.is-dim .pk-pcx-icon { opacity: 0.5; }
.game-host[data-game="pokemon"] .pk-pcx-slot.is-match { background: #ffefbd; }
.game-host[data-game="pokemon"] :is(.pk-pcx-slot, .pk-pcx-pslot):is(.is-lifted, .is-dragging) .pk-pcx-icon { opacity: 0.3; }
/* The chosen place: a frame, nothing else */
.game-host[data-game="pokemon"] .pk-pcx-slot::after,
.game-host[data-game="pokemon"] .pk-pcx-pslot::after { content: ""; position: absolute; inset: 0; z-index: 2; border: 0 solid var(--mark); pointer-events: none; }
.game-host[data-game="pokemon"] :is(.pk-pcx-slot, .pk-pcx-pslot):focus-visible { outline: 0; }
.game-host[data-game="pokemon"] :is(.pk-pcx-slot, .pk-pcx-pslot):focus-visible::after { border: 3px solid #fff; box-shadow: inset 0 0 0 1px #5a5a6b; }
.game-host[data-game="pokemon"] :is(.pk-pcx-slot, .pk-pcx-pslot):is(.is-selected, .is-picked, .is-lifted)::after { border: 3px solid var(--mark); box-shadow: inset 0 0 0 1px #fff; }
.game-host[data-game="pokemon"] :is(.pk-pcx-slot, .pk-pcx-pslot).is-drop::after { border: 3px solid #18a048; }
.game-host[data-game="pokemon"] :is(.pk-pcx-slot, .pk-pcx-pslot).is-nodrop::after { border: 3px solid #c02838; }
/* 지닌 물건 정리: holders stand out with their item, the others fade. */
.game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="items"] .pk-pcx-slot.is-bare > *,
.game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="items"] .pk-pcx-pslot.is-bare .pk-pcx-icon { opacity: 0.35; }
.game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="items"] .pk-pcx-helddot { right: 4px; bottom: 4px; width: 34px; height: 34px; border: 2px solid #4a627b; background: #fff; }
.game-host[data-game="pokemon"] .pk-pcx-heldart { width: 30px; height: 30px; }
.game-host[data-game="pokemon"] .pk-pcx-lock {
  position: absolute;
  left: 8px;
  right: 8px;
  bottom: 8px;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 4px 8px;
  word-break: keep-all;
}
.game-host[data-game="pokemon"] .pk-pcx-lock > svg { flex: none; }
.game-host[data-game="pokemon"] .pk-pcx-lock > div { display: grid; gap: 1px; font-size: 13px; line-height: 1.4; }
.game-host[data-game="pokemon"] .pk-pcx-lock strong { font-size: 15px; }

/* Drag targets */
.game-host[data-game="pokemon"] .pk-pcx-modal :is(.is-drop, .is-nodrop) { outline: 0; }
.game-host[data-game="pokemon"] .pk-pcx-modal :is(.pk-pcx-title, .pk-pcx-items, .pk-pcx-nav, .pk-pcx-key, .pk-pcx-boxcell).is-drop { outline: 3px solid #48d878; outline-offset: -1px; }
.game-host[data-game="pokemon"] .pk-pcx-modal :is(.pk-pcx-title, .pk-pcx-items, .pk-pcx-nav, .pk-pcx-key, .pk-pcx-boxcell).is-nodrop { outline: 3px solid #e84858; outline-offset: -1px; }
@media (hover: hover) {
  .game-host[data-game="pokemon"] :is(.pk-pcx-slot, .pk-pcx-pslot):not(.is-selected, .is-picked, .is-lifted, .is-drop, .is-nodrop):hover::after { border: 3px solid #fff; }
}
.game-host[data-game="pokemon"] .pk-pcx-dragitem { display: grid; place-items: center; width: 48px; height: 48px; }

/* Rows of the command windows */
.game-host[data-game="pokemon"] .pk-ptp-cmd > .pk-pcx-markart { width: 24px; justify-self: center; background-color: #7a858d; }
.game-host[data-game="pokemon"] .pk-ptp-cmd.is-on > .pk-pcx-markart { background-color: #d54139; }

/* Bottom keys */
.game-host[data-game="pokemon"] .pk-pcx-bar,
.game-host[data-game="pokemon"] .pk-pcx-tools { display: flex; gap: 6px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-pcx-tools { flex: 1 1 auto; }
.game-host[data-game="pokemon"] .pk-pcx-modal .pk-pcx-key { flex: 1 1 auto; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-pcx-modal .pk-pcx-key[data-pk-pc="close"] { flex: 0 0 auto; min-width: 112px; }

/* 지닌 포켓몬, always beside the box: the blue slots of the party in 2 × 3, the right column half a step lower */
.game-host[data-game="pokemon"] .pk-pcx-party { width: 216px; min-height: 0; margin-left: 8px; display: flex; flex-direction: column; gap: 8px; }
.game-host[data-game="pokemon"] .pk-pcx-party-head { flex: none; display: flex; justify-content: space-between; padding: 0 2px; color: #fff; font-size: 14px; font-weight: 700; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-pcx-party-slots { flex: 1 1 auto; min-height: 0; display: grid; grid-template: repeat(3, minmax(0, 1fr)) / repeat(2, minmax(0, 1fr)); gap: 6px; padding-bottom: 16px; }
.game-host[data-game="pokemon"] .pk-pcx-pslot {
  position: relative;
  min-width: 0;
  min-height: 0;
  margin: 0;
  padding: 2px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  border: 2px solid;
  border-color: #a4cdff #3152a4 #3152a4 #a4cdff;
  border-radius: 0;
  background: linear-gradient(#83b4f6 40%, #5a83d6 40%);
  color: #fff;
  font: inherit;
  text-shadow: ${RING};
}
.game-host[data-game="pokemon"] .pk-pcx-pslot.is-empty { border-color: #5a5a6b; background: #39394a; }
.game-host[data-game="pokemon"] .pk-pcx-pslot::after { inset: -2px; }
.game-host[data-game="pokemon"] .pk-pcx-pslot:nth-child(even) { top: 16px; }
.game-host[data-game="pokemon"] .pk-pcx-picon { position: relative; flex: none; width: 72px; height: 56px; }
.game-host[data-game="pokemon"] .pk-pcx-picon .pk-pcx-icon { position: absolute; left: 50%; bottom: 0; translate: -50% 0; }
.game-host[data-game="pokemon"] .pk-pcx-picon .pk-pcx-helddot { right: 0; bottom: 0; }
.game-host[data-game="pokemon"] .pk-pcx-ptext { width: 100%; min-width: 0; display: grid; justify-items: center; }
.game-host[data-game="pokemon"] .pk-pcx-pname,
.game-host[data-game="pokemon"] .pk-pcx-pitem { max-width: 100%; padding: 1px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; font-weight: 700; line-height: 1.25; }
.game-host[data-game="pokemon"] .pk-pcx-pitem { font-size: 12px; }
.game-host[data-game="pokemon"] .pk-pcx-plv { display: flex; align-items: center; gap: 4px; font-size: 13px; font-weight: 700; line-height: 1.3; white-space: nowrap; }
.game-host[data-game="pokemon"] .pk-pcx-plv .pk-pt-gender { text-shadow: ${HALO}; }
.game-host[data-game="pokemon"] .pk-pcx-ptext > .pk-pt-hp { width: 92px; }

/* 박스 목록 */
.game-host[data-game="pokemon"] .pk-pcx-subwrap { min-width: 0; min-height: 0; display: flex; flex-direction: column; gap: 6px; padding: 2px; }
.game-host[data-game="pokemon"] .pk-pcx-boxtag { flex: none; padding: 2px 4px 4px; border-bottom: 2px solid #acbdc5; font-size: 17px; font-weight: 700; line-height: 1.3; text-align: center; overflow-wrap: anywhere; }
.game-host[data-game="pokemon"] .pk-pcx-boxes { flex: 1 1 auto; min-height: 0; display: grid; grid-template: repeat(6, minmax(0, 1fr)) / repeat(3, minmax(0, 1fr)); gap: 4px; }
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
  border: 2px solid #acbdc5;
  border-radius: 0;
  background: #fff;
  color: #283038;
  font: inherit;
  line-height: 1.2;
}
.game-host[data-game="pokemon"] .pk-pcx-boxmap { width: calc(var(--u) * 31); height: calc(var(--u) * 26); border: 1px solid #5a5a6b; box-sizing: content-box; }
.game-host[data-game="pokemon"] .pk-pcx-boxcell-name { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-pcx-boxcell-n { font-size: 12px; font-weight: 600; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-pcx-boxcell.is-full .pk-pcx-boxcell-n { color: #b02838; }
.game-host[data-game="pokemon"] .pk-pcx-boxcell.is-on { border: 3px solid var(--mark); padding: 1px 0; }
.game-host[data-game="pokemon"] .pk-pcx-boxcell.is-dim .pk-pcx-boxmap { opacity: 0.35; }

/* 가방 (지닌 물건 정리) */
.game-host[data-game="pokemon"] .pk-pcx-items { position: relative; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
.game-host[data-game="pokemon"] .pk-pcx-items-head { flex: none; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px; color: #fff; font-size: 17px; }
.game-host[data-game="pokemon"] .pk-pcx-items-head > strong { padding-left: 2px; }
.game-host[data-game="pokemon"] .pk-pcx-items-head > .pk-ptp-say { order: 1; flex: 1 1 100%; }
.game-host[data-game="pokemon"] .pk-pcx-bag { min-height: 0; overflow-y: auto; }
.game-host[data-game="pokemon"] .pk-pcx-items > .pk-pcx-bag { flex: 1 1 auto; border: 6px solid #4a627b; border-image: ${WINDOW} 6 / 6px stretch; background: #fff; }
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
  border-radius: 0;
  background: none;
  color: #283038;
  font: inherit;
  font-size: 15px;
  font-weight: 700;
  line-height: 1.25;
  text-align: left;
  word-break: keep-all;
}
.game-host[data-game="pokemon"] .pk-pcx-modal button.pk-pcx-bagrow { touch-action: pan-y; }
.game-host[data-game="pokemon"] .pk-pcx-bagrow.is-on { box-shadow: inset 0 0 0 3px var(--mark); }
.game-host[data-game="pokemon"] .pk-pcx-bagrow.is-dragging { opacity: 0.4; }
.game-host[data-game="pokemon"] .pk-pcx-bagrow:focus-visible { outline-offset: -3px; outline-color: #5a83d6; }
@media (hover: hover) { .game-host[data-game="pokemon"] .pk-pcx-bagrow:not(.is-on):hover { background: #e4f4f8; } }
.game-host[data-game="pokemon"] .pk-pcx-bagn { font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-pcx-bagempty { padding: 14px 10px; color: #485058; text-align: center; word-break: keep-all; }

/* Preview: name in the blue of a party slot, stage, facts, markings, held item */
.game-host[data-game="pokemon"] .pk-pcx-cardslot { min-width: 0; min-height: 0; overflow: hidden auto; }
.game-host[data-game="pokemon"] .pk-pcx-card { min-width: 0; min-height: 100%; display: flex; flex-direction: column; gap: 6px; }
.game-host[data-game="pokemon"] .pk-pcx-plate { flex: none; display: grid; align-content: space-evenly; min-width: 0; height: 72px; padding: 0 10px; border: 2px solid; border-color: #a4cdff #3152a4 #3152a4 #a4cdff; background: linear-gradient(#83b4f6 54%, #5a83d6 54%); color: #fff; text-shadow: ${RING}; }
.game-host[data-game="pokemon"] .pk-pcx-nameline { display: flex; align-items: center; gap: 6px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-pcx-monname { min-width: 0; padding: 1px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 19px; line-height: 1.3; }
.game-host[data-game="pokemon"] .pk-pcx-nameline .pk-pt-gender { margin-left: auto; font-size: 18px; line-height: 1; text-shadow: ${HALO}; }
.game-host[data-game="pokemon"] .pk-pcx-nameline .pk-pt-status { height: 20px; font-size: 12px; text-shadow: 1px 1px 0 rgba(0, 0, 0, 0.55); }
.game-host[data-game="pokemon"] .pk-pcx-lvline { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.game-host[data-game="pokemon"] .pk-pcx-ilv { flex: none; font-size: 17px; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-pcx-iwhere { min-width: 0; padding: 1px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-pcx-stage {
  position: relative;
  flex: 1 1 0;
  min-height: 160px;
  max-height: 330px;
  margin: 0;
  display: grid;
  place-items: center;
  border: 6px solid #4a627b;
  border-image: ${WINDOW} 6 / 6px stretch;
  background: linear-gradient(#83b4f6 50%, #a4cdff 50%);
  overflow: hidden;
}
.game-host[data-game="pokemon"] .pk-pcx-front { position: relative; z-index: 1; width: 160px; height: 160px; object-fit: contain; }
.game-host[data-game="pokemon"] .pk-pcx-slate { flex: none; min-width: 0; background: #fff; border: 2px solid #3152a4; }
.game-host[data-game="pokemon"] .pk-pcx-fact { display: grid; grid-template-columns: 64px minmax(0, 1fr); align-items: stretch; min-width: 0; min-height: 30px; font-size: 14px; line-height: 1.3; word-break: keep-all; }
.game-host[data-game="pokemon"] .pk-pcx-fact + .pk-pcx-fact { border-top: 1px solid #c5d5e6; }
.game-host[data-game="pokemon"] .pk-pcx-fact > span:first-child { display: flex; align-items: center; padding-left: 8px; background: #456abc; color: #fff; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-pcx-fact > strong { display: flex; align-items: center; min-width: 0; padding: 2px 8px; background: #fff; color: #283038; }
.game-host[data-game="pokemon"] .pk-pcx-itypes { display: flex; flex-wrap: wrap; gap: 4px; }
.game-host[data-game="pokemon"] .pk-pcx-marks { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 4px; }
.game-host[data-game="pokemon"] .pk-pcx-markrow { flex: none; min-width: 0; }
.game-host[data-game="pokemon"] .pk-pcx-mark { display: grid; place-items: center; height: 40px; min-width: 0; min-height: 0; margin: 0; padding: 0; border: 2px solid #5a5a6b; border-radius: 0; background: #d6e6ef; color: #566571; }
.game-host[data-game="pokemon"] .pk-pcx-mark .pk-pcx-markart { width: 24px; }
.game-host[data-game="pokemon"] .pk-pcx-mark.is-on { background: #fff; color: #d54139; }
.game-host[data-game="pokemon"] .pk-pcx-eggline { margin: 0; padding: 12px 10px; background: #fff; font-size: 14px; font-weight: 600; line-height: 1.5; word-break: keep-all; }
.game-host[data-game="pokemon"] .pk-pcx-heldwin { --px: 1; flex: none; display: flex; align-items: center; gap: 8px; min-width: 0; height: 52px; padding: 0 0 0 6px; }
.game-host[data-game="pokemon"] .pk-pcx-heldwin > strong { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 15px; }
.game-host[data-game="pokemon"] .pk-pcx-take { flex: none; }
.game-host[data-game="pokemon"] .pk-pcx-summary { flex: none; }
.game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="items"] .pk-pcx-card > :is(.pk-pcx-slate, .pk-pcx-markrow, .pk-pcx-heldwin, .pk-pcx-summary) { display: none; }
.game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="items"] .pk-pcx-stage { flex: 0 0 178px; }

/* 놓아주기 */
.game-host[data-game="pokemon"] .pk-pcx-confirm { position: absolute; inset: 0; z-index: 14; display: grid; place-items: center; padding: 16px; background: rgba(8, 24, 32, 0.6); }
.game-host[data-game="pokemon"] .pk-pcx-confirm-card { width: min(340px, 100%); display: grid; justify-items: center; gap: 8px; padding: 6px 8px 4px; font-size: 14px; text-align: center; word-break: keep-all; }
.game-host[data-game="pokemon"] .pk-pcx-confirm-card > strong { font-size: 17px; }
.game-host[data-game="pokemon"] .pk-pcx-confirm-mons { display: flex; justify-content: center; }
.game-host[data-game="pokemon"] .pk-pcx-confirm-mon { width: 64px; height: 64px; margin: 0 -7px; image-rendering: pixelated; }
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
/* On phones the message lies over the title bar: a tap goes through to what is under it. */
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
    .game-host[data-game="pokemon"] .pk-pcx-modal:not([data-pk-pc-tool-mode="items"]) .pk-pcx-front { width: 240px; height: 240px; }
  }
}
/* Low windows keep the box; the party gives up its gauges, the stage its height. */
@media (max-height: 739px) {
  .game-host[data-game="pokemon"] .pk-pcx-ptext > .pk-pt-hp { display: none; }
  .game-host[data-game="pokemon"] .pk-pcx-stage { min-height: 116px; }
}
@media (max-height: 679px) {
  .game-host[data-game="pokemon"] .pk-pcx-picon { width: 36px; height: 30px; }
  .game-host[data-game="pokemon"] .pk-pcx-picon .pk-pcx-icon { width: 32px; height: 32px; }
}
@container pk-modal (max-width: 979px) {
  .game-host[data-game="pokemon"] .pk-pcx-modal .pk-pcx-top :is(.pk-pt-btn, .pk-input) { padding-inline: 8px; font-size: 13px; }
  /* No room beside the box: three columns right under it */
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx { grid-template: "card top" auto "card nav" auto "card box" minmax(0, 1fr) "card party" auto "card bar" auto / minmax(0, 31%) minmax(0, 1fr); }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-party { width: auto; margin: 0; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-party-head { display: none; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-party-slots { grid-template: repeat(2, 58px) / repeat(3, minmax(0, 1fr)); gap: 4px; padding: 0; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-pslot { flex-direction: row; justify-content: flex-start; gap: 4px; padding: 0 4px 0 2px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-pslot:nth-child(even) { top: 0; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-picon { width: 36px; height: 34px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-picon .pk-pcx-icon { width: 32px; height: 32px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-picon .pk-pcx-helddot { right: -4px; bottom: -4px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-ptext { flex: 1 1 0; width: 0; justify-items: start; text-align: left; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-ptext > .pk-pt-hp { width: 100%; }
  /* A long name reaches over the icon instead of being cut. */
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-ptext > .is-long { z-index: 1; justify-self: end; max-width: calc(100% + 34px); }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-filters select { flex-basis: 72px; width: 72px; }
}
/* Middle width */
@container pk-modal (max-width: 779px) {
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx { grid-template-columns: 226px minmax(0, 1fr); }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-top { height: 86px; flex-wrap: wrap; align-content: space-between; gap: 6px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-modes { flex: 1 1 100%; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-mode { flex: 1 1 0; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-tabs { margin-left: 0; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-count { margin-left: auto; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-over { flex-wrap: wrap; align-content: space-between; gap: 6px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-searchline,
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-filters { flex: 1 1 100%; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-filters select { flex: 1 1 0; width: 0; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-hold { flex-wrap: nowrap; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-hold > .pk-ptp-say { height: 64px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-multi-n { flex: 1 1 auto; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-multi > select { order: 1; flex: 1 1 60%; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-multi > [data-pk-pc="multi-move"] { order: 2; }
}
@container pk-modal (min-width: 600px) and (max-width: 779px) {
  .game-host[data-game="pokemon"] .pk-pcx-cardslot .pk-pcx-marks { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
/* Narrow: box and party first, the preview comes last */
@container pk-modal (max-width: 599px) {
  .game-host[data-game="pokemon"] .pk-pcx-modal .pk-modal-body .pk-pcx {
    flex: none;
    grid-template: "top" auto "nav" auto "box" auto "items" auto "party" auto "bar" auto "sub" auto "card" auto / minmax(0, 1fr);
    gap: 4px;
    padding: 6px;
  }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-top :is(.pk-pt-btn, .pk-input) { font-size: 14px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-grid { --row: clamp(44px, calc((100dvh - 470px) / 5), 64px); height: auto; grid-template-rows: repeat(5, var(--row)); }
  /* The study pane is that much lower than the browser window. */
  .study-game-pane .game-host[data-game="pokemon"] .pk-modal .pk-pcx-grid { --row: clamp(43px, calc((100dvh - 565px) / 5), 64px); }
  /* The strip of the bag stands under the box: the rows give way, so the keys below stay whole. */
  .game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="items"] .pk-pcx-grid { --row: clamp(41px, calc((100dvh - 485px) / 5), 64px); }
  .study-game-pane .game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="items"] .pk-pcx-grid { --row: clamp(42px, calc((100dvh - 580px) / 5), 64px); }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-bar,
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-tools { gap: 4px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-key { padding-inline: 6px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-key[data-pk-pc="close"] { min-width: 56px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-subwrap { grid-area: sub; margin: 0; --px: 1; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-boxes { grid-template: none / repeat(6, minmax(0, 1fr)); gap: 3px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-boxcell { --u: 1px; }
  .game-host[data-game="pokemon"] .pk-pcx-modal:not([data-pk-pc-tool-mode="items"]) :is(.pk-pcx-slot, .pk-pcx-pslot) .pk-pcx-helddot { right: 2px; bottom: 2px; }
  .game-host[data-game="pokemon"] .pk-pcx-modal:not([data-pk-pc-tool-mode="items"]) .pk-pcx-helddot .pk-pt-hold,
  .game-host[data-game="pokemon"] .pk-pcx-modal:not([data-pk-pc-tool-mode="items"]) .pk-pcx-helddot img { width: 18px; height: 18px; }
  .game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="items"] .pk-pcx-helddot .pk-pcx-heldart { width: 24px; height: 24px; }
  /* The bag becomes one strip that scrolls sideways, so a drag towards a Pokémon starts at once. */
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-items { grid-area: items; position: static; align-self: auto; height: auto; min-height: 0; margin: 0; gap: 0; }
  /* Its message takes the second line of the mode bar, so the box stays where it is and the party still fits. */
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-items-head { position: absolute; z-index: 2; left: 6px; right: 6px; top: 52px; height: 40px; flex-wrap: nowrap; background: #414152; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-items-head > strong { display: none; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-items-head > .pk-ptp-say { order: 0; flex: 1 1 0; }
  .game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="items"] .pk-modal-body .pk-pcx-cardslot { display: none; }
  .game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="items"] .pk-pcx-slot .pk-pcx-helddot { right: 2px; bottom: 2px; width: 24px; height: 24px; border: 0; background: none; }
  .game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="items"] .pk-pcx-pslot .pk-pcx-helddot { right: -6px; bottom: -2px; width: 24px; height: 24px; border: 0; background: none; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-items > .pk-pcx-bag { display: flex; overflow: auto hidden; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-items > .pk-pcx-bag > .pk-pcx-bagrow { flex: none; width: 78px; min-height: 58px; padding: 0 3px; grid-template-columns: 1fr; justify-items: center; align-content: start; gap: 0; border-right: 2px solid #dee6ea; font-size: 11px; line-height: 1.2; text-align: center; touch-action: pan-x; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-items .pk-pcx-bagname { overflow-wrap: anywhere; }
  /* Preview: stage beside the facts */
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-cardslot { margin: 2px 0 0; overflow: visible; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-card { display: grid; grid-template-columns: 124px minmax(0, 1fr); }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-card > * { grid-column: 1 / -1; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-card > .pk-pcx-stage { grid-column: 1; min-height: 124px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-front { width: 96px; height: 96px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-card > .pk-pcx-slate { grid-column: 2; display: grid; }
}
@container pk-modal (max-width: 359px) {
  .game-host[data-game="pokemon"] .pk-pcx-modal .pk-modal-body .pk-pcx { padding: 4px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-items-head { left: 4px; right: 4px; top: 50px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-top :is(.pk-pt-btn, .pk-input),
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-key { padding-inline: 4px; font-size: 13px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-filters { gap: 4px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-filters :is(.pk-pt-btn, .pk-input) { padding-inline: 2px; font-size: 12px; }
  .game-host[data-game="pokemon"] .pk-pcx-modal .pk-ptp-say { font-size: 14px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-items-head .pk-ptp-say { border-right-width: 12px; border-left-width: 12px; font-size: 13px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-count { font-size: 13px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-party-slots { gap: 2px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-pslot { gap: 2px; padding: 0 2px 0 0; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-pname { font-size: 12px; letter-spacing: -0.5px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-plv { gap: 2px; font-size: 12px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-boxcell-name { font-size: 11px; letter-spacing: -0.5px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-pitem { font-size: 11px; letter-spacing: -0.5px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-card { grid-template-columns: 108px minmax(0, 1fr); }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-fact { grid-template-columns: 48px minmax(0, 1fr); font-size: 13px; }
}
/* Low phones: tighter rows, so the box and the party share the first screen */
@media (max-height: 679px) {
  @container pk-modal (max-width: 599px) {
    .game-host[data-game="pokemon"] .pk-pcx-modal .pk-modal-body .pk-pcx { gap: 2px; padding: 4px; }
    .game-host[data-game="pokemon"] .pk-modal .pk-pcx-top { height: 82px; }
    .game-host[data-game="pokemon"] .pk-modal .pk-pcx-items-head { left: 4px; right: 4px; top: 46px; }
    .game-host[data-game="pokemon"] .pk-modal .pk-pcx-over { gap: 2px 6px; }
    .game-host[data-game="pokemon"] .pk-modal .pk-pcx-top { gap: 2px 6px; }
    .game-host[data-game="pokemon"] .pk-modal .pk-pcx-grid { --row: 43px; }
    .game-host[data-game="pokemon"] .pk-modal .pk-pcx-party-slots { grid-template-rows: repeat(2, 42px); }
    .game-host[data-game="pokemon"] .pk-modal .pk-pcx-ptext > .pk-pt-hp { display: none; }
  }
}
/* Phones use the whole height, so the box, the party and the keys share the first screen. */
@media (max-width: 720px) {
  .game-host[data-game="pokemon"] .pk-modal.pk-pcx-modal { height: calc(100dvh - 16px); max-height: calc(100dvh - 16px); }
}
/* A phone on its side: the window slides, so the box keeps its places. */
@media (max-height: 480px) {
  .game-host[data-game="pokemon"] .pk-modal.pk-pcx-modal { height: calc(100dvh - 12px); max-height: calc(100dvh - 12px); }
  @container pk-modal (min-width: 600px) {
    .game-host[data-game="pokemon"] .pk-modal .pk-pcx { flex: none; grid-template-rows: auto auto auto auto auto; }
    .game-host[data-game="pokemon"] .pk-modal .pk-pcx-grid { height: auto; grid-template-rows: repeat(5, 44px); }
    .game-host[data-game="pokemon"] .pk-modal .pk-pcx-party-slots { grid-template-rows: repeat(2, 48px); }
    .game-host[data-game="pokemon"] .pk-modal .pk-pcx-stage { flex: none; height: 116px; }
  }
}
`;
