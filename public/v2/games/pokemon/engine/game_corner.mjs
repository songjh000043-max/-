/**
 * Veilstone's Game Corner: Voltorb Flip (the rules of HeartGold / SoulSilver's voltorb_flip_game.c) and the prizes
 * of Platinum's exchange. Pure, no DOM. Coins belong to the game only; they have nothing to do with study points.
 *
 * Saved (`rs.gameCorner`): `{ coins, history: [[board, flips, outcome], …5], round, tm64 }`
 *   round = `{ board, cards, flipped, memo, quit }`: cards = 25 digits (0 = Voltorb), flipped = one bit a card,
 *   memo = 25 hex digits (bits: 1 = Voltorb, 2 = ×1, 4 = ×2, 8 = ×3). What the round is worth and how it ended follow from these.
 */
import { buyLimit, fullKo } from './machines.mjs';

export const COIN_CASE = 'coin-case';
export const COIN_MAX = 50000;
export const SIDE = 5;
export const CARDS = SIDE * SIDE;
export const MARKS = 4;
export const OUTCOME = Object.freeze({ NONE: 0, QUIT: 1, WON: 2, LOST: 3 });
/** The keepsake of the counter: a clear at this level or above (the original: ten bonus rounds in a row on the slots). */
export const KEEPSAKE = 'tm-explosion';
export const KEEPSAKE_LEVEL = 5;
const TRIES = 1000;
const HISTORY = 5;
const PER_LEVEL = 10;

/** `[voltorbs, twos, threes, free multipliers a line, free multipliers in all]`, ten boards a level. A board needs fewer free ones than both. */
export const BOARDS = Object.freeze([
  [6, 3, 1, 3, 3], [6, 0, 3, 2, 2], [6, 5, 0, 3, 4], [6, 2, 2, 3, 3], [6, 4, 1, 3, 4],
  [6, 3, 1, 3, 3], [6, 0, 3, 2, 2], [6, 5, 0, 3, 4], [6, 2, 2, 3, 3], [6, 4, 1, 3, 4],
  [7, 1, 3, 2, 3], [7, 6, 0, 3, 4], [7, 3, 2, 2, 3], [7, 0, 4, 2, 3], [7, 5, 1, 3, 4],
  [7, 1, 3, 2, 2], [7, 6, 0, 3, 3], [7, 3, 2, 2, 2], [7, 0, 4, 2, 2], [7, 5, 1, 3, 3],
  [8, 2, 3, 2, 3], [8, 7, 0, 3, 4], [8, 4, 2, 3, 4], [8, 1, 4, 2, 3], [8, 6, 1, 4, 3],
  [8, 2, 3, 2, 2], [8, 7, 0, 3, 3], [8, 4, 2, 3, 3], [8, 1, 4, 2, 2], [8, 6, 1, 3, 3],
  [8, 3, 3, 4, 3], [8, 0, 5, 2, 3], [10, 8, 0, 4, 5], [10, 5, 2, 3, 4], [10, 2, 4, 3, 4],
  [8, 3, 3, 3, 3], [8, 0, 5, 2, 2], [10, 8, 0, 4, 4], [10, 5, 2, 3, 3], [10, 2, 4, 3, 3],
  [10, 7, 1, 4, 5], [10, 4, 3, 3, 4], [10, 1, 5, 3, 4], [10, 9, 0, 4, 5], [10, 6, 2, 4, 5],
  [10, 7, 1, 4, 4], [10, 4, 3, 3, 3], [10, 1, 5, 3, 3], [10, 9, 0, 4, 4], [10, 6, 2, 4, 4],
  [10, 3, 4, 3, 4], [10, 0, 6, 3, 4], [10, 8, 1, 4, 5], [10, 5, 3, 4, 5], [10, 2, 5, 3, 4],
  [10, 3, 4, 3, 3], [10, 0, 6, 3, 3], [10, 8, 1, 4, 4], [10, 5, 3, 4, 4], [10, 2, 5, 3, 3],
  [10, 7, 2, 4, 5], [10, 4, 4, 4, 5], [13, 1, 6, 3, 4], [13, 9, 1, 5, 6], [10, 6, 3, 4, 5],
  [10, 7, 2, 4, 4], [10, 4, 4, 4, 4], [13, 1, 6, 3, 3], [13, 9, 1, 5, 5], [10, 6, 3, 4, 4],
  [10, 0, 7, 3, 4], [10, 8, 2, 5, 6], [10, 5, 4, 4, 5], [10, 2, 6, 4, 5], [10, 7, 3, 5, 6],
  [10, 0, 7, 3, 3], [10, 8, 2, 5, 5], [10, 5, 4, 4, 4], [10, 2, 6, 4, 4], [10, 7, 3, 5, 5],
].map(Object.freeze));

/** `[slug, coins]` in the order of the exchange (scrcmd_game_corner_prize.c); the TMs are Platinum's 90, 58, 75, 32, 44, 89, 10, 27, 21, 35, 24, 13, 29, 74, 68. */
export const PRIZES = Object.freeze([
  ['silk-scarf', 1000], ['wide-lens', 1000], ['zoom-lens', 1000], ['metronome', 1000],
  ['tm-substitute', 2000], ['tm-endure', 2000], ['tm-swords-dance', 4000], ['tm-double-team', 4000],
  ['tm-rest', 6000], ['tm-u-turn', 6000], ['tm-hidden-power', 6000], ['tm-return', 8000], ['tm-frustration', 8000],
  ['tm-flamethrower', 10000], ['tm-thunderbolt', 10000], ['tm-ice-beam', 10000], ['tm-psychic', 10000],
  ['tm-gyro-ball', 15000], ['tm-giga-impact', 20000],
].map(Object.freeze));

/* ------------------------------------------------------------------ */
/* Save                                                                */
/* ------------------------------------------------------------------ */

const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const isIn = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;
const count = (cards, digit) => [...cards].filter((c) => c === digit).length;

function normalizeRound(raw) {
  const { board, cards, flipped, memo } = isObject(raw) ? raw : {};
  if (!isIn(board, BOARDS.length - 1) || typeof cards !== 'string' || !/^[0-3]{25}$/.test(cards) || !isIn(flipped, 2 ** CARDS - 1)) return null;
  const [voltorbs, twos, threes] = BOARDS[board];
  if (count(cards, '0') !== voltorbs || count(cards, '2') > twos || count(cards, '3') > threes || !/[23]/.test(cards)) return null;
  return { board, cards, flipped, memo: typeof memo === 'string' && /^[0-9a-f]{25}$/.test(memo) ? memo : '0'.repeat(CARDS), quit: raw.quit === true };
}

/** Always a new, detached object; a broken round is left out, so the next one is dealt at the same level. */
export function normalizeGameCorner(raw) {
  const r = isObject(raw) ? raw : {};
  return {
    coins: Math.min(COIN_MAX, Math.max(0, Math.floor(Number(r.coins)) || 0)),
    history: (Array.isArray(r.history) ? r.history : [])
      .filter((h) => Array.isArray(h) && h.length === 3 && isIn(h[0], BOARDS.length - 1) && isIn(h[1], CARDS) && isIn(h[2], OUTCOME.LOST))
      .slice(-HISTORY).map((h) => [...h]),
    round: normalizeRound(r.round),
    tm64: isIn(r.tm64, 2) ? r.tm64 : 0, // 1 = won, kept at the counter while the Bag is full; 2 = handed over
  };
}

function stateOf(rs) {
  if (!isObject(rs.gameCorner) || !Array.isArray(rs.gameCorner.history)) rs.gameCorner = normalizeGameCorner(rs.gameCorner);
  return rs.gameCorner;
}

export const hasCoinCase = (rs) => Number(rs?.bag?.[COIN_CASE]) > 0;
export const coinsOf = (rs) => Number(rs?.gameCorner?.coins) || 0;
export const canAddCoins = (rs, n) => hasCoinCase(rs) && coinsOf(rs) + n <= COIN_MAX;

/** Puts coins into the case, up to 50,000. Returns how many went in. */
export function addCoins(rs, n) {
  const s = stateOf(rs);
  const before = s.coins;
  s.coins = Math.min(COIN_MAX, before + Math.max(0, Math.floor(n) || 0));
  return s.coins - before;
}

/* ------------------------------------------------------------------ */
/* Levels and boards                                                   */
/* ------------------------------------------------------------------ */

export const levelOf = (board) => Math.floor(board / PER_LEVEL) + 1;

/** Level (1–8) of the next board after the rounds of `history`, newest last (CalcNextLevel; the source counts 7 = Lv.1 … 0 = Lv.8). */
export function nextLevel(history = []) {
  const [board, flips, outcome] = history.at(-1) || [0, 0, OUTCOME.NONE];
  const at = levelOf(board);
  const won = outcome === OUTCOME.WON;
  if (won && at >= 8) return 8;
  // From Lv.5 on: five rounds in a row not lost, with eight cards or more in each.
  if (at >= 5 && history.length >= HISTORY && history.slice(-HISTORY).every(([, n, how]) => n >= 8 && how !== OUTCOME.LOST)) return 8;
  for (let level = 7; level >= 2; level -= 1) {
    if ((at >= level && flips >= level) || (at >= level - 1 && won)) return level;
  }
  return 1;
}

const roll = (rng, n) => Math.min(n - 1, Math.floor(rng() * n));

function place(cards, value, n, rng) {
  let misses = 0;
  for (let i = 0; i < n;) {
    const at = roll(rng, CARDS);
    if (cards[at] === 1) {
      cards[at] = value;
      i += 1;
    } else {
      misses += 1;
      if (misses >= 100) break;
    }
  }
}

/** Points and Voltorbs of every line: `{ rows: [[sum, voltorbs] ×5], cols: [… ×5] }`. */
export function lineCounts(cards) {
  const values = Array.from(cards, Number);
  const line = (at) => {
    const list = Array.from({ length: SIDE }, (_, i) => values[at(i)]);
    return [list.reduce((a, b) => a + b, 0), list.filter((v) => v === 0).length];
  };
  return {
    rows: Array.from({ length: SIDE }, (_, r) => line((i) => r * SIDE + i)),
    cols: Array.from({ length: SIDE }, (_, c) => line((i) => i * SIDE + c)),
  };
}

/** Too many multipliers lie in lines without a Voltorb (RetryBoardGen). */
export function tooFree(board, cards) {
  const [, , , perLine, inAll] = BOARDS[board];
  const { rows, cols } = lineCounts(cards);
  const freeRows = Array(SIDE).fill(0);
  const freeCols = Array(SIDE).fill(0);
  Array.from(cards, Number).forEach((v, i) => {
    const [r, c] = [Math.floor(i / SIDE), i % SIDE];
    if (v < 2 || (rows[r][1] > 0 && cols[c][1] > 0)) return;
    freeRows[r] += 1;
    freeCols[c] += 1;
  });
  return freeRows.reduce((a, b) => a + b, 0) >= inAll || [...freeRows, ...freeCols].some((n) => n >= perLine);
}

export function makeBoard(board, rng = Math.random) {
  const [voltorbs, twos, threes] = BOARDS[board];
  let cards;
  for (let i = 0; i < TRIES; i += 1) {
    cards = Array(CARDS).fill(1);
    place(cards, 0, voltorbs, rng);
    place(cards, 2, twos, rng);
    place(cards, 3, threes, rng);
    if (!tooFree(board, cards)) break;
  }
  return cards.join('');
}

/* ------------------------------------------------------------------ */
/* A round                                                             */
/* ------------------------------------------------------------------ */

const isUp = (round, i) => Math.floor(round.flipped / 2 ** i) % 2 === 1;

/** The round on the table, or null: `{ level, cards: [{ value, up, memo }], lines, payout, flips, outcome }`; `payout` is 0 after a Voltorb. */
export function readRound(rs) {
  const round = rs?.gameCorner?.round;
  if (!round) return null;
  const cards = Array.from(round.cards, (c, i) => ({ value: Number(c), up: isUp(round, i), memo: parseInt(round.memo[i], 16) }));
  const good = cards.filter((c) => c.up && c.value > 0);
  const lost = cards.some((c) => c.up && c.value === 0);
  const won = !lost && cards.every((c) => c.value < 2 || c.up);
  return {
    level: levelOf(round.board),
    cards,
    lines: lineCounts(round.cards),
    payout: lost || !good.length ? 0 : Math.min(COIN_MAX, good.reduce((n, c) => n * c.value, 1)),
    flips: good.length,
    outcome: lost ? OUTCOME.LOST : won ? OUTCOME.WON : round.quit ? OUTCOME.QUIT : OUTCOME.NONE,
  };
}

/** Deals the next board. `{ ok, level, gained }`, `gained` = levels up (+) or down (−) since the last round. */
export function dealRound(rs, rng = Math.random) {
  if (!hasCoinCase(rs)) return { ok: false, reason: '코인케이스가 있어야 놀 수 있어요.' };
  const s = stateOf(rs);
  if (s.round && readRound(rs).outcome === OUTCOME.NONE) return { ok: false, reason: '아직 하던 판이 있어요.' };
  if (s.coins >= COIN_MAX) return { ok: false, reason: '코인을 50,000개 모았어요. 더는 담을 수 없으니 경품과 바꿔 주세요.' };
  const level = nextLevel(s.history);
  const last = s.history.at(-1);
  const board = (level - 1) * PER_LEVEL + roll(rng, PER_LEVEL);
  s.round = { board, cards: makeBoard(board, rng), flipped: 0, memo: '0'.repeat(CARDS), quit: false };
  return { ok: true, level, gained: last ? level - levelOf(last[0]) : 0 };
}

/** The round is over: coins into the case, a line into the history, and maybe the keepsake. */
function settle(rs) {
  const s = stateOf(rs);
  const { payout, flips, outcome, level } = readRound(rs);
  s.history = [...s.history, [s.round.board, flips, outcome]].slice(-HISTORY);
  const got = addCoins(rs, payout);
  if (outcome === OUTCOME.WON && level >= KEEPSAKE_LEVEL && !s.tm64) s.tm64 = 1;
  return { ok: true, outcome, payout, got, keepsake: claimKeepsake(rs) };
}

/** Hands over the TM won at the table once the Bag has room. True = just now. */
export function claimKeepsake(rs) {
  const s = stateOf(rs);
  const have = Number(rs.bag?.[KEEPSAKE]) || 0;
  if (s.tm64 !== 1 || have >= 999) return false;
  rs.bag ??= {};
  rs.bag[KEEPSAKE] = have + 1;
  s.tm64 = 2;
  return true;
}

/** Turns one card over. `{ ok, value, payout, outcome }`, with `got` and `keepsake` when that ended the round. */
export function flipCard(rs, i) {
  const now = readRound(rs);
  if (!now || now.outcome !== OUTCOME.NONE || !isIn(i, CARDS - 1) || now.cards[i].up) return { ok: false };
  const { round } = rs.gameCorner;
  round.flipped += 2 ** i;
  round.memo = `${round.memo.slice(0, i)}0${round.memo.slice(i + 1)}`;
  const next = readRound(rs);
  const res = { ok: true, value: now.cards[i].value, payout: next.payout, outcome: next.outcome };
  return next.outcome === OUTCOME.NONE ? res : { ...res, ...settle(rs) };
}

/** Puts mark `m` (0 = Voltorb, 1–3) on a card that is still face down, or takes it off. */
export function toggleMemo(rs, i, m) {
  const now = readRound(rs);
  if (!now || now.outcome !== OUTCOME.NONE || !isIn(i, CARDS - 1) || !isIn(m, MARKS - 1) || now.cards[i].up) return false;
  const { round } = rs.gameCorner;
  round.memo = round.memo.slice(0, i) + (now.cards[i].memo ^ (1 << m)).toString(16) + round.memo.slice(i + 1);
  return true;
}

/** Leaves the round with the coins found so far. */
export function quitRound(rs) {
  if (readRound(rs)?.outcome !== OUTCOME.NONE) return { ok: false };
  rs.gameCorner.round.quit = true;
  return settle(rs);
}

/* ------------------------------------------------------------------ */
/* Prizes                                                              */
/* ------------------------------------------------------------------ */

const heldOf = (rs, slug) => Number(rs?.bag?.[slug]) || 0;
/** How many of a prize the coins and the Bag allow. */
export const prizeMax = (rs, slug, price) => Math.max(0, Math.min(Math.floor(coinsOf(rs) / price), buyLimit(slug) - heldOf(rs, slug)));

/** The exchange of this region: its own list (`db.facilities.gameCorner.prizes`, without the Pokémon and what comes later), or that of Platinum. */
export function prizesOf(db) {
  const own = db?.facilities?.gameCorner?.prizes;
  return own ? own.filter((p) => p.kind === 'item' && !p.gate).map((p) => [p.slug, p.coins]) : PRIZES;
}

/** The Pokémon of this region's exchange when the Game Corner itself hands them over (`monsHere`): `[{ key, level, coins }]`. */
export function monPrizesOf(db) {
  const own = db?.facilities?.gameCorner;
  return own?.monsHere === true ? own.prizes.filter((p) => p.kind === 'mon' && !p.gate) : [];
}

/** What this region calls its Game Corner and where the Coin Case comes from: the facilities file, then `config.gameCorner`. */
export function cornerWords(db, config = {}) {
  const own = db?.facilities?.gameCorner || {};
  return {
    titleKo: own.titleKo || '게임코너',
    cityKo: own.cityKo || config.cityKo,
    caseSayKo: own.caseSayKo || '코인케이스가 있어야 놀 수 있어요. 남동쪽 집의 광대가 코인케이스를 나눠 준대요!',
    caseHintKo: own.caseHintKo || config.caseHintKo,
  };
}

export function buyPrize(rs, slug, qty = 1, db = null) {
  const price = prizesOf(db).find(([s]) => s === slug)?.[1];
  if (!price) return { ok: false, reason: '경품에 없는 도구예요.' };
  if (!Number.isInteger(qty) || qty < 1) return { ok: false, reason: '바꿀 개수를 정해 주세요.' };
  if (!hasCoinCase(rs)) return { ok: false, reason: '코인케이스가 없어요.' };
  if (coinsOf(rs) < price * qty) return { ok: false, reason: '코인이 모자라요.' };
  if (heldOf(rs, slug) + qty > buyLimit(slug)) return { ok: false, reason: `${fullKo(slug)}.` };
  stateOf(rs).coins -= price * qty;
  rs.bag[slug] = heldOf(rs, slug) + qty;
  return { ok: true, qty, total: price * qty };
}

/** `[slug, line]` of everything the Game Corner hands out (item dex). */
export function gameCornerLines(db = null) {
  return [
    ...prizesOf(db).map(([slug, price]) => [slug, `게임코너 경품 · ${price.toLocaleString('ko-KR')}코인`]),
    [KEEPSAKE, `게임코너에서 찌리리공 뒤집기를 Lv.${KEEPSAKE_LEVEL} 이상에서 클리어하면 한 번 줘요`],
  ];
}
