// Styles: the Pokédex. Injected with the other menu styles by `ensureMenuStyles()`.
export const PT_DEX_CSS = String.raw`
.game-host[data-game="pokemon"] .pk-modal.pk-dexx-win { height: min(88dvh, 780px); }
.game-host[data-game="pokemon"] .pk-dexx-win > .pk-modal-body { padding: 0; gap: 0; background: #a8c0cc; }

/* Tool row: kind | search | filter */
.game-host[data-game="pokemon"] .pk-pt-tools { flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 8px 8px 0; }
.game-host[data-game="pokemon"] .pk-pt-tools > .pk-input {
  flex: 1 1 140px;
  min-width: 0;
  min-height: 36px;
  margin: 0;
  padding: 4px 10px;
  border: 2px solid #487084;
  border-radius: 6px;
  background-color: #fff;
  color: #283038;
  font-size: 13px;
}
.game-host[data-game="pokemon"] .pk-pt-tools > .pk-input::placeholder { color: #506070; opacity: 1; }
.game-host[data-game="pokemon"] .pk-pt-seg { display: flex; min-width: 0; }
.game-host[data-game="pokemon"] .pk-pt-seg > button {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 36px;
  margin: 0 0 0 -2px;
  padding: 4px 12px;
  border: 2px solid #182c38;
  border-radius: 0;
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
.game-host[data-game="pokemon"] .pk-pt-seg > button:first-child { margin-left: 0; border-radius: 6px 0 0 6px; }
.game-host[data-game="pokemon"] .pk-pt-seg > button:last-child { border-radius: 0 6px 6px 0; }
.game-host[data-game="pokemon"] .pk-pt-seg > button.is-active { background: #203440; color: #fff; box-shadow: inset 0 0 0 1px #88a8b8; }
.game-host[data-game="pokemon"] .pk-dexx-lockhint { display: inline-flex; align-items: center; gap: 5px; color: #283038; font-size: 12px; font-weight: 700; word-break: keep-all; }

/* List | entry, each scrolls by itself */
.game-host[data-game="pokemon"] .pk-dexx { flex: 1 1 auto; min-height: 0; display: grid; grid-template: minmax(0, 1fr) / 292px minmax(0, 1fr); gap: 8px; padding: 8px; }
.game-host[data-game="pokemon"] .pk-dexx-frame {
  min-width: 0;
  min-height: 0;
  padding: 5px;
  border: 2px solid #283440;
  border-radius: 8px;
  background: linear-gradient(#88a0b8, #486078);
  box-shadow: inset 0 0 0 1px #c8d8e4;
}
.game-host[data-game="pokemon"] .pk-dexx-list {
  --row: 40px;
  position: relative;
  height: 100%;
  overflow: hidden auto;
  overscroll-behavior: contain;
  border: 2px solid #283440;
  border-radius: 4px;
  background: repeating-linear-gradient(#f8f4e4 0 calc(var(--row) - 1px), #e0d8c0 calc(var(--row) - 1px) var(--row)) local;
}
.game-host[data-game="pokemon"] .pk-dexx-row {
  position: relative;
  display: grid;
  grid-template-columns: 30px 32px minmax(0, 1fr) 16px;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: var(--row);
  min-height: 0;
  margin: 0;
  padding: 0 10px 0 22px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: #302c28;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.game-host[data-game="pokemon"] .pk-dexx-row.is-selected { background: #fffdf4; box-shadow: inset 0 0 0 3px #f06030, inset 0 0 0 4px #f8c0a0; }
.game-host[data-game="pokemon"] .pk-dexx-row.is-selected::before {
  content: "";
  position: absolute;
  left: 8px;
  top: calc(50% - 6px);
  border: solid transparent;
  border-width: 6px 0 6px 9px;
  border-left-color: #d83818;
}
.game-host[data-game="pokemon"] .pk-dexx-no { color: #5c5446; font-size: 12px; font-weight: 700; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-dexx-row-name { min-width: 0; overflow: hidden; font-size: 14px; font-weight: 700; text-overflow: ellipsis; white-space: nowrap; }
.game-host[data-game="pokemon"] .pk-dexx-row.is-unseen .pk-dexx-row-name { color: #5c5446; }
/* unseen_icon.png has an opaque key-colour square: only its round badge shows. */
.game-host[data-game="pokemon"] .pk-dexx-unseen { justify-self: center; border-radius: 50%; }
.game-host[data-game="pokemon"] .pk-dexx-none { padding: 24px 12px; color: #302c28; font-size: 13px; font-weight: 600; text-align: center; }

.game-host[data-game="pokemon"] .pk-dexx-detail { min-width: 0; min-height: 0; display: flex; flex-direction: column; gap: 8px; overflow: hidden auto; overscroll-behavior: contain; font-size: 13px; }
.game-host[data-game="pokemon"] .pk-dexx-detail > * { flex: none; }
.game-host[data-game="pokemon"] .pk-dexx-detail > .pk-dexx-none { background: #f8f8f8; border-radius: 6px; }

/* Entry */
.game-host[data-game="pokemon"] .pk-dexx-entry > .pk-mdv-bar { min-height: 34px; }
.game-host[data-game="pokemon"] .pk-dexx-entry > .pk-mdv-bar > h3 { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 10px; }
.game-host[data-game="pokemon"] .pk-dexx-num { font-size: 13px; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-dexx-name { font-size: 17px; }
.game-host[data-game="pokemon"] .pk-dexx-state { display: inline-flex; align-items: center; gap: 4px; font-size: 13px; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-dexx-state .pk-pt-ball { margin: -6px 0; transform: scale(0.75); }
.game-host[data-game="pokemon"] .pk-dexx-top { display: grid; grid-template-columns: 208px minmax(0, 1fr); }
.game-host[data-game="pokemon"] .pk-dexx-portrait { display: grid; }
.game-host[data-game="pokemon"] .pk-dexx-portrait > .pk-mdv-stage { height: auto; min-height: 176px; }
.game-host[data-game="pokemon"] .pk-dexx-portrait > .pk-mdv-stage.is-unseen::before { display: none; }
.game-host[data-game="pokemon"] .pk-dexx-big { position: relative; width: 160px; height: 160px; object-fit: contain; }
.game-host[data-game="pokemon"] .pk-dexx-portrait .pk-dexx-unseen { width: 64px; height: 64px; }
.game-host[data-game="pokemon"] .pk-dexx-shinymark { position: absolute; z-index: 1; right: 8px; top: 5px; font-size: 16px; }
.game-host[data-game="pokemon"] .pk-dexx-facts { display: flex; flex-direction: column; min-width: 0; border-left: 2px solid #283c48; }
.game-host[data-game="pokemon"] .pk-dexx-facts > .pk-mdv-fact { flex: 1 0 auto; grid-template-columns: 72px minmax(0, 1fr); }
.game-host[data-game="pokemon"] .pk-dexx-facts > .pk-mdv-fact:first-child { border-top: 0; }
.game-host[data-game="pokemon"] .pk-dexx-facts > .pk-mdv-fact > div { min-height: 32px; }
.game-host[data-game="pokemon"] .pk-dexx-types { display: flex; flex-wrap: wrap; gap: 5px; }
.game-host[data-game="pokemon"] .pk-dexx-shinybtn { align-self: stretch; margin: 6px; }
.game-host[data-game="pokemon"] .pk-mdv-card > p.pk-dexx-desc { margin: 0; padding: 10px 14px; min-height: calc(1.55em * 2 + 20px); border-top: 2px solid #283c48; background: #f8f8f8; color: #283038; font-size: 14px; line-height: 1.55; word-break: keep-all; }

.game-host[data-game="pokemon"] .pk-dexx-habitat > ul { display: grid; margin: 0; padding: 0; list-style: none; background: #f8f4e4; }
.game-host[data-game="pokemon"] .pk-dexx-habitat li { padding: 5px 12px; font-size: 13px; line-height: 1.45; word-break: keep-all; overflow-wrap: anywhere; }
.game-host[data-game="pokemon"] .pk-dexx-habitat li + li { border-top: 1px solid #e0d8c0; }

.game-host[data-game="pokemon"] .pk-dexx-stat { display: grid; grid-template-columns: 84px 44px minmax(0, 1fr); align-items: center; min-height: 26px; padding-right: 12px; background: #fff; }
.game-host[data-game="pokemon"] .pk-dexx-stat:nth-child(odd) { background: #e8f2f8; }
.game-host[data-game="pokemon"] .pk-dexx-stat > :first-child { align-self: stretch; display: flex; align-items: center; padding: 0 10px; background: #488c78; color: #fff; font-weight: 700; text-shadow: 1px 1px 0 #1c4c3c; }
.game-host[data-game="pokemon"] .pk-dexx-stat:nth-child(odd) > :first-child { background: #3c7c68; }
.game-host[data-game="pokemon"] .pk-dexx-stat > strong { padding-right: 10px; font-size: 14px; text-align: right; font-variant-numeric: tabular-nums; }

.game-host[data-game="pokemon"] .pk-dexx-evos { display: grid; gap: 6px; padding: 8px; background: #f8e8e4; }
.game-host[data-game="pokemon"] .pk-pt-btn.pk-dexx-evo { flex-wrap: wrap; justify-content: flex-start; gap: 2px 10px; padding: 7px 12px; text-align: left; }
.game-host[data-game="pokemon"] .pk-dexx-evo > strong { font-size: 14px; }
.game-host[data-game="pokemon"] .pk-dexx-evo > span { font-size: 12px; font-weight: 600; }

@media (hover: hover) {
  .game-host[data-game="pokemon"] .pk-dexx-row:hover:not(.is-selected) { background: #fffdf4; }
  .game-host[data-game="pokemon"] .pk-pt-seg > button:hover:not(.is-active) { filter: brightness(1.05); }
}

/* Narrow: a short list, the entry under it; the window scrolls as one page */
@container pk-modal (max-width: 640px) {
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-pt-tools > .pk-pt-seg { flex: 1 1 100%; }
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-pt-tools > .pk-input { order: 1; flex: 1 1 100%; }
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-dexx { flex: none; grid-template: auto auto / minmax(0, 1fr); }
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-dexx-frame { height: min(214px, 30dvh); }
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-dexx-detail { overflow: visible; }
}
@container pk-modal (max-width: 440px) {
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-modal-title-wrap { flex-wrap: wrap; gap: 0 10px; }
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-dexx-top { grid-template-columns: 132px minmax(0, 1fr); }
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-dexx-portrait > .pk-mdv-stage { min-height: 132px; }
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-dexx-big { width: 112px; height: 112px; }
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-dexx-portrait > .pk-mdv-stage::before { width: 84px; margin-left: -42px; }
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-dexx-facts > .pk-mdv-fact { grid-template-columns: 58px minmax(0, 1fr); }
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-dexx-facts > .pk-mdv-fact > span { padding: 3px 5px; font-size: 11px; }
}
`;
