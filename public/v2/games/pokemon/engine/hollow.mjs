/**
 * Hidden hollows beside the roads: a Pokémon with its hidden ability, or something on the ground. Pure, no DOM.
 * Data: `db.facilities.hiddenHollows = { afterStage, places: [{ id, placeId, minLv, maxLv, pokemon: [[…], [4 %], [15 %]], female: [30, 30, 30], stones }] }`.
 *   pokemon  three lots: 1, 4 and 15 times in a hundred. A lot is a list of keys, `{ key, variant }` where the two sides of the story differ
 *            (three times out of four it is the one of this side)
 *   female   percent, by lot
 *   stones   the evolution stones of this place, one in a hundred
 *   afterStage  how far the story has to be; each hollow opens with its place
 * `rs.unova.hiddenHollows[id] = { seed, kind, key, taken }`: what is inside follows from `seed`, so looking twice shows the same.
 * The first look is free, there is always something, and no clock is asked: once it is empty the next look costs a point.
 */
import { withJosa } from './josa.mjs';
import { createMon, giveWildItem } from './pokemon.mjs';
import { onSide, regionOf } from './region.mjs';
import { shinyRolls } from './charms.mjs';
import { seeMon } from './looks.mjs';

const BAG_MAX = 999;
/** Of a hundred: the three lots of Pokémon, the stones, then `[share, [[part, item]…]]`, the same everywhere. */
const LOTS = Object.freeze([1, 4, 15]);
const STONE_SHARE = 1;
const THINGS = Object.freeze([
  [4, [[50, 'ultra-ball'], [25, 'max-repel'], [25, 'hyper-potion']]],
  [10, [[50, 'great-ball'], [25, 'super-repel'], [25, 'super-potion']]],
  [25, [[50, 'poke-ball'], [25, 'repel'], [25, 'potion']]],
  [1, [[50, 'pp-up'], [25, 'rare-candy'], [25, 'pp-max']]],
  [4, [[25, 'red-shard'], [25, 'blue-shard'], [25, 'yellow-shard'], [25, 'green-shard']]],
  [10, [[75, 'tiny-mushroom'], [25, 'big-mushroom']]],
  [25, [[25, 'growth-mulch'], [25, 'damp-mulch'], [25, 'stable-mulch'], [25, 'gooey-mulch']]],
]);

const dataOf = (db) => db?.facilities?.hiddenHollows || {};
const placeOf = (db, id) => (dataOf(db).places || []).find((p) => p.id === id) || null;
/** The hollows beside a stage, in order. */
export const hollowsAt = (db, placeId) => (dataOf(db).places || []).filter((p) => p.placeId === placeId);

/** The same numbers for the same seed, whenever it is asked. */
function numbersOf(seed) {
  let h = seed >>> 0;
  return () => {
    h = (h + 0x6d2b79f5) >>> 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(list, rng) {
  let roll = rng() * list.reduce((sum, [part]) => sum + part, 0);
  for (const [part, value] of list) {
    roll -= part;
    if (roll < 0) return value;
  }
  return list.at(-1)[1];
}

/** What `seed` hides at `place`: `{ kind: 'mon', key, level, gender }` or `{ kind: 'item', key }`. */
function contentOf(db, rs, place, seed) {
  const rng = numbersOf(seed);
  const lots = LOTS.map((share, i) => [share, { lot: place.pokemon?.[i], female: place.female?.[i] }]).filter(([, { lot }]) => lot?.length);
  const found = pick([...lots, [STONE_SHARE, { stone: true }], ...THINGS.map(([share, things]) => [share, { things }])], rng);
  if (found.things) return { kind: 'item', key: pick(found.things, rng) };
  if (found.stone) return { kind: 'item', key: pick(place.stones.map((slug) => [1, slug]), rng) };
  const key = pick(found.lot.map((e) => (e.variant ? [onSide(rs, e) ? 3 : 1, e.key] : [4, e.key ?? e])), rng);
  const level = place.minLv + Math.floor(rng() * (place.maxLv - place.minLv + 1));
  const eighths = db.pokedex.species[key].genderRate;
  // One that is never, or always, a female has nothing to roll for.
  const gender = eighths > 0 && eighths < 8 ? (rng() * 100 < (found.female ?? eighths * 12.5) ? 'f' : 'm') : undefined;
  return { kind: 'mon', key: String(key), level, gender };
}

function lockKo(db, rs, place) {
  const { afterStage } = dataOf(db);
  const done = (id) => rs?.completedStages?.includes(id);
  if (rs?.devMode === true || ((!afterStage || done(afterStage)) && (done(place.placeId) || rs?.stageId === place.placeId))) return '';
  return '이야기가 더 나아가면 들어갈 수 있어요';
}

const nameOf = (db, { kind, key }) => (kind === 'mon' ? db.pokedex.species[key]?.nameKo : db.items?.[key]?.nameKo) || key;

/**
 * A hollow as it is now: `{ id, placeId, open, whyKo, cost, found }`, null where there is none. `cost` = points of the next look.
 * `found` = `{ kind, key, nameKo, taken }` of the last look, null before the first one.
 */
export function hollowNow(db, rs, id) {
  const place = placeOf(db, id);
  if (!place) return null;
  const saved = rs?.unova?.hiddenHollows?.[id];
  const whyKo = lockKo(db, rs, place);
  return {
    id, placeId: place.placeId, open: !whyKo, whyKo, cost: saved?.taken ? 1 : 0,
    found: saved ? { kind: saved.kind, key: saved.key, nameKo: nameOf(db, saved), taken: saved.taken === true } : null,
  };
}

/** Looks into it with a fresh `seed` (any number). What nobody took yet is still there: `{ ok: false, msg }`, and nothing is rolled. */
export function searchHollow(db, rs, id, seed) {
  const now = hollowNow(db, rs, id);
  if (!now) return { ok: false, msg: '이곳에는 은혈이 없어요.' };
  if (!now.open) return { ok: false, msg: `${now.whyKo}.` };
  if (now.found && !now.found.taken) return { ok: false, msg: '아직 안에 무언가가 있어요.' };
  const s = Math.floor(Math.abs(Number(seed) || 0)) >>> 0;
  const { kind, key } = contentOf(db, rs, placeOf(db, id), s);
  rs.unova = { ...rs.unova, hiddenHollows: { ...rs.unova?.hiddenHollows, [id]: { seed: s, kind, key, taken: false } } };
  return { ok: true, found: hollowNow(db, rs, id).found };
}

/**
 * Picks the thing up (`{ ok, slug, qty, msg }`), or walks up to the Pokémon (`{ ok, mon, spot }` for `wildBattleOpts`): it is gone after
 * that battle whatever its end. A full bag leaves the thing where it lies.
 */
export function takeHollow(db, rs, id) {
  const now = hollowNow(db, rs, id);
  if (!now?.open || !now.found || now.found.taken) return { ok: false, msg: '지금은 아무것도 없어요.' };
  const saved = rs.unova.hiddenHollows[id];
  const { kind, key, nameKo } = now.found;
  if (kind === 'item') {
    const had = Number(rs.bag?.[key]) || 0;
    if (had >= BAG_MAX) return { ok: false, msg: `가방에 ${withJosa(nameKo, '이', '가')} 가득해서 주울 수 없어요.` };
    rs.bag = { ...rs.bag, [key]: had + 1 };
    saved.taken = true;
    return { ok: true, slug: key, qty: 1, msg: `${withJosa(nameKo, '을', '를')} 찾았다!` };
  }
  const place = placeOf(db, id);
  const stage = db.story?.stages?.find((s) => s.id === place.placeId);
  // Whoever it is was settled by the look; level and gender follow from the same seed.
  const { level, gender } = contentOf(db, rs, place, saved.seed);
  const mon = createMon(db, key, level ?? place.minLv, {
    ability: db.pokedex.species[key].hiddenAbility || undefined,
    gender, shinyRolls: shinyRolls(rs), originRegion: regionOf(db).id, metLocation: stage?.locationKo || stage?.nameKo || '은혈', metLevel: level ?? place.minLv,
  });
  giveWildItem(db, mon, rs);
  saved.taken = true;
  seeMon(db, rs, mon);
  return { ok: true, mon, spot: { id: 'hollow', kind: 'walk', bg: stage?.bg, enemyGround: stage?.enemyGround, playerGround: stage?.playerGround } };
}
