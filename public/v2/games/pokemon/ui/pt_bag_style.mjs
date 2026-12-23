// Styles: The bag (modal + battle) and the TM list. Injected with the other menu styles by `ensureMenuStyles()`.
export const PT_BAG_CSS = String.raw`
/* ------------------------------ Bag ------------------------------- */
.game-host[data-game="pokemon"] .pk-bagx {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}
.game-host[data-game="pokemon"] .pk-tabs.pk-bagx-tabs {
  flex-wrap: wrap;
  gap: 6px;
  overflow: visible;
  padding: 0;
}
.game-host[data-game="pokemon"] .pk-bagx-tabs .pk-tab {
  min-height: 32px;
}
.game-host[data-game="pokemon"] .pk-bagx-main {
  position: relative;
  min-width: 0;
  min-height: 330px;
}
.game-host[data-game="pokemon"] .pk-bagx-list {
  position: absolute;
  inset: 0;
  overflow-x: hidden;
  overflow-y: auto;
  scrollbar-width: thin;
  padding-right: 2px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.game-host[data-game="pokemon"] .pk-bagx-list > * {
  flex: none;
}
.game-host[data-game="pokemon"] .pk-bagx-list .pk-item-list {
  gap: 5px;
}
.game-host[data-game="pokemon"] .pk-bagx-list .pk-bagx-row {
  padding: 6px 10px;
  flex-wrap: nowrap;
  transition: background-color 100ms ease, border-color 100ms ease;
}
.game-host[data-game="pokemon"] .pk-bagx-list .pk-bagx-row .pk-item-actions {
  width: auto;
  flex-wrap: nowrap;
}
.game-host[data-game="pokemon"] .pk-bagx-list .pk-bagx-row.is-peek {
  border-color: var(--ink);
  background: var(--sub);
}
.game-host[data-game="pokemon"] .pk-bagx-name {
  font-size: 13px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.game-host[data-game="pokemon"] .pk-bagx-cat {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.game-host[data-game="pokemon"] .pk-bagx-count {
  flex: none;
  min-width: 40px;
  text-align: right;
  font-size: 13px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.game-host[data-game="pokemon"] .pk-bagx-detail {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 70px;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--sub);
  flex: none;
}
.game-host[data-game="pokemon"] .pk-bagx-detail-icon {
  flex: none;
  min-width: 46px;
  height: 46px;
  padding: 0 3px;
  display: grid;
  place-items: center;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface);
  color: var(--muted);
}
.game-host[data-game="pokemon"] .pk-bagx-detail-body {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.game-host[data-game="pokemon"] .pk-bagx-detail-text {
  font-size: 12px;
  line-height: 1.45;
  color: var(--muted);
  word-break: keep-all;
}
@container pk-modal (max-width: 600px) {
  .game-host[data-game="pokemon"] .pk-modal .pk-bagx { gap: 8px; }
  .game-host[data-game="pokemon"] .pk-modal .pk-tabs.pk-bagx-tabs { flex-wrap: nowrap; overflow-x: auto; padding-bottom: 2px; scrollbar-width: none; }
  .game-host[data-game="pokemon"] .pk-modal .pk-bagx-main { min-height: 0; height: min(300px, 40dvh); }
}
@container pk-modal (max-width: 440px) {
  .game-host[data-game="pokemon"] .pk-modal .pk-tabs.pk-bagx-tabs { flex-wrap: wrap; overflow: visible; }
}
.game-host[data-game="pokemon"] .pk-tm-list .pk-item-row {
  flex-wrap: nowrap;
  gap: 6px;
  padding: 8px;
}
.game-host[data-game="pokemon"] .pk-tm-list .pk-item-actions { width: auto; }
.game-host[data-game="pokemon"] .pk-tm-list .pk-item-info { flex: 1 1 0; }
.game-host[data-game="pokemon"] .pk-tm-list .pk-item-info > span { line-height: 1.4; }
/* Last used item (field bag and battle bag). */
.game-host[data-game="pokemon"] .pk-bagx-recent {
  display: grid; grid-template-columns: 30px minmax(0, 1fr) auto; align-items: center; gap: 8px 10px;
  padding: 8px 10px; border: 1px solid var(--line); border-radius: 12px; background: var(--sub);
}
.game-host[data-game="pokemon"] .pk-bagx-recent[hidden] { display: none; }
.game-host[data-game="pokemon"] .pk-bagx-recent > .pk-target-grid { grid-column: 1 / -1; }
`;
