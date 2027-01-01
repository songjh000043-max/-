/**
 * Kinds of Gym puzzles that bring their own rules and pictures. The kinds written out in engine/gym_puzzle.mjs, engine/gym_floors.mjs and the painters stay
 * where they are; a new one registers a handler here instead of adding its branches to all of them. A leaf: no imports, no DOM.
 *
 *   engine/gym_kind_<kind>.mjs   `export const rules = { newFloor, shutByFloor, … }` and `registerGymRules('<kind>', rules)`, imported by engine/gym_puzzle.mjs:
 *                                whoever has no screen (the audit, the tests) plays by the same rules
 *   ui/gym_kind_<kind>.mjs       `registerGymKind('<kind>', { ...rules, howKo, floorLook, … })`, imported by ui/gym_puzzle.mjs, both listed in games/index.mjs
 *
 * Every method is optional and is asked before the shared code. `undefined` / `null` = not mine: the shared code goes on (so a method must not have
 * changed the board by then). The painters are the exception: one that is there draws alone. `def` = the floor in `<id>_gym_puzzles.json`, `board` = its place
 * in the save. The save keeps only the fields `normalizeBoard` knows (`flip`, `open`, `turns`, `level`, `seen`, `blocks`, …): a kind writes into those.
 */

/** Every method a handler may have. */
export const GYM_METHODS = Object.freeze([
  // engine/gym_floors.mjs: one part of the rules each, the rest stays shared
  'newFloor', // (def) → fields of a new board
  'fitsFloor', // (def, board) → may the save hold this
  'outsideFloor', // (def, board, fresh) → the board of somebody who walked out of the Gym
  'shutByFloor', // (def, board, room, x, z, dir, beaten) → closed to a step
  'floorThing', // (def, x, z, roomId) → { kind, i } that stands on a tile
  'floorTrigger', // (def, board, room, x, z, dir, beaten) → { kind, … } a tile sets off
  'arriveOnFloor', // (def, board, room) → { frames, go } of the tile under the player
  // engine/gym_puzzle.mjs: whole steps
  'newBoard', // (def, rng) → board
  'freshBoard', // (def, board, rng) → the board from the beginning again
  'moveGym', // (def, board, dir, { beaten, rng }) → { frames, meet, boss, leave }
  'actGym', // (def, board, { beaten, rng }) → { meet } | { boss } | { frames } | { look }
  // engine/gym_route.mjs
  'floodGym', // (def, board, { beaten }) → { rest, ends }
  'floorTargets', // (def, board, flood, beaten) → what can be used besides the shared targets, `[{ key, kind, x, z, way, dir }]`
  'slidesFrom', // (def, board) → slides of one press
  // ui/gym_puzzle.mjs
  'howKo', // (def, board) → how this floor is played
  'noneKo', // (def, board) → the row of goals while there is none
  'noWayKo', // (def, board) → why no way leads there
  'lookKo', // (res, def, board) → what is said about what `actGym` looked at
  'shutKo', // (def, board, { x, z }) → what is said about a tile that is shut
  'tellKo', // (last frame, frames, def, board) → what is said after a press
  'nameGoal', // (target, def, board) → the words on its button
  'showFrame', // (frame, { def, scene, after, play, go, change, burst }) → Promise<boolean>; not an async function: it has to answer `undefined` for a frame it does not know
  // ui/gym_paint.mjs, ui/gym_paint_flat.mjs
  'createPainter', // (def, { people, onReady }) → a painter of its own, as `createGymPainter` returns it
  'floorLook', // (def) → { floors, wall, back, empty, stands }: the tiles, as FLAT_FLOORS, FLAT_WALLS, FLAT_BACKS, FLAT_VOID and FLAT_STANDS hold them for one theme
  'hallOf', // (def) → name of the hall: shown as large as the halls are, '' = by its theme
  'trimFlat', // (g, def, at, room) draws what never moves
  'flatMoves', // (g, def, s, yOf) draws what changes on the floor
  'flatStands', // (def, s) → [{ px, pz, name, step, dull, lamp }] that stands and changes
  'shadeHall', // (g, def, s, floor, page) draws the dark
]);

const handlers = new Map();
const ruleSets = new Map(); // what a kind brings without a screen: asked where no handler has come yet

function check(what, kind, handler) {
  if (typeof kind !== 'string' || !kind) throw new TypeError(`${what}: kind는 빈 글자가 아닌 글자여야 해요`);
  if (!handler || typeof handler !== 'object' || Array.isArray(handler)) throw new TypeError(`${what}(${kind}): handler는 객체여야 해요`);
  const names = Object.keys(handler);
  const unknown = names.filter((name) => !GYM_METHODS.includes(name));
  if (unknown.length) throw new TypeError(`${what}(${kind}): 모르는 메서드 ${unknown.join(', ')} (engine/gym_registry.mjs GYM_METHODS)`);
  const broken = names.filter((name) => typeof handler[name] !== 'function');
  if (broken.length) throw new TypeError(`${what}(${kind}): 함수가 아닌 메서드 ${broken.join(', ')}`);
  if (!names.length) throw new TypeError(`${what}(${kind}): 메서드가 하나도 없어요`);
}

/** Takes a kind in. Throws on a method nobody asks for (a typo would never run) and on a second handler for the same kind; the very same one may come again. */
export function registerGymKind(kind, handler) {
  check('registerGymKind', kind, handler);
  if (handlers.has(kind) && handlers.get(kind) !== handler) throw new Error(`registerGymKind(${kind}): 이미 등록된 종류예요`);
  handlers.set(kind, Object.freeze(handler));
}

/** The rules of a kind alone, from its engine file. Its handler, once the screen brings it, holds them too and is asked instead. */
export function registerGymRules(kind, rules) {
  check('registerGymRules', kind, rules);
  ruleSets.set(kind, Object.freeze(rules));
}

/** For tests: the kind is gone again. Returns whether it was there. */
export const unregisterGymKind = (kind) => handlers.delete(kind);

/** The handler of a kind, null = one of the shared code's own (or none at all). */
export const gymKindOf = (kind) => handlers.get(kind) || ruleSets.get(kind) || null;

/** The kinds taken in so far, a new list every time. */
export const registeredGymKinds = () => [...handlers.keys()];
