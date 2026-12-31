/**
 * The machinery of the later puzzles inside the Gyms, as the originals work it (rules around it: engine/gym_puzzle.mjs): carts on threads whose
 * ways are changed by levers, rafts on lava that drive and turn, blocks of ice that slide and freeze together. Pure ES module, no DOM: every
 * function is told what lies on a tile by `free(x, z)` or `ground(x, z)`.
 */
const bit = (mask, i) => Boolean(((mask || 0) >> i) & 1);
const TURNS = [([x, z]) => [x, z], ([x, z]) => [-z, x], ([x, z]) => [-x, -z], ([x, z]) => [z, -x]];
/** The way a raft drives, by its rotation: right, down, left, up. */
export const RAFT_WAYS = 'rdlu';
const WAY = { r: [1, 0], d: [0, 1], l: [-1, 0], u: [0, -1] };

/* ---------------- carts ---------------- */

/**
 * `carts`: `{ start: [stop of each cart], stops: [[x, z, 'u' | 'd']], routes: [[from, to, [[x, z], …]]], ways: [for each stop, four numbers by the levers:
 * the route, -1 = none], levers: [[x, z, i]] }`. A cart lies on two tiles, `z` and `z + 1`; whoever goes up steps on it at the lower one.
 */
const doorOf = ([x, z, way]) => [x, way === 'u' ? z + 1 : z];

/** The cart waiting where this tile is the way onto it: `{ stop, cart, route }`, `route` null while no thread leads on. Null without a cart. */
export function cartAt(def, board, x, z) {
  const { stops, ways, routes } = def.carts;
  const stop = stops.findIndex((s) => { const [a, b] = doorOf(s); return a === x && b === z; });
  const cart = stop < 0 ? -1 : board.carts.indexOf(stop);
  if (cart < 0) return null;
  const route = ways[stop][board.flip];
  return { stop, cart, route: route < 0 ? null : routes[route] };
}

/** Drives the cart the player stepped on: a frame `ride`, its `path` from stop to stop. The player leaves it on the tile behind the last one. */
export function rideCart(def, board, { stop, cart, route }) {
  const [a, b, nodes] = route;
  const to = a === stop ? b : a;
  const path = a === stop ? nodes : [...nodes].reverse();
  const way = def.carts.stops[stop][2];
  board.carts[cart] = to;
  const [x, z] = path.at(-1);
  board.x = x;
  board.z = way === 'u' ? z - 1 : z + 2;
  return { type: 'ride', cart, from: stop, to, dir: way, path: path.map((p) => [...p]), x: board.x, z: board.z, h: board.h };
}

export const leverAt = (def, x, z) => def.carts?.levers.find(([a, b]) => a === x && b === z)?.[2] ?? -1;

/* ---------------- rafts ---------------- */

/** What a raft takes up, seen from its middle button and not turned: `wide` = how far it drives too. */
const SHAPES = [
  { wide: 5, long: 7, right: 3, below: 5, sweep: 2, main: [10, 10, 13, 18, 25, 38, 51, 64, 64, 23, 28, 35, 45, 55], edge: [64, 64, 64, 64, 42] },
  { wide: 4, long: 8, right: 2, below: 6, sweep: 3, main: [8, 9, 10, 14, 19, 26, 37, 51, 64, 17, 19, 23, 28, 35, 46, 55, 64, 64, 64, 30, 35, 41, 49, 57], edge: [64, 20, 30, 46] },
];
const line = (n, at) => Array.from({ length: n }, (_, i) => at(i));
/** All tiles beside a raft that stop it, as offsets of the raft not turned. */
const EDGES = SHAPES.map(({ wide, long, right, below, sweep }) => ({
  right: line(long, (i) => [right, i - 2]),
  left: line(long, (i) => [-3, i - 2]),
  bottom: line(wide, (i) => [i - 2, below]),
  top: line(wide, (i) => [i - 2, -3]),
  main: line(sweep * long, (i) => [-4 - Math.floor(i / long), long - 3 - (i % long)]),
  edge: line(wide, (i) => [3, i - 2]),
}));
const place = ([x, z, rot], offsets) => offsets.map((o) => { const [a, b] = TURNS[rot](o); return [x + a, z + b]; });

/** The raft under a tile: `{ i, part }`, `part` = `turn`, `fore` (drives the way it points), `back`, or `deck`. Null = none there. */
export function raftAt(board, x, z) {
  for (const [i, [rx, rz, rot]] of (board.rafts || []).entries()) {
    const [a, b] = TURNS[(4 - rot) % 4]([x - rx, z - rz]);
    if (a < -1 || a > 1 || b < -1 || b > 4) continue;
    return { i, part: b ? 'deck' : a ? (a > 0 ? 'fore' : 'back') : 'turn' };
  }
  return null;
}
/** The way a raft goes from one of its two arrows. */
export const raftWay = (board, i, part) => RAFT_WAYS[(board.rafts[i][2] + (part === 'back' ? 2 : 0)) % 4];

/** How far a raft can turn, in 64ths of a quarter: 64 = all the way, 0 = it is wedged. `lava(x, z)` = nothing but lava there. */
export function raftSweep(def, board, i, lava) {
  const raft = board.rafts[i];
  const shape = SHAPES[def.rafts[i][3]];
  const edges = EDGES[def.rafts[i][3]];
  const hits = (offsets) => place(raft, offsets).map(([x, z]) => !lava(x, z));
  if ([edges.bottom, edges.top, edges.left, edges.right.slice(0, shape.wide - 1)].some((side) => hits(side).includes(true))) return 0;
  const most = (offsets, table) => Math.min(64, ...hits(offsets).map((hit, k) => (hit ? table[k] : 64)).filter((v) => v < 64).slice(0, 1));
  return Math.min(most(edges.main, shape.main), most(edges.edge, shape.edge));
}

/**
 * The raft whose button the player stepped on: a frame `raft` = `{ i, from, to, act: 'drive' | 'turn', dir, far, bonk, x, z }`. `bonk` = it hit something after
 * `far` tiles (or 64ths of a quarter) and is back where it was.
 */
export function workRaft(def, board, { i, part }, lava) {
  const from = [...board.rafts[i]];
  const base = { type: 'raft', i, from, h: board.h };
  if (part === 'turn') {
    const far = raftSweep(def, board, i, lava);
    if (far === 64) board.rafts[i][2] = (from[2] + 1) % 4;
    return { ...base, act: 'turn', far, bonk: far < 64, to: [...board.rafts[i]], x: board.x, z: board.z };
  }
  const dir = raftWay(board, i, part);
  const [dx, dz] = WAY[dir];
  const edges = EDGES[def.rafts[i][3]];
  const { wide } = SHAPES[def.rafts[i][3]];
  const front = place(from, part === 'fore' ? edges.right : edges.left);
  let far = 0;
  while (far < wide && front.every(([x, z]) => lava(x + dx * far, z + dz * far))) far += 1;
  const bonk = far < wide;
  if (!bonk) {
    board.rafts[i] = [from[0] + dx * wide, from[1] + dz * wide, from[2]];
    board.x += dx * wide;
    board.z += dz * wide;
  }
  return { ...base, act: 'drive', dir, far, bonk, to: [...board.rafts[i]], x: board.x, z: board.z };
}

/* ---------------- blocks of ice ---------------- */

export const isStuck = (board, i) => bit(board.stuck, i);

/**
 * A block hit by somebody sliding in direction `[dx, dz]`: it slides over the ice until something is in its way. `ice(x, z)` = open ice, `thing(x, z)` = who
 * or what stands there. Against somebody or another block it freezes for good, the other block with it; before a wall or the floor it stays loose.
 */
export function pushBlock(board, i, [dx, dz], { ice, thing }) {
  const from = [...board.blocks[i]];
  let [x, z] = from;
  let hit = null;
  for (;;) {
    hit = thing(x + dx, z + dz);
    if (hit || !ice(x + dx, z + dz)) break;
    x += dx;
    z += dz;
    board.blocks[i] = [x, z];
  }
  const mate = hit?.kind === 'block' ? hit.i : null;
  if (hit) board.stuck |= 1 << i;
  if (mate != null) board.stuck |= 1 << mate;
  return { type: 'push', i, from, to: [x, z], dir: [dx, dz], lock: Boolean(hit), mate };
}
