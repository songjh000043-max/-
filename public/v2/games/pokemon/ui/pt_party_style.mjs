// Styles: the party screen (modal + battle switch). Injected with the other menu styles by `ensureMenuStyles()`.
// Everything is measured on the 256 × 192 screen of the original: `--u` is one of its pixels, always a whole number here.

import { assetUrl } from './assets.mjs';
import { RING } from './pt_kit_style.mjs';

const G = '.game-host[data-game="pokemon"]';
const art = (name) => `url("${assetUrl(`ui/party/${name}.png`)}")`;

/** 32 × 48 plates: 24px left cap, a stretched middle column, 4px right cap (the same pixels as the 128 × 48 plate). */
const plate = (selector, name) => ['lead', 'back']
  .map((shape) => `${G} .pk-ptc${shape === 'lead' ? '.is-lead' : ':not(.is-lead)'}${selector} { --plate: ${art(`panel_${shape}_${name}`)}; }`)
  .join('\n');

const HALO = RING.replaceAll('#292929', '#fff');

export const PT_PARTY_CSS = String.raw`
/* Slate of the party screen; its 1px scanlines lie behind the slots only */
.game-host[data-game="pokemon"] .pk-modal.pk-ptp { max-width: 514px; background: #414152; }
.game-host[data-game="pokemon"] .pk-modal.pk-ptp > .pk-modal-body { display: block; flex: 0 1 auto; padding: 0; overflow-x: clip; background: #414152; }
.game-host[data-game="pokemon"] .pk-modal.pk-ptp > .pk-modal-foot { display: block; padding: 4px 8px; border: 0; background: #414152; }

/* Two staggered columns: the right one sits 8px of the original lower */
.game-host[data-game="pokemon"] .pk-ptx { container-type: inline-size; container-name: pk-party; }
.game-host[data-game="pokemon"] .pk-ptx-grid {
  --u: 2px;
  --name: calc(10 * var(--u));
  --small: calc(8.5 * var(--u));
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0;
  padding-bottom: calc(8 * var(--u));
  background: repeating-linear-gradient(180deg, #39394a 0 var(--u), #7b8394 var(--u) calc(2 * var(--u))) calc(16 * var(--u)) calc(7 * var(--u)) / 100% 100% no-repeat;
}
.game-host[data-game="pokemon"] .pk-ptx-grid > :nth-child(even) { top: calc(8 * var(--u)); }

/* Slot */
.game-host[data-game="pokemon"] .pk-ptx-grid > .pk-ptc {
  position: relative;
  display: block;
  width: 100%;
  min-width: 0;
  height: calc(48 * var(--u));
  min-height: 0;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: none;
  box-shadow: none;
  color: #fff;
  font: inherit;
  text-align: left;
  opacity: 1;
  text-shadow: ${RING}, 2px 2px 0 #292929;
}
.game-host[data-game="pokemon"] .pk-ptc > * { position: absolute; }
.game-host[data-game="pokemon"] .pk-ptc-plate,
.game-host[data-game="pokemon"] .pk-ptc::after {
  inset: 0;
  box-sizing: border-box;
  border: 0 solid transparent;
  border-width: 0 calc(4 * var(--u)) 0 calc(24 * var(--u));
  border-image: var(--plate) 0 4 0 24 fill stretch;
  image-rendering: pixelated;
  pointer-events: none;
}
${plate('', 'normal')}
${plate('.is-fainted', 'fainted')}
${plate('.is-out:not(.is-fainted)', 'picked')}
${plate(':is(.is-picked, .is-drop)', 'picked')}
${plate('.is-picked.is-fainted', 'picked_fainted')}
${plate(':is(.is-swap, .is-dragging)', 'swap')}
.game-host[data-game="pokemon"] .pk-ptc.is-empty { --plate: ${art('panel_none')} !important; }

/* Cursor frame of the original: orange on the chosen slot, a white double line on the one that waits to be traded */
.game-host[data-game="pokemon"] .pk-ptc { --frame: ${art('cursor_back')}; }
.game-host[data-game="pokemon"] .pk-ptc.is-lead { --frame: ${art('cursor_lead')}; }
.game-host[data-game="pokemon"] .pk-ptc.is-swap { --frame: ${art('cursor_back_swap')}; }
.game-host[data-game="pokemon"] .pk-ptc.is-lead.is-swap { --frame: ${art('cursor_lead_swap')}; }
.game-host[data-game="pokemon"] .pk-ptc:is(.is-picked, .is-swap, .is-drop, :focus-visible):not(.is-empty)::after { content: ""; position: absolute; border-image-source: var(--frame); }
.game-host[data-game="pokemon"] .pk-ptc:focus-visible,
.game-host[data-game="pokemon"] .pk-modal .pk-ptx-grid > .pk-ptc:is(.is-drop, .is-nodrop) { outline: none; }
@media (hover: hover) {
  .game-host[data-game="pokemon"] .pk-ptc:not(.is-empty, :disabled):hover::after { content: ""; position: absolute; border-image-source: var(--frame); }
}

/* Poké Ball over the upper left corner with the Pokémon on it, item mark at its lower right */
.game-host[data-game="pokemon"] .pk-ptc-mon { z-index: 1; left: 0; top: calc(-1 * var(--u)); width: calc(46 * var(--u)); height: calc(36 * var(--u)); }
.game-host[data-game="pokemon"] .pk-ptc-mon > * { position: absolute; }
.game-host[data-game="pokemon"] .pk-ptc-mon > .pk-pt-ball { left: 0; top: 0; width: calc(32 * var(--u)); height: calc(32 * var(--u)); background-size: calc(32 * var(--u)) calc(64 * var(--u)); }
.game-host[data-game="pokemon"] .pk-ptc-mon > .pk-pt-ball.is-open { background-position: 0 calc(-32 * var(--u)); }
.game-host[data-game="pokemon"] .pk-ptc-icon { left: calc(14 * var(--u)); top: calc(2 * var(--u)); width: calc(32 * var(--u)); height: calc(32 * var(--u)); object-fit: contain; image-rendering: pixelated; }
.game-host[data-game="pokemon"] .pk-ptc-mon > .pk-pt-hold { left: calc(36 * var(--u)); top: calc(24 * var(--u)); width: calc(8 * var(--u)); height: calc(8 * var(--u)); background-size: calc(8 * var(--u)) calc(24 * var(--u)); }
.game-host[data-game="pokemon"] .pk-ptc.is-open .pk-ptc-icon { animation: pk-ptc-hop 420ms steps(1, end) infinite; }
@keyframes pk-ptc-hop { 0%, 100% { transform: translateY(calc(-3 * var(--u))); } 50% { transform: translateY(var(--u)); } }
@media (prefers-reduced-motion: reduce) {
  .game-host[data-game="pokemon"] .pk-ptc.is-open .pk-ptc-icon { animation: none; }
}

/* Name window, level or status, HP */
.game-host[data-game="pokemon"] .pk-ptc-name {
  left: calc(48 * var(--u));
  right: calc(7 * var(--u));
  top: calc(5 * var(--u));
  height: calc(17 * var(--u));
  display: flex;
  align-items: center;
  gap: calc(2 * var(--u));
  font-size: var(--name);
  line-height: 1.05;
}
.game-host[data-game="pokemon"] .pk-ptc-name > strong { flex: 0 1 auto; min-width: 0; font-size: calc(var(--name) * var(--fit, 1)); font-weight: 700; word-break: keep-all; overflow-wrap: anywhere; }
/* The form behind a name is one piece; \`--form-room\` is the line it has in a narrow slot */
.game-host[data-game="pokemon"] .pk-ptc-form { display: inline-block; white-space: nowrap; }
.game-host[data-game="pokemon"] .pk-ptp .pk-ptc-form { font-size: min(1em, calc(var(--form-room, 100cqw) / (0.80 * var(--form-len, 1)))); letter-spacing: clamp(-0.09em, calc((var(--form-room, 100cqw) - 0.87em * var(--form-len, 1)) / var(--form-n, 1)), 0px); }
.game-host[data-game="pokemon"] .pk-ptc-fused { display: none; }
.game-host[data-game="pokemon"] .pk-ptp .pk-ptc.is-fused .pk-ptc-name { height: calc(13 * var(--u)); align-items: flex-end; }
.game-host[data-game="pokemon"] .pk-ptp .pk-ptc-fused { display: block; left: calc(48 * var(--u)); right: calc(7 * var(--u)); top: calc(18 * var(--u)); font-size: max(10px, calc(5.5 * var(--u))); font-weight: 600; line-height: 1.05; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.game-host[data-game="pokemon"] .pk-ptc .pk-pt-gender { margin-left: auto; }
.game-host[data-game="pokemon"] .pk-ptc .pk-pt-gender.is-m { color: #0062de; text-shadow: ${HALO}; }
.game-host[data-game="pokemon"] .pk-ptc .pk-pt-gender.is-f { color: #d81808; text-shadow: ${HALO}; }
.game-host[data-game="pokemon"] .pk-ptc .pk-pt-shiny { width: calc(8 * var(--u)); height: calc(8 * var(--u)); background-size: calc(8 * var(--u)) calc(16 * var(--u)); }
.game-host[data-game="pokemon"] .pk-ptc-lv,
.game-host[data-game="pokemon"] .pk-ptc > .pk-pt-hp-n { top: calc(33 * var(--u)); font-size: var(--small); font-weight: 700; line-height: calc(11 * var(--u)); white-space: nowrap; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-ptc-lv { left: calc(8 * var(--u)); }
.game-host[data-game="pokemon"] .pk-ptc.is-lead > :is(.pk-ptc-lv, .pk-pt-status) { left: calc(13 * var(--u)); }
.game-host[data-game="pokemon"] .pk-ptc > .pk-pt-hp-n { right: calc(12 * var(--u)); word-spacing: calc(-0.8 * var(--u)); }
.game-host[data-game="pokemon"] .pk-ptc > .pk-pt-status { left: calc(8 * var(--u)); top: calc(33 * var(--u)); height: calc(10 * var(--u)); padding: 0 calc(3 * var(--u)); font-size: max(11px, calc(7 * var(--u))); }
.game-host[data-game="pokemon"] .pk-ptc-hp {
  left: calc(49 * var(--u));
  right: calc(12 * var(--u));
  top: calc(25 * var(--u));
  height: calc(6 * var(--u));
  box-sizing: border-box;
  border: 0 solid transparent;
  border-width: 0 calc(4 * var(--u)) 0 calc(15 * var(--u));
  border-image: ${art('hp_bar')} 0 4 0 15 fill stretch;
  image-rendering: pixelated;
}
.game-host[data-game="pokemon"] .pk-ptc-hp > i {
  --a: #62ff62;
  --b: #18c520;
  position: absolute;
  left: 0;
  top: var(--u);
  height: calc(4 * var(--u));
  background: linear-gradient(var(--b) 25%, var(--a) 25% 75%, var(--b) 75%);
}
.game-host[data-game="pokemon"] .pk-ptc-hp[data-pk-hp-tone="mid"] > i { --a: #ffde00; --b: #eeac00; }
.game-host[data-game="pokemon"] .pk-ptc-hp[data-pk-hp-tone="low"] > i { --a: #ff9c9c; --b: #ff4a39; }
.game-host[data-game="pokemon"] .pk-ptc-egg { left: calc(48 * var(--u)); right: calc(8 * var(--u)); bottom: calc(4 * var(--u)); font-size: max(12px, calc(5 * var(--u))); font-weight: 600; line-height: 1.2; word-break: keep-all; text-shadow: ${RING}; }
/* The desk keeps the height of the open menu, so the slots never move */
.game-host[data-game="pokemon"] .pk-ptp-desk { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-content: end; align-items: end; gap: 8px; min-height: 172px; }
.game-host[data-game="pokemon"] .pk-ptx-ask { display: grid; justify-items: start; gap: 4px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-ptx-ask > .pk-ptp-say { justify-self: stretch; }
.game-host[data-game="pokemon"] .pk-ptx-heal { min-height: 40px; }

/* Battle board: short slots, two rows of three (two columns on a phone), never stretched far beyond the art. */
.game-host[data-game="pokemon"] .pk-root .pk-ptb { position: relative; }
.game-host[data-game="pokemon"] .pk-root .pk-ptb .pk-ptx-grid { --u: 1px; --name: 14px; --small: 12px; grid-template-columns: repeat(3, minmax(0, 176px)); justify-content: center; gap: 4px; padding: 0; background: none; }
.game-host[data-game="pokemon"] .pk-root .pk-ptb .pk-ptx-grid > :nth-child(even) { top: 0; }
.game-host[data-game="pokemon"] .pk-root .pk-ptb .pk-ptc-name > strong { font-size: max(11px, calc(var(--name) * var(--fit, 1))); }
.game-host[data-game="pokemon"] .pk-root .pk-ptb .pk-ptc-name { gap: 4px; }
.game-host[data-game="pokemon"] .pk-root .pk-ptb .pk-ptc > .pk-pt-status { top: 31px; height: 15px; padding: 0 5px; font-size: 12px; }
.game-host[data-game="pokemon"] .pk-root .pk-ptb .pk-ptx-grid > .pk-ptc { text-shadow: ${RING}; }
.game-host[data-game="pokemon"] .pk-root .pk-ptb .pk-ptc-egg { bottom: 3px; font-size: 11px; line-height: 12px; }
.game-host[data-game="pokemon"] .pk-root .pk-ptb .pk-ptc-egg > span:not(:last-child) { display: none; } /* the low cards of a battle hold one sentence: how long it takes */
.game-host[data-game="pokemon"] .pk-ptc.pk-party-btn { cursor: pointer; touch-action: manipulation; }
.game-host[data-game="pokemon"] .pk-root .pk-ptb .pk-ptc-mon > .pk-pt-hold { top: calc(21 * var(--u)); }
.game-host[data-game="pokemon"] .pk-root .pk-ptb .pk-pt-hold > .pk-item-icon { width: 16px; height: 16px; }

/* Narrow slots: the same 2× art, the ball and the name closer together, the level and the HP below */
@container pk-party (max-width: 511px) {
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptc-icon { left: 16px; }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptc-form { --form-room: calc(50cqw - 94px); }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptc-mon { width: 80px; }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptc-mon > .pk-pt-hold { left: 62px; top: 42px; }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptc-name { left: 82px; right: 10px; gap: 2px; font-size: 16px; }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptc-fused { left: 82px; right: 10px; }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptc-name > strong { font-size: clamp(11px, calc((50cqw - 107px) / 0.9 / var(--len, 4)), 16px); line-height: 1.1; }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptc .pk-pt-shiny { position: absolute; left: -20px; top: -2px; }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptc-hp { left: 80px; right: 10px; }
  .game-host[data-game="pokemon"] .pk-ptp :is(.pk-ptc-lv, .pk-ptc > .pk-pt-hp-n) { font-size: 15px; }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptc > .pk-pt-hp-n { right: 12px; }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptc > .pk-pt-status { padding: 0 5px; font-size: 13px; }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptc-egg { left: 12px; right: 10px; bottom: 7px; line-height: 14px; }
  .game-host[data-game="pokemon"] .pk-ptp .is-egg .pk-ptc-icon { top: -10px; }
}
@container pk-party (max-width: 499px) {
  .game-host[data-game="pokemon"] .pk-root .pk-ptb .pk-ptx-grid { grid-template-columns: repeat(2, minmax(0, 200px)); }
}
/* Three rows of two on a small phone: the empty edges of the slots lie over each other */
@container pk-party (max-width: 335.98px) {
  .game-host[data-game="pokemon"] .pk-root.is-low .pk-ptb .pk-ptx-grid { gap: 0 4px; margin-top: -5px; }
  .game-host[data-game="pokemon"] .pk-root.is-low .pk-ptb .pk-ptx-grid > .pk-ptc { margin-bottom: -4px; }
}
/* Two rows of three also in a narrow column where the room is short (\`is-low\`): the board is no higher than the moves */
@container pk-party (min-width: 336px) and (max-width: 499px) {
  .game-host[data-game="pokemon"] .pk-root.is-low .pk-ptb .pk-ptx-grid { --name: 12px; grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
/* …and on a phone the ball gives its place to the name and the numbers */
@container pk-party (min-width: 336px) and (max-width: 425px) {
  .game-host[data-game="pokemon"] .pk-root.is-low .pk-ptb .pk-ptx-grid { --small: 11px; }
  .game-host[data-game="pokemon"] .pk-root.is-low .pk-ptb .pk-ptc-mon > .pk-pt-ball { display: none; }
  .game-host[data-game="pokemon"] .pk-root.is-low .pk-ptb .pk-ptc-icon { left: 5px; }
  .game-host[data-game="pokemon"] .pk-root.is-low .pk-ptb .pk-ptc-mon > .pk-pt-hold { left: 26px; }
  .game-host[data-game="pokemon"] .pk-root.is-low .pk-ptb .pk-ptc-name { left: 39px; right: 5px; }
  .game-host[data-game="pokemon"] .pk-root.is-low .pk-ptb .pk-ptc-name > strong { margin-left: calc(min(0, 6 - var(--len, 4)) * 8px); font-size: max(10px, calc(var(--name) * var(--fit, 1))); letter-spacing: calc(min(0, 6 - var(--len, 4)) * 0.12px); white-space: nowrap; overflow: hidden; overflow-wrap: normal; } /* a long nickname starts over the picture */
  .game-host[data-game="pokemon"] .pk-root.is-low .pk-ptb .pk-ptc .pk-pt-shiny { position: absolute; left: -9px; top: -1px; }
  .game-host[data-game="pokemon"] .pk-root.is-low .pk-ptb .pk-ptc-hp { left: 39px; right: 8px; }
  .game-host[data-game="pokemon"] .pk-root.is-low .pk-ptb .pk-ptc > .pk-pt-hp-n { right: 8px; }
  .game-host[data-game="pokemon"] .pk-root.is-low .pk-ptb .pk-ptc.is-lead > :is(.pk-ptc-lv, .pk-pt-status) { left: 9px; }
  .game-host[data-game="pokemon"] .pk-root.is-low .pk-ptb .is-egg .pk-ptc-name { top: 15px; height: 17px; font-size: 12px; }
  .game-host[data-game="pokemon"] .pk-root.is-low .pk-ptb .pk-ptc-egg { display: none; }
}
@container pk-party (max-width: 375px) {
  .game-host[data-game="pokemon"] .pk-root .pk-ptb .is-egg .pk-ptc-name { top: 3px; height: 13px; font-size: 12px; }
  .game-host[data-game="pokemon"] .pk-root .pk-ptb .is-egg .pk-ptc-egg { right: 4px; bottom: 2px; line-height: 11px; }
}
@container pk-party (max-width: 345px) {
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptc-icon { left: 6px; }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptc-form { --form-room: calc(50cqw - 80px); }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptc-mon > .pk-pt-hold { left: 54px; }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptc-name { left: 74px; right: 4px; top: 13px; height: 32px; align-items: flex-start; font-size: 14px; }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptc.is-fused .pk-ptc-name { top: 8px; height: 28px; align-items: flex-start; }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptc-fused { left: 70px; right: 4px; top: 36px; font-size: 10px; letter-spacing: -0.03em; }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptc .pk-pt-gender { position: absolute; right: 4px; bottom: 0; }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptc-name > strong { font-size: clamp(11px, calc((50cqw - 80px) / 0.9 / var(--len, 4)), 14px); }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptc .pk-pt-shiny { left: auto; right: 20px; top: auto; bottom: -1px; }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptc-egg { right: 6px; bottom: 5px; line-height: 13px; }
  .game-host[data-game="pokemon"] .pk-ptp :is(.pk-ptc-lv, .pk-ptc > .pk-pt-hp-n) { font-size: 13px; } /* Lv.100 beside 266/266 */
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptc > .pk-pt-hp-n { right: 9px; }
  .game-host[data-game="pokemon"] .pk-root .pk-ptb .is-egg .pk-ptc-name { left: 12px; top: 32px; }
}
/* Three to a row on a wide board: the art at 1.25×, so both rows fill the room of the four moves */
@container pk-party (min-width: 500px) {
  .game-host[data-game="pokemon"] .pk-root .pk-ptb .pk-ptx-grid { --u: 1.25px; --name: 15px; --small: 13px; grid-template-columns: repeat(3, minmax(0, 192px)); }
  .game-host[data-game="pokemon"] .pk-root .pk-ptb .pk-ptc > .pk-pt-status { top: 40px; height: 16px; padding: 0 6px; font-size: 12px; }
}
/* A low window: the four commands two by two, so all six slots stay whole with the menu open too */
@media (max-height: 640px) { @container pk-modal (min-width: 480px) {
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptp-desk { min-height: 120px; }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptx-ask > .pk-ptp-say { min-height: 52px; }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptp-desk > .pk-ptp-menu { grid-template-columns: repeat(2, auto); }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptp-desk > .pk-ptp-menu > .pk-ptp-cmd { margin: 0; }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptp-desk > .pk-ptp-menu > .pk-ptp-cmd:nth-child(-n+2) { margin-top: -6px; }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptp-desk > .pk-ptp-menu > .pk-ptp-cmd:nth-child(n+3) { margin-bottom: -6px; }
  /* A fifth command (모습 바꾸기): three to a row, no higher than four */
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptp-desk > .pk-ptp-menu.is-five { grid-template-columns: repeat(3, auto); }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptp-desk > .pk-ptp-menu.is-five > :nth-child(3) { margin: -6px 0 0; }
} }
@container pk-modal (max-width: 511px) {
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptp-say { --px: 1; min-height: 52px; font-size: 15px; }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptp-menu { min-width: 160px; }
  /* What the quick heal takes may be a long line: over the two answers, not beside them. */
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptp-desk.is-heal { grid-template-columns: minmax(0, 1fr); }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptp-desk.is-heal > .pk-ptp-menu { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptp-desk.is-heal .pk-ptp-cmd { margin-block: -6px; }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptp-cmd { font-size: 16px; }
}

/* Room for the full 3× screen (by the window itself: the study pane is narrow in a wide browser) */
@media (min-width: 800px) and (min-height: 800px) {
  .game-host[data-game="pokemon"] .pk-modal.pk-ptp { max-width: 770px; }
}
@media (min-height: 800px) { @container pk-modal (min-width: 760px) {
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptx-grid { --u: 3px; }
} }
@media (min-height: 900px) { @container pk-modal (min-width: 760px) {
  .game-host[data-game="pokemon"] .pk-ptp :is(.pk-ptp-say, .pk-ptp-menu, .pk-ptp-end) { --px: 3; }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptp-desk { min-height: 184px; }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptp-say { min-height: 84px; font-size: 21px; }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptp-end { width: 168px; height: 78px; font-size: 22px; }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptp-menu { min-width: 236px; }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptp-cmd { font-size: 20px; }
} }
`;
