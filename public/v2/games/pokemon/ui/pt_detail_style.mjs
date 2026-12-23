// Styles: The Pokémon detail. Injected with the other menu styles by `ensureMenuStyles()`.
export const PT_DETAIL_CSS = String.raw`
/* Layer over the party modal or the PC (it sits on the modal backdrop, so it has the full viewport height) */
.game-host[data-game="pokemon"] .pk-pkd-layer.pk-pcx-layer {
  position: absolute;
  inset: 0;
  z-index: 5;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 10px;
  background: rgba(12, 24, 32, 0.6);
}
.game-host[data-game="pokemon"] .pk-pkd-layer > .pk-notice { z-index: 6; }
.game-host[data-game="pokemon"] .pk-pkd-layer.pk-pcx-layer > .pk-pcx-layer-card {
  container-type: inline-size;
  container-name: pk-detail;
  position: relative;
  display: block;
  width: min(1060px, 100%);
  max-height: 100%;
  margin: 0;
  padding: 0;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  overflow-anchor: none;
  border: 2px solid #182c38;
  border-radius: 8px;
  background: #b8c8cc;
  box-shadow: inset 0 0 0 2px #88a8b8, 0 8px 24px rgba(8, 20, 28, 0.45);
  color: #283038;
  font-size: 13px;
  line-height: 1.4;
  text-align: left;
  word-break: keep-all;
  overflow-wrap: anywhere;
}

/* Title bar: cyan on the left, slanted cut, dark slate */
.game-host[data-game="pokemon"] .pk-mdv-head {
  --cut: min(46%, 380px);
  position: sticky;
  top: 0;
  z-index: 3;
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 48px;
  padding: 4px 8px 4px 10px;
  border-bottom: 2px solid #182c38;
  background:
    linear-gradient(180deg, transparent 50%, rgba(8, 20, 28, 0.22) 50%),
    linear-gradient(115deg, #4898b8 0 var(--cut), #a8e0f0 var(--cut) calc(var(--cut) + 3px), #3c5468 calc(var(--cut) + 3px) calc(var(--cut) + 14px), #2c3c4c calc(var(--cut) + 14px));
  color: #fff;
  text-shadow: 1px 1px 0 #10202c, 1px 0 0 #10202c, 0 1px 0 #10202c;
}
.game-host[data-game="pokemon"] .pk-mdv-head > .pk-pt-ball { margin-right: -2px; }
.game-host[data-game="pokemon"] .pk-mdv-title { flex: 1 1 auto; min-width: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 1px 7px; }
.game-host[data-game="pokemon"] .pk-mdv-name { min-width: 0; font-size: 17px; line-height: 1.2; }
.game-host[data-game="pokemon"] .pk-mdv-lv { font-size: 14px; font-weight: 700; white-space: nowrap; }
.game-host[data-game="pokemon"] .pk-mdv-head .pk-pt-gender { font-size: 16px; }
.game-host[data-game="pokemon"] .pk-mdv-head .pk-pt-gender.is-m { color: #98dcff; }
.game-host[data-game="pokemon"] .pk-mdv-head .pk-pt-gender.is-f { color: #ffb0b8; }
.game-host[data-game="pokemon"] .pk-mdv-tabs { flex: none; display: flex; gap: 3px; }
.game-host[data-game="pokemon"] .pk-mdv-tabs > i { width: 32px; height: 28px; background-size: 32px 640px; background-repeat: no-repeat; image-rendering: pixelated; }
.game-host[data-game="pokemon"] .pk-mdv-head > .pk-pt-btn { flex: none; min-width: 68px; border-radius: 18px; text-shadow: none; }

/* Page: one column, two side by side when there is room */
.game-host[data-game="pokemon"] .pk-mdv {
  display: grid;
  gap: 8px;
  padding: 8px;
  background: repeating-linear-gradient(180deg, #c4d2d4 0 16px, #b8c8cc 16px 32px);
}
.game-host[data-game="pokemon"] .pk-mdv-col { display: grid; align-content: start; gap: 8px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-mdv-card { min-width: 0; border: 2px solid #283c48; border-radius: 6px; background: #f8f8f8; box-shadow: 0 0 0 1px #f0f8f8; overflow: hidden; }
.game-host[data-game="pokemon"] .pk-mdv p { margin: 0; }
.game-host[data-game="pokemon"] .pk-mdv-bar {
  --a: #5880a0;
  --b: #486c88;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0 12px;
  min-height: 28px;
  padding: 2px 10px;
  border-bottom: 2px solid #283c48;
  background: linear-gradient(180deg, var(--a) 50%, var(--b) 50%);
  color: #fff;
  text-shadow: 1px 1px 0 rgba(8, 24, 24, 0.7);
}
.game-host[data-game="pokemon"] .pk-mdv-bar > h3 { margin: 0; color: inherit; font-size: 14px; font-weight: 700; letter-spacing: 0; line-height: 1.4; }
.game-host[data-game="pokemon"] .is-stats > .pk-mdv-bar { --a: #388870; --b: #2c745e; }
.game-host[data-game="pokemon"] .is-moves > .pk-mdv-bar { --a: #b85048; --b: #a4443c; }
.game-host[data-game="pokemon"] .is-egg > .pk-mdv-bar { --a: #388870; --b: #2c745e; }
.game-host[data-game="pokemon"] .pk-mdv-hint { font-size: 12px; font-weight: 600; }

/* Portrait */
.game-host[data-game="pokemon"] .pk-mdv-stage {
  position: relative;
  display: grid;
  place-items: center;
  height: 176px;
  margin: 5px;
  border: 2px solid #405868;
  box-shadow: 0 0 0 2px #fff, 0 0 0 3px #405868;
  background: repeating-linear-gradient(180deg, #c8eef8 0 8px, #b4e4f4 8px 16px);
}
.game-host[data-game="pokemon"] .pk-mdv-stage::before {
  content: "";
  position: absolute;
  left: 50%;
  bottom: 12px;
  width: 112px;
  height: 20px;
  margin-left: -56px;
  border-radius: 50%;
  background: #7cb4c8;
}
.game-host[data-game="pokemon"] .pk-mdv-big { position: relative; width: 160px; height: 160px; object-fit: contain; }
.game-host[data-game="pokemon"] .pk-mdv-no { display: flex; flex-wrap: wrap; align-items: center; gap: 5px 6px; padding: 5px 8px 6px; font-size: 12px; }
.game-host[data-game="pokemon"] .pk-mdv-no > strong { margin-right: 2px; font-size: 14px; }
.game-host[data-game="pokemon"] .pk-mdv-no > span:last-child:not(.pk-pt-type) { margin-left: auto; color: #485868; }
.game-host[data-game="pokemon"] .pk-mdv-marks { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); border-top: 2px solid #283c48; background: #547888; }
.game-host[data-game="pokemon"] .pk-mdv-mark {
  min-width: 0;
  min-height: 36px;
  margin: 0;
  padding: 0;
  border: 0;
  border-right: 1px solid #3c5c6c;
  border-radius: 0;
  background: none;
  box-shadow: none;
  color: #dce8f0;
  font: inherit;
  font-size: 17px;
  line-height: 1;
  cursor: pointer;
  touch-action: manipulation;
}
.game-host[data-game="pokemon"] .pk-mdv-mark:last-child { border-right: 0; }
.game-host[data-game="pokemon"] .pk-mdv-mark.is-on { background: #f8f8f8; color: #c83838; box-shadow: inset 0 0 0 2px #f8d830; }
.game-host[data-game="pokemon"] .pk-mdv-mark:disabled { cursor: default; opacity: 1; }

/* Profile lines: label cell and cream value */
.game-host[data-game="pokemon"] .pk-mdv-exp { display: grid; gap: 2px; padding: 6px 8px; background: #405c70; color: #fff; font-size: 12px; font-weight: 600; text-align: right; }
.game-host[data-game="pokemon"] .pk-mdv-fact { display: grid; grid-template-columns: 62px minmax(0, 1fr); border-top: 1px solid #8ca4b0; font-size: 13px; }
.game-host[data-game="pokemon"] .pk-mdv-fact > span { display: flex; align-items: center; padding: 3px 8px; background: #547888; color: #fff; font-size: 12px; font-weight: 700; text-shadow: 1px 1px 0 #2c4454; }
.game-host[data-game="pokemon"] .pk-mdv-fact:nth-child(odd) > span { background: #486c7c; }
.game-host[data-game="pokemon"] .pk-mdv-fact > div { display: flex; flex-direction: column; justify-content: center; min-width: 0; min-height: 26px; padding: 3px 8px; background: #f8f4e4; }
.game-host[data-game="pokemon"] .pk-mdv-fact small { color: #505c64; font-size: 11px; }
.game-host[data-game="pokemon"] .pk-mdv-ribbon { display: inline-flex; align-items: center; gap: 3px; font-size: 12px; font-weight: 700; }

/* Held item */
.game-host[data-game="pokemon"] .pk-mdv-held { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; padding: 6px 8px; background: #f8f4e4; }
.game-host[data-game="pokemon"] .pk-mdv-held-row { flex: 1 1 170px; display: flex; align-items: center; gap: 8px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-mdv-held-icon { flex: none; display: grid; place-items: center; width: 34px; height: 34px; border: 2px solid #8c7c54; border-radius: 4px; background: #fff; color: #6c6450; }
.game-host[data-game="pokemon"] .pk-mdv-held-text { min-width: 0; display: flex; flex-direction: column; line-height: 1.35; }
.game-host[data-game="pokemon"] .pk-mdv-held-text > span { color: #505048; font-size: 11px; }
.game-host[data-game="pokemon"] .pk-mdv-held-btns { flex: none; display: flex; gap: 6px; margin-left: auto; }
.game-host[data-game="pokemon"] .pk-mdv-bag { flex: 1 1 100%; display: grid; gap: 2px; max-height: 172px; overflow-y: auto; padding: 2px; border: 2px solid #b0a47c; border-radius: 4px; background: #fff; }
.game-host[data-game="pokemon"] .pk-mdv-bag > p { padding: 8px; font-size: 12px; }
.game-host[data-game="pokemon"] .pk-mdv-bagrow {
  display: grid;
  grid-template-columns: 26px minmax(0, 1fr) auto;
  align-items: center;
  gap: 6px;
  min-height: 38px;
  margin: 0;
  padding: 3px 8px;
  border: 0;
  border-bottom: 1px solid #e0d8c0;
  border-radius: 0;
  background: none;
  box-shadow: none;
  color: #283038;
  font: inherit;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
}

/* Stats */
.game-host[data-game="pokemon"] .pk-mdv-totals { display: flex; flex-wrap: wrap; gap: 0 12px; font-size: 12px; font-weight: 600; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-mdv-totals strong { font-size: 13px; }
.game-host[data-game="pokemon"] .pk-mdv-hp { padding: 5px 10px; border-bottom: 1px solid #90b0a8; background: #d4e8e0; }
.game-host[data-game="pokemon"] .pk-mdv-hp > .pk-pt-hp { grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 10px; }
.game-host[data-game="pokemon"] .pk-mdv-hp .pk-pt-hp-n { font-size: 14px; }
.game-host[data-game="pokemon"] .pk-ivev-row {
  display: grid;
  grid-template-columns: 96px 60px 60px minmax(0, 1fr) minmax(0, 1.3fr);
  align-items: center;
  gap: 10px;
  min-height: 25px;
  padding: 0 10px 0 0;
  background: #ffffff;
}
.game-host[data-game="pokemon"] .pk-ivev-row:nth-child(odd) { background: #e8f2f8; }
.game-host[data-game="pokemon"] .pk-ivev-row.is-head { min-height: 22px; background: #c4dcd4; color: #20483c; font-size: 12px; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-ivev-row.is-head > :first-child { padding-left: 10px; }
.game-host[data-game="pokemon"] .pk-ivev-row.is-head > :nth-child(2),
.game-host[data-game="pokemon"] .pk-ivev-row.is-head > :nth-child(3) { text-align: right; }
.game-host[data-game="pokemon"] .pk-ivev-label { align-self: stretch; display: flex; align-items: center; justify-content: space-between; gap: 3px; padding: 0 8px 0 10px; background: #488c78; color: #fff; font-weight: 700; text-shadow: 1px 1px 0 #1c4c3c; white-space: nowrap; }
.game-host[data-game="pokemon"] .pk-ivev-row:nth-child(odd) > .pk-ivev-label { background: #3c7c68; }
.game-host[data-game="pokemon"] .pk-ivev-label .pk-nat { display: grid; place-items: center; width: 16px; height: 16px; border-radius: 3px; background: #fff; font-size: 11px; line-height: 1; text-shadow: none; }
.game-host[data-game="pokemon"] .pk-ivev-label .pk-nat.is-up { color: #d02828; }
.game-host[data-game="pokemon"] .pk-ivev-label .pk-nat.is-down { color: #2058c8; }
.game-host[data-game="pokemon"] .pk-ivev-n { font-size: 14px; font-weight: 600; text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] strong.pk-ivev-n { font-weight: 800; }
.game-host[data-game="pokemon"] .pk-ivev-cell { display: grid; grid-template-columns: 38px minmax(0, 1fr); align-items: center; gap: 6px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-ivev-n.is-max { padding: 0 3px; border-radius: 3px; font-weight: 800; }
.game-host[data-game="pokemon"] .pk-iv-num.is-max { background: #f8d830; color: #583c00; }
.game-host[data-game="pokemon"] .pk-ev-num.is-max { background: #f8a040; color: #482000; }
.game-host[data-game="pokemon"] .pk-ivev-bar { height: 8px; border: 1px solid #405868; border-radius: 2px; background: #a8b8c0; overflow: hidden; }
.game-host[data-game="pokemon"] .pk-ivev-bar > i { display: block; height: 100%; }
.game-host[data-game="pokemon"] .pk-ivev-bar.is-iv > i { background: linear-gradient(180deg, #78e0c8 50%, #38b898 50%); }
.game-host[data-game="pokemon"] .pk-ivev-bar.is-ev > i { background: linear-gradient(180deg, #f8c058 50%, #f09020 50%); }

/* Ability */
.game-host[data-game="pokemon"] .pk-mdv-card.is-ability { background: #f8f8f8; }
.game-host[data-game="pokemon"] .pk-mdv-abil { display: flex; align-items: stretch; min-height: 28px; background: #f8f0d0; font-size: 14px; }
.game-host[data-game="pokemon"] .pk-mdv-abil > span { flex: none; display: flex; align-items: center; padding: 0 20px 0 12px; border-radius: 0 14px 14px 0; background: linear-gradient(180deg, #3888a8 50%, #2c7490 50%); color: #fff; font-weight: 700; text-shadow: 1px 1px 0 #143c50; }
.game-host[data-game="pokemon"] .pk-mdv-abil > strong { padding: 4px 12px; }
.game-host[data-game="pokemon"] .is-ability > p { padding: 5px 12px 6px; border-top: 1px solid #c8c09c; }

/* Move cards */
.game-host[data-game="pokemon"] .pk-mvlist.is-detail { display: grid; gap: 4px; padding: 5px; background: repeating-linear-gradient(180deg, #f0b0a8 0 16px, #e8a098 16px 32px); }
.game-host[data-game="pokemon"] .pk-mvlist.is-detail > .pk-mvrow {
  position: relative;
  display: grid;
  grid-template-columns: 58px minmax(0, 1fr) auto auto;
  align-items: stretch;
  gap: 0;
  min-height: 48px;
  padding: 0;
  border: 2px solid #583430;
  border-radius: 5px;
  background: #fff8e8;
  box-shadow: inset 1px 1px 0 #fff, inset -1px -1px 0 #d8c8a8;
  overflow: hidden;
}
.game-host[data-game="pokemon"] .pk-mvlist.is-detail > .pk-mvrow.is-empty { display: block; min-height: 0; padding: 10px; }
.game-host[data-game="pokemon"] .pk-mvrow-kind { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; }
.game-host[data-game="pokemon"] .pk-mvlist.is-detail .pk-mvrow-main { display: flex; flex-direction: column; justify-content: center; min-width: 0; padding: 3px 8px 3px 6px; line-height: 1.35; }
.game-host[data-game="pokemon"] .pk-mvrow-top { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 10px; }
.game-host[data-game="pokemon"] .pk-mvlist.is-detail .pk-mvrow-name { font-size: 14px; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-mvlist.is-detail .pk-mvrow-meta { color: #503c30; font-size: 12px; font-weight: 600; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-mvrow-desc { color: #584c40; font-size: 12px; }
.game-host[data-game="pokemon"] .pk-mvlist.is-detail .pk-mvrow-pp { display: flex; align-items: center; justify-content: center; gap: 5px; min-width: 78px; padding: 0 8px; background: #604440; color: #fff; font-size: 14px; font-weight: 700; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-mvlist.is-detail .pk-mvrow-pp > small { color: #f8d870; font-size: 11px; font-weight: 800; }
.game-host[data-game="pokemon"] .pk-mvlist.is-detail .pk-mvrow-grip { display: grid; place-items: center; width: 30px; background: #d8c4a0; color: #584830; font-size: 14px; letter-spacing: -2px; cursor: grab; touch-action: none; }
.game-host[data-game="pokemon"] .pk-mvlist.is-detail > .pk-mvrow.is-dragging { background: #f8c880; border-color: #b86818; }
.game-host[data-game="pokemon"] .pk-mvlist.is-detail > .pk-mvrow.is-drop { outline: 3px solid #f8d830; outline-offset: -1px; background: #d8f8c8; }

/* Move reminder */
.game-host[data-game="pokemon"] .pk-mdv-remind { display: grid; gap: 6px; padding: 6px; border-top: 2px solid #283c48; background: #f8f8f8; }
.game-host[data-game="pokemon"] .pk-mdv-remind > .pk-pt-btn { justify-self: start; }
.game-host[data-game="pokemon"] .pk-mdv-forget { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.game-host[data-game="pokemon"] .pk-mdv-picks { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; }
.game-host[data-game="pokemon"] .pk-mdv-picks > p { grid-column: 1 / -1; padding: 4px; }
.game-host[data-game="pokemon"] .pk-mdv-pick {
  display: grid;
  grid-template-columns: 52px minmax(0, 1fr);
  grid-template-rows: auto auto;
  align-items: center;
  gap: 0 8px;
  min-height: 46px;
  margin: 0;
  padding: 4px 8px 4px 5px;
  border: 2px solid #687c88;
  border-radius: 5px;
  background: #fff8e8;
  box-shadow: none;
  color: #283038;
  font: inherit;
  text-align: left;
  cursor: pointer;
  touch-action: manipulation;
}
.game-host[data-game="pokemon"] .pk-mdv-pick > .pk-mvrow-kind { grid-row: 1 / 3; }
.game-host[data-game="pokemon"] .pk-mdv-pick > strong { font-size: 13px; }
.game-host[data-game="pokemon"] .pk-mdv-pick > span:last-child { color: #504840; font-size: 12px; }
@media (hover: hover) {
  .game-host[data-game="pokemon"] :is(.pk-mdv-pick, .pk-mdv-bagrow):hover { background: #fce8b0; }
  .game-host[data-game="pokemon"] .pk-mdv-mark:not(.is-on, :disabled):hover { background: #6c90a0; color: #fff; }
}

/* Egg */
.game-host[data-game="pokemon"] .pk-pkd-layer.pk-pcx-layer > .pk-pcx-layer-card:has(.pk-mdv.is-egg) { width: min(720px, 100%); }
.game-host[data-game="pokemon"] .pk-mdv-eggbox { display: grid; gap: 12px; padding: 12px; }
.game-host[data-game="pokemon"] .pk-mdv-egg-line { font-size: 15px; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-mdv-steps { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 10px; font-weight: 600; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-mdv-egg-bar { grid-column: 1 / -1; height: 12px; border: 2px solid #283840; border-radius: 4px; background: #a8b8c0; overflow: hidden; }
.game-host[data-game="pokemon"] .pk-mdv-egg-bar > i { display: block; height: 100%; background: linear-gradient(180deg, #a8f0a0 50%, #50c060 50%); }

@container pk-detail (min-width: 860px) {
  .game-host[data-game="pokemon"] .pk-mdv { grid-template-columns: 320px minmax(0, 1fr); align-items: start; }
}
@container pk-detail (min-width: 561px) {
  .game-host[data-game="pokemon"] .pk-mdv.is-egg { grid-template-columns: 260px minmax(0, 1fr); align-items: start; }
}
@container pk-detail (max-width: 560px) {
  .game-host[data-game="pokemon"] .pk-mdv { padding: 6px; }
  .game-host[data-game="pokemon"] .pk-mdv-head { --cut: 70%; }
  .game-host[data-game="pokemon"] .pk-mdv-tabs { display: none; }
  .game-host[data-game="pokemon"] .pk-mdv-totals { gap: 0 10px; font-size: 11px; }
  .game-host[data-game="pokemon"] .pk-mdv-totals strong { font-size: 12px; }
  .game-host[data-game="pokemon"] .pk-ivev-row { grid-template-columns: 78px 38px 38px minmax(34px, 0.8fr) minmax(0, 1.2fr); gap: 6px; min-height: 28px; padding-right: 6px; }
  .game-host[data-game="pokemon"] .pk-ivev-row.is-head { font-size: 11px; line-height: 1.2; }
  .game-host[data-game="pokemon"] .pk-ivev-row.is-head > :first-child,
  .game-host[data-game="pokemon"] .pk-ivev-label { padding-left: 6px; }
  .game-host[data-game="pokemon"] .pk-ivev-label { padding-right: 3px; font-size: 12px; }
  .game-host[data-game="pokemon"] .pk-ivev-n { font-size: 13px; }
  .game-host[data-game="pokemon"] .pk-ivev-cell { grid-template-columns: 32px minmax(0, 1fr); gap: 4px; }
  .game-host[data-game="pokemon"] .pk-ivev-cell > .is-iv { display: none; }
  .game-host[data-game="pokemon"] .pk-mvlist.is-detail > .pk-mvrow { min-height: 50px; }
  .game-host[data-game="pokemon"] .pk-mvlist.is-detail .pk-mvrow-pp { flex-direction: column; gap: 0; min-width: 48px; padding: 0 5px; font-size: 13px; line-height: 1.25; }
  .game-host[data-game="pokemon"] .pk-mdv-picks { grid-template-columns: minmax(0, 1fr); }
  .game-host[data-game="pokemon"] .pk-mdv-mark { min-height: 40px; }
}
@container pk-detail (max-width: 340px) {
  .game-host[data-game="pokemon"] .pk-ivev-row { grid-template-columns: 74px 32px 32px 32px minmax(0, 1fr); gap: 4px; }
}
`;
