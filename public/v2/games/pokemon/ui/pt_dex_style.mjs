// Styles: the Pokédex. Injected with the other menu styles by `ensureMenuStyles()`.
// Colours and pixel steps are read from assets/ui/pokedex/*.png; 1 source pixel = 2px.
import { assetUrl } from './assets.mjs';

const art = (name) => `url("${assetUrl(`ui/pokedex/${name}.png`)}")`;

/** Clip path with stepped corners: `rows` = how many source pixels each row is cut in, from the edge inwards. */
const steps = (rows, u = 2) => {
  const corner = rows.flatMap((x, i) => [[x * u, i * u], [x * u, (i + 1) * u]]).concat([[0, rows.length * u]]);
  const far = (n) => `calc(100% - ${n}px)`;
  const back = [...corner].reverse();
  return `polygon(${[
    ...back.map(([x, y]) => `${x}px ${y}px`),
    ...corner.map(([x, y]) => `${far(x)} ${y}px`),
    ...back.map(([x, y]) => `${far(x)} ${far(y)}`),
    ...corner.map(([x, y]) => `${x}px ${far(y)}`),
  ].join(', ')})`;
};

// Olive bands of pokedex_list_main.png (source rows 27..140 of 192).
const OLIVE = [[0, '#949473'], [27, '#838362'], [28, '#949473'], [29, '#838362'], [35, '#7b7b5a'], [36, '#838362'], [37, '#7b7b5a'], [43, '#737352'], [44, '#7b7b5a'],
  [45, '#737352'], [123, '#7b7b5a'], [124, '#737352'], [125, '#7b7b5a'], [131, '#838362'], [132, '#7b7b5a'], [133, '#838362'], [139, '#949473'], [140, '#838362'], [141, '#949473']];
const oliveBands = `linear-gradient(${OLIVE.map(([y, c], i) => `${c} ${y * 2}px ${(OLIVE[i + 1]?.[0] ?? 192) * 2}px`).join(', ')})`;

// Swallow tail of the entry ribbon: 4px stairs down to the middle of the right edge.
const ribbonTail = (() => {
  const top = [0, 1, 2, 3, 4].flatMap((i) => [[i * 4, i * 4], [i * 4, i * 4 + 4]]);
  const x = (n) => `calc(100% - ${n}px)`;
  return `polygon(0 0, ${top.map(([a, b]) => `${x(a)} ${b}px`).join(', ')}, ${top.reverse().map(([a, b]) => `${x(a)} ${x(b)}`).join(', ')}, 0 100%)`;
})();

const PLATE = steps([4, 2, 1, 1]);

export const PT_DEX_CSS = String.raw`
.game-host[data-game="pokemon"] .pk-modal.pk-dexx-win { height: min(88dvh, 780px); }
.game-host[data-game="pokemon"] .pk-dexx-win > .pk-modal-body { padding: 0; gap: 0; background: #c82838; }

/* Lid: LEDs | kind | search | filter on the crimson search cover */
.game-host[data-game="pokemon"] .pk-dexx-win .pk-pt-tools {
  flex: none;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
  padding: 10px 10px 16px;
  border-bottom: 2px solid #730031;
  background: ${art('pokedex_search')} right calc(100% + 24px) / 512px 384px no-repeat #b4525a;
  box-shadow: inset 0 2px 0 #ff94a4;
  image-rendering: pixelated;
}
.game-host[data-game="pokemon"] .pk-dexx-leds { flex: none; display: flex; align-items: flex-start; gap: 4px; height: 28px; }
.game-host[data-game="pokemon"] .pk-dexx-leds > i {
  width: 12px;
  height: 12px;
  background: linear-gradient(#c5f6ff 0 0) 4px 4px / 2px 2px no-repeat, linear-gradient(#30c8e0 0 0) 50% / 8px 8px no-repeat #283038;
  clip-path: ${steps([1])};
}
.game-host[data-game="pokemon"] .pk-dexx-leds > i:first-child {
  width: 28px;
  height: 28px;
  background:
    linear-gradient(#fff 0 0) 8px 8px / 6px 4px no-repeat,
    linear-gradient(#c5f6ff 0 0) 6px 6px / 12px 10px no-repeat,
    linear-gradient(#30c8e0 0 0) 50% / 20px 16px no-repeat,
    linear-gradient(#30c8e0 0 0) 50% / 16px 20px no-repeat #283038;
  clip-path: ${steps([4, 2, 1, 1])};
}
.game-host[data-game="pokemon"] .pk-dexx-win .pk-pt-tools > .pk-input {
  flex: 1 1 140px;
  width: auto;
  min-width: 0;
  height: 40px;
  min-height: 40px;
  margin: 0;
  padding: 4px 10px;
  border: 4px solid #283038;
  border-radius: 0;
  background: #fff;
  box-shadow: inset 0 2px 0 #acbdbd;
  color: #283038;
  font-size: 13px;
  clip-path: ${steps([2, 1])};
}
.game-host[data-game="pokemon"] .pk-dexx-win .pk-pt-tools > .pk-input:focus-visible { outline: 2px solid #c82838; outline-offset: -6px; }
.game-host[data-game="pokemon"] .pk-dexx-win .pk-pt-tools > .pk-input::placeholder { color: #506070; opacity: 1; }
.game-host[data-game="pokemon"] .pk-dexx-win .pk-pt-seg { display: flex; gap: 2px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-dexx-win .pk-pt-seg > button { flex: 1 1 auto; }
.game-host[data-game="pokemon"] .pk-dexx-lockhint {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 40px;
  padding: 4px 12px;
  background: #283038;
  color: #c5f6ff;
  font-size: 12px;
  font-weight: 700;
  line-height: 1.3;
  word-break: keep-all;
  clip-path: ${steps([2, 1])};
}

/* Bevelled plate (plates.png): brown rim, one-pixel line, light top edge. Grey = off, amber = on. */
.game-host[data-game="pokemon"] .pk-dexx-win .pk-pt-seg > button,
.game-host[data-game="pokemon"] .pk-dexx-win .pk-pt-btn.pk-dexx-shinybtn,
.game-host[data-game="pokemon"] .pk-dexx-win .pk-pt-btn.pk-dexx-evo {
  --line: #737373;
  --hi: #fff;
  --face: #c5c5c5;
  position: relative;
  isolation: isolate;
  min-width: 0;
  min-height: 40px;
  margin: 0;
  padding: 6px 12px;
  border: 0;
  border-radius: 0;
  background: #73624a;
  box-shadow: none;
  color: #202028;
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  line-height: 1.25;
  text-shadow: none;
  white-space: nowrap;
  cursor: pointer;
  touch-action: manipulation;
  clip-path: ${PLATE};
}
.game-host[data-game="pokemon"] .pk-dexx-win .pk-pt-seg > button::before,
.game-host[data-game="pokemon"] .pk-dexx-win .pk-dexx-shinybtn::before,
.game-host[data-game="pokemon"] .pk-dexx-win .pk-dexx-evo::before {
  content: "";
  position: absolute;
  z-index: -1;
  inset: 4px;
  background: linear-gradient(var(--hi) 0 0) 50% 2px / calc(100% - 8px) 2px no-repeat var(--face);
  box-shadow: inset 0 0 0 2px var(--line);
  clip-path: ${steps([2, 1])};
}
.game-host[data-game="pokemon"] .pk-dexx-win .pk-pt-seg > button.is-active,
.game-host[data-game="pokemon"] .pk-dexx-win .pk-pt-btn.pk-dexx-shinybtn.is-main,
.game-host[data-game="pokemon"] .pk-dexx-win .pk-pt-btn.pk-dexx-evo { --line: #9c7320; --hi: #f6e6ac; --face: #f6c55a; }
.game-host[data-game="pokemon"] .pk-dexx-win .pk-pt-tools button:active,
.game-host[data-game="pokemon"] .pk-dexx-win .pk-dexx-detail button:active { --hi: var(--face); --face: #eeb46a; }
.game-host[data-game="pokemon"] .pk-dexx-win .pk-pt-seg > button:focus-visible,
.game-host[data-game="pokemon"] .pk-dexx-win .pk-pt-btn:focus-visible { outline: 2px solid #283038; outline-offset: -8px; }

/* Two screens in gunmetal bezels */
.game-host[data-game="pokemon"] .pk-dexx {
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  grid-template: minmax(0, 1fr) / 270px minmax(0, 1fr);
  gap: 10px;
  padding: 10px;
  background: #c82838;
  box-shadow: inset 0 2px 0 #ff94a4, inset 0 -4px 0 #a01828, inset 4px 0 0 #a01828, inset -4px 0 0 #a01828;
}
.game-host[data-game="pokemon"] .pk-dexx-frame,
.game-host[data-game="pokemon"] .pk-dexx-detail { min-width: 0; min-height: 0; border: 4px solid #283038; box-shadow: 0 0 0 2px #a01828; image-rendering: pixelated; }
.game-host[data-game="pokemon"] .pk-dexx-frame { display: flex; background: ${oliveBands} 0 50% / 100% 384px no-repeat #949473; }

/* Species window: the yellow frame cut out of pokedex_list_main.png at 2x */
.game-host[data-game="pokemon"] .pk-dexx-peek {
  flex: none;
  align-self: center;
  display: none;
  place-items: center;
  width: 188px;
  height: 188px;
  margin: 0 2px 0 10px;
  background: ${art('pokedex_list_main')} -18px -66px / 512px 384px no-repeat;
  clip-path: ${steps([7, 5, 4, 3, 2, 1, 1])};
}
.game-host[data-game="pokemon"] .pk-dexx-peek-mon { width: 160px; height: 160px; }
.game-host[data-game="pokemon"] .pk-dexx-win .is-shadow { filter: brightness(0) opacity(0.72); }

/* Index reel: name tags on a crimson rail */
.game-host[data-game="pokemon"] .pk-dexx-list {
  flex: 1 1 auto;
  position: relative;
  min-width: 0;
  height: 100%;
  padding: 6px 6px 6px 20px;
  overflow: hidden auto;
  overscroll-behavior: contain;
  background: linear-gradient(90deg, #730031 4px 6px, #ff94a4 6px 8px, #c82838 8px 12px, #730031 12px 14px, transparent 14px) no-repeat;
  scrollbar-width: auto;
  scrollbar-color: auto;
}
.game-host[data-game="pokemon"] .pk-dexx-list::-webkit-scrollbar { width: 12px; }
.game-host[data-game="pokemon"] .pk-dexx-list::-webkit-scrollbar-track { background: #737352; }
.game-host[data-game="pokemon"] .pk-dexx-list::-webkit-scrollbar-thumb { border: 2px solid #315a5a; border-radius: 0; background: repeating-linear-gradient(#fff 0 2px, #c5f6ff 2px 4px); }
.game-host[data-game="pokemon"] .pk-dexx-row {
  position: relative;
  isolation: isolate;
  display: flex;
  align-items: center;
  gap: 4px;
  width: 100%;
  height: 40px;
  min-height: 0;
  margin: 0 0 6px;
  padding: 0 4px 0 42px;
  border: 0;
  border-radius: 0;
  background: none;
  color: #302c20;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.game-host[data-game="pokemon"] .pk-dexx-row:last-child { margin-bottom: 0; }
/* Only the rows in sight are laid out and drawn; the chosen one has its pointer outside its box. */
.game-host[data-game="pokemon"] .pk-dexx-row:not(.is-selected) { content-visibility: auto; contain-intrinsic-size: auto 40px; }
/* name_tag.png is 32px tall with 6px of air above and below: 2x in a 40px row */
.game-host[data-game="pokemon"] .pk-dexx-row::before {
  content: "";
  position: absolute;
  z-index: -1;
  inset: -12px 0;
  border: 0 solid transparent;
  border-width: 32px 8px 32px 48px;
  border-image: ${art('name_tag')} 16 4 16 24 fill stretch;
  pointer-events: none;
}
.game-host[data-game="pokemon"] .pk-dexx-win .pk-dexx-row > .pk-ball-mark {
  position: absolute;
  left: 4px;
  top: 4px;
  width: 32px;
  height: 32px;
  margin: 0;
  background: ${art('caught_ball')} 0 0 / 32px 32px no-repeat;
}
.game-host[data-game="pokemon"] .pk-dexx-row.is-selected::after {
  content: "";
  position: absolute;
  left: -16px;
  top: 12px;
  width: 12px;
  height: 16px;
  background: #ff8820;
  clip-path: polygon(0 0, 4px 0, 4px 2px, 6px 2px, 6px 4px, 8px 4px, 8px 6px, 10px 6px, 10px 10px, 8px 10px, 8px 12px, 6px 12px, 6px 14px, 4px 14px, 4px 100%, 0 100%);
}
.game-host[data-game="pokemon"] .pk-dexx-cursor { position: absolute; inset: -3px; pointer-events: none; }
.game-host[data-game="pokemon"] .pk-dexx-cursor > i { position: absolute; left: 0; top: 0; width: 12px; height: 12px; background-size: 16px 16px; background-repeat: no-repeat; image-rendering: pixelated; }
.game-host[data-game="pokemon"] .pk-dexx-cursor > i:nth-child(even) { left: auto; right: 0; transform: scaleX(-1); }
.game-host[data-game="pokemon"] .pk-dexx-cursor > i:nth-child(n + 3) { top: auto; bottom: 0; transform: scaleY(-1); }
.game-host[data-game="pokemon"] .pk-dexx-cursor > i:nth-child(4) { transform: scale(-1); }
.game-host[data-game="pokemon"] .pk-dexx-no { flex: none; min-width: 26px; white-space: nowrap; color: #6a5434; font-size: 12px; font-weight: 700; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-dexx-row-name { flex: 1 1 0; min-width: 0; font-size: 14px; font-weight: 700; line-height: 1.2; word-break: break-all; }
.game-host[data-game="pokemon"] .pk-dexx-row-name.is-long { font-size: 11px; }
.game-host[data-game="pokemon"] .pk-dexx-icon { flex: none; }
.game-host[data-game="pokemon"] .pk-dexx-none { padding: 24px 12px; background: #ffffc5; color: #302c20; font-size: 13px; font-weight: 700; text-align: center; word-break: keep-all; }
.game-host[data-game="pokemon"] .pk-dexx-none:empty { visibility: hidden; }

/* Entry screen: pale green check, scrolls by itself */
.game-host[data-game="pokemon"] .pk-dexx-detail {
  overflow: hidden auto;
  overscroll-behavior: contain;
  background: ${art('info_background')} 0 0 / 512px 384px repeat local #c5ffbd;
  color: #283038;
  font-size: 13px;
}
.game-host[data-game="pokemon"] .pk-dexx-ribbon {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 46px;
  margin-right: 8px;
  padding: 5px 28px 7px 8px;
  background: linear-gradient(#ff94a4 0 2px, #c82838 2px calc(100% - 4px), #a01828 calc(100% - 4px) calc(100% - 2px), #730031 calc(100% - 2px));
  color: #fff;
  clip-path: ${ribbonTail};
}
.game-host[data-game="pokemon"] .pk-dexx-emblem { flex: none; width: 32px; height: 32px; background: #a01828; clip-path: ${steps([5, 3, 2, 1, 1])}; }
.game-host[data-game="pokemon"] .pk-dexx-emblem.is-caught { background: ${art('caught_ball')} 0 0 / 32px 32px no-repeat; clip-path: none; }
.game-host[data-game="pokemon"] .pk-dexx-ribbon > h3 { flex: 1 1 0; display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 8px; min-width: 0; margin: 0; color: inherit; font-size: 13px; font-weight: 700; line-height: 1.25; letter-spacing: 0; text-shadow: 2px 2px 0 #730031; }
.game-host[data-game="pokemon"] .pk-dexx-num { font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-dexx-name { min-width: 0; font-size: 17px; word-break: keep-all; overflow-wrap: anywhere; }
.game-host[data-game="pokemon"] .pk-dexx-genus { flex: none; font-size: 13px; font-weight: 700; line-height: 1.25; text-align: right; word-break: keep-all; overflow-wrap: normal; }
.game-host[data-game="pokemon"] .pk-dexx-state { flex: none; padding: 3px 8px; background: #ffffc5; color: #730031; font-size: 12px; font-weight: 700; line-height: 1.3; clip-path: ${steps([1])}; }

.game-host[data-game="pokemon"] .pk-dexx-top { display: grid; grid-template-columns: 184px minmax(0, 1fr); gap: 8px; padding: 8px 8px 0; }
/* Gold window cut out of pokedex_info_main.png at 2x */
.game-host[data-game="pokemon"] .pk-dexx-portrait {
  position: relative;
  display: grid;
  place-items: center;
  width: 184px;
  height: 184px;
  background: ${art('pokedex_info_main')} -4px -52px / 512px 384px no-repeat;
  clip-path: ${steps([6, 4, 3, 2, 1, 1])};
}
.game-host[data-game="pokemon"] .pk-dexx-big { width: 160px; height: 160px; }
.game-host[data-game="pokemon"] .pk-dexx-shinymark { position: absolute; z-index: 1; right: 18px; top: 14px; font-size: 16px; line-height: 1; }
.game-host[data-game="pokemon"] .pk-dexx-side { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-dexx-facts {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: 6px;
  background: #fff;
  box-shadow: inset 0 0 0 2px #c5b462, inset 0 0 0 4px #ffffd5, inset 0 0 0 6px #accd9c;
  clip-path: ${steps([2, 1])};
}
.game-host[data-game="pokemon"] .pk-dexx-fact { flex: 1 1 auto; display: grid; grid-template-columns: 72px minmax(0, 1fr); min-height: 32px; }
.game-host[data-game="pokemon"] .pk-dexx-fact + .pk-dexx-fact { border-top: 2px solid #accd9c; }
.game-host[data-game="pokemon"] .pk-dexx-fact > span { display: flex; align-items: center; padding: 3px 8px; background: #d5bd62; box-shadow: inset 0 2px 0 #ffffe6, inset -2px 0 0 #837b29; color: #30280c; font-size: 12px; font-weight: 700; line-height: 1.2; word-break: keep-all; }
.game-host[data-game="pokemon"] .pk-dexx-fact > div { display: flex; align-items: center; min-width: 0; padding: 3px 8px; background: repeating-linear-gradient(#fff 0 8px, #f6f6ff 8px 16px); line-height: 1.25; overflow-wrap: anywhere; }
.game-host[data-game="pokemon"] .pk-dexx-types { display: flex; flex-wrap: wrap; gap: 4px; }
.game-host[data-game="pokemon"] .pk-dexx-win .pk-pt-btn.pk-dexx-shinybtn { flex: none; }

/* Blue window of pokedex_info_main.png; the entry text keeps its two grips, in the shell's crimson */
.game-host[data-game="pokemon"] .pk-dexx-pane { position: relative; isolation: isolate; margin: 8px; padding: 8px; background: #6a94cd; clip-path: ${PLATE}; }
.game-host[data-game="pokemon"] .pk-dexx-pane::before { content: ""; position: absolute; z-index: -1; inset: 2px; background: #83acf6; clip-path: ${steps([4, 2, 1, 1])}; }
.game-host[data-game="pokemon"] .pk-dexx-pane-in { border: 2px solid #acbdbd; background: repeating-linear-gradient(#fff 0 8px, #f6f6ff 8px 16px); clip-path: ${steps([1])}; }
.game-host[data-game="pokemon"] .pk-dexx-pane.is-desc { --grip: 20px; padding: 10px calc(var(--grip) + 24px); }
.game-host[data-game="pokemon"] .pk-dexx-pane.is-desc::after {
  content: "";
  position: absolute;
  inset: 14px 12px;
  background: linear-gradient(90deg, #a01828 2px, #c82838 2px calc(var(--grip) - 2px), #a01828 calc(var(--grip) - 2px) var(--grip), transparent var(--grip) calc(100% - var(--grip)), #a01828 calc(100% - var(--grip)) calc(100% - var(--grip) + 2px), #c82838 calc(100% - var(--grip) + 2px) calc(100% - 2px), #a01828 calc(100% - 2px));
  clip-path: ${steps([2, 1])};
  pointer-events: none;
}
.game-host[data-game="pokemon"] .pk-dexx-win p.pk-dexx-desc { margin: 0; min-height: calc(1.55em * 2 + 20px); padding: 8px 12px; background: #fff; color: #283038; font-size: 14px; line-height: 1.55; word-break: keep-all; overflow-wrap: anywhere; }

/* Gold title bar: the top strip of pokedex_info_main.png */
.game-host[data-game="pokemon"] .pk-dexx-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  height: 34px;
  padding: 0 10px 4px 32px;
  background: ${art('pokedex_info_main')} 0 0 / 512px 384px no-repeat, linear-gradient(#d5bd62 0 30px, #ffffe6 30px 32px, #837b29 32px);
  color: #30280c;
  font-size: 12px;
  font-weight: 700;
}
.game-host[data-game="pokemon"] .pk-dexx-bar > h3 { margin: 0; color: inherit; font-size: 14px; font-weight: 700; letter-spacing: 0; line-height: 1.3; }

.game-host[data-game="pokemon"] .pk-dexx-habitat ul { display: grid; margin: 0; padding: 0; list-style: none; }
.game-host[data-game="pokemon"] .pk-dexx-habitat li { padding: 5px 10px; font-size: 13px; font-weight: 600; line-height: 1.45; word-break: keep-all; overflow-wrap: anywhere; }
.game-host[data-game="pokemon"] .pk-dexx-habitat li + li { border-top: 2px solid #c5eef6; }

.game-host[data-game="pokemon"] .pk-dexx-stat { display: grid; grid-template-columns: 84px 44px minmax(0, 1fr); align-items: center; min-height: 26px; padding-right: 12px; }
.game-host[data-game="pokemon"] .pk-dexx-stat + .pk-dexx-stat { border-top: 2px solid #c5eef6; }
.game-host[data-game="pokemon"] .pk-dexx-stat > :first-child { align-self: stretch; display: flex; align-items: center; padding: 0 8px; background: #c5eef6; color: #283860; font-weight: 700; white-space: nowrap; }
.game-host[data-game="pokemon"] .pk-dexx-stat > strong { padding-right: 10px; font-size: 14px; text-align: right; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-dexx-gauge { height: 12px; padding: 2px; background: #4a5a83; clip-path: ${steps([1])}; }
.game-host[data-game="pokemon"] .pk-dexx-gauge > i { display: block; height: 100%; background: linear-gradient(#f6e6ac 2px, #f6c55a 2px 6px, #eeb46a 6px); }

.game-host[data-game="pokemon"] .pk-dexx-looks { display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: 6px; padding: 6px; }
.game-host[data-game="pokemon"] .pk-dexx-looks.is-letters { grid-template-columns: repeat(auto-fill, minmax(38px, 1fr)); }
.game-host[data-game="pokemon"] .pk-dexx-how { margin: 0; padding: 0 10px 7px; font-size: 13px; font-weight: 600; line-height: 1.45; word-break: keep-all; }
.game-host[data-game="pokemon"] .pk-dexx-win .pk-pt-btn.pk-dexx-look { display: grid; justify-items: center; align-content: center; gap: 2px; min-width: 0; min-height: 40px; padding: 4px; font-size: 13px; word-break: keep-all; }
.game-host[data-game="pokemon"] .pk-dexx-evos { display: grid; gap: 6px; padding: 6px; }
.game-host[data-game="pokemon"] .pk-dexx-win .pk-pt-btn.pk-dexx-evo { display: flex; flex-wrap: wrap; justify-content: flex-start; gap: 2px 10px; padding: 9px 14px; text-align: left; white-space: normal; word-break: keep-all; }
.game-host[data-game="pokemon"] .pk-dexx-evo > strong { font-size: 14px; }
.game-host[data-game="pokemon"] .pk-dexx-evo > span { font-size: 12px; font-weight: 700; }

/* Item dex */
.game-host[data-game="pokemon"] .pk-dexx-itemicon { position: absolute; left: 4px; top: 4px; display: grid; place-items: center; width: 32px; height: 32px; }
.game-host[data-game="pokemon"] .pk-dexx-itemicon > img { width: 28px; height: 28px; }
.game-host[data-game="pokemon"] .pk-dexx-itempic { width: 128px; height: 128px; }
.game-host[data-game="pokemon"] .pk-dexx-disc { display: grid; transform: scale(4); image-rendering: pixelated; }
.game-host[data-game="pokemon"] .pk-dexx-win .pk-pt-tools > .pk-dexx-pocket { flex: 0 1 180px; cursor: pointer; }

@media (hover: hover) {
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-pt-seg > button:hover:not(.is-active) { --face: #d8d8d8; filter: none; }
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-dexx-detail .pk-pt-btn:hover { filter: none; }
}

@container pk-modal (min-width: 860px) {
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-dexx { grid-template-columns: 450px minmax(0, 1fr); }
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-dexx-peek { display: grid; }
}

/* Just wide enough for both: the list gives way, or a word of the entry breaks in two. */
@container pk-modal (min-width: 641px) and (max-width: 760px) {
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-dexx { grid-template-columns: 220px minmax(0, 1fr); }
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-dexx-fact { grid-template-columns: 52px minmax(0, 1fr); }
}
/* Narrow: a short list, the entry under it; the window scrolls as one page */
@container pk-modal (max-width: 640px) {
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-pt-tools > .pk-pt-seg { flex: 1 1 100%; order: 2; }
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-pt-tools > .pk-dexx-kind { flex: 0 0 auto; order: 0; }
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-pt-tools > .pk-dexx-pocket { flex: 1 1 100%; order: 3; }
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-dexx-leds { display: none; }
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-dexx { flex: none; grid-template: auto auto / minmax(0, 1fr); }
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-dexx-frame { height: min(214px, 30dvh); }
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-dexx-detail { overflow: visible; }
}
@container pk-modal (min-width: 460px) and (max-width: 640px) {
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-dexx-frame { height: 214px; }
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-dexx-peek { display: grid; }
}
@container pk-modal (max-width: 440px) {
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-modal-title-wrap { flex-wrap: wrap; gap: 0 10px; }
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-dexx { padding: 8px 6px; }
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-dexx-genus { width: min-content; }
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-dexx-fact { grid-template-columns: 52px minmax(0, 1fr); }
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-dexx-fact > span { padding: 3px 2px 3px 4px; font-size: 11px; }
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-dexx-fact > div { padding: 3px 4px 3px 6px; }
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-dexx-fact strong.is-long { font-size: 11px; }
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-dexx-pane.is-desc { --grip: 10px; padding: 8px 22px; }
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-dexx-pane.is-desc::after { inset: 14px 8px; }
}
/* The narrower phones: the gold window at 1x, or a weight and a name find no room beside it */
@container pk-modal (max-width: 360px) {
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-dexx-top { grid-template-columns: 92px minmax(0, 1fr); }
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-dexx-portrait { align-self: center; width: 92px; height: 92px; background-position: -2px -26px; background-size: 256px 192px; clip-path: ${steps([6, 4, 3, 2, 1, 1], 1)}; }
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-dexx-big { width: 80px; height: 80px; }
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-dexx-itempic { width: 64px; height: 64px; }
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-dexx-disc { transform: scale(2); }
  .game-host[data-game="pokemon"] .pk-dexx-win .pk-dexx-shinymark { right: 8px; top: 6px; }
}
`;
