// Styles: the Platinum parts shared by the party, bag, PC and detail (see pt_kit.mjs).
import { assetUrl } from './assets.mjs';

const art = (rel) => `url("${assetUrl(rel)}")`;

/** Dark 1px outline of white text on a coloured plate. */
export const RING = '1px 0 0 #292929, -1px 0 0 #292929, 0 1px 0 #292929, 0 -1px 0 #292929, 1px 1px 0 #292929, -1px 1px 0 #292929, 1px -1px 0 #292929, -1px -1px 0 #292929';

export const PT_KIT_CSS = String.raw`
/* The pictures of style.css, which cannot ask assetUrl itself */
.game-host[data-game="pokemon"] {
  --pk-art-field: ${art('ui/hub/standard_field.png')};
  --pk-art-cursor: ${art('ui/start_menu/cursor.png')};
  --pk-art-ball: ${art('ui/ball_throws/poke_ball.png')};
  --pk-art-message: ${art('ui/hub/message_box_00.png')};
}
.game-host[data-game="pokemon"] .pk-pt {
  --pt-line: #182c38;
  --pt-ink: #283038;
  --pt-soft: #506070;
  --pt-paper: #f8f8f8;
  color: var(--pt-ink);
  color-scheme: light;
}
.game-host[data-game="pokemon"] .pk-pt :focus-visible { outline: 2px solid #f8d830; outline-offset: 1px; }

/* Window: the frame and the title bar are the common ones of every menu (.pk-modal, .pk-modal-head);
   the Platinum look starts below the bar. */
.game-host[data-game="pokemon"] .pk-pt .pk-modal-head :focus-visible { outline-color: var(--ink); }

/* Pixel scrollbar */
.game-host[data-game="pokemon"] .pk-pt-scroll { scrollbar-width: thin; scrollbar-color: #587888 #c8d4dc; }

/* Buttons: hard 2px bevel, no gloss. --f face, --h lit edge, --d shaded edge */
.game-host[data-game="pokemon"] .pk-pt-btn {
  --f: #d6e6ef;
  --h: #fff;
  --d: #94adbd;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 40px;
  min-width: 0;
  margin: 0;
  padding: 4px 12px;
  border: 2px solid #5a5a6b;
  border-radius: 2px;
  background: var(--f);
  box-shadow: inset 2px 2px 0 var(--h), inset -2px -2px 0 var(--d);
  color: #283038;
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  line-height: 1.2;
  text-align: center;
  word-break: keep-all;
  cursor: pointer;
  touch-action: manipulation;
}
.game-host[data-game="pokemon"] .pk-pt-btn:is(.is-main, [aria-pressed="true"]) { --f: #286c84; --h: #7bb5c6; --d: #184858; color: #fff; text-shadow: 1px 1px 0 #184858; }
.game-host[data-game="pokemon"] .pk-pt-btn.is-mint { --f: #ceffc6; --h: #fff; --d: #84bd7b; color: #184028; }
.game-host[data-game="pokemon"] .pk-pt-btn.is-warn { --f: #b04050; --h: #e7a5a5; --d: #702030; color: #fff; text-shadow: 1px 1px 0 #581820; }
.game-host[data-game="pokemon"] .pk-pt-btn.is-quiet { --f: #e4ecf0; --d: #c0ccd4; font-weight: 600; }
@media (hover: hover) {
  .game-host[data-game="pokemon"] .pk-pt-btn:hover:not(:disabled) { filter: brightness(1.07); }
}
.game-host[data-game="pokemon"] .pk-pt-btn:active:not(:disabled) { box-shadow: inset 2px 2px 0 var(--d), inset -2px -2px 0 var(--h); }
.game-host[data-game="pokemon"] .pk-pt-btn:disabled { --f: #a8b4bc; --h: #bcc6cc; --d: #8c989f; border-color: #586870; color: #303c44; text-shadow: none; cursor: default; opacity: 1; }

/* Head line of a screen inside the controls: title left, 뒤로 right, the same place everywhere */
.game-host[data-game="pokemon"] .pk-pt-head { display: flex; align-items: center; gap: 8px; min-width: 0; min-height: 44px; color: #fff; text-shadow: 1px 1px 0 #292929; }
.game-host[data-game="pokemon"] .pk-pt-head-title { flex: 0 1 auto; min-width: 0; padding-left: 4px; font-size: 17px; line-height: 1.2; word-break: keep-all; }
.game-host[data-game="pokemon"] .pk-pt-head-note { flex: 0 1 auto; font-size: 13px; font-weight: 600; line-height: 1.2; }
.game-host[data-game="pokemon"] .pk-pt-btn.pk-pt-back { flex: none; min-width: 64px; margin-left: auto; font-size: 14px; }

/* Switch on the dark boards */
.game-host[data-game="pokemon"] .pk-pt-switch { display: inline-flex; align-items: center; gap: 7px; flex: none; min-height: 40px; margin: 0; padding: 0 4px; border: 0; background: none; color: #fff; font: inherit; font-size: 13px; font-weight: 700; line-height: 1.2; text-shadow: 1px 1px 0 #292929; white-space: nowrap; cursor: pointer; touch-action: manipulation; }
.game-host[data-game="pokemon"] .pk-pt-switch > i { position: relative; flex: none; width: 36px; height: 20px; box-sizing: border-box; border: 2px solid #292929; background: #8c989f; box-shadow: inset 0 2px 0 #687078; }
.game-host[data-game="pokemon"] .pk-pt-switch > i::after { content: ""; position: absolute; left: 0; top: 0; width: 14px; height: 16px; background: #d6e6ef; box-shadow: inset 2px 2px 0 #fff, inset -2px -2px 0 #94adbd; }
.game-host[data-game="pokemon"] .pk-pt-switch.is-on > i { background: #5acd52; box-shadow: inset 0 2px 0 #389038; }
.game-host[data-game="pokemon"] .pk-pt-switch.is-on > i::after { left: auto; right: 0; }
.game-host[data-game="pokemon"] .pk-pt-head > .pk-pt-switch { margin-left: auto; }
.game-host[data-game="pokemon"] .pk-pt-head > .pk-pt-switch + .pk-pt-back { margin-left: 0; }

/* Message window: the double border of window.png in the same box as before */
.game-host[data-game="pokemon"] .pk-pt-msg {
  display: flex;
  align-items: center;
  min-width: 0;
  min-height: 40px;
  padding: 7px 12px;
  border: 2px solid #314a62;
  border-radius: 0;
  background: #fff;
  box-shadow: inset 0 0 0 2px #4a627b, inset 0 0 0 4px #acbdc5;
  color: #283038;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.35;
  word-break: keep-all;
  overflow-wrap: anywhere;
}

/* 9-slices for any screen: add the class to a box. --px is one DS pixel (whole numbers only). */
.game-host[data-game="pokemon"] :is(.pk-pt-win, .pk-pt-talk, .pk-pt-round) { --px: 2; box-sizing: border-box; border: 0 solid transparent; border-radius: 0; background: #fff padding-box; box-shadow: none; image-rendering: pixelated; } /* the paper under the picture: the words must read before (or without) it */
.game-host[data-game="pokemon"] .pk-pt-win { border-width: calc(var(--px) * 6px); border-image: ${art('ui/party/window.png')} 6 fill / calc(var(--px) * 6px) stretch; color: #283038; }
.game-host[data-game="pokemon"] .pk-pt-talk { border-width: calc(var(--px) * 8px) calc(var(--px) * 24px) calc(var(--px) * 8px) calc(var(--px) * 16px); border-image: ${art('ui/hub/message_box_00.png')} 8 24 8 16 fill / calc(var(--px) * 8px) calc(var(--px) * 24px) calc(var(--px) * 8px) calc(var(--px) * 16px) stretch; color: #283038; }
.game-host[data-game="pokemon"] .pk-pt-round { border-width: calc(var(--px) * 6px); border-image: ${art('ui/party/button.png')} 6 fill / calc(var(--px) * 6px) stretch; background-color: #005aff; color: #fff; cursor: pointer; }
.game-host[data-game="pokemon"] .pk-pt-round:is(:active, :focus-visible) { border-image-source: ${art('ui/party/button_on.png')}; }

/* Windows: message, command menu, round button (9-slices of the kit) */
.game-host[data-game="pokemon"] .pk-ptp-say { display: flex; align-items: center; min-width: 0; min-height: 64px; font-size: 17px; font-weight: 700; line-height: 1.25; word-break: keep-all; overflow-wrap: anywhere; }
.game-host[data-game="pokemon"] .pk-ptp-say > span { min-width: 0; }
.game-host[data-game="pokemon"] .pk-ptp-end {
  align-self: end;
  width: 112px;
  min-height: 52px;
  margin: 0;
  padding: 0;
  font: inherit;
  font-size: 16px;
  font-weight: 700;
  line-height: 1;
  text-shadow: ${RING};
  white-space: nowrap;
  touch-action: manipulation;
}
.game-host[data-game="pokemon"] .pk-ptp-end:is(:active, :focus-visible) { outline: none; }
@media (hover: hover) { .game-host[data-game="pokemon"] .pk-ptp-end:hover { border-image-source: ${art('ui/party/button_on.png')}; } }
.game-host[data-game="pokemon"] .pk-ptp-menu { display: grid; min-width: 184px; }
.game-host[data-game="pokemon"] .pk-ptp-cmd {
  position: relative;
  min-width: 0;
  min-height: 40px;
  margin: 0;
  padding: 0 8px 0 24px;
  border: 0;
  border-radius: 0;
  background: none;
  box-shadow: none;
  color: #4a4a42;
  font: inherit;
  font-size: 17px;
  font-weight: 700;
  text-align: left;
  text-shadow: 1px 1px 0 #cdd5d5;
  white-space: nowrap;
  cursor: pointer;
  touch-action: manipulation;
}
/* The outer rows reach a little into the frame */
.game-host[data-game="pokemon"] .pk-ptp-cmd:first-child { margin-top: -6px; }
.game-host[data-game="pokemon"] .pk-ptp-cmd:last-child { margin-bottom: -6px; }
.game-host[data-game="pokemon"] .pk-ptp-cmd::before {
  content: "";
  position: absolute;
  left: 4px;
  top: 50%;
  width: 12px;
  height: 20px;
  margin-top: -10px;
  background: #4a4a42;
  clip-path: polygon(0 0, 2px 0, 2px 2px, 4px 2px, 4px 4px, 6px 4px, 6px 6px, 8px 6px, 8px 8px, 10px 8px, 10px 12px, 8px 12px, 8px 14px, 6px 14px, 6px 16px, 4px 16px, 4px 18px, 2px 18px, 2px 20px, 0 20px);
  opacity: 0;
}
.game-host[data-game="pokemon"] .pk-ptp-menu:not(:has(.pk-ptp-cmd:hover, .pk-ptp-cmd:focus-visible)) > :is(.pk-ptp-cmd:first-child, .pk-ptp-ask + .pk-ptp-cmd)::before,
.game-host[data-game="pokemon"] .pk-ptp-cmd:focus-visible::before { opacity: 1; }
.game-host[data-game="pokemon"] .pk-ptp-cmd:focus-visible { outline: none; }
.game-host[data-game="pokemon"] .pk-ptp-cmd:disabled { opacity: 1; color: #5f6b73; text-shadow: none; cursor: default; }
@media (hover: hover) { .game-host[data-game="pokemon"] .pk-ptp-cmd:hover:not(:disabled)::before { opacity: 1; } }

.game-host[data-game="pokemon"] .pk-ptp-menu.pk-pt-float { position: absolute; z-index: 12; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: #4a627b #dee6ea; }
/* The menu of the game (start_menu.mjs): the window of the field at twice the dots of the original, 24 to a line (--dot is one).
   The orange frame reaches a dot over its line and a little into the mint. */
.game-host[data-game="pokemon"] .pk-ptp-menu.pk-start-menu {
  --dot: 2px;
  z-index: 26; /* over a message (.pk-alert): every line can be pressed */
  overflow: visible; /* the icon that jumps reaches out of its line */
  min-width: calc(108 * var(--dot));
  padding: var(--dot) 0;
  border: calc(6 * var(--dot)) solid transparent;
  border-image: ${art('ui/hub/standard_field.png')} 8 fill / calc(8 * var(--dot)) stretch;
  border-radius: 0;
  background: none;
  box-shadow: none;
  image-rendering: pixelated;
}
.game-host[data-game="pokemon"] .pk-start-menu.is-tight { --dot: 1.3333px; }
.game-host[data-game="pokemon"] .pk-ptp-menu.pk-start-menu.is-long { overflow-y: auto; }
.game-host[data-game="pokemon"] .pk-start-menu > .pk-start-row.has-parts {
  grid-template-columns: calc(32 * var(--dot)) minmax(0, 1fr);
  gap: 0;
  height: calc(24 * var(--dot));
  min-height: 0;
  margin: 0;
  padding: 0 calc(6 * var(--dot)) 0 0;
  color: #5a5a5a;
  font-size: calc(11 * var(--dot));
  line-height: 1;
  text-shadow: 1px 1px 0 #b4b4b4;
}
.game-host[data-game="pokemon"] .pk-start-menu > .pk-start-row.has-parts::before { content: none; }
.game-host[data-game="pokemon"] .pk-start-menu > .pk-start-row.is-at::after {
  content: "";
  position: absolute;
  inset: calc(-1 * var(--dot)) 0;
  border: calc(4 * var(--dot)) solid transparent;
  border-image: ${art('ui/start_menu/cursor.png')} 4 / calc(4 * var(--dot)) stretch;
  pointer-events: none;
}
.game-host[data-game="pokemon"] .pk-start-row > .pk-ptp-what { overflow: hidden; padding-block: 2px; text-overflow: ellipsis; }
.game-host[data-game="pokemon"] .pk-start-icon {
  width: calc(32 * var(--dot));
  height: calc(24 * var(--dot));
  background: ${art('ui/start_menu/icons.png')} 0 calc((var(--row) * -32 - 4) * var(--dot)) / calc(64 * var(--dot)) auto no-repeat;
}
.game-host[data-game="pokemon"] .is-at > .pk-start-icon { background-position-x: calc(-32 * var(--dot)); }
@media (prefers-reduced-motion: no-preference) {
  .game-host[data-game="pokemon"] .pk-start-row.is-at > .pk-start-icon { animation: pk-start-swell .32s linear, pk-start-rock .8s linear .32s infinite; }
}
@keyframes pk-start-swell { 0%, 100% { transform: none; } 20%, 80% { transform: scale(1.1); } 40%, 60% { transform: scale(1.24); } }
@keyframes pk-start-rock { 0%, 50%, 100% { transform: none; } 25% { transform: rotate(10deg); } 75% { transform: rotate(-10deg); } }
/* Rows with a picture and a number: items to hold, markings */
.game-host[data-game="pokemon"] .pk-ptp-cmd.has-parts { display: grid; grid-template-columns: 30px minmax(0, 1fr) auto; align-items: center; gap: 8px; }
.game-host[data-game="pokemon"] .pk-ptp-cmd.has-parts > span:first-child { grid-column: 1 / 3; }
.game-host[data-game="pokemon"] .pk-ptp-cmd.has-parts > small { padding-left: 8px; font-size: 14px; font-weight: 700; font-variant-numeric: tabular-nums; }
/* A long list scrolls; its last row, 그만두다, stays in sight */
.game-host[data-game="pokemon"] .pk-ptp-menu.is-long { max-width: 300px; }
.game-host[data-game="pokemon"] .pk-ptp-menu.is-long > .pk-ptp-cmd { font-size: 15px; }
.game-host[data-game="pokemon"] .pk-ptp-menu.is-long > .pk-ptp-cmd:last-child { position: sticky; bottom: 0; z-index: 1; margin: 0; background: #fff; box-shadow: 0 -2px 0 #acbdc5; }
.game-host[data-game="pokemon"] .pk-ptp-ask { max-width: 232px; margin: 0; padding: 0 6px 4px; color: #4a4a42; font-size: 15px; font-weight: 700; line-height: 1.4; word-break: keep-all; overflow-wrap: anywhere; }
.game-host[data-game="pokemon"] .pk-ptp-ask + .pk-ptp-cmd { border-top: 2px solid #acbdc5; }

/* Slate of the party screen, the common floor of the bag, PC and detail */
.game-host[data-game="pokemon"] .pk-pt-slate { background-color: #414152; background-image: repeating-linear-gradient(180deg, #39394a 0 2px, #525263 2px 4px); }

/* Gauges: hp_bar.png at 2×, only its middle stretches */
.game-host[data-game="pokemon"] .pk-pt-hp { display: grid; gap: 1px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-pt-hp-n { justify-self: end; font-size: 12px; font-weight: 700; line-height: 1.2; font-variant-numeric: tabular-nums; white-space: nowrap; }
.game-host[data-game="pokemon"] .pk-pt-gauge { position: relative; display: block; box-sizing: border-box; min-width: 0; height: 12px; image-rendering: pixelated; }
.game-host[data-game="pokemon"] .pk-pt-gauge.is-hp { border: 0 solid transparent; border-width: 0 8px 0 30px; border-image: ${art('ui/party/hp_bar.png')} 0 4 0 15 fill / 0 8px 0 30px stretch; }
.game-host[data-game="pokemon"] .pk-pt-gauge.is-hp > b { position: absolute; left: -28px; font-size: 9px; line-height: 12px; opacity: 0; }
/* The same bezel without a label */
.game-host[data-game="pokemon"] .pk-pt-gauge.is-plain { padding: 2px 4px; background: #000; clip-path: polygon(2px 0, calc(100% - 2px) 0, calc(100% - 2px) 2px, 100% 2px, 100% calc(100% - 2px), calc(100% - 2px) calc(100% - 2px), calc(100% - 2px) 100%, 2px 100%, 2px calc(100% - 2px), 0 calc(100% - 2px), 0 2px, 2px 2px); }
.game-host[data-game="pokemon"] .pk-pt-gauge.is-plain > .pk-pt-gauge-track { position: static; height: 8px; background: #6a7362; box-shadow: inset 0 2px 0 #a4ac94, inset 0 -2px 0 #a4ac94; overflow: hidden; }
.game-host[data-game="pokemon"] .pk-pt-gauge.is-exp { display: flex; align-items: center; gap: 4px; padding: 0 4px 0 6px; background: #000; }
.game-host[data-game="pokemon"] .pk-pt-gauge.is-exp > b { flex: none; color: #70d8f8; font-size: 10px; font-weight: 800; line-height: 12px; }
.game-host[data-game="pokemon"] .pk-pt-gauge-track { position: absolute; inset: 2px 0; display: block; }
.game-host[data-game="pokemon"] .pk-pt-gauge.is-exp > .pk-pt-gauge-track { position: relative; inset: auto; flex: 1 1 auto; min-width: 0; height: 8px; background: #6a7362; box-shadow: inset 0 2px 0 #a4ac94, inset 0 -2px 0 #a4ac94; }
.game-host[data-game="pokemon"] .pk-pt-gauge-track > i { --a: #62ff62; --b: #18c520; display: block; height: 100%; background: linear-gradient(var(--b) 25%, var(--a) 25% 75%, var(--b) 75%); }
.game-host[data-game="pokemon"] .pk-pt-gauge-track > i.is-mid { --a: #ffde00; --b: #eeac00; }
.game-host[data-game="pokemon"] .pk-pt-gauge-track > i.is-low { --a: #ff9c9c; --b: #ff4a39; }
.game-host[data-game="pokemon"] .pk-pt-gauge.is-exp .pk-pt-gauge-track > i { --a: #78d8f8; --b: #30a8f0; }
.game-host[data-game="pokemon"] .pk-pt-gauge.is-iv .pk-pt-gauge-track > i { --a: #8be6cd; --b: #31b494; }
.game-host[data-game="pokemon"] .pk-pt-gauge.is-ev .pk-pt-gauge-track > i { --a: #ffcd62; --b: #ee8b20; }

/* Badges */
.game-host[data-game="pokemon"] .pk-pt-status,
.game-host[data-game="pokemon"] .pk-pt-type {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  border-radius: 2px;
  background: var(--t, #888);
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.45), inset 2px 2px 0 rgba(255, 255, 255, 0.35), inset -2px -2px 0 rgba(0, 0, 0, 0.25);
  color: #fff;
  font-weight: 700;
  line-height: 1;
  text-shadow: 1px 1px 0 rgba(0, 0, 0, 0.55);
  white-space: nowrap;
}
.game-host[data-game="pokemon"] .pk-pt-cat { display: inline-flex; align-items: center; justify-content: center; flex: none; min-width: 48px; height: 18px; border: 1px solid #202030; background: #d6dee6; color: #202030; font-size: 11px; font-weight: 700; line-height: 1; white-space: nowrap; }
.game-host[data-game="pokemon"] .pk-pt-cat[data-pk-category="physical"] { background: #ffc5a4; }
.game-host[data-game="pokemon"] .pk-pt-cat[data-pk-category="special"] { background: #bdd5ff; }
.game-host[data-game="pokemon"] .pk-pt-status { height: 16px; padding: 0 5px; font-size: 11px; }
.game-host[data-game="pokemon"] .pk-pt-type { min-width: 48px; height: 20px; padding: 0 6px; font-size: 12px; }
.game-host[data-game="pokemon"] .pk-pt-status[data-pk-status="psn"] { --t: #a848a0; }
.game-host[data-game="pokemon"] .pk-pt-status[data-pk-status="tox"] { --t: #783080; }
.game-host[data-game="pokemon"] .pk-pt-status[data-pk-status="brn"] { --t: #d05830; }
.game-host[data-game="pokemon"] .pk-pt-status[data-pk-status="par"] { --t: #a88010; }
.game-host[data-game="pokemon"] .pk-pt-status[data-pk-status="slp"] { --t: #687078; }
.game-host[data-game="pokemon"] .pk-pt-status[data-pk-status="frz"] { --t: #3888b0; }
.game-host[data-game="pokemon"] .pk-pt-status[data-pk-status="fnt"] { --t: #b03040; }
.game-host[data-game="pokemon"] .pk-pt-status[data-pk-status="pkrs"] { --t: #687058; }
.game-host[data-game="pokemon"] .pk-pt-type[data-pk-type="normal"] { --t: #888868; }
.game-host[data-game="pokemon"] .pk-pt-type[data-pk-type="fire"] { --t: #d86020; }
.game-host[data-game="pokemon"] .pk-pt-type[data-pk-type="water"] { --t: #4878d8; }
.game-host[data-game="pokemon"] .pk-pt-type[data-pk-type="grass"] { --t: #489838; }
.game-host[data-game="pokemon"] .pk-pt-type[data-pk-type="electric"] { --t: #b88c08; }
.game-host[data-game="pokemon"] .pk-pt-type[data-pk-type="ice"] { --t: #48989c; }
.game-host[data-game="pokemon"] .pk-pt-type[data-pk-type="fighting"] { --t: #b03028; }
.game-host[data-game="pokemon"] .pk-pt-type[data-pk-type="poison"] { --t: #a040a0; }
.game-host[data-game="pokemon"] .pk-pt-type[data-pk-type="ground"] { --t: #a88038; }
.game-host[data-game="pokemon"] .pk-pt-type[data-pk-type="flying"] { --t: #7868c8; }
.game-host[data-game="pokemon"] .pk-pt-type[data-pk-type="psychic"] { --t: #d84070; }
.game-host[data-game="pokemon"] .pk-pt-type[data-pk-type="bug"] { --t: #788810; }
.game-host[data-game="pokemon"] .pk-pt-type[data-pk-type="rock"] { --t: #907828; }
.game-host[data-game="pokemon"] .pk-pt-type[data-pk-type="ghost"] { --t: #685088; }
.game-host[data-game="pokemon"] .pk-pt-type[data-pk-type="dragon"] { --t: #6030e0; }
.game-host[data-game="pokemon"] .pk-pt-type[data-pk-type="dark"] { --t: #604838; }
.game-host[data-game="pokemon"] .pk-pt-type[data-pk-type="steel"] { --t: #787890; }
.game-host[data-game="pokemon"] .pk-pt-type[data-pk-type="fairy"] { --t: #c06080; }
.game-host[data-game="pokemon"] .pk-pt-gender { flex: none; font-weight: 800; }
.game-host[data-game="pokemon"] .pk-pt-gender.is-m { color: #2860c8; }
.game-host[data-game="pokemon"] .pk-pt-gender.is-f { color: #d03050; }

/* Pixel art */
.game-host[data-game="pokemon"] .pk-pt-shiny,
.game-host[data-game="pokemon"] .pk-pt-ball { display: inline-block; flex: none; background-repeat: no-repeat; background-position: 0 0; image-rendering: pixelated; }
.game-host[data-game="pokemon"] .pk-pt-shiny { width: 16px; height: 16px; background-size: 16px 32px; }
/* The star of the games is 7 points wide: blown up it is a red blot. Drawn like ♀ ♂, with the same white ring. */
.game-host[data-game="pokemon"] .pk-pt-shiny:not(.is-pokerus) { background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M8 1.4 9.9 5.7 14.6 6.2 11.1 9.3 12.1 13.9 8 11.5 3.9 13.9 4.9 9.3 1.4 6.2 6.1 5.7Z' fill='%23e01818' stroke='%23fff' stroke-width='2.4' stroke-linejoin='round' paint-order='stroke'/%3E%3C/svg%3E") center / contain no-repeat; image-rendering: auto; }
.game-host[data-game="pokemon"] .pk-pt-shiny.is-pokerus { background-position: 0 100%; }
.game-host[data-game="pokemon"] .pk-pt-ball { width: 32px; height: 32px; background-size: 32px 64px; }
.game-host[data-game="pokemon"] .pk-pt-ball.is-open { background-position: 0 -32px; }
.game-host[data-game="pokemon"] .pk-pt-hold { position: relative; display: inline-block; flex: none; width: 16px; height: 16px; }
.game-host[data-game="pokemon"] .pk-pt-hold > .pk-item-icon { position: absolute; left: 50%; top: 50%; max-width: none; translate: -50% -50%; }
.game-host[data-game="pokemon"] .pk-pt-megadot { position: absolute; top: -3px; right: -3px; box-sizing: border-box; width: 6px; height: 6px; border: 1px solid #fff; border-radius: 50%; background: #c828a8; }

/* Corner cursor ┌ ┐ └ ┘: add the class to a positioned box. */
.game-host[data-game="pokemon"] .pk-pt-cursor::after {
  content: "";
  position: absolute;
  inset: -2px;
  pointer-events: none;
  --c: var(--pt-cursor, #f05830);
  background:
    linear-gradient(var(--c) 0 0) 0 0 / 10px 3px, linear-gradient(var(--c) 0 0) 0 0 / 3px 10px,
    linear-gradient(var(--c) 0 0) 100% 0 / 10px 3px, linear-gradient(var(--c) 0 0) 100% 0 / 3px 10px,
    linear-gradient(var(--c) 0 0) 0 100% / 10px 3px, linear-gradient(var(--c) 0 0) 0 100% / 3px 10px,
    linear-gradient(var(--c) 0 0) 100% 100% / 10px 3px, linear-gradient(var(--c) 0 0) 100% 100% / 3px 10px;
  background-repeat: no-repeat;
}
`;
