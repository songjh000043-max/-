/**
 * The bug-catching contest of a park. One Pokémon of the party enters, the balls are the contest's own, and what was caught last is judged
 * against five others. `rs.party` itself is never taken apart: a battle runs on a view of the region that knows only the one who entered
 * and the contest's balls, so giving up, losing or closing the page leaves everybody where they were.
 *
 * `cfg` = `bugContest` of the region's facilities (engine/town_services.mjs). Pure ES module, no DOM.
 */
import { createBattle, stepBattle, storeCaughtMon } from './battle.mjs';
import { shinyRolls } from './charms.mjs';
import { withJosa } from './josa.mjs';
import { createMon, healParty } from './pokemon.mjs';
import { regionOf } from './region.mjs';
import { hasNationalDex, PC_BOX_CAPACITY, PC_BOX_COUNT } from './state.mjs';

export const CONTEST_KIND = 'bugContest';
export const CONTEST_BALLS = 20;
export const CONTEST_DAYS = Object.freeze([2, 4, 6]);
const PHASES = ['walk', 'battle', 'judge', 'prize'];
const STAT_KEYS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
const BAG_MAX = 999;

const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const whole = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.floor(Number(v) || 0)));
const monOf = (v) => (isObject(v) && v.uid && v.key ? v : null);

/* ------------------------------------------------------------------ */
/* Save                                                                */
/* ------------------------------------------------------------------ */

function normalizeRun(raw) {
  if (!isObject(raw) || typeof raw.leadUid !== 'string' || !Array.isArray(raw.npcs) || raw.npcs.length !== 5) return null;
  const phase = PHASES.includes(raw.phase) ? raw.phase : 'walk';
  const result = isObject(raw.result) && Array.isArray(raw.result.rows) ? raw.result : null;
  if ((phase === 'judge' || phase === 'prize') && !result) return null;
  return {
    day: CONTEST_DAYS.includes(raw.day) ? raw.day : 2,
    national: raw.national === true,
    leadUid: raw.leadUid,
    partyBak: (Array.isArray(raw.partyBak) ? raw.partyBak : []).filter((uid) => typeof uid === 'string'),
    balls: whole(raw.balls, 0, CONTEST_BALLS),
    caught: monOf(raw.caught),
    /** Caught just now, while another one is already held: which of them stays? */
    fresh: monOf(raw.fresh),
    npcs: raw.npcs.map((n) => ({ id: whole(n?.id, 0, 99), score: whole(n?.score, 0, 400), species: String(n?.species) })),
    phase,
    result,
    line: whole(raw.line, 0, 99),
  };
}

/** Always a new, detached object. */
export function normalizeBugContest(raw) {
  const r = isObject(raw) ? raw : {};
  return {
    day: CONTEST_DAYS.includes(r.day) ? r.day : 2,
    run: normalizeRun(r.run),
    wins: whole(r.wins, 0, 1e6),
    best: whole(r.best, 0, 400),
    pendingPrize: typeof r.pendingPrize === 'string' && r.pendingPrize ? r.pendingPrize : null,
  };
}

const known = new WeakSet();
/** The state in the save, put in order once for each loaded save. */
export function contestOf(rs) {
  if (!known.has(rs.bugContest)) {
    rs.bugContest = normalizeBugContest(rs.bugContest);
    known.add(rs.bugContest);
  }
  return rs.bugContest;
}

export const contestRunning = (rs) => Boolean(rs?.bugContest?.run && contestOf(rs).run);

/* ------------------------------------------------------------------ */
/* Joining                                                             */
/* ------------------------------------------------------------------ */

const canFight = (m) => Boolean(m && !m.isEgg && m.hp > 0);
export const contestLead = (rs) => (rs.party || []).find(canFight) || null;
const pcFull = (rs) => (rs.boxes || []).flat().filter(Boolean).length >= PC_BOX_COUNT * PC_BOX_CAPACITY;

/** Which table is next: one before the National Pokédex, then the three of the week in turn. The weekday itself never matters. */
export const nextTable = (rs) => (hasNationalDex(rs) ? String(contestOf(rs).day) : 'basic');
export const tableOfRun = (cfg, run) => cfg.tables[run.national ? String(run.day) : 'basic'];

export function drawOpponents(cfg, table, rng = Math.random) {
  const left = [...cfg.opponents];
  return Array.from({ length: 5 }, () => {
    const [o] = left.splice(Math.floor(rng() * left.length), 1);
    const picks = o.picks[table];
    const { key, base, spread } = picks[Math.floor(rng() * picks.length)];
    return { id: o.id, species: key, score: base + Math.floor(rng() * spread * 2) - spread };
  });
}

/** Why the player cannot enter ('' = they can). */
export function joinBlock(rs) {
  if (contestRunning(rs)) return '이미 대회에 참가하고 있어요.';
  if (rs.activeBattle && !rs.activeBattle.outcome) return '배틀 중에는 참가할 수 없어요.';
  if (contestOf(rs).pendingPrize) return '맡아 둔 상품을 먼저 받아 주세요.';
  if (!contestLead(rs)) return '싸울 수 있는 포켓몬이 없어요.';
  if ((rs.party || []).length >= 6 && pcFull(rs)) return '지닌 포켓몬과 PC 박스가 모두 가득 차서 참가할 수 없어요.';
  return '';
}

export function joinContest(db, cfg, rs, { rng = Math.random } = {}) {
  const reason = joinBlock(rs);
  if (reason) return { ok: false, reason };
  const state = contestOf(rs);
  const lead = contestLead(rs);
  const national = hasNationalDex(rs);
  state.run = normalizeRun({
    day: national ? state.day : 2,
    national,
    leadUid: lead.uid,
    partyBak: rs.party.map((m) => m.uid),
    balls: CONTEST_BALLS,
    caught: null,
    fresh: null,
    npcs: drawOpponents(cfg, national ? String(state.day) : 'basic', rng),
    phase: 'walk',
    result: null,
    line: 0,
  });
  return { ok: true, run: state.run, lead };
}

/* ------------------------------------------------------------------ */
/* In the grass                                                        */
/* ------------------------------------------------------------------ */

/** One of the ten rows (`rate` adds up to 100) and its level. */
export function drawContestWild(table, rng = Math.random) {
  let roll = Math.floor(rng() * 100);
  const row = table.find((r) => (roll -= r.rate) < 0) || table.at(-1);
  return { key: row.key, level: row.minLv + Math.floor(rng() * (row.maxLv - row.minLv + 1)) };
}

/** What a battle of the contest sees: only the one who entered, only the contest's balls. */
function viewOf(cfg, rs, run) {
  const lead = (rs.party || []).find((m) => m.uid === run.leadUid);
  return lead ? { ...rs, party: [lead], bag: run.balls > 0 ? { [cfg.ball]: run.balls } : {} } : null;
}

const OWN = new Set(['party', 'bag', 'boxes', 'bugContest']);
/** Everything else the battle changed (Pokédex, wins, …) belongs to the save. */
function keepView(cfg, rs, run, view, dev) {
  for (const key of Object.keys(view)) if (!OWN.has(key)) rs[key] = view[key];
  if (dev) return;
  run.balls = whole(view.bag[cfg.ball], 0, CONTEST_BALLS);
  for (const [slug, n] of Object.entries(view.bag)) {
    if (slug !== cfg.ball && n > 0) rs.bag[slug] = Math.min(BAG_MAX, (rs.bag[slug] || 0) + n);
  }
}

/** Meets a Pokémon: always one. The battle is in the save already, so opening the game again meets the same one. */
export function searchContest(db, cfg, rs, { rng = Math.random } = {}) {
  const { run } = contestOf(rs);
  if (!run || run.phase !== 'walk') return { ok: false, reason: '지금은 풀숲을 조사할 수 없어요.' };
  if (run.fresh) return { ok: false, reason: '어느 포켓몬을 가져갈지 먼저 골라 주세요.' };
  const view = viewOf(cfg, rs, run);
  if (!canFight(view?.party[0]) || run.balls <= 0) return { ok: false, reason: '더는 대회를 이어 갈 수 없어요.' };
  const { key, level } = drawContestWild(tableOfRun(cfg, run), rng);
  const mon = createMon(db, key, level, { originRegion: regionOf(db).id, metLocation: cfg.placeKo, metLevel: level, shinyRolls: shinyRolls(rs) });
  const battle = createBattle(db, {
    kind: 'wild', regionState: view, wildMon: mon, catchable: true, canRun: true, stageId: null, ...cfg.scene,
    special: { kind: CONTEST_KIND }, devMode: rs.devMode === true,
  });
  keepView(cfg, rs, run, view, true);
  rs.activeBattle = battle;
  run.phase = 'battle';
  return { ok: true, mon, battle };
}

/** One command: `move`, the contest's own `ball`, or `run`. Same result as `stepBattle`. */
export function stepContest(db, cfg, rs, battle, action) {
  const { run } = contestOf(rs);
  const refuse = (text) => ({ battle, events: [{ type: 'text', invalid: true, text }], outcome: null, turnCost: 0 });
  if (!['move', 'ball', 'run'].includes(action?.type)) return refuse('대회에서는 가방을 쓰거나 포켓몬을 바꿀 수 없어요.');
  const dev = rs.devMode === true;
  const view = run && viewOf(cfg, rs, run);
  if (!view) {
    // A save from before the PC held the entrant back (`contestHoldKo`): the one who entered is gone. Running always leads to the judging.
    if (run && action.type === 'run') {
      battle.outcome = 'ran';
      return { battle, events: [{ type: 'ran', text: '무사히 도망쳤다!' }], outcome: 'ran', turnCost: 0 };
    }
    return refuse('대회에 참가한 포켓몬이 곁에 없어요. 도망을 누르면 심사를 받을 수 있어요.');
  }
  const res = stepBattle(db, battle, action.type === 'ball' ? { type: 'ball', itemSlug: cfg.ball } : action, view, { devMode: dev });
  keepView(cfg, rs, run, view, dev);
  if (res.outcome === 'caught') {
    const mon = view.party.find((m) => m.uid !== run.leadUid);
    if (run.caught) run.fresh = mon;
    else run.caught = mon;
  }
  if (res.outcome === 'lose') {
    const name = view.party[0].nickname;
    for (const ev of res.events) if (/깜깜/.test(ev.text || '')) ev.text = `${withJosa(name, '은', '는')} 더 싸울 수 없다! 곤충채집 대회를 마칩니다.`;
  }
  return res;
}

/** Back in the grass (state only). True when the contest is over. */
export function afterContestBattle(rs) {
  const { run } = contestOf(rs);
  if (!run) return false;
  run.phase = 'walk';
  return contestOver(rs);
}

/** No ball left, or nobody to fight with. The choice between two caught Pokémon still comes first. */
export function contestOver(rs) {
  const { run } = contestOf(rs);
  if (!run || run.phase !== 'walk' || run.fresh) return '';
  if (run.balls <= 0) return 'balls';
  return canFight((rs.party || []).find((m) => m.uid === run.leadUid)) ? '' : 'faint';
}

/** Two caught: `swap` takes the new one, otherwise it is let go. */
export function chooseCaught(rs, swap) {
  const { run } = contestOf(rs);
  if (!run?.fresh) return { ok: false, reason: '고를 포켓몬이 없어요.' };
  if (swap) run.caught = run.fresh;
  run.fresh = null;
  return { ok: true, mon: run.caught };
}

/* ------------------------------------------------------------------ */
/* Judging                                                             */
/* ------------------------------------------------------------------ */

/** 0–400: the species, then level, IVs and HP as parts of a hundred. Nothing caught = 0. */
export function contestScore(table, mon) {
  if (!mon) return 0;
  const row = table.find((r) => r.key === String(mon.key)) || { score: 0, maxLv: 100 };
  const ivs = STAT_KEYS.reduce((n, k) => n + (Number(mon.ivs?.[k]) || 0), 0);
  return row.score + Math.min(100, Math.floor((mon.level * 100) / row.maxLv)) + Math.floor((ivs * 100) / 186)
    + Math.floor((Math.max(0, mon.hp) * 100) / Math.max(1, mon.maxHp));
}

/** Best first; the player stands above whoever has the same score. */
export function rankContest(run, table) {
  const me = { me: true, species: run.caught?.key ?? null, score: contestScore(table, run.caught) };
  return [me, ...run.npcs].map((r, i) => ({ r, i })).sort((a, b) => b.r.score - a.r.score || a.i - b.i).map(({ r }) => r);
}

/**
 * Closes the contest: the party in its old order, the caught Pokémon with it (or in the PC), the prize in the bag — all in one go. What is left
 * in `run` is only the ceremony, which can be watched again after a reload.
 */
export function settleContest(db, cfg, rs, { rng = Math.random } = {}) {
  const state = contestOf(rs);
  const { run } = state;
  if (!run || run.result) return { ok: false, reason: '심사할 대회가 없어요.' };
  if (rs.activeBattle && !rs.activeBattle.outcome) return { ok: false, reason: '배틀이 끝난 뒤에 할 수 있어요.' };
  run.fresh = null;
  const rows = rankContest(run, tableOfRun(cfg, run));
  const place = rows.findIndex((r) => r.me) + 1;
  const { score } = rows[place - 1];
  const at = new Map(run.partyBak.map((uid, i) => [uid, i]));
  rs.party = rs.party.map((mon, i) => ({ mon, i })).sort((a, b) => (at.get(a.mon.uid) ?? 99) - (at.get(b.mon.uid) ?? 99) || a.i - b.i).map(({ mon }) => mon);
  const stored = run.caught ? storeCaughtMon(rs, run.caught) : null;
  // Nobody left standing would leave the player stuck out here: the staff look after the party.
  const healed = !rs.party.some(canFight);
  if (healed) healParty(rs);
  const { first, firstNational, second, third, rest } = cfg.prizes;
  const firsts = run.national ? firstNational : first;
  const prize = [firsts[Math.floor(rng() * firsts.length)], second, third][place - 1] || rest;
  const held = !addPrize(rs, prize);
  if (held) state.pendingPrize = prize;
  if (place === 1) state.wins += 1;
  state.best = Math.max(state.best, score);
  if (run.national) state.day = CONTEST_DAYS[(CONTEST_DAYS.indexOf(run.day) + 1) % CONTEST_DAYS.length];
  run.result = { rows, place, score, prize, held, stored, healed, name: run.caught?.nickname || null };
  run.phase = 'judge';
  run.line = 0;
  return { ok: true, ...run.result };
}

function addPrize(rs, slug) {
  const n = Number(rs.bag?.[slug]) || 0;
  if (n >= BAG_MAX) return false;
  rs.bag ??= {};
  rs.bag[slug] = n + 1;
  return true;
}

/** The prize kept at the desk. Null = nothing there, or still no room. */
export function claimPendingPrize(rs) {
  const state = contestOf(rs);
  const slug = state.pendingPrize;
  if (!slug || !addPrize(rs, slug)) return null;
  state.pendingPrize = null;
  return slug;
}

/** The ceremony was watched to its end. */
export function leaveContest(rs) {
  contestOf(rs).run = null;
}
