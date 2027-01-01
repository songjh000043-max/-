/**
 * Opponents met a few at a time, as the region's facilities file declares them: the players of a dome and the passengers of a cruise
 * (`facilities.rotations`), and the phone somebody lost, whose owner calls while the rivals of a meeting place are beaten one by one
 * (`facilities.lost`). The teams are lists of `db.rematches`; who was beaten stands in `rs.trainerWins`, the rest in the region's
 * corner of the save (`rotations`, `lost`). Nothing here waits for a day or an hour. Pure functions, no DOM.
 */
import { BATTLEGROUND_KIND, canFight } from './battleground.mjs';
import { withJosa } from './josa.mjs';
import { healParty } from './pokemon.mjs';
import { facilitiesOf, heldOf } from './town_services.mjs';
import { isBeaten, recordTrainerWin } from './trainers.mjs';

const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const strings = (v) => (Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === 'string' && x))] : []);
const count = (v) => Math.max(0, Math.floor(Number(v)) || 0);

/** `{ [id]: { ids, beaten } }`; always new, safe with missing or broken values. */
export const normalizeRotations = (raw) => Object.fromEntries(Object.entries(isObject(raw) ? raw : {}).filter(([, v]) => isObject(v) && strings(v.ids).length)
  .map(([id, v]) => [id, { ids: strings(v.ids), beaten: strings(v.beaten).filter((x) => strings(v.ids).includes(x)) }]));
export function normalizeLost(raw) {
  const src = isObject(raw) ? raw : {};
  return { got: src.got === true, calls: count(src.calls), battles: count(src.battles), done: src.done === true };
}

const corner = (db, rs) => {
  const key = db.region.id;
  if (!isObject(rs[key])) rs[key] = {};
  return rs[key];
};
const cleared = (rs, id) => !id || Boolean(rs?.completedStages?.includes(id));
const partsOf = (db, list) => [db?.rematches?.[list] || []].flat();
const TIRED_KO = '싸울 수 있는 포켓몬이 없어요. 포켓몬센터에서 쉬고 오세요';
/** `뇌문체육관 · 카밀레` → what is asked for; always a Gym. */
const lockKo = (db, id) => `${withJosa(db.story.stages.find((s) => s.id === id).nameKo.split(' · ')[0], '을', '를')} 이기면 열려요`;

/* ---------------- a list that changes ---------------- */

export const rotationOf = (db, id) => facilitiesOf(db)?.rotations?.[id] || null;
/** The one the player stands at, null anywhere else. */
export const rotationHere = (db, rs) => (rs?.currentFlyId ? null : Object.entries(facilitiesOf(db)?.rotations || {}).find(([, cfg]) => cfg.stage === rs?.stageId)?.[0] || null);

/** Why nobody is there yet ('' = they are). */
export function rotationLock(db, rs, id, devMode = false) {
  const [first] = partsOf(db, rotationOf(db, id)?.list);
  return devMode || !first || cleared(rs, first.after) ? '' : lockKo(db, first.after);
}

/** Everybody who may come now: more of them with every Gym the list knows, and a team with a time of its own (`after`) from then on. */
const poolOf = (db, rs, id, devMode = false) => partsOf(db, rotationOf(db, id).list).filter((part, i) => (devMode && i === 0) || cleared(rs, part.after)).flatMap((part) => part.teams).filter((team) => cleared(rs, team.after));
/** Somebody who comes back stronger is a second team of the same name and picture. */
const personOf = (team) => `${team.nameKo}|${team.sprite}`;

/** A number from 0 to 1 out of `seed`, always the same ones. */
function dice(seed) {
  let h = (Math.floor(Number(seed) || 0) ^ 2166136261) >>> 0;
  return () => {
    h = (h + 0x6d2b79f5) >>> 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The names of a new list: whoever was never beaten comes first, so that everybody is met in the end. Nobody stands on it twice while there are others. */
export function drawRotation(db, rs, id, seed, devMode = false) {
  const next = dice(seed);
  const pool = poolOf(db, rs, id, devMode);
  const last = corner(db, rs).rotations?.[id]?.ids || [];
  const shuffled = (teams) => {
    const left = [...teams];
    return Array.from({ length: left.length }, () => left.splice(Math.floor(next() * left.length), 1)[0]);
  };
  const fresh = pool.filter((t) => !isBeaten(rs, t));
  const met = pool.filter((t) => isBeaten(rs, t));
  const each = (teams) => {
    const people = new Set();
    const again = teams.filter((t) => people.size === people.add(personOf(t)).size);
    return [...teams.filter((t) => !again.includes(t)), ...again];
  };
  return [...each(shuffled(fresh)), ...each(shuffled(met.filter((t) => !last.includes(t.id)))), ...shuffled(met.filter((t) => last.includes(t.id)))]
    .slice(0, rotationOf(db, id).size).map((t) => t.id);
}

/** The list as it stands: `{ teams: [{ team, beaten }], won, all }`, null before the first one was drawn. */
export function rotationList(db, rs, id) {
  const kept = normalizeRotations(rs?.[db.region.id]?.rotations)[id];
  if (!kept) return null;
  const all = partsOf(db, rotationOf(db, id).list).flatMap((part) => part.teams);
  const teams = kept.ids.map((key) => all.find((t) => t.id === key)).filter(Boolean).map((team) => ({ team, beaten: kept.beaten.includes(team.id) }));
  if (!teams.length) return null;
  const won = teams.filter((t) => t.beaten).length;
  return { teams, won, all: won === teams.length };
}

/** Draws a list: the first one, or another one in place of it. `seed` is drawn by the caller, who may run this twice (`payThenDo`). */
export function newRotation(db, rs, id, seed, devMode = false) {
  const lock = rotationLock(db, rs, id, devMode);
  if (lock) return { ok: false, reason: lock };
  const ids = drawRotation(db, rs, id, seed, devMode);
  const own = corner(db, rs);
  own.rotations = { ...normalizeRotations(own.rotations), [id]: { ids, beaten: [] } };
  return { ok: true };
}

/** Why this one cannot be challenged now ('' = they can). */
export function rotationBlock(db, rs, id, trainerId) {
  const row = rotationList(db, rs, id)?.teams.find((t) => t.team.id === trainerId);
  if (!row) return '지금 명단에 없는 상대예요';
  if (row.beaten) return '이미 이긴 상대예요';
  return canFight(rs) ? '' : TIRED_KO;
}

/** `createBattle` options: the real party, with the usual EXP and prize. A loss never sends anybody back to a Pokémon Center. */
function bout(db, stageId, team, special) {
  const { bg, enemyGround, playerGround } = db.story.stages.find((s) => s.id === stageId);
  return { kind: 'trainer', bg, enemyGround, playerGround, stageId: null, rematch: true, enemyTrainer: team, special: { kind: BATTLEGROUND_KIND, softLoss: true, trainerId: team.id, ...special } };
}
export const rotationOptions = (db, rs, id, trainerId) => bout(db, rotationOf(db, id).stage, rotationList(db, rs, id).teams.find((t) => t.team.id === trainerId).team, { rotation: id });

/** Takes the outcome. `{ all }`: that was the last one of the list. A fainted team rests first. */
export function finishRotation(db, rs, battle, outcome) {
  if (!canFight(rs)) healParty(rs);
  const { rotation: id, trainerId } = battle.special;
  if (outcome !== 'win') return { all: false };
  recordTrainerWin(rs, { id: trainerId });
  const own = corner(db, rs);
  own.rotations = normalizeRotations(own.rotations);
  const kept = own.rotations[id];
  if (kept?.ids.includes(trainerId) && !kept.beaten.includes(trainerId)) kept.beaten.push(trainerId);
  return { all: Boolean(rotationList(db, rs, id)?.all) };
}

/* ---------------- the lost phone ---------------- */

const isFemale = (rs) => /^f/i.test(String(rs?.playerGender || ''));
export const lostOf = (db) => facilitiesOf(db)?.lost || null;
/** Whoever lost it, by who found it. */
export const ownerOf = (db, rs) => lostOf(db).owners[isFemale(rs) ? 'female' : 'male'];

/**
 * How far it has come: `{ phase, calls, team, left, won, total }`.
 * `shut` not there yet · `ring` it lies there and rings · `wait` the next call comes after `left` more battles · `fight` `team` waits at the
 * meeting place · `meet` all of them beaten, the owner comes · `done` handed over.
 */
export function lostState(db, rs, devMode = false) {
  const cfg = lostOf(db);
  const [{ after, teams }] = partsOf(db, cfg.list);
  const own = normalizeLost(rs?.[db.region.id]?.lost);
  const won = teams.filter((t) => isBeaten(rs, t)).length;
  const team = teams.find((t) => !isBeaten(rs, t)) || null;
  const phase = own.done ? 'done' : !own.got ? (devMode || cleared(rs, after) ? 'ring' : 'shut') : !team ? 'meet' : own.calls > won ? 'fight' : 'wait';
  return { phase, calls: own.calls, team, won, total: teams.length, left: Math.max(0, cfg.every - own.battles) };
}

/** One of the rivals of the meeting place. */
export const teamOfLost = (db, id) => partsOf(db, lostOf(db).list)[0].teams.find((t) => t.id === id) || null;

/** Picked up: it is in the bag from now on, and its owner calls at once. */
export function pickUpLost(db, rs, devMode = false) {
  if (lostState(db, rs, devMode).phase !== 'ring') return false;
  (rs.bag ??= {})[lostOf(db).item] = 1;
  corner(db, rs).lost = { ...normalizeLost(), got: true };
  return true;
}

/** The next call when its time has come. */
function ring(db, rs) {
  const { phase, left, calls } = lostState(db, rs);
  if (phase !== 'wait' || left > 0) return null;
  const own = corner(db, rs);
  own.lost = { ...normalizeLost(own.lost), calls: calls + 1, battles: 0 };
  return ownerOf(db, rs).calls[calls];
}

/** `n` more battles were fought. The lines of the call that comes with them, or null. */
export function lostBattles(db, rs, n) {
  if (!lostOf(db) || !['wait', 'fight'].includes(lostState(db, rs).phase)) return null;
  const own = corner(db, rs);
  own.lost = normalizeLost(own.lost);
  own.lost.battles = Math.min(lostOf(db).every, own.lost.battles + count(n));
  return ring(db, rs);
}

export const lostBlock = (db, rs, trainerId) => {
  const { phase, team } = lostState(db, rs);
  return phase !== 'fight' || team.id !== trainerId ? '아직 만날 수 없는 상대예요' : canFight(rs) ? '' : TIRED_KO;
};
export const lostOptions = (db, rs) => bout(db, lostOf(db).stage, lostState(db, rs).team, { lost: true });

/** Takes the outcome: `{ all, call }`, the lines of a call that was only waiting for this win. */
export function finishLost(db, rs, battle, outcome) {
  if (!canFight(rs)) healParty(rs);
  if (outcome !== 'win') return { all: false, call: null };
  recordTrainerWin(rs, { id: battle.special.trainerId });
  return { all: lostState(db, rs).phase === 'meet', call: ring(db, rs) };
}

/** Handed over: it leaves the bag for good. */
export function giveLostBack(db, rs) {
  if (lostState(db, rs).phase !== 'meet') return false;
  const { item } = lostOf(db);
  if (heldOf(rs, item)) delete rs.bag[item];
  corner(db, rs).lost = { ...normalizeLost(corner(db, rs).lost), done: true };
  return true;
}

/** Is the player in the town where it was lost? */
export const lostHere = (db, town) => Boolean(lostOf(db)) && town?.id === lostOf(db).town;
