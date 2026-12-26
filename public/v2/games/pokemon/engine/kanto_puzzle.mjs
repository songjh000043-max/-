/**
 * The six puzzles in the way of the story: the switches in the trash cans, the arrows in the floor, the warp panels of the company and of the
 * gym, the holes with braille on the walls, and the seven boulders.
 *
 * Boards and words are data (`puzzles` of the region's facilities, engine/town_services.mjs). To solve one is free, however often it goes wrong;
 * who pays for the way around it (`skipPuzzle`) gets the same. Save: `rs.kantoPuzzle = { boards, solved, skipped }`. Pure ES module, no DOM.
 */
import { withJosa } from './josa.mjs';
import { hasHM, hmBadgeLockKo } from './region.mjs';
import { facilitiesOf } from './town_services.mjs';

export const PUZZLES = Object.freeze(['vermilion_trash', 'hideout_spin', 'silph_warp', 'saffron_warp', 'dotted_hole', 'tanoby_key']);
export const DIRS = Object.freeze({ up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] });
export const UNDO_MAX = 30;
const COLS = 5;
const CANS = 15;
const BACK = { up: 'down', down: 'up', left: 'right', right: 'left' };
const ARROWS = { '<': 'left', '>': 'right', '^': 'up', v: 'down' };

const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const whole = (v, n) => Number.isInteger(v) && v >= 0 && v < n;
const isPlace = (v) => Array.isArray(v) && v.length === 2 && v.every((n) => whole(n, 64));
const samePlace = (a, b) => a[0] === b[0] && a[1] === b[1];
const stepFrom = ([x, y], dir) => [x + DIRS[dir][0], y + DIRS[dir][1]];
const pick = (list, rng) => list[Math.min(list.length - 1, Math.floor(rng() * list.length))];

/** The numbers of the puzzle `id` in this region, null while the facilities are not read yet. */
export const puzzleCfg = (db, id) => (PUZZLES.includes(id) && facilitiesOf(db)?.puzzles?.[id]) || null;

/* ------------------------------------------------------------------ */
/* Boards                                                              */
/* ------------------------------------------------------------------ */

/** The cans above, below, left and right of `cell`. */
export const cansBeside = (cell) => [cell - COLS, cell + COLS, cell % COLS ? cell - 1 : -1, (cell + 1) % COLS ? cell + 1 : -1].filter((c) => whole(c, CANS));
function hideSwitches(rng) {
  const first = Math.min(CANS - 1, Math.floor(rng() * CANS));
  return { first, second: pick(cansBeside(first), rng), firstOpen: false };
}

/** A place that is null is the start of the board: a new one needs no data. */
const NEW = {
  vermilion_trash: hideSwitches,
  hideout_spin: () => ({ floor: 0, at: null }),
  silph_warp: () => ({ floor: null, zone: 1, key: false, open: [], seen: [] }),
  saffron_warp: () => ({ room: null, trail: [], seen: [] }),
  dotted_hole: () => ({ depth: 0 }),
  tanoby_key: () => ({ at: null, rocks: null, past: [] }),
};

const texts = (v, max) => [...new Set((Array.isArray(v) ? v : []).filter((x) => typeof x === 'string' && x.length < 24))].slice(0, max);
const numbers = (v, n, max) => (Array.isArray(v) ? v : []).filter((x) => whole(x, n)).slice(-max);
/** What a saved board may be; null = it is broken and drawn anew. */
const CHECK = {
  vermilion_trash: (b) => (whole(b.first, CANS) && cansBeside(b.first).includes(b.second) ? { first: b.first, second: b.second, firstOpen: b.firstOpen === true } : null),
  hideout_spin: (b) => ({ floor: whole(b.floor, 9) ? b.floor : 0, at: isPlace(b.at) ? [...b.at] : null }),
  silph_warp: (b) => ({ floor: typeof b.floor === 'string' ? b.floor : null, zone: whole(b.zone, 9) && b.zone > 0 ? b.zone : 1, key: b.key === true, open: texts(b.open, 40), seen: numbers(b.seen, 99, 40) }),
  saffron_warp: (b) => ({ room: whole(b.room, 10) && b.room > 0 ? b.room : null, trail: numbers(b.trail, 10, 60), seen: numbers(b.seen, 99, 40) }),
  dotted_hole: (b) => ({ depth: whole(b.depth, 9) ? b.depth : 0 }),
  tanoby_key: (b) => {
    if (!isPlace(b.at) || !Array.isArray(b.rocks) || !b.rocks.every(isPlace)) return NEW.tanoby_key();
    const past = (Array.isArray(b.past) ? b.past : []).filter((p) => Array.isArray(p) && whole(p[0], b.rocks.length) && DIRS[p[1]] && isPlace(p[2]));
    return { at: [...b.at], rocks: b.rocks.map((r) => [...r]), past: past.slice(-UNDO_MAX).map(([i, dir, at]) => [i, dir, [...at]]) };
  },
};

/** Always a new, detached object. */
export function normalizeKantoPuzzle(raw) {
  const r = isObject(raw) ? raw : {};
  const listed = (v) => PUZZLES.filter((id) => Array.isArray(v) && v.includes(id));
  const solved = listed(r.solved);
  return {
    boards: Object.fromEntries(PUZZLES.flatMap((id) => {
      const board = isObject(r.boards?.[id]) && !solved.includes(id) ? CHECK[id](r.boards[id]) : null;
      return board ? [[id, board]] : [];
    })),
    solved,
    skipped: listed(r.skipped).filter((id) => solved.includes(id)),
  };
}

const known = new WeakSet();
function stateOf(rs) {
  if (!known.has(rs.kantoPuzzle)) {
    rs.kantoPuzzle = normalizeKantoPuzzle(rs.kantoPuzzle);
    known.add(rs.kantoPuzzle);
  }
  return rs.kantoPuzzle;
}

export const isPuzzleSolved = (rs, id) => Boolean(Array.isArray(rs?.kantoPuzzle?.solved) && rs.kantoPuzzle.solved.includes(id));

/** The board as it was left, else a new one. What is drawn for it is in the save before anybody sees it. */
export function puzzleOf(rs, id, rng = Math.random) {
  if (!PUZZLES.includes(id)) return null;
  const { boards } = stateOf(rs);
  boards[id] ??= NEW[id](rng);
  return boards[id];
}
export function resetPuzzle(rs, id, rng = Math.random) {
  if (!PUZZLES.includes(id) || isPuzzleSolved(rs, id)) return null;
  delete stateOf(rs).boards[id];
  return puzzleOf(rs, id, rng);
}
/** The same puzzle on a save of its own: nothing done there is kept. */
export const practiceOf = (rs) => ({ ...rs, kantoPuzzle: normalizeKantoPuzzle(null) });

function finish(rs, id) {
  const s = stateOf(rs);
  s.solved.push(id);
  delete s.boards[id];
}
/** The way around, called once it is paid for. No draw, no clock: it runs twice (`payThenDo`). */
export function skipPuzzle(rs, id) {
  if (!PUZZLES.includes(id)) return { ok: false, reason: '없는 퍼즐이에요.' };
  if (isPuzzleSolved(rs, id)) return { ok: false, reason: '이미 푼 퍼즐이에요.' };
  finish(rs, id);
  stateOf(rs).skipped.push(id);
  return { ok: true };
}

/** Why the hidden move of this puzzle cannot be used ('' = it can, or none is asked for). */
export function puzzleNeedKo(db, rs, cfg) {
  if (!cfg?.need || hasHM(rs, cfg.need, db)) return '';
  const hm = db?.rules?.hms?.find((h) => h.id === cfg.need);
  return hmBadgeLockKo(db, rs, cfg.need) || `비전머신 ${withJosa(hm?.nameKo || cfg.need, '이', '가')} 필요해요. ${hm?.fromKo || ''}`.trim();
}

/* ------------------------------------------------------------------ */
/* Arrows in the floor                                                 */
/* ------------------------------------------------------------------ */

const tileAt = (rows, [x, y]) => rows[y]?.[x] ?? '#';
const isOpen = (rows, at) => tileAt(rows, at) !== '#';
/** `{ floor, at }` of the walker, the start of the floor where the save holds nothing fitting. */
export function spinSpot(cfg, board) {
  const i = Math.min(board.floor, cfg.floors.length - 1);
  const floor = cfg.floors[i];
  return { i, floor, at: board.at && isOpen(floor.rows, board.at) ? board.at : floor.start };
}
/** One step, and the slide it may start: `{ at, slid }`, null = a wall. */
export function spinStep(rows, from, dir) {
  let at = stepFrom(from, dir);
  if (!isOpen(rows, at)) return null;
  let way = ARROWS[tileAt(rows, at)];
  if (!way) return { at, slid: false };
  for (let n = rows.length * rows[0].length; n > 0; n -= 1) {
    const next = stepFrom(at, way);
    if (!isOpen(rows, next)) break;
    at = next;
    if (tileAt(rows, at) === 'o') break;
    way = ARROWS[tileAt(rows, at)] || way;
  }
  return { at, slid: true };
}
/** On and on, to a wall, a side way, the stairs, or just before an arrow. */
function spinWalk(floor, from, dir) {
  const { rows, goal } = floor;
  const sides = (at) => ['up', 'down', 'left', 'right'].filter((d) => d !== dir && d !== BACK[dir]).map((d) => isOpen(rows, stepFrom(at, d))).join();
  let res = spinStep(rows, from, dir);
  const first = res && sides(res.at);
  while (res && !res.slid && !samePlace(res.at, goal) && sides(res.at) === first) {
    const next = stepFrom(res.at, dir);
    if (!isOpen(rows, next) || ARROWS[tileAt(rows, next)]) break;
    res = spinStep(rows, res.at, dir);
  }
  return res;
}

/* ------------------------------------------------------------------ */
/* Warp panels                                                         */
/* ------------------------------------------------------------------ */

const doorId = (floor, i) => `${floor}:${i}`;
export const holdsKey = (cfg, rs, board) => board.key || Number(rs?.bag?.[cfg.key]) > 0;
/** What can be reached on foot from the panel or the lift the player came by. */
export function towerView(cfg, rs, board) {
  const floor = cfg.floors.includes(board.floor) ? board.floor : cfg.floors[0];
  const doors = (cfg.doors[floor] || []).map((zones, i) => ({ i, zones, open: board.open.includes(doorId(floor, i)) }));
  const zones = [board.floor === floor ? board.zone : 1];
  for (let i = 0; i < zones.length; i += 1) for (const d of doors) if (d.open && d.zones.includes(zones[i])) zones.push(...d.zones.filter((z) => !zones.includes(z)));
  // Numbered before the closed ones are left out: a panel keeps its number when a door opens.
  const warps = cfg.warps.flatMap(([fa, xa, ya, za, fb, xb, yb, zb], i) => [
    { id: i * 2, floor: fa, x: xa, y: ya, zone: za, to: [fb, zb] }, { id: i * 2 + 1, floor: fb, x: xb, y: yb, zone: zb, to: [fa, za] },
  ]).filter((w) => w.floor === floor).map((w, i) => ({ ...w, no: i + 1 })).filter((w) => zones.includes(w.zone));
  return {
    floor, zones, warps, lift: zones.includes(1), hasKey: holdsKey(cfg, rs, board),
    doors: doors.filter((d) => d.zones.some((z) => zones.includes(z))),
    keyHere: floor === cfg.keyAt[0] && zones.includes(cfg.keyAt[1]) && !holdsKey(cfg, rs, board),
  };
}

const band = (edges, v) => edges.filter((e) => v >= e).length - 1;
/** Every panel with the room it stands in and the one it leads to. Rooms are counted from the top left. */
export function roomPads(cfg) {
  const room = (x, y) => band(cfg.rows, y) * cfg.cols.length + band(cfg.cols, x) + 1;
  return cfg.pads.flatMap(([xa, ya, xb, yb], i) => [
    { id: i * 2, x: xa, y: ya, room: room(xa, ya), to: room(xb, yb) }, { id: i * 2 + 1, x: xb, y: yb, room: room(xb, yb), to: room(xa, ya) },
  ]);
}

/* ------------------------------------------------------------------ */
/* Boulders                                                            */
/* ------------------------------------------------------------------ */

/** `{ at, rocks }` in the numbers of the original map. */
export const rockSpot = (cfg, board) => ({ at: board.at || cfg.start, rocks: board.rocks || cfg.rocks });
const rockTile = (cfg, [x, y]) => tileAt(cfg.rows, [x - cfg.origin[0], y - cfg.origin[1]]);
const rockOn = (rocks, at) => rocks.findIndex((r) => samePlace(r, at));
/** Can the player walk from `from` to `to` around the boulders? */
function reaches(cfg, rocks, from, to) {
  const seen = new Set([String(from)]);
  const way = [from];
  for (const at of way) {
    if (samePlace(at, to)) return true;
    for (const dir of Object.keys(DIRS)) {
      const next = stepFrom(at, dir);
      if (rockTile(cfg, next) === '#' || rockOn(rocks, next) >= 0 || seen.has(String(next))) continue;
      seen.add(String(next));
      way.push(next);
    }
  }
  return false;
}
function pushRock(cfg, board, i, dir, stand) {
  const { rocks } = rockSpot(cfg, board);
  const to = stepFrom(rocks[i], dir);
  if (rockTile(cfg, to) === '#' || rockOn(rocks, to) >= 0) return { ok: false, line: 'stuck' };
  board.past = [...board.past, [i, dir, stand]].slice(-UNDO_MAX);
  board.at = [...rocks[i]];
  board.rocks = rocks.map((r, n) => (n === i ? to : [...r]));
  const solved = cfg.plates.every((p) => rockOn(board.rocks, p) >= 0);
  return { ok: true, solved, line: solved ? 'done' : cfg.plates.some((p) => samePlace(p, to)) ? 'fit' : 'push' };
}

/* ------------------------------------------------------------------ */
/* Moves                                                               */
/* ------------------------------------------------------------------ */

const no = (line) => ({ ok: false, line });
/** `(cfg, board, move, { rs, rng })` → `{ ok, line, solved }`; `line` = which of the lines of the puzzle tells it. */
const ACT = {
  /** `{ can }`. A miss after the first switch hides both anew. */
  vermilion_trash(cfg, board, { can }, { rng }) {
    if (!whole(can, CANS)) return no('miss');
    if (!board.firstOpen) {
      board.firstOpen = can === board.first;
      return { ok: true, line: board.firstOpen ? 'first' : 'miss' };
    }
    if (can === board.first) return { ok: true, line: 'miss' };
    if (can === board.second) return { ok: true, solved: true, line: 'both' };
    Object.assign(board, hideSwitches(rng));
    return { ok: true, line: 'relock' };
  },
  /** `{ dir, one }`: `one` = a single step. */
  hideout_spin(cfg, board, { dir, one }) {
    const { i, floor, at } = spinSpot(cfg, board);
    const res = !DIRS[dir] ? null : one ? spinStep(floor.rows, at, dir) : spinWalk(floor, at, dir);
    if (!res) return no('wall');
    if (!samePlace(res.at, floor.goal)) {
      Object.assign(board, { floor: i, at: res.at });
      return { ok: true, line: res.slid ? 'slide' : '' };
    }
    if (i === cfg.floors.length - 1) return { ok: true, solved: true, line: 'done' };
    Object.assign(board, { floor: i + 1, at: null });
    return { ok: true, line: 'next' };
  },
  /** `{ lift: '5F' }`, `{ warp: id }`, `{ door: i }` or `{ take: true }`. */
  silph_warp(cfg, board, move, { rs }) {
    const view = towerView(cfg, rs, board);
    if (move.take) {
      if (!view.keyHere) return no('locked');
      board.key = true;
      return { ok: true, line: 'key' };
    }
    if (move.door !== undefined) {
      const door = view.doors.find((d) => d.i === move.door);
      if (door?.open) return no('open');
      if (!door || !view.hasKey) return no('locked');
      board.open = [...board.open, doorId(view.floor, door.i)];
      return { ok: true, line: 'opened' };
    }
    if (move.lift !== undefined) {
      if (!view.lift || !cfg.floors.includes(move.lift)) return no('locked');
      Object.assign(board, { floor: move.lift, zone: 1 });
      return { ok: true, line: 'lift' };
    }
    const warp = view.warps.find((w) => w.id === move.warp);
    if (!warp) return no('locked');
    [board.floor, board.zone] = warp.to;
    if (!board.seen.includes(warp.id)) board.seen.push(warp.id);
    const solved = warp.to[0] === cfg.goal[0] && warp.to[1] === cfg.goal[1];
    return { ok: true, solved, line: solved ? 'done' : 'warp' };
  },
  /** `{ pad: id }`. */
  saffron_warp(cfg, board, move) {
    const room = board.room ?? cfg.start;
    const pad = roomPads(cfg).find((p) => p.id === move.pad && p.room === room);
    if (!pad) return no('start');
    board.trail = [...board.trail, room].slice(-60);
    board.room = pad.to;
    if (!board.seen.includes(pad.id)) board.seen.push(pad.id);
    const solved = pad.to === cfg.goal;
    return { ok: true, solved, line: solved ? 'done' : 'warp' };
  },
  /** Depth 0 = before the door (`{ word }`), 1 = the first room (`{ hole: 'center' }`), then a hole in each of four directions. */
  dotted_hole(cfg, board, { word, hole }) {
    if (board.depth === 0) {
      if (word !== cfg.need) return no('wrong');
      board.depth = 1;
      return { ok: true, line: 'door' };
    }
    if (board.depth === 1) {
      if (hole !== 'center') return no('center');
      board.depth = 2;
      return { ok: true, line: 'fall' };
    }
    if (!DIRS[hole]) return no('fall');
    if (hole !== cfg.answers[board.depth - 2]) {
      board.depth = 1;
      return { ok: true, line: 'back' };
    }
    board.depth += 1;
    const solved = board.depth - 2 >= cfg.answers.length;
    return { ok: true, solved, line: solved ? 'done' : 'fall' };
  },
  /** `{ rock, dir }` walks behind the boulder and pushes, `{ dir }` moves the player, `{ undo: true }` takes one push back. */
  tanoby_key(cfg, board, { rock, dir, undo }) {
    const { at, rocks } = rockSpot(cfg, board);
    if (undo) {
      const last = board.past.at(-1);
      if (!last) return no('start');
      board.rocks = rocks.map((r, i) => (i === last[0] ? stepFrom(r, BACK[last[1]]) : [...r]));
      board.at = [...last[2]];
      board.past = board.past.slice(0, -1);
      return { ok: true, line: 'undo' };
    }
    if (!DIRS[dir]) return no('stuck');
    if (rock !== undefined) {
      if (!rocks[rock]) return no('stuck');
      const behind = stepFrom(rocks[rock], BACK[dir]);
      if (rockTile(cfg, behind) === '#' || rockOn(rocks, behind) >= 0 || !reaches(cfg, rocks, at, behind)) return no('far');
      return pushRock(cfg, board, rock, dir, [...at]);
    }
    const next = stepFrom(at, dir);
    if (rockTile(cfg, next) === '#') return no('wall');
    const i = rockOn(rocks, next);
    if (i >= 0) return pushRock(cfg, board, i, dir, [...at]);
    Object.assign(board, { at: next, rocks: rocks.map((r) => [...r]) });
    return { ok: true, line: '' };
  },
};

/**
 * One move: `{ ok, solved, textKo, state }`. `ok: false` = nothing happened, `textKo` says why. The last move keeps the board in `state`, while the
 * save only remembers that it is solved.
 */
export function actPuzzle(db, rs, id, move, rng = Math.random) {
  const cfg = puzzleCfg(db, id);
  if (!cfg) return { ok: false, solved: false, textKo: '없는 퍼즐이에요.', state: null };
  if (isPuzzleSolved(rs, id)) return { ok: false, solved: true, textKo: '이미 푼 퍼즐이에요.', state: null };
  const state = puzzleOf(rs, id, rng);
  // The hidden move opens the door and moves the boulders; past the door nobody asks for it again.
  const needKo = id === 'dotted_hole' && (state.depth > 0 || move?.word !== cfg.need) ? '' : puzzleNeedKo(db, rs, cfg);
  if (needKo) return { ok: false, solved: false, textKo: needKo, state };
  const { ok, solved = false, line } = ACT[id](cfg, state, move || {}, { rs, rng });
  const textKo = [cfg.lines[line] ?? ''].flat().join(' ');
  if (solved) finish(rs, id);
  return { ok, solved, textKo, state };
}

/* ------------------------------------------------------------------ */
/* Braille                                                             */
/* ------------------------------------------------------------------ */

const dots = (list) => Object.fromEntries(list.trim().split(/\s+/).map((e) => { const [ko, ...cells] = e.split(/[:+]/); return [ko, cells.map((c) => [...c].map(Number))]; }));
const FIRST = dots('ㄱ:4 ㄴ:14 ㄷ:24 ㄹ:5 ㅁ:15 ㅂ:45 ㅅ:6 ㅈ:46 ㅊ:56 ㅋ:124 ㅌ:125 ㅍ:145 ㅎ:245 ㄲ:6+4 ㄸ:6+24 ㅃ:6+45 ㅆ:6+6 ㅉ:6+46');
const VOWEL = dots('ㅏ:126 ㅑ:345 ㅓ:234 ㅕ:156 ㅗ:136 ㅛ:346 ㅜ:134 ㅠ:146 ㅡ:246 ㅣ:135 ㅐ:1235 ㅔ:1345 ㅒ:345+1235 ㅖ:34 ㅘ:1236 ㅙ:1236+1235 ㅚ:13456 ㅝ:1234 ㅞ:1234+1235 ㅟ:134+1235 ㅢ:2456');
const LAST = dots('ㄱ:1 ㄴ:25 ㄷ:35 ㄹ:2 ㅁ:26 ㅂ:12 ㅅ:3 ㅇ:2356 ㅈ:13 ㅊ:23 ㅋ:235 ㅌ:236 ㅍ:256 ㅎ:356 ㅆ:34');
const MARK = dots('.:256 ,:5');
const FIRSTS = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'];
const VOWELS = [...'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'];
const LASTS = ['', 'ㄱ', 'ㄱㄱ', 'ㄱㅅ', 'ㄴ', 'ㄴㅈ', 'ㄴㅎ', 'ㄷ', 'ㄹ', 'ㄹㄱ', 'ㄹㅁ', 'ㄹㅂ', 'ㄹㅅ', 'ㄹㅌ', 'ㄹㅍ', 'ㄹㅎ', 'ㅁ', 'ㅂ', 'ㅂㅅ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
const PARTS = { first: FIRST, vowel: VOWEL, last: LAST };
/** The cells of one letter for the table: `part` = `first`, `vowel` or `last`. */
export const brailleLetter = (part, ko) => PARTS[part]?.[ko] || [];
/** The cells of a text, letter by letter; `[]` = a space. The silent ㅇ in front of a vowel is not written. */
export const brailleOf = (text) => [...text].flatMap((ch) => {
  const n = ch.charCodeAt(0) - 0xac00;
  if (!(n >= 0 && n < 11172)) return ch === ' ' ? [[]] : MARK[ch] || [];
  return [...(FIRST[FIRSTS[Math.floor(n / 588)]] || []), ...VOWEL[VOWELS[Math.floor((n % 588) / 28)]], ...[...LASTS[n % 28]].flatMap((ko) => LAST[ko])];
});
/** `점 4와 6`, for ears instead of fingers. */
export const dotsKo = (cell) => {
  const names = cell.map((n) => `${n}${n === cell.at(-1) ? '' : [1, 3, 6].includes(n) ? '과' : '와'}`);
  return `점 ${names.join(' ')}`;
};
