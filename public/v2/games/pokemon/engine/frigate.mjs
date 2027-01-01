/**
 * The ship of the evil team, walked tile by tile on both visits: four switches, a password, or sixteen bridges, depending on the side of the story.
 * Pure, no DOM. Data: `db.facilities.plasmaFrigate` (boards, hints, passwords).
 *
 * Save: `rs.<region>.frigate = { seed, card, hints, switches, solved, run }`. What was found out stays: the card, the hints, the barriers that are
 * open. The bridges do not: whoever leaves the room, or starts over, finds them as at first (`resetOnReenter`). Some settings of the
 * bridges have no way on, but there is always one back to the door, so nobody is ever stuck.
 */
import { regionOf } from './region.mjs';
import { facilitiesOf } from './town_services.mjs';

export const DIRS = Object.freeze({ up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] });
const SIDE = { up: 'N', down: 'S', left: 'W', right: 'E' };
const BACK = { up: 'S', down: 'N', left: 'E', right: 'W' };
/** Heights that differ by this much are a cliff. */
const CLIFF = 2.5;
const BRIDGE = 5;
const PASSWORD = 'password';
const FIRST_BARRIER_ROW = 7;

const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v : []);
const fail = (reason) => ({ ok: false, reason });
const inRect = ([x, z, w, h], px, pz) => px >= x && px < x + w && pz >= z && pz < z + h;

export const frigateData = (db) => facilitiesOf(db)?.plasmaFrigate || null;

/* ---------------- save ---------------- */

function cornerOf(db, rs) {
  const { id } = regionOf(db);
  if (!isObj(rs[id])) rs[id] = {};
  if (!isObj(rs[id].frigate)) rs[id].frigate = {};
  const own = rs[id].frigate;
  own.seed = Math.max(0, Math.floor(Number(own.seed)) || 0);
  own.card = own.card === true;
  for (const key of ['hints', 'switches', 'solved']) own[key] = list(own[key]);
  if (!isObj(own.run)) own.run = null;
  return own;
}
export const frigateOf = cornerOf;

/** The visit that can be walked here: the later one where both share a place. Null = none. */
export function visitHere(db, rs, devMode = rs?.devMode === true) {
  const visits = frigateData(db)?.visits || {};
  return Object.keys(visits).reverse().find((n) => !rs?.currentFlyId && visits[n].stage === rs?.stageId && (devMode || rs.completedStages?.includes(visits[n].openAfter))) || null;
}
export const isFrigateSolved = (db, rs, visit) => cornerOf(db, rs).solved.includes(String(visit));
/** Something of this kind is asked for on the board of this visit. */
export function boardOf(db, rs, visit) {
  const { boards } = frigateData(db);
  return (boards[rs.variant] || Object.values(boards)[0])[visit];
}

const roomOf = (board, id) => board.rooms.find((r) => r.id === id);
const freshRun = (board, visit) => ({ visit, room: board.start[0], x: board.start[1], z: board.start[2], flipped: [], last: null });
function validRun(board, run, visit) {
  if (!isObj(run) || run.visit !== visit || !Array.isArray(run.flipped)) return false;
  const room = roomOf(board, run.room);
  return Boolean(room) && '.NSEWw'.includes(room.tiles[run.z]?.[run.x] ?? '#') || Boolean(room && panelAt(board, run, run.x, run.z));
}

/** Goes aboard, or on from where the save left off. The password is drawn the first time, and never again. */
export function enterFrigate(db, rs, visit, rng = Math.random) {
  const own = cornerOf(db, rs);
  if (!own.seed) own.seed = 1 + Math.floor(rng() * 1000000);
  const board = boardOf(db, rs, visit);
  if (!validRun(board, own.run, visit)) own.run = freshRun(board, visit);
  return own.run;
}
/** Back to the door, the bridges as at first. Hints, card and open barriers stay. */
export function resetFrigate(db, rs) {
  const own = cornerOf(db, rs);
  if (!own.run) return null;
  own.run = freshRun(boardOf(db, rs, own.run.visit), own.run.visit);
  return own.run;
}
export const leaveFrigate = (db, rs) => { cornerOf(db, rs).run = null; };

const noteOf = (run, what) => `${run.visit}:${what}`;
const isOpen = (own, run, what) => own.switches.includes(noteOf(run, what));
const answerOf = (db, own) => { const { passwords } = frigateData(db); return passwords[own.seed % passwords.length]; };

/* ---------------- the floor ---------------- */

const isUp = (run, panel) => (run.flipped.includes(panel.switch) ? !panel.start : panel.start);

/** Height of a bridge tile, null where there is none. */
function panelAt(board, run, x, z) {
  for (const panel of board.panels) {
    const up = isUp(run, panel);
    if (inRect(up ? panel.on : panel.off, x, z)) return { h: up ? BRIDGE : 0, up };
  }
  const merged = board.mergedOff.find(({ panels, cells }) => inRect(cells, x, z) && panels.every((n) => !isUp(run, board.panels.find((p) => p.n === n))));
  return merged ? { h: 0, up: false } : null;
}

/** Every barrier of the board: `{ id, room, z, x: [from, to] }`. */
function barriersOf(board) {
  const main = board.start[0];
  const rows = [...board.switches, ...board.barriers].filter((s) => s.row != null).map((s) => ({ id: s.id, room: main, z: s.row, x: board.barrierX || board.goal.x }));
  const p = board.password;
  return p ? [...rows, { id: PASSWORD, room: main, z: p.barrier?.z ?? FIRST_BARRIER_ROW, x: p.barrier?.x ?? board.barrierX }] : rows;
}

/** What one place of a room is: `{ ch, h, panel, person, device, switch, pad, warp, barrier }`. */
export function tileOf(db, rs, x, z) {
  const own = cornerOf(db, rs);
  const { run } = own;
  const board = boardOf(db, rs, run.visit);
  const room = roomOf(board, run.room);
  const main = run.room === board.start[0];
  const panel = main ? panelAt(board, run, x, z) : null;
  const ch = panel ? '.' : room.tiles[z]?.[x] ?? '#';
  const digit = room.h?.[z]?.[x];
  const person = room.people.find((p) => p[0] === x && p[1] === z) || null;
  const [dx, dz] = main ? board.password?.device || [] : [];
  const barrier = barriersOf(board).find((b) => b.room === run.room && b.z === z && x >= b.x[0] && x <= b.x[1] && !isOpen(own, run, b.id)) || null;
  return {
    ch, panel, person, barrier, device: dx === x && dz === z,
    h: panel ? panel.h : digit && digit !== '-' ? Number(digit) : 0,
    sw: main ? [...board.switches, ...board.barriers].find((s) => s.x === x && s.z === z) || null : null,
    pad: main ? board.pads.find((p) => p.x === x && p.z === z) || null : null,
    warp: room.warps.find((w) => w.x === x && w.z === z) || null,
  };
}

/* ---------------- moving ---------------- */

/** A wall, a railing or a cliff between two places. A door stands in the wall itself. */
const isBlocked = (here, next, dir) => !next.warp && (next.ch === '#' || next.ch === 'P' || here.ch === SIDE[dir] || next.ch === BACK[dir] || Math.abs(next.h - here.h) >= CLIFF);

const sameSpot = (p, room, [x, z]) => p[1] === x && p[2] === z && p[0] === room;
/** The hint of this person (0–4), or -1. The list names people by number on one board and by place on the other. */
function hintIndex(board, room, person) {
  return list(board.password?.hints).findIndex((h) => (Array.isArray(h) ? sameSpot(h, room, person) : h === person[2]));
}
const holdsCard = (board, room, person) => {
  const card = board.password?.card;
  return Array.isArray(card) ? sameSpot(card, room, person) : card === person[2] && card !== undefined;
};

function talk(db, rs, own, board, person) {
  const data = frigateData(db);
  if (board.password && holdsCard(board, own.run.room, person)) {
    const first = !own.card;
    own.card = true;
    if (first && db.items?.[data.card]) {
      rs.bag ??= {};
      rs.bag[data.card] = Math.max(1, Number(rs.bag[data.card]) || 0);
    }
    return { ok: true, kind: first ? 'card' : 'talk', textKo: first ? data.cardKo.join(' ') : data.cardKo.at(-1) };
  }
  const i = hintIndex(board, own.run.room, person);
  if (i < 0) return { ok: true, kind: 'talk', textKo: data.talkKo[person[2] % data.talkKo.length] };
  if (!own.hints.includes(String(i))) own.hints.push(String(i));
  return { ok: true, kind: 'hint', textKo: data.hints[own.seed % data.passwords.length][i] };
}
/** What was heard about the password so far, in that order. */
export const hintsHeard = (db, rs) => {
  const own = cornerOf(db, rs);
  const data = frigateData(db);
  return own.hints.map((i) => data.hints[own.seed % data.passwords.length][Number(i)]).filter(Boolean);
};

function solve(own, visit) {
  if (!own.solved.includes(visit)) own.solved.push(visit);
  own.run = null;
}

/**
 * One step: `{ ok, kind, textKo }`, `kind` = `step`, `turn` (a wall: nothing happened), `talk`, `hint`, `card`, `device` (the password may be typed),
 * `switch`, `stuck` (the switch stays down), `barrier`, `pad`, `room`, `out` (left the ship's room, everything as at first), `solved`.
 */
export function walkFrigate(db, rs, dir) {
  const own = cornerOf(db, rs);
  const { run } = own;
  if (!run || !DIRS[dir]) return fail('지금은 움직일 수 없어요.');
  const board = boardOf(db, rs, run.visit);
  const [dx, dz] = DIRS[dir];
  const here = tileOf(db, rs, run.x, run.z);
  const [x, z] = [run.x + dx, run.z + dz];
  const next = tileOf(db, rs, x, z);
  const wall = (textKo = '') => ({ ok: true, kind: 'turn', textKo });
  if (next.device) {
    if (isOpen(own, run, PASSWORD)) return wall('장치의 불이 켜져 있다.');
    return own.card ? { ok: true, kind: 'device', textKo: '카드를 대자 장치가 켜졌다! 패스워드를 입력하자.' } : wall('카드를 대는 곳이 있다. 카드가 있어야 할 것 같다.');
  }
  if (next.person && here.ch !== SIDE[dir]) return talk(db, rs, own, board, next.person);
  if (isBlocked(here, next, dir)) return wall();
  if (next.barrier) return wall('빛의 벽이 앞을 막고 있다!');
  if (next.warp && !next.warp.to && Object.keys(board.goal).length === 1) return wall('문이 열리지 않는다.');
  [run.x, run.z] = [x, z];
  if (next.warp) {
    if (!next.warp.to) {
      resetFrigate(db, rs);
      return { ok: true, kind: 'out', textKo: '방을 나갔다 돌아왔다. 다리가 처음 모습으로 돌아갔다.' };
    }
    const [room, tx, tz] = next.warp.to;
    Object.assign(run, { room, x: tx, z: tz });
    if (room === board.goal.room) {
      solve(own, run.visit);
      return { ok: true, kind: 'solved', textKo: '가장 안쪽 방에 도착했다!' };
    }
    return { ok: true, kind: 'room', textKo: '' };
  }
  if (next.pad) {
    [run.x, run.z] = next.pad.to;
    return { ok: true, kind: 'pad', textKo: '' };
  }
  if (next.sw?.row != null) {
    if (isOpen(own, run, next.sw.id)) return { ok: true, kind: 'step', textKo: '' };
    own.switches.push(noteOf(run, next.sw.id));
    const left = barriersOf(board).filter((b) => !isOpen(own, run, b.id)).length;
    return { ok: true, kind: 'barrier', textKo: left ? `빛의 벽 하나가 사라졌다! ${left}개 남았다.` : '빛의 벽이 모두 사라졌다!' };
  }
  if (next.sw) {
    if (run.last === next.sw.id) return { ok: true, kind: 'stuck', textKo: '스위치가 눌린 채로 있다. 다른 스위치를 먼저 밟아 보자.' };
    run.last = next.sw.id;
    run.flipped = run.flipped.includes(next.sw.id) ? run.flipped.filter((id) => id !== next.sw.id) : [...run.flipped, next.sw.id];
    return { ok: true, kind: 'switch', textKo: '둘레의 다리 네 개가 뒤집혔다!' };
  }
  if (board.goal.row === z && x >= board.goal.x[0] && x <= board.goal.x[1]) {
    solve(own, run.visit);
    return { ok: true, kind: 'solved', textKo: '가장 안쪽에 도착했다!' };
  }
  return { ok: true, kind: 'step', textKo: '' };
}

/** The five passwords to choose from; a wrong one costs nothing. */
export const passwordsOf = (db) => frigateData(db).passwords;
export function typePassword(db, rs, word) {
  const own = cornerOf(db, rs);
  const { run } = own;
  const board = run ? boardOf(db, rs, run.visit) : null;
  if (!board?.password || !own.card) return fail('카드가 있어야 입력할 수 있어요.');
  if (isOpen(own, run, PASSWORD)) return fail('이미 열렸어요.');
  if (String(word).trim() !== answerOf(db, own)) return { ok: true, right: false, textKo: '패스워드가 다르다. 아무 일도 일어나지 않았다.' };
  own.switches.push(noteOf(run, PASSWORD));
  return { ok: true, right: true, textKo: '패스워드가 맞았다! 빛의 벽이 사라졌다!' };
}

/** The way around, called once it is paid for. No draw, no clock: it runs twice. */
export function skipFrigate(db, rs, visit) {
  const own = cornerOf(db, rs);
  if (own.solved.includes(String(visit))) return fail('이미 지나간 곳이에요.');
  solve(own, String(visit));
  return { ok: true };
}

/** The room the player is in, for the screen: `nameOf(id)` tells where a door leads, `outside` = a door without a room behind it can be used. */
export function placeOf(db, rs) {
  const own = cornerOf(db, rs);
  const board = boardOf(db, rs, own.run.visit);
  const nameOf = (id) => {
    const i = board.rooms.findIndex((r) => r.id === id);
    if (id === board.goal.room && board.goal.row == null) return { nameKo: '가장 안쪽 방', mark: '끝' };
    return { nameKo: board.rooms[i].nameKo || `${i + 1}번 방`, mark: String(i + 1) };
  };
  return {
    id: own.run.room, ...nameOf(own.run.room), nameOf, outside: Object.keys(board.goal).length > 1, card: own.card && Boolean(board.password),
    left: barriersOf(board).filter((b) => !isOpen(own, own.run, b.id)).length,
  };
}

const REACH = 8;
/** The steps to a place in sight, around everything that does something when it is stepped on. Empty = no way there. */
export function pathFrigate(db, rs, [tx, tz]) {
  const { run } = cornerOf(db, rs);
  if (!run || Math.abs(tx - run.x) > REACH || Math.abs(tz - run.z) > REACH) return [];
  const seen = new Set([`${run.x},${run.z}`]);
  const queue = [{ x: run.x, z: run.z, tile: tileOf(db, rs, run.x, run.z), path: [] }];
  while (queue.length) {
    const { x, z, tile, path } = queue.shift();
    for (const [dir, [dx, dz]] of Object.entries(DIRS)) {
      const [nx, nz] = [x + dx, z + dz];
      const key = `${nx},${nz}`;
      if (seen.has(key) || Math.abs(nx - run.x) > REACH || Math.abs(nz - run.z) > REACH) continue;
      const next = tileOf(db, rs, nx, nz);
      const isTarget = nx === tx && nz === tz;
      const meets = isTarget && (next.device || (next.person && tile.ch !== SIDE[dir]));
      if (!meets && isBlocked(tile, next, dir)) continue;
      if (isTarget) return [...path, dir];
      if (next.device || next.person || next.warp || next.pad || next.sw || next.barrier) continue;
      seen.add(key);
      queue.push({ x: nx, z: nz, tile: next, path: [...path, dir] });
    }
  }
  return [];
}
