// Styles: the Platinum parts shared by the party, bag, PC and detail (see pt_kit.mjs).
export const PT_KIT_CSS = String.raw`
.game-host[data-game="pokemon"] .pk-pt {
  --pt-line: #182c38;
  --pt-head-a: #4c6c80;
  --pt-head-b: #304858;
  --pt-ink: #283038;
  --pt-soft: #506070;
  --pt-paper: #f8f8f8;
  color: var(--pt-ink);
  color-scheme: light;
}
.game-host[data-game="pokemon"] .pk-pt :focus-visible { outline: 2px solid #f8d830; outline-offset: 1px; }

/* Window */
.game-host[data-game="pokemon"] .pk-modal.pk-pt-modal {
  background: #284450;
  border: 2px solid var(--pt-line);
  border-radius: 8px;
  box-shadow: inset 0 0 0 2px #88a8b8;
}
.game-host[data-game="pokemon"] .pk-pt-modal > .pk-modal-head {
  margin: 2px 2px 0;
  padding: 8px 10px 8px 14px;
  border-bottom: 2px solid var(--pt-line);
  border-radius: 4px 4px 0 0;
  background: linear-gradient(var(--pt-head-a) 50%, var(--pt-head-b) 50%);
}
.game-host[data-game="pokemon"] .pk-pt-modal > .pk-modal-head .pk-modal-title { color: #fff; font-size: 16px; text-shadow: 1px 1px 0 rgba(8, 20, 28, 0.75); }
.game-host[data-game="pokemon"] .pk-pt-modal > .pk-modal-head .pk-modal-sub { color: #e0ecf4; text-shadow: 1px 1px 0 rgba(8, 20, 28, 0.6); }
.game-host[data-game="pokemon"] .pk-pt-modal > .pk-modal-head .pk-close-btn {
  border: 2px solid var(--pt-line);
  border-radius: 50%;
  background: linear-gradient(#f8f8f8 50%, #c8d4dc 50%);
  color: #283038;
}
.game-host[data-game="pokemon"] .pk-pt-modal > .pk-modal-body { margin: 0 2px 2px; border-radius: 0 0 4px 4px; }

/* Pixel scrollbar */
.game-host[data-game="pokemon"] .pk-pt-scroll { scrollbar-width: thin; scrollbar-color: #587888 #c8d4dc; }

/* Buttons */
.game-host[data-game="pokemon"] .pk-pt-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 36px;
  min-width: 0;
  margin: 0;
  padding: 5px 12px;
  border: 2px solid #203440;
  border-radius: 8px;
  background: linear-gradient(#f8f8f8 50%, #d4dee4 50%);
  box-shadow: inset 0 0 0 1px #fff, 0 2px 0 rgba(8, 20, 28, 0.35);
  color: #283038;
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  line-height: 1.2;
  text-align: center;
  word-break: keep-all;
  cursor: pointer;
  touch-action: manipulation;
}
.game-host[data-game="pokemon"] .pk-pt-btn.is-main { background: linear-gradient(#307c94 50%, #286c84 50%); box-shadow: inset 0 0 0 1px #88c8dc, 0 2px 0 rgba(8, 20, 28, 0.35); color: #fff; text-shadow: 1px 1px 0 #184858; }
.game-host[data-game="pokemon"] .pk-pt-btn.is-mint { background: linear-gradient(#e0f8d8 50%, #c0e8b8 50%); border-color: #386848; color: #184028; }
.game-host[data-game="pokemon"] .pk-pt-btn.is-warn { background: linear-gradient(#c04858 50%, #a83848 50%); box-shadow: inset 0 0 0 1px #f0a0a8, 0 2px 0 rgba(8, 20, 28, 0.35); color: #fff; text-shadow: 1px 1px 0 #581820; }
.game-host[data-game="pokemon"] .pk-pt-btn.is-quiet { background: #e4ecf0; box-shadow: none; font-weight: 600; }
@media (hover: hover) {
  .game-host[data-game="pokemon"] .pk-pt-btn:hover:not(:disabled) { filter: brightness(1.07); }
}
.game-host[data-game="pokemon"] .pk-pt-btn:active:not(:disabled) { transform: translateY(1px); box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.5); }
.game-host[data-game="pokemon"] .pk-pt-btn:disabled { background: #a8b4bc; border-color: #586870; box-shadow: none; color: #384850; text-shadow: none; cursor: default; opacity: 1; }

/* Message window */
.game-host[data-game="pokemon"] .pk-pt-msg {
  display: flex;
  align-items: center;
  min-width: 0;
  min-height: 40px;
  padding: 7px 12px;
  border: 2px solid #203440;
  border-radius: 6px;
  background: #f8f8f8;
  box-shadow: inset 0 0 0 2px #f8f8f8, inset 0 0 0 3px #7890a0;
  color: #283038;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.35;
  word-break: keep-all;
  overflow-wrap: anywhere;
}

/* Gauges */
.game-host[data-game="pokemon"] .pk-pt-hp { display: grid; gap: 1px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-pt-hp-n { justify-self: end; font-size: 12px; font-weight: 700; line-height: 1.2; font-variant-numeric: tabular-nums; white-space: nowrap; }
.game-host[data-game="pokemon"] .pk-pt-gauge {
  display: flex;
  align-items: center;
  gap: 3px;
  min-width: 0;
  height: 12px;
  padding: 2px 3px 2px 4px;
  border-radius: 6px 3px 3px 6px;
  background: #283840;
  box-shadow: inset 0 1px 0 #607078;
}
.game-host[data-game="pokemon"] .pk-pt-gauge > b { flex: none; color: #f8b830; font-size: 9px; font-weight: 800; line-height: 8px; letter-spacing: 0.2px; }
.game-host[data-game="pokemon"] .pk-pt-gauge.is-exp > b { color: #70d8f8; }
.game-host[data-game="pokemon"] .pk-pt-gauge-track { flex: 1 1 auto; min-width: 0; height: 6px; border: 1px solid #f8f8f8; border-radius: 2px; background: #485860; overflow: hidden; }
.game-host[data-game="pokemon"] .pk-pt-gauge-track > i { display: block; height: 100%; background: linear-gradient(#70f8a8 50%, #18c020 50%); }
.game-host[data-game="pokemon"] .pk-pt-gauge-track > i.is-mid { background: linear-gradient(#f8e038 50%, #c8a808 50%); }
.game-host[data-game="pokemon"] .pk-pt-gauge-track > i.is-low { background: linear-gradient(#f87858 50%, #d03030 50%); }
.game-host[data-game="pokemon"] .pk-pt-gauge.is-exp .pk-pt-gauge-track > i { background: linear-gradient(#78d8f8 50%, #30b8f8 50%); }

/* Badges */
.game-host[data-game="pokemon"] .pk-pt-status,
.game-host[data-game="pokemon"] .pk-pt-type {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  border-radius: 3px;
  background: var(--t, #888);
  box-shadow: inset 1px 1px 0 rgba(255, 255, 255, 0.45), inset -1px -1px 0 rgba(0, 0, 0, 0.35), 0 0 0 1px rgba(16, 28, 36, 0.55);
  color: #fff;
  font-weight: 700;
  line-height: 1;
  text-shadow: 1px 1px 0 rgba(0, 0, 0, 0.55);
  white-space: nowrap;
}
.game-host[data-game="pokemon"] .pk-pt-status { height: 16px; padding: 0 5px; font-size: 11px; }
.game-host[data-game="pokemon"] .pk-pt-type { min-width: 48px; height: 20px; padding: 0 6px; font-size: 12px; }
.game-host[data-game="pokemon"] .pk-pt-status[data-pk-status="psn"] { --t: #a848a0; }
.game-host[data-game="pokemon"] .pk-pt-status[data-pk-status="tox"] { --t: #783080; }
.game-host[data-game="pokemon"] .pk-pt-status[data-pk-status="brn"] { --t: #d05830; }
.game-host[data-game="pokemon"] .pk-pt-status[data-pk-status="par"] { --t: #a88010; }
.game-host[data-game="pokemon"] .pk-pt-status[data-pk-status="slp"] { --t: #687078; }
.game-host[data-game="pokemon"] .pk-pt-status[data-pk-status="frz"] { --t: #3888b0; }
.game-host[data-game="pokemon"] .pk-pt-status[data-pk-status="fnt"] { --t: #b03040; }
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
.game-host[data-game="pokemon"] .pk-pt-cat,
.game-host[data-game="pokemon"] .pk-pt-ball,
.game-host[data-game="pokemon"] .pk-pt-hold { display: inline-block; flex: none; background-repeat: no-repeat; background-position: 0 0; image-rendering: pixelated; }
.game-host[data-game="pokemon"] .pk-pt-shiny { width: 16px; height: 16px; background-size: 16px 32px; }
.game-host[data-game="pokemon"] .pk-pt-cat { width: 32px; height: 16px; background-size: 100% 100%; }
.game-host[data-game="pokemon"] .pk-pt-ball { width: 32px; height: 32px; background-size: 32px 64px; }
.game-host[data-game="pokemon"] .pk-pt-ball.is-open { background-position: 0 -32px; }
.game-host[data-game="pokemon"] .pk-pt-hold { width: 16px; height: 16px; background-size: 16px 48px; }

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
