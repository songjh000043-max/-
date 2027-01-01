/**
 * World tournament of a region (`data/<region>_pwt.json`): three battles through a bracket of eight, with three Pokémon.
 * A run is saved as it stands (`corner.pwt.run`): who sits where, who won, the team as copies, the next opponent's Pokémon. Coming back, or
 * loading the page again, never draws anybody anew. The party is not touched: no EXP, nothing seen, nothing used up.
 * Pure functions, no DOM; whatever is drawn takes `rng`.
 */
import { createBattle } from './battle.mjs';
import { buildSetMon, drawSets, duplicateReason, flatCopy, isLegend, normalizeFrontier, setMonLevel, setOfRow } from './frontier.mjs';
import { withJosa } from './josa.mjs';
import { getTypeEffectiveness } from './pokemon.mjs';
import { readJson, regionOf } from './region.mjs';

export const CUP_KIND = 'pwt';
export const PICK = 3;
export const RENTALS = 6;
export const ROUNDS = Object.freeze(['1회전', '준결승', '결승']);
/** The seat of the player in the bracket; everybody else is a number of `data.people`. */
export const ME = -1;
const SEATS = 8;
const BP_MAX = 9999;
const PHASES = ['mix', 'ready', 'battle', 'done', 'won', 'lost'];
/** Strict contests: no legendary Pokémon, and this stays outside. */
const BARRED = 'soul-dew';

const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const clone = (v) => JSON.parse(JSON.stringify(v));
const int = (v) => Math.max(0, Math.floor(Number(v)) || 0);
const fail = (reason) => ({ ok: false, reason });
const pickOf = (list, rng) => list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
function shuffled(list, rng) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.min(i, Math.floor(rng() * (i + 1)));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const files = new Map();
/** The file of the region, read once. A failed read is tried again with the next call. */
export function loadPwt(db) {
  const { id } = regionOf(db);
  if (!files.has(id)) {
    files.set(id, readJson(new URL(`../data/${id}_pwt.json`, import.meta.url).href).catch((err) => {
      files.delete(id);
      throw err;
    }));
  }
  return files.get(id);
}

/* ---------------- save ---------------- */

const validTeam = (team) => Array.isArray(team) && team.length > 0 && team.every((m) => isObj(m) && m.key && Array.isArray(m.moves));
function validRun(run) {
  return isObj(run) && PHASES.includes(run.phase) && typeof run.id === 'string' && Array.isArray(run.seats) && run.seats.length === SEATS
    && run.seats.includes(ME) && Array.isArray(run.winners) && run.round >= 0 && run.round < ROUNDS.length && validTeam(run.team)
    && (['won', 'lost'].includes(run.phase) || (isObj(run.foe) && isObj(run.foe.trainer) && validTeam(run.foe.team)));
}

/** The corner of the save: `{ firstDone, wins, run }`. A run that is broken is gone, never the wins. */
export function pwtOf(db, rs) {
  const { id } = regionOf(db);
  if (!isObj(rs[id])) rs[id] = {};
  if (!isObj(rs[id].pwt)) rs[id].pwt = {};
  const pwt = rs[id].pwt;
  if (!isObj(pwt.wins)) pwt.wins = {};
  if (pwt.run && !validRun(pwt.run)) pwt.run = null;
  pwt.run ??= null;
  return pwt;
}

/* ---------------- contests ---------------- */

export const contestOf = (data, id) => data.contests.find((c) => c.id === id) || null;
/** The contests of the counter; the first one of all belongs to the story. */
export const contestsOf = (data) => data.contests.filter((c) => !c.story);

/** What is still missing for a contest ('' = open). */
export function contestLock(db, data, rs, contest, devMode = false) {
  if (devMode) return '';
  const { stage, wins = {} } = contest.needs || {};
  if (stage && !rs.completedStages?.includes(stage)) return '이야기가 더 나아가면 열려요';
  const mine = pwtOf(db, rs).wins;
  const left = Object.entries(wins).filter(([id, n]) => int(mine[id]) < n);
  if (!left.length) return '';
  if (left.length > 1) return `먼저 우승할 대회가 ${left.length}개 남았어요`;
  const [[id, n]] = left;
  return n > 1 ? `${contestOf(data, id).nameKo} 우승 ${int(mine[id])}/${n}` : `${contestOf(data, id).nameKo}에서 우승하면 열려요`;
}

/** `picks`: places in the party (or, with `rentals`, in that list), in the order they fight. */
export function checkTeam(db, contest, mons, type = null) {
  if (mons.length !== PICK || mons.some((m) => !m || m.isEgg)) return fail(`포켓몬 ${PICK}마리를 골라 주세요.`);
  if (contest.type && !type) return fail('타입을 먼저 골라 주세요.');
  const other = contest.type && mons.find((m) => !(db.pokedex.species[m.key]?.types || []).includes(type));
  if (other) return fail(`${db.rules.typesKo?.[type] || '고른'} 타입 포켓몬만 나갈 수 있어요.`);
  if (contest.strict) {
    if (mons.some((m) => isLegend(db, m))) return fail('전설의 포켓몬은 나갈 수 없어요.');
    if (mons.some((m) => m.heldItem === BARRED)) return fail(`${withJosa(db.items[BARRED]?.nameKo || '그 도구', '은', '는')} 가지고 나갈 수 없어요.`);
  }
  const dup = duplicateReason(db, mons);
  return dup ? fail(dup) : { ok: true };
}

/* ---------------- bracket ---------------- */

/** Seven opponents, the strongest first. Nobody is there twice. */
export function drawPeople(data, contest, type, rng = Math.random) {
  const rankOf = (i) => data.people[i].rank;
  const some = (list, n) => shuffled(list, rng).slice(0, n);
  const ofRank = (list, rank) => list.filter((i) => rankOf(i) === rank);
  if (contest.all) return shuffled(contest.who, rng).sort((a, b) => rankOf(b) - rankOf(a)).slice(0, SEATS - 1);
  if (contest.type) {
    const mine = contest.who.filter((i) => data.people[i].expert === type);
    const all = [...shuffled(ofRank(mine, 3), rng), ...shuffled(ofRank(mine, 2), rng)].slice(0, SEATS - 1);
    const rest = data.people.map((_, i) => i).filter((i) => rankOf(i) === 1);
    return [...all, ...some(rest, SEATS - 1 - all.length)];
  }
  return contest.ranks.flatMap(([rank, n]) => some(ofRank(contest.who, rank), n));
}

/** Seats of the eight: the strongest waits in the other half, the second next door, the third is the first opponent. */
export function seatPeople(people, rng = Math.random) {
  const [top, second, third, ...rest] = people;
  const me = Math.min(SEATS - 1, Math.floor(rng() * SEATS));
  const half = me < 4 ? 4 : 0;
  const pair = Math.floor(me / 2) * 2 ^ 2;
  const seats = Array(SEATS).fill(null);
  seats[me] = ME;
  seats[half + Math.min(3, Math.floor(rng() * 4))] = top;
  seats[pair + (rng() < 0.5 ? 0 : 1)] = second;
  seats[me ^ 1] = third;
  const left = shuffled(rest, rng);
  return seats.map((who) => (who === null ? left.pop() : who));
}

/** Who wins between two others: the higher rank; else the better type seven times out of ten; else a coin. */
function winnerOf(db, data, a, b, rng) {
  const [p, q] = [data.people[a], data.people[b]];
  if (p.rank !== q.rank) return p.rank > q.rank ? a : b;
  const edge = (x, y) => (x.type && y.type ? getTypeEffectiveness(x.type, [y.type], db.rules) : 1);
  const [pe, qe] = [edge(p, q) > 1, edge(q, p) > 1];
  const chance = pe === qe ? 0.5 : pe ? 0.7 : 0.3;
  return rng() < chance ? a : b;
}

/** Everybody still in it at the beginning of `round`. */
export const standing = (run, round = run.round) => (round ? run.winners[round - 1] : run.seats);
const rivalOf = (run) => { const on = standing(run); return on[on.indexOf(ME) ^ 1]; };

function teamOf(db, data, contest, run, who, rng) {
  const person = data.people[who];
  const level = contest.level;
  const build = (rows) => rows.map((s) => buildSetMon(db, s, level, person.iv, rng, 1, run.placeKo));
  const set = (i) => setOfRow(data.setRows[i]);
  if (contest.rental) return build(drawSets(db, data.rentals[contest.table].map(set), PICK, run.team, rng));
  const [lead, rest] = data.tables[contest.table]?.[who] || [-1, data.common];
  const first = lead >= 0 ? [set(lead)] : [];
  return build([...first, ...drawSets(db, rest.map(set), PICK - first.length, first, rng)]);
}

/** The next opponent, whole: a page loaded again finds the same one. */
function callFoe(db, data, rs, run, rng) {
  const contest = contestOf(data, run.id);
  const who = rivalOf(run);
  const person = data.people[who];
  const lines = (contest.rental && person.rentLines) || person.lines;
  run.foe = {
    who,
    team: teamOf(db, data, contest, run, who, rng),
    trainer: {
      id: CUP_KIND, nameKo: person.nameKo.replace('{rival}', rs.rivalName || '라이벌'), titleKo: person.titleKo, sprite: person.sprite,
      intro: lines?.[run.round] || pickOf(data.intros, rng), outro: lines?.[3] || pickOf(data.outros, rng),
      role: person.rank >= 4 ? 'champion' : person.rank === 3 ? 'leader' : 'trainer', prizeMult: 0, party: [],
    },
  };
  delete run.swap;
  run.phase = contest.mix ? 'mix' : 'ready';
}

/* ---------------- a run ---------------- */

/** Six Pokémon to choose three from. The caller keeps them (`pwt.rentals`), so that closing the window does not draw others. */
export function offerRentals(db, data, rs, id, placeKo, rng = Math.random) {
  const pwt = pwtOf(db, rs);
  const contest = contestOf(data, id);
  if (!contest?.rental) return [];
  if (pwt.offer?.id === id && validTeam(pwt.offer.mons)) return pwt.offer.mons;
  const sets = drawSets(db, data.rentals[contest.table].map((i) => setOfRow(data.setRows[i])), RENTALS, [], rng);
  const mons = sets.map((s, i) => ({ ...buildSetMon(db, s, contest.level, data.rentalIv, rng, 1, placeKo), uid: `pwt-rent-${i}` }));
  pwt.offer = { id, mons };
  return mons;
}

/** Signs in: the team as copies at the level of the contest, and everybody's seat. */
export function startContest(db, data, rs, { id, picks = [], type = null, placeKo = '', devMode = false }, rng = Math.random) {
  const pwt = pwtOf(db, rs);
  if (pwt.run && !['won', 'lost'].includes(pwt.run.phase)) return fail('이미 나가고 있는 대회가 있어요.');
  const contest = contestsOf(data).find((c) => c.id === id);
  if (!contest) return fail('지금은 열리지 않는 대회예요.');
  const lock = contestLock(db, data, rs, contest, devMode);
  if (lock) return fail(`${lock}.`);
  if (new Set(picks).size !== picks.length) return fail('같은 포켓몬을 두 번 고를 수 없어요.');
  const from = contest.rental ? pwt.offer?.id === id ? pwt.offer.mons : [] : rs.party;
  const mons = picks.map((i) => from[i]);
  const fit = checkTeam(db, contest, mons, type);
  if (!fit.ok) return fit;
  const team = mons.map((m, i) => {
    const copy = flatCopy(db, m, `pwt-${i}`);
    if (contest.mode === 'all' || copy.level > contest.level) setMonLevel(db, copy, contest.level);
    copy.hp = copy.maxHp;
    return copy;
  });
  const run = { id, type: contest.type ? type : null, placeKo, round: 0, phase: 'ready', team, seats: seatPeople(drawPeople(data, contest, type, rng), rng), winners: [], foe: null };
  callFoe(db, data, rs, run, rng);
  pwt.run = run;
  delete pwt.offer;
  return { ok: true, run };
}

/** Another Pokémon goes first. */
export function leadPwt(db, rs, idx) {
  const { run } = pwtOf(db, rs);
  if (run?.phase !== 'ready' || !run.team[idx] || run.swap) return false;
  run.team.unshift(...run.team.splice(idx, 1));
  return true;
}

/** The mix contests: one of mine against one of theirs, for the coming battle only. */
export function mixTeams(db, rs, mine, theirs) {
  const { run } = pwtOf(db, rs);
  if (run?.phase !== 'mix' || !run.team[mine] || !run.foe.team[theirs]) return fail('바꿀 포켓몬을 한 마리씩 골라 주세요.');
  run.swap = [mine, theirs];
  run.phase = 'ready';
  return { ok: true };
}

/** Both teams as they step out, after the exchange of a mix contest. */
export function teamsNow(run) {
  const [mine, theirs] = [clone(run.team), clone(run.foe.team)];
  if (run.swap) {
    const [i, j] = run.swap;
    [mine[i], theirs[j]] = [{ ...theirs[j], uid: `pwt-mix-${i}` }, { ...mine[i], uid: `pwt-mixed-${j}` }];
  }
  return [mine, theirs];
}

/** What the battles of a run are fought on: copies, an empty bag, a Pokédex of its own. */
export function pwtState(db, rs) {
  const view = pwtOf(db, rs).run?.arena || { party: [], bag: {} };
  if (!Object.getOwnPropertyDescriptor(view, 'activeBattle')) Object.defineProperty(view, 'activeBattle', { enumerable: false, get: () => null, set: () => {} });
  return view;
}

/** The next battle on fresh copies, or null. The caller puts it into `rs.activeBattle`. */
export function beginPwt(db, rs, scene, { devMode = false } = {}) {
  const { run } = pwtOf(db, rs);
  if (!run || !['ready', 'battle'].includes(run.phase)) return null;
  const [party, enemyTeam] = teamsNow(run);
  run.arena = { party, bag: {}, pokedexSeen: [], pokedexCaught: [], money: 0, battlesWon: 0, playerName: rs.playerName || '트레이너' };
  const battle = createBattle(db, {
    kind: 'trainer', regionState: pwtState(db, rs), enemyTrainer: run.foe.trainer, enemyTeam, ...scene, stageId: null,
    special: { kind: CUP_KIND, contest: run.id, round: run.round, noBag: true }, noGain: true, noSeen: true, devMode,
  });
  run.phase = 'battle';
  return battle;
}

/** The battle is over. Nothing else is needed to keep that, so it works before the file of the contests is here; `finishPwt` goes on from it. */
export function endPwtBattle(db, rs, outcome) {
  const { run } = pwtOf(db, rs);
  if (run?.phase !== 'battle') return;
  run.phase = 'done';
  run.won = outcome === 'win';
  delete run.arena;
}

/** What the battle brought: `next` (the others fought as well, the next opponent is known), `won`, or `lost`. Null when there is nothing to settle. */
export function finishPwt(db, data, rs, rng = Math.random) {
  const pwt = pwtOf(db, rs);
  const { run } = pwt;
  if (run?.phase !== 'done') return null;
  const contest = contestOf(data, run.id);
  const { won } = run;
  delete run.won;
  if (!won) {
    run.phase = 'lost';
    run.foe = null;
    return { result: 'lost', contest };
  }
  const on = standing(run);
  run.winners[run.round] = Array.from({ length: on.length / 2 }, (_, i) => {
    const [a, b] = [on[i * 2], on[i * 2 + 1]];
    return a === ME || b === ME ? ME : winnerOf(db, data, a, b, rng);
  });
  if (run.round < ROUNDS.length - 1) {
    run.round += 1;
    callFoe(db, data, rs, run, rng);
    return { result: 'next', contest };
  }
  run.phase = 'won';
  run.foe = null;
  pwt.wins[run.id] = int(pwt.wins[run.id]) + 1;
  if (run.type) pwt.wins[`type:${run.type}`] = int(pwt.wins[`type:${run.type}`]) + 1;
  const bp = contest.bp;
  rs.frontier = { ...(rs.frontier || normalizeFrontier()), bp: Math.min(BP_MAX, int(rs.frontier?.bp) + bp) };
  return { result: 'won', contest, bp, wins: pwt.wins[run.id] };
}

/** Out of the contest, or back to the counter after it. Costs nothing and changes no record. */
export function leavePwt(db, rs) {
  const pwt = pwtOf(db, rs);
  pwt.run = null;
}
