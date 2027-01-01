// Styles: The Pokémon detail. Injected with the other menu styles by `ensureMenuStyles()`.
// The slate, the blue plates and the white windows are those of the party, the bag and the PC.
import { assetUrl } from './assets.mjs';
import { RING } from './pt_kit_style.mjs';

const WINDOW = `url("${assetUrl('ui/party/window.png')}")`;
const HALO = RING.replaceAll('#292929', '#fff');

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
/* The scene of a recalled move: a window of its own over the detail */
.game-host[data-game="pokemon"] .pk-mdv-veil { position: absolute; inset: 0; z-index: 7; display: grid; place-items: center; background: rgba(12, 24, 32, 0.6); }
.game-host[data-game="pokemon"] .pk-mdv-veil > .pk-learn { position: relative; inset: auto; width: min(520px, calc(100% - 20px)); height: min(400px, calc(100% - 20px)); border-radius: 16px; }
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
  border: 1px solid var(--line);
  border-radius: 16px;
  background: #414152;
  color: #283038;
  text-align: left;
}
/* The same page inside a common window (during a battle) */
.game-host[data-game="pokemon"] [data-pk-modal="mon-detail"] .pk-modal-body { display: block; padding: 0; background: #414152; container-type: inline-size; container-name: pk-detail; }

/* The common title bar of every menu; it stays while the page scrolls under it. */
.game-host[data-game="pokemon"] .pk-mdv-head { position: sticky; top: 0; z-index: 3; font-size: 13px; line-height: 1.4; }
.game-host[data-game="pokemon"] .pk-mdv-head .pk-modal-title-wrap { gap: 7px; }
.game-host[data-game="pokemon"] .pk-mdv-head .pk-pt-gender { font-size: 16px; }
html[data-theme="dark"] .game-host[data-game="pokemon"] .pk-mdv-head .pk-pt-gender.is-m { color: #98dcff; }
html[data-theme="dark"] .game-host[data-game="pokemon"] .pk-mdv-head .pk-pt-gender.is-f { color: #ffb0b8; }
.game-host[data-game="pokemon"] .pk-mdv-lv { font-size: 13px; font-weight: 700; }

/* Page: one column, two side by side when there is room */
.game-host[data-game="pokemon"] .pk-mdv {
  --edge: #3152a4;
  --label: #456abc;
  --line2: #c5d5e6;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
  min-height: 100%;
  padding: 8px 0;
  color: #283038;
  font-size: 13px;
  line-height: 1.4;
  text-align: left;
  word-break: keep-all;
  overflow-wrap: anywhere;
}
.game-host[data-game="pokemon"] .pk-mdv :focus-visible { outline: 3px solid #f05800; outline-offset: -3px; }
.game-host[data-game="pokemon"] .pk-mdv-col { display: grid; align-content: start; gap: 8px; min-width: 0; padding: 0 8px; }
.game-host[data-game="pokemon"] .pk-mdv p { margin: 0; }
.game-host[data-game="pokemon"] .pk-mdv-card { min-width: 0; border: 2px solid var(--edge); background: #fff; overflow: hidden; }
.game-host[data-game="pokemon"] .pk-mdv-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 8px;
  min-height: 30px;
  padding: 0 10px;
  background: var(--edge);
  color: #fff;
}
.game-host[data-game="pokemon"] .pk-mdv-bar > h3 { margin: 0 auto 0 0; color: inherit; font-size: 15px; font-weight: 700; letter-spacing: 0; line-height: 1.4; }
.game-host[data-game="pokemon"] .pk-mdv-hint { font-size: 12px; font-weight: 600; }

/* Name plate: a party slot */
.game-host[data-game="pokemon"] .pk-mdv-plate { display: grid; align-content: space-evenly; height: 72px; padding: 0 10px; border: 2px solid; border-color: #a4cdff #3152a4 #3152a4 #a4cdff; background: linear-gradient(#83b4f6 54%, #5a83d6 54%); color: #fff; font-size: 17px; font-weight: 700; text-shadow: ${RING}; }
.game-host[data-game="pokemon"] .pk-mdv-plate > div { display: flex; align-items: center; gap: 8px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-mdv-plate > div:first-child { font-size: 19px; line-height: 1.3; }
.game-host[data-game="pokemon"] .pk-mdv-plate > div:last-child > span:last-child:not(:first-child, .pk-pt-gender) { margin-left: auto; font-size: 14px; }
.game-host[data-game="pokemon"] .pk-mdv-plate .pk-pt-gender { font-size: 18px; line-height: 1; text-shadow: ${HALO}; }

.game-host[data-game="pokemon"] .pk-mdv-plate > div:first-child > strong { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.game-host[data-game="pokemon"] .pk-mdv-plate .pk-pt-btn { flex: none; min-height: 40px; margin: -6px -4px -6px auto; padding: 2px 8px; font-size: 13px; text-shadow: none; }
/* Mega forms: small switches between the name and its button */
.game-host[data-game="pokemon"] .pk-mdv-forms { flex: none; display: flex; gap: 4px; margin-left: auto; }
.game-host[data-game="pokemon"] .pk-mdv-plate .pk-mdv-forms > .pk-pt-btn { min-width: 40px; margin-inline: 0; padding-inline: 5px; }
.game-host[data-game="pokemon"] .pk-mdv-plate .pk-mdv-forms + .pk-pt-btn { margin-left: 0; padding-inline: 5px; }
/* Looks with names of their own: up to four switches beside a shorter name */
.game-host[data-game="pokemon"] .pk-mdv-plate.has-looks > div:first-child { gap: 6px; font-size: 16px; }
.game-host[data-game="pokemon"] .pk-mdv-forms.is-looks { gap: 3px; }
.game-host[data-game="pokemon"] .pk-mdv-plate .pk-mdv-forms.is-looks > .pk-pt-btn { min-width: 36px; padding-inline: 4px; font-size: 12px; white-space: nowrap; }
.game-host[data-game="pokemon"] .pk-mdv-stage.is-unmet { position: relative; }
.game-host[data-game="pokemon"] .pk-mdv-stage.is-unmet > .pk-mdv-big { filter: brightness(0); }
.game-host[data-game="pokemon"] .pk-mdv-unmet { position: absolute; inset: auto 0 0; padding: 2px 0; background: #283038; color: #fff; font-size: 12px; font-weight: 700; line-height: 1.3; text-align: center; white-space: nowrap; }

/* 별명 */
.game-host[data-game="pokemon"] .pk-mdv-name { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; padding: 8px; }
.game-host[data-game="pokemon"] .pk-mdv-name > .pk-input { grid-column: 1 / -1; min-width: 0; min-height: 40px; margin: 0; padding: 4px 8px; border: 2px solid #5a5a6b; border-radius: 0; background: #fff; box-shadow: none; color: #283038; font: inherit; font-size: 16px; font-weight: 700; user-select: text; -webkit-user-select: text; }
.game-host[data-game="pokemon"] .pk-mdv-name > .pk-input::placeholder { color: #585868; opacity: 1; }
.game-host[data-game="pokemon"] .pk-mdv-name > .pk-pt-btn { padding-inline: 4px; }

/* Portrait window and the six markings beside it */
.game-host[data-game="pokemon"] .pk-mdv-look { display: grid; grid-template-columns: 176px minmax(0, 1fr); gap: 8px; }
.game-host[data-game="pokemon"] .pk-mdv-stage {
  display: grid;
  place-items: center;
  width: 176px;
  height: 176px;
  border: 6px solid #4a627b;
  border-image: ${WINDOW} 6 / 6px stretch;
  background: linear-gradient(#83b4f6 50%, #a4cdff 50%);
  overflow: hidden;
}
.game-host[data-game="pokemon"] .pk-mdv-big { position: relative; width: 160px; height: 160px; max-width: none; object-fit: contain; }
.game-host[data-game="pokemon"] .pk-mdv-marks { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; }
.game-host[data-game="pokemon"] .pk-mdv-mark {
  display: grid;
  place-items: center;
  min-width: 0;
  min-height: 40px;
  margin: 0;
  padding: 0;
  border: 2px solid #5a5a6b;
  border-radius: 0;
  background: #d6e6ef;
  color: #566571;
  touch-action: manipulation;
}
.game-host[data-game="pokemon"] .pk-mdv-mark > i { width: 24px; height: 24px; background: currentColor; -webkit-mask-size: 144px 24px; mask-size: 144px 24px; image-rendering: pixelated; }
.game-host[data-game="pokemon"] .pk-mdv-mark.is-on { background: #fff; color: #d54139; }
.game-host[data-game="pokemon"] .pk-mdv-mark:disabled { opacity: 1; }

/* Blue label, white value */
.game-host[data-game="pokemon"] .pk-mdv-fact { display: grid; grid-template-columns: 96px minmax(0, 1fr); font-size: 13px; }
.game-host[data-game="pokemon"] .pk-mdv-card > .pk-mdv-fact + *,
.game-host[data-game="pokemon"] .pk-mdv-card > .pk-mdv-exp + * { border-top: 1px solid var(--line2); }
.game-host[data-game="pokemon"] .pk-mdv-fact > span { display: flex; align-items: center; padding: 2px 4px 2px 10px; background: var(--label); color: #fff; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-mdv-fact > div { display: flex; flex-direction: column; justify-content: center; min-width: 0; min-height: 28px; padding: 2px 10px; }
.game-host[data-game="pokemon"] .pk-mdv-fact small { font-size: 12px; }
.game-host[data-game="pokemon"] .pk-mdv-types { display: flex; flex-wrap: wrap; gap: 4px 6px; }
.game-host[data-game="pokemon"] .pk-mdv-exp > .pk-pt-gauge { margin: 5px 8px 7px; }
.game-host[data-game="pokemon"] .pk-mdv-ribbon { display: inline-flex; align-items: center; gap: 4px; font-size: 13px; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-mdv-ribbon > .pk-ribbon { width: 32px; height: 32px; background-size: 416px 32px; image-rendering: pixelated; }

/* Held item */
.game-host[data-game="pokemon"] .pk-mdv-held { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; padding: 6px 8px; }
.game-host[data-game="pokemon"] .pk-mdv-held-row { flex: 1 1 160px; display: flex; align-items: center; gap: 8px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-mdv-held-icon { flex: none; display: grid; place-items: center; width: 32px; height: 32px; color: #586470; }
.game-host[data-game="pokemon"] .pk-mdv-held-text { min-width: 0; display: flex; flex-direction: column; line-height: 1.35; }
.game-host[data-game="pokemon"] .pk-mdv-held-text > strong { font-size: 14px; }
.game-host[data-game="pokemon"] .pk-mdv-held-text > span { color: #485058; font-size: 12px; }
.game-host[data-game="pokemon"] .pk-mdv-held-btns { flex: none; display: flex; gap: 6px; margin-left: auto; }
.game-host[data-game="pokemon"] .pk-mdv-bag { flex: 1 1 100%; display: grid; max-height: 206px; overflow-y: auto; border: 2px solid #acbdc5; background: #fff; }
.game-host[data-game="pokemon"] .pk-mdv-bag > p { padding: 10px; }
.game-host[data-game="pokemon"] .pk-mdv-bagrow {
  display: grid;
  grid-template-columns: 30px minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
  min-height: 40px;
  margin: 0;
  padding: 3px 8px;
  border: 0;
  border-radius: 0;
  background: none;
  box-shadow: none;
  color: #283038;
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  text-align: left;
}

/* Stats */
.game-host[data-game="pokemon"] .pk-mdv-totals { display: flex; flex-wrap: wrap; gap: 0 12px; font-size: 12px; font-weight: 600; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-mdv-totals strong { font-size: 13px; }
.game-host[data-game="pokemon"] .pk-mdv-hp { padding: 6px 10px; }
.game-host[data-game="pokemon"] .pk-mdv-hp > .pk-pt-hp { grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 8px; }
.game-host[data-game="pokemon"] .pk-mdv-hp .pk-pt-hp-n { min-width: 88px; font-size: 14px; font-weight: 700; text-align: right; }
.game-host[data-game="pokemon"] .pk-ivev-row {
  --name: 100px;
  display: grid;
  grid-template-columns: var(--name) 52px 52px minmax(0, 1fr) minmax(0, 1.3fr);
  align-items: stretch;
  gap: 10px;
  min-height: 27px;
  padding-right: 10px;
  border-top: 1px solid var(--line2);
}
.game-host[data-game="pokemon"] .pk-ivev-row > * { align-self: center; }
.game-host[data-game="pokemon"] .pk-ivev-row.is-head { min-height: 24px; background: #e4edf6; font-size: 12px; font-weight: 700; word-break: keep-all; }
.game-host[data-game="pokemon"] .pk-ivev-row.is-head > :first-child { padding-left: 10px; }
.game-host[data-game="pokemon"] .pk-ivev-row.is-head > :nth-child(2),
.game-host[data-game="pokemon"] .pk-ivev-row.is-head > :nth-child(3) { text-align: right; }
.game-host[data-game="pokemon"] .pk-ivev-row > .pk-ivev-label { align-self: stretch; display: flex; align-items: center; justify-content: space-between; gap: 3px; padding: 0 6px 0 10px; background: var(--label); color: #fff; font-weight: 700; white-space: nowrap; }
.game-host[data-game="pokemon"] .pk-ivev-label .pk-nat { display: grid; place-items: center; width: 16px; height: 16px; background: #fff; font-size: 11px; line-height: 1; }
.game-host[data-game="pokemon"] .pk-ivev-label .pk-nat.is-up { color: #c82828; }
.game-host[data-game="pokemon"] .pk-ivev-label .pk-nat.is-down { color: #2050c0; }
.game-host[data-game="pokemon"] .pk-ivev-n { font-size: 14px; font-weight: 600; text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] strong.pk-ivev-n { font-weight: 800; }
.game-host[data-game="pokemon"] .pk-ivev-cell { display: grid; grid-template-columns: 38px minmax(0, 1fr); align-items: center; gap: 6px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-ivev-n.is-max { padding: 0 3px; font-weight: 800; }
.game-host[data-game="pokemon"] .pk-iv-num.is-max { background: #a4ecd8; }
.game-host[data-game="pokemon"] .pk-iv-hyper { justify-self: start; padding: 0 5px; background: #ffe28a; box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.35); color: #403008; font-size: 11px; font-weight: 700; line-height: 16px; white-space: nowrap; }
.game-host[data-game="pokemon"] .pk-ev-num.is-max { background: #ffd88b; }

.game-host[data-game="pokemon"] .pk-ivev-more { margin-left: auto; font-size: 11px; font-weight: 700; font-variant-numeric: tabular-nums; }

/* Ability */
.game-host[data-game="pokemon"] .pk-mdv-abil { display: flex; align-items: stretch; min-height: 30px; font-size: 14px; }
.game-host[data-game="pokemon"] .pk-mdv-abil > span { flex: none; display: flex; align-items: center; width: 100px; padding-left: 10px; background: var(--label); color: #fff; font-size: 13px; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-mdv-abil > strong { flex: 1 1 auto; align-self: center; padding: 2px 10px; }
.game-host[data-game="pokemon"] .is-ability > p { padding: 5px 10px 6px; border-top: 1px solid var(--line2); }

/* Moves */
.game-host[data-game="pokemon"] .pk-mvlist.is-detail { display: grid; gap: 0; padding: 0; }
.game-host[data-game="pokemon"] .pk-mvlist.is-detail > .pk-mvrow {
  position: relative;
  display: grid;
  grid-template-columns: 64px minmax(0, 1fr) auto auto;
  align-items: stretch;
  gap: 0;
  min-height: 48px;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: #fff;
  box-shadow: none;
  color: #283038;
  overflow: hidden;
}
.game-host[data-game="pokemon"] .pk-mvlist.is-detail > .pk-mvrow + .pk-mvrow { border-top: 1px solid var(--line2); }
.game-host[data-game="pokemon"] .pk-mvlist.is-detail > .pk-mvrow.is-empty { display: block; min-height: 0; padding: 12px; }
.game-host[data-game="pokemon"] .pk-mvrow-kind { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; }
.game-host[data-game="pokemon"] .pk-mvlist.is-detail .pk-mvrow-main { display: flex; flex-direction: column; justify-content: center; min-width: 0; padding: 4px 8px 3px 6px; line-height: 1.35; }
.game-host[data-game="pokemon"] .pk-mvrow-top { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 10px; }
.game-host[data-game="pokemon"] .pk-mvlist.is-detail .pk-mvrow-name { font-size: 15px; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-mvlist.is-detail .pk-mvrow-meta { font-size: 12px; font-weight: 600; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-mvrow-desc { font-size: 12px; }
.game-host[data-game="pokemon"] .pk-mvlist.is-detail .pk-mvrow-pp { align-self: center; display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 84px; margin-right: 10px; color: #283038; font-size: 14px; font-weight: 700; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-mvlist.is-detail .pk-mvrow-pp > small { color: #31529c; font-size: 12px; font-weight: 800; }
.game-host[data-game="pokemon"] .pk-mvlist.is-detail .pk-mvrow-grip { display: grid; place-items: center; width: 40px; background: #e4edf6; color: #485058; font-size: 14px; letter-spacing: -2px; touch-action: none; }
.game-host[data-game="pokemon"] .pk-mvlist.is-detail > .pk-mvrow.is-dragging { background: #e4edf6; }
.game-host[data-game="pokemon"] .pk-mvlist.is-detail > .pk-mvrow.is-drop { outline: 3px solid #f05800; outline-offset: -3px; background: #fff3dc; }

/* Move reminder */
.game-host[data-game="pokemon"] .pk-mdv-remind { display: grid; gap: 6px; padding: 8px; border-top: 1px solid var(--line2); }
.game-host[data-game="pokemon"] .pk-mdv-remind > .pk-pt-btn { justify-self: start; }
.game-host[data-game="pokemon"] .pk-mdv-scales { display: flex; align-items: center; gap: 6px; margin: 0; font-size: 14px; }
.game-host[data-game="pokemon"] .pk-mdv-scales > img { flex: none; }
.game-host[data-game="pokemon"] .pk-mdv-forget { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 14px; }
.game-host[data-game="pokemon"] .pk-mdv-forget > .pk-pt-btn { flex: none; }
.game-host[data-game="pokemon"] .pk-mdv-picks { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; }
.game-host[data-game="pokemon"] .pk-mdv-picks > p { grid-column: 1 / -1; padding: 4px; }
.game-host[data-game="pokemon"] .pk-mdv-pick {
  display: grid;
  grid-template-columns: 52px minmax(0, 1fr);
  grid-template-rows: auto auto;
  align-items: center;
  gap: 0 8px;
  min-height: 48px;
  margin: 0;
  padding: 4px 8px 4px 6px;
  border: 2px solid #acbdc5;
  border-radius: 0;
  background: #fff;
  box-shadow: none;
  color: #283038;
  font: inherit;
  text-align: left;
  touch-action: manipulation;
}
.game-host[data-game="pokemon"] .pk-mdv-pick:disabled { cursor: default; opacity: 1; background: #e4ecf0; color: #5f6b73; }
.game-host[data-game="pokemon"] .pk-mdv-pick > .pk-mvrow-kind { grid-row: 1 / 3; }
.game-host[data-game="pokemon"] .pk-mdv-pick > strong { font-size: 14px; }
.game-host[data-game="pokemon"] .pk-mdv-pick > span:last-child { color: #485058; font-size: 12px; }
.game-host[data-game="pokemon"] .pk-mdv-pick:disabled > span:last-child { color: inherit; }
@media (hover: hover) {
  .game-host[data-game="pokemon"] :is(.pk-mdv-pick, .pk-mdv-bagrow):hover:not(:disabled) { background: #e4f4f8; }
  .game-host[data-game="pokemon"] .pk-mdv-mark:not(.is-on, :disabled):hover { background: #fff; color: #485058; }
}

/* Egg */
.game-host[data-game="pokemon"] .pk-pkd-layer.pk-pcx-layer > .pk-pcx-layer-card:has(.pk-mdv.is-egg) { width: min(720px, 100%); }
.game-host[data-game="pokemon"] .pk-mdv.is-egg .pk-mdv-look { justify-content: center; grid-template-columns: 176px; }
.game-host[data-game="pokemon"] .pk-mdv.is-egg > .is-egg { margin: 0 8px; }
.game-host[data-game="pokemon"] .pk-mdv-eggbox { display: grid; gap: 12px; padding: 12px; }
.game-host[data-game="pokemon"] .pk-mdv-egg-line { font-size: 15px; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-mdv-steps { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 10px; font-weight: 600; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-mdv-egg-bar { grid-column: 1 / -1; }

@container pk-detail (min-width: 860px) {
  .game-host[data-game="pokemon"] .pk-mdv { grid-template-columns: 328px minmax(0, 1fr); align-items: start; column-gap: 0; }
  .game-host[data-game="pokemon"] .pk-mdv > .pk-mdv-col + .pk-mdv-col { padding-left: 0; }
}
/* Low windows: the same page with flatter lines, so that it still stands there whole */
@media (max-height: 779px) {
  @container pk-detail (min-width: 860px) {
    .game-host[data-game="pokemon"] .pk-mdv-head { padding-block: 5px; }
    .game-host[data-game="pokemon"] .pk-mdv { padding: 6px 0; }
    .game-host[data-game="pokemon"] .pk-mdv-col { gap: 5px; }
    .game-host[data-game="pokemon"] .pk-mdv-bar { min-height: 26px; }
    .game-host[data-game="pokemon"] .pk-mdv-plate { height: 62px; }
    .game-host[data-game="pokemon"] .pk-mdv-fact > div { min-height: 24px; padding-block: 1px; }
    .game-host[data-game="pokemon"] .pk-mdv-held { padding-block: 4px; }
    .game-host[data-game="pokemon"] .pk-mdv-hp { padding-block: 4px; }
    .game-host[data-game="pokemon"] .pk-ivev-row { min-height: 25px; }
    .game-host[data-game="pokemon"] .pk-ivev-row.is-head { min-height: 22px; }
    .game-host[data-game="pokemon"] .is-ability > p { padding-block: 4px; }
    .game-host[data-game="pokemon"] .pk-mdv-remind { padding-block: 5px; }
  }
}
/* Lower still: the memo moves beside the stats and the ability becomes one line, over the full width of the moves */
@media (max-height: 699px) {
  @container pk-detail (min-width: 1040px) {
    .game-host[data-game="pokemon"] .pk-mdv { position: relative; padding: 4px 0; }
    .game-host[data-game="pokemon"] .pk-mdv-col { gap: 4px; }
    .game-host[data-game="pokemon"] .pk-mdv-bar { min-height: 24px; }
    .game-host[data-game="pokemon"] .pk-mdv-card.is-memo { position: absolute; top: 4px; left: 328px; width: 254px; max-height: 200px; overflow-y: auto; }
    .game-host[data-game="pokemon"] .is-memo > .pk-mdv-fact { grid-template-columns: 74px minmax(0, 1fr); line-height: 1.25; }
    .game-host[data-game="pokemon"] .is-memo > .pk-mdv-fact > div { min-height: 20px; }
    /* All thirteen ribbons in two lines of seven and six, over the whole width; their names stay in the tooltip and for screen readers */
    .game-host[data-game="pokemon"] .is-memo > [data-pk-detail="ribbons"] { grid-template-columns: minmax(0, 1fr); }
    .game-host[data-game="pokemon"] .is-memo > [data-pk-detail="ribbons"] > span { display: none; }
    .game-host[data-game="pokemon"] .is-memo .pk-ribbons { gap: 0; }
    .game-host[data-game="pokemon"] .is-memo .pk-mdv-ribbon { gap: 0; font-size: 0; }
    .game-host[data-game="pokemon"] .is-memo .pk-mdv-ribbon > .pk-ribbon { margin: -1px 0; }
    .game-host[data-game="pokemon"] .pk-mdv-card.is-stats { margin-left: 260px; }
    .game-host[data-game="pokemon"] .pk-ivev-row { min-height: 21px; }
    .game-host[data-game="pokemon"] .pk-ivev-row.is-head { min-height: 20px; }
    .game-host[data-game="pokemon"] .pk-mdv-card.is-ability { display: flex; }
    .game-host[data-game="pokemon"] .is-ability > .pk-mdv-abil { flex: none; }
    .game-host[data-game="pokemon"] .is-ability > p { flex: 1 1 0; align-self: center; border-top: 0; padding-block: 2px; line-height: 1.25; }
    .game-host[data-game="pokemon"] .pk-mvlist.is-detail > .pk-mvrow { min-height: 40px; }
    .game-host[data-game="pokemon"] .pk-mvrow-kind { gap: 1px; }
    .game-host[data-game="pokemon"] .pk-mvlist.is-detail .pk-mvrow-main { padding-block: 1px; line-height: 1.2; }
    .game-host[data-game="pokemon"] .pk-mdv-remind { padding-block: 3px; }
  }
}
@container pk-detail (min-width: 561px) {
  .game-host[data-game="pokemon"] .pk-mdv.is-egg { grid-template-columns: 260px minmax(0, 1fr); align-items: start; }
}
@container pk-detail (max-width: 560px) {
  .game-host[data-game="pokemon"] .pk-mdv-totals { gap: 0 10px; padding-left: 10px; padding-bottom: 4px; font-size: 11px; }
  .game-host[data-game="pokemon"] .pk-mdv-totals strong { font-size: 12px; }
  .game-host[data-game="pokemon"] .pk-ivev-row { --name: 80px; grid-template-columns: var(--name) 32px 36px minmax(34px, 0.8fr) minmax(0, 1.2fr); gap: 6px; min-height: 28px; padding-right: 6px; }
  .game-host[data-game="pokemon"] .pk-ivev-row.is-head { font-size: 11px; line-height: 1.2; }
  .game-host[data-game="pokemon"] .pk-ivev-row.is-head > :first-child,
  .game-host[data-game="pokemon"] .pk-ivev-label { padding-left: 6px; }
  .game-host[data-game="pokemon"] .pk-ivev-label { padding-right: 3px; font-size: 12px; }
  .game-host[data-game="pokemon"] .pk-ivev-n { font-size: 13px; }
  .game-host[data-game="pokemon"] .pk-ivev-more { display: none; }
  .game-host[data-game="pokemon"] .pk-ivev-cell { grid-template-columns: 32px minmax(0, 1fr); gap: 4px; }
  .game-host[data-game="pokemon"] .pk-ivev-cell > .pk-pt-gauge.is-iv { display: none; }
  .game-host[data-game="pokemon"] .pk-mdv-abil > span { width: 80px; padding-left: 6px; }
  .game-host[data-game="pokemon"] .pk-mvlist.is-detail > .pk-mvrow { grid-template-columns: 58px minmax(0, 1fr) auto auto; min-height: 52px; }
  .game-host[data-game="pokemon"] .pk-mvlist.is-detail .pk-mvrow-pp { flex-direction: column; justify-content: center; gap: 0; min-width: 48px; margin-right: 4px; font-size: 13px; line-height: 1.2; }
  .game-host[data-game="pokemon"] .pk-mvlist.is-detail .pk-mvrow-pp > small { font-size: 11px; }
  .game-host[data-game="pokemon"] .pk-mdv-picks { grid-template-columns: minmax(0, 1fr); }
}
@container pk-detail (max-width: 340px) {
  .game-host[data-game="pokemon"] .pk-mdv-plate.has-forms > div:first-child { font-size: 15px; }
  .game-host[data-game="pokemon"] .pk-ivev-row { --name: 76px; grid-template-columns: var(--name) 34px 34px 34px minmax(0, 1fr); gap: 3px; }
  .game-host[data-game="pokemon"] .pk-ivev-cell { grid-template-columns: 30px minmax(0, 1fr); }
}
`;
