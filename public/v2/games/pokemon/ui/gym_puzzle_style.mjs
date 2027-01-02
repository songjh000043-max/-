// Styles of the floor of a Gym on the stage and of the row of buttons below it (see gym_puzzle.mjs).

export const GYM_PUZZLE_CSS = String.raw`
.game-host[data-game="pokemon"] .pk-gym-view { position: absolute; inset: 0; overflow: hidden; background: #101216; }
.game-host[data-game="pokemon"] .pk-gym-canvas { display: block; width: 100%; height: 100%; cursor: pointer; touch-action: pan-x pan-y; }
.game-host[data-game="pokemon"] .pk-gym-row { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 6px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-gym-row[hidden] { display: none; }
.game-host[data-game="pokemon"] .pk-controls-slot .pk-gym-row > .pk-btn { min-height: 44px; padding: 4px 6px; }
@container pk-ctrl (max-width: 459px) {
  .game-host[data-game="pokemon"] .pk-gym-row { gap: 4px; }
  .game-host[data-game="pokemon"] .pk-controls-slot .pk-gym-row > .pk-btn { padding: 3px 2px; font-size: 12.5px; line-height: 1.25; letter-spacing: -.3px; }
}
`;
