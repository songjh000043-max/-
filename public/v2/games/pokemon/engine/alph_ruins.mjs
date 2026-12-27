/**
 * The ruins with the sliding stone tablets: four chambers, the letters of Unown each of them wakes, the hidden rooms behind them, the notebook
 * of the laboratory and the fossils in the rocks outside.
 *
 * `cfg` = `alphRuins` of the region's facilities (engine/town_services.mjs). A board is 6×6: the picture belongs on the 4×4 in the middle, the
 * border is room to put pieces down. A piece may go to any empty cell, so no board can become unsolvable. Pure ES module, no DOM.
 */
import { shinyRolls } from './charms.mjs';
import { giveWildLook } from './looks.mjs';
import { createMon } from './pokemon.mjs';
import { hasHM, regionOf } from './region.mjs';

export const ALPH_KIND = 'alphRuins';
export const SIDE = 6;
export const CELLS = SIDE * SIDE;
export const PIECES = 16;
export const FIXED = 4;
export const FIRST_LETTERS = 26;
export const ALL_LETTERS = 28;
const BAG_MAX = 999;

const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const texts = (v) => [...new Set((Array.isArray(v) ? v : []).filter((x) => typeof x === 'string'))];
const fits = (v, n) => Number.isInteger(v) && v >= 0 && v < n;
const heldOf = (rs, slug) => Number(rs?.bag?.[slug]) || 0;
function addItem(rs, slug, qty = 1) {
  rs.bag ??= {};
  rs.bag[slug] = Math.min(BAG_MAX, heldOf(rs, slug) + qty);
}
const shuffle = (list, rng) => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

/* ------------------------------------------------------------------ */
/* Board                                                               */
/* ------------------------------------------------------------------ */

/** The cell piece `n` belongs on. */
export const homeCell = (n) => (1 + Math.floor(n / 4)) * SIDE + 1 + (n % 4);
const PIECE_LIST = Array.from({ length: PIECES }, (_, n) => n);
const HOMES = new Map(PIECE_LIST.map((n) => [homeCell(n), n]));
export const isHome = (cell) => HOMES.has(cell);

export const isSolved = (board) => Boolean(board) && PIECE_LIST.every((n) => board.cells[homeCell(n)] === n && board.turns[n] === 0);

export function makeBoard(rng = Math.random) {
  const order = shuffle(PIECE_LIST, rng);
  const fixed = order.slice(0, FIXED).sort((a, b) => a - b);
  const loose = order.slice(FIXED);
  const cells = Array(CELLS).fill(null);
  const turns = Array(PIECES).fill(0);
  for (const n of fixed) cells[homeCell(n)] = n;
  const free = shuffle(cells.flatMap((c, i) => (c == null ? [i] : [])), rng);
  loose.forEach((n, i) => {
    cells[free[i]] = n;
    turns[n] = Math.floor(rng() * 4);
  });
  const board = { cells, turns, fixed, moves: 0 };
  if (isSolved(board)) turns[loose[0]] = 1;
  return board;
}

export function normalizeBoard(raw) {
  if (!isObject(raw) || !Array.isArray(raw.cells) || raw.cells.length !== CELLS || !Array.isArray(raw.turns) || raw.turns.length !== PIECES || !Array.isArray(raw.fixed)) return null;
  const placed = raw.cells.filter((c) => c != null);
  if (placed.length !== PIECES || new Set(placed).size !== PIECES || !placed.every((n) => fits(n, PIECES)) || !raw.turns.every((t) => fits(t, 4))) return null;
  const fixed = [...new Set(raw.fixed)];
  if (fixed.length !== FIXED || !fixed.every((n) => fits(n, PIECES) && raw.cells[homeCell(n)] === n && raw.turns[n] === 0)) return null;
  return { cells: raw.cells.map((c) => c ?? null), turns: [...raw.turns], fixed, moves: Math.max(0, Math.floor(Number(raw.moves) || 0)) };
}

/** Slides the piece on `from` to the empty cell `to`. False = nothing moved. */
export function movePiece(board, from, to) {
  const n = board?.cells[from];
  if (n == null || from === to || !fits(to, CELLS) || board.cells[to] != null || board.fixed.includes(n)) return false;
  board.cells[to] = n;
  board.cells[from] = null;
  board.moves += 1;
  return true;
}

/** A quarter turn to the right. */
export function turnPiece(board, piece) {
  if (!board || !fits(piece, PIECES) || board.fixed.includes(piece)) return false;
  board.turns[piece] = (board.turns[piece] + 1) % 4;
  board.moves += 1;
  return true;
}

/* ------------------------------------------------------------------ */
/* Save                                                                */
/* ------------------------------------------------------------------ */

/** Always a new, detached object. */
export function normalizeAlphRuins(raw) {
  const r = isObject(raw) ? raw : {};
  const solved = texts(r.solved);
  return {
    boards: Object.fromEntries(Object.entries(isObject(r.boards) ? r.boards : {}).flatMap(([id, b]) => {
      const board = normalizeBoard(b);
      return board ? [[id, board]] : [];
    })),
    solved,
    skipped: texts(r.skipped).filter((id) => solved.includes(id)),
    rooms: texts(r.rooms),
    /** Looks of the Unown caught so far. */
    letters: texts(r.letters),
    /** The last page of the notebook that was written. 0 = no notebook yet. */
    pages: Math.max(0, Math.min(9, Math.floor(Number(r.pages) || 0))),
    /** `room:slug` of what was picked up in the hidden rooms. */
    taken: texts(r.taken),
  };
}

const known = new WeakSet();
export function alphOf(rs) {
  if (!known.has(rs.alphRuins)) {
    rs.alphRuins = normalizeAlphRuins(rs.alphRuins);
    known.add(rs.alphRuins);
  }
  return rs.alphRuins;
}

/* ------------------------------------------------------------------ */
/* Chambers                                                            */
/* ------------------------------------------------------------------ */

export const roomOf = (cfg, id) => cfg.rooms.find((r) => r.id === id) || null;
/** Why this chamber cannot be reached yet ('' = it can). */
export const roomLock = (db, rs, room) => (room.hm.every((id) => hasHM(rs, id, db)) ? '' : room.lockKo);

/** The board of a chamber; the first look at it deals the pieces. */
export function boardOf(rs, id, rng = Math.random) {
  const s = alphOf(rs);
  return s.boards[id] ||= makeBoard(rng);
}
export function resetBoard(rs, id, rng = Math.random) {
  const s = alphOf(rs);
  if (s.solved.includes(id)) return null;
  s.boards[id] = makeBoard(rng);
  return s.boards[id];
}

/** The tablet is complete: its letters wake. True the first time. */
export function solveRoom(rs, id) {
  const s = alphOf(rs);
  if (s.solved.includes(id) || !isSolved(s.boards[id])) return false;
  s.solved.push(id);
  return true;
}

/** The researcher completes the tablet. Once for each one; paying for it is up to the caller. */
export function skipPuzzle(rs, id) {
  const s = alphOf(rs);
  if (s.solved.includes(id)) return { ok: false, reason: '이미 맞춘 석판이에요.' };
  const { fixed, moves } = boardOf(rs, id);
  const cells = Array(CELLS).fill(null);
  for (const n of PIECE_LIST) cells[homeCell(n)] = n;
  s.boards[id] = { cells, turns: Array(PIECES).fill(0), fixed, moves };
  s.solved.push(id);
  s.skipped.push(id);
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* Hidden rooms                                                        */
/* ------------------------------------------------------------------ */

/** Can the wall of this chamber be opened now? `gateOpen(key)` answers for the story. */
export function secretReady(rs, room, gateOpen) {
  const { kind, item, mon, gate } = room.secret;
  if (gate && !gateOpen(gate)) return false;
  if (kind === 'item') return heldOf(rs, item) > 0;
  if (kind === 'flash') return heldOf(rs, 'tm-flash') > 0 || (rs.party || []).some((m) => m && !m.isEgg && m.moves?.some((x) => (x.slug || x) === 'flash'));
  return (rs.party || []).some((m) => m && !m.isEgg && String(m.key) === mon);
}

export function openSecret(rs, room, gateOpen) {
  const s = alphOf(rs);
  if (!s.solved.includes(room.id)) return { ok: false, reason: '석판을 먼저 맞춰 주세요.' };
  if (s.rooms.includes(room.id)) return { ok: false, reason: '이미 열린 방이에요.' };
  if (!secretReady(rs, room, gateOpen)) return { ok: false, reason: '아무 일도 일어나지 않았다...' };
  if (room.secret.use) {
    rs.bag[room.secret.item] -= 1;
    if (rs.bag[room.secret.item] <= 0) delete rs.bag[room.secret.item];
  }
  s.rooms.push(room.id);
  return { ok: true };
}

export const secretItems = (rs, room) => room.items.map((slug) => ({ slug, taken: alphOf(rs).taken.includes(`${room.id}:${slug}`) }));
export function takeSecretItem(rs, room, slug) {
  const s = alphOf(rs);
  const key = `${room.id}:${slug}`;
  if (!s.rooms.includes(room.id) || !room.items.includes(slug) || s.taken.includes(key)) return { ok: false, reason: '이미 주운 도구예요.' };
  if (heldOf(rs, slug) >= BAG_MAX) return { ok: false, reason: '더 이상 담을 수 없어요.' };
  addItem(rs, slug);
  s.taken.push(key);
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* Unown                                                               */
/* ------------------------------------------------------------------ */

/** Letters awake under the ruins, in the order of the alphabet. */
export const openLetters = (cfg, rs) => {
  const { solved } = alphOf(rs);
  const awake = new Set(cfg.rooms.filter((r) => solved.includes(r.id)).flatMap((r) => r.letters));
  return cfg.letters.map((l) => l.look).filter((look) => awake.has(look));
};
const FIRST_26 = (cfg) => cfg.letters.slice(0, FIRST_LETTERS).map((l) => l.look);
/** `!` and `?` come out at the entrance once every letter is caught, all tablets and hidden rooms are done and the notebook says so. */
export function marksAwake(cfg, rs) {
  const s = alphOf(rs);
  return FIRST_26(cfg).every((l) => s.letters.includes(l)) && cfg.rooms.every((r) => s.solved.includes(r.id) && s.rooms.includes(r.id)) && s.pages >= 8;
}

/** The letter met next: half of the time one not caught yet, otherwise any that is awake. Null = nothing lives here. */
export function drawLetter(cfg, rs, { entrance = false, rng = Math.random } = {}) {
  const awake = entrance ? (marksAwake(cfg, rs) ? cfg.letters.slice(FIRST_LETTERS).map((l) => l.look) : []) : openLetters(cfg, rs);
  if (!awake.length) return null;
  const { letters } = alphOf(rs);
  const fresh = awake.filter((l) => !letters.includes(l));
  const pool = rng() < cfg.newLetterRate && fresh.length ? fresh : awake;
  return pool[Math.floor(rng() * pool.length)];
}

/** Options for `createBattle`, or null. */
export function meetUnown(db, cfg, rs, { entrance = false, rng = Math.random } = {}) {
  const look = drawLetter(cfg, rs, { entrance, rng });
  if (look == null) return null;
  const mon = giveWildLook(createMon(db, cfg.unownKey, cfg.unownLv, { originRegion: regionOf(db).id, metLocation: cfg.placeKo, metLevel: cfg.unownLv, shinyRolls: shinyRolls(rs) }), { looks: [look] });
  return { kind: 'wild', wildMon: mon, catchable: true, spotKind: 'walk', stageId: null, ...cfg.scene, special: { kind: ALPH_KIND } };
}

/** Writes the letters of every Unown the player has into the notebook. Returns the new ones. */
export function noteLetters(cfg, rs) {
  const s = alphOf(rs);
  const own = [...(rs.party || []), ...(rs.boxes || []).flat(), ...(rs.pcOverflow || [])].filter((m) => m && !m.isEgg && String(m.key) === cfg.unownKey);
  const fresh = [...new Set(own.map((m) => m.look || ''))].filter((l) => !s.letters.includes(l) && cfg.letters.some((x) => x.look === l));
  s.letters.push(...fresh);
  return fresh;
}

/* ------------------------------------------------------------------ */
/* Laboratory: notebook, rocks, fossils                                */
/* ------------------------------------------------------------------ */

const pageReady = (rs, page) => {
  const s = alphOf(rs);
  return s.letters.length >= (page.need.letters || 0) && s.rooms.length >= (page.need.rooms || 0);
};
/** What the laboratory has for the player: `{ kind: 'note' }`, `{ kind: 'page', page }` or null. */
export function labNews(cfg, rs) {
  const s = alphOf(rs);
  if (!s.solved.length) return null;
  if (!s.pages) return { kind: 'note' };
  const page = cfg.pages.find((p) => p.page === s.pages + 1);
  return page && pageReady(rs, page) ? { kind: 'page', page } : null;
}

/** The notebook, or its next page with the present for it. */
export function takeNews(cfg, rs) {
  const news = labNews(cfg, rs);
  if (!news) return { ok: false, reason: '새로 알아낸 것이 없어요.' };
  const s = alphOf(rs);
  if (news.kind === 'note') {
    s.pages = 3;
    rs.bag ??= {};
    rs.bag[cfg.note] = 1;
    return { ok: true, ...news, reward: { slug: cfg.note, qty: 1 } };
  }
  const { page, reward } = news.page;
  if (reward && heldOf(rs, reward.slug) + reward.qty > BAG_MAX) return { ok: false, reason: '가방에 자리가 없어요.' };
  s.pages = page;
  if (reward) addItem(rs, reward.slug, reward.qty);
  return { ok: true, ...news, reward };
}

/** One rock outside: a wild Pokémon, a fossil (each at its own rate among the rocks without one), or nothing. */
export function smashRock(db, cfg, rs, stage, rng = Math.random) {
  if (!hasHM(rs, cfg.smash.hm, db)) return { ok: false, reason: '바위깨기를 얻으면 깰 수 있어요.' };
  const pool = (stage?.encounters?.pool || []).filter((e) => e.spot === cfg.smash.hm);
  if (pool.length && rng() * 100 < cfg.smash.wildRate) {
    let roll = rng() * pool.reduce((n, e) => n + Number(e.rate), 0);
    const e = pool.find((x) => (roll -= Number(x.rate)) < 0) || pool.at(-1);
    const level = e.minLv + Math.floor(rng() * (e.maxLv - e.minLv + 1));
    const mon = createMon(db, e.key, level, { originRegion: regionOf(db).id, metLocation: cfg.placeKo, metLevel: level, shinyRolls: shinyRolls(rs) });
    return {
      ok: true,
      mon,
      opts: { kind: 'wild', wildMon: mon, catchable: true, spotKind: 'walk', stageId: null, bg: stage.bg, enemyGround: stage.enemyGround, playerGround: stage.playerGround, special: { kind: ALPH_KIND } },
    };
  }
  let roll = rng() * 100;
  const found = cfg.fossils.find((f) => (roll -= f.rate) < 0);
  if (!found || heldOf(rs, found.item) >= BAG_MAX) return { ok: true };
  addItem(rs, found.item);
  return { ok: true, item: found.item };
}
