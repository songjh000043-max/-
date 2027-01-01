/**
 * Rides that lead one way from one tile to another (rules around them: engine/gym_puzzle.mjs, screen: ui/gym_kind_directed_rides.mjs). Pure ES module, no DOM.
 *
 * `rides` `[{ room, x, z, dir, to: [room, x, z], … }]`: whoever stands on `x`, `z` and presses `dir` is carried to `to`; `on: 'step'` = the step onto the tile
 * is enough. Beside that `labelKo` where it leads, `face` the way the player looks afterwards, `need` `[id, …]` = one of them has to be beaten, `flag` = only
 * once the board is `open`, `sets` = opens it for good, `slide` the length of a belt, `plate` the platform it ends on.
 * `switch` `{ room, x, z, need }` = a tile that opens the board when somebody steps on it. `plates` `[[x, z]]` = the middles of platforms (five by three),
 * `views` `[{ room, x, z }]` = lifts from which the whole floor is seen. Board: `open` 0 / 1, `seen` = the platforms somebody was on.
 */
import { registerGymRules } from './gym_registry.mjs';
import { BACK, DIRS, plainStep, spottedBy, thingAt } from './gym_puzzle.mjs';
import { besideTile, wayOf } from './gym_route.mjs';

const isAt = (o, room, x, z) => o.room === room && o.x === x && o.z === z;

/** Why a ride does not go: `flag` (the board is not open), `need` (nobody was beaten for it), '' = it goes. */
export function rideShut(def, board, i, beaten) {
  const { flag, need } = def.rides[i];
  if (need && !need.some((id) => beaten.has(id))) return 'need';
  return flag && !board.open ? 'flag' : '';
}

/** The ride that begins with a press of `dir` on a tile (`dir` '' = with the step onto it), -1 = none. */
export const rideAt = (def, room, x, z, dir = '') => def.rides.findIndex((r) => isAt(r, room, x, z) && (dir ? !r.on && r.dir === dir : r.on === 'step'));

/** The platform a tile belongs to, -1 = none. */
export const plateAt = (def, x, z) => (def.plates || []).findIndex(([a, b]) => Math.abs(a - x) <= 2 && Math.abs(b - z) <= 1);

const switchOn = (def, board, room, x, z, beaten) => Boolean(def.switch) && !board.open && isAt(def.switch, room, x, z) && def.switch.need.some((id) => beaten.has(id));

/** Notes the platform under the player. */
function note(def, board) {
  const plate = def.plates ? plateAt(def, board.x, board.z) : -1;
  if (plate >= 0 && !board.seen.includes(plate)) board.seen.push(plate);
}

/** Off they go: the frame of the ride. */
function carry(def, board, i) {
  const ride = def.rides[i];
  const from = { room: board.room, x: board.x, z: board.z };
  const [room, x, z] = ride.to;
  Object.assign(board, { room, x, z, h: 0, dir: ride.face || ride.dir });
  const opens = Boolean(ride.sets) && !board.open;
  if (opens) board.open = 1;
  note(def, board);
  return { type: 'carry', i, from, to: { room, x, z }, dir: ride.dir, face: board.dir, opens, stop: true };
}

/** What a press along a ride does, null = there is none. */
function pressRide(def, board, dir, beaten) {
  const i = rideAt(def, board.room, board.x, board.z, dir);
  if (i < 0) return null;
  Object.assign(board, { dir, n: board.n + 1 });
  const why = rideShut(def, board, i, beaten);
  if (why) return { frames: [{ type: 'bump', dir, on: 'ride', i, why }], meet: null, boss: false, leave: false };
  return { frames: [carry(def, board, i)], meet: spottedBy(def, board, beaten), boss: false, leave: false };
}

export const rules = {
  newFloor: (def) => ({ open: 0, ...(def.plates ? { seen: [] } : {}) }),
  fitsFloor: (def, board) => board.open != null && board.open < 2 && (!def.plates || (Boolean(board.seen) && board.seen.every((i) => i < def.plates.length))),
  // What was opened stays open for whoever comes in again.
  outsideFloor: (def, board, fresh) => ({ ...fresh, open: board.open }),

  moveGym(def, board, dir, { beaten }) {
    const ride = pressRide(def, board, dir, beaten);
    if (ride) return ride;
    const step = plainStep(def, board, dir, beaten);
    if (!step) return null; // a wall, the leader, the door: as everywhere
    const res = { frames: [step], meet: null, boss: false, leave: false };
    note(def, board);
    res.meet = spottedBy(def, board, beaten);
    if (res.meet) return res;
    if (switchOn(def, board, board.room, board.x, board.z, beaten)) {
      board.open = 1;
      res.frames.push({ type: 'plate', x: board.x, z: board.z });
    }
    const i = rideAt(def, board.room, board.x, board.z);
    if (i < 0) return res;
    const why = rideShut(def, board, i, beaten);
    if (why) { step.why = why; step.ride = i; return res; }
    res.frames.push(carry(def, board, i));
    res.meet = spottedBy(def, board, beaten);
    return res;
  },

  /** Looking at what stands at the end of a press: on it goes. A lift shows the whole floor. */
  actGym(def, board, { beaten }) {
    const [x, z] = [board.x + DIRS[board.dir][0], board.z + DIRS[board.dir][1]];
    if (thingAt(def, board, x, z)) return null;
    const view = (def.views || []).findIndex((v) => isAt(v, board.room, x, z));
    if (view >= 0) return { frames: [{ type: 'view', i: view }] };
    const ride = pressRide(def, board, board.dir, beaten);
    return ride && { frames: ride.frames, meet: ride.meet };
  },

  floorTrigger(def, board, room, x, z, dir, beaten = new Set()) {
    if (switchOn(def, board, room.id, x, z, beaten)) return { kind: 'plate' };
    const i = rideAt(def, room.id, x, z);
    return i < 0 || rideShut(def, board, i, beaten) ? null : { kind: 'ride', i };
  },

  /** Rides that begin with a press: the way to them ends with that press. The tile is the one in front, where a belt or a cocoon is seen. */
  floorTargets(def, board, flood, beaten) {
    const out = [];
    for (const [i, ride] of def.rides.entries()) {
      if (ride.on || ride.room !== board.room || rideShut(def, board, i, beaten)) continue;
      const step = flood.rest.get(`${ride.x},${ride.z}`);
      if (step) out.push({ key: `ride:${i}`, kind: 'ride', i, x: ride.x + DIRS[ride.dir][0], z: ride.z + DIRS[ride.dir][1], way: [...wayOf(step), ride.dir] });
    }
    for (const [i, { room, x, z }] of (def.views || []).entries()) {
      const to = room === board.room && besideTile(flood, x, z);
      if (to) out.push({ key: `view:${i}`, kind: 'view', i, x, z, ...to });
    }
    return out;
  },
};

/** The ride back from where a ride ends, -1 = none: the two are one thread, one belt. */
export const rideBack = (def, i) => def.rides.findIndex((r) => isAt(r, ...def.rides[i].to) && `${r.to}` === `${[def.rides[i].room, def.rides[i].x, def.rides[i].z]}` && (def.rides[i].slide ? r.dir === BACK[def.rides[i].dir] : true));

registerGymRules('directed_rides', rules);
