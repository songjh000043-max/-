// Styles of the floor of a Gym on the stage and of its pad (see gym_puzzle.mjs).

/** `--key` is the side of a direction button: 44px on the smallest phone, more where the column is wide. */
export const GYM_PUZZLE_CSS = String.raw`
.game-host[data-game="pokemon"] .pk-gym-view { position: absolute; inset: 0; overflow: hidden; background: #101216; }
.game-host[data-game="pokemon"] .pk-gym-canvas { display: block; width: 100%; height: 100%; image-rendering: pixelated; cursor: pointer; touch-action: manipulation; }
.game-host[data-game="pokemon"] .pk-gym-ctrl { --key: 44px; display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 8px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-gym-pad { display: grid; grid-template-columns: repeat(3, calc(var(--key) + 6px)); grid-template-rows: repeat(2, var(--key)); gap: 4px; }
.game-host[data-game="pokemon"] .pk-gym-ctrl button.pk-pt-btn { min-width: 0; min-height: 40px; height: 100%; padding: 2px 4px; font-size: 13px; line-height: 1.2; word-break: keep-all; touch-action: manipulation; }
.game-host[data-game="pokemon"] .pk-gym-pad > button.pk-gym-dir { min-height: 44px; padding: 0; font-size: 18px; touch-action: none; -webkit-touch-callout: none; }
.game-host[data-game="pokemon"] .pk-gym-pad > .is-u { grid-area: 1 / 2; }
.game-host[data-game="pokemon"] .pk-gym-pad > .is-l { grid-area: 2 / 1; }
.game-host[data-game="pokemon"] .pk-gym-pad > .is-d { grid-area: 2 / 2; }
.game-host[data-game="pokemon"] .pk-gym-pad > .is-r { grid-area: 2 / 3; }
.game-host[data-game="pokemon"] .pk-gym-pad > .pk-gym-all { grid-area: 1 / 1; }
.game-host[data-game="pokemon"] .pk-gym-pad > .pk-gym-act { grid-area: 1 / 3; }
.game-host[data-game="pokemon"] .pk-gym-side { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-rows: var(--key); gap: 4px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-gym-side > .is-wide { grid-column: 1 / -1; }
@container pk-ctrl (min-width: 460px) {
  .game-host[data-game="pokemon"] .pk-gym-ctrl { --key: 52px; justify-content: center; grid-template-columns: auto minmax(0, 300px); gap: 20px; }
  .game-host[data-game="pokemon"] .pk-gym-ctrl button.pk-pt-btn { font-size: 14px; }
  .game-host[data-game="pokemon"] .pk-gym-pad { grid-template-columns: repeat(3, calc(var(--key) + 16px)); }
}
`;
