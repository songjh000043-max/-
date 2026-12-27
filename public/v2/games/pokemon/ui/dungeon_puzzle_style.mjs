// Styles of the puzzle window: the cans, the arrow floor, the warp panels, the braille and the boulders (see dungeon_puzzle.mjs).

/** `--cell` of a board is always a whole number of pixels: 8 and 24 on a phone; where the window has the room, the arrow floor as many up to 16 as let all of it be seen, the boulders 40, 32 or 24 by the height. */
export const PUZZLE_CSS = String.raw`
.game-host[data-game="pokemon"] .pk-stage > .pk-puzzle-open { position: absolute; z-index: 6; top: 8px; right: 8px; min-height: 40px; padding: 4px 12px; border: 2px solid #292929; border-radius: 0; background: #d6e6ef; box-shadow: inset 2px 2px 0 #fff, inset -2px -2px 0 #94adbd; color: #283038; font: inherit; font-size: 13px; font-weight: 700; cursor: pointer; }
.game-host[data-game="pokemon"] .pk-stage > .pk-puzzle-open:focus-visible { outline: 3px solid #f0a030; outline-offset: 2px; }
.game-host[data-game="pokemon"] .pk-stage.is-battle > .pk-puzzle-open { display: none; }
.game-host[data-game="pokemon"] .pk-dp-stack { display: grid; gap: 10px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-dp-stage { display: grid; justify-items: center; gap: 10px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-dp-stage > * { max-width: 100%; }
.game-host[data-game="pokemon"] .pk-dp-info { margin: 0; color: #fff; font-size: 13px; font-weight: 700; line-height: 1.4; text-align: center; text-shadow: 1px 1px 0 #292929; word-break: keep-all; text-wrap: balance; }
.game-host[data-game="pokemon"] .pk-dp-acts { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-dp-acts > button { max-width: 100%; white-space: normal; word-break: keep-all; }
.game-host[data-game="pokemon"] .pk-modal.pk-dp:focus { outline: none; }
.game-host[data-game="pokemon"] .pk-dp button:focus-visible { outline: 3px solid #f0a030; outline-offset: 1px; }

/* Trash cans */
.game-host[data-game="pokemon"] .pk-dp-cans { display: grid; grid-template-columns: repeat(5, 48px); gap: 6px; }
.game-host[data-game="pokemon"] .pk-dp-can { position: relative; width: 48px; height: 48px; padding: 0; border: 2px solid #314a62; border-radius: 0; background: #c5d0d6; box-shadow: inset 2px 2px 0 #fff, inset -2px -2px 0 #8a9aa4; cursor: pointer; }
.game-host[data-game="pokemon"] .pk-dp-can > i { position: absolute; inset: 10px 13px 8px; border: 2px solid #3a464e; background: repeating-linear-gradient(90deg, #7b8a94 0 4px, #96a5ae 4px 8px); }
.game-host[data-game="pokemon"] .pk-dp-can > i::before { content: ""; position: absolute; top: -6px; right: -5px; left: -5px; height: 4px; border: 2px solid #3a464e; background: #aab8c0; }
.game-host[data-game="pokemon"] .pk-dp-can.is-empty { background: #eceff1; }
.game-host[data-game="pokemon"] .pk-dp-can.is-empty > i { opacity: .4; }
.game-host[data-game="pokemon"] .pk-dp-can.is-near { border: 4px dashed #d06010; background: #fff0c8; }
.game-host[data-game="pokemon"] .pk-dp-can.is-near > i { inset: 8px 11px 6px; }
.game-host[data-game="pokemon"] .pk-dp-can.is-found { background: #9fe0a8; }
.game-host[data-game="pokemon"] .pk-dp-can.is-found::after { content: "✓"; position: absolute; right: 2px; bottom: 0; color: #14521f; font-size: 16px; font-weight: 900; line-height: 1; }
.game-host[data-game="pokemon"] :is(.pk-dp-can, .pk-dp-tile.is-rock):disabled { opacity: 1; } /* a solved board is there to be looked at */

/* Boards to walk on */
.game-host[data-game="pokemon"] .pk-dp-floor { --cell: 8px; display: block; width: calc(var(--cols) * var(--cell)); height: calc(var(--rows) * var(--cell)); image-rendering: pixelated; }
.game-host[data-game="pokemon"] .pk-dp-rocks { --cell: 24px; display: grid; grid-template-columns: repeat(var(--cols), var(--cell)); grid-auto-rows: var(--cell); }
.game-host[data-game="pokemon"] .pk-dp-tile { position: relative; box-sizing: border-box; width: var(--cell); height: var(--cell); min-height: 0; padding: 0; border: 0; border-radius: 0; background: #d8c89c; box-shadow: inset 0 0 0 1px #c4b284; }
.game-host[data-game="pokemon"] .pk-dp-tile.is-wall { background: #6a5638; box-shadow: inset 0 3px 0 #86704a; }
.game-host[data-game="pokemon"] .pk-dp-tile.is-plate { background: #a08850; box-shadow: inset 0 0 0 3px #6a5638; }
.game-host[data-game="pokemon"] .pk-dp-tile.is-rock { cursor: pointer; }
.game-host[data-game="pokemon"] .pk-dp-tile.is-rock::before { content: ""; position: absolute; inset: 2px; border: 2px solid #3c342c; border-radius: 45% 45% 38% 38%; background: linear-gradient(135deg, #c8c0b4 40%, #928a7e 40%); }
.game-host[data-game="pokemon"] .pk-dp-tile.is-plate.is-rock::before { background: linear-gradient(135deg, #b8e0b8 40%, #6aa070 40%); }
.game-host[data-game="pokemon"] .pk-dp-tile > b { position: relative; z-index: 1; color: #241c14; font-size: 12px; font-weight: 900; line-height: 1; }
.game-host[data-game="pokemon"] .pk-dp-tile.is-rock[aria-pressed="true"]::before { border-color: #d84000; box-shadow: 0 0 0 2px #ffd860; }
.game-host[data-game="pokemon"] .pk-dp-tile.is-me::before { content: ""; position: absolute; inset: 3px; border: 2px solid #fff; border-radius: 50%; background: #d83030; box-shadow: 0 0 0 1px #581010; }
.game-host[data-game="pokemon"] .pk-dp-pad { display: grid; grid-template-columns: repeat(3, 48px); grid-template-rows: repeat(2, 48px); gap: 4px; }
.game-host[data-game="pokemon"] .pk-dp-pad > button { width: 48px; min-width: 0; height: 48px; padding: 0; font-size: 18px; }
.game-host[data-game="pokemon"] .pk-dp-pad > [data-pk-dir="up"] { grid-area: 1 / 2; }
.game-host[data-game="pokemon"] .pk-dp-pad > [data-pk-dir="left"] { grid-area: 2 / 1; }
.game-host[data-game="pokemon"] .pk-dp-pad > [data-pk-dir="down"] { grid-area: 2 / 2; }
.game-host[data-game="pokemon"] .pk-dp-pad > [data-pk-dir="right"] { grid-area: 2 / 3; }

/* Warp panels */
.game-host[data-game="pokemon"] .pk-dp-tower { display: grid; gap: 10px; width: 100%; min-width: 0; }
.game-host[data-game="pokemon"] .pk-dp-lift { display: grid; grid-template-columns: repeat(auto-fill, minmax(48px, 1fr)); gap: 4px; }
.game-host[data-game="pokemon"] .pk-dp-lift > button { min-width: 0; min-height: 44px; padding: 0 2px; }
.game-host[data-game="pokemon"] .pk-dp-lift > [aria-current="true"] { border-color: #f05800; background: #fff0c8; color: #283038; }
.game-host[data-game="pokemon"] .pk-dp-ways { display: grid; gap: 4px; }
.game-host[data-game="pokemon"] .pk-dp-way { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 2px 10px; min-width: 0; min-height: 44px; padding: 6px 10px; border: 2px solid #acbdc5; border-radius: 0; background: #fff; color: #283038; font: inherit; font-size: 14px; text-align: left; cursor: pointer; }
.game-host[data-game="pokemon"] .pk-dp-way > small { color: #4a5862; font-size: 12px; font-weight: 600; word-break: keep-all; }
.game-host[data-game="pokemon"] .pk-dp-way:disabled { opacity: 1; background: #dfe5e8; cursor: default; }
.game-host[data-game="pokemon"] .pk-dp-rooms { display: grid; grid-template-columns: repeat(3, 88px); gap: 6px; }
.game-host[data-game="pokemon"] .pk-dp-room { position: relative; box-sizing: border-box; display: grid; grid-template-columns: repeat(2, 38px); grid-template-rows: repeat(2, 38px); place-content: center; gap: 4px; width: 88px; height: 88px; border: 2px solid #4a627b; background: #8fa6b8; }
/* The number stands on a plate in the colour of its room, over the dashed places of the panels */
.game-host[data-game="pokemon"] .pk-dp-room > b { position: absolute; z-index: 1; top: 50%; left: 50%; transform: translate(-50%, -50%); padding: 1px 4px; background: inherit; color: #182028; font-size: 14px; line-height: 1.2; white-space: nowrap; pointer-events: none; }
.game-host[data-game="pokemon"] .pk-dp-room.is-goal { background: #e8d8a0; }
.game-host[data-game="pokemon"] .pk-dp-room.is-here { border: 3px solid #f05800; background: #fff0c8; }
.game-host[data-game="pokemon"] .pk-dp-room > button { position: relative; width: 38px; height: 38px; min-height: 0; padding: 0; border: 2px solid #30507a; border-radius: 0; background: #b8dcff; box-shadow: inset 0 0 0 3px #e8f4ff; color: #182028; font: inherit; font-size: 14px; font-weight: 800; cursor: pointer; }
/* 2px beyond the border: 42px to hit, and with 4px between two panels the neighbours only touch */
.game-host[data-game="pokemon"] .pk-dp-room > button::after { content: ""; position: absolute; inset: -4px; }
.game-host[data-game="pokemon"] .pk-dp-room > i { width: 38px; height: 38px; box-sizing: border-box; border: 2px dashed #6a8298; }

/* Braille */
.game-host[data-game="pokemon"] .pk-dp-sign { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px 8px; margin: 0; padding: 12px; border: 3px solid #4a4030; background: #b8a888; }
.game-host[data-game="pokemon"] .pk-dp-sign.is-small { justify-content: flex-start; gap: 4px 6px; padding: 6px 8px; border-width: 1px; }
.game-host[data-game="pokemon"] .pk-dp-cell { display: inline-grid; grid-template-columns: repeat(2, 9px); grid-auto-rows: 9px; gap: 3px; padding: 3px; }
.game-host[data-game="pokemon"] .pk-dp-cell > i { border-radius: 50%; background: rgb(60 48 32 / .22); }
.game-host[data-game="pokemon"] .pk-dp-cell > i.is-on { background: #1c140a; box-shadow: 1px 1px 0 #fff4d8; }
.game-host[data-game="pokemon"] .is-small .pk-dp-cell { grid-template-columns: repeat(2, 5px); grid-auto-rows: 5px; gap: 2px; padding: 2px; }
.game-host[data-game="pokemon"] .pk-dp-gap { width: 12px; }
.game-host[data-game="pokemon"] .pk-dp-table { width: 100%; box-sizing: border-box; border: 2px solid #acbdc5; background: #fff; color: #283038; }
.game-host[data-game="pokemon"] .pk-dp-table > summary { min-height: 40px; padding: 8px 10px; box-sizing: border-box; font-size: 14px; font-weight: 700; cursor: pointer; }
.game-host[data-game="pokemon"] .pk-dp-table > section { padding: 0 8px 8px; }
.game-host[data-game="pokemon"] .pk-dp-table h4 { margin: 4px 0; font-size: 13px; }
.game-host[data-game="pokemon"] .pk-dp-letters { display: grid; grid-template-columns: repeat(auto-fill, minmax(56px, 1fr)); gap: 4px; margin: 0; padding: 0; list-style: none; }
.game-host[data-game="pokemon"] .pk-dp-letters > li { display: flex; align-items: center; justify-content: center; gap: 4px; min-width: 0; padding: 2px; border: 1px solid #c8d2d8; font-size: 14px; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-dp-letters .pk-dp-cell { grid-template-columns: repeat(2, 6px); grid-auto-rows: 6px; gap: 2px; padding: 1px; }
.game-host[data-game="pokemon"] .pk-dp-note-line { display: grid; gap: 2px; margin: 0 0 6px; font-size: 13px; font-weight: 600; }
.game-host[data-game="pokemon"] .pk-dp-cross { display: grid; grid-template-columns: repeat(3, 72px); grid-template-rows: repeat(3, 72px); gap: 6px; }
.game-host[data-game="pokemon"] .pk-dp-hole { width: 72px; height: 72px; padding: 0; border: 3px solid #4a4030; border-radius: 50%; background: radial-gradient(#0c0804 45%, #3c3020 75%); color: #fff; font: inherit; font-size: 14px; font-weight: 700; cursor: pointer; }
.game-host[data-game="pokemon"] .pk-dp-hole[data-pk-hole="up"] { grid-area: 1 / 2; }
.game-host[data-game="pokemon"] .pk-dp-hole[data-pk-hole="left"] { grid-area: 2 / 1; }
.game-host[data-game="pokemon"] .pk-dp-hole[data-pk-hole="center"] { grid-area: 2 / 2; }
.game-host[data-game="pokemon"] .pk-dp-hole[data-pk-hole="right"] { grid-area: 2 / 3; }
.game-host[data-game="pokemon"] .pk-dp-hole[data-pk-hole="down"] { grid-area: 3 / 2; }

/* A phone: the walking boards stay on the screen together with the buttons that move on them. */
@container pk-modal (max-width: 559px) {
  .game-host[data-game="pokemon"] .pk-dp-stack { gap: 8px; }
  .game-host[data-game="pokemon"] .pk-dp-view { max-height: 170px; overflow: auto; }
}
@container pk-modal (min-width: 560px) {
  /* The boards to walk on are high: what is pressed stands beside them, on the screen together with them. */
  .game-host[data-game="pokemon"] .pk-dp-stage > :is(.pk-dp-rocks, .pk-dp-view) { grid-column: 1; grid-row: 1 / span 4; max-width: none; }
  .game-host[data-game="pokemon"] .pk-dp-stage:has(> :is(.pk-dp-rocks, .pk-dp-view)) { grid-template-columns: auto minmax(152px, 1fr); grid-template-rows: auto auto auto 1fr; align-items: start; }
  .game-host[data-game="pokemon"] .pk-dp-stage:has(> :is(.pk-dp-rocks, .pk-dp-view)) > :not(.pk-dp-rocks, .pk-dp-view) { grid-column: 2; }
  /* Every floor whole: 178px beside it are the buttons and the edges, 201px over and under it the title, the line said and the last row. */
  .game-host[data-game="pokemon"] .pk-dp-stack:has(.pk-dp-view) { gap: 8px; }
  @supports (width: round(down, 1px, 1px)) {
    .game-host[data-game="pokemon"] .pk-dp-floor { --cell: clamp(8px, round(down, min((100cqw - 178px) / var(--cols), (88dvh - 201px) / var(--rows)), 1px), 16px); }
  }
  .game-host[data-game="pokemon"] .pk-dp-rocks { --cell: 40px; }
  @media (max-height: 789px) { .game-host[data-game="pokemon"] .pk-dp-rocks { --cell: 32px; } }
  @media (max-height: 679px) { .game-host[data-game="pokemon"] .pk-dp-rocks { --cell: 24px; } }
}
`;
