/**
 * The puzzles inside the Gyms, as the originals play them: `db.gym_puzzles.gyms[stageId]` holds the floor, the people and the machinery,
 * this holds the rules. Pure ES module, no DOM.
 *
 * Kinds: `clock` (hands of a flower clock are the bridge), `dark_doors` (a lit mark on the floor names the right door), `bags_tires`
 * (punching bags on rails knock tires down), `water_levels` (three buttons, three heights of water), `moving_platforms` (lifts between
 * floors), `ice_snowballs` (ice, slopes and snowballs), `rotating_gears` (bridges on gears), `web_carts` (carts on threads, levers change
 * their ways), `invisible_floor` (a way in the dark with holes beside it: only what was stepped on is seen), `waterfall_winch` (the leader hears
 * nothing before the water is stopped), `ice_blocks` (ice and blocks that slide on it), `lava_platforms` (rafts that drive and turn): their
 * machinery is in engine/gym_machines.mjs. `trash_cans` (two switches in two cans side by side), `cut_trees` (small trees in the way), `warp_rooms`
 * (panels that lead from room to room), `invisible_walls` (a wall is seen once somebody walked into it), `quiz_doors` (a question at every door),
 * `spin_tiles` (arrows that carry whoever steps on them): theirs is in engine/gym_locks.mjs. Eight more (`museum_paths`, `lit_floor`, `colour_fences`,
 * `floor_holes`, `ability_doors`, `turnstiles`, `arrow_switches`, `thin_ice`) with their tiles: engine/gym_floors.mjs. A new kind adds no branch here:
 * it registers a handler (engine/gym_registry.mjs), which is asked first.
 *
 * Heights are counted in half tiles. `tiles`: `#` closed, `.` floor, `i` ice, `=` / `|` a way that is closed north and south / east and west,
 * `D` floor the water can cover, `H` `M` `L` ways only for who stands at the low / middle / high water, `w` the mat at the door, `n` a doorway,
 * `N` `S` `E` `W` a rail on that side of the tile, `~` lava (only a raft on it can be walked on), `x` a wall nobody sees, `<` `>` `^` `v` `o` arrows and
 * where they let go, `P` a tile somebody of the Gym stands on and nobody else can.
 * A board in the save: `{ room, x, z, h, dir, n }` and what its kind needs. `n` counts the presses: people look around by it.
 */
import { arriveOnFloor, fitsFloor, floorThing, isFloorKind, newFloor, outsideFloor, pushedGate, rideFrom, shutByFloor, turnGate } from './gym_floors.mjs';
import { cartAt, isStuck, leverAt, pushBlock, raftAt, rideCart, workRaft } from './gym_machines.mjs';
import { ARROWS, gateAt, hideSwitches, isGateOpen, quizAt, searchCan } from './gym_locks.mjs';
import { gymKindOf } from './gym_registry.mjs';
import './gym_kind_directed_rides.mjs';
import './gym_kind_wind_gusts.mjs';
import './gym_kind_lily_pads.mjs';
import { isBeaten, passBeaten } from './trainers.mjs';

export const GYM_SKIP_COST = 3;
/** Why speed mode waits. */
export const GYM_PUZZLE_KO = '체육관 퍼즐을 풀면 이어서 나아가요';
export const DIRS = Object.freeze({ u: [0, -1], d: [0, 1], l: [-1, 0], r: [1, 0] });
export const BACK = Object.freeze({ u: 'd', d: 'u', l: 'r', r: 'l' });
/** From this difference on (1.25 tiles) nobody gets up or down. */
const CLIFF = 2.5;
const MAX_SPEED = 3;
const LEVEL_NEEDED = { H: 0, M: 4, L: 8 };
const RAIL = { u: 'N', d: 'S', l: 'W', r: 'E' };
/** No floor is longer or wider. */
const FAR = 127;

/* ---------------- the save ---------------- */

const whole = (v, max = 1e9) => (Number.isInteger(v) && v >= 0 && v <= max ? v : null);
const ids = (list) => [...new Set((Array.isArray(list) ? list : []).filter((id) => typeof id === 'string' && id))];

/** A tile as one number of the save. */
const tileNo = (x, z) => z * (FAR + 1) + x;

function normalizeBoard(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.room !== 'string' || !DIRS[raw.dir]) return null;
  const x = whole(raw.x, FAR);
  const z = whole(raw.z, FAR);
  if (x == null || z == null) return null;
  const board = { room: raw.room, x, z, h: Number.isFinite(raw.h) ? raw.h : 0, dir: raw.dir, n: whole(raw.n) ?? 0 };
  for (const key of ['broken', 'gone', 'lifts', 'level', 'rot', 'door', 'flip', 'winch', 'stuck', 'locks', 'tried', 'cut', 'open', 'turns']) if (whole(raw[key]) != null) board[key] = raw[key];
  const spots = (list, size) => Array.isArray(list) && list.every((p) => Array.isArray(p) && p.length === size && p.slice(0, 2).every((v) => whole(v, FAR) != null));
  const numbers = (list, max) => Array.isArray(list) && list.every((v) => whole(v, max) != null);
  if (spots(raw.bags, 2)) board.bags = raw.bags.map((p) => [...p]);
  if (spots([raw.clue], 2)) board.clue = [...raw.clue];
  if (spots(raw.blocks, 2)) board.blocks = raw.blocks.map((p) => [...p]);
  if (spots(raw.rafts, 3) && numbers(raw.rafts.map((p) => p[2]), 3)) board.rafts = raw.rafts.map((p) => [...p]);
  if (numbers(raw.carts, FAR)) board.carts = [...raw.carts];
  for (const key of ['lit', 'seen', 'cracks']) if (numbers(raw[key], tileNo(FAR, FAR))) board[key] = [...new Set(raw[key])];
  if (numbers(raw.cans, 30) && raw.cans.length === 2) board.cans = [...raw.cans];
  if (raw.folk && typeof raw.folk === 'object') {
    const folk = Object.entries(raw.folk).filter(([id, p]) => id && spots([p], 3) && DIRS[p[2]]);
    if (folk.length) board.folk = Object.fromEntries(folk.map(([id, p]) => [id, [...p]]));
  }
  return board;
}

/** `gymPuzzle`: the boards left half-way, the Gyms solved, and which of those were passed for points. */
export function normalizeGymPuzzle(raw) {
  const boards = Object.entries(raw?.boards && typeof raw.boards === 'object' ? raw.boards : {}).map(([id, board]) => [id, normalizeBoard(board)]);
  return { boards: Object.fromEntries(boards.filter(([, board]) => board)), solved: ids(raw?.solved), skipped: ids(raw?.skipped) };
}

export const gymPuzzleOf = (db, stageId) => db?.gym_puzzles?.gyms?.[stageId] || null;
/** Gyms whose puzzle had a window of its own before: whoever solved it there is done with it. */
const SOLVED_BEFORE = { kt05_vermilion_gym: 'vermilion_trash', kt09_saffron_gym: 'saffron_warp' };
export const isGymPuzzleSolved = (rs, stageId) => rs?.gymPuzzle?.solved?.includes(stageId) === true
  || (Object.hasOwn(SOLVED_BEFORE, stageId || '') && rs?.kantoPuzzle?.solved?.includes?.(SOLVED_BEFORE[stageId]) === true);

/** Is the player inside a Gym whose puzzle is still open? Its story lines come first, a battle too. */
export function gymPuzzleOpen(db, rs) {
  const id = rs?.stageId;
  if (!gymPuzzleOf(db, id) || rs.currentFlyId || rs.completedStages?.includes(id) || isGymPuzzleSolved(rs, id)) return false;
  const prog = rs.stageProgress || {};
  if (prog.outsideGym || prog.bossDone || (rs.activeBattle && !rs.activeBattle.outcome)) return false;
  const stage = db.story.stages.find((s) => s.id === id);
  const read = prog.dialogueIdx || 0;
  // Where the lines end at the Gym's own door (the leader was called back to it), the player has to walk in first.
  return Boolean(stage) && read >= (stage.dialogues?.length || 0) && !stage.visits?.some((v) => v.at === read && prog.enteredAt !== v.at);
}

/** Ids of the people of this Gym who were beaten already, in the story's order or on the board. */
export function gymBeaten(stage, rs) {
  const own = stage?.trainers || [];
  const before = rs?.stageId === stage?.id ? rs.stageProgress?.trainerIdx || 0 : 0;
  return new Set([...own.slice(0, before), ...[...own, ...(stage?.extraTrainers || [])].filter((t) => isBeaten(rs, t))].map((t) => t.id));
}

const partOf = (rs) => { rs.gymPuzzle = normalizeGymPuzzle(rs.gymPuzzle); return rs.gymPuzzle; };

/** The board of the Gym the player is in, made when it is not there (or no longer fits the floor). */
export function gymBoard(db, rs, stageId, rng = Math.random) {
  const def = gymPuzzleOf(db, stageId);
  const part = partOf(rs);
  if (!fits(def, part.boards[stageId])) part.boards[stageId] = newBoard(def, rng);
  return part.boards[stageId];
}

export function resetGymBoard(db, rs, stageId, rng = Math.random) {
  const part = partOf(rs);
  part.boards[stageId] = freshBoard(gymPuzzleOf(db, stageId), part.boards[stageId], rng);
  return part.boards[stageId];
}

/** Out of the Gym: the player will come in at its door again. What was opened for good stays open. */
export function leaveGymBoard(db, rs, stageId, rng = Math.random) {
  const def = gymPuzzleOf(db, stageId);
  const { boards } = partOf(rs);
  if (isFloorKind(def?.kind) && fits(def, boards[stageId])) boards[stageId] = outsideFloor(def, boards[stageId], newBoard(def, rng));
}

/**
 * Two leaders are beaten one after the other: whoever was out of the Gym between them (lost to the second, walked out) begins with the first again.
 * Returns whether something changed.
 */
export function pairAgain(db, rs) {
  const { partner, trainers } = gymPuzzleOf(db, rs?.stageId) || {};
  const prog = rs?.stageProgress;
  if (!partner || !prog?.outsideGym || prog.bossDone) return false;
  const first = db.story.stages.find((s) => s.id === rs.stageId).trainers.filter((t) => trainers.some((o) => o.id === t.id)).length;
  if (!((prog.trainerIdx || 0) > first)) return false;
  prog.trainerIdx = first;
  return true;
}

/** The leader was reached (`skipped`: paid instead, and the trainers of the story still step up one by one). */
export function solveGymPuzzle(db, rs, stageId, { skipped = false } = {}) {
  const part = partOf(rs);
  const stage = db.story.stages.find((s) => s.id === stageId);
  if (!part.solved.includes(stageId)) part.solved.push(stageId);
  if (skipped && !part.skipped.includes(stageId)) part.skipped.push(stageId);
  delete part.boards[stageId];
  if (rs.stageId !== stageId) return;
  if (skipped) passBeaten(stage, rs);
  else {
    // Two leaders: the first of them is no trainer of the board, but the last one of the story, and comes before the second.
    const { partner, trainers } = gymPuzzleOf(db, stageId);
    const next = partner ? stage.trainers.filter((t) => trainers.some((o) => o.id === t.id)).length : stage.trainers.length;
    Object.assign(rs.stageProgress, { trainerIdx: next, puzzleReachedBoss: true });
  }
}

/* ---------------- the board ---------------- */

export const roomOf = (def, id) => def.rooms.find((r) => r.id === id);
const at = (rows, x, z) => rows?.[z]?.[x];
export const tileAt = (room, x, z) => at(room.tiles, x, z) ?? '#';
const heightIn = (rows, x, z) => { const c = at(rows, x, z); return c == null || c === '-' ? null : parseInt(c, 36); };
const bit = (mask, i) => Boolean(((mask || 0) >> i) & 1);
export const waterHeight = (def, board) => (def.water ? def.water.levels[board.level] : null);

/** Where somebody at height `h` gets to stand on this tile: `{ h, wet }`, `wet` = on the water. Null = nothing to stand on. */
export function landOn(def, board, room, x, z, h = 0) {
  if (!room.h) return { h: 0, wet: false };
  const layers = [heightIn(room.h, x, z), heightIn(room.h2, x, z)].filter((v) => v != null);
  const near = layers.length ? layers.reduce((a, b) => (Math.abs(b - h) < Math.abs(a - h) ? b : a)) : null;
  const water = def.water;
  if (water && x >= water.x0 && x <= water.x1 && z >= water.z0 && z <= water.z1) {
    const top = water.levels[board.level];
    if (near == null || (top > near && Math.abs(near - h) > Math.abs(top - h))) return { h: top, wet: true };
  }
  return near == null ? null : { h: near, wet: false };
}

/** Is this tile a hole in the dark? */
export const isHole = (def, x, z) => Boolean(def.falls?.some(([a, b, w, d]) => x >= a && x < a + w && z >= b && z < b + d));
/** Can this tile of a dark way be seen for good: the bright parts of the floor, and whatever was stepped on. Everywhere else all is known. */
export const isKnown = (def, board, x, z) => !def.falls || def.bright.some(([a, b, c, d]) => x >= a && x <= c && z >= b && z <= d) || board.lit.includes(tileNo(x, z));
/** What was found out on the floor: walls somebody walked into, panels somebody stood on. */
export const isSeen = (board, x, z) => Boolean(board.seen?.includes(tileNo(x, z)));
const markSeen = (board, x, z) => { const no = tileNo(x, z); const fresh = !board.seen.includes(no); if (fresh) board.seen.push(no); return fresh; };
/** Does the leader hear nobody yet? */
export const isDeaf = (def, board) => Boolean(def.winch) && !board.winch;

/** How many of the clock's trainers are beaten: the hands stand accordingly. */
export const clockStage = (def, beaten) => def.clock.order.filter((id) => beaten.has(id)).length;

function clockShut(def, stage, x, z) {
  const { x0, z0, maps, fountain, fountainZ, fountainX0 } = def.clock;
  if (at(maps[stage], x - x0, z - z0) === '#') return true;
  return z === fountainZ && at([fountain[stage]], x - fountainX0, 0) === '#';
}

const gearShut = (room, rot, px, pz) => room.shut[rot].some((i) => {
  const [x, z, w, d] = room.regions[i];
  return px >= x && px < x + w && pz >= z && pz < z + d;
});

/** The end of a lift on this tile: `{ i, here }`. */
export function liftOn(def, board, roomId, x, z) {
  for (const [i, lift] of (def.lifts || []).entries()) {
    for (const [side, end] of [[false, lift.a], [true, lift.b]]) {
      if (end[0] === roomId && end[1] === x && end[2] === z) return { i, here: bit(board.lifts, i) === side };
    }
  }
  return null;
}

/** Closed by the floor itself for somebody at height `h` who comes in direction `dir`. */
export function shutFloor(def, board, room, x, z, h, dir, beaten) {
  const tile = tileAt(room, x, z);
  const land = landOn(def, board, room, x, z, h);
  if (!land || Math.abs(land.h - h) >= CLIFF) return true;
  if (def.clock && clockShut(def, clockStage(def, beaten), x, z)) return true;
  if (LEVEL_NEEDED[tile] != null && h !== LEVEL_NEEDED[tile]) return true;
  if (room.shut && gearShut(room, board.rot, x, z)) return true;
  if (tile === 'x' || tile === 'P' || (tile === 'D' && land.wet)) return true;
  if (tile === '#') { const gate = gateAt(def, x, z); return gate < 0 || !isGateOpen(def, board, gate, beaten); }
  if (tile === '~' && !raftAt(board, x, z)) return true;
  if (tile === RAIL[BACK[dir]] || tileAt(room, x - DIRS[dir][0], z - DIRS[dir][1]) === RAIL[dir]) return true;
  if (liftOn(def, board, room.id, x, z)?.here === false || shutByFloor(def, board, room, x, z, dir, beaten)) return true;
  const side = dir === 'u' || dir === 'd' ? '=' : '|';
  const [dx, dz] = DIRS[dir];
  return tile === side || tileAt(room, x - dx, z - dz) === side;
}

const turnOf = (id) => [...id].reduce((sum, c) => sum + c.charCodeAt(0), 0);
/** `{ x, z, dir }` of somebody now: whoever looks around turns with every second press, whoever walks around is in `folk`. */
export function personAt(def, board, person) {
  const roamer = board.folk?.[person.id];
  if (roamer) return { x: roamer[0], z: roamer[1], dir: roamer[2] };
  return { x: person.x, z: person.z, dir: person.dirs[(turnOf(person.id) + (board.n >> 1)) % person.dirs.length] };
}

/** What stands on a tile: `{ kind, i | person }`, or null. */
export function thingAt(def, board, x, z, roomId = board.room) {
  const { leader, guide } = def;
  if (leader.room === roomId && leader.x === x && leader.z === z) return { kind: 'leader' };
  if (guide?.room === roomId && guide.x === x && guide.z === z) return { kind: 'guide' };
  const person = def.trainers.find((t) => { const p = t.room === roomId && personAt(def, board, t); return p && p.x === x && p.z === z; });
  if (person) return { kind: 'trainer', person };
  const spot = (list, gone = 0) => (list || []).findIndex(([a, b], i) => a === x && b === z && !bit(gone, i));
  const own = board.room === roomId ? board.blocks : null;
  const winch = def.winch && [[def.winch.x, def.winch.z]];
  for (const [kind, i] of [['snowball', spot(def.snowballs, board.broken)], ['tire', spot(def.tires, board.gone)], ['bag', spot(board.bags)], ['block', spot(own)], ['winch', spot(winch)], ['lever', leverAt(def, x, z)],
    ['can', spot(def.cans)], ['tree', spot(def.cut, board.cut)], ['quiz', quizAt(def, x, z)]]) if (i >= 0) return { kind, i };
  return floorThing(def, x, z, roomId);
}

function rollDoor(room, board, rng) {
  delete board.door;
  delete board.clue;
  if (!room.doors) return;
  board.door = Math.floor(rng() * room.doors.length);
  const free = room.clue.flatMap((row, z) => [...row].flatMap((c, x) => (c === 'x' ? [[x, z]] : [])));
  board.clue = free[Math.floor(rng() * free.length)];
}

function enterRoom(def, board, { room: id, x, z, dir, rot }, rng) {
  const room = roomOf(def, id);
  Object.assign(board, { room: id, x, z, dir });
  board.h = landOn(def, board, room, x, z, 0)?.h ?? 0;
  if (def.kind === 'rotating_gears') board.rot = rot || 0;
  delete board.folk;
  if (def.kind === 'ice_blocks') Object.assign(board, { blocks: (room.blocks || []).map((p) => [...p]), stuck: 0 });
  const roamers = def.trainers.filter((t) => t.room === id && (t.roam || t.pace));
  if (roamers.length) board.folk = Object.fromEntries(roamers.map((t) => [t.id, [t.x, t.z, t.dirs[0]]]));
  if (def.kind === 'dark_doors') rollDoor(room, board, rng);
}

export function newBoard(def, rng = Math.random) {
  const own = gymKindOf(def.kind)?.newBoard?.(def, rng);
  if (own != null) return own;
  const board = { room: '', x: 0, z: 0, h: 0, dir: 'u', n: 0 };
  if (def.water) board.level = def.water.start;
  if (def.snowballs) board.broken = 0;
  if (def.tires) Object.assign(board, { gone: 0, bags: def.bags.map((p) => [...p]) });
  if (def.lifts) board.lifts = def.lifts.reduce((mask, lift, i) => (lift.atB ? mask | (1 << i) : mask), 0);
  if (def.carts) Object.assign(board, { carts: [...def.carts.start], flip: 0 });
  if (def.winch) board.winch = 0;
  if (def.falls) board.lit = [];
  if (def.rafts) board.rafts = def.rafts.map(([x, z, rot]) => [x, z, rot]);
  if (def.cans) Object.assign(board, { cans: hideSwitches(def, rng), locks: 0, tried: 0 });
  if (def.cut) board.cut = 0;
  if (def.quiz) board.open = 0;
  if (hidesFloor(def)) board.seen = [];
  Object.assign(board, newFloor(def));
  enterRoom(def, board, def.start, rng);
  return board;
}

const hidesFloor = (def) => Boolean(def.warps) || def.kind === 'invisible_walls';

/** The board from the beginning again: where every room is a puzzle of its own, from the door of the room the player is in. */
export function freshBoard(def, board, rng = Math.random) {
  const own = gymKindOf(def.kind)?.freshBoard?.(def, board, rng);
  if (own != null) return own;
  const room = def.kind === 'ice_blocks' && board && roomOf(def, board.room);
  if (!room?.back) return newBoard(def, rng);
  const next = newBoard(def, rng);
  enterRoom(def, next, { room: room.id, x: room.back.x, z: room.back.z, dir: 'u' }, rng);
  return next;
}

/** Can the player stand where the save says? The kind's own parts have to be there as well. */
function fits(def, board) {
  const room = board && roomOf(def, board.room);
  const under = room ? tileAt(room, board.x, board.z) : '#';
  if (!room || under === 'x' || under === 'P' || (under === '#' && gateAt(def, board.x, board.z) < 0) || (under === '~' && !raftAt(board, board.x, board.z))) return false;
  const own = { level: def.water, broken: def.snowballs, gone: def.tires, bags: def.tires, lifts: def.lifts, rot: room.shut, door: room.doors, clue: room.doors,
    carts: def.carts, flip: def.carts, winch: def.winch, lit: def.falls, rafts: def.rafts, blocks: def.kind === 'ice_blocks', stuck: def.kind === 'ice_blocks',
    cans: def.cans, locks: def.cans, tried: def.cans, cut: def.cut, open: def.quiz, seen: hidesFloor(def) };
  if (Object.entries(own).some(([key, wanted]) => wanted && board[key] == null) || !fitsFloor(def, board)) return false;
  return (!def.water || board.level < def.water.levels.length) && (!room.shut || board.rot < 4) && (!def.tires || board.bags.length === def.bags.length)
    && (!room.doors || board.door < room.doors.length) && (!def.carts || (board.flip < 4 && board.carts.length === def.carts.start.length && board.carts.every((s) => s < def.carts.stops.length)))
    && (!def.cans || (board.locks <= 2 && board.cans.every((i) => i < def.cans.length))) && (!def.rafts || board.rafts.length === def.rafts.length) && (def.kind !== 'ice_blocks' || board.blocks.length === (room.blocks || []).length);
}

/* ---------------- moving ---------------- */

/** The same number for the same press and person: people wander, but a board plays the same way again. */
function dice(n, salt) {
  let v = Math.imul(n + 1, 2654435761) ^ Math.imul(salt + 7, 1597334677);
  v = Math.imul(v ^ (v >>> 15), 2246822519);
  return (v ^ (v >>> 13)) >>> 0;
}

function walkAround(def, board, beaten) {
  const room = roomOf(def, board.room);
  for (const t of def.trainers) {
    const spot = board.folk?.[t.id];
    if (!spot || t.room !== board.room) continue;
    if (t.pace) { // to and fro, turning where the range or the floor ends
      for (const dir of [spot[2], BACK[spot[2]]]) {
        const [x, z] = [spot[0] + DIRS[dir][0], spot[1] + DIRS[dir][1]];
        spot[2] = dir;
        if (Math.abs(x - t.x) > t.pace[0] || Math.abs(z - t.z) > t.pace[1] || (x === board.x && z === board.z) || thingAt(def, board, x, z)
          || shutFloor(def, board, room, x, z, landOn(def, board, room, spot[0], spot[1], 0)?.h ?? 0, dir, beaten)) continue;
        [spot[0], spot[1]] = [x, z];
        break;
      }
      continue;
    }
    const roll = dice(board.n, turnOf(t.id));
    if (roll % 3 === 0) continue; // stands still for once
    const dir = 'udlr'[(roll >>> 4) % 4];
    const [x, z] = [spot[0] + DIRS[dir][0], spot[1] + DIRS[dir][1]];
    spot[2] = dir;
    const far = Math.abs(x - t.x) > t.roam[0] || Math.abs(z - t.z) > t.roam[1];
    if (far || tileAt(room, x, z) !== '.' || (x === board.x && z === board.z) || thingAt(def, board, x, z) || shutFloor(def, board, room, x, z, 0, dir, beaten)) continue;
    spot[0] = x;
    spot[1] = z;
  }
}

/** Whoever has the player in sight: along their look, as far as they see, with nothing between. In the dark whoever the torch falls on, too. In a Gym already won (`beaten.calm`) nobody looks out. */
export function spottedBy(def, board, beaten) {
  if (beaten.calm) return null;
  const room = roomOf(def, board.room);
  const sees = (x, z, dir, reach, tx, tz, h) => {
    for (let i = 0; i < reach; i += 1) {
      x += DIRS[dir][0];
      z += DIRS[dir][1];
      if (x === tx && z === tz) return true;
      if (thingAt(def, board, x, z) || shutFloor(def, board, room, x, z, h, dir, beaten)) return false;
    }
    return false;
  };
  for (const t of def.trainers) {
    if (t.room !== board.room || beaten.has(t.id)) continue;
    const spot = personAt(def, board, t);
    // Some do not look round but wait for a step onto their tiles.
    if (t.trigger?.some(([x, z]) => x === board.x && z === board.z)) return { id: t.id, dir: spot.dir, x: spot.x, z: spot.z };
    const h = landOn(def, board, room, spot.x, spot.z, board.h)?.h ?? 0;
    if (Math.abs(h - board.h) >= 2) continue;
    if (sees(spot.x, spot.z, spot.dir, t.sight, board.x, board.z, h)) return { id: t.id, dir: spot.dir, x: spot.x, z: spot.z };
    if (def.spot && sees(board.x, board.z, board.dir, def.spot, spot.x, spot.z, h)) return { id: t.id, dir: BACK[board.dir], x: spot.x, z: spot.z };
  }
  return null;
}

/** One plain step for a kind that goes on with it by rules of its own: its frame, or null (and the board as it was) where the floor is shut or somebody stands. */
export function plainStep(def, board, dir, beaten) {
  const [x, z] = [board.x + DIRS[dir][0], board.z + DIRS[dir][1]];
  const room = roomOf(def, board.room);
  if (thingAt(def, board, x, z) || shutFloor(def, board, room, x, z, board.h, dir, beaten)) return null;
  const from = { x: board.x, z: board.z, h: board.h };
  Object.assign(board, { x, z, h: landOn(def, board, room, x, z, board.h).h, dir, n: board.n + 1 });
  return { type: 'step', from, x, z, h: board.h, dir, speed: 0 };
}

/**
 * One press of a direction. Changes `board` and tells what happened, in order: `{ frames, meet, boss, leave }`. `frames` are `step`, `slide`,
 * `back` (the ice slid the player back), `jump`, `bump`, `break`, `bag`, `water`, `gears`, `lift`, `door`, `ride`, `raft`, `push`, `fall`, `spin`,
 * `glide`, `turnstile`, `fence`, `crack`, `freeze`, `stairs`;
 * `meet` = the trainer who wants to
 * battle now, `boss` = the leader was reached, `leave` = out of the Gym's door.
 */
export function moveGym(def, board, dir, { beaten = new Set(), rng = Math.random } = {}) {
  const own = gymKindOf(def.kind)?.moveGym?.(def, board, dir, { beaten, rng });
  if (own != null) return own;
  const res = { frames: [], meet: null, boss: false, leave: false };
  const { frames } = res;
  const [dx, dz] = DIRS[dir];
  const here = () => roomOf(def, board.room);
  board.dir = dir;
  board.n += 1;
  walkAround(def, board, beaten);
  const ahead = thingAt(def, board, board.x + dx, board.z + dz);
  if (ahead?.kind === 'leader') {
    if (!isDeaf(def, board)) return { ...res, boss: true };
    frames.push({ type: 'bump', dir, on: 'deaf' });
    return res;
  }
  if (ahead?.kind === 'bag') {
    frames.push(hitBag(def, board, ahead.i, dir));
    return res;
  }
  const jump = def.clock?.jumps[clockStage(def, beaten)];
  const jumps = jump && jump[0] === board.x + dx && jump[1] === board.z + dz && jump[2].includes(dir);

  const go = (type, way, far = 1) => {
    const from = { x: board.x, z: board.z, h: board.h };
    board.x += DIRS[way][0] * far;
    board.z += DIRS[way][1] * far;
    board.h = landOn(def, board, here(), board.x, board.z, board.h)?.h ?? board.h;
    frames.push({ type, from, x: board.x, z: board.z, h: board.h, dir, speed });
    return seen();
  };
  const seen = () => { const who = spottedBy(def, board, beaten); if (who) res.meet = who; return Boolean(who); };
  const shut = (way) => {
    const [x, z] = [board.x + DIRS[way][0], board.z + DIRS[way][1]];
    if (shutFloor(def, board, here(), x, z, board.h, way, beaten)) return true;
    const thing = thingAt(def, board, x, z);
    if (thing?.kind !== 'snowball' || speed < 1) return Boolean(thing);
    board.broken |= 1 << thing.i; // fast enough: the snowball falls apart and the player slides on
    frames.push({ type: 'break', i: thing.i, x, z, speed });
    return false;
  };

  let speed = 0;
  if (!jumps && shut(dir)) {
    const { start } = def;
    // Out of the second dark room the way leads back to the first; the leader's room has none.
    const back = backOf(here(), board.x) || (here().doors && board.room !== start.room ? { room: start.room, to: [start.x, start.z, start.dir] } : null);
    const onMat = dir === 'd' && tileAt(here(), board.x, board.z) === 'w';
    if (onMat && board.room === start.room) return { ...res, leave: true };
    if (onMat && back) {
      changeRoom(def, board, { room: back.room, x: back.to[0], z: back.to[1], dir: back.to[2], rot: back.rot }, 'back', frames, rng);
      return res;
    }
    const [x, z] = [board.x + dx, board.z + dz];
    const glass = tileAt(here(), x, z) === 'x' && { on: 'glass', x, z, fresh: markSeen(board, x, z) };
    frames.push({ type: 'bump', dir, ...(ahead?.kind === 'trainer' ? { id: ahead.person.id } : { on: ahead?.kind }), ...glass });
    seen();
    return res;
  }
  const push = def.posts ? pushedGate(def, board, here(), board.x + dx, board.z + dz, dir) : null;
  if (push && !push.by) {
    frames.push({ type: 'bump', dir, on: 'arm', i: push.i });
    seen();
    return res;
  }
  if (push) frames.push(turnGate(board, push));
  if (go(jumps ? 'jump' : 'step', dir, jumps ? 2 : 1)) return res;

  while (tileAt(here(), board.x, board.z) === 'i') {
    const slope = at(here().up, board.x, board.z);
    const change = slope === dir ? -1 : slope === BACK[dir] ? 1 : 0;
    const closed = shut(dir);
    if (closed && change >= 0) {
      const block = thingAt(def, board, board.x + dx, board.z + dz);
      if (block?.kind === 'block' && !isStuck(board, block.i)) {
        frames.push(pushBlock(board, block.i, [dx, dz], { ice: (x, z) => tileAt(here(), x, z) === 'i', thing: (x, z) => thingAt(def, board, x, z) }));
      }
      break;
    }
    if (closed || speed + change < 0) {
      speed = 0;
      if (!shut(BACK[dir])) go('back', BACK[dir]);
      break;
    }
    speed = Math.min(MAX_SPEED, speed + change);
    if (go('slide', dir)) return res;
  }
  speed = 0;
  if (def.kind === 'arrow_switches') {
    const ride = rideFrom(def, board, here(), board.x, board.z, (x, z, way) => tileAt(here(), x, z) === '#' || Boolean(thingAt(def, board, x, z)));
    for (const [i, step] of ride.entries()) {
      const stop = go('glide', step.dir);
      Object.assign(frames.at(-1), { dir: step.dir, i, of: ride.length });
      board.dir = step.dir;
      if (stop) return res;
    }
  } else for (let way = ARROWS[tileAt(here(), board.x, board.z)]; way && !shut(way);) {
    if (go('spin', way)) return res;
    const tile = tileAt(here(), board.x, board.z);
    if (tile === 'o') break;
    way = ARROWS[tile] || way;
  }
  if (res.meet) return res;
  arrive(def, board, res, rng);
  seen();
  return res;
}

function changeRoom(def, board, to, why, frames, rng, more = {}) {
  const from = { room: board.room, x: board.x, z: board.z };
  enterRoom(def, board, to, rng);
  frames.push({ type: 'door', why, from, ...more });
}

/** The way out of a room at its lower edge: one for the whole room, or one below each door it was entered by. */
export const backOf = (room, x) => room.back || room.backs?.find((b) => b.xs.includes(x)) || null;

/** Round and round on the spot, and back near the door. */
function sendBack(board, [x, z, dir], why, frames) {
  const from = { x: board.x, z: board.z };
  Object.assign(board, { x, z, dir });
  frames.push({ type: 'fall', why, from, x, z, dir });
}

/** What the tile under the player sets off. */
function arrive(def, board, { frames }, rng) {
  const room = roomOf(def, board.room);
  const on = arriveOnFloor(def, board, room);
  frames.push(...on.frames);
  if (on.go) { changeRoom(def, board, on.go, on.go.why, frames, rng, on.go.signKo ? { signKo: on.go.signKo } : {}); return; }
  const cart = def.carts && cartAt(def, board, board.x, board.z);
  if (cart?.route) frames.push(rideCart(def, board, cart));
  const raft = def.rafts && raftAt(board, board.x, board.z);
  if (raft && raft.part !== 'deck') frames.push(workRaft(def, board, raft, (x, z) => tileAt(room, x, z) === '~'));
  if (isHole(def, board.x, board.z)) sendBack(board, def.fallTo, 'fall', frames);
  else if (def.falls && !isKnown(def, board, board.x, board.z)) board.lit.push(tileNo(board.x, board.z));
  const warp = def.warps?.find(([x, z]) => x === board.x && z === board.z);
  if (warp) {
    markSeen(board, warp[0], warp[1]);
    markSeen(board, warp[2], warp[3]);
    sendBack(board, [warp[2], warp[3], 'd'], 'warp', frames);
  }
  if (def.pads?.some(([x, z]) => x === board.x && z === board.z)) sendBack(board, def.padTo, 'pad', frames);
  const button = room.buttons?.find(([x, z]) => x === board.x && z === board.z) || def.buttons?.find(([x, z]) => x === board.x && z === board.z);
  if (button && def.water && board.level !== button[2]) {
    const from = board.level;
    board.level = button[2];
    board.h = landOn(def, board, room, board.x, board.z, board.h).h;
    frames.push({ type: 'water', from, to: board.level, h: board.h });
  } else if (button && room.gears) {
    const from = board.rot;
    board.rot = (board.rot + button[2] + 4) % 4;
    frames.push({ type: 'gears', from, turn: button[2], to: board.rot });
  }
  const lift = def.lifts && liftOn(def, board, board.room, board.x, board.z);
  if (lift?.here) {
    const { a, b } = def.lifts[lift.i];
    const [from, to] = bit(board.lifts, lift.i) ? [b, a] : [a, b];
    board.lifts ^= 1 << lift.i;
    [board.room, board.x, board.z] = to;
    frames.push({ type: 'lift', i: lift.i, from: [...from], to: [...to] });
  }
  const door = room.doors?.findIndex(([, x, z]) => x === board.x && z === board.z) ?? -1;
  if (door >= 0) {
    const ok = door === board.door;
    changeRoom(def, board, ok ? room.next : def.start, ok ? 'right' : 'wrong', frames, rng, { mark: room.doors[door][0] });
  } else if (room.exit?.x === board.x && room.exit?.z === board.z) {
    const { exit } = room;
    changeRoom(def, board, { room: exit.room, x: exit.to[0], z: exit.to[1], dir: exit.to[2], rot: exit.rot }, 'next', frames, rng);
  }
}

/** A punching bag, hit in direction `dir`: it runs along its rail to the end, a pause or a stack of tires, which it knocks down. */
export function hitBag(def, board, i, dir) {
  const room = roomOf(def, board.room);
  const [dx, dz] = DIRS[dir];
  const rail = (x, z) => at(room.rail, x, z) ?? '.';
  const tireAt = (x, z) => def.tires.findIndex(([a, b], k) => a === x && b === z && !bit(board.gone, k));
  /** 0 = it can roll on, 1 = it stops here, 2 = it stops in front of tires, 3 = a pause on the way. */
  const flag = (x, z) => {
    const c = rail(x, z);
    if ((c === '3' && dx) || (c === '5' && dx < 0) || rail(x + dx, z + dz) === '.') return tireAt(x + dx, z + dz) >= 0 ? 2 : 1;
    if (tireAt(x + dx, z + dz) >= 0) return 2;
    return c === '4' ? 3 : 0;
  };
  const from = [...board.bags[i]];
  let [x, z] = from;
  let stop = flag(x, z);
  let tire = null;
  if (stop === 0 || stop === 3) {
    do {
      x += dx;
      z += dz;
      stop = flag(x, z);
    } while (stop === 0);
    if (stop === 2) {
      tire = tireAt(x + dx, z + dz);
      board.gone |= 1 << tire;
    }
  }
  board.bags[i] = [x, z];
  return { type: 'bag', i, from, to: [x, z], dir, tire };
}

/**
 * The button to look, push or speak: what is in front of the player. `{ meet }`, `{ boss }`, `{ frames }` of a bag, or `{ look }` = what there is to
 * say about it (`trainer` with its id, `guide`, `statue`, `snowball`, `tire`, `block`, `stuck`, `winch`,
 * `deaf`, `clue`, `can`, `quiz`, `photo`, `exhibit` and `chat` with their number, `nothing`). `{ quiz }` = the machine that asks now.
 */
export function actGym(def, board, { beaten = new Set(), rng = Math.random } = {}) {
  const own = gymKindOf(def.kind)?.actGym?.(def, board, { beaten, rng });
  if (own != null) return own;
  const [dx, dz] = DIRS[board.dir];
  const [x, z] = [board.x + dx, board.z + dz];
  const thing = thingAt(def, board, x, z);
  if (thing?.kind === 'leader') return isDeaf(def, board) ? { look: 'deaf' } : { boss: true };
  if (thing?.kind === 'trainer') return beaten.has(thing.person.id) ? { look: 'trainer', id: thing.person.id } : { meet: { id: thing.person.id, dir: BACK[board.dir], x, z } };
  if (thing?.kind === 'bag') return { frames: [hitBag(def, board, thing.i, board.dir)] };
  if (thing?.kind === 'lever') {
    board.flip ^= 1 << thing.i;
    return { frames: [{ type: 'lever', i: thing.i, to: board.flip }] };
  }
  if (thing?.kind === 'star') {
    board.flip ^= 1 << thing.i;
    return { frames: [{ type: 'star', i: thing.i, to: board.flip }] };
  }
  if (thing?.kind === 'winch' && !board.winch && board.dir === def.winch.dir) {
    board.winch = 1;
    return { frames: [{ type: 'winch' }] };
  }
  if (thing?.kind === 'can') {
    const frame = searchCan(def, board, thing.i, rng);
    return frame ? { frames: [frame] } : { look: 'can', i: thing.i };
  }
  if (thing?.kind === 'tree') {
    board.cut |= 1 << thing.i;
    return { frames: [{ type: 'cut', i: thing.i, x, z }] };
  }
  if (thing?.kind === 'quiz' && board.dir === 'u' && !isGateOpen(def, board, thing.i, beaten)) return { quiz: thing.i };
  if (def.photo && def.photo.x === x && def.photo.z === z) return { look: 'photo' };
  if (thing?.kind === 'block' && isStuck(board, thing.i)) return { look: 'stuck' };
  if (thing) return { look: thing.kind, ...(thing.i == null ? {} : { i: thing.i }) };
  if (def.statues.some((s) => s.room === board.room && s.x === x && s.z === z)) return { look: 'statue' };
  if (board.clue && [[board.x, board.z], [x, z]].some(([a, b]) => a === board.clue[0] && b === board.clue[1])) return { look: 'clue', mark: roomOf(def, board.room).doors[board.door][0] };
  return { look: 'nothing' };
}
