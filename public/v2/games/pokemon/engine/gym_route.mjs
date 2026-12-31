/**
 * Where a tap leads inside a Gym (rules: engine/gym_puzzle.mjs, screen: ui/gym_puzzle.mjs): the floor that can be walked from here without
 * setting anything off, the way to a tile of it, what can be done from there, and which ways the ice lets the player slide. Nothing here
 * changes a board: every way is a list of the same presses `moveGym` takes, and a slide is one press, never a chain of them.
 */
import { cartAt, raftAt, raftWay } from './gym_machines.mjs';
import { clockStage, DIRS, hitBag, isDeaf, isKnown, landOn, liftOn, moveGym, personAt, roomOf, shutFloor, thingAt, tileAt } from './gym_puzzle.mjs';

const ALL = Object.keys(DIRS);
const spotKey = (x, z) => `${x},${z}`;
/** People further up or down than this are not spoken to. */
const REACH = 2.5;

/** Does standing on this tile start something: a button, a switch, a lift, a door? `{ kind, … }` or null. */
function triggerOn(def, board, room, x, z) {
  const here = ([a, b]) => a === x && b === z;
  if (def.water) {
    const button = def.buttons.find(here);
    return button && button[2] !== board.level ? { kind: 'water', level: button[2] } : null;
  }
  const cart = def.carts && cartAt(def, board, x, z);
  if (cart?.route) return { kind: 'cart', stop: cart.stop, dir: '' };
  const raft = def.rafts && raftAt(board, x, z);
  if (raft && raft.part !== 'deck') return raft.part === 'turn' ? { kind: 'turn', i: raft.i } : { kind: 'drive', i: raft.i, to: raftWay(board, raft.i, raft.part) };
  if (def.pads?.some(here)) return { kind: 'pad' };
  const button = room.gears && room.buttons?.find(here);
  if (button) return { kind: 'gears', turn: button[2], tone: button[3] };
  const lift = def.lifts && liftOn(def, board, room.id, x, z);
  if (lift?.here) {
    const { a, b } = def.lifts[lift.i];
    const [from, to] = a[0] === room.id && a[1] === x && a[2] === z ? [a, b] : [b, a];
    return { kind: 'lift', i: lift.i, from, to, floor: def.rooms.findIndex((r) => r.id === to[0]) + 1 };
  }
  const door = room.doors?.findIndex(([, a, b]) => a === x && b === z) ?? -1;
  if (door >= 0) return { kind: 'door', i: door, mark: room.doors[door][0] };
  return room.exit?.x === x && room.exit.z === z ? { kind: 'exit' } : null;
}

/** The presses that led to a step of the flood. */
function wayOf(step) {
  const way = [];
  for (let s = step; s.back; s = s.back) way.unshift(s.dir);
  return way;
}

/**
 * All the floor in reach by plain steps: `{ rest, ends }`, both by `x,z`. `rest` = tiles to stand on, `ends` = tiles that set something off
 * (never walked over on the way to somewhere else). Ice is left out: nobody stops on it where they like. In the dark only what is known counts:
 * the way that was not found yet is no way. Whoever walks about does not close a way for good: what lies behind them counts too, found last.
 */
export function floodGym(def, board, { beaten = new Set() } = {}) {
  const room = roomOf(def, board.room);
  const jump = def.clock?.jumps[clockStage(def, beaten)];
  const start = { x: board.x, z: board.z, h: board.h, back: null, dir: '', far: 0 };
  const seen = new Set([`${start.x},${start.z},${start.h}`]);
  const rest = new Map([[spotKey(start.x, start.z), start]]);
  const ends = new Map();
  const row = [start];
  const behind = []; // the tiles somebody who walks about stands on just now
  for (const at of row) {
    for (const dir of ALL) {
      let [x, z] = [at.x + DIRS[dir][0], at.z + DIRS[dir][1]];
      const over = jump && jump[0] === x && jump[1] === z && jump[2].includes(dir);
      if (over) [x, z] = [x + DIRS[dir][0], z + DIRS[dir][1]];
      const thing = thingAt(def, board, x, z);
      const walker = Boolean(thing?.person && board.folk?.[thing.person.id]);
      if (!over && ((thing && !walker) || shutFloor(def, board, room, x, z, at.h, dir, beaten) || tileAt(room, x, z) === 'i' || !isKnown(def, board, x, z))) continue;
      const step = { x, z, h: landOn(def, board, room, x, z, at.h)?.h ?? at.h, back: at, dir, far: at.far + 1 };
      const key = spotKey(x, z);
      if (triggerOn(def, board, room, x, z)) { if (!ends.has(key)) ends.set(key, step); continue; }
      const own = `${key},${step.h}`;
      if (seen.has(own)) continue;
      seen.add(own);
      if (walker && !over) { behind.push(step); continue; }
      if (!rest.has(key)) rest.set(key, step);
      row.push(step);
    }
    if (at === row.at(-1) && behind.length) row.push(behind.shift());
  }
  return { rest, ends };
}

/** The presses that lead to a tile of the floor, `[]` when the player stands on it, null when no plain way leads there. */
export function pathToTile(def, board, x, z, opts) {
  const step = floodGym(def, board, opts).rest.get(spotKey(x, z));
  return step ? wayOf(step) : null;
}

/** The tile in reach that lies nearest to a tapped one, not further than `most` tiles away: `{ x, z }` or null. */
export function nearestTile({ rest }, x, z, most = Infinity) {
  let best = null;
  for (const s of rest.values()) {
    const off = Math.hypot(s.x - x, s.z - z);
    if (off <= most && (!best || off < best.off || (off === best.off && s.far < best.far))) best = { x: s.x, z: s.z, off, far: s.far };
  }
  return best && { x: best.x, z: best.z };
}

/** The shortest way beside a tile and the direction it lies in from there: `{ way, dir }` or null. `h` = the height of who stands on it. */
export function besideTile({ rest }, x, z, h = null) {
  let best = null;
  for (const dir of ALL) {
    const s = rest.get(spotKey(x - DIRS[dir][0], z - DIRS[dir][1]));
    if (s && (h == null || Math.abs(s.h - h) < REACH) && (!best || s.far < best.s.far)) best = { s, dir };
  }
  return best && { way: wayOf(best.s), dir: best.dir };
}

/**
 * What can be done by walking there from here: `{ key, kind, x, z, way, … }`. `kind`: `leader`, `deaf` (a leader who hears nobody yet),
 * `trainer` (not beaten yet; two who battle together are two targets of one `id`), `bag`, `lever`, `winch`, `water`, `gears`, `lift`, `cart`, `drive`, `turn`,
 * `pad`, `door`, `exit`, `back` (to the room before). Where the last thing is to turn to it and press on, `dir` says which way. A bag has `pushes` =
 * `[{ dir, way }]`, one for each side it can be pushed from so that it moves.
 */
export function reachableTargets(def, board, { beaten = new Set() } = {}, flood = floodGym(def, board, { beaten })) {
  const room = roomOf(def, board.room);
  const out = [];
  const { leader } = def;
  const boss = leader.room === room.id && besideTile(flood, leader.x, leader.z);
  if (boss) out.push({ key: 'leader', kind: isDeaf(def, board) ? 'deaf' : 'leader', x: leader.x, z: leader.z, ...boss });
  for (const t of def.trainers) {
    if (t.room !== room.id || beaten.has(t.id)) continue;
    const { x, z } = personAt(def, board, t);
    const beside = besideTile(flood, x, z, landOn(def, board, room, x, z, board.h)?.h ?? 0);
    if (beside) out.push({ key: `trainer:${t.id}${def.trainers.find((o) => o.id === t.id) === t ? '' : `:${x}`}`, kind: 'trainer', id: t.id, x, z, ...beside });
  }
  for (const [x, z, i] of def.carts?.levers || []) {
    const beside = besideTile(flood, x, z);
    if (beside) out.push({ key: `lever:${x},${z}`, kind: 'lever', i, x, z, ...beside });
  }
  if (def.winch && !board.winch) {
    const { x, z, dir } = def.winch;
    const step = flood.rest.get(spotKey(x - DIRS[dir][0], z - DIRS[dir][1]));
    if (step) out.push({ key: 'winch', kind: 'winch', x, z, way: wayOf(step), dir });
  }
  (board.bags || []).forEach(([x, z], i) => {
    const pushes = ALL.flatMap((dir) => {
      const s = flood.rest.get(spotKey(x - DIRS[dir][0], z - DIRS[dir][1]));
      const { from, to } = s ? hitBag(def, { ...board, bags: board.bags.map((p) => [...p]) }, i, dir) : { from: [], to: [] };
      return `${from}` === `${to}` ? [] : [{ dir, way: wayOf(s) }];
    }).sort((a, b) => a.way.length - b.way.length);
    if (pushes.length) out.push({ key: `bag:${i}`, kind: 'bag', i, x, z, pushes, ...pushes[0] });
  });
  for (const step of flood.ends.values()) {
    out.push({ key: `spot:${step.x},${step.z}`, x: step.x, z: step.z, way: wayOf(step), ...triggerOn(def, board, room, step.x, step.z) });
  }
  const { back } = room;
  const mat = back && flood.rest.get(spotKey(back.x, back.z));
  if (mat) out.push({ key: 'back', kind: 'back', x: back.x, z: back.z, way: wayOf(mat), dir: 'd' });
  return out;
}

/** The one careful step towards a tile somebody points at in the dark: its longer side first. Nothing is told about the way there. */
export function stepToward(board, x, z) {
  const [dx, dz] = [x - board.x, z - board.z];
  if (!dx && !dz) return '';
  return Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'r' : 'l') : dz > 0 ? 'd' : 'u';
}

/**
 * The slides that begin where the player stands: `{ dir, tiles, breaks, end, back, push }`. `tiles` = the ice (and where it ends) one press leads over, `breaks` =
 * the snowballs that fall apart on it, `back` = too slow: the slope lets the player slide back, `push` = the block that will be hit and move: `[x, z]`.
 */
export function slidesFrom(def, board) {
  if (!def.snowballs && def.kind !== 'ice_blocks') return [];
  const beaten = new Set(def.trainers.map((t) => t.id)); // whoever stops the player on the way is a surprise
  const room = roomOf(def, board.room);
  return ALL.flatMap((dir) => {
    const b = structuredClone(board);
    const { frames } = moveGym(def, b, dir, { beaten });
    if (frames[0]?.type !== 'step' || tileAt(room, frames[0].x, frames[0].z) !== 'i') return [];
    const gone = frames.filter((f) => f.type === 'step' || f.type === 'slide');
    return [{ dir, tiles: gone.map((f) => [f.x, f.z]), breaks: frames.filter((f) => f.type === 'break').map((f) => [f.x, f.z]), end: [b.x, b.z], back: frames.at(-1).type === 'back', push: frames.find((f) => f.type === 'push')?.from || null }];
  });
}

/** Does the light of the torch fall on a tile? Everywhere but in a dark room it is bright. */
export function litAt(def, board, x, z) {
  if (!roomOf(def, board.room).doors) return true;
  const [dx, dz] = [x - board.x, z - board.z];
  const far = Math.hypot(dx, dz);
  if (far <= 1.6) return true;
  const [ax, az] = DIRS[board.dir];
  return far <= 5 && (dx * ax + dz * az) / far > 0.86;
}
