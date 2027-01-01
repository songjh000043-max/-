/**
 * Wild Pokémon of a place: its grass or cave, the spots beside it, the water (surfing and the three rods).
 * Data: `place.encounters = { targetWins?, landKo?, spots?: [{ id, nameKo, kind, bg?, enemyGround?, playerGround?, hm?, item?, letters?, tablets?, callOnly? }],
 * pool: [{ key, minLv, maxLv, rate, spot?, looks?, championOnly?, daily?, guest?, variant?, season?, via? }], rustle?, emptyKo?, swarms?: [{ key, spot, pool }], radar?: { [spot]: pool } }`
 * on a stage or a town. `rate` is one number, or `[morning, day, night]`. An entry without `spot` lives in the place itself;
 * of the `daily` ones a single species is there each day. `swarms[].pool` and `radar[spot]` are what a mass outbreak and a
 * shaking patch of the Poké Radar change: new rows, and rows with a minus rate for what they push out. `targetWins` makes
 * the place a road (wild Pokémon step in between its trainers); without it they are only met by looking for them.
 * A spot of `kind: 'dive'` is below the water: it has a way down of its own (`다이빙`) and is never searched on foot. Who lives at a
 * `callOnly` spot is not met there at all, only called by name at the point exchange, once the National Pokédex is there.
 * `guest` = came with a GBA cartridge in the DS: on top of the original 100%, and never at the cost of an outbreak or a patch.
 * `variant` = only on that side of the story, `season: ['winter']` = only then. `via` (`rustle` | `ripple`) = it comes out of a patch that
 * stirs: another line to meet it with, its `rate` is a share of the 100% like any other. `rustle` names what stirs there, in place of the
 * grass: `dust` and `shards` of a cave, the `shadow` on a bridge. Those may turn out to be an item (`THINGS`).
 * Pure ES module, no DOM.
 */
import { configOf, hasHM, onSide, regionOf, ownOf, seasonNow } from './region.mjs';
import { shinyRolls } from './charms.mjs';
import { dayNumber, dayPartIndex, SEASON_KO } from './clock.mjs';
import { withJosa } from './josa.mjs';
import { openLetters } from './alph_ruins.mjs';
import { giveWildLook, lettersMet, seeMon, turnLook, UNOWN } from './looks.mjs';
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
  const inSeason = (e) => {
    const season = e.season && seasonNow(db, rs);
    return !season || e.season.includes(season);
  };
  const list = wildPool(place).map((e) => ({ ...e, rate: rateAt(e.rate, part) }))
    .filter((e) => e.rate > 0 && (!e.championOnly || rs?.championCleared) && inGame(e) && onSide(rs, e) && inSeason(e));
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

/**
 * What only this season has, by place of the map (`stageToMapId`): a Pokémon no other season shows there, a coat of the season, a way that is open now
 * (`when.season` of `routeItems`). Places the player has not reached say nothing. Empty where there are no seasons. `{ ko, way?, snow? }`.
 */
export function seasonFinds(db, rs) {
  const out = new Map();
  const season = seasonNow(db, rs);
  if (!season) return out;
  const { world } = db;
  const ko = SEASON_KO[season];
  const only = (list) => list?.length === 1 && list[0] === season;
  for (const stage of db.story?.stages || []) {
    const mapId = world?.stageToMapId?.[stage.id];
    if (!mapId || (!rs.devMode && rs.stageId !== stage.id && !rs.completedStages?.includes(stage.id))) continue;
    const things = world.routeItems?.[stage.id];
    if ([...(things?.field || []), ...(things?.hidden || [])].some((e) => only(e.when?.season))) {
      const snow = season === 'winter';
      out.set(mapId, { way: true, snow, ko: snow ? '겨울에 눈길로 갈 수 있어요' : `${ko}에만 갈 수 있는 곳이 있어요` });
      continue;
    }
    const pool = wildPool(stage).filter((e) => (!e.championOnly || rs.championCleared) && onSide(rs, e));
    const mine = pool.filter((e) => only(e.season));
    const fresh = mine.some((e) => pool.every((o) => o.key !== e.key || only(o.season)));
    if (fresh) out.set(mapId, { ko: `${ko}에만 나오는 포켓몬이 있어요` });
    else if (!out.has(mapId) && mine.some((e) => e.looks)) out.set(mapId, { ko: `${ko}의 모습을 한 포켓몬이 있어요` });
  }
  return out;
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

/** Every spot of a place by its data: `{ id, nameKo, kind: 'walk' | 'surf' | 'rod' | 'dive' | 'headbutt', bg, enemyGround, playerGround }`. */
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
    return { ...own, id, nameKo: place?.encounters?.landKo || place?.locationKo || place?.nameKo || '', ...given, kind: TREE_SPOTS.includes(id) ? 'headbutt' : given?.kind === 'dive' ? 'dive' : 'walk' };
  });
}

/** The way into a spot is open. The last room of the Maniac Tunnel: the digger gets there once all 26 letters of Unown were met. */
const spotOpen = (db, rs, s) => rs?.devMode === true || ((!s.callOnly || hasNationalDex(rs)) && (!s.hm || hasHM(rs, s.hm, db)) && (!s.fieldMove || Boolean(rs?.fieldMoves?.includes(s.fieldMove)))
  && (!s.letters || lettersMet(db, rs) >= s.letters) && (!s.tablets || (rs?.alphRuins?.solved?.length || 0) >= s.tablets));

/** The spots of a place for this save, `open` or not yet. Rods not owned yet are left out, and so are the rarer trees (`trees`). */
export function wildSpots(db, place, rs, { trees = false } = {}) {
  const list = entriesNow(db, place, rs);
  const live = new Set(list.map(spotOf));
  return spotsOf(place).filter((s) => live.has(s.id) && !ownOf(db).spotShut?.(rs, place.id, s.id) && !s.callOnly && (trees || !TREE_SPOTS.slice(1).includes(s.id)) && (!s.item || rs?.devMode === true || rs?.bag?.[s.item] > 0)).map((s) => {
    const open = spotOpen(db, rs, s);
    const today = list.find((e) => e.daily && spotOf(e) === s.id);
    const swarm = swarmAt(db, place, rs, Date.now());
    const ko = (e) => db.pokedex.species[e.key].nameKo;
    return { ...s, open, todayKo: swarmPools(swarm)[s.id] ? `${ko(swarm)} 대량발생` : today ? `오늘은 ${ko(today)}` : '' };
  });
}

/** The rods that catch something here and are in the bag. */
export const rodSpots = (db, place, rs) => wildSpots(db, place, rs).filter((s) => s.kind === 'rod' && s.open);

/**
 * Where `모험하기` leads: every open spot on foot. A place with no ground of its own (a sea, a lake underground) is searched
 * on the water. Empty = no way in yet.
 */
export function searchSpots(db, place, rs) {
  const spots = wildSpots(db, place, rs).filter((s) => s.open);
  const land = spots.filter((s) => s.kind === 'walk');
  return land.length || spotsOf(place).some((s) => s.kind === 'walk' && !s.hm && !s.callOnly) ? land : spots.filter((s) => s.kind === 'surf');
}

const pickBy = (list, weight, rng) => {
  let roll = rng() * list.reduce((sum, x) => sum + weight(x), 0);
  for (const x of list) {
    roll -= weight(x);
    if (roll < 0) return x;
  }
  return list.at(-1);
};

const GEMS = Object.freeze(['fire', 'water', 'electric', 'grass', 'ice', 'fighting', 'poison', 'ground', 'flying', 'psychic', 'bug', 'rock', 'ghost', 'dragon', 'dark', 'steel', 'normal'].map((type) => `${type}-gem`));
const STONES = Object.freeze(['sun-stone', 'moon-stone', 'fire-stone', 'thunder-stone', 'water-stone', 'leaf-stone', 'shiny-stone', 'dusk-stone', 'dawn-stone', 'oval-stone']);
const FEATHERS = Object.freeze(['health-wing', 'muscle-wing', 'resist-wing', 'genius-wing', 'clever-wing', 'swift-wing']);
/** What lies where something stirred: how often that is a thing and no Pokémon, and `[share, one of these]`. As in the original games. */
const THINGS = Object.freeze({
  dust: Object.freeze({ share: 0.6, lots: [[85, GEMS], [10, STONES], [5, ['everstone']]] }),
  shards: Object.freeze({ share: 0.6, lots: [[100, ['red-shard', 'blue-shard', 'yellow-shard', 'green-shard']]] }),
  shadow: Object.freeze({ share: 0.8, lots: [[90, FEATHERS], [10, ['pretty-wing']]] }),
});

/** Something stirs in `pool`, and it is a thing: its slug, else null. Draws nothing where the place has none to give. */
function thingAmong(place, pool, rng) {
  const { share, lots } = THINGS[place.encounters.rustle] || {};
  if (!share) return null;
  const sum = (list) => list.reduce((n, e) => n + e.rate, 0);
  if (rng() * sum(pool) >= sum(pool.filter((e) => e.via === 'rustle')) * share) return null;
  const [, slugs] = pickBy(lots, ([part]) => part, rng);
  return slugs[Math.floor(rng() * slugs.length)];
}
const leaveThings = (place, pool) => {
  const share = THINGS[place.encounters.rustle]?.share;
  return share ? pool.map((e) => (e.via === 'rustle' ? { ...e, rate: e.rate * (1 - share) } : e)) : pool;
};

/**
 * One wild Pokémon of `place`: `{ mon, spot }`, or null when nothing lives in the open spots.
 * `spotId` looks in that spot only; otherwise in one of `searchSpots`, each as likely as the other. An outbreak draws
 * the search to its own spot three times out of four. `unseen`: nobody can tell what it is, so it stays out of the Pokédex.
 * `via` is named where it came out of something that stirred. With `items` that can be a thing instead: `{ item, via, spot }`, not in the bag yet.
 */
export function drawWild(db, place, rs, { spotId = null, rng = Math.random, unseen = false, items = false } = {}) {
  const spots = spotId ? wildSpots(db, place, rs, { trees: true }).filter((s) => s.open && s.id === spotId) : searchSpots(db, place, rs);
  if (!spots.length) return null;
  const outbreak = swarmPools(swarmAt(db, place, rs, Date.now()));
  const spot = pickBy(spots, (s) => (outbreak[s.id] ? Math.max(1, 3 * (spots.length - 1)) : 1), rng);
  const pool = entriesNow(db, place, rs).filter((e) => spotOf(e) === spot.id);
  const item = items ? thingAmong(place, pool, rng) : null;
  if (item) return { item, via: place.encounters.rustle, spot };
  const { key, level, looks, via } = drawEntry(items ? leaveThings(place, pool) : pool, rng);
  return { mon: wildMon(db, place, rs, spot, key, level, { looks, unseen }), spot, ...(via ? { via: via === 'rustle' ? place.encounters.rustle || via : via } : {}) };
}

/** A species, its level, the looks and the `via` of its entry out of `pool`, by the rates. */
function drawEntry(pool, rng) {
  const entry = pickBy(pool, (e) => e.rate, rng);
  const lo = entry.minLv ?? 2;
  const hi = entry.maxLv ?? lo;
  return { key: entry.key, level: lo + Math.floor(rng() * (hi - lo + 1)), ...(entry.looks ? { looks: entry.looks } : {}), ...(entry.via ? { via: entry.via } : {}) };
}

/** Same for a shaking patch: a `hard` one also hides what only the Poké Radar finds. */
export function drawPatch(db, place, rs, spotId, hard, rng = Math.random) {
  const pool = entriesNow(db, place, rs).filter((e) => spotOf(e) === spotId);
  const swap = (hard && place.encounters.radar?.[spotId]) || [];
  return drawEntry(blend(pool, swap.filter((e) => db.pokedex.species[e.key])), rng);
}

/** `looks`: those of the entry that was drawn, where a species has several entries here; else those of its first one at the spot. */
export function wildMon(db, place, rs, spot, key, level, { looks: own = null, unseen = false, ...opts } = {}) {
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
  giveWildLook(mon, looks.length ? { looks } : own ? { looks: own } : wildPool(place).find((e) => e.key === mon.key && e.looks && spotOf(e) === spot.id));
  turnLook(db, mon, seasonNow(db, rs));
  if (rs && !unseen) seeMon(db, rs, mon);
  return mon;
}

/**
 * Everybody who lives in `places` at any hour, where the player can get to: one row a species `{ key, place, spot, entries, minLv, maxLv }`,
 * of the place where it is the strongest. Trees, Unown and legends are left out.
 */
export function wildFolk(db, places, rs) {
  const best = new Map();
  for (const place of places) {
    const pool = wildPool(place).filter((e) => (!e.championOnly || rs?.championCleared) && onSide(rs, e));
    for (const spot of spotsOf(place)) {
      if (spot.kind === 'headbutt' || (spot.item && !(rs?.devMode === true || rs?.bag?.[spot.item] > 0)) || !spotOpen(db, rs, spot)) continue;
      const here = pool.filter((e) => spotOf(e) === spot.id);
      for (const key of new Set(here.map((e) => String(e.key)))) {
        const species = db.pokedex.species[key];
        if (!species || key === UNOWN || species.isLegendary || species.isMythical) continue;
        const entries = here.filter((e) => String(e.key) === key).map((e) => ({ ...e, rate: 1 }));
        const lows = entries.map((e) => e.minLv ?? 2);
        const maxLv = Math.max(...entries.map((e, i) => e.maxLv ?? lows[i]));
        if (!(best.get(key)?.maxLv >= maxLv)) best.set(key, { key, place, spot, entries, minLv: Math.min(...lows), maxLv });
      }
    }
  }
  return [...best.values()];
}

/** So many IVs of a called Pokémon are 31 for sure ("3V"). */
export const callIvs = (db) => db.rules.pointShop?.callIvs ?? 3;

/** With `config.navCall`, a species caught before answers the call this far above the strongest one of its spot. */
const NAV_LEVELS = 3;

/** One of its egg moves in the last slot, drawn from those it does not know yet. */
function giveEggMove(db, mon, rng) {
  const known = mon.moves.map((m) => m.slug);
  const eggs = (db.pokedex.species[mon.key]?.eggMoves || []).filter((slug) => db.moves?.[slug] && !known.includes(slug));
  if (!eggs.length) return;
  const slug = eggs[Math.floor(rng() * eggs.length)];
  const pp = db.moves[slug].pp ?? 5;
  mon.moves[Math.min(3, mon.moves.length)] = { slug, pp, maxPp: pp };
}

/** The Pokémon that answers the call: `{ mon, spot }` for a row of `wildFolk`, with its hidden ability where the species has one. */
export function callWild(db, rs, { key, place, spot, entries }, rng = Math.random) {
  const ability = db.pokedex.species[key]?.hiddenAbility;
  const stats = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
  const best = Array.from({ length: callIvs(db) }, () => stats.splice(Math.floor(rng() * stats.length), 1)[0]);
  const nav = configOf(db).navCall === true;
  const top = nav && rs?.pokedexCaught?.includes(String(key)) ? Math.min(100, Math.max(...entries.map((e) => e.maxLv ?? e.minLv ?? 2)) + NAV_LEVELS) : null;
  const mon = wildMon(db, place, rs, spot, key, top ?? drawEntry(entries, rng).level, {
    ivs: Object.fromEntries(best.map((s) => [s, 31])), ...(ability ? { ability } : {}),
  });
  if (nav) giveEggMove(db, mon, rng);
  return { mon, spot };
}

const DISGUISE_KO = Object.freeze({ ghost: '유령' });

/** `createBattle` options of a wild Pokémon found at `spot`. In a `disguise` it goes by the name of what it looks like. */
export const wildBattleOpts = ({ mon, spot, disguise = null }, stageId = null) => ({
  kind: 'wild',
  wildMon: disguise ? { ...mon, nickname: DISGUISE_KO[disguise.as] } : mon,
  ...(disguise ? { disguise } : {}),
  catchable: true,
  bg: spot?.bg,
  enemyGround: spot?.enemyGround,
  playerGround: spot?.playerGround,
  spotKind: spot?.kind,
  stageId,
});

/** What is seen before anybody knows what it is. */
export const VIA_KO = Object.freeze({ rustle: '풀숲이 크게 흔들려요!', dust: '먼지구름이 일어요!', shards: '먼지구름이 일어요!', shadow: '커다란 그림자가 지나가요!', ripple: '물결이 일어요!' });

/** First line of the battle ('' = the usual one). */
export function wildIntroKo({ mon, spot, via }) {
  const comes = `야생 ${withJosa(mon.nickname, '이', '가')} 나타났다!`;
  const line = spot?.kind === 'rod' ? `낚아 올린 ${comes}` : via ? comes : '';
  return via ? `${VIA_KO[via]} ${line}` : line;
}
