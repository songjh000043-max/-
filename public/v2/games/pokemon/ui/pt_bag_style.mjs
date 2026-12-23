// Styles: the bag (modal and battle) and the TM list. Injected with the other menu styles by `ensureMenuStyles()`.
export const PT_BAG_CSS = String.raw`
/* ------------------------------ Bag modal ------------------------------- */
.game-host[data-game="pokemon"] .pk-modal.pk-bagx-win { height: min(88dvh, 640px); }
.game-host[data-game="pokemon"] .pk-bagx-win > .pk-modal-body { padding: 8px; background: #a8c0cc; }
.game-host[data-game="pokemon"] .pk-bagx {
  flex: 1 1 auto;
  display: grid;
  grid-template: minmax(0, 1fr) auto / 324px minmax(0, 1fr);
  gap: 8px;
  min-width: 0;
  min-height: 400px;
}

/* Left: bag picture, pocket dial, last used item */
.game-host[data-game="pokemon"] .pk-bagx-side { display: flex; flex-direction: column; gap: 8px; min-width: 0; min-height: 0; }
.game-host[data-game="pokemon"] .pk-bagx-scene {
  position: relative;
  flex: 1 1 auto;
  min-height: 136px;
  display: grid;
  place-items: center;
  overflow: hidden;
  border: 2px solid #283440;
  border-radius: 6px;
  box-shadow: inset 0 0 0 2px #d8f0f8;
  background:
    repeating-linear-gradient(rgba(248, 255, 255, 0.5) 0 2px, transparent 2px 16px),
    linear-gradient(#5078a0 12%, #5890b0 12% 26%, #68b0c8 26% 40%, #88d0dc 40% 62%, #68b0c8 62% 76%, #5890b0 76% 88%, #5078a0 88%);
}
.game-host[data-game="pokemon"] .pk-bagx-scene::before {
  content: "";
  position: absolute;
  left: 50%;
  top: calc(50% + 50px);
  width: 112px;
  height: 24px;
  margin-left: -56px;
  border-radius: 50%;
  background: rgba(24, 56, 80, 0.5);
}
.game-host[data-game="pokemon"] .pk-bagx-plate {
  position: absolute;
  left: 8px;
  top: 8px;
  display: flex;
  align-items: center;
  gap: 7px;
  height: 26px;
  padding: 0 12px;
  border: 2px solid #283440;
  border-radius: 6px;
  background: linear-gradient(#f8f8f8 45%, #b8ccd8 45%);
  box-shadow: inset 0 0 0 1px #fff;
  color: #304858;
  font-size: 12px;
  font-weight: 700;
}
.game-host[data-game="pokemon"] .pk-bagx-plate b { font-size: 14px; font-weight: 900; letter-spacing: 1.5px; }
.game-host[data-game="pokemon"] .pk-bagx-sprite {
  --cell: 128px;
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
  display: grid;
  gap: 6px;
  min-width: 0;
  padding: 8px 8px 4px;
  border: 2px solid #283440;
  border-radius: 6px;
  background: linear-gradient(#f8c058 55%, #f0a040 55%);
  box-shadow: inset 0 0 0 2px #f8e0a0;
}
.game-host[data-game="pokemon"] .pk-bagx-dial {
  display: grid;
  grid-template-columns: 40px minmax(0, 1fr) 40px;
  align-items: center;
  border: 2px solid #283440;
  border-radius: 5px;
  background: #f8f8f8;
  box-shadow: inset 0 -3px 0 #d0dce8;
  overflow: hidden;
}
.game-host[data-game="pokemon"] .pk-bagx-dial button {
  height: 36px;
  min-height: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: #d84020;
  font-size: 15px;
  line-height: 1;
  cursor: pointer;
}
.game-host[data-game="pokemon"] .pk-bagx-pocketname { min-width: 0; color: #283038; font-size: 15px; line-height: 1.2; text-align: center; }
.game-host[data-game="pokemon"] .pk-bagx-tabs {
  display: grid;
  grid-template-columns: repeat(9, minmax(0, 1fr));
  border: 2px solid #283440;
  border-radius: 5px;
  background: linear-gradient(#5870a0 50%, #485c88 50%);
  box-shadow: inset 0 0 0 1px #90a8d0;
}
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
  background: transparent;
  cursor: pointer;
}
.game-host[data-game="pokemon"] .pk-bagx-tabs button.is-active { background: rgba(248, 248, 248, 0.3); }
.game-host[data-game="pokemon"] .pk-bagx-tabs button.is-active::after {
  content: "";
  position: absolute;
  inset: 1px 0;
  border: 3px solid #f83828;
  border-radius: 6px;
  pointer-events: none;
}
.game-host[data-game="pokemon"] .pk-bagx-ico { display: block; flex: none; width: 26px; height: 26px; background-repeat: no-repeat; image-rendering: pixelated; }
.game-host[data-game="pokemon"] .pk-bagx-pocketmark { justify-self: end; color: #602800; font-size: 12px; font-weight: 900; line-height: 14px; letter-spacing: 2px; }
.game-host[data-game="pokemon"] .pk-bagx-recent {
  display: grid;
  grid-template-columns: 24px minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
  padding: 5px 6px 5px 10px;
  border: 2px solid #283440;
  border-radius: 6px;
  background: #e8f0f4;
  box-shadow: inset 0 0 0 1px #fff;
}
.game-host[data-game="pokemon"] .pk-bagx-recent[hidden] { display: none; }
.game-host[data-game="pokemon"] .pk-bagx-recent-name { display: grid; min-width: 0; color: #283038; font-size: 13px; line-height: 1.25; }
.game-host[data-game="pokemon"] .pk-bagx-recent-name small { color: #485868; font-size: 11px; }

/* Right: ruled cream list in a steel frame */
.game-host[data-game="pokemon"] .pk-bagx-main {
  position: relative;
  min-width: 0;
  min-height: 0;
  padding: 5px;
  border: 2px solid #283440;
  border-radius: 8px;
  background: linear-gradient(#88a0b8, #486078);
  box-shadow: inset 0 0 0 1px #c8d8e4;
}
.game-host[data-game="pokemon"] .pk-bagx-list,
.game-host[data-game="pokemon"] .pk-bagx-picker {
  position: absolute;
  inset: 5px;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  border: 2px solid #283440;
  border-radius: 4px;
}
.game-host[data-game="pokemon"] .pk-bagx-list {
  --row: 40px;
  background: repeating-linear-gradient(#f8f4e4 0 calc(var(--row) - 1px), #e0d8c0 calc(var(--row) - 1px) var(--row)) local;
}
.game-host[data-game="pokemon"] .pk-bagx-row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: var(--row);
  min-height: 0;
  margin: 0;
  padding: 0 12px 0 24px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: #302c28;
  text-align: left;
  cursor: pointer;
}
.game-host[data-game="pokemon"] .pk-bagx-row.is-peek { background: #fffdf4; box-shadow: inset 0 0 0 3px #f06030, inset 0 0 0 4px #f8c0a0; }
.game-host[data-game="pokemon"] .pk-bagx-row.is-peek::before {
  content: "";
  position: absolute;
  left: 9px;
  top: calc(50% - 6px);
  border: solid transparent;
  border-width: 6px 0 6px 9px;
  border-left-color: #d83818;
}
.game-host[data-game="pokemon"] .pk-bagx-row:focus-visible { outline-offset: -3px; }
@media (hover: hover) {
  .game-host[data-game="pokemon"] .pk-bagx-row:not(.is-peek):hover { background: rgba(248, 224, 160, 0.4); }
}
.game-host[data-game="pokemon"] .pk-bagx-rowicon { flex: none; display: grid; place-items: center; width: 26px; }
.game-host[data-game="pokemon"] .pk-bagx-name { flex: 1 1 auto; min-width: 0; font-size: 14px; font-weight: 700; line-height: 1.2; word-break: keep-all; }
.game-host[data-game="pokemon"] .pk-bagx-count { flex: none; min-width: 40px; font-size: 14px; font-weight: 700; text-align: right; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-bagx-state { flex: none; color: #685c48; font-size: 12px; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-bagx-state.is-on { color: #186838; }
.game-host[data-game="pokemon"] .pk-bagx .pk-empty { margin: 0; padding: 24px 16px; border: 0; background: transparent; color: #685c48; }

/* TM search inside the bag */
.game-host[data-game="pokemon"] .pk-tm-pocket { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-tm-tools { display: grid; gap: 8px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-bagx .pk-tm-pocket { gap: 0; }
.game-host[data-game="pokemon"] .pk-bagx .pk-tm-tools {
  position: sticky;
  top: 0;
  z-index: 2;
  gap: 4px;
  height: calc(var(--row) * 2);
  align-content: center;
  padding: 0 8px;
  border-bottom: 2px solid #486078;
  background: #d8e4ec;
}
.game-host[data-game="pokemon"] .pk-bagx .pk-tm-tools .pk-input { min-height: 36px; padding: 4px 8px; border: 2px solid #486078; border-radius: 5px; background: #f8f8f8; color: #283038; font-size: 13px; }
.game-host[data-game="pokemon"] .pk-bagx .pk-tm-tools .pk-input::placeholder { color: #586874; opacity: 1; }
.game-host[data-game="pokemon"] .pk-bagx .pk-tm-tools .pk-dev-check { color: #283038; font-size: 12px; }
.game-host[data-game="pokemon"] .pk-bagx .pk-tm-tools .pk-dev-check input { accent-color: #3890a8; }
.game-host[data-game="pokemon"] .pk-bagx .pk-tm-tools .pk-muted { color: #485868; }
.game-host[data-game="pokemon"] .pk-bagx .pk-tm-list { display: block; }
.game-host[data-game="pokemon"] .pk-bagx .pk-tm-list .pk-bagx-row { content-visibility: auto; contain-intrinsic-size: auto 40px; }

/* TM rows of the department store */
.game-host[data-game="pokemon"] .pk-tm-list .pk-item-row { flex-wrap: nowrap; gap: 6px; padding: 8px; }
.game-host[data-game="pokemon"] .pk-tm-list .pk-item-actions { width: auto; }
.game-host[data-game="pokemon"] .pk-tm-list .pk-item-info { flex: 1 1 0; }
.game-host[data-game="pokemon"] .pk-tm-list .pk-item-info > span { line-height: 1.4; }

/* Party choice over the list */
.game-host[data-game="pokemon"] .pk-bagx-picker { z-index: 3; display: grid; align-content: start; gap: 8px; padding: 8px; background: repeating-linear-gradient(#b8d0dc 0 4px, #b0c8d4 4px 8px); }
.game-host[data-game="pokemon"] .pk-bagx-picker[hidden] { display: none; }
.game-host[data-game="pokemon"] .pk-modal .pk-bagx-picker .pk-target-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
.game-host[data-game="pokemon"] .pk-bagx-picker .pk-target-card {
  gap: 6px;
  min-height: 60px;
  padding: 6px 8px;
  border: 2px solid #203440;
  border-radius: 8px;
  background: linear-gradient(#f8f8f8 50%, #dce8f0 50%);
  box-shadow: inset 0 0 0 1px #fff, 0 2px 0 rgba(8, 20, 28, 0.3);
  color: #283038;
}
.game-host[data-game="pokemon"] .pk-bagx-picker .pk-target-card:disabled { opacity: 1; background: #b8c4cc; border-color: #586870; box-shadow: none; }
.game-host[data-game="pokemon"] .pk-bagx-picker .pk-target-card:disabled > img { opacity: 0.55; }
@media (hover: hover) {
  .game-host[data-game="pokemon"] .pk-bagx-picker .pk-target-card:hover:not(:disabled) { background: linear-gradient(#fffdf0 50%, #f8e8c0 50%); border-color: #d84820; }
}
.game-host[data-game="pokemon"] .pk-bagx-mon { flex: 1 1 auto; display: grid; gap: 2px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-bagx-montop { display: flex; flex-wrap: wrap; align-items: center; gap: 1px 6px; min-width: 0; font-size: 11px; line-height: 1.25; }
.game-host[data-game="pokemon"] .pk-bagx-montop strong { font-size: 13px; overflow-wrap: anywhere; }
.game-host[data-game="pokemon"] .pk-bagx-hint { color: #186038; font-size: 12px; font-weight: 700; line-height: 1.25; word-break: keep-all; overflow-wrap: anywhere; }
.game-host[data-game="pokemon"] .pk-target-card:disabled .pk-bagx-hint { color: #384850; }

/* Bottom: dark teal description bar */
.game-host[data-game="pokemon"] .pk-bagx-detail {
  grid-column: 1 / -1;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  min-height: 92px;
  padding: 9px 11px;
  border: 2px solid #182c38;
  border-radius: 10px;
  background: linear-gradient(#284c5c, #1e3a48);
  box-shadow: inset 0 0 0 2px #f8f8f8;
  color: #f8f8f8;
}
.game-host[data-game="pokemon"] .pk-bagx-pad {
  display: grid;
  place-items: center;
  width: 56px;
  height: 56px;
  border: 2px solid #142830;
  border-radius: 6px;
  background: linear-gradient(#88b0c0, #587c90);
  box-shadow: inset 0 0 0 2px #b8d8e4;
}
.game-host[data-game="pokemon"] .pk-bagx-pad .pk-bagx-ico { transform: scale(1.5); }
.game-host[data-game="pokemon"] .pk-bagx .pk-item-icon.pk-muted { background: transparent !important; border-color: transparent !important; color: #405868; }
.game-host[data-game="pokemon"] .pk-bagx-pad .pk-item-icon.pk-muted { color: #f8f8f8; }
.game-host[data-game="pokemon"] .pk-bagx-detail-body { display: grid; align-content: safe center; gap: 2px; min-width: 0; max-height: 100px; overflow-x: hidden; overflow-y: auto; }
.game-host[data-game="pokemon"] .pk-bagx-detail-head { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; padding: 1px; font-size: 15px; line-height: 1.3; text-shadow: 1px 1px 0 #0c1c24; }
.game-host[data-game="pokemon"] .pk-bagx-detail-meta { color: #a8dcec; font-size: 12px; line-height: 1.35; }
.game-host[data-game="pokemon"] .pk-bagx-detail-text { color: #f8f8f8; font-size: 13px; line-height: 1.45; word-break: keep-all; overflow-wrap: anywhere; }
.game-host[data-game="pokemon"] .pk-bagx-detail-note { color: #f8dc90; font-size: 12px; line-height: 1.35; word-break: keep-all; }
.game-host[data-game="pokemon"] .pk-bagx-acts { display: flex; gap: 6px; }
.game-host[data-game="pokemon"] .pk-bagx-acts .pk-pt-btn { min-height: 40px; white-space: nowrap; }

@container pk-modal (max-width: 760px) {
  .game-host[data-game="pokemon"] .pk-bagx { grid-template-columns: 236px minmax(0, 1fr); }
  .game-host[data-game="pokemon"] .pk-bagx-tabs { grid-template-columns: repeat(5, minmax(0, 1fr)); }
  .game-host[data-game="pokemon"] .pk-bagx-detail { grid-template-columns: auto minmax(0, 1fr); }
  .game-host[data-game="pokemon"] .pk-bagx-acts { grid-column: 1 / -1; }
  .game-host[data-game="pokemon"] .pk-bagx-acts .pk-pt-btn { flex: 1 1 0; }
}
/* Compact: mini bag, pocket dial and icons in one orange header, then the list, then the bar. */
@container pk-modal (max-width: 560px) {
  .game-host[data-game="pokemon"] .pk-bagx { grid-template: auto minmax(0, 1fr) auto / minmax(0, 1fr); gap: 6px; }
  .game-host[data-game="pokemon"] .pk-bagx-side {
    display: grid;
    grid-template-columns: 76px minmax(0, 1fr);
    gap: 5px;
    padding: 7px;
    border: 2px solid #283440;
    border-radius: 6px;
    background: linear-gradient(#f8c058 55%, #f0a040 55%);
    box-shadow: inset 0 0 0 2px #f8e0a0;
  }
  .game-host[data-game="pokemon"] .pk-bagx-scene { grid-row: 1 / 3; min-height: 76px; border-radius: 5px; box-shadow: none; }
  .game-host[data-game="pokemon"] .pk-bagx-scene::before { top: calc(50% + 24px); width: 58px; height: 12px; margin-left: -29px; }
  .game-host[data-game="pokemon"] .pk-bagx-sprite { --cell: 64px; }
  .game-host[data-game="pokemon"] .pk-bagx-plate,
  .game-host[data-game="pokemon"] .pk-bagx-pocketmark { display: none; }
  .game-host[data-game="pokemon"] .pk-bagx-pocket { display: contents; }
  .game-host[data-game="pokemon"] .pk-bagx-dial { grid-column: 2; }
  .game-host[data-game="pokemon"] .pk-bagx-side:has(> .pk-bagx-recent[hidden]) .pk-bagx-dial { grid-row: 1 / 3; align-self: center; }
  .game-host[data-game="pokemon"] .pk-bagx-tabs { grid-column: 1 / -1; grid-row: 3; grid-template-columns: repeat(9, minmax(0, 1fr)); }
  .game-host[data-game="pokemon"] .pk-bagx-recent { grid-column: 2; padding: 1px 3px 1px 6px; gap: 5px; border-radius: 5px; }
  .game-host[data-game="pokemon"] .pk-bagx-recent .pk-pt-btn { min-height: 32px; padding: 3px 8px; font-size: 12px; }
  .game-host[data-game="pokemon"] .pk-bagx-list { --row: 42px; }
  .game-host[data-game="pokemon"] .pk-bagx-row { gap: 6px; padding: 0 9px 0 20px; }
  .game-host[data-game="pokemon"] .pk-bagx-row.is-peek::before { left: 7px; }
  .game-host[data-game="pokemon"] .pk-bagx-count { min-width: 34px; }
  .game-host[data-game="pokemon"] .pk-bagx .pk-tm-tools { position: static; height: calc(var(--row) * 3); }
  .game-host[data-game="pokemon"] .pk-bagx-detail { gap: 7px 9px; min-height: 122px; padding: 8px; }
  .game-host[data-game="pokemon"] .pk-bagx-pad { width: 48px; height: 48px; }
  .game-host[data-game="pokemon"] .pk-bagx-detail-body { max-height: 112px; }
  .game-host[data-game="pokemon"] .pk-bagx-picker { padding: 6px; gap: 6px; }
  .game-host[data-game="pokemon"] .pk-bagx-picker .pk-pt-msg { min-height: 36px; padding: 5px 10px; font-size: 13px; }
  .game-host[data-game="pokemon"] .pk-bagx-picker .pk-target-card { gap: 4px; padding: 5px 6px; }
}
@container pk-modal (max-width: 340px) {
  .game-host[data-game="pokemon"] .pk-bagx-row .pk-pt-cat { display: none; }
}
/* Short and narrow: less text at once, and the party choice takes the header's room too. */
@container pk-modal (max-width: 560px) {
  @media (max-height: 700px) {
    .game-host[data-game="pokemon"] .pk-bagx-detail-body { max-height: 80px; }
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
.game-host[data-game="pokemon"] .pk-bag-tabs { display: flex; flex: none; border: 2px solid #283440; border-radius: 6px; background: linear-gradient(#5870a0 50%, #485c88 50%); overflow: hidden; }
.game-host[data-game="pokemon"] .pk-bag-tabs button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-height: 34px;
  padding: 0 11px 0 7px;
  border: 0;
  border-radius: 0;
  border-right: 2px solid #283440;
  background: transparent;
  color: #f8f8f8;
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  text-shadow: 1px 1px 0 #202c48;
  white-space: nowrap;
  cursor: pointer;
}
.game-host[data-game="pokemon"] .pk-bag-tabs button:last-child { border-right: 0; }
.game-host[data-game="pokemon"] .pk-bag-tabs button.is-active { background: linear-gradient(#f8c058 50%, #f0a040 50%); color: #402008; text-shadow: none; }
.game-host[data-game="pokemon"] .pk-bag-tabs button:focus-visible { outline-offset: -3px; }
.game-host[data-game="pokemon"] .pk-bagb .pk-pt-btn { min-height: 38px; }
.game-host[data-game="pokemon"] .pk-bag-back { flex: none; margin-left: auto; white-space: nowrap; }
.game-host[data-game="pokemon"] .pk-bag-recent { flex: 0 1 auto; margin-left: auto; padding: 4px 10px 4px 7px; }
.game-host[data-game="pokemon"] .pk-bag-recent + .pk-bag-back { margin-left: 0; }
.game-host[data-game="pokemon"] .pk-bag-recent i { font-style: normal; }
.game-host[data-game="pokemon"] .pk-bag-frame { padding: 3px; border: 2px solid #283440; border-radius: 7px; background: linear-gradient(#88a0b8, #486078); }
.game-host[data-game="pokemon"] .pk-bag-list {
  --row: 44px;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-auto-rows: var(--row);
  height: calc(var(--row) * 3);
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  border-radius: 3px;
  background: repeating-linear-gradient(#f8f4e4 0 calc(var(--row) - 1px), #e0d8c0 calc(var(--row) - 1px) var(--row)) local;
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
  background: transparent;
  color: #302c28;
  text-align: left;
  cursor: pointer;
}
.game-host[data-game="pokemon"] .pk-bag-item:nth-child(odd) { border-right: 1px solid #e0d8c0; }
.game-host[data-game="pokemon"] .pk-bag-item:focus-visible { outline: 3px solid #f06030; outline-offset: -3px; }
@media (hover: hover) {
  .game-host[data-game="pokemon"] .pk-bag-item:hover:not(:disabled) { background: #fffdf4; box-shadow: inset 0 0 0 3px #f06030; }
}
.game-host[data-game="pokemon"] .pk-bag-item:active:not(:disabled) { background: #f8e0b0; }
.game-host[data-game="pokemon"] .pk-bag-item:disabled { opacity: 1; color: #685c48; cursor: default; }
.game-host[data-game="pokemon"] .pk-bag-item:disabled > img { opacity: 0.5; }
.game-host[data-game="pokemon"] .pk-bag-info { flex: 1 1 auto; display: grid; min-width: 0; line-height: 1.2; }
.game-host[data-game="pokemon"] .pk-bag-info strong { font-size: 13px; }
.game-host[data-game="pokemon"] .pk-bag-eff { color: #685c48; font-size: 11px; word-break: keep-all; }
.game-host[data-game="pokemon"] .pk-bag-qty { flex: none; font-size: 13px; font-weight: 700; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-bag-list > .pk-ctrl-empty { grid-column: 1 / -1; color: #685c48; }
.game-host[data-game="pokemon"] .pk-bag-desc {
  margin: 0;
  padding: 5px 10px;
  border: 2px solid #182c38;
  border-radius: 6px;
  background: linear-gradient(#284c5c, #1e3a48);
  box-shadow: inset 0 0 0 1px #f8f8f8;
  color: #f8f8f8;
  font-size: 12px;
  line-height: 1.4;
  word-break: keep-all;
}
@container pk-ctrl (max-width: 480px) {
  .game-host[data-game="pokemon"] .pk-bag-list { grid-template-columns: minmax(0, 1fr); }
  .game-host[data-game="pokemon"] .pk-bag-item:nth-child(odd) { border-right: 0; }
  .game-host[data-game="pokemon"] .pk-bag-recent i { display: none; }
}
@container pk-ctrl (max-width: 400px) {
  .game-host[data-game="pokemon"] .pk-bag-tabs button { padding: 0 9px; }
  .game-host[data-game="pokemon"] .pk-bag-tabs .pk-bagx-ico { display: none; }
  .game-host[data-game="pokemon"] .pk-bag-head { gap: 5px; }
  .game-host[data-game="pokemon"] .pk-bag-head .pk-pt-btn { padding-inline: 7px; font-size: 12px; }
}
@media (max-height: 700px) {
  .game-host[data-game="pokemon"] .pk-bag-list { height: calc(var(--row) * 2); }
}
`;
