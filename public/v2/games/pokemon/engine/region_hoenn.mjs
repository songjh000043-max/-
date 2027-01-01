/**
 * What only this region needs from the engine: its own corner of the save (`rs.hoenn`), the side of the story that is taken once and for all
 * (`rs.variant`) and the rules its data asks for by name. region.mjs hands these out by the id of the region; nothing here runs for another
 * one. Imports nothing but the contract (region_contract.mjs), no DOM.
 */
import { defineRegion } from './region_contract.mjs';

const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const strings = (v) => (Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === 'string' && x))] : []);
const count = (v) => Math.max(0, Math.floor(Number(v)) || 0);

/** The two sides of the story. The screens never name them. */
export const VARIANTS = Object.freeze(['ruby', 'sapphire']);
/** `rs.variant` as it may stand in a save: null until the story asks. */
export const variantOf = (raw) => (VARIANTS.includes(raw) ? raw : null);

/** The rooms of the Trick House, in the order they are solved. */
export const TRICK_ROOMS = Object.freeze(['room_1', 'room_2', 'room_3', 'room_4', 'room_5', 'room_6']);

/** Where the player stands after soaring down: `{ kind, spot }`, null = nowhere of that sort. */
const mirageOf = (v) => (isObject(v) && typeof v.kind === 'string' && v.kind && ['string', 'number'].includes(typeof v.spot) && v.spot !== '' ? { kind: v.kind, spot: v.spot } : null);

/** The fossil dug out of the desert, by the Pokémon it becomes; the other one is somebody else's to give. */
export const FOSSILS = Object.freeze(['345', '347']);

/** Always a new, detached object; safe with missing or broken values. */
export function normalizeHoenn(raw) {
  const src = isObject(raw) ? raw : {};
  const solved = strings(src.trick);
  return {
    soot: count(src.soot), // volcanic ash in the Soot Sack
    regiSeal: src.regiSeal === true, // the seal of the Sealed Chamber is broken
    trick: TRICK_ROOMS.filter((id) => solved.includes(id)),
    tutors: strings(src.tutors), // moves taught by the tutors of the region
    megaSeen: strings(src.megaSeen), // Mega and Primal forms met (keys of `pokedex.megaForms`)
    mirage: mirageOf(src.mirage),
    fossil: FOSSILS.includes(src.fossil) ? src.fossil : null, // one of FOSSILS, once and for all
  };
}

/** The first answer stays. */
const pickOnce = (key, values) => (rs, value) => {
  if (values.includes(rs[key]) || !values.includes(value)) return false;
  rs[key] = value;
  return true;
};

/** What a story choice may write (`choices[].set.path`), once and for all. */
const choices = Object.freeze({
  variant: pickOnce('variant', VARIANTS),
  'hoenn.fossil': (rs, value) => pickOnce('fossil', FOSSILS)(mine(rs), value),
});

/** Every species of the regional Pokédex but the two given out later (`config.dexCompleteExempt`) caught. The shared rule counts the ones met. */
export function hoennDexReady(db, rs) {
  const spared = new Set((db?.world?.config?.dexCompleteExempt || ['385', '386']).map(String));
  const goal = (db?.pokedex?.dexes?.hoenn || []).map(String).filter((key) => !spared.has(key));
  const caught = new Set((rs?.pokedexCaught || []).map(String));
  return goal.length > 0 && goal.every((key) => caught.has(key));
}

/** What the seal asks for, one by one: Relicanth and Wailord in the party (fainted or not, no Eggs), Dive at hand. */
export function sealNeeds(db, rs) {
  const held = (key) => (rs?.party || []).some((mon) => mon && !mon.isEgg && String(mon.key) === key);
  const dive = db?.rules?.hms?.find((hm) => hm.id === 'dive');
  return {
    relicanth: held('369'),
    wailord: held('321'),
    dive: Boolean(rs?.hms?.includes('dive')) && (rs?.badges?.length || 0) >= (dive?.needBadge ?? 7),
  };
}
export const regiSealed = (db, rs) => Object.values(sealNeeds(db, rs)).every(Boolean);
/** Whether it is broken already: once and for all. */
export const sealBroken = (_, rs) => rs?.hoenn?.regiSeal === true;

/** The League beaten once more with its stronger teams (`onLeagueWin`). */
export const hoennLeagueCleared = (_, rs) => Number(rs?.leagueStrongWins) > 0;

/** Every Mega and Primal form met whose species is in the game. */
export function megaSeenAll(db, rs) {
  const forms = Object.entries(db?.pokedex?.megaForms || {}).filter(([, form]) => !form.pending && db.pokedex.species?.[form.base]).map(([key]) => key);
  const seen = new Set(rs?.hoenn?.megaSeen || []);
  return forms.length > 0 && forms.every((key) => seen.has(key));
}

/** Every room of the Trick House solved. */
export const trickSolved = (_, rs) => normalizeHoenn(rs?.hoenn).trick.length === TRICK_ROOMS.length;

/** The 50th battle of the Super Single won, where the lady of the house waits. */
const maison50 = (_, rs) => (rs?.frontier?.best?.maison_super || 0) >= 50;

/** Conditions the data names (`config.cardStars[].rule`, `stage.clearRule`, `gates[].unlock.requireRule`, `leads[].need.rule`, `people[].allTrainers`). */
const rules = Object.freeze({ maison50, trickSolved, hoennDexReady, regiSealed, sealBroken, hoennLeagueCleared, leagueRematch: hoennLeagueCleared, megaSeenAll });

/** What the end of a stage does besides its rewards (`onClear`, with `:argument`). */
const onClear = Object.freeze({});

/** Pictures for `assetOf` that `config.assets` does not list. */
const assets = Object.freeze({
  headMale: 'ui/hoenn/head_male.png',
  headFemale: 'ui/hoenn/head_female.png',
  rideMale: 'ui/hoenn/ride_male.png',
  rideFemale: 'ui/hoenn/ride_female.png',
  frontMale: 'trainers/hoenn/brendan.png',
  frontFemale: 'trainers/hoenn/may.png',
  backMale: 'trainers/hoenn/player_male_back.png',
  backFemale: 'trainers/hoenn/player_female_back.png',
  cardMale: 'trainers/hoenn/brendan.png',
  cardFemale: 'trainers/hoenn/may.png',
  partnerMale: 'trainers/hoenn/may.png',
  partnerFemale: 'trainers/hoenn/brendan.png',
});

/** What the Champion hands over the first time his stronger team is beaten. */
const STRONG_PRIZE = 'metagrossite';

/** The League taken on again is won. Only the stronger teams are counted. Returns what is handed over beside the usual prize. */
function onLeagueWin(rs, { stronger }) {
  if (!stronger) return [];
  rs.leagueStrongWins = (Number(rs.leagueStrongWins) || 0) + 1;
  if (rs.leagueStrongWins > 1) return [];
  rs.bag[STRONG_PRIZE] = (Number(rs.bag[STRONG_PRIZE]) || 0) + 1;
  return [{ slug: STRONG_PRIZE, qty: 1 }];
}

/** The Mega and Primal forms that showed themselves so far, on either side of a battle. */
const formsMet = (rs) => strings(rs?.hoenn?.megaSeen);

/** Where ash falls, what gathers it, and how it lies there after every battle won: seven heaps, now and then a large one. */
const ASH = Object.freeze({ stageId: 'hn_rt113', sack: 'soot-sack', heaps: 7, max: 9999, bigOdds: 0.15, small: [5, 15], big: [20, 100] });

/** Volcanic ash swept up after a battle, in grams. */
export function rollSoot(random = Math.random) {
  let grams = 0;
  for (let i = 0; i < ASH.heaps; i += 1) {
    const [low, high] = random() < ASH.bigOdds ? ASH.big : ASH.small;
    grams += low + Math.floor(random() * (high - low + 1));
  }
  return grams;
}

/** After every battle: the Mega and Primal forms that showed themselves, and the ash of Route 113. Returns a line to say, or ''. */
function onBattleEnd(db, rs, battle, outcome) {
  const own = rs?.hoenn || (rs?.started ? mine(rs) : null); // a new game has no corner of its own before it is opened again
  if (!own) return ''; // a facility's own view of the save
  if (battle.megaMet?.length) own.megaSeen = [...new Set([...(own.megaSeen || []), ...battle.megaMet])];
  if (!['win', 'caught'].includes(outcome) || battle.devMode || battle.noGain || battle.stageId !== ASH.stageId || !(rs.bag?.[ASH.sack] > 0)) return '';
  const got = Math.min(rollSoot(), ASH.max - (own.soot || 0));
  if (!(got > 0)) return '';
  own.soot = (own.soot || 0) + got;
  return `화산재를 ${got}g 모았다!`;
}

/** The corner of a save, for the screens below: they never name the region. */
const mine = (rs) => { rs.hoenn = normalizeHoenn(rs.hoenn); return rs.hoenn; };

/** The seal of the Sealed Chamber (ui/regi_seal.mjs). `open` says whether it gave way. */
const seal = Object.freeze({
  needs: sealNeeds,
  broken: (rs) => sealBroken(null, rs),
  open(db, rs, dev = false) {
    if (!dev && !regiSealed(db, rs)) return false;
    mine(rs).regiSeal = true;
    return true;
  },
});

/** The ash in the Soot Sack (ui/soot_glass.mjs). `spend` takes all of it or nothing. */
const soot = Object.freeze({
  max: ASH.max,
  held: (rs) => count(rs?.hoenn?.soot),
  spend(rs, grams) {
    if (!(grams > 0) || soot.held(rs) < grams) return false;
    mine(rs).soot -= grams;
    return true;
  },
});

/** Where the player came down from the sky (ui/soaring.mjs). `land(rs, null)` forgets it. */
const mirage = Object.freeze({
  at: (rs) => mirageOf(rs?.hoenn?.mirage),
  land: (rs, spot) => { mine(rs).mirage = mirageOf(spot); },
});

/** The Mirage spots: eight of each kind (`s1` to `s8`) share one stage, and only the one come down at is within reach. */
const MIRAGE_STAGE = 'hn_mi_';
function spotShut(rs, placeId, spot) {
  const here = String(placeId).startsWith(MIRAGE_STAGE) && /^s\d$/.test(spot || '') && mirage.at(rs);
  return Boolean(here) && here.kind === placeId.slice(MIRAGE_STAGE.length) && here.spot !== spot;
}

export default defineRegion({
  choices, onClear, rules, assets, leaguePrizes: Object.freeze([STRONG_PRIZE]), onLeagueWin, onBattleEnd, formsMet, seal, soot, mirage, spotShut,
});
