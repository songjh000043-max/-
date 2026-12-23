// Styles: The Pokémon detail. Injected with the other menu styles by `ensureMenuStyles()`.
// Colours are read off assets/ui/summary/page_*.png; one pixel of that art is 2px here.

/** One-step pixel corner of `n`. */
const notch = (n) => `polygon(${n} 0, calc(100% - ${n}) 0, calc(100% - ${n}) ${n}, 100% ${n}, 100% calc(100% - ${n}), calc(100% - ${n}) calc(100% - ${n}), calc(100% - ${n}) 100%, ${n} 100%, ${n} calc(100% - ${n}), 0 calc(100% - ${n}), 0 ${n}, ${n} ${n})`;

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
  border: 1px solid var(--line);
  border-radius: 16px;
  background: #cdd5c5;
  color: #202030;
  text-align: left;
}
/* The same page inside a common window (during a battle) */
.game-host[data-game="pokemon"] [data-pk-modal="mon-detail"] .pk-modal-body { display: block; padding: 0; background: #cdd5c5; container-type: inline-size; container-name: pk-detail; }

/* The common title bar of every menu; it stays while the page scrolls under it. */
.game-host[data-game="pokemon"] .pk-mdv-head { position: sticky; top: 0; z-index: 3; font-size: 13px; line-height: 1.4; }
.game-host[data-game="pokemon"] .pk-mdv-head .pk-modal-title-wrap { gap: 7px; }
.game-host[data-game="pokemon"] .pk-mdv-head .pk-pt-ball { margin: -4px -2px -4px -4px; }
.game-host[data-game="pokemon"] .pk-mdv-head .pk-pt-gender { font-size: 16px; }
html[data-theme="dark"] .game-host[data-game="pokemon"] .pk-mdv-head .pk-pt-gender.is-m { color: #98dcff; }
html[data-theme="dark"] .game-host[data-game="pokemon"] .pk-mdv-head .pk-pt-gender.is-f { color: #ffb0b8; }
.game-host[data-game="pokemon"] .pk-mdv-lv { font-size: 13px; font-weight: 700; }

/* Page: the blue band, then one column, two side by side when there is room */
.game-host[data-game="pokemon"] .pk-mdv {
  --edge: #4a4139;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
  padding-bottom: 8px;
  background: #cdd5c5;
  color: #202030;
  font-size: 13px;
  line-height: 1.4;
  text-align: left;
  word-break: keep-all;
  overflow-wrap: anywhere;
}
.game-host[data-game="pokemon"] .pk-mdv::before {
  content: "";
  grid-column: 1 / -1;
  height: 32px;
  background: linear-gradient(#206ae6 8px, #4a94ff 8px 10px, #206ae6 10px 14px, #4a94ff 14px 16px, #206ae6 16px 18px, #4a94ff 18px 30px, #206ae6 30px);
}
.game-host[data-game="pokemon"] .pk-mdv :focus-visible { outline: 2px solid #d02020; outline-offset: -4px; }
.game-host[data-game="pokemon"] .pk-mdv-col { display: grid; align-content: start; gap: 8px; min-width: 0; padding: 0 8px; }
.game-host[data-game="pokemon"] .pk-mdv-card { min-width: 0; border: 2px solid var(--edge); background: var(--b); clip-path: ${notch('2px')}; overflow: hidden; }
.game-host[data-game="pokemon"] .pk-mdv p { margin: 0; }
.game-host[data-game="pokemon"] .pk-mdv-card { --a: #83de8b; --b: #73bd73; --top: #d5e683; }
.game-host[data-game="pokemon"] .pk-mdv-card.is-memo { --a: #94e6e6; --b: #83d5d5; --top: #a4eecd; }
.game-host[data-game="pokemon"] .pk-mdv-card:is(.is-stats, .is-ability) { --a: #8b94ff; --b: #6a73de; --top: #b4bdd5; }
.game-host[data-game="pokemon"] .pk-mdv-card.is-moves { --a: #ff837b; --b: #ff837b; --top: #ffcdc5; }
.game-host[data-game="pokemon"] .pk-mdv-card.is-held { --a: #ffcd52; --b: #ffffff; --top: #ffb452; }
.game-host[data-game="pokemon"] .pk-mdv-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 8px;
  min-height: 32px;
  padding-right: 10px;
  background: linear-gradient(var(--top) 2px, var(--a) 2px);
}
.game-host[data-game="pokemon"] .pk-mdv-page { flex: none; width: 32px; height: 32px; background-size: 32px 640px; background-repeat: no-repeat; image-rendering: pixelated; }
.game-host[data-game="pokemon"] .pk-mdv-bar > h3 { margin: 0 auto 0 0; color: inherit; font-size: 15px; font-weight: 800; letter-spacing: 0; line-height: 1.4; }
.game-host[data-game="pokemon"] .pk-mdv-hint { font-size: 12px; font-weight: 600; }

/* Name plate: orange over white */
.game-host[data-game="pokemon"] .pk-mdv-plate { clip-path: ${notch('2px')}; background: #ffffff; box-shadow: inset 0 0 0 2px #f6f6c5; font-size: 14px; }
.game-host[data-game="pokemon"] .pk-mdv-plate > div { display: flex; align-items: center; gap: 8px; min-width: 0; padding: 2px 10px; }
.game-host[data-game="pokemon"] .pk-mdv-plate > div:first-child { min-height: 34px; background: linear-gradient(#ffb452 2px, #ffcd52 2px); font-size: 16px; }
.game-host[data-game="pokemon"] .pk-mdv-plate > div:last-child { min-height: 28px; }
.game-host[data-game="pokemon"] .pk-mdv-plate > div:last-child > span:last-child:not(:first-child, .pk-pt-gender) { margin-left: auto; font-size: 12px; font-weight: 600; }
.game-host[data-game="pokemon"] .pk-mdv-plate .pk-pt-gender { font-size: 16px; line-height: 1; }

/* Portrait window and the six markings beside it */
.game-host[data-game="pokemon"] .pk-mdv-look { display: grid; grid-template-columns: 176px minmax(0, 1fr); gap: 8px; }
.game-host[data-game="pokemon"] .pk-mdv-stage {
  position: relative;
  display: grid;
  place-items: center;
  width: 176px;
  height: 176px;
  clip-path: ${notch('4px')};
  background: repeating-linear-gradient(#f6f6c5 0 2px, #dee6f6 2px 4px);
}
.game-host[data-game="pokemon"] .pk-mdv-stage::before { content: ""; position: absolute; inset: 24px 32px; clip-path: ${notch('4px')}; background: repeating-linear-gradient(#f6f6c5 0 2px, #acc5ff 2px 4px); }
.game-host[data-game="pokemon"] .pk-mdv-big { position: relative; width: 160px; height: 160px; object-fit: contain; }
.game-host[data-game="pokemon"] .pk-mdv-marks { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; }
.game-host[data-game="pokemon"] .pk-mdv-mark {
  display: grid;
  place-items: center;
  min-width: 0;
  min-height: 40px;
  margin: 0;
  padding: 0;
  border: 2px solid #8b837b;
  border-radius: 0;
  background: #f6f6c5;
  box-shadow: inset -2px -2px 0 #dee0b0;
  clip-path: ${notch('2px')};
  color: #8b837b;
  cursor: pointer;
  touch-action: manipulation;
}
.game-host[data-game="pokemon"] .pk-mdv-mark > i { width: 24px; height: 24px; background: currentColor; -webkit-mask-size: 144px 24px; mask-size: 144px 24px; image-rendering: pixelated; }
.game-host[data-game="pokemon"] .pk-mdv-mark.is-on { border-color: var(--edge); background: #ffffff; box-shadow: inset 0 0 0 2px #ffcd52; color: #d54139; }
.game-host[data-game="pokemon"] .pk-mdv-mark:disabled { cursor: default; opacity: 1; }

/* Label on the stripes, value in the cream block (정보) or on the stripes (메모) */
.game-host[data-game="pokemon"] .pk-mdv-fact { display: grid; grid-template-columns: 96px minmax(0, 1fr); padding-right: 8px; background: var(--b); font-size: 13px; }
.game-host[data-game="pokemon"] .pk-mdv-fact:nth-child(odd) { background: var(--a); }
.game-host[data-game="pokemon"] .pk-mdv-fact > span { display: flex; align-items: center; padding: 2px 4px 2px 10px; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-mdv-fact > div { display: flex; flex-direction: column; justify-content: center; min-width: 0; min-height: 26px; padding: 2px 8px; }
.game-host[data-game="pokemon"] .pk-mdv-fact small { font-size: 11px; }
.game-host[data-game="pokemon"] .is-info .pk-mdv-fact > div { background: #ffffcd; }
.game-host[data-game="pokemon"] .is-info .pk-mdv-fact:nth-child(odd) > div { background: #ffffff; }
.game-host[data-game="pokemon"] .pk-mdv-types { display: flex; flex-wrap: wrap; gap: 4px 6px; }
.game-host[data-game="pokemon"] .pk-mdv-exp { padding-bottom: 6px; background: var(--b); }
.game-host[data-game="pokemon"] .pk-mdv-exp > .pk-mdv-fact { background: var(--b); }
.game-host[data-game="pokemon"] .is-info .pk-mdv-exp > .pk-mdv-fact > div { background: #ffffcd; }
.game-host[data-game="pokemon"] .pk-mdv-exp > .pk-pt-gauge { margin: 5px 8px 0 10px; }
.game-host[data-game="pokemon"] .is-memo .pk-mdv-fact { grid-template-columns: 72px minmax(0, 1fr); }
.game-host[data-game="pokemon"] .pk-mdv-ribbon { display: inline-flex; align-items: center; gap: 4px; font-size: 13px; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-mdv-ribbon > .pk-ribbon { width: 28px; height: 32px; background-size: 140px 32px; image-rendering: pixelated; }

/* Held item: the plate at the foot of the left side */
.game-host[data-game="pokemon"] .is-held > .pk-mdv-bar { min-height: 28px; padding-left: 10px; }
.game-host[data-game="pokemon"] .pk-mdv-held { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; padding: 6px 8px; box-shadow: inset 0 0 0 2px #f6f6c5; }
.game-host[data-game="pokemon"] .pk-mdv-held-row { flex: 1 1 160px; display: flex; align-items: center; gap: 8px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-mdv-held-icon { flex: none; display: grid; place-items: center; width: 36px; height: 36px; border: 2px solid #cdcd9c; background: #f6f6c5; color: #585848; }
.game-host[data-game="pokemon"] .pk-mdv-held-text { min-width: 0; display: flex; flex-direction: column; line-height: 1.35; }
.game-host[data-game="pokemon"] .pk-mdv-held-text > span { color: #484850; font-size: 11px; }
.game-host[data-game="pokemon"] .pk-mdv-held-btns { flex: none; display: flex; gap: 4px; margin-left: auto; }
.game-host[data-game="pokemon"] .pk-mdv-bag { flex: 1 1 100%; display: grid; max-height: 172px; overflow-y: auto; border: 2px solid var(--edge); background: #ffffff; }
.game-host[data-game="pokemon"] .pk-mdv-bag > p { padding: 8px; font-size: 12px; }
.game-host[data-game="pokemon"] .pk-mdv-bagrow {
  display: grid;
  grid-template-columns: 26px minmax(0, 1fr) auto;
  align-items: center;
  gap: 6px;
  min-height: 40px;
  margin: 0;
  padding: 3px 8px;
  border: 0;
  border-radius: 0;
  background: #ffffff;
  box-shadow: none;
  color: #202030;
  font: inherit;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
}
.game-host[data-game="pokemon"] .pk-mdv-bagrow:nth-child(even) { background: #ffffcd; }

/* Stats: violet stripes, white / cream value block */
.game-host[data-game="pokemon"] .pk-mdv-totals { display: flex; flex-wrap: wrap; gap: 0 12px; font-size: 12px; font-weight: 600; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-mdv-totals strong { font-size: 13px; }
.game-host[data-game="pokemon"] .pk-mdv-hp { padding: 5px 8px 5px 10px; background: var(--b); }
.game-host[data-game="pokemon"] .pk-mdv-hp > .pk-pt-hp { grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 8px; }
.game-host[data-game="pokemon"] .pk-mdv-hp .pk-pt-hp-n { min-width: 104px; padding: 1px 8px; background: #f6ffff; clip-path: ${notch('2px')}; font-size: 14px; text-align: right; }
.game-host[data-game="pokemon"] .pk-ivev-row {
  --name: 100px;
  --cell: #f6ffff;
  display: grid;
  grid-template-columns: var(--name) 52px 52px minmax(0, 1fr) minmax(0, 1.3fr);
  align-items: center;
  gap: 10px;
  min-height: 26px;
  padding-right: 8px;
  border-right: 8px solid var(--b);
  background: linear-gradient(90deg, var(--b) var(--name), var(--cell) var(--name));
}
.game-host[data-game="pokemon"] .pk-ivev-row:nth-child(even) { --cell: #f6f6c5; border-color: var(--a); background: linear-gradient(90deg, var(--a) var(--name), var(--cell) var(--name)); }
.game-host[data-game="pokemon"] .pk-ivev-row.is-head { --cell: #dee6f6; min-height: 24px; font-size: 12px; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-ivev-row.is-head > :first-child { padding-left: 10px; }
.game-host[data-game="pokemon"] .pk-ivev-row.is-head > :nth-child(2),
.game-host[data-game="pokemon"] .pk-ivev-row.is-head > :nth-child(3) { text-align: right; }
.game-host[data-game="pokemon"] .pk-ivev-label { display: flex; align-items: center; justify-content: space-between; gap: 3px; padding: 0 6px 0 10px; font-weight: 700; white-space: nowrap; }
.game-host[data-game="pokemon"] .pk-ivev-label .pk-nat { display: grid; place-items: center; width: 16px; height: 16px; background: #f6ffff; font-size: 11px; line-height: 1; }
.game-host[data-game="pokemon"] .pk-ivev-label .pk-nat.is-up { color: #c82828; }
.game-host[data-game="pokemon"] .pk-ivev-label .pk-nat.is-down { color: #2050c0; }
.game-host[data-game="pokemon"] .pk-ivev-n { font-size: 14px; font-weight: 600; text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] strong.pk-ivev-n { font-weight: 800; }
.game-host[data-game="pokemon"] .pk-ivev-cell { display: grid; grid-template-columns: 38px minmax(0, 1fr); align-items: center; gap: 6px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-ivev-n.is-max { padding: 0 3px; font-weight: 800; }
.game-host[data-game="pokemon"] .pk-iv-num.is-max { background: #ffcd52; }
.game-host[data-game="pokemon"] .pk-ev-num.is-max { background: #ffa49c; }
/* Stepped gauges in the bezel of the EXP bar */
.game-host[data-game="pokemon"] .pk-ivev-bar { height: 12px; border: 2px solid var(--edge); background: repeating-linear-gradient(90deg, #a49c94 0 6px, #736a62 6px 8px); clip-path: ${notch('2px')}; overflow: hidden; }
.game-host[data-game="pokemon"] .pk-ivev-bar > i { display: block; height: 100%; background: repeating-linear-gradient(90deg, transparent 0 6px, var(--edge) 6px 8px), linear-gradient(var(--hi) 2px, var(--mid) 2px 6px, var(--low) 6px); }
.game-host[data-game="pokemon"] .pk-ivev-bar.is-iv > i { --hi: #a4eecd; --mid: #62d5b4; --low: #31a483; }
.game-host[data-game="pokemon"] .pk-ivev-bar.is-ev > i { --hi: #ffee94; --mid: #ffb452; --low: #ee8b20; }

/* Ability: the lower lines of the same page */
.game-host[data-game="pokemon"] .pk-mdv-card.is-ability { margin-top: -8px; border-top: 0; }
.game-host[data-game="pokemon"] .pk-mdv-abil { display: flex; align-items: stretch; min-height: 30px; font-size: 14px; }
.game-host[data-game="pokemon"] .pk-mdv-abil > span { flex: none; display: flex; align-items: center; width: 100px; padding-left: 10px; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-mdv-abil > strong { flex: 1 1 auto; margin-top: 4px; padding: 3px 12px 2px; background: linear-gradient(#ffffff 2px, #dee6f6 2px); clip-path: polygon(2px 0, 100% 0, 100% 100%, 0 100%, 0 2px, 2px 2px); }
.game-host[data-game="pokemon"] .is-ability > p { min-height: 30px; padding: 5px 12px; background: #f6ffff; border-bottom: 4px solid #f6f6c5; }

/* Moves: coral stripes, a white PP box in each pale band */
.game-host[data-game="pokemon"] .is-moves > .pk-mdv-bar { min-height: 34px; }
.game-host[data-game="pokemon"] .pk-mvlist.is-detail { display: grid; gap: 4px; padding: 0; }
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
  background: linear-gradient(#ffcdc5 2px, #f6aca4 2px);
  box-shadow: none;
  color: #202030;
  overflow: hidden;
}
.game-host[data-game="pokemon"] .pk-mvlist.is-detail > .pk-mvrow.is-empty { display: block; min-height: 0; padding: 12px; }
.game-host[data-game="pokemon"] .pk-mvrow-kind { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; }
.game-host[data-game="pokemon"] .pk-mvlist.is-detail .pk-mvrow-main { display: flex; flex-direction: column; justify-content: center; min-width: 0; padding: 4px 8px 3px 6px; line-height: 1.35; }
.game-host[data-game="pokemon"] .pk-mvrow-top { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 10px; }
.game-host[data-game="pokemon"] .pk-mvlist.is-detail .pk-mvrow-name { font-size: 15px; font-weight: 800; }
.game-host[data-game="pokemon"] .pk-mvlist.is-detail .pk-mvrow-meta { font-size: 12px; font-weight: 600; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-mvrow-desc { font-size: 12px; }
.game-host[data-game="pokemon"] .pk-mvlist.is-detail .pk-mvrow-pp { align-self: center; display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 104px; height: 28px; margin-right: 8px; padding: 0 10px; background: #f6ffff; box-shadow: inset 0 0 0 2px #ffcdc5; clip-path: ${notch('2px')}; font-size: 14px; font-weight: 700; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-mvlist.is-detail .pk-mvrow-pp > small { color: #a83028; font-size: 12px; font-weight: 800; }
.game-host[data-game="pokemon"] .pk-mvlist.is-detail .pk-mvrow-grip { display: grid; place-items: center; width: 40px; background: #ff837b; box-shadow: inset 0 2px 0 #ffcdc5; font-size: 14px; letter-spacing: -2px; cursor: grab; touch-action: none; }
.game-host[data-game="pokemon"] .pk-mvlist.is-detail > .pk-mvrow.is-dragging { background: #ffcd52; }
.game-host[data-game="pokemon"] .pk-mvlist.is-detail > .pk-mvrow.is-drop { outline: 4px solid #ffee94; outline-offset: -4px; background: #d5e683; }

/* Move reminder */
.game-host[data-game="pokemon"] .pk-mdv-remind { display: grid; gap: 6px; padding: 8px; }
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
  min-height: 48px;
  margin: 0;
  padding: 4px 8px 4px 6px;
  border: 2px solid var(--edge);
  border-radius: 0;
  background: #f6ffff;
  box-shadow: inset -2px -2px 0 #ffcdc5;
  clip-path: ${notch('2px')};
  color: #202030;
  font: inherit;
  text-align: left;
  cursor: pointer;
  touch-action: manipulation;
}
.game-host[data-game="pokemon"] .pk-mdv-pick > .pk-mvrow-kind { grid-row: 1 / 3; }
.game-host[data-game="pokemon"] .pk-mdv-pick > strong { font-size: 13px; }
.game-host[data-game="pokemon"] .pk-mdv-pick > span:last-child { color: #484850; font-size: 12px; }
@media (hover: hover) {
  .game-host[data-game="pokemon"] :is(.pk-mdv-pick, .pk-mdv-bagrow):hover { background: #ffee94; }
  .game-host[data-game="pokemon"] .pk-mdv-mark:not(.is-on, :disabled):hover { background: #ffffff; color: #4a4139; }
}

/* Buttons: the bevel of the page icons */
.game-host[data-game="pokemon"] .pk-mdv .pk-pt-btn {
  --hi: #ffffff;
  --lo: #acb4c5;
  min-height: 40px;
  padding: 5px 12px;
  border: 2px solid var(--edge);
  border-radius: 0;
  background: #e6eaee;
  box-shadow: inset 2px 2px 0 var(--hi), inset -2px -2px 0 var(--lo);
  clip-path: ${notch('2px')};
  color: #202030;
  text-shadow: none;
}
.game-host[data-game="pokemon"] .pk-mdv .pk-pt-btn.is-main { --hi: #ffee94; --lo: #ffac29; background: #ffcd4a; }
.game-host[data-game="pokemon"] .pk-mdv .pk-pt-btn.is-mint { --hi: #d5e683; --lo: #73bd73; background: #83de8b; }
.game-host[data-game="pokemon"] .pk-mdv .pk-pt-btn:active:not(:disabled) { transform: none; box-shadow: inset 2px 2px 0 var(--lo), inset -2px -2px 0 var(--hi); }
.game-host[data-game="pokemon"] .pk-mdv .pk-pt-btn:disabled { background: #cdc5bd; box-shadow: none; color: #403830; }

/* Egg */
.game-host[data-game="pokemon"] .pk-pkd-layer.pk-pcx-layer > .pk-pcx-layer-card:has(.pk-mdv.is-egg) { width: min(720px, 100%); }
.game-host[data-game="pokemon"] .pk-mdv.is-egg .pk-mdv-look { justify-content: center; grid-template-columns: 176px; }
.game-host[data-game="pokemon"] .pk-mdv.is-egg > .is-egg { margin: 0 8px; }
.game-host[data-game="pokemon"] .pk-mdv-eggbox { display: grid; gap: 12px; padding: 12px; margin: 8px; background: repeating-linear-gradient(#ffffcd 0 32px, #ffffff 32px 64px); clip-path: ${notch('2px')}; }
.game-host[data-game="pokemon"] .pk-mdv-egg-line { font-size: 15px; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-mdv-steps { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 10px; font-weight: 600; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-mdv-egg-bar { grid-column: 1 / -1; height: 14px; border: 2px solid var(--edge); background: #736a62; clip-path: ${notch('2px')}; overflow: hidden; }
.game-host[data-game="pokemon"] .pk-mdv-egg-bar > i { display: block; height: 100%; background: linear-gradient(#d5e683 2px, #62d562 2px 8px, #31a431 8px); }

@container pk-detail (min-width: 860px) {
  .game-host[data-game="pokemon"] .pk-mdv { grid-template-columns: 328px minmax(0, 1fr); align-items: start; column-gap: 0; }
  .game-host[data-game="pokemon"] .pk-mdv > .pk-mdv-col + .pk-mdv-col { padding-left: 0; }
}
@container pk-detail (min-width: 561px) {
  .game-host[data-game="pokemon"] .pk-mdv.is-egg { grid-template-columns: 260px minmax(0, 1fr); align-items: start; }
}
@container pk-detail (max-width: 560px) {
  .game-host[data-game="pokemon"] .pk-mdv-totals { gap: 0 10px; padding-left: 10px; padding-bottom: 4px; font-size: 11px; }
  .game-host[data-game="pokemon"] .pk-mdv-totals strong { font-size: 12px; }
  .game-host[data-game="pokemon"] .pk-mdv-hp .pk-pt-hp-n { min-width: 88px; }
  .game-host[data-game="pokemon"] .pk-ivev-row { --name: 80px; grid-template-columns: var(--name) 32px 36px minmax(34px, 0.8fr) minmax(0, 1.2fr); gap: 6px; min-height: 28px; padding-right: 6px; border-right-width: 4px; }
  .game-host[data-game="pokemon"] .pk-ivev-row.is-head { font-size: 11px; line-height: 1.2; }
  .game-host[data-game="pokemon"] .pk-ivev-row.is-head > :first-child,
  .game-host[data-game="pokemon"] .pk-ivev-label { padding-left: 6px; }
  .game-host[data-game="pokemon"] .pk-ivev-label { padding-right: 3px; font-size: 12px; }
  .game-host[data-game="pokemon"] .pk-ivev-n { font-size: 13px; }
  .game-host[data-game="pokemon"] .pk-ivev-cell { grid-template-columns: 32px minmax(0, 1fr); gap: 4px; }
  .game-host[data-game="pokemon"] .pk-ivev-cell > .is-iv { display: none; }
  .game-host[data-game="pokemon"] .pk-mdv-abil > span { width: 80px; padding-left: 6px; }
  .game-host[data-game="pokemon"] .pk-mvlist.is-detail > .pk-mvrow { grid-template-columns: 58px minmax(0, 1fr) auto auto; min-height: 52px; }
  .game-host[data-game="pokemon"] .pk-mvlist.is-detail .pk-mvrow-pp { flex-direction: column; justify-content: center; gap: 0; min-width: 52px; height: 40px; margin-right: 4px; padding: 0 5px; font-size: 13px; line-height: 1.2; }
  .game-host[data-game="pokemon"] .pk-mvlist.is-detail .pk-mvrow-pp > small { font-size: 11px; }
  .game-host[data-game="pokemon"] .pk-mdv-picks { grid-template-columns: minmax(0, 1fr); }
}
@container pk-detail (max-width: 340px) {
  .game-host[data-game="pokemon"] .pk-ivev-row { --name: 76px; grid-template-columns: var(--name) 34px 34px 30px minmax(0, 1fr); gap: 4px; }
  .game-host[data-game="pokemon"] .pk-ivev-cell { grid-template-columns: 30px minmax(0, 1fr); }
}
`;
