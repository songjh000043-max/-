// Styles of the ruins: the tablet on its stone wall, the hidden rooms and the notebook of Unown (see alph_ruins.mjs).

const X = '.game-host[data-game="pokemon"] .pk-alph';

/** `frame`, `buttons` = URLs of the two sheets. A piece is 32×32 of a 32×512 strip. */
export const alphCss = ({ frame, buttons }) => `
${X} { --cell: 48px; }
${X} .pk-alph-stack { display: grid; gap: 10px; min-width: 0; }
${X} .pk-alph-rooms { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
${X} .pk-alph-room { display: grid; grid-template-columns: 48px minmax(0, 1fr); align-items: center; gap: 2px 10px; min-height: 64px; padding: 8px; border: 2px solid #acbdc5; background: #fff; color: #283038; font: inherit; text-align: left; cursor: pointer; }
${X} .pk-alph-room:hover:not(:disabled), ${X} .pk-alph-room:focus-visible { border-color: #d08020; background: #fff6df; }
${X} .pk-alph-room:disabled { cursor: default; opacity: .65; }
${X} .pk-alph-room img { grid-row: span 2; width: 48px; height: 48px; object-fit: contain; image-rendering: pixelated; }
${X} .pk-alph-room strong { font-size: 14px; }
${X} .pk-alph-room small { color: #5b6670; font-size: 12px; line-height: 1.35; word-break: keep-all; }
${X} .pk-alph-wall { display: grid; place-content: center; margin: 0 auto; padding: 10px; border: 2px solid #3c2a14; background: #7a5a2c url("${frame}") -128px -48px / 512px auto; image-rendering: pixelated; }
${X} .pk-alph-board { display: grid; grid-template-columns: repeat(6, var(--cell)); grid-auto-rows: var(--cell); background: #57401f; touch-action: manipulation; }
${X} .pk-alph-cell { position: relative; min-width: 0; padding: 0; border: 0; box-shadow: inset 0 0 0 1px #6d5229; background: #4a3618; }
${X} .pk-alph-cell.is-home { box-shadow: inset 0 0 0 1px #b08a4a; background: #2f2310; }
${X} .pk-alph-cell > button { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; padding: 0; border: 0; background: none; cursor: pointer; }
${X} .pk-alph-cell > button:focus-visible { outline: 3px solid #f0a030; outline-offset: -3px; z-index: 2; }
${X} .pk-alph-cell.can-drop > button:hover { background: rgb(255 226 150 / .35); }
${X} .pk-alph-cell.is-drop { box-shadow: inset 0 0 0 3px #ffd860; }
${X} .pk-alph-tile { touch-action: none; }
${X} .pk-alph-tile > i, ${X} .pk-alph-ghost { display: block; width: 100%; height: 100%; background-size: 100% 1600%; background-repeat: no-repeat; image-rendering: pixelated; }
${X} .pk-alph-ghost { width: var(--cell); height: var(--cell); box-shadow: 0 4px 10px rgb(0 0 0 / .5); }
${X} .pk-alph-tile[aria-pressed="true"] { z-index: 1; box-shadow: 0 0 0 3px #ffd860; }
${X} .pk-alph-tile.is-fixed { cursor: default; }
${X} .pk-alph-tile.is-dragging { opacity: .35; }
${X} .pk-alph-tools { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
${X} .pk-alph-tool { display: grid; justify-items: center; align-content: center; gap: 2px; min-height: 52px; padding: 4px; border: 2px solid #314a62; background: #fff; color: #283038; font: inherit; font-size: 13px; font-weight: 700; cursor: pointer; }
${X} .pk-alph-tool::before { content: ""; width: 32px; height: 16px; background: url("${buttons}") 0 -32px no-repeat; image-rendering: pixelated; }
${X} .pk-alph-tool:hover:not(:disabled)::before, ${X} .pk-alph-tool:focus-visible::before { background-position-y: -80px; }
${X} .pk-alph-tool:disabled { cursor: default; color: #7a838c; }
${X} .pk-alph-tool:disabled::before { background-position-y: -128px; }
${X} .pk-alph-list { display: grid; gap: 6px; }
${X} .pk-alph-list > div { display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 4px 8px; border: 2px solid #acbdc5; background: #fff; color: #283038; font-size: 13px; }
${X} .pk-alph-list span { flex: 1 1 auto; min-width: 0; word-break: keep-all; }
${X} .pk-alph-list .is-gone { opacity: .55; }
${X} .pk-alph-page { min-height: 260px; padding: 12px; border: 2px solid #8a6a34; background: #fbf3dc; color: #3a2c12; font-size: 14px; line-height: 1.6; }
${X} .pk-alph-page p { margin: 0 0 10px; white-space: pre-line; }
${X} .pk-alph-page h3 { margin: 0 0 8px; font-size: 15px; }
${X} .pk-alph-letters { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; margin: 0; padding: 0; list-style: none; }
${X} .pk-alph-letters li { display: grid; justify-items: center; min-width: 0; padding: 4px 0; border: 1px solid #d8c594; background: #fffaf0; font-size: 11px; }
${X} .pk-alph-letters img { width: 40px; height: 40px; object-fit: contain; image-rendering: pixelated; }
${X} .pk-alph-letters .is-unknown b { display: grid; place-items: center; width: 40px; height: 40px; color: #b7a474; font-size: 18px; }
${X} .pk-alph-word { display: flex; flex-wrap: wrap; gap: 0 14px; margin: 0 0 10px; }
${X} .pk-alph-word > span { display: inline-flex; flex-wrap: wrap; }
${X} .pk-alph-word img { width: 26px; height: 32px; object-fit: contain; image-rendering: pixelated; }
${X} .pk-alph-turn { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
/* By the window, not the browser: the pane beside a study card is narrow in a wide one */
@container pk-modal (max-width: 372px) { ${X} :is(.pk-alph-stack, .pk-alph-ghost) { --cell: 42px; } ${X} .pk-alph-wall { padding: 6px; } }
@media (min-height: 800px) { @container pk-modal (min-width: 480px) { ${X} :is(.pk-alph-stack, .pk-alph-ghost) { --cell: 64px; } } }
`;
