/**
 * A house of trick rooms, one after another: small trees, rocks with numbers behind them, a dark room with lamps, boulders for holes, dolls that
 * ask, and arrows in the floor with a lever that turns them. In each a scroll holds the password of the door.
 *
 * Boards and words are data (`trickHouse` of the region's facilities, engine/town_services.mjs). To solve a room is free, however often it goes
 * wrong; who pays for the way around it (`skipRoom`) gets the same prize. Save: the ids of the rooms done, `rs[<region>].trick`; a board left
 * half-way lives as long as the page. Pure ES module, no DOM.
 *
 * Tiles: `#` wall, `.` floor, `S` start, `K` scroll, `G` door, `T` a tree that can be cut, `t` one that cannot, `B` a rock to smash (`numbers` say
 * what lies behind it), `L` lamp, `R` boulder, `O` hole, `Q` doll (`quiz`, in the order of the board), `!` lever, `<` `>` `^` `v` arrows, `o` where they let go.
 */
import { withJosa } from './josa.mjs';
import { DIRS, spinStep } from './kanto_puzzle.mjs';
import { hasHM, hmBadgeLockKo, regionOf } from './region.mjs';
import { facilitiesOf, giveItem } from './town_services.mjs';

export const TRICK_UNDO = 30;
const TURNED = { '<': '>', '>': '<', '^': 'v', v: '^' };
const SOLID = '#t';
const same = (a, b) => a[0] === b[0] && a[1] === b[1];
const key = ([x, y]) => `${x},${y}`;
const step = ([x, y], dir) => [x + DIRS[dir][0], y + DIRS[dir][1]];

/** The house of this region, null while the facilities are not read yet. */
export const trickHouse = (db) => facilitiesOf(db)?.trickHouse || null;
export const roomDef = (db, id) => trickHouse(db)?.rooms.find((r) => r.id === id) || null;

const solvedIds = (db, rs) => rs?.[regionOf(db)?.id]?.trick || [];
export const isRoomSolved = (db, rs, id) => solvedIds(db, rs).includes(id);
/** Why a room is still closed ('' = it is open): they open one after another with the badges. */
export function roomLock(db, rs, id, dev = false) {
  const room = roomDef(db, id);
  if (!room) return '없는 방이에요';
  if (dev || (rs?.badges?.length || 0) >= room.badges) return '';
  return `배지 ${room.badges}개를 모으면 열려요`;
}
/** The room to go on with: the first open one that is not solved. */
export const nextRoom = (db, rs, dev = false) => trickHouse(db)?.rooms.find((r) => !isRoomSolved(db, rs, r.id) && !roomLock(db, rs, r.id, dev)) || null;

/** Every tile of one sort, in the order of the board. */
const spots = (room, tile) => room.rows.flatMap((row, y) => [...row].flatMap((c, x) => (c === tile ? [[x, y]] : [])));
const tileOf = (room, [x, y]) => room.rows[y]?.[x] ?? '#';

/** A board at its start. Nothing is drawn by lot: the same room is the same for everybody. */
export function newRoom(room) {
  return { at: spots(room, 'S')[0], face: 'up', scroll: false, gone: [], lit: [], rocks: spots(room, 'R'), filled: [], met: 0, turned: false, asking: false, coding: false, done: false, past: [] };
}

/** The arrows as they point now. */
export const rowsNow = (room, board) => (board.turned ? room.rows.map((row) => [...row].map((c) => TURNED[c] || c).join('')) : room.rows);

/** What stands on a tile now: the letter of the board, `.` where it has been cleared away, `R` for a boulder. */
export function tileNow(room, board, at) {
  if (board.rocks.some((r) => same(r, at))) return 'R';
  const tile = tileOf({ rows: rowsNow(room, board) }, at);
  if (tile === 'S' || tile === 'R') return '.';
  if ((tile === 'T' || tile === 'B') && board.gone.includes(key(at))) return '.';
  if (tile === 'O' && board.filled.includes(key(at))) return '.';
  if (tile === 'Q' && spots(room, 'Q').findIndex((q) => same(q, at)) < board.met) return '.';
  if (tile === 'K' && board.scroll) return '.';
  return tile;
}

/** Can the player see it? Only a dark room hides anything: near the player and around a lamp that burns there is light. */
export function isLit(room, board, [x, y]) {
  if (room.kind !== 'dark' || board.done) return true;
  const near = ([a, b], far) => Math.max(Math.abs(a - x), Math.abs(b - y)) <= far;
  return near(board.at, 1) || spots(room, 'L').some((l) => board.lit.includes(key(l)) && near(l, 2));
}

/** The numbers found so far, in the order of the door; null = still behind its rock. */
export const numbersFound = (room, board) => (room.numbers || []).map(([x, y, n]) => (board.gone.includes(key([x, y])) ? n : null));
export const codeOf = (room) => (room.numbers || []).map(([, , n]) => n).join('');

/** What the door still waits for, as the name of a line; '' = it opens. */
function doorWants(room, board) {
  if (!board.scroll) return 'locked';
  if (room.kind === 'numbers') return numbersFound(room, board).includes(null) ? 'numbers' : 'code';
  if (room.kind === 'dark' && board.lit.length < spots(room, 'L').length) return 'dark';
  return '';
}

/** Why the hidden move of a room cannot be used ('' = it can, or none is asked for). */
export function roomNeedKo(db, rs, room) {
  if (!room?.need || hasHM(rs, room.need, db)) return '';
  const hm = db?.rules?.hms?.find((h) => h.id === room.need);
  return hmBadgeLockKo(db, rs, room.need) || `${withJosa(hm?.nameKo || '비전머신', '이', '가')} 필요해요. ${hm?.fromKo || ''}`.trim();
}

const no = (line) => ({ ok: false, line });
const yes = (line = '') => ({ ok: true, line });

function pushBoulder(room, board, i, dir) {
  const to = step(board.rocks[i], dir);
  const tile = tileNow(room, board, to);
  if (!['.', 'O'].includes(tile)) return no('stuck');
  board.past = [...board.past, { at: board.at, face: board.face, rocks: board.rocks, filled: board.filled }].slice(-TRICK_UNDO);
  board.at = [...board.rocks[i]];
  board.rocks = board.rocks.map((r, n) => (n === i ? to : r));
  if (tile !== 'O') return yes('push');
  board.rocks = board.rocks.filter((_, n) => n !== i);
  board.filled = [...board.filled, key(to)];
  return yes('fit');
}

/** One step in a direction and what it meets. */
function walk(room, board, dir) {
  if (!DIRS[dir]) return no('wall');
  board.face = dir;
  const to = step(board.at, dir);
  const boulder = board.rocks.findIndex((r) => same(r, to));
  if (boulder >= 0) return pushBoulder(room, board, boulder, dir);
  const tile = tileNow(room, board, to);
  if (tile === 't') return no('thick');
  if (SOLID.includes(tile)) return no('wall');
  if (tile === 'O') return no('hole');
  if (tile === 'T') { board.gone = [...board.gone, key(to)]; return yes('cut'); }
  if (tile === 'B') {
    board.gone = [...board.gone, key(to)];
    const found = room.numbers.findIndex(([x, y]) => same([x, y], to));
    return found < 0 ? yes('smash') : { ok: true, line: 'number', nth: found };
  }
  if (tile === 'L') {
    if (board.lit.includes(key(to))) return no('burning');
    board.lit = [...board.lit, key(to)];
    return yes(board.lit.length === spots(room, 'L').length ? 'allLit' : 'lit');
  }
  if (tile === 'Q') { board.asking = true; return yes('ask'); }
  if (tile === 'G') {
    const wants = doorWants(room, board);
    if (wants === 'code') { board.coding = true; return yes('code'); }
    if (wants) return no(wants);
    board.done = true;
    return yes('done');
  }
  // The arrows carry whoever steps on them; everything else is one tile.
  const slide = TURNED[tile] ? spinStep(rowsNow(room, board).map((row) => row.replace('G', '#')), board.at, dir) : null;
  board.at = slide ? slide.at : to;
  const under = tileNow(room, board, board.at);
  if (under === 'K') { board.scroll = true; return yes('scroll'); }
  if (under === '!') { board.turned = !board.turned; return yes('lever'); }
  return yes(slide ? 'slide' : '');
}

/** The ways to a tile over plain floor, `null` = there is none. The last step may meet something, the ones before it never do. */
export function pathTo(room, board, to) {
  const way = new Map([[key(board.at), []]]);
  const list = [board.at];
  for (const at of list) {
    for (const dir of Object.keys(DIRS)) {
      const next = step(at, dir);
      if (way.has(key(next)) || !isLit(room, board, next)) continue;
      const tile = tileNow(room, board, next);
      const path = [...way.get(key(at)), dir];
      if (same(next, to)) return SOLID.includes(tile) ? null : path;
      if (!['.', 'o'].includes(tile)) continue;
      way.set(key(next), path);
      list.push(next);
    }
  }
  return null;
}

/** The question of the doll the player stands before: `{ ask, options, answer }`, null = nobody asks. */
export const questionOf = (room, board) => (board.asking ? room.quiz?.[board.met] || null : null);

/**
 * One move on the board: `{ dir }`, `{ to: [x, y] }`, `{ answer: n }`, `{ code: '1234' }`, `{ close: true }` or `{ undo: true }` →
 * `{ ok, done, textKo }`. `ok: false` = nothing changed, `textKo` says why.
 */
export function actRoom(db, rs, room, board, move) {
  const tell = ({ ok, line, nth }) => {
    const say = { ...trickHouse(db)?.lines, ...room.lines };
    const textKo = [say[line] ?? ''].flat().join(' ').replace('{password}', room.password).replace('{nth}', nth === undefined ? '' : `${nth + 1}`)
      .replace('{number}', nth === undefined ? '' : `${room.numbers[nth][2]}`);
    return { ok, done: board.done, line, textKo };
  };
  if (board.done) return tell(no('done'));
  const needKo = roomNeedKo(db, rs, room);
  if (needKo) return { ok: false, done: false, line: 'need', textKo: needKo };
  if (move.close) { Object.assign(board, { asking: false, coding: false }); return tell(yes()); }
  const question = questionOf(room, board);
  if (question) {
    if (move.answer === undefined) return tell(no('answer'));
    board.asking = false;
    if (move.answer !== question.answer) {
      Object.assign(board, newRoom(room));
      return tell(yes('wrong'));
    }
    board.met += 1;
    return tell(yes('right'));
  }
  if (board.coding) {
    if (move.code === undefined) return tell(no('code'));
    if (move.code !== codeOf(room)) return tell(no('badCode'));
    Object.assign(board, { coding: false, done: true });
    return tell(yes('done'));
  }
  if (move.undo) {
    const last = board.past.at(-1);
    if (!last) return tell(no('noUndo'));
    Object.assign(board, last, { past: board.past.slice(0, -1) });
    return tell(yes('undo'));
  }
  if (move.to) {
    const path = pathTo(room, board, move.to);
    if (!path) return tell(no('far'));
    let res = no('far');
    for (const dir of path) res = walk(room, board, dir);
    return tell(res);
  }
  return tell(walk(room, board, move.dir));
}

/** What a room hands over: `[[slug, count], …]`. */
export const prizesOf = (room) => room.prizes || [];
function finish(db, rs, room) {
  const own = rs[regionOf(db).id];
  own.trick = [...(own.trick || []), room.id];
  for (const [slug, n] of prizesOf(room)) giveItem(rs, slug, n);
  return { ok: true, prizes: prizesOf(room) };
}
/** The door is open: the room is remembered and the prize is in the bag. Once. */
export function solveRoom(db, rs, id, board) {
  const room = roomDef(db, id);
  if (!room || !board?.done || isRoomSolved(db, rs, id)) return { ok: false, reason: '이미 푼 방이에요.' };
  return finish(db, rs, room);
}
/** The way around, called once it is paid for. No lot, no clock: it runs twice (`payThenDo`). */
export function skipRoom(db, rs, id, dev = false) {
  const room = roomDef(db, id);
  const lock = roomLock(db, rs, id, dev);
  if (lock) return { ok: false, reason: `${lock}.` };
  if (isRoomSolved(db, rs, id)) return { ok: false, reason: '이미 푼 방이에요.' };
  return finish(db, rs, room);
}
