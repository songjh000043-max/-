// Styles: The party screen (modal + battle switch). Injected with the other menu styles by `ensureMenuStyles()`.

const STEP = 2;

/** clip-path of a slot in 2px pixel steps: only the upper left corner is cut by `size` px. */
function cutCorner(size) {
  const pts = [];
  for (let y = size; y > 0; y -= STEP) pts.push(`${size - y}px ${y}px`, `${size - y + STEP}px ${y}px`);
  return `polygon(${pts.join(', ')}, ${size}px 0, 100% 0, 100% 100%, 0 100%)`;
}

/** clip-path of the lead slot: both left corners are quarter circles of radius `r` px, drawn in 2px pixel steps. */
function roundLeft(r) {
  const top = [];
  for (let y = 0; y < r; y += STEP) {
    const x = Math.round((r - Math.sqrt(r * r - (r - y - 1) ** 2)) / STEP) * STEP;
    top.push([x, y], [x, y + STEP]);
  }
  const up = top.slice().reverse().map(([x, y]) => `${x}px ${y}px`);
  const down = top.map(([x, y]) => `${x}px calc(100% - ${y}px)`);
  return `polygon(${up.join(', ')}, 100% 0, 100% 100%, ${down.join(', ')})`;
}

// The plate is four stacked layers (outline, rim, inner line, face); each layer inside keeps the outline parallel.
const layers = (host, shape, size, shrink) => [['', 0], ['::before', 2], ['::after', 4], [' > i', 6]]
  .map(([part, inset]) => `.game-host[data-game="pokemon"] ${host} > .pk-ptc-plate${part} { clip-path: ${shape(size - Math.round((inset * shrink) / STEP) * STEP)}; }`)
  .join('\n');

export const PT_PARTY_CSS = String.raw`
/* Teal scanline canvas behind the slots */
.game-host[data-game="pokemon"] .pk-modal.pk-ptp,
.game-host[data-game="pokemon"] .pk-ptb {
  background: repeating-linear-gradient(180deg, transparent 0 2px, #163a44 2px 4px), linear-gradient(180deg, #245c6c, #1c4854);
}
.game-host[data-game="pokemon"] .pk-modal.pk-ptp > .pk-modal-body { display: block; flex: 0 1 auto; padding: 14px 14px 0; background: none; }
.game-host[data-game="pokemon"] .pk-modal.pk-ptp > .pk-modal-foot { display: block; padding: 12px 14px 14px; border: 0; background: none; }

/* Two staggered columns: the right one sits lower */
.game-host[data-game="pokemon"] .pk-ptx-grid {
  --drop: 16px;
  container-type: inline-size;
  container-name: pk-party;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 10px;
  padding-bottom: calc(var(--drop) + 2px);
}
.game-host[data-game="pokemon"] .pk-ptx-grid > :nth-child(even) { top: var(--drop); }

/* Slot */
.game-host[data-game="pokemon"] .pk-ptx-grid > .pk-ptc {
  --line: #182c48;
  --rim: #78b0e8;
  --inner: #78b0e8;
  --face-a: #3878b8;
  --face-b: #2c6098;
  position: relative;
  display: grid;
  grid-template-columns: 72px minmax(0, 1fr) minmax(120px, 190px);
  grid-template-rows: 22px 20px 18px;
  grid-template-areas: "mon name name" "mon lv bar" "mon item nums";
  align-items: center;
  gap: 1px 8px;
  width: 100%;
  min-width: 0;
  min-height: 80px;
  margin: 0;
  padding: 8px 16px 8px 10px;
  border: 0;
  border-radius: 0;
  background: none;
  box-shadow: none;
  color: #fff;
  font: inherit;
  text-align: left;
  opacity: 1;
  text-shadow: 1px 1px 0 var(--line), 1px 0 0 var(--line), 0 1px 0 var(--line);
}
.game-host[data-game="pokemon"] .pk-ptc-plate,
.game-host[data-game="pokemon"] .pk-ptc-plate::before,
.game-host[data-game="pokemon"] .pk-ptc-plate::after,
.game-host[data-game="pokemon"] .pk-ptc-plate > i { content: ""; position: absolute; inset: 0; pointer-events: none; }
.game-host[data-game="pokemon"] .pk-ptc > .pk-ptc-plate { z-index: 0; background: var(--line); }
.game-host[data-game="pokemon"] .pk-ptc-plate::before { inset: 2px; background: var(--rim); }
.game-host[data-game="pokemon"] .pk-ptc-plate::after { inset: 4px; background: var(--inner); }
.game-host[data-game="pokemon"] .pk-ptc-plate > i { inset: 6px; z-index: 1; background: linear-gradient(180deg, var(--face-a) 55%, var(--face-b) 55%); }
.game-host[data-game="pokemon"] .pk-ptc:not(.is-picked, .is-swap, .is-dragging, .is-drop) > .pk-ptc-plate > i { inset: 4px; }
.game-host[data-game="pokemon"] .pk-ptc > :not(.pk-ptc-plate) { position: relative; z-index: 1; }
${layers('.pk-ptc:not(.is-lead)', cutCorner, 16, 0.586)}
${layers('.pk-ptc.is-lead', roundLeft, 34, 1)}

/* Slot colours */
.game-host[data-game="pokemon"] .pk-ptx-grid > .pk-ptc.is-lead { --line: #183848; --rim: #80d8e0; --inner: #80d8e0; --face-a: #3898b0; --face-b: #2c7c94; }
.game-host[data-game="pokemon"] .pk-ptx-grid > .pk-ptc.is-fainted { --line: #401018; --rim: #e08898; --inner: #e08898; --face-a: #b03848; --face-b: #882434; }
.game-host[data-game="pokemon"] .pk-ptx-grid > .pk-ptc.is-picked,
.game-host[data-game="pokemon"] .pk-ptx-grid > .pk-ptc.is-drop { --line: #104028; --rim: #f8d830; --inner: #104028; --face-a: #58c878; --face-b: #40a860; }
.game-host[data-game="pokemon"] .pk-ptc:is(.is-picked, .is-drop) > .pk-ptc-plate { background: #f8d830; }
.game-host[data-game="pokemon"] .pk-ptc:is(.is-picked, .is-drop) > .pk-ptc-plate::before { background: #806000; }
.game-host[data-game="pokemon"] .pk-ptc:is(.is-picked, .is-drop) > .pk-ptc-plate::after { background: #f8d830; }
.game-host[data-game="pokemon"] .pk-ptx-grid > .pk-ptc:is(.is-picked, .is-drop) { text-shadow: 1px 1px 0 #104028, 1px 0 0 #104028, 0 1px 0 #104028, -1px 0 0 #104028, 0 -1px 0 #104028, -1px 1px 0 #104028, 1px -1px 0 #104028; }
.game-host[data-game="pokemon"] .pk-ptx-grid > .pk-ptc:is(.is-swap, .is-dragging) { --line: #482408; --rim: #f8d088; --inner: #f8d088; --face-a: #d88828; --face-b: #b86818; }
.game-host[data-game="pokemon"] .pk-ptx-grid > .pk-ptc.is-empty { --line: #102c34; --rim: #2c6878; --inner: #183c48; --face-a: #183c48; --face-b: #183c48; }
.game-host[data-game="pokemon"] .pk-modal .pk-ptx-grid > .pk-ptc:is(.is-drop, .is-nodrop) { outline: none; }

/* Poké Ball with the Pokémon on it, item mark in the corner */
.game-host[data-game="pokemon"] .pk-ptc-mon { grid-area: mon; align-self: center; display: block; width: 72px; height: 60px; }
.game-host[data-game="pokemon"] .pk-ptc-mon > .pk-pt-ball { position: absolute; left: 0; top: 0; }
.game-host[data-game="pokemon"] .pk-ptc-icon { position: absolute; right: 0; bottom: 0; width: 64px; height: 64px; object-fit: contain; }
.game-host[data-game="pokemon"] .pk-ptc-mon > .pk-pt-hold { position: absolute; right: 0; bottom: 0; }
.game-host[data-game="pokemon"] .pk-ptc.is-fainted .pk-ptc-icon { filter: brightness(0.85) saturate(0.6); }
.game-host[data-game="pokemon"] .pk-ptc.is-open .pk-ptc-icon { animation: pk-ptc-hop 420ms steps(2, jump-none) infinite alternate; }
@keyframes pk-ptc-hop { from { transform: none; } to { transform: translateY(-4px); } }
@media (prefers-reduced-motion: reduce) {
  .game-host[data-game="pokemon"] .pk-ptc.is-open .pk-ptc-icon { animation: none; }
}

/* Text and HP */
.game-host[data-game="pokemon"] .pk-ptc-name { grid-area: name; display: flex; align-items: center; gap: 4px; min-width: 0; font-size: 15px; line-height: 1.2; }
.game-host[data-game="pokemon"] .pk-ptc-name > strong { min-width: 0; font-weight: 700; overflow-wrap: anywhere; }
.game-host[data-game="pokemon"] .pk-ptc .pk-pt-gender.is-m { color: #98dcff; }
.game-host[data-game="pokemon"] .pk-ptc .pk-pt-gender.is-f { color: #ffb0b8; }
.game-host[data-game="pokemon"] .pk-ptc .pk-marks-on { flex: none; margin-left: 4px; color: #fff; font-size: 11px; letter-spacing: 1px; }
.game-host[data-game="pokemon"] .pk-ptc > .pk-pt-status { grid-area: 1 / 3; justify-self: end; }
.game-host[data-game="pokemon"] .pk-ptc:has(> .pk-pt-status) > .pk-ptc-name { padding-right: 48px; }
.game-host[data-game="pokemon"] .pk-ptc-lv { grid-area: lv; font-size: 14px; font-weight: 700; line-height: 1.2; white-space: nowrap; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-ptc-item { grid-area: item; min-width: 0; font-size: 12px; font-weight: 600; line-height: 1.2; overflow-wrap: anywhere; }
.game-host[data-game="pokemon"] .pk-ptc > .pk-pt-hp { display: contents; }
.game-host[data-game="pokemon"] .pk-ptc .pk-pt-gauge { grid-area: bar; position: relative; z-index: 1; text-shadow: none; }
.game-host[data-game="pokemon"] .pk-ptc .pk-pt-hp-n { grid-area: nums; position: relative; z-index: 1; font-size: 13px; }
.game-host[data-game="pokemon"] .pk-ptc-egg { grid-area: lv / lv / nums / nums; align-self: start; font-size: 12px; font-weight: 600; line-height: 1.4; word-break: keep-all; }

/* Short slot: phones and the battle switch */
@container pk-party (max-width: 620px) {
${layers('.pk-ptc:not(.is-lead)', cutCorner, 12, 0.586)}
${layers('.pk-ptc.is-lead', roundLeft, 20, 1)}
  .game-host[data-game="pokemon"] .pk-ptx-grid > .pk-ptc {
    grid-template-columns: minmax(34px, auto) minmax(0, 1fr) auto;
    grid-template-rows: minmax(16px, auto) 13px 16px;
    grid-template-areas: "mon name name" "mon bar bar" "lv status nums";
    gap: 1px 5px;
    min-height: 58px;
    padding: 5px 8px 4px 7px;
  }
  .game-host[data-game="pokemon"] .pk-ptc .pk-ptc-mon { width: 34px; height: 30px; }
  .game-host[data-game="pokemon"] .pk-ptc .pk-ptc-icon { right: 0; bottom: -1px; width: 32px; height: 32px; }
  .game-host[data-game="pokemon"] .pk-ptc .pk-ptc-mon > .pk-pt-hold { right: -3px; bottom: -3px; }
  .game-host[data-game="pokemon"] .pk-ptc .pk-ptc-name { gap: 2px; font-size: 12px; }
  .game-host[data-game="pokemon"] .pk-ptc .pk-ptc-lv,
  .game-host[data-game="pokemon"] .pk-ptc .pk-pt-hp-n { font-size: 11px; }
  .game-host[data-game="pokemon"] .pk-ptc .pk-pt-hp-n { word-spacing: -1px; }
  .game-host[data-game="pokemon"] .pk-ptc.is-lead .pk-ptc-lv { padding-left: 6px; }
  .game-host[data-game="pokemon"] .pk-ptc > .pk-pt-status { grid-area: status; justify-self: center; height: 14px; padding: 0 3px; }
  .game-host[data-game="pokemon"] .pk-ptc:has(> .pk-pt-status) > .pk-ptc-name { padding-right: 0; }
  .game-host[data-game="pokemon"] .pk-ptc :is(.pk-ptc-item, .pk-marks-on, .pk-ptc-egg) { display: none; }
}

/* Battle switch: the canvas takes the place of the controls panel */
.game-host[data-game="pokemon"] .pk-ctrl-panel:has(> .pk-ptb:only-child) { padding: 0; border: 0; background: none; box-shadow: none; }
.game-host[data-game="pokemon"] .pk-ptb { gap: 10px; padding: 8px; border: 2px solid #182c38; border-radius: 8px; box-shadow: inset 0 0 0 2px #88a8b8; box-sizing: border-box; }
.game-host[data-game="pokemon"] .pk-ptb *,
.game-host[data-game="pokemon"] .pk-ptb *::before,
.game-host[data-game="pokemon"] .pk-ptb *::after { box-sizing: border-box; }
.game-host[data-game="pokemon"] .pk-ptb-head { display: flex; align-items: stretch; gap: 6px; }
.game-host[data-game="pokemon"] .pk-ptb-head > .pk-pt-msg { flex: 1 1 auto; min-height: 36px; padding: 5px 10px; font-size: 13px; }
.game-host[data-game="pokemon"] .pk-ptb-head > .pk-pt-btn { flex: none; min-height: 36px; }
.game-host[data-game="pokemon"] .pk-ptb > .pk-ptx-grid { --drop: 14px; gap: 5px 6px; }
.game-host[data-game="pokemon"] .pk-ptb > .pk-ptx-grid > .pk-ptc { min-height: 54px; padding-block: 4px 3px; }
.game-host[data-game="pokemon"] .pk-ptc.pk-party-btn { cursor: pointer; touch-action: manipulation; }
.game-host[data-game="pokemon"] .pk-ptc.pk-party-btn:disabled { cursor: not-allowed; }
.game-host[data-game="pokemon"] .pk-ptc.pk-party-btn:active:not(:disabled) { transform: translateY(1px); }
.game-host[data-game="pokemon"] .pk-ptx-grid > .pk-ptc > .pk-ptc-out {
  position: absolute;
  z-index: 2;
  top: -7px;
  right: 6px;
  padding: 1px 6px;
  border: 1px solid #182c38;
  border-radius: 3px;
  background: #f8d830;
  color: #283038;
  font-size: 11px;
  font-weight: 700;
  line-height: 13px;
  text-shadow: none;
  white-space: nowrap;
}
@container pk-party (max-width: 400px) {
  .game-host[data-game="pokemon"] .pk-ptx-grid > .pk-ptc > .pk-ptc-out { right: auto; left: -3px; padding: 1px 3px; }
}
@media (max-height: 700px) {
  .game-host[data-game="pokemon"] .pk-ptb { gap: 8px; padding: 5px; }
  .game-host[data-game="pokemon"] .pk-ptb > .pk-ptx-grid { --drop: 8px; gap: 3px 5px; }
  .game-host[data-game="pokemon"] .pk-ptb > .pk-ptx-grid > .pk-ptc { min-height: 50px; padding-block: 2px; }
}
.game-host[data-game="pokemon"] .pk-ptc:focus-visible { outline: 3px solid #f8d830; outline-offset: 1px; }
@media (hover: hover) {
  .game-host[data-game="pokemon"] .pk-ptc:not(.is-empty, :disabled):hover > .pk-ptc-plate { filter: brightness(1.1); }
}

/* Message window and command menu. The desk keeps the height of the open menu, so the slots never move. */
.game-host[data-game="pokemon"] .pk-ptp-desk { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-content: end; align-items: end; gap: 10px; min-height: 92px; }
.game-host[data-game="pokemon"] .pk-ptp-say { align-self: end; min-height: 48px; font-size: 15px; }
.game-host[data-game="pokemon"] .pk-ptp-end { min-width: 104px; min-height: 48px; border-radius: 24px; font-size: 15px; }
.game-host[data-game="pokemon"] .pk-ptp-menu {
  display: grid;
  grid-template-columns: repeat(3, 128px);
  gap: 2px;
  padding: 5px;
  border: 2px solid #203440;
  border-radius: 6px;
  background: #f8f8f8;
  box-shadow: inset 0 0 0 1px #f8f8f8, inset 0 0 0 2px #7890a0;
}
.game-host[data-game="pokemon"] .pk-ptp-cmd {
  position: relative;
  min-width: 0;
  min-height: 38px;
  margin: 0;
  padding: 4px 8px 4px 22px;
  border: 0;
  border-radius: 3px;
  background: none;
  box-shadow: none;
  color: #283038;
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  text-align: left;
  white-space: nowrap;
  cursor: pointer;
  touch-action: manipulation;
}
.game-host[data-game="pokemon"] .pk-ptp-cmd::before {
  content: "";
  position: absolute;
  left: 8px;
  top: 50%;
  width: 8px;
  height: 12px;
  margin-top: -6px;
  background: #d85040;
  clip-path: polygon(0 0, 2px 0, 2px 2px, 4px 2px, 4px 4px, 6px 4px, 6px 5px, 8px 5px, 8px 7px, 6px 7px, 6px 8px, 4px 8px, 4px 10px, 2px 10px, 2px 12px, 0 12px);
  opacity: 0;
}
.game-host[data-game="pokemon"] .pk-ptp-menu:not(:has(.pk-ptp-cmd:hover, .pk-ptp-cmd:focus-visible)) > .pk-ptp-cmd:first-child::before,
.game-host[data-game="pokemon"] .pk-ptp-cmd:focus-visible::before { opacity: 1; }
.game-host[data-game="pokemon"] .pk-ptp-cmd:active:not(:disabled) { background: #d0e8f0; }
.game-host[data-game="pokemon"] .pk-ptp-cmd:disabled { color: #687480; cursor: default; }
@media (hover: hover) {
  .game-host[data-game="pokemon"] .pk-ptp-cmd:hover:not(:disabled) { background: #dcecf4; }
  .game-host[data-game="pokemon"] .pk-ptp-cmd:hover:not(:disabled)::before { opacity: 1; }
}

@container pk-modal (max-width: 760px) {
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptp-desk { min-height: 142px; }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptp-menu { grid-column: 1 / -1; grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .game-host[data-game="pokemon"] .pk-ptp .pk-ptp-say:has(+ .pk-ptp-menu) { grid-column: 1 / -1; }
}
@container pk-modal (max-width: 600px) {
  .game-host[data-game="pokemon"] .pk-modal.pk-ptp > .pk-modal-body { padding: 10px 6px 0; }
  .game-host[data-game="pokemon"] .pk-modal.pk-ptp > .pk-modal-foot { padding: 8px; }
}
`;
