// Styles: 재효의 PC. Injected with the other menu styles by `ensureMenuStyles()`.
export const PT_PC_CSS = String.raw`
/* ------------------ PC (재효의 PC · Champions style) ------------------ */
/* Lavender crystal backdrop, indigo bars, white rounded tiles. No wallpapers, no frame art. */
.game-host[data-game="pokemon"] .pk-modal.pk-pcx-modal {
  --pc-bg: #eef0fa;
  --pc-ink: #2c2a5e;
  --pc-muted: #6f6ca8;
  --pc-line: rgba(99, 95, 192, 0.2);
  --pc-indigo: #635fc0;
  --pc-indigo2: #5753b4;
  --pc-head: #6763c2;
  --pc-ev: #5c59b6;
  --pc-move: #6c69c7;
  --pc-move-pp: #5753b4;
  --pc-slate: #2f3346;
  --pc-tile: #ffffff;
  --pc-tile-sub: #f4f5fd;
  --pc-tile-shadow: 0 2px 6px rgba(76, 72, 168, 0.14), 0 0 0 1px rgba(99, 95, 192, 0.06);
  --pc-party: linear-gradient(180deg, #a19ee9 0%, #8682da 100%);
  --pc-glass: rgba(255, 255, 255, 0.55);
  --pc-facet-a: rgba(255, 255, 255, 0.72);
  --pc-facet-b: rgba(205, 209, 244, 0.55);
  --pc-lattice: rgba(255, 255, 255, 0.32);
  width: min(1080px, 100%);
  height: min(90dvh, 760px);
  max-height: min(90dvh, 760px);
  border-color: var(--pc-line);
  color: var(--pc-ink);
  background-color: var(--pc-bg);
  background-image:
    linear-gradient(152deg, var(--pc-facet-a) 0 16%, transparent 16.1%),
    linear-gradient(208deg, var(--pc-facet-b) 0 20%, transparent 20.1%),
    linear-gradient(332deg, var(--pc-facet-b) 0 14%, transparent 14.1%),
    linear-gradient(28deg, var(--pc-facet-a) 0 18%, transparent 18.1%),
    repeating-linear-gradient(60deg, var(--pc-lattice) 0 1px, transparent 1px 52px),
    repeating-linear-gradient(-60deg, var(--pc-lattice) 0 1px, transparent 1px 52px);
}
html[data-theme="dark"] .game-host[data-game="pokemon"] .pk-modal.pk-pcx-modal {
  --pc-bg: #2f3044;
  --pc-ink: #e7e6f8;
  --pc-muted: #aeacd6;
  --pc-line: rgba(196, 194, 255, 0.16);
  --pc-indigo: #514ea0;
  --pc-indigo2: #47448f;
  --pc-head: #55529f;
  --pc-ev: #47448c;
  --pc-move: #534f9e;
  --pc-move-pp: #45428a;
  --pc-slate: #1f2133;
  --pc-tile: #3d3f58;
  --pc-tile-sub: #383a52;
  --pc-tile-shadow: 0 2px 6px rgba(0, 0, 0, 0.22), 0 0 0 1px rgba(196, 194, 255, 0.06);
  --pc-party: linear-gradient(180deg, #4f4c98 0%, #403d80 100%);
  --pc-glass: rgba(255, 255, 255, 0.06);
  --pc-facet-a: rgba(255, 255, 255, 0.05);
  --pc-facet-b: rgba(150, 146, 230, 0.08);
  --pc-lattice: rgba(255, 255, 255, 0.035);
}
.game-host[data-game="pokemon"] .pk-pcx-modal .pk-modal-head { background: transparent; border-bottom-color: var(--pc-line); padding: 10px 14px; }
.game-host[data-game="pokemon"] .pk-pcx-modal .pk-modal-title { color: var(--pc-ink); }
.game-host[data-game="pokemon"] .pk-pcx-modal .pk-modal-sub { color: var(--pc-muted); }
.game-host[data-game="pokemon"] .pk-pcx-modal .pk-close-btn { background: var(--pc-glass); border-color: var(--pc-line); color: var(--pc-ink); }
.game-host[data-game="pokemon"] .pk-pcx-modal .pk-modal-body { padding: 10px 14px 14px; gap: 10px; }
.game-host[data-game="pokemon"] .pk-pcx-modal [hidden] { display: none !important; }
/* Top: mode tabs + [count / 540] */
.game-host[data-game="pokemon"] .pk-pcx-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; flex: none; }
.game-host[data-game="pokemon"] .pk-pcx-tabs { display: flex; gap: 2px; padding: 3px; border-radius: 999px; background: var(--pc-indigo); min-width: 0; max-width: 100%; overflow-x: auto; scrollbar-width: none; }
.game-host[data-game="pokemon"] .pk-pcx-tab {
  flex: none;
  min-height: 30px;
  padding: 4px 14px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: rgba(255, 255, 255, 0.85);
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.game-host[data-game="pokemon"] .pk-pcx-tab:hover { background: rgba(255, 255, 255, 0.14); }
.game-host[data-game="pokemon"] .pk-pcx-tab.is-active { background: var(--pc-tile); color: var(--pc-indigo2); }
html[data-theme="dark"] .game-host[data-game="pokemon"] .pk-pcx-tab.is-active { color: var(--pc-ink); }
.game-host[data-game="pokemon"] .pk-pcx-count {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 14px;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--pc-indigo2), var(--pc-indigo));
  color: #fff;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.game-host[data-game="pokemon"] .pk-pcx-count span { opacity: 0.82; font-weight: 600; }
.game-host[data-game="pokemon"] .pk-pcx-lock {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: none;
  padding: 10px 12px;
  border-radius: 14px;
  background: var(--pc-tile);
  box-shadow: var(--pc-tile-shadow);
}
/* Three columns: party | box | inspector */
.game-host[data-game="pokemon"] .pk-pcx {
  flex: 1 1 auto;
  min-height: 470px;
  display: grid;
  grid-template-columns: 184px minmax(0, 1fr) minmax(0, 312px);
  gap: 12px;
  align-items: stretch;
}
.game-host[data-game="pokemon"] .pk-pcx > * { min-height: 0; }
/* Party column */
.game-host[data-game="pokemon"] .pk-pcx-party {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 10px 12px;
  border-radius: 16px;
  background: var(--pc-party);
  overflow-y: auto;
  scrollbar-width: thin;
}
.game-host[data-game="pokemon"] .pk-pcx-party-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex: none;
  padding: 4px 12px;
  border-radius: 999px;
  background: var(--pc-tile);
  color: var(--pc-indigo2);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
html[data-theme="dark"] .game-host[data-game="pokemon"] .pk-pcx-party-head { color: var(--pc-ink); }
.game-host[data-game="pokemon"] .pk-pcx-party-slots { display: grid; gap: 9px; padding-top: 10px; }
.game-host[data-game="pokemon"] .pk-pcx-pslot {
  position: relative;
  min-width: 0;
  height: 60px;
  margin: 0;
  padding: 6px 6px 6px 10px;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 22px 46px;
  align-items: center;
  gap: 3px;
  border: 0;
  border-radius: 12px;
  background: var(--pc-tile);
  color: var(--pc-ink);
  box-shadow: var(--pc-tile-shadow);
  text-align: left;
  transition: background-color 120ms ease, box-shadow 120ms ease;
}
.game-host[data-game="pokemon"] .pk-pcx-pslot.is-empty { background: rgba(255, 255, 255, 0.22); box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.45); cursor: default; }
.game-host[data-game="pokemon"] .pk-pcx-pinfo { min-width: 0; align-self: start; display: flex; flex-direction: column; line-height: 1.3; }
.game-host[data-game="pokemon"] .pk-pcx-pname { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12.5px; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-pcx-plv { font-size: 10.5px; font-weight: 600; color: var(--pc-muted); }
.game-host[data-game="pokemon"] .pk-pcx-pheld {
  align-self: end;
  width: 22px;
  height: 22px;
  display: grid;
  place-items: center;
  color: rgba(99, 95, 192, 0.32);
  font-size: 22px;
  font-weight: 300;
  line-height: 1;
}
.game-host[data-game="pokemon"] .pk-pcx-pheld.is-on { border-radius: 7px; background: rgba(99, 95, 192, 0.1); }
.game-host[data-game="pokemon"] .pk-pcx-picon { position: relative; width: 46px; height: 46px; }
.game-host[data-game="pokemon"] .pk-pcx-pslot.is-selected {
  background: linear-gradient(90deg, #b8f235, #d5fb62);
  color: #22300a;
  box-shadow: 0 0 0 2px #eaff9e, 0 0 12px rgba(184, 242, 53, 0.7);
}
.game-host[data-game="pokemon"] .pk-pcx-pslot.is-selected .pk-pcx-plv { color: #415610; }
.game-host[data-game="pokemon"] .pk-pcx-pslot.is-selected .pk-pcx-pheld { color: rgba(40, 60, 10, 0.35); }
/* Yellow V pointer above the selected party card */
.game-host[data-game="pokemon"] .pk-pcx-pslot.is-selected::before {
  content: '';
  position: absolute;
  left: 50%;
  top: -13px;
  z-index: 2;
  width: 22px;
  height: 17px;
  transform: translateX(-50%);
  background: #f8d22a;
  clip-path: polygon(0 0, 33% 0, 50% 55%, 67% 0, 100% 0, 50% 100%);
  pointer-events: none;
}
/* Center column: pills, filter bar, box navigation, 5 × 6 tiles */
.game-host[data-game="pokemon"] .pk-pcx-main { min-width: 0; display: flex; flex-direction: column; gap: 8px; }
.game-host[data-game="pokemon"] .pk-pcx-pills { flex: none; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.game-host[data-game="pokemon"] .pk-pcx-pillwrap { position: relative; min-width: 0; display: flex; }
.game-host[data-game="pokemon"] .pk-pcx-pill {
  flex: 1 1 auto;
  width: 100%;
  min-width: 0;
  min-height: 34px;
  padding: 4px 16px;
  display: flex;
  align-items: center;
  gap: 10px;
  border: 0;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--pc-indigo2), var(--pc-indigo));
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
}
.game-host[data-game="pokemon"] .pk-pcx-pill-k { padding-right: 10px; border-right: 1px solid rgba(255, 255, 255, 0.4); }
.game-host[data-game="pokemon"] .pk-pcx-pill-v { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; text-align: left; }
.game-host[data-game="pokemon"] .pk-pcx-pill:hover,
.game-host[data-game="pokemon"] .pk-pcx-pill.is-open { filter: brightness(1.08); }
.game-host[data-game="pokemon"] .pk-pcx-pill.is-on { box-shadow: inset 0 0 0 2px #c6f24a; }
.game-host[data-game="pokemon"] .pk-pcx-sortmenu {
  position: absolute;
  left: 0;
  right: 0;
  top: calc(100% + 4px);
  z-index: 4;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  padding: 6px;
  border-radius: 14px;
  background: var(--pc-tile);
  box-shadow: 0 8px 22px rgba(60, 56, 150, 0.25);
}
.game-host[data-game="pokemon"] .pk-pcx-sortmenu button {
  min-height: 32px;
  border: 0;
  border-radius: 10px;
  background: rgba(99, 95, 192, 0.09);
  color: var(--pc-ink);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}
.game-host[data-game="pokemon"] .pk-pcx-sortmenu button:hover { background: var(--pc-indigo); color: #fff; }
.game-host[data-game="pokemon"] .pk-pcx-search {
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  border-radius: 14px;
  background: var(--pc-tile);
  box-shadow: var(--pc-tile-shadow);
}
.game-host[data-game="pokemon"] .pk-pcx-searchline { display: flex; align-items: center; gap: 6px; }
.game-host[data-game="pokemon"] .pk-pcx-searchline .pk-input { flex: 1 1 auto; min-width: 0; }
.game-host[data-game="pokemon"] .pk-pcx-search .pk-input,
.game-host[data-game="pokemon"] .pk-pcx-multi .pk-input { min-height: 32px; padding: 4px 10px; font-size: 12px; }
.game-host[data-game="pokemon"] .pk-pcx-filters { display: flex; flex-wrap: wrap; gap: 6px; }
.game-host[data-game="pokemon"] .pk-pcx-filters select { flex: 1 1 96px; width: auto; min-width: 0; }
.game-host[data-game="pokemon"] .pk-pcx-chip,
.game-host[data-game="pokemon"] .pk-pcx-found {
  flex: none;
  min-height: 30px;
  padding: 3px 12px;
  border: 1px solid var(--pc-line);
  border-radius: 999px;
  background: var(--pc-tile-sub);
  color: var(--pc-ink);
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
}
.game-host[data-game="pokemon"] .pk-pcx-found { background: var(--pc-indigo); border-color: var(--pc-indigo); color: #fff; }
.game-host[data-game="pokemon"] .pk-pcx-found:disabled { opacity: 0.55; cursor: default; }
.game-host[data-game="pokemon"] .pk-pcx-chip[aria-pressed="true"] { background: var(--pc-indigo); border-color: var(--pc-indigo); color: #fff; }
.game-host[data-game="pokemon"] .pk-pcx-navbar { flex: none; display: flex; align-items: center; gap: 6px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-pcx-title {
  flex: 1 1 auto;
  min-width: 0;
  height: 34px;
  display: flex;
  align-items: center;
  border-radius: 999px;
  background: var(--pc-tile);
  box-shadow: var(--pc-tile-shadow);
}
.game-host[data-game="pokemon"] .pk-pcx-nav {
  position: relative;
  flex: none;
  height: 100%;
  min-width: 36px;
  padding: 0 8px;
  border: 0;
  border-radius: 999px;
  background: none;
  color: var(--pc-indigo);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
html[data-theme="dark"] .game-host[data-game="pokemon"] .pk-pcx-nav { color: var(--pc-ink); }
.game-host[data-game="pokemon"] .pk-pcx-name {
  flex: 1 1 auto;
  min-width: 0;
  height: 100%;
  padding: 0 4px;
  border: 0;
  border-radius: 8px;
  background: none;
  color: var(--pc-ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: center;
  font-size: 14px;
  font-weight: 800;
  line-height: 34px;
}
.game-host[data-game="pokemon"] .pk-pcx-name small { font-size: 11px; font-weight: 600; color: var(--pc-muted); }
.game-host[data-game="pokemon"] button.pk-pcx-name { cursor: text; }
.game-host[data-game="pokemon"] button.pk-pcx-name:hover,
.game-host[data-game="pokemon"] .pk-pcx-nav:hover,
.game-host[data-game="pokemon"] .pk-pcx-nav:focus-visible { background: rgba(99, 95, 192, 0.1); outline: none; }
.game-host[data-game="pokemon"] input.pk-pcx-rename {
  flex: 1 1 auto;
  min-width: 0;
  width: 0;
  height: 26px;
  padding: 0 8px;
  border: 1px solid var(--pc-indigo);
  border-radius: 999px;
  background: var(--pc-tile);
  color: var(--pc-ink);
  font-size: 13px;
  font-weight: 700;
  text-align: center;
}
.game-host[data-game="pokemon"] .pk-pcx-boxn { flex: none; font-size: 11px; font-weight: 700; color: var(--pc-muted); font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-pcx-tool {
  flex: none;
  min-height: 34px;
  padding: 4px 12px;
  border: 0;
  border-radius: 999px;
  background: var(--pc-tile);
  color: var(--pc-indigo2);
  box-shadow: var(--pc-tile-shadow);
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
}
html[data-theme="dark"] .game-host[data-game="pokemon"] .pk-pcx-tool { color: var(--pc-ink); }
.game-host[data-game="pokemon"] .pk-pcx-tool.is-on { background: var(--pc-indigo); color: #fff; }
/* 18-box list (drop target too) */
.game-host[data-game="pokemon"] .pk-pcx-subwrap { flex: none; }
.game-host[data-game="pokemon"] .pk-pcx-sub { display: grid; gap: 5px; padding: 7px; border-radius: 14px; background: var(--pc-tile); box-shadow: var(--pc-tile-shadow); }
.game-host[data-game="pokemon"] .pk-pcx-boxes { grid-template-columns: repeat(6, minmax(0, 1fr)); }
.game-host[data-game="pokemon"] .pk-pcx-boxcell {
  position: relative;
  min-width: 0;
  padding: 4px 2px;
  display: flex;
  flex-direction: column;
  align-items: center;
  border: 0;
  border-radius: 10px;
  background: var(--pc-tile-sub);
  color: var(--pc-ink);
  line-height: 1.3;
  cursor: pointer;
}
.game-host[data-game="pokemon"] .pk-pcx-boxcell:hover { background: rgba(99, 95, 192, 0.12); }
.game-host[data-game="pokemon"] .pk-pcx-boxcell-name { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-pcx-boxcell-n { font-size: 10px; font-weight: 600; color: var(--pc-muted); font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-pcx-boxcell.is-full .pk-pcx-boxcell-n { color: var(--bad); }
.game-host[data-game="pokemon"] .pk-pcx-boxcell.is-on { background: var(--pc-indigo); color: #fff; }
.game-host[data-game="pokemon"] .pk-pcx-boxcell.is-on .pk-pcx-boxcell-n { color: rgba(255, 255, 255, 0.8); }
.game-host[data-game="pokemon"] .pk-pcx-boxcell.is-dim > * { opacity: 0.45; }
.game-host[data-game="pokemon"] .pk-pcx-hit {
  position: absolute;
  top: -4px;
  right: -3px;
  min-width: 16px;
  padding: 0 4px;
  border-radius: 8px;
  background: #f8d22a;
  color: #27304a;
  font-size: 10px;
  font-weight: 800;
  line-height: 16px;
  text-align: center;
}
/* The box: 5 columns × 6 rows of white rounded tiles */
.game-host[data-game="pokemon"] .pk-pcx-box {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  justify-content: center;
  padding: 10px;
  border-radius: 18px;
  background: var(--pc-glass);
  box-shadow: inset 0 0 0 1px var(--pc-line);
}
.game-host[data-game="pokemon"] .pk-pcx-grid {
  height: 100%;
  width: auto;
  max-width: 100%;
  aspect-ratio: 5 / 6;
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  grid-template-rows: repeat(6, minmax(0, 1fr));
  gap: 8px;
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
  border-radius: 12px;
  background: linear-gradient(180deg, var(--pc-tile), var(--pc-tile-sub));
  box-shadow: var(--pc-tile-shadow);
  cursor: default;
  transition: background-color 120ms ease, box-shadow 120ms ease;
}
.game-host[data-game="pokemon"] .pk-pcx-slot.is-empty { background: rgba(255, 255, 255, 0.4); box-shadow: inset 0 0 0 1px var(--pc-line); }
html[data-theme="dark"] .game-host[data-game="pokemon"] .pk-pcx-slot.is-empty { background: rgba(255, 255, 255, 0.04); }
.game-host[data-game="pokemon"] .pk-pcx-slot.is-filled,
.game-host[data-game="pokemon"] .pk-pcx-pslot.is-filled { cursor: pointer; }
.game-host[data-game="pokemon"] .pk-pcx-slot.is-filled:hover,
.game-host[data-game="pokemon"] .pk-pcx-slot.is-filled:focus-visible { box-shadow: 0 0 0 2px rgba(99, 95, 192, 0.45), var(--pc-tile-shadow); outline: none; }
.game-host[data-game="pokemon"] .pk-pcx-slot.is-selected,
.game-host[data-game="pokemon"] .pk-pcx-slot.is-selected:hover {
  background: linear-gradient(180deg, #d5fb62, #b8f235);
  box-shadow: 0 0 0 2px #eaff9e, 0 0 10px rgba(184, 242, 53, 0.7);
}
.game-host[data-game="pokemon"] .pk-pcx-slot.is-match { box-shadow: 0 0 0 2px #f8d22a, var(--pc-tile-shadow); }
.game-host[data-game="pokemon"] .pk-pcx-slot.is-miss > * { opacity: 0.25; }
.game-host[data-game="pokemon"] .pk-pcx-slot.is-picked,
.game-host[data-game="pokemon"] .pk-pcx-slot.is-picked:hover,
.game-host[data-game="pokemon"] .pk-pcx-pslot.is-picked {
  background: linear-gradient(180deg, #fff3a8, #ffe25c);
  box-shadow: 0 0 0 3px #f8d22a;
}
.game-host[data-game="pokemon"] .pk-pcx-icon { display: block; width: 86%; height: 86%; min-height: 0; object-fit: contain; }
.game-host[data-game="pokemon"] .pk-pcx-picon .pk-pcx-icon { width: 100%; height: 100%; }
.game-host[data-game="pokemon"] .pk-pcx-slot.is-dim .pk-pcx-icon { opacity: 0.5; }
.game-host[data-game="pokemon"] .pk-pcx-grid.is-item .pk-pcx-slot:not(.is-drag) .pk-pcx-icon { opacity: 0.4; }
.game-host[data-game="pokemon"] .pk-pcx-lv { position: absolute; right: 6px; bottom: 3px; font-size: 9.5px; font-weight: 800; line-height: 1; color: var(--pc-muted); font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-pcx-badges { position: absolute; left: 4px; top: 4px; display: flex; align-items: center; gap: 2px; pointer-events: none; }
.game-host[data-game="pokemon"] .pk-pcx-shiny { font-size: 11px; line-height: 1; color: #f2b705; text-shadow: 0 0 2px rgba(120, 80, 0, 0.35); }
.game-host[data-game="pokemon"] .pk-pcx-helddot { display: grid; place-items: center; padding: 1px; border-radius: 5px; background: rgba(99, 95, 192, 0.12); }
.game-host[data-game="pokemon"] .pk-pcx-markdot { font-size: 8px; line-height: 1; letter-spacing: 0.5px; color: var(--pc-indigo); }
.game-host[data-game="pokemon"] .pk-pcx-grid.is-item .pk-pcx-badges { left: 50%; top: 50%; transform: translate(-50%, -50%); }
.game-host[data-game="pokemon"] .pk-pcx-grid.is-item .pk-pcx-helddot { padding: 3px; background: var(--pc-tile); box-shadow: 0 0 0 1px var(--pc-line), 0 2px 4px rgba(60, 56, 150, 0.2); }
.game-host[data-game="pokemon"] .pk-pcx-grid.is-item .pk-pcx-helddot .pk-item-icon { width: 26px !important; height: 26px !important; }
.game-host[data-game="pokemon"] .pk-pcx-grid.is-item .pk-pcx-shiny,
.game-host[data-game="pokemon"] .pk-pcx-grid.is-item .pk-pcx-markdot { display: none; }
.game-host[data-game="pokemon"] .pk-pcx-multi {
  flex: none;
  display: grid;
  grid-template-columns: auto auto minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 6px;
  padding: 7px 8px;
  border-radius: 14px;
  background: var(--pc-tile);
  box-shadow: var(--pc-tile-shadow);
}
.game-host[data-game="pokemon"] .pk-pcx-multi-n { font-size: 12px; white-space: nowrap; }
/* Right column: the selected Pokémon */
.game-host[data-game="pokemon"] .pk-pcx-cardslot { display: flex; min-width: 0; overflow-y: auto; scrollbar-width: thin; border-radius: 14px; }
.game-host[data-game="pokemon"] .pk-pcx-card { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 7px; }
.game-host[data-game="pokemon"] .pk-pcx-card-empty { padding: 14px 8px; border-radius: 12px; background: var(--pc-glass); color: var(--pc-muted); text-align: center; font-size: 12px; word-break: keep-all; }
.game-host[data-game="pokemon"] .pk-pcx-ihead {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 38px;
  padding: 4px 6px 4px 10px;
  border-radius: 10px;
  background: var(--pc-head);
  color: #fff;
}
.game-host[data-game="pokemon"] .pk-pcx-ihead .pk-ball-mark { flex: none; }
.game-host[data-game="pokemon"] .pk-pcx-monname { min-width: 0; flex: 0 1 auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 15px; }
.game-host[data-game="pokemon"] .pk-pcx-ihead > span[aria-label] { flex: none; padding: 0 5px; border-radius: 6px; background: rgba(255, 255, 255, 0.92); line-height: 1.35; }
.game-host[data-game="pokemon"] .pk-pcx-ishiny { color: #f8d22a !important; background: transparent !important; font-size: 15px; }
.game-host[data-game="pokemon"] .pk-pcx-marks { margin-left: auto; display: flex; gap: 0; flex: none; }
.game-host[data-game="pokemon"] .pk-pcx-mark {
  width: 22px;
  height: 26px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: none;
  color: rgba(255, 255, 255, 0.35);
  font-size: 13px;
  line-height: 1;
  cursor: pointer;
}
.game-host[data-game="pokemon"] .pk-pcx-mark:hover:not(:disabled) { background: rgba(255, 255, 255, 0.14); }
.game-host[data-game="pokemon"] .pk-pcx-mark:disabled { opacity: 1; cursor: default; }
.game-host[data-game="pokemon"] .pk-pcx-mark.is-on { color: #fff; text-shadow: 0 0 6px rgba(213, 251, 98, 0.9); }
.game-host[data-game="pokemon"] .pk-pcx-isub { display: flex; flex-direction: column; gap: 5px; padding: 0 2px; }
.game-host[data-game="pokemon"] .pk-pcx-isub-line { display: flex; align-items: baseline; gap: 4px 8px; flex-wrap: wrap; font-size: 12px; }
.game-host[data-game="pokemon"] .pk-pcx-species { font-size: 14px; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-pcx-ilv { font-weight: 800; color: var(--pc-indigo); }
html[data-theme="dark"] .game-host[data-game="pokemon"] .pk-pcx-ilv { color: #c9c7ff; }
.game-host[data-game="pokemon"] .pk-pcx-inature { color: var(--pc-muted); font-weight: 600; }
.game-host[data-game="pokemon"] .pk-pcx-iwhere { margin-left: auto; font-size: 11px; color: var(--pc-muted); }
.game-host[data-game="pokemon"] .pk-pcx-itypes { display: flex; gap: 6px; flex-wrap: wrap; }
.game-host[data-game="pokemon"] .pk-pcx-card .pk-typebadge { background: var(--pc-slate); }
/* Held item + actions */
.game-host[data-game="pokemon"] .pk-pcx-heldbox { display: flex; flex-direction: column; gap: 5px; padding: 7px 8px; border-radius: 12px; background: var(--pc-tile); box-shadow: var(--pc-tile-shadow); }
.game-host[data-game="pokemon"] .pk-pcx-held { display: flex; align-items: center; gap: 6px; min-height: 30px; }
.game-host[data-game="pokemon"] .pk-pcx-held-name { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-pcx-held-eff { color: var(--pc-muted); line-height: 1.4; }
.game-host[data-game="pokemon"] .pk-pcx-bag { max-height: 220px; overflow-y: auto; display: grid; gap: 4px; align-content: start; }
.game-host[data-game="pokemon"] .pk-pcx-bagrow {
  display: grid;
  grid-template-columns: 22px minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
  min-height: 34px;
  padding: 4px 8px;
  border: 0;
  border-radius: 9px;
  background: var(--pc-tile-sub);
  color: var(--pc-ink);
  font-size: 12px;
  text-align: left;
  cursor: pointer;
}
.game-host[data-game="pokemon"] .pk-pcx-bagrow:hover { background: rgba(99, 95, 192, 0.14); }
.game-host[data-game="pokemon"] .pk-pcx-bagrow .pk-muted { color: var(--pc-muted); }
.game-host[data-game="pokemon"] .pk-pcx-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.game-host[data-game="pokemon"] .pk-pcx-act {
  min-width: 0;
  min-height: 32px;
  padding: 4px 8px;
  border: 0;
  border-radius: 999px;
  background: var(--pc-tile);
  color: var(--pc-indigo2);
  box-shadow: var(--pc-tile-shadow);
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
}
html[data-theme="dark"] .game-host[data-game="pokemon"] .pk-pcx-act { color: var(--pc-ink); }
.game-host[data-game="pokemon"] .pk-pcx-act:hover:not(:disabled) { background: var(--pc-tile-sub); }
.game-host[data-game="pokemon"] .pk-pcx-act:disabled { opacity: 0.5; cursor: not-allowed; }
.game-host[data-game="pokemon"] .pk-pcx-act.is-primary,
.game-host[data-game="pokemon"] .pk-pcx-act.is-on { background: var(--pc-indigo); color: #fff; }
.game-host[data-game="pokemon"] .pk-pcx-act.is-danger { color: var(--bad); }
/* Layers inside the PC: release confirmation, "상세 보기" */
.game-host[data-game="pokemon"] .pk-pcx-confirm {
  position: absolute;
  inset: 0;
  z-index: 4;
  display: grid;
  place-items: center;
  padding: 16px;
  background: rgba(30, 28, 70, 0.45);
}
.game-host[data-game="pokemon"] .pk-pcx-confirm-card {
  width: min(320px, 100%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 18px 16px 14px;
  border: 1px solid var(--line);
  border-radius: 16px;
  background: var(--surface);
  text-align: center;
  word-break: keep-all;
}
.game-host[data-game="pokemon"] .pk-pcx-confirm-mons { display: flex; justify-content: center; }
.game-host[data-game="pokemon"] .pk-pcx-confirm-mon { width: 44px; height: 44px; object-fit: contain; }
.game-host[data-game="pokemon"] .pk-pcx-confirm-btns { width: 100%; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 4px; }
.game-host[data-game="pokemon"] .pk-pcx-layer { z-index: 3; }
.game-host[data-game="pokemon"] .pk-pcx-layer-card {
  width: min(560px, 100%);
  max-height: 100%;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border: 1px solid var(--line);
  border-radius: 16px;
  background: var(--surface);
  color: var(--ink);
  scrollbar-width: thin;
}
.game-host[data-game="pokemon"] .pk-pcx-slot.is-dragging > *,
.game-host[data-game="pokemon"] .pk-pcx-pslot.is-dragging > * { opacity: 0.3; }
.game-host[data-game="pokemon"] .pk-pcx-box .is-drop { background: #c9f7d6; outline-color: #1f8f4a; }
.game-host[data-game="pokemon"] .pk-pcx-box .is-nodrop { background: #fbd0d0; outline-color: #b53a3a; }
@container pk-modal (max-width: 759px) {
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx { flex: none; min-height: 0; grid-template-columns: minmax(0, 1fr); gap: 10px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-party { overflow: visible; padding: 8px 8px 10px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-party-slots { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px 6px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-pslot { height: 54px; padding: 4px 4px 4px 8px; grid-template-columns: minmax(0, 1fr) 40px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-pheld { display: none; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-picon { width: 40px; height: 40px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-main { width: min(100%, 460px); justify-self: center; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-box { flex: none; padding: 8px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-grid { width: 100%; height: auto; aspect-ratio: auto; grid-template-rows: none; gap: 6px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-slot { aspect-ratio: 1; border-radius: 10px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-cardslot { overflow: visible; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-navbar { flex-wrap: wrap; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-title { flex-basis: 100%; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-boxn { margin-right: auto; }
}
@container pk-modal (max-width: 600px) {
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-multi { grid-template-columns: auto minmax(0, 1fr) auto; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-multi > select { grid-column: 1 / -1; grid-row: 2; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-multi-n { grid-column: 1 / 3; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-multi > [data-pk-pc="multi-move"] { grid-column: 1 / 3; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-tab { padding-inline: 10px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-confirm { padding: 8px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-layer-card { padding: 10px; }
}
/* ------------------------------------------------------------------ */
/* Phone scroll stability + compact buttons.                           */
/* The site's phone rule 'button { min-height: 44px }' must not        */
/* stretch the game's small fixed-size buttons, and swapping the       */
/* controls must never shorten the page (that makes Safari jump up).   */
/* ------------------------------------------------------------------ */
.game-host[data-game="pokemon"] .pk-pcx-mark,
.game-host[data-game="pokemon"] .pk-pcx-nav,
.game-host[data-game="pokemon"] .pk-pcx-name {
  min-height: 0;
}
.game-host[data-game="pokemon"] .pk-pcx-card.is-egg { align-items: stretch; }
.game-host[data-game="pokemon"] .pk-pcx-eggart { display: grid; place-items: center; height: 96px; border-radius: 12px; background: var(--pc-glass); }
.game-host[data-game="pokemon"] .pk-pcx-eggimg { width: 80px; height: 80px; object-fit: contain; }
.game-host[data-game="pokemon"] .pk-pcx-eggline { text-align: center; word-break: keep-all; }
@container pk-modal (max-width: 440px) {
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-party-slots { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-pname { font-size: 13px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-plv { font-size: 11px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-pill { padding: 4px 10px; gap: 6px; font-size: 12.5px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-pill-k { padding-right: 6px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-lv,
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-boxcell-n,
  .game-host[data-game="pokemon"] .pk-modal .pk-pcx-hit { font-size: 11px; }
}
@container pk-detail (max-width: 440px) {
  .game-host[data-game="pokemon"] .pk-pcx-layer-card > * { word-break: keep-all; overflow-wrap: break-word; }
}
.game-host[data-game="pokemon"] .pk-evcard { display: flex; flex-direction: column; padding: 3px 0; border-radius: 10px; background: var(--pc-ev, #5c59b6); color: #fff; overflow: hidden; }
.game-host[data-game="pokemon"] .pk-evrow {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 54px minmax(48px, 1.1fr) 28px;
  align-items: center;
  gap: 6px;
  min-height: 25px;
  padding: 0 10px;
  font-size: 12px;
}
.game-host[data-game="pokemon"] .pk-evrow:nth-child(even) { background: rgba(255, 255, 255, 0.07); }
.game-host[data-game="pokemon"] .pk-evrow-label { display: flex; align-items: center; gap: 6px; min-width: 0; white-space: nowrap; overflow: hidden; font-weight: 600; }
.game-host[data-game="pokemon"] .pk-evrow-label .pk-stat-ico { flex: none; opacity: 0.9; }
.game-host[data-game="pokemon"] .pk-evrow-val { display: flex; align-items: center; justify-content: flex-end; gap: 3px; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-evbar { position: relative; height: 7px; border-radius: 2px; background: rgba(20, 18, 64, 0.42); overflow: hidden; }
.game-host[data-game="pokemon"] .pk-evbar-fill { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 2px; background: #ff9922; }
.game-host[data-game="pokemon"] .pk-evrow-ev { text-align: right; font-weight: 700; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-evcard-total { padding: 3px 10px 2px; text-align: right; font-size: 10.5px; opacity: 0.8; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-mvlist.is-pc .pk-mvrow { background: var(--pc-move, #6c69c7); color: #fff; }
.game-host[data-game="pokemon"] .pk-mvlist.is-pc .pk-mvrow-pp { background: var(--pc-move-pp, #5753b4); }
.game-host[data-game="pokemon"] .pk-abil { display: flex; min-height: 30px; border-radius: 999px; overflow: hidden; font-size: 12.5px; font-weight: 700; color: #fff; }
.game-host[data-game="pokemon"] .pk-abil-k { flex: none; display: grid; place-items: center; padding: 0 16px 0 14px; background: #8c89df; clip-path: polygon(0 0, 100% 0, calc(100% - 9px) 100%, 0 100%); margin-right: -9px; position: relative; z-index: 1; }
.game-host[data-game="pokemon"] .pk-abil-v { flex: 1 1 auto; min-width: 0; display: grid; place-items: center; padding: 0 12px 0 18px; background: #635fc0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.game-host[data-game="pokemon"] .pk-mdv .pk-abil { align-self: flex-start; min-width: 180px; }
@container pk-modal (max-width: 440px) {
  .game-host[data-game="pokemon"] .pk-modal .pk-evcard-total { font-size: 11px; }
}
@container pk-detail (max-width: 440px) {
  .game-host[data-game="pokemon"] .pk-evcard-total { font-size: 11px; }
}
`;
