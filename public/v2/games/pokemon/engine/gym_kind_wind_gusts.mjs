/**
 * A hall where a gust blows after every so many steps (rules around it: engine/gym_puzzle.mjs, screen: ui/gym_kind_wind_gusts.mjs). Pure ES module, no DOM.
 *
 * `wind` `{ every, warn, rows, back }`: only steps count, never time. `rows` = one sign for each tile: `0` the wind blows over it, `1` it does not (behind a
 * windbreak or outside), `2` the first steps into the wind: the count begins, `3` the muzzle of the cannon, `4` the floor of the leader, where nothing is
 * counted. `back` `[x, z]` = where the cannon drops whoever climbs into it. A gust carries the player down (`d`) to the last tile before a windbreak or a
 * person; rails and walls do not stop it. Board: `turns` 0 = the count has not begun, else one more than the steps since the last gust.
 */
import { registerGymRules } from './gym_registry.mjs';
import { plainStep, spottedBy, thingAt } from './gym_puzzle.mjs';

export const windAt = (def, x, z) => def.wind.rows[z]?.[x] ?? '1';
/** Steps until the next gust, null = the count has not begun. */
export const stepsLeft = (def, board) => (board.turns ? def.wind.every - (board.turns - 1) : null);
/** Is the gust so near that it is told? */
export const isWarned = (def, board) => board.turns > 0 && stepsLeft(def, board) <= def.wind.warn;
/** Where a gust would leave somebody who stands here: `{ x, z }`, null = they are behind a windbreak. */
export function gustTo(def, board, x = board.x, z = board.z) {
  if (windAt(def, x, z) !== '0') return null;
  let to = z;
  while (windAt(def, x, to + 1) === '0' && !thingAt(def, board, x, to + 1)) to += 1;
  return { x, z: to };
}

/** Counts a step that was just made and blows when it was the last one: the frame of the gust or null. */
function count(def, board) {
  const here = windAt(def, board.x, board.z);
  if (here === '2') { board.turns ||= 1; return null; }
  if (!board.turns || here === '3' || here === '4') return null;
  board.turns += 1;
  if (board.turns <= def.wind.every) return null;
  board.turns = 1;
  const to = gustTo(def, board);
  const from = { x: board.x, z: board.z };
  if (to) Object.assign(board, to);
  return { type: 'gust', from, x: board.x, z: board.z, held: !to, far: board.z - from.z, stop: true };
}

export const rules = {
  newFloor: () => ({ turns: 0 }),
  fitsFloor: (def, board) => board.turns != null && board.turns <= def.wind.every,

  moveGym(def, board, dir, { beaten }) {
    const step = plainStep(def, board, dir, beaten);
    if (!step) return null; // a wall, a rail, the leader, the door: as everywhere, and no step
    const frames = [step];
    if (windAt(def, board.x, board.z) === '3') {
      const from = { x: board.x, z: board.z };
      Object.assign(board, { x: def.wind.back[0], z: def.wind.back[1], dir: 'd', turns: 0 });
      frames.push({ type: 'cannon', from, x: board.x, z: board.z, stop: true });
      return { frames, meet: null, boss: false, leave: false };
    }
    const gust = count(def, board);
    if (gust) frames.push(gust);
    return { frames, meet: spottedBy(def, board, beaten), boss: false, leave: false };
  },

  floorTrigger: (def, board, room, x, z) => (windAt(def, x, z) === '3' ? { kind: 'cannon' } : null),
};

registerGymRules('wind_gusts', rules);
