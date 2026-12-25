/**
 * Wild Pokémon of a place: its grass or cave, the spots beside it, the water (surfing and the three rods).
 * Data: `place.encounters = { targetWins?, landKo?, spots?: [{ id, nameKo, kind, bg?, enemyGround?, playerGround?, hm?, letters?, tablets? }],
 * pool: [{ key, minLv, maxLv, rate, spot?, looks?, championOnly?, daily?, guest? }], swarms?: [{ key, spot, pool }], radar?: { [spot]: pool } }`
 * on a stage or a town. `rate` is one number, or `[morning, day, night]`. An entry without `spot` lives in the place itself;
 * of the `daily` ones a single species is there each day. `swarms[].pool` and `radar[spot]` are what a mass outbreak and a
 * shaking patch of the Poké Radar change: new rows, and rows with a minus rate for what they push out. `targetWins` makes
 * the place a road (wild Pokémon step in between its trainers); without it they are only met by looking for them.
 * `guest` = came with a GBA cartridge in the DS: on top of the original 100%, and never at the cost of an outbreak or a patch.
 * Pure ES module, no DOM.
 */
import { hasHM, hmBadgeLockKo, regionOf } from './region.mjs';
import { shinyRolls } from './charms.mjs';
import { dayNumber, dayPartIndex } from './clock.mjs';
import { withJosa } from './josa.mjs';
import { openLetters } from './alph_ruins.mjs';
import { LETTERS, giveWildLook, lettersMet, seeMon } from './looks.mjs';
import { createMon, giveWildItem } from './pokemon.mjs';
import { hasNationalDex } from './state.mjs';

const WATER = { bg: 'bg/water_day.png', enemyGround: 'grounds/water_enemy_day.png', playerGround: 'grounds/water_player_day.png' };
/** Water spots are the same everywhere, so the data only names them in `entry.spot`. */
const WATER_SPOTS = Object.freeze({
  surf: { id: 'surf', nameKo: '파도타기', kind: 'surf', hm: 'surf' },
  old: { id: 'old', nameKo: '낡은낚싯대', kind: 'rod', item: 'old-rod' },
  good: { id: 'good', nameKo: '좋은낚싯대', kind: 'rod', item: 'good-rod' },
  super: { id: 'super', nameKo: '대단한낚싯대', kind: 'rod', item: 'super-rod' },
});
export const MAIN_SPOT = 'main';
/** Trees to run into (engine/headbutt.mjs): one spot to choose; which of the tables answers is up to the tree. */
export const TREE_SPOTS = Object.freeze(['headbutt', 'headbutt-rare', 'headbutt-secret']);
/** The field move they need (`rs.fieldMoves`), `spots[].fieldMove`. */
export const FIELD_MOVE = 'headbutt';
export const isRodSpot = (id) => WATER_SPOTS[id]?.kind === 'rod';

export const wildPool = (place) => (Array.isArray(place?.encounters?.pool) ? place.encounters.pool : []);
export const spotOf = (entry) => entry.spot || MAIN_SPOT;
/** `rate` at one time of day (0 morning, 1 day, 2 night). */
const rateAt = (rate, part) => (Array.isArray(rate) ? rate[part] : rate ?? 1);
/** The times of day an entry can be met, as indices; null = always. */
export const partsOf = ({ rate }) => (Array.isArray(rate) && rate.some((r) => !r) ? rate.flatMap((r, i) => (r > 0 ? [i] : [])) : null);

/**
 * `pool` with the rows of `swap` added: same species = rates added up, minus rows take away.
 * New rows keep the share they have without the `guest` species (an outbreak stays at 40%).
 */
function blend(pool, swap) {
  const own = (e, key) => e.key === key && !e.daily && !e.championOnly;
  const cut = (e) => swap.reduce((sum, row) => (row.rate < 0 && own(e, row.key) ? sum + row.rate : sum), e.rate);
  const out = pool.map((e) => ({ ...e, rate: cut(e) })).filter((e) => e.rate > 0.001);
  const sum = (list) => list.reduce((n, e) => n + e.rate, 0);
  const usual = sum(out.filter((e) => !e.guest));
  const grow = usual > 0 ? sum(out) / usual : 1;
  for (const row of swap) {
    if (row.rate <= 0) continue;
    const rate = row.rate * grow;
    const at = out.find((e) => own(e, row.key));
    if (!at) out.push({ ...row, rate });
    else Object.assign(at, { rate: at.rate + rate, minLv: Math.min(at.minLv, row.minLv), maxLv: Math.max(at.maxLv, row.maxLv) });
  }
  return out;
}

/** Entries that can turn up in this save at this hour (species in the game, post-game ones after the Hall of Fame). */
function entriesNow(db, place, rs, now = Date.now()) {
  const part = dayPartIndex();
  const inGame = (e) => !db?.pokedex || db.pokedex.species[e.key];
  const list = wildPool(place).map((e) => ({ ...e, rate: rateAt(e.rate, part) }))
    .filter((e) => e.rate > 0 && (!e.championOnly || rs?.championCleared) && inGame(e));
  const today = dailyOf(list, now);
  const live = list.filter((e) => !e.daily || e === today);
  // A sound on the radio first, then the outbreak: the two never take the same share.
  const swaps = [soundAt(place, rs, part), swarmPools(swarmAt(db, place, rs, now))];
  return swaps.flatMap((pools) => Object.entries(pools)).reduce((entries, [id, rows]) => {
    const there = (e) => spotOf(e) === id;
    const spot = id === MAIN_SPOT ? undefined : id;
    return [...entries.filter((e) => !there(e)), ...blend(entries.filter(there), rows.filter((r) => inGame(r))).map((e) => ({ ...e, spot }))];
  }, live);
}

/** What an outbreak changes, by spot: one of them (`spot`, `pool`), or every rod at once (`spots: { old, good, super }`). */
export const swarmPools = (swarm) => swarm?.spots || (swarm ? { [swarm.spot]: swarm.pool } : {});

/** The sounds of other regions the radio can play here (`encounters.radio`), as the data names them. */
export const radioSounds = (db) => [...new Set((db?.story?.stages || []).flatMap((s) => Object.keys(s.encounters?.radio || {})))];

/** Leaves the radio on `sound` (null = off), on any day of the week. False before the National Pokédex, or when nobody plays it. */
export function tuneRadio(db, rs, sound) {
  if (sound == null) {
    delete rs.radio;
    return true;
  }
  if (!hasNationalDex(rs, rs.devMode === true) || !radioSounds(db).includes(sound)) return false;
  rs.radio = sound;
  return true;
}

/** What the sound on the radio changes at this hour, by spot. A species that is not here now has nothing to lose. */
function soundAt(place, rs, part) {
  const { radio } = place?.encounters || {};
  if (!radio || !rs?.radio || !Object.hasOwn(radio, rs.radio) || !hasNationalDex(rs, rs.devMode === true)) return {};
  return Object.fromEntries(Object.entries(radio[rs.radio]).map(([id, rows]) => [id, rows.map((r) => ({ ...r, rate: rateAt(r.rate, part) }))]));
}

/**
 * Today's mass outbreak: `{ stage, swarm, key, spot, placeKo }`, one of the 22 places of Platinum, dealt anew at local midnight.
 * Null before the National Pokédex.
 */
export function swarmToday(db, rs, now = Date.now()) {
  if (!hasNationalDex(rs, rs?.devMode === true)) return null;
  const places = (db?.story?.stages || []).flatMap((stage) => (stage.encounters?.swarms || []).filter((s) => db.pokedex.species[s.key]).map((swarm) => ({ stage, swarm })));
  if (!places.length) return null;
  const day = dayNumber(now);
  // Every place once in a round, in another order each round.
  const round = Math.floor(day / places.length);
  let h = 2166136261 ^ round;
  const order = places.map((s) => {
    for (const ch of s.stage.id + s.swarm.spot) h = Math.imul(h ^ ch.codePointAt(0), 16777619) >>> 0;
    return [h ^ (h >>> 13), s];
  }).sort((x, y) => x[0] - y[0]);
  const { stage, swarm } = order[day % places.length][1];
  const { key, spot } = swarm;
  const placeKo = (spot !== MAIN_SPOT && stage.encounters.spots?.find((s) => s.id === spot)?.nameKo) || stage.locationKo;
  return { stage, swarm, key, spot, placeKo };
}

/** The outbreak at this very place today: `{ key, spot, pool }`. */
function swarmAt(db, place, rs, now) {
  const today = place?.encounters?.swarms ? swarmToday(db, rs, now) : null;
  return today?.stage.id === place?.id ? today?.swarm || null : null;
}

/** The entry of the day; the next one takes its place at local midnight. */
function dailyOf(list, now) {
  const daily = list.filter((e) => e.daily);
  return daily[dayNumber(now) % daily.length] || null;
}

/** Every spot of a place by its data: `{ id, nameKo, kind: 'walk' | 'surf' | 'rod' | 'headbutt', bg, enemyGround, playerGround }`. */
export function spotsOf(place) {
  const ids = [...new Set(wildPool(place).map(spotOf))];
  const named = new Map((place?.encounters?.spots || []).map((s) => [s.id, s]));
  const own = { bg: place?.bg, enemyGround: place?.enemyGround, playerGround: place?.playerGround };
  // In a cave the water keeps the cave's walls behind it.
  const water = /cave/.test(place?.bg || '') ? { ...WATER, bg: place.bg } : WATER;
  const order = [MAIN_SPOT, ...named.keys(), ...Object.keys(WATER_SPOTS)];
  return ids.sort((a, b) => order.indexOf(a) - order.indexOf(b)).map((id) => {
    if (WATER_SPOTS[id]) return { ...water, ...WATER_SPOTS[id] };
    const given = named.get(id);
    return { ...own, id, nameKo: place?.encounters?.landKo || place?.locationKo || place?.nameKo || '', ...given, kind: TREE_SPOTS.includes(id) ? 'headbutt' : 'walk' };
  });
}

/** Why a spot is still closed: letters to meet, a field move to learn, a hidden move or its badge. */
function spotLockKo(db, rs, s, met) {
  if (s.tablets) return '석판 맞추기를 하나라도 끝내면 안농이 깨어나요';
  if (s.letters) return `안농의 글자를 모두 만나면 이어져요 (${met}/${LETTERS})`;
  if (s.fieldMove) return `${withJosa(db?.moves?.[s.fieldMove]?.nameKo || '필드 기술', '을', '를')} 배우면 열려요`;
  const hmKo = db?.rules?.hms?.find((h) => h.id === s.hm)?.nameKo;
  return hmBadgeLockKo(db, rs, s.hm) || `${withJosa(hmKo && hmKo !== s.nameKo ? hmKo : '비전기술', '을', '를')} 얻으면 열려요`;
}

/** The spots of a place for this save: `open`, else why not. Rods not owned yet are left out, and so are the rarer trees (`trees`). */
export function wildSpots(db, place, rs, { trees = false } = {}) {
  const list = entriesNow(db, place, rs);
  const live = new Set(list.map(spotOf));
  return spotsOf(place).filter((s) => live.has(s.id) && (trees || !TREE_SPOTS.slice(1).includes(s.id)) && (!s.item || rs?.devMode === true || rs?.bag?.[s.item] > 0)).map((s) => {
    // The last room of the Maniac Tunnel: the digger gets there once all 26 letters of Unown were met.
    const met = s.letters ? lettersMet(db, rs) : 0;
    const open = rs?.devMode === true || ((!s.hm || hasHM(rs, s.hm, db)) && (!s.fieldMove || Boolean(rs?.fieldMoves?.includes(s.fieldMove))) && (!s.letters || met >= s.letters)
      && (!s.tablets || (rs?.alphRuins?.solved?.length || 0) >= s.tablets));
    const today = list.find((e) => e.daily && spotOf(e) === s.id);
    const swarm = swarmAt(db, place, rs, Date.now());
    const ko = (e) => db.pokedex.species[e.key].nameKo;
    return { ...s, open, todayKo: swarmPools(swarm)[s.id] ? `${ko(swarm)} 대량발생` : today ? `오늘은 ${ko(today)}` : '', lockKo: open ? '' : spotLockKo(db, rs, s, met) };
  });
}

/** The rods that catch something here and are in the bag. */
export const rodSpots = (db, place, rs) => wildSpots(db, place, rs).filter((s) => s.kind === 'rod' && s.open);

/** A place with no ground of its own (a sea, a lake underground): whoever does not choose is out on the water. Null = there is some, or no way onto the water yet. */
const onWater = (place, spots) => (!spotsOf(place).some((s) => s.kind === 'walk' && !s.hm) && !spots.some((s) => s.kind === 'walk' && s.open)
  && spots.find((s) => s.kind === 'surf' && s.open)) || null;

/** The spot the player chose here, or null for "anywhere on foot" (on a sea: the water). Rods are cast by `낚시`, never remembered. */
export function chosenSpot(db, place, rs) {
  const id = rs?.stageProgress?.spot;
  const spots = wildSpots(db, place, rs);
  return (id && spots.find((s) => s.id === id && s.kind !== 'rod' && s.open)) || onWater(place, spots);
}

const pickBy = (list, weight, rng) => {
  let roll = rng() * list.reduce((sum, x) => sum + weight(x), 0);
  for (const x of list) {
    roll -= weight(x);
    if (roll < 0) return x;
  }
  return list.at(-1);
};

/**
 * One wild Pokémon of `place`: `{ mon, spot }`, or null when nothing lives in the open spots.
 * `spotId` looks in that spot only; otherwise one of the open spots on foot, each as likely as the other, or the water where there is no ground.
 */
export function drawWild(db, place, rs, { spotId = null, rng = Math.random } = {}) {
  const all = wildSpots(db, place, rs, { trees: Boolean(spotId) });
  const spots = all.filter((s) => s.open && (spotId ? s.id === spotId : s.kind === 'walk'));
  if (!spots.length && !spotId) spots.push(...[onWater(place, all)].filter(Boolean));
  if (!spots.length) return null;
  const spot = pickBy(spots, () => 1, rng);
  const { key, level } = drawEntry(entriesNow(db, place, rs).filter((e) => spotOf(e) === spot.id), rng);
  return { mon: wildMon(db, place, rs, spot, key, level), spot };
}

/** A species and its level out of `pool`, by the rates. */
function drawEntry(pool, rng) {
  const entry = pickBy(pool, (e) => e.rate, rng);
  const lo = entry.minLv ?? 2;
  const hi = entry.maxLv ?? lo;
  return { key: entry.key, level: lo + Math.floor(rng() * (hi - lo + 1)) };
}

/** Same for a shaking patch: a `hard` one also hides what only the Poké Radar finds. */
export function drawPatch(db, place, rs, spotId, hard, rng = Math.random) {
  const pool = entriesNow(db, place, rs).filter((e) => spotOf(e) === spotId);
  const swap = (hard && place.encounters.radar?.[spotId]) || [];
  return drawEntry(blend(pool, swap.filter((e) => db.pokedex.species[e.key])), rng);
}

export function wildMon(db, place, rs, spot, key, level, opts = {}) {
  const mon = createMon(db, key, level, {
    originRegion: regionOf(db).id,
    metLocation: (spot.kind === 'walk' && spot.nameKo) || place.locationKo || place.nameKo || '야생',
    metLevel: level,
    shinyRolls: shinyRolls(rs),
    ...opts,
  });
  giveWildItem(db, mon, rs);
  // Under the ruins only the letters of the finished tablets are awake.
  const looks = spot.tablets && db.facilities?.alphRuins && rs ? openLetters(db.facilities.alphRuins, rs) : [];
  giveWildLook(mon, looks.length ? { looks } : wildPool(place).find((e) => e.key === mon.key && e.looks && spotOf(e) === spot.id));
  if (rs) seeMon(db, rs, mon);
  return mon;
}

/** `createBattle` options of a wild Pokémon found at `spot`. */
export const wildBattleOpts = ({ mon, spot }, stageId = null) => ({
  kind: 'wild',
  wildMon: mon,
  catchable: true,
  bg: spot?.bg,
  enemyGround: spot?.enemyGround,
  playerGround: spot?.playerGround,
  spotKind: spot?.kind,
  stageId,
});

/** First line of the battle ('' = the usual one). */
export const wildIntroKo = ({ mon, spot }) => (spot?.kind === 'rod' ? `낚아 올린 야생 ${withJosa(mon.nickname, '이', '가')} 나타났다!` : '');
