/**
 * Great Marsh Safari Game (Platinum): six areas, a daily rare Pokémon in each, Safari Balls, bait and mud.
 * Pure ES module, no DOM. Chance and time come in as `rng` / `now`.
 * It sits in an import cycle with state.mjs, so state / battle imports are used inside functions only.
 */
import { shinyRolls } from './charms.mjs';
import { DAY_PARTS, dayPartIndex, timedScene } from './clock.mjs';
import { createMon, giveWildItem } from './pokemon.mjs';
import { withJosa } from './josa.mjs';
import { configOf, regionOf } from './region.mjs';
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
export function safariHabitats() {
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
  return {
    active,
    zone: clamp(Math.floor(Number(r.zone) || 1), 1, SAFARI_ZONES.length),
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

const POOR = '돈이 부족해요.';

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
  return rs.safari.steps <= 0 ? 'steps' : '';
}

/** Ends the game: the balls left are handed back. Returns what was caught this time. */
export function leaveSafari(rs) {
  const s = safariOf(rs);
  const out = { caughtKeys: [...s.caughtKeys], ballsLeft: s.balls };
  Object.assign(s, { active: false, zone: 1, balls: 0, steps: 0, caughtKeys: [], stageId: null });
  if (rs.bag) delete rs.bag['safari-ball'];
  return out;
}

function takeStep(rs) {
  if (!safariRunning(rs)) return { ok: false, reason: '사파리 게임 중이 아니에요.' };
  if (rs.activeBattle && !rs.activeBattle.outcome) return { ok: false, reason: '배틀 중이에요.' };
  if (safariOver(rs)) return { ok: false, reason: '사파리 게임이 끝났어요.' };
  if (!safariUnlimited(rs)) rs.safari.steps -= 1;
  return { ok: true };
}

export function moveSafariZone(rs, zone) {
  if (!Number.isInteger(zone) || zone < 1 || zone > SAFARI_ZONES.length || zone === rs.safari?.zone) return { ok: false };
  const res = takeStep(rs);
  if (res.ok) rs.safari.zone = zone;
  return res;
}

/** The water spots the player can use now: Surf learnt, rods in the bag. */
export const safariSpots = (rs) => SAFARI_SPOTS.filter((s) => rs?.devMode === true
  || (s.hm ? rs?.hms?.includes(s.hm) : rs?.bag?.[s.item] > 0));

/** One step through the marsh: always meets a wild Pokémon of the area, in the grass or at a water `spot`. */
export function searchSafari(db, rs, { now = Date.now(), rng = Math.random, spot = '' } = {}) {
  if (spot && !safariSpots(rs).some((s) => s.id === spot)) return { ok: false, reason: '지금은 할 수 없어요.' };
  const res = takeStep(rs);
  if (!res.ok) return res;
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
  return { ok: true, spot, mon: giveWildItem(db, createMon(db, key, level, { originRegion: regionOf(db).id, metLocation: safariPlace(db), metLevel: level, shinyRolls: shinyRolls(rs) }), rs) };
}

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
export function createSafariBattle(db, rs, mon, spot = '') {
  const ground = spot ? 'water' : 'mud';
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
    safari: { catchStage: 0, fleeStage: 0 },
  };
  if (rs.devMode === true) battle.devMode = true;
  rs.activeBattle = battle;
  return battle;
}

/** One command: `{ type: 'ball' | 'mud' | 'bait' | 'run' }`. Same result shape as `stepBattle`. */
export function stepSafariBattle(db, rs, battle, action, { rng = Math.random } = {}) {
  const events = [];
  const say = (ev) => {
    events.push(ev);
    if (ev.text) battle.log.push(ev.text);
  };
  const finish = (cost) => {
    if (!battle.outcome) battle.turn += 1;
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
    say({ type: 'text', side: 'enemy', text: '진흙을 던졌다! 화가 난 모양이다!' });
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
      const caughtMon = JSON.parse(JSON.stringify(mon));
      const storedIn = storeCaughtMon(rs, caughtMon);
      catchMon(db, rs, caughtMon);
      rs.safari.caughtKeys.push(caughtMon.key);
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
  } else return refuse('알 수 없는 행동이에요.');

  if (rng() < safariFleeChance(species, st.fleeStage)) {
    battle.outcome = 'ran';
    say({ type: 'ran', side: 'enemy', text: `야생 ${withJosa(mon.nickname, '은', '는')} 도망쳐 버렸다!` });
  }
  return finish(1);
}
