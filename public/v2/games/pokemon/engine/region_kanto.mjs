/**
 * What only this region needs from the engine: its own corner of the save (`rs.kanto`), the two choices that are made once and for all
 * (the fossil of Mt. Moon, the Pokémon of the Fighting Dojo) and the rules its data asks for by name. region.mjs hands these out by the
 * id of the region; nothing here runs for another one. A leaf: no imports, no DOM.
 */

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

/** Conditions the data names (`config.cardStars[].rule`, `stage.clearRule`). */
const rules = Object.freeze({ kantoDexCaught150, kantoLeagueCleared });

/** Pictures for `assetOf` that `config.assets` does not list. */
const assets = Object.freeze({
  headMale: 'ui/kanto/head_male.png',
  headFemale: 'ui/kanto/head_female.png',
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

export default Object.freeze({ choices, rules, assets, onLeagueWin });
