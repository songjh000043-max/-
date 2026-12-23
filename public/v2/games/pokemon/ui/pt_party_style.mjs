// Styles: the party screen (modal + battle switch). Injected with the other menu styles by `ensureMenuStyles()`.
// Everything is measured on the 256 × 192 screen of the original: `--u` is one of its pixels.

import { assetUrl } from './assets.mjs';

const G = '.game-host[data-game="pokemon"]';
const art = (name) => `url("${assetUrl(`ui/party/${name}.png`)}")`;

/** 32 × 48 plates: 24px left cap, a stretched middle column, 4px right cap. */
const plate = (selector, name) => ['lead', 'back']
  .map((shape) => `${G} .pk-ptc${shape === 'lead' ? '.is-lead' : ':not(.is-lead)'}${selector} { --plate: ${art(`panel_${shape}_${name}`)}; }`)
  .join('\n');

/** `--u` by the width of the board; slots stretch sideways to fill what is left. */
const scale = (rules) => rules.map(([min, u]) => `@container pk-party (min-width: ${min}px) { ${G} .pk-ptx-grid { --u: ${u}px; } }`).join('\n');

export const PT_PARTY_CSS = String.raw`
/* Slate scanlines of the party screen: 1px #39394a, 1px #7b8394 */
.game-host[data-game="pokemon"] .pk-modal.pk-ptp,
.game-host[data-game="pokemon"] .pk-ptb {
  --scan: 2px;
  background: repeating-linear-gradient(180deg, #39394a 0 var(--scan), #7b8394 var(--scan) calc(var(--scan) * 2));
}
.game-host[data-game="pokemon"] .pk-modal.pk-ptp { max-width: 770px; }
.game-host[data-game="pokemon"] .pk-modal.pk-ptp > .pk-modal-body { display: block; flex: 0 1 auto; padding: 0; overflow-x: clip; background: none; }
.game-host[data-game="pokemon"] .pk-modal.pk-ptp > .pk-modal-foot { display: block; padding: 6px 14px 8px; border: 0; background: none; }

/* Two staggered columns: the right one sits 8px of the original lower */
.game-host[data-game="pokemon"] .pk-ptx { container-type: inline-size; container-name: pk-party; }
.game-host[data-game="pokemon"] .pk-ptx-grid {
  --u: 1.25px;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0;
  padding-bottom: calc(8 * var(--u));
}
${scale([[376, 1.5], [448, 1.75], [512, 2], [640, 2.5], [768, 3]])}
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
  text-shadow: var(--u) var(--u) 0 #292929, var(--u) 0 0 #292929, 0 var(--u) 0 #292929;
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
${plate(':is(.is-picked, .is-drop)', 'picked')}
${plate('.is-picked.is-fainted', 'picked_fainted')}
${plate(':is(.is-swap, .is-dragging)', 'swap')}
.game-host[data-game="pokemon"] .pk-ptc.is-empty { --plate: ${art('panel_none')} !important; }

/* Cursor frame of the original: orange on the chosen slot, a white double line on the one that waits to be traded */
.game-host[data-game="pokemon"] .pk-ptc { --frame: ${art('cursor_back')}; }
.game-host[data-game="pokemon"] .pk-ptc.is-lead { --frame: ${art('cursor_lead')}; }
.game-host[data-game="pokemon"] .pk-ptc.is-swap { --frame: ${art('cursor_back_swap')}; }
.game-host[data-game="pokemon"] .pk-ptc.is-lead.is-swap { --frame: ${art('cursor_lead_swap')}; }
.game-host[data-game="pokemon"] .pk-ptc:is(.is-picked, .is-swap, .is-drop, :focus-visible):not(.is-empty)::after { content: ""; position: absolute; z-index: 1; border-image-source: var(--frame); }
.game-host[data-game="pokemon"] .pk-ptc:focus-visible,
.game-host[data-game="pokemon"] .pk-modal .pk-ptx-grid > .pk-ptc:is(.is-drop, .is-nodrop) { outline: none; }
@media (hover: hover) {
  .game-host[data-game="pokemon"] .pk-ptc:not(.is-empty, :disabled):hover::after { content: ""; position: absolute; z-index: 1; border-image-source: var(--frame); }
}

/* Poké Ball with the Pokémon on it, item mark at its lower right */
.game-host[data-game="pokemon"] .pk-ptc-mon { left: 0; top: calc(-2 * var(--u)); width: calc(46 * var(--u)); height: calc(36 * var(--u)); }
.game-host[data-game="pokemon"] .pk-ptc-mon > * { position: absolute; }
.game-host[data-game="pokemon"] .pk-ptc-mon > .pk-pt-ball { left: 0; top: 0; width: calc(32 * var(--u)); height: calc(32 * var(--u)); background-size: calc(32 * var(--u)) calc(64 * var(--u)); }
.game-host[data-game="pokemon"] .pk-ptc-mon > .pk-pt-ball.is-open { background-position: 0 calc(-32 * var(--u)); }
.game-host[data-game="pokemon"] .pk-ptc-icon { left: calc(14 * var(--u)); top: calc(2 * var(--u)); width: calc(32 * var(--u)); height: calc(32 * var(--u)); object-fit: contain; image-rendering: pixelated; }
.game-host[data-game="pokemon"] .pk-ptc-mon > .pk-pt-hold { left: calc(34 * var(--u)); top: calc(24 * var(--u)); width: calc(8 * var(--u)); height: calc(8 * var(--u)); background-size: calc(8 * var(--u)) calc(24 * var(--u)); }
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
  gap: calc(1 * var(--u));
  font-size: calc(10.5 * var(--u));
  line-height: 1.05;
}
.game-host[data-game="pokemon"] .pk-ptc-name > strong { flex: 0 1 auto; min-width: min(calc(56 * var(--u)), calc(100% - 21 * var(--u))); font-weight: 700; word-break: keep-all; overflow-wrap: anywhere; }
.game-host[data-game="pokemon"] .pk-ptc .pk-pt-gender.is-m { color: #0073ff; text-shadow: var(--u) var(--u) 0 #7bbdee, var(--u) 0 0 #7bbdee, 0 var(--u) 0 #7bbdee; }
.game-host[data-game="pokemon"] .pk-ptc .pk-pt-gender.is-f { color: #ee2010; text-shadow: var(--u) var(--u) 0 #ffacbd, var(--u) 0 0 #ffacbd, 0 var(--u) 0 #ffacbd; }
.game-host[data-game="pokemon"] .pk-ptc .pk-pt-shiny { width: calc(8 * var(--u)); height: calc(8 * var(--u)); background-size: calc(8 * var(--u)) calc(16 * var(--u)); }
.game-host[data-game="pokemon"] .pk-ptc-lv,
.game-host[data-game="pokemon"] .pk-ptc > .pk-pt-hp-n { top: calc(33 * var(--u)); font-size: calc(9 * var(--u)); font-weight: 700; line-height: calc(11 * var(--u)); white-space: nowrap; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-ptc-lv { left: calc(7 * var(--u)); }
.game-host[data-game="pokemon"] .pk-ptc > .pk-pt-hp-n { right: calc(13 * var(--u)); word-spacing: calc(-0.8 * var(--u)); }
.game-host[data-game="pokemon"] .pk-ptc > .pk-pt-status { left: calc(8 * var(--u)); top: calc(34 * var(--u)); height: calc(9 * var(--u)); padding: 0 calc(3 * var(--u)); border-radius: var(--u); font-size: calc(7.5 * var(--u)); }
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
.game-host[data-game="pokemon"] .pk-ptc-egg { left: calc(8 * var(--u)); right: calc(8 * var(--u)); bottom: calc(4 * var(--u)); font-size: max(10px, calc(6 * var(--u))); font-weight: 600; line-height: 1.2; text-align: right; word-break: keep-all; text-shadow: 1px 1px 0 #292929; }
.game-host[data-game="pokemon"] .pk-ptc-out {
  left: calc(43 * var(--u));
  top: calc(33 * var(--u));
  padding: 0 4px;
  border: 1px solid #292929;
  background: #ffde00;
  color: #292929;
  font-size: 11px;
  font-weight: 700;
  line-height: 13px;
  text-shadow: none;
  white-space: nowrap;
}

/* Windows: message, command menu, round button */
.game-host[data-game="pokemon"] :is(.pk-ptp-say, .pk-ptp-menu) {
  box-sizing: border-box;
  border: 12px solid transparent;
  border-image: ${art('window')} 6 fill / 12px stretch;
  image-rendering: pixelated;
  color: #5a5a52;
  font-weight: 700;
}
.game-host[data-game="pokemon"] .pk-ptp-say { display: flex; align-items: center; min-width: 0; min-height: 60px; padding: 0 4px; font-size: 16px; line-height: 1.3; word-break: keep-all; overflow-wrap: anywhere; }
.game-host[data-game="pokemon"] .pk-ptp-end {
  box-sizing: border-box;
  align-self: end;
  min-width: 112px;
  min-height: 52px;
  margin: 0;
  padding: 0 4px;
  border: 12px solid transparent;
  border-radius: 0;
  border-image: ${art('button')} 6 fill / 12px stretch;
  background: none;
  box-shadow: none;
  color: #fff;
  font: inherit;
  font-size: 15px;
  font-weight: 700;
  line-height: 1;
  text-shadow: 1px 1px 0 #292929, 1px 0 0 #292929, 0 1px 0 #292929;
  white-space: nowrap;
  image-rendering: pixelated;
  cursor: pointer;
  touch-action: manipulation;
}
.game-host[data-game="pokemon"] .pk-ptp-end:is(:active, :focus-visible) { border-image-source: ${art('button_on')}; outline: none; }
@media (hover: hover) { .game-host[data-game="pokemon"] .pk-ptp-end:hover { border-image-source: ${art('button_on')}; } }
.game-host[data-game="pokemon"] .pk-ptp-menu { display: grid; min-width: 190px; }
.game-host[data-game="pokemon"] .pk-ptp-cmd {
  position: relative;
  min-width: 0;
  min-height: 36px;
  margin: 0;
  padding: 0 10px 0 26px;
  border: 0;
  border-radius: 0;
  background: none;
  box-shadow: none;
  color: #5a5a52;
  font: inherit;
  font-size: 16px;
  font-weight: 700;
  text-align: left;
  text-shadow: 1px 1px 0 #acbdbd;
  white-space: nowrap;
  cursor: pointer;
  touch-action: manipulation;
}
.game-host[data-game="pokemon"] .pk-ptp-cmd::before {
  content: "";
  position: absolute;
  left: 6px;
  top: 50%;
  width: 12px;
  height: 20px;
  margin-top: -10px;
  background: #5a5a52;
  clip-path: polygon(0 0, 2px 0, 2px 2px, 4px 2px, 4px 4px, 6px 4px, 6px 6px, 8px 6px, 8px 8px, 10px 8px, 10px 12px, 8px 12px, 8px 14px, 6px 14px, 6px 16px, 4px 16px, 4px 18px, 2px 18px, 2px 20px, 0 20px);
  opacity: 0;
}
.game-host[data-game="pokemon"] .pk-ptp-menu:not(:has(.pk-ptp-cmd:hover, .pk-ptp-cmd:focus-visible)) > .pk-ptp-cmd:first-child::before,
.game-host[data-game="pokemon"] .pk-ptp-cmd:focus-visible::before { opacity: 1; }
.game-host[data-game="pokemon"] .pk-ptp-cmd:focus-visible { outline: none; }
.game-host[data-game="pokemon"] .pk-ptp-cmd:disabled { color: #9ca4a4; text-shadow: none; cursor: default; }
@media (hover: hover) { .game-host[data-game="pokemon"] .pk-ptp-cmd:hover:not(:disabled)::before { opacity: 1; } }

/* The desk keeps the height of the open menu, so the slots never move */
.game-host[data-game="pokemon"] .pk-ptp-desk { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-content: end; align-items: end; gap: 8px; min-height: 168px; }

/* Battle switch: the board takes the place of the controls panel, the menu opens over its lower right corner */
.game-host[data-game="pokemon"] .pk-ctrl-panel:has(> .pk-ptb:only-child) { padding: 0; border: 0; background: none; box-shadow: none; }
.game-host[data-game="pokemon"] .pk-ptb { position: relative; display: block; padding: 4px 6px 6px; border: 2px solid #414152; border-radius: 8px; box-sizing: border-box; }
.game-host[data-game="pokemon"] .pk-ptb .pk-ptx-grid { --u: 1.25px !important; }
.game-host[data-game="pokemon"] .pk-ptc.pk-party-btn { cursor: pointer; touch-action: manipulation; }
.game-host[data-game="pokemon"] .pk-ptb-desk { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-content: end; align-items: end; gap: 6px; height: 44px; margin-top: 4px; }
.game-host[data-game="pokemon"] .pk-ptb-desk > .pk-ptp-say { height: 44px; min-height: 0; border-width: 8px; border-image-width: 8px; font-size: 14px; line-height: 1.15; }
.game-host[data-game="pokemon"] .pk-ptb-desk > .pk-ptp-end { min-height: 44px; }
.game-host[data-game="pokemon"] .pk-ptb-desk > .pk-ptp-menu { position: relative; z-index: 3; min-width: 160px; }
@media (max-height: 700px) {
  .game-host[data-game="pokemon"] .pk-ptb .pk-ptx-grid { --u: 1.05px !important; }
}
@container pk-party (max-width: 375px) { .game-host[data-game="pokemon"] .pk-ptc > .pk-ptc-out { left: 0; top: -2px; } }

/* Room for the full 3× screen: the windows and the 56 × 26 button take the same scale as the slots */
@media (min-width: 800px) and (min-height: 900px) {
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptp-desk { min-height: 212px; }
  .game-host[data-game="pokemon"] .pk-ptp :is(.pk-ptp-say, .pk-ptp-menu, .pk-ptp-end) { border-width: 18px; border-image-width: 18px; }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptp-say { min-height: 78px; font-size: 21px; }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptp-end { width: 168px; height: 78px; padding: 0; font-size: 22px; text-shadow: 2px 2px 0 #292929, 2px 0 0 #292929, 0 2px 0 #292929; }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptp-menu { min-width: 236px; }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptp-cmd { min-height: 34px; font-size: 20px; }
}

@container pk-modal (max-width: 600px) {
  .game-host[data-game="pokemon"] .pk-modal.pk-ptp > .pk-modal-foot { padding: 6px; }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptp-say { min-height: 52px; font-size: 15px; }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptp-menu { min-width: 168px; }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptp-end { min-width: 96px; }
}
@media (min-width: 700px) and (max-height: 799px) {
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptx-grid { --u: 2.5px; }
}
@media (max-height: 720px) {
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptx-grid { --u: 2px; }
}
`;
