// Styles: trainer card (see pt_card.mjs). --u is one DS pixel, whole numbers only; colours are sampled from ui/trainer_card.
import { assetUrl } from './assets.mjs';

const art = (rel) => `url("${assetUrl(rel)}")`;
const R = '.game-host[data-game="pokemon"] [data-pk-modal="trainer-card"]';

// card face, line, signature strip
const TONES = [
  ['#de6262', '#ee9c9c', '#eeb462'],
  ['#5294e6', '#83b4ee', '#73bdee'],
  ['#d59462', '#e6bd9c', '#eeb48b'],
  ['#a4bdbd', '#c5d5d5', '#cdd5d5'],
  ['#deb429', '#eecd8b', '#eecd83'],
  ['#4a4a4a', '#838383', '#838383'],
];
const tones = TONES.map(([c, r, k], i) => `${R} .is-star${i} { --c: ${c}; --r: ${r}; --k: ${k}; --back: ${art(`ui/trainer_card/back_${i}.png`)}; }`).join('\n');

export const PT_CARD_CSS = String.raw`
/* The grey outside the card's round corners is the art's own */
${R} .pk-modal-body { display: block; padding: 0; background: #737373; color-scheme: light; scrollbar-width: thin; scrollbar-color: #eee69c #737373; }
${R} .pk-modal-body :focus-visible { outline: 2px solid #f8d830; outline-offset: -2px; }
${R} .pk-tcx { --u: 2px; --ink: #101010; --muted: #101010; --head: #101010; width: calc(var(--u) * 256); margin: 0 auto; padding: 8px 0; display: grid; gap: 8px; color: var(--ink); font-size: 15px; }
${tones}
${R} .pk-tcx.is-star5 { --head: #fff; }
${R} .pk-tcx-art { display: block; width: 100%; height: 100%; }

/* Front: words sit on the lines of the art */
${R} .pk-tcard { position: relative; width: calc(var(--u) * 256); height: calc(var(--u) * 192); }
${R} .pk-tcx-line {
  position: absolute;
  left: calc(var(--u) * 14);
  top: calc(var(--u) * var(--y));
  width: calc(var(--u) * 140);
  height: calc(var(--u) * 15);
  padding: 0 calc(var(--u) * 5);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  line-height: 1;
  white-space: nowrap;
}
${R} .pk-tcx-line strong { font-weight: 700; font-variant-numeric: tabular-nums; }
${R} [data-pk-line="0"] { --y: 32; }
${R} [data-pk-line="1"] { --y: 48; }
${R} [data-pk-line="2"] { --y: 72; }
${R} [data-pk-line="3"] { --y: 96; }
${R} [data-pk-line="4"] { --y: 120; }
${R} [data-pk-line="5"] { --y: 144; width: calc(var(--u) * 228); }
${R} [data-pk-line="6"] { --y: 160; width: calc(var(--u) * 228); }
${R} .pk-tcx-hero { position: absolute; left: calc(var(--u) * 182); top: calc(var(--u) * 55); width: calc(var(--u) * 36); height: calc(var(--u) * 66); }
${R} .pk-tcx-hero.is-female { left: calc(var(--u) * 186); width: calc(var(--u) * 28); }
/* The battle picture (80×80), for a region without a picture of its own for the card: on the same feet */
${R} .pk-tcx-hero.is-battle { left: calc(var(--u) * 160); top: calc(var(--u) * 42); width: calc(var(--u) * 80); height: calc(var(--u) * 80); }

/* Badge case */
${R} .pk-badge-case { position: relative; width: calc(var(--u) * 256); height: calc(var(--u) * 192); }
${R} .pk-badge-slot-btn { position: absolute; transform: translate(-50%, -50%); padding: 0; border: 0; background: none; cursor: pointer; touch-action: manipulation; }
${R} .pk-badge-slot-btn img { display: block; width: 100%; height: 100%; object-fit: contain; }
${R} .pk-badge-slot-btn.is-missing img { opacity: 0; }
/* A region without a picture of its case: the badges stand on their own, those still to be won as shadows */
${R} .pk-badge-case.is-bare { margin: calc(var(--u) * -30) 0 calc(var(--u) * -46); }
${R} .pk-badge-case.is-bare .is-missing img { opacity: 0.35; filter: brightness(0); }
${R} .pk-tcx-caption {
  display: grid;
  align-content: center;
  min-height: 72px;
  padding: 0 8px;
  border: 16px solid transparent;
  border-image: ${art('ui/hub/standard_system.png')} 8 fill / 16px stretch;
  background: #fff padding-box;
  image-rendering: pixelated;
  color: #283038;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.4;
  word-break: keep-all;
}

/* Back: the frame of back_N.png, as long as the records need. Width is the art's own, so only the straight sides stretch. */
${R} .pk-tcx-back {
  min-width: 0;
  border: 0 solid transparent;
  border-width: calc(var(--u) * 15) calc(var(--u) * 12) calc(var(--u) * 16);
  padding: 0 calc(var(--u) * 2);
  border-image: var(--back) 15 12 16 / calc(var(--u) * 15) calc(var(--u) * 12) calc(var(--u) * 16) stretch;
  background: var(--c) padding-box;
  image-rendering: pixelated;
}
${R} .pk-tcx-group { display: grid; gap: var(--u); padding-bottom: calc(var(--u) * 8); }
${R} .pk-tcx-head { display: block; padding: 2px calc(var(--u) * 4); color: var(--head); font-size: 14px; font-weight: 700; line-height: 1.4; }
${R} .pk-tcx-row {
  --n: var(--u);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 2px 8px;
  flex-wrap: wrap;
  min-height: max(26px, calc(var(--u) * 15));
  padding: 2px calc(var(--u) * 5);
  background: var(--r);
  clip-path: polygon(0 var(--n), var(--n) var(--n), var(--n) 0, calc(100% - var(--n)) 0, calc(100% - var(--n)) var(--n), 100% var(--n), 100% calc(100% - var(--n)), calc(100% - var(--n)) calc(100% - var(--n)), calc(100% - var(--n)) 100%, var(--n) 100%, var(--n) calc(100% - var(--n)), 0 calc(100% - var(--n)));
  font-size: 14px;
  line-height: 1.3;
}
${R} .pk-tcx-row strong { font-weight: 700; font-variant-numeric: tabular-nums; }
${R} .pk-tcx-note { margin: 0; padding: 0 calc(var(--u) * 5) 2px; color: var(--head); font-size: 13px; line-height: 1.4; text-align: right; }
${R} .pk-tcx-val { display: inline-flex; align-items: center; gap: 8px; margin-left: auto; }
${R} .pk-fr-medal { color: inherit; }
${R} .pk-fr-medal.is-none i { border-color: currentColor; background: none; }

/* Signature strip with the white pad */
${R} .pk-tcx-sign { margin: 0 calc(var(--u) * -2) 0; padding: calc(var(--u) * 5) calc(var(--u) * 8) 0; background: linear-gradient(var(--k) var(--u), var(--c) var(--u) calc(var(--u) * 3), var(--k) calc(var(--u) * 3)); }
${R} .pk-tcx-sign .pk-tcx-head { color: #101010; }
${R} .pk-tcx-pad { padding: calc(var(--u) * 3) calc(var(--u) * 6); background: #fff; color: #283038; font-size: 13px; }
${R} .pk-tcx-none { padding: 14px 0; text-align: center; word-break: keep-all; }
${R} .pk-tcx-hof { padding: 6px 0; }
${R} .pk-tcx-hof + .pk-tcx-hof { border-top: var(--u) solid #eeeef6; }
${R} .pk-tcx-hof-head { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 0 8px; padding-bottom: 4px; border-bottom: var(--u) solid #eeeef6; }
${R} .pk-tcx-hof-party { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px 8px; padding-top: 4px; }
${R} .pk-tcx-hof-party > div { display: flex; align-items: center; gap: 4px; min-width: 0; font-size: 12px; line-height: 1.3; }
${R} .pk-tcx-hof-party img { flex: none; }
${R} .pk-tcx-hof-party span { min-width: 0; overflow-wrap: anywhere; word-break: keep-all; }

/* By the window it is in: the pane beside a study card is narrow in a wide browser */
@container pk-modal (max-width: 529px) {
  ${R} .pk-tcx { --u: 1px; font-size: 11px; }
  ${R} .pk-tcx-line { letter-spacing: -0.2px; }
  ${R} .pk-tcx-line.is-long span { display: none; }
  ${R} .pk-tcx-row { padding-inline: 7px; font-size: 13px; }
  ${R} .pk-tcx-hof-party { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
`;
