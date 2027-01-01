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
    fusion: copy(src.fusion), // the dragon that waits inside the other one
  };
}

/** The first answer stays. */
const pickOnce = (key, values) => (rs, value) => {
  if (values.includes(rs[key]) || !values.includes(value)) return false;
  rs[key] = value;
  return true;
};

/** What a story choice may write (`choices[].set.path`), once and for all. */
const choices = Object.freeze({ variant: pickOnce('variant', VARIANTS) });

const cleared = (rs, id) => Boolean(rs?.completedStages?.includes(id));
const pwtChampion = (_, rs) => PWT_TOP.some((id) => normalizeUnova(rs?.unova).pwt.wins[id] > 0);
const bengaBeaten = (_, rs) => cleared(rs, 'un_pg_benga_black') || cleared(rs, 'un_pg_benga_white');
const medalHalf = (_, rs) => normalizeUnova(rs?.unova).medals.length >= MEDALS_HALF;

/** Conditions the data names (`config.cardStars[].rule`, `stage.clearRule`, `gates[].unlock.requireRule`, `leads[].need.rule`). */
const rules = Object.freeze({ pwtChampion, bengaBeaten, medalHalf });

/** What the end of a stage does besides its rewards (`onClear`, with `:argument`). */
const onClear = Object.freeze({});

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

export default defineRegion({ choices, rules, onClear, assets });
