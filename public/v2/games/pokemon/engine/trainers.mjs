/**
 * Trainers beside the story's own (`extraTrainers` of a stage or a town), remembered by id. Whoever stands there at any time has to be
 * beaten like the story's own (`mustExtras`, the one place that decides it); those who are only found under a condition are met by
 * choice and hold nothing. Also the teams of the Vs. Seeker and of the second Pokémon League (`db.rematches`). Pure ES module, no DOM.
 *
 * An entry looks like one of `trainers`, plus what has to be true to find it there: `hm` (one or more), `hours: [from, to]`,
 * `days` (0 = Sunday), `after` (id beaten before), `seeker` (Vs. Seeker level), `seatOf` (a few of them each day). `withIds` are
 * the others of a pair, `bg` / `enemyGround` / `playerGround` its own scene.
 *
 * `trainersStay` on a stage: its own `trainers` are remembered by id as well. Whoever is still unbeaten when the stage already
 * counts as done (a save that came past before the place was there) waits like an `extraTrainers` entry.
 */
import { hourNow } from './clock.mjs';
import { configOf, hasHM, regionOf, regionRule } from './region.mjs';

/** Tables of the restaurant near Lake Valor: five pairs a day. */
const SEATS = Object.freeze({ restaurant: 5 });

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
export function normalizeLeagueRun(raw, region = regionOf(null)) {
  const step = raw?.step;
  return Number.isInteger(step) && step >= 0 && step < (region?.leagueStageIds?.length || 0) ? { step } : null;
}

export const isBeaten = (rs, trainer) => rs?.trainerWins?.[trainer?.id] != null;

export function recordTrainerWin(rs, trainer, tier = 0) {
  if (!rs.trainerWins || typeof rs.trainerWins !== 'object') rs.trainerWins = {};
  for (const id of [trainer?.id, ...(trainer?.withIds || [])]) if (id) rs.trainerWins[id] = Math.max(rs.trainerWins[id] ?? 0, tier);
  if (rs.seeker) rs.seeker.ready = rs.seeker.ready.filter((id) => id !== trainer?.id);
}

/** The story's own trainers are counted one by one: whoever was beaten already does not step up again. */
export function passBeaten(stage, rs) {
  const prog = rs.stageProgress;
  while (isBeaten(rs, stage.trainers[prog.trainerIdx || 0])) prog.trainerIdx = (prog.trainerIdx || 0) + 1;
}

/* ---------------- who has to be beaten ---------------- */

/** What has to be true to find somebody: whoever is not always there never stands in the way. */
const CONDITIONS = ['hm', 'hours', 'days', 'seatOf', 'seeker'];

/** The `extraTrainers` of a place who have to be beaten. `after` somebody who has to be beaten: they do, too. */
export function mustExtras(place) {
  const free = (place?.extraTrainers || []).filter((t) => CONDITIONS.every((key) => t[key] == null));
  const known = new Set((place?.trainers || []).map((t) => t.id));
  const must = new Set();
  for (let before = -1; before !== must.size;) {
    before = must.size;
    for (const t of free) {
      if (t.after && !known.has(t.after)) continue;
      must.add(t);
      known.add(t.id);
    }
  }
  return free.filter((t) => must.has(t));
}

const progressOf = (rs, stage) => (rs?.stageId === stage.id ? rs.stageProgress : rs?.stageProgressMemo?.[stage.id]) || {};

/** What comes after the trainers has begun (a save from before they all had to be beaten): nobody steps up any more. In a town they come last. */
const isBehindTrainers = (stage, prog) => stage.type !== 'town' && Boolean(prog.bossDone || prog.wildBossDone || prog.puzzleReachedBoss || prog.afterDialogueIdx > 0
  || (prog.rivalDone && stage.starterRival && !stage.rivalFirst && stage.type !== 'starter'));

/** The town of `stage`, while its first story is not over: until then it asks for the trainers in its streets. */
const townOf = (db, rs, stage) => {
  const town = db?.world?.towns?.find((t) => t.stageIds?.includes(stage.id));
  return town && !town.stageIds.some((id) => done(rs, id)) ? town : null;
};

/**
 * Everyone who has to be beaten on `stage` before it is over: `{ total, beaten, left, rest }`, the story's own first. `rest` are those
 * still to be beaten, `[{ trainer, place, extra }]` in their order. A finished stage asks for nobody. Every count on screen is this one.
 */
export function mustCount(db, rs, stage) {
  const own = stage?.trainers || [];
  const places = stage ? [stage, townOf(db, rs, stage)].filter(Boolean) : [];
  const extras = places.flatMap((place) => mustExtras(place).map((trainer) => ({ trainer, place, extra: true })));
  const total = own.length + extras.length;
  if (!stage || done(rs, stage.id)) return { total, beaten: total, left: 0, rest: [] };
  const prog = progressOf(rs, stage);
  const rest = [
    // In a Gym they are met in the order of its floor.
    ...own.slice(prog.trainerIdx || 0).filter((trainer) => stage.type !== 'gym' || !isBeaten(rs, trainer)).map((trainer) => ({ trainer, place: stage, extra: false })),
    ...(isBehindTrainers(stage, prog) ? [] : extras.filter(({ trainer }) => !isBeaten(rs, trainer))),
  ];
  return { total, beaten: total - rest.length, left: rest.length, rest };
}

/** How many of a place are still to be beaten, over or not: an older save may have left some behind. What waits for all of them asks this (`allTrainers`). */
export function trainersLeft(db, rs, stageId) {
  const stage = stageOf(db, stageId);
  if (!stage || rs?.devMode === true) return 0;
  const own = stage.trainers || [];
  const ownLeft = !done(rs, stageId) ? own.length - Math.min(own.length, progressOf(rs, stage).trainerIdx || 0) : stage.trainersStay ? own.filter((t) => !isBeaten(rs, t)).length : 0;
  return ownLeft + mustExtras(stage).filter((t) => !isBeaten(rs, t)).length;
}

/* ---------------- who is here ---------------- */

/** Is this trainer to be found right now? */
export function isAround(rs, trainer, now = Date.now(), db = null) {
  const dev = rs?.devMode === true;
  const { hours, days, after, seeker } = trainer;
  if (!dev && [trainer.hm || []].flat().some((hm) => !hasHM(rs, hm, db))) return false;
  if (hours) {
    const [from, to] = hours;
    const h = hourNow();
    if (from < to ? h < from || h >= to : h < from && h >= to) return false;
  }
  if (days && !days.includes(new Date(now).getDay())) return false;
  if (after && !isBeaten(rs, { id: after })) return false;
  return !(seeker > seekerLevel(rs, db));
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

/** Stories told in the streets of the town that are not over yet. */
const openTownStages = (db, rs, town) => (town.stageIds || []).map((id) => stageOf(db, id)).filter((s) => s?.type === 'town' && !done(rs, s.id));

/**
 * The places whose trainers are met on this screen: the town and its own story while that is not over, else the stage itself.
 * A building nobody goes back into is part of its town (`config.leftInTown[town]`): who was left behind there is met in the streets.
 */
const placesOf = (db, rs, { stage, town }) => (town
  ? [town, ...openTownStages(db, rs, town),
    ...(configOf(db).leftInTown?.[town.id] || []).filter((id) => done(rs, id)).map((id) => stageOf(db, id))]
  : [stage]).filter((p) => byChoice(rs, p).length);

/**
 * Battles still open here, in the order of the road: `[{ trainer, place, must }]`. `where`: `{ stage, town }`. `must`: the place does not
 * let the player go on without it; in a town they come first.
 */
export function waitingTrainers(db, rs, where, now = Date.now()) {
  const must = new Set(mustCount(db, rs, where.town ? stageOf(db, where.town.stageIds?.find((id) => !done(rs, id))) : where.stage).rest.map((x) => x.trainer));
  const rest = placesOf(db, rs, where).flatMap((place) => {
    const all = byChoice(rs, place);
    const here = seated(all, now);
    return all.filter((t) => here.has(t) && !isBeaten(rs, t) && isAround(rs, t, now, db)).map((trainer) => ({ trainer, place, must: must.has(trainer) }));
  });
  return where.town ? [...rest.filter((x) => x.must), ...rest.filter((x) => !x.must)] : rest;
}

/** Those already beaten here. They stay for another battle at any hour (`days`: only where they are today). */
export function beatenTrainers(db, rs, where, now = Date.now()) {
  return placesOf(db, rs, where).flatMap((place) => (place.extraTrainers || [])
    .filter((t) => isBeaten(rs, t) && (!t.days || t.days.includes(new Date(now).getDay()))).map((trainer) => ({ trainer, place })));
}

/* ---------------- Vs. Seeker ---------------- */

/**
 * What raises the Vs. Seeker, in this order: `config.seekerSteps` = `[{ whenKo, … }]` with one of `item` (in the bag),
 * `cleared` (stage), `reached` (stage, also while standing on it) and `champion`.
 */
const stepDone = (rs, { item, cleared, reached, champion }) => (item ? rs?.bag?.[item] > 0
  : cleared ? done(rs, cleared)
    : reached ? done(rs, reached) || rs?.stageId === reached : Boolean(champion) && rs?.championCleared === true);
const seekerSteps = (db) => configOf(db).seekerSteps || [];

/** 0 = no Vs. Seeker yet, 1–5 = how strong the teams of a rematch can get. */
export function seekerLevel(rs, db = null) {
  const steps = seekerSteps(db);
  const miss = steps.findIndex((s) => !stepDone(rs, s));
  return miss < 0 ? steps.length : miss;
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
export function seekerTextKo(rs, db = null) {
  const level = seekerLevel(rs, db);
  const next = seekerSteps(db)[level];
  return `이긴 트레이너 중에 다시 겨루고 싶어 하는 사람을 찾아요. 지금 ${level}단계${next ? ` · ${next.whenKo} ${level + 1}단계` : ''}`;
}

/**
 * The team a beaten trainer brings now, as the Vs. Seeker picks it: the first one not beaten yet, or the one before it while its
 * level is closed. `{ trainer, tier }`; the first team without a Vs. Seeker or a team of its own.
 */
export function rematchTeam(db, rs, trainer) {
  const teams = db?.rematches?.trainers?.[trainer?.id];
  const level = seekerLevel(rs, db);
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

/* ---------------- a boss who can be challenged once more (`boss.again`): `'daily'` = once a day, `'always'` = as often as one likes ---------------- */

const dayStamp = (now) => {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Whoever stays in a town (`boss.again: 'always'`) is met anywhere in it, also by those who flew there. */
function bossInTown(db, rs) {
  const here = db?.world?.towns?.find((t) => (rs?.currentFlyId ? t.mapId === rs.currentFlyId : t.stageIds?.includes(rs?.stageId)));
  return (here?.stageIds || []).map((id) => stageOf(db, id)).find((s) => s?.boss?.again === 'always' && done(rs, s.id)) || null;
}

/**
 * The boss waiting here once more: `{ stage, trainer, ready, always }`, `ready: false` = beaten today already. Null = nobody.
 * A stronger team for it stands in `db.rematches.again[id of the boss]`.
 */
export function dailyBoss(db, rs, now = Date.now()) {
  const stays = bossInTown(db, rs);
  if (stays) return { stage: stays, trainer: { ...stays.boss, ...(db.rematches?.again?.[stays.boss.id] || {}) }, ready: true, always: true };
  const stage = rs?.currentFlyId ? null : stageOf(db, rs?.stageId);
  if (stage?.boss?.again !== 'daily' || !done(rs, stage.id)) return null;
  return { stage, trainer: stage.boss, ready: rs.devMode === true || rs.rematch?.stamps?.[stage.boss.id] !== dayStamp(now) };
}

export const dailyBossOptions = ({ stage, trainer }, now = Date.now()) => ({
  kind: 'boss', enemyTrainer: { ...trainer, intro: trainer.rematchLineKo || trainer.intro }, rematch: true, meet: { daily: trainer.id, at: now },
  bg: stage.bg, enemyGround: stage.enemyGround, playerGround: stage.playerGround, stageId: stage.id,
});

export function recordDailyWin(rs, id, now = Date.now()) {
  const old = rs.rematch || {};
  rs.rematch = { ...old, stamps: { ...old.stamps, [id]: dayStamp(now) }, wins: { ...old.wins, [id]: (Number(old.wins?.[id]) || 0) + 1 } };
}

/* ---------------- the Pokémon League once more ---------------- */

/** Rooms of the League in their order, the Champion last. */
export const leagueRooms = (db = null) => regionOf(db).leagueStageIds || [];
/** The first region's, for readers that do not hand over `db` yet (`leagueRooms`). */
export const LEAGUE_ROOMS = Object.freeze([...leagueRooms()]);

/** The League opens again for a Champion with nothing left to settle in it. */
export const canStartLeague = (rs, db = null) => rs?.championCleared === true && leagueRooms(db).every((id) => done(rs, id));
/** Stronger teams once `config.leagueStrongerAfter` is over: a stage, or a rule of the region (`regionRule`). */
export function isLeagueStronger(rs, db = null) {
  const { leagueStrongerAfter: after } = configOf(db);
  return done(rs, after) || regionRule(db, rs, after);
}

/** `boss` with the team that answers the player's starter (`partyByStarter`), where there is one. */
export function bossFor(boss, rs) {
  if (!boss?.partyByStarter) return boss;
  const { partyByStarter: teams, ...own } = boss;
  return { ...own, party: teams[rs?.starterSlug] || Object.values(teams)[0] };
}

/** The room the player stands in: `{ stage, trainer, step, last }`. */
export function leagueRoom(db, rs) {
  const step = rs?.leagueRun?.step;
  const rooms = leagueRooms(db);
  const stage = stageOf(db, rooms[step]);
  if (!stage?.boss) return null;
  const team = isLeagueStronger(rs, db) ? db.rematches?.league?.[stage.boss.id] : null;
  return { stage, step, last: step === rooms.length - 1, trainer: bossFor({ ...stage.boss, ...(team || {}), intro: stage.boss.rematchLineKo || stage.boss.intro }, rs) };
}

export function leagueOptions({ stage, trainer, step }) {
  return {
    kind: 'boss', enemyTrainer: trainer, rematch: true, meet: { league: step },
    bg: stage.bg, enemyGround: stage.enemyGround, playerGround: stage.playerGround, stageId: stage.id,
  };
}
