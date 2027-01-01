/**
 * Lily pads that carry the player along lanes of water (rules around them: engine/gym_puzzle.mjs, screen: ui/gym_kind_lily_pads.mjs). Pure ES module, no DOM.
 *
 * `lilies` `[[x, z]]` = the middles of the pads at the beginning: a pad is a cross of five tiles. `lanes` `[{ x, z, dir, length }]`: whoever stands on `x`, `z`
 * and presses `dir` while the middle of a pad lies two tiles ahead rides it to the end of the lane, its middle moves by `length - 3`. Another pad in the lane, `k`
 * tiles ahead, stops it right before itself (`k - 3`) and is pushed to the end instead. The player ends on the middle of their pad. Tile `q` = water a pad can
 * lie on: closed but for the pads. `shortcut` = the number of the lane that leads back to the door: once it was ridden, every pad that never moved lies where
 * `liliesLater` says. Board: `carts` = x and z of every pad in a row, `flip` = the pads that moved, `open` = the shortcut was ridden.
 */
import { registerGymRules } from './gym_registry.mjs';
import { DIRS, roomOf, spottedBy, thingAt, tileAt } from './gym_puzzle.mjs';

/** The middles of the pads now: `[[x, z], …]`. */
export const liliesOf = (board) => Array.from({ length: board.carts.length / 2 }, (_, i) => [board.carts[i * 2], board.carts[i * 2 + 1]]);
/** The pad that covers a tile, -1 = none. */
export const lilyOn = (board, x, z) => liliesOf(board).findIndex(([a, b]) => Math.abs(a - x) + Math.abs(b - z) <= 1);
export const laneAt = (def, x, z, dir) => def.lanes.findIndex((l) => l.x === x && l.z === z && l.dir === dir);

/** What a press of `dir` on `x`, `z` sets in motion: `{ lane, i, far, push: { i, far } | null }`, null = no pad waits there. */
export function lilyRide(def, board, x, z, dir) {
  const lane = laneAt(def, x, z, dir);
  if (lane < 0) return null;
  const [dx, dz] = DIRS[dir];
  const pads = liliesOf(board);
  const i = pads.findIndex(([a, b]) => a === x + dx * 2 && b === z + dz * 2);
  if (i < 0) return null;
  const most = def.lanes[lane].length - 3;
  const ahead = (p) => ((p[0] - pads[i][0]) * dz === (p[1] - pads[i][1]) * dx ? (p[0] - pads[i][0]) * dx + (p[1] - pads[i][1]) * dz : 0);
  const next = pads.map((p, j) => ({ j, k: j === i ? 0 : ahead(p) })).filter(({ k }) => k > 0 && k <= most).sort((a, b) => a.k - b.k)[0];
  return { lane, i, far: next ? next.k - 3 : most, push: next ? { i: next.j, far: most - next.k } : null };
}

function ride(def, board, { lane, i, far, push }, dir) {
  const from = { x: board.x, z: board.z };
  const was = [...board.carts];
  const shove = (no, by) => {
    board.carts[no * 2] += DIRS[dir][0] * by;
    board.carts[no * 2 + 1] += DIRS[dir][1] * by;
    if (by) board.flip |= 1 << no;
  };
  shove(i, far);
  if (push) shove(push.i, push.far);
  const then = [...board.carts];
  const opens = lane === def.shortcut && !board.open;
  if (opens) {
    board.open = 1;
    def.liliesLater.forEach(([x, z], no) => { if (!((board.flip >> no) & 1)) board.carts.splice(no * 2, 2, x, z); });
  }
  Object.assign(board, { x: then[i * 2], z: then[i * 2 + 1], dir, n: board.n + 1 });
  return { type: 'lily', lane, i, far, push, dir, from, was, then, carts: [...board.carts], opens, undo: true, stop: true };
}

export const rules = {
  newFloor: (def) => ({ carts: def.lilies.flat(), flip: 0, open: 0 }),
  fitsFloor: (def, board) => [board.carts, board.flip, board.open].every((v) => v != null) && board.carts.length === def.lilies.length * 2 && board.flip < 2 ** def.lilies.length
    && board.open < 2 && (tileAt(roomOf(def, board.room), board.x, board.z) !== 'q' || lilyOn(board, board.x, board.z) >= 0),
  shutByFloor: (def, board, room, x, z) => (tileAt(room, x, z) === 'q' ? lilyOn(board, x, z) < 0 : null),

  moveGym(def, board, dir, { beaten }) {
    const go = lilyRide(def, board, board.x, board.z, dir);
    if (!go) return null;
    const frames = [ride(def, board, go, dir)];
    return { frames, meet: spottedBy(def, board, beaten), boss: false, leave: false };
  },
  /** To look at a pad that waits is to step onto it. */
  actGym(def, board, { beaten }) {
    const go = !thingAt(def, board, board.x + DIRS[board.dir][0], board.z + DIRS[board.dir][1]) && lilyRide(def, board, board.x, board.z, board.dir);
    if (!go) return null;
    return { frames: [ride(def, board, go, board.dir)], meet: spottedBy(def, board, beaten) };
  },

  /** The edge of a pad that waits, stepped on from the landing of its lane. */
  floorTrigger(def, board, room, x, z, dir) {
    const go = dir && lilyRide(def, board, x - DIRS[dir][0], z - DIRS[dir][1], dir);
    return go ? { kind: 'lily', i: go.i, lane: go.lane, far: go.far } : null;
  },
};

registerGymRules('lily_pads', rules);
