/**
 * The season of a region that has seasons (`seasons` in `features`): one of the four, or the calendar's own. Free, without a question, and kept at once.
 * What is chosen lies in the region's own corner of the save as `seasonOverride` (null = the calendar); the corner has the region's id for its name.
 */
import { getSeason, SEASON_KO, SEASONS, seasonKo } from '../engine/clock.mjs';
import { regionOf } from '../engine/region.mjs';
import { createNotice, el, isOpen } from './menu_kit.mjs';
import { facModal } from './pt_fac.mjs';
import { ptButton } from './pt_kit.mjs';

const ID = 'seasons';
const CALENDAR = 'calendar';
const CHOICES = [...SEASONS.map((id) => [id, SEASON_KO[id]]), [CALENDAR, '달력대로']];
const STEP = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };

function ensureStyle() {
  if (document.getElementById('pk-season-style')) return;
  const R = '.game-host[data-game="pokemon"]';
  document.head.append(el('style', { id: 'pk-season-style', text: `
${R} .pk-season-row { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)) minmax(0, 1.5fr); gap: 4px; }
${R} .pk-season-row > .pk-pt-btn { min-width: 0; min-height: 44px; padding: 0 2px; font-size: 14px; font-weight: 500; white-space: nowrap; }
${R} .pk-season-row > [aria-checked="true"] { border-width: 3px; font-weight: 800; }
${R} .pk-season-now { margin: 0 0 8px; color: #283038; font-size: 14px; line-height: 1.5; word-break: keep-all; }
` }));
}

export function createSeasonsFeature(ctx) {
  const { db } = ctx;
  const corner = () => ctx.rs()?.[regionOf(db).id] || null;
  const chosen = () => (SEASONS.includes(corner()?.seasonOverride) ? corner().seasonOverride : null);
  const nowKo = () => (chosen() ? `지금은 ${SEASON_KO[chosen()]}이에요.` : `달력을 따라요. 지금은 ${seasonKo(getSeason())}이에요.`);

  /** Keeps the choice. False when nothing changed: it stood already, or the region has no corner for it. */
  async function choose(id) {
    const mine = corner();
    const value = SEASONS.includes(id) ? id : null;
    if (!mine || chosen() === value) return false;
    mine.seasonOverride = value;
    await ctx.persist(); // kept before it is told
    return true;
  }

  function open() {
    const rs = ctx.rs();
    if (!corner() || ctx.isBusy() || (rs.activeBattle && !rs.activeBattle.outcome)) return;
    ensureStyle();
    const line = el('p', { className: 'pk-season-now' });
    const row = el('div', { className: 'pk-season-row', role: 'radiogroup', 'aria-label': '계절' });
    const buttons = CHOICES.map(([id, label]) => ptButton(label, { role: 'radio', dataset: { pkSeason: id }, onClick: () => pick(id) }));
    row.append(...buttons);
    const { backdrop, panel } = facModal({ name: ID, title: '계절', size: 'pk-modal-sm', onClose: ctx.closeModal, bodyChildren: [line, row] });
    const notice = createNotice(panel);

    function paint() {
      const on = chosen() || CALENDAR;
      line.textContent = nowKo();
      for (const button of buttons) {
        const mine = button.dataset.pkSeason === on;
        button.classList.toggle('is-main', mine);
        button.setAttribute('aria-checked', String(mine));
        button.tabIndex = mine ? 0 : -1;
      }
    }
    async function pick(id) {
      if (!(await choose(id)) || !isOpen(panel)) return;
      paint();
      notice(nowKo());
    }
    row.addEventListener('keydown', (ev) => {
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
    ctx.openModal(backdrop);
  }

  return { kind: ID, facilities: [ID], open };
}
