/**
 * What only this region needs from the engine: its own corner of the save (`rs.johto`), the choice of the feather, the phone
 * numbers of the Gym Leaders, the roads the two beasts run on and the rules its data asks for by name. region.mjs hands these
 * out by the id of the region; nothing here runs for another one. Imports nothing but the contract
 * (region_contract.mjs), no DOM.
 */
import { defineRegion } from './region_contract.mjs';

const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const strings = (v) => (Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === 'string' && x))] : []);

/** The two Pokémon of the covers: `cover` = the one whose feather was chosen, met first. */
export const COVERS = Object.freeze(['250', '249']);

/** Always a new, detached object; safe with missing or broken values. */
export function normalizeJohto(raw) {
  const src = isObject(raw) ? raw : {};
  return {
    cover: COVERS.includes(String(src.cover)) ? String(src.cover) : null,
    gear: { map: src.gear?.map === true, radio: src.gear?.radio === true },
    suicuneSeen: strings(src.suicuneSeen),
    ...(src.elderMiss === true ? { elderMiss: true } : {}), // a wrong answer in the Dragon's Den
  };
}

const stateOf = (rs) => {
  rs.johto = normalizeJohto(rs.johto);
  return rs.johto;
};

/** What a story choice may write (`choices[].set.path`), once and for all. */
const choices = Object.freeze({
  'johto.cover': (rs, value) => {
    const state = stateOf(rs);
    if (state.cover || !COVERS.includes(String(value))) return false;
    state.cover = String(value);
    return true;
  },
  'johto.elderMiss': (rs) => {
    const state = stateOf(rs);
    if (state.elderMiss) return false;
    state.elderMiss = true;
    return true;
  },
});

/** `stage.onClear: 'name:argument'`. */
const onClear = Object.freeze({
  /** A Gym Leader hands over the phone number (the id of the badge). */
  phoneNumber: (db, rs, badgeId) => {
    if (!db?.rules?.badges?.some((b) => b.id === badgeId)) return;
    rs.rematch = { stamps: {}, wins: {}, ...(isObject(rs.rematch) ? rs.rematch : {}) };
    rs.rematch.phones = strings([...strings(rs.rematch.phones), badgeId]);
  },
  /** A move for the field is taught for good (`fieldMove:headbutt`). It is no hidden move, so `rs.hms` never lists it. */
  fieldMove: (db, rs, moveId) => {
    if (db?.moves?.[moveId]) rs.fieldMoves = strings([...strings(rs.fieldMoves), moveId]);
  },
  /** Suicune was seen here, in the order of the sightings. */
  suicuneSeen: (db, rs, _, stage) => {
    const state = stateOf(rs);
    state.suicuneSeen = strings([...state.suicuneSeen, stage.id]);
  },
});

/** All eight Gym Leaders beaten once more (`rs.rematch.wins`, by the id of the leader). */
export function johtoLeadersCleared(db, rs) {
  const leaders = (db?.rules?.badges || []).map((b) => b.leaderId);
  return leaders.length > 0 && leaders.every((id) => Number(rs?.rematch?.wins?.[id]) > 0);
}

/** Lance beaten with his stronger team, so the four before him in the same challenge too (`onLeagueWin`). */
export const johtoLeagueCleared = (_, rs) => Number(rs?.rematch?.wins?.champion_lance) > 0;

/**
 * Every event of the Pokéathlon above its basic record (`rs.pokeathlon.records[event]`, best first or not).
 * False as long as the region has no events (`db.pokeathlon.events = [{ id, base, trophy }]`): a lower number is the better one where `trophy < base`.
 */
export function athlonRecords(db, rs) {
  const events = db?.pokeathlon?.events;
  if (!Array.isArray(events) || !events.length) return false;
  return events.every(({ id, base, trophy }) => {
    const own = [rs?.pokeathlon?.records?.[id]].flat().filter(Number.isFinite);
    return own.some((n) => (trophy < base ? n < base : n > base));
  });
}

/** Conditions the data names (`config.leagueStrongerAfter`, `config.cardStars[].rule`, `stage.clearRule`). */
const rules = Object.freeze({ johtoLeadersCleared, johtoLeagueCleared, rematchAll: johtoLeadersCleared, athlonRecords });

/** Pictures for `assetOf` that `config.assets` does not list. */
const assets = Object.freeze({
  headMale: 'ui/johto/head_male.png',
  headFemale: 'ui/johto/head_female.png',
  rideMale: 'ui/johto/ride_male.png',
  rideFemale: 'ui/johto/ride_female.png',
  frontMale: 'trainers/johto/player_male_front.png',
  frontFemale: 'trainers/johto/player_female_front.png',
  backMale: 'trainers/johto/player_male_back.png',
  backFemale: 'trainers/johto/player_female_back.png',
  cardMale: 'trainers/johto/player_male_front.png',
  cardFemale: 'trainers/johto/player_female_front.png',
  partnerMale: 'trainers/johto/player_female_front.png',
  partnerFemale: 'trainers/johto/player_male_front.png',
  roam243: 'ui/johto/roam_raikou.png',
  roam244: 'ui/johto/roam_entei.png',
});

/**
 * Roaming Pokémon that are somewhere (engine/roam.mjs): the roads and their neighbours, by number. `sameMapRate` = met this often on
 * the same road, `jumpRate` = off to any road, `fleeRate` = away at the end of a turn. `config.roam` may change any of it.
 */
const roam = Object.freeze({
  sameMapRate: 0.5,
  jumpRate: 0.0625,
  fleeRate: 0.35,
  fleeKo: '도망쳐 버렸다!',
  roamMaps: Object.freeze({
    29: [30, 46], 30: [29, 31], 31: [30, 32, 36], 32: [31, 33, 36], 33: [32, 34], 34: [33, 35], 35: [34, 36], 36: [31, 32, 37],
    37: [36, 38, 42], 38: [37, 39, 42], 39: [38], 42: [37, 38, 43, 44], 43: [42, 44], 44: [42, 43, 46], 45: [44, 46], 46: [29, 45],
  }),
});

/** The save's part of what is fought again: `phones`, and by id of the trainer `wins` and the day of the last one (`stamps`). */
export function normalizeRematch(raw) {
  const src = isObject(raw) ? raw : {};
  const only = (o, ok) => Object.fromEntries(Object.entries(isObject(o) ? o : {}).filter(([, v]) => ok(v)));
  return {
    stamps: only(src.stamps, (v) => typeof v === 'string' && v),
    wins: only(src.wins, (v) => Number.isInteger(v) && v > 0),
    ...(src.phones === undefined ? {} : { phones: strings(src.phones) }),
  };
}

/** The League taken on again is won. Only the stronger teams are written down: they are what the way to Mt. Silver asks for. */
function onLeagueWin(rs, { champion, stronger }) {
  if (!stronger) return;
  const old = normalizeRematch(rs.rematch);
  rs.rematch = { ...old, wins: { ...old.wins, [champion]: (old.wins[champion] || 0) + 1 } };
}

/** How often Red was beaten: once in the story, then whenever he was met again. */
const redWins = (rs) => (rs?.completedStages?.includes('jpg_red') ? 1 : 0) + (Number(rs?.rematch?.wins?.trainer_red) || 0);

export default defineRegion({ choices, onClear, rules, assets, roam, redWins, onLeagueWin });
