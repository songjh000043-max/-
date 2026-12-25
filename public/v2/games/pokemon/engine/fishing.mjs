/**
 * Fishing as in Platinum: cast, wait, `!`, reel in. Counted in the 30 frames per second of the field.
 * The numbers are those of the original (`fishing.c`, `wild_encounters.c`). Pure ES module, no DOM.
 */
export const FISH_FPS = 30;
export const CAST_FRAMES = 34;
/** Nothing bites: so long until the line comes in empty. */
export const EMPTY_FRAMES = 120;
/** A bite comes after one to four of these. */
export const WAIT_STEP = 30;
const WAIT_STEPS = 4;

/** `bite` = percent of casts that get a bite, `window` = frames to press after the `!`. */
export const RODS = Object.freeze({
  old: Object.freeze({ id: 'old', item: 'old-rod', bite: 25, window: 45 }),
  good: Object.freeze({ id: 'good', item: 'good-rod', bite: 50, window: 30 }),
  super: Object.freeze({ id: 'super', item: 'super-rod', bite: 75, window: 15 }),
});

/** 점착 · 흡반 in front of the party: twice the bites (meant so in the original, left out there by a mistake). */
export const STICKY_ABILITIES = Object.freeze(['sticky-hold', 'suction-cups']);

/** Percent. */
export function biteChance(rodId, lead = null) {
  const sticky = lead && !lead.isEgg && STICKY_ABILITIES.includes(lead.ability);
  return Math.min(100, RODS[rodId].bite * (sticky ? 2 : 1));
}

/**
 * One cast. All times are milliseconds of the clock `now`; `pace` shortens the cast and the wait (tests), never the
 * time to press. What happens is settled by the cast, but `phase` tells nothing before its time:
 *   cast → wait → bite → hook | late
 *               ↘ none     (pressed while waiting, whether anything was coming or not: early)
 * Call `tick(t)` on every frame and `shown(t)` once the `!` really is on the screen: the time to press starts there.
 * `pull(t)` = the press, with the time of the input event itself.
 */
export function castRod({ rod, lead = null, rng = Math.random, now = () => performance.now(), pace = 1 }) {
  const ms = (frames) => (frames / FISH_FPS) * 1000;
  const start = now();
  const bites = rng() * 100 < biteChance(rod, lead);
  const waitFrames = bites ? WAIT_STEP * (1 + Math.min(WAIT_STEPS - 1, Math.floor(rng() * WAIT_STEPS))) : EMPTY_FRAMES;
  const waitFrom = start + ms(CAST_FRAMES) * pace;
  const waitTo = waitFrom + ms(waitFrames) * pace;
  const limit = ms(RODS[rod].window);
  let phase = 'cast';
  let biteAt = null;
  let shownAt = null;

  return {
    rod,
    start,
    waitFrom,
    waitTo,
    limit,
    get phase() { return phase; },
    get over() { return !['cast', 'wait', 'bite'].includes(phase); },
    tick(t = now()) {
      if (phase === 'cast' && t >= waitFrom) phase = 'wait';
      if (phase === 'wait' && t >= waitTo) {
        phase = bites ? 'bite' : 'none';
        if (bites) biteAt = t;
      } else if (phase === 'bite' && shownAt !== null && t > shownAt + limit) phase = 'late';
      return phase;
    },
    shown(t = now()) {
      if (phase === 'bite') shownAt ??= t;
    },
    pull(t = now()) {
      if (phase === 'wait') phase = 'early';
      else if (phase === 'bite') phase = t < biteAt ? 'early' : t <= (shownAt ?? t) + limit ? 'hook' : 'late';
      return phase;
    },
  };
}
