/**
 * The ruins at the bottom of the bay: four floors, writing on the walls that runs backwards, and a current that sweeps everybody out after 500 steps.
 * Pure, no DOM, no clock: only steps taken inside count. Data: `db.facilities.abyssalRuins`.
 *
 * Save: `rs.<region>.abyssal = { read, floors, run }`. `read` = the player was told once how to read; `floors` = reached ever; `run` = this dive.
 * Whoever is swept out keeps what was picked up; the walls are as at first. Things lying here have the ids of the place's own list
 * (`world.routeItems`), so nothing is ever found twice.
 */
import { withJosa } from './josa.mjs';
import { hasHM, hmBadgeLockKo, regionOf } from './region.mjs';
import { facilitiesOf, giveItem } from './town_services.mjs';

/** Steps of each thing done inside. */
export const STEPS = Object.freeze({ read: 5, pick: 4, leg: 20, search: 15, push: 10, down: 10 });
/** Corners of the corridor on the first floor. */
export const CORNERS = 8;
export const WALLS = Object.freeze([['north', '북쪽 벽'], ['east', '동쪽 벽'], ['south', '남쪽 벽'], ['west', '서쪽 벽']]);
/** The middle of a floor: a rock with a smaller x stands in the west. */
const MIDDLE = 27;

const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v : []);
const fail = (reason) => ({ ok: false, reason });

export const ruinsData = (db) => facilitiesOf(db)?.abyssalRuins || null;

/* ---------------- save ---------------- */

const validRun = (data, run) => isObj(run) && Number.isInteger(run.steps) && run.steps >= 0 && run.steps < data.limit && Boolean(data.floors[run.floor])
  && Array.isArray(run.heard) && (run.lap === null || (isObj(run.lap) && Array.isArray(run.lap.turned) && Number.isInteger(run.lap.corner)));

export function ruinsOf(db, rs) {
  const { id } = regionOf(db);
  if (!isObj(rs[id])) rs[id] = {};
  if (!isObj(rs[id].abyssal)) rs[id].abyssal = {};
  const own = rs[id].abyssal;
  own.read = own.read === true;
  own.floors = list(own.floors);
  if (!validRun(ruinsData(db), own.run)) own.run = null;
  return own;
}

/** Why nobody can dive down here now ('' = open). */
export function ruinsLock(db, rs, devMode = rs.devMode === true) {
  const data = ruinsData(db);
  if (!data) return '아직 갈 수 없는 곳이에요';
  if (devMode) return '';
  if (!rs.completedStages?.includes(data.openAfter)) return '이야기가 더 나아가면 열려요';
  return hasHM(rs, 'dive', db) ? '' : hmBadgeLockKo(db, rs, 'dive') || '비전머신 다이빙이 필요해요';
}
export const ruinsHere = (db, rs) => !rs?.currentFlyId && ruinsData(db)?.stage === rs?.stageId;

/** Somebody in the party gives light. */
export const hasLight = (db, rs) => (rs.party || []).some((m) => m && !m.isEgg && m.moves?.some((move) => move.slug === ruinsData(db).flashTm));

/* ---------------- what lies about ---------------- */

const entriesOf = (db) => db.world?.routeItems?.[ruinsData(db).stage]?.field || [];
/** What is left on a floor, as entries of the place's own list. */
export function leftOn(db, rs, floor) {
  const { items } = ruinsData(db).floors[floor];
  const got = new Set(list(rs.collectedItems));
  return entriesOf(db).filter((e) => items.includes(e.id) && !got.has(e.id));
}

/** Where the player stands: what the screen needs. Null without a dive. */
export function ruinsView(db, rs) {
  const data = ruinsData(db);
  const own = ruinsOf(db, rs);
  const { run } = own;
  if (!run) return null;
  const floor = data.floors[run.floor];
  return {
    floor: run.floor, floors: data.floors.length, kind: floor.kind, steps: run.steps, limit: data.limit, left: leftOn(db, rs, run.floor).length,
    signs: floor.signs.map((n, i) => ({ i, heard: run.heard.includes(n), ...data.texts[n] })), light: hasLight(db, rs), told: own.read,
    lap: run.lap, open: run.open === true, rock: run.rock === true, looked: list(run.looked),
    crown: floor.kind === 'crown' && !own.floors.includes(floor.id),
  };
}

/* ---------------- a dive ---------------- */

export function diveIn(db, rs, entrance = 0, { devMode = rs.devMode === true } = {}) {
  const data = ruinsData(db);
  const lock = ruinsLock(db, rs, devMode);
  if (lock) return fail(`${lock}.`);
  if (!data.entrances[entrance]) return fail('없는 입구예요.');
  const own = ruinsOf(db, rs);
  if (own.run) return fail('이미 들어와 있어요.');
  own.run = { floor: 0, steps: 0, entrance, heard: [], lap: null, open: false, rock: false, looked: [] };
  reach(own, data.floors[0]);
  return { ok: true, textKo: data.noticeKo[0] };
}
/** A floor somebody stood on. The last one counts when its treasure is taken. */
function reach(own, floor) {
  if (floor.kind !== 'crown' && !own.floors.includes(floor.id)) own.floors.push(floor.id);
}

/** Back up. What was found stays found. */
export const swimOut = (db, rs) => { ruinsOf(db, rs).run = null; };

/** `n` steps: the text of the notice they passed, or `out` when the current came. */
function spend(db, own, n) {
  const data = ruinsData(db);
  const { run } = own;
  const before = run.steps;
  run.steps += n;
  if (run.lap) run.lap.steps += n;
  if (run.steps >= data.limit) {
    own.run = null;
    return { out: true, noticeKo: data.noticeKo.at(-1) };
  }
  const passed = data.notices.slice(0, -1).findLastIndex((at) => at > before && at <= run.steps);
  return { out: false, noticeKo: passed < 0 ? '' : data.noticeKo[Math.min(passed, data.noticeKo.length - 2)] };
}

/** `act` happens, then its steps are counted; whoever is swept out by them has still done it. */
function after(db, own, n, answer) {
  const { out, noticeKo } = spend(db, own, n);
  return { ok: true, ...answer, noticeKo, ...(out ? { kind: 'out' } : {}) };
}

/** The corridor is walked to its end: open when the right corners were taken, and quickly enough. */
function judge(data, run) {
  const { turned, steps } = run.lap;
  run.lap = null;
  if (steps > data.quick) return { kind: 'again', textKo: '너무 오래 걸렸다. 벽은 그대로다.' };
  if (turned.join() !== data.corners.join()) return { kind: 'again', textKo: '처음 자리로 돌아왔다. 벽은 그대로다.' };
  run.open = true;
  return { kind: 'open', textKo: data.openKo };
}

const MOVES = {
  /** A line on the wall. Without light nothing can be made out. */
  read(db, rs, own, data, i) {
    const n = data.floors[own.run.floor].signs[i];
    if (n === undefined) return fail('여기에는 글이 없어요.');
    if (!hasLight(db, rs)) return { ok: true, kind: 'dark', textKo: data.flashKo, noticeKo: '' };
    if (!own.run.heard.includes(n)) own.run.heard.push(n);
    return after(db, own, STEPS.read, { kind: 'read', sign: i, textKo: data.texts[n].raw.join('\n') });
  },
  pick(db, rs, own) {
    const [entry] = leftOn(db, rs, own.run.floor);
    if (!entry) return fail('이 층에는 더 떨어진 도구가 없어요.');
    const qty = entry.qty || 1;
    if (!giveItem(rs, entry.item, qty)) return fail('더 이상 담을 수 없어요.');
    rs.collectedItems = [...list(rs.collectedItems), entry.id];
    return after(db, own, STEPS.pick, { kind: 'pick', slug: entry.item, qty, textKo: `${withJosa(db.items[entry.item]?.nameKo || entry.item, '을', '를')} 발견했다!` });
  },
  /** Into the corridor of eight corners. */
  lap(db, rs, own, data) {
    const { run } = own;
    if (data.floors[run.floor].kind !== 'corners' || run.open || run.lap) return fail('지금은 할 수 없어요.');
    run.lap = { corner: 1, turned: [], steps: 0 };
    return after(db, own, STEPS.leg, { kind: 'corner', textKo: '첫 번째 모퉁이에 왔다.' });
  },
  /** At a corner: around it, or straight on. */
  corner(db, rs, own, data, turn) {
    const { run } = own;
    if (!run.lap) return fail('지금은 할 수 없어요.');
    if (turn) run.lap.turned.push(run.lap.corner);
    if (run.lap.corner >= CORNERS) return { ok: true, noticeKo: '', ...judge(data, run) };
    run.lap.corner += 1;
    const { corner } = run.lap;
    return after(db, own, STEPS.leg, { kind: 'corner', textKo: `${['', '첫', '두', '세', '네', '다섯', '여섯', '일곱', '여덟'][corner]} 번째 모퉁이에 왔다.` });
  },
  /** Along one wall: one of them hides a rock. */
  search(db, rs, own, data, wall) {
    const { run } = own;
    const floor = data.floors[run.floor];
    if (floor.kind !== 'strength' || run.open || run.rock || !WALLS.some(([id]) => id === wall)) return fail('지금은 할 수 없어요.');
    run.rock = (floor.rock[0] < MIDDLE ? 'west' : 'east') === wall;
    if (!run.looked.includes(wall)) run.looked.push(wall);
    return after(db, own, STEPS.search, { kind: run.rock ? 'rock' : 'nothing', textKo: run.rock ? '커다란 바위가 길을 막고 있다! 괴력으로 밀 수 있을 것 같다.' : '벽만 이어져 있다.' });
  },
  push(db, rs, own, data) {
    const { run } = own;
    if (!run.rock || run.open) return fail('밀 것이 없어요.');
    if (rs.devMode !== true && !hasHM(rs, data.strength, db)) return fail(`${hmBadgeLockKo(db, rs, data.strength) || '비전머신 괴력이 필요해요'}.`);
    run.open = true;
    return after(db, own, STEPS.push, { kind: 'open', textKo: `${data.switchKo} ${data.openKo}` });
  },
  down(db, rs, own, data) {
    const { run } = own;
    if (!run.open || !data.floors[run.floor + 1]) return fail('아직 길이 막혀 있어요.');
    Object.assign(run, { floor: run.floor + 1, heard: [], lap: null, open: false, rock: false, looked: [] });
    reach(own, data.floors[run.floor]);
    return after(db, own, STEPS.down, { kind: 'floor', textKo: `${run.floor + 1}층으로 내려왔다.` });
  },
  crown(db, rs, own, data) {
    const floor = data.floors[own.run.floor];
    if (floor.kind !== 'crown' || own.floors.includes(floor.id)) return fail('여기에는 아무것도 없어요.');
    if (!giveItem(rs, floor.item)) return fail('더 이상 담을 수 없어요.');
    own.floors.push(floor.id);
    return { ok: true, kind: 'crown', slug: floor.item, qty: 1, noticeKo: '', textKo: `${withJosa(db.items[floor.item]?.nameKo || floor.item, '을', '를')} 발견했다! ${data.upKo}` };
  },
};

/**
 * One thing done inside: `read` (a sign), `pick`, `lap`, `corner` (true = around it), `search` (a wall), `push`, `down`, `crown`.
 * `{ ok, kind, textKo, noticeKo, slug?, qty? }`; `kind: 'out'` = swept out by the current after it.
 */
export function actRuins(db, rs, move, arg = null) {
  const own = ruinsOf(db, rs);
  if (!own.run || !Object.hasOwn(MOVES, move)) return fail('지금은 할 수 없어요.');
  return MOVES[move](db, rs, own, ruinsData(db), arg);
}

/** What a line means, read from the other end. Free; how to read is told only the first time. */
export function meaningOf(db, rs, i) {
  const data = ruinsData(db);
  const own = ruinsOf(db, rs);
  const text = data.texts[data.floors[own.run?.floor]?.signs[i]];
  if (!text || !own.run.heard.includes(data.floors[own.run.floor].signs[i])) return null;
  const first = !own.read;
  own.read = true;
  return { first, lines: text.read };
}

/** The way on without the riddle of this floor, called once it is paid for. No draw, no clock: it runs twice. */
export function skipRuins(db, rs) {
  const { run } = ruinsOf(db, rs);
  if (!run || run.open || ruinsData(db).floors[run.floor].kind === 'crown') return fail('건너뛸 것이 없어요.');
  run.lap = null;
  run.open = true;
  return { ok: true };
}
