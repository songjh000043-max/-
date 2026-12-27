/**
 * Great Marsh Safari Game (Platinum): six areas, a daily rare Pokémon in each, Safari Balls, bait and mud.
 * Pure ES module, no DOM. Chance and time come in as `rng` / `now`.
 * It sits in an import cycle with state.mjs, so state / battle imports are used inside functions only.
 *
 * The other kind of Safari Zone (`<region>_safari.json`, last part of this file) is made of areas the player lays out: six of twelve,
 * no counted steps and no rare Pokémon of the day. A save that has such a zone carries `safari.layout`; one of the marsh never does.
 *
 * With `rules.fixed` the areas lie where the data puts them, joined by `exits`: nothing to lay out and no tasks, but every search is
 * counted (`rules.steps`). Such a save carries `safari.fixed` too.
 */
import { shinyRolls } from './charms.mjs';
import { DAY_PARTS, dayPartIndex, timedScene } from './clock.mjs';
import { createMon, giveWildItem } from './pokemon.mjs';
import { withJosa } from './josa.mjs';
import { configOf, dexOrderOf, hasFeature, hasHM, regionOf } from './region.mjs';
import { FIRST } from './migrate.mjs';
import { catchMon, seeMon } from './looks.mjs';
import { boxedLine, brokeFreeLine, storeCaughtMon } from './battle.mjs';

export const SAFARI_FEE = 500;
export const SAFARI_SCOPE_FEE = 100;
export const SAFARI_BALLS = 30;
export const SAFARI_STEPS = 30;
/** Chance that a search in the grass meets the area's rare Pokémon of the day: it stands in for two 5% Wooper slots. */
export const SAFARI_RARE_RATE = 0.1;
const RARE_FROM = '194';
export const SAFARI_PLACE = '대습초원';
/** Its name in this region (`config.safari.placeKo`). */
export const safariPlace = (db) => configOf(db).safari?.placeKo || SAFARI_PLACE;

/** Platinum's grass tables of areas 1–6: `[species key, %, lowest level, highest level]` 
 * `%` is one number, or `[morning, day, night]` where the hour matters (engine/clock.mjs). Arbok came with a FireRed cartridge
 * in the DS (the two 4% slots); here it simply lives there, on top of the 100%. */
export const SAFARI_ZONES = Object.freeze([
  [['194', 40, 28, 30], ['400', 20, 28, 28], ['357', [20, 20, 0], 28, 30], ['195', 10, 30, 30], ['193', 5, 30, 31], ['114', 5, 30, 31], ['164', [0, 0, 20], 28, 30], ['24', 8, 30, 30]],
  [['194', 40, 28, 30], ['400', 20, 28, 28], ['357', [20, 20, 0], 28, 30], ['195', 10, 30, 30], ['193', 5, 30, 31], ['114', 5, 30, 31], ['164', [0, 0, 20], 28, 30], ['24', 8, 30, 30]],
  [['194', 30, 27, 29], ['400', [30, 30, 20], 27, 28], ['114', [25, 25, 15], 27, 30], ['195', 10, 29, 29], ['193', 5, 29, 30], ['164', [0, 0, 10], 28, 28], ['163', [0, 0, 10], 27, 27], ['24', 8, 29, 29]],
  [['194', 30, 27, 29], ['400', [30, 30, 20], 27, 28], ['114', [25, 25, 15], 27, 30], ['195', 10, 29, 29], ['193', 5, 29, 30], ['164', [0, 0, 10], 28, 28], ['163', [0, 0, 10], 27, 27], ['24', 8, 29, 29]],
  [['194', 30, 26, 28], ['400', [30, 30, 20], 26, 27], ['193', [25, 25, 15], 26, 29], ['195', 10, 28, 28], ['114', 5, 28, 29], ['163', [0, 0, 20], 26, 27], ['24', 8, 28, 28]],
  [['194', 30, 26, 28], ['400', [30, 30, 20], 26, 27], ['193', [25, 25, 15], 26, 29], ['195', 10, 28, 28], ['114', 5, 28, 29], ['163', [0, 0, 20], 26, 27], ['24', 8, 28, 28]],
]);

/** Water of the marsh, the same in all six areas; the same rows as `SAFARI_ZONES`. */
export const SAFARI_WATER = Object.freeze({
  surf: [['194', 90, 20, 30], ['195', 10, 20, 40]],
  old: [['129', 100, 3, 15]],
  good: [['129', 65, 10, 25], ['339', 35, 10, 25]],
  super: [['130', 60, 30, 55], ['318', 35, 30, 55], ['340', 5, 20, 50]],
});

/** Ways to look for Pokémon besides the grass, and what each one needs. */
export const SAFARI_SPOTS = Object.freeze([
  { id: 'surf', nameKo: '파도타기', hm: 'surf' },
  { id: 'old', nameKo: '낡은낚싯대', item: 'old-rod' },
  { id: 'good', nameKo: '좋은낚싯대', item: 'good-rod' },
  { id: 'super', nameKo: '대단한낚싯대', item: 'super-rod' },
]);

/** Yanma, Skorupi, Croagunk, Carnivine, Tropius, Tangela: one per area, dealt anew every day. */
export const SAFARI_RARES = Object.freeze(['193', '451', '453', '455', '357', '114']);
/** The list that takes over with the National Pokédex, `[species key, how often Platinum's own list has it]` (Quagsire, always here, left out). */
export const SAFARI_RARES_NATIONAL = Object.freeze([
  ['451', 5], ['453', 4], ['455', 3], ['46', 2], ['102', 2], ['115', 2], ['285', 2], ['316', 2], ['352', 2], ['452', 2],
  ['114', 1], ['193', 1], ['357', 1], ['454', 1],
]);
const ALL_RARES = Object.freeze([...new Set([...SAFARI_RARES, ...SAFARI_RARES_NATIONAL.map(([key]) => key)])]);

/** Levels of the two Wooper slots it stands in for, by area. */
const RARE_LEVELS = [[28, 30], [28, 30], [28, 29], [28, 29], [27, 28], [27, 28]];

const rateAt = (rate, part) => (Array.isArray(rate) ? rate[part] : rate);
/** Parts of the day (`DAY_PARTS` indexes) with a chance above 0. */
const partsOf = (rate) => DAY_PARTS.map((_, i) => i).filter((i) => rateAt(rate, i) > 0);

/**
 * Where each species lives, for the Pokédex: `[{ key, spot, zones, minLv, maxLv, rare, when?, national? }]` (`spot` '' = grass,
 * `when` = the `DAY_PARTS` indexes it comes out in, left out when that is always; `national` = only with the National Pokédex).
 */
export function safariHabitats(db = null) {
  if (hasSafariAreas(db)) return areaHabitats(db);
  const out = [];
  const add = (key, spot, zone, minLv, maxLv, rare = false, when = partsOf(1)) => {
    const row = out.find((r) => r.key === key && r.spot === spot && r.rare === rare && String(r.when || partsOf(1)) === String(when));
    if (!row) out.push({ key, spot, zones: [zone], minLv, maxLv, rare, ...(when.length < DAY_PARTS.length && { when }) });
    else Object.assign(row, { zones: [...row.zones, zone], minLv: Math.min(row.minLv, minLv), maxLv: Math.max(row.maxLv, maxLv) });
  };
  SAFARI_ZONES.forEach((pool, i) => {
    for (const [key, rate, lo, hi] of pool) add(key, '', i + 1, lo, hi, false, partsOf(rate));
    for (const { id } of SAFARI_SPOTS) for (const [key, , lo, hi] of SAFARI_WATER[id]) add(key, id, i + 1, lo, hi);
    for (const key of ALL_RARES) add(key, '', i + 1, ...RARE_LEVELS[i], true);
  });
  return out.map((r) => (r.rare && !SAFARI_RARES.includes(r.key) ? { ...r, national: true } : r));
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const count = (v, max) => clamp(Math.floor(Number(v) || 0), 0, max);
const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

export function normalizeSafari(raw) {
  const r = isObject(raw) ? raw : {};
  const rares = (Array.isArray(r.dailyRareByZone) ? r.dailyRareByZone : []).map(String);
  const balls = count(r.balls, SAFARI_BALLS);
  const active = r.active === true;
  const areas = normalizeAreas(r);
  return {
    active,
    zone: clamp(Math.floor(Number(r.zone) || 1), 1, (areas?.fixed && areas.layout.length) || SAFARI_ZONES.length),
    balls: active ? balls : 0,
    steps: active ? count(r.steps, SAFARI_STEPS) : 0,
    dailySeed: typeof r.dailySeed === 'string' ? r.dailySeed : '',
    dailyRareByZone: rares.length === SAFARI_ZONES.length && rares.every((k) => ALL_RARES.includes(k)) ? rares : [],
    scopeUses: count(r.scopeUses, 9999),
    /** Areas whose rare Pokémon was seen through the binoculars today. */
    scopeZones: [...new Set((Array.isArray(r.scopeZones) ? r.scopeZones : []).filter((z) => Number.isInteger(z) && z >= 1 && z <= SAFARI_ZONES.length))],
    caughtKeys: Array.isArray(r.caughtKeys) ? r.caughtKeys.map(String) : [],
    /** Stage the game was entered from: a jump elsewhere (dev mode) ends it. */
    stageId: typeof r.stageId === 'string' ? r.stageId : null,
    /** Developer mode switch: balls and steps never run out. */
    unlimited: r.unlimited !== false,
    ...areas,
  };
}

function safariOf(rs) {
  if (!isObject(rs.safari)) rs.safari = normalizeSafari();
  return rs.safari;
}

export function safariDateStamp(now = Date.now()) {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Shuffled rare list, a different one in each area; the same `seed` text always deals the same areas. */
export function safariDailyRares(seed, national = false) {
  let h = 2166136261;
  for (const ch of String(seed)) h = Math.imul(h ^ ch.codePointAt(0), 16777619) >>> 0;
  const next = () => {
    h = (h + 0x6d2b79f5) >>> 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out = national ? SAFARI_RARES_NATIONAL.flatMap(([key, n]) => Array(n).fill(key)) : [...SAFARI_RARES];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return [...new Set(out)].slice(0, SAFARI_ZONES.length);
}

/** Deals today's rare Pokémon when the date changed or the National Pokédex came. True when something changed. */
export function syncSafariDay(rs, now = Date.now()) {
  const s = safariOf(rs);
  const today = `${safariDateStamp(now)}${rs.nationalDex ? '+' : ''}`;
  if (s.dailySeed === today && s.dailyRareByZone.length === SAFARI_ZONES.length) return false;
  s.dailySeed = today;
  s.dailyRareByZone = safariDailyRares(today, Boolean(rs.nationalDex));
  s.scopeUses = 0;
  s.scopeZones = [];
  return true;
}

/** Developer mode: another deal for today. */
export function rerollSafariRares(rs, { now = Date.now(), rng = Math.random } = {}) {
  syncSafariDay(rs, now);
  const s = safariOf(rs);
  const before = s.dailyRareByZone.join();
  for (let i = 0; i < 20 && s.dailyRareByZone.join() === before; i += 1) {
    s.dailyRareByZone = safariDailyRares(`${s.dailySeed}|${rng()}`, Boolean(rs.nationalDex));
  }
  s.scopeZones = [];
}

export const safariRunning = (rs) => rs?.safari?.active === true && rs.safari.stageId === rs.stageId;
export const safariUnlimited = (rs) => rs?.devMode === true && rs.safari?.unlimited !== false;
const isFree = (rs) => rs?.devMode === true;

function pay(rs, fee) {
  if (isFree(rs)) return true;
  if ((rs.money || 0) < fee) return false;
  rs.money -= fee;
  return true;
}

const POOR = '돈이 모자라요.';

export function enterSafari(rs, { now = Date.now() } = {}) {
  if (safariRunning(rs)) return { ok: false, reason: '이미 사파리 게임 중이에요.' };
  if (rs.activeBattle && !rs.activeBattle.outcome) return { ok: false, reason: '배틀 중에는 들어갈 수 없어요.' };
  if (!pay(rs, SAFARI_FEE)) return { ok: false, reason: POOR };
  syncSafariDay(rs, now);
  Object.assign(safariOf(rs), {
    active: true, zone: 1, balls: SAFARI_BALLS, steps: SAFARI_STEPS, caughtKeys: [], stageId: rs.stageId ?? null,
  });
  return { ok: true };
}

/** Why the game is over: `'balls' | 'steps' | ''`. */
export function safariOver(rs) {
  if (!rs?.safari?.active || safariUnlimited(rs)) return '';
  if (rs.safari.balls <= 0) return 'balls';
  return countsSteps(rs) && rs.safari.steps <= 0 ? 'steps' : '';
}

/** Ends the game: the balls left are handed back. Returns what was caught this time. */
export function leaveSafari(rs) {
  const s = safariOf(rs);
  const out = { caughtKeys: [...s.caughtKeys], ballsLeft: s.balls };
  Object.assign(s, { active: false, zone: 1, balls: 0, steps: 0, caughtKeys: [], stageId: null });
  if (rs.bag) delete rs.bag['safari-ball'];
  if (hasLayout(rs)) countGame(s);
  return out;
}

/** `free` = walking on costs nothing here, whatever a search does. */
function takeStep(rs, free = false) {
  if (!safariRunning(rs)) return { ok: false, reason: '사파리 게임 중이 아니에요.' };
  if (rs.activeBattle && !rs.activeBattle.outcome) return { ok: false, reason: '배틀 중이에요.' };
  if (safariOver(rs)) return { ok: false, reason: '사파리 게임이 끝났어요.' };
  if (!free && !safariUnlimited(rs) && countsSteps(rs)) rs.safari.steps -= 1;
  return { ok: true };
}

/** Is there a way from the area the player is in to the one on `zone`? Only a zone with fixed areas has any that are not joined. */
export function safariWayTo(db, rs, zone) {
  if (!isFixed(rs)) return true;
  return Boolean(safariAreaAt(db, rs)?.exits.includes(rs.safari.layout[zone - 1]));
}

export function moveSafariZone(rs, zone, db = null) {
  const last = isFixed(rs) ? rs.safari.layout.length : SAFARI_ZONES.length;
  if (!Number.isInteger(zone) || zone < 1 || zone > last || zone === rs.safari?.zone) return { ok: false };
  if (!safariWayTo(db, rs, zone)) return { ok: false, reason: '여기에서는 바로 갈 수 없어요.' };
  const res = takeStep(rs, isFixed(rs));
  if (res.ok) rs.safari.zone = zone;
  return res;
}

/** The water spots the player can use now: Surf learnt, rods in the bag. */
export const safariSpots = (rs) => SAFARI_SPOTS.filter((s) => rs?.devMode === true
  || (s.hm ? hasHM(rs, s.hm) : rs?.bag?.[s.item] > 0));

/** The rolls of one throw: four shakes and whether it runs. */
const THROW_ROLLS = 5;
const drawRolls = (rng) => Array.from({ length: THROW_ROLLS }, () => rng());

/** One step through the marsh: always meets a wild Pokémon of the area, in the grass or at a water `spot`. */
export function searchSafari(db, rs, { now = Date.now(), rng = Math.random, spot = '' } = {}) {
  if (spot && !safariSpots(rs).some((s) => s.id === spot)) return { ok: false, reason: '지금은 할 수 없어요.' };
  if (hasLayout(rs) && !safariAreaAt(db, rs)) return { ok: false, reason: '사파리존을 준비하고 있어요.' };
  const res = takeStep(rs);
  if (!res.ok) return res;
  if (hasLayout(rs)) return { ok: true, spot, mon: areaMon(db, rs, spot, rng) };
  syncSafariDay(rs, now);
  const { zone, dailyRareByZone } = rs.safari;
  let row = null;
  if (!spot && rng() < SAFARI_RARE_RATE) {
    const lv = RARE_LEVELS[zone - 1][rng() < 0.5 ? 0 : 1];
    row = [dailyRareByZone[zone - 1], 0, lv, lv];
  } else {
    const part = dayPartIndex();
    const pool = (spot ? SAFARI_WATER[spot] : SAFARI_ZONES[zone - 1])
      .filter(([key]) => db.pokedex.species[key])
      // The rare Pokémon's share is taken from Wooper.
      .map(([key, rate, ...lv]) => [key, rateAt(rate, part) - (!spot && key === RARE_FROM ? SAFARI_RARE_RATE * 100 : 0), ...lv])
      .filter(([, w]) => w > 0);
    let roll = rng() * pool.reduce((sum, [, w]) => sum + w, 0);
    row = pool.find(([, w]) => (roll -= w) < 0) || pool[pool.length - 1];
  }
  const [key, , lo, hi] = row;
  const level = lo + Math.min(hi - lo, Math.floor(rng() * (hi - lo + 1)));
  return { ok: true, spot, mon: safariMon(db, rs, key, level) };
}

const safariMon = (db, rs, key, level) => giveWildItem(db, createMon(db, key, level, {
  originRegion: regionOf(db).id, metLocation: safariPlace(db), metLevel: level, shinyRolls: shinyRolls(rs),
}), rs);

/** Second-floor binoculars: three random areas and their rare Pokémon of the day. */
export function useSafariScope(rs, { now = Date.now(), rng = Math.random } = {}) {
  if (!pay(rs, SAFARI_SCOPE_FEE)) return { ok: false, reason: POOR };
  syncSafariDay(rs, now);
  const s = safariOf(rs);
  const zones = SAFARI_ZONES.map((_, i) => i + 1);
  const picked = [];
  while (picked.length < 3) picked.push(zones.splice(Math.min(zones.length - 1, Math.floor(rng() * zones.length)), 1)[0]);
  picked.sort((a, b) => a - b);
  s.scopeUses += 1;
  s.scopeZones = [...new Set([...s.scopeZones, ...picked])].sort((a, b) => a - b);
  return { ok: true, shown: picked.map((zone) => ({ zone, key: s.dailyRareByZone[zone - 1] })) };
}

/* ------------------------------------------------------------------ */
/* Safari battle                                                       */
/* ------------------------------------------------------------------ */

export const safariStageMult = (s) => (s >= 0 ? (2 + s) / 2 : 2 / (2 - s));

export function safariCatchRate(species, catchStage) {
  return clamp(Math.floor((species?.captureRate ?? 45) * 1.5 * safariStageMult(catchStage)), 3, 255);
}

/** Species without a `fleeRate`: the harder it is to catch, the sooner it runs. */
export function safariFleeChance(species, fleeStage) {
  const base = clamp(species?.fleeRate ?? Math.round(120 - (species?.captureRate ?? 45) * 0.35), 15, 220);
  return clamp(Math.floor(base * safariStageMult(fleeStage)) / 255, 0.05, 0.9);
}

const emptySide = (team) => ({ team, activeIdx: 0, stages: {}, volatile: {}, screens: {} });

/**
 * The trainer stands on the player's side (`showPlayerTrainer`), so a fainted party changes nothing: the stand-in
 * team entry only carries the name for the command prompt.
 */
export function createSafariBattle(db, rs, mon, spot = '', rng = Math.random) {
  const ground = spot ? 'water' : (hasLayout(rs) && safariAreaAt(db, rs)?.ground) || 'mud';
  seeMon(db, rs, mon);
  const battle = {
    kind: 'wild',
    special: { kind: 'safari' },
    noGain: true,
    stageId: null,
    ...timedScene({
      bg: spot ? 'bg/water_day.png' : 'bg/plain_day.png',
      enemyGround: `grounds/${ground}_enemy_day.png`,
      playerGround: `grounds/${ground}_player_day.png`,
    }),
    showPlayerTrainer: true,
    enemyTrainer: null,
    playerSide: emptySide([{ uid: 'safari-trainer', key: null, nickname: rs.playerName || '트레이너', level: 1, hp: 1, maxHp: 1, moves: [] }]),
    enemySide: emptySide([mon]),
    weather: null,
    terrain: null,
    turn: 1,
    log: [],
    introEvents: [],
    outcome: null,
    forcedSwitch: false,
    canRun: true,
    catchable: true,
    participants: [],
    expGains: [],
    // A fixed zone settles each throw beforehand: the same command played twice, or after a reload, ends the same way.
    safari: { catchStage: 0, fleeStage: 0, ...(isFixed(rs) && { stoneKo: safariAreas(db)?.rules.stoneKo || '돌', rolls: drawRolls(rng) }) },
  };
  if (rs.devMode === true) battle.devMode = true;
  rs.activeBattle = battle;
  return battle;
}

/** One command: `{ type: 'ball' | 'mud' | 'bait' | 'run' }`. Same result shape as `stepBattle`. */
export function stepSafariBattle(db, rs, battle, action, { rng: chance = Math.random } = {}) {
  const held = Array.isArray(battle.safari.rolls) ? [...battle.safari.rolls] : null;
  const rng = () => (held?.length ? held.shift() : chance());
  const events = [];
  const say = (ev) => {
    events.push(ev);
    if (ev.text) battle.log.push(ev.text);
  };
  const finish = (cost) => {
    if (!battle.outcome) {
      battle.turn += 1;
      if (held) battle.safari.rolls = drawRolls(chance);
    }
    return { battle, events, outcome: battle.outcome, turnCost: rs.devMode === true ? 0 : cost };
  };
  const refuse = (text) => {
    events.push({ type: 'text', invalid: true, text });
    return { battle, events, outcome: null, turnCost: 0 };
  };
  if (battle.outcome) return refuse('이미 끝난 배틀이에요.');

  const mon = battle.enemySide.team[0];
  const species = db.pokedex.species[mon.key];
  const st = battle.safari;
  const endless = safariUnlimited(rs);

  if (action?.type === 'run') {
    battle.outcome = 'ran';
    say({ type: 'ran', text: '무사히 도망쳤다!' });
    return finish(0);
  }
  if (action?.type === 'bait') {
    st.catchStage = Math.max(-6, st.catchStage - 1);
    st.fleeStage = Math.max(-6, st.fleeStage - 1);
    say({ type: 'text', side: 'enemy', text: '먹이를 던져주었다! 가까이에서 먹기 시작했다.' });
  } else if (action?.type === 'mud') {
    st.catchStage = Math.min(6, st.catchStage + 1);
    st.fleeStage = Math.min(6, st.fleeStage + 1);
    say({ type: 'text', side: 'enemy', text: `${withJosa(st.stoneKo || '진흙', '을', '를')} 던졌다! 화가 난 모양이다!` });
  } else if (action?.type === 'ball') {
    if (!endless && rs.safari.balls <= 0) return refuse('사파리볼이 없어요.');
    if (!endless) rs.safari.balls -= 1;
    const max = Math.max(1, mon.maxHp);
    const a = (safariCatchRate(species, st.catchStage) * (3 * max - 2 * clamp(mon.hp, 1, max))) / (3 * max);
    const b = Math.floor(65536 / ((255 / Math.max(1, a)) ** 0.1875));
    let shakes = 0;
    while (shakes < 4 && Math.floor(rng() * 65536) < b) shakes += 1;
    const caught = shakes === 4;
    // The Nest Ball is the closest sprite to the green Safari Ball.
    say({ type: 'ball', side: 'enemy', ballSlug: 'nest-ball', shakes, caught, text: '사파리볼을 던졌다!' });
    if (caught) {
      const caughtMon = { ...JSON.parse(JSON.stringify(mon)), ball: 'safari-ball' };
      const storedIn = storeCaughtMon(rs, caughtMon);
      catchMon(db, rs, caughtMon);
      rs.safari.caughtKeys.push(caughtMon.key);
      if (hasLayout(rs)) noteAreaCatch(rs, caughtMon.key);
      rs.battlesWon = (rs.battlesWon || 0) + 1;
      battle.outcome = 'caught';
      say({
        type: 'caught', side: 'enemy', ballSlug: 'nest-ball', shakes, caught, value: { mon: caughtMon, storedIn },
        text: `신난다! ${withJosa(mon.nickname, '을', '를')} 잡았다!`,
      });
      if (storedIn === 'pc') say({ type: 'text', side: 'player', text: boxedLine(mon.nickname) });
      return finish(1);
    }
    say({ type: 'text', side: 'enemy', text: brokeFreeLine(shakes, mon.nickname) });
    if (!endless && rs.safari.balls <= 0) {
      battle.outcome = 'ran';
      say({ type: 'ran', text: '안내방송: 사파리볼을 모두 썼습니다! 사파리 게임을 마칩니다.' });
      return finish(1);
    }
  } else return refuse('지금은 할 수 없어요.');

  if (rng() < safariFleeChance(species, st.fleeStage)) {
    battle.outcome = 'ran';
    say({ type: 'ran', side: 'enemy', text: `야생 ${withJosa(mon.nickname, '은', '는')} 도망쳐 버렸다!` });
  }
  return finish(1);
}

/* ------------------------------------------------------------------ */
/* A zone of areas: the data                                           */
/* ------------------------------------------------------------------ */

/** Turns until the owner calls with the next task (three hours in the original). */
export const SAFARI_CALL_TURNS = 12;
/** What the owner asks for: `[species, only counts when caught in this area]`, by `safari.quest`. */
const TASKS = Object.freeze({ 0: ['74', ''], 2: ['27', 'desert'] });
export const SAFARI_QUEST = Object.freeze({ first: 0, firstCall: 1, second: 2, secondCall: 3, done: 4 });
const PACKS = 4;

/** Areas by region id, once they were read. */
const loadedAreas = new Map();
const loads = new Map();

/** Has this region a zone of areas? The marsh of the first region is written above; every other region brings `<region>_safari.json`. */
export const hasSafariAreas = (db) => regionOf(db).id !== FIRST.region.id && hasFeature(db, 'safari');

/** The data of the zone, or null: a marsh, or not read yet. */
export const safariAreas = (db) => (hasSafariAreas(db) ? db?.safariAreas || loadedAreas.get(regionOf(db).id) || null : null);

/** Hands the data over (whoever read it). */
export function useSafariAreas(db, data) {
  loadedAreas.set(regionOf(db).id, data);
  return data;
}

/** Reads the areas of the region, once; a failed load is tried again next time. */
export function loadSafariAreas(db) {
  const { id } = regionOf(db);
  const have = safariAreas(db);
  if (have || !hasSafariAreas(db)) return Promise.resolve(have);
  if (!loads.has(id)) {
    loads.set(id, fetch(new URL(`../data/${configOf(db).safari?.zonesFile || `${id}_safari.json`}`, import.meta.url).href).then(async (res) => {
      if (!res.ok) throw new Error(`데이터를 불러오지 못했어요: ${id}_safari.json`);
      return useSafariAreas(db, await res.json());
    }).finally(() => loads.delete(id)));
  }
  return loads.get(id);
}

export const areaById = (db, id) => safariAreas(db)?.areas.find((a) => a.id === id) || null;

/* ------------------------------------------------------------------ */
/* A zone of areas: the save                                           */
/* ------------------------------------------------------------------ */

const CELLS = 6;
const BLOCK_CELLS = 30;
const ID = /^[a-z0-9_-]+$/;
const hasLayout = (rs) => Array.isArray(rs?.safari?.layout);
/** Areas that always lie in the same places. */
const isFixed = (rs) => hasLayout(rs) && rs.safari.fixed === true;
/** Does a search use up one of the counted steps? */
const countsSteps = (rs) => !hasLayout(rs) || isFixed(rs);
/** A zone of areas that cannot be laid out (`rules.fixed`). */
export const fixedAreas = (db) => safariAreas(db)?.rules.fixed === true;

/** The part of `safari` only a zone of areas has; nothing at all for the marsh. */
function normalizeAreas(r) {
  if (!Array.isArray(r.layout)) return null;
  const ids = r.layout.map(String);
  const quest = count(r.quest, SAFARI_QUEST.done);
  const waiting = quest === SAFARI_QUEST.firstCall || quest === SAFARI_QUEST.secondCall;
  const blocks = {};
  for (const [area, b] of Object.entries(isObject(r.blocks) ? r.blocks : {})) {
    if (!ID.test(area) || !Array.isArray(b?.cells)) continue;
    const cells = Array.from({ length: BLOCK_CELLS }, (_, i) => (typeof b.cells[i] === 'string' && ID.test(b.cells[i]) ? b.cells[i] : null));
    if (cells.some(Boolean)) blocks[area] = { cells };
  }
  const fixed = r.fixed === true;
  const whole = fixed ? ids.length > 0 && ids.length <= CELLS : ids.length === CELLS;
  return {
    ...(fixed && { fixed }),
    /** Areas on the six places (`윗줄 0 1 2 / 아랫줄 3 4 5`); an empty list is dealt anew by `prepareSafariAreas`. `zone` = place + 1. */
    layout: whole && new Set(ids).size === ids.length && ids.every((id) => ID.test(id)) ? ids : [],
    blocks,
    quest,
    questTurns: waiting ? count(r.questTurns, SAFARI_CALL_TURNS) : 0,
    /** Safari Games played to an end, and every species ever caught in one. */
    games: count(r.games, 9999),
    caughtEver: [...new Set((Array.isArray(r.caughtEver) ? r.caughtEver : []).map(String))],
    /** Packs of blocks handed over so far. */
    packs: quest === SAFARI_QUEST.done ? clamp(count(r.packs, PACKS), 1, PACKS) : 0,
    /** The last step of `quest` the player heard about on the phone. */
    told: count(r.told, SAFARI_QUEST.done),
  };
}

/** Gives the save its zone: one of the ten layouts, dealt once. True when something was written. */
export function prepareSafariAreas(db, rs, rng = Math.random) {
  const data = safariAreas(db);
  if (!data) return false;
  const s = safariOf(rs);
  if (data.rules.fixed) {
    const layout = data.areas.map((a) => a.id);
    if (isFixed(rs) && String(s.layout) === String(layout)) return false;
    rs.safari = normalizeSafari({ ...s, layout, fixed: true });
    return true;
  }
  const known = (id) => data.areas.some((a) => a.id === id);
  if (hasLayout(rs) && s.layout.length === CELLS && s.layout.every(known)) return false;
  const layout = [...data.layouts[Math.min(data.layouts.length - 1, Math.floor(rng() * data.layouts.length))]];
  rs.safari = normalizeSafari({ ...s, layout });
  return true;
}

/** The area the player is in, or the one on `zone` (1–6). */
export const safariAreaAt = (db, rs, zone = rs?.safari?.zone) => (hasLayout(rs) ? areaById(db, rs.safari.layout[zone - 1]) : null);

/** `enterSafari` of a zone of areas: in by the middle of the lower row, with the balls and as long as they last. */
export function enterSafariAreas(db, rs, { now = Date.now(), rng = Math.random } = {}) {
  const data = safariAreas(db);
  if (!data) return { ok: false, reason: '사파리존을 준비하고 있어요. 잠시 뒤에 다시 들러 주세요.' };
  prepareSafariAreas(db, rs, rng);
  const res = enterSafari(rs, { now });
  if (res.ok) Object.assign(rs.safari, { zone: data.rules.startCell + 1, steps: count(data.rules.steps, SAFARI_STEPS) });
  return res;
}

/* ------------------------------------------------------------------ */
/* A zone of areas: who lives there                                    */
/* ------------------------------------------------------------------ */

const blocksIn = (rs, areaId) => (rs?.safari?.blocks?.[areaId]?.cells || []).filter(Boolean);

/** How many blocks of each kind stand in an area: `{ G, F, R, W, O }`. */
export function countBlocks(db, rs, areaId) {
  const data = safariAreas(db);
  const out = Object.fromEntries((data?.kinds || []).map((k) => [k.id, 0]));
  for (const id of blocksIn(rs, areaId)) {
    const kind = data?.blocks.find((b) => b.id === id)?.kind;
    if (kind) out[kind] += 1;
  }
  return out;
}

/** What raises the multiplier, as it stands now. */
function deeds(db, rs) {
  const caught = new Set((rs.pokedexCaught || []).map(String));
  return {
    badges: (rs.badges || []).length,
    dex: dexOrderOf(db).filter((key) => caught.has(key)).length,
    species: rs.safari?.caughtEver?.length || 0,
    games: rs.safari?.games || 0,
  };
}

/**
 * How much a block counts, ×1 to ×7. The original raises it by the days an area has stood; here any one of the deeds of a row
 * is enough, and it never falls. `{ mult, next: { mult, needs: [{ id, have, need }] } | null }`.
 */
export function safariMultiplier(db, rs) {
  const rows = safariAreas(db)?.multipliers || [];
  const now = deeds(db, rs);
  const ways = (row) => ['badges', 'dex', 'species', 'games'].filter((id) => row[id] > 0);
  const met = rows.filter((row) => !ways(row).length || ways(row).some((id) => now[id] >= row[id]));
  const mult = Math.max(1, ...met.map((row) => row.mult));
  const next = rows.find((row) => row.mult === mult + 1);
  return { mult, next: next ? { mult: next.mult, needs: ways(next).map((id) => ({ id, have: Math.min(now[id], next[id]), need: next[id] })) } : null };
}

/** Points of the four kinds in an area: blocks × multiplier, 255 at most. */
export function safariScores(db, rs, areaId) {
  const max = safariAreas(db)?.rules.scoreMax ?? 255;
  const { mult } = safariMultiplier(db, rs);
  return Object.fromEntries(Object.entries(countBlocks(db, rs, areaId)).map(([kind, n]) => [kind, Math.min(max, n * mult)]));
}

/** The rows of `bonus` that the points of an area reach, in the order of the table. */
const reached = (way, scores) => (way.bonus || []).filter((b) => Object.entries(b.need).every(([kind, n]) => (scores[kind] || 0) >= n));

/**
 * The ten slots of an area, 10% each: `[{ key, lv }]`. Every reached bonus row takes one, from the first slot on.
 * `method` = 'land' or an id of `SAFARI_SPOTS`; `part` = index of `DAY_PARTS`.
 * A way with `rates` has shares instead of slots, the same at every hour: `[{ key, rate, minLv, maxLv }]`, 100 in all.
 */
export function buildAreaPool(area, method, part, scores = {}) {
  const way = area.ways[method];
  if (way.rates) return way.rates;
  const slots = [...(way.slots[part] || way.slots[0])];
  reached(way, scores).slice(0, slots.length).forEach((b, i) => { slots[i] = b.mons[part] || b.mons[0]; });
  return slots;
}

function areaMon(db, rs, spot, rng) {
  const area = safariAreaAt(db, rs);
  const pool = buildAreaPool(area, spot || 'land', dayPartIndex(), safariScores(db, rs, area.id));
  if (area.ways[spot || 'land'].rates) {
    let roll = rng() * pool.reduce((sum, r) => sum + r.rate, 0);
    const { key, minLv, maxLv } = pool.find((r) => (roll -= r.rate) < 0) || pool[pool.length - 1];
    return safariMon(db, rs, key, minLv + Math.min(maxLv - minLv, Math.floor(rng() * (maxLv - minLv + 1))));
  }
  const { key, lv } = pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
  return safariMon(db, rs, key, lv);
}

/** Species the blocks of an area have brought in, on land and water at any hour. */
export function lured(db, rs, areaId) {
  const area = areaById(db, areaId);
  if (!area) return [];
  const scores = safariScores(db, rs, areaId);
  return [...new Set(Object.values(area.ways).flatMap((way) => reached(way, scores).flatMap((b) => b.mons.map((m) => m.key))))];
}

/** `safariHabitats` of the areas: `zones` holds one text, the names of its areas (`블록을 놓은 …` when it takes blocks). */
function areaHabitats(db) {
  const data = safariAreas(db);
  if (!data) return [];
  const rows = new Map();
  const add = (key, spot, area, lv, part, lure) => {
    const id = [key, spot, lure].join();
    if (!rows.has(id)) rows.set(id, { key, spot, lure, areas: new Set(), parts: new Set(), minLv: lv, maxLv: lv });
    const row = rows.get(id);
    row.areas.add(data.rules.fixed ? area.longKo : area.nameKo);
    row.parts.add(part);
    Object.assign(row, { minLv: Math.min(row.minLv, lv), maxLv: Math.max(row.maxLv, lv) });
  };
  const all = partsOf(1);
  for (const area of data.areas) {
    for (const [method, way] of Object.entries(area.ways)) {
      const spot = method === 'land' ? '' : method;
      if (way.rates) {
        for (const r of way.rates) for (const lv of [r.minLv, r.maxLv]) all.forEach((part) => add(r.key, spot, area, lv, part, false));
        continue;
      }
      way.slots.forEach((slots, i) => slots.forEach((m) => (way.slots.length === 1 ? all : [i]).forEach((part) => add(m.key, spot, area, m.lv, part, false))));
      way.bonus.forEach((b) => b.mons.forEach((m, i) => (b.mons.length === 1 ? all : [i]).forEach((part) => add(m.key, spot, area, m.lv, part, true))));
    }
  }
  return [...rows.values()].map(({ key, spot, lure, areas, parts, minLv, maxLv }) => ({
    key,
    spot,
    zones: [`${lure ? '블록을 놓은 ' : ''}${areas.size === data.areas.length ? '모든 ' : `${[...areas].join('·')}${data.rules.fixed ? ' ' : ''}`}`],
    minLv,
    maxLv,
    rare: false,
    lure,
    ...(parts.size < all.length && { when: [...parts].sort() }),
  }));
}

/* ------------------------------------------------------------------ */
/* A zone of areas: the owner's tasks, the areas, the blocks           */
/* ------------------------------------------------------------------ */

const atWork = (rs) => rs?.devMode === true;
/** May the areas be changed (from the second task on)? */
export const canLayOut = (rs) => hasLayout(rs) && !isFixed(rs) && (atWork(rs) || rs.safari.quest >= SAFARI_QUEST.second);
/** May blocks be placed? */
export const canPlaceBlocks = (rs) => hasLayout(rs) && !isFixed(rs) && (atWork(rs) || rs.safari.quest === SAFARI_QUEST.done);

/** What the owner asks for now: `{ key, areaId }`, or null between two tasks and after them. */
export function safariTask(rs) {
  const task = hasLayout(rs) && !isFixed(rs) ? TASKS[rs.safari.quest] : null;
  return task ? { key: task[0], areaId: task[1] } : null;
}

function noteAreaCatch(rs, key) {
  const s = rs.safari;
  const id = String(key);
  if (!s.caughtEver.includes(id)) s.caughtEver.push(id);
  const task = safariTask(rs);
  if (!task || task.key !== id || (task.areaId && s.layout[s.zone - 1] !== task.areaId)) return;
  s.quest += 1;
  s.questTurns = SAFARI_CALL_TURNS;
}

/** A game has ended: it counts, and once blocks are open it brings the next six. */
function countGame(s) {
  s.games = Math.min(9999, s.games + 1);
  if (s.quest === SAFARI_QUEST.done) s.packs = Math.min(PACKS, s.packs + 1);
}

/** The owner calls when he is ready: after the turns, and for the blocks not before the Hall of Fame. True when he just did. */
export function refreshSafariQuest(rs) {
  if (!hasLayout(rs) || isFixed(rs)) return false;
  const s = rs.safari;
  const first = s.quest === SAFARI_QUEST.firstCall;
  if (s.questTurns > 0 || !(first || (s.quest === SAFARI_QUEST.secondCall && rs.championCleared === true))) return false;
  s.quest += 1;
  if (s.quest === SAFARI_QUEST.done) s.packs = Math.max(1, s.packs);
  return true;
}

/** `n` battle / study turns went by. `{ changed, called }`. */
export function tickSafariQuest(rs, n = 1) {
  if (!hasLayout(rs) || isFixed(rs)) return { changed: false, called: false };
  const s = rs.safari;
  const before = s.questTurns;
  s.questTurns = Math.max(0, before - Math.max(0, Math.floor(Number(n) || 0)));
  const called = refreshSafariQuest(rs);
  return { changed: called || s.questTurns !== before, called };
}

/** Puts an area on a place (0–5). One that already lies elsewhere changes places with it: an area exists only once. */
export function setSafariArea(db, rs, cell, areaId) {
  if (!canLayOut(rs)) return { ok: false, reason: '아직 에리어를 바꿀 수 없어요.' };
  if (safariRunning(rs)) return { ok: false, reason: '사파리 게임 중에는 에리어를 바꿀 수 없어요.' };
  const { layout } = rs.safari;
  if (!Number.isInteger(cell) || cell < 0 || cell >= CELLS || !areaById(db, areaId)) return { ok: false, reason: '그런 에리어는 없어요.' };
  if (layout[cell] === areaId) return { ok: false, reason: '이미 놓여 있는 에리어예요.' };
  const from = layout.indexOf(areaId);
  if (from >= 0) layout[from] = layout[cell];
  layout[cell] = areaId;
  return { ok: true, swapped: from >= 0 };
}

/** The blocks handed over so far. */
export const ownedBlocks = (db, rs) => (canPlaceBlocks(rs) ? (safariAreas(db)?.blocks || []).filter((b) => atWork(rs) || b.pack <= rs.safari.packs) : []);

/** Presses a square (0–29) of an area: an empty one takes `blockId`, one with a block is cleared. */
export function pressBlockCell(db, rs, areaId, cell, blockId = null) {
  if (!canPlaceBlocks(rs)) return { ok: false, reason: '아직 블록을 놓을 수 없어요.' };
  if (!areaById(db, areaId) || !Number.isInteger(cell) || cell < 0 || cell >= BLOCK_CELLS) return { ok: false, reason: '그 자리에는 놓을 수 없어요.' };
  const { blocks } = rs.safari;
  const cells = blocks[areaId]?.cells || Array(BLOCK_CELLS).fill(null);
  const old = cells[cell];
  if (!old && !ownedBlocks(db, rs).some((b) => b.id === blockId)) return { ok: false, reason: '놓을 블록을 먼저 골라 주세요.' };
  cells[cell] = old ? null : blockId;
  if (cells.some(Boolean)) blocks[areaId] = { cells };
  else delete blocks[areaId];
  return { ok: true, placed: old ? null : blockId, taken: old };
}

export function clearBlocks(rs, areaId) {
  if (!canPlaceBlocks(rs) || !rs.safari.blocks[areaId]) return false;
  delete rs.safari.blocks[areaId];
  return true;
}
