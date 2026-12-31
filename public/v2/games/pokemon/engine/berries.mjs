/**
 * Berry fields (`world.berryFields`): Platinum's 118 patches of soft soil. Pure, no DOM; the growth rules are those of
 * its berry_patches.c, minute by minute, on the real clock.
 *
 * `berryFields = [{ at, placeKo, hm?, soils: [[no, berry, count], …] }]`   at = a stage, or a town of `world.towns`
 *
 * Saved (`rs.berries`): only what differs from the first day.
 *   seen[field] = minute a field (named after its first soil) was first reached: its trees grow from then on
 *   soils[no]   = 0–4 for empty soil (the mulch on it), else [item id, stage, left, moistureLeft, replants, count, moisture, rating, mulch, minute]
 */
import { withJosa } from './josa.mjs';
import { configOf, hasHM, hmBadgeLockKo } from './region.mjs';

export const SPRAYDUCK = 'sprayduck';
/** What the region waters its berries with (`config.berryPail`). */
export const berryPail = (db) => configOf(db)?.berryPail || SPRAYDUCK;
/** In save order: the index is the number of the mulch, 0 = none. */
export const MULCHES = Object.freeze([null, 'growth-mulch', 'damp-mulch', 'stable-mulch', 'gooey-mulch']);
export const STAGE = Object.freeze({ EMPTY: 0, PLANTED: 1, SPROUTED: 2, GROWING: 3, BLOOMING: 4, FRUIT: 5 });
const [, GROWTH, DAMP, STABLE, GOOEY] = [0, 1, 2, 3, 4];
const FRUIT_STAGES = 4;
const REPLANTS = 10;
const MAX_MOISTURE = 100;
const MAX_RATING = 5;
const FIRST_RATING = 3;
const BAG_MAX = 999;

const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const minuteOf = (now) => Math.floor(now / 60000);
const isMinute = (v) => Number.isInteger(v) && v > 0;
/** Highest value of each saved number (item id, stage, …); the last one is the minute. */
const LIMITS = [9999, 5, 65535, 59, 15, 99, MAX_MOISTURE, MAX_RATING, 4];

const isRow = (v) => Array.isArray(v) && v.length === LIMITS.length + 1 && isMinute(v.at(-1))
  && LIMITS.every((max, i) => Number.isInteger(v[i]) && v[i] >= 0 && v[i] <= max) && v[0] > 0 && v[1] > 0;

/** Always a new, detached object; a broken entry is left out, so its soil is as on the first day. */
export function normalizeBerries(raw) {
  const pick = (from, ok) => Object.fromEntries(Object.entries(isObject(from) ? from : {})
    .filter(([no, v]) => /^\d{1,3}$/.test(no) && ok(v)).map(([no, v]) => [no, Array.isArray(v) ? [...v] : v]));
  return { seen: pick(raw?.seen, isMinute), soils: pick(raw?.soils, (v) => (Number.isInteger(v) && MULCHES[v] !== undefined) || isRow(v)) };
}

function stateOf(rs) {
  if (!isObject(rs.berries?.seen) || !isObject(rs.berries?.soils)) rs.berries = normalizeBerries(rs.berries);
  return rs.berries;
}

/* ------------------------------------------------------------------ */
/* Growth                                                              */
/* ------------------------------------------------------------------ */

const slugById = new WeakMap();
function berryOf(db, id) {
  if (!slugById.has(db.items)) slugById.set(db.items, new Map(Object.values(db.items).filter((i) => i.pocket === 'berries').map((i) => [i.id, i.slug])));
  return slugById.get(db.items).get(id) || null;
}

const growthOf = (db, slug) => {
  const n = db.items[slug].numbers;
  return { hours: n.growth_time_hours, drain: n.soil_dryness, yield: n.max_harvest / MAX_RATING };
};

function stageMinutes(db, soil) {
  const m = growthOf(db, soil.berry).hours * 60;
  if (soil.mulch === GROWTH) return Math.floor((m * 3) / 4);
  return soil.mulch === DAMP ? m + Math.floor(m / 2) : m;
}

function drainRate(db, soil) {
  const { drain } = growthOf(db, soil.berry);
  if (soil.mulch === DAMP) return Math.floor(drain / 2);
  return soil.mulch === GROWTH ? drain + Math.floor(drain / 2) : drain;
}

const fruitStages = (soil) => (soil.mulch === STABLE ? FRUIT_STAGES * 1.5 : FRUIT_STAGES);
const replantMax = (soil) => (soil.mulch === GOOEY ? REPLANTS * 1.5 : REPLANTS);
const emptySoil = (mulch = 0) => ({ berry: null, stage: STAGE.EMPTY, left: 0, moistLeft: 0, replants: 0, count: 0, moisture: 0, rating: 0, mulch });

function dry(db, soil, minutes) {
  if (soil.stage === STAGE.FRUIT) return;
  const rate = drainRate(db, soil);
  const total = minutes + soil.moistLeft;
  let hours = Math.floor(total / 60);
  soil.moistLeft = total % 60;
  if (!hours) return;
  if (soil.moisture >= rate * hours) {
    soil.moisture -= rate * hours;
    return;
  }
  // Every hour on dust-dry soil costs a point of the harvest.
  if (soil.moisture > 0) hours -= Math.ceil(soil.moisture / rate);
  soil.moisture = 0;
  soil.rating = Math.max(0, soil.rating - hours);
}

function advance(db, soil) {
  if (soil.stage === STAGE.FRUIT) {
    // Nobody came: the berries fall and sprout again, until the tree is spent.
    soil.count = 0;
    soil.stage = STAGE.SPROUTED;
    soil.rating = MAX_RATING;
    soil.replants += 1;
    if (soil.replants >= replantMax(soil)) Object.assign(soil, emptySoil());
    return;
  }
  if (soil.stage === STAGE.BLOOMING) soil.count = Math.max(2, growthOf(db, soil.berry).yield * soil.rating);
  soil.stage += 1;
}

/** The soil `minutes` later (a new object). */
export function growSoil(db, from, minutes) {
  const soil = { ...from };
  let left = Math.max(0, Math.floor(minutes));
  while (soil.stage !== STAGE.EMPTY && left > 0) {
    const step = Math.min(left, soil.left);
    dry(db, soil, step);
    soil.left -= step;
    left -= step;
    if (soil.left > 0) break;
    advance(db, soil);
    if (soil.stage !== STAGE.EMPTY) soil.left = stageMinutes(db, soil) * (soil.stage === STAGE.FRUIT ? fruitStages(soil) : 1);
  }
  return soil;
}

/* ------------------------------------------------------------------ */
/* Fields and soils                                                    */
/* ------------------------------------------------------------------ */

const fieldId = (field) => field.soils[0][0];
const missingHm = (rs, field) => (rs?.devMode === true ? null : (field.hm || []).find((id) => !hasHM(rs, id)) || null);
const firstSoil = (db, [, berry, count]) => {
  const soil = { ...emptySoil(), berry, stage: STAGE.FRUIT, count, moisture: MAX_MOISTURE, rating: FIRST_RATING };
  return { ...soil, left: stageMinutes(db, soil) * FRUIT_STAGES };
};

function readSoil(db, rs, field, def, now) {
  const at = minuteOf(now);
  const saved = rs?.berries?.soils?.[def[0]];
  let soil;
  if (Array.isArray(saved)) {
    const [id, stage, left, moistLeft, replants, count, moisture, rating, mulch, since] = saved;
    const berry = berryOf(db, id);
    soil = berry ? growSoil(db, { berry, stage, left, moistLeft, replants, count, moisture, rating, mulch }, at - since) : emptySoil();
  } else if (Number.isInteger(saved)) soil = emptySoil(saved);
  else soil = growSoil(db, firstSoil(db, def), at - (rs?.berries?.seen?.[fieldId(field)] ?? at));
  return { no: def[0], ...soil };
}

function writeSoil(db, rs, soil, now) {
  stateOf(rs).soils[soil.no] = soil.stage === STAGE.EMPTY ? soil.mulch : [
    db.items[soil.berry].id, soil.stage, soil.left, soil.moistLeft, soil.replants, soil.count, soil.moisture, soil.rating, soil.mulch, minuteOf(now)];
}

export const berryFields = (db) => db?.world?.berryFields || [];

/** Fields of a place as they are now: `[{ id, placeKo, lockKo, soils }]`; behind an HM still missing, `soils` are only counted. */
export function fieldsAt(db, rs, placeId, now = Date.now()) {
  return berryFields(db).filter((f) => f.at === placeId).map((field) => {
    const hm = missingHm(rs, field);
    const ko = hm && (db.rules?.hms?.find((h) => h.id === hm)?.nameKo || hm);
    return { id: fieldId(field), placeKo: field.placeKo, size: field.soils.length, lockKo: hm ? hmBadgeLockKo(db, rs, hm) || `${withJosa(ko, '이', '가')} 있으면 닿을 수 있어요` : '', soils: hm ? [] : field.soils.map((def) => readSoil(db, rs, field, def, now)) };
  });
}

/** The player stands here: fields in reach start to grow, and times ahead of the clock (it was set back) start over from now. True = the save changed. */
export function visitFields(db, rs, placeId, now = Date.now()) {
  if (!berryFields(db).some((f) => f.at === placeId)) return false;
  const state = stateOf(rs);
  const at = minuteOf(now);
  let changed = false;
  for (const [id, since] of Object.entries(state.seen)) if (since > at) { state.seen[id] = at; changed = true; }
  for (const row of Object.values(state.soils)) if (Array.isArray(row) && row.at(-1) > at) { row[row.length - 1] = at; changed = true; }
  for (const field of berryFields(db)) {
    if (field.at !== placeId || missingHm(rs, field) || state.seen[fieldId(field)]) continue;
    state.seen[fieldId(field)] = at;
    changed = true;
  }
  return changed;
}

/** Minutes until a growing tree bears fruit; 0 = ripe, null = empty soil. */
export function minutesToFruit(db, soil) {
  if (soil.stage === STAGE.EMPTY) return null;
  return soil.stage === STAGE.FRUIT ? 0 : soil.left + (STAGE.BLOOMING - soil.stage) * stageMinutes(db, soil);
}

/** `moist` over half full, `dry` up to half, `dust` = every further hour costs a berry. */
export const soilState = (soil) => (soil.moisture === 0 ? 'dust' : soil.moisture <= MAX_MOISTURE / 2 ? 'dry' : 'moist');

export const canHarvest = (soil) => soil.stage === STAGE.FRUIT;
export const canWater = (soil) => soil.stage !== STAGE.EMPTY && soil.stage !== STAGE.FRUIT && soil.moisture < MAX_MOISTURE;
export const canPlant = (soil) => soil.stage === STAGE.EMPTY;
export const canMulch = (soil) => soil.stage === STAGE.EMPTY && !soil.mulch;

/** `{ ripe, thirsty, empty, next }`: soils to pick, half dry or worse, empty; minutes until the next fruit (null = nothing grows). */
export function countSoils(db, fields) {
  const soils = fields.flatMap((f) => f.soils);
  const waits = soils.filter((s) => s.stage !== STAGE.EMPTY && !canHarvest(s)).map((s) => minutesToFruit(db, s));
  return {
    ripe: soils.filter(canHarvest).length, thirsty: soils.filter((s) => canWater(s) && soilState(s) !== 'moist').length,
    empty: soils.filter(canPlant).length, next: waits.length ? Math.min(...waits) : null,
  };
}

/** Berry Searcher: every field already visited where something is ripe, `[{ placeKo, ripe }]`. */
export function ripeFields(db, rs, now = Date.now()) {
  const out = new Map();
  for (const field of berryFields(db)) {
    if (missingHm(rs, field) || !rs?.berries?.seen?.[fieldId(field)]) continue;
    const ripe = field.soils.filter((def) => canHarvest(readSoil(db, rs, field, def, now))).length;
    if (ripe) out.set(field.placeKo, (out.get(field.placeKo) || 0) + ripe);
  }
  return [...out].map(([placeKo, ripe]) => ({ placeKo, ripe }));
}

/* ------------------------------------------------------------------ */
/* What the player does                                                */
/* ------------------------------------------------------------------ */

const held = (rs, slug) => Number(rs?.bag?.[slug]) || 0;
function use(rs, slug) {
  if (held(rs, slug) > 1) rs.bag[slug] -= 1;
  else delete rs.bag[slug];
}

/** The soils numbered `nos` that pass `ok`, as they are now. */
function soilsFor(db, rs, nos, now, ok) {
  const want = new Set(nos);
  return berryFields(db).filter((f) => !missingHm(rs, f))
    .flatMap((f) => f.soils.filter(([no]) => want.has(no)).map((def) => readSoil(db, rs, f, def, now))).filter(ok);
}

/** Picks the ripe trees among `nos`; the soil is bare afterwards. `{ got: [{ slug, qty }], full }`, `full` = the Bag could not hold some. */
export function harvest(db, rs, nos, now = Date.now()) {
  const got = new Map();
  let full = false;
  rs.bag ??= {};
  for (const soil of soilsFor(db, rs, nos, now, canHarvest)) {
    if (held(rs, soil.berry) + soil.count > BAG_MAX) { full = true; continue; }
    rs.bag[soil.berry] = held(rs, soil.berry) + soil.count;
    got.set(soil.berry, (got.get(soil.berry) || 0) + soil.count);
    writeSoil(db, rs, { ...emptySoil(), no: soil.no }, now);
  }
  return { got: [...got].map(([slug, qty]) => ({ slug, qty })), full };
}

/** Berries that grow: the pocket also holds Apricorns, which do not. */
export const plantable = (item) => item?.pocket === 'berries' && item.numbers?.growth_time_hours > 0;
/** Plants one berry in each empty soil of `nos` while there are any left. Returns how many. */
export function plant(db, rs, nos, slug, now = Date.now()) {
  if (!plantable(db.items[slug])) return 0;
  let n = 0;
  for (const soil of soilsFor(db, rs, nos, now, canPlant)) {
    if (!held(rs, slug)) break;
    use(rs, slug);
    const next = { ...soil, berry: slug, stage: STAGE.PLANTED, moisture: MAX_MOISTURE, rating: MAX_RATING };
    writeSoil(db, rs, { ...next, left: stageMinutes(db, next) }, now);
    n += 1;
  }
  return n;
}

/** Waters what grows in `nos`. Returns how many soils. */
export function water(db, rs, nos, now = Date.now()) {
  if (!held(rs, berryPail(db))) return 0;
  const soils = soilsFor(db, rs, nos, now, canWater);
  for (const soil of soils) writeSoil(db, rs, { ...soil, moisture: MAX_MOISTURE }, now);
  return soils.length;
}

/** Spreads one mulch on each bare soil of `nos` while there is any left. Returns how many. */
export function spreadMulch(db, rs, nos, slug, now = Date.now()) {
  const mulch = MULCHES.indexOf(slug);
  if (mulch < 1) return 0;
  let n = 0;
  for (const soil of soilsFor(db, rs, nos, now, canMulch)) {
    if (!held(rs, slug)) break;
    use(rs, slug);
    writeSoil(db, rs, { ...soil, mulch }, now);
    n += 1;
  }
  return n;
}

/** Developer mode: what grows in `nos` bears fruit at once. */
export function ripenSoils(db, rs, nos, now = Date.now()) {
  const soils = soilsFor(db, rs, nos, now, (s) => s.stage !== STAGE.EMPTY && !canHarvest(s));
  for (const soil of soils) {
    let next = soil;
    while (!canHarvest(next)) next = growSoil(db, { ...next, moisture: MAX_MOISTURE }, next.left);
    writeSoil(db, rs, next, now);
  }
  return soils.length;
}

/* ------------------------------------------------------------------ */
/* Item dex                                                            */
/* ------------------------------------------------------------------ */

/** `[slug, line]` of the berries that hang there on the first day. */
export function berryFieldLines(db) {
  const hmKo = (id) => db.rules?.hms?.find((h) => h.id === id)?.nameKo || id;
  return berryFields(db).flatMap((f) => [...new Set(f.soils.map(([, slug]) => slug))].map((slug) => {
    const qty = f.soils.reduce((sum, [, s, n]) => sum + (s === slug ? n : 0), 0);
    return [slug, `${f.placeKo}의 열매 밭${qty > 1 ? ` (${qty}개)` : ''}${f.hm ? ` · ${withJosa(f.hm.map(hmKo).join('·'), '이', '가')} 있어야 닿아요` : ''}`];
  }));
}
