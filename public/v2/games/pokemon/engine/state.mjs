/**
 * Pure persistence & cross-region save state helpers of the Pokémon game. What only one region needs is in migrate_<region>.mjs.
 * Owns its own IndexedDB (`dc-game-pokemon`, store `saves`) and gracefully
 * falls back to an in-memory Map when `indexedDB` is unavailable (e.g. Node).
 * Never touches `ctx.state`, `dailycards`, Firestore, or `dc-points:*`.
 */

const IDB_NAME = 'dc-game-pokemon';
const IDB_VERSION = 1;
const IDB_STORE = 'saves';
const MAX_PARTY_SIZE = 6;

import { normalizeSafari } from './safari.mjs';
import { normalizeBerries } from './berries.mjs';
import { normalizeHoney } from './honey.mjs';
import { normalizeLooksSeen } from './looks.mjs';
import { normalizeUnderground } from './underground.mjs';
import { normalizeFrontier } from './frontier.mjs';
import { normalizeBattlezone } from './battlezone.mjs';
import { normalizeGameCorner } from './game_corner.mjs';
import { normalizePeople } from './people.mjs';
import { normalizePoffins } from './poffin.mjs';
import { normalizePokerus } from './pokerus.mjs';
import { normalizeBattleground } from './battleground.mjs';
import { normalizeApricorn } from './apricorn.mjs';
import { contestOf, normalizeBugContest } from './bug_contest.mjs';
import { normalizeAlphRuins } from './alph_ruins.mjs';
import { normalizePokeathlon } from './pokeathlon.mjs';
import { normalizeDaycareSolo } from './daycare.mjs';
import { normalizeKantoPuzzle } from './kanto_puzzle.mjs';
import { normalizeTrainerTower } from './trainer_tower.mjs';
import { normalizeResort, normalizeRibbons } from './resort.mjs';
import { normalizeLeagueRun, normalizeSeeker, normalizeTrainerWins } from './trainers.mjs';
import { FIRST, migrationOf } from './migrate.mjs';
import { healParty } from './pokemon.mjs';
import { createEmptyStageProgress } from './progress.mjs';
import { firstRegionId, regionById, regionIdOf, regionOf } from './region.mjs';

/** Platinum PC: 18 boxes of 30 fixed slots (`mon | null`). */
export const PC_BOX_COUNT = 18;
export const PC_BOX_CAPACITY = 30;
export const PC_WALLPAPER_COUNT = 6;
export const PC_BOX_NAME_MAX = 16;
export const PARTY_CAPACITY = MAX_PARTY_SIZE;
/** Order of `mon.markings`. */
export const MON_MARKINGS = Object.freeze(['circle', 'triangle', 'square', 'heart', 'star', 'diamond']);

/** Parts of the save only some regions have: brought into shape when they are there, never made up. */
const OWN_PARTS = { apricorn: normalizeApricorn, bugContest: normalizeBugContest, alphRuins: normalizeAlphRuins, pokeathlon: normalizePokeathlon, daycareSolo: normalizeDaycareSolo, kantoPuzzle: normalizeKantoPuzzle, trainerTower: normalizeTrainerTower };

const memoryStore = new Map();

function cloneData(value) {
  if (value === undefined) return undefined;
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value));
}

function getStoreKey(api) {
  return String(api?.store?.key || 'pokemon-default');
}

/**
 * The database, or null where there is no `indexedDB` at all (Node): only then the Map above is the store. A database that is
 * there but cannot be opened, read or written is an error: taken for `no save yet`, a new game would be written over the real one.
 */
async function openDatabase() {
  if (typeof indexedDB === 'undefined' || !indexedDB) return null;
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('indexedDB open failed'));
  });
}

/**
 * Runs one request (and those that follow from it) in one transaction and closes `db`. Resolves once the transaction is through,
 * not when it was asked for. `stop(why)` gives it up: nothing of it is written.
 */
async function runOnStore(db, mode, request) {
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, mode);
      let why = null;
      const stop = (err) => {
        why = err;
        tx.abort();
      };
      const req = request(tx.objectStore(IDB_STORE), stop);
      const fail = (ev) => reject(why || tx.error || ev?.target?.error || req.error || new Error(`indexedDB ${mode} failed`));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = fail;
      tx.onabort = fail;
    });
  } finally {
    try { db.close(); } catch {}
  }
}

/** The record, or null when there is none. Rejects when it cannot be read. */
async function idbGet(key) {
  const db = await openDatabase();
  if (!db) return memoryStore.has(key) ? cloneData(memoryStore.get(key)) : null;
  return (await runOnStore(db, 'readonly', (store) => store.get(key))) ?? null;
}

/** Rejects when the record did not reach the disk. The copy is taken at once. */
async function idbPut(key, value) {
  const snapshot = cloneData(value);
  const db = await openDatabase();
  if (db) await runOnStore(db, 'readwrite', (store) => store.put(snapshot, key));
  else memoryStore.set(key, snapshot);
  return true;
}

/* Several windows, one save: each writes the whole of it, so a window may only write over the save it has read or written itself.
 * Every save carries the page that wrote it and that page's count. The page alone would not do: a window that read the first of
 * several saves of another one would take the later ones for known. */

/** This page. Two games one after the other on it are the same one: the last save of the first may arrive late. */
const PAGE = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
let saveNo = 0;
/** Store key → the mark of the save this page last read (`loadSave`). */
const seen = new Map();
/** Which save this is. Versions before the marks wrote only the time. */
const markOf = (record) => (record?.savedBy ? `${record.savedBy}:${record.savedNo}` : record?.updatedAt ?? null);
const isForeign = (record, known) => known !== undefined && record != null && record.savedBy !== PAGE && markOf(record) !== known;

/** The save on the disk was written by another window since this one read it. The disk is left as it is. */
export class StaleSaveError extends Error {
  constructor() {
    super('다른 창에서 모험을 이어 했어요.');
    this.name = 'StaleSaveError';
  }
}

/** `idbPut`, unless the save under `saveKey` is another window's: looked up and written in one transaction. */
async function idbPutChecked(key, value, saveKey) {
  const snapshot = cloneData(value);
  const known = seen.get(saveKey);
  const db = await openDatabase();
  if (!db) {
    memoryStore.set(key, snapshot);
    return;
  }
  await runOnStore(db, 'readwrite', (store, stop) => {
    const read = store.get(saveKey);
    read.onsuccess = () => {
      if (isForeign(read.result, known)) {
        stop(new StaleSaveError());
        return;
      }
      try {
        store.put(snapshot, key);
      } catch (err) {
        stop(err);
      }
    };
    return read;
  });
}

/** Has another window saved since this one read the save? */
export async function isSaveStale(api) {
  const key = getStoreKey(api);
  return isForeign(await idbGet(key), seen.get(key));
}

/**
 * Repel = number of road trainers it lets you walk straight to (wild encounters are skipped until then).
 * Dev mode never uses these counters (it only toggles `rs.devNoWild`).
 */
export const REPEL_TRAINER_COUNTS = Object.freeze({ repel: 1, 'super-repel': 2, 'max-repel': 3 });

/** Fresh daycare (Solaceon): two deposit slots, at most one waiting egg. */
export function createEmptyDaycare() {
  return { slots: [null, null], egg: null, stepCounter: 0 };
}

function normalizeDaycare(raw) {
  const base = createEmptyDaycare();
  if (!isObject(raw)) return base;
  const slots = Array.isArray(raw.slots) ? raw.slots : [];
  base.slots = [0, 1].map((i) => (isObject(slots[i]) && isObject(slots[i].mon) ? cloneData(slots[i]) : null));
  base.egg = isObject(raw.egg) ? cloneData(raw.egg) : null;
  const steps = Math.floor(Number(raw.stepCounter));
  base.stepCounter = Number.isFinite(steps) && steps > 0 ? steps : 0;
  return base;
}

/** `{ [stageId]: number[] }` with each list sorted ascending and de-duplicated (bad entries dropped). */
function normalizeMetTrainers(raw) {
  const out = {};
  if (!isObject(raw) || Array.isArray(raw)) return out;
  for (const [stageId, list] of Object.entries(raw)) {
    if (!Array.isArray(list)) continue;
    const idxs = [...new Set(list.map((n) => Math.floor(Number(n))).filter((n) => Number.isInteger(n) && n >= 0))]
      .sort((a, b) => a - b);
    if (idxs.length) out[stageId] = idxs;
  }
  return out;
}

const uniqueStrings = (raw) => (Array.isArray(raw) ? [...new Set(raw.filter((v) => typeof v === 'string' && v))] : []);

/** Records that the trainer `trainerIdx` of `stageId` was met (sorted, de-duplicated). Returns true when new. */
export function recordMetTrainer(rs, stageId, trainerIdx) {
  const idx = Math.floor(Number(trainerIdx));
  if (!rs || !stageId || !Number.isInteger(idx) || idx < 0) return false;
  if (!isObject(rs.metTrainers) || Array.isArray(rs.metTrainers)) rs.metTrainers = {};
  const list = Array.isArray(rs.metTrainers[stageId]) ? rs.metTrainers[stageId] : [];
  if (list.includes(idx)) return false;
  rs.metTrainers[stageId] = [...list, idx].sort((a, b) => a - b);
  return true;
}

/* ------------------------------------------------------------------ */
/* PC box shape                                                        */
/* ------------------------------------------------------------------ */

const isObject = (v) => Boolean(v) && typeof v === 'object';
const isPlain = (v) => isObject(v) && !Array.isArray(v);
const inRange = (n, size) => Number.isInteger(n) && n >= 0 && n < size;
const clampWallpaper = (n) => Math.min(PC_WALLPAPER_COUNT, Math.max(1, Math.round(Number(n)) || 1));
const cleanBoxName = (name) => [...String(name ?? '').trim()].slice(0, PC_BOX_NAME_MAX).join('').trim();

function createEmptyBoxes() {
  return Array.from({ length: PC_BOX_COUNT }, () => Array(PC_BOX_CAPACITY).fill(null));
}

function normalizeBoxMeta(raw) {
  return Array.from({ length: PC_BOX_COUNT }, (_, i) => ({
    name: cleanBoxName(raw?.[i]?.name) || `박스 ${i + 1}`,
    wallpaper: raw?.[i]?.wallpaper == null ? (i % PC_WALLPAPER_COUNT) + 1 : clampWallpaper(raw[i].wallpaper),
  }));
}

function normalizeMarkings(raw) {
  return MON_MARKINGS.map((_, i) => raw?.[i] === true);
}

export const STAT_KEYS = Object.freeze(['hp', 'atk', 'def', 'spa', 'spd', 'spe']);
export const IV_MAX = 31;
export const EV_STAT_MAX = 252;
export const EV_TOTAL_MAX = 510;

/** Always a full 6-key `{ hp, atk, def, spa, spd, spe }` of integers in `0..max` (missing / bad keys → 0). */
export function normalizeStatBlock(raw, max) {
  const out = {};
  for (const k of STAT_KEYS) {
    const n = Math.floor(Number(raw?.[k]));
    out[k] = Number.isFinite(n) ? Math.min(max, Math.max(0, n)) : 0;
  }
  return out;
}

/** Normalizes EVs to 0..252 each and trims the overflow beyond the 510 total (from the last stat backwards). */
export function normalizeEvs(raw) {
  const evs = normalizeStatBlock(raw, EV_STAT_MAX);
  let excess = STAT_KEYS.reduce((sum, k) => sum + evs[k], 0) - EV_TOTAL_MAX;
  for (let i = STAT_KEYS.length - 1; i >= 0 && excess > 0; i -= 1) {
    const cut = Math.min(evs[STAT_KEYS[i]], excess);
    evs[STAT_KEYS[i]] -= cut;
    excess -= cut;
  }
  return evs;
}

/** Names that carried the form before it was shown on its own: `깝질무(서쪽바다)` is 깝질무. */
const FORM_NAME = /^(안농|도롱충이|도롱마담|체리꼬|깝질무|트리토돈|기라티나|쉐이미|로토무)\((?:A|초목도롱|네거폼|서쪽바다|어나더폼|오리진|스카이폼|[가-힣]+로토무)\)$/;

/** Fills in the optional per-Pokémon fields; nickname, metLocation and everything else stay untouched. */
function normalizeMonMeta(mon) {
  if (!isObject(mon)) return mon;
  mon.markings = normalizeMarkings(mon.markings);
  mon.ivs = normalizeStatBlock(mon.ivs, IV_MAX);
  mon.evs = normalizeEvs(mon.evs);
  if (mon.heldItem === undefined) mon.heldItem = null;
  mon.ribbons = normalizeRibbons(mon.ribbons);
  if (typeof mon.look !== 'string' || !mon.look) delete mon.look;
  if (typeof mon.nickname === 'string') mon.nickname = mon.nickname.replace(FORM_NAME, '$1');
  if (typeof mon.mint !== 'string' || !mon.mint) delete mon.mint;
  if (typeof mon.ball !== 'string' || !/^[a-z-]+-ball$/.test(mon.ball)) delete mon.ball; // the ball it was caught in; none = unknown, never filled in
  for (const key of ['sheen', 'beauty']) { // raised by Poffins (engine/poffin.mjs)
    const n = Math.max(0, Math.min(255, Math.floor(Number(mon[key])) || 0));
    if (n) mon[key] = n;
    else delete mon[key];
  }
  const hyper = STAT_KEYS.filter((k) => Array.isArray(mon.hyper) && mon.hyper.includes(k)); // Bottle Caps
  if (hyper.length) mon.hyper = hyper;
  else delete mon.hyper;
  const pokerus = normalizePokerus(mon.pokerus);
  if (pokerus) mon.pokerus = pokerus;
  else delete mon.pokerus;
  if (mon.hiddenSlot !== true) delete mon.hiddenSlot;
  const juice = mon.aprijuice; // the drink of the Pokéathlon (engine/apricorn.mjs)
  if (juice !== undefined && !(Array.isArray(juice) && juice.length === 5 && juice.every(Number.isInteger) && juice.some(Boolean))) delete mon.aprijuice;
  if (mon.ot !== undefined && !(isObject(mon.ot) && mon.ot.name)) delete mon.ot;
  return mon;
}

/**
 * Brings `rs.boxes` / `rs.boxMeta` to the fixed 18 × 30 shape in place (slot positions are kept).
 * Pokémon that do not fit wait in `rs.pcOverflow` and return to the first free slot later — never dropped.
 */
function ensurePC(rs) {
  const raw = Array.isArray(rs.boxes) ? rs.boxes : [];
  const overflow = Array.isArray(rs.pcOverflow) ? rs.pcOverflow.filter(Boolean) : [];
  const ready = raw.length === PC_BOX_COUNT
    && raw.every((b) => Array.isArray(b) && b.length === PC_BOX_CAPACITY);
  if (!ready) {
    const boxes = createEmptyBoxes();
    raw.forEach((box, b) => {
      if (!Array.isArray(box)) return;
      box.forEach((mon, i) => {
        if (!mon) return;
        if (b < PC_BOX_COUNT && i < PC_BOX_CAPACITY) boxes[b][i] = mon;
        else overflow.push(mon);
      });
    });
    rs.boxes = boxes;
  }
  for (const box of overflow.length ? rs.boxes : []) {
    for (let i = 0; i < PC_BOX_CAPACITY && overflow.length; i += 1) {
      if (!box[i]) box[i] = overflow.shift();
    }
  }
  if (overflow.length) rs.pcOverflow = overflow;
  else delete rs.pcOverflow;
  if (!Array.isArray(rs.boxMeta) || rs.boxMeta.length !== PC_BOX_COUNT) rs.boxMeta = normalizeBoxMeta(rs.boxMeta);
  return rs.boxes;
}

/** Puts `mon` into the first free PC slot. Returns `{ boxIdx, slotIdx }`, or null when all 540 slots are taken. */
/** A Pokémon goes into a box or the bank: what it drank wears off. */
function putAway(mon) {
  if (mon) delete mon.aprijuice;
  return mon;
}

function placeInFirstFreeSlot(rs, mon) {
  const boxes = ensurePC(rs);
  for (let boxIdx = 0; boxIdx < PC_BOX_COUNT; boxIdx += 1) {
    const slotIdx = boxes[boxIdx].findIndex((m) => !m);
    if (slotIdx === -1) continue;
    boxes[boxIdx][slotIdx] = putAway(mon);
    return { boxIdx, slotIdx };
  }
  return null;
}

/** Sends a newly obtained Pokémon to the PC. A completely full PC parks it in `pcOverflow` instead of losing it. */
export function storeMonInPC(rs, mon) {
  const placed = placeInFirstFreeSlot(rs, mon);
  if (!placed) rs.pcOverflow = [...(rs.pcOverflow || []), putAway(mon)];
  return { ok: true, mon, boxIdx: placed?.boxIdx ?? null, slotIdx: placed?.slotIdx ?? null, overflow: !placed };
}

/** True once the stage that hands over the National Pokédex, or the one after it (old saves), is in `completedStages`. */
export function isOakNationalDexCleared(rs, region = regionOf(null)) {
  return Array.isArray(rs?.completedStages)
    && [region?.nationalDexStageId, region?.postgameFromStageId].some((id) => id && rs.completedStages.includes(id));
}

/** National Pokédex available: developer mode, the saved flag, or the Oak stage already cleared. */
export function hasNationalDex(rs, devMode = false) {
  return Boolean(devMode || rs?.nationalDex || isOakNationalDexCleared(rs));
}

/** The first region's own, for callers without a region at hand. */
export const STORY_REV = FIRST.region.storyRev;
export const DEFAULT_RIVAL_NAME = FIRST.region.rivalNameKo;

/** `storyRev` a save of this region has when its story data is current. A region without a revision of its own is at 1. */
const storyRevOf = (region) => region?.storyRev ?? 1;
const rivalNameOf = (region) => region?.rivalNameKo || '라이벌';

export function createEmptyRegionState(regionId = firstRegionId()) {
  const region = regionById(regionId);
  return {
    started: false,
    playerName: '트레이너',
    playerGender: 'm',
    rivalName: rivalNameOf(region),
    starterKey: null,
    starterSlug: null,
    stageId: region?.startStageId || null,
    stageProgress: createEmptyStageProgress(),
    completedStages: [],
    badges: [],
    hms: [],
    visitedFlyIds: region?.startFlyId ? [region.startFlyId] : [],
    martTier: 1,
    money: 3000,
    repelRemaining: 0,
    repelActiveType: null,
    party: [],
    boxes: createEmptyBoxes(),
    boxMeta: normalizeBoxMeta(),
    bag: {},
    pokedexSeen: [],
    pokedexCaught: [],
    championCleared: false,
    nationalDex: false,
    hallOfFame: [],
    playTurns: 0,
    battlesWon: 0,
    pointsSpent: 0,
    activeBattle: null,
    metTrainers: {},
    collectedItems: [],
    collectedHiddenItems: [],
    daycare: createEmptyDaycare(),
    flowerClaimedStamp: '',
    visitedLocations: [],
    stageProgressMemo: {},
    hmPassed: [],
    foundPlaces: [],
    storyRev: storyRevOf(region),
    safari: normalizeSafari(),
    honeyTrees: normalizeHoney(),
    berries: normalizeBerries(),
    underground: normalizeUnderground(),
    frontier: normalizeFrontier(),
    battlezone: normalizeBattlezone(),
    battleground: normalizeBattleground(),
    resort: normalizeResort(),
    people: normalizePeople(),
    poffins: normalizePoffins(),
    gameCorner: normalizeGameCorner(),
    trainerWins: {},
    looksSeen: {},
    leagueRun: null,
    // Who answered the Vs. Seeker here (engine/trainers.mjs)
    seeker: null,
    // The place where the Dowsing Machine is switched on (engine/finds.mjs)
    dowsing: null,
  };
}

export function createEmptySave() {
  const first = firstRegionId();
  return {
    version: 1,
    currentRegion: null,
    regions: {
      [first]: createEmptyRegionState(first),
    },
    crossRegionBank: [],
    updatedAt: Date.now(),
  };
}

const ASK_KINDS = ['move', 'evo'];
/**
 * `rs.pendingAsk`: the questions about new moves and evolutions nobody has answered yet, `[{ kind, uid, moveSlug?, toKey?, context? }]`.
 * `context` is where and when the level was won (`{ stageId, hour }`); an evolution may depend on both. Null when there are none.
 */
export function normalizePendingAsk(raw) {
  const list = (Array.isArray(raw) ? raw : []).filter((ask) => isPlain(ask) && ASK_KINDS.includes(ask.kind)
    && typeof ask.uid === 'string' && ask.uid && (ask.kind !== 'move' || (typeof ask.moveSlug === 'string' && ask.moveSlug)));
  const asks = list.map(({ kind, uid, moveSlug, toKey, context }) => {
    if (kind === 'move') return { kind, uid, moveSlug };
    const ask = { kind, uid };
    if (typeof toKey === 'string' && toKey) ask.toKey = toKey;
    if (isPlain(context)) {
      ask.context = {
        stageId: typeof context.stageId === 'string' ? context.stageId : null,
        ...(Number.isInteger(context.hour) && inRange(context.hour, 24) ? { hour: context.hour } : {}),
      };
    }
    return ask;
  });
  return asks.length ? asks : null;
}

/** Returns a complete, detached copy of a (possibly old) region save: 18 × 30 boxes, box names, markings… */
export function normalizeRegionState(raw, regionId = firstRegionId()) {
  return mergeRegionState(regionId, raw);
}

function mergeRegionState(regionId, raw) {
  const region = regionById(regionId);
  const base = createEmptyRegionState(regionId);
  if (!raw || typeof raw !== 'object') return base;
  const merged = {
    ...base,
    ...raw,
    stageProgress: {
      ...base.stageProgress,
      ...(raw.stageProgress && typeof raw.stageProgress === 'object' ? raw.stageProgress : {}),
    },
    completedStages: Array.isArray(raw.completedStages) ? [...raw.completedStages] : base.completedStages,
    badges: Array.isArray(raw.badges) ? [...raw.badges] : base.badges,
    hms: Array.isArray(raw.hms) ? [...raw.hms] : base.hms,
    visitedFlyIds: Array.isArray(raw.visitedFlyIds) ? [...raw.visitedFlyIds] : base.visitedFlyIds,
    party: Array.isArray(raw.party) ? cloneData(raw.party) : [],
    bag: raw.bag && typeof raw.bag === 'object' ? { ...raw.bag } : {},
    pokedexSeen: Array.isArray(raw.pokedexSeen) ? [...raw.pokedexSeen] : [],
    pokedexCaught: Array.isArray(raw.pokedexCaught) ? [...raw.pokedexCaught] : [],
    hallOfFame: Array.isArray(raw.hallOfFame) ? cloneData(raw.hallOfFame) : [],
    boxes: Array.isArray(raw.boxes) ? cloneData(raw.boxes) : [],
    activeBattle: isPlain(raw.activeBattle) ? cloneData(raw.activeBattle) : null,
    metTrainers: normalizeMetTrainers(raw.metTrainers),
    collectedItems: uniqueStrings(raw.collectedItems),
    collectedHiddenItems: uniqueStrings(raw.collectedHiddenItems),
    daycare: normalizeDaycare(raw.daycare),
    flowerClaimedStamp: typeof raw.flowerClaimedStamp === 'string' ? raw.flowerClaimedStamp : '',
    visitedLocations: uniqueStrings(raw.visitedLocations),
    hmPassed: uniqueStrings(raw.hmPassed),
    foundPlaces: uniqueStrings(raw.foundPlaces),
    stageProgressMemo: isPlain(raw.stageProgressMemo)
      ? Object.fromEntries(Object.entries(cloneData(raw.stageProgressMemo)).filter(([, prog]) => isPlain(prog)))
      : {},
  };
  if (raw.askSwitchOff !== true) delete merged.askSwitchOff; // `교체할지 묻기` is on unless switched off
  if (typeof merged.rivalName !== 'string' || !merged.rivalName.trim()) merged.rivalName = rivalNameOf(region);
  merged.safari = normalizeSafari(raw.safari);
  merged.honeyTrees = normalizeHoney(raw.honeyTrees);
  merged.berries = normalizeBerries(raw.berries);
  merged.underground = normalizeUnderground(raw.underground);
  merged.frontier = normalizeFrontier(raw.frontier);
  merged.battlezone = normalizeBattlezone(raw.battlezone);
  merged.battleground = normalizeBattleground(raw.battleground);
  merged.resort = normalizeResort(raw.resort);
  merged.people = normalizePeople(raw.people);
  merged.poffins = normalizePoffins(raw.poffins);
  merged.gameCorner = normalizeGameCorner(raw.gameCorner);
  merged.trainerWins = normalizeTrainerWins(raw.trainerWins);
  merged.looksSeen = normalizeLooksSeen(raw.looksSeen);
  merged.leagueRun = normalizeLeagueRun(raw.leagueRun, region);
  merged.seeker = normalizeSeeker(raw.seeker);
  for (const [key, normalize] of Object.entries(OWN_PARTS)) if (raw[key] !== undefined) merged[key] = normalize(raw[key]);
  // Saved between the end of a contest battle and what follows from it (before release 473): on with the search.
  if (!merged.activeBattle && merged.bugContest?.run?.phase === 'battle') merged.bugContest.run.phase = 'walk';
  merged.dowsing = typeof raw.dowsing === 'string' && raw.dowsing ? raw.dowsing : null;
  migrationOf(regionId)?.migrate(merged, raw);
  if (merged.expShareOff !== true) delete merged.expShareOff;
  merged.pendingAsk = normalizePendingAsk(raw.pendingAsk);
  if (!merged.pendingAsk) delete merged.pendingAsk;
  // Saves from before `wildSteps` keep the wild battles they already won toward the next trainer.
  if (raw.stageProgress && typeof raw.stageProgress === 'object' && raw.stageProgress.wildSteps == null) {
    merged.stageProgress.wildSteps = Math.max(0, Math.floor(Number(raw.stageProgress.wildWins) || 0));
  }
  merged.boxMeta = normalizeBoxMeta(raw.boxMeta);
  if (Array.isArray(raw.pcOverflow)) merged.pcOverflow = cloneData(raw.pcOverflow);
  merged.nationalDex = Boolean(raw.nationalDex === true || isOakNationalDexCleared(merged, region));
  ensurePC(merged);
  for (const mon of [...merged.party, ...merged.boxes.flat(), ...(merged.pcOverflow || [])]) normalizeMonMeta(mon);
  for (const slot of [...merged.daycare.slots, merged.daycareSolo]) if (slot) normalizeMonMeta(slot.mon);
  return merged;
}

function mergeSave(raw) {
  const base = createEmptySave();
  if (!raw || typeof raw !== 'object') return base;
  const regions = {};
  const rawRegions = raw.regions && typeof raw.regions === 'object' ? raw.regions : {};
  const regionIds = new Set([firstRegionId(), ...Object.keys(rawRegions)]);
  for (const id of regionIds) {
    regions[id] = mergeRegionState(id, rawRegions[id]);
  }
  return syncDevFlag({
    version: 1,
    currentRegion: raw.currentRegion && regions[raw.currentRegion] ? raw.currentRegion : null,
    regions,
    crossRegionBank: Array.isArray(raw.crossRegionBank) ? cloneData(raw.crossRegionBank) : [],
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
    ...mergeDevFields(raw),
  });
}

/**
 * Mirrors `state.devMode` into each region (`rs.devMode`), because the battle and story engines only
 * receive the region state. Repel steps never exist in dev mode — only `rs.devNoWild` ON/OFF does.
 */
function syncDevFlag(state) {
  for (const [rid, rs] of Object.entries(state.regions || {})) {
    if (!isObject(rs)) continue;
    if (state.devMode !== true) {
      delete rs.devMode;
      continue;
    }
    rs.devMode = true;
    if (state.devBackup?.[rid]) {
      rs.repelRemaining = 0;
      rs.repelActiveType = null;
      rs.devNoWild = rs.devNoWild === true;
    }
  }
  return state;
}

/** Developer mode fields: the backup is kept byte-for-byte (never normalized) so OFF restores losslessly. */
function mergeDevFields(raw) {
  const out = {};
  if (raw.devMode === true) out.devMode = true;
  if (raw.devBackup && typeof raw.devBackup === 'object' && Object.keys(raw.devBackup).length > 0) {
    out.devBackup = cloneData(raw.devBackup);
  }
  return out;
}

function buildSummary(state) {
  const regions = {};
  for (const [id, rs] of Object.entries(state.regions || {})) {
    regions[id] = {
      started: Boolean(rs.started),
      playerName: rs.playerName || '트레이너',
      stageId: rs.stageId || null,
      badges: Array.isArray(rs.badges) ? rs.badges.length : 0,
      partyCount: Array.isArray(rs.party) ? rs.party.length : 0,
      pokedexSeen: Array.isArray(rs.pokedexSeen) ? rs.pokedexSeen.length : 0,
      pokedexCaught: Array.isArray(rs.pokedexCaught) ? rs.pokedexCaught.length : 0,
      championCleared: Boolean(rs.championCleared),
      money: rs.money ?? 0,
      battlesWon: rs.battlesWon ?? 0,
      playTurns: rs.playTurns ?? 0,
      pointsSpent: rs.pointsSpent ?? 0,
    };
  }
  return {
    version: state.version ?? 1,
    currentRegion: state.currentRegion ?? null,
    updatedAt: state.updatedAt,
    crossRegionBankCount: Array.isArray(state.crossRegionBank) ? state.crossRegionBank.length : 0,
    regions,
  };
}

/** A save from elsewhere (shared progress) brought to the current shape. */
export const normalizeSave = (raw) => mergeSave(raw);

/** Small side records next to the save (`cloud` = sync state, `backup` = progress set aside by a choice). */
export const readSaveNote = (api, name) => idbGet(`${getStoreKey(api)}:${name}`);
export const writeSaveNote = (api, name, value) => idbPut(`${getStoreKey(api)}:${name}`, value);
/** The `cloud` note speaks of the save on the disk, so a window whose save is not that one leaves it alone (`StaleSaveError`). */
export const writeSyncNote = (api, value) => idbPutChecked(`${getStoreKey(api)}:cloud`, value, getStoreKey(api));

/** The region the save on this device stands in, read ahead of `loadSave` so that its files can be fetched meanwhile. */
export async function readSavedRegion(api) {
  const id = (await idbGet(getStoreKey(api)))?.currentRegion;
  return typeof id === 'string' && id ? id : null;
}

/**
 * `story`: the story of the first region, or `async (regionId) => story`, asked only for a save so old that its lines have to
 * be counted again. Rejects when the save cannot be read: a new game is only what a device without a save gets.
 */
export async function loadSave(api, story) {
  const raw = await idbGet(getStoreKey(api));
  seen.set(getStoreKey(api), markOf(raw));
  const save = mergeSave(raw);
  for (const [id, old] of Object.entries(raw?.regions || {})) {
    const rules = migrationOf(id);
    if (!story || !rules?.needsStory(old)) continue;
    rules.migrateWithStory(save.regions[id], typeof story === 'function' ? await story(id) : story);
  }
  return save;
}

/** Rejects when the save did not reach the disk (`StaleSaveError`: another window went on with it); `state` itself stays usable. */
export async function saveState(api, state) {
  const key = getStoreKey(api);
  const normalized = mergeSave(state);
  normalized.updatedAt = Date.now();
  if (state && typeof state === 'object') {
    state.updatedAt = normalized.updatedAt;
  }
  // The mark is only on the disk: `mergeSave` drops it, so it never reaches the shared progress.
  saveNo += 1;
  await idbPutChecked(key, { ...normalized, savedBy: PAGE, savedNo: saveNo }, key);
  if (api?.store?.set && typeof api.store.set === 'function') {
    try {
      await Promise.resolve(api.store.set(buildSummary(normalized)));
    } catch {
      // Lightweight mirror failure should not break IDB save.
    }
  }
  return normalized;
}

export function startNewRegion(state, regionId) {
  if (!state || typeof state !== 'object') {
    throw new Error('저장된 모험을 읽지 못했어요.');
  }
  if (!state.regions || typeof state.regions !== 'object') {
    state.regions = {};
  }
  // Does not carry over Pokémon from any previous region; existing regions stay intact.
  const fresh = createEmptyRegionState(regionId);
  state.regions[regionId] = fresh;
  state.currentRegion = regionId;
  syncDevFlag(state);
  state.updatedAt = Date.now();
  return fresh;
}

const LAST_MON_REASON = '파티에 한 마리는 남겨 두어야 해요.';

/**
 * Why `mon` cannot be put away or let go ('' = it can): it is the one in the bug-catching contest, until the judging, or it is in the battle
 * going on. That one fights as a copy, and what it wins is written back to the party only: from a box or the bank it would be lost.
 */
export function contestHoldKo(rs, mon) {
  if (!mon) return '';
  const run = rs?.bugContest?.run && contestOf(rs).run;
  if (run && !run.result && mon.uid === run.leadUid) return '곤충채집 대회에 참가 중인 포켓몬이에요.';
  const battle = rs?.activeBattle;
  return mon.uid && battle && !battle.outcome && battle.playerSide?.team?.some((m) => m?.uid === mon.uid) ? '배틀 중인 포켓몬이에요.' : '';
}

/** Why `leaves` cannot leave the party while `comes` join it ('' = they can). An egg does not count as the one that stays. */
export function partyLeaveKo(rs, leaves, comes = []) {
  const held = leaves.map((m) => contestHoldKo(rs, m)).find(Boolean);
  if (held) return held;
  return [...rs.party.filter((m) => !leaves.includes(m)), ...comes].some((m) => m && !m.isEgg) ? '' : LAST_MON_REASON;
}

export function depositToCrossRegionBank(state, regionId, source = 'party', boxIdx = 0, slotIdx = 0) {
  const region = state?.regions?.[regionId];
  if (!region) {
    return { ok: false, reason: '없는 지방이에요.' };
  }
  if (region.championCleared !== true) {
    return { ok: false, reason: '챔피언이 되면 다른 지방 보관함에 맡길 수 있어요.' };
  }
  if (!Array.isArray(state.crossRegionBank)) {
    state.crossRegionBank = [];
  }

  let mon = null;
  if (source === 'party') {
    const idx = arguments.length === 4 ? boxIdx : slotIdx;
    if (idx < 0 || idx >= region.party.length || !region.party[idx]) {
      return { ok: false, reason: '고른 자리에 포켓몬이 없어요.' };
    }
    const why = partyLeaveKo(region, [region.party[idx]]);
    if (why) return { ok: false, reason: why };
    [mon] = region.party.splice(idx, 1);
  } else if (source === 'box') {
    const box = ensurePC(region)[boxIdx];
    mon = box?.[slotIdx] || null;
    if (!mon) {
      return { ok: false, reason: '고른 자리에 포켓몬이 없어요.' };
    }
    const held = contestHoldKo(region, mon);
    if (held) return { ok: false, reason: held };
    box[slotIdx] = null;
  } else {
    return { ok: false, reason: '맡길 수 없는 자리예요.' };
  }

  mon.originRegion = mon.originRegion || regionId;
  state.crossRegionBank.push(putAway(mon));
  state.updatedAt = Date.now();
  return { ok: true, mon, bankIdx: state.crossRegionBank.length - 1 };
}

export function withdrawFromCrossRegionBank(state, regionId, bankIdx) {
  const region = state?.regions?.[regionId];
  if (!region) {
    return { ok: false, reason: '없는 지방이에요.' };
  }
  if (region.championCleared !== true) {
    return { ok: false, reason: '챔피언이 되면 다른 지방 포켓몬을 꺼낼 수 있어요.' };
  }
  if (!Array.isArray(state.crossRegionBank) || bankIdx < 0 || bankIdx >= state.crossRegionBank.length) {
    return { ok: false, reason: '보관함에 그 포켓몬이 없어요.' };
  }

  const mon = state.crossRegionBank[bankIdx];
  let destination = 'party';
  let targetBoxIdx = null;
  if (region.party.length < MAX_PARTY_SIZE) {
    state.crossRegionBank.splice(bankIdx, 1);
    region.party.push(mon);
  } else {
    const placed = placeInFirstFreeSlot(region, mon);
    if (!placed) {
      return { ok: false, reason: '파티와 PC 박스가 모두 가득 찼어요.' };
    }
    state.crossRegionBank.splice(bankIdx, 1);
    targetBoxIdx = placed.boxIdx;
    destination = 'box';
  }

  markCaught(region, mon.key);
  state.updatedAt = Date.now();
  return { ok: true, mon, destination, boxIdx: targetBoxIdx };
}

export function depositToPC(regionState, partyIdx, boxIdx = 0) {
  if (!regionState || !Array.isArray(regionState.party)) {
    return { ok: false, reason: '저장된 모험을 읽지 못했어요.' };
  }
  if (partyIdx < 0 || partyIdx >= regionState.party.length || !regionState.party[partyIdx]) {
    return { ok: false, reason: '고른 자리에 포켓몬이 없어요.' };
  }
  const why = partyLeaveKo(regionState, [regionState.party[partyIdx]]);
  if (why) return { ok: false, reason: why };
  const box = ensurePC(regionState)[boxIdx];
  if (!box) {
    return { ok: false, reason: '없는 박스예요.' };
  }
  const slotIdx = box.findIndex((m) => !m);
  if (slotIdx === -1) {
    return { ok: false, reason: '고른 박스가 가득 찼어요.' };
  }
  const [mon] = regionState.party.splice(partyIdx, 1);
  box[slotIdx] = putAway(mon);
  return { ok: true, mon, boxIdx, slotIdx };
}

export function withdrawFromPC(regionState, boxIdx, slotIdx) {
  if (!regionState || !Array.isArray(regionState.party)) {
    return { ok: false, reason: '저장된 모험을 읽지 못했어요.' };
  }
  if (regionState.party.length >= MAX_PARTY_SIZE) {
    return { ok: false, reason: '파티에는 여섯 마리까지 데리고 다닐 수 있어요.' };
  }
  const box = ensurePC(regionState)[boxIdx];
  const mon = box?.[slotIdx];
  if (!mon) {
    return { ok: false, reason: '고른 자리에 포켓몬이 없어요.' };
  }
  box[slotIdx] = null;
  regionState.party.push(mon);
  return { ok: true, mon, partyIdx: regionState.party.length - 1 };
}

/* ------------------------------------------------------------------ */
/* PC & party operations                                               */
/*                                                                     */
/* Location (`loc`): { area: 'party', idx } | { area: 'box', boxIdx, slotIdx } */
/* Every helper checks first and changes nothing when it returns ok: false. */
/* ------------------------------------------------------------------ */

const NO_MON_REASON = '고른 자리에 포켓몬이 없어요.';
const BAD_SLOT_REASON = '옮길 수 없는 자리예요.';
const BAD_BOX_REASON = '없는 박스예요.';
const fail = (reason, extra) => ({ ok: false, reason, ...extra });

function isValidLoc(loc) {
  if (loc?.area === 'party') return inRange(loc.idx, MAX_PARTY_SIZE);
  return loc?.area === 'box' && inRange(loc.boxIdx, PC_BOX_COUNT) && inRange(loc.slotIdx, PC_BOX_CAPACITY);
}

const isSameLoc = (a, b) =>
  a.area === b.area && (a.area === 'party' ? a.idx === b.idx : a.boxIdx === b.boxIdx && a.slotIdx === b.slotIdx);

/** The Pokémon at `loc`, or null for an empty / invalid slot. */
export function getMonAt(rs, loc) {
  if (!rs || !isValidLoc(loc)) return null;
  if (loc.area === 'party') return rs.party?.[loc.idx] || null;
  return ensurePC(rs)[loc.boxIdx][loc.slotIdx] || null;
}

function setMonAt(rs, loc, mon) {
  if (loc.area === 'party') rs.party[loc.idx] = mon;
  else rs.boxes[loc.boxIdx][loc.slotIdx] = putAway(mon);
}

/** Swaps two party slots (index 0 is the lead). */
export function reorderParty(rs, fromIdx, toIdx) {
  const party = rs?.party;
  if (!Array.isArray(party) || !inRange(fromIdx, party.length) || !inRange(toIdx, party.length)) {
    return fail(BAD_SLOT_REASON);
  }
  [party[fromIdx], party[toIdx]] = [party[toIdx], party[fromIdx]];
  return { ok: true, mon: party[toIdx], fromIdx, toIdx };
}

/**
 * Moves the move at `fromIdx` to `toIdx` of the Pokémon at `loc` (splice-move: the others shift).
 * Move objects are moved as-is, so slug / pp / maxPp are never lost.
 */
export function reorderMoves(rs, loc, fromIdx, toIdx) {
  const mon = getMonAt(rs, loc);
  if (!mon) return fail(isValidLoc(loc) ? NO_MON_REASON : BAD_SLOT_REASON);
  const moves = mon.moves;
  if (!Array.isArray(moves) || !inRange(fromIdx, moves.length) || !inRange(toIdx, moves.length)) {
    return fail('기술 순서를 바꾸지 못했어요.');
  }
  if (fromIdx !== toIdx) {
    const [moved] = moves.splice(fromIdx, 1);
    moves.splice(toIdx, 0, moved);
  }
  return { ok: true, moves };
}

/**
 * Moves the Pokémon at `from` to `to`, swapping when `to` is occupied.
 * The party never has holes: dropping on an empty party slot appends at the end.
 * `action`: 'move' | 'swap' | 'none' (same slot). `to` in the result is where the Pokémon ended up.
 */
export function moveOrSwapSlot(rs, from, to) {
  if (!rs || !Array.isArray(rs.party) || !isValidLoc(from) || !isValidLoc(to)) return fail(BAD_SLOT_REASON);
  const mon = getMonAt(rs, from);
  if (!mon) return fail(NO_MON_REASON);
  if (isSameLoc(from, to)) return { ok: true, action: 'none', mon, other: null, from, to };
  const other = getMonAt(rs, to);
  if (from.area !== to.area) {
    const [leaves, comes] = from.area === 'party' ? [mon, other] : [other, mon];
    const why = leaves && partyLeaveKo(rs, [leaves], [comes]);
    if (why) return fail(why);
  }
  if (other) {
    setMonAt(rs, from, other);
    setMonAt(rs, to, mon);
    return { ok: true, action: 'swap', mon, other, from, to };
  }
  if (from.area === 'party') {
    rs.party.splice(from.idx, 1);
  } else {
    setMonAt(rs, from, null);
  }
  let dest = to;
  if (to.area === 'party') {
    rs.party.push(mon);
    dest = { area: 'party', idx: rs.party.length - 1 };
  } else {
    setMonAt(rs, to, mon);
  }
  return { ok: true, action: 'move', mon, other: null, from, to: dest };
}

/**
 * Moves several box slots into the free slots of `targetBoxIdx`, in order, until that box is full.
 * Empty sources and Pokémon already in the target box are skipped. `ok` is false when nothing moved.
 */
export function multiMovePC(rs, sources, targetBoxIdx) {
  if (!rs || !Array.isArray(sources) || !inRange(targetBoxIdx, PC_BOX_COUNT)) {
    return fail(BAD_BOX_REASON, { moved: 0, full: false, moves: [] });
  }
  const target = ensurePC(rs)[targetBoxIdx];
  const moves = [];
  let full = false;
  for (const src of sources) {
    const from = { area: 'box', boxIdx: src?.boxIdx, slotIdx: src?.slotIdx };
    const mon = getMonAt(rs, from);
    if (!mon || from.boxIdx === targetBoxIdx) continue;
    const slotIdx = target.findIndex((m) => !m);
    if (slotIdx === -1) {
      full = true;
      break;
    }
    setMonAt(rs, from, null);
    target[slotIdx] = mon;
    moves.push({ from, to: { area: 'box', boxIdx: targetBoxIdx, slotIdx } });
  }
  const result = { moved: moves.length, full, moves };
  if (moves.length > 0) return { ok: true, ...result };
  return fail(full ? '고른 박스가 가득 찼어요.' : '옮길 포켓몬이 없어요.', result);
}

/** Renames a box (trimmed, cut to 16 characters). */
export function renameBox(rs, boxIdx, name) {
  if (!rs || !inRange(boxIdx, PC_BOX_COUNT)) return fail(BAD_BOX_REASON);
  const clean = cleanBoxName(name);
  if (!clean) return fail('박스 이름을 입력해 주세요.');
  ensurePC(rs);
  rs.boxMeta[boxIdx].name = clean;
  return { ok: true, boxIdx, name: clean };
}

/** Toggles one of the six markings (see MON_MARKINGS for the order). */
export function toggleMonMarking(rs, loc, markIdx) {
  const mon = getMonAt(rs, loc);
  if (!mon) return fail(NO_MON_REASON);
  if (!inRange(markIdx, MON_MARKINGS.length)) return fail('마킹을 바꾸지 못했어요.');
  mon.markings = normalizeMarkings(mon.markings);
  mon.markings[markIdx] = !mon.markings[markIdx];
  return { ok: true, mon, markings: [...mon.markings] };
}

/** Replaces all six markings at once. */
export function setMonMarkings(rs, loc, markings) {
  const mon = getMonAt(rs, loc);
  if (!mon) return fail(NO_MON_REASON);
  if (!Array.isArray(markings)) return fail('마킹을 바꾸지 못했어요.');
  mon.markings = normalizeMarkings(markings);
  return { ok: true, mon, markings: [...mon.markings] };
}

function addToBag(rs, slug, delta) {
  if (!isObject(rs.bag)) rs.bag = {};
  const next = (rs.bag[slug] || 0) + delta;
  if (next > 0) rs.bag[slug] = next;
  else delete rs.bag[slug];
}

// The dev bag is always ×999, so held items neither use it up nor add to it.
const isBagInfinite = (rs, opts) => opts?.devMode === true || rs?.devMode === true;

/** Anything from the bag but key items and machines can be held, whether it does something in battle or not. */
export const isHoldable = (item) => Boolean(item?.pocket) && item.pocket !== 'key';

const EGG_ITEM_REASON = '알에는 도구를 지니게 할 수 없어요.';

/** Gives a bag item to the Pokémon; the item it was holding goes back to the bag (`returned`). `opts.item` is its data. */
export function giveHeldItem(rs, loc, itemId, opts) {
  const mon = getMonAt(rs, loc);
  if (!mon) return fail(NO_MON_REASON);
  if (mon.isEgg) return fail(EGG_ITEM_REASON);
  if (!itemId || typeof itemId !== 'string') return fail('없는 도구예요.');
  if (/^(tm|hm)-/.test(itemId) || (opts?.item && !isHoldable(opts.item))) return fail('지닐 수 없는 도구예요.');
  const infinite = isBagInfinite(rs, opts);
  if (!infinite && !(rs.bag?.[itemId] > 0)) return fail('가방에 그 도구가 없어요.');
  const returned = mon.heldItem || null;
  if (!infinite) {
    addToBag(rs, itemId, -1);
    if (returned) addToBag(rs, returned, 1);
  }
  mon.heldItem = itemId;
  return { ok: true, mon, itemId, returned };
}

/** Takes the held item back into the bag. */
export function takeHeldItem(rs, loc, opts) {
  const mon = getMonAt(rs, loc);
  if (!mon) return fail(NO_MON_REASON);
  const itemId = mon.heldItem;
  if (!itemId) return fail('지니고 있는 도구가 없어요.');
  if (!isBagInfinite(rs, opts)) addToBag(rs, itemId, 1);
  mon.heldItem = null;
  return { ok: true, mon, itemId };
}

/** Exchanges the held items of two Pokémon (one side may be empty-handed). The bag is not involved. */
export function swapHeldItems(rs, locA, locB) {
  const a = getMonAt(rs, locA);
  const b = getMonAt(rs, locB);
  if (!a || !b) return fail(NO_MON_REASON);
  if (a === b) return fail('서로 다른 포켓몬을 골라 주세요.');
  if (!a.heldItem && !b.heldItem) return fail('바꿀 도구가 없어요.');
  if ((a.isEgg && b.heldItem) || (b.isEgg && a.heldItem)) return fail(EGG_ITEM_REASON);
  [a.heldItem, b.heldItem] = [b.heldItem || null, a.heldItem || null];
  return { ok: true, monA: a, monB: b };
}

/** Releases a Pokémon for good. Its held item goes back to the bag (`returned`). */
export function releasePokemon(rs, loc) {
  const mon = getMonAt(rs, loc);
  if (!mon) return fail(NO_MON_REASON);
  const why = loc.area === 'party' ? partyLeaveKo(rs, [mon]) : contestHoldKo(rs, mon);
  if (why) return fail(why);
  if (loc.area === 'party') {
    rs.party.splice(loc.idx, 1);
  } else {
    setMonAt(rs, loc, null);
  }
  const returned = mon.heldItem || null;
  if (returned && !isBagInfinite(rs)) addToBag(rs, returned, 1);
  return { ok: true, mon, returned };
}

const speciesOf = (db, mon) => db?.pokedex?.species?.[String(mon?.key)] || null;
const FORM_DEX_ID = { rotom: 479, shaymin: 492 };

function dexNo(db, mon) {
  const key = String(mon.key);
  return speciesOf(db, mon)?.dexId ?? (parseInt(key, 10) || FORM_DEX_ID[key.split('-')[0]] || 9999);
}

/**
 * Sorts a box and packs it from slot 0.
 * 'dex' (national no.), 'level' (high → low), 'name' (nickname), 'type' (needs `db`; without it falls back to 'dex').
 */
export function sortBox(rs, boxIdx, mode, db = null) {
  if (!rs || !inRange(boxIdx, PC_BOX_COUNT)) return fail(BAD_BOX_REASON);
  const nameOf = (m) => String(m.nickname || speciesOf(db, m)?.nameKo || m.key);
  const typeOf = (m) => (speciesOf(db, m)?.types || []).join('/');
  const compare = {
    dex: () => 0,
    level: (a, b) => (b.level || 0) - (a.level || 0),
    name: (a, b) => nameOf(a).localeCompare(nameOf(b), 'ko'),
    type: (a, b) => typeOf(a).localeCompare(typeOf(b)),
  }[mode];
  if (!compare) return fail('정렬하지 못했어요.');
  const boxes = ensurePC(rs);
  const mons = boxes[boxIdx].filter(Boolean).sort(
    (a, b) => compare(a, b) || dexNo(db, a) - dexNo(db, b) || (b.level || 0) - (a.level || 0)
  );
  boxes[boxIdx] = [...mons, ...Array(PC_BOX_CAPACITY - mons.length).fill(null)];
  return { ok: true, boxIdx, mode, count: mons.length };
}

/**
 * Searches all 18 boxes. Criteria are combined with AND; an empty filter matches every Pokémon.
 * `query`: nickname / species name / exact key or dex no. · `marking`: index or name from MON_MARKINGS.
 */
export function searchPC(rs, db, filter = {}) {
  const matches = [];
  const counts = Array(PC_BOX_COUNT).fill(0);
  if (!rs) return fail('저장된 모험을 읽지 못했어요.', { matches, counts, total: 0 });
  const { query, type, marking, shinyOnly, heldOnly } = filter || {};
  const q = String(query ?? '').trim().toLowerCase();
  const hasMarking = marking != null && marking !== '';
  const markIdx = typeof marking === 'string' && MON_MARKINGS.includes(marking)
    ? MON_MARKINGS.indexOf(marking)
    : Number(marking);
  ensurePC(rs).forEach((box, boxIdx) => {
    box.forEach((mon, slotIdx) => {
      if (!mon) return;
      const sp = speciesOf(db, mon);
      if (q) {
        const byName = [mon.nickname, sp?.nameKo, sp?.nameEn].some((n) => n && String(n).toLowerCase().includes(q));
        if (!byName && String(mon.key) !== q && String(dexNo(db, mon)) !== q) return;
      }
      if (type && !sp?.types?.includes(type)) return;
      if (hasMarking && mon.markings?.[markIdx] !== true) return;
      if (shinyOnly && !mon.shiny) return;
      if (heldOnly && !mon.heldItem) return;
      matches.push({ boxIdx, slotIdx, mon });
      counts[boxIdx] += 1;
    });
  });
  return { ok: true, matches, counts, total: matches.length };
}

export function markSeen(regionState, key) {
  if (!regionState || key == null) return false;
  if (!Array.isArray(regionState.pokedexSeen)) regionState.pokedexSeen = [];
  const k = String(key);
  if (!regionState.pokedexSeen.includes(k)) {
    regionState.pokedexSeen.push(k);
    return true;
  }
  return false;
}

export function markCaught(regionState, key) {
  if (!regionState || key == null) return false;
  markSeen(regionState, key);
  if (!Array.isArray(regionState.pokedexCaught)) regionState.pokedexCaught = [];
  const k = String(key);
  if (!regionState.pokedexCaught.includes(k)) {
    regionState.pokedexCaught.push(k);
    return true;
  }
  return false;
}

/* ------------------------------------------------------------------ */
/* Developer mode (admin accounts only — gated by the caller)          */
/* ------------------------------------------------------------------ */

/** The Fire type stands in for the partner nobody picked. */
const devStarterOf = (region) => region?.starterIds?.[1] ?? null;
export const DEV_ARCEUS_KEY = '493';
export const DEV_ARCEUS_MOVES = Object.freeze(['judgment', 'spacial-rend', 'roar-of-time', 'phantom-force']);
export const DEV_ITEM_QTY = 999;
export const DEV_MONEY = 9999999;

/** Every item in `db.items` at 999 — called after any dev-mode action so nothing ever runs out. */
export function refillDevBag(db, regionState) {
  if (!regionState) return;
  if (!regionState.bag || typeof regionState.bag !== 'object') regionState.bag = {};
  for (const slug of Object.keys(db?.items || {})) {
    regionState.bag[slug] = DEV_ITEM_QTY;
  }
}

/** Developer mode goes on in the region `rid`: that one is kept as it was, too, before the bag of ×999 reaches it. */
export function keepDevBackup(state, rid) {
  if (state?.devMode !== true || !rid || !state.regions?.[rid]) return false;
  if (!isObject(state.devBackup)) state.devBackup = {};
  if (state.devBackup[rid]) return false;
  state.devBackup[rid] = cloneData(state.regions[rid]);
  syncDevFlag(state);
  return true;
}

/**
 * Turns developer mode on for `regionId`: the region is backed up untouched, then the active party
 * becomes a single Lv.100 shiny Arceus.
 * `makeMon(key, level, opts)` is injected (createMon bound to db) to keep this module free of engine imports.
 */
export function enableDevMode(db, state, regionId, makeMon) {
  if (!state || typeof state !== 'object' || typeof makeMon !== 'function') {
    return { ok: false, reason: '저장된 모험을 읽지 못했어요.' };
  }
  const rid = regionId || regionIdOf(state);
  if (!state.regions || typeof state.regions !== 'object') state.regions = {};
  if (!state.regions[rid]) state.regions[rid] = createEmptyRegionState(rid);
  if (!state.devBackup || typeof state.devBackup !== 'object') state.devBackup = {};
  if (!state.devBackup[rid]) {
    state.devBackup[rid] = cloneData(state.regions[rid]);
  }
  const rs = state.regions[rid];
  state.devMode = true;
  rs.devNoWild = false;
  syncDevFlag(state);
  if (!rs.started) {
    rs.started = true;
    if (!rs.starterKey) {
      rs.starterKey = devStarterOf(regionById(rid));
      rs.starterSlug = db?.pokedex?.species?.[rs.starterKey]?.slug ?? null;
    }
  }

  // A battle saved before dev mode keeps a stale copy of the party — drop it so the new lead takes effect.
  rs.activeBattle = null;

  const arceus = makeMon(DEV_ARCEUS_KEY, 100, {
    shiny: true,
    nickname: '아르세우스',
    moves: [...DEV_ARCEUS_MOVES],
    metLocation: '개발자 모드',
  });
  arceus.devMon = true;
  rs.party = [arceus];
  markCaught(rs, DEV_ARCEUS_KEY);

  refillDevBag(db, rs);
  rs.money = DEV_MONEY;
  state.updatedAt = Date.now();
  return { ok: true, regionState: rs };
}

/* ------------------------------------------------------------------ */
/* Repair                                                              */
/* ------------------------------------------------------------------ */

/** Hatched in the middle of a speed mode battle (before release 461), a Pokémon was given the egg's values: no moves, every stat 1. */
const isBrokenHatchling = (mon) => isObject(mon) && !mon.isEgg && (!Array.isArray(mon.moves) || mon.moves.length === 0);

/**
 * Gives broken hatchlings the stats of their own IVs, nature and level and the level-up moves back, wherever they are kept:
 * party, boxes, overflow, Day Care, bank, and the copy a battle in progress would write back. All others stay untouched.
 * `makeMon(key, level, opts)` is createMon bound to db. Returns how many Pokémon were repaired (battle copies not counted).
 */
export function repairHatchlings(state, makeMon) {
  const repair = (mon) => {
    if (!isBrokenHatchling(mon)) return 0;
    let whole = null;
    try {
      const ivs = normalizeStatBlock(mon.ivs, IV_MAX);
      for (const k of Array.isArray(mon.hyper) ? mon.hyper : []) ivs[k] = IV_MAX; // Bottle Caps
      whole = makeMon(mon.key, mon.level, { ivs, evs: normalizeEvs(mon.evs), nature: mon.mint || mon.nature || 'hardy' }); // a mint counts first
    } catch {
      return 0; // a species this version does not know
    }
    Object.assign(mon, { stats: whole.stats, maxHp: whole.maxHp, hp: whole.maxHp, moves: whole.moves });
    return 1;
  };
  let count = 0;
  for (const rs of Object.values(state?.regions || {})) {
    if (!isObject(rs)) continue;
    const kept = [rs.party, ...(Array.isArray(rs.boxes) ? rs.boxes : []), rs.pcOverflow, [...(rs.daycare?.slots || []), rs.daycareSolo].map((slot) => slot?.mon)];
    for (const list of kept) for (const mon of Array.isArray(list) ? list : []) count += repair(mon);
    for (const mon of rs.activeBattle?.playerSide?.team || []) repair(mon);
  }
  for (const mon of Array.isArray(state?.crossRegionBank) ? state.crossRegionBank : []) count += repair(mon);
  return count;
}

/**
 * Turns developer mode off and restores every backed-up region exactly as it was before ON. A backup from before a new
 * `storyRev` is brought to the layout of today first: put back as it is, every save would move its progress once more.
 */
export function disableDevMode(state) {
  if (!state || typeof state !== 'object') return { ok: false, restored: [] };
  const restored = [];
  const backup = state.devBackup && typeof state.devBackup === 'object' ? state.devBackup : {};
  if (!state.regions || typeof state.regions !== 'object') state.regions = {};
  for (const rid of Object.keys(backup)) {
    const current = (Number(backup[rid]?.storyRev) || 1) === storyRevOf(regionById(rid));
    state.regions[rid] = current ? cloneData(backup[rid]) : normalizeRegionState(backup[rid], rid);
    delete backup[rid];
    restored.push(rid);
  }
  delete state.devBackup;
  state.devMode = false;
  syncDevFlag(state);
  state.updatedAt = Date.now();
  return { ok: true, restored };
}

/**
 * A battle lost in a town flown to that has a Pokémon Center: the party is looked after right there. The story stays where it
 * waited, and so does `lastCenterStageId`: a loss on the road back must not carry the player off to this town.
 */
export function recoverHere(regionState, paid = 0) {
  regionState.activeBattle = null;
  if (regionState.stageProgress) delete regionState.stageProgress.lastBattle;
  regionState.money = Math.max(0, (regionState.money || 0) - paid);
  healParty(regionState);
}

/** Jumps straight to a story stage with fresh progress (dev mode). */
export function devJumpToStage(regionState, stageId) {
  if (!regionState || !stageId) return false;
  regionState.activeBattle = null;
  regionState.leagueRun = null;
  delete regionState.currentFlyId;
  regionState.stageId = stageId;
  regionState.stageProgress = createEmptyStageProgress();
  if (Array.isArray(regionState.completedStages)) {
    // Re-entering a town must show its hub again.
    regionState.completedStages = regionState.completedStages.filter((id) => id !== stageId);
  }
  return true;
}

/** Adds a generated Pokémon to the party or the PC (dev mode generator). */
export function devAddMon(regionState, mon, dest = 'party') {
  if (!regionState || !mon) return { ok: false, reason: '포켓몬을 만들 수 없어요.' };
  if (!Array.isArray(regionState.party)) regionState.party = [];
  if (dest === 'party') {
    if (regionState.party.length >= MAX_PARTY_SIZE) {
      return { ok: false, reason: '파티가 가득 찼어요. PC 박스에 넣어 주세요.' };
    }
    regionState.party.push(mon);
  } else {
    storeMonInPC(regionState, mon);
  }
  markCaught(regionState, mon.key);
  return { ok: true, mon, dest };
}

/* ------------------------------------------------------------------ */
/* Game reset (game save only — study records and study points are     */
/* owned by the card site and are never touched here)                  */
/* ------------------------------------------------------------------ */

/** Resets one region to a fresh start. Other regions and the cross-region bank are kept. */
export function resetRegionSave(save, regionId) {
  if (!save || typeof save !== 'object') return { ok: false, reason: '저장된 모험을 읽지 못했어요.' };
  const rid = regionId || regionIdOf(save);
  if (!save.regions || typeof save.regions !== 'object') save.regions = {};
  save.regions[rid] = createEmptyRegionState(rid);
  // A dev-mode backup of this region would bring the old progress back on dev OFF — drop it too.
  if (save.devBackup && typeof save.devBackup === 'object') {
    delete save.devBackup[rid];
    if (Object.keys(save.devBackup).length === 0) {
      delete save.devBackup;
      save.devMode = false;
    }
    keepDevBackup(save, rid); // still on, for the sake of another region: the fresh start is what OFF comes back to
  } else if (save.devMode === true) {
    save.devMode = false;
  }
  syncDevFlag(save);
  save.updatedAt = Date.now();
  return { ok: true, regionId: rid, regionState: save.regions[rid] };
}

/** Resets every region and the cross-region bank, and leaves developer mode off. */
export function resetAllGameSave(save) {
  if (!save || typeof save !== 'object') return { ok: false, reason: '저장된 모험을 읽지 못했어요.' };
  const ids = new Set([firstRegionId(), ...Object.keys(save.regions && typeof save.regions === 'object' ? save.regions : {})]);
  save.regions = {};
  for (const id of ids) save.regions[id] = createEmptyRegionState(id);
  save.crossRegionBank = [];
  save.devMode = false;
  delete save.devBackup; // an empty one would still say that developer mode is on, and hold back the shared progress
  save.updatedAt = Date.now();
  return { ok: true, regions: [...ids] };
}
