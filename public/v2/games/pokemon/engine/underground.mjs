/**
 * The Underground (지하통로): 13 × 10 wall digging, sphere trader, secret base.
 * Pure ES module: no DOM. Randomness comes in as `rng`, the clock as `now`.
 * Everything lives in `rs.underground` (plus the bag); `normalizeUnderground` is its only shape.
 */

/* ------------------------------------------------------------------ */
/* Tables                                                              */
/* ------------------------------------------------------------------ */

export const WALL_COLS = 13;
export const WALL_ROWS = 10;
export const WALL_CELLS = WALL_COLS * WALL_ROWS;
export const DEPTH_MAX = 6;
export const CRACK_MAX = 49;

/** Digging tools: how much a hit takes off the clicked cell and its neighbours, and what it costs the wall. */
export const DIG_TOOLS = Object.freeze({
  pickaxe: Object.freeze({ nameKo: '곡괭이', crack: 1, around: Object.freeze([[0, -1], [-1, 0], [1, 0], [0, 1]]) }),
  hammer: Object.freeze({
    nameKo: '해머', crack: 2,
    around: Object.freeze([[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]),
  }),
});

export const SPHERE_COLORS = Object.freeze(['red', 'blue', 'green', 'diamond', 'pearl']);
export const SPHERE_NAMES = Object.freeze({
  red: '빨강구슬', blue: '파랑구슬', green: '초록구슬', diamond: '금강구슬', pearl: '백옥구슬',
});
export const SPHERE_MAX = 99;
/** Spheres kept per colour; one more melts into the two smallest. */
export const SPHERE_LIMIT = 40;

const box = (w, h) => Array.from({ length: h }, () => '1'.repeat(w));

/** Buried things: `mask` = the cells the picture covers (before turning), `w` = weight, `rare` = helped by the base flag. */
export const TREASURES = Object.freeze({
  'red-s': { sphere: 'red', mask: box(2, 2), w: 8 },
  'red-l': { sphere: 'red', mask: box(3, 3), w: 3.5 },
  'blue-s': { sphere: 'blue', mask: box(2, 2), w: 8 },
  'blue-l': { sphere: 'blue', mask: box(3, 3), w: 3.5 },
  'green-s': { sphere: 'green', mask: box(2, 2), w: 8 },
  'green-l': { sphere: 'green', mask: box(3, 3), w: 3.5 },
  'diamond-s': { sphere: 'diamond', mask: box(2, 2), w: 4 },
  'diamond-l': { sphere: 'diamond', mask: box(3, 3), w: 1.8 },
  'pearl-s': { sphere: 'pearl', mask: box(2, 2), w: 4 },
  'pearl-l': { sphere: 'pearl', mask: box(3, 3), w: 1.8 },
  'heart-scale': { mask: ['10', '11'], w: 10 },
  'fire-stone': { mask: box(3, 3), w: 3 },
  'water-stone': { mask: ['111', '111', '110'], w: 3 },
  'thunder-stone': { mask: box(3, 3), w: 3 },
  'leaf-stone': { mask: box(3, 3), w: 3 },
  'moon-stone': { mask: ['011', '111', '111'], w: 2.5 },
  'sun-stone': { mask: box(3, 3), w: 2.5 },
  'shiny-stone': { mask: box(3, 3), w: 1.6 },
  'dusk-stone': { mask: box(3, 3), w: 1.6 },
  'dawn-stone': { mask: box(3, 3), w: 1.6 },
  revive: { mask: box(2, 3), w: 7 },
  'max-revive': { mask: ['010', '111', '111'], w: 2.5 },
  'star-piece': { mask: box(3, 3), w: 4 },
  'rare-bone': { mask: ['011', '111', '110'], w: 4 },
  'skull-fossil': { mask: box(4, 4), w: 1.8, rare: true },
  'armor-fossil': { mask: box(4, 4), w: 1.8, rare: true },
  'odd-keystone': { mask: box(4, 4), w: 0.8, rare: true },
  ...Object.fromEntries(['flame', 'splash', 'zap', 'meadow', 'icicle', 'fist', 'toxic', 'earth', 'sky', 'mind',
    'insect', 'stone', 'spooky', 'draco', 'dread', 'iron', 'pixie'].map((t) => [`${t}-plate`, { mask: box(3, 4), w: 0.3, rare: true }])),
});

/** Steel-hard rocks: in the way, never break. */
export const HARD_ROCKS = Object.freeze({
  'rock-sq': { mask: box(2, 2) },
  'rock-32': { mask: box(3, 2) },
  'rock-31': { mask: box(3, 1) },
  'rock-l': { mask: ['10', '11'] },
  'rock-t': { mask: ['111', '010'] },
});

/**
 * Base flag ranks by digs + trades. `slots` = decorations that fit in the base, `extra` = chance of one more
 * treasure in a wall (never above 4), `rare` = weight multiplier of fossils, plates and the keystone.
 */
export const RANKS = Object.freeze([
  Object.freeze({ id: 'bronze', nameKo: '브론즈', need: 0, slots: 8, extra: 0, rare: 1, trophy: 'trophy-bronze' }),
  Object.freeze({ id: 'silver', nameKo: '실버', need: 25, slots: 11, extra: 0.1, rare: 1.15, trophy: 'trophy-silver' }),
  Object.freeze({ id: 'gold', nameKo: '골드', need: 80, slots: 14, extra: 0.2, rare: 1.3, trophy: 'trophy-gold' }),
  Object.freeze({ id: 'platinum', nameKo: '플래티넘', need: 200, slots: 18, extra: 0.3, rare: 1.5, trophy: 'trophy-platinum' }),
]);

export const BASE_COLS = 6;
export const BASE_ROWS = 5;
export const BASE_CELLS = BASE_COLS * BASE_ROWS;
const BOULDER = 'boulder';
export const BOULDER_CELLS = Object.freeze([0, 1, 4, 5, 6, 11, 14, 17, 18, 24, 25, 29]);
/** Boulders that can go right away; every finished wall lets one more go. */
export const FREE_BOULDERS = 3;

/** Decorations. `mon` = doll (box sprite of that species), otherwise a picture of the Underground sheet. */
export const DECOR = Object.freeze({
  table: { nameKo: '나무테이블', price: 8 },
  chair: { nameKo: '나무의자', price: 6 },
  plant: { nameKo: '꽃화분', price: 8 },
  bigplant: { nameKo: '관엽식물', price: 12 },
  shelf: { nameKo: '책장', price: 14 },
  lamp: { nameKo: '스탠드조명', price: 10 },
  globe: { nameKo: '지구본', price: 14 },
  tv: { nameKo: '텔레비전', price: 16 },
  mat: { nameKo: '몬스터볼매트', price: 10 },
  crystal: { nameKo: '빨강수정', price: 20 },
  drum: { nameKo: '파란드럼통', price: 8 },
  cushion: { nameKo: '분홍쿠션', price: 8 },
  'doll-25': { nameKo: '피카츄인형', mon: '25', price: 18 },
  'doll-133': { nameKo: '이브이인형', mon: '133', price: 18 },
  'doll-387': { nameKo: '모부기인형', mon: '387', price: 16 },
  'doll-390': { nameKo: '불꽃숭이인형', mon: '390', price: 16 },
  'doll-393': { nameKo: '팽도리인형', mon: '393', price: 16 },
  'doll-446': { nameKo: '먹고자인형', mon: '446', price: 20 },
  'doll-143': { nameKo: '잠만보인형', mon: '143', price: 24 },
  'trophy-bronze': { nameKo: '브론즈트로피' },
  'trophy-silver': { nameKo: '실버트로피' },
  'trophy-gold': { nameKo: '골드트로피' },
  'trophy-platinum': { nameKo: '플래티넘트로피' },
});

/** Trader goods by shelf row: `[slug, sphere total]`. Two decorations from DECOR follow them. */
export const TRADE_ROWS = Object.freeze([
  [['skull-fossil', 32], ['armor-fossil', 32]],
  [['fire-stone', 20], ['water-stone', 20], ['thunder-stone', 20], ['leaf-stone', 20]],
  [['moon-stone', 22], ['sun-stone', 22], ['shiny-stone', 26], ['dusk-stone', 26], ['dawn-stone', 26]],
  [['heart-scale', 10], ['heart-scale', 12]],
  [['quick-claw', 26], ['soothe-bell', 22], ['shell-bell', 34], ['expert-belt', 42], ['focus-sash', 46], ['metal-coat', 30], ['leftovers', 60]],
]);

const BAG_MAX = 999;
const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const count = (v) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n > 0 ? Math.min(n, 9999999) : 0;
};
const has = (table, id) => typeof id === 'string' && Object.hasOwn(table, id);
const pick = (list, rng) => list[Math.min(list.length - 1, Math.floor(rng() * list.length))];

/* ------------------------------------------------------------------ */
/* Pieces on the wall                                                  */
/* ------------------------------------------------------------------ */

const maskOf = (id) => (has(TREASURES, id) ? TREASURES[id].mask : has(HARD_ROCKS, id) ? HARD_ROCKS[id].mask : null);

/** Cells of a piece on the wall: `{ c, sx, sy }`, `sx`/`sy` = that cell in the unturned picture. */
export function pieceCells(piece) {
  const mask = maskOf(piece?.id);
  if (!mask) return [];
  const h = mask.length;
  const w = mask[0].length;
  const out = [];
  for (let sy = 0; sy < h; sy += 1) {
    for (let sx = 0; sx < w; sx += 1) {
      if (mask[sy][sx] !== '1') continue;
      const [dx, dy] = [[sx, sy], [h - 1 - sy, sx], [w - 1 - sx, h - 1 - sy], [sy, w - 1 - sx]][piece.rot];
      const x = piece.x + dx;
      const y = piece.y + dy;
      if (x < 0 || y < 0 || x >= WALL_COLS || y >= WALL_ROWS) return [];
      out.push({ c: y * WALL_COLS + x, sx, sy });
    }
  }
  return out;
}

/** What an exposed cell shows (`{ id, sx, sy, rot, rock, found }`), or null. A covered cell tells nothing. */
export function exposedPiece(wall, c) {
  if (!wall || wall.depth[c] !== 0) return null;
  for (const rock of [false, true]) {
    for (const p of rock ? wall.rocks : wall.items) {
      const cell = pieceCells(p).find((q) => q.c === c);
      if (cell) return { id: p.id, sx: cell.sx, sy: cell.sy, rot: p.rot, rock, found: p.found === true };
    }
  }
  return null;
}

function normalizePiece(raw, table) {
  if (!isObj(raw) || !has(table, raw.id)) return null;
  const [x, y, rot] = [raw.x, raw.y, raw.rot].map(Number);
  if (![x, y, rot].every(Number.isInteger) || rot < 0 || rot > 3) return null;
  const out = { id: raw.id, x, y, rot };
  if (table === TREASURES) {
    out.found = raw.found === true;
    if (TREASURES[raw.id].sphere) out.size = Math.max(1, Math.min(SPHERE_MAX, count(raw.size) || 1));
  }
  return pieceCells(out).length ? out : null;
}

/** A saved wall, or null when anything about it does not add up (a new one is made then). */
function normalizeWall(raw) {
  if (!isObj(raw) || !Array.isArray(raw.depth) || raw.depth.length !== WALL_CELLS || !Array.isArray(raw.items)) return null;
  const depth = raw.depth.map(Number);
  if (!depth.every((d) => Number.isInteger(d) && d >= 0 && d <= DEPTH_MAX)) return null;
  const items = raw.items.map((p) => normalizePiece(p, TREASURES));
  const rocks = (Array.isArray(raw.rocks) ? raw.rocks : []).map((p) => normalizePiece(p, HARD_ROCKS));
  if (!items.length || items.length > 4 || rocks.length > 2 || items.includes(null) || rocks.includes(null)) return null;
  const used = [...items, ...rocks].flatMap((p) => pieceCells(p).map((q) => q.c));
  if (new Set(used).size !== used.length) return null;
  const crack = Math.min(CRACK_MAX, count(raw.crack));
  const state = items.every((p) => p.found) ? 'cleared'
    : raw.state === 'collapsed' || crack >= CRACK_MAX ? 'collapsed' : 'digging';
  return { depth, items, rocks, crack, state };
}

/* ------------------------------------------------------------------ */
/* Save shape                                                          */
/* ------------------------------------------------------------------ */

function rankOf(points) {
  return RANKS.reduce((best, r) => (points >= r.need ? r : best), RANKS[0]);
}

function normalizeSpheres(raw) {
  const out = {};
  for (const color of SPHERE_COLORS) {
    const list = Array.isArray(raw?.[color]) ? raw[color] : [];
    out[color] = list.map(count).filter((n) => n > 0).map((n) => Math.min(SPHERE_MAX, n))
      .sort((a, b) => b - a).slice(0, SPHERE_LIMIT);
  }
  return out;
}

function normalizeBase(raw) {
  const src = isObj(raw) ? raw : {};
  const opened = src.opened === true;
  const grid = Array.from({ length: BASE_CELLS }, (_, i) => {
    const v = Array.isArray(src.grid) ? src.grid[i] : BOULDER;
    if (v === BOULDER || !opened) return BOULDER_CELLS.includes(i) ? BOULDER : null;
    return has(DECOR, v) ? v : null;
  });
  const inventory = {};
  if (isObj(src.inventory)) {
    for (const id of Object.keys(DECOR)) {
      const n = Math.min(99, count(src.inventory[id]));
      if (n) inventory[id] = n;
    }
  }
  return { opened, bouldersLeft: grid.filter((v) => v === BOULDER).length, grid, inventory };
}

/** Always a new, complete, detached object — for old saves, broken values and nothing at all. */
export function normalizeUnderground(raw) {
  const src = isObj(raw) ? raw : {};
  const shelf = isObj(src.shelf) ? src.shelf : {};
  const totalFinds = count(src.totalFinds);
  const tradesCount = count(src.tradesCount);
  return {
    hasKit: src.hasKit === true,
    wallsCleared: count(src.wallsCleared),
    wallsCollapsed: count(src.wallsCollapsed),
    totalFinds,
    tradesCount,
    rank: rankOf(totalFinds + tradesCount).id,
    spheres: normalizeSpheres(src.spheres),
    base: normalizeBase(src.base),
    activeWall: normalizeWall(src.activeWall),
    shelf: {
      stamp: typeof shelf.stamp === 'string' ? shelf.stamp.slice(0, 10) : '',
      visits: count(shelf.visits),
      walls: count(shelf.walls),
      sold: Array.isArray(shelf.sold) ? [...new Set(shelf.sold.filter((i) => Number.isInteger(i) && i >= 0 && i < 7))] : [],
    },
  };
}

/** The live Underground state; a region state that never had one gets it here. */
function stateOf(rs) {
  if (!isObj(rs.underground) || !isObj(rs.underground.spheres) || !isObj(rs.underground.base)) {
    rs.underground = normalizeUnderground(rs.underground);
  }
  return rs.underground;
}

function addBag(rs, slug, n = 1) {
  if (!isObj(rs.bag)) rs.bag = {};
  rs.bag[slug] = Math.min(BAG_MAX, count(rs.bag[slug]) + n);
}

const wallsFinished = (u) => u.wallsCleared + u.wallsCollapsed;

/* ------------------------------------------------------------------ */
/* Explorer Kit and flag rank                                          */
/* ------------------------------------------------------------------ */

export function hasExplorerKit(rs) {
  return rs?.underground?.hasKit === true || count(rs?.bag?.['explorer-kit']) > 0;
}

export const EXPLORER_KIT = 'explorer-kit';

/** 지하 아저씨 hands over the kit, once. */
export function claimExplorerKit(rs) {
  const u = stateOf(rs);
  if (u.hasKit) return false;
  u.hasKit = true;
  if (!count(rs.bag?.[EXPLORER_KIT])) addBag(rs, EXPLORER_KIT);
  return true;
}

/** `{ rank, next, points, left }`: `left` = digs or trades until `next` (null at the top). */
export function rankInfo(rs) {
  const u = stateOf(rs);
  const points = u.totalFinds + u.tradesCount;
  const rank = rankOf(points);
  const next = RANKS[RANKS.indexOf(rank) + 1] || null;
  return { rank, next, points, left: next ? next.need - points : 0 };
}

/** Applies a rank reached just now; its trophy goes to the base storage. Returns the new rank or null. */
function syncRank(u) {
  const old = RANKS.findIndex((r) => r.id === u.rank);
  const now = RANKS.indexOf(rankOf(u.totalFinds + u.tradesCount));
  if (now <= old) return null;
  for (let i = Math.max(0, old) + 1; i <= now; i += 1) addDecor(u, RANKS[i].trophy);
  u.rank = RANKS[now].id;
  return RANKS[now];
}

/* ------------------------------------------------------------------ */
/* Spheres                                                             */
/* ------------------------------------------------------------------ */

export const sphereTotal = (rs, color) => stateOf(rs).spheres[color].reduce((n, v) => n + v, 0);

export function addSphere(rs, color, size) {
  if (!SPHERE_COLORS.includes(color)) return false;
  const list = stateOf(rs).spheres[color];
  list.push(Math.max(1, Math.min(SPHERE_MAX, count(size) || 1)));
  list.sort((a, b) => b - a);
  if (list.length > SPHERE_LIMIT) list.push(Math.min(SPHERE_MAX, list.pop() + list.pop()));
  list.sort((a, b) => b - a);
  return true;
}

/** Checked, distinct indexes into a sphere list, or null. */
function validPicks(list, picks) {
  const out = [...new Set(Array.isArray(picks) ? picks : [])];
  return out.length && out.every((i) => Number.isInteger(i) && i >= 0 && i < list.length) ? out : null;
}

function takeSpheres(list, picks) {
  const sum = picks.reduce((n, i) => n + list[i], 0);
  for (const i of [...picks].sort((a, b) => b - a)) list.splice(i, 1);
  return sum;
}

/** Joins the picked spheres of one colour into one (up to size 99). */
export function mergeSpheres(rs, color, picks) {
  const list = stateOf(rs).spheres[color];
  const chosen = list && validPicks(list, picks);
  if (!chosen || chosen.length < 2) return { ok: false, reason: '합칠 구슬을 두 개 이상 골라 주세요.' };
  const sum = chosen.reduce((n, i) => n + list[i], 0);
  if (sum > SPHERE_MAX) return { ok: false, reason: `구슬은 크기 ${SPHERE_MAX}까지만 합칠 수 있어요.` };
  takeSpheres(list, chosen);
  list.push(sum);
  list.sort((a, b) => b - a);
  return { ok: true, size: sum, index: list.indexOf(sum) };
}

/** Splits one sphere into `part` and the rest. */
export function splitSphere(rs, color, index, part) {
  const list = stateOf(rs).spheres[color];
  const size = list?.[index];
  if (!size) return { ok: false, reason: '나눌 구슬을 골라 주세요.' };
  if (size < 2) return { ok: false, reason: '크기 1인 구슬은 나눌 수 없어요.' };
  const a = Number(part);
  if (!Number.isInteger(a) || a < 1 || a >= size) return { ok: false, reason: '나눌 크기를 확인해 주세요.' };
  if (list.length >= SPHERE_LIMIT) return { ok: false, reason: '구슬이 너무 많아요. 먼저 합쳐 주세요.' };
  list.splice(index, 1, a, size - a);
  list.sort((x, y) => y - x);
  return { ok: true, sizes: [a, size - a] };
}

/** Indexes that pay `need` with the least left over, then the fewest spheres; null when the colour is short. */
export function suggestPayment(sizes, need) {
  let best = new Map([[0, []]]);
  sizes.forEach((size, i) => {
    const next = new Map(best);
    for (const [sum, picks] of best) {
      if (sum >= need) continue;
      const to = sum + size;
      if (!next.has(to) || next.get(to).length > picks.length + 1) next.set(to, [...picks, i]);
    }
    best = next;
  });
  const sums = [...best.keys()].filter((s) => s >= need);
  return sums.length ? best.get(Math.min(...sums)) : null;
}

/** Spheres that would pay `need` of one colour: `{ picks, sum }` (no change is given), or null when it is short. */
export function spherePayment(rs, color, need) {
  const list = stateOf(rs).spheres[color] || [];
  const picks = suggestPayment(list, need);
  return picks && { picks, sum: picks.reduce((n, i) => n + list[i], 0) };
}

export function paySpheres(rs, color, need) {
  const pay = spherePayment(rs, color, need);
  if (pay) takeSpheres(stateOf(rs).spheres[color], pay.picks);
  return pay;
}

/* ------------------------------------------------------------------ */
/* Wall: making and digging                                            */
/* ------------------------------------------------------------------ */

/** The keystone is a story item: only one, and none after Spiritomb was caught. */
function keystoneAllowed(rs) {
  return !count(rs?.bag?.['odd-keystone']) && !(rs?.pokedexCaught || []).map(String).includes('442')
    && !(rs?.completedStages || []).includes('ev_spiritomb');
}

function rollTreasure(db, rs, rank, taken, rng) {
  const pool = Object.entries(TREASURES).filter(([id, t]) => (t.sphere || db?.items?.[id])
    && (t.sphere || !taken.has(id)) && (id !== 'odd-keystone' || keystoneAllowed(rs)));
  const weight = ([, t]) => t.w * (t.rare ? rank.rare : 1);
  let left = rng() * pool.reduce((n, e) => n + weight(e), 0);
  for (const entry of pool) {
    left -= weight(entry);
    if (left < 0) return entry[0];
  }
  return pool[pool.length - 1][0];
}

/** Puts a piece on free cells: random spots first, then any spot that fits. null = no room. */
function placePiece(id, used, rng) {
  const fits = (p) => {
    const cells = pieceCells(p);
    return cells.length > 0 && !cells.some((q) => used.has(q.c));
  };
  const spot = () => ({ id, x: Math.floor(rng() * WALL_COLS), y: Math.floor(rng() * WALL_ROWS), rot: Math.min(3, Math.floor(rng() * 4)) });
  let piece = null;
  for (let i = 0; i < 60 && !piece; i += 1) {
    const p = spot();
    if (fits(p)) piece = p;
  }
  for (let i = 0; i < WALL_CELLS * 4 && !piece; i += 1) {
    const p = { id, x: i % WALL_COLS, y: Math.floor(i / WALL_COLS) % WALL_ROWS, rot: Math.floor(i / WALL_CELLS) };
    if (fits(p)) piece = p;
  }
  if (piece) for (const q of pieceCells(piece)) used.add(q.c);
  return piece;
}

/** Layers in soft blobs, 1…6 per cell. */
function rollDepth(rng) {
  const gw = 6;
  const nodes = Array.from({ length: gw * 5 }, () => rng());
  return Array.from({ length: WALL_CELLS }, (_, c) => {
    const x = ((c % WALL_COLS) / (WALL_COLS - 1)) * (gw - 1.001);
    const y = (Math.floor(c / WALL_COLS) / (WALL_ROWS - 1)) * 3.999;
    const [ix, iy] = [Math.floor(x), Math.floor(y)];
    const [fx, fy] = [x - ix, y - iy];
    const n = (dx, dy) => nodes[(iy + dy) * gw + ix + dx];
    const v = (n(0, 0) * (1 - fx) + n(1, 0) * fx) * (1 - fy) + (n(0, 1) * (1 - fx) + n(1, 1) * fx) * fy;
    return Math.max(1, Math.min(DEPTH_MAX, 1 + Math.floor((v - 0.5) * 7.5 + 2.1 + rng() * 1.1)));
  });
}

/** A new wall, decided completely right now, so reloading never changes it. */
export function createWall(db, rs, { rng = Math.random } = {}) {
  const u = stateOf(rs);
  const { rank } = rankInfo(rs);
  const used = new Set();
  const taken = new Set();
  const roll = rng();
  let n = roll < 0.35 ? 2 : roll < 0.78 ? 3 : 4;
  if (n < 4 && rng() < rank.extra) n += 1;
  const ids = Array.from({ length: n }, () => {
    const id = rollTreasure(db, rs, rank, taken, rng);
    taken.add(id);
    return id;
  });
  const area = (id) => maskOf(id).join('').length;
  const items = ids.sort((a, b) => area(b) - area(a)).map((id) => placePiece(id, used, rng)).filter(Boolean).map((p) => {
    const item = { ...p, found: false };
    if (TREASURES[p.id].sphere) item.size = p.id.endsWith('-l') ? 10 + Math.floor(rng() * 21) : 1 + Math.floor(rng() * 9);
    return item;
  });
  const rocks = Array.from({ length: Math.min(2, Math.floor(rng() * 3)) }, () => placePiece(pick(Object.keys(HARD_ROCKS), rng), used, rng))
    .filter(Boolean);
  u.activeWall = { depth: rollDepth(rng), items, rocks, crack: 0, state: 'digging' };
  return u.activeWall;
}

/** The wall to dig at: the saved one as it was left, else a new one. */
export function currentWall(db, rs, opts) {
  const wall = stateOf(rs).activeWall;
  if (!wall) return createWall(db, rs, opts);
  // The keystone turned up elsewhere meanwhile: one nobody has seen yet becomes a fossil of the same shape.
  const stone = wall.state === 'digging' && wall.items.find((p) => p.id === 'odd-keystone' && !p.found);
  if (stone && !keystoneAllowed(rs) && !wall.items.some((p) => p.id === 'skull-fossil')
    && pieceCells(stone).every((q) => wall.depth[q.c] > 0)) stone.id = 'skull-fossil';
  return wall;
}

/** `[새 벽 찾기]`: only once the wall is done or has fallen (dev mode: any time). */
export function nextWall(db, rs, { rng = Math.random, dev = false } = {}) {
  const wall = stateOf(rs).activeWall;
  if (wall?.state === 'digging' && !dev) return { ok: false, reason: '지금 벽을 다 파야 새 벽을 찾을 수 있어요.' };
  return { ok: true, wall: createWall(db, rs, { rng }) };
}

/** Name, picture id, count or size of a treasure. */
export function treasureInfo(db, piece) {
  const color = TREASURES[piece.id].sphere;
  if (color) return { id: piece.id, color, size: piece.size, nameKo: SPHERE_NAMES[color] };
  return { id: piece.id, slug: piece.id, nameKo: db?.items?.[piece.id]?.nameKo || piece.id };
}

/**
 * One hit on cell `c`. `{ ok, changed: [cells], clang, found: [treasureInfo], state, rankUp }`.
 * Treasures count the moment their last cell is bare, before the wall is checked for falling.
 */
export function hitWall(db, rs, c, tool, { dev = false } = {}) {
  const u = stateOf(rs);
  const wall = u.activeWall;
  const kind = has(DIG_TOOLS, tool) ? DIG_TOOLS[tool] : null;
  if (!wall || wall.state !== 'digging' || !kind || !Number.isInteger(c) || c < 0 || c >= WALL_CELLS) return { ok: false };
  const changed = [];
  const dig = (cell, n) => {
    const to = Math.max(0, wall.depth[cell] - n);
    if (to === wall.depth[cell]) return;
    wall.depth[cell] = to;
    changed.push(cell);
  };
  const clang = exposedPiece(wall, c)?.rock === true;
  if (!clang) {
    dig(c, 2);
    const [x, y] = [c % WALL_COLS, Math.floor(c / WALL_COLS)];
    for (const [dx, dy] of kind.around) {
      const [nx, ny] = [x + dx, y + dy];
      if (nx >= 0 && ny >= 0 && nx < WALL_COLS && ny < WALL_ROWS) dig(ny * WALL_COLS + nx, 1);
    }
  }
  wall.crack = Math.min(dev ? CRACK_MAX - 1 : CRACK_MAX, wall.crack + kind.crack);
  const found = [];
  for (const p of wall.items) {
    if (p.found || !pieceCells(p).every((q) => wall.depth[q.c] === 0)) continue;
    p.found = true;
    const info = treasureInfo(db, p);
    if (info.color) addSphere(rs, info.color, info.size);
    else addBag(rs, info.slug);
    u.totalFinds += 1;
    found.push({ ...info, cells: pieceCells(p).map((q) => q.c) });
  }
  if (wall.items.every((p) => p.found)) {
    wall.state = 'cleared';
    u.wallsCleared += 1;
  } else if (wall.crack >= CRACK_MAX) {
    wall.state = 'collapsed';
    u.wallsCollapsed += 1;
  }
  return { ok: true, changed, clang, found, state: wall.state, rankUp: syncRank(u) };
}

/* ------------------------------------------------------------------ */
/* Sphere trader                                                       */
/* ------------------------------------------------------------------ */

function dayStamp(now) {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Small seeded generator: the same day and visit always give the same shelf. */
function seeded(text) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The goods of one day and visit: `[{ kind: 'item' | 'decor', id, color, need }]`. */
export function traderOffers(db, stamp, visits) {
  const rng = seeded(`${stamp}#${visits}`);
  const offer = (kind, id, price) => {
    const color = pick(SPHERE_COLORS, rng);
    const scale = (color === 'diamond' || color === 'pearl' ? 0.7 : 1) * (0.85 + rng() * 0.3);
    return { kind, id, color, need: Math.max(1, Math.min(SPHERE_MAX, Math.round(price * scale))) };
  };
  const rows = TRADE_ROWS.map((row) => row.filter(([slug]) => db?.items?.[slug])).filter((row) => row.length)
    .map((row) => offer('item', ...pick(row, rng)));
  const goods = Object.keys(DECOR).filter((id) => DECOR[id].price);
  for (let i = 0; i < 2; i += 1) {
    const [id] = goods.splice(Math.floor(rng() * goods.length), 1);
    rows.push(offer('decor', id, DECOR[id].price));
  }
  return rows;
}

/** Meets the trader: new goods on a new day or after another finished wall (reopening alone changes nothing). */
export function visitTrader(db, rs, now = Date.now()) {
  const u = stateOf(rs);
  const stamp = dayStamp(now);
  const walls = wallsFinished(u);
  const fresh = u.shelf.visits === 0 || u.shelf.stamp !== stamp || u.shelf.walls !== walls;
  if (fresh) u.shelf = { stamp, walls, visits: u.shelf.visits + 1, sold: [] };
  return { fresh, offers: traderOffers(db, stamp, u.shelf.visits).map((o, i) => ({ ...o, sold: u.shelf.sold.includes(i) })) };
}

/** Pays offer `index` of the present shelf with the picked spheres of its colour. No change is given. */
export function tradeOffer(db, rs, index, picks) {
  const u = stateOf(rs);
  const offer = u.shelf.stamp ? traderOffers(db, u.shelf.stamp, u.shelf.visits)[index] : null;
  if (!offer) return { ok: false, reason: '지금은 바꿀 수 없는 물건이에요.' };
  if (u.shelf.sold.includes(index)) return { ok: false, reason: '이미 바꾼 물건이에요.' };
  const list = u.spheres[offer.color];
  const chosen = validPicks(list, picks);
  const sum = (chosen || []).reduce((n, i) => n + list[i], 0);
  if (sum < offer.need) return { ok: false, reason: `${SPHERE_NAMES[offer.color]}의 크기 합이 ${offer.need} 이상이어야 해요.` };
  takeSpheres(list, chosen);
  if (offer.kind === 'decor') addDecor(u, offer.id);
  else addBag(rs, offer.id);
  u.shelf.sold.push(index);
  u.tradesCount += 1;
  return { ok: true, offer, paid: sum, nameKo: offerName(db, offer), rankUp: syncRank(u) };
}

export const offerName = (db, offer) => (offer.kind === 'decor' ? DECOR[offer.id].nameKo : db?.items?.[offer.id]?.nameKo || offer.id);

/* ------------------------------------------------------------------ */
/* Secret base                                                         */
/* ------------------------------------------------------------------ */

function addDecor(u, id) {
  u.base.inventory[id] = Math.min(99, count(u.base.inventory[id]) + 1);
}

/** Drills the room open; a table, a chair and the bronze trophy come with it. */
export function openBase(rs) {
  const u = stateOf(rs);
  if (u.base.opened) return false;
  u.base.opened = true;
  for (const id of ['table', 'chair', RANKS[0].trophy]) addDecor(u, id);
  return true;
}

/** `{ placed, slots, boulders, canClear }` of the base. */
export function baseInfo(rs) {
  const u = stateOf(rs);
  const boulders = u.base.grid.filter((v) => v === BOULDER).length;
  const gone = BOULDER_CELLS.length - boulders;
  return {
    placed: u.base.grid.filter((v) => v && v !== BOULDER).length,
    slots: rankInfo(rs).rank.slots,
    boulders,
    canClear: Math.min(boulders, Math.max(0, FREE_BOULDERS + wallsFinished(u) - gone)),
  };
}

export const isBoulder = (v) => v === BOULDER;

export function clearBoulder(rs, cell, { dev = false } = {}) {
  const { base } = stateOf(rs);
  if (!base.opened || base.grid[cell] !== BOULDER) return { ok: false, reason: '치울 바위가 없어요.' };
  if (!dev && !baseInfo(rs).canClear) return { ok: false, reason: '벽을 하나 더 파고 오면 바위를 치울 수 있어요.' };
  base.grid[cell] = null;
  base.bouldersLeft = base.grid.filter((v) => v === BOULDER).length;
  return { ok: true };
}

const freeCell = (base, cell) => base.opened && Number.isInteger(cell) && cell >= 0 && cell < BASE_CELLS && base.grid[cell] === null;

export function placeDecor(rs, id, cell) {
  const { base } = stateOf(rs);
  if (!has(DECOR, id) || !count(base.inventory[id])) return { ok: false, reason: '가지고 있지 않은 장식이에요.' };
  if (!freeCell(base, cell)) return { ok: false, reason: '빈자리에만 놓을 수 있어요.' };
  const { placed, slots } = baseInfo(rs);
  if (placed >= slots) return { ok: false, reason: `장식은 ${slots}개까지 놓을 수 있어요. 깃발이 오르면 더 놓을 수 있어요.` };
  base.grid[cell] = id;
  base.inventory[id] -= 1;
  if (!base.inventory[id]) delete base.inventory[id];
  return { ok: true };
}

/** Moves a decoration to a free cell, or swaps it with another one. */
export function moveDecor(rs, from, to) {
  const { base } = stateOf(rs);
  const id = base.grid[from];
  if (!has(DECOR, id) || from === to || !(freeCell(base, to) || has(DECOR, base.grid[to]))) return { ok: false, reason: '그 자리로는 옮길 수 없어요.' };
  base.grid[from] = base.grid[to];
  base.grid[to] = id;
  return { ok: true };
}

export function takeDecor(rs, cell) {
  const u = stateOf(rs);
  const id = u.base.grid[cell];
  if (!has(DECOR, id)) return { ok: false, reason: '거둘 장식이 없어요.' };
  u.base.grid[cell] = null;
  addDecor(u, id);
  return { ok: true, id };
}
