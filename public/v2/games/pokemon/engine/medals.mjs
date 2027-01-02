/**
 * The Medal Rally: medals for what the player did anyway, handed over at the office of the big city. Pure, no DOM, no clock, no dice.
 * Data: `db.facilities.medals = { openAfter, stage, groups, ranks, who, say, list: [[id, nameKo, descKo, group, rule, need]] }`.
 *   watch  the places (`mapId`) some of the counts ask about
 *   rule   a word of `RULES`, with what it asks about behind a colon (`tower:black`); `count:<name>` reads what is counted below
 * Most rules read records the save has already, so medals of the time before the office are all there on the first visit. Only what nothing else
 * remembers is counted, in `rs.<region>.medalCounts`: by whoever does it (`bumpMedal`), or by looking at the save twice (`watchMedals`).
 * `rs.<region>.medals` = the ids handed over.
 */
import { regionOf, seasonNow } from './region.mjs';
import { facilitiesOf } from './town_services.mjs';

const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const sizeOf = (v) => (Array.isArray(v) ? v.length : 0);
const has = (list, id) => Array.isArray(list) && list.includes(id);
export const medalData = (db) => facilitiesOf(db)?.medals || null;

/** The region's corner of the save with the two fields of the medals. */
function cornerOf(db, rs) {
  const { id } = regionOf(db);
  if (!isObj(rs[id])) rs[id] = {};
  const own = rs[id];
  if (!Array.isArray(own.medals)) own.medals = [];
  if (!isObj(own.medalCounts)) own.medalCounts = {};
  return own;
}

/** `n` more of what is counted under `key`. */
export function bumpMedal(db, rs, key, n = 1) {
  const more = Math.floor(Number(n) || 0);
  if (more <= 0) return;
  const { medalCounts } = cornerOf(db, rs);
  medalCounts[key] = (Number(medalCounts[key]) || 0) + more;
}

/* ---------------- the rules ---------------- */

const typesOf = (db, key) => db.pokedex?.species?.[String(key)]?.types || [];
const mons = (rs) => [...(rs.party || []), ...(rs.boxes || []).flat()].filter((m) => m && !m.isEgg);
const caughtSet = (rs) => new Set((rs.pokedexCaught || []).map(String));

/** The species of the regional Pokédex nobody has to have (given out later) left out. */
function dexKeys(db) {
  const spared = new Set((db.world?.config?.dexCompleteExempt || []).map(String));
  return (db.pokedex?.dexes?.[regionOf(db).id] || []).map(String).filter((key) => !spared.has(key));
}
const dexGot = (db, rs, keys) => {
  const got = caughtSet(rs);
  return keys.length > 0 && keys.every((key) => got.has(key)) ? 1 : 0;
};

/** How often the League was won with nothing but one type (`league_fire`), or one single Pokémon (`league_solo`): the hall remembers every party. */
function leagueWins(db, rs, what) {
  const teams = (rs.hallOfFame || []).map((win) => win?.party || []).filter((party) => party.length);
  return teams.filter((party) => (what === 'solo' ? party.length === 1 : party.every((m) => typesOf(db, m.key).includes(what)))).length;
}

/** Trainers of one of the lists of `db.rematches` that were beaten. */
function wonOf(db, rs, name) {
  const list = db.rematches?.[name];
  const ids = new Set((Array.isArray(list) ? list : [list]).flatMap((part) => (part?.teams || []).map((t) => t.id)));
  return [...ids].filter((id) => rs.trainerWins?.[id] != null).length;
}

const placeSeen = (db, rs, stage) => has(rs.completedStages, stage) || rs.stageId === stage || has(rs.visitedLocations, db.world?.stageToMapId?.[stage]);

const RULES = Object.freeze({
  start: () => 1,
  medals: (db, rs, own) => own.medals.length,
  group: (db, rs, own, arg) => medalData(db).list.filter(([id, , , group, rule]) => group === Number(arg) && rule !== `group:${arg}` && own.medals.includes(String(id))).length,
  count: (db, rs, own, arg) => (arg.startsWith('league_') ? leagueWins(db, rs, arg.slice(7)) : Number(own.medalCounts[arg]) || 0),
  stages: (db, rs) => sizeOf(rs.completedStages),
  stage: (db, rs, own, arg) => (has(rs.completedStages, arg) ? 1 : 0),
  places: (db, rs) => sizeOf(rs.visitedLocations),
  place: (db, rs, own, arg) => (placeSeen(db, rs, arg) ? 1 : 0),
  placesOf: (db, rs, own, arg) => arg.split('|').filter((stage) => placeSeen(db, rs, stage)).length,
  hidden: (db, rs) => sizeOf(rs.collectedHiddenItems),
  picked: (db, rs) => sizeOf(rs.collectedItems),
  seen: (db, rs) => sizeOf(rs.pokedexSeen),
  caught: (db, rs) => caughtSet(rs).size,
  type: (db, rs, own, arg) => dexGot(db, rs, dexKeys(db).filter((key) => typesOf(db, key).includes(arg))),
  dex: (db, rs) => dexGot(db, rs, dexKeys(db)),
  national: (db, rs) => caughtSet(rs).size,
  boxed: (db, rs) => (rs.boxes || []).flat().filter((m) => m && !m.isEgg).length,
  hollows: (db, rs, own) => Object.keys(own.hiddenHollows || {}).length,
  have: (db, rs, own, arg) => {
    const got = caughtSet(rs);
    return arg.split('|').some((key) => got.has(key)) ? 1 : 0;
  },
  shiny: (db, rs) => (mons(rs).some((m) => m.shiny) ? 1 : 0),
  pokerus: (db, rs) => (mons(rs).some((m) => m.pokerus) ? 1 : 0),
  ruins: (db, rs, own) => sizeOf(own.abyssal?.floors),
  subway: (db, rs) => Number(rs.frontier?.best?.subway) || 0,
  wonOf: (db, rs, own, arg) => wonOf(db, rs, arg),
  cup: (db, rs, own, arg) => Number(own.pwt?.wins?.[arg]) || 0,
  cups: (db, rs, own, arg) => Object.entries(own.pwt?.wins || {}).filter(([id, n]) => id.startsWith(`${arg}:`) && n > 0).length,
  tower: (db, rs, own, arg) => Number(own.tower?.[arg]) || 0,
  avenueName: (db, rs, own) => (own.joinAvenue?.nameKo ? 1 : 0),
  movie: (db, rs, own) => (own.pokestarDone ? 1 : 0),
  /** The story window shows all of them in a row. */
  scenes: (db, rs, own) => {
    const { stage, scenes } = facilitiesOf(db)?.memoryLink || {};
    return stage && has(rs.completedStages, stage) ? scenes.length : sizeOf(own.memoryLink?.scenes);
  },
});
export const RULE_NAMES = Object.freeze(Object.keys(RULES));

/** How far a rule has come, as a number to hold against `need`. */
function valueOf(db, rs, own, rule) {
  const at = rule.indexOf(':');
  const [name, arg] = at < 0 ? [rule, ''] : [rule.slice(0, at), rule.slice(at + 1)];
  return RULES[name] ? Number(RULES[name](db, rs, own, arg)) || 0 : 0;
}

/* ---------------- the list and the office ---------------- */

/** Every medal: `{ id, nameKo, descKo, group, have, need, state }`, state `got` (handed over) | `ready` (waits at the office) | `open`. */
export function medalRows(db, rs) {
  const own = cornerOf(db, rs);
  return (medalData(db)?.list || []).map(([id, nameKo, descKo, group, rule, need]) => {
    const got = own.medals.includes(String(id));
    const have = got ? need : Math.min(need, valueOf(db, rs, own, rule));
    return { id: String(id), nameKo, descKo, group, have, need, state: got ? 'got' : have >= need ? 'ready' : 'open' };
  });
}

/** `{ got, total, ready }` for the head of the window. */
export function medalCount(db, rs) {
  const rows = medalRows(db, rs);
  return { got: rows.filter((r) => r.state === 'got').length, total: rows.length, ready: rows.filter((r) => r.state === 'ready').length };
}

/** The rank by medals handed over, a fifth of all of them each (`ranks`). */
export function medalRank(db, rs) {
  const { ranks } = medalData(db);
  const { got, total } = medalCount(db, rs);
  return ranks[Math.min(ranks.length - 1, Math.floor((got * ranks.length) / total))];
}

/** The office hands over everything that waits. Medals for medals follow at once. Returns the rows, oldest first. */
export function claimMedals(db, rs) {
  const own = cornerOf(db, rs);
  const out = [];
  for (;;) {
    const ready = medalRows(db, rs).filter((r) => r.state === 'ready');
    if (!ready.length) return out;
    for (const row of ready) {
      own.medals.push(row.id);
      out.push({ ...row, state: 'got' });
    }
  }
}

/* ---------------- what nothing else remembers ---------------- */

const DRINKS = Object.freeze(['fresh-water', 'soda-pop', 'lemonade', 'moomoo-milk']);
const BALL = 'poke-ball';

const bagSum = (bag) => Object.values(bag || {}).reduce((sum, n) => sum + (Number(n) || 0), 0);
const hurt = (m) => !m.isEgg && (m.hp < (m.stats?.hp ?? m.maxHp ?? m.hp) || Boolean(m.status));

/** What `watchMedals` holds the save against the next time. */
function lookAt(db, rs) {
  const party = (rs.party || []).filter(Boolean);
  return {
    rs,
    place: rs.currentFlyId || db.world?.stageToMapId?.[rs.stageId] || rs.stageId || '',
    money: Number(rs.money) || 0,
    bag: bagSum(rs.bag),
    drinks: DRINKS.reduce((sum, slug) => sum + (Number(rs.bag?.[slug]) || 0), 0),
    balls: Number(rs.bag?.[BALL]) || 0,
    hidden: sizeOf(rs.collectedHiddenItems),
    bp: Number(rs.frontier?.bp) || 0,
    train: Boolean(rs.frontier?.run),
    fighting: Boolean(rs.activeBattle),
    hurt: party.some(hurt),
    kept: [...(rs.daycare?.slots || []), ...(rs.daycareSecond?.slots || [])].map((s) => s?.mon?.uid).filter(Boolean),
    eggs: new Set(party.filter((m) => m.isEgg).map((m) => m.uid)),
    mons: new Map(party.filter((m) => !m.isEgg).map((m) => [m.uid, { key: String(m.key), name: m.nickname, exp: Number(m.exp) || 0 }])),
  };
}

const evolvedTo = (db, from, to) => from !== to && (db.pokedex?.species?.[from]?.evolutions || []).some((e) => String(e.toKey) === to);

/**
 * Called after every redraw: holds the save against how it looked before (`was`, null the first time) and counts the difference. Returns how it
 * looks now. Nothing is counted in dev mode, nor between two saves.
 */
export function watchMedals(db, rs, was = null) {
  const now = lookAt(db, rs);
  if (!was || was.rs !== rs || rs.devMode) return now;
  const count = (key, n = 1) => bumpMedal(db, rs, key, n);
  const spots = medalData(db)?.watch || {};
  if (now.place !== was.place && was.place) {
    count('walk');
    if (rs.bag?.bicycle > 0) count('bike');
    const isTown = (place) => (db.world?.towns || []).some((t) => t.mapId === place);
    if (has(rs.hms, 'fly') && isTown(now.place) && isTown(was.place)) count('fly');
    if (now.place === spots.home && sizeOf(rs.badges) > 0) count('home');
    if (now.place === spots.rail) count('anville');
    if (now.place === spots.tube) count('tube');
  }
  if (now.place === spots.snow && !rs[regionOf(db).id]?.medalCounts?.winter && seasonNow(db, rs) === 'winter') count('winter');
  if (now.hidden > was.hidden) {
    count('walk');
    count('look');
  }
  if (!now.fighting && !was.fighting) {
    const spent = was.money - now.money;
    if (spent > 0 && now.bag > was.bag) {
      count('shop');
      count('spent', spent);
      count('drink', now.drinks - was.drinks);
      if (now.balls - was.balls >= 10) count('ten');
    }
    if (was.hurt && !now.hurt && now.bag >= was.bag) count('rest');
  }
  count('bp', now.bp - was.bp);
  if (now.train && !was.train) count('subway');
  count('daycare', now.kept.filter((uid) => !was.kept.includes(uid)).length);
  for (const [uid, mon] of now.mons) {
    const before = was.mons.get(uid);
    if (!before) {
      if (was.eggs.has(uid)) count('hatch');
      continue;
    }
    count('exp', mon.exp - before.exp);
    if (evolvedTo(db, before.key, mon.key)) count('evolve');
    else if (mon.key === before.key && mon.name !== before.name) count('name');
  }
  return now;
}
