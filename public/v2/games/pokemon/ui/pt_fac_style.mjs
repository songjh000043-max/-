// Styles: shop and facility windows (see pt_fac.mjs). Injected with the other menu styles by `ensureMenuStyles()`.
// The floor, windows, buttons and tabs are those of the bag and the party screen; nothing here has its own look.

const G = '.game-host[data-game="pokemon"]';
const X = `${G} .pk-fx`;
/** Boxes with a white face: text on them is dark, text on the slate around them is white. */
const PAPER = ':is(.pk-pt-win, .pk-pt-talk, .pk-pt-msg, .pk-fx-paper, .pk-card, .pk-card-sub, .pk-note, .pk-item-list, .pk-shopx-list)';
/** The double border of window.png drawn with lines, for boxes of any size. */
const FRAME = 'border: 2px solid #314a62; border-radius: 0; background: #fff; box-shadow: inset 0 0 0 2px #4a627b, inset 0 0 0 4px #acbdc5;';
/** The same three lines as a picture, for the real border of a box that scrolls: an inset shadow lies under the text that passes. */
const FRAME_ART = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='18' height='18' shape-rendering='crispEdges'%3E%3Cpath fill='%23314a62' d='M0 0h18v18H0z'/%3E%3Cpath fill='%234a627b' d='M2 2h14v14H2z'/%3E%3Cpath fill='%23acbdc5' d='M4 4h10v10H4z'/%3E%3C/svg%3E")`;

export const PT_FAC_CSS = `
/* ------------------------------ Window ------------------------------- */
${G} .pk-modal.pk-fx { background: #414152; }
/* Boxes are white with dark text; a line that lies on the slate itself takes .pk-fx-note / .pk-fx-title (white). */
${X} > :is(.pk-modal-body, .pk-modal-foot) {
  --surface: #fff; --sub: #e4ecf0; --ink: #283038; --muted: #506070; --line: #acbdc5; --good: #186838; --bad: #b03040; --pk-brand: #286c84;
  background: #414152;
  color: #283038;
}
${X} > .pk-modal-body { gap: 8px; padding: 8px; scrollbar-width: thin; scrollbar-color: #7b8394 #414152; }
${X} > .pk-modal-foot { padding: 0 8px 8px; border: 0; }
${X} .pk-modal-title { flex: 0 0 auto; max-width: 100%; }
${X} .pk-modal-sub { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
${X} > .pk-modal-body > :is(p, span, strong, h3, small):not([class]) { color: #fff; }
${X} :is(.pk-fx-paper, .pk-card, .pk-card-sub, .pk-note) { ${FRAME} padding: 10px 12px; }
${X} .pk-note { font-size: 13px; }
${X} :focus-visible { outline: 3px solid #f05800; outline-offset: -3px; }
${X} .pk-fac-content { display: flex; flex-direction: column; gap: 8px; margin: 0; min-width: 0; }
${X} > .pk-notice { border: 2px solid #314a62; border-radius: 0; background: #fff; box-shadow: inset 0 0 0 2px #acbdc5; color: #283038; }
${X} > .pk-notice.is-bad { background: #a83040; box-shadow: inset 0 0 0 2px #e898a0; color: #fff; }

/* Loose lines on the slate */
${X} .pk-fx-note { margin: 0; padding: 0 4px; color: #fff; font-size: 13px; font-weight: 600; line-height: 1.45; text-shadow: 1px 1px 0 #292929; word-break: keep-all; overflow-wrap: anywhere; }
${X} :is(.pk-fx-title, .pk-ctrl-section-title) { margin: 2px 0 0; padding: 0 4px; color: #fff; font-size: 14px; font-weight: 700; line-height: 1.3; text-shadow: 1px 1px 0 #292929; }
${X} .pk-empty { padding: 18px 12px; border: 0; border-radius: 0; background: none; color: #dfe6ec; font-size: 14px; font-weight: 600; }
${X} ${PAPER} .pk-empty { color: #506070; }

/* The person behind the counter: sprite, talk window, what the player has */
${X} .pk-fx-top { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: end; gap: 6px; min-width: 0; }
${X} .pk-fx-npc { position: relative; flex: none; width: 64px; height: 80px; }
${X} .pk-fx-npc > img { position: absolute; left: 50%; bottom: 0; width: 80px; height: 80px; max-width: none; margin-left: -40px; object-fit: contain; object-position: 50% 100%; image-rendering: pixelated; }
${X} .pk-fx-top > .pk-ptp-say { min-height: 64px; font-size: 16px; }
${X} .pk-fx-wallet { display: grid; align-content: end; gap: 4px; min-width: 0; }
${X} .pk-fx-coin { --px: 1; display: flex; align-items: center; justify-content: flex-end; min-width: 96px; min-height: 30px; padding: 0 6px; font-size: 14px; font-weight: 700; line-height: 1.2; text-shadow: none; white-space: nowrap; font-variant-numeric: tabular-nums; }
${X} .pk-fx-coin:empty { display: none; }

/* What was handed over: pictures and the line beside them */
${X} .pk-fx-got { --px: 1; display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 6px 10px; box-sizing: border-box; min-height: 64px; padding: 4px 14px; text-align: center; word-break: keep-all; }
${X} .pk-fx-got > :not(strong) { flex: none; image-rendering: pixelated; }
${X} .pk-fx-got > strong { min-width: 0; font-size: 15px; line-height: 1.35; }

/* Whom to talk to */
${X} .pk-fx-whos { ${FRAME} display: block; min-width: 0; padding: 4px; }
${X} .pk-fx-who {
  position: relative; display: grid; grid-template-columns: 40px minmax(0, 1fr) auto; align-items: center; gap: 10px; width: 100%; min-height: 56px; margin: 0; padding: 6px 12px 6px 10px;
  border: 0; border-bottom: 2px solid #dee6ea; border-radius: 0; background: none; box-shadow: none; color: #283038; font: inherit; text-align: left; cursor: pointer; touch-action: manipulation;
}
${X} .pk-fx-who:last-child { border-bottom: 0; }
${X} .pk-fx-who > span { display: grid; gap: 1px; min-width: 0; }
${X} .pk-fx-who strong { font-size: 16px; line-height: 1.25; word-break: keep-all; overflow-wrap: anywhere; }
${X} .pk-fx-who small { color: #506070; font-size: 13px; font-weight: 600; line-height: 1.3; word-break: keep-all; overflow-wrap: anywhere; }
${X} .pk-fx-who em { padding: 3px 7px; border: 2px solid #5a5a6b; background: #e4ecf0; color: #283038; font-size: 12px; font-style: normal; font-weight: 700; line-height: 1.2; white-space: nowrap; }
${X} .pk-fx-who em.is-new { border-color: #902010; background: #d83020; color: #fff; }
${X} .pk-fx-who:focus-visible { outline: 0; box-shadow: inset 0 0 0 3px #f05800; }
@media (hover: hover) { ${X} .pk-fx-who:hover { background: #e4f4f8; } }

/* --------------------------- Square tabs ----------------------------- */
${G} :is(.pk-pt-tabs, .pk-fx .pk-tabs, .pk-fx .pk-fx-chips) { display: flex; flex-wrap: wrap; align-self: flex-start; gap: 0; max-width: 100%; margin: 0; padding: 0; overflow: visible; border: 2px solid #c56a41; background: #f6ac52; }
${G} :is(.pk-pt-tab, .pk-fx .pk-tab, .pk-fx .pk-fac-chip) {
  display: flex; align-items: center; justify-content: center; gap: 4px; flex: 1 0 auto;
  min-width: 56px; min-height: 40px; margin: 0; padding: 0 12px;
  border: 0; border-radius: 0; background: #5c6480; box-shadow: inset 0 0 0 1px #ffcd62;
  color: #fff; font: inherit; font-size: 14px; font-weight: 700; line-height: 1.2; text-shadow: 1px 1px 0 #303850; white-space: nowrap; cursor: pointer; touch-action: manipulation;
}
${G} :is(.pk-pt-tab, .pk-fx .pk-tab, .pk-fx .pk-fac-chip):is(.is-active, [aria-selected="true"], [aria-pressed="true"]) { background: #fff; box-shadow: inset 0 0 0 3px #e83820; color: #282840; text-shadow: none; }
${G} :is(.pk-pt-tab, .pk-fx .pk-tab, .pk-fx .pk-fac-chip):focus-visible { outline: 2px solid #fff; outline-offset: -3px; }
${G} :is(.pk-pt-tab, .pk-fx .pk-tab, .pk-fx .pk-fac-chip):disabled { opacity: 1; background: #4a5068; color: #c8d0dc; text-shadow: none; cursor: default; }
@media (hover: hover) {
  ${G} :is(.pk-pt-tab, .pk-fx .pk-tab, .pk-fx .pk-fac-chip):hover:not(:disabled, .is-active, [aria-selected="true"], [aria-pressed="true"]) { background: #6b738c; color: #fff; }
}

/* ------------------- Site parts in the window's look ------------------ */
${X} .pk-modal-body .pk-btn {
  --f: #d6e6ef; --h: #fff; --d: #94adbd;
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  min-height: 40px; min-width: 0; margin: 0; padding: 4px 12px;
  border: 2px solid #5a5a6b; border-radius: 2px; background: var(--f); box-shadow: inset 2px 2px 0 var(--h), inset -2px -2px 0 var(--d);
  color: #283038; font: inherit; font-size: 14px; font-weight: 700; line-height: 1.2; text-align: center; text-shadow: none; word-break: keep-all; cursor: pointer; opacity: 1; filter: none; touch-action: manipulation;
}
${X} .pk-modal-body .pk-btn:is(.pk-btn-primary, [aria-pressed="true"]) { --f: #286c84; --h: #7bb5c6; --d: #184858; color: #fff; text-shadow: 1px 1px 0 #184858; }
${X} .pk-modal-body .pk-btn.pk-btn-danger { --f: #b04050; --h: #e7a5a5; --d: #702030; color: #fff; text-shadow: 1px 1px 0 #581820; }
@media (hover: hover) { ${X} .pk-modal-body .pk-btn:hover:not(:disabled) { background: var(--f); filter: brightness(1.07); } }
${X} .pk-modal-body .pk-btn:active:not(:disabled) { box-shadow: inset 2px 2px 0 var(--d), inset -2px -2px 0 var(--h); transform: none; }
${X} .pk-modal-body .pk-btn:disabled { --f: #a8b4bc; --h: #bcc6cc; --d: #8c989f; border-color: #586870; color: #303c44; text-shadow: none; cursor: default; opacity: 1; }
${X} .pk-pill { padding: 2px 6px; border: 1px solid #5a5a6b; border-radius: 2px; background: #e4ecf0; color: #283038; font-size: 12px; font-weight: 700; }
${X} .pk-input { min-height: 40px; padding: 4px 8px; border: 2px solid #5a5a6b; border-radius: 0; background: #fff; box-shadow: none; color: #283038; font-size: 14px; }
${X} .pk-input::placeholder { color: #585868; opacity: 1; }
${X} .pk-dev-check { min-height: 40px; font-size: 13px; }
${X} .pk-dev-check input { width: 18px; height: 18px; accent-color: #28707c; }
${X} .pk-item-list { ${FRAME} display: block; padding: 4px; }
${X} .pk-item-row { min-height: 48px; padding: 4px 8px; border: 0; border-bottom: 2px solid #dee6ea; border-radius: 0; background: none; }
${X} .pk-item-row:last-child { border-bottom: 0; }
${X} .pk-hp-track + .pk-xs { font-size: 12px; }
${X} :is(.pk-hp-track, .pk-bar-track) { height: 12px; padding: 2px 4px; border: 0; border-radius: 0; background: #000; }
${X} :is(.pk-hp-fill, .pk-bar-fill) { --a: #62ff62; --b: #18c520; height: 8px; border-radius: 0; }
${X} .pk-hp-fill.is-mid { --a: #ffde00; --b: #eeac00; }
${X} .pk-hp-fill.is-low { --a: #ff9c9c; --b: #ff4a39; }
${X} :is(.pk-hp-fill:is(.is-high, .is-mid, .is-low), .pk-bar-fill) { background: linear-gradient(var(--b) 25%, var(--a) 25% 75%, var(--b) 75%); }

/* Amount: − [n] ＋ ＋10 최대 */
${X} .pk-qty-group { border: 2px solid #5a5a6b; border-radius: 0; background: #fff; }
${X} .pk-qty-input { border-right: 2px solid #acbdc5; background: #fff; color: #283038; }
${X} .pk-qty-input:focus { outline: 3px solid #f05800; outline-offset: -3px; }
${X} .pk-qty-btn { border-right: 2px solid #acbdc5; border-radius: 0; background: #e4ecf0; color: #283038; font-size: 14px; font-weight: 700; }
${X} .pk-qty-btn:last-child { border-right: 0; }
${X} .pk-qty-btn:disabled { opacity: 1; color: #5f6b73; }
@media (hover: hover) { ${X} .pk-qty-btn:hover:not(:disabled) { background: #fff; } }

/* ------------------------------- Shop -------------------------------- */
${X} .pk-shopx { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; min-width: 0; }
/* The list gives way in a low window, so \`산다\` under it is in sight without scrolling. The rest is what stands around the list: 48px less below 700px (\`aboutMax()\`). */
${X} { --shop-list: min(42dvh, 296px, max(132px, calc(88dvh - 402px))); }
@media (max-height: 699px) { ${X} { --shop-list: min(42dvh, 296px, max(132px, calc(88dvh - 354px))); } }
/* A floor with counters or a note of its own above the list: the list gives that room too. */
@media (max-height: 699px) {
  ${X} .pk-fac-content .pk-fx-note + .pk-shopx { --shop-less: 10px; }
  ${X} .pk-fac-floor > .pk-pt-tabs ~ * { --shop-less: 25px; }
  ${X} .pk-fac-floor > .pk-pt-tabs + .pk-fx-note + .pk-shopx { --shop-less: 44px; }
}
@media (max-width: 520px) and (max-height: 800px) { ${G} .pk-modal.pk-fx { max-height: calc(100dvh - 16px); } }
${X} .pk-shopx-list { border: 6px solid #4a627b; border-image: ${FRAME_ART} 6 / 6px stretch; border-radius: 0; background: #fff; display: block; min-width: 0; max-height: calc(var(--shop-list) - var(--shop-less, 0px)); padding: 0; overflow-x: hidden; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: #737b94 #deeeee; }
${X} .pk-shopx-row {
  position: relative; display: flex; align-items: center; gap: 8px; width: 100%; min-height: 40px; margin: 0; padding: 2px 10px;
  border: 0; border-radius: 0; background: none; box-shadow: none; color: #283038; font: inherit; text-align: left; cursor: pointer; touch-action: manipulation;
}
${X} .pk-shopx-row.is-peek::before { content: ""; position: absolute; inset: 0; border: 3px solid #f05800; pointer-events: none; }
${X} .pk-shopx-row:focus-visible { outline: 0; box-shadow: inset 0 0 0 3px #f8d830; }
@media (hover: hover) { ${X} .pk-shopx-row:not(.is-peek):hover { background: #e4f4f8; } }
${X} .pk-shopx-ico { flex: none; display: grid; place-items: center; width: 30px; height: 30px; }
${X} .pk-shopx-name { flex: 1 1 auto; min-width: 0; font-size: 15px; font-weight: 700; line-height: 1.2; word-break: keep-all; overflow-wrap: anywhere; }
${X} .pk-shopx-price { flex: none; min-width: 64px; font-size: 14px; font-weight: 700; text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
${X} .pk-shopx-count { flex: none; min-width: 40px; color: #506070; font-size: 14px; font-weight: 700; text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
${X} .pk-shopx-sec { margin: 0; padding: 8px 10px 4px; border-top: 2px solid #dee6ea; color: #506070; font-size: 13px; font-weight: 700; line-height: 1.3; }
${X} .pk-shopx-sec:first-child { border-top: 0; }
${X} .pk-shopx-detail { --px: 1; display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 8px 12px; min-width: 0; min-height: 104px; padding: 2px 4px; }
${X} .pk-shopx-detail:empty { display: none; }
${X} .pk-shopx-pad { display: grid; place-items: center; width: 60px; height: 60px; }
${X} .pk-shopx-pad .pk-bagx-ico { transform: scale(2); }
${X} .pk-shopx-about { display: grid; align-content: center; gap: 3px; min-width: 0; min-height: var(--about, 0); }
${X} .pk-shopx-ruler { position: absolute; visibility: hidden; }
${X} .pk-shopx-ruler > .pk-shopx-about { min-height: 0; }
${X} .pk-shopx-head { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; font-size: 16px; line-height: 1.3; }
${X} .pk-shopx-types { display: inline-flex; flex: none; gap: 4px; }
${X} .pk-shopx-meta { color: #506070; font-size: 13px; font-weight: 600; line-height: 1.35; font-variant-numeric: tabular-nums; }
${X} .pk-shopx-text { font-size: 14px; font-weight: 600; line-height: 1.4; word-break: keep-all; overflow-wrap: anywhere; }
${X} .pk-shopx-tip { color: #506070; font-size: 13px; font-weight: 600; line-height: 1.35; word-break: keep-all; overflow-wrap: anywhere; }
${X} .pk-shopx-pay { display: grid; justify-items: end; gap: 6px; min-width: 0; }
${X} .pk-shopx-go { display: flex; align-items: center; justify-content: flex-end; gap: 8px; min-width: 0; }
${X} .pk-shopx-sum { font-size: 15px; font-weight: 700; white-space: nowrap; font-variant-numeric: tabular-nums; }
${X} .pk-shopx-sum.is-short { color: #b03040; }
${X} .pk-shopx-go > .pk-pt-btn { min-width: 72px; }

/* The search of a department store takes no row of its own: it stands right of the floor tabs, on a phone left of the money (the box is pulled up
   beside it). It stays in sight, and the list and the window below keep their size however much is found. */
${X} .pk-fac-content:has(> .pk-fx-find) { flex-flow: row wrap; align-items: center; }
${X} .pk-fac-content > .pk-fx-find.pk-fx-find ~ * { flex: 0 0 100%; }
${X} .pk-fac-content > .pk-fac-floors { flex: none; }
${X} .pk-fx-find { position: sticky; top: -8px; z-index: 2; flex: 1 1 180px; min-width: 0; margin: -4px 0; padding: 4px 0; background: #414152; }
${X} .pk-fx-find > .pk-input { width: 100%; }
${X} .pk-shopx-floor { flex: none; box-sizing: border-box; min-width: 34px; padding: 2px 4px; text-align: center; border: 1px solid #5a5a6b; background: #e4ecf0; color: #283038; font-size: 12px; font-weight: 700; line-height: 1.2; white-space: nowrap; }
${X} .pk-fx-found > .pk-shopx-list { height: var(--shop-list); }
${X} .pk-fx-found > .pk-shopx-detail:empty { display: grid; visibility: hidden; }

/* Search and filters above a list of TMs */
${X} .pk-tm-pocket { gap: 8px; }
${X} .pk-tm-tools { ${FRAME} gap: 4px; padding: 8px; }
${X} .pk-tm-list { display: block; max-height: var(--tm-list, min(24dvh, 168px)); overflow-x: hidden; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: #737b94 #deeeee; }

/* The counter of a store: search and filters in one line, on a phone in two, and a list that leaves \`산다\` in sight. What it says of the price stands in every row. */
${X} .pk-shopx .pk-tm-tools .pk-dev-check, ${X} .pk-shopx :is(.pk-tm-list, .pk-tm-tools) { margin: 0; }
@container pk-modal (min-width: 600px) {
  ${X} .pk-shopx .pk-tm-tools { display: flex; align-items: center; gap: 8px; padding-block: 4px; }
  ${X} .pk-shopx .pk-tm-tools > .pk-dev-filter { flex: 1 1 auto; }
  ${X} .pk-shopx .pk-tm-tools > .pk-row-between { flex: none; flex-wrap: nowrap; }
  ${X} .pk-shopx .pk-tm-list { --tm-list: min(24dvh, 168px, max(88px, calc(88dvh - 436px))); }
  @media (max-height: 699px) { ${X} .pk-fx-note:has(+ .pk-shopx > .pk-tm-pocket) { display: none; } }
}
@container pk-modal (max-width: 520px) {
  ${X} .pk-shopx .pk-tm-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 0 4px; padding: 6px 6px 2px; }
  ${X} .pk-shopx .pk-tm-tools > :is(.pk-dev-filter, .pk-row-between) { display: contents; }
  ${X} .pk-shopx .pk-tm-tools .pk-input { flex: 0 0 88px; min-width: 0; padding: 4px; font-size: 13px; }
  ${X} .pk-shopx .pk-tm-tools .pk-input:first-child { flex: 1 1 calc(100% - 192px); }
  ${X} .pk-shopx .pk-tm-tools .pk-dev-check { flex: 1 1 auto; }
  ${X} .pk-shopx .pk-tm-list { --tm-list: min(24dvh, 168px, max(92px, calc(88dvh - 575px))); }
  @media (max-height: 800px) { ${X} .pk-shopx .pk-tm-list { --tm-list: min(24dvh, 168px, max(92px, calc(100dvh - 645px))); } }
  @media (max-height: 879px) { ${X} .pk-fx-note:has(+ .pk-shopx > .pk-tm-pocket) { display: none; } }
  @media (max-height: 699px) {
    ${X} .pk-shopx-tm { gap: 4px; }
    ${X} .pk-shopx-tm > .pk-tm-pocket { gap: 4px; }
    ${X} .pk-shopx-tm .pk-tm-tools { padding: 2px 6px 0; }
    ${X} .pk-shopx-tm .pk-tm-list { --tm-list: min(24dvh, 168px, max(86px, calc(100dvh - 590px))); }
    ${X} .pk-shopx-tm .pk-shopx-detail { min-height: 0; gap: 4px 8px; padding: 2px 4px; }
    ${X} .pk-shopx-tm .pk-shopx-pad { width: 34px; height: 34px; }
    ${X} .pk-shopx-tm .pk-shopx-about { gap: 1px; min-height: 0; }
    ${X} .pk-shopx-tm :is(.pk-shopx-meta, .pk-shopx-text, .pk-shopx-tip) { font-size: 12px; line-height: 1.25; }
    ${X} .pk-shopx-tm :is(.pk-shopx-text, .pk-shopx-tip) { display: -webkit-box; -webkit-line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden; }
  }
}

/* --------------------- Choosing one of the party ---------------------- */
${X} .pk-fx-party { min-width: 0; }
${X} .pk-fx-party .pk-ptx-grid { --u: 2px; }
${X} .pk-fx-party .pk-ptc.pk-target-card { cursor: pointer; touch-action: manipulation; }
${X} .pk-fx-party .pk-ptc.pk-target-card:hover { background: none; }
${X} .pk-fx-party .pk-ptc.pk-target-card:disabled { opacity: 1; background: none; cursor: default; }
${X} .pk-fx-party .pk-ptc.pk-target-card:disabled > :is(.pk-ptc-plate, .pk-ptc-mon) { filter: grayscale(0.85) brightness(0.72); }
${X} .pk-fx-party .pk-ptc.pk-target-card.is-active { box-shadow: none; }
${X} .pk-fx-party .has-hint > :is(.pk-pt-hp-n, .pk-ptc-hp), ${X} .pk-fx-party .is-egg > .pk-ptc-egg { display: none; }
${X} .pk-fx-hint { right: 14px; bottom: 9px; left: 78px; color: #fff; font-size: 14px; font-weight: 700; line-height: 1.2; text-align: right; word-break: keep-all; overflow-wrap: anywhere; }
${X} .is-lead > .pk-fx-hint { left: 96px; } /* its level stands further in */

/* A Pokémon shown on the blue plate of the bag */
${X} .pk-fx-show { display: grid; justify-items: center; gap: 4px; padding: 8px; border: 2px solid #314a62; background: linear-gradient(#a4cdff 50%, #c5e0ff 50%); box-shadow: inset 0 0 0 2px #4a627b, inset 0 0 0 4px #acbdc5; color: #283038; }
${X} .pk-fx-show img { width: 80px; height: 80px; object-fit: contain; image-rendering: pixelated; }

/* The point shop: the points and the way to the cards, three tabs as wide as the window, the wild Pokémon to call */
${X} .pk-fx-purse { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; }
${X} .pk-fx-purse > .pk-fx-coin { justify-content: center; }
${G} .pk-fx .pk-fx-thirds { flex-wrap: nowrap; align-self: stretch; }
${G} .pk-fx .pk-fx-thirds > .pk-pt-tab { flex: 1 1 0; min-width: 0; padding: 0 4px; }
${X} .pk-fx-mons { ${FRAME} display: grid; grid-template-columns: repeat(auto-fit, minmax(min(250px, 100%), 1fr)); gap: 2px; min-width: 0; padding: 6px; }
${X} .pk-fx-mon {
  display: grid; grid-template-columns: 56px minmax(0, 1fr); align-items: center; gap: 0 8px; min-width: 0; min-height: 56px; margin: 0; padding: 0 6px 0 2px;
  border: 0; border-radius: 0; background: none; box-shadow: none; color: #283038; font: inherit; text-align: left; cursor: pointer; touch-action: manipulation;
}
${X} .pk-fx-mon > img { grid-row: 1 / 3; width: 56px; height: 56px; object-fit: contain; }
${X} .pk-fx-mon-name { display: flex; flex-wrap: wrap; align-items: baseline; align-self: end; gap: 0 8px; min-width: 0; }
${X} .pk-fx-mon-name > strong { font-size: 15px; line-height: 1.3; word-break: keep-all; overflow-wrap: break-word; }
${X} .pk-fx-mon-name > small { color: #506070; font-size: 12px; font-weight: 600; line-height: 1.3; white-space: nowrap; }
${X} .pk-fx-mon-gifts { display: flex; flex-wrap: wrap; align-self: start; gap: 0 10px; min-width: 0; color: #a83800; font-size: 13px; font-weight: 700; line-height: 1.35; word-break: keep-all; }
${X} .pk-fx-mon:disabled { opacity: 1; cursor: default; }
${X} .pk-fx-mon:disabled > img { filter: grayscale(1); opacity: 0.6; }
${X} .pk-fx-mon:disabled > .pk-fx-mon-gifts { color: #506070; }
${X} .pk-fx-mon:focus-visible { outline: 0; box-shadow: inset 0 0 0 3px #f05800; }
@media (hover: hover) { ${X} .pk-fx-mon:enabled:hover { background: #e4f4f8; } }
${X} .pk-fx-show > .pk-fx-perks { display: grid; gap: 4px; margin: 0; padding: 0 4px 0 20px; font-size: 14px; font-weight: 600; line-height: 1.4; word-break: keep-all; }
${X} .pk-fx-turn { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 10px; min-width: 0; }
${X} .pk-fx-turn > .pk-fx-note { flex: 1 1 auto; margin: 0; }
@media (max-height: 700px) { ${X} [data-pk-exchange-view="goods"] .pk-fx-note { display: none; } }
${X} .pk-fx-boost { display: grid; gap: 10px; }
${X} .pk-fx-boost > ul { display: grid; gap: 4px; margin: 0; padding: 0 0 0 18px; font-size: 14px; font-weight: 600; line-height: 1.45; word-break: keep-all; }

/* Moves to pick: one line each, as in a command window */
${X} .pk-fx-moves { ${FRAME} display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0; padding: 4px; }
${X} .pk-fx-move {
  position: relative; display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 0 8px; min-width: 0; min-height: 48px; margin: 0; padding: 4px 8px;
  border: 0; border-radius: 0; background: none; box-shadow: none; color: #283038; font: inherit; text-align: left; cursor: pointer; touch-action: manipulation;
}
${X} .pk-fx-move > .pk-pt-type { grid-row: 1 / 3; }
${X} .pk-fx-move > strong { font-size: 15px; line-height: 1.25; word-break: keep-all; }
${X} .pk-fx-move > small { grid-column: 2; color: #506070; font-size: 12px; font-weight: 600; line-height: 1.3; word-break: keep-all; }
${X} .pk-fx-move.is-active::before { content: ""; position: absolute; inset: 0; border: 3px solid #f05800; pointer-events: none; }
${X} .pk-fx-move:disabled { opacity: 1; color: #6b7373; cursor: default; }
@media (hover: hover) { ${X} .pk-fx-move:hover:not(:disabled) { background: #e4f4f8; } }

/* Buttons in a row under the content; one wide button */
${X} .pk-fx-acts { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; min-width: 0; }
${X} .pk-fx-acts > .pk-ptp-end { align-self: center; width: auto; min-width: 112px; padding: 0 10px; }
${X} .pk-fx-wide { width: 100%; }

@container pk-modal (max-width: 520px) {
  ${X} .pk-fx-top { grid-template-columns: auto minmax(0, 1fr); }
  ${X} .pk-fx-top > .pk-ptp-say { --px: 1; min-height: 60px; font-size: 15px; }
  ${X} .pk-fx-npc { width: 56px; }
  ${X} .pk-fx-wallet { grid-column: 1 / -1; display: flex; justify-content: flex-end; }
  ${X} .pk-shopx-detail { grid-template-columns: auto minmax(0, 1fr); }
  ${X} .pk-shopx-pad { align-self: start; width: 44px; height: 44px; }
  ${X} .pk-shopx-about { align-content: start; }
  ${X} .pk-shopx-pay { grid-column: 1 / -1; justify-items: stretch; }
  ${X} .pk-shopx-pay .pk-qty-group { display: flex; }
  ${X} .pk-shopx-pay .pk-qty-input { flex: 1 1 0; }
  ${X} .pk-shopx-go { justify-content: space-between; }
  ${X} .pk-shopx { --shop-list: min(26dvh, 184px, max(92px, calc(100dvh - 560px))); }
  @media (max-height: 699px) { ${X} .pk-shopx { --shop-list: min(26dvh, 184px, max(92px, calc(100dvh - 512px))); } }
  @media (max-height: 799px) { ${X} .pk-fac-floor > .pk-pt-tabs + .pk-fx-note + .pk-shopx { --shop-less: 28px; } }
  @media (max-height: 699px) {
    ${X} .pk-fac-content .pk-fx-note + .pk-shopx { --shop-less: 24px; }
    ${X} .pk-fac-floor > .pk-pt-tabs ~ .pk-shopx, ${X} .pk-fac-floor > .pk-pt-tabs + .pk-fx-note + .pk-shopx { --shop-less: 36px; }
    ${X} .pk-fac-floor > .pk-pt-tabs + .pk-fx-note { display: none; } /* no room for both the note and \`산다\` */
  }
  ${X} .pk-fx-top:has(+ .pk-fac-content > .pk-fx-find) { margin-bottom: -6px; }
  ${X} .pk-fx-top:has(+ .pk-fac-content > .pk-fx-find) > .pk-fx-npc { margin-top: -8px; } /* up to the title bar, never over it */
  ${X} .pk-fx-top:has(+ .pk-fac-content > .pk-fx-find) > .pk-fx-wallet { position: relative; z-index: 3; align-items: center; height: 40px; }
  /* One row of floors, however many there are: as wide as the window. */
  ${X} .pk-fac-floors, ${X} .pk-fac-content > .pk-fac-floors { flex: 0 0 100%; align-self: stretch; }
  ${X} .pk-fac-floors > .pk-pt-tab { flex: 1 1 0; min-width: 0; padding: 0; }
  ${X} .pk-fac-content > .pk-fx-find { order: -1; flex: 0 0 calc(100% - 118px); margin: -48px 0 -4px; }
  ${X} .pk-fac-content > .pk-fx-find::before { content: ""; position: absolute; z-index: -1; inset: 0 -118px 0 0; background: inherit; }
  ${X} .pk-fx-moves { grid-template-columns: minmax(0, 1fr); }
  ${X} .pk-fx-hint { right: 10px; left: 62px; font-size: 13px; }
  ${X} .is-lead > .pk-fx-hint { left: 73px; }
  ${X} .pk-shopx-price { min-width: 56px; }
}
/* A phone has no room beside the title: the message lies on the title bar, never on the words under it. */
@container pk-modal (max-width: 600px) {
  ${X} > .pk-notice { top: 7px; left: 8px; right: 62px; display: flex; align-items: center; justify-content: center; box-sizing: border-box; width: auto; min-height: 50px; max-width: none; margin: 0; padding: 4px 12px; font-size: 13px; line-height: 1.35; text-align: center; word-break: keep-all; }
}
/* The place goes under the title, where it is read to its end; the bar stays as tall as its close button. */
@container pk-modal (max-width: 480px) {
  ${X} .pk-modal-title-wrap { flex-direction: column; align-items: flex-start; gap: 1px; }
  ${X} :is(.pk-modal-title, .pk-modal-sub) { flex: none; max-width: 100%; line-height: 1.3; }
}
@container pk-modal (max-width: 340px) {
  ${X} .pk-fx-hint { right: 7px; bottom: 6px; left: 58px; font-size: 12px; line-height: 1.15; letter-spacing: -0.4px; }
  ${X} .is-lead > .pk-fx-hint { left: 69px; }
  ${X} .pk-fx-party .has-hint > .pk-ptc-lv { font-size: 12px; }
  ${X} :is(.pk-pt-tab, .pk-tab) { padding: 0 8px; font-size: 13px; }
  ${X} .pk-shopx .pk-tm-tools .pk-input { flex-basis: 80px; font-size: 12px; letter-spacing: -0.4px; }
  ${X} .pk-shopx .pk-tm-tools .pk-input:first-child { flex-basis: calc(100% - 176px); }
  /* As wide as the slots of the party screen. */
  ${X} > .pk-modal-body .pk-fx-party { margin-inline: -8px; }
  ${X} .pk-shopx-row { gap: 6px; padding: 2px 6px; }
  ${X} .pk-shopx-count { min-width: 30px; }
}

/* ---------------------------- Facilities ----------------------------- */
/* Daycare: two blue plates, the egg, the old man's word */
${X} .pk-dc-slots { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
${X} .pk-dc-slot { display: grid; justify-items: center; align-content: start; gap: 3px; min-width: 0; padding: 8px; border: 2px solid #314a62; background: linear-gradient(#a4cdff 50%, #c5e0ff 50%); box-shadow: inset 0 0 0 2px #4a627b, inset 0 0 0 4px #acbdc5; color: #283038; text-align: center; }
${X} .pk-dc-slot.is-empty { align-content: center; background: #5a6278; color: #fff; text-shadow: 1px 1px 0 #292929; }
${X} .pk-dc-slot.is-empty > .pk-dc-sprite { display: none; }
${X} .pk-dc-slot > strong { display: inline-flex; align-items: center; gap: 4px; font-size: 15px; line-height: 1.3; }
${X} .pk-dc-slot .pk-pt-gender { text-shadow: none; }
${X} .pk-dc-sprite { display: grid; place-items: center; width: 80px; height: 80px; }
${X} .pk-dc-img { width: 80px; height: 80px; object-fit: contain; image-rendering: pixelated; }
${X} .pk-dc-line { font-size: 13px; font-weight: 600; line-height: 1.3; font-variant-numeric: tabular-nums; }
${X} .pk-dc-slot > .pk-pt-btn { min-width: 96px; margin-top: 4px; }
${X} :is(.pk-dc-egg, .pk-fac-free) { display: flex; align-items: center; gap: 10px; min-width: 0; }
${X} .pk-fac-presents { display: grid; gap: 8px; min-width: 0; }
${X} :is(.pk-dc-egg-text, .pk-fac-free-text) { flex: 1 1 auto; display: grid; gap: 2px; min-width: 0; font-size: 13px; font-weight: 600; line-height: 1.4; word-break: keep-all; }
${X} :is(.pk-dc-egg-text, .pk-fac-free-text) > strong { font-size: 15px; }
${X} :is(.pk-dc-egg-text, .pk-fac-free-text) > span { color: #506070; }
${X} :is(.pk-dc-egg, .pk-fac-free) > .pk-pt-btn { flex: none; min-width: 80px; }
${X} .pk-dc-compat.is-none { color: #506070; }

/* Rows with a button at the end (fossils, appliances) */
${X} .pk-item-row > .pk-pt-btn { flex: none; min-width: 88px; }
${X} .pk-item-info > strong { font-size: 15px; line-height: 1.3; word-break: keep-all; }
${X} .pk-item-info > span { line-height: 1.4; word-break: keep-all; }

/* Pokédex evaluation */
${X} .pk-fac-eval { display: grid; gap: 8px; }
${X} .pk-fac-eval > strong { font-size: 15px; }
${X} .pk-fac-meter { display: grid; grid-template-columns: 104px minmax(0, 1fr) 72px; align-items: center; gap: 8px; font-size: 14px; font-weight: 700; }
${X} .pk-fac-meter > span:last-child { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }

/* Spray: the choice is a command window, the question a talk window */
${X} .pk-spray-list { width: 100%; }
${X} .pk-spray-list > .pk-ptp-cmd { white-space: normal; word-break: keep-all; line-height: 1.2; }
${X} .pk-spray-expire { display: flex; align-items: flex-end; justify-content: space-between; gap: 8px; min-width: 0; }
${X} .pk-spray-left { justify-content: flex-start; gap: 6px; min-height: 42px; white-space: normal; }
${X} .pk-spray-yesno { min-width: 120px; }

@container pk-modal (max-width: 520px) {
  ${X} .pk-fac-meter { grid-template-columns: 96px minmax(0, 1fr) 64px; font-size: 13px; }
  ${X} .pk-item-row { flex-wrap: nowrap; gap: 8px; }
}
@container pk-modal (max-width: 340px) {
  ${X} .pk-item-row { gap: 5px; padding-inline: 5px; }
  ${X} .pk-item-row > .pk-pt-btn { min-width: 68px; padding-inline: 6px; }
  ${X} .pk-item-row > img:not(:first-child) { width: 32px; height: 32px; }
}
`;
