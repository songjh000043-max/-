/**
 * Pure persistence & cross-region save state helpers for Pokémon Sinnoh.
 * Owns its own IndexedDB (`dc-game-pokemon`, store `saves`) and gracefully
 * falls back to an in-memory Map when `indexedDB` is unavailable (e.g. Node).
 * Never touches `ctx.state`, `dailycards`, Firestore, or `dc-points:*`.
 */

const IDB_NAME = 'dc-game-pokemon';
const IDB_VERSION = 1;
const IDB_STORE = 'saves';
const MAX_BOXES = 3;
const MAX_BOX_SLOTS = 30;
const MAX_PARTY_SIZE = 6;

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

function createEmptyStageProgress() {
  return {
    dialogueIdx: 0,
    afterDialogueIdx: 0,
    wildWins: 0,
    trainerIdx: 0,
    bossDone: false,
    rivalDone: false,
    wildBossDone: false,
    rewardClaimed: false,
  };
}

export function createEmptyRegionState(regionId = 'sinnoh') {
  const isSinnoh = regionId === 'sinnoh';
  return {
    started: false,
    playerName: '트레이너',
    playerGender: 'm',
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
    boxes: Array.from({ length: MAX_BOXES }, () => []),
    bag: {},
    pokedexSeen: [],
    pokedexCaught: [],
    championCleared: false,
    hallOfFame: [],
    playTurns: 0,
    battlesWon: 0,
    pointsSpent: 0,
    activeBattle: null,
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
  };
  const boxes = Array.isArray(raw.boxes) ? cloneData(raw.boxes) : [];
  while (boxes.length < MAX_BOXES) boxes.push([]);
  merged.boxes = boxes.map((b) => (Array.isArray(b) ? b : []));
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
  return {
    version: 1,
    currentRegion: raw.currentRegion && regions[raw.currentRegion] ? raw.currentRegion : null,
    regions,
    crossRegionBank: Array.isArray(raw.crossRegionBank) ? cloneData(raw.crossRegionBank) : [],
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
    ...mergeDevFields(raw),
  };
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
    throw new Error('유효한 세이브 상태가 필요합니다.');
  }
  if (!state.regions || typeof state.regions !== 'object') {
    state.regions = {};
  }
  // Does not carry over Pokémon from any previous region; existing regions stay intact.
  const fresh = createEmptyRegionState(regionId);
  state.regions[regionId] = fresh;
  state.currentRegion = regionId;
  state.updatedAt = Date.now();
  return fresh;
}

export function depositToCrossRegionBank(state, regionId, source = 'party', boxIdx = 0, slotIdx = 0) {
  const region = state?.regions?.[regionId];
  if (!region) {
    return { ok: false, reason: '존재하지 않는 지방입니다.' };
  }
  if (region.championCleared !== true) {
    return { ok: false, reason: '챔피언 클리어 후에만 다른 지방 보관함에 맡길 수 있어요.' };
  }
  if (!Array.isArray(state.crossRegionBank)) {
    state.crossRegionBank = [];
  }

  let mon = null;
  if (source === 'party') {
    const idx = arguments.length === 4 ? boxIdx : slotIdx;
    if (region.party.length <= 1) {
      return { ok: false, reason: '파티에는 최소 1마리의 포켓몬이 있어야 해요.' };
    }
    if (idx < 0 || idx >= region.party.length || !region.party[idx]) {
      return { ok: false, reason: '선택한 파티 슬롯에 포켓몬이 없어요.' };
    }
    [mon] = region.party.splice(idx, 1);
  } else if (source === 'box') {
    const box = region.boxes?.[boxIdx];
    if (!Array.isArray(box) || slotIdx < 0 || slotIdx >= box.length || !box[slotIdx]) {
      return { ok: false, reason: '선택한 박스 슬롯에 포켓몬이 없어요.' };
    }
    [mon] = box.splice(slotIdx, 1);
  } else {
    return { ok: false, reason: '올바르지 않은 보관 위치입니다.' };
  }

  mon.originRegion = mon.originRegion || regionId;
  state.crossRegionBank.push(mon);
  state.updatedAt = Date.now();
  return { ok: true, mon, bankIdx: state.crossRegionBank.length - 1 };
}

export function withdrawFromCrossRegionBank(state, regionId, bankIdx) {
  const region = state?.regions?.[regionId];
  if (!region) {
    return { ok: false, reason: '존재하지 않는 지방입니다.' };
  }
  if (region.championCleared !== true) {
    return { ok: false, reason: '챔피언 클리어 후에만 다른 지방 포켓몬을 꺼낼 수 있어요.' };
  }
  if (!Array.isArray(state.crossRegionBank) || bankIdx < 0 || bankIdx >= state.crossRegionBank.length) {
    return { ok: false, reason: '보관함에서 해당 포켓몬을 찾을 수 없어요.' };
  }

  const mon = state.crossRegionBank[bankIdx];
  let destination = 'party';
  let targetBoxIdx = null;
  if (region.party.length < MAX_PARTY_SIZE) {
    state.crossRegionBank.splice(bankIdx, 1);
    region.party.push(mon);
  } else {
    if (!Array.isArray(region.boxes)) region.boxes = Array.from({ length: MAX_BOXES }, () => []);
    targetBoxIdx = region.boxes.findIndex((b) => Array.isArray(b) && b.length < MAX_BOX_SLOTS);
    if (targetBoxIdx === -1) {
      return { ok: false, reason: '파티와 PC 박스가 모두 가득 찼어요.' };
    }
    state.crossRegionBank.splice(bankIdx, 1);
    region.boxes[targetBoxIdx].push(mon);
    destination = 'box';
  }

  markCaught(region, mon.key);
  state.updatedAt = Date.now();
  return { ok: true, mon, destination, boxIdx: targetBoxIdx };
}

export function depositToPC(regionState, partyIdx, boxIdx = 0) {
  if (!regionState || !Array.isArray(regionState.party)) {
    return { ok: false, reason: '유효하지 않은 지역 상태입니다.' };
  }
  if (regionState.party.length <= 1) {
    return { ok: false, reason: '파티에는 최소 1마리의 포켓몬이 있어야 해요.' };
  }
  if (partyIdx < 0 || partyIdx >= regionState.party.length || !regionState.party[partyIdx]) {
    return { ok: false, reason: '선택한 파티 슬롯에 포켓몬이 없어요.' };
  }
  if (!Array.isArray(regionState.boxes)) {
    regionState.boxes = Array.from({ length: MAX_BOXES }, () => []);
  }
  while (regionState.boxes.length <= boxIdx) {
    regionState.boxes.push([]);
  }
  const box = regionState.boxes[boxIdx];
  if (box.length >= MAX_BOX_SLOTS) {
    return { ok: false, reason: '선택한 박스가 가득 찼어요.' };
  }
  const [mon] = regionState.party.splice(partyIdx, 1);
  box.push(mon);
  return { ok: true, mon, boxIdx, slotIdx: box.length - 1 };
}

export function withdrawFromPC(regionState, boxIdx, slotIdx) {
  if (!regionState || !Array.isArray(regionState.party)) {
    return { ok: false, reason: '유효하지 않은 지역 상태입니다.' };
  }
  if (regionState.party.length >= MAX_PARTY_SIZE) {
    return { ok: false, reason: '파티가 가득 찼어요. (최대 6마리)' };
  }
  const box = regionState.boxes?.[boxIdx];
  if (!Array.isArray(box) || slotIdx < 0 || slotIdx >= box.length || !box[slotIdx]) {
    return { ok: false, reason: '선택한 박스 슬롯에 포켓몬이 없어요.' };
  }
  const [mon] = box.splice(slotIdx, 1);
  regionState.party.push(mon);
  return { ok: true, mon, partyIdx: regionState.party.length - 1 };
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

export const PC_BOX_CAPACITY = MAX_BOX_SLOTS;
export const PARTY_CAPACITY = MAX_PARTY_SIZE;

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

function findFreeBox(regionState) {
  if (!Array.isArray(regionState.boxes)) regionState.boxes = Array.from({ length: MAX_BOXES }, () => []);
  let box = regionState.boxes.find((b) => Array.isArray(b) && b.length < MAX_BOX_SLOTS);
  if (!box) {
    box = [];
    regionState.boxes.push(box);
  }
  return box;
}

/**
 * Turns developer mode on for `regionId`.
 * `makeMon(key, level, opts)` is injected (createMon bound to db) to keep this module free of engine imports.
 */
export function enableDevMode(db, state, regionId, makeMon) {
  if (!state || typeof state !== 'object' || typeof makeMon !== 'function') {
    return { ok: false, reason: '유효한 세이브 상태가 필요합니다.' };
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
  if (!rs.started) {
    rs.started = true;
    if (!rs.starterKey) {
      rs.starterKey = '390';
      rs.starterSlug = 'chimchar';
    }
  }
  if (!Array.isArray(rs.party)) rs.party = [];

  // A battle saved before dev mode keeps a stale copy of the party — drop it so the new lead takes effect.
  rs.activeBattle = null;

  if (!(rs.party[0]?.key === DEV_ARCEUS_KEY && rs.party[0]?.devMon === true)) {
    const arceus = makeMon(DEV_ARCEUS_KEY, 100, {
      shiny: true,
      nickname: '아르세우스',
      moves: [...DEV_ARCEUS_MOVES],
      metLocation: '개발자 모드',
    });
    arceus.devMon = true;
    if (rs.party.length >= MAX_PARTY_SIZE) {
      findFreeBox(rs).push(rs.party.pop());
    }
    rs.party.unshift(arceus);
  }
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
  state.updatedAt = Date.now();
  return { ok: true, restored };
}

/** Jumps straight to a story stage with fresh progress (dev mode). */
export function devJumpToStage(regionState, stageId) {
  if (!regionState || !stageId) return false;
  regionState.activeBattle = null;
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
      return { ok: false, reason: '파티가 가득 찼어요. (최대 6마리) PC 박스에 추가해 주세요.' };
    }
    regionState.party.push(mon);
  } else {
    findFreeBox(regionState).push(mon);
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
  if (!save || typeof save !== 'object') return { ok: false, reason: '유효한 세이브 상태가 필요합니다.' };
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
  save.updatedAt = Date.now();
  return { ok: true, regionId: rid, regionState: save.regions[rid] };
}

/** Resets every region and the cross-region bank, and leaves developer mode off. */
export function resetAllGameSave(save) {
  if (!save || typeof save !== 'object') return { ok: false, reason: '유효한 세이브 상태가 필요합니다.' };
  const ids = new Set(['sinnoh', ...Object.keys(save.regions && typeof save.regions === 'object' ? save.regions : {})]);
  save.regions = {};
  for (const id of ids) save.regions[id] = createEmptyRegionState(id);
  save.crossRegionBank = [];
  save.devMode = false;
  save.devBackup = {};
  save.updatedAt = Date.now();
  return { ok: true, regions: [...ids] };
}
