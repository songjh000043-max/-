// Styles: 재효의 PC. Injected with the other menu styles by `ensureMenuStyles()`.
export const PT_PC_CSS = String.raw`
/* Window: the head and the mode row share the mode's colour. */
.game-host[data-game="pokemon"] .pk-modal.pk-pcx-modal {
  --pc-a: #d85040;
  --pc-b: #b83c30;
  --pc-line: #182c38;
  width: min(1160px, 100%);
  height: min(92dvh, 780px);
  max-height: min(92dvh, 780px);
  font-size: 13px;
}
.game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="items"] { --pc-a: #d89828; --pc-b: #b87c18; }
.game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="multi"] { --pc-a: #2898d8; --pc-b: #187cb8; }
.game-host[data-game="pokemon"] .pk-pcx-modal [hidden] { display: none !important; }
.game-host[data-game="pokemon"] .pk-pcx-modal > .pk-modal-head {
  padding: 6px 8px 4px 10px;
  border-bottom: 0;
  background: var(--pc-a);
}
.game-host[data-game="pokemon"] .pk-pcx-modal > .pk-modal-head .pk-modal-title {
  padding: 3px 14px;
  border: 2px solid var(--pc-line);
  border-radius: 6px;
  background: linear-gradient(#f8f8f0 50%, #e4ecec 50%);
  color: #283038;
  font-size: 15px;
  line-height: 1.4;
  text-shadow: none;
}
.game-host[data-game="pokemon"] .pk-pcx-count {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: 6px;
  background: #203440;
  color: #f0f8f8;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.game-host[data-game="pokemon"] .pk-pcx-modal > .pk-modal-body {
  padding: 0;
  gap: 0;
  background: repeating-linear-gradient(#8cb8c8 0 2px, #98c4d2 2px 4px);
}

/* Mode row: 포켓몬 이동 · 도구 정리 · 다중 선택 | 신오 PC · 전국 PC | 정렬 · 필터 */
.game-host[data-game="pokemon"] .pk-pcx-top {
  position: relative;
  z-index: 3;
  flex: none;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 4px 8px 10px;
  border-bottom: 2px solid var(--pc-line);
  background: var(--pc-a);
  box-shadow: inset 0 -4px 0 var(--pc-b);
}
.game-host[data-game="pokemon"] .pk-pcx-modes { display: flex; gap: 4px; min-width: 0; margin-right: auto; }
.game-host[data-game="pokemon"] .pk-pcx-tabs { display: flex; min-width: 0; }
.game-host[data-game="pokemon"] .pk-pcx-pills { display: flex; gap: 4px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-pcx-pillwrap { position: relative; display: flex; }
.game-host[data-game="pokemon"] .pk-pcx-mode,
.game-host[data-game="pokemon"] .pk-pcx-tab,
.game-host[data-game="pokemon"] .pk-pcx-pill,
.game-host[data-game="pokemon"] .pk-pcx-sortmenu button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-width: 0;
  min-height: 36px;
  margin: 0;
  padding: 4px 12px;
  border: 2px solid var(--pc-line);
  border-radius: 6px;
  background: linear-gradient(#f8f8f8 50%, #d4dee4 50%);
  color: #283038;
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  line-height: 1.2;
  white-space: nowrap;
  cursor: pointer;
  touch-action: manipulation;
}
.game-host[data-game="pokemon"] .pk-pcx-mode { position: relative; padding-left: 22px; }
.game-host[data-game="pokemon"] .pk-pcx-mode::before { content: ""; position: absolute; left: 7px; top: 50%; width: 9px; height: 9px; margin-top: -5px; border: 1px solid var(--pc-line); background: #d85040; }
.game-host[data-game="pokemon"] .pk-pcx-mode[data-pk-pc="items"]::before { background: #d89828; }
.game-host[data-game="pokemon"] .pk-pcx-mode[data-pk-pc="multi"]::before { background: #2898d8; }
.game-host[data-game="pokemon"] .pk-pcx-mode.is-on,
.game-host[data-game="pokemon"] .pk-pcx-tab.is-active,
.game-host[data-game="pokemon"] .pk-pcx-pill.is-open { background: #203440; color: #fff; box-shadow: inset 0 0 0 1px #88a8b8; }
.game-host[data-game="pokemon"] .pk-pcx-modal button:disabled { opacity: 1; }
.game-host[data-game="pokemon"] .pk-pcx-mode:disabled { background: #a8b4bc; color: #384850; cursor: default; }
.game-host[data-game="pokemon"] .pk-pcx-tab:first-child { border-radius: 6px 0 0 6px; }
.game-host[data-game="pokemon"] .pk-pcx-tab:last-child { margin-left: -2px; border-radius: 0 6px 6px 0; }
.game-host[data-game="pokemon"] .pk-pcx-pill b { min-width: 18px; padding: 1px 4px; border-radius: 3px; background: #f8d030; color: #283038; font-size: 11px; }
.game-host[data-game="pokemon"] .pk-pcx-sortmenu {
  position: absolute;
  right: 0;
  top: calc(100% + 4px);
  z-index: 5;
  width: 172px;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  padding: 6px;
  border: 2px solid var(--pc-line);
  border-radius: 6px;
  background: #f8f8f8;
  box-shadow: inset 0 0 0 2px #7890a0, 0 4px 0 rgba(8, 20, 28, 0.35);
}
.game-host[data-game="pokemon"] .pk-pcx-sortmenu button { padding: 4px; }
.game-host[data-game="pokemon"] .pk-pcx-sortmenu button.is-on { background: #203440; color: #fff; }
.game-host[data-game="pokemon"] .pk-pcx-lock {
  flex: none;
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 8px 8px 0;
  padding: 8px 12px;
  border: 2px solid var(--pc-line);
  border-radius: 6px;
  background: #f8f8f8;
  box-shadow: inset 0 0 0 2px #f8f8f8, inset 0 0 0 3px #7890a0;
  color: #283038;
  word-break: keep-all;
}
.game-host[data-game="pokemon"] .pk-pcx-lock > svg { flex: none; }
.game-host[data-game="pokemon"] .pk-pcx-lock > div { display: grid; gap: 1px; font-size: 12px; line-height: 1.4; }
.game-host[data-game="pokemon"] .pk-pcx-lock strong { font-size: 13px; }

/* Preview | box | party */
.game-host[data-game="pokemon"] .pk-pcx {
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  grid-template: "card main party" minmax(0, 1fr) / 272px minmax(0, 1fr) 204px;
  gap: 8px;
  padding: 8px;
}
.game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="items"] .pk-pcx { grid-template: "card main party" auto "items main party" minmax(0, 1fr) / 272px minmax(0, 1fr) 204px; }
.game-host[data-game="pokemon"] .pk-pcx-cardslot { grid-area: card; }
.game-host[data-game="pokemon"] .pk-pcx-main { grid-area: main; }
.game-host[data-game="pokemon"] .pk-pcx-party { grid-area: party; }
.game-host[data-game="pokemon"] .pk-pcx-items { grid-area: items; }

/* Box column */
.game-host[data-game="pokemon"] .pk-pcx-main { min-width: 0; min-height: 0; display: flex; flex-direction: column; gap: 6px; }
.game-host[data-game="pokemon"] .pk-pcx-search,
.game-host[data-game="pokemon"] .pk-pcx-multi {
  flex: none;
  padding: 7px;
  border: 2px solid #487084;
  border-radius: 6px;
  background: #e8f4f8;
}
.game-host[data-game="pokemon"] .pk-pcx-search { display: grid; gap: 6px; }
.game-host[data-game="pokemon"] .pk-pcx-searchline,
.game-host[data-game="pokemon"] .pk-pcx-filters { display: flex; flex-wrap: wrap; gap: 6px; }
.game-host[data-game="pokemon"] .pk-pcx-modal .pk-input {
  min-width: 0;
  min-height: 36px;
  margin: 0;
  padding: 4px 8px;
  border: 2px solid #487084;
  border-radius: 6px;
  background-color: #fff;
  color: #283038;
  font-size: 13px;
}
.game-host[data-game="pokemon"] .pk-pcx-modal .pk-input::placeholder { color: #506070; opacity: 1; }
.game-host[data-game="pokemon"] .pk-pcx-searchline .pk-input { flex: 1 1 160px; }
.game-host[data-game="pokemon"] .pk-pcx-filters select { flex: 1 1 100px; width: auto; }
.game-host[data-game="pokemon"] .pk-pcx-chip,
.game-host[data-game="pokemon"] .pk-pcx-found {
  flex: none;
  min-height: 36px;
  margin: 0;
  padding: 4px 10px;
  border: 2px solid #487084;
  border-radius: 6px;
  background: #fff;
  color: #283038;
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
}
.game-host[data-game="pokemon"] .pk-pcx-found,
.game-host[data-game="pokemon"] .pk-pcx-chip[aria-pressed="true"] { background: #203440; color: #fff; }
.game-host[data-game="pokemon"] .pk-pcx-found:disabled { background: #a8b4bc; color: #384850; cursor: default; }

/* ◀ [ 박스 1  24/30 ] ▶ 박스 일람 */
.game-host[data-game="pokemon"] .pk-pcx-navbar { flex: none; display: flex; align-items: center; gap: 5px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-pcx-nav {
  position: relative;
  flex: none;
  width: 42px;
  height: 40px;
  min-height: 0;
  margin: 0;
  padding: 0;
  border: 2px solid var(--pc-line);
  border-radius: 8px;
  background: linear-gradient(#70a8c0 50%, #487c94 50%);
  box-shadow: inset 0 0 0 1px #a8d4e4;
  color: #fff;
  font: inherit;
  font-size: 15px;
  text-shadow: 1px 1px 0 #182c38;
  cursor: pointer;
}
.game-host[data-game="pokemon"] .pk-pcx-title {
  position: relative;
  flex: 1 1 auto;
  min-width: 0;
  height: 40px;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 12px;
  border: 2px solid var(--pc-line);
  border-radius: 12px;
  background: linear-gradient(#f8fcf8 50%, #e4f0ec 50%);
  box-shadow: inset 0 0 0 2px #fff, inset 0 0 0 3px #98b8c4;
}
.game-host[data-game="pokemon"] .pk-pcx-name {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  height: 36px;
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
  font-size: 15px;
  font-weight: 800;
  line-height: 36px;
}
.game-host[data-game="pokemon"] .pk-pcx-name small { font-size: 12px; font-weight: 700; color: #405868; }
.game-host[data-game="pokemon"] button.pk-pcx-name { cursor: text; }
.game-host[data-game="pokemon"] input.pk-pcx-rename {
  flex: 1 1 0;
  width: 0;
  min-width: 0;
  height: 28px;
  min-height: 0;
  margin: 0;
  padding: 0 6px;
  border: 2px solid #487084;
  border-radius: 4px;
  background: #fff;
  color: #283038;
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  text-align: center;
}
.game-host[data-game="pokemon"] .pk-pcx-boxn { flex: none; font-size: 12px; font-weight: 700; color: #405868; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-pcx-tool { flex: none; min-height: 40px; }
.game-host[data-game="pokemon"] .pk-pcx-tool.is-on { background: #203440; color: #fff; }
.game-host[data-game="pokemon"] .pk-pcx-hit {
  position: absolute;
  top: -5px;
  right: -4px;
  min-width: 18px;
  padding: 0 4px;
  border: 1px solid var(--pc-line);
  border-radius: 3px;
  background: #f8d030;
  color: #283038;
  font-size: 11px;
  font-weight: 800;
  line-height: 15px;
  text-align: center;
  text-shadow: none;
}

/* 박스 일람 */
.game-host[data-game="pokemon"] .pk-pcx-boxes {
  display: grid;
  grid-template-columns: repeat(9, minmax(0, 1fr));
  gap: 5px;
  padding: 6px;
  border: 2px solid #487084;
  border-radius: 6px;
  background: #b0d0dc;
}
.game-host[data-game="pokemon"] .pk-pcx-boxcell {
  position: relative;
  min-width: 0;
  min-height: 0;
  margin: 0;
  padding: 3px 1px;
  display: grid;
  justify-items: center;
  gap: 2px;
  border: 2px solid #587888;
  border-radius: 5px;
  background: #f0f8f8;
  color: #283038;
  font: inherit;
  line-height: 1.2;
  cursor: pointer;
}
.game-host[data-game="pokemon"] .pk-pcx-boxmap { width: 31px; height: 26px; border-radius: 2px; }
.game-host[data-game="pokemon"] .pk-pcx-boxcell-name { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-pcx-boxcell-n { font-size: 11px; font-weight: 600; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-pcx-boxcell.is-full .pk-pcx-boxcell-n { color: #b02838; }
.game-host[data-game="pokemon"] .pk-pcx-boxcell.is-on { border-color: var(--pc-line); background: #f8e8a0; }
.game-host[data-game="pokemon"] .pk-pcx-boxcell.is-dim .pk-pcx-boxmap { opacity: 0.35; }

/* Tray: 6 × 5 */
.game-host[data-game="pokemon"] .pk-pcx-box {
  flex: 1 1 auto;
  min-height: 0;
  padding: 6px;
  border: 3px solid #487084;
  border-radius: 8px;
  background: #cce4ee;
  box-shadow: inset 0 0 0 2px #f0fafc, inset 0 0 0 3px #88b0c0;
}
.game-host[data-game="pokemon"] .pk-pcx-grid {
  height: 100%;
  display: grid;
  grid-template: repeat(5, minmax(0, 1fr)) / repeat(6, minmax(0, 1fr));
  gap: 3px;
}
.game-host[data-game="pokemon"] .pk-pcx-slot {
  position: relative;
  min-width: 0;
  min-height: 0;
  margin: 0;
  padding: 0;
  display: grid;
  place-items: center;
  border: 0;
  border-radius: 3px;
  background: #d8ecf4;
  box-shadow: inset 1px 1px 0 #e8f6fa, inset -1px -1px 0 #b4d4e0;
  color: #283038;
  font: inherit;
  cursor: default;
}
.game-host[data-game="pokemon"] .pk-pcx-slot.is-filled,
.game-host[data-game="pokemon"] .pk-pcx-pslot.is-filled { cursor: pointer; }
.game-host[data-game="pokemon"] .pk-pcx-icon { display: block; width: 90%; height: 90%; max-width: 80px; max-height: 80px; min-height: 0; object-fit: contain; pointer-events: none; }
.game-host[data-game="pokemon"] .pk-pcx-slot > .pk-pt-shiny { position: absolute; left: 2px; top: 2px; }
.game-host[data-game="pokemon"] .pk-pcx-picon > .pk-pt-shiny { position: absolute; left: -2px; top: -2px; }
.game-host[data-game="pokemon"] .pk-pcx-lv { position: absolute; left: 4px; bottom: 2px; font-size: 11px; font-weight: 700; line-height: 1.1; color: #38505c; font-variant-numeric: tabular-nums; text-shadow: 1px 0 0 #d8ecf4, -1px 0 0 #d8ecf4, 0 1px 0 #d8ecf4, 0 -1px 0 #d8ecf4; }
.game-host[data-game="pokemon"] .pk-pcx-markart { display: block; aspect-ratio: 1; mask-size: 600% 100%; -webkit-mask-size: 600% 100%; mask-repeat: no-repeat; -webkit-mask-repeat: no-repeat; image-rendering: pixelated; background-color: currentColor; }
.game-host[data-game="pokemon"] .pk-pcx-markdot { position: absolute; right: 2px; top: 3px; display: flex; flex-wrap: wrap; justify-content: flex-end; max-width: 26px; color: #2868a8; pointer-events: none; }
.game-host[data-game="pokemon"] .pk-pcx-markdot > i { width: 8px; }
.game-host[data-game="pokemon"] .pk-pcx-helddot { position: absolute; right: 4px; bottom: 4px; width: 11px; height: 11px; border: 1px solid #283840; background: linear-gradient(135deg, #f8f0a0 35%, #f8c828 35%); pointer-events: none; }
.game-host[data-game="pokemon"] .pk-pcx-slot.is-miss > * { opacity: 0.25; }
.game-host[data-game="pokemon"] .pk-pcx-slot.is-dim .pk-pcx-icon { opacity: 0.5; }
.game-host[data-game="pokemon"] .pk-pcx-slot.is-match { background: #f8f0b0; }
.game-host[data-game="pokemon"] .pk-pcx-slot.is-selected { background: #f8fcff; }
.game-host[data-game="pokemon"] .pk-pcx-slot.is-picked { background: #a8dcf8; }
.game-host[data-game="pokemon"] .pk-pcx-slot.is-dragging > *,
.game-host[data-game="pokemon"] .pk-pcx-pslot.is-dragging > * { opacity: 0.3; }
/* 도구 정리: holders stand out with their item, the others fade. */
.game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="items"] .pk-pcx-slot.is-bare > * { opacity: 0.35; }
.game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="items"] .pk-pcx-slot.is-filled:not(.is-bare) { background: #f8f4d8; }
.game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="items"] .is-picked:not(.is-bare) { background: #f8d878; }
.game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="items"] .pk-pcx-helddot { right: 1px; bottom: 1px; width: 28px; height: 28px; display: grid; place-items: center; border: 1px solid #a07820; border-radius: 4px; background: #fff; }
.game-host[data-game="pokemon"] .pk-pcx-heldart { width: 86%; height: 86%; object-fit: contain; }
.game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="items"] .pk-pcx-picon .pk-pcx-helddot { right: -3px; bottom: -3px; width: 24px; height: 24px; }

/* Corner cursor ┌ ┐ └ ┘ on the chosen, hovered or targeted place */
.game-host[data-game="pokemon"] .pk-pcx-modal .is-drop,
.game-host[data-game="pokemon"] .pk-pcx-modal .is-nodrop { outline: 0; }
.game-host[data-game="pokemon"] .pk-pcx-slot.is-selected::after,
.game-host[data-game="pokemon"] .pk-pcx-slot.is-picked::after,
.game-host[data-game="pokemon"] .pk-pcx-slot:focus-visible::after,
.game-host[data-game="pokemon"] .pk-pcx-pslot.is-selected::after,
.game-host[data-game="pokemon"] .pk-pcx-pslot.is-picked::after,
.game-host[data-game="pokemon"] .pk-pcx-modal [data-pk-drop-area].is-drop::after,
.game-host[data-game="pokemon"] .pk-pcx-modal [data-pk-drop-area].is-nodrop::after {
  content: "";
  position: absolute;
  inset: -2px;
  z-index: 1;
  pointer-events: none;
  --c: var(--pc-a);
  background:
    linear-gradient(var(--c) 0 0) 0 0 / 12px 3px, linear-gradient(var(--c) 0 0) 0 0 / 3px 12px,
    linear-gradient(var(--c) 0 0) 100% 0 / 12px 3px, linear-gradient(var(--c) 0 0) 100% 0 / 3px 12px,
    linear-gradient(var(--c) 0 0) 0 100% / 12px 3px, linear-gradient(var(--c) 0 0) 0 100% / 3px 12px,
    linear-gradient(var(--c) 0 0) 100% 100% / 12px 3px, linear-gradient(var(--c) 0 0) 100% 100% / 3px 12px;
  background-repeat: no-repeat;
}
.game-host[data-game="pokemon"] .pk-pcx-modal [data-pk-drop-area].is-drop::after { --c: #18a048; }
.game-host[data-game="pokemon"] .pk-pcx-modal [data-pk-drop-area].is-nodrop::after { --c: #c02838; }
@media (hover: hover) {
  .game-host[data-game="pokemon"] .pk-pcx-slot.is-filled:hover { background: #ecf8fc; }
  .game-host[data-game="pokemon"] .pk-pcx-slot.is-picked:hover { background: #a8dcf8; }
  .game-host[data-game="pokemon"] .pk-pcx-pslot.is-filled:hover,
  .game-host[data-game="pokemon"] .pk-pcx-nav:hover,
  .game-host[data-game="pokemon"] .pk-pcx-mode:hover:not(:disabled),
  .game-host[data-game="pokemon"] .pk-pcx-tab:hover,
  .game-host[data-game="pokemon"] .pk-pcx-pill:hover,
  .game-host[data-game="pokemon"] .pk-pcx-boxcell:hover { filter: brightness(1.07); }
}
.game-host[data-game="pokemon"] .pk-pcx-multi { display: grid; grid-template-columns: auto auto minmax(0, 1fr) auto auto; align-items: center; gap: 6px; }
.game-host[data-game="pokemon"] .pk-pcx-multi-n { color: #283038; font-size: 13px; white-space: nowrap; }

/* 지닌 포켓몬 */
.game-host[data-game="pokemon"] .pk-pcx-party {
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 6px;
  border: 2px solid var(--pc-line);
  border-radius: 6px;
  background: repeating-linear-gradient(#1c4854 0 2px, #163a44 2px 4px);
  box-shadow: inset 0 0 0 1px #588898;
  overflow-y: auto;
}
.game-host[data-game="pokemon"] .pk-pcx-party-head { flex: none; display: flex; justify-content: space-between; padding: 1px 4px; color: #f0f8f8; font-size: 13px; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-pcx-party-slots { flex: 1 1 auto; display: grid; grid-auto-rows: minmax(58px, 1fr); gap: 5px; }
.game-host[data-game="pokemon"] .pk-pcx-pslot {
  position: relative;
  min-width: 0;
  min-height: 0;
  margin: 0;
  padding: 4px 8px 5px 5px;
  display: grid;
  grid-template-columns: 48px minmax(0, 1fr);
  align-content: center;
  align-items: center;
  gap: 2px 6px;
  border: 2px solid #102c34;
  border-radius: 10px 4px 4px 4px;
  background: linear-gradient(#347888 50%, #286474 50%);
  box-shadow: inset 0 0 0 1px #68a8b4;
  color: #fff;
  font: inherit;
  text-align: left;
}
.game-host[data-game="pokemon"] .pk-pcx-pslot.is-empty { background: #143640; box-shadow: inset 0 2px 0 #0c262e; cursor: default; }
.game-host[data-game="pokemon"] .pk-pcx-pslot.is-selected { background: linear-gradient(#3c8c9c 50%, #307888 50%); box-shadow: inset 0 0 0 2px #f8d830; }
.game-host[data-game="pokemon"] .pk-pcx-picon { position: relative; grid-row: 1 / 4; width: 48px; height: 48px; }
.game-host[data-game="pokemon"] .pk-pcx-picon .pk-pcx-icon { width: 100%; height: 100%; }
.game-host[data-game="pokemon"] .pk-pcx-pname { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; font-weight: 700; line-height: 1.3; text-shadow: 1px 1px 0 #102c34; }
.game-host[data-game="pokemon"] .pk-pcx-plv { grid-column: 2; display: flex; align-items: center; gap: 4px; height: 16px; font-size: 12px; font-weight: 700; line-height: 16px; text-shadow: 1px 1px 0 #102c34; white-space: nowrap; }
.game-host[data-game="pokemon"] .pk-pcx-plv .pk-pt-gender.is-m { color: #a0d8ff; }
.game-host[data-game="pokemon"] .pk-pcx-plv .pk-pt-gender.is-f { color: #ffc0cc; }
.game-host[data-game="pokemon"] .pk-pcx-pslot > .pk-pt-hp { grid-column: 2; }
.game-host[data-game="pokemon"] .pk-pcx-pitem { grid-column: 2; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; font-weight: 700; line-height: 1.3; color: #f8e088; text-shadow: 1px 1px 0 #102c34; }
.game-host[data-game="pokemon"] .pk-pcx-pslot.is-bare .pk-pcx-pitem { color: #d0e4e8; font-weight: 600; }
.game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="items"] .pk-pcx-pslot.is-bare .pk-pcx-icon { opacity: 0.4; }
.game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="items"] .pk-pcx-pslot.is-picked:not(.is-bare) { background: linear-gradient(#a87018 50%, #8c5c10 50%); }

/* 가방 도구 (도구 정리) */
.game-host[data-game="pokemon"] .pk-pcx-items {
  position: relative;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 6px;
  border: 2px solid var(--pc-line);
  border-radius: 6px;
  background: #486078;
  box-shadow: inset 0 0 0 1px #90a8bc;
}
.game-host[data-game="pokemon"] .pk-pcx-items-head { flex: none; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 5px 6px; color: #fff; font-size: 14px; }
.game-host[data-game="pokemon"] .pk-pcx-items-head > strong { padding-left: 4px; }
.game-host[data-game="pokemon"] .pk-pcx-items-head > .pk-pt-msg { order: 1; flex: 1 1 100%; min-height: 36px; padding: 5px 10px; font-size: 13px; }
.game-host[data-game="pokemon"] .pk-pcx-bag { min-height: 0; overflow-y: auto; border: 2px solid #283440; border-radius: 4px; background: #f8f4e4; }
.game-host[data-game="pokemon"] .pk-pcx-items > .pk-pcx-bag { flex: 1 1 auto; }
.game-host[data-game="pokemon"] .pk-pcx-card > .pk-pcx-bag { max-height: 200px; }
.game-host[data-game="pokemon"] .pk-pcx-bagrow {
  width: 100%;
  min-height: 40px;
  margin: 0;
  padding: 4px 8px;
  display: grid;
  grid-template-columns: 24px minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
  border: 0;
  border-bottom: 1px solid #e0d8c0;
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
.game-host[data-game="pokemon"] .pk-pcx-bagrow.is-on { background: #f8dcb0; box-shadow: inset 0 0 0 2px #e07838; }
.game-host[data-game="pokemon"] .pk-pcx-bagrow.is-dragging { opacity: 0.4; }
.game-host[data-game="pokemon"] .pk-pcx-bagn { font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-pcx-bagempty { padding: 14px 10px; color: #485058; text-align: center; word-break: keep-all; }
.game-host[data-game="pokemon"] .pk-pcx-dragitem { display: grid; place-items: center; width: 48px; height: 48px; border: 2px solid #a07820; border-radius: 8px; background: #fff8e0; }

/* Preview (the frame of pc_box_main_frame.png at 2×) */
.game-host[data-game="pokemon"] .pk-pcx-cardslot { min-width: 0; min-height: 0; overflow-y: auto; }
.game-host[data-game="pokemon"] .pk-pcx-card { min-width: 0; display: flex; flex-direction: column; }
.game-host[data-game="pokemon"] .pk-pcx-card-empty { padding: 20px 12px; border: 3px solid #5a5a6a; border-radius: 6px; background: #547888; color: #fff; text-align: center; word-break: keep-all; }
.game-host[data-game="pokemon"] .pk-pcx-plate {
  flex: none;
  display: grid;
  gap: 4px;
  padding: 7px 8px 0 8px;
  border: 3px solid #5a5a6a;
  border-bottom: 0;
  border-radius: 6px 8px 0 0;
  background: #70a0b4;
  color: #102028;
}
.game-host[data-game="pokemon"] .pk-pcx-plate-line { display: flex; align-items: center; gap: 6px; min-width: 0; min-height: 26px; }
.game-host[data-game="pokemon"] .pk-pcx-plate .pk-pt-ball { width: 24px; height: 24px; background-size: 24px 48px; background-position: 0 0; }
.game-host[data-game="pokemon"] .pk-pcx-monname { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 16px; line-height: 1.3; }
.game-host[data-game="pokemon"] .pk-pcx-plate .pk-pt-gender { width: 18px; height: 18px; border-radius: 3px; background: #f8f8f8; font-size: 14px; line-height: 18px; text-align: center; }
.game-host[data-game="pokemon"] .pk-pcx-plate .pk-pt-status { margin-left: auto; }
.game-host[data-game="pokemon"] .pk-pcx-ilv {
  align-self: stretch;
  flex: none;
  margin-left: -8px;
  padding: 2px 20px 0 10px;
  background: #3c5c6c;
  clip-path: polygon(0 0, calc(100% - 14px) 0, 100% 100%, 0 100%);
  color: #fff;
  font-size: 14px;
  font-weight: 800;
  line-height: 24px;
}
.game-host[data-game="pokemon"] .pk-pcx-species { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-pcx-iwhere { flex: 0 1 auto; min-width: 0; margin-left: auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-pcx-stage {
  position: relative;
  flex: none;
  height: 172px;
  display: grid;
  place-items: center;
  border: 3px solid #737383;
  border-radius: 6px;
  outline: 2px solid #5a5a6a;
  outline-offset: -5px;
  background: #40a4e8;
  overflow: hidden;
}
.game-host[data-game="pokemon"] .pk-pcx-stage::before,
.game-host[data-game="pokemon"] .pk-pcx-stage::after { content: ""; position: absolute; left: 0; right: 0; height: 50%; }
.game-host[data-game="pokemon"] .pk-pcx-stage::before { top: 0; background: repeating-conic-gradient(#3894d8 0 25%, #2c84c8 0 50%) 0 0 / 16px 16px; }
.game-host[data-game="pokemon"] .pk-pcx-stage::after { bottom: 0; background: repeating-conic-gradient(#4cb0f0 0 25%, #40a4e8 0 50%) 0 0 / 16px 16px; }
.game-host[data-game="pokemon"] .pk-pcx-front { position: relative; z-index: 1; width: 160px; height: 160px; max-width: 100%; max-height: 100%; object-fit: contain; }
.game-host[data-game="pokemon"] .pk-pcx-itypes { position: absolute; z-index: 2; left: 7px; top: 7px; display: grid; gap: 4px; }
.game-host[data-game="pokemon"] .pk-pcx-slate {
  flex: none;
  display: grid;
  align-content: start;
  gap: 3px;
  padding: 4px 8px 6px;
  border: 3px solid #5a5a6a;
  border-top: 0;
  background: #4c7080;
  color: #fff;
}
.game-host[data-game="pokemon"] .pk-pcx-marks { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 2px; }
.game-host[data-game="pokemon"] .pk-pcx-mark {
  display: grid;
  place-items: center;
  height: 32px;
  min-width: 0;
  min-height: 0;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 4px;
  background: none;
  color: #2c4450;
  cursor: pointer;
}
.game-host[data-game="pokemon"] .pk-pcx-mark .pk-pcx-markart { width: 24px; }
.game-host[data-game="pokemon"] .pk-pcx-mark:disabled { cursor: default; }
.game-host[data-game="pokemon"] .pk-pcx-mark.is-on { background: #385868; color: #f8e060; }
.game-host[data-game="pokemon"] .pk-pcx-fact { display: grid; grid-template-columns: 58px minmax(0, 1fr); align-items: center; gap: 6px; min-height: 22px; font-size: 13px; line-height: 1.3; word-break: keep-all; }
.game-host[data-game="pokemon"] .pk-pcx-fact > span { font-size: 12px; color: #e0f0f4; }
.game-host[data-game="pokemon"] .pk-pcx-fact > strong { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; min-width: 0; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-pcx-take {
  flex: none;
  min-height: 28px;
  margin: 0 0 0 auto;
  padding: 2px 10px;
  border: 2px solid #203440;
  border-radius: 6px;
  background: #f8f8f8;
  color: #283038;
  font: inherit;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}
.game-host[data-game="pokemon"] .pk-pcx-eggline { padding: 8px 2px; font-size: 13px; line-height: 1.45; word-break: keep-all; text-align: center; }
.game-host[data-game="pokemon"] .pk-pcx-actions {
  flex: none;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 5px;
  padding: 6px;
  border: 3px solid #737383;
  border-radius: 0 0 6px 6px;
  background: #c0ecd0;
  box-shadow: inset 0 0 0 2px #7bb4c5;
}
.game-host[data-game="pokemon"] .pk-pcx-act { padding: 4px; }
.game-host[data-game="pokemon"] .pk-pcx-act[aria-expanded="true"] { background: #203440; color: #fff; }
.game-host[data-game="pokemon"] .pk-pcx-card > .pk-pcx-bag,
.game-host[data-game="pokemon"] .pk-pcx-card > .pk-evcard,
.game-host[data-game="pokemon"] .pk-pcx-card > .pk-mvlist { flex: none; margin-top: 6px; }
.game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="items"] .pk-pcx-card > :is(.pk-pcx-slate, .pk-pcx-actions, .pk-evcard, .pk-mvlist) { display: none; }

/* Stat plate */
.game-host[data-game="pokemon"] .pk-evcard { overflow: hidden; border: 2px solid #285848; border-radius: 6px; background: #fff; color: #283038; }
.game-host[data-game="pokemon"] .pk-evcard-head { display: flex; justify-content: space-between; padding: 3px 8px; background: #307860; color: #fff; font-size: 12px; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-evrow { display: grid; grid-template-columns: 78px 50px minmax(40px, 1fr) 30px; align-items: center; gap: 6px; min-height: 22px; padding: 0 8px; font-size: 12px; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-evrow:nth-child(odd) { background: #e8f2f8; }
.game-host[data-game="pokemon"] .pk-evrow-label { display: flex; align-items: center; gap: 4px; min-width: 0; font-weight: 700; white-space: nowrap; }
.game-host[data-game="pokemon"] .pk-evrow-label .pk-stat-ico { flex: none; color: #307860; }
.game-host[data-game="pokemon"] .pk-evrow-val { display: flex; align-items: center; justify-content: flex-end; gap: 3px; font-size: 13px; }
.game-host[data-game="pokemon"] .pk-evrow-val .pk-nat { font-size: 11px; color: #d03030; }
.game-host[data-game="pokemon"] .pk-evrow-val .pk-nat.is-down { color: #2860c8; }
.game-host[data-game="pokemon"] .pk-evbar { height: 7px; border: 1px solid #486878; background: #b8c8d0; overflow: hidden; }
.game-host[data-game="pokemon"] .pk-evbar-fill { display: block; height: 100%; background: linear-gradient(#f8b858 50%, #e88820 50%); }
.game-host[data-game="pokemon"] .pk-evrow-ev { text-align: right; font-weight: 700; }

/* Moves */
.game-host[data-game="pokemon"] .pk-pcx-modal .pk-mvlist.is-pc { display: grid; gap: 4px; }
.game-host[data-game="pokemon"] .pk-pcx-modal .pk-mvlist.is-pc .pk-mvrow {
  position: relative;
  min-width: 0;
  min-height: 32px;
  display: grid;
  grid-template-columns: auto auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 7px;
  padding: 0 0 0 4px;
  border: 2px solid #283440;
  border-radius: 5px;
  background: linear-gradient(#fffcf0 50%, #f0e8d0 50%);
  box-shadow: none;
  color: #283038;
  font-size: 13px;
  overflow: visible;
}
.game-host[data-game="pokemon"] .pk-pcx-modal .pk-mvlist.is-pc .pk-mvrow:not(.is-drag) { grid-template-columns: auto minmax(0, 1fr) auto; }
.game-host[data-game="pokemon"] .pk-pcx-modal .pk-mvlist.is-pc .pk-mvrow.is-empty { display: block; padding: 7px 10px; }
.game-host[data-game="pokemon"] .pk-pcx-modal .pk-mvlist.is-pc .pk-mvrow.is-drag { cursor: grab; }
.game-host[data-game="pokemon"] .pk-pcx-modal .pk-mvlist.is-pc .pk-mvrow.is-dragging { opacity: 0.35; }
.game-host[data-game="pokemon"] .pk-pcx-modal .pk-mvlist.is-pc .pk-mvrow-grip { display: grid; place-items: center; align-self: stretch; width: 26px; height: auto; margin: 0; padding: 0; color: #586870; font-size: 13px; letter-spacing: -1px; touch-action: none; }
.game-host[data-game="pokemon"] .pk-pcx-modal .pk-mvlist.is-pc .pk-typeico { width: 20px; height: 20px; display: grid; place-items: center; border-radius: 3px; box-shadow: inset 0 0 0 1px rgba(16, 28, 36, 0.4); color: #fff; font-size: 12px; font-weight: 800; text-shadow: 1px 1px 0 rgba(0, 0, 0, 0.6); }
.game-host[data-game="pokemon"] .pk-pcx-modal .pk-mvlist.is-pc .pk-mvrow-main { min-width: 0; display: block; }
.game-host[data-game="pokemon"] .pk-pcx-modal .pk-mvlist.is-pc .pk-mvrow-name { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #283038; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-pcx-modal .pk-mvlist.is-pc .pk-mvrow-pp { align-self: stretch; min-width: 56px; display: grid; place-items: center; margin: 0; padding: 0 6px; border: 0; border-left: 2px solid #283440; border-radius: 0 2px 2px 0; background: #486078; color: #fff; font-size: 12px; font-weight: 700; font-variant-numeric: tabular-nums; }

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
  border: 3px solid var(--pc-line);
  border-radius: 8px;
  background: #f8f8f8;
  box-shadow: inset 0 0 0 2px #f8f8f8, inset 0 0 0 4px #7890a0;
  color: #283038;
  font-size: 13px;
  text-align: center;
  word-break: keep-all;
}
.game-host[data-game="pokemon"] .pk-pcx-confirm-card > strong { font-size: 15px; }
.game-host[data-game="pokemon"] .pk-pcx-confirm-mons { display: flex; justify-content: center; }
.game-host[data-game="pokemon"] .pk-pcx-confirm-mon { width: 44px; height: 44px; object-fit: contain; }
.game-host[data-game="pokemon"] .pk-pcx-confirm-btns { width: 100%; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 4px; }
.game-host[data-game="pokemon"] .pk-pcx-layer { z-index: 3; }
.game-host[data-game="pokemon"] .pk-pcx-layer-card { width: min(560px, 100%); max-height: 100%; overflow-y: auto; }
.game-host[data-game="pokemon"] .pk-pcx-modal > .pk-notice {
  top: 52px;
  border: 2px solid var(--pc-line);
  border-radius: 6px;
  background: #f8f8f8;
  box-shadow: inset 0 0 0 2px #7890a0;
  color: #283038;
}
.game-host[data-game="pokemon"] .pk-pcx-modal > .pk-notice.is-bad { background: #a83040; box-shadow: inset 0 0 0 2px #e898a0; color: #fff; }

/* Middle width: preview | box over party */
@container pk-modal (max-width: 779px) {
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-modes { flex: 1 1 100%; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-mode { flex: 1 1 0; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-pills { margin-left: auto; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx,
  .game-host[data-game="pokemon"] .pk-pcx-modal .pk-modal-body .pk-pcx { flex: none; grid-template: "card main" auto "card party" 1fr / 240px minmax(0, 1fr); }
  .game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="items"] .pk-modal-body .pk-pcx { grid-template: "card main" auto "items main" 1fr "items party" auto / 240px minmax(0, 1fr); }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-cardslot,
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-party { overflow: visible; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-items > .pk-pcx-bag { flex: 0 1 auto; max-height: 340px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-box { flex: none; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-grid { height: auto; grid-template-rows: none; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-slot { aspect-ratio: 1; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-boxes { grid-template-columns: repeat(6, minmax(0, 1fr)); }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-party-slots { flex: none; grid-template-columns: repeat(3, minmax(0, 1fr)); grid-auto-rows: auto; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-pslot { min-height: 58px; padding: 3px 6px 5px; grid-template-columns: 34px minmax(0, 1fr); gap: 1px 5px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-pname { grid-column: 1 / -1; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-picon { order: 1; grid-row: span 2; width: 34px; height: 34px; }
  .game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="items"] .pk-modal-body .pk-pcx-picon .pk-pcx-helddot { width: 20px; height: 20px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-pslot > :is(.pk-pcx-plv, .pk-pt-hp, .pk-pcx-pitem) { order: 2; }
}
/* Narrow: party → box → preview, one under another */
@container pk-modal (max-width: 599px) {
  .game-host[data-game="pokemon"] .pk-pcx-modal .pk-modal-body .pk-pcx { grid-template: "party" auto "main" auto "card" auto / minmax(0, 1fr); gap: 6px; padding: 6px; }
  .game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="items"] .pk-modal-body .pk-pcx { grid-template: "items" auto "party" auto "main" auto / minmax(0, 1fr); }
  .game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="items"] .pk-pcx-cardslot { display: none; }
  /* The bag becomes one strip that scrolls sideways, so a drag towards a Pokémon starts at once. */
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-items { padding: 4px; gap: 4px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-items-head > strong { display: none; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-items-head > .pk-pt-msg { order: 0; flex: 1 1 0; }
  .game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="items"] .pk-pcx-slot .pk-pcx-helddot { width: 22px; height: 22px; }
  .game-host[data-game="pokemon"] .pk-pcx-modal[data-pk-pc-tool-mode="items"] .pk-pcx-pslot .pk-pcx-plv { display: none; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-pitem { grid-row: span 2; align-self: center; white-space: normal; overflow-wrap: anywhere; font-size: 11px; line-height: 1.2; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-items > .pk-pcx-bag { display: flex; overflow: auto hidden; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-items > .pk-pcx-bag > .pk-pcx-bagrow { flex: none; width: 74px; min-height: 62px; padding: 4px 3px; grid-template-columns: 1fr; justify-items: center; align-content: start; gap: 1px; border-right: 1px solid #e0d8c0; border-bottom: 0; font-size: 11px; text-align: center; touch-action: pan-x; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-items .pk-pcx-bagname { overflow-wrap: anywhere; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-card { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-card > * { grid-column: 1 / -1; min-width: 0; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-card > .pk-pcx-stage { grid-column: 1; height: auto; min-height: 150px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-card > .pk-pcx-slate { grid-column: 2; border-top: 3px solid #5a5a6a; border-left: 0; padding-inline: 6px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-front { width: 140px; height: 140px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-fact { grid-template-columns: 50px minmax(0, 1fr); gap: 4px; font-size: 12px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-fact .pk-item-icon { display: none; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-itypes { top: auto; right: 5px; bottom: 5px; left: 5px; display: flex; justify-content: space-between; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-take { min-height: 36px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-act { min-height: 40px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-multi { position: sticky; bottom: 0; z-index: 3; grid-template-columns: minmax(0, 1fr) auto auto; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-multi-n { grid-column: 1 / 3; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-multi > select { grid-area: 2 / 1; }
}
@container pk-modal (max-width: 399px) {
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-mode { padding: 4px 4px 4px 14px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-mode::before { left: 5px; width: 7px; height: 7px; margin-top: -4px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-tab { padding-inline: 8px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-pill { padding-inline: 8px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-box { padding: 4px; border-width: 2px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-grid { gap: 2px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-nav { width: 38px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-tool { padding-inline: 8px; }
}@container pk-modal (max-width: 339px) {
  .game-host[data-game="pokemon"] .pk-pcx-modal .pk-modal-body .pk-pcx { padding: 4px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-box { padding: 2px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-party-slots { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-pslot { min-height: 38px; padding: 2px 6px 3px 4px; gap: 0 5px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-picon { order: 0; grid-row: 1 / 4; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-pname { order: 0; grid-column: 2; font-size: 12px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-pslot > .pk-pcx-pitem { grid-row: auto; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-card { grid-template-columns: minmax(0, 1fr); }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-card > .pk-pcx-stage,
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-card > .pk-pcx-slate { grid-column: 1; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-card > .pk-pcx-slate { border-top: 0; border-left: 3px solid #5a5a6a; }
}
`;
