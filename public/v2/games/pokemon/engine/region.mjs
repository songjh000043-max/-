/**
 * Regions: which one is played, its values, and the files behind it. No DOM.
 *
 * `loadRegion(id)` → `db = { pokedex, moves, abilities, items, regions, ← shared by every region
 *                          region, story, world, rules, regionRules, rematches, mapInfo }`, one object for each region.
 * `db.region` = its entry of `regions.json`, `db.regionRules` = `<id>_rules.json`, `db.rules` = the shared rules with the region's own
 * on top (a list is replaced as a whole), `db.world.config` = everything else that differs. `db.mapInfo` is null until `loadMapInfo`.
 *
 * Everything asks `regionOf(db)` / `configOf(db)` / `textOf(db, key)` / `assetOf(db, key)`. A caller without `db` gets the region
 * being played (`useRegion`), before that the first one of the list.
 */
import { getSeason } from './clock.mjs';
import { withJosa } from './josa.mjs';
import { FIRST } from './migrate.mjs';
import hoenn from './region_hoenn.mjs';
import johto from './region_johto.mjs';
import kanto from './region_kanto.mjs';
import unova from './region_unova.mjs';

export { HOOKS } from './region_contract.mjs';

const DATA = new URL('../data/', import.meta.url);
const SHARED_FILES = ['pokedex', 'moves', 'abilities', 'items', 'rules', 'regions'];
const REGION_FILES = ['story', 'world', 'rules', 'rematches'];

/* ------------------------------------------------------------------ */
/* The list of regions                                                 */
/* ------------------------------------------------------------------ */

let regions = [FIRST.region];
let playing = null;

/** `regions.json` was read. */
export function registerRegions(list) {
  if (Array.isArray(list) && list.length) regions = list;
}

export const regionById = (id) => regions.find((r) => r.id === id) || null;
/** The region a save without one opens in: the first that can be played. */
export const firstRegionId = () => (regions.find((r) => r.playable) || regions[0]).id;
/** The region being played (`save.currentRegion`). */
export const regionIdOf = (save) => save?.currentRegion || firstRegionId();

/** May this region be entered? One still being built only by an admin in developer mode, once it has a beginning. */
export const canEnterRegion = (region, dev = false) => Boolean(region && (region.playable || (dev && region.startStageId)));

/** From now on `db` is the region being played: what callers without `db` go by. */
export function useRegion(db) {
  playing = db;
}

/* ------------------------------------------------------------------ */
/* Its values                                                          */
/* ------------------------------------------------------------------ */

/** Entry of `regions.json` of the region of `db`. */
export const regionOf = (db) => db?.region || playing?.region || regionById(FIRST.region.id) || FIRST.region;

/** `config` of the region's world file: values the modules read instead of naming places and people themselves. */
export const configOf = (db) => (db?.world ? db.world.config : playing?.world?.config || FIRST.config) || {};

/** `○○지방` → `○○`. */
export const regionShortKo = (db) => regionOf(db).nameKo.replace(/지방$/, '');

export const professorKo = (db) => regionOf(db).professor?.nameKo || '박사';

const TEXTS = {
  clearKo: (r) => `${r.nameKo} 클리어`,
  regionDexKo: (r) => r.dexNameKo,
  championKo: (r) => r.championTitleKo,
  starterTitleKo: (r) => `${r.professor?.nameKo || '박사'}의 가방`,
  mapAltKo: (r) => `${r.nameKo} 타운맵`,
};
const told = new Set();

/** A sentence of the region (`config.text`). A missing one is made of its name, and reported while developing. */
export function textOf(db, key) {
  const text = configOf(db).text?.[key];
  if (text != null) return text;
  const region = regionOf(db);
  const id = `${region.id}.${key}`;
  if (!told.has(id) && /^(localhost|127\.0\.0\.1)$/.test(globalThis.location?.hostname || '')) {
    told.add(id);
    console.error(`config.text.${key} is missing (${region.id})`);
  }
  return TEXTS[key]?.(region) || region.nameKo;
}

/** What a region brings along beside its data (region_<id>.mjs, each through `defineRegion`): the hooks of `HOOKS` in region_contract.mjs, every one of them
 * optional. Ask with the `db` of the region that is meant: without one it is the region being played. */
const OWN = Object.freeze({ johto, kanto, hoenn, unova });
const ownById = (id) => (Object.hasOwn(OWN, id) ? OWN[id] : {});
export const ownOf = (db) => ownById(regionOf(db).id);

/** A picture of the region (`config.assets`), a path below `assets/`. Null = the region has none. */
export const assetOf = (db, key) => configOf(db).assets?.[key] ?? ownOf(db).assets?.[key] ?? null;

/** The player drawn: `front`, `back`, `head` (on the map), `ride` (sitting on a Pokémon, looking right), `card`, and `partner` = the childhood friend, the one who was not picked. */
export const PLAYER_ART = Object.freeze({
  frontMale: 'trainers/player_male_front.png', frontFemale: 'trainers/player_female_front.png',
  backMale: 'trainers/player_male_back.png', backFemale: 'trainers/player_female_back.png',
  headMale: 'ui/map/head_male.png', headFemale: 'ui/map/head_female.png',
  rideMale: 'ui/move/ride_male.png', rideFemale: 'ui/move/ride_female.png',
  cardMale: 'ui/trainer_card/lucas.png', cardFemale: 'ui/trainer_card/dawn.png',
  partnerMale: 'trainers/dawn_pt.png', partnerFemale: 'trainers/lucas_pt.png',
});
/** The region's own hero where it has one (`assetOf`). `gender` = the player's. */
export function playerArt(db, gender, kind = 'front') {
  const key = `${kind}${gender === 'female' ? 'Female' : 'Male'}`;
  return assetOf(db, key) ?? PLAYER_ART[key];
}

/** Where roaming Pokémon run (`config.roam` on top of the region's own), null = they are simply met now and then. */
export function roamOf(db) {
  const { roam } = ownOf(db);
  const set = configOf(db).roam;
  return roam || set ? { ...roam, ...set } : null;
}
/** The same for the region a Pokémon was met in. */
export const roamOfOrigin = (id) => ownById(id).roam || null;

/** A condition the region's data names instead of a stage. False when the region knows no such rule. `stage` = the place asked about, where it matters. */
export const regionRule = (db, rs, name, stage = null) => Boolean(ownOf(db).rules?.[name]?.(db, rs, stage));

/** Name of the region a species lives in, '' when that is the one being played (or it is at home everywhere, or here too: `config.homeToo`). */
export function otherHomeKo(db, key) {
  if (configOf(db).homeToo?.includes(String(key))) return '';
  const homeKo = db?.pokedex?.otherRegionKo?.[key] || '';
  return homeKo === regionOf(db).nameKo ? '' : homeKo;
}

/** What an item says in this region: its own words for it (`effectKoBy[<region>]`), else the shared ones, where `{region}` is the name of the region. */
export const itemEffectKo = (db, item) => (item?.effectKoBy?.[regionOf(db).id] ?? item?.effectKo ?? '').replaceAll('{region}', regionOf(db).nameKo);

/** The items as the screens of `region` read them. The very same objects, but for the few with words of their own or the name of the region there. */
function itemsIn(items, region) {
  const own = Object.entries(items).filter(([, item]) => item.effectKoBy?.[region.id] || item.effectKo?.includes('{region}'));
  return own.length ? { ...items, ...Object.fromEntries(own.map(([slug, item]) => [slug, { ...item, effectKo: itemEffectKo({ region }, item) }])) } : items;
}

/* ------------------------------------------------------------------ */
/* Hidden moves                                                        */
/* ------------------------------------------------------------------ */

const hmInfo = (db, id) => (db?.rules || playing?.rules)?.hms?.find((h) => h.id === id) || null;

/** Enough badges for this hidden move (`hms[].needBadge`)? Always where the region does not ask for any. */
export const hasHmBadge = (rs, id, db = null, extra = 0) => (Array.isArray(rs?.badges) ? rs.badges.length : 0) + extra >= (hmInfo(db, id)?.needBadge ?? 0);

/** May the hidden move be used out in the field: handed over, and the badge for it is there. */
export const hasHM = (rs, id, db = null) => Boolean(Array.isArray(rs?.hms) && rs.hms.includes(id)) && hasHmBadge(rs, id, db);

/** Why a move already handed over does not work yet: `○○배지가 있으면 쓸 수 있어요`. '' = it is not the badge. */
export function hmBadgeLockKo(db, rs, id) {
  if (!rs?.hms?.includes(id) || hasHmBadge(rs, id, db)) return '';
  const { needBadge } = hmInfo(db, id);
  const badge = (db?.rules || playing?.rules)?.badges?.find((b) => b.index === needBadge);
  return `${withJosa(badge?.nameKo || `배지 ${needBadge}개`, '이', '가')} 있으면 쓸 수 있어요`;
}

/** Is this feature module on here (`features` of `regions.json`)? A region without a list has them all. */
export const hasFeature = (db, id) => {
  const list = regionOf(db).features;
  return !Array.isArray(list) || list.includes(id);
};

/** The season it is in this region; null where there are none, and nobody else may look at the calendar for one. */
export const seasonNow = (db, rs) => (hasFeature(db, 'seasons') ? getSeason(undefined, ownOf(db).season?.(rs) ?? null) : null);

/** Rows of the data marked `variant`: whether they are on the side this save is on. Before a choice, and with one nobody knows, it is the first side. */
const SIDES = Object.freeze(['black2', 'white2']);
export const onSide = (rs, { variant } = {}) => !variant || variant === (SIDES.includes(rs?.variant) ? rs.variant : SIDES[0]);

/** Species of the regional Pokédex, in its order (`pokedex.dexes[dexId]`). */
export function dexOrderOf(db) {
  const { dexId } = regionOf(db);
  return (db?.pokedex?.dexes?.[dexId] || db?.pokedex?.[`${dexId}Order`] || []).map(String);
}

/** The ones that count for a full regional Pokédex: without those that live in another region (`config.dexCompleteExempt`). */
export function dexGoalOf(db) {
  const exempt = (configOf(db).dexCompleteExempt || []).map(String);
  const order = dexOrderOf(db);
  return exempt.length ? order.filter((key) => !exempt.includes(key)) : order;
}

const VILLAINS = Object.freeze(['galactic', 'rocket', 'magma', 'aqua', 'plasma']);
/** `role` of a trainer of the villains' team. */
export const isVillainRole = (role) => VILLAINS.includes(role);
/** A stage held by the villains' team. */
export const isVillainStage = (stage) => VILLAINS.includes(stage?.type);

/* ------------------------------------------------------------------ */
/* Files                                                               */
/* ------------------------------------------------------------------ */

const QUIET_STEP_MS = 5000;
const QUIET_STEPS = 6; // 30 seconds without a single byte of any file
/** The requests under way (`AbortController`). They share one clock: a file that waits behind a large one is not a stalled one. */
const underWay = new Set();
let quietSteps = 0;
let quietClock = null;

const heard = () => { quietSteps = 0; };

/** Counted in looks, not by the time of day: an app that slept in the background has not been waiting. */
function lookForStall() {
  quietSteps += 1;
  if (quietSteps < QUIET_STEPS) return;
  heard();
  for (const request of underWay) request.abort(new Error('데이터가 오다가 멈췄어요.'));
}

function stopWatching(request) {
  underWay.delete(request);
  if (underWay.size) return;
  clearInterval(quietClock);
  quietClock = null;
}

/** Reads a JSON file. However slow it comes, it may take its time; one that stops coming is given up, so that it can be asked for again. */
export async function readJson(url) {
  const request = new AbortController();
  underWay.add(request);
  heard();
  quietClock ??= setInterval(lookForStall, QUIET_STEP_MS);
  try {
    const res = await fetch(url, { signal: request.signal });
    heard();
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    if (!res.body?.getReader) {
      stopWatching(request); // its bytes cannot be seen coming: a slow file would look like a stalled one
      return await res.json();
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let text = '';
    for (;;) {
      // eslint-disable-next-line no-await-in-loop
      const { done, value } = await reader.read();
      heard();
      if (done) return JSON.parse(text + decoder.decode());
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    stopWatching(request);
  }
}

const readData = (name) => readJson(new URL(`${name}.json`, DATA).href).catch((err) => {
  throw new Error(`데이터를 불러오지 못했어요: ${name}.json`, { cause: err });
});

const loads = new Map();
/** One load for each `key`, for as long as it does not fail: opening it again tries again. */
function once(key, load) {
  if (!loads.has(key)) {
    loads.set(key, load().catch((err) => {
      loads.delete(key);
      throw err;
    }));
  }
  return loads.get(key);
}

/** What every region shares: `{ pokedex, moves, abilities, items, rules, regions }`. */
export function loadShared() {
  return once('shared', async () => {
    const files = await Promise.all(SHARED_FILES.map(readData));
    const shared = Object.fromEntries(SHARED_FILES.map((name, i) => [name, files[i]]));
    // Species only trainers use: found by key, never listed (dex counts, eggs, habitats walk `species` itself).
    Object.setPrototypeOf(shared.pokedex.species, shared.pokedex.trainerSpecies || Object.prototype);
    registerRegions(shared.regions);
    return shared;
  });
}

const regionFile = (id, kind) => once(`file:${id}_${kind}`, () => readData(`${id}_${kind}`));

/** What the region has beside the files every region has (`files` of `regions.json`): `db[kind]`. */
async function loadOwnFiles(id) {
  await loadShared();
  const kinds = regionById(id)?.files || [];
  const files = await Promise.all(kinds.map((kind) => regionFile(id, kind)));
  return Object.fromEntries(kinds.map((kind, i) => [kind, files[i]]));
}

/** `db` of one region. Only the files of this region are read, and only once. */
export function loadRegion(id) {
  return once(`region:${id}`, async () => {
    const [shared, own, story, world, regionRules, rematches] = await Promise.all([
      loadShared(), loadOwnFiles(id), ...REGION_FILES.map((kind) => readData(`${id}_${kind}`)),
    ]);
    const region = regionById(id);
    if (!region) throw new Error(`없는 지방이에요: ${id}`);
    return { ...shared, ...own, items: itemsIn(shared.items, region), region, story, world, rules: { ...shared.rules, ...regionRules }, regionRules, rematches, mapInfo: null };
  });
}

function normalizeMapInfo(raw) {
  const fix = (e, flyable) => {
    const rect = Array.isArray(e?.rect) && e.rect.length === 4 ? e.rect.map(Number) : null;
    if (!rect || !e.id) return null;
    const rects = (Array.isArray(e.rects) ? e.rects : []).filter((r) => Array.isArray(r) && r.length === 4).map((r) => r.map(Number));
    return {
      ...e,
      rect,
      rects: rects.length ? rects : [rect],
      flyable,
      flyId: flyable ? String(e.flyId || e.id) : null,
      buildings: Array.isArray(e.buildings) ? e.buildings : [],
    };
  };
  const sheet = (src) => ({
    image: { ...src?.image },
    places: (src?.places || []).map((e) => fix(e, true)).filter(Boolean),
    terrain: (src?.terrain || []).map((e) => fix(e, false)).filter(Boolean),
  });
  const sea = raw?.seaColor ? { seaColor: raw.seaColor } : {}; // the colour around the picture
  if (!Array.isArray(raw?.pages) || !raw.pages.length) return { ...sea, ...sheet(raw) };
  const pages = raw.pages.map((page) => {
    const { image, places, terrain } = sheet(page);
    const mine = (e) => ({ ...e, pageId: page.id });
    return { id: page.id, nameKo: page.nameKo || '', labelKo: page.labelKo || page.nameKo || '', gate: page.gate || null, image, places: places.map(mine), terrain: terrain.map(mine) };
  });
  return { ...sea, image: pages[0].image, places: pages.flatMap((p) => p.places), terrain: pages.flatMap((p) => p.terrain), pages };
}

/**
 * The page of a town map `id` (a place, a terrain entry or a fly id) lies on: a map of one picture is its own page, and so is
 * the first page for a place nobody knows.
 */
export function pageOf(info, id) {
  if (!info?.pages) return info;
  const key = String(id || '');
  const on = (list) => list.some((e) => e.id === key);
  return info.pages.find((p) => on(p.places) || on(p.terrain)) || info.pages.find((p) => p.places.some((e) => e.flyId === key)) || info.pages[0];
}

/**
 * Town map of a region: `{ image: { src, width, height, view }, places, terrain }`, the same object every time.
 * Drawn on several pictures (`pages` of the file) it has `pages: [{ id, nameKo, labelKo, gate, image, places, terrain }]` as well;
 * `places` and `terrain` are then those of every page, and `gate` names the rule of the region that opens the page (null = always).
 */
export const loadMapInfo = (id) => once(`map:${id}`, async () => normalizeMapInfo(await readData(`${id}_map_info`)));

/** Battle Frontier: the sets and Brains every region shares, with the partners and tutor moves of the region. */
export const loadFrontier = (id) => once(`frontier:${id}`, async () => {
  const [shared, own] = await Promise.all([readData('frontier'), regionFile(id, 'frontier')]);
  return { ...shared, ...own };
});
