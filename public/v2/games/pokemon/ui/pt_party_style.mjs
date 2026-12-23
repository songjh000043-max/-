// Styles: The party screen (modal + battle switch). Injected with the other menu styles by `ensureMenuStyles()`.
export const PT_PARTY_CSS = String.raw`
/* ----------------------------- Party ------------------------------ */
.game-host[data-game="pokemon"] .pk-ptx-card.is-lead {
  box-shadow: inset 3px 0 0 var(--brand);
}
.game-host[data-game="pokemon"] .pk-ptx-card.is-empty {
  flex-direction: row;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 64px;
  border-style: dashed;
  background: var(--sub);
}
.game-host[data-game="pokemon"] .pk-ptx-sprite {
  flex: none;
  width: 48px;
  height: 48px;
  display: grid;
  place-items: center;
  border-radius: 10px;
  background: var(--sub);
}
.game-host[data-game="pokemon"] .pk-ptx-card.is-fainted .pk-ptx-sprite img {
  filter: grayscale(1);
  opacity: 0.6;
}
.game-host[data-game="pokemon"] .pk-ptx-name strong {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.game-host[data-game="pokemon"] .pk-ptx-name .pk-pill {
  flex: none;
}
.game-host[data-game="pokemon"] .pk-ptx-lv {
  flex: none;
  font-size: 12px;
  font-weight: 700;
  color: var(--muted);
  white-space: nowrap;
}
.game-host[data-game="pokemon"] .pk-ptx-hp {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: var(--muted);
}
.game-host[data-game="pokemon"] .pk-ptx-hp-label {
  font-weight: 800;
}
.game-host[data-game="pokemon"] .pk-ptx-hp-num {
  font-variant-numeric: tabular-nums;
}
.game-host[data-game="pokemon"] .pk-ptx-meta {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
  min-height: 22px;
}
.game-host[data-game="pokemon"] .pk-ptx-actions {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
/* Party summary preview window art (pc_box_main_frame.png, 88x87 crop at 0,40) */
.game-host[data-game="pokemon"] .pk-ptx-stage {
  position: relative;
  flex: none;
  aspect-ratio: 88 / 87;
  display: grid;
  place-items: center;
  overflow: hidden;
  border-radius: 8px;
  background-repeat: no-repeat;
  background-size: calc(256 / 88 * 100%) calc(192 / 87 * 100%);
  background-position: 0 calc(40 / 105 * 100%);
}
.game-host[data-game="pokemon"] .pk-ptx-stage {
  width: 132px;
}
.game-host[data-game="pokemon"] .pk-ptx-stage img {
  width: 73% !important;
  height: 73% !important;
}
.game-host[data-game="pokemon"] .pk-ptx-shiny {
  position: absolute;
  right: 9%;
  top: 9%;
  width: 16px;
  height: 16px;
  background-repeat: no-repeat;
  background-size: 100% 200%;
  background-position: 0 0;
}
.game-host[data-game="pokemon"] .pk-ptx-card .pk-marks-on { margin-left: auto; }
/* Dark theme: keep DS art from glaring against the soft-grey chrome */
html[data-theme="dark"] .game-host[data-game="pokemon"] .pk-ptx-stage {
  filter: brightness(0.9) saturate(0.94);
}
@container pk-modal (max-width: 600px) {
  .game-host[data-game="pokemon"] .pk-modal .pk-ptx-card.is-empty { display: none; }
}
.game-host[data-game="pokemon"] .pk-ptx-card.is-egg { background: var(--sub); }
.game-host[data-game="pokemon"] .pk-ptx-eggline { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
`;
