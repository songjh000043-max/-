// Styles: region hub (see pt_hub.mjs). One DS pixel is 2px here.
import { assetUrl } from './assets.mjs';

const art = (rel) => `url("${assetUrl(rel)}")`;
const R = '.game-host[data-game="pokemon"] [data-pk-modal="region-hub"]';

export const PT_HUB_CSS = String.raw`
${R} .pk-modal-body {
  display: block;
  padding: 12px;
  background: repeating-linear-gradient(#20294a 0 2px, #29315a 2px 4px);
  color: #283038;
  color-scheme: light;
  scrollbar-width: thin;
  scrollbar-color: #acbdc5 #20294a;
}
${R} :is(.pk-modal-body, .pk-modal-foot) :focus-visible { outline: 2px solid #f8d830; outline-offset: 1px; }
${R} .pk-region-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; }

/* Windows: the picked one has the mint field frame, the others the steel system frame */
${R} :is(.pk-region-card, .pk-hubx-note) {
  min-width: 0;
  border: 16px solid transparent;
  border-image: ${art('ui/hub/standard_system.png')} 8 fill / 16px stretch;
  image-rendering: pixelated;
}
${R} .pk-region-card { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 2px 10px; align-items: center; padding: 2px 6px; }
${R} .pk-region-card.is-active { position: relative; grid-column: 1 / -1; gap: 6px 10px; padding: 4px 6px; border-image-source: ${art('ui/hub/standard_field.png')}; }
/* Grey window: slice 7 leaves the white middle out, so the colour below shows */
${R} .pk-region-card.is-locked { border-width: 14px; border-image: ${art('ui/hub/standard_system.png')} 7 / 14px stretch; background: #d6d6d6 padding-box; }
${R} .pk-hubx-title { display: flex; align-items: baseline; flex-wrap: wrap; gap: 2px 8px; min-width: 0; }
${R} .pk-hubx-title strong { font-size: 15px; font-weight: 700; }
${R} .pk-hubx-title span { font-size: 12px; font-weight: 600; }
${R} .pk-hubx-title svg { flex: none; align-self: center; }
${R} .pk-hubx-sub { grid-column: 1; font-size: 12px; line-height: 1.35; word-break: keep-all; }
${R} .is-active .pk-hubx-title { grid-column: 1 / -1; justify-content: space-between; }
${R} .is-active .pk-hubx-title strong { font-size: 20px; line-height: 1.2; }
${R} .is-active .pk-hubx-sub { grid-column: 1 / -1; font-size: 13px; }
${R} .pk-region-stats { grid-column: 1 / -1; display: grid; gap: 0; font-size: 14px; }
${R} .pk-hubx-stat { display: flex; justify-content: space-between; gap: 12px; padding: 3px 0; color: #283038; }
${R} .pk-hubx-stat strong { color: #1858b0; font-weight: 700; font-variant-numeric: tabular-nums; text-align: right; overflow-wrap: anywhere; }

/* Keys: hard bevel in the frame's own colours */
${R} :is(.pk-hubx-go, .pk-reset-zone .pk-btn) {
  min-height: 40px;
  padding: 4px 14px;
  border: 2px solid #314a62;
  border-radius: 0;
  background: #a4e6de;
  box-shadow: inset 2px 2px 0 #fff, inset -2px -2px 0 #629c9c;
  color: #182c38;
  font-size: 14px;
  font-weight: 700;
  opacity: 1;
}
${R} .is-active .pk-hubx-go { grid-column: 1 / -1; min-height: 44px; font-size: 16px; }
/* The whole window presses the key, as on the touch screen */
${R} .is-active .pk-hubx-go::after { content: ""; position: absolute; inset: -12px; }
${R} .is-locked .pk-hubx-go { grid-area: 1 / 2 / span 2; padding: 4px 8px; border: 0; background: none; box-shadow: none; color: #4a4a4a; font-size: 12px; }
@media (hover: hover) {
  ${R} :is(.pk-hubx-go, .pk-reset-zone .pk-btn):hover:not(:disabled) { background: #cdf6ee; color: #182c38; }
}
${R} .pk-hubx-note { margin-top: 4px; padding: 2px 6px; font-size: 13px; line-height: 1.45; word-break: keep-all; }

/* Dark steel foot */
${R} .pk-modal-foot { padding: 10px 14px; border-top: 2px solid #acbdc5; background: #314a62; color: #fff; }
${R} .pk-reset-zone { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 8px 12px; flex-wrap: wrap; }
${R} .pk-reset-text { flex: 1 1 220px; min-width: 0; color: #fff; font-size: 12px; line-height: 1.45; word-break: keep-all; }
${R} .pk-reset-warn { color: #ffe68b; font-weight: 700; }
${R} .pk-reset-actions { display: flex; gap: 6px; flex: none; }
${R} .pk-reset-zone .pk-btn { background: #d6dee6; box-shadow: inset 2px 2px 0 #fff, inset -2px -2px 0 #94a4b4; border-color: #182c38; font-size: 13px; }
${R} .pk-reset-zone .pk-btn:disabled { background: #acbdc5; box-shadow: none; color: #283038; }
${R} .pk-reset-zone .pk-btn.pk-btn-danger { background: #b04050; box-shadow: inset 2px 2px 0 #e7a5a5, inset -2px -2px 0 #702030; color: #fff; }
@media (hover: hover) {
  ${R} .pk-reset-zone .pk-btn.pk-btn-danger:hover:not(:disabled) { background: #983040; color: #fff; }
}
@media (max-width: 559px) {
  ${R} .pk-modal-body { padding: 6px; }
  ${R} .pk-region-grid { grid-template-columns: minmax(0, 1fr); }
}
`;
