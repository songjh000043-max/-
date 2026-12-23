// Styles: The Pokémon detail. Injected with the other menu styles by `ensureMenuStyles()`.
export const PT_DETAIL_CSS = String.raw`
/* Champions stat card: icon + name | ▲/▼ + stat | orange EV bar | EV */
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
/* Move rows (PC: indigo bars · detail: neutral cards) */
.game-host[data-game="pokemon"] .pk-mvlist { display: grid; gap: 4px; }
.game-host[data-game="pokemon"] .pk-mvrow {
  position: relative;
  display: grid;
  grid-template-columns: auto auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 7px;
  min-height: 32px;
  padding: 0 0 0 6px;
  border-radius: 8px;
  overflow: hidden;
  font-size: 13px;
}
.game-host[data-game="pokemon"] .pk-mvrow:not(.is-drag) { grid-template-columns: auto minmax(0, 1fr) auto; }
.game-host[data-game="pokemon"] .pk-mvrow.is-empty { display: block; padding: 8px 10px; font-size: 12px; }
.game-host[data-game="pokemon"] .pk-mvrow-grip {
  width: 16px;
  align-self: stretch;
  display: grid;
  place-items: center;
  font-size: 12px;
  letter-spacing: -2px;
  opacity: 0.6;
  cursor: grab;
  touch-action: none;
}
.game-host[data-game="pokemon"] .pk-mvrow-main { min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
.game-host[data-game="pokemon"] .pk-mvrow-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-mvrow-meta { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; color: var(--muted); }
.game-host[data-game="pokemon"] .pk-mvrow-pp { align-self: stretch; min-width: 52px; display: flex; align-items: center; justify-content: center; gap: 4px; padding: 0 10px; font-weight: 700; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-mvrow-pp small { font-size: 10px; opacity: 0.7; }
.game-host[data-game="pokemon"] .pk-mvlist.is-pc .pk-mvrow { background: var(--pc-move, #6c69c7); color: #fff; }
.game-host[data-game="pokemon"] .pk-mvlist.is-pc .pk-mvrow-pp { background: var(--pc-move-pp, #5753b4); }
.game-host[data-game="pokemon"] .pk-mvlist.is-detail .pk-mvrow { min-height: 44px; background: var(--sub); border: 1px solid var(--line); color: var(--ink); }
.game-host[data-game="pokemon"] .pk-mvlist.is-detail .pk-mvrow-pp { border-left: 1px solid var(--line); }
.game-host[data-game="pokemon"] .pk-mvrow.is-drag { cursor: grab; }
.game-host[data-game="pokemon"] .pk-mvrow.is-dragging { opacity: 0.35; }
.game-host[data-game="pokemon"] .pk-modal .pk-mvrow.is-drop { outline: 2px solid #b8f235; outline-offset: -2px; box-shadow: 0 0 0 3px rgba(184, 242, 53, 0.35); }
/* Two-tone ability pill: [특성 | 맹화] */
.game-host[data-game="pokemon"] .pk-abil { display: flex; min-height: 30px; border-radius: 999px; overflow: hidden; font-size: 12.5px; font-weight: 700; color: #fff; }
.game-host[data-game="pokemon"] .pk-abil-k { flex: none; display: grid; place-items: center; padding: 0 16px 0 14px; background: #8c89df; clip-path: polygon(0 0, 100% 0, calc(100% - 9px) 100%, 0 100%); margin-right: -9px; position: relative; z-index: 1; }
.game-host[data-game="pokemon"] .pk-abil-v { flex: 1 1 auto; min-width: 0; display: grid; place-items: center; padding: 0 12px 0 18px; background: #635fc0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* Shared detail view (party summary + PC "상세 보기"): IV / EV table and moves */
.game-host[data-game="pokemon"] .pk-mdv { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-mdv-top { display: grid; grid-template-columns: 96px minmax(0, 1fr); gap: 12px; align-items: center; }
.game-host[data-game="pokemon"] .pk-mdv-sprite { width: 96px; height: 96px; display: grid; place-items: center; border-radius: 14px; background: var(--sub); }
.game-host[data-game="pokemon"] .pk-mdv-big { width: 88px; height: 88px; object-fit: contain; }
.game-host[data-game="pokemon"] .pk-mdv-id { min-width: 0; display: flex; flex-direction: column; gap: 5px; }
.game-host[data-game="pokemon"] .pk-mdv-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 16px; }
.game-host[data-game="pokemon"] .pk-mdv .pk-abil { align-self: flex-start; min-width: 180px; }
.game-host[data-game="pokemon"] .pk-ivev { display: grid; gap: 2px; padding: 6px 8px; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); }
.game-host[data-game="pokemon"] .pk-ivev-row {
  display: grid;
  grid-template-columns: minmax(70px, 0.9fr) 44px 56px minmax(0, 1fr) minmax(0, 1fr);
  align-items: center;
  gap: 8px;
  min-height: 26px;
  font-size: 12px;
}
.game-host[data-game="pokemon"] .pk-ivev-row.is-head { min-height: 20px; font-size: 10.5px; font-weight: 700; color: var(--muted); }
.game-host[data-game="pokemon"] .pk-ivev-row.is-head > :nth-child(2),
.game-host[data-game="pokemon"] .pk-ivev-row.is-head > :nth-child(3) { text-align: right; }
.game-host[data-game="pokemon"] .pk-ivev-h { display: flex; flex-direction: column; line-height: 1.15; min-width: 0; white-space: nowrap; }
.game-host[data-game="pokemon"] .pk-ivev-h small { font-size: 9.5px; font-weight: 600; opacity: 0.8; }
.game-host[data-game="pokemon"] .pk-ivev-base { text-align: right; font-weight: 650; font-variant-numeric: tabular-nums; color: var(--ink); }
.game-host[data-game="pokemon"] .pk-ivev-base.is-high { font-weight: 850; }
.game-host[data-game="pokemon"] .pk-ivev-base.is-low { color: var(--muted); }
.game-host[data-game="pokemon"] .pk-ivev-row:not(.is-head) + .pk-ivev-row { border-top: 1px solid var(--line); }
.game-host[data-game="pokemon"] .pk-ivev-label { display: flex; align-items: center; gap: 6px; min-width: 0; white-space: nowrap; font-weight: 650; }
.game-host[data-game="pokemon"] .pk-ivev-label .pk-stat-ico { flex: none; color: #6763c2; }
.game-host[data-game="pokemon"] .pk-ivev-val { display: flex; align-items: center; justify-content: flex-end; gap: 3px; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-ivev .pk-nat.is-up { color: #e2508d; }
.game-host[data-game="pokemon"] .pk-ivev .pk-nat.is-down { color: #13a8c2; }
.game-host[data-game="pokemon"] .pk-ivev-cell { display: grid; grid-template-columns: 26px auto minmax(0, 1fr); align-items: center; gap: 4px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-ivev-cell:not(:has(.pk-iv-v)) { grid-template-columns: 26px minmax(0, 1fr); }
.game-host[data-game="pokemon"] .pk-ivev-num { text-align: right; font-weight: 700; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-iv-num.is-max { color: #c99a06; }
.game-host[data-game="pokemon"] .pk-iv-v { padding: 0 4px; border-radius: 4px; background: linear-gradient(180deg, #ffe27a, #f2b705); color: #5a3d00; font-size: 9.5px; font-weight: 900; line-height: 14px; }
.game-host[data-game="pokemon"] .pk-ivev-bar { position: relative; height: 6px; border-radius: 3px; background: var(--sub); overflow: hidden; box-shadow: inset 0 0 0 1px var(--line); }
.game-host[data-game="pokemon"] .pk-ivev-bar > span { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 3px; }
.game-host[data-game="pokemon"] .pk-ivev-bar.is-iv > span { background: linear-gradient(90deg, #3fd0c9, #5fe3b0); }
.game-host[data-game="pokemon"] .pk-ivev-bar.is-ev > span { background: #ff9922; }
.game-host[data-game="pokemon"] .pk-ivev-total { display: flex; justify-content: flex-end; gap: 14px; padding-top: 4px; font-size: 11px; color: var(--muted); font-variant-numeric: tabular-nums; }
@container pk-modal (max-width: 600px) {
  .game-host[data-game="pokemon"] .pk-modal .pk-mdv-top { grid-template-columns: 72px minmax(0, 1fr); gap: 10px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-mdv-sprite { width: 72px; height: 72px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-mdv-big { width: 66px; height: 66px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-ivev-row { grid-template-columns: minmax(50px, 0.8fr) 30px 40px minmax(0, 1fr) minmax(0, 1fr); gap: 4px; font-size: 11.5px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-ivev { padding: 6px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-ivev-cell { grid-template-columns: 22px minmax(0, 1fr); }
  .game-host[data-game="pokemon"] .pk-modal .pk-ivev-cell:has(.pk-iv-v) { grid-template-columns: 22px auto minmax(0, 1fr); }
  .game-host[data-game="pokemon"] .pk-modal .pk-ivev-h small { display: none; }
  .game-host[data-game="pokemon"] .pk-modal .pk-ivev-label .pk-stat-ico { display: none; }
  .game-host[data-game="pokemon"] .pk-modal .pk-ivev-total { flex-wrap: wrap; gap: 2px 12px; }
}
/* ------------- Unified Pokémon detail (party 상세보기 = PC 상세 보기) ------------- */
/* The layer sits on the modal backdrop (full viewport height), above the party modal or the PC. */
.game-host[data-game="pokemon"] .pk-pkd-layer { z-index: 5; padding: 12px; background: rgba(16, 22, 18, 0.28); }
.game-host[data-game="pokemon"] .pk-pkd-layer .pk-pcx-layer-card {
  width: min(640px, 100%);
  max-height: min(100%, 860px);
  container-type: inline-size;
  container-name: pk-detail;
}
.game-host[data-game="pokemon"] .pk-pkd-layer > .pk-notice { z-index: 6; }
.game-host[data-game="pokemon"] .pk-mdv-meters { display: grid; gap: 4px; }
.game-host[data-game="pokemon"] .pk-mdv-meter { display: grid; grid-template-columns: 30px minmax(0, 1fr) auto; align-items: center; gap: 6px; font-size: 11px; }
.game-host[data-game="pokemon"] .pk-mdv-meter-k { font-weight: 800; color: var(--muted); }
.game-host[data-game="pokemon"] .pk-mdv-meter-v { color: var(--muted); font-variant-numeric: tabular-nums; white-space: nowrap; }
.game-host[data-game="pokemon"] .pk-mdv-facts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
.game-host[data-game="pokemon"] .pk-mdv-fact {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 2px 8px;
  min-width: 0;
  padding: 7px 10px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--surface);
  font-size: 12px;
  word-break: keep-all;
}
.game-host[data-game="pokemon"] .pk-mdv-fact.is-wide { grid-column: 1 / -1; }
.game-host[data-game="pokemon"] .pk-mdv-fact > span:first-child { flex: none; min-width: 40px; color: var(--muted); font-size: 11px; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-mdv-fact > small { flex-basis: 100%; font-size: 11px; line-height: 1.4; }
.game-host[data-game="pokemon"] .pk-mdv-marks { display: flex; flex-wrap: wrap; gap: 4px; }
.game-host[data-game="pokemon"] .pk-mdv-mark {
  width: 28px;
  height: 26px;
  min-height: 0;
  padding: 0;
  display: grid;
  place-items: center;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--sub);
  color: var(--muted);
  font-size: 13px;
  line-height: 1;
  cursor: pointer;
}
.game-host[data-game="pokemon"] .pk-mdv-mark.is-on { background: #635fc0; border-color: #635fc0; color: #fff; }
.game-host[data-game="pokemon"] .pk-mdv-mark:disabled { cursor: default; opacity: 0.6; }
.game-host[data-game="pokemon"] .pk-mdv-held { display: flex; flex-direction: column; gap: 6px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); }
.game-host[data-game="pokemon"] .pk-mdv-held-row { display: flex; align-items: center; gap: 8px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-mdv-held-text { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 1px; font-size: 12.5px; }
.game-host[data-game="pokemon"] .pk-mdv-held-text .pk-xs { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.game-host[data-game="pokemon"] .pk-mdv-bag { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 4px; max-height: 148px; overflow-y: auto; scrollbar-width: thin; }
.game-host[data-game="pokemon"] .pk-mdv-bagrow {
  display: grid;
  grid-template-columns: 22px minmax(0, 1fr) auto;
  align-items: center;
  gap: 6px;
  min-height: 34px;
  padding: 3px 8px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--sub);
  color: var(--ink);
  font: inherit;
  font-size: 12px;
  text-align: left;
  cursor: pointer;
}
.game-host[data-game="pokemon"] .pk-mdv-bagrow > span:nth-child(2) { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.game-host[data-game="pokemon"] .pk-mdv-bagrow:hover { border-color: var(--ink); }
.game-host[data-game="pokemon"] .pk-mdv.is-egg { align-items: center; }
.game-host[data-game="pokemon"] .pk-mdv-egg { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 10px 4px; text-align: center; }
.game-host[data-game="pokemon"] .pk-mdv-sprite.is-egg { width: 112px; height: 112px; }
.game-host[data-game="pokemon"] .pk-mdv-egg-line { margin: 0; font-size: 13.5px; font-weight: 650; word-break: keep-all; }
.game-host[data-game="pokemon"] .pk-mdv-egg-bar { width: min(240px, 80%); height: 7px; border-radius: 4px; background: var(--sub); overflow: hidden; box-shadow: inset 0 0 0 1px var(--line); }
.game-host[data-game="pokemon"] .pk-mdv-egg-bar > span { display: block; height: 100%; background: linear-gradient(90deg, #3fd0c9, #5fe3b0); }
@container pk-modal (max-width: 600px) {
  .game-host[data-game="pokemon"] .pk-modal .pk-mdv-facts { grid-template-columns: minmax(0, 1fr); }
  .game-host[data-game="pokemon"] .pk-modal .pk-mdv-bag { grid-template-columns: minmax(0, 1fr); }
}
@container pk-detail (max-width: 600px) {
  .game-host[data-game="pokemon"] .pk-pkd-layer .pk-mdv-top { grid-template-columns: 72px minmax(0, 1fr); gap: 10px; }
  .game-host[data-game="pokemon"] .pk-pkd-layer .pk-mdv-sprite:not(.is-egg) { width: 72px; height: 72px; }
  .game-host[data-game="pokemon"] .pk-pkd-layer .pk-mdv-sprite:not(.is-egg) .pk-mdv-big { width: 66px; height: 66px; }
  .game-host[data-game="pokemon"] .pk-pkd-layer .pk-mdv-facts { grid-template-columns: minmax(0, 1fr); }
  .game-host[data-game="pokemon"] .pk-pkd-layer .pk-mdv-bag { grid-template-columns: minmax(0, 1fr); }
  .game-host[data-game="pokemon"] .pk-pkd-layer .pk-ivev { padding: 6px; }
  .game-host[data-game="pokemon"] .pk-pkd-layer .pk-ivev-row { grid-template-columns: minmax(50px, 0.8fr) 30px 40px minmax(0, 1fr) minmax(0, 1fr); gap: 4px; font-size: 11.5px; }
  .game-host[data-game="pokemon"] .pk-pkd-layer .pk-ivev-label .pk-stat-ico { display: none; }
  .game-host[data-game="pokemon"] .pk-pkd-layer .pk-ivev-cell { grid-template-columns: 22px minmax(0, 1fr); }
  .game-host[data-game="pokemon"] .pk-pkd-layer .pk-ivev-cell:has(.pk-iv-v) { grid-template-columns: 22px auto minmax(0, 1fr); }
  .game-host[data-game="pokemon"] .pk-pkd-layer .pk-ivev-h small { display: none; }
  .game-host[data-game="pokemon"] .pk-pkd-layer .pk-ivev-total { flex-wrap: wrap; gap: 2px 12px; }
}
@container pk-modal (max-width: 440px) {
  .game-host[data-game="pokemon"] .pk-modal .pk-iv-v,
  .game-host[data-game="pokemon"] .pk-modal .pk-mvrow-pp small,
  .game-host[data-game="pokemon"] .pk-modal .pk-evcard-total,
  .game-host[data-game="pokemon"] .pk-modal .pk-ivev-row.is-head { font-size: 11px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-mvrow-meta,
  .game-host[data-game="pokemon"] .pk-modal .pk-mdv-held-text .pk-xs {
    white-space: normal;
    word-break: keep-all;
    overflow: visible;
  }
}
@container pk-detail (max-width: 440px) {
  .game-host[data-game="pokemon"] .pk-iv-v,
  .game-host[data-game="pokemon"] .pk-mvrow-pp small,
  .game-host[data-game="pokemon"] .pk-evcard-total,
  .game-host[data-game="pokemon"] .pk-ivev-row.is-head { font-size: 11px; }
  .game-host[data-game="pokemon"] .pk-mvrow-meta,
  .game-host[data-game="pokemon"] .pk-mdv-held-text .pk-xs {
    white-space: normal;
    word-break: keep-all;
    overflow: visible;
  }
}
/* 기술 떠올리기 under the detail view's move list. */
.game-host[data-game="pokemon"] .pk-mdv-remind { display: grid; gap: 8px; }
.game-host[data-game="pokemon"] .pk-mdv-remind > .pk-btn { justify-self: start; }
`;
