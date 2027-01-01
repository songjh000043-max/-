/**
 * What only this region needs from the engine: its own corner of the save (`rs.kanto`), the two choices that are made once and for all
 * (the fossil of Mt. Moon, the Pokémon of the Fighting Dojo), the ghosts of the Pokémon Tower and the rules its data asks for by name. region.mjs hands these out by the
 * id of the region; nothing here runs for another one. Imports nothing but the contract (region_contract.mjs), no DOM.
 */
import { defineRegion } from './region_contract.mjs';

const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const strings = (v) => (Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === 'string' && x))] : []);

/** What each choice may be: Omanyte or Kabuto, Hitmonlee or Hitmonchan. */
export const PICKS = Object.freeze({ fossil: Object.freeze(['138', '140']), dojo: Object.freeze(['106', '107']) });
const pickOf = (kind, value) => (PICKS[kind].includes(String(value)) ? String(value) : null);

/** Always a new, detached object; safe with missing or broken values. */
export function normalizeKanto(raw) {
  const src = isObject(raw) ? raw : {};
  return {
    fossil: pickOf('fossil', src.fossil),
    dojo: pickOf('dojo', src.dojo),
    tutors: strings(src.tutors), // moves taught by the tutors of the region
    diaries: strings(src.diaries), // diaries read in the Pokémon Mansion
  };
}

/** The first answer stays. */
const pick = (kind) => (rs, value) => {
  const state = normalizeKanto(rs.kanto);
  rs.kanto = state;
  if (state[kind] || !pickOf(kind, value)) return false;
  state[kind] = pickOf(kind, value);
  return true;
};

/** What a story choice may write (`choices[].set.path`), once and for all. */
const choices = Object.freeze({ 'kanto.fossil': pick('fossil'), 'kanto.dojo': pick('dojo') });

/** Every species of the regional Pokédex but Mew caught. The shared rule for a full Pokédex counts the ones met. */
export function kantoDexCaught150(db, rs) {
  const goal = (db?.pokedex?.dexes?.kanto || []).map(String).filter((key) => key !== '151');
  const caught = new Set((rs?.pokedexCaught || []).map(String));
  return goal.length > 0 && goal.every((key) => caught.has(key));
}

/** The League beaten once more with its stronger teams (`onLeagueWin`). */
export const kantoLeagueCleared = (_, rs) => Number(rs?.leagueStrongWins) > 0;

const cleared = (rs, id) => Boolean(rs?.completedStages?.includes(id));
const holds = (rs, slug) => rs?.bag?.[slug] > 0;

/** The diaries of the Pokémon Mansion, in the order of their dates (`rs.kanto.diaries`). */
export const DIARIES = Object.freeze(['diary_1', 'diary_2', 'diary_3', 'diary_4']);
function readDiary(rs, ids) {
  const state = normalizeKanto(rs.kanto);
  rs.kanto = { ...state, diaries: DIARIES.filter((id) => state.diaries.includes(id) || ids.includes(id)) };
}

/** Mew shows itself: 150 species caught, the stronger League beaten, all four diaries read. In any order. */
export const mewReady = (db, rs) => kantoDexCaught150(db, rs) && kantoLeagueCleared(db, rs)
  && DIARIES.every((id) => rs?.kanto?.diaries?.includes(id));

/** The floors with wild Pokémon and the stairs behind them. */
const HAUNTED = Object.freeze(['kt06_pokemon_tower', 'kt08_pokemon_tower_top']);
/** Wild Pokémon of the Pokémon Tower cannot be made out without the Silph Scope. `stage` = where, else where the player stands. */
export const ghostVeil = (_, rs, stage = null) => HAUNTED.includes(stage?.id ?? rs?.stageId) && !holds(rs, 'silph-scope');

/** Who may board: the Tri-Pass for One to Three Island, the Rainbow Pass for all seven. */
const rainbowPass = (_, rs) => cleared(rs, 'kpg_rainbow_pass') || holds(rs, 'rainbow-pass');
const triPass = (db, rs) => cleared(rs, 'kt12_celio') || holds(rs, 'tri-pass') || rainbowPass(db, rs);

/** Both courses of the Trainer Tower finished at least once. */
const towerCleared = (_, rs) => ['single', 'knockout'].every((mode) => Number(rs?.trainerTower?.clears?.[mode]) > 0);

/** At least one Unown met of every Tanoby chamber. The letters of a chamber stand in its own table (`encounters.pool[].looks`). */
function unownChambers(db, rs) {
  const chambers = (db?.story?.stages || []).filter((s) => /^kpg_\w+_chamber$/.test(s.id));
  const met = (rs?.looksSeen?.['201'] || []).map(String);
  const letters = (stage) => (stage.encounters?.pool || []).filter((e) => String(e.key) === '201')
    .flatMap((e) => (Array.isArray(e.looks) ? e.looks : Object.keys(e.looks || {}))).map(String);
  return chambers.length > 0 && chambers.every((stage) => letters(stage).some((look) => met.includes(look)));
}

/** Conditions the data names (`config.cardStars[].rule`, `stage.clearRule`, `gates[].unlock.requireRule`, `leads[].need.rule`, `pages[].gate`). */
const rules = Object.freeze({
  kantoDexCaught150, kantoLeagueCleared, leagueRematch: kantoLeagueCleared, mewReady, ghostVeil, triPass, rainbowPass, towerCleared, unownChambers,
});

/** What a wild Pokémon looks like at `stage` while nobody can tell what it is, null = itself. `holdKo` = why nobody fights it by itself. */
const disguise = (db, rs, stage) => (ghostVeil(db, rs, stage) ? { as: 'ghost', holdKo: '실프스코프가 있어야 해요' } : null);

/** What the end of a stage does besides its rewards (`onClear`, with `:argument`): every diary read, or the one named. */
const onClear = Object.freeze({
  readDiaries: (_, rs) => readDiary(rs, DIARIES),
  readDiary: (_, rs, id) => readDiary(rs, [id]),
});

/** Pictures for `assetOf` that `config.assets` does not list. */
const assets = Object.freeze({
  headMale: 'ui/kanto/head_male.png',
  headFemale: 'ui/kanto/head_female.png',
  rideMale: 'ui/kanto/ride_male.png',
  rideFemale: 'ui/kanto/ride_female.png',
  frontMale: 'trainers/kanto/player_male_front.png',
  frontFemale: 'trainers/kanto/player_female_front.png',
  backMale: 'trainers/kanto/player_male_back.png',
  backFemale: 'trainers/kanto/player_female_back.png',
  cardMale: 'ui/kanto/card_male.png',
  cardFemale: 'ui/kanto/card_female.png',
  partnerMale: 'trainers/kanto/player_female_front.png',
  partnerFemale: 'trainers/kanto/player_male_front.png',
});

/** The League taken on again is won. Only the stronger teams are counted. */
function onLeagueWin(rs, { stronger }) {
  if (stronger) rs.leagueStrongWins = (Number(rs.leagueStrongWins) || 0) + 1;
}

export default defineRegion({ choices, onClear, rules, disguise, assets, onLeagueWin });
