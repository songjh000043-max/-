/**
 * What a region may bring along beside its data (`region_<id>.mjs`), and what it has to. A hook nobody calls and a feature nobody switches on are
 * both silent: `?.` and `hasFeature` simply do nothing. So every region goes through `defineRegion`, which takes no name it does not know, and
 * tests/browser/games-pokemon-contract.spec.mjs puts every region with a story through `validateRegionContract`. A leaf: no imports, no DOM.
 */

/**
 * Every hook, each of them optional, and its shape: `fn` a function, `fns` functions by name, `strings` texts by name, `list` names, `object` values by
 * name, `number`. A table of shapes = a bundle of exactly these parts. A new hook is written down here first, then called.
 */
export const HOOKS = Object.freeze({
  /** What a story choice may write, by its path: `(rs, value) → changed` (`choices[].set.path`). */
  choices: 'fns',
  /** What the end of a stage does besides its rewards: `(db, rs, argument, stage)` (`stage.onClear: 'name:argument'`). */
  onClear: 'fns',
  /** Conditions the data names: `(db, rs, stage) → boolean` (`regionRule`). */
  rules: 'fns',
  /** Pictures `config.assets` does not list, by key (`assetOf`, `playerArt`). */
  assets: 'strings',
  /** Roaming Pokémon that are somewhere (`roamOf`, engine/roam.mjs). */
  roam: 'object',
  /** What a wild Pokémon looks like at `stage` while nobody can tell what it is: `(db, rs, stage) → { as, holdKo } | null`. */
  disguise: 'fn',
  /** The League taken on again is won: `(rs, { champion, stronger }) → [{ slug, qty }]` handed over beside the usual prize, or nothing. */
  onLeagueWin: 'fn',
  /** Items `onLeagueWin` hands over, for the places an item comes from. */
  leaguePrizes: 'list',
  /** Once per battle, when the party has its own values back: `(db, rs, battle, outcome) → line to say | ''`. */
  onBattleEnd: 'fn',
  /** Is this spot of the place out of reach just now: `(rs, placeId, spot) → boolean` (wild Pokémon and items lying there). */
  spotShut: 'fn',
  /** The season picked by hand, one of `SEASONS` (clock.mjs), null = the calendar's: `(rs) → id | null` (`seasonNow`). */
  season: 'fn',
  /** Forms of one battle that were met: `(rs) → keys of pokedex.megaForms`. */
  formsMet: 'fn',
  /** How often Red was beaten: `(rs) → number`. */
  redWins: 'fn',
  /** The sealed chamber (ui/regi_seal.mjs). */
  seal: Object.freeze({ needs: 'fn', broken: 'fn', open: 'fn' }),
  /** Volcanic ash (ui/soot_glass.mjs). */
  soot: Object.freeze({ max: 'number', held: 'fn', spend: 'fn' }),
  /** Where the player came down from the sky (ui/soaring.mjs). */
  mirage: Object.freeze({ at: 'fn', land: 'fn' }),
  /** Agreed on, called by nothing yet (`PLANNED_HOOKS`): the region's corners of the save by key, the `role` of its villains, its own bundles. */
  saveParts: 'fns',
  villains: 'list',
  caps: 'object',
});
/** Hooks of the table above that no shared code reads so far. Whoever calls one takes it out here. */
export const PLANNED_HOOKS = Object.freeze(['saveParts', 'villains', 'caps']);

/** Names in `features` of `regions.json` that only describe the region: no module of `FEATURES` (main.mjs) carries them, and the game never asks for them. */
export const PASSIVE_FEATURES = Object.freeze([
  'trainers', // always on
  'daycare', // opened by the `facilities` of a town
  'phone', // the numbers come with `onClear`, the calls with `rematch`
  'mega', // switched on by `mechanics`
  'dive', // the hidden move and the spots of the sea floor
  'trickHouse', // opened by `dungeonPuzzle`
  'abyssalRuins', // the rooms under the sea, opened by `dungeonPuzzle`
  'plasmaFrigate', // the ship, opened by `dungeonPuzzle`
  'memoryLink', // the scenes and the friends met beside the road
]);

/** What the shared code reads from `config` of every region. Empty is an answer, missing is not: a fallback would show another region's. */
export const REQUIRED_CONFIG = Object.freeze({
  assets: 'object', badgeCase: 'object', bankLockKo: 'string', cardStars: 'array', departmentStore: 'object', dexCompleteExempt: 'array', dexCompleteKo: 'string',
  dexRating: 'array', fallbackFlyKey: 'string', fieldMons: 'object', finds: 'object', leagueStrongerAfter: 'string', legendsLockKo: 'string',
  lookPlaces: 'object', seekerSteps: 'array', text: 'strings',
});

/** The pictures of the player: `playerArt` looks for each of them with `Male` and `Female` behind it. */
export const HERO_KINDS = Object.freeze(['front', 'back', 'head', 'ride', 'card', 'partner']);

const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const isText = (v) => typeof v === 'string' && v !== '';
const every = (ok) => (v) => isObject(v) && Object.values(v).every(ok);
const isFn = (v) => typeof v === 'function';
const SHAPES = Object.freeze({
  fn: [isFn, '함수'],
  fns: [every(isFn), '함수만 든 객체'],
  strings: [every(isText), '글자만 든 객체'],
  list: [(v) => Array.isArray(v) && v.every(isText), '글자 배열'],
  object: [isObject, '객체'],
  number: [Number.isFinite, '수'],
  string: [isText, '글자'],
  array: [Array.isArray, '배열'],
});
const kindOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);

/** What is wrong with the values of `own` against a table of shapes. `all` = every one of them has to be there. */
function misfits(own, table, at, all) {
  const out = Object.keys(own).filter((key) => !Object.hasOwn(table, key)).map((key) => `${at}${key}: 모르는 열쇠 (아는 것: ${Object.keys(table).join(', ')})`);
  for (const [key, shape] of Object.entries(table)) {
    if (!Object.hasOwn(own, key)) {
      if (all) out.push(`${at}${key}: 없음`);
    } else if (typeof shape === 'string') {
      const [fits, ko] = SHAPES[shape];
      if (!fits(own[key])) out.push(`${at}${key}: ${ko}이어야 하는데 ${kindOf(own[key])}`);
    } else if (!isObject(own[key])) out.push(`${at}${key}: 객체이어야 하는데 ${kindOf(own[key])}`);
    else out.push(...misfits(own[key], shape, `${at}${key}.`, true));
  }
  return out;
}

/** What is wrong with the hooks of a region, one line each. `[]` = nothing. */
export const hookErrors = (own) => (isObject(own) ? misfits(own, HOOKS, '', false) : [`훅 묶음은 객체이어야 하는데 ${kindOf(own)}`]);

/** The default export of every `region_<id>.mjs`. Throws at once, at import, on a hook nobody knows or one of the wrong shape. */
export function defineRegion(own) {
  const errors = hookErrors(own);
  if (errors.length) throw new TypeError(`defineRegion: ${errors.join(' · ')} (engine/region_contract.mjs HOOKS)`);
  return Object.freeze(own);
}

/**
 * Everything the shared code counts on, for one region: `[]`, or what is wrong, one line each. `meta` = its entry of `regions.json`, `db` = its data,
 * `own` = its hooks, `activeFeatures` = the names of `FEATURES` in main.mjs. `sharedArt` = the pictures `playerArt` falls back to, handed over only for the
 * region they belong to; `hasAsset(path)` says whether a picture is there (left out: only the path is looked for).
 */
export function validateRegionContract({ meta, db, own = {}, activeFeatures = [], sharedArt = {}, hasAsset = () => true }) {
  const id = meta?.id || '?';
  const errors = hookErrors(own);

  const known = new Set([...activeFeatures, ...PASSIVE_FEATURES]);
  const features = Array.isArray(meta?.features) ? meta.features : null;
  if (!features) errors.push('features: 목록이 없음 (없으면 모든 기능이 켜진다)');
  for (const name of features || []) if (!known.has(name)) errors.push(`features.${name}: FEATURES에도 PASSIVE_FEATURES에도 없음`);
  for (const name of new Set((features || []).filter((name, i, list) => list.indexOf(name) !== i))) errors.push(`features.${name}: 두 번 적힘`);

  const config = db?.world?.config;
  if (!isObject(config)) errors.push('config: 없음');
  else {
    for (const [key, shape] of Object.entries(REQUIRED_CONFIG)) {
      const [fits, ko] = SHAPES[shape];
      if (!fits(config[key])) errors.push(`config.${key}: ${ko}이어야 하는데 ${kindOf(config[key])}`);
    }
  }

  const assets = own?.assets || {};
  for (const key of HERO_KINDS.flatMap((kind) => [`${kind}Male`, `${kind}Female`])) {
    const path = config?.assets?.[key] ?? assets[key] ?? sharedArt[key];
    if (!isText(path)) errors.push(`주인공 그림 ${key}: 없음`);
    else if (!hasAsset(path)) errors.push(`주인공 그림 ${key}: 파일 없음 ${path}`);
  }
  return errors.map((line) => `${id} ${line}`);
}
