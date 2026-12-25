/**
 * Trainers met by choice (`extraTrainers` of a stage or a town): everyone who stands in Platinum beside the story's own trainers.
 * They never hold a road, count for nothing in the story and are remembered by id. Also the teams of the Vs. Seeker and of the
 * second Pokémon League (`db.rematches`). Pure ES module, no DOM.
 *
 * An entry looks like one of `trainers`, plus what has to be true to find it there: `hm` (one or more), `hours: [from, to]`,
 * `days` (0 = Sunday), `after` (id beaten before), `seeker` (Vs. Seeker level), `seatOf` (a few of them each day). `withIds` are
 * the others of a pair, `bg` / `enemyGround` / `playerGround` its own scene.
 *
 * `trainersStay` on a stage: its own `trainers` are remembered by id as well. Whoever is still unbeaten when the stage already
 * counts as done (a save that came past before the place was there) waits like an `extraTrainers` entry.
 */
import { hourNow } from './clock.mjs';

/** Tables of the restaurant near Lake Valor: five pairs a day. */
const SEATS = Object.freeze({ restaurant: 5 });
/** Buildings nobody goes back into: who was left behind there is met in the town. */
const LEFT_IN_TOWN = Object.freeze({ eterna: ['ch04_galactic_eterna'], veilstone: ['ch12_galactic_cyrus'] });

const stageOf = (db, id) => db?.story?.stages?.find((s) => s.id === id) || null;
const done = (rs, id) => Boolean(rs?.completedStages?.includes(id));
const dayNumber = (now) => Math.floor((now - new Date(now).getTimezoneOffset() * 60000) / 86400000);

/* ---------------- who has been beaten ---------------- */

/** `trainerWins`: id → strongest team beaten (0 = the first one, 1–5 = the Vs. Seeker's). */
export function normalizeTrainerWins(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [id, tier] of Object.entries(raw)) if (id && Number.isInteger(tier) && tier >= 0 && tier <= 5) out[id] = tier;
  return out;
}

/** `leagueRun`: the League taken on again, `{ step }` = rooms behind the player. Null = not going on. */
export function normalizeLeagueRun(raw) {
  const step = raw?.step;
  return Number.isInteger(step) && step >= 0 && step < LEAGUE_ROOMS.length ? { step } : null;
}

export const isBeaten = (rs, trainer) => rs?.trainerWins?.[trainer?.id] != null;

export function recordTrainerWin(rs, trainer, tier = 0) {
  if (!rs.trainerWins || typeof rs.trainerWins !== 'object') rs.trainerWins = {};
  for (const id of [trainer?.id, ...(trainer?.withIds || [])]) if (id) rs.trainerWins[id] = Math.max(rs.trainerWins[id] ?? 0, tier);
  if (rs.seeker) rs.seeker.ready = rs.seeker.ready.filter((id) => id !== trainer?.id);
}

/* ---------------- who is here ---------------- */

/** Is this trainer to be found right now? */
export function isAround(rs, trainer, now = Date.now()) {
  const dev = rs?.devMode === true;
  const { hours, days, after, seeker } = trainer;
  if (!dev && [trainer.hm || []].flat().some((hm) => !rs?.hms?.includes(hm))) return false;
  if (hours) {
    const [from, to] = hours;
    const h = hourNow();
    if (from < to ? h < from || h >= to : h < from && h >= to) return false;
  }
  if (days && !days.includes(new Date(now).getDay())) return false;
  if (after && !isBeaten(rs, { id: after })) return false;
  return !(seeker > seekerLevel(rs));
}

/** The entries of a place that has only so many seats: others sit there every day. */
function seated(list, now) {
  const out = new Set(list);
  for (const [room, seats] of Object.entries(SEATS)) {
    const guests = list.filter((t) => t.seatOf === room);
    const first = (dayNumber(now) * seats) % (guests.length || 1);
    guests.forEach((t, i) => { if ((i - first + guests.length) % guests.length >= seats) out.delete(t); });
  }
  return out;
}

/** Everyone at a place who is met by choice. */
const byChoice = (rs, place) => [...(place?.extraTrainers || []), ...(place?.trainersStay && done(rs, place.id) ? place.trainers : [])];

/** The places whose trainers are met on this screen: the town (with buildings closed since), else the stage itself. */
const placesOf = (db, rs, { stage, town }) => (town
  ? [town, ...(LEFT_IN_TOWN[town.id] || []).filter((id) => done(rs, id)).map((id) => stageOf(db, id))]
  : [stage]).filter((p) => byChoice(rs, p).length);

/** Chosen battles still open here, in the order of the road: `[{ trainer, place }]`. `where`: `{ stage, town }`. */
export function waitingTrainers(db, rs, where, now = Date.now()) {
  return placesOf(db, rs, where).flatMap((place) => {
    const all = byChoice(rs, place);
    const here = seated(all, now);
    return all.filter((t) => here.has(t) && !isBeaten(rs, t) && isAround(rs, t, now)).map((trainer) => ({ trainer, place }));
  });
}

/** Those already beaten here. They stay for another battle at any hour (`days`: only where they are today). */
export function beatenTrainers(db, rs, where, now = Date.now()) {
  return placesOf(db, rs, where).flatMap((place) => (place.extraTrainers || [])
    .filter((t) => isBeaten(rs, t) && (!t.days || t.days.includes(new Date(now).getDay()))).map((trainer) => ({ trainer, place })));
}

/* ---------------- Vs. Seeker ---------------- */

/** What raises the Vs. Seeker: getting it, Celestic Town, Spear Pillar, the Hall of Fame, Charon behind bars. */
const SEEKER_STEPS = Object.freeze([
  { whenKo: '배틀서처를 받으면', ok: (rs) => rs?.bag?.['vs-seeker'] > 0 },
  { whenKo: '봉신마을에 가면', ok: (rs) => done(rs, 'ch08_celestic_town') || rs?.stageId === 'ch08_celestic_town' },
  { whenKo: '창기둥을 지나면', ok: (rs) => done(rs, 'ch13_spear_pillar') },
  { whenKo: '챔피언을 이기면', ok: (rs) => rs?.championCleared === true },
  { whenKo: '하드마운틴을 지키면', ok: (rs) => done(rs, 'pg_stark_mountain') },
]);

/** 0 = no Vs. Seeker yet, 1–5 = how strong the teams of a rematch can get. */
export function seekerLevel(rs) {
  const miss = SEEKER_STEPS.findIndex((s) => !s.ok(rs));
  return miss < 0 ? SEEKER_STEPS.length : miss;
}

/** The battery is full again after this long (100 steps in Platinum). */
export const SEEKER_CHARGE_MS = 8000;
/** How often a beaten trainer feels like another battle. */
const SEEKER_CHANCE = 0.5;

/** `seeker`: who answered the last signal with `!!`, `{ place, ready: [id] }`. Null = nobody asked. */
export function normalizeSeeker(raw) {
  if (typeof raw?.place !== 'string' || !Array.isArray(raw.ready)) return null;
  return { place: raw.place, ready: raw.ready.filter((id) => typeof id === 'string' && id) };
}

export const hasSeeker = (rs) => Number(rs?.bag?.['vs-seeker']) > 0;
const seekerPlace = (rs) => String(rs?.currentFlyId || rs?.stageId || '');

/** Sends the signal out: each of the `beaten` wants another battle, or not. The answers before it are forgotten. */
export function useSeeker(rs, beaten, rng = Math.random) {
  rs.seeker = { place: seekerPlace(rs), ready: beaten.filter(() => rng() < SEEKER_CHANCE).map((t) => t.id) };
  return rs.seeker.ready;
}

/** Ids of those here who wait for another battle. Whoever is left behind calms down (`dropSeekerElsewhere`). */
export const seekerReady = (rs) => (rs?.seeker?.place === seekerPlace(rs) ? rs.seeker.ready : []);

export function dropSeekerElsewhere(rs) {
  if (rs.seeker && rs.seeker.place !== seekerPlace(rs)) rs.seeker = null;
}

/** What the bag says about the Vs. Seeker. */
export function seekerTextKo(rs) {
  const level = seekerLevel(rs);
  const next = SEEKER_STEPS[level];
  return `이긴 트레이너 중에 다시 겨루고 싶어 하는 사람을 찾아요. 지금 ${level}단계${next ? ` · ${next.whenKo} ${level + 1}단계` : ''}`;
}

/**
 * The team a beaten trainer brings now, as the Vs. Seeker picks it: the first one not beaten yet, or the one before it while its
 * level is closed. `{ trainer, tier }`; the first team without a Vs. Seeker or a team of its own.
 */
export function rematchTeam(db, rs, trainer) {
  const teams = db?.rematches?.trainers?.[trainer?.id];
  const level = seekerLevel(rs);
  if (!teams || !level) return { trainer, tier: 0 };
  const won = rs?.trainerWins?.[trainer.id] ?? 0;
  let tier = teams.findIndex((team, i) => team && i + 1 > won) + 1 || teams.length;
  if (tier > level) do tier -= 1; while (tier > 0 && !teams[tier - 1]);
  const team = teams[tier - 1];
  return team ? { trainer: { ...trainer, party: team.party, healItems: team.healItems }, tier } : { trainer, tier: 0 };
}

/* ---------------- battles ---------------- */

/** `createBattle` options of a chosen battle or a rematch at `place`. The story stands still (`rematch`). */
export function meetOptions(db, rs, trainer, place, { again = false } = {}) {
  const { trainer: foe, tier } = again ? rematchTeam(db, rs, trainer) : { trainer, tier: 0 };
  const scene = trainer.bg ? trainer : place.bg ? place : stageOf(db, rs.stageId);
  return {
    kind: trainer.isSpecialTrainer ? 'boss' : 'trainer',
    enemyTrainer: foe,
    rematch: true,
    meet: { id: trainer.id, tier, ...(again ? {} : { first: true }) },
    bg: scene?.bg,
    enemyGround: scene?.enemyGround,
    playerGround: scene?.playerGround,
    stageId: rs.stageId,
  };
}

/* ---------------- the Pokémon League once more ---------------- */

export const LEAGUE_ROOMS = Object.freeze(['ch17_e4_aaron', 'ch17_e4_bertha', 'ch17_e4_flint', 'ch17_e4_lucian', 'ch17_champion_cynthia']);

/** The League opens again for a Champion with nothing left to settle in it. */
export const canStartLeague = (rs) => rs?.championCleared === true && LEAGUE_ROOMS.every((id) => done(rs, id));
/** Stronger teams from the day Charon was arrested on Stark Mountain. */
export const isLeagueStronger = (rs) => done(rs, 'pg_stark_mountain');

/** The room the player stands in: `{ stage, trainer, step, last }`. */
export function leagueRoom(db, rs) {
  const step = rs?.leagueRun?.step;
  const stage = stageOf(db, LEAGUE_ROOMS[step]);
  if (!stage?.boss) return null;
  const team = isLeagueStronger(rs) ? db.rematches?.league?.[stage.boss.id] : null;
  return { stage, step, last: step === LEAGUE_ROOMS.length - 1, trainer: { ...stage.boss, ...(team || {}), intro: stage.boss.rematchLineKo || stage.boss.intro } };
}

export function leagueOptions({ stage, trainer, step }) {
  return {
    kind: 'boss', enemyTrainer: trainer, rematch: true, meet: { league: step },
    bg: stage.bg, enemyGround: stage.enemyGround, playerGround: stage.playerGround, stageId: stage.id,
  };
}
