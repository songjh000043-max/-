/**
 * Eight more floors of Gyms (rules around them: engine/gym_puzzle.mjs): `museum_paths` (show cases to walk between), `lit_floor` (a dark hall, bright where
 * somebody stands on a switch or a trainer was beaten), `colour_fences` (one press swaps which of two colours is shut), `floor_holes` (holes down and
 * geysers up), `ability_doors` (rooms whose doors open once their trainer is beaten), `turnstiles` (arms that turn by a quarter when pushed),
 * `arrow_switches` (arrows that carry whoever steps on them, some of them turned by a switch), `thin_ice` (every tile bears one step). Pure ES module, no DOM.
 *
 * What a floor holds beside `rooms`, `trainers`, `leader`: `exhibits` `[{ room, x, z, textKo }]`, `chats` `[{ room, x, z, dir, art, sayKo }]`, `partner` = who
 * stands beside the leader; `lights` `[x, z, [x0, z0, x1, z1], …]` = a switch and what it lights; `fences` `{ r, b }` = the tiles of each colour and `presses`
 * the switches; `holes` `[[room, x, z], [room, x, z], up]` = from above to below, `up` = and back; `ways` of a room `{ x, z, to, at, id, signKo }`, `id` =
 * who has to be beaten, `backs` `{ xs, z, room, to }`; `posts` `[x, z, arms, turned]` = the corner a turnstile stands on, how long its arms are to the north,
 * east, south and west, quarters it is turned by; `turns` `[x, z, other arrow, switch x, switch z]`; `ice` `[z0, z1]` = the rows of each room of ice.
 * Tiles: `+` a crossing where the ride goes on, `k` thin ice, `y` stairs shut until the ice before them was all walked on, `s` steps that lead down only.
 * `layer`: how high a tile of the arrows lies (`3` floor, `4` over it, `f` a crossing of both, `0` a ramp).
 * A kind of engine/gym_registry.mjs is asked first, wherever the kind decides.
 */
import { ARROWS } from './gym_locks.mjs';
import { gymKindOf } from './gym_registry.mjs';

const WAYS = { u: [0, -1], d: [0, 1], l: [-1, 0], r: [1, 0] };
const FAR = 128; // tiles in a row of the save's numbers
const bit = (mask, i) => Boolean(((mask || 0) >> i) & 1);
const noOf = (x, z) => z * FAR + x;
const at = (rows, x, z) => rows?.[z]?.[x];
const isAt = (x, z) => ([a, b]) => a === x && b === z;

export const FLOOR_KINDS = Object.freeze(['museum_paths', 'lit_floor', 'colour_fences', 'floor_holes', 'ability_doors', 'turnstiles', 'arrow_switches', 'thin_ice']);
/** One of those halls, or a kind with a handler of its own: whoever leaves begins at the door again, and a tap in the middle of a tile means that tile. */
export const isFloorKind = (kind) => FLOOR_KINDS.includes(kind) || gymKindOf(kind) !== null;

/* ---------------- the board ---------------- */

/** What a new board of this kind holds beside where the player is. */
export function newFloor(def) {
  const own = gymKindOf(def.kind)?.newFloor?.(def);
  if (own != null) return own;
  if (def.kind === 'colour_fences' || def.kind === 'arrow_switches') return { flip: 0 };
  if (def.kind === 'floor_holes') return { seen: [] };
  if (def.kind === 'turnstiles') return { turns: def.posts.reduce((sum, [, , , turned], i) => sum + turned * 4 ** i, 0) };
  if (def.kind === 'thin_ice') return { open: 0, cracks: [] };
  return {};
}

/** Does the save hold what the kind needs, and nothing it cannot be? */
export function fitsFloor(def, board) {
  const own = gymKindOf(def.kind)?.fitsFloor?.(def, board);
  if (own != null) return own;
  if (Object.keys(newFloor(def)).some((key) => board[key] == null)) return false;
  if (def.kind === 'colour_fences') return board.flip < 2 && !isFenced(def, board, board.x, board.z);
  if (def.kind === 'arrow_switches') return board.flip < 2 ** def.turns.length;
  if (def.kind === 'floor_holes') return board.seen.every((i) => i < def.holes.length);
  if (def.kind === 'turnstiles') return board.turns < 4 ** def.posts.length;
  if (def.kind !== 'thin_ice') return true;
  const { tiles } = def.rooms.find((r) => r.id === board.room);
  const no = def.ice.findIndex(([z0, z1]) => board.z >= z0 && board.z <= z1);
  if (at(tiles, board.x, board.z) === 'y' && !isStair(def, board, board.z)) return false;
  return board.open < 2 ** def.ice.length && (!board.cracks.length || (at(tiles, board.x, board.z) === 'k' && board.cracks.every((n) => iceNo(def, Math.floor(n / FAR)) === no)));
}

/** The board of somebody who walked out of the Gym: they come in at the door again, and what was opened for good stays open. */
export function outsideFloor(def, board, fresh) {
  const own = gymKindOf(def.kind)?.outsideFloor?.(def, board, fresh);
  if (own != null) return own;
  const kept = { thin_ice: ['open'], floor_holes: ['seen'] }[def.kind] || [];
  return { ...fresh, ...Object.fromEntries(kept.map((key) => [key, board[key]])) };
}

/* ---------------- light ---------------- */

/** How bright a tile of a dark hall is: 2 = bright, 1 = half, 0 = dark (its edges are still seen). */
export function lightAt(def, board, x, z, beaten) {
  const won = def.trainers.filter((t) => beaten.has(t.id));
  if (won.length === def.trainers.length) return 2;
  const off = (o) => Math.max(Math.abs(o.x - x), Math.abs(o.z - z));
  const lamp = def.lights.find(isAt(board.x, board.z));
  if (lamp?.slice(2).some(([x0, z0, x1, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1)) return 2;
  if (off(board) <= 2 || won.some((t) => off(t) <= 5) || off(def.leader) <= 2) return 2;
  return off(board) === 3 || off(def.leader) === 3 || won.some((t) => off(t) === 6) ? 1 : 0;
}

/* ---------------- fences ---------------- */

/** The colour that is shut now. */
export const shutTone = (board) => (board.flip ? 'r' : 'b');
export const isFenced = (def, board, x, z) => def.fences[shutTone(board)].some(isAt(x, z));

/* ---------------- turnstiles ---------------- */

export const turnedBy = (board, i) => Math.floor(board.turns / 4 ** i) % 4;
// Which arm (0 north, 1 east, 2 south, 3 west) stands in the way of a step onto a tile of the four by four round a corner, and which way it gives.
const PUSHED = {
  u: { '0,1': [3, 1, 1], '1,1': [3, 0, 1], '2,1': [1, 0, -1], '3,1': [1, 1, -1] },
  d: { '0,2': [3, 1, -1], '1,2': [3, 0, -1], '2,2': [1, 0, 1], '3,2': [1, 1, 1] },
  l: { '1,0': [0, 1, -1], '1,1': [0, 0, -1], '1,2': [2, 0, 1], '1,3': [2, 1, 1] },
  r: { '2,0': [0, 1, 1], '2,1': [0, 0, 1], '2,2': [2, 0, -1], '2,3': [2, 1, -1] },
};
// The tiles the arms sweep over: `[near end, far end]` of an arm to the north, east, south, west.
const SWEEP = {
  1: [[[0, -1], [1, -2]], [[0, 0], [1, 0]], [[-1, 0], [-1, 1]], [[-1, -1], [-2, -1]]],
  '-1': [[[-1, -1], [-1, -2]], [[0, -1], [1, -1]], [[0, 0], [0, 1]], [[-1, 0], [-2, 0]]],
};
/** The turnstile somebody pushes who steps onto `x`, `z` going `dir`: `{ i, by }`, `by` = quarters to the right (0 = it does not give), or null. */
export function pushedGate(def, board, room, x, z, dir) {
  for (const [i, [gx, gz, arms]] of def.posts.entries()) {
    const hit = PUSHED[dir][`${x - gx + 2},${z - gz + 2}`];
    if (!hit) continue;
    const [side, far, by] = hit;
    const turned = turnedBy(board, i);
    if (Number(arms[(side - turned + 4) % 4]) <= far) continue;
    const bumps = [...arms].some((long, arm) => SWEEP[by][(arm + turned) % 4].slice(0, Number(long)).some(([dx, dz]) => (at(room.tiles, gx + dx, gz + dz) ?? '#') === '#'));
    return { i, by: bumps ? 0 : by };
  }
  return null;
}
export function turnGate(board, { i, by }) {
  const from = turnedBy(board, i);
  const to = (from + by + 4) % 4;
  board.turns += (to - from) * 4 ** i;
  return { type: 'turnstile', i, from, by, to };
}

/* ---------------- arrows ---------------- */

/** The arrow on a tile now: the switches turn some of them. */
export function arrowAt(def, board, room, x, z) {
  const i = def.turns ? def.turns.findIndex(isAt(x, z)) : -1;
  return ARROWS[i >= 0 && bit(board.flip, i) ? def.turns[i][2] : at(room.tiles, x, z)] || '';
}
const layerOf = (room, x, z) => at(room.layer, x, z) ?? '3';
/** Can somebody who comes along on `from` go on to `to`: two ways that cross do not meet. */
const levels = (from, to) => from === '0' || to === '0' || to === 'f' || from === to;
/** Is the floor of the next tile out of reach of somebody who stands still: it lies on another level. */
export const isOverhead = (room, x, z, dir) => Boolean(room.layer) && !levels(layerOf(room, x - WAYS[dir][0], z - WAYS[dir][1]), layerOf(room, x, z));

/** Where the arrow on `x`, `z` carries somebody: `[{ x, z, dir }]`, a step each. `stopped(x, z, dir)` = who or what is in the way. */
export function rideFrom(def, board, room, x, z, stopped) {
  const steps = [];
  let way = arrowAt(def, board, room, x, z);
  let level = layerOf(room, x, z);
  while (way && steps.length < 200) {
    const [nx, nz] = [x + WAYS[way][0], z + WAYS[way][1]];
    const next = layerOf(room, nx, nz);
    if (!levels(level, next) || stopped(nx, nz, way)) break;
    [x, z] = [nx, nz];
    if (next !== 'f') level = next;
    steps.push({ x, z, dir: way });
    way = arrowAt(def, board, room, x, z) || (at(room.tiles, x, z) === '+' ? way : '');
  }
  return steps;
}

/* ---------------- ice ---------------- */

export const iceNo = (def, z) => def.ice.findIndex(([z0, z1]) => z >= z0 && z <= z1);
/** The stairs over a room of ice: open once all of it was walked on. */
const isStair = (def, board, z) => bit(board.open, def.ice.findIndex(([z0]) => z === z0 - 1 || z === z0 - 2));
/** What a tile of ice is like: `thin`, `cracked` (the next step falls through), `firm` (the room is done with), '' = no ice. */
export function iceAt(def, board, room, x, z) {
  if (at(room.tiles, x, z) !== 'k') return '';
  if (bit(board.open, iceNo(def, z))) return 'firm';
  return board.cracks.includes(noOf(x, z)) ? 'cracked' : 'thin';
}
/** Tiles of the room of ice the player is in that nobody stepped on yet, -1 = they are in none. */
export function iceLeft(def, board) {
  const room = def.rooms.find((r) => r.id === board.room);
  const no = at(room.tiles, board.x, board.z) === 'k' ? iceNo(def, board.z) : -1;
  if (no < 0) return -1;
  if (bit(board.open, no)) return 0;
  const [z0, z1] = def.ice[no];
  return room.tiles.slice(z0, z1 + 1).join('').split('k').length - 1 - board.cracks.length;
}

/* ---------------- what the rules ask ---------------- */

/** Closed by the machinery of the kind for somebody who steps onto `x`, `z` going `dir`. */
export function shutByFloor(def, board, room, x, z, dir, beaten) {
  const own = gymKindOf(def.kind)?.shutByFloor?.(def, board, room, x, z, dir, beaten);
  if (own != null) return own;
  switch (def.kind) {
    case 'colour_fences': return isFenced(def, board, x, z);
    case 'ability_doors': { const way = room.ways?.find((w) => w.x === x && w.z === z); return Boolean(way?.id) && !beaten.has(way.id); }
    case 'arrow_switches': return isOverhead(room, x, z, dir);
    case 'thin_ice': {
      const tile = at(room.tiles, x, z);
      return (tile === 'y' && !isStair(def, board, z)) || (dir === 'u' && (tile === 's' || at(room.tiles, x, z + 1) === 's'));
    }
    default: return false;
  }
}

/** What stands on a tile: `{ kind: 'leader' | 'star' | 'exhibit' | 'chat', i }` or null. */
export function floorThing(def, x, z, roomId) {
  const own = gymKindOf(def.kind)?.floorThing?.(def, x, z, roomId);
  if (own != null) return own;
  if (def.partner?.room === roomId && def.partner.x === x && def.partner.z === z) return { kind: 'leader' };
  const star = def.turns ? def.turns.findIndex(([, , , a, b]) => a === x && b === z) : -1;
  if (star >= 0) return { kind: 'star', i: star };
  for (const [kind, list] of [['exhibit', def.exhibits], ['chat', def.chats]]) {
    const i = (list || []).findIndex((o) => o.room === roomId && o.x === x && o.z === z);
    if (i >= 0) return { kind, i };
  }
  return null;
}

/** Does standing on this tile start something of the kind? `{ kind, … }` or null. `dir` = the way of the step. */
export function floorTrigger(def, board, room, x, z, dir = '') {
  const own = gymKindOf(def.kind)?.floorTrigger?.(def, board, room, x, z, dir);
  if (own != null) return own;
  if (def.kind === 'colour_fences') return def.presses.some(isAt(x, z)) ? { kind: 'fence', opens: shutTone(board) } : null;
  if (def.kind === 'floor_holes') {
    const i = holeOn(def, room.id, x, z);
    return i < 0 ? null : { kind: 'hole', i, up: def.holes[i][1][0] === room.id, known: board.seen.includes(i) };
  }
  if (def.kind === 'ability_doors') {
    const i = room.ways?.findIndex((w) => w.x === x && w.z === z) ?? -1;
    return i < 0 ? null : { kind: 'way', i, to: room.ways[i].to, signKo: room.ways[i].signKo };
  }
  if (def.kind === 'turnstiles') { const push = dir && pushedGate(def, board, room, x, z, dir); return push ? { kind: 'turnstile', ...push } : null; }
  if (def.kind === 'arrow_switches') { const arrow = arrowAt(def, board, room, x, z); return arrow ? { kind: 'spin', arrow } : null; }
  return def.kind === 'thin_ice' && iceAt(def, board, room, x, z) === 'cracked' ? { kind: 'crack' } : null;
}

/** The hole or the geyser that takes somebody away from this tile. Where the steam is too weak nobody goes up. */
export function holeOn(def, roomId, x, z) {
  return def.holes.findIndex(([a, b, up]) => [a, ...(up ? [b] : [])].some(([r, hx, hz]) => r === roomId && hx === x && hz === z));
}

/** What the tile under the player sets off: frames, and `go` = the room it leads to, `{ room, x, z, dir, why }`. */
export function arriveOnFloor(def, board, room) {
  const own = gymKindOf(def.kind)?.arriveOnFloor?.(def, board, room);
  if (own != null) return own;
  const { x, z } = board;
  if (def.kind === 'colour_fences' && def.presses.some(isAt(x, z))) {
    board.flip ^= 1;
    return { frames: [{ type: 'fence', to: board.flip }] };
  }
  if (def.kind === 'floor_holes') {
    const i = holeOn(def, room.id, x, z);
    if (i < 0) return { frames: [] };
    const [above, below] = def.holes[i];
    const down = above[0] === room.id;
    if (!board.seen.includes(i)) board.seen.push(i);
    const [to, tx, tz] = down ? below : above;
    return { frames: [], go: { room: to, x: tx, z: tz, dir: board.dir, why: down ? 'hole' : 'geyser' } };
  }
  if (def.kind === 'ability_doors') {
    const way = room.ways?.find((w) => w.x === x && w.z === z);
    return way ? { frames: [], go: { room: way.to, x: way.at[0], z: way.at[1], dir: 'u', why: 'way', signKo: way.signKo } } : { frames: [] };
  }
  if (def.kind !== 'thin_ice') return { frames: [] };
  const ice = iceAt(def, board, room, x, z);
  if (ice === 'cracked') {
    board.cracks = [];
    return { frames: [], go: { room: def.under, x, z, dir: board.dir, why: 'drop' } };
  }
  if (ice !== 'thin') {
    if (ice || !board.cracks.length) return { frames: [] };
    board.cracks = []; // whoever goes back out of the room finds it whole again
    return { frames: [{ type: 'freeze' }] };
  }
  board.cracks.push(noOf(x, z));
  board.cracks.sort((a, b) => a - b);
  const left = iceLeft(def, board);
  const frames = [{ type: 'crack', x, z, left }];
  if (!left) {
    board.open |= 1 << iceNo(def, z);
    board.cracks = [];
    frames.push({ type: 'stairs', no: iceNo(def, z) });
  }
  return { frames };
}
