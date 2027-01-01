// Styles of the floor of a Gym on the stage and of the two rows of buttons below it (see gym_puzzle.mjs).

export const GYM_PUZZLE_CSS = String.raw`
.game-host[data-game="pokemon"] .pk-gym-view { position: absolute; inset: 0; overflow: hidden; background: #101216; }
.game-host[data-game="pokemon"] .pk-gym-canvas { display: block; width: 100%; height: 100%; cursor: pointer; touch-action: manipulation; }
.game-host[data-game="pokemon"] .pk-gym-row { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 6px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-gym-goals { min-height: 52px; }
.game-host[data-game="pokemon"] .pk-gym-goals > .pk-ctrl-hint { align-self: center; text-align: center; }
.game-host[data-game="pokemon"] .pk-controls-slot .pk-gym-row > .pk-btn { min-height: 44px; padding: 4px 6px; }
.game-host[data-game="pokemon"] .pk-gym-goals > .pk-btn[data-pk-gym-kind="leader"] { --f: #ffcd62; --h: #fff0b0; --d: #d89038; color: #402008; }
.game-host[data-game="pokemon"] .pk-gym-goals > .pk-btn[data-pk-gym-kind="trainer"] { --f: #f4c0b8; --h: #fff0ec; --d: #c88478; color: #481c18; }
@container pk-ctrl (max-width: 459px) {
  .game-host[data-game="pokemon"] .pk-gym-row { gap: 4px; }
  .game-host[data-game="pokemon"] .pk-controls-slot .pk-gym-row > .pk-btn { padding: 3px 2px; font-size: 12.5px; line-height: 1.25; letter-spacing: -.3px; }
  .game-host[data-game="pokemon"] .pk-gym-goals > .pk-btn:nth-last-child(4) > .pk-gym-job { display: none; }
}
`;
