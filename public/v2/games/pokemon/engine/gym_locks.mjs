/**
 * The locks of the puzzles that open a way in the wall, and what else a Gym hides on its floor (rules around it: engine/gym_puzzle.mjs): switches in
 * trash cans, questions of a machine at every door, trees to cut, panels that lead to one another, walls nobody sees, arrows that carry whoever steps
 * on them. Pure ES module, no DOM.
 *
 * `gates`: for each door the tiles in the wall it opens. `cans`: `[x, z]` of each can, `quiz`: `{ id, x: [left, right], z, yes, askKo, come }` = the
 * machine of a door, `id` = who battles after a wrong answer and `come` = their steps to whoever stands at its left / right half. `cut`: the trees.
 * `warps`: `[x, z, to x, to z]`. Tiles: `x` a wall nobody sees, `<` `>` `^` `v` an arrow, `o` where the arrows let go.
 */
const bit = (mask, i) => Boolean(((mask || 0) >> i) & 1);
const spotIn = (list, x, z) => (list || []).findIndex(([a, b]) => a === x && b === z);
export const ARROWS = Object.freeze({ '<': 'l', '>': 'r', '^': 'u', v: 'd' });

/* ---------------- doors ---------------- */

export const gateAt = (def, x, z) => def.gates?.findIndex((tiles) => spotIn(tiles, x, z) >= 0) ?? -1;
/** The cans open the one door, a machine its own; whoever was beaten opens theirs too. */
export const isGateOpen = (def, board, i, beaten) => (def.cans ? board.locks === 2 : bit(board.open, i) || beaten.has(def.quiz[i].id));

/* ---------------- cans ---------------- */

/** Two cans side by side, never the same again: `[first, second]`. */
export function hideSwitches({ cans }, rng) {
  const first = Math.floor(rng() * cans.length);
  const near = besideCan({ cans }, first);
  return [first, near[Math.floor(rng() * near.length)]];
}

/** The cans next to a can in its row and its column. */
export function besideCan({ cans }, i) {
  const [x, z] = cans[i];
  return cans.flatMap(([a, b], k) => (Math.abs(a - x) + Math.abs(b - z) === 2 ? [k] : []));
}

/** A hand in a can. A frame: `switch` (`n` = how many are found), `relock` (the second try failed: both are hidden anew), or null = only rubbish. */
export function searchCan(def, board, i, rng) {
  if (board.locks === 2) return null;
  const { cans } = board;
  if (i === cans[board.locks]) {
    board.locks += 1;
    board.tried = board.locks === 1 ? 1 << i : 0;
    return { type: 'switch', n: board.locks, i };
  }
  if (!board.locks) {
    board.tried |= 1 << i;
    return null;
  }
  Object.assign(board, { cans: hideSwitches(def, rng), locks: 0, tried: 0 });
  return { type: 'relock', i };
}

/* ---------------- questions ---------------- */

export const quizAt = (def, x, z) => def.quiz?.findIndex((q) => q.z === z && q.x.includes(x)) ?? -1;

/** The answer to machine `i`: `{ right, frames, meet }`. Wrong: the trainer of the room walks up along `meet.come`, and the door opens once they are beaten. */
export function answerQuiz(def, board, i, yes) {
  const { id, yes: right, x, come } = def.quiz[i];
  if (yes === right) {
    board.open |= 1 << i;
    return { right: true, frames: [{ type: 'gate', i }], meet: null };
  }
  const who = def.trainers.find((t) => t.id === id);
  return { right: false, frames: [], meet: { id, x: who.x, z: who.z, dir: 'd', come: come[Math.max(0, x.indexOf(board.x))] } };
}
