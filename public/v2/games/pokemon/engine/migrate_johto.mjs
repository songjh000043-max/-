/**
 * This region's saves, from `storyRev: 1` on (rev 2: `splitPlaces`). Its own fields get their shape back on every load; no rule of another region runs here.
 * `region` / `config` stay empty: only the first region has to be known before the files are read.
 */
import { createEmptyStageProgress, giveKeyItems } from './progress.mjs';
import { normalizeJohto, normalizeRematch } from './region_johto.mjs';

const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const strings = (v) => (Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === 'string' && x))] : []);

const STORY_REV = 2;

/**
 * Rev 2: places that were one with their neighbour got one of their own. Things on the ground, people, presents and beaten trainers
 * go by their own ids and stay as they are; only what is kept by place moves. Whoever was behind a new place has it behind them.
 */
function splitPlaces(merged) {
  const memo = merged.stageProgressMemo;
  const live = (id) => merged.stageId === id;
  const done = (id) => merged.completedStages.includes(id);
  const progressOf = (id) => (live(id) ? merged.stageProgress : memo[id]);
  const finish = (id) => { if (!done(id)) merged.completedStages.push(id); };
  for (const [place, before] of [['jrt_bell_tower', 'jrt_bellchime_trail'], ['jrt_route_47', 'jrt_cliff_edge_gate'], ['jh11_route_27', 'jrt_tohjo_falls']]) {
    if (done(place) || progressOf(place)) finish(before);
  }
  const beyond = 'jh11_route_26';
  if ((done(beyond) || progressOf(beyond)) && !merged.hmPassed.includes('tohjo_waterfall')) merged.hmPassed.push('tohjo_waterfall');

  // Mt. Mortar: its four trainers stand behind the waterfall now.
  const [front, deep] = ['jrt_mt_mortar', 'jrt_mt_mortar_deep'];
  if (merged.metTrainers[front]) {
    merged.metTrainers[deep] = merged.metTrainers[front];
    delete merged.metTrainers[front];
  }
  const p = progressOf(front);
  const battle = live(front) && merged.activeBattle?.stageId === front ? merged.activeBattle : null;
  const among = battle?.kind === 'trainer' || p?.lastBattle?.kind === 'trainer' || (!done(front) && Number(p?.trainerIdx) > 0);
  if (done(front)) finish(deep);
  if (among) {
    // Among them: the same line, trainer or battle, in the new place.
    const here = { ...p, ...(p.enteredFrom ? { enteredFrom: front } : {}), ...(p.lastBattle ? { lastBattle: { ...p.lastBattle, stageId: deep } } : {}) };
    finish(front);
    if (live(front)) {
      merged.stageId = deep;
      merged.stageProgress = here;
      if (battle) battle.stageId = deep;
    } else memo[deep] = here;
    delete memo[front];
  } else if (p && !done(front)) {
    const { wildWins, wildSteps, enteredFrom } = p;
    const here = { ...createEmptyStageProgress(), wildWins: wildWins || 0, wildSteps: wildSteps ?? (wildWins || 0), ...(enteredFrom ? { enteredFrom } : {}) };
    if (live(front)) merged.stageProgress = { ...here, ...(p.lastBattle ? { lastBattle: p.lastBattle } : {}) };
    else memo[front] = here;
  }
  // Whoever stands in a finished place that asks for wild battles now has them behind them.
  if (['jrt_bell_tower', 'jrt_whirl_islands', front].includes(merged.stageId) && done(merged.stageId)) {
    Object.assign(merged.stageProgress, { trainerIdx: 0, wildSteps: Math.max(3, Number(merged.stageProgress.wildSteps) || 0) });
  }
}

/** What the professor hands out early on, for saves that were past it already (progress.mjs `giveKeyItems`). */
const KEY_GIFTS = { 'exp-share': 'jh01_lab_theft' };

function migrate(merged, raw) {
  if ((Number(raw.storyRev) || 1) < STORY_REV) splitPlaces(merged);
  merged.storyRev = Math.max(STORY_REV, Number(raw.storyRev) || 1); // a save of a newer version keeps its own
  merged.johto = normalizeJohto(raw.johto);
  giveKeyItems(merged, KEY_GIFTS);
  if (raw.rematch !== undefined) merged.rematch = normalizeRematch(raw.rematch);
  // Made only when needed, so an untouched save stays as small as it was.
  if (raw.fieldMoves !== undefined) merged.fieldMoves = strings(raw.fieldMoves);
  if (typeof raw.radio !== 'string' || !raw.radio) delete merged.radio;
  if (raw.headbutt !== undefined) {
    merged.headbutt = !isObject(raw.headbutt) ? {} : Object.fromEntries(Object.entries(raw.headbutt)
      .map(([id, list]) => [id, Array.isArray(list) ? [...new Set(list.filter((n) => Number.isInteger(n) && n >= 0))] : []]));
  }
  if (raw.roamers !== undefined) {
    // A copy of its own: they change with every step. One without a road finds one on the next move.
    merged.roamers = !isObject(raw.roamers) ? {} : Object.fromEntries(Object.entries(raw.roamers).filter(([, mon]) => isObject(mon) && mon.uid)
      .map(([key, mon]) => [key, structuredClone(mon)]));
  }
}

const needsStory = () => false;
const migrateWithStory = () => {};

export default Object.freeze({ region: Object.freeze({}), config: Object.freeze({}), migrate, needsStory, migrateWithStory });
