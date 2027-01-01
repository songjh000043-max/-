/**
 * What only this region needs from the engine: its own corner of the save (`rs.unova`) and the rules its data asks for by name. region.mjs hands
 * these out by the id of the region; nothing here runs for another one. No DOM.
 */
import { defineRegion } from './region_contract.mjs';

const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const strings = (v) => (Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === 'string' && x))] : []);
const count = (v) => Math.max(0, Math.floor(Number(v)) || 0);
const text = (v) => (typeof v === 'string' ? v : '');
/** A detached copy of what one feature keeps for itself (a run half played, a shop, a Pokémon). */
const copy = (v) => (isObject(v) ? JSON.parse(JSON.stringify(v)) : null);
const copies = (v) => (Array.isArray(v) ? v.filter(isObject).map(copy) : []);
/** `{ id: number }`, without the ids that count nothing. */
const counts = (v) => Object.fromEntries(Object.entries(isObject(v) ? v : {}).map(([id, n]) => [id, count(n)]).filter(([, n]) => n > 0));

/** The two sides of the story. The screens never name them. */
export const VARIANTS = Object.freeze(['black2', 'white2']);
/** `rs.variant` as it may stand in a save: null until the story asks. */
export const variantOf = (raw) => (VARIANTS.includes(raw) ? raw : null);

/** What the season window may keep; null follows the calendar. */
export const SEASON_CHOICES = Object.freeze(['spring', 'summer', 'autumn', 'winter']);

/** All medals of the region; half of them make the last star of the card. */
const MEDALS_HALF = 88;
/** The two tournaments whose cup makes the third star of the card (ids of `rs.unova.pwt.wins`). */
export const PWT_TOP = Object.freeze(['world_leaders', 'champions']);

/** The fossil taken at the museum, by the Pokémon it becomes; the other one is somebody else's to give. */
export const FOSSILS = Object.freeze(['564', '566']);

/** Always a new, detached object; safe with missing or broken values. */
export function normalizeUnova(raw) {
  const src = isObject(raw) ? raw : {};
  const part = (key) => (isObject(src[key]) ? src[key] : {});
  const [keys, avenue, pwt, frigate, tower, abyssal, memory] = ['keys', 'joinAvenue', 'pwt', 'frigate', 'tower', 'abyssal', 'memoryLink'].map(part);
  return {
    seasonOverride: SEASON_CHOICES.includes(src.seasonOverride) ? src.seasonOverride : null,
    keys: { blackCity: keys.blackCity === true, whiteForest: keys.whiteForest === true }, // the cities that are open
    hiddenHollows: Object.fromEntries(Object.entries(part('hiddenHollows')).filter(([, v]) => isObject(v)).map(([id, v]) => [id, copy(v)])),
    joinAvenue: { nameKo: text(avenue.nameKo), rank: count(avenue.rank), popularity: count(avenue.popularity), shops: copies(avenue.shops), visits: count(avenue.visits) },
    medals: strings(src.medals),
    medalCounts: counts(src.medalCounts),
    pwt: { firstDone: pwt.firstDone === true, wins: counts(pwt.wins), run: copy(pwt.run) },
    frigate: { seed: count(frigate.seed), card: frigate.card === true, switches: strings(frigate.switches), solved: strings(frigate.solved) },
    tower: { black: count(tower.black), white: count(tower.white), run: copy(tower.run) }, // the highest floor reached of each
    abyssal: { read: abyssal.read === true, floors: strings(abyssal.floors), run: copy(abyssal.run) },
    pokestarDone: src.pokestarDone === true,
    memoryLink: { scenes: strings(memory.scenes), nMons: strings(memory.nMons) },
    unovaDexReady: src.unovaDexReady === true,
    fossil: FOSSILS.includes(src.fossil) ? src.fossil : null, // one of FOSSILS, once and for all
    fusion: copy(src.fusion), // the dragon that waits inside the other one
  };
}

/** The region's corner of the save, in full. */
const mine = (rs) => {
  if (!isObject(rs.unova)) rs.unova = normalizeUnova();
  return rs.unova;
};

/** The first answer stays. */
const pickOnce = (key, values) => (rs, value) => {
  if (values.includes(rs[key]) || !values.includes(value)) return false;
  rs[key] = value;
  return true;
};

/** What a story choice may write (`choices[].set.path`), once and for all. */
const choices = Object.freeze({
  variant: pickOnce('variant', VARIANTS),
  'unova.fossil': (rs, value) => pickOnce('fossil', FOSSILS)(mine(rs), value),
});

const cleared = (rs, id) => Boolean(rs?.completedStages?.includes(id));
const pwtChampion = (_, rs) => PWT_TOP.some((id) => normalizeUnova(rs?.unova).pwt.wins[id] > 0);
const bengaBeaten = (_, rs) => cleared(rs, 'un_pg_benga_black') || cleared(rs, 'un_pg_benga_white');
const medalHalf = (_, rs) => normalizeUnova(rs?.unova).medals.length >= MEDALS_HALF;

/** The city of each side of the story, with its tower. A save without the key has it shut. */
const CITIES = Object.freeze({ black2: 'blackCity', white2: 'whiteForest' });
const CITY_OF_PLACE = Object.freeze({ un_tw_black_city: 'blackCity', un_black_tower: 'blackCity', un_tw_white_forest: 'whiteForest', un_white_treehollow: 'whiteForest' });
const cityOpen = (city) => (_, rs) => rs?.unova?.keys?.[city] === true;

const caughtAll = (...keys) => (_, rs) => {
  const caught = new Set((rs?.pokedexCaught || []).map(String));
  return keys.every((key) => caught.has(key));
};

/** Every species of the regional Pokédex but the four given out later (`config.dexCompleteExempt`) met. They do not count, met or not. */
function unovaDexReady(db, rs) {
  const spared = new Set((db?.world?.config?.dexCompleteExempt || ['494', '647', '648', '649']).map(String));
  const goal = (db?.pokedex?.dexes?.unova || []).map(String).filter((key) => !spared.has(key));
  const met = new Set([...(rs?.pokedexSeen || []), ...(rs?.pokedexCaught || [])].map(String));
  return goal.length > 0 && goal.every((key) => met.has(key));
}

/** The League beaten once more with its stronger teams. */
const unovaLeagueCleared = (_, rs) => Number(rs?.leagueStrongWins) > 0;

/** The 49th battle of the Super Single train won, where the boss of the Subway waits. */
const subway49 = (_, rs) => (rs?.frontier?.best?.subway_super || 0) >= 49;

/** Conditions the data names (`config.cardStars[].rule`, `stage.clearRule`, `gates[].unlock.requireRule`, `leads[].need.rule`). */
const rules = Object.freeze({
  blackCityOpen: cityOpen('blackCity'),
  whiteForestOpen: cityOpen('whiteForest'),
  swordsCaught: caughtAll('638', '639', '640'),
  kamiTwoCaught: caughtAll('641', '642'),
  unovaDexReady, unovaLeagueCleared, subway49, medalHalf, pwtChampion, bengaBeaten,
});

/** What the end of a stage does besides its rewards (`onClear`, with `:argument`). */
const onClear = Object.freeze({
  /** `openCity` = the city of this side of the story, `openCity:both` = the other one too. Before the side is known it is the first one's, as on every screen. */
  openCity: (_, rs, which) => {
    const { keys } = mine(rs);
    for (const city of which === 'both' ? Object.values(CITIES) : [CITIES[variantOf(rs.variant) || VARIANTS[0]]]) keys[city] = true;
  },
  /** A key item is handed over (`giveKeyItem:permit`); never a second one. */
  giveKeyItem: (db, rs, slug) => {
    if (db?.items?.[slug]?.pocket !== 'key') return;
    if (!isObject(rs.bag)) rs.bag = {};
    rs.bag[slug] = Math.max(1, Number(rs.bag[slug]) || 0);
  },
  /** The avenue is the player's to run: it starts at the first rank. */
  joinAvenueOpen: (_, rs) => {
    const { joinAvenue } = mine(rs);
    joinAvenue.rank = Math.max(1, joinAvenue.rank);
  },
});

/** Nothing wild and nothing lying about in a city whose gate is still shut. */
const spotShut = (rs, placeId) => Object.hasOwn(CITY_OF_PLACE, placeId) && rs?.devMode !== true && !cityOpen(CITY_OF_PLACE[placeId])(null, rs);

/** The season picked on the Town Map. */
const season = (rs) => rs?.unova?.seasonOverride ?? null;

/** Pictures for `assetOf` that `config.assets` does not list. */
const assets = Object.freeze({
  headMale: 'ui/unova/head_male.png',
  headFemale: 'ui/unova/head_female.png',
  rideMale: 'ui/unova/ride_male.png',
  rideFemale: 'ui/unova/ride_female.png',
  frontMale: 'trainers/unova/nate.png',
  frontFemale: 'trainers/unova/rosa.png',
  backMale: 'trainers/unova/player_male_back.png',
  backFemale: 'trainers/unova/player_female_back.png',
  cardMale: 'trainers/unova/nate.png',
  cardFemale: 'trainers/unova/rosa.png',
  partnerMale: 'trainers/unova/rosa.png',
  partnerFemale: 'trainers/unova/nate.png',
});

export default defineRegion({ choices, rules, onClear, assets, spotShut, season });
