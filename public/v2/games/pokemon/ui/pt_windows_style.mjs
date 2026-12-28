// Styles: the story and system windows (see pt_windows.mjs) and the town map view (town_map.mjs).
// The look of the battle sub-screens: slate floor, white boxes with a dark line, blue head lines.
const R = '.game-host[data-game="pokemon"] .pk-win';

export const PT_WINDOWS_CSS = String.raw`
${R} .pk-modal-body { padding: 12px; gap: 12px; background: #414152; scrollbar-width: thin; scrollbar-color: #acbdc5 #414152; }
${R} .pk-modal-foot { padding: 0 12px 12px; border-top: 0; background: #414152; }
${R} :is(p, h3, ol) { margin: 0; }
${R} .pk-modal-body > * { flex: none; }
${R} .pk-modal-foot > .pk-pt-round { width: auto; min-width: 112px; padding: 0 10px; }
${R} .pk-modal-foot > .pk-pt-btn.is-main { min-width: 112px; min-height: 52px; font-size: 16px; }
${R} .pk-modal-foot > .pk-pt-btn:has(+ .is-main) { min-height: 52px; }
${R} .pk-modal-foot > [data-pk-save-reload] { min-height: 44px; }
${R} .pk-win-note { color: #fff; font-size: 13px; line-height: 1.5; word-break: keep-all; }

/* White box, blue head line */
${R} .pk-win-box { min-width: 0; border: 2px solid #292929; background: #fff; }
${R} .pk-win-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 28px; padding: 2px 10px; background: #3152a4; color: #fff; text-shadow: 1px 1px 0 #182c62; }
${R} .pk-win-bar h3 { min-width: 0; font-size: 14px; font-weight: 700; line-height: 1.3; }
${R} .pk-win-bar span { flex: none; font-size: 13px; font-weight: 600; }
${R} .pk-win-in { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; padding: 10px; font-size: 14px; line-height: 1.5; word-break: keep-all; overflow-wrap: anywhere; }
${R} .pk-win-row { display: flex; justify-content: space-between; gap: 12px; padding-bottom: 6px; border-bottom: 1px solid #acbdc5; }
${R} .pk-win-row > span { flex: none; color: #506070; }
${R} .pk-win-row > strong { text-align: right; }

/* A line to say */
${R} .pk-win-say { display: flex; align-items: center; gap: 12px; min-height: 64px; }
${R} .pk-win-say > img { flex: none; }
${R} .pk-win-say > div { display: grid; gap: 2px; min-width: 0; font-size: 16px; font-weight: 700; line-height: 1.45; word-break: keep-all; overflow-wrap: anywhere; }
${R} .pk-win-say .pk-win-clear { color: #2048a0; font-size: 20px; line-height: 1.3; }
${R} .pk-win-say .pk-win-clear + p { font-size: 14px; font-weight: 600; }
${R} .pk-win-say small { color: #506070; font-size: 13px; }

/* Plates to press */
${R} .pk-win-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; align-items: stretch; }
${R} .pk-win-sure { display: grid; gap: 8px; }
${R} .pk-win-list { display: grid; gap: 8px; }
${R} .pk-win-plate { position: relative; box-sizing: border-box; min-width: 0; margin: 0; border: 2px solid #292929; border-radius: 0; background: #d6e6ef; box-shadow: inset 2px 2px 0 #fff, inset -2px -2px 0 #94adbd; color: #283038; font: inherit; text-align: left; cursor: pointer; touch-action: manipulation; }
@media (hover: hover) { ${R} .pk-win-plate:hover { background: #e7f2f8; } }
${R} .pk-win-plate:active { box-shadow: inset 2px 2px 0 #94adbd, inset -2px -2px 0 #fff; }
${R} .pk-win-line { display: grid; grid-template-columns: 32px minmax(0, 1fr) auto; align-items: center; gap: 10px; min-height: 48px; padding: 6px 12px; font-size: 15px; }
${R} .pk-win-types { display: inline-flex; flex-wrap: wrap; justify-content: center; gap: 4px; }
${R} .pk-spray-qty { font-weight: 700; font-variant-numeric: tabular-nums; }

/* The command window fills the row; long place names fold */
${R} .pk-ptp-menu { min-width: 0; }
${R} .pk-ptp-cmd { white-space: normal; word-break: keep-all; line-height: 1.3; }
${R} .pk-ptp-cmd.has-parts { grid-template-columns: 30px minmax(0, auto) minmax(min-content, 1fr); }
${R} .pk-ptp-cmd.has-parts > small { text-align: right; word-break: keep-all; }

/* Starter */
${R} .pk-win-starters { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
${R} .pk-win-starter { display: grid; justify-items: center; align-content: start; gap: 4px; padding: 6px 4px 10px; font-size: 15px; text-align: center; }
${R} .pk-win-starter.is-on { background: #ceffc6; box-shadow: inset 2px 2px 0 #fff, inset -2px -2px 0 #84bd7b; }
${R} .pk-win-stats { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 20px; }
${R} .pk-win-stats > div { display: grid; grid-template-columns: 44px minmax(0, 1fr) 24px; align-items: center; gap: 6px; font-size: 13px; line-height: 1.3; }
${R} .pk-win-stats strong { text-align: right; font-variant-numeric: tabular-nums; }

/* Moves */
${R} .pk-win-move { display: grid; align-content: start; gap: 4px; }
${R} .pk-win-move.is-new { padding: 0; border: 0; background: none; }
${R} .pk-win-plate.pk-win-move { padding: 10px; }
${R} .pk-win-move-top { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 6px; }
${R} .pk-win-move-top > strong { flex: 1 1 auto; font-size: 15px; }
${R} .pk-win-move-num { display: flex; flex-wrap: wrap; gap: 2px 12px; color: #506070; font-size: 13px; }
${R} .pk-win-move-num b { color: #283038; font-variant-numeric: tabular-nums; }
${R} .pk-win-move-desc { font-size: 13px; line-height: 1.45; word-break: keep-all; }

/* Evolution */
${R} .pk-evo-stage { --pk-evo-step: 300ms; position: relative; width: 100%; aspect-ratio: 4 / 3; max-height: 52vh; overflow: hidden; box-sizing: border-box; border: 2px solid #292929; background: linear-gradient(#6fbdf0 0 34%, #8fd0f6 34% 67%, #b8e4fb 67%); isolation: isolate; }
${R} .pk-evo-rays { position: absolute; left: 50%; top: 50%; width: 190%; aspect-ratio: 1; margin: -95% 0 0 -95%; background: repeating-conic-gradient(from 0deg, rgba(255, 255, 255, 0.42) 0deg 8deg, rgba(255, 255, 255, 0) 8deg 22.5deg); animation: pk-evo-spin 18s linear infinite; }
${R} .pk-evo-star { position: absolute; width: 6px; height: 6px; margin: -3px 0 0 -3px; background: #fff; transform: rotate(45deg); opacity: 0.25; animation: pk-evo-twinkle 1.9s ease-in-out infinite; }
${R} .pk-evo-mon { position: absolute; left: 50%; top: 52%; margin: -96px 0 0 -96px; transform: scale(1); transform-origin: 50% 60%; opacity: 1; transition: transform var(--pk-evo-step) ease-in-out, opacity var(--pk-evo-step) ease-in-out, filter 380ms ease; will-change: transform, opacity; }
${R} .pk-evo-stage[data-show="from"] .pk-evo-to,
${R} .pk-evo-stage[data-show="to"] .pk-evo-from { opacity: 0; transform: scale(0.46); }
${R} .pk-evo-stage:is([data-phase="glow"], [data-phase="morph"], [data-phase="flash"]) .pk-evo-mon { filter: brightness(0) invert(1) drop-shadow(0 0 6px rgba(255, 255, 255, 0.9)); }
${R} .pk-evo-stage:is([data-phase="morph"], [data-phase="flash"]) .pk-evo-rays { animation-duration: 5s; }
${R} .pk-evo-flash { position: absolute; inset: 0; background: #fff; opacity: 0; pointer-events: none; transition: opacity 620ms ease-out; }
${R} .pk-evo-stage[data-phase="flash"] .pk-evo-flash { opacity: 1; transition: opacity 260ms ease-in; }
${R} .pk-evo-stage[data-phase="done"] .pk-evo-mon { transition: none; }
@media (max-height: 480px) { ${R} .pk-evo-stage { max-height: max(132px, calc(100dvh - 236px)); } }
@keyframes pk-evo-spin { to { transform: rotate(360deg); } }
@keyframes pk-evo-twinkle { 0%, 100% { opacity: 0.2; transform: rotate(45deg) scale(0.7); } 50% { opacity: 0.95; transform: rotate(45deg) scale(1.25); } }
@media (prefers-reduced-motion: reduce) {
  ${R} :is(.pk-evo-rays, .pk-evo-star) { animation: none; }
  ${R} :is(.pk-evo-mon, .pk-evo-flash) { transition: none; }
}

/* Hall of Fame */
${R} .pk-win-hof { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px 6px; }
${R} .pk-win-hof > div { display: grid; justify-items: center; text-align: center; font-size: 13px; line-height: 1.35; }
${R} .pk-win-hof strong { font-size: 14px; }
${R} .pk-win-hof .pk-pt-shiny { margin-left: 3px; vertical-align: -3px; }

/* Guide */
${R} .pk-win-goal { font-size: 16px; }
${R} .pk-win-log { display: grid; gap: 10px; padding: 0; list-style: none; }
${R} .pk-win-log > li { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 2px 10px; }
${R} .pk-win-log > li + li { padding-top: 10px; border-top: 1px solid #acbdc5; }
${R} .pk-win-log span { color: #2048a0; font-size: 13px; font-weight: 700; }
${R} .pk-win-log p { flex: 1 0 100%; color: #506070; font-size: 13px; }

/* DEV */
${R} .pk-win-in > .pk-switch { justify-self: start; min-height: 40px; color: #283038; font-size: 14px; }
${R} .pk-win-dev-line { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 8px; }
${R} .pk-win-dev-line.is-field { grid-template-columns: minmax(0, 1fr) auto; }
${R} .pk-win-dev-line.is-two { grid-template-columns: repeat(2, minmax(0, 1fr)); }
${R} .pk-win-dev-line.is-gen { grid-template-columns: auto auto minmax(0, 1fr) minmax(0, 1fr); }
${R} .pk-win-dev-line.is-four { grid-template-columns: repeat(4, auto); }
${R} .pk-win-dev-line.is-four > .pk-pt-btn { padding-inline: 6px; white-space: nowrap; }
${R} .pk-win-dev-line > label { display: flex; align-items: center; gap: 6px; min-height: 40px; font-size: 14px; white-space: nowrap; }
${R} .pk-win-dev-line input[type="number"] { width: 72px; }
${R} .pk-win-dev-line input[type="checkbox"] { width: 20px; height: 20px; margin: 0; accent-color: #286c84; }
${R} .pk-input { border: 2px solid #5a5a6b; border-radius: 0; background: #fff; color: #283038; color-scheme: light; }

/* Town map: the map at a whole scale, what is under the finger beside or below it */
${R} .pk-tmap { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; min-width: 0; }
${R} .pk-tmap-banner { display: flex; align-items: center; gap: 10px; min-height: 40px; box-sizing: border-box; padding: 4px 12px; border: 2px solid #292929; background: #fff; font-size: 14px; font-weight: 700; line-height: 1.4; word-break: keep-all; }
${R} .pk-tmap-banner-ico { flex: none; display: grid; place-items: center; width: 32px; height: 32px; color: #506070; }
${R} .pk-tmap-banner-ico img { width: 32px; height: 32px; image-rendering: pixelated; }
${R} .pk-tmap-banner-ico svg { width: 18px; height: 18px; }
${R} .pk-tmap-frame { width: 100%; box-sizing: content-box; justify-self: center; border: 2px solid #292929; border-radius: 0; margin-inline: -2px; }
${R} .pk-tmap-side { display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; gap: 10px; min-width: 0; }
${R} .pk-tmap-info-in { display: grid; align-content: start; gap: 8px; min-height: 146px; padding: 10px; font-size: 14px; line-height: 1.5; word-break: keep-all; }
${R} .pk-tmap-info-in > .pk-tmap-fly { align-self: end; }
${R} .pk-win-bar .pk-tmap-swatch { flex: none; }
${R} .pk-tmap-name { flex: 1 1 auto; min-width: 0; font-size: 15px; }
${R} .pk-tmap-state { font-size: 13px; font-weight: 700; color: #2048a0; }
${R} .pk-tmap-state.is-locked { color: #8a3040; }
${R} .pk-tmap-state.is-terrain { color: #506070; }
${R} .pk-tmap-tags { display: flex; flex-wrap: wrap; gap: 4px; }
${R} .pk-tmap-tag { display: inline-flex; align-items: center; min-height: 28px; box-sizing: border-box; padding: 1px 6px; border: 1px solid #94adbd; background: #e7f2f8; font-size: 12px; font-weight: 600; }
/* A name to press: 6px beyond its border, 40px to hit; the lines stand so far apart that two of them only touch */
${R} .pk-tmap-tags:has(> button) { row-gap: 12px; }
${R} button.pk-tmap-tag { position: relative; }
${R} button.pk-tmap-tag::after { content: ""; position: absolute; inset: -7px -3px; }
${R} .pk-tmap-lock-ico { flex: none; display: inline-grid; width: 12px; height: 12px; }
${R} .pk-tmap-lockbadge { position: absolute; top: 6px; right: 6px; z-index: 4; display: inline-flex; align-items: center; gap: 5px; padding: 3px 8px; border: 2px solid #292929; background: #414152; color: #fff; font-size: 13px; font-weight: 700; line-height: 1.4; white-space: nowrap; pointer-events: none; }
${R} .pk-tmap-legend { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; color: #fff; font-size: 13px; }
${R} .pk-tmap-legend > span:not(.pk-tmap-swatch) { margin-right: 8px; }
${R} .pk-tmap-swatch { display: inline-block; width: 12px; height: 12px; box-sizing: border-box; border: 2px solid #fff; box-shadow: 0 0 0 1px #292929; }
${R} .pk-tmap-swatch.is-red { background: #f66a6a; }
${R} .pk-tmap-swatch.is-blue { background: #738bff; }
${R} .pk-tmap-swatch.is-green { background: #94d529; }
${R} .pk-tmap-swatch.is-locked { background: #9c9c9c; }
${R} .pk-tmap-lead { display: flex; align-items: center; justify-content: space-between; gap: 10px; width: 100%; box-sizing: border-box; min-height: 40px; margin: 0; padding: 8px 10px; border: 0; border-radius: 0; background: #fff; color: #283038; font: inherit; text-align: left; }
${R} button.pk-tmap-lead { cursor: pointer; }
@media (hover: hover) { ${R} button.pk-tmap-lead:hover { background: #e7f2f8; color: #283038; } }
${R} p.pk-tmap-lead.is-waiting { color: #506070; font-size: 13px; line-height: 1.45; word-break: keep-all; }
${R} .pk-tmap-lead + .pk-tmap-lead { border-top: 1px solid #acbdc5; }
${R} .pk-tmap-lead.is-here { background: #ceffc6; }
${R} .pk-tmap-lead.is-locked { background: #e7ebee; color: #506070; }
${R} .pk-tmap-lead-text { display: grid; min-width: 0; font-size: 14px; line-height: 1.4; word-break: keep-all; }
${R} .pk-tmap-lead-text > span { font-size: 13px; }
${R} .pk-tmap-lead-here { flex: none; font-size: 13px; font-weight: 700; }
@container pk-modal (min-width: 480px) {
  ${R} .pk-tmap-frame { width: 432px; }
}
@media (min-height: 730px) {
  @container pk-modal (min-width: 920px) {
    ${R} .pk-tmap { grid-template-columns: 652px minmax(0, 1fr); }
    ${R} .pk-tmap-banner { grid-column: 1 / -1; }
    ${R} .pk-tmap-frame { width: 648px; margin-inline: 0; }
    ${R} .pk-tmap-side { max-height: 508px; overflow-y: auto; scrollbar-width: thin; scrollbar-color: #acbdc5 #414152; }
    ${R} .pk-tmap-info-in { min-height: 230px; }
  }
}
@container pk-modal (max-width: 480px) {
  ${R} .pk-win-grid { grid-template-columns: minmax(0, 1fr); }
  ${R} .pk-win-hof { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  ${R} .pk-win-dev-line.is-gen { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  ${R} .pk-win-say > div { font-size: 15px; }
  ${R} .pk-win-stats { gap: 6px 12px; }
}
`;
