/**
 * Trainer Tower: eight floors against the trainers of `db.facilities.trainerTower`, one after another. Two courses: `single` (one trainer
 * with two Pokémon on each floor) and `knockout` (three with one each). What counts is the number of turns, never the time.
 * The team fights as copies (`run.team`), healed once at the counter and not again: the party itself is not touched, so it is as it was
 * after the last floor, after giving up and after a reload. The bag is the real one. No EXP, no prize money.
 * Pure functions, no DOM; everything lives in `rs.trainerTower`.
 */
import { battleItemKind, createBattle } from './battle.mjs';
import { createMon, healParty } from './pokemon.mjs';
import { useFieldItem } from './story.mjs';
import { giveItem } from './town_services.mjs';

export const TOWER_KIND = 'trainerTower';
export const FLOORS = 8;
export const COURSES = Object.freeze({
  single: Object.freeze({ id: 'single', nameKo: '싱글', ruleKo: '층마다 한 명, 포켓몬 두 마리씩', bouts: 1 }),
  knockout: Object.freeze({ id: 'knockout', nameKo: '넉아웃', ruleKo: '층마다 세 명, 한 마리씩 잇달아', bouts: 3 }),
});
export const COURSE_IDS = Object.freeze(Object.keys(COURSES));

const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const int = (v, max = 999999) => Math.min(max, Math.max(0, Math.floor(Number(v) || 0)));
const perCourse = (raw) => Object.fromEntries(COURSE_IDS.map((id) => [id, int(raw?.[id])]));
const alive = (mon) => Boolean(mon) && !mon.isEgg && mon.hp > 0;
const fail = (reason) => ({ ok: false, reason });

/* ---------------- save ---------------- */

function cleanRun(raw) {
  if (!isObj(raw) || !Object.hasOwn(COURSES, raw.course)) return null;
  const { floor, bout, level, team } = raw;
  const within = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
  if (!within(floor, 1, FLOORS) || !within(bout, 0, COURSES[raw.course].bouts - 1) || !within(level, 1, 100)) return null;
  if (!Array.isArray(team) || !team.length || team.some((m) => !isObj(m) || !m.uid || !m.key || !Array.isArray(m.moves))) return null;
  return { course: raw.course, level, floor, bout, turns: int(raw.turns), phase: raw.phase === 'battle' ? 'battle' : 'floor', team: structuredClone(team) };
}

/** Always a new, detached object; safe with missing or broken values. `prizes`: won while the bag was full, still to be handed over. */
export function normalizeTrainerTower(raw) {
  const src = isObj(raw) ? raw : {};
  return {
    run: cleanRun(src.run),
    clears: perCourse(src.clears),
    best: perCourse(src.best), // fewest turns, 0 = none yet
    prizes: Array.isArray(src.prizes) ? src.prizes.filter((slug) => typeof slug === 'string' && slug) : [],
  };
}

/** The tower's corner of the save, made when it is first needed. */
export function towerOf(rs) {
  const t = rs.trainerTower;
  if (!isObj(t) || !isObj(t.clears) || !isObj(t.best) || !Array.isArray(t.prizes) || t.run === undefined) rs.trainerTower = normalizeTrainerTower(t);
  return rs.trainerTower;
}

/* ---------------- the way up ---------------- */

/** Why nobody can go up now ('' = they can). */
export function towerBlock(rs) {
  if (towerOf(rs).run) return '이미 도전하고 있어요.';
  return (rs.party || []).some((m) => m && !m.isEgg) ? '' : '싸울 수 있는 포켓몬이 없어요.';
}

/** Signs in: healed copies of the party, and the level all opponents have until the end. */
export function startTower(rs, course) {
  if (!Object.hasOwn(COURSES, course)) return fail('없는 코스예요.');
  const why = towerBlock(rs);
  if (why) return fail(why);
  // Names of their own, so that nothing done to the party meanwhile reaches the copies, or the other way round.
  const team = rs.party.filter((m) => m && !m.isEgg).map((m, i) => ({ ...structuredClone(m), uid: `tower-${i}` }));
  healParty({ party: team });
  towerOf(rs).run = { course, level: Math.max(...team.map((m) => m.level)), floor: 1, bout: 0, turns: 0, phase: 'floor', team };
  return { ok: true };
}

/** Back to the counter. Nothing is recorded. */
export function leaveTower(rs) {
  towerOf(rs).run = null;
}

/** The trainers of the floor the run is on, in their order. */
export const floorTrainers = (data, run) => (data?.[run?.course] || []).filter((t) => t.floor === run.floor);
/** Whoever comes next; null = no run. */
export const nextFoe = (data, run) => (run && floorTrainers(data, run)[run.bout]) || null;
export const canGoOn = (run) => Boolean(run?.team.some(alive));

/** One Pokémon of the table at `level`. Everything about it is written down, so it is the same after a reload. */
export const towerMon = (db, set, level) => createMon(db, set.monKey, level, {
  ivs: Object.fromEntries(['hp', 'atk', 'def', 'spa', 'spd', 'spe'].map((s) => [s, set.iv])), evs: set.evs, nature: set.nature,
  ability: set.ability, gender: set.gender, heldItem: set.heldItem, moves: set.moves, shiny: false,
});

/**
 * The region-like object its battles run on: the copies with the real bag. The engine's `activeBattle` back-reference is swallowed
 * (main.mjs keeps the battle in the save itself), and so are the Pokédex and the counters.
 */
export function towerState(rs) {
  rs.bag ??= {};
  const view = { party: towerOf(rs).run?.team || [], bag: rs.bag, pokedexSeen: [], pokedexCaught: [], money: 0, playerName: rs.playerName || '트레이너' };
  Object.defineProperty(view, 'activeBattle', { enumerable: false, get: () => null, set: () => {} });
  return view;
}

/** The next battle, or null when there is none. The caller puts it into `rs.activeBattle`. */
export function beginTowerBattle(db, data, rs, { devMode = false } = {}) {
  const { run } = towerOf(rs);
  const foe = nextFoe(data, run);
  if (!foe || !canGoOn(run)) return null;
  const battle = createBattle(db, {
    kind: 'trainer',
    regionState: towerState(rs),
    // The original has only names in English: the job stands for the name.
    enemyTrainer: { id: foe.id, nameKo: foe.jobKo, titleKo: '', sprite: foe.sprite, intro: foe.intro, outro: foe.outro, role: 'trainer', prizeMult: 0, party: [] },
    enemyTeam: foe.mons.map((set) => towerMon(db, set, run.level)),
    ...data.scene,
    stageId: null,
    special: { kind: TOWER_KIND, course: run.course, floor: run.floor, bout: run.bout, softLoss: true },
    noGain: true,
    devMode,
  });
  run.phase = 'battle';
  return battle;
}

/** The prize of the `n`th time a course is finished (1 = first). The last one of the list is given from then on. */
export const prizeOf = (data, course, n) => {
  const list = data?.prizes?.[course] || [];
  return list[Math.min(n, list.length) - 1] || null;
};

/**
 * Takes the outcome of a battle: `{ result }` = `next` (another trainer on this floor), `floor` (one floor up), `lost`, or `clear` with
 * `{ course, turns, record, prize, owed }`, `owed`: no room in the bag, it waits at the counter. Null = not a battle of this run.
 */
export function finishTowerBattle(data, rs, battle, outcome) {
  const tower = towerOf(rs);
  const { run } = tower;
  const at = battle?.special;
  if (!run || run.phase !== 'battle' || at?.course !== run.course || at.floor !== run.floor || at.bout !== run.bout) return null;
  const { course } = run;
  run.phase = 'floor';
  run.turns += Math.max(1, int(battle.turn));
  if (outcome !== 'win') {
    tower.run = null;
    return { result: 'lost', course };
  }
  run.bout += 1;
  if (run.bout < COURSES[course].bouts) return { result: 'next', course };
  if (run.floor < FLOORS) {
    Object.assign(run, { floor: run.floor + 1, bout: 0 });
    return { result: 'floor', course };
  }
  const { turns } = run;
  const record = !tower.best[course] || turns < tower.best[course];
  if (record) tower.best[course] = turns;
  tower.clears[course] += 1;
  tower.run = null;
  const prize = prizeOf(data, course, tower.clears[course]);
  const owed = Boolean(prize) && !giveItem(rs, prize);
  if (owed) tower.prizes.push(prize);
  return { result: 'clear', course, turns, record, prize, owed };
}

/** Hands over what did not fit into the bag before. Returns what fits now. */
export function claimPrizes(rs) {
  const tower = towerOf(rs);
  const got = [];
  tower.prizes = tower.prizes.filter((slug) => {
    if (!giveItem(rs, slug)) return true;
    got.push(slug);
    return false;
  });
  return got;
}

/* ---------------- the bag between two battles ---------------- */

/** Medicine in the bag that can help the team. */
export const towerMedicine = (db, rs) => Object.keys(rs.bag || {})
  .filter((slug) => rs.bag[slug] > 0 && ['revive', 'heal', 'pp'].includes(battleItemKind(db.items?.[slug])));

/** Medicine for one of the copies, with the rules and words of the bag: `{ ok, msg }`. */
export function useTowerItem(db, rs, slug, idx) {
  if (!towerOf(rs).run || rs.activeBattle || !towerMedicine(db, rs).includes(slug)) return { ok: false, msg: '지금은 쓸 수 없는 도구예요.' };
  return useFieldItem(db, towerState(rs), slug, idx);
}
