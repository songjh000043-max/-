/**
 * Pure persistence & cross-region save state helpers for Pokémon Sinnoh.
 * Owns its own IndexedDB (`dc-game-pokemon`, store `saves`) and gracefully
 * falls back to an in-memory Map when `indexedDB` is unavailable (e.g. Node).
 * Never touches `ctx.state`, `dailycards`, Firestore, or `dc-points:*`.
 */

const IDB_NAME = 'dc-game-pokemon';
const IDB_VERSION = 1;
const IDB_STORE = 'saves';
const MAX_PARTY_SIZE = 6;

/** Platinum PC: 18 boxes of 30 fixed slots (`mon | null`). */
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
import { normalizeResort, normalizeRibbons } from './resort.mjs';
import { normalizeLeagueRun, normalizeSeeker, normalizeTrainerWins } from './trainers.mjs';

export const PC_BOX_COUNT = 18;
export const PC_BOX_CAPACITY = 30;
export const PC_WALLPAPER_COUNT = 6;
export const PC_BOX_NAME_MAX = 16;
export const PARTY_CAPACITY = MAX_PARTY_SIZE;
/** Order of `mon.markings`. */
export const MON_MARKINGS = Object.freeze(['circle', 'triangle', 'square', 'heart', 'star', 'diamond']);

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

function openDatabase() {
  if (typeof indexedDB === 'undefined' || !indexedDB) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet(key) {
  const db = await openDatabase();
  if (!db) {
    return memoryStore.has(key) ? cloneData(memoryStore.get(key)) : null;
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(key);
      req.onsuccess = () => {
        const val = req.result ?? null;
        try { db.close(); } catch {}
        resolve(val);
      };
      req.onerror = () => {
        try { db.close(); } catch {}
        resolve(memoryStore.has(key) ? cloneData(memoryStore.get(key)) : null);
      };
    } catch {
      try { db.close(); } catch {}
      resolve(memoryStore.has(key) ? cloneData(memoryStore.get(key)) : null);
    }
  });
}

async function idbPut(key, value) {
  const snapshot = cloneData(value);
  memoryStore.set(key, snapshot);
  const db = await openDatabase();
  if (!db) return true;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      const req = store.put(snapshot, key);
      req.onsuccess = () => {
        try { db.close(); } catch {}
        resolve(true);
      };
      req.onerror = () => {
        try { db.close(); } catch {}
        resolve(false);
      };
    } catch {
      try { db.close(); } catch {}
      resolve(false);
    }
  });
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

function createEmptyStageProgress() {
  return {
    dialogueIdx: 0,
    afterDialogueIdx: 0,
    wildWins: 0,
    wildSteps: 0,
    trainerIdx: 0,
    bossDone: false,
    rivalDone: false,
    wildBossDone: false,
    rewardClaimed: false,
  };
}

/* ------------------------------------------------------------------ */
/* PC box shape                                                        */
/* ------------------------------------------------------------------ */

const isObject = (v) => Boolean(v) && typeof v === 'object';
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
function placeInFirstFreeSlot(rs, mon) {
  const boxes = ensurePC(rs);
  for (let boxIdx = 0; boxIdx < PC_BOX_COUNT; boxIdx += 1) {
    const slotIdx = boxes[boxIdx].findIndex((m) => !m);
    if (slotIdx === -1) continue;
    boxes[boxIdx][slotIdx] = mon;
    return { boxIdx, slotIdx };
  }
  return null;
}

/** Sends a newly obtained Pokémon to the PC. A completely full PC parks it in `pcOverflow` instead of losing it. */
export function storeMonInPC(rs, mon) {
  const placed = placeInFirstFreeSlot(rs, mon);
  if (!placed) rs.pcOverflow = [...(rs.pcOverflow || []), mon];
  return { ok: true, mon, boxIdx: placed?.boxIdx ?? null, slotIdx: placed?.slotIdx ?? null, overflow: !placed };
}

/**
 * Stage where Professor Oak upgrades the Sinnoh Pokédex to the National Pokédex
 * (first post-game stage after the Hall of Fame, `data/sinnoh_story.json`).
 */
export const NATIONAL_DEX_STAGE_ID = 'pg_rowan_lab';

/** True once the Oak National-Dex stage is in `completedStages` (also covers old saves). */
export function isOakNationalDexCleared(rs) {
  return Array.isArray(rs?.completedStages) && [NATIONAL_DEX_STAGE_ID, 'pg_fight_area'].some((id) => rs.completedStages.includes(id));
}

/** National Pokédex available: developer mode, the saved flag, or the Oak stage already cleared. */
export function hasNationalDex(rs, devMode = false) {
  return Boolean(devMode || rs?.nationalDex || isOakNationalDexCleared(rs));
}

/**
 * Story layout revision of a save. 2 = Oreburgh City is its own stop before the mine.
 * 3 = roads 205, 208, 211, 212 and Mt. Coronet 1F are places of their own; Oak waits in Rowan's lab.
 * 4 = Team Galactic's scenes in Jubilife, Veilstone, Pastoria and Celestic Town are stages of their own, the
 * rival waits in the Survival Area, more grunts fight, and Gym Leaders hand out their TM.
 * 5 = Rowan asks for the names in the opening, Mom's two scenes are stages at home, and what a leader, a
 * commander or the rival says before a battle moved from `dialogues` to `stage.scenes`.
 * 6 = Giratina leaves the Griseous Orb behind.
 * 7 = Floaroma and Solaceon are towns of their own (they were the far end of Routes 204 and 209), and ways that
 * need a hidden move remember their first crossing (`hmPassed`).
 * 8 = Floaroma is a town without battles: its two grunts fight in the meadow, the first grunt of the Valley Windworks
 * in front of its door, and Route 205 is a road of the story. No Pokémon Center inside enemy buildings and ruins.
 * 9 = People are introduced before they matter: many talks grew (`GROWN_TALKS`), and five places joined the story
 * (Wayward Cave, two homecomings, the inner Victory Road, what is left of Team Galactic).
 * 10 = The Cycling Road is a place of its own with all eight cyclists; Routes 206 and 207 are the ground below it.
 * 11 = Wayward Cave is hidden under the Cycling Road and left to the player (`foundPlaces`); the story goes on without it.
 */
export const STORY_REV = 11;

export const DEFAULT_RIVAL_NAME = '용식';

export function createEmptyRegionState(regionId = 'sinnoh') {
  const isSinnoh = regionId === 'sinnoh';
  return {
    started: false,
    playerName: '트레이너',
    playerGender: 'm',
    rivalName: DEFAULT_RIVAL_NAME,
    starterKey: null,
    starterSlug: null,
    stageId: isSinnoh ? 'ch01_rowan_intro' : null,
    stageProgress: createEmptyStageProgress(),
    completedStages: [],
    badges: [],
    hms: [],
    visitedFlyIds: isSinnoh ? ['TWINLEAF_TOWN'] : [],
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
    storyRev: STORY_REV,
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
  return {
    version: 1,
    currentRegion: null,
    regions: {
      sinnoh: createEmptyRegionState('sinnoh'),
    },
    crossRegionBank: [],
    updatedAt: Date.now(),
  };
}

/** Returns a complete, detached copy of a (possibly old) region save: 18 × 30 boxes, box names, markings… */
export function normalizeRegionState(raw, regionId = 'sinnoh') {
  return mergeRegionState(regionId, raw);
}

/**
 * Rev 2: Oreburgh City (`ch02_oreburgh_city`) opens before the mine, and the mine intro lost the three
 * city lines it used to start with. A save standing on those lines moves to the city; later saves count it as visited.
 */
function migrateStoryLayout(merged, raw) {
  const rev = Number(raw.storyRev) || 1;
  if (rev >= STORY_REV) return;
  merged.storyRev = STORY_REV;
  if (merged.stageId == null) return;
  if (rev < 2) splitOreburgh(merged);
  if (rev < 3) {
    splitOakScene(merged);
    // Roads this save already travelled, back when they were skipped: known places from the start.
    for (const [road, after] of Object.entries({
      rt_route_205: 'ch03_valley_windworks', rt_mt_coronet_1f: 'ch05_route_206_207', rt_route_208: 'ch05_hearthome_intro',
      rt_route_212: 'ch07_pastoria_gym', rt_route_211_east: 'ch08_celestic_ruins',
    })) {
      if (merged.completedStages.includes(after)) merged.stageProgressMemo[road] ??= createEmptyStageProgress();
    }
  }
  if (rev < 4) splitGalacticScenes(merged);
  if (rev < 5) moveTalkToBattles(merged);
  if (rev < 7) {
    splitTowns(merged);
    markPassedWays(merged);
  }
  if (rev < 8) {
    splitFloaroma(merged);
    leaveIndoorCenters(merged);
  }
  if (rev < 9) fillStoryGaps(merged);
  if (rev < 10) splitCyclingRoad(merged);
  // Jubilife's talk grew by the fisherman: a save already walking around the city stays there.
  const city = merged.stageId === 'ch02_jubilife' ? merged.stageProgress : merged.stageProgressMemo.ch02_jubilife;
  if (city?.rewardClaimed) city.dialogueIdx = 100;
  const holdsOrb = [...(merged.party || []), ...(merged.boxes || []).flat()].some((mon) => mon?.heldItem === 'griseous-orb');
  if (merged.completedStages.includes('ch14_distortion_giratina') && !holdsOrb && !(Number(merged.bag['griseous-orb']) > 0)) merged.bag['griseous-orb'] = 1;
}

/** Lines left in `dialogues` where the rest is now told right before the battle (rev 5). */
const SHORTER_INTROS = {
  ch02_route_203: 0, ch03_route_204: 4, ch03_valley_windworks: 2, ch04_galactic_eterna: 6, ch05_hearthome_gym: 2, ch06_route_209: 4,
  ch06_veilstone_gym: 2, ch07_pastoria_gym: 2, ch09_route_218_canalave: 2, ch09_canalave_gym: 2, ch09_iron_island: 6, ch10_lake_valor: 5,
  ch10_lake_verity: 5, ch11_snowpoint_gym: 2, ch12_galactic_cyrus: 19, ch12_galactic_hq: 1, ch15_sunyshore_gym: 13, pg_stark_mountain: 5,
};

/** Lines that left the front of `afterDialogues` (rev 5). */
const SHORTER_ENDINGS = { ch02_route_203: 3, ch06_route_209: 3, pg_stark_mountain: 12 };

function moveTalkToBattles(merged) {
  const num = (v) => Math.max(0, Math.floor(Number(v) || 0));
  const done = (id) => merged.completedStages.includes(id);
  const progressOf = (id) => (merged.stageId === id ? merged.stageProgress : merged.stageProgressMemo[id]);
  for (const [id, len] of Object.entries(SHORTER_INTROS)) {
    const prog = progressOf(id);
    if (prog) prog.dialogueIdx = Math.min(num(prog.dialogueIdx), len);
  }
  for (const [id, gone] of Object.entries(SHORTER_ENDINGS)) {
    const prog = progressOf(id);
    if (prog) prog.afterDialogueIdx = Math.max(0, num(prog.afterDialogueIdx) - gone);
  }
  // The names Rowan asks for come after line 5; a save past them is asked before the starter instead.
  for (const [id, at, added] of [['ch01_rowan_intro', 5, 5], ['ch01_sandgem_lab', 9, 2]]) {
    const prog = progressOf(id);
    if (prog && num(prog.dialogueIdx) >= at) prog.dialogueIdx += added;
  }

  // Mom's lines after the first battle and after the lab are told at home, on a stage of their own.
  for (const [from, home, line] of [['ch01_starter_pick', 'ch01_home_rest', 7], ['ch01_sandgem_lab', 'ch01_home_farewell', 4]]) {
    const prog = progressOf(from);
    if (done(from)) {
      if (!done(home)) merged.completedStages.push(home);
    } else if (prog && num(prog.afterDialogueIdx) >= line) {
      merged.completedStages.push(from);
      if (from === 'ch01_sandgem_lab' && !prog.rewardClaimed) {
        for (const [slug, qty] of [['poke-ball', 10], ['potion', 5]]) merged.bag[slug] = num(merged.bag[slug]) + qty;
        if (!merged.visitedFlyIds.includes('SANDGEM_TOWN')) merged.visitedFlyIds.push('SANDGEM_TOWN');
      }
      const heard = num(prog.afterDialogueIdx) - line;
      if (merged.stageId === from) {
        // All of Mom's lines heard: only the walk out was left.
        if (heard >= 5) merged.completedStages.push(home);
        else merged.stageId = home;
        merged.stageProgress = heard >= 5
          ? { ...prog, dialogueIdx: 100, afterDialogueIdx: 100, rewardClaimed: true }
          : { ...createEmptyStageProgress(), dialogueIdx: heard };
      } else {
        delete merged.stageProgressMemo[from];
        if (heard >= 5) merged.completedStages.push(home);
        else merged.stageProgressMemo[home] = { dialogueIdx: heard };
      }
    }
  }
}

/**
 * Rev 9: talks that grew. `[lines before, [at, added]…]` per list: a save past line `at` moves on by `added`, one that had
 * heard everything stays done.
 */
const GROWN_TALKS = {
  dialogueIdx: {
    ch04_eterna_forest: [5], ch04_eterna_gym: [16, [0, 3], [10, 1]], ch05_hearthome_intro: [7, [1, 4], [2, 3]], ch06_solaceon_town: [8],
    ch07_route_214_213: [3, [2, 1]], ch07_pastoria_rival: [9, [8, 1]], ch07_pastoria_galactic: [15, [14, 3]], ch08_celestic_town: [8, [4, 2]],
    ch09_iron_island: [6], pg_rowan_lab: [5, [3, 2]], pg_fight_area: [3, [0, 6]], pg_survival_rival: [2, [0, 3]], pg_shaymin: [6, [1, 3]],
    bz_route_227: [4], rt_mt_coronet_1f: [1],
  },
  afterDialogueIdx: {
    ch04_eterna_forest: [5, [3, 2]], ch04_galactic_eterna: [11, [7, 5]], ch05_route_206_207: [3], ch05_hearthome_intro: [2],
    ch06_veilstone_galactic: [14, [8, 1]], ch07_pastoria_galactic: [11, [9, -1]], ch09_canalave_gym: [10, [6, 2]], ch09_iron_island: [4],
    ch11_lake_acuity: [9, [3, 1]], ch14_distortion_giratina: [22], ch15_sunyshore_gym: [19, [8, 1]], pg_fight_area: [13, [0, 3], [4, 1]],
    pg_shaymin: [2],
  },
};
/** Places that joined the story: `[place, the next one]`. A save that has been to the next one is past it. */
const JOINED_PLACES = [['ch14_home_lab', 'ch15_route_222'], ['pg_home', 'pg_rowan_lab'],
  ['pg_victory_road_marley', 'bz_route_224']];

function fillStoryGaps(merged) {
  const num = (v) => Math.max(0, Math.floor(Number(v) || 0));
  const progressOf = (id) => (merged.stageId === id ? merged.stageProgress : merged.stageProgressMemo[id]);
  const moved = (idx, [total, ...grown], entered = false) => (idx >= total ? 100
    : idx + grown.reduce((sum, [at, added]) => sum + (at < idx || (entered && at === idx) ? added : 0), 0));
  for (const [key, talks] of Object.entries(GROWN_TALKS)) {
    for (const [id, talk] of Object.entries(talks)) {
      const prog = progressOf(id);
      if (!prog) continue;
      // The building already entered (`visits[].at`) is the line it stands before.
      const inside = key === 'dialogueIdx' && prog.enteredAt > 0;
      prog[key] = moved(num(prog[key]), talk, inside);
      if (inside) prog.enteredAt = moved(num(prog.enteredAt), talk, true);
    }
  }
  const heat = progressOf('pg_stark_mountain')?.scenes;
  if (heat?.wildBoss) heat.wildBoss = moved(num(heat.wildBoss), [14, [0, 8]]);
  for (const [place, next] of JOINED_PLACES) {
    const been = merged.completedStages.includes(next) || progressOf(next);
    if (been && !merged.completedStages.includes(place)) merged.completedStages.push(place);
  }
}

/** Rev 7: the end of Route 204 is Floaroma Town, the end of Route 209 is Solaceon Town. */
function splitTowns(merged) {
  const num = (v) => Math.max(0, Math.floor(Number(v) || 0));
  const memo = merged.stageProgressMemo;
  const done = (id) => merged.completedStages.includes(id);
  const finish = (id) => { if (!done(id)) merged.completedStages.push(id); };
  const progressOf = (id) => (merged.stageId === id ? merged.stageProgress : memo[id]);
  /** The road is behind the save; what is left of it is told in the town. */
  const moveOn = (road, town, prog) => {
    finish(road);
    if (merged.stageId === road) {
      merged.stageId = town;
      merged.stageProgress = { ...createEmptyStageProgress(), ...prog };
    } else {
      delete memo[road];
      memo[town] = prog;
    }
  };

  const [r204, floaroma] = ['ch03_route_204', 'ch03_floaroma_town'];
  const met = merged.metTrainers[r204];
  if (met?.some((i) => i >= 5)) {
    merged.metTrainers[floaroma] = met.filter((i) => i >= 5).map((i) => i - 5);
    merged.metTrainers[r204] = met.filter((i) => i < 5);
  }
  const p204 = progressOf(r204);
  if (done(r204)) finish(floaroma);
  else if (p204 && num(p204.trainerIdx) >= 5) {
    const scene = num(p204.scenes?.['trainer:5']);
    const battle = merged.stageId === r204 && merged.activeBattle?.kind === 'trainer' && !merged.activeBattle.rematch;
    if (battle || scene || num(p204.trainerIdx) > 5) {
      if (battle) merged.activeBattle = null;
      moveOn(r204, floaroma, { dialogueIdx: 3, enteredAt: 3, trainerIdx: num(p204.trainerIdx) - 5, scenes: { 'trainer:0': scene },
        afterDialogueIdx: num(p204.afterDialogueIdx) });
    } else p204.afterDialogueIdx = 0; // the last road trainer is beaten, the grunts were not met yet
  }

  const [r209, solaceon] = ['ch06_route_209', 'ch06_solaceon_town'];
  const p209 = progressOf(r209);
  const line = num(p209?.afterDialogueIdx); // four lines in the ruins, the way back, the fisherman
  if (done(r209)) finish(solaceon);
  else if (line >= 5) {
    p209.afterDialogueIdx = line - 5;
    finish(solaceon);
    if (!merged.hms.includes('defog')) merged.hms.push('defog');
    if (!merged.visitedFlyIds.includes('SOLACEON_TOWN')) merged.visitedFlyIds.push('SOLACEON_TOWN');
  } else if (line > 0) moveOn(r209, solaceon, { dialogueIdx: 3 + line, enteredAt: 3 });

  if (merged.lastCenterStageId === r204 || merged.lastCenterStageId === 'ch03_valley_windworks') merged.lastCenterStageId = floaroma;
  if (merged.lastCenterStageId === r209) merged.lastCenterStageId = solaceon;
}

/**
 * Rev 8: Floaroma (3 lines, 2 grunts, 6 lines) → the town, the meadow and the talk with the girl; the Windworks lost
 * its first grunt to the new stage before the door; Route 205 stands between the Windworks and Eterna Forest.
 * Whatever a save went through counts as done, also where the new order puts something before it.
 */
function splitFloaroma(merged) {
  const [town, door, meadow, works, road, forest] = ['ch03_floaroma_town', 'ch03_windworks_gate', 'side_floaroma_meadow',
    'ch03_valley_windworks', 'rt_route_205', 'ch04_eterna_forest'];
  const DONE = { dialogueIdx: 100, afterDialogueIdx: 100, trainerIdx: 100, rewardClaimed: true };
  const num = (v) => Math.max(0, Math.floor(Number(v) || 0));
  const memo = merged.stageProgressMemo;
  const live = (id) => merged.stageId === id;
  const done = (id) => merged.completedStages.includes(id);
  const progressOf = (id) => (live(id) ? merged.stageProgress : memo[id]);
  const been = (id) => done(id) || Boolean(progressOf(id));
  const finish = (...ids) => {
    for (const id of ids) {
      if (!done(id)) merged.completedStages.push(id);
      if (live(id)) merged.stageProgress = { ...createEmptyStageProgress(), ...DONE };
      else delete memo[id];
    }
  };
  const fight = merged.activeBattle && !merged.activeBattle.outcome && !merged.activeBattle.rematch ? merged.activeBattle : null;

  const metGrunts = merged.metTrainers[town];
  delete merged.metTrainers[town];
  if (metGrunts) merged.metTrainers[meadow] = metGrunts;
  const metWorks = merged.metTrainers[works] || [];
  if (metWorks.includes(0)) merged.metTrainers[door] = [0];
  if (metWorks.length) merged.metTrainers[works] = metWorks.filter((i) => i > 0).map((i) => i - 1);

  // 1. Floaroma Town: the old stage ends with the key in hand.
  const p = progressOf(town);
  if (done(town) || been(works) || done(forest)) {
    finish(town, door, meadow);
  } else if (p) {
    const said = num(p.afterDialogueIdx);
    const inMeadow = p.enteredAt != null || num(p.trainerIdx) > 0;
    if (!inMeadow) p.dialogueIdx = Math.min(num(p.dialogueIdx), 2); // the girl's lines are new
    else if (said >= 3) {
      finish(town, door, meadow); // the honey was given; the girl was talking
      merged.bag.honey = num(merged.bag.honey) + 10;
    } else {
      // Among the grunts: the same line, trainer or battle, in the meadow.
      const here = { dialogueIdx: 100, trainerIdx: num(p.trainerIdx), scenes: { ...p.scenes }, afterDialogueIdx: said };
      const wasLive = live(town);
      if (wasLive) {
        merged.stageId = meadow;
        merged.stageProgress = { ...createEmptyStageProgress(), ...here };
        if (fight?.stageId === town) fight.stageId = meadow;
      } else memo[meadow] = here;
      finish(town, door);
    }
  }
  if (done(town) && !merged.visitedFlyIds.includes('FLOAROMA_TOWN')) merged.visitedFlyIds.push('FLOAROMA_TOWN');

  // 2. The Windworks: the grunt at the door was the first of three.
  const pw = !done(works) && progressOf(works);
  if (pw) {
    if (live(works) && fight?.kind === 'trainer' && !num(pw.trainerIdx)) merged.activeBattle = null;
    pw.trainerIdx = Math.max(0, num(pw.trainerIdx) - 1);
  }

  // 3. Route 205: never a wall for whoever is in the forest or past it; the trainers stay where they are.
  const pr = progressOf(road);
  if (!done(road) && !done(forest) && been(forest)) finish(road);
  else if (pr && (num(pr.dialogueIdx) > 0 || done(works))) pr.dialogueIdx = 100;
  else if (!pr && !done(road) && done(works)) memo[road] = { dialogueIdx: 100 }; // the bridge is free: nobody to talk about it
}

/** The cyclists in the order they are met riding down, and the first three trainers Routes 206 and 207 used to have. */
const CYCLISTS = ['cyclist_axel', 'cyclist_megan', 'cyclist_james', 'cyclist_nicole', 'cyclist_john', 'cyclist_ryan', 'cyclist_rachel', 'cyclist_kayla'];
const OLD_206 = ['cyclist_john', 'cyclist_axel', 'cyclist_ryan'];

/**
 * Rev 10: three cyclists of `ch05_route_206_207` and the five met there by choice stand on `ch05_cycling_road`. Who had all three behind
 * them (or was in the cave below) is past the road, and whoever is left on it can still be met by choice; anybody else rides on
 * from the first cyclist not beaten yet. Beaten ones are remembered by id (`trainersStay`), so nobody pays twice.
 */
function splitCyclingRoad(merged) {
  const [road, ground, cave] = ['ch05_cycling_road', 'ch05_route_206_207', 'ch05_wayward_cave'];
  const num = (v) => Math.max(0, Math.floor(Number(v) || 0));
  const memo = merged.stageProgressMemo;
  const done = (id) => merged.completedStages.includes(id);
  const live = merged.stageId === ground;
  const prog = live ? merged.stageProgress : memo[ground];
  const beaten = done(ground) ? OLD_206.length : num(prog?.trainerIdx);
  const past = beaten >= OLD_206.length || (!prog && (done(cave) || merged.stageId === cave || Boolean(memo[cave])));

  for (const id of OLD_206.slice(0, beaten)) merged.trainerWins[id] ??= 0;
  const met = merged.metTrainers[ground] || [];
  delete merged.metTrainers[ground];
  const below = met.filter((i) => i >= OLD_206.length).map((i) => i - OLD_206.length);
  if (below.length) merged.metTrainers[ground] = below;
  const onRoad = CYCLISTS.flatMap((id, i) => (merged.trainerWins[id] != null || met.some((k) => OLD_206[k] === id) ? [i] : []));
  if (onRoad.length) merged.metTrainers[road] = onRoad;

  const next = CYCLISTS.findIndex((id) => merged.trainerWins[id] == null);
  if (past) {
    if (!done(road)) merged.completedStages.push(road);
    if (prog) Object.assign(prog, { dialogueIdx: 100, trainerIdx: Math.max(0, beaten - OLD_206.length, num(prog.trainerIdx) - OLD_206.length) });
  } else if (prog) {
    const here = { dialogueIdx: num(prog.dialogueIdx), trainerIdx: next };
    if (live) {
      merged.stageId = road;
      merged.stageProgress = { ...createEmptyStageProgress(), ...here };
    } else {
      delete memo[ground];
      memo[road] = here;
    }
  }

  // A battle going on there: against the same person, counted in the same way.
  const fight = live && !merged.activeBattle?.outcome && (merged.activeBattle?.stageId ?? ground) === ground ? merged.activeBattle : null;
  if (!fight) return;
  if (!past) fight.stageId = road;
  if (fight.kind !== 'trainer') return;
  const who = CYCLISTS.indexOf(fight.meet?.id || fight.enemyTrainer?.id || OLD_206[fight.trainerIdx]);
  if (who < 0) {
    if (Number.isInteger(fight.trainerIdx)) fight.trainerIdx = Math.max(0, fight.trainerIdx - OLD_206.length);
    return;
  }
  if (!merged.metTrainers[road]?.includes(who)) merged.metTrainers[road] = [...(merged.metTrainers[road] || []), who].sort((a, b) => a - b);
  if (past) {
    fight.trainerIdx = null;
    return;
  }
  fight.trainerIdx = who;
  if (merged.trainerWins[CYCLISTS[who]] != null) return; // a rematch stays one
  if (who === next) {
    delete fight.meet;
    delete fight.rematch;
  } else Object.assign(fight, { rematch: true, meet: { id: CYCLISTS[who], tier: 0, first: true } });
}

/** Places that left Sinnoh with the legends of Kanto and Hoenn, and where a save standing there wakes up. */
const GONE_PLACES = {
  pg_oak_eterna: 'ch04_eterna_gym', pg_regirock: 'pg_snowpoint_temple', pg_regice: 'pg_snowpoint_temple', pg_registeel: 'pg_snowpoint_temple',
};
const OTHER_REGION_LEGENDS = ['144', '145', '146', '377', '378', '379'];

/**
 * The legendary birds and the three Regis live in other regions now. Runs on every load, whatever the `storyRev`: a device with
 * the older game may still write these places into a shared save. Caught ones and the Pokédex stay as they are.
 */
function leaveOtherRegions(merged) {
  if (isObject(merged.roamers)) {
    merged.roamers = Object.fromEntries(Object.entries(merged.roamers).filter(([key]) => !OTHER_REGION_LEGENDS.includes(key)));
  }
  const fight = merged.activeBattle;
  const foe = fight?.enemySide?.team?.[fight.enemySide.activeIdx || 0];
  if (['wild', 'wildBoss'].includes(fight?.kind) && OTHER_REGION_LEGENDS.includes(String(foe?.key))) merged.activeBattle = null;
  else if (GONE_PLACES[fight?.stageId]) fight.stageId = GONE_PLACES[fight.stageId];

  merged.completedStages = merged.completedStages.filter((id) => !GONE_PLACES[id]);
  for (const id of Object.keys(GONE_PLACES)) {
    delete merged.stageProgressMemo[id];
    delete merged.metTrainers[id];
  }
  if (GONE_PLACES[merged.dowsing]) merged.dowsing = null;
  if (GONE_PLACES[merged.lastCenterStageId]) merged.lastCenterStageId = GONE_PLACES[merged.lastCenterStageId];
  const home = GONE_PLACES[merged.stageId];
  if (!home) return;
  merged.stageId = home;
  merged.stageProgress = { ...createEmptyStageProgress(), ...(merged.completedStages.includes(home)
    ? { dialogueIdx: 100, afterDialogueIdx: 100, trainerIdx: 100, bossDone: true, rivalDone: true, wildBossDone: true, rewardClaimed: true }
    : merged.stageProgressMemo[home]) };
  delete merged.stageProgressMemo[home];
}

/** Rev 8: these places have no Pokémon Center any more; the town around them has. */
function leaveIndoorCenters(merged) {
  const town = {
    ch04_galactic_eterna: 'ch04_eterna_gym', ch08_celestic_ruins: 'ch08_celestic_town', ch12_galactic_hq: 'ch06_veilstone_gym',
  }[merged.lastCenterStageId];
  if (town) merged.lastCenterStageId = town;
}

/** Ways that need a hidden move (`world.hmPaths`) and the places that prove a save went through. */
const HM_WAYS = {
  ravaged_path: ['ch03_route_204'], eterna_building: ['ch04_galactic_eterna'], old_chateau: ['ev_rotom'],
  route_210_fog: ['ch08_celestic_town'], route_218_sea: ['ch09_route_218_canalave'],
  coronet_west: ['rt_route_211', 'rt_mt_coronet_1f'], coronet_east: ['rt_route_211_east', 'rt_mt_coronet_1f'],
  coronet_north: ['ch11_route_216_217'], lake_acuity_cliff: ['ch11_lake_acuity'], coronet_climb: ['ch13_mt_coronet_climb'],
  route_223_sea: ['ch16_route_223'], league_waterfall: ['ch16_victory_road'], victory_road: ['ch17_e4_aaron'],
  route_226_sea: ['bz_route_226'], route_230_sea: ['bz_route_230'], stark_mountain: ['pg_stark_mountain'],
};

function markPassedWays(merged) {
  const been = (id) => merged.completedStages.includes(id) || merged.stageId === id || Boolean(merged.stageProgressMemo[id]);
  for (const [way, places] of Object.entries(HM_WAYS)) {
    if (places.every(been) && !merged.hmPassed.includes(way)) merged.hmPassed.push(way);
  }
}

/** Key items a stage hands out (its `rewardItems`). A save that cleared the stage before they were there gets them too. */
const KEY_GIFTS = {
  'exp-share': 'ch01_sandgem_lab', 'town-map': 'ch02_jubilife', 'old-rod': 'ch02_jubilife', bicycle: 'ch04_galactic_eterna',
  'works-key': 'side_floaroma_meadow', 'vs-seeker': 'ch05_route_206_207', 'good-rod': 'ch06_route_209', 'super-rod': 'pg_fight_area',
  'poke-radar': 'pg_rowan_lab', 'dowsing-machine': 'ch05_route_206_207',
};

function giveKeyItems(merged) {
  for (const [slug, id] of Object.entries(KEY_GIFTS)) {
    const given = merged.completedStages.includes(id) || merged.stageProgressMemo[id]?.rewardClaimed === true
      || (merged.stageId === id && merged.stageProgress.rewardClaimed === true);
    if (given && !(Number(merged.bag[slug]) > 0)) merged.bag[slug] = 1;
  }
}

/** Trainers that joined a stage in rev 4: `[count before, count now, how many of them stand in front]`. */
const JOINED_TRAINERS = {
  ch03_route_204: [5, 7, 0], ch03_valley_windworks: [2, 3, 1], ch09_iron_island: [5, 6, 0], ch10_lake_valor: [1, 3, 0],
  ch10_lake_verity: [1, 4, 0], ch12_galactic_cyrus: [0, 3, 3], ch12_galactic_hq: [0, 2, 2], ch13_spear_pillar: [1, 3, 2],
  pg_stark_mountain: [6, 7, 0],
};

/** The TM each Gym Leader hands out (rev 4). */
const GYM_TMS = {
  ch02_oreburgh_gym: 'stealth-rock', ch04_eterna_gym: 'grass-knot', ch05_hearthome_gym: 'shadow-claw', ch06_veilstone_gym: 'drain-punch',
  ch07_pastoria_gym: 'brine', ch09_canalave_gym: 'flash-cannon', ch11_snowpoint_gym: 'avalanche', ch15_sunyshore_gym: 'charge-beam',
};

/** Rev 4. A scene the save already went through never comes back; one it stands in goes on from the same line. */
function splitGalacticScenes(merged) {
  const memo = merged.stageProgressMemo;
  const done = (id) => merged.completedStages.includes(id);
  const finish = (id) => { if (!done(id)) merged.completedStages.push(id); };
  const num = (v) => Math.max(0, Math.floor(Number(v) || 0));
  const progressOf = (id) => (merged.stageId === id ? merged.stageProgress : memo[id]);
  const fight = merged.activeBattle && !merged.activeBattle.outcome && !merged.activeBattle.rematch
    && (merged.activeBattle.stageId ?? merged.stageId) === merged.stageId ? merged.activeBattle.kind : null;
  const fighting = (id, ...kinds) => merged.stageId === id && kinds.includes(fight);

  // Jubilife: the first visit ends with the quiz; the grunts come back once the Coal Badge is won.
  const [city, north] = ['ch02_jubilife', 'ch03_jubilife_galactic'];
  const walkedOn = merged.stageId === 'ch03_route_204' || memo.ch03_route_204 || done('ch03_route_204');
  if (walkedOn) finish(north);
  const first = progressOf(city);
  if (first && !done(city) && num(first.dialogueIdx) > 16) {
    if (fighting(city, 'trainer')) merged.activeBattle = null;
    Object.assign(first, { dialogueIdx: 16, trainerIdx: 0, afterDialogueIdx: 0 });
  }
  const met = merged.metTrainers[city];
  delete merged.metTrainers[city];
  if (met && done(north)) merged.metTrainers[north] = [0];

  // Veilstone and Pastoria: the second half of the gym's ending.
  for (const [gym, next, gymLines, introLines, skipped, trainers] of [
    ['ch06_veilstone_gym', 'ch06_veilstone_galactic', 5, 7, 1, 2],
    ['ch07_pastoria_gym', 'ch07_pastoria_galactic', 4, 15, 0, 1],
  ]) {
    if (done(gym)) { finish(next); continue; }
    const prog = progressOf(gym);
    const line = num(prog?.afterDialogueIdx) - gymLines;
    if (line < 0 || !prog) continue;
    // The leader's last line is read once more: that is what hands out the badge.
    prog.afterDialogueIdx = gymLines - 1;
    if (line > 0) {
      memo[next] = line < introLines + skipped ? { dialogueIdx: Math.min(line, introLines) }
        : { dialogueIdx: introLines, trainerIdx: trainers, afterDialogueIdx: line - introLines - skipped };
    }
  }

  // Celestic Town: the grunt at the ruins comes before the ruins themselves.
  const [ruins, town] = ['ch08_celestic_ruins', 'ch08_celestic_town'];
  const ruinsProg = progressOf(ruins);
  if (done(ruins)) finish(town);
  else if (ruinsProg) {
    const line = num(ruinsProg.dialogueIdx);
    if (line >= 10) {
      finish(town);
      if (fighting(ruins, 'trainer')) merged.activeBattle = null;
      Object.assign(ruinsProg, { dialogueIdx: line - 10, trainerIdx: 0 });
      if (ruinsProg.enteredAt === 11) ruinsProg.enteredAt = 1;
    } else {
      const moved = { ...createEmptyStageProgress(), dialogueIdx: Math.min(line, 8) };
      if (ruinsProg.enteredAt === 6) moved.enteredAt = 6;
      if (merged.stageId === ruins) {
        merged.stageId = town;
        merged.stageProgress = moved;
      } else {
        memo[town] = moved;
        delete memo[ruins];
      }
    }
  }
  delete merged.metTrainers[ruins];

  // Fight Area: Volkner and Flint first, Palmer afterwards; the rival's own battle is in the Survival Area.
  const area = 'pg_fight_area';
  delete merged.metTrainers[area];
  const areaProg = progressOf(area);
  if (areaProg && !done(area)) {
    const line = num(areaProg.afterDialogueIdx);
    if (areaProg.rivalDone || line > 0) Object.assign(areaProg, { trainerIdx: 2, afterDialogueIdx: 7 + Math.max(0, line - 2) });
    else areaProg.trainerIdx = fighting(area, 'trainer', 'rival', 'boss') ? 1 : 0;
    areaProg.dialogueIdx = Math.min(num(areaProg.dialogueIdx), 3);
    areaProg.rivalDone = false;
  }
  if (done('pg_cynthia_rematch')) finish('pg_survival_rival');

  for (const [id, [before, now, front]] of Object.entries(JOINED_TRAINERS)) {
    if (merged.metTrainers[id]) merged.metTrainers[id] = merged.metTrainers[id].map((idx) => idx + front);
    const prog = progressOf(id);
    if (!prog) continue;
    const idx = num(prog.trainerIdx);
    const beaten = before > 0 && idx >= before;
    if (beaten || done(id) || prog.bossDone || num(prog.afterDialogueIdx) > 0 || fighting(id, 'boss', 'wildBoss')) prog.trainerIdx = Math.max(now, idx);
    else if (idx > 0 || fighting(id, 'trainer')) prog.trainerIdx = idx + front;
  }

  for (const [gym, move] of Object.entries(GYM_TMS)) {
    if (done(gym)) merged.bag[`tm-${move}`] = num(merged.bag[`tm-${move}`]) + 1;
  }
}

/** Oak's five lines left the Fight Area for the lab in Sandgem. */
function splitOakScene(merged) {
  const [lab, area] = ['pg_rowan_lab', 'pg_fight_area'];
  const done = (id) => merged.completedStages.includes(id);
  const live = merged.stageId === area;
  if (done(area)) {
    if (!done(lab)) merged.completedStages.push(lab);
    return;
  }
  const prog = live ? merged.stageProgress : merged.stageProgressMemo[area];
  if (!prog) return;
  const idx = Math.max(0, Math.floor(Number(prog.dialogueIdx) || 0));
  if (idx >= 5) {
    prog.dialogueIdx = idx - 5;
    if (!done(lab)) merged.completedStages.push(lab);
    return;
  }
  if (live) {
    merged.stageId = lab;
    merged.stageProgress = { ...createEmptyStageProgress(), dialogueIdx: idx };
  } else {
    merged.stageProgressMemo[lab] = { dialogueIdx: idx };
    delete merged.stageProgressMemo[area];
  }
}

function splitOreburgh(merged) {
  const city = 'ch02_oreburgh_city';
  const mine = 'ch02_oreburgh_mine';
  const done = (id) => merged.completedStages.includes(id);
  const live = merged.stageId === mine;
  const prog = live ? merged.stageProgress : merged.stageProgressMemo[mine];
  if (prog && !done(mine)) {
    const idx = Math.max(0, Math.floor(Number(prog.dialogueIdx) || 0));
    if (idx < 3 && !done(city)) {
      // Still listening to the rival in front of the gym: that scene now belongs to the city.
      if (live) merged.stageId = city;
      else merged.stageProgressMemo[city] = { dialogueIdx: idx };
      if (live) merged.stageProgress = { ...createEmptyStageProgress(), dialogueIdx: idx };
      else delete merged.stageProgressMemo[mine];
      return;
    }
    prog.dialogueIdx = Math.max(0, idx - 3);
  }
  const past = live || done(mine) || done('ch02_oreburgh_gym') || merged.stageId === 'ch02_oreburgh_gym'
    || Boolean(merged.stageProgressMemo[mine] || merged.stageProgressMemo.ch02_oreburgh_gym) || merged.badges.length > 0;
  if (past && !done(city)) merged.completedStages.push(city);
}

function mergeRegionState(regionId, raw) {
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
    activeBattle: raw.activeBattle ? cloneData(raw.activeBattle) : null,
    metTrainers: normalizeMetTrainers(raw.metTrainers),
    collectedItems: uniqueStrings(raw.collectedItems),
    collectedHiddenItems: uniqueStrings(raw.collectedHiddenItems),
    daycare: normalizeDaycare(raw.daycare),
    flowerClaimedStamp: typeof raw.flowerClaimedStamp === 'string' ? raw.flowerClaimedStamp : '',
    visitedLocations: uniqueStrings(raw.visitedLocations),
    hmPassed: uniqueStrings(raw.hmPassed),
    foundPlaces: uniqueStrings(raw.foundPlaces),
    stageProgressMemo: isObject(raw.stageProgressMemo) && !Array.isArray(raw.stageProgressMemo)
      ? cloneData(raw.stageProgressMemo)
      : {},
  };
  if (raw.askSwitchOff !== true) delete merged.askSwitchOff; // `교체할지 묻기` is on unless switched off
  if (typeof merged.rivalName !== 'string' || !merged.rivalName.trim()) merged.rivalName = DEFAULT_RIVAL_NAME;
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
  merged.leagueRun = normalizeLeagueRun(raw.leagueRun);
  merged.seeker = normalizeSeeker(raw.seeker);
  merged.dowsing = typeof raw.dowsing === 'string' && raw.dowsing ? raw.dowsing : null;
  // Before the ferry, the library occupied lines 4 onward of Iron Island's ending.
  const island = 'ch09_iron_island';
  const oldProgress = merged.stageId === island ? merged.stageProgress : merged.stageProgressMemo[island];
  // (Since rev 9 that ending has six lines of its own; `fillStoryGaps` marks the older four as heard.)
  if ((Number(raw.storyRev) || 1) < 9 && !merged.completedStages.includes(island) && oldProgress?.afterDialogueIdx >= 4) {
    merged.stageProgressMemo.ch09_canalave_library = { dialogueIdx: oldProgress.afterDialogueIdx - 4 };
  }
  migrateStoryLayout(merged, raw);
  if (regionId === 'sinnoh') leaveOtherRegions(merged);
  giveKeyItems(merged);
  if (merged.expShareOff !== true) delete merged.expShareOff;
  // Saves from before `wildSteps` keep the wild battles they already won toward the next trainer.
  if (raw.stageProgress && typeof raw.stageProgress === 'object' && raw.stageProgress.wildSteps == null) {
    merged.stageProgress.wildSteps = Math.max(0, Math.floor(Number(raw.stageProgress.wildWins) || 0));
  }
  merged.boxes = Array.isArray(raw.boxes) ? cloneData(raw.boxes) : [];
  merged.boxMeta = normalizeBoxMeta(raw.boxMeta);
  if (Array.isArray(raw.pcOverflow)) merged.pcOverflow = cloneData(raw.pcOverflow);
  merged.nationalDex = Boolean(raw.nationalDex === true || isOakNationalDexCleared(merged));
  ensurePC(merged);
  for (const mon of [...merged.party, ...merged.boxes.flat(), ...(merged.pcOverflow || [])]) normalizeMonMeta(mon);
  for (const slot of merged.daycare.slots) if (slot) normalizeMonMeta(slot.mon);
  return merged;
}

function mergeSave(raw) {
  const base = createEmptySave();
  if (!raw || typeof raw !== 'object') return base;
  const regions = {};
  const rawRegions = raw.regions && typeof raw.regions === 'object' ? raw.regions : {};
  const regionIds = new Set(['sinnoh', ...Object.keys(rawRegions)]);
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

export async function loadSave(api, story) {
  const key = getStoreKey(api);
  const raw = await idbGet(key);
  const save = mergeSave(raw);
  const old = raw?.regions?.sinnoh?.stageProgress;
  if (!story || !old || old.afterDialogueIdx != null) return save;

  const rs = save.regions.sinnoh;
  const prog = rs.stageProgress;
  // The old HQ contained both Cyrus (trainer) and Saturn (boss). Keep a live
  // Cyrus battle on his new stage, or preserve his previously earned reward.
  if (rs.stageId === 'ch12_galactic_hq' && !rs.completedStages.includes('ch12_galactic_cyrus')) {
    const cyrus = story.stages.find((s) => s.id === 'ch12_galactic_cyrus');
    if (cyrus && !prog.trainerIdx && !prog.bossDone && rs.activeBattle?.kind !== 'boss') {
      rs.stageId = cyrus.id;
      if (rs.activeBattle) rs.activeBattle.stageId = cyrus.id;
    } else if (cyrus) {
      rs.completedStages.push(cyrus.id);
      if (!prog.rewardClaimed) {
        for (const { slug, qty } of cyrus.rewardItems) rs.bag[slug] = (rs.bag[slug] || 0) + qty;
      }
    }
  }
  // An expanded intro must not turn a saved battle win into a dialogue step.
  const stage = story.stages.find((s) => s.id === rs.stageId);
  if (stage && (rs.activeBattle || prog.wildWins || prog.trainerIdx || prog.bossDone ||
      prog.rivalDone || prog.wildBossDone || prog.rewardClaimed || (stage.type === 'starter' && rs.starterKey))) {
    prog.dialogueIdx = stage.dialogues.length;
    if (stage.type === 'town' && prog.rewardClaimed) prog.afterDialogueIdx = stage.afterDialogues.length;
  }
  return save;
}

export async function saveState(api, state) {
  const key = getStoreKey(api);
  const normalized = mergeSave(state);
  normalized.updatedAt = Date.now();
  if (state && typeof state === 'object') {
    state.updatedAt = normalized.updatedAt;
  }
  await idbPut(key, normalized);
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
    if (region.party.length <= 1) {
      return { ok: false, reason: '파티에 한 마리는 남겨 두어야 해요.' };
    }
    if (idx < 0 || idx >= region.party.length || !region.party[idx]) {
      return { ok: false, reason: '고른 자리에 포켓몬이 없어요.' };
    }
    [mon] = region.party.splice(idx, 1);
  } else if (source === 'box') {
    const box = ensurePC(region)[boxIdx];
    mon = box?.[slotIdx] || null;
    if (!mon) {
      return { ok: false, reason: '고른 자리에 포켓몬이 없어요.' };
    }
    box[slotIdx] = null;
  } else {
    return { ok: false, reason: '맡길 수 없는 자리예요.' };
  }

  mon.originRegion = mon.originRegion || regionId;
  state.crossRegionBank.push(mon);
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
  if (regionState.party.length <= 1) {
    return { ok: false, reason: '파티에 한 마리는 남겨 두어야 해요.' };
  }
  if (partyIdx < 0 || partyIdx >= regionState.party.length || !regionState.party[partyIdx]) {
    return { ok: false, reason: '고른 자리에 포켓몬이 없어요.' };
  }
  const box = ensurePC(regionState)[boxIdx];
  if (!box) {
    return { ok: false, reason: '없는 박스예요.' };
  }
  const slotIdx = box.findIndex((m) => !m);
  if (slotIdx === -1) {
    return { ok: false, reason: '고른 박스가 가득 찼어요.' };
  }
  const [mon] = regionState.party.splice(partyIdx, 1);
  box[slotIdx] = mon;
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

const LAST_MON_REASON = '파티에 한 마리는 남겨 두어야 해요.';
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
  else rs.boxes[loc.boxIdx][loc.slotIdx] = mon;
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
  if (other) {
    setMonAt(rs, from, other);
    setMonAt(rs, to, mon);
    return { ok: true, action: 'swap', mon, other, from, to };
  }
  if (from.area === 'party') {
    if (to.area === 'box' && rs.party.length <= 1) return fail(LAST_MON_REASON);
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
  if (loc.area === 'party') {
    if (rs.party.length <= 1) return fail(LAST_MON_REASON);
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

/**
 * Turns developer mode on for `regionId`: the region is backed up untouched, then the active party
 * becomes a single Lv.100 shiny Arceus.
 * `makeMon(key, level, opts)` is injected (createMon bound to db) to keep this module free of engine imports.
 */
export function enableDevMode(db, state, regionId, makeMon) {
  if (!state || typeof state !== 'object' || typeof makeMon !== 'function') {
    return { ok: false, reason: '저장된 모험을 읽지 못했어요.' };
  }
  const rid = regionId || state.currentRegion || 'sinnoh';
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
      rs.starterKey = '390';
      rs.starterSlug = 'chimchar';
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

/** Turns developer mode off and restores every backed-up region exactly as it was before ON. */
export function disableDevMode(state) {
  if (!state || typeof state !== 'object') return { ok: false, restored: [] };
  const restored = [];
  const backup = state.devBackup && typeof state.devBackup === 'object' ? state.devBackup : {};
  if (!state.regions || typeof state.regions !== 'object') state.regions = {};
  for (const rid of Object.keys(backup)) {
    state.regions[rid] = cloneData(backup[rid]);
    delete backup[rid];
    restored.push(rid);
  }
  delete state.devBackup;
  state.devMode = false;
  syncDevFlag(state);
  state.updatedAt = Date.now();
  return { ok: true, restored };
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
  const rid = regionId || save.currentRegion || 'sinnoh';
  if (!save.regions || typeof save.regions !== 'object') save.regions = {};
  save.regions[rid] = createEmptyRegionState(rid);
  // A dev-mode backup of this region would bring the old progress back on dev OFF — drop it too.
  if (save.devBackup && typeof save.devBackup === 'object') {
    delete save.devBackup[rid];
    if (Object.keys(save.devBackup).length === 0) {
      delete save.devBackup;
      save.devMode = false;
    }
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
  const ids = new Set(['sinnoh', ...Object.keys(save.regions && typeof save.regions === 'object' ? save.regions : {})]);
  save.regions = {};
  for (const id of ids) save.regions[id] = createEmptyRegionState(id);
  save.crossRegionBank = [];
  save.devMode = false;
  save.devBackup = {};
  save.updatedAt = Date.now();
  return { ok: true, regions: [...ids] };
}
