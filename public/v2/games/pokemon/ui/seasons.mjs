/**
 * The season of a region that has seasons (`seasons` in `features`): one of the four, or the calendar's own. Free, without a question, and kept at once.
 * What is chosen lies in the region's own corner of the save as `seasonOverride` (null = the calendar); the corner has the region's id for its name.
 * The row stands on the Town Map, which gives it a place and nothing more (`strip()`): between the line above and the map on a phone, at the right end of
 * that line from 441px on, over the column beside the map where there is one.
 */
import { getSeason, SEASON_KO, SEASONS, seasonKo } from '../engine/clock.mjs';
import { regionOf } from '../engine/region.mjs';
import { seasonFinds } from '../engine/wild.mjs';
import { createNotice, el, isOpen } from './menu_kit.mjs';
import { ptButton } from './pt_kit.mjs';

const CALENDAR = 'calendar';
const CHOICES = [...SEASONS.map((id) => [id, SEASON_KO[id]]), [CALENDAR, '달력대로']];
const STEP = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };

function ensureStyle() {
  if (document.getElementById('pk-season-style')) return;
  const R = '.game-host[data-game="pokemon"]';
  document.head.append(el('style', { id: 'pk-season-style', text: `
${R} .pk-season-row { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)) minmax(0, 1.5fr); gap: 4px; min-width: 0; }
${R} .pk-season-row > .pk-pt-btn { min-width: 0; min-height: 40px; padding: 0 2px; font-size: 13px; font-weight: 500; white-space: nowrap; transition: none; }
${R} .pk-season-row > [aria-checked="true"] { border-width: 3px; border-color: #181820; font-weight: 800; }
${R} .pk-season-dot { position: absolute; left: 50%; top: 50%; z-index: 1; width: 8px; height: 8px; margin: -11px 0 0 4px; border-radius: 50%; background: #c03868; box-shadow: 0 0 0 1.5px #fff; pointer-events: none; }
${R} .pk-season-here { margin: 0; color: #a02850; font-size: 13px; font-weight: 700; }
@container pk-modal (min-width: 365px) { ${R} .pk-season-row > .pk-pt-btn { font-size: 14px; } }
@container pk-modal (min-width: 423px) {
  ${R} .pk-tmap.has-season { grid-template-columns: minmax(0, 1fr) auto; column-gap: 8px; }
  ${R} .pk-tmap.has-season > * { grid-column: 1 / -1; }
  ${R} .pk-tmap.has-season > .pk-tmap-banner { grid-area: 1 / 1; }
  ${R} .pk-tmap.has-season > .pk-season-row { grid-area: 1 / 2; align-self: center; grid-template-columns: repeat(4, 48px) 72px; }
  ${R} .pk-season-row > .pk-pt-btn { min-height: 36px; }
}
@container pk-modal (min-width: 423px) and (max-width: 619px) {
  ${R} .pk-tmap.has-season > .pk-tmap-banner { padding: 0 6px; font-size: 12px; line-height: 1.25; }
  ${R} .pk-tmap.has-season .pk-tmap-banner-ico { display: none; }
}
@media (min-height: 730px) {
  @container pk-modal (min-width: 920px) {
    ${R} .pk-tmap.has-season { grid-template-columns: 652px minmax(0, 1fr); grid-template-rows: auto auto minmax(0, 1fr); column-gap: 10px; }
    ${R} .pk-tmap.has-season > .pk-tmap-banner { grid-area: 1 / 1 / auto / -1; }
    ${R} .pk-tmap.has-season > .pk-season-row { grid-area: 2 / 2; align-self: start; grid-template-columns: repeat(4, minmax(0, 1fr)) minmax(0, 1.5fr); }
    ${R} .pk-tmap.has-season > .pk-tmap-frame { grid-area: 2 / 1 / span 2 / auto; align-self: start; }
    ${R} .pk-tmap.has-season > .pk-tmap-side { grid-area: 3 / 2; max-height: 462px; }
  }
}
` }));
}

export function createSeasonsFeature(ctx) {
  const { db } = ctx;
  const corner = () => ctx.rs()?.[regionOf(db).id] || null;
  const chosen = () => (SEASONS.includes(corner()?.seasonOverride) ? corner().seasonOverride : null);
  const finds = () => seasonFinds(db, ctx.rs());

  /** What is told after a press: the season, and what it opened. */
  function toldKo() {
    const now = chosen() ? `지금은 ${SEASON_KO[chosen()]}이에요.` : `달력을 따라요. 지금은 ${seasonKo(getSeason())}이에요.`;
    const places = [...finds().values()];
    if (places.some((p) => p.way)) return `${now} ${places.some((p) => p.snow) ? '눈길로 갈 수 있는 곳이 생겼어요.' : '새로 갈 수 있는 곳이 생겼어요.'}`;
    return places.length ? `${now} 지도에 점이 있는 곳을 살펴봐요.` : now;
  }

  /** Keeps the choice. False when nothing changed: it stood already, or the region has no corner for it. */
  async function choose(id) {
    const mine = corner();
    const value = SEASONS.includes(id) ? id : null;
    if (!mine || chosen() === value) return false;
    mine.seasonOverride = value;
    await ctx.persist(); // kept before it is told
    ctx.renderCurrentView?.({ instant: true }); // coats and the picture of the place behind the window
    return true;
  }

  /** For the Town Map: `{ node, finds(), onTurn }`. `finds()` = what only this season has, by place of the map; `onTurn` is called after a change. */
  function strip() {
    const rs = ctx.rs();
    if (!corner() || (rs.activeBattle && !rs.activeBattle.outcome)) return null;
    ensureStyle();
    const buttons = CHOICES.map(([id, label]) => ptButton(label, { role: 'radio', dataset: { pkSeason: id }, onClick: () => pick(id) }));
    const node = el('div', { className: 'pk-season-row', role: 'radiogroup', 'aria-label': '계절' }, buttons);
    const own = { node, finds, onTurn: null };
    let notice = null;

    function paint() {
      const on = chosen() || CALENDAR;
      for (const button of buttons) {
        const mine = button.dataset.pkSeason === on;
        button.classList.toggle('is-main', mine);
        button.setAttribute('aria-checked', String(mine));
        button.tabIndex = mine ? 0 : -1;
      }
    }
    async function pick(id) {
      if (ctx.isBusy() || !(await choose(id)) || !isOpen(node)) return;
      paint();
      own.onTurn?.();
      notice ??= createNotice(node.closest('.pk-modal'));
      notice(toldKo());
    }
    node.addEventListener('keydown', (ev) => {
      const step = STEP[ev.key];
      const at = buttons.indexOf(document.activeElement);
      if (!step || at < 0) return;
      ev.preventDefault();
      ev.stopPropagation();
      const next = buttons[(at + step + buttons.length) % buttons.length];
      next.focus({ preventScroll: true });
      pick(next.dataset.pkSeason);
    });
    paint();
    return own;
  }

  return { kind: 'seasons', strip };
}
