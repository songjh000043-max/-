/**
 * The painter of the puzzles inside the Gyms (engine/gym_puzzle.mjs): the floor, its machinery and the people on it in the 16-pixel tiles of
 * the DS, seen from above and a little from the south. The floor and its machinery are drawn here from code, laid beside the originals;
 * the people are the pictures of the DS (`people` of the region's data).
 *
 * The floor is one picture per room (and height of the water): each column of pixels runs from the back to the front, a height lifts it up and the
 * drop to what lies in front is its wall. Everything that moves is stamped on it, cut off where a higher floor stands in front.
 */
import { isStuck } from '../engine/gym_machines.mjs';
import { iceLeft, lightAt } from '../engine/gym_floors.mjs';
import { clockStage, DIRS, personAt, roomOf, tileAt } from '../engine/gym_puzzle.mjs';
import { gymKindOf } from '../engine/gym_registry.mjs';
import { glowAt } from '../engine/gym_route.mjs';
import { assetUrl, loadImage } from './assets.mjs';
import { FLAT_BACKS, FLAT_FLOORS, FLAT_STANDS, FLAT_VOID, FLAT_WALLS, flatMoves, flatStands, hallOf, isFlat, shadeHall, trimFlat } from './gym_paint_flat.mjs';
import * as MORE from './gym_paint_more.mjs';
import { paintRafts, POOL_CURB, POOL_LIP, poolEdge, poolFloor, poolSide, poolWall, poolWater, sideWidth } from './gym_paint_pool.mjs';
import { noise } from './road_paint.mjs';

export const T = 16;
/** Pixels for half a tile of height; fewer over the basin, where a deep channel has to show its bottom. */
const HIGH = 5;
const HIGH_POOL = 3;
const INK = '#20242c';

/* ------------------------------------------------------------------ colours */

const known = new Map();
/** `#rrggbb` as the number a Uint32Array of an ImageData holds, `k` times as bright. */
function ink(hex, k = 1) {
  const key = k === 1 ? hex : `${hex}|${k}`;
  let v = known.get(key);
  if (v == null) {
    const n = parseInt(hex.slice(1), 16);
    const c = (s) => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * k)));
    v = ((255 << 24) | (c(0) << 16) | (c(8) << 8) | c(16)) >>> 0;
    known.set(key, v);
  }
  return v;
}
const mix = (a, b, t) => {
  let v = 0;
  for (const s of [0, 8, 16]) v |= Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t) << s;
  return (v | (255 << 24)) >>> 0;
};
const page = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const wrap = (v, n) => ((v % n) + n) % n;

/* ------------------------------------------------------------------ floors */

/** A bar pattern `a b c …` across a stair: `v` runs along the way up. */
const bars = (v, tones) => tones[wrap(Math.floor(v), tones.length)];
const WOOD = ['#8a7050', '#ecdfb8', '#d2bd8e', '#b89a68'];

/**
 * `(lx, lz, px, pz, q) → colour`, by the letter of `art`. `lx`, `lz` = pixel in the tile, `q` = `{ up, near(dx, dz) }`: which way the
 * tile rises, the letter of a tile beside it.
 */
const FLOORS = {
  ice: {
    i(lx, lz) {
      if (!lx || !lz) return '#eaffff';
      if (lx < 3 || lz < 3 || lx > 14 || lz > 13) return '#c6f4fc';
      const s = lx + lz;
      if ((lx === 3 || lx === 14) && (lz === 3 || lz === 13)) return '#c6f4fc';
      if ((s === 12 || s === 13) && lx > 3 && lx < 10) return '#dcfcff';
      if (s === 18 && lx > 6 && lx < 12) return '#b0e8fc';
      return s < 12 ? '#92daf8' : s < 18 ? '#78c6f4' : '#5eb0ec';
    },
    c(lx, lz, px, pz, q) {
      if (q.up === 'u') {
        if (lx < 1) return '#2c549c';
        if (lx < 2 || lx > 14) return '#5c94bc';
        return wrap(lx + lz * 2, 16) < 3 ? '#6496b4' : wrap(lx + lz * 2, 16) < 10 ? '#4872b0' : '#4068a8';
      }
      if (q.up === 'd') return lz < 5 ? '#a4dcfc' : lx ? '#70b4f0' : '#4a8cd4';
      if (!lz) return '#3a6cc4';
      return wrap(lx + lz * (q.up === 'l' ? 1 : -1), 16) < 2 ? '#94c8fc' : '#5e9aec';
    },
    t: (lx, lz, px, pz, q) => ('ud'.includes(q.up) ? (lx < 1 || lx > 14 ? '#6a5438' : bars(lz, WOOD)) : lz < 1 || lz > 14 ? '#6a5438' : bars(lx, WOOD)),
    s(lx, lz, px, pz, q) {
      const wave = 2 + (noise(px >> 1, pz >> 1) > 0.5 ? 1 : 0);
      const bare = (q.near(-1, 0) !== 's' && lx < wave) || (q.near(1, 0) !== 's' && lx > 15 - wave) || (q.near(0, -1) !== 's' && lz < wave) || (q.near(0, 1) !== 's' && lz > 15 - wave);
      return bare ? '#cfe4f6' : noise(px, pz) > 0.94 ? '#e2eefa' : '#ffffff';
    },
  },
  garden: {
    g(lx, lz, px, pz, q) {
      const n = noise(px >> 2, pz >> 2);
      if (q.h > 0) return n > 0.93 && lx % 4 === 1 ? '#7cf0a0' : '#1cd45c';
      return n > 0.86 && lx % 4 === 1 && lz % 4 < 2 ? '#80d850' : '#a6ee78';
    },
    e(lx, lz, px, pz) {
      const scallop = Math.abs(wrap(px, 8) - 4);
      return lz < 5 - scallop / 2 ? '#1cd45c' : lz > 12 ? '#0c7c48' : noise(px >> 1, pz >> 1) > 0.8 ? '#18b058' : '#109a56';
    },
    m: (lx, lz, px, pz) => (noise(px >> 1, pz >> 1) > 0.95 ? '#80f0a0' : '#1cd45c'),
    r: (lx, lz, px, pz) => flower(px, pz, '#f87c94', '#f8b4bc'),
    v: (lx, lz, px, pz) => flower(px, pz, '#b47cf0', '#dcb8fc'),
    c(lx, lz) {
      if (lz > 11) return lz > 14 ? '#0c5478' : '#14709c';
      if (lx < 1 || lx > 14 || lz < 1) return '#1c98d0';
      if (lx < 4 || lx > 11 || lz < 3 || lz > 9) return '#28b4ec';
      return lx < 5 || lx > 10 || lz < 4 || lz > 8 ? '#fcfc88' : '#74ccfc';
    },
    p(lx, lz, px, pz, q) {
      const side = (q.near(-1, 0) !== 'p' && lx < 2) || (q.near(1, 0) !== 'p' && lx > 13) || ('gmf'.includes(q.near(0, -1)) && lz < 2) || ('gmf'.includes(q.near(0, 1)) && lz > 13);
      return side ? '#c4f4a0' : noise(px >> 1, pz >> 1) > 0.88 ? '#c8a088' : '#d8b49c';
    },
    t: (lx, lz, px, pz, q) => ('ud'.includes(q.up) || lz === undefined ? bars(lz, WOOD) : lz < 1 || lz > 14 ? '#6a4c28' : bars(lx, ['#805828', '#d8a858', '#c89848', '#b08038'])),
    k: (lx, lz, px) => (px % 48 === 0 ? '#907060' : bars(lz, ['#987868', '#f4e4c8', '#e0c8a4', '#1cb454'])),
  },
  dojo: {
    '.'(lx, lz, px, pz) {
      const plank = noise(px >> 5, Math.floor((pz + (px >> 5) * 23) / 56));
      if (px % 32 === 0) return '#a07850';
      return plank < 0.33 ? '#ac8058' : plank < 0.66 ? '#b88c64' : '#c0946a';
    },
    p: (lx, lz, px, pz) => (!lz || !lx ? '#b8ac84' : noise(px, pz) > 0.82 ? '#c0b48c' : '#d2c69e'),
    S(lx, lz, px, pz, q) {
      if (q.z > 6) return px % 32 === 0 ? '#604030' : '#785540';
      return lz < 2 || lz > 13 ? '#7c5024' : lx % 8 === 0 ? '#5c3814' : lz % 6 === 2 ? '#c89850' : (lx % 8 > 2 && lx % 8 < 6 && lz % 6 > 3 ? '#a08c70' : '#40280e');
    },
    R: (lx, lz, px, pz) => (noise(px >> 1, pz >> 1) > 0.97 ? '#4ca0dc' : '#3a92d2'),
    t: (lx, lz) => (lx < 1 || lx > 14 ? '#8a6428' : bars(lz, ['#a87c34', '#f0c868', '#dcb050', '#c89840'])),
    o(lx, lz) {
      const r = Math.hypot(lx - 7.5, (lz - 8) * 1.2);
      const a = Math.atan2(lz - 8, lx - 7.5);
      return r < 4.6 + 2.6 * Math.sin(a * 6) ? (r < 2.4 ? '#2c140c' : '#4c2818') : '#b08860';
    },
  },
  pool: {
    a: poolFloor,
    b: poolFloor,
    c: poolFloor,
    o: (lx, lz, px, pz, q) => ((q.near(-1, 0) === 'o' || q.near(1, 0) === 'o') && lx === 15 ? '#c87800' : (q.near(0, 1) === 'o' && lz === 15) || lz < 1 ? '#c87800' : lx < 3 || lz < 4 ? '#fcc848' : '#f8b028'),
    s: (lx, lz) => bars(lz, ['#686874', '#f2f2f8', '#d8d8e2', '#b4b4c4']),
  },
  steel: {
    '.'(lx, lz, px, pz) {
      if (wrap(px + pz * 2, 8) === 0 && wrap(px, 4) < 2) return '#b4c2c2';
      return wrap(px - pz * 2, 8) === 3 && wrap(pz, 4) < 2 ? '#80908f' : '#9aaaa8';
    },
    r(lx, lz) { return lx % 8 === 3 && lz % 8 === 3 ? '#f09878' : lx % 8 === 4 && lz % 8 === 4 ? '#a04030' : '#d05a42'; },
    g: (lx, lz) => (lx < 1 || lz < 1 ? '#e0e4e8' : '#b4bcc4'),
    k(lx, lz, px, pz, q) {
      const v = 'gk'.includes(q.near(-1, 0)) || 'gk'.includes(q.near(1, 0)) ? lz : lx;
      return { 4: '#8c949c', 6: '#604010', 7: '#e0a020', 8: '#f0c040', 9: '#a06810', 11: '#8c949c' }[v] || null;
    },
  },
  ghost: {
    '.'(lx, lz, px, pz, q) {
      if (q.room === 'boss') return lx < 1 || lz < 1 ? '#a4a4c0' : lx < 3 || lz < 3 || lx > 13 || lz > 13 ? '#d8d8ec' : '#c2bcd4';
      if (lx < 3 || lz < 3 || lx > 13 || lz > 13) return '#80662e';
      return lx === 3 || lz === 3 ? '#a88c4c' : lx === 13 || lz === 13 ? '#604c20' : '#90743a';
    },
  },
  gears: {
    a(lx, lz, px, pz) {
      const v = wrap(pz + Math.abs(wrap(px, 16) - 8), 16);
      return v < 7 ? '#ecf036' : v === 7 ? '#c4d828' : v < 15 ? '#b0ec38' : '#94cc28';
    },
    s: (lx, lz, px, pz, q) => (q.near(-1, 0) !== 's' && lx < 2) || (q.near(1, 0) !== 's' && lx > 13) ? '#f8e868' : bars(lz, ['#c8a010', '#fff080', '#f4dc38', '#e4c820']),
    v(lx, lz, px, pz) {
      const [cx, cz] = [wrap(px, 48) - 24, wrap(pz + (Math.floor(px / 48) % 2) * 20, 40) - 20];
      const r = Math.hypot(cx, cz * 1.15);
      const teeth = 13 + (Math.sin(Math.atan2(cz, cx) * 10) > 0 ? 2 : 0);
      if (r < 3) return '#8894ac';
      if (r < 7) return '#3c4a64';
      if (r < teeth) return r > 10.5 ? '#4c5c78' : '#6c7c98';
      if (wrap(px, 24) < 2) return '#50505c';
      return wrap(pz, 20) < 1 ? '#24242c' : noise(px >> 2, pz >> 2) > 0.9 ? '#46464e' : '#383840';
    },
  },
};
FLOORS.dojo.T = FLOORS.dojo.R;
FLOORS.ice.m = () => '#ffffff';
for (const c of 'wbfF') FLOORS.garden[c] = FLOORS.garden.g;
for (const c of 'fbdx') FLOORS.dojo[c] = FLOORS.dojo['.'];
for (const c of 'kqM') FLOORS.ghost[c] = FLOORS.ghost['.'];

Object.assign(FLOORS.ice, MORE.FLOORS.ice);
for (const name of ['web', 'candle', 'waterfall', 'lava']) FLOORS[name] = MORE.FLOORS[name];
Object.assign(FLOORS, FLAT_FLOORS);

function flower(px, pz, tone, pale) {
  const [fx, fz] = [wrap(px + (Math.floor(pz / 8) % 2) * 5, 11) - 4, wrap(pz, 8) - 3];
  const r = Math.abs(fx) + Math.abs(fz);
  if (!r) return '#f8e868';
  if (r === 1) return pale;
  return r <= 3 && Math.abs(fx) < 3 && Math.abs(fz) < 3 && r !== 2 + (Math.abs(fx) === Math.abs(fz) ? 9 : 0) ? tone : r === 2 ? tone : noise(px, pz) > 0.7 ? '#20c868' : '#0c9c58';
}
/** The wall below a higher floor: `v` pixels from its top, `rest` more to come. `px` along it. */
const WALLS = {
  ice: (v, rest, px) => (v < 1 ? '#e8ffff' : px % 16 === 0 ? '#284a88' : '#4270b4'),
  garden: (v, rest, px) => (v < 2 + (Math.abs((px % 8) - 4) >> 1) ? '#1cc85a' : rest < 2 ? '#0a6c40' : '#109056'),
  dojo: (v, rest, px, { art }) => ('RT'.includes(art) ? (rest < 3 ? '#5c2c18' : v < 1 ? '#58b0e8' : '#246098') : rest < 2 ? '#6c3818' : '#8c5830'),
  pool: (v, rest, px, c) => (c.art === 'o' ? (px % 16 === 15 ? '#b86800' : rest < 2 ? '#b86800' : '#e88c04') : poolWall(v, rest, px, c)),
  steel: (v, rest, px, { art }) => (art === 'r' ? '#8e3a2a' : v < 1 ? '#c8d4d4' : v > 1 && px % 6 < 4 ? '#2c3034' : '#6c7678'),
  ghost: () => '#3c3014',
  gears: (v, rest, px, { art, h }) => (art === 'v' && h < 2 ? '#24242c' : v < 3 ? '#b8c018' : px % 32 < 2 || rest < 2 ? '#8c9408' : v % 8 === 4 ? '#949c08' : '#a8b010'),
};

Object.assign(WALLS, MORE.WALLS, FLAT_WALLS);

/** Behind the last row: `[pixels high, (px, v from the top, q) → colour]`. */
const BACKS = {
  ice: [18, (px, v, { art }) => (art === 'W' ? FLOORS.ice.W(px & 15, v & 15, px, v) : v > 15 ? '#dcf4ff' : (px + v) % 12 < 2 || wrap(px - v, 12) < 2 ? '#5c88c8' : '#3a5ea4')],
  garden: [20, (px, v) => (v > 14 ? '#1cb858' : v > 9 && noise(px >> 3, 3) > 0.35 ? '#ffffff' : v > 6 && noise(px >> 4, 5) > 0.5 ? '#ffffff' : '#8cccf4')],
  dojo: [16, (px, v) => (v > 13 ? '#c8a878' : v > 3 && v < 11 && px % 48 > 18 && px % 48 < 32 ? (px % 48 > 20 && px % 48 < 30 && v > 4 && v < 10 ? '#fffaf0' : '#a85848') : v % 5 === 4 ? '#f0dcc0' : '#fcf0dc')],
  pool: [10, (px, v) => (v < 3 ? '#4c74dc' : px % 16 > 5 && px % 16 < 11 && v > 4 && v < 8 ? '#6c747c' : '#9c9ca8')],
  steel: [30, (px, v) => (v > 24 ? '#282c30' : v === 12 || v === 13 ? '#c8ecfc' : px % 24 === 0 || v % 13 === 0 ? '#505860' : v < 13 ? '#a4acb8' : '#78808c')],
  ghost: [30, (px, v) => (v > 26 ? '#302838' : v % 6 === 0 || (px + (Math.floor(v / 6) % 2) * 9) % 18 === 0 ? '#302c34' : noise(px >> 2, v >> 1) > 0.9 ? '#5c5068' : '#46444c')],
  gears: [26, (px, v) => (v > 23 ? '#5c6c58' : px % 40 === 0 || v === 0 ? '#84a07c' : px % 40 === 3 && v % 20 === 3 ? '#6c8868' : '#aecaa8')],
};
Object.assign(BACKS, MORE.BACKS, FLAT_BACKS);
const VOID = { ice: '#7cc8f0', garden: '#1a9c50', dojo: '#4a2c18', pool: '#2468b0', steel: '#101216', ghost: '#07050c', gears: '#17171d', ...MORE.VOID, ...FLAT_VOID };
/** What the mat before a leader is made of, where one lies. */
const MATS = { ice: ['#20c8a8', '#0c9880', '#40b8b0'], garden: ['#90fc90', '#08b808', '#f0d008'], dojo: ['#e078c0', '#8838a0', '#f8c828'], pool: ['#20b8a8', '#0c8078', '#f0c818'], steel: ['#7c848c', '#5c646c', '#e8d020'], ghost: ['#f8a858', '#a87038', '#f0d008'], gears: ['#f8e048', '#d09818', '#606878'] };

/* ------------------------------------------------------------------ people */

/** The sheet of a region: a row for everybody, in it up, down, left, right × `[standing, one foot, the other foot]`, 32 × 32 each. */
const CELL = 32;
/** The row of pixels the soles stand on, in every picture of the DS. */
const SOLE = 29;
const SHEET_TRIES = 5;
const sheets = new Map();
/** `{ img, ready }` of a sheet, asked for once. `onReady` is called when it comes later; a load that fails is tried again a few times, then by the next painter. */
function sheetOf(src, onReady) {
  let sheet = sheets.get(src);
  if (!sheet) {
    sheet = { img: null, ready: false, figures: new Map(), waiting: new Set() };
    sheets.set(src, sheet);
    const ask = (left) => {
      const img = loadImage(assetUrl(src));
      img.onload = () => { Object.assign(sheet, { img, ready: true }); sheet.waiting.forEach((tell) => tell()); sheet.waiting.clear(); };
      img.onerror = () => { if (left > 1) setTimeout(() => ask(left - 1), 3000); else sheets.delete(src); };
    };
    ask(SHEET_TRIES);
  }
  if (!sheet.ready) sheet.waiting.add(onReady);
  return sheet;
}
/** One picture of somebody: from the top of the head to a pixel below the soles (a foot put forward). `row` = `[row, tall, half the width]`. */
function figure(sheet, row, dir, foot, pale) {
  const key = `${row[0]}|${dir}|${foot}|${pale}`;
  let out = sheet.figures.get(key);
  if (out) return out;
  const [line, tall, half] = row;
  out = page(half * 2, tall + 2);
  const g = out.getContext('2d');
  const stamp = () => g.drawImage(sheet.img, ('udlr'.indexOf(dir) * 3 + foot) * CELL + CELL / 2 - half, line * CELL + SOLE - tall, half * 2, tall + 2, 0, 0, half * 2, tall + 2);
  stamp();
  if (pale) { // less colour, the same shape
    g.globalCompositeOperation = 'saturation';
    g.globalAlpha = 0.65;
    g.fillStyle = '#808080';
    g.fillRect(0, 0, out.width, out.height);
    g.globalCompositeOperation = 'destination-in';
    g.globalAlpha = 1;
    stamp();
  }
  sheet.figures.set(key, out);
  return out;
}

/* ------------------------------------------------------------------ things */

const box = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
const ball = (g, cx, cy, rx, ry, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.fill(); };
/** A doorway in the wall behind: `y` = the floor before it. */
function arch(g, cx, y, frame, inside) {
  box(g, cx - 13, y - 25, 26, 26, '#20202a');
  box(g, cx - 12, y - 24, 24, 25, frame);
  box(g, cx - 8, y - 20, 16, 21, '#20202a');
  box(g, cx - 7, y - 19, 14, 20, inside);
}
/** Drawn once each, `[wide, high, painter]`; the foot is the middle of the lower edge. */
const THINGS = {
  bush: [16, 18, (g) => { ball(g, 8, 10.5, 8, 7.5, '#0a7c44'); ball(g, 8, 9.5, 7.2, 6.5, '#14b054'); for (const [x, y] of [[4, 6], [9, 4], [12, 8], [6, 10], [10, 11]]) ball(g, x, y, 2, 1.4, '#38dc78'); }],
  posts: [16, 16, (g) => { for (const x of [0, 8]) { box(g, x, 3, 7, 12, '#483020'); box(g, x + 1, 3, 5, 11, '#96643c'); box(g, x + 1, 3, 2, 11, '#b07c50'); ball(g, x + 3.5, 3, 3, 2, '#f0c898'); } }],
  daisies: [16, 16, (g) => { for (const [x, y] of [[4, 4], [11, 6], [6, 11], [13, 13]]) { box(g, x - 1, y + 1, 3, 3, '#0c9048'); box(g, x - 1, y, 3, 1, '#fff'); box(g, x, y - 1, 1, 3, '#fff'); box(g, x, y, 1, 1, '#f8d848'); } }],
  nozzle: [8, 5, (g) => { ball(g, 4, 3, 3.5, 2, '#6c6c74'); ball(g, 4, 2.4, 2, 1.1, '#c4c4cc'); }],
  jet: [12, 26, (g) => {
    for (let y = 0; y < 24; y += 1) { const w = y < 8 ? 5 - Math.abs(y - 5) * 0.6 : 3; box(g, 6 - w / 2, y + 1, w, 1, y % 5 < 2 ? '#ffffff' : '#a8e0fc'); }
    for (const [x, y] of [[1, 9], [10, 8], [2, 15], [9, 14], [0, 20], [11, 21]]) box(g, x, y, 1, 3, '#c8f0ff');
    ball(g, 6, 24, 5.5, 1.8, '#c0ecfc');
  }],
  skull: [16, 24, (g) => {
    g.fillStyle = '#34342c'; g.beginPath(); g.moveTo(8, 0); g.lineTo(15.5, 12); g.lineTo(15, 20); g.lineTo(12, 24); g.lineTo(4, 24); g.lineTo(1, 20); g.lineTo(0.5, 12); g.fill();
    g.fillStyle = '#7c7c6c'; g.beginPath(); g.moveTo(8, 1.5); g.lineTo(14, 11); g.lineTo(2, 11); g.fill();
    box(g, 6, 5, 2, 4, '#98988a');
    ball(g, 8, 14.5, 5.8, 5.2, '#dcdcdc'); box(g, 4, 18, 8, 4, '#c4c4c8'); box(g, 5, 20, 6, 1, '#707078'); box(g, 5, 22, 6, 1, '#707078');
    ball(g, 5.4, 14.6, 2.2, 2.5, '#2c1014'); ball(g, 10.6, 14.6, 2.2, 2.5, '#2c1014'); box(g, 5, 14, 2, 2, '#c83838'); box(g, 10, 14, 2, 2, '#c83838');
  }],
  statue: [16, 27, (g) => {
    box(g, 1, 17, 14, 9, '#585864'); box(g, 2, 17, 12, 8, '#9c9ca8'); box(g, 2, 17, 12, 2, '#d4d4dc'); box(g, 5, 21, 6, 2, '#6c6c78');
    ball(g, 8, 11, 5.5, 6, '#585864'); ball(g, 8, 11, 4.6, 5.2, '#b4b4c0'); ball(g, 8, 5.5, 4.4, 4, '#585864'); ball(g, 8, 5.5, 3.6, 3.2, '#c8c8d4');
    box(g, 3, 0, 2, 4, '#585864'); box(g, 11, 0, 2, 4, '#585864'); box(g, 6, 5, 1, 1, '#40404c'); box(g, 9, 5, 1, 1, '#40404c'); box(g, 6, 9, 2, 5, '#dcdce4');
  }],
  rail: [16, 13, (g) => { box(g, 0, 1, 16, 3, '#f4f6fa'); box(g, 0, 4, 16, 1, '#a8b0c0'); for (const x of [2, 10]) { box(g, x, 2, 4, 11, '#d4dae4'); box(g, x, 2, 1, 11, '#fff'); box(g, x + 3, 2, 1, 11, '#98a0b4'); } }],
  bench: [16, 12, (g) => { box(g, 0, 2, 16, 7, '#205c94'); box(g, 0, 1, 16, 6, '#3a92d2'); box(g, 0, 1, 16, 1, '#78bce8'); box(g, 1, 9, 2, 3, '#4c3424'); box(g, 13, 9, 2, 3, '#4c3424'); }],
  weights: [16, 13, (g) => { box(g, 3, 6, 10, 2, '#a4acb4'); for (const x of [3, 13]) { ball(g, x, 7, 3, 5, '#843428'); ball(g, x, 6.6, 2.2, 4, '#e07858'); } }],
  fence: [6, 24, (g) => { box(g, 1, 0, 4, 24, '#a8b0c0'); box(g, 1, 0, 3, 24, '#f4f6fa'); box(g, 1, 0, 1, 24, '#fff'); for (const y of [8, 16]) box(g, 1, y, 4, 1, '#c4ccd8'); box(g, 0, 22, 6, 2, '#98a0b4'); }],
  locker: [16, 24, (g) => { box(g, 0, 0, 16, 24, '#28303c'); box(g, 1, 0, 14, 7, '#6c84a4'); box(g, 1, 7, 14, 16, '#445468'); box(g, 8, 7, 1, 16, '#28303c'); for (const x of [2, 10]) for (const y of [10, 12, 14]) box(g, x, y, 4, 1, '#28303c'); }],
  bag: [14, 34, (g) => {
    box(g, 6, 0, 2, 14, '#8890a0'); for (let y = 1; y < 13; y += 3) box(g, 6, y, 2, 1, '#404858');
    ball(g, 7, 15, 6, 2.6, '#581410'); box(g, 1, 15, 12, 16, '#581410'); ball(g, 7, 31, 6, 2.6, '#581410');
    box(g, 2, 15, 10, 16, '#d83c30'); ball(g, 7, 31, 5, 2, '#a82820'); ball(g, 7, 15, 5, 1.8, '#f08070'); box(g, 3, 16, 2, 14, '#f47c68'); box(g, 10, 16, 2, 15, '#a82820'); box(g, 2, 21, 10, 3, '#f4ecdc'); box(g, 10, 21, 2, 3, '#c4b8a4');
  }],
  tires: [16, 22, (g) => { for (const y of [17, 12, 7]) { ball(g, 8, y + 1, 7.6, 4, '#0c0c10'); ball(g, 8, y - 1, 7.4, 3.8, '#34343c'); box(g, 2, y + 1, 1, 2, '#5c5c68'); box(g, 13, y + 1, 1, 2, '#5c5c68'); } ball(g, 8, 6, 7.4, 3.8, '#44444e'); ball(g, 8, 6, 3.8, 1.8, '#08080a'); }],
  snowball: [18, 18, (g) => { ball(g, 9, 9.4, 8.6, 8.4, '#5c98d0'); ball(g, 9, 9, 7.8, 7.6, '#c4e2f8'); ball(g, 8, 7.6, 6.6, 6.2, '#eaf6ff'); ball(g, 6.6, 5.8, 3.6, 3, '#ffffff'); for (const [x, y] of [[12, 12], [9, 14], [14, 8]]) box(g, x, y, 2, 1, '#94c4ec'); }],
  coil: [16, 28, (g) => { for (let x = 0; x < 16; x += 1) for (let y = 23; y < 28; y += 1) box(g, x, y, 1, 1, (x + y) % 6 < 3 ? '#f8d820' : '#20202a'); box(g, 1, 20, 14, 3, '#9ca4b0'); for (let y = 8; y < 21; y += 1) { const w = 5 + (y - 8) * 0.55; box(g, 8 - w, y, w * 2, 1, y % 3 === 0 ? '#5c6470' : y % 3 === 1 ? '#f4f8fc' : '#b4bcc8'); } ball(g, 8, 5, 4.6, 4.4, '#80640c'); ball(g, 8, 4.6, 3.8, 3.6, '#f8c828'); ball(g, 6.8, 3.4, 1.4, 1.2, '#fff8c0'); }],
  bang: [16, 18, (g) => { ball(g, 8, 7.5, 8, 7.5, INK); g.fillStyle = INK; g.beginPath(); g.moveTo(5, 13); g.lineTo(8, 18); g.lineTo(11, 13); g.fill(); ball(g, 8, 7.5, 7, 6.5, '#fff'); box(g, 7, 3, 3, 6, '#e01828'); box(g, 7, 10, 3, 2, '#e01828'); }],
  crown: [12, 7, (g) => { g.fillStyle = '#6c4800'; g.fillRect(0, 1, 12, 6); g.fillStyle = '#f8d030'; g.fillRect(1, 3, 10, 3); for (const x of [1, 5, 9]) g.fillRect(x, 1, 2, 3); g.fillStyle = '#e83848'; g.fillRect(5, 4, 2, 1); g.clearRect(3, 0, 2, 2); g.clearRect(7, 0, 2, 2); }],
  check: [10, 9, (g) => { g.lineWidth = 4.4; g.strokeStyle = '#ffffff'; g.beginPath(); g.moveTo(2, 4.5); g.lineTo(4.4, 7); g.lineTo(8.4, 2); g.stroke(); g.lineWidth = 2.2; g.strokeStyle = '#10a038'; g.stroke(); }],
};
Object.assign(THINGS, MORE.THINGS);
const drawn = new Map();
function thing(name) {
  if (!drawn.has(name)) {
    const [w, h, paint] = THINGS[name];
    const c = page(w, h);
    paint(c.getContext('2d'));
    drawn.set(name, c);
  }
  return drawn.get(name);
}
/** The things a letter of `art` stands for. */
const STANDS = { garden: { b: 'bush', f: 'posts', w: 'daisies', F: 'nozzle' }, dojo: { f: 'rail', b: 'bench', d: 'weights', x: 'locker' }, ghost: { k: 'skull' }, ...MORE.STANDS, ...FLAT_STANDS };

/** The signs over the doors of a dark room and on its lit tile. */
const SIGNS = {
  circle: (g) => { g.arc(0, 0, 5, 0, 7); }, square: (g) => { g.rect(-4.4, -4.4, 8.8, 8.8); }, triangle: (g) => { g.moveTo(0, -6); g.lineTo(6, 5); g.lineTo(-6, 5); },
  sun: (g) => { g.arc(0, 0, 3.4, 0, 7); for (let i = 0; i < 8; i += 1) { const a = (i * Math.PI) / 4; g.moveTo(Math.cos(a - 0.2) * 4.6, Math.sin(a - 0.2) * 4.6); g.lineTo(Math.cos(a) * 7, Math.sin(a) * 7); g.lineTo(Math.cos(a + 0.2) * 4.6, Math.sin(a + 0.2) * 4.6); } },
  donut: (g) => { g.arc(0, 0, 6, 0, 7); g.moveTo(2.6, 0); g.arc(0, 0, 2.6, 0, 7, true); },
  moon: (g) => { g.arc(0, 0, 6, 0.75, 5.5); g.arc(2.6, 0, 4.6, 5.0, 1.25, true); },
  star: (g) => { for (let i = 0; i < 10; i += 1) { const a = -Math.PI / 2 + (i * Math.PI) / 5; const r = i % 2 ? 2.8 : 6.6; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } },
  heart: (g) => { g.moveTo(0, 6); g.bezierCurveTo(-11, -2, -4, -9, 0, -3); g.bezierCurveTo(4, -9, 11, -2, 0, 6); },
};
function sign(g, name, x, y, tone, size = 1) {
  g.save();
  g.translate(x, y);
  g.scale(size, size * 0.9);
  g.fillStyle = tone;
  g.beginPath();
  SIGNS[name](g);
  g.fill('evenodd');
  g.restore();
}

/* ------------------------------------------------------------------ the painter */

const letter = (room, x, z) => room.art[z]?.[x] ?? ' ';
const num = (rows, x, z) => { const c = rows?.[z]?.[x]; return c == null || c === '-' ? null : parseInt(c, 36); };

/** `people` = who is on the sheet of this region, and which of them the hero is. `onReady()` = the people can be drawn now. */
/** How far from the middle of a bag the arrow lies that pushes it, in pixels of the page (at least a tile). */
export const ARROW_FAR = 22;

export function createGymPainter(def, { people, onReady }) {
  const kind = gymKindOf(def.kind); // a kind that brings its own pictures, or null
  const whose = kind?.createPainter?.(def, { people, onReady });
  if (whose) return whose;
  const own = hallOf(def);
  const theme = own || def.theme;
  const look = kind?.floorLook?.(def) || null;
  const empty = look ? look.empty : VOID[theme];
  const pool = theme === 'pool';
  const K = pool ? HIGH_POOL : HIGH;
  const floors = new Map();
  const spots = new Map();
  const sheet = sheetOf(people.sheet, onReady);
  const block = def.kind === 'ice_blocks' ? sheetOf(people.things.ice_block, onReady) : null;
  const props = people.props ? sheetOf(people.things.props, onReady) : null;
  const machines = MORE.machinesOf(def);
  const flat = Boolean(look) || isFlat(theme);
  /** One of the original's things from the sheet of the region, `step` = its picture in a row of them, `look` = a colour laid over it. */
  function prop(name, step = 0, look = '') {
    const key = `${name}|${step}|${look}`;
    if (props.figures.has(key)) return props.figures.get(key);
    const [x, y, w, h] = people.props[name];
    const pic = page(w, h);
    const g = pic.getContext('2d');
    g.drawImage(props.img, x + w * step, y, w, h, 0, 0, w, h);
    if (look) { g.globalCompositeOperation = 'source-atop'; box(g, 0, 0, w, h, look); }
    props.figures.set(key, pic);
    return pic;
  }

  /** A low wall in the basin: nobody gets onto it. */
  const isCurb = (room, x, z) => pool && tileAt(room, x, z) === '#' && letter(room, x, z) !== 'o' && num(room.h2, x, z) != null;
  /** The height of a tile as it is drawn: a ring is a stage, a wall stands above its floor, the bottom of a machine room lies deep. */
  function tall(room, x, z) {
    const art = letter(room, x, z);
    if (art === ' ') return null;
    const rows = room.look || room.h; // `look`: heights that are only seen
    const h = rows ? num(rows, x, z) : 0;
    if (h == null) return art === 'v' ? 0 : null;
    const over = num(room.h2, x, z) ?? h;
    if (theme === 'dojo' && 'RT'.includes(art)) return Math.max(2, h);
    if (theme === 'gears' && art === 'v') return Math.max(0, h - 4);
    if (theme === 'steel' && art === 'r') return 1.6;
    if (pool && art === 'o') return Math.max(h, over) + 3;
    if (pool && tileAt(room, x, z) === '#') return Math.max(h, over) + (isCurb(room, x, z) ? POOL_CURB : 0);
    return h;
  }

  /** `{ canvas, top, w, d, depth, h(x, z), surface(px, pz) }` of a room. Every height of the water is a floor of its own: it moves by half tiles. */
  function floorOf(room, moving, on = false) {
    const level = Math.round(moving);
    const key = `${room.id}|${def.water ? level : on}`;
    if (floors.has(key)) return floors.get(key);
    const [w, d] = [room.tiles[0].length * T, room.tiles.length * T];
    const cells = room.tiles.flatMap((row, z) => [...row].map((c, x) => {
      const art = letter(room, x, z);
      const h = tall(room, x, z);
      return h == null ? null : { art, h, curb: isCurb(room, x, z), x, z, tile: c, up: room.up?.[z]?.[x] || '.', room: room.id, on, dusk: room.dusk ? parseInt(room.dusk[z][x], 16) : 0, near: (dx, dz) => letter(room, x + dx, z + dz) };
    }));
    const W = w / T;
    const cell = (x, z) => (x < 0 || z < 0 || x >= W || z * T >= d ? null : cells[z * W + x]);
    const slope = (c) => c.up !== '.' || (theme === 'ice' && c.art === 'c');
    for (const c of cells) {
      if (!c || !slope(c)) continue;
      // One row of slope between two floors: its corners lie on them. A longer flight rises one way.
      if (theme === 'ice') c.corners = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([i, j]) => Math.max(...[[0, 0], [-1, 0], [0, -1], [-1, -1]].map(([a, b]) => cell(c.x + i + a, c.z + j + b)).filter((n) => n && !slope(n)).map((n) => n.h), -1));
      else if (c.up === '.') c.up = 'u';
    }
    const heightAt = (c, lx, lz) => {
      if (!c.corners && c.up === '.') return c.h;
      const [u, v] = [(lx + 0.5) / T, (lz + 0.5) / T];
      if (c.corners) {
        const [a, b, e, f] = c.corners;
        return a * (1 - u) * (1 - v) + b * u * (1 - v) + e * (1 - u) * v + f * u * v;
      }
      return Math.max(0, c.h + 2 * { u: 0.5 - v, d: v - 0.5, l: 0.5 - u, r: u - 0.5 }[c.up]);
    };
    const [backH, back] = look ? look.back : BACKS[theme];
    const most = Math.max(0, ...cells.filter(Boolean).map((c) => c.h));
    const top = Math.ceil(most * K) + backH + 4;
    const canvas = page(w, d + top + 6);
    const g = canvas.getContext('2d');
    const img = g.createImageData(canvas.width, canvas.height);
    const px32 = new Uint32Array(img.data.buffer);
    const depth = new Int16Array(px32.length).fill(-1);
    const put = (x, y, v, pz) => { if (y >= 0 && y < canvas.height) { px32[y * w + x] = v; depth[y * w + x] = pz; } };
    const first = Math.min(...cells.filter(Boolean).map((c) => c.z));
    const tex = look ? look.floors : FLOORS[theme];
    const wall = look ? look.wall : WALLS[theme];
    const water = def.water;
    for (let x = 0; x < w; x += 1) {
      const cx = x >> 4;
      const lx = x & 15;
      let last = null; // { y, c, h }
      let since = 9;
      let deep = 1; // how far the shade of the wall behind reaches
      for (let z = 0; z < d; z += 1) {
        const c = cell(cx, z >> 4);
        if (!c) {
          if (last) skirt(last, x, z);
          last = null;
          continue;
        }
        const lz = z & 15;
        let h = heightAt(c, lx, lz);
        if (c.corners && !lz) c.up = '.';
        if (c.corners) {
          const [a, b, e, f] = c.corners;
          const gx = (b - a) * (1 - lz / 16) + (f - e) * (lz / 16);
          const gz = (e - a) * (1 - lx / 16) + (f - b) * (lx / 16);
          c.up = Math.abs(gz) >= Math.abs(gx) ? (gz < 0 ? 'u' : 'd') : gx < 0 ? 'l' : 'r';
        }
        let tone = (tex[c.art] || tex['.'] || tex.a || tex.g)(lx, lz, x, z, c);
        if (!tone) { last = null; continue; }
        // Lower floors lie in the shade, so that a step shows from afar.
        let k = most > 3 && theme !== 'garden' && !pool ? 0.8 + 0.2 * (h / most) : 1;
        const under = water && cx >= water.x0 && cx <= water.x1 && (z >> 4) >= water.z0 && (z >> 4) <= water.z1 && c.art !== 'o';
        const seen = pool && under && h < level - 0.05 ? level - POOL_LIP : h;
        if (last && last.h > seen + 0.6 && c.up === '.') since = 0;
        if (pool && !since) deep = Math.max(1, Math.round((last.h - seen) * 0.9));
        if (since < (pool ? deep : 4) && c.up === '.') k *= pool ? 0.7 + (since / deep) * 0.2 : 0.78 + since * 0.05;
        since += 1;
        const west = cell(cx - (lx < 4 ? 1 : 0), z >> 4);
        if (west && west !== c && west.h > h + 1.5 && c.up === '.' && !west.corners && !pool) k *= 0.82;
        let v = ink(tone, Math.round(k * 40) / 40);
        if (pool) {
          const wet = under && h < level - 0.05;
          const top0 = wet ? level : h;
          // From above and from the middle both walls beside a channel show their insides, the deeper it is the more.
          const [wn, en] = [cell(cx - 1, z >> 4), cell(cx + 1, z >> 4)];
          const [wd, ed] = [wn && !slope(wn) ? sideWidth(wn.h - top0) : 0, en && !slope(en) ? sideWidth(en.h - top0) : 0];
          if (wet) {
            const { tone: blue, k: thick } = poolWater(x, z, level - h);
            v = mix(ink(tone, Math.round(k * 40) / 40), ink(blue), thick);
            if (since < 2 || (wd && lx === wd) || (ed && lx === 15 - ed)) v = mix(v, ink('#e8fbff'), 0.75); // foam along the walls
            h = level - POOL_LIP;
          } else if (c.art !== 'o' && !slope(c)) {
            const low = (n) => !n || Math.max(n.h, under && n.h < level ? level - POOL_LIP : 0) < h - 0.3;
            if ((!lx && low(wn)) || (lx === 15 && low(en)) || (!lz && low(cell(cx, (z >> 4) - 1))) || (lz > 13 && low(cell(cx, (z >> 4) + 1)))) v = ink(poolEdge(c));
            else if (wd && lx < wd + 4) v = ink(tone, 0.8);
          }
          if (lx < wd) v = ink(poolSide(lx, wd, true));
          else if (lx > 15 - ed) v = ink(poolSide(15 - lx, ed, false));
        }
        const y = Math.round(z - h * K) + top;
        if (!last && (z >> 4) <= first + 1) for (let j = 0; j < backH; j += 1) put(x, y - backH + j, ink(back(x, j, c)), 0);
        if (last && y > last.y + 1) {
          const drop = y - last.y - 1;
          const flight = slope(c) && slope(last.c); // a steep one: its own colour goes on
          for (let j = 0; j < drop; j += 1) put(x, last.y + 1 + j, flight ? v : ink(wall(j, drop - 1 - j, x, last.c)), z - 1);
        }
        put(x, y, v, z);
        last = { y, c, h };
      }
      if (last) skirt(last, x, d);
    }
    function skirt({ y, c, h }, x, z) {
      const drop = Math.min(canvas.height - 1 - y, Math.round(h * K) + (theme === 'steel' && c.art !== 'k' ? 5 : 3));
      for (let j = 0; j < drop; j += 1) put(x, y + 1 + j, ink(wall(j, drop - 1 - j, x, c), 0.85), z - 1);
    }
    g.putImageData(img, 0, 0);
    const out = { canvas, top, w, d, depth, h: (x, z) => cell(x, z)?.h ?? 0 };
    out.surface = (pxx, pzz) => { const c = cell(pxx >> 4, pzz >> 4); return c ? heightAt(c, pxx & 15, pzz & 15) : 0; };
    decorate(g, room, out);
    if (floors.size > 9) floors.delete(floors.keys().next().value);
    floors.set(key, out);
    return out;
  }

  /** What lies flat on the floor and never changes: the mats, the signs before the doors, the doors themselves, the marks of a ring. */
  function decorate(g, room, floor) {
    const at = (x, z, h = floor.h(x, z)) => [x * T, z * T - h * K + floor.top];
    const { leader } = def;
    if (leader.room === room.id && theme === 'lava') {
      const [cx, cy] = [leader.x * T + 8, at(0, leader.z)[1] + 14];
      for (const [rad, tone] of [[27, '#a83020'], [25, '#e86848'], [22, '#1c2024'], [21, '#5cb8b0'], [17, '#c85040'], [15, '#70ccc0'], [10, '#48a49c']]) ball(g, cx, cy, rad, rad * 0.92, tone);
    } else if (leader.room === room.id && theme === 'candle') {
      const [cx, cy] = [leader.x * T + 8, at(0, leader.z)[1]];
      g.save();
      g.beginPath(); g.rect(cx - 40, cy, 80, 40); g.clip();
      for (const [rad, tone] of [[36, '#585010'], [35, '#c8c020'], [32, '#74706c'], [22, '#94908c'], [16, '#c8b820'], [14, '#e0b8a8']]) ball(g, cx, cy, rad, rad, tone);
      g.restore();
    } else if (leader.room === room.id && MATS[theme]) {
      const [mx, my] = at(leader.x - 1, leader.z);
      const [pale, deep, rim] = MATS[theme];
      for (let v = 0; v < 28; v += 1) {
        for (let u = 0; u < 48; u += 1) {
          const cut = Math.min(u, 47 - u) + Math.min(v, 27 - v);
          if (cut < 6) continue;
          const edge = cut < 10 || u < 4 || u > 43 || v < 4 || v > 23;
          const side = Math.abs(u - 23.5) / 24 > Math.abs(v - 13.5) / 14;
          box(g, mx + u, my + v + 2, 1, 1, edge ? (v > 23 ? shade(rim, 0.75) : u < 4 || v < 4 ? shade(rim, 1.2) : rim) : side ? pale : deep);
        }
      }
    }
    const { start } = def;
    if (flat) { trimFlat(g, def, (y) => y + floor.top, room); return; }
    room.tiles.forEach((row, z) => [...row].forEach((c, x) => {
      if (c !== 'w') return;
      const [sx, sy] = at(x, z);
      box(g, sx, sy + 3, 16, 13, '#701820');
      box(g, sx + 1, sy + 4, 14, 11, '#d83c40');
      box(g, sx + 2, sy + 5, 12, 1, '#f49088');
      g.fillStyle = '#fff4e0';
      g.beginPath(); g.moveTo(sx + 4, sy + 8); g.lineTo(sx + 12, sy + 8); g.lineTo(sx + 8, sy + 13); g.fill();
    }));
    for (const [mark, x] of room.doors || []) {
      const [sx, sy] = at(x, 3);
      arch(g, sx + 8, sy, '#a89048', '#58481c');
      box(g, sx - 12, sy + 2, 40, 28, '#681438');
      box(g, sx - 11, sy + 3, 38, 26, '#e04c88');
      for (let u = 0; u < 40; u += 6) { box(g, sx - 12 + u, sy + 2, 3, 2, '#e04c88'); box(g, sx - 12 + u, sy + 28, 3, 2, '#e04c88'); }
      sign(g, mark, sx + 8, sy + 16, '#8c1048', 1.5);
    }
    if (room.exit) {
      const [sx, sy] = at(room.exit.x, room.exit.z + 1);
      arch(g, sx + 8, sy, theme === 'ice' ? '#d88c28' : '#f8d820', '#20202a');
    }
    if (theme === 'dojo') for (const [x0, z0, x1, z1] of ringsOf(room)) {
      const [ax, ay] = at(x0, z0, 2);
      const [w, h] = [(x1 - x0 + 1) * T, (z1 - z0 + 1) * T];
      g.lineWidth = 2;
      g.strokeStyle = '#2c7ab8';
      g.beginPath(); g.ellipse(ax + w / 2, ay + h / 2, 21, 18, 0, 0, 7); g.moveTo(ax + w / 2 - 21, ay + h / 2); g.lineTo(ax + w / 2 + 21, ay + h / 2); g.stroke();
      ball(g, ax + w / 2, ay + h / 2, 5, 4.4, '#3a92d2'); g.beginPath(); g.ellipse(ax + w / 2, ay + h / 2, 5, 4.4, 0, 0, 7); g.stroke();
      for (const [cx, cy, s, t] of [[ax, ay, 1, 1], [ax + w, ay, -1, 1], [ax, ay + h, 1, -1], [ax + w, ay + h, -1, -1]]) { g.fillStyle = '#74ecd4'; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + 10 * s, cy); g.lineTo(cx, cy + 10 * t); g.fill(); }
    }
    for (const [i, l] of (def.lifts || []).entries()) {
      for (const [end, other] of [[l.a, l.b], [l.b, l.a]]) if (end[0] === room.id && other[0] !== room.id) spotsOf(room).push({ hole: i, x: end[1], z: end[2] });
    }
    if (start.room === room.id && def.clock) {
      const [cx, cy] = at(def.clock.x, def.clock.z, 2);
      for (let i = 0; i < 12; i += 1) { const a = (i * Math.PI) / 6; if (i % 3) ball(g, cx + 8 + Math.sin(a) * 92, cy + 8 - Math.cos(a) * 84, 2.4, 2, '#fcfc88'); }
    }
  }
  const spotsOf = (room) => { if (!spots.has(room.id)) spots.set(room.id, []); return spots.get(room.id); };

  const rings = new Map();
  /** The boxing rings of the floor: `[x0, z0, x1, z1]`. The stage of the leader has no ropes. */
  function ringsOf(room) {
    if (rings.has(room.id)) return rings.get(room.id);
    const seen = new Set();
    const out = [];
    room.art.forEach((row, z) => [...row].forEach((c, x) => {
      if (z < 8 || !'RT'.includes(c) || seen.has(`${x},${z}`)) return;
      const box4 = [x, z, x, z];
      const todo = [[x, z]];
      while (todo.length) {
        const [a, b] = todo.pop();
        if (seen.has(`${a},${b}`) || !'RT'.includes(letter(room, a, b))) continue;
        seen.add(`${a},${b}`);
        box4[2] = Math.max(box4[2], a);
        box4[3] = Math.max(box4[3], b);
        for (const [dx, dz] of Object.values(DIRS)) todo.push([a + dx, b + dz]);
      }
      out.push(box4);
    }));
    rings.set(room.id, out);
    return out;
  }

  /** `{ px, pz, name }` of everything that stands still. */
  const standing = new Map();
  function standsOf(room) {
    if (standing.has(room.id)) return standing.get(room.id);
    const out = [];
    const letters = (look ? look.stands : STANDS[theme]) || {};
    room.art.forEach((row, z) => [...row].forEach((c, x) => {
      const name = letters[c] === 'rail' && letter(room, x - 1, z) !== c && letter(room, x + 1, z) !== c ? 'fence' : letters[c];
      if (name) out.push({ px: x * T + 8, pz: z * T + (c === 'w' ? 8 : name === 'flower' ? 0 : 14), name, z });
    }));
    for (const s of def.statues) if (s.room === room.id) out.push({ px: s.x * T + 8, pz: s.z * T + 14, name: 'statue' });
    for (const [name, x, z] of room.things || []) out.push({ px: x * T, pz: z * T, name });
    for (const [x, z, h] of room.coils || []) out.push({ px: x * T, pz: z * T, h, name: 'coil' });
    standing.set(room.id, out);
    return out;
  }

  /** Everything of one moment, into `g` whose origin is the corner of the room's picture. `s` is the scene of ui/gym_puzzle.mjs. */
  function paint(g, s) {
    const { board, beaten } = s;
    const room = roomOf(def, board.room);
    const level = s.level ?? (def.water ? def.water.levels[board.level] : 0);
    const floor = floorOf(room, level, Boolean(def.winch) && !board.winch);
    const { top, depth, w } = floor;
    const y0 = (pz, h) => Math.round(pz - h * K) + top;
    g.drawImage(floor.canvas, 0, 0);
    if (def.lights || def.glow) shadeHall(g, def, s, floor, page);
    /** A picture whose foot is at `(px, pz)` on height `h`, without what a higher floor before it hides. Returns whether something was hidden. */
    const stamp = (pic, px, pz, h, { lift = 0, alpha = 1, over = false } = {}) => {
      const [sx, sy] = [Math.round(px - pic.width / 2), y0(pz, h) - pic.height - Math.round(lift)];
      const foot = y0(pz, h);
      let cut = false;
      if (alpha !== 1) g.globalAlpha = alpha;
      if (!over && room.h) {
        const rows = [];
        for (let i = 0; i < pic.width; i += 1) {
          let n = pic.height;
          const x = sx + i;
          if (x >= 0 && x < w) for (let j = 0; j < pic.height; j += 1) {
            const y = sy + j;
            if (y < 0 || y >= foot) continue;
            if (depth[y * w + x] > pz + 7) { n = j; cut = true; break; }
          }
          rows.push(n);
        }
        if (cut) rows.forEach((n, i) => { if (n) g.drawImage(pic, i, 0, 1, n, sx + i, sy, 1, n); });
      }
      if (!cut) g.drawImage(pic, sx, sy);
      g.globalAlpha = 1;
      return cut;
    };
    /** Somebody whose soles are on `(px, pz)`. Returns whether something was hidden. */
    const person = (art, dir, foot, px, pz, h, { lift = 0, pale = false, ...more } = {}) => (
      sheet.ready && stamp(figure(sheet, people.rows[art], dir, foot, pale), px, pz + 1, h, { ...more, lift: lift - 1 }));
    const tallOf = (art) => people.rows[art][1];
    const shadow = (px, pz, h, rx = 6, k = 0.28) => { g.globalAlpha = k; ball(g, px, y0(pz, h) - 1, rx, rx * 0.4, '#081018'); g.globalAlpha = 1; };

    // Flat on the floor: water boards, buttons, lifts, gears, the hands of the clock, the lit tile, the looks of the trainers.
    if (def.boards) paintRafts(g, def, room, floor, level, y0);
    if (def.lifts) lifts(g, room, s, y0);
    machines.flat(g, room, s, y0);
    if (flat) flatMoves(g, def, s, (pz) => y0(pz, 0));
    if (room.gears) gears(g, room, s, y0);
    for (const b of room.buttons || def.buttons || []) button(g, b, def.water ? y0(b[1] * T, Math.max(level, floor.h(b[0], b[1]))) : y0(b[1] * T, gearH(room, b)), s, Boolean(def.water) && floor.h(b[0], b[1]) < level - 0.05);
    if (def.clock) hands(g, s, y0);
    if (board.clue && room.doors) {
      const [x, z] = board.clue;
      const y = y0(z * T, 0);
      box(g, x * T, y, 16, 16, '#0a1c38');
      box(g, x * T + 1, y + 1, 14, 14, '#143a74');
      sign(g, room.doors[board.door][0], x * T + 8, y + 8, '#c8fbff', 0.9);
    }
    const unlit = (x, z) => (def.glow ? !glowAt(def, x, z, beaten) : Boolean(def.lights) && !lightAt(def, board, x, z, beaten));
    const faint = (x, z) => (unlit(x, z) ? { alpha: 0.4 } : {}); // a trace of what stands in the dark
    const hides = ({ t, no, spot }) => !s.moved?.[no] && s.bang !== no && unlit(spot.x, spot.z);
    const mates = def.trainers.filter((t) => t.room === board.room).map((t) => { const no = def.trainers.indexOf(t); return { t, no, spot: { ...personAt(def, board, t), ...(s.moved?.[no] || {}) }, won: beaten.has(t.id) }; }).filter((m) => !hides(m));
    // In the dark nobody's look is shown: the marks would tell where the floor is.
    for (const { t, no, spot, won } of mates) if (!won && !s.calm && !s.moved?.[no] && def.kind !== 'dark_doors' && !def.falls) gaze(g, spot, t.sight, (x, z) => y0(z * T, Math.max(floor.h(x, z), 0)), room);

    // Everything that stands, from the back to the front.
    const all = standsOf(room).map((o) => ({ pz: o.pz, draw: () => {
      if (people.props?.[o.name]) { // drawn with its own shadow
        if (props.ready) stamp(prop(o.name), o.px, o.name === 'flower' ? (o.z + 1) * T : o.pz + (o.name === 'machine' ? 0 : 1), 0);
        return undefined;
      }
      const h = o.h ?? (def.water ? floor.h((o.px - 8) >> 4, o.pz >> 4) : Math.max(0, floor.h((o.px - 1) >> 4, o.pz >> 4)));
      if (o.name === 'nozzle') return stamp(thing('nozzle'), o.px, o.pz - 4, h);
      if (o.name !== 'daisies') shadow(o.px, o.pz, h, 7, 0.22);
      return stamp(thing(o.name), o.px, o.pz + 1, h, faint((o.px - 8) >> 4, o.pz >> 4));
    } }));
    const put = (px, pz, h, name, more) => all.push({ pz, draw: () => { shadow(px, pz, h, 7); stamp(thing(name), px, pz + 1, h, more); } });
    if (flat && props?.ready) for (const o of flatStands(def, s)) all.push({ pz: o.pz, draw: () => {
      stamp(prop(o.name, o.step, o.dull ? 'rgba(40,40,60,.5)' : ''), o.px, o.pz + 1, 0);
      const y = y0(o.pz, 0) - 12;
      if (o.lamp) { ball(g, o.px - 1, y, 5, 2.6, '#0c5c2c'); ball(g, o.px - 1, y, 4, 1.9, '#38e878'); ball(g, o.px - 2, y - 0.5, 1.6, 0.8, '#d8ffe4'); }
    } });
    const has = (mask, i) => Boolean(((mask || 0) >> i) & 1);
    (def.snowballs || []).forEach(([x, z], i) => { if (!has(board.broken, i)) put(x * T + 8, z * T + 15, floor.surface(x * T + 8, z * T + 8), 'snowball'); });
    (def.tires || []).forEach(([x, z], i) => { if (!has(board.gone, i)) put(x * T + 8, z * T + 14, floor.h(x, z), 'tires'); });
    (board.bags || []).forEach((p, i) => { const [x, z] = s.bags?.[i] || p; put(x * T + 8, z * T + 14, floor.h(Math.round(x), Math.round(z)), 'bag', { lift: 3 }); });
    if (def.clock) {
      const { fountain, fountainX0, fountainZ } = def.clock;
      [...fountain[s.clockAt ?? clockStage(def, beaten)]].forEach((c, i) => {
        const x = fountainX0 + i;
        if (c === '#') all.push({ pz: fountainZ * T + 9, draw: () => stamp(thing('jet'), x * T + 8, fountainZ * T + 10 - (s.tick % 2), 0, { alpha: 0.9 }) });
      });
    }
    for (const [x, z, i] of def.carts?.levers || []) all.push({ pz: z * T + 13, draw: () => { g.save(); g.translate(x * T - 1, y0(z * T, floor.h(x, z)) - 3); machines.lever(g, i, ((s.flip ?? board.flip) >> i) & 1); g.restore(); } });
    if (def.winch) {
      const { x, z } = def.winch;
      all.push({ pz: z * T, draw: () => { g.save(); g.translate(x * T + 8, y0((z + 1) * T, floor.h(x, z + 1)) - 11); g.rotate((s.wheel || 0) * Math.PI); g.drawImage(thing('valve'), -9, -9); g.restore(); } });
      all.push({ pz: 5 * T, draw: () => machines.bridge(g, y0) }, { pz: def.leader.z * T + 15, draw: () => machines.water(g, s, y0) });
    }
    (board.blocks || []).forEach((p, i) => {
      const [x, z] = s.blocks?.[i] || p;
      if (block.ready) all.push({ pz: z * T + 14, draw: () => {
        const [px, y] = [Math.round(x * T) - 8, Math.round(y0(z * T, 0)) - 15];
        if (isStuck(board, i)) { g.globalAlpha = 0.5; box(g, px + 7, y + 13, 18, 19, '#ffffff'); g.globalAlpha = 1; }
        g.drawImage(block.img, 0, 0, CELL, CELL, px, y, CELL, CELL); // the picture of the DS as it is
        if (isStuck(board, i)) for (const [a, b] of [[7, 13], [22, 12], [8, 28], [23, 27]]) { box(g, px + a, y + b, 3, 1, '#ffffff'); box(g, px + a + 1, y + b - 1, 1, 3, '#ffffff'); }
      } });
    });
    for (const [x0, z0, x1, z1] of theme === 'dojo' ? ringsOf(room) : []) {
      for (const z of [z0 * T + 1, (z1 + 1) * T - 1]) all.push({ pz: z, draw: () => ropes(g, x0 * T, (x1 + 1) * T, y0(z, 2)) });
    }
    for (const { t, spot, won } of mates) {
      const h = heightOf(floor, room, spot, level);
      all.push({ pz: spot.z * T + 14, who: true, draw: () => {
        const [px, pz] = [spot.x * T + 8, spot.z * T + 14];
        shadow(px, pz, h);
        person(won && t.won ? t.won : t.art, spot.dir, spot.foot || 0, px, pz, h, { pale: won && !t.won });
        if (won) stamp(thing('check'), px + 9, pz + 1, h, { lift: tallOf(t.art) - 6, over: true });
      } });
    }
    const { guide } = def;
    for (const leader of [def.leader, def.partner]) if (leader?.room === board.room) {
      const h = floor.h(leader.x, leader.z);
      all.push({ pz: leader.z * T + 14, who: true, draw: () => {
        const [px, pz] = [leader.x * T + 8, leader.z * T + 14];
        shadow(px, pz, h, 7);
        person(leader.art, 'd', 0, px, pz, h);
        stamp(thing('crown'), px, pz + 1, h, { lift: tallOf(leader.art) + (s.tick % 2), over: true });
      } });
    }
    for (const c of def.chats || []) if (c.room === board.room) all.push({ pz: c.z * T + 14, who: true, draw: () => { shadow(c.x * T + 8, c.z * T + 14, 0); person(c.art, c.dir, 0, c.x * T + 8, c.z * T + 14, 0); } });
    if (guide?.room === board.room) all.push({ pz: guide.z * T + 14, who: true, draw: () => { const h = floor.h(guide.x, guide.z); shadow(guide.x * T + 8, guide.z * T + 14, h); person(guide.art, s.guideDir || guide.dir, 0, guide.x * T + 8, guide.z * T + 14, h, faint(guide.x, guide.z)); } });
    const me = { px: s.x * T + 8, pz: s.z * T + 14, h: s.h };
    const hero = (more) => person(people.players[s.female ? 'f' : 'm'], board.dir, s.foot || 0, me.px, me.pz, me.h, { lift: s.hop || 0, ...more });
    let hidden = false;
    if (!s.gone) all.push({ pz: me.pz + 0.5, who: true, draw: () => { shadow(me.px, me.pz, me.h, 6, 0.34); hidden = hero(); } });
    all.sort((a, b) => a.pz - b.pz);
    if (def.falls) { // the dark lies over the floor, but whoever stands in it is seen
      all.filter((o) => !o.who).forEach((o) => o.draw());
      veil(g, floor, s, mates);
      all.filter((o) => o.who).forEach((o) => o.draw());
    } else all.forEach((o) => o.draw());
    if (room.rail) rails(g, room, y0);
    if (hidden) hero({ alpha: 0.4, over: true });
    for (const p of [...(s.spray || []), ...(s.bits || [])]) box(g, Math.round(p.x), Math.round(y0(p.z, p.h)), p.size, p.size, p.tone);
    if (def.kind === 'dark_doors' && room.doors) dark(g, floor, me, board.dir, room, s);
    for (const { t, no, spot } of mates) if (s.bang === no) stamp(thing('bang'), spot.x * T + 8, spot.z * T + 14, heightOf(floor, room, spot, level), { lift: tallOf(t.art) + 1, over: true });
  }

  /** How high somebody stands who is no player: on the floor, on the water, on a gear. */
  function heightOf(floor, room, { x, z }, level) {
    const [cx, cz] = [Math.round(x), Math.round(z)];
    if (theme === 'gears') return num(room.h, cx, cz) ?? 0;
    const h = floor.h(cx, cz);
    return def.water && letter(room, cx, cz) !== 'o' && h < level ? level : h;
  }
  const gearH = (room, [x, z]) => num(room.h, x, z) ?? 0;

  function button(g, [x, z, value, tone], y, s, sunk = false) {
    if (sunk) g.globalAlpha = 0.45;
    const px = x * T + 8;
    const on = def.water ? s.board.level === value : Math.round(s.x) === x && Math.round(s.z) === z;
    const [pale, main, deep] = { o: ['#ffd890', '#f88818', '#904000'], g: ['#b4ffbc', '#10d828', '#087818'], b: ['#b4d4ff', '#2878f8', '#0c3c9c'], r: ['#ffb8d0', '#f01058', '#880028'] }[def.water ? 'ogb'[value] : tone];
    ball(g, px, y + 9, 7.5, 5.5, '#303844');
    ball(g, px, y + 8, 7, 5, '#aab4c0');
    if (!on) ball(g, px, y + 7.5, 5.4, 3.8, deep);
    ball(g, px, y + (on ? 8 : 6), 5.2, 3.6, on ? deep : main);
    if (!on) ball(g, px - 1.4, y + 5, 2.2, 1.2, pale);
    else { g.globalAlpha = 0.5; ball(g, px, y + 8, 3, 2, pale); }
    g.globalAlpha = 1;
  }

  /** Where a trainer who was not beaten yet looks: small red marks on the tiles in sight (none in a Gym already won). */
  function gaze(g, { x, z, dir }, sight, yOf, room) {
    const [dx, dz] = DIRS[dir];
    g.fillStyle = '#e82838';
    for (let i = 1; i <= sight; i += 1) {
      const [a, b] = [x + dx * i, z + dz * i];
      if (tileAt(room, a, b) === '#') break;
      const [cx, cy] = [a * T + 8, yOf(a, b) + 8];
      g.globalAlpha = 0.62 - i * 0.07;
      g.beginPath();
      g.moveTo(cx + dx * 4, cy + dz * 4);
      g.lineTo(cx - dx * 3 + dz * 5, cy - dz * 3 + dx * 5);
      g.lineTo(cx - dx * 3 - dz * 5, cy - dz * 3 - dx * 5);
      g.fill();
    }
    g.globalAlpha = 1;
  }

  function lifts(g, room, s, y0) {
    for (const { x, z } of spotsOf(room)) {
      const y = y0(z * T, 0);
      const ground = FLOOR_NO(room.id) === 0; // only the ground floor has a bottom to see
      box(g, x * T - 8, y - 5, 32, 27, ground ? '#5c6666' : '#101216');
      box(g, x * T - 8, y - 5, 32, 4, '#50565c');
      for (let u = 0; u < 30; u += 6) box(g, x * T - 7 + u, y - 4, 4, 2, '#1c1e20');
      box(g, x * T - 4, y + 2, 28, 20, ground ? '#869694' : '#07080a');
      if (ground) for (let u = 0; u < 26; u += 6) for (let v = 0; v < 18; v += 6) box(g, x * T - 2 + u, y + 4 + v, 2, 1, (u + v) % 12 ? '#9cacaa' : '#748482');
    }
    for (const [i, l] of def.lifts.entries()) {
      const at = s.lift?.i === i ? s.lift.at : ((s.board.lifts >> i) & 1 ? l.b : l.a);
      const to = (s.board.lifts >> i) & 1 ? l.a : l.b;
      if (at[0] !== room.id) continue;
      plate(g, Math.round(at[1] * T), Math.round(y0(at[2] * T, 0)), l, to, at);
    }
  }
  /** One lift: striped in yellow (red = between the lowest and the highest floor), with an arrow to where it goes. */
  function plate(g, x, y, { axis }, to, at) {
    const red = axis === 'red';
    box(g, x - 8, y - 4, 32, 28, '#30343a');
    box(g, x - 8, y - 4, 32, 24, '#6c747c');
    box(g, x - 7, y - 3, 30, 22, '#a8b0b8');
    for (let u = 0; u < 30; u += 1) for (const v of [-3, -2, 17, 18]) box(g, x - 7 + u, y + v, 1, 1, wrap(u + v, 8) < 4 ? (red ? '#e83c40' : '#f8d820') : '#24242c');
    box(g, x - 1, y + 1, 18, 14, red ? '#f05858' : '#f8e058');
    box(g, x + 1, y + 3, 14, 10, '#c8ccd0');
    const way = red || axis === 'y' ? (FLOOR_NO(to[0]) > FLOOR_NO(at[0]) ? 'u' : 'd') : axis === 'x' ? (to[1] > at[1] ? 'r' : 'l') : to[2] > at[2] ? 'd' : 'u';
    const [dx, dz] = DIRS[way];
    const [cx, cy] = [x + 8, y + 8];
    g.fillStyle = red ? '#b01828' : '#283848';
    g.beginPath(); g.moveTo(cx + dx * 5, cy + dz * 4); g.lineTo(cx - dx + dz * 5, cy - dz + dx * 4); g.lineTo(cx - dx - dz * 5, cy - dz - dx * 4); g.fill();
    if (dx) box(g, cx - dx * 5 - (dx > 0 ? 0 : 4), cy - 1, 5, 2, g.fillStyle); else box(g, cx - 1, cy - dz * 4 - (dz > 0 ? 0 : 3), 2, 4, g.fillStyle);
  }
  const FLOOR_NO = (id) => def.rooms.findIndex((r) => r.id === id);

  /** The gears and the bridges on them that are open now; `s.turn = { t, by }` = on their way. */
  function gears(g, room, s, y0) {
    const rot = s.turn ? s.turn.from : s.board.rot;
    const open = room.regions.map((r, i) => (room.shut[rot].includes(i) ? null : r)).filter(Boolean);
    for (const [x, z, h, clockwise, upright] of [...room.gears].sort((a, b) => a[1] - b[1] || a[0] - b[0])) {
      const level = h * 2 + 2;
      const [cx, cy] = [x * T + 8, y0(z * T + 8, upright ? num(room.h, x, z) ?? level : level)];
      const angle = s.turn ? (s.turn.t * s.turn.by * (clockwise ? 1 : -1) * Math.PI) / 2 : 0;
      g.save();
      g.translate(cx, cy);
      if (upright) {
        const deck = open.some((r) => r[0] === x && r[3] === 5);
        const squash = s.turn ? Math.abs(Math.cos((s.turn.t * s.turn.by * Math.PI) / 2)) : 1;
        const wide = deck ? squash : 1 - squash;
        box(g, -4, -40, 8, 80, '#2c3648');
        for (let j = -40; j < 40; j += 8) box(g, -5, j, 10, 4, '#5c6c88');
        if (wide > 0.05) {
          const half = Math.round(19 * wide);
          box(g, -half, -40, half * 2, 82, '#5c747c');
          box(g, -half, -40, half * 2, 80, '#8cacb4');
          track(g, -Math.min(half, 8), -40, Math.min(half, 8) * 2, 80, false);
        }
        g.restore();
        continue;
      }
      g.rotate(angle);
      cog(g);
      const arms = open.filter(([a, b, aw, ad]) => aw + ad === 3 && ((aw === 2 && b === z && (a === x - 2 || a === x + 1)) || (ad === 2 && a === x && (b === z - 2 || b === z + 1))));
      if (arms.length) {
        for (const pass of [0, 1]) {
          for (const [a, b, aw] of arms) {
            const flat = aw === 2;
            const near = flat ? a > x : b > z;
            const [ax, ay, w, d] = flat ? [near ? 8 : -40, -8, 32, 16] : [-8, near ? 8 : -40, 16, 32];
            if (pass) track(g, ax, ay, w, d, flat);
            else if (flat) box(g, ax, ay - 3, w, d + 6, '#f4e830');
            else box(g, ax - 3, ay, w + 6, d, '#f4e830');
          }
          if (pass) { box(g, -8, -8, 16, 16, '#a4a8ac'); box(g, -5, -5, 10, 10, '#8c9094'); } else box(g, -11, -11, 22, 22, '#f4e830');
        }
      }
      g.restore();
    }
  }
  const wheel = {};
  function cog(g) {
    wheel.pic ??= (() => {
      const c = page(84, 84);
      const q = c.getContext('2d');
      const teeth = (r, tone, dy) => { q.fillStyle = tone; q.beginPath(); for (let i = 0; i < 72; i += 1) { const a = (i * Math.PI) / 36; const k = r - (i % 6 < 3 ? 0 : 4); q.lineTo(42 + Math.cos(a) * k, 42 + dy + Math.sin(a) * k); } q.fill(); };
      teeth(40, '#3c5058', 1.5);
      teeth(40, '#8cacb4', 0);
      ball(q, 42, 42, 30, 30, '#76969e');
      ball(q, 42, 42, 27, 27, '#8cacb4');
      ball(q, 42, 42, 17, 17, '#6c8c94');
      ball(q, 42, 42, 14, 14, '#9cbcc4');
      return c;
    })();
    g.drawImage(wheel.pic, -42, -42);
  }
  function track(g, x, y, w, d, flat) {
    box(g, x, y, w, d, '#a4a8ac');
    if (flat) { for (let i = 2; i < w; i += 5) box(g, x + i, y + 4, 3, d - 8, '#7c8084'); box(g, x, y, w, 1, '#d4d8dc'); } else { for (let j = 2; j < d; j += 5) box(g, x + 4, y + j, w - 8, 3, '#7c8084'); box(g, x, y, 1, d, '#d4d8dc'); }
  }

  /** The hands of the flower clock, at `s.time` = [hours, minutes]. */
  function hands(g, s, y0) {
    const { clock } = def;
    const [hour, minute] = s.time || clock.times[s.clockAt ?? clockStage(def, s.beaten)];
    const [cx, cy] = [clock.x * T + 8, y0(clock.z * T + 8, 2.4)];
    const leaf = (turn, long, wide, pale, main, deep) => {
      for (const [dy, tone, k] of [[5, 'rgba(8,60,32,.45)', 1], [2, deep, 1], [0, main, 1], [0, pale, 0.5]]) {
        g.save();
        g.translate(cx, cy + dy);
        g.scale(1, 1);
        g.rotate(turn * Math.PI * 2);
        g.fillStyle = tone;
        g.beginPath();
        g.moveTo(0, 6);
        g.quadraticCurveTo(-wide * 1.25, -long * 0.45, 0, -long);
        g.quadraticCurveTo(wide * 1.25 * k - (k < 1 ? wide * 0.6 : 0), -long * 0.45, 0, 6);
        g.fill();
        g.restore();
      }
    };
    leaf((hour % 12) / 12 + minute / 720, 72, 15, '#6cc08c', '#4a9c70', '#28684c');
    leaf(minute / 60, 104, 13, '#b8f468', '#84d838', '#4c9420');
    for (const [r, tone] of [[13, '#b83858'], [12, '#f87c84'], [7, '#d8a020'], [6, '#f8e060']]) ball(g, cx, cy - 2, r, r * 0.92, tone);
  }

  function ropes(g, x0, x1, y) {
    for (const [j, tone] of [[14, '#f8b048'], [10, '#f4f4f8'], [6, '#b8bcc8']]) box(g, x0 + 2, y - j, x1 - x0 - 4, 2, tone);
    for (const x of [x0 + 1, x1 - 5]) { box(g, x, y - 17, 4, 17, '#5c5830'); box(g, x + 1, y - 17, 2, 17, '#b4b070'); ball(g, x + 2, y - 17, 2.6, 2.2, '#f4f0a8'); }
  }

  /** The rails the bags hang from, over everybody's head. */
  function rails(g, room, y0) {
    const on = (x, z) => (room.rail[z]?.[x] ?? '.') !== '.';
    const UP = 34;
    const at = (x, z) => [x * T + 8, y0(z * T + 14, 0) - UP];
    for (let z = 0; z < room.rail.length; z += 1) {
      for (let x = 0; x < room.rail[z].length; x += 1) {
        if (!on(x, z)) continue;
        const [cx, cy] = at(x, z);
        for (const [dx, dz] of [[1, 0], [0, 1]]) {
          if (!on(x + dx, z + dz)) continue;
          if (dx) { box(g, cx, cy - 1, T, 3, '#28344c'); box(g, cx, cy - 1, T, 1, '#7488a8'); } else { box(g, cx - 1, cy, 3, T, '#28344c'); box(g, cx - 1, cy, 1, T, '#7488a8'); }
        }
        const links = Object.values(DIRS).filter(([dx, dz]) => on(x + dx, z + dz));
        if (links.length === 1) {
          const [dx, dz] = links[0];
          const [ex, ey] = [cx - dx * 7, cy - dz * 7];
          box(g, Math.min(cx, ex) - 1, Math.min(cy, ey) - 1, Math.abs(dx) * 7 + 3, Math.abs(dz) * 7 + 3, '#28344c');
          box(g, ex - 3, ey - 3, 6, 6, '#4c4c44'); box(g, ex - 2, ey - 2, 4, 4, '#d0d0bc');
        }
      }
    }
    for (let z = 0; z < room.rail.length; z += 1) for (let x = 0; x < room.rail[z].length; x += 1) if ('345'.includes(room.rail[z][x])) { const [cx, cy] = at(x, z); box(g, cx - 3, cy - 3, 6, 6, '#782010'); box(g, cx - 2, cy - 2, 4, 4, '#f86838'); }
  }

  let night = null;
  /** The dark of a room, the light of a torch in it, and the eyes of the lanterns. */
  function dark(g, floor, me, dir, room, s) {
    const { canvas, top } = floor;
    if (!night || night.width !== canvas.width || night.height !== canvas.height) night = page(canvas.width, canvas.height);
    const q = night.getContext('2d');
    q.globalCompositeOperation = 'source-over';
    q.clearRect(0, 0, night.width, night.height);
    q.fillStyle = 'rgba(12,6,26,.965)';
    q.fillRect(0, 0, night.width, night.height);
    q.globalCompositeOperation = 'destination-out';
    const [cx, cy] = [me.px, me.pz + top - 8];
    const glow = q.createRadialGradient(cx, cy, 6, cx, cy, 34);
    glow.addColorStop(0, 'rgba(0,0,0,1)'); glow.addColorStop(0.55, 'rgba(0,0,0,.9)'); glow.addColorStop(1, 'rgba(0,0,0,0)');
    q.fillStyle = glow;
    q.fillRect(cx - 34, cy - 34, 68, 68);
    const [dx, dz] = DIRS[dir];
    const beam = q.createRadialGradient(cx, cy, 8, cx, cy, 88);
    beam.addColorStop(0, 'rgba(0,0,0,1)'); beam.addColorStop(0.6, 'rgba(0,0,0,.92)'); beam.addColorStop(1, 'rgba(0,0,0,0)');
    q.fillStyle = beam;
    q.beginPath();
    q.moveTo(cx - dx * 6 + dz * 6, cy - dz * 6 + dx * 6);
    const a = Math.atan2(dz, dx);
    q.arc(cx, cy, 88, a - 0.5, a + 0.5);
    q.lineTo(cx - dx * 6 - dz * 6, cy - dz * 6 - dx * 6);
    q.fill();
    g.drawImage(night, 0, 0);
    g.globalAlpha = 0.55 + 0.2 * (s.tick % 2);
    for (const o of standsOf(room)) if (o.name === 'skull' && Math.hypot(o.px - me.px, o.pz - me.pz) < 128) { box(g, o.px - 3, o.pz + top - 9, 2, 2, '#e83838'); box(g, o.px + 2, o.pz + top - 9, 2, 2, '#e83838'); }
    g.globalAlpha = 1;
  }

  /** The dark of a floor nobody sees: the bright parts, the candles that still burn and what was stepped on are cut out of it. */
  function veil(g, floor, s, mates) {
    const { canvas, top } = floor;
    if (!night || night.width !== canvas.width || night.height !== canvas.height) night = page(canvas.width, canvas.height);
    const q = night.getContext('2d');
    q.globalCompositeOperation = 'source-over';
    q.clearRect(0, 0, night.width, night.height);
    q.fillStyle = empty;
    q.fillRect(0, 0, night.width, night.height);
    q.globalCompositeOperation = 'destination-out';
    q.fillStyle = 'rgba(0,0,0,.8)';
    for (const no of s.board.lit) q.fillRect((no % 128) * T, Math.floor(no / 128) * T + top, T, T + 3);
    q.fillStyle = '#000';
    for (const [x0, z0, x1, z1] of def.bright) q.fillRect(x0 * T - 2, z0 * T + top - 26, (x1 - x0 + 1) * T + 4, (z1 - z0 + 1) * T + 32);
    const glow = (cx, cy, r) => {
      const light = q.createRadialGradient(cx, cy, 4, cx, cy, r);
      light.addColorStop(0, 'rgba(0,0,0,.95)'); light.addColorStop(0.62, 'rgba(0,0,0,.7)'); light.addColorStop(1, 'rgba(0,0,0,0)');
      q.fillStyle = light;
      q.fillRect(cx - r, cy - r, r * 2, r * 2);
    };
    const burning = mates.filter((m) => !m.won || s.dying === m.no);
    for (const { no, spot } of burning) glow(spot.x * T + 8, spot.z * T + 6 + top, 27 * (s.dying === no ? 1 - (s.dim || 0) : 1) + (s.tick % 2));
    g.drawImage(night, 0, 0);
    for (const { no, spot } of burning) {
      const r = 25 * (s.dying === no ? 1 - (s.dim || 0) : 1);
      if (r < 5) continue;
      const [cx, cy] = [spot.x * T + 8, spot.z * T + 6 + top];
      const warm = g.createRadialGradient(cx, cy, 2, cx, cy, r);
      warm.addColorStop(0, 'rgba(255,190,90,.5)'); warm.addColorStop(1, 'rgba(255,150,40,0)');
      g.fillStyle = warm;
      g.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
  }

  /** So small may a pixel of the game be on the page before rooms are shown one by one. */
  const SMALL = own ? 1.38 : 0.88; // in the halls a tile is as large as a finger wherever that can be
  /** The part of a long room somebody is in: a band of rows. It stays the same until they leave it. */
  let band = { room: '', no: 0 };
  function bandOf(room, z, x) {
    const { sections } = room;
    if (!sections) return 0;
    if (room.parts) { // rooms side by side: the one whose middle is nearest among those the player is in
      // In the halls the next part comes a tile before the edge: what lies ahead is always in sight.
      const [e, right, low] = [own ? 1 : 0, room.tiles[0].length - 1, room.tiles.length - 2];
      const off = ([x0, z0, x1, z1]) => Math.max(x0 + (x0 ? e : 0) - x, x - x1 + (x1 < right ? e : 0), z0 + (z0 ? e : 0) - z, z - z1 + (z1 < low ? e : 0), 0) * 1000 + Math.hypot((x0 + x1) / 2 - x, (z0 + z1) / 2 - z);
      if (band.room !== room.id || !sections[band.no] || off(sections[band.no]) >= 1000) band = { room: room.id, no: sections.map((_, i) => i).sort((a, b) => off(sections[a]) - off(sections[b]))[0] };
      return band.no;
    }
    const inside = (i) => z >= sections[i][0] && z <= sections[i][1];
    if (band.room !== room.id || !sections[band.no] || !inside(band.no)) {
      const far = (i) => Math.abs((sections[i][0] + sections[i][1]) / 2 - z) + (inside(i) ? 0 : 1000);
      band = { room: room.id, no: sections.map((_, i) => i).sort((a, b) => far(a) - far(b))[0] };
    }
    return band.no;
  }

  /** The part of a room's picture that matters, `[x0, y0, x1, y1]`: the floor somebody can stand on, who is there, and a little of the wall behind. */
  const frames = new Map();
  function frameOf(room, floor, no, parted = true) {
    const key = `${room.id}|${no}|${parted}`;
    const known = frames.get(key);
    if (known) return known;
    const box4 = [floor.w, floor.canvas.height, 0, 0];
    const take = (x, z) => {
      const h = Math.max(0, floor.h(x, z));
      const y = z * T - h * K + floor.top;
      box4[0] = Math.min(box4[0], x * T); box4[1] = Math.min(box4[1], y - (flat ? 31 : 15));
      box4[2] = Math.max(box4[2], x * T + T); box4[3] = Math.max(box4[3], y + T + 3);
    };
    room.tiles.forEach((row, z) => [...row].forEach((c, x) => { if (c !== '#') take(x, z); }));
    for (const p of [...def.trainers, def.leader, def.partner, def.guide, ...def.statues]) if (p?.room === room.id) take(p.x, p.z);
    if (def.winch) box4[1] -= 12; // the whole wheel, and the gate over it
    const part = parted && room.sections?.[no];
    if (part && room.parts) box4.splice(0, 4, part[0] * T - 3, part[1] * T + floor.top - 3, (part[2] + 1) * T + 3, (part[3] + 1) * T + floor.top + 4);
    else if (part) { box4[1] = part[0] * T + floor.top - 14; box4[3] = (part[1] + 1) * T + floor.top + 3; }
    box4[1] = Math.max(0, box4[1]); box4[3] = Math.min(floor.canvas.height, box4[3]);
    frames.set(key, box4);
    return box4;
  }

  /* ---------------- what can be pressed: drawn over the picture in the pixels of the screen, as fine on the whole floor as close by ---------------- */

  const TONES = { leader: '#ffc04a', trainer: '#ff8c7c', lane: '#7ce8ff', arrows: '#58f0a0', quiet: '#c4d0e0', hover: '#ffffff' };
  /** `u` = device pixels for one of the page's. */
  function marks(g, s, view, u, level) {
    const { ox, oy, k, floor, room } = view;
    const pulse = 0.78 + 0.22 * (s.tick % 2);
    const high = (x, z) => heightOf(floor, room, { x, z }, level);
    /** The square of a tile on the screen, `[left, top, side]`. */
    const tile = (x, z, h = Math.max(0, floor.surface(x * T + 8, z * T + 8), high(x, z))) => [ox + x * T * k, oy + (z * T - h * K + floor.top) * k, T * k];
    /** Four corners round a tile, or round somebody who stands on it. */
    const corners = ([x, y, side], tone, alpha, tall = 0, slim = false) => { // `slim`: where many lie close together
      const grow = slim ? 0 : Math.max(0, 14 * u - side) / 2 + 0.5 * u;
      const [l, t, r, b] = [x - grow, y - grow - tall * k, x + side + grow, y + side + grow];
      const arm = (r - l) * 0.34;
      g.globalAlpha = alpha * 0.2; g.fillStyle = tone; g.fillRect(l, t, r - l, b - t);
      g.beginPath();
      for (const [cx, cy, a, c] of [[l, t, 1, 1], [r, t, -1, 1], [l, b, 1, -1], [r, b, -1, -1]]) { g.moveTo(cx + a * arm, cy); g.lineTo(cx, cy); g.lineTo(cx, cy + c * arm); }
      g.globalAlpha = alpha * 0.85; g.lineWidth = (slim ? 2.4 : 4.2) * u; g.strokeStyle = '#182030'; g.stroke();
      g.globalAlpha = alpha; g.lineWidth = (slim ? 1.2 : 2.1) * u; g.strokeStyle = tone; g.stroke();
      g.globalAlpha = 1;
    };
    const arrow = ([x, y, side], dir, size, tone, alpha) => {
      const [dx, dz] = DIRS[dir];
      const [cx, cy, a] = [x + side / 2, y + side / 2, Math.max(size, 3 * u)];
      g.beginPath();
      g.moveTo(cx - dx * a * 0.6 + dz * a, cy - dz * a * 0.6 + dx * a);
      g.lineTo(cx + dx * a * 0.7, cy + dz * a * 0.7);
      g.lineTo(cx - dx * a * 0.6 - dz * a, cy - dz * a * 0.6 - dx * a);
      g.globalAlpha = alpha * 0.8; g.lineWidth = 4 * u; g.strokeStyle = '#0c4878'; g.stroke();
      g.globalAlpha = alpha; g.lineWidth = 2 * u; g.strokeStyle = tone; g.stroke();
      g.globalAlpha = 1;
    };
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const t of s.marks?.targets || []) { // where the arrows of a floor lead: faint, clear under the mouse
      if (!t.tiles) continue;
      const on = s.hover?.x === t.x && s.hover.z === t.z;
      t.tiles.forEach(([x, z], i) => {
        const at = tile(x, z);
        g.globalAlpha = on ? 0.55 : 0.2; g.fillStyle = TONES.arrows;
        if (i) g.fillRect(at[0], at[1], at[2] + 0.5, at[2] + 0.5);
        const next = t.tiles[i + 1];
        if (i && next && (on || i % 2 === 0)) arrow(at, next[0] > x ? 'r' : next[0] < x ? 'l' : next[1] > z ? 'd' : 'u', at[2] * 0.24, '#ffffff', on ? 0.95 : 0.55);
      });
      const [x, y, side] = tile(...t.tiles.at(-1));
      g.beginPath(); g.ellipse(x + side / 2, y + side / 2, Math.max(side * 0.36, 3.4 * u), Math.max(side * 0.28, 2.6 * u), 0, 0, 7);
      g.globalAlpha = on ? 0.95 : 0.55; g.lineWidth = 3.4 * u; g.strokeStyle = '#0c4830'; g.stroke(); g.lineWidth = 1.7 * u; g.strokeStyle = '#ffffff'; g.stroke();
      g.globalAlpha = 1;
    }
    for (const { x, z, dir } of s.marks?.steps || []) { // the way one tap leads over thin ice, tile by tile
      const at = tile(x, z);
      g.globalAlpha = 0.18; g.fillStyle = '#ffee58'; g.fillRect(at[0], at[1], at[2] + 0.5, at[2] + 0.5); g.globalAlpha = 1;
      arrow(at, dir, at[2] * 0.2, '#ffffff', 0.85);
    }
    for (const lane of s.marks?.slides || []) {
      lane.tiles.forEach(([x, z], i) => {
        const at = tile(x, z);
        g.globalAlpha = 0.34 + 0.1 * (s.tick % 2);
        g.fillStyle = TONES.lane;
        g.fillRect(at[0], at[1], at[2] + 0.5, at[2] + 0.5);
        g.globalAlpha = 1;
        if (i === 0) arrow(at, lane.dir, Math.max(at[2] * 0.36, 4 * u), '#ffffff', 1);
        else if (i % 2 === 0 && i < lane.tiles.length - 1) arrow(at, lane.dir, at[2] * 0.24, '#ffffff', pulse * 0.75);
      });
      for (const [x, z] of lane.breaks) corners(tile(x, z), '#ffffff', pulse);
      if (lane.push) { const at = tile(...lane.push); corners(at, '#ffe04a', pulse); arrow(at, lane.dir, Math.max(at[2] * 0.3, 3.4 * u), '#ffe04a', 1); }
      if (lane.tiles.length < 2) continue;
      const [x, y, side] = tile(...lane.end);
      g.beginPath(); g.ellipse(x + side / 2, y + side / 2, Math.max(side * 0.36, 3.4 * u), Math.max(side * 0.28, 2.6 * u), 0, 0, 7);
      g.globalAlpha = 0.6; g.lineWidth = 3.6 * u; g.strokeStyle = '#0c4878'; g.stroke();
      g.globalAlpha = 0.95; g.lineWidth = 1.8 * u; g.strokeStyle = '#ffffff'; g.stroke();
      g.globalAlpha = 1;
    }
    for (const t of s.marks?.targets || []) { // which way a turnstile will give
      if (t.kind !== 'turnstile') continue;
      const [gx, gz] = def.posts[t.i];
      const [x, y, side] = tile(gx, gz);
      const at = tile(t.x, t.z);
      const [r, turn] = [Math.max(side * 0.62, 6.5 * u), t.by > 0 ? 1 : -1];
      const a0 = Math.atan2(at[1] + side / 2 - y, at[0] + side / 2 - x);
      const a1 = a0 + turn * 1.5;
      for (const [w, tone] of [[4.6, '#401410'], [2.4, '#fff0a0']]) {
        g.beginPath(); g.arc(x, y, r, turn > 0 ? a0 : a1, turn > 0 ? a1 : a0); g.lineWidth = w * u; g.strokeStyle = tone; g.stroke();
        const [cx, cy] = [x + Math.cos(a1) * r, y + Math.sin(a1) * r];
        const [ux, uy] = [-Math.sin(a1) * turn, Math.cos(a1) * turn];
        const n = (w > 3 ? 5 : 3.6) * u;
        g.beginPath(); g.moveTo(cx + ux * n * 1.2, cy + uy * n * 1.2); g.lineTo(cx - uy * n, cy + ux * n); g.lineTo(cx + uy * n, cy - ux * n); g.closePath(); g.fillStyle = tone; g.fill();
      }
    }
    const TALL = { leader: 8, trainer: 8, guide: 8, won: 8, statue: 8, chat: 8, bag: 12, quiz: 14 };
    for (const t of s.marks?.targets || []) corners(tile(t.x, t.z), TONES[t.quiet ? 'quiet' : t.kind] || '#ffee58', t.quiet ? 0.5 : pulse, TALL[t.kind] || 0, t.kind === 'can' && !s.board.locks);
    const { choice } = s.marks || {};
    if (s.hover && (s.hover.x !== s.board.x || s.hover.z !== s.board.z)) corners(tile(s.hover.x, s.hover.z), TONES.hover, 1, TALL[s.hover.kind] || 0);
    for (const { dir } of choice?.pushes || []) { // clear of the frame round the bag, however small a tile is
      const [x, y, side] = tile(choice.x, choice.z);
      const far = Math.max(side, ARROW_FAR * u);
      const [cx, cy, a] = [x + side / 2 + DIRS[dir][0] * far, y + side / 2 + DIRS[dir][1] * far, Math.max(side * 0.42, 5.5 * u)];
      g.beginPath(); g.arc(cx, cy, a * 1.5, 0, 7);
      g.globalAlpha = 0.92; g.fillStyle = '#d83828'; g.fill();
      g.lineWidth = 1.6 * u; g.strokeStyle = '#ffffff'; g.stroke();
      arrow([cx - side / 2, cy - side / 2, side], dir, a * 0.72, '#ffffff', 0.8 + 0.2 * (s.tick % 2));
    }
    if (s.ripple) {
      const [x, y, side] = tile(s.ripple.x, s.ripple.z);
      const r = Math.max(side, 12 * u) * (0.35 + s.ripple.t * 0.75);
      g.beginPath(); g.ellipse(x + side / 2, y + side / 2, r, r * 0.8, 0, 0, 7);
      g.globalAlpha = 0.9 * (1 - s.ripple.t); g.lineWidth = 2.4 * u; g.strokeStyle = '#ffffff'; g.stroke();
      g.globalAlpha = 1;
    }
  }

  /** Where the room on the canvas lies among the others: a small chart in the corner. */
  function chart(g, room, no, W, u) {
    const [w, d] = [room.tiles[0].length, room.tiles.length - 1];
    const k = (46 * u) / w;
    const [x, y] = [W - w * k - 8 * u, 8 * u];
    g.globalAlpha = 0.86;
    g.fillStyle = '#182030'; g.fillRect(x - 3 * u, y - 3 * u, w * k + 6 * u, d * k + 6 * u);
    room.sections.forEach(([x0, z0, x1, z1], i) => { if (i !== no) { g.fillStyle = '#6c7c98'; g.fillRect(x + x0 * k + 0.7 * u, y + z0 * k + 0.7 * u, (x1 - x0 + 1) * k - 1.4 * u, (z1 - z0 + 1) * k - 1.4 * u); g.strokeStyle = '#182030'; g.lineWidth = u; g.strokeRect(x + x0 * k + 0.7 * u, y + z0 * k + 0.7 * u, (x1 - x0 + 1) * k - 1.4 * u, (z1 - z0 + 1) * k - 1.4 * u); } });
    const [x0, z0, x1, z1] = room.sections[no];
    g.fillStyle = '#ffd24a'; g.fillRect(x + x0 * k + 0.7 * u, y + z0 * k + 0.7 * u, (x1 - x0 + 1) * k - 1.4 * u, (z1 - z0 + 1) * k - 1.4 * u);
    g.globalAlpha = 1;
    return { x, y, k };
  }

  /** Words and numbers over the floor, in the pixels of the screen: the plates over the doors, the numbers of the holes that were used, the ice that is left. */
  function tags(g, s, { ox, oy, k, floor, room }, u, W) {
    const plate = (text, cx, cy, { size = 11, back = 'rgba(24,32,48,.92)', tone = '#ffffff', edge = '#ffffff' } = {}) => {
      g.font = `700 ${size * u}px "Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif`;
      const [w, h] = [g.measureText(text).width + size * u * 0.9, size * u * 1.55];
      const x = Math.max(2 * u, Math.min(W - w - 2 * u, cx - w / 2));
      const y = Math.max(2 * u, cy - h / 2);
      g.fillStyle = edge; g.fillRect(x - u, y - u, w + 2 * u, h + 2 * u);
      g.fillStyle = back; g.fillRect(x, y, w, h);
      g.fillStyle = tone; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x + w / 2, y + h * 0.53);
    };
    const at = (px, pz) => [ox + px * k, oy + (pz + floor.top) * k];
    for (const way of room.ways || []) plate(way.signKo, ...at(way.x * T + 8, 0), { edge: '#d8b060', back: '#203430' });
    if (def.holes) for (const i of s.board.seen) {
      const [, x, z] = def.holes[i][0][0] === room.id ? def.holes[i][0] : def.holes[i][1];
      plate(String(i + 1), ...at(x * T + 13, z * T + 3), { size: Math.max(9, Math.min(12, (6 * k) / u)), edge: '#4c2c24', back: '#fff4c8', tone: '#6c2c14' });
    }
    const left = iceNow(s);
    if (left > 0) plate(`남은 얼음 ${left}`, 0, 13 * u, { size: 13, edge: '#8cd4f8', back: '#143454' });
  }
  const iceNow = (s) => (def.ice ? iceLeft(def, { ...s.board, x: Math.round(s.x), z: Math.round(s.z) }) : -1);

  let whole = null;
  const CLOSEST = 5; // the page's pixels for one of the game's, no more on a wide screen: a tile of 80
  const STRIP = 58; // the page's pixels beside the floor that the chart of the halls has for itself
  let map = null; // where that chart is, for a tap on it
  let shown = null; // the part of a long room on the canvas: it glides from one band to the next
  let cam = null; // where the view from close by was last: `{ room, c, over, look }`, its middle on the floor and how far that lies beyond the edges
  let slack = [0, 0]; // how far its middle still is from where it belongs: it glides there
  return {
    panning: false,
    rise: K, // so many pixels lie between two heights
    peek: null, // the part of a long room that is looked at from afar, by its number: the player stays where they are
    /**
     * Paints the scene on `canvas` (its own size in device pixels, `zoom` = device pixels for one of the game's, `unit` = for one of the page's). `close` = 0
     * shows the whole floor at once, as large as it fits; else so many device pixels make one of the game's, round `look` `[x, y]` on the floor or the
     * player. `held` = fingers are just moving the view. Remembers where things are for `at`.
     */
    draw(canvas, s, { close = 0, look = null, held = false, zoom = 2, unit = 1, still = false } = {}) {
      const room = roomOf(def, s.board.room);
      const level = s.level ?? (def.water ? def.water.levels[s.board.level] : 0);
      const floor = floorOf(room, level, Boolean(def.winch) && !s.board.winch);
      const g = canvas.getContext('2d');
      const [W, H] = [canvas.width, canvas.height];
      const [fw, fh] = [floor.canvas.width, floor.canvas.height];
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = empty;
      g.fillRect(0, 0, W, H);
      let [ox, oy, k] = [0, 0, zoom];
      this.panning = false;
      this.parted = false;
      map = null;
      const peek = !s.wide && room.sections?.[this.peek] ? this.peek : null; // `wide`: from a lookout the whole room is seen for a while, however small
      let V = W; // the width the floor has
      const box = frameOf(room, floor, 0, false);
      const [bw, bh] = [box[2] - box[0], box[3] - box[1]];
      // Rooms side by side are shown at once while people are large enough on the page, one by one where they would not be.
      const split = Boolean(room.sections) && !(room.parts && Math.min(W / bw, H / bh) >= unit * SMALL);
      if (def.mini || (own && room.parts && split)) V = W - STRIP * unit; // the chart keeps its strip, however close the view is
      const least = Math.min(V / bw, H / bh, zoom * 1.5); // the whole room
      const most = Math.max(zoom, least * 1.6, Math.min(zoom * 2, unit * CLOSEST));
      const fits = !close || s.wide || peek != null;
      if (fits) {
        V = W;
        const parted = !s.wide && Boolean(room.sections) && (peek != null || split);
        const no = peek ?? (parted ? bandOf(room, Math.round(s.z), Math.round(s.x)) : 0);
        this.parted = parted && Boolean(room.parts);
        if (own && this.parted) V = W - STRIP * unit;
        const wanted = frameOf(room, floor, no, parted);
        if (!parted || still || shown?.room !== room.id || s.fade) shown = { room: room.id, box: [...wanted] };
        else {
          shown.box = shown.box.map((v, i) => (Math.abs(wanted[i] - v) < 1 ? wanted[i] : v + (wanted[i] - v) * 0.16));
          this.panning = shown.box.some((v, i) => v !== wanted[i]);
        }
        this.band = no;
        const [x0, y0, x1, y1] = shown.box;
        k = Math.min(V / (x1 - x0), H / (y1 - y0), zoom * 1.5);
        [ox, oy] = [V / 2 - ((x0 + x1) / 2) * k, H / 2 - ((y0 + y1) / 2) * k];
      } else k = Math.max(least, Math.min(most, close));
      /** The middle of the view at `c`, no further than the edges of the floor let it be; what fits altogether stands in the middle. */
      const inside = (c) => [V, H].map((view, i) => { const [a, b, half] = [box[i], box[i + 2], view / k / 2]; return b - a <= half * 2 + 0.01 ? (a + b) / 2 : Math.max(a + half, Math.min(b - half, c[i])); });
      if (!fits) {
        const goal = look || [s.x * T + 8, s.z * T + 6 - s.h * K + floor.top];
        const to = inside(goal);
        if (still || cam?.room !== room.id || s.fade) slack = [0, 0];
        else if (held) slack = goal.map((v, i) => Math.max(-Math.abs(cam.over[i]), Math.min(Math.abs(cam.over[i]), v - to[i])) * 0.84);
        else if (look !== cam.look) slack = cam.c.map((v, i) => v - to[i]);
        else slack = slack.map((v) => (Math.abs(v * k) < 1 ? 0 : v * 0.84));
        this.panning = slack.some(Boolean);
        [ox, oy] = [Math.round(V / 2 - (to[0] + slack[0]) * k), Math.round(H / 2 - (to[1] + slack[1]) * k)];
        shown = { room: room.id, box: [-ox / k, -oy / k, (V - ox) / k, (H - oy) / k] }; // the way back to a part of the floor begins here
      }
      const c = [(V / 2 - ox) / k, (H / 2 - oy) / k];
      const edge = inside(c);
      cam = { room: room.id, c, over: c.map((v, i) => v - edge[i]), look: fits ? undefined : look };
      if (Number.isInteger(k) && !fits) {
        g.imageSmoothingEnabled = false;
        g.setTransform(k, 0, 0, k, ox, oy);
        paint(g, s);
        g.setTransform(1, 0, 0, 1, 0, 0);
      } else {
        // Every pixel is drawn a whole number of times as large first and brought to size then: sharp at any size.
        const n = Math.max(1, Math.ceil(k - 0.02));
        const [a, b] = [Math.max(0, Math.floor(-ox / k)), Math.max(0, Math.floor(-oy / k))];
        const [w, h] = [Math.min(fw, Math.ceil((W - ox) / k)) - a, Math.min(fh, Math.ceil((H - oy) / k)) - b];
        if (!whole || whole.width < w * n || whole.height < h * n) whole = page(Math.max(whole?.width || 0, w * n), Math.max(whole?.height || 0, h * n));
        const q = whole.getContext('2d');
        q.setTransform(1, 0, 0, 1, 0, 0);
        q.fillStyle = empty;
        q.fillRect(0, 0, w * n, h * n);
        q.imageSmoothingEnabled = false;
        q.setTransform(n, 0, 0, n, -a * n, -b * n);
        paint(q, s);
        g.imageSmoothingEnabled = true;
        g.imageSmoothingQuality = 'high';
        g.drawImage(whole, 0, 0, w * n, h * n, ox + a * k, oy + b * k, w * k, h * k);
      }
      // `free` = how far the picture can be moved to the right, left, down and up before its edge shows.
      const free = fits ? [0, 0, 0, 0] : [box[0], box[1]].flatMap((v, i) => { const [o, view, size] = [[ox, oy][i], [V, H][i], [bw, bh][i] * k]; return size <= view + 1 ? [0, 0] : [Math.max(0, -v * k - o), Math.max(0, o + v * k + size - view)]; });
      this.view = { ox, oy, k, floor, room, level, V, H, least, most, free, split };
      if (def.warps) { // the other rooms lie in the shade: only a panel leads there
        const [x0, z0, x1, z1] = room.sections[bandOf(room, Math.round(s.z), Math.round(s.x))].map((v, i) => (v + (i > 1 ? 1 : 0)) * T);
        const [l, t, a, b] = [ox + x0 * k, oy + (z0 + floor.top) * k, ox + x1 * k, oy + (z1 + floor.top + 3) * k];
        g.fillStyle = 'rgba(16,14,34,.46)';
        for (const [x, y, w, h] of [[0, 0, W, t], [0, b, W, H - b], [0, t, l, b - t], [a, t, W - a, b - t]]) if (w > 0 && h > 0) g.fillRect(x, y, w, h);
      }
      const me = () => { // where the player stands on that chart
        const [mx, my] = [map.x + (s.x + 0.5) * map.k, map.y + (s.z + 0.5) * map.k];
        ball(g, mx, my, 3.4 * unit, 3.4 * unit, '#182030'); ball(g, mx, my, 2.4 * unit, 2.4 * unit, '#ff5040');
      };
      if (own) {
        if (!s.fade) { tags(g, s, this.view, unit, V); marks(g, s, this.view, unit, level); }
        if (V < W) { // the chart lies beside the floor, never on it
          g.fillStyle = '#0c1018'; g.fillRect(V, 0, W - V, H);
          const here = this.parted ? this.band : bandOf(room, Math.round(s.z), Math.round(s.x));
          map = { ...chart(g, room, here, W + 2 * unit, unit), room, dpr: unit, V };
          me();
        }
      } else {
        if (fits && this.parted) { // here it lies on the floor, in the corner
          map = { ...chart(g, room, this.band, W, unit), room, dpr: unit, over: true };
          map.V = map.x - 3 * unit;
          me();
        }
        if (!s.fade) marks(g, s, this.view, unit, level);
      }
      if (s.fade) { g.globalAlpha = Math.min(1, s.fade); g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
    },
    /** What lies under a point of the canvas (device pixels): `{ px, py, k }` in the pixels of the floor, and the tile `x`, `z` in front there (none beside the floor). */
    at(x, y) {
      const { ox, oy, k, floor, room } = this.view || {};
      if (!floor) return null;
      if (map && x >= map.V && !(map.over && y > map.y + (room.tiles.length + 2) * map.k)) { // the chart: which part of the floor is meant (the nearest, a finger is wider than it)
        const [a, b] = [(x - map.x) / map.k, (y - map.y) / map.k];
        if (b > room.tiles.length + (16 * map.dpr) / map.k) return null;
        const off = ([x0, z0, x1, z1]) => Math.hypot((x0 + x1 + 1) / 2 - a, (z0 + z1 + 1) / 2 - b);
        return { part: room.sections.map((_, i) => i).sort((i, j) => off(room.sections[i]) - off(room.sections[j]))[0] };
      }
      const [px, py] = [(x - ox) / k, (y - oy) / k];
      const [ix, iy] = [Math.floor(px), Math.floor(py)];
      // Where the floor is not seen a tap still says which way: every tile of the dark lies level.
      if (def.falls) { const z = Math.floor((py - floor.top) / T); return { px, py, k, ...(ix < 0 || ix >= floor.w || z < 0 || z >= room.tiles.length ? {} : { x: ix >> 4, z }) }; }
      const pz = ix < 0 || iy < 0 || ix >= floor.w || iy >= floor.canvas.height ? -1 : floor.depth[iy * floor.w + ix];
      const tx = ix >> 4;
      // The bridges of the gears hang over a pit: whoever taps one means it, not the bottom below.
      const over = theme === 'gears' ? room.tiles.findIndex((_, z) => letter(room, tx, z) === 'v' && Math.floor((py - floor.top + gearH(room, [tx, z]) * K) / T) === z) : -1;
      if (over >= 0 && (pz < 0 || letter(room, tx, pz >> 4) === 'v' || pz >> 4 < over)) return { px, py, k, x: tx, z: over };
      return { px, py, k, ...(pz < 0 ? {} : { x: tx, z: pz >> 4 }) };
    },
    /** The middle of a tile in the pixels of the floor, as `at` counts them. */
    middle(x, z) {
      const { floor, room, level } = this.view;
      return [x * T + 8, z * T + 8 - Math.max(0, heightOf(floor, room, { x, z }, level)) * K + floor.top];
    },
    /** Where the corner of the floor is on the canvas, and how large one of the game's pixels: `[x, y, k]`. */
    corner() { const { ox, oy, k, floor } = this.view; return [ox, oy + floor.top * k, k]; },
  };
}

function shade(hex, k) {
  const v = ink(hex, k);
  return `rgb(${v & 255},${(v >> 8) & 255},${(v >> 16) & 255})`;
}
