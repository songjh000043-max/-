/**
 * The painter of the pictures of places: `paintRoad(recipe, sky)` → the RGBA pixels of one 256×160 picture, in the grid and the colours of
 * the backdrops. The buildings of the towns are in `town_paint.mjs`. What a picture shows was laid beside the same place in the originals.
 * Pure: no DOM, the same recipe always gives the same picture (`noise`), so nothing moves between two visits.
 *
 * A recipe is one line of words, each `name:a,b,c` (`scenery.picture` of a road's stage, `pictures` of the world by name). The first
 * is the ground (`GROUNDS`), the others are put on it from back to front: what stands far away (`FAR`), what lies on the ground (`FLAT`),
 * what stands on it (`THINGS`, sorted by its foot), and what is in the air (`AIR`). `x` is 0…255, `y` the foot of a thing, `HZ`…160; without them a thing has its usual place.
 */
import { HANGING, WADING, townThings } from './town_paint.mjs';

export const W = 256;
export const H = 160;
/** The line where the ground begins. */
const HZ = 78;

const LIGHT = { day: [1, 1, 1], evening: [1.04, 0.8, 0.62], night: [0.42, 0.45, 0.72] };
const SKY = {
  day: ['#7cc4f0', '#9ad6f6', '#bfe8fa', '#dff5fb'],
  evening: ['#e8803e', '#f29a52', '#f8b66c', '#fcd394'],
  night: ['#26316a', '#2e3b7a', '#3b4a8c', '#4c5da0'],
};
/** Ordered dither (4×4): shades thin out in even dots. */
const DITHER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((n) => (n + 0.5) / 16);
const dither = (x, y) => DITHER[(x & 3) + (y & 3) * 4];
export const noise = (a, b = 0) => {
  const v = Math.sin(a * 127.1 + b * 311.7 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
/** Size of a thing whose foot is at `y`: 0.32 at the horizon, 1 at the lower edge. */
const near = (y) => 0.32 + 0.68 * clamp((y - HZ) / (H - HZ), 0, 1);

/* ------------------------------------------------------------------ the sheet */

function sheet(sky, lit) {
  const data = new Uint8ClampedArray(W * H * 4);
  const light = LIGHT[lit] || LIGHT.day;
  const known = new Map();
  const rgb = (hex, own) => {
    const key = own ? `!${hex}` : hex;
    if (!known.has(key)) {
      const n = parseInt(hex.slice(1), 16);
      known.set(key, [n >> 16, (n >> 8) & 255, n & 255].map((v, i) => (own ? v : Math.min(255, Math.round(v * light[i])))));
    }
    return known.get(key);
  };
  const dot = (x, y, hex, lit = false) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const [r, g, b] = rgb(hex, lit);
    const i = (y * W + x) * 4;
    data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255;
  };
  const rect = (x, y, w, h, hex, lit = false) => {
    const [x0, y0, x1, y1] = [Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h)];
    for (let j = Math.max(0, y0); j < Math.min(H, y1); j += 1) for (let i = Math.max(0, x0); i < Math.min(W, x1); i += 1) dot(i, j, hex, lit);
  };
  /** Darkens (k < 1) or lightens what is there. */
  const shade = (x, y, k) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 4;
    for (let c = 0; c < 3; c += 1) data[i + c] *= k;
  };
  /** Lays `hex` over what is there, `k` of it (0…1). */
  const mix = (x, y, hex, k) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 4;
    rgb(hex).forEach((v, c) => { data[i + c] += (v - data[i + c]) * k; });
  };
  /** `edge[x]`: how far down the sea reaches (0 = no shore in this picture). */
  return { data, dot, rect, shade, mix, sky, dark: sky === 'night', edge: new Int16Array(W) };
}
/** The tone of `list` for `v` (0…1), its steps run into each other in dots. */
const step = (list, v, x, y) => list[clamp(Math.floor(v * (list.length - 1) + dither(x, y)), 0, list.length - 1)];

/* ------------------------------------------------------------------ sky and distance */

function paintSky(s, to = HZ) {
  const tones = SKY[s.sky] || SKY.day;
  for (let y = 0; y < to; y += 1) for (let x = 0; x < W; x += 1) s.dot(x, y, step(tones, y / to, x, y), true);
  if (s.dark) for (let i = 0; i < 46; i += 1) s.dot(Math.floor(noise(i, 3) * W), Math.floor(noise(i, 4) * (to - 22)), i % 4 ? '#c8d4f4' : '#ffffff', true);
}
function cloud(s, x, y, w) {
  const h = Math.max(3, Math.round(w / 8));
  for (let i = 0; i < w; i += 1) {
    const top = Math.round(Math.sin((i / w) * Math.PI) * h + Math.sin((i / w) * 9 + x) * h * 0.35);
    s.rect(x + i, y - top, 1, top + h * 0.5, '#ffffff');
    s.rect(x + i, y + h * 0.5 - 1, 1, 2, '#d8eef8');
  }
}

/** A chain of peaks: lit from the left, `cap` px of snow on the tops. */
function ridge(s, peaks, [lit, mid, dark], { cap = 0, foot = HZ, seed = 1 } = {}) {
  for (let x = 0; x < W; x += 1) {
    let best = 0;
    let side = 0;
    for (const [px, h, slope] of peaks) {
      const v = h - Math.abs(x - px) * slope + (noise(x >> 1, seed) - 0.5) * 3 + Math.sin((x + px) / 7) * 1.5;
      if (v > best) { best = v; side = x - px; }
    }
    const top = Math.round(foot - best);
    for (let y = top; y < foot; y += 1) {
      const deep = y - top;
      const fold = Math.sin((x * 0.8 + y * (side > 0 ? -0.7 : 0.7)) / 4) + noise(x >> 1, y >> 1) * 0.8;
      const white = cap && foot - y > cap + fold * 4;
      const tone = side > fold * 5 ? (white ? '#b9cbe6' : dark) : fold > 0.9 ? (white ? '#dbe8f6' : mid) : white ? '#ffffff' : lit;
      s.dot(x, y, deep === 0 && !white ? mid : tone);
    }
  }
}
/** The edge of a wood far away: one row of crowns. */
function treeline(s, y, pal, seed = 0, size = 6) {
  for (let i = -1; i < W / size + 1; i += 1) blob(s, i * size + noise(i, seed) * 4, y - size * 0.5 - noise(i, seed + 1) * size * 0.8, size * (0.8 + noise(i, seed + 2) * 0.5), pal, seed + i);
  s.rect(0, y - 1, W, 2, pal[3]);
}
const HAZE = { green: ['#8cc88e', '#74b57e', '#5fa172'], blue: ['#9cc0d8', '#86acc9', '#7298b8'], brown: ['#c7a585', '#b28f72', '#957660'], red: ['#b9826e', '#9d6a5c', '#7d5049'], white: ['#eef5fb', '#d3e2f0', '#b4c9de'], gray: ['#b3b7c0', '#999eaa', '#7f8492'], olive: ['#c8bc90', '#aea278', '#8e8460'] };
const spots = (seed, n, lo, hi, slope) => Array.from({ length: n }, (_, i) => [((i + 0.2 + noise(i, seed) * 0.7) / n) * W, lo + noise(i, seed + 5) * (hi - lo), slope * (0.8 + noise(i, seed + 9) * 0.5)]);

const FAR = {
  hills: (s, n, tone = 'green') => ridge(s, spots(n, 4, 12, 24, 0.3), HAZE[tone] || HAZE.green, { seed: n }),
  mountains: (s, n, tone = 'blue') => { ridge(s, spots(n, 4, 30, 50, 0.85), HAZE[tone] || HAZE.blue, { seed: n }); ridge(s, spots(n + 3, 5, 8, 18, 0.35), HAZE.green, { seed: n + 3 }); },
  snowpeaks: (s, n) => ridge(s, spots(n, 4, 34, 58, 0.95), HAZE.blue, { cap: 22, seed: n }),
  // The great mountain in the middle of the first region, seen from its foot.
  crown: (s, n, x = 128) => { ridge(s, [[+x, 66, 0.95], [+x - 34, 44, 0.9], [+x + 38, 48, 0.95], [+x - 80, 24, 0.6], [+x + 88, 26, 0.6]], HAZE.blue, { cap: 26, seed: n }); },
  volcano: (s, n, x = 150, tone = 'red') => {
    ridge(s, [[+x - 7, 52, 0.8], [+x + 7, 52, 0.8], [+x - 90, 20, 0.5], [+x + 80, 22, 0.5]], HAZE[tone] || HAZE.red, { seed: n });
    s.rect(+x - 7, HZ - 50, 15, 3, '#f08038', true);
    for (let i = 0; i < 26; i += 1) blob(s, +x + i * 2.2 + noise(i, n) * 5, HZ - 54 - i * 0.7, 2 + i * 0.22, ['#d9d2d4', '#c2babf', '#a69fa8', '#a69fa8'], i);
  },
  forest: (s, n, tone = 'green') => { treeline(s, HZ + 1, TREES[tone] || TREES.green, n, 7); },
  sea: (s) => { s.rect(0, HZ - 10, W, 11, '#4d9fdc'); s.rect(0, HZ - 10, W, 1, '#a9daf4'); for (let i = 0; i < 40; i += 1) s.rect(noise(i, 1) * W, HZ - 8 + noise(i, 2) * 8, 4 + noise(i, 3) * 6, 1, '#84c4ee'); },
  city: (s, n) => {
    for (let i = 0; i < 17; i += 1) {
      const [x, w, h] = [i * 16 - 4 + noise(i, n) * 6, 10 + noise(i, n + 1) * 8, 12 + noise(i, n + 2) * 26];
      s.rect(x, HZ - h, w, h, i % 2 ? '#a9b6cc' : '#bcc8da');
      s.rect(x + w - 3, HZ - h, 3, h, '#8e9cb6');
      s.rect(x, HZ - h, w, 1, '#dde6f0');
      for (let y = HZ - h + 3; y < HZ - 2; y += 4) for (let k = 2; k < w - 4; k += 3) s.rect(x + k, y, 2, 2, s.dark ? '#ffe08a' : '#e4eef8', s.dark && noise(i * 9 + k, y) > 0.4);
    }
  },
  cliffs: (s, n, tone = 'brown') => { const c = ROCK[tone] || ROCK.brown; wall(s, 0, HZ - 40, W, HZ + 2, c, n); },
  sun: (s, n, x = 200) => { if (s.dark) blob(s, +x, 18, 8, ['#fdf6d8', '#f4e8b8', '#e8d89c', '#f4e8b8'], 1, true); else blob(s, +x, 18, 8, ['#fffbe0', '#fff2b0', '#ffe88c', '#fff2b0'], 1, true); },
};

/* ------------------------------------------------------------------ grounds */

const ROCK = {
  brown: ['#c79c74', '#a67c5b', '#7d5b45', '#5b4134'], gray: ['#b0b2ba', '#8f929d', '#6b6e7b', '#4b4d5a'], red: ['#c98468', '#a5624c', '#7a4539', '#54302b'],
  blue: ['#8fa6c4', '#6c84a8', '#4e6388', '#364667'], ice: ['#e6f6fd', '#b8dff2', '#86bbe0', '#5a8fc0'], sand: ['#e8cf98', '#cfae74', '#a88553', '#7c5f3d'],
  dark: ['#7a6f86', '#5c5269', '#41394d', '#2a2433'], moss: ['#a3ad7c', '#7f8b5f', '#5e6948', '#424b36'], lava: ['#a5705c', '#7c4a40', '#56302e', '#3a1f22'],
  // The first region's cliffs, the second's, and the floors and walls of the caves in each.
  mauve: ['#c09a8c', '#94706a', '#6c4e4e', '#483436'], tan: ['#e0b074', '#bc8650', '#8c5e38', '#5e3f2a'], umber: ['#9c8050', '#74603c', '#50402c', '#30261c'], pale: ['#cfe2e4', '#a4c0c4', '#74929a', '#4a6670'],
  olive: ['#bcac70', '#9e8e58', '#7c6e44', '#584e32'], slate: ['#7c9088', '#5c706c', '#425452', '#2c3a3c'], teal: ['#5cac94', '#388070', '#245a54', '#163c3c'], soot: ['#968880', '#665a56', '#443a38', '#28211f'], ember: ['#8c5450', '#4c3c40', '#30282e', '#1c161c'],
  violet: ['#a894c4', '#8370a4', '#5f4f80', '#40355c'],
};
/** A face of rock in courses, as beside the Cycling Road. */
function wall(s, x0, y0, x1, y1, [lit, base, dark], seed = 1) {
  for (let x = x0; x < x1; x += 1) s.rect(x, y0 - Math.round(noise(x >> 2, seed) * 5 + 3 * Math.sin((x + seed * 13) / 19)), 1, y1 - y0 + 8, base);
  const n = ((x1 - x0) * (y1 - y0)) / 170;
  for (let i = 0; i < n; i += 1) {
    const [x, y, w] = [x0 + Math.floor(noise(i, seed + 20) * (x1 - x0 - 8)), y0 + 3 + Math.floor(noise(i, seed + 40) * (y1 - y0 - 7)), 6 + Math.floor(noise(i, seed + 60) * 5) * 3];
    const cut = Math.min(w, x1 - x);
    s.rect(x, y, cut, 1, lit);
    s.rect(x + 1, y + 3, cut, 1, dark);
    s.rect(x + cut, y + 1, 1, 3, dark);
  }
  s.rect(x0, y1 - 1, x1 - x0, 2, dark);
}
function ground(s, tones, seed, { fleck = tones[0], fleck2 = tones[tones.length - 1] } = {}) {
  for (let y = HZ; y < H; y += 1) for (let x = 0; x < W; x += 1) s.dot(x, y, step(tones, clamp((y - HZ) / (H - HZ) + (noise(x >> 3, (y >> 1) + seed) - 0.5) * 0.35, 0, 1), x, y));
  for (let i = 0; i < 190; i += 1) {
    const y = HZ + 3 + Math.floor(noise(i, seed + 1) ** 0.8 * (H - HZ - 4));
    s.rect(noise(i, seed + 2) * W, y, 1 + 3 * near(y), 1, i % 2 ? fleck : fleck2);
  }
}
function water(s, tones, y0 = HZ, seed = 1) {
  for (let y = y0; y < H; y += 1) for (let x = 0; x < W; x += 1) s.dot(x, y, step(tones, (y - y0) / (H - y0), x, y));
  s.rect(0, y0, W, 1, '#c4e8f8');
  for (let i = 0; i < 150; i += 1) {
    const y = y0 + 2 + Math.floor(noise(i, seed) ** 1.3 * (H - y0 - 3));
    const k = near(HZ + ((y - y0) / (H - y0)) * (H - HZ));
    const w = 3 + 11 * k * noise(i, seed + 1);
    const x = noise(i, seed + 2) * W;
    s.rect(x, y, w, 1, i % 3 ? '#8fd0f2' : '#d6f1fb');
    if (k > 0.55) s.rect(x + 2, y + 1, w, 1, '#2f7fc4');
  }
}
/** A hollow in the rock: dark at its end, the walls in courses, the floor lighter. */
function cave(s, tone, seed, under = tone) {
  const c = ROCK[tone] || ROCK.brown;
  const f = ROCK[under] || c;
  const deep = [c[1], c[2], c[3], '#1b1722'];
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    const d = Math.hypot((x - 128) / 150, (y - 84) / 104) + (noise(x >> 3, (y >> 2) + seed) - 0.5) * 0.12;
    s.dot(x, y, step(deep, clamp(1.12 - d * 1.35, 0, 1), x, y));
  }
  for (let i = 0; i < 150; i += 1) {
    const [x, y] = [noise(i, seed + 1) * W, noise(i, seed + 2) * 104];
    const d = Math.hypot((x - 128) / 150, (y - 84) / 104);
    if (d < 0.42) continue;
    const w = 5 + Math.floor(noise(i, seed + 3) * 5) * 3;
    s.rect(x, y, w, 1, d > 0.75 ? c[0] : c[1]);
    s.rect(x + 1, y + 3, w, 1, c[3]);
    s.rect(x + w, y + 1, 1, 3, c[3]);
  }
  // The floor, from the dark towards the light.
  for (let y = 98; y < H; y += 1) {
    const t = (y - 98) / (H - 98);
    for (let x = 0; x < W; x += 1) {
      if (Math.abs(x - 128) > 46 + t * 130 + noise(y >> 1, seed) * 8) continue;
      s.dot(x, y, step([f[3], f[2], f[1], f[0]], clamp(t * 0.95 - Math.abs(x - 128) / 420, 0, 1), x, y));
    }
  }
  for (let i = 0; i < 60; i += 1) { const y = 104 + noise(i, seed + 7) * 54; s.rect(128 + (noise(i, seed + 8) - 0.5) * (70 + (y - 98) * 3), y, 2 + 4 * near(y), 1, i % 2 ? f[2] : f[0]); }
  for (let i = 0; i < 17; i += 1) spike(s, i * 16 + noise(i, seed + 4) * 10, 0, 8 + noise(i, seed + 5) * 24 * (0.5 + Math.abs(i - 8) / 10), c, 1);
}
/** A room: back wall, side pillars and a floor of boards or slabs running away from the viewer. */
const ROOMS = {
  wood: { wall: ['#b98a58', '#a27648'], floor: ['#c99a62', '#b18250'], line: '#7c5732', post: ['#d9ad74', '#8b5f38'] },
  stone: { wall: ['#8a8598', '#777286'], floor: ['#9a95a6', '#85809a'], line: '#5a5568', post: ['#b4afc0', '#625d72'] },
  tech: { wall: ['#c6ced8', '#b0bac8'], floor: ['#d8dee6', '#c2cad6'], line: '#8792a4', post: ['#eef2f6', '#8b97aa'] },
  steel: { wall: ['#7e8794', '#6c7583'], floor: ['#98a1ad', '#838c9a'], line: '#525b69', post: ['#b2bac6', '#586170'] },
  manor: { wall: ['#d8c49a', '#c8b185'], floor: ['#b5514a', '#a0443f'], line: '#7c332f', post: ['#f2e6c6', '#a48a5e'] },
  ship: { wall: ['#e8ecf2', '#d6dde8'], floor: ['#c79a68', '#b48655'], line: '#86603a', post: ['#ffffff', '#5a86c0'] },
  white: { wall: ['#eceae2', '#dcd8cc'], floor: ['#d4d8dc', '#c0c6cc'], line: '#9aa2aa', post: ['#ffffff', '#a8a294'] },
  lab: { wall: ['#f0ece0', '#e4dece'], floor: ['#e8dcb8', '#dccfa6'], line: '#b8a87c', post: ['#ffffff', '#b0b8c6'] },
  crypt: { wall: ['#3c4c9c', '#344288'], floor: ['#3c90a8', '#308098'], line: '#205c78', post: ['#5c78c8', '#28347c'] },
  mourning: { wall: ['#7c5cc0', '#6c4cac'], floor: ['#7cac80', '#6c9c70'], line: '#4c7854', post: ['#f4f0fc', '#a890d8'] },
  galactic: { wall: ['#c8ccd4', '#b8bcc6'], floor: ['#d49c64', '#c88c54'], line: '#985c5c', post: ['#e8ecf2', '#787c8c'] },
  hq: { wall: ['#b0b0bc', '#a0a0ae'], floor: ['#74747c', '#686870'], line: '#48485a', post: ['#d8d8e0', '#60607a'] },
  base: { wall: ['#a4a8b4', '#9498a6'], floor: ['#c4c09c', '#b4b08c'], line: '#7c7858', post: ['#d4d8e0', '#5c6070'] },
  studio: { wall: ['#e8e0cc', '#dcd2ba'], floor: ['#c4c0dc', '#b4b0d0'], line: '#8c88b0', post: ['#f8f4ea', '#a8a0c0'] },
  office: { wall: ['#f0e8f0', '#e4d8e6'], floor: ['#8cd0d8', '#78c0ca'], line: '#4c98a8', post: ['#ffffff', '#c090b8'] },
  shed: { wall: ['#70707c', '#64646f'], floor: ['#54545c', '#4a4a52'], line: '#30303a', post: ['#94949f', '#44444e'] },
  frost: { wall: ['#5c78b0', '#4c689e'], floor: ['#b8f0fc', '#8cd8f0'], line: '#e8fcff', post: ['#7c98cc', '#2c4478'] },
  throne: { wall: ['#5c6c9c', '#50608e'], floor: ['#8c98c0', '#7c88b2'], line: '#3c4870', post: ['#c8d0ec', '#444f7c'] },
  origin: { wall: ['#c8948c', '#bc867e'], floor: ['#f8fcf4', '#e4ece0'], line: '#c4d4c8', post: ['#ece0b8', '#a89868'] },
  chateau: { wall: ['#8c7058', '#7c624c'], floor: ['#5c3c28', '#503322'], line: '#301e14', post: ['#a88c6c', '#3c281c'] },
  tatami: { wall: ['#8c4c3c', '#7c4034'], floor: ['#b87c50', '#a86c42'], line: '#5c3424', post: ['#6c3828', '#3c2018'] },
  gate: { wall: ['#ecdcc0', '#dccaaa'], floor: ['#c89c70', '#b0825a'], line: '#8c6444', post: ['#f8f0dc', '#a08864'] },
  burnt: { wall: ['#6a5850', '#574740'], floor: ['#7c675a', '#68554b'], line: '#3c302c', post: ['#8a7668', '#40332e'] },
};
function room(s, kind) {
  const r = ROOMS[kind] || ROOMS.stone;
  for (let y = 0; y < 96; y += 1) for (let x = 0; x < W; x += 1) s.dot(x, y, r.wall[(Math.floor(x / 32) + Math.floor(y / 16)) % 2]);
  for (let y = 15; y < 96; y += 16) s.rect(0, y, W, 1, r.line);
  for (let y = 0; y < 96; y += 16) for (let x = (y / 16) % 2 ? 0 : 16; x < W; x += 32) s.rect(x, y, 1, 15, r.line);
  for (let y = 0; y < 26; y += 1) for (let x = 0; x < W; x += 1) if (dither(x, y) > y / 26) s.shade(x, y, 0.72);
  s.rect(0, 92, W, 4, r.post[1]);
  s.rect(0, 92, W, 1, r.post[0]);
  let lane = 0;
  for (let y = 96, h = 4; y < H; y += h, h += 2, lane += 1) {
    for (let j = y; j < Math.min(H, y + h); j += 1) for (let x = 0; x < W; x += 1) s.dot(x, j, r.floor[(lane + Math.floor(((x - 128) / (j - 60)) * 3 + 40)) % 2]);
    s.rect(0, y, W, 1, r.line);
  }
  for (const x of [14, 70, 172, 228]) {
    const w = x < 40 || x > 200 ? 16 : 12;
    s.rect(x, 0, w, w > 12 ? 112 : 100, r.post[0]);
    s.rect(x + w * 0.6, 0, w * 0.4, w > 12 ? 112 : 100, r.post[1]);
    s.rect(x - 2, w > 12 ? 108 : 96, w + 4, 5, r.post[1]);
    s.rect(x - 2, w > 12 ? 108 : 96, w + 4, 1, r.post[0]);
  }
}
const GRASS = ['#9ade72', '#84d05e', '#6cc24a', '#5cb344'];
const GROUNDS = {
  meadow: (s, n) => { ground(s, GRASS, n, { fleck: '#a9e883', fleck2: '#4fa23e' }); },
  autumn: (s, n) => { ground(s, ['#c9cf74', '#b8c25e', '#a5b44e', '#93a545'], n, { fleck: '#e8a04c', fleck2: '#d4763a' }); },
  marsh: (s, n) => { ground(s, ['#9cba74', '#86a662', '#718f54', '#5f7c49'], n, { fleck: '#b4cc88', fleck2: '#4e6640' }); },
  mountain: (s, n) => { ground(s, ['#d3b48c', '#c5a27a', '#b5906a', '#a37f5c'], n, { fleck: '#e4cba6', fleck2: '#8a6a4d' }); },
  ash: (s, n) => { ground(s, ['#a8948c', '#968179', '#836e68', '#705d59'], n, { fleck: '#bfaca2', fleck2: '#584744' }); },
  sand: (s, n) => { ground(s, ['#f4e2ae', '#ecd59a', '#e2c886', '#d6b974'], n, { fleck: '#fff2cc', fleck2: '#c4a462' }); },
  snow: (s, n) => { ground(s, ['#e4eef8', '#eef5fb', '#f8fbfe', '#ffffff'], n, { fleck: '#ffffff', fleck2: '#c6d8ea' }); },
  sea: (s, n) => { water(s, ['#6cb8e8', '#56a6e0', '#4596d8', '#3a88cc'], HZ, n); },
  woods: (s, n, tone = 'green') => {
    const t = TREES[tone] || TREES.green;
    s.rect(0, 0, W, H, t[3]);
    for (let i = 0; i < 26; i += 1) { const x = i * 10 + noise(i, n) * 5; s.rect(x, 26, 3 + noise(i, n + 1) * 4, 66, i % 2 ? '#3f4a3a' : '#4a5642'); }
    for (let y = 40; y < 92; y += 1) for (let x = 0; x < W; x += 1) if (dither(x, y) < (y - 40) / 90) s.dot(x, y, t[2]);
    ground(s, tone === 'autumn' ? ['#8d9a4c', '#a0ab55', '#aeb75e', '#b9c068'] : tone === 'gloom' ? ['#28402e', '#2f4a34', '#38563a', '#406040'] : ['#4c8f42', '#59a049', '#66ae50', '#72ba58'], n, { fleck: t[0], fleck2: '#3f7c3a' });
    treeline(s, HZ + 4, t, n, 12);
  },
  cave: (s, n, tone, floor) => cave(s, tone, n, floor),
  // Streets and squares: slabs in courses that run to the horizon.
  paved: (s, n, tone = 'slab') => {
    const c = PAVING[tone] || PAVING.slab;
    for (let y = HZ; y < H; y += 1) {
      const row = Math.floor(34 * Math.log((y - HZ + 10) / 10));
      const [flat, half] = [(y - HZ + 26) / 26, Math.floor(row / 5) % 2 ? 0.5 : 0];
      for (let x = 0; x < W; x += 1) {
        const u = (x - 128) / (flat * 7) + 60 + half;
        const at = u - Math.floor(u);
        const joint = row % 5 === 0 || at * flat * 7 < 1;
        s.dot(x, y, joint && c[3] ? c[3] : c[noise(Math.floor(u), Math.floor(row / 5) + n) > 0.62 ? 1 : noise(Math.floor(u), Math.floor(row / 5) + n + 9) > 0.8 ? 2 : 0]);
      }
    }
  },
  // The world on the other side: no sky, no ground, only deep blue.
  void: (s, n) => {
    for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) s.dot(x, y, step(['#10145c', '#1420a0', '#1828c8', '#10188c'], clamp(y / H + (noise(x >> 4, (y >> 3) + n) - 0.5) * 0.5, 0, 1), x, y), true);
    for (let i = 0; i < 26; i += 1) { const [x, y, w] = [noise(i, n) * W, noise(i, n + 1) * H, 12 + noise(i, n + 2) * 34]; for (let k = 0; k < w; k += 1) s.dot(Math.round(x + k), Math.round(y - k * 0.7 + Math.sin(k / 5) * 3), i % 2 ? '#2c50e8' : '#0c1050', true); }
  },
  room: (s, n, kind) => room(s, kind),
};
const PAVING = {
  slab: ['#b4b8bc', '#a4a8b0', '#c4c8cc', '#8c9098'], pale: ['#d4dcd8', '#c4ccc8', '#e4ece8', '#a4b0ac'], brick: ['#dcb884', '#d0a870', '#e8c898', '#b08850'], cobble: ['#bcc0c8', '#a8acb8', '#d0d4d8', '#8890a0'], coal: ['#847470', '#786864', '#908078', ''],
  asphalt: ['#6c7480', '#666e7a', '#727a86', ''], rose: ['#bc948c', '#b0867e', '#c8a298', '#8c6860'], tile: ['#d8e4f4', '#b8c8e4', '#e8f0fc', '#98a8cc'], court: ['#e0d4a8', '#d4c698', '#ece0ba', '#b4a474'], boards: ['#d0d4dc', '#c4c8d0', '#dce0e8', '#a0a8b4'],
  ruin: ['#dcd0a4', '#ccbf90', '#e8deb8', '#a4966a'], yellow: ['#e8c868', '#dcb854', '#f4d880', '#b08c38'], earth: ['#b8a07c', '#ac9470', '#c4ac88', '#8c7854'], moss: ['#a8ac98', '#9ca08c', '#b4b8a4', '#7c8070'],
};
const BARE = new Set(['mountain', 'ash', 'sand', 'paved']);
const AFLOAT = new Set(['reef', 'buoy', 'ship', 'isle', 'pier', 'whirl', 'waterfall', 'bridge', 'boulder', 'glyphs', 'lantern', 'window', 'picture', 'fence', ...WADING]);
const HANGS = new Set(HANGING);
const BROAD = new Set(['house', 'gate', 'home', 'center', 'mart', 'gym', 'tall', 'hall', 'castle', 'dome', 'temple']);
const INSIDE = new Set(['cave', 'room', 'woods', 'void']);

/* ------------------------------------------------------------------ plants */

const TREES = {
  green: ['#8fdc62', '#57b84a', '#36914a', '#1f5f3c'], deep: ['#5fb35a', '#3d9150', '#2a6f48', '#174a38'], autumn: ['#f8c860', '#ea9440', '#cc6434', '#8a3c2c'], red: ['#f49a6c', '#dc5c48', '#b43c40', '#742a34'],
  yellow: ['#f8e884', '#e4c84c', '#c0a038', '#7c6628'], snow: ['#ffffff', '#dfeaf5', '#a9c3d8', '#4f7288'], pink: ['#fce0ec', '#f4b4d0', '#dc84ac', '#9c5078'], gloom: ['#4c6c84', '#34506c', '#243850', '#161f34'],
};
/** One lump of leaves (or smoke, or a stone): lit from above left, its edge in the last tone. */
function blob(s, cx, cy, r, pal, seed = 0, lit = false) {
  for (let y = Math.floor(cy - r); y <= cy + r; y += 1) for (let x = Math.floor(cx - r); x <= cx + r; x += 1) {
    const [dx, dy] = [(x - cx) / r, (y - cy) / r];
    const d = dx * dx + dy * dy;
    if (d > 1) continue;
    const v = 0.42 + dx * 0.28 + dy * 0.5 + (noise(x >> 1, (y >> 1) + seed) - 0.5) * 0.5;
    s.dot(x, y, d > 1 - 1.5 / r && dx + dy > -0.6 ? pal[3] : pal[clamp(Math.floor(v * 3), 0, 2)], lit);
  }
}
const shadow = (s, x, y, w) => { for (let i = Math.round(-w); i <= w; i += 1) for (let j = -1; j <= 1; j += 1) if (Math.abs(i) < w - Math.abs(j) * 2) s.shade(Math.round(x + i), Math.round(y + j), 0.72); };

function roundTree(s, x, y, k, pal) {
  const r = 15 * k;
  shadow(s, x + 2, y, r * 0.9);
  s.rect(x - r * 0.16, y - r * 0.9, Math.max(2, r * 0.34), r * 0.95, '#8a5a3c');
  s.rect(x + r * 0.06, y - r * 0.9, Math.max(1, r * 0.12), r * 0.95, '#5f3c2c');
  blob(s, x - r * 0.55, y - r * 1.05, r * 0.62, pal, x);
  blob(s, x + r * 0.55, y - r * 1.05, r * 0.62, pal, x + 1);
  blob(s, x, y - r * 1.55, r * 0.85, pal, x + 2);
}
function pine(s, x, y, k, pal) {
  const [h, r] = [38 * k, 11 * k];
  shadow(s, x + 2, y, r);
  s.rect(x - k * 1.5, y - 5 * k, Math.max(2, 3 * k), 5 * k, '#6e4734');
  const tiers = 4;
  for (let j = 0; j < h; j += 1) {
    const at = (j / h) * tiers;
    const half = (r * (0.24 + 0.19 * Math.floor(at)) * (0.35 + 0.85 * (at % 1))) + 0.6;
    for (let i = -Math.round(half); i <= half; i += 1) {
      const v = 0.36 + (i / half) * 0.4 + (at % 1) * 0.22 + (noise((x + i) | 0, (j >> 1) + x) - 0.5) * 0.4;
      s.dot(Math.round(x + i), Math.round(y - 4 * k - h + j), Math.abs(i) > half - 1 && i > 0 ? pal[3] : pal[clamp(Math.floor(v * 3), 0, 2)]);
    }
  }
}
function palm(s, x, y, k) {
  const h = 34 * k;
  shadow(s, x, y, 9 * k);
  for (let j = 0; j < h; j += 1) s.rect(x + Math.sin((j / h) * 1.5) * 7 * k, y - j, Math.max(2, 3 * k), 1, j % 4 ? '#b98a58' : '#8a6040');
  const [cx, cy] = [x + 7 * k, y - h];
  for (const [ax, ay] of [[-15, 4], [-11, -5], [-3, -9], [8, -7], [15, 0], [12, 8], [-9, 9]]) for (let t = 0; t <= 1; t += 0.05) {
    const [px, py] = [cx + ax * k * t, cy + (ay * t + t * t * 7 - t * 3) * k];
    s.rect(px, py, 2, Math.max(1, 3 * k * (1 - t * 0.6)), t > 0.5 ? '#3d9a48' : '#5cb850');
  }
  s.rect(cx - 1, cy, 3 * k, 3 * k, '#7c4c30');
}
function bush(s, x, y, k, pal) { shadow(s, x + 1, y, 8 * k); blob(s, x - 4 * k, y - 4 * k, 5 * k, pal, x); blob(s, x + 4 * k, y - 4 * k, 5 * k, pal, x + 1); blob(s, x, y - 6 * k, 6 * k, pal, x + 2); }
function rock(s, x, y, k, tone = 'gray') { const c = ROCK[tone] || ROCK.gray; shadow(s, x + 2, y, 9 * k); blob(s, x + 3 * k, y - 4 * k, 6 * k, c, x); blob(s, x - 2 * k, y - 6 * k, 8 * k, c, x + 1); }
function tuft(s, x, y, k, tones = ['#2f8a3b', '#3fa848', '#57c254', '#a5ec7c']) {
  for (const [dx, h, c] of [[0, 7, 0], [2, 11, 1], [4, 9, 2], [6, 12, 1], [8, 8, 0]]) {
    s.rect(x + dx * k, y - h * k, Math.max(1, 2 * k), h * k, tones[c]);
    s.rect(x + dx * k, y - h * k, 1, Math.max(1, 2 * k), tones[3]);
  }
}
const TUFTS = { snow: ['#8fb0c8', '#b4cede', '#d6e6f0', '#ffffff'], dry: ['#a8863c', '#c4a04c', '#dcbc64', '#f8e49c'], ash: ['#6a7048', '#7e8654', '#969e64', '#c2c88c'], reed: ['#5c7a3c', '#74944a', '#90ac5c', '#c9d68c'] };
function spike(s, x, y, h, c, dir = -1) {
  for (let j = 0; j < h; j += 1) {
    const half = ((h - j) / h) * (2 + h / 6);
    for (let i = -Math.round(half); i <= half; i += 1) s.dot(Math.round(x + i), Math.round(y + dir * j), i < -half * 0.3 ? c[0] : i < half * 0.4 ? c[1] : c[2]);
  }
}

/* ------------------------------------------------------------------ what lies on the ground */

/** The first line `half` px around `x` that is dry land. */
const dry = (s, x, half) => { let y = 0; for (let i = Math.round(x - half); i <= x + half; i += 1) y = Math.max(y, s.edge[clamp(i, 0, W - 1)]); return y; };

/** Where the middle of a road is at `y`: it runs from the horizon to the viewer. */
const BENDS = { straight: () => 0, left: (t) => -58 * (1 - t) ** 1.7, right: (t) => 58 * (1 - t) ** 1.7, s: (t) => Math.sin(t * 5.4) * 34 * (1 - t * 0.55), far: (t) => Math.sin(t * 7.5 + 1) * 46 * (1 - t) };
function strip(s, bend, { x = 128, wide = 34, tones, rim, seed, from = HZ, dots }) {
  const way = BENDS[bend] || BENDS.s;
  for (let y = from; y < H; y += 1) {
    const t = (y - HZ) / (H - HZ);
    const mid = +x + way(t);
    const half = 2.5 + wide * t ** 1.15 + (noise(y >> 1, seed) - 0.5) * 3 * t;
    for (let i = Math.round(mid - half); i <= mid + half; i += 1) {
      const edge = half - Math.abs(i - mid);
      if (y <= s.edge[clamp(i, 0, W - 1)]) continue;
      s.dot(i, y, edge < 1 + t ? rim : step(tones, clamp(0.5 + (noise(i >> 2, (y >> 1) + seed) - 0.5) * 0.9, 0, 1), i, y));
    }
  }
  for (let i = 0; i < 34; i += 1) {
    const y = from + 4 + noise(i, seed + 3) * (H - from - 6);
    const t = (y - HZ) / (H - HZ);
    if (y > Math.max(...s.edge) || !s.edge[128]) s.rect(+x + way(t) + (noise(i, seed + 4) - 0.5) * 1.5 * wide * t, y, 2 + 5 * t * noise(i, seed + 5), 1, dots[i % 2]);
  }
}
const PATHS = {
  dirt: { tones: ['#e4cb98', '#d9bd87', '#cdaf78'], rim: '#a88a58', dots: ['#c2a26f', '#efdcb0'] }, sand: { tones: ['#fbeec6', '#f4e2ae', '#ead49a'], rim: '#cbae70', dots: ['#d9c088', '#fff8dc'] },
  snow: { tones: ['#d2e0ee', '#c4d6e8', '#d8e6f2'], rim: '#a8c0d8', dots: ['#b0c6dc', '#ffffff'] }, stone: { tones: ['#c9c6cc', '#b8b4bc', '#aca8b2'], rim: '#807c88', dots: ['#94909c', '#dedce2'] },
  asphalt: { tones: ['#6c7480', '#646c78', '#747c88'], rim: '#d0d4dc', dots: ['#5c6470', '#7c8490'] }, red: { tones: ['#c8685c', '#bc5c50', '#d07468'], rim: '#8c3c38', dots: ['#a84c44', '#e09084'] },
  green: { tones: ['#b0f0a0', '#a4e894', '#bcf4ac'], rim: '#7cc870', dots: ['#94dc84', '#d0fcc4'] }, tile: { tones: ['#d8dce4', '#ccd0da', '#e4e8ee'], rim: '#98a0b0', dots: ['#b0b8c6', '#f4f6fa'] }, brown: { tones: ['#9c7860', '#8c6a54', '#a8846c'], rim: '#e8d078', dots: ['#7c5c48', '#b8947c'] },
  rock: { tones: ['#d9bc94', '#cbab82', '#bf9d74'], rim: '#87684c', dots: ['#a98762', '#e8d2b0'] }, ash: { tones: ['#8c7a74', '#7c6a66', '#6e5e5a'], rim: '#4e403e', dots: ['#5e4e4c', '#a2908a'] },
};
const STREAM = { tones: ['#7cc8f0', '#5cb0e6', '#4a9cd8'], rim: '#3478b4', dots: ['#b8e6fa', '#8fd4f4'] };
function pool(s, x, y, w, tones = STREAM, rim = '#3c7ab0') {
  const h = w * 0.34;
  for (let j = Math.round(-h); j <= h; j += 1) for (let i = Math.round(-w); i <= w; i += 1) {
    const d = (i / w) ** 2 + (j / h) ** 2 + (noise((x + i) >> 2, (y + j) >> 1) - 0.5) * 0.12;
    if (d < 1) s.dot(Math.round(x + i), Math.round(y + j), d > 0.86 ? rim : step(tones.tones, clamp(0.5 + j / h / 2, 0, 1), x + i, y + j));
  }
  for (let i = 0; i < w / 3; i += 1) s.rect(x + (noise(i, x) - 0.5) * w * 1.3, y + (noise(i, y) - 0.5) * h * 1.2, 3 + noise(i, w) * w * 0.16, 1, tones.dots[i % 2]);
}
const FLAT = {
  path: (s, n, bend = 's', kind = 'dirt', x = 128) => strip(s, bend, { x, seed: n + 11, ...(PATHS[kind] || PATHS.dirt) }),
  // A bridge one rides over: the deck runs away from the viewer between its rails.
  deck: (s, n, kind = 'stone', wide = 34) => {
    const c = kind === 'plank' ? ['#d9ad74', '#c79a68', '#8a6040', '#f0d8a8'] : kind === 'cycle' ? ['#c4c8d0', '#b8bcc6', '#9498a6', '#d8505c'] : kind === 'gold' ? ['#f4d868', '#e8c850', '#b08c30', '#fcf0b0'] : ['#c9c6cc', '#bbb7bf', '#98949e', '#f3efe3'];
    const half = (y) => 3 + wide * ((y - HZ) / (H - HZ)) ** 1.1;
    for (let y = HZ; y < H; y += 1) {
      const w = half(y);
      const row = Math.floor(120 * Math.log(y - HZ + 8));
      s.rect(128 - w - 3, y, 2 * w + 6, 1, c[2]);
      s.rect(128 - w, y, 2 * w, 1, row % 60 < 6 ? c[2] : row % 120 < 60 ? c[0] : c[1]);
      if (kind !== 'plank' && kind !== 'gold' && row % 90 < 45) s.rect(127, y, Math.max(1, w / 14), 1, '#ffffff');
    }
    for (const side of [-1, 1]) {
      for (let y = HZ; y < H + 20; y += 1) { const [w, up] = [half(y) + 2, 20 * near(y) - 5]; s.rect(128 + side * w, y - up, 1 + near(y), 2, c[3]); s.rect(128 + side * w, y - up * 0.5, 1 + near(y), 1, c[2]); }
      for (let i = 0; i < 9; i += 1) { const y = HZ + 2 + (H + 14 - HZ) * (i / 9) ** 1.7; const up = 20 * near(y) - 4; s.rect(128 + side * (half(y) + 2), y - up, 1 + 2 * near(y), up, c[3]); }
    }
  },
  river: (s, n, bend = 'far', x = 70, wide = 26) => strip(s, bend, { x, wide: +wide, seed: n + 21, ...STREAM }),
  // Water from side to side; the road goes on over it on planks.
  ford: (s, n, y = 112, h = 16, x = 128) => {
    for (let i = 0; i < W; i += 1) {
      const [top, low] = [+y + Math.round(Math.sin(i / 17 + n) * 2), +y + +h + Math.round(Math.sin(i / 13 + n) * 2)];
      for (let j = top; j < low; j += 1) s.dot(i, j, j < top + 2 ? '#3478b4' : j > low - 2 ? '#a88a58' : step(STREAM.tones, (j - top) / (low - top), i, j));
    }
    for (let i = 0; i < 40; i += 1) s.rect(noise(i, n) * W, +y + 4 + noise(i, n + 1) * (h - 7), 4 + noise(i, n + 2) * 8, 1, STREAM.dots[i % 2]);
    planks(s, +x, +y - 4, +h + 8, 20);
  },
  pond: (s, n, x = 190, y = 128, w = 36) => pool(s, +x, +y, +w),
  mud: (s, n, x = 190, y = 128, w = 30) => pool(s, +x, +y, +w, { tones: ['#8c7a54', '#7c6a48', '#6e5d40'], dots: ['#a4926a', '#5e4f38'] }, '#5a4a34'),
  bog: (s, n, x = 190, y = 128, w = 30) => pool(s, +x, +y, +w, { tones: ['#3c7470', '#306460', '#285450'], dots: ['#5c9890', '#7cb0a4'] }, '#20443c'),
  lava: (s, n, x = 190, y = 128, w = 36) => { for (let j = -20; j < 20; j += 1) for (let i = -w - 20; i < +w + 20; i += 1) { const d = Math.hypot(i / (+w + 18), j / (w * 0.34 + 10)); if (d < 1 && dither(i + 200, j + 200) > d) s.shade(Math.round(+x + i), Math.round(+y + j), 1.25); } pool(s, +x, +y, +w, { tones: ['#ffd860', '#f89838', '#e85c28'], dots: ['#fff0a8', '#ffc048'] }, '#a83020'); },
  shore: (s, n, y = 120, side = 'near') => {
    for (let i = 0; i < W; i += 1) {
      const edge = +y + Math.round(Math.sin(i / 30 + n) * 5 + Math.sin(i / 11) * 2 + (side === 'near' ? 0 : (side === 'left' ? i - 128 : 128 - i) * 0.32));
      if (edge < HZ + 3) continue;
      s.edge[i] = edge + 3;
      for (let j = HZ; j < Math.min(H, edge); j += 1) s.dot(i, j, step(['#5cb0e6', '#6cc0ec', '#8cd4f2'], (j - HZ) / (edge - HZ), i, j));
      s.rect(i, edge - 3, 1, 3, noise(i >> 1, n) > 0.3 ? '#ffffff' : '#d8f2fb');
      s.rect(i, edge, 1, 2, '#c9ac70');
    }
    for (let i = 0; i < 60; i += 1) { const [x, j] = [Math.floor(noise(i, n + 1) * (W - 12)), HZ + 2 + noise(i, n) * 60]; if (j < Math.min(s.edge[x], s.edge[x + 11]) - 7) s.rect(x, j, 4 + noise(i, n + 2) * 8, 1, i % 3 ? '#a4def6' : '#ffffff'); }
  },
  grass: (s, n, x = 30, y = 140, w = 60, kind = 'green') => {
    for (let row = 0; row < 3; row += 1) {
      const at = +y - 8 + row * 6;
      const k = near(at);
      for (let i = 0; i < w; i += 11 * k) if (noise(i + x, row + n) > 0.12 && at > dry(s, +x + i, 4)) tuft(s, +x + i + (row % 2) * 5, at + noise(i, row) * 2, k, TUFTS[kind]);
    }
  },
  flowers: (s, n, x = 30, y = 134, w = 70, tone = 'mix') => {
    const all = { red: ['#e8483c'], yellow: ['#f8d838'], pink: ['#f088b4'], white: ['#ffffff'], blue: ['#5878e0'], mix: ['#e8483c', '#f8d838', '#ffffff', '#f088b4'] }[tone] || ['#ffffff'];
    for (let i = 0; i < w * 0.9; i += 1) {
      const [fx, fy] = [+x + noise(i, n + x) * w, +y - 9 + noise(i, n + 50) * 18];
      if (fy < HZ + 2 || fy < dry(s, fx, 3)) continue;
      const k = near(fy) > 0.6 ? 2 : 1;
      s.rect(fx, fy, 1, k + 1, '#3a8c3c');
      s.rect(fx - k + 1, fy - k, k * 2 - 1, k, all[i % all.length]);
      if (k > 1) s.rect(fx, fy - 1, 1, 1, '#f8a030');
    }
  },
  ledge: (s, n, y = 120, x = 0, w = W) => { for (let i = 0; i < w; i += 1) { const at = Math.round(+y + Math.sin((+x + i) / 23) * 2); s.rect(+x + i, at, 1, 2, s.bare ? '#ecd6b2' : '#b4ec8c'); s.rect(+x + i, at + 2, 1, 5, (+x + i) % 9 ? '#b08a5c' : '#8a6a46'); s.rect(+x + i, at + 7, 1, 2, s.bare ? '#7c5c42' : '#4f8a3c'); } },
  stairs: (s, n, x = 128, y = 92, w = 30) => { for (let j = 0; j < 9; j += 1) { const half = w * 0.5 + j * 1.6; s.rect(+x - half, +y + j * 4, half * 2, 3, '#d8d2c8'); s.rect(+x - half, +y + j * 4, half * 2, 1, '#f2eee6'); s.rect(+x - half, +y + j * 4 + 3, half * 2, 1, '#8f8a84'); } },
  rails: (s) => { for (let j = 100; j < H; j += 1) { const t = (j - 90) / 70; if (j % Math.max(3, Math.round(t * 7)) === 0) s.rect(128 - 26 * t, j, 52 * t, Math.max(1, 3 * t), '#6e4c38'); s.rect(128 - 19 * t, j, Math.max(1, 2 * t), 1, '#c0c4cc'); s.rect(128 + 17 * t, j, Math.max(1, 2 * t), 1, '#c0c4cc'); } },
  belts: (s) => { for (let j = 98; j < H; j += 1) { const t = (j - 90) / 70; for (const d of [-1, 1]) { const x = 128 + d * 44 * t; s.rect(x - 9 * t, j, 18 * t, 1, '#28586c'); s.rect(x - 6 * t, j, 12 * t, 1, (j + Math.floor(noise(j, d) * 3)) % 5 ? '#38343f' : '#5c5868'); s.rect(x - 9 * t, j, Math.max(1, 2 * t), 1, '#4c9cb4'); } } },
  quay: (s, n, x = 128, wide = 40) => { for (let y = HZ; y < H; y += 1) { const half = 3 + wide * ((y - HZ) / (H - HZ)) ** 1.1; for (let i = Math.round(x - half); i < +x + half; i += 1) s.dot(i, y, step(STREAM.tones, clamp(0.5 + Math.sin(y / 3 + i / 9) * 0.4, 0, 1), i, y)); for (const d of [-1, 1]) { const w = 1 + 4 * near(y); s.rect(+x + d * half - (d < 0 ? w : 0), y, w, 1, '#8c96a4'); s.rect(+x + d * half - (d < 0 ? w : 1), y, 1, 1, '#e4ece8'); } } for (let i = 0; i < 40; i += 1) { const y = HZ + 4 + noise(i, n) * 74; s.rect(+x + (noise(i, n + 1) - 0.5) * wide * ((y - HZ) / 60), y, 3 + 4 * near(y), 1, STREAM.dots[i % 2]); } },
  carpet: (s, n, tone = 'red') => { const c = { red: ['#c84840', '#e8b850'], blue: ['#4868b8', '#c8d4f0'], violet: ['#74589c', '#d4b8e8'], glass: ['#f4fcf8', '#c8d8d0'], gray: ['#8c90a0', '#c8ccd8'] }[tone] || ['#c84840', '#e8b850']; for (let j = 96; j < H; j += 1) { const half = 14 + (j - 96) * 0.55; s.rect(128 - half, j, half * 2, 1, c[0]); s.rect(128 - half + 2, j, 2, 1, c[1]); s.rect(128 + half - 4, j, 2, 1, c[1]); } },
};

/* ------------------------------------------------------------------ what stands on it */

function planks(s, x, y, h, half) {
  s.rect(x - half, y, half * 2, h, '#b98a58');
  for (let j = 0; j < h; j += 4) s.rect(x - half, y + j, half * 2, 1, '#8a6040');
  for (const side of [-half - 2, half - 1]) { s.rect(x + side, y - 7, 3, h + 9, '#d9ad74'); s.rect(x + side + 2, y - 7, 1, h + 9, '#7c5636'); }
}
/** A house seen from the front: `roof` colour, windows that are lit after dark. */
const ROOFS = { red: ['#e87058', '#c84c40', '#8c3430'], blue: ['#6c9ce0', '#4c78c4', '#345690'], green: ['#74bc74', '#4e9a58', '#356c40'], brown: ['#b08060', '#8c6048', '#644234'], gray: ['#a8b0bc', '#848c9c', '#5c6474'], orange: ['#f0a050', '#d47c38', '#985428'], navy: ['#5c78c8', '#3c549c', '#263668'], dark: ['#74707c', '#4c4654', '#2c2834'] };
function house(s, x, y, w, h, tone = 'red', walls = '#f2e8d0') {
  const [lit, mid, dark] = ROOFS[tone] || ROOFS.red;
  shadow(s, x + 3, y, w * 0.6);
  s.rect(x - w / 2, y - h, w, h, walls);
  s.rect(x + w / 2 - w * 0.16, y - h, w * 0.16, h, '#cbbf9f');
  s.rect(x - w / 2, y - 2, w, 2, '#a89a7c');
  const rh = h * 0.8;
  for (let j = 0; j < rh; j += 1) { const half = w / 2 + 3 - (1 - j / rh) * w * 0.14; s.rect(x - half, y - h - rh + j, half * 2, 1, j % 4 === 3 ? dark : j < 2 ? lit : mid); }
  s.rect(x - w / 2 - 3, y - h, w + 6, 2, dark);
  s.rect(x - w * 0.08, y - h * 0.62, w * 0.2, h * 0.62, '#7c5236');
  for (const dx of [-0.36, 0.22]) { s.rect(x + dx * w, y - h * 0.68, w * 0.16, h * 0.32, '#5c4636'); s.rect(x + dx * w + 1, y - h * 0.68 + 1, w * 0.16 - 2, h * 0.32 - 2, s.dark ? '#ffe08a' : '#a4dcf4', s.dark); }
}
/** A tower of `n` roofs, one above the other. */
function pagoda(s, x, y, k, floors = 5, tone = 'brown') {
  const [lit, mid, dark] = ROOFS[tone] || ROOFS.brown;
  let foot = y;
  for (let f = 0; f < floors; f += 1) {
    const [w, h] = [(44 - f * 5) * k, 15 * k];
    s.rect(x - w / 2, foot - h, w, h, '#e8d4a8');
    for (let i = 0; i <= 4; i += 1) s.rect(x - w / 2 + (i * (w - 2)) / 4, foot - h, 2, h, '#8c4c3c');
    s.rect(x - 2 * k, foot - h * 0.75, 4 * k, h * 0.5, s.dark ? '#ffe08a' : '#5c4030', s.dark);
    for (let j = 0; j < 6 * k; j += 1) { const half = w / 2 + 2 + j * 1.3; s.rect(x - half, foot - h - 6 * k + j, half * 2, 1, j < 1 ? lit : j > 4 * k ? dark : mid); }
    foot -= h + 5 * k;
  }
  s.rect(x - 1, foot - 14 * k, 2, 14 * k, '#e8c050');
}
const at = (fn, x0, y0) => (s, n, x = x0, y = y0, ...rest) => fn(s, +x, +y, near(+y), n, ...rest);
const THINGS = {
  tree: at((s, x, y, k, n, tone = 'green') => roundTree(s, x, y, k * 1.15, TREES[tone] || TREES.green), 40, 112),
  pine: at((s, x, y, k, n, tone = 'deep') => pine(s, x, y, k * 1.25, TREES[tone] || TREES.deep), 40, 112),
  palm: at((s, x, y, k) => palm(s, x, y, k * 1.2), 210, 130),
  bush: at((s, x, y, k, n, tone = 'green') => bush(s, x, y, k, TREES[tone] || TREES.green), 60, 130),
  rock: at((s, x, y, k, n, tone) => rock(s, x, y, k, tone), 190, 130),
  boulder: at((s, x, y, k, n, tone) => rock(s, x, y, k * 2, tone), 190, 130),
  spike: at((s, x, y, k, n, tone = 'brown') => spike(s, x, y, 30 * k, ROCK[tone] || ROCK.brown), 50, 134),
  crystal: at((s, x, y, k) => { for (const [dx, h] of [[-6, 14], [0, 24], [6, 16], [11, 9]]) spike(s, x + dx * k, y, h * k, ['#e0fbff', '#8ce0f4', '#4ca8d8']); }, 190, 134),
  sign: at((s, x, y, k) => { s.rect(x - 1.5 * k, y - 9 * k, 3 * k, 9 * k, '#7c5636'); s.rect(x - 9 * k, y - 19 * k, 18 * k, 11 * k, '#8a6040'); s.rect(x - 8 * k, y - 18 * k, 16 * k, 9 * k, '#d9ad74'); for (let i = 0; i < 3; i += 1) s.rect(x - 6 * k, y - (16 - i * 3) * k, (12 - i * 3) * k, 1, '#8a6040'); }, 170, 126),
  fence: at((s, x, y, k, n, w = 60) => { const wet = (i) => s.edge[clamp(Math.round(x + i), 0, W - 1)] > y - 3; for (let i = 0; i < w; i += 1) if (!wet(i)) for (const j of [9, 5]) { s.rect(x + i, y - j * k, 1, Math.max(1, 2 * k), '#f0e2c4'); s.dot(Math.round(x + i), Math.round(y - j * k + 2 * k), '#a48c66'); } for (let i = 0; i <= w; i += 13 * k) if (!wet(i)) { s.rect(x + i, y - 12 * k, 3 * k, 12 * k, '#f8eed8'); s.rect(x + i + 2 * k, y - 12 * k, Math.max(1, k), 12 * k, '#a48c66'); } }, 10, 124),
  lamp: at((s, x, y, k) => { s.rect(x - 1, y - 34 * k, 2, 34 * k, '#5c6474'); s.rect(x - 4 * k, y - 40 * k, 8 * k, 7 * k, '#4a505e'); s.rect(x - 3 * k, y - 39 * k, 6 * k, 5 * k, '#fff0a8', s.dark); }, 60, 128),
  house: at((s, x, y, k, n, tone) => house(s, x, y, 52 * k, 26 * k, tone), 196, 104),
  gate: at((s, x, y, k, n, tone = 'blue') => { house(s, x, y, 74 * k, 30 * k, tone, '#e4e8ee'); s.rect(x - 12 * k, y - 24 * k, 24 * k, 24 * k, '#3a3444'); s.rect(x - 10 * k, y - 22 * k, 20 * k, 22 * k, s.dark ? '#ffe08a' : '#6a6478', s.dark); }, 128, 92),
  tower: at((s, x, y, k, n, floors = 5, tone = 'brown') => pagoda(s, x, y, k * 1.5, +floors, tone), 200, 92),
  cavemouth: at((s, x, y, k, n, tone = 'brown', size = 1) => {
    const c = ROCK[tone] || ROCK.brown;
    const [w, h] = [44 * k * size, 34 * k * size];
    for (let i = -w * 0.95; i < w * 0.95; i += 1) { const top = Math.sqrt(Math.max(0, 1 - (i / (w * 0.95)) ** 2)) * h * 1.5 + noise(Math.round(i / 3), n) * 4; for (let j = 0; j < top; j += 1) s.dot(Math.round(x + i), Math.round(y - j), j > top - 2 ? c[0] : step([c[0], c[1], c[2]], clamp(0.5 + i / w / 2 + (noise((x + i) >> 2, (y - j) >> 1) - 0.5) * 0.6, 0, 1), Math.round(x + i), Math.round(j))); }
    for (let i = -w / 2; i < w / 2; i += 1) { const top = Math.sqrt(1 - (i / (w / 2)) ** 2) * h; s.rect(x + i, y - top - 2, 1, 3, i < 0 ? c[0] : c[3]); s.rect(x + i, y - top, 1, top, '#241d2c'); }
    for (const dx of [-0.6, 0.55]) rock(s, x + dx * w, y + 2, k * 0.7 * size, tone);
  }, 200, 94),
  waterfall: at((s, x, y, k, n, h = 60, w = 30, tone = '') => {
    const top = y - h;
    if (!s.inside) {
      const c = ROCK[tone] || (s.bare ? ROCK.brown : ROCK.gray);
      for (let i = -w * 1.5; i < w * 1.5; i += 1) {
        const up = Math.min(1, (1.5 * w - Math.abs(i)) / (w * 0.55)) ** 0.6 * (+h + 5) + noise(Math.round(i) >> 2, n) * 5;
        for (let j = 0; j < up; j += 1) { const [px, py] = [Math.round(x + i), Math.round(y - j)]; s.dot(px, py, j > up - 3 ? (s.bare || tone ? c[0] : '#6cc24a') : step([c[0], c[1], c[2]], clamp(0.45 + i / w / 4 + (noise(px >> 3, py >> 1) - 0.5) * 0.8, 0, 1), px, py)); }
      }
    }
    for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) s.dot(Math.round(x - w / 2 + i), Math.round(top + j), step(['#ffffff', '#b8e8fa', '#7cc8f0', '#5cb0e6'], clamp(noise(i >> 1, ((j + i * 3) >> 3) + n) * 0.9, 0, 1), i, j));
    for (const side of [-w / 2 - 3, +w / 2]) s.rect(x + side, top - 2, 3, +h + 2, '#6d6975');
    for (let i = 0; i < 16; i += 1) blob(s, x - w * 0.7 + i * (w / 11), y + (noise(i, n) - 0.5) * 5, 3 + noise(i, n + 1) * 3, ['#ffffff', '#eaf8fd', '#c8eaf8', '#c8eaf8'], i);
  }, 60, 104),
  windmill: at((s, x, y, k) => { // a tall white mast with three blades
    const h = 66 * k;
    shadow(s, x + 2, y, 10 * k);
    s.rect(x - 9 * k, y - 5 * k, 18 * k, 5 * k, '#c4ccd8');
    for (let j = 0; j < h; j += 1) { const half = (1.6 + (j / h) * 3) * k; s.rect(x - half, y - h + j, half * 2, 1, '#f4f6fa'); s.rect(x + half * 0.3, y - h + j, half * 0.7, 1, '#a8b4c4'); }
    for (const turn of [-1.35, 0.75, 2.84]) for (let t = 2; t < 40 * k; t += 0.5) { const wide = Math.max(1, 5 * k * (1 - t / (44 * k))); const [ax, ay] = [Math.cos(turn), Math.sin(turn)]; for (let u = 0; u < wide; u += 0.7) s.dot(Math.round(x + ax * t - ay * u), Math.round(y - h + ay * t + ax * u), u < 1 ? '#ffffff' : '#ccd6e2'); }
    blob(s, x, y - h, 4 * k, ['#8cc0f0', '#5c94d4', '#3c6cac', '#2c4c80'], 1);
  }, 200, 104),
  lighthouse: at((s, x, y, k, n, tone = 'red') => { const h = 62 * k; for (let j = 0; j < h; j += 1) { const half = (6 + (j / h) * 5) * k; const c = Math.floor(j / (12 * k)) % 2 ? (tone === 'red' ? '#e05848' : '#dce2ea') : '#f8f4ea'; s.rect(x - half, y - h + j, half * 2, 1, c); s.rect(x + half * 0.4, y - h + j, half * 0.6, 1, c === '#e05848' ? '#a83c38' : '#d0c8b8'); } s.rect(x - 8 * k, y - h - 2, 16 * k, 3, '#5c6474'); s.rect(x - 5 * k, y - h - 9 * k, 10 * k, 8 * k, '#fff0a8', true); for (let j = 0; j < 6 * k; j += 1) s.rect(x - j, y - h - 15 * k + j, j * 2 + 1, 1, '#c84c40'); }, 212, 94),
  plant: at((s, x, y, k, n) => { // a power station or a works: halls, chimneys
    s.rect(x - 40 * k, y - 28 * k, 80 * k, 28 * k, '#c4ccd6'); s.rect(x + 22 * k, y - 28 * k, 18 * k, 28 * k, '#9aa4b4'); s.rect(x - 40 * k, y - 28 * k, 80 * k, 2, '#e8edf2');
    for (const dx of [-28, -8]) { s.rect(x + dx * k, y - 58 * k, 10 * k, 32 * k, '#b0b8c4'); s.rect(x + (dx + 7) * k, y - 58 * k, 3 * k, 32 * k, '#8690a0'); s.rect(x + dx * k, y - 54 * k, 10 * k, 4 * k, '#d85848'); for (let i = 0; i < 7; i += 1) blob(s, x + (dx + 6 + i * 4) * k, y - (64 + i * 4) * k, (4 + i) * k, ['#ffffff', '#e8edf2', '#cfd8e2', '#cfd8e2'], i + n); }
    for (let i = 0; i < 5; i += 1) s.rect(x + (-34 + i * 11) * k, y - 20 * k, 6 * k, 6 * k, s.dark ? '#ffe08a' : '#5c7ca4', s.dark);
    s.rect(x + 24 * k, y - 16 * k, 11 * k, 16 * k, '#5c6474');
  }, 190, 100),
  bridge: at((s, x, y, k, n, w = W, kind = 'stone') => { // a long bridge from side to side, on pillars
    if (kind === 'wood') { for (let i = 0; i < w; i += 1) s.rect(x + i, y - 9, 1, 13, i % 7 === 0 ? '#7c5438' : i % 14 < 7 ? '#c89464' : '#b88454'); for (const [up, h, c] of [[11, 2, '#98a4c0'], [-4, 2, '#98a4c0'], [-6, 3, '#4c3428']]) s.rect(x, y - up, +w, h, c); for (let i = 20; i < w; i += 52) s.rect(x + i, y + 8, 6, 22, '#7c5438'); return; }
    for (let i = x + 14; i < x + +w; i += 46) { s.rect(i, y, 9, 34, '#b9b4ae'); s.rect(i + 6, y, 3, 34, '#8a8690'); s.rect(i - 2, y + 31, 13, 4, '#8fd0f2'); }
    s.rect(x, y - 8, +w, 9, '#e4ded0'); s.rect(x, y - 8, +w, 2, '#fbf7ea'); s.rect(x, y - 1, +w, 3, '#8a8690'); s.rect(x, y - 5, +w, 1, '#d4684f');
    for (let i = x; i < x + +w; i += 12) s.rect(i, y - 16, 2, 9, '#f3efe3'); s.rect(x, y - 16, +w, 1, '#f3efe3');
  }, 0, 104),
  isle: at((s, x, y, k, n, w = 40, kind = 'palm') => { for (let i = -w; i < w; i += 1) { const h = Math.sqrt(1 - (i / w) ** 2) * w * 0.34; s.rect(x + i, y - h, 1, h * 0.5, kind === 'bare' ? '#f4e2ae' : '#6cc24a'); s.rect(x + i, y - h, 1, 1, kind === 'bare' ? '#fff2cc' : '#a9e883'); s.rect(x + i, y - h * 0.5, 1, h * 0.5 + 1, i % 5 ? '#ecd59a' : '#d6b974'); s.rect(x + i, y + 1, 1, 1, '#ffffff'); } const top = y - w * 0.16;
    if (kind === 'palm') palm(s, x - 4, top, w / 44);
    else if (kind === 'cave') THINGS.cavemouth(s, n, x, top + w * 0.08, 'gray', w / 50);
    else if (kind === 'house') { house(s, x + w * 0.1, top + 1, w * 0.72, w * 0.36, 'orange'); roundTree(s, x - w * 0.55, top + 2, w / 70, TREES.green); }
    else if (kind === 'bare') { /* a sandbank, nothing on it */ } else if (kind === 'gate') THINGS.gate(s, n, x, top + 2, 'blue');
    else { pine(s, x - w * 0.3, top, w / 60, TREES.deep); pine(s, x + w * 0.25, top, w / 70, TREES.deep); }
  }, 190, 100),
  reef: at((s, x, y, k, n, tone = 'gray') => { rock(s, x, y, k * 1.2, tone); s.rect(x - 14 * k, y, 28 * k, 1, '#ffffff'); s.rect(x - 10 * k, y + 2, 22 * k, 1, '#d6f1fb'); }, 60, 124),
  ship: at((s, x, y, k) => { for (let j = 0; j < 12 * k; j += 1) s.rect(x - 34 * k + j * 0.8, y - 12 * k + j, 68 * k - j * 1.8, 1, j < 2 ? '#d85848' : '#f4f6fa'); s.rect(x - 20 * k, y - 22 * k, 38 * k, 10 * k, '#e4eaf2'); for (let i = 0; i < 6; i += 1) s.rect(x + (-17 + i * 6) * k, y - 19 * k, 3 * k, 3 * k, s.dark ? '#ffe08a' : '#5c8cc4', s.dark); s.rect(x - 2 * k, y - 32 * k, 7 * k, 10 * k, '#d85848'); s.rect(x - 38 * k, y, 74 * k, 1, '#ffffff'); }, 80, 96),
  pier: at((s, x, y) => planks(s, x, y, H - y, 16), 128, 122),
  whirl: at((s, x, y, k) => { for (let a = 0; a < 26; a += 0.05) { const r = (26 - a) * k; s.rect(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.36, 2, 1, a % 1.3 < 0.7 ? '#ffffff' : '#2f7fc4'); } }, 80, 128),
  buoy: at((s, x, y, k) => { blob(s, x, y - 4 * k, 5 * k, ['#f49a6c', '#dc5c48', '#b43c40', '#742a34'], 1); s.rect(x - 1, y - 14 * k, 2, 6 * k, '#f4f6fa'); s.rect(x - 8 * k, y + 1, 16 * k, 1, '#ffffff'); }, 200, 126),
  pillar: at((s, x, y, k, n, h = 44, tone = 'sand') => { const c = ROCK[tone] || ROCK.sand; shadow(s, x + 2, y, 9 * k); s.rect(x - 6 * k, y - h * k, 12 * k, h * k, c[1]); s.rect(x - 6 * k, y - h * k, 3 * k, h * k, c[0]); s.rect(x + 3 * k, y - h * k, 3 * k, h * k, c[2]); s.rect(x - 8 * k, y - h * k - 3 * k, 16 * k, 4 * k, c[0]); s.rect(x - 8 * k, y - 4 * k, 16 * k, 4 * k, c[2]); for (let j = 8; j < h - 4; j += 9) s.rect(x - 5 * k, y - j * k, 10 * k, 1, c[3]); }, 60, 128),
  glyphs: (s, n, x = 128, y = 48, tone = 'sand') => { const c = ROCK[tone] || ROCK.sand; s.rect(x - 40, y - 18, 80, 38, c[2]); s.rect(x - 38, y - 16, 76, 34, c[0]); for (let i = 0; i < 18; i += 1) { const [gx, gy] = [x - 34 + (i % 6) * 12, y - 12 + Math.floor(i / 6) * 10]; s.rect(gx, gy, 6, 1, c[3]); s.rect(gx + (i % 3) * 2, gy, 1, 6, c[3]); s.rect(gx + 2, gy + 3 + (i % 2) * 2, 4, 1, c[3]); } },
  grave: at((s, x, y, k) => { shadow(s, x + 1, y, 7 * k); s.rect(x - 5 * k, y - 13 * k, 10 * k, 13 * k, '#b0b2ba'); s.rect(x - 3 * k, y - 15 * k, 6 * k, 2 * k, '#c8cad0'); s.rect(x + 3 * k, y - 13 * k, 2 * k, 13 * k, '#7f828d'); s.rect(x - 7 * k, y - 3 * k, 14 * k, 3 * k, '#8f929d'); s.rect(x - 2 * k, y - 10 * k, 4 * k, 1, '#5b5e69'); s.rect(x - 9 * k, y - 3 * k, 3 * k, 3 * k, '#f088b4'); }, 60, 126),
  crate: at((s, x, y, k) => { s.rect(x - 9 * k, y - 15 * k, 18 * k, 15 * k, '#c79a68'); s.rect(x - 9 * k, y - 15 * k, 18 * k, 2 * k, '#e4c08c'); s.rect(x + 6 * k, y - 15 * k, 3 * k, 15 * k, '#8a6040'); s.rect(x - 9 * k, y - 8 * k, 18 * k, 1, '#8a6040'); s.rect(x - 9 * k, y - k, 18 * k, k, '#8a6040'); }, 60, 130),
  machine: at((s, x, y, k, n) => { s.rect(x - 14 * k, y - 34 * k, 28 * k, 34 * k, '#8892a4'); s.rect(x - 14 * k, y - 34 * k, 28 * k, 2, '#c8d0dc'); s.rect(x + 9 * k, y - 34 * k, 5 * k, 34 * k, '#5f697b'); s.rect(x - 10 * k, y - 28 * k, 16 * k, 10 * k, '#2c4858'); for (let i = 0; i < 5; i += 1) s.rect(x + (-9 + i * 3) * k, y - (20 + noise(i, n) * 6) * k, 2 * k, 2 * k, '#6cf4c0', true); for (let i = 0; i < 3; i += 1) s.rect(x + (-9 + i * 6) * k, y - 12 * k, 3 * k, 3 * k, ['#f05848', '#f8d838', '#58c868'][i], true); }, 60, 118),
  lantern: at((s, x, y) => { s.rect(x, 0, 1, y - 10, '#4a3a34'); blob(s, x, y - 5, 6, ['#fff4c0', '#f8c860', '#e88c40', '#a84c2c'], 1, true); for (let j = -16; j < 16; j += 1) for (let i = -16; i < 16; i += 1) { const d = Math.hypot(i, j); if (d > 6 && d < 16 && dither(i + 64, j + 64) > d / 17) s.shade(Math.round(x + i), Math.round(y - 5 + j), 1.22); } }, 100, 56),
  statue: at((s, x, y, k, n, tone = 'gray') => { const c = ROCK[tone] || ROCK.gray; s.rect(x - 11 * k, y - 7 * k, 22 * k, 7 * k, c[2]); s.rect(x - 11 * k, y - 7 * k, 22 * k, 1, c[0]); blob(s, x, y - 14 * k, 8 * k, c, n); blob(s, x, y - 24 * k, 6 * k, c, n + 1); spike(s, x - 5 * k, y - 27 * k, 7 * k, c); spike(s, x + 5 * k, y - 27 * k, 7 * k, c); }, 60, 120),
  ladder: at((s, x, y, k, n, h = 60) => { for (const dx of [-6, 5]) { s.rect(x + dx, y - h, 2, +h, '#d9ad74'); s.rect(x + dx + 1, y - h, 1, +h, '#7c5636'); } for (let j = 4; j < h; j += 6) s.rect(x - 5, y - j, 11, 2, '#c79a68'); }, 190, 106),
  window: (s, n, x = 128, y = 60, kind = 'sky') => { s.rect(+x - 15, +y - 20, 30, 34, '#5c4636'); s.rect(+x - 13, +y - 18, 26, 30, kind === 'sky' ? SKY[s.sky]?.[2] || SKY.day[2] : '#f8e8a8', true); s.rect(+x - 1, +y - 18, 2, 30, '#5c4636'); s.rect(+x - 13, +y - 4, 26, 2, '#5c4636'); },
  picture: (s, n, x = 128, y = 48) => { s.rect(+x - 15, +y - 11, 30, 22, '#c89c4c'); s.rect(+x - 13, +y - 9, 26, 18, '#84c4ee'); s.rect(+x - 13, +y + 1, 26, 8, '#6cc24a'); s.rect(+x - 5, +y - 4, 8, 7, '#c79a68'); },
  ranch: at((s, x, y, k) => { // a cow Pokémon in the pasture
    s.rect(x - 9 * k, y - 11 * k, 18 * k, 8 * k, '#f8b4c0'); s.rect(x - 4 * k, y - 11 * k, 6 * k, 5 * k, '#4a4458'); blob(s, x + 11 * k, y - 12 * k, 5 * k, ['#fcd0d8', '#f8b4c0', '#dc8c9c', '#8c4c5c'], 1); s.rect(x + 8 * k, y - 18 * k, 2 * k, 3 * k, '#e8d8b0'); s.rect(x + 13 * k, y - 18 * k, 2 * k, 3 * k, '#e8d8b0'); for (const dx of [-8, -3, 3, 7]) s.rect(x + dx * k, y - 3 * k, 2 * k, 3 * k, '#8c4c5c');
  }, 190, 128),
  berries: at((s, x, y, k, n) => { for (let i = 0; i < 4; i += 1) { const bx = x + i * 15 * k; s.rect(bx - 5 * k, y - 2 * k, 12 * k, 4 * k, '#8a6040'); s.rect(bx, y - 9 * k, Math.max(1, k), 8 * k, '#3a8c3c'); blob(s, bx, y - 10 * k, 4 * k, TREES.green, i); s.rect(bx - 2 * k, y - 9 * k, 2 * k, 2 * k, ['#e8483c', '#5878e0', '#f8a030', '#f088b4'][(i + n) % 4]); s.rect(bx + 2 * k, y - 11 * k, 2 * k, 2 * k, ['#e8483c', '#5878e0', '#f8a030', '#f088b4'][(i + n) % 4]); } }, 30, 128),
  stones: at((s, x, y, k, n, tone = 'gray') => { for (let i = 0; i < 5; i += 1) rock(s, x + (i - 2) * 17 * k, y + Math.abs(i - 2) * -3 * k, k * (1.1 - Math.abs(i - 2) * 0.12), tone); }, 190, 124),
  tent: at((s, x, y, k) => { for (let j = 0; j < 26 * k; j += 1) { s.rect(x - j * 0.9, y - 26 * k + j, j * 1.8 + 1, 1, '#f0a050'); s.rect(x + j * 0.3, y - 26 * k + j, j * 0.6, 1, '#c87434'); } s.rect(x - 4 * k, y - 11 * k, 8 * k, 11 * k, '#4a3a34'); }, 200, 122),
};
Object.assign(THINGS, townThings({ near, shadow, blob, noise, spike, ROCK, TREES, W }));
/** A wood along the road: `both`, `left` or `right`; kinds of tree and how thick. */
function woods(n, side = 'both', kind = 'tree', tone, many = 9, inner = 0) {
  const out = [];
  for (let i = 0; i < many; i += 1) {
    const t = (i + noise(i, n)) / many;
    const y = HZ + 3 + t ** 1.25 * 66;
    const room = 26 + t * 62 + +inner;
    for (const dir of side === 'both' ? [-1, 1] : side === 'left' ? [-1] : [1]) {
      const x = 128 + dir * (room + noise(i, n + dir + 3) * (112 - t * 26));
      out.push([y, (s) => y > dry(s, x, 5) && THINGS[kind === 'mix' ? (noise(i, n + 8) > 0.5 ? 'tree' : 'pine') : kind](s, n + i, x, y, tone)]);
    }
  }
  return out;
}
const AIR = {
  snowfall: (s, n) => { for (let i = 0; i < 150; i += 1) { const [x, y, big] = [noise(i, n) * W, noise(i, n + 1) * H, i % 4 === 0 ? 2 : 1]; s.rect(x, y, big, big, '#ffffff', true); } },
  sandstorm: (s, n) => { for (let i = 0; i < 170; i += 1) s.rect(noise(i, n) * W, noise(i, n + 1) * H, 5 + noise(i, n + 2) * 16, 1, i % 2 ? '#f4e2ae' : '#cfae74'); },
  rain: (s, n) => { for (let i = 0; i < 130; i += 1) { const [x, y] = [Math.floor(noise(i, n) * W), Math.floor(noise(i, n + 1) * H)]; for (let j = 0; j < 7; j += 1) s.dot(x - (j >> 1), y + j, '#c4e0f4', true); } },
  leaves: (s, n, tone = 'green') => { for (let i = 0; i < 26; i += 1) s.rect(noise(i, n) * W, noise(i, n + 1) * 130, 2, 1 + (i % 2), (TREES[tone] || TREES.green)[i % 2]); },
  fog: (s, n) => {
    for (let k = 0; k < 9; k += 1) {
      const [cx, cy, rx, ry] = [noise(k, n) * W, 62 + noise(k, n + 1) * 62, 50 + noise(k, n + 2) * 50, 5 + noise(k, n + 3) * 7];
      for (let y = Math.round(cy - ry); y < cy + ry; y += 1) for (let x = Math.round(cx - rx); x < cx + rx; x += 1) {
        const d = 1 - Math.hypot((x - cx) / rx, (y - cy) / ry);
        if (d > 0) s.mix(x, y, '#eef4f8', Math.floor(Math.min(1, d * 1.6) * 3 + dither(x, y)) * 0.13);
      }
    }
  },
  beams: (s) => { for (let k = 0; k < 4; k += 1) for (let y = 0; y < 128; y += 1) for (let i = 0; i < 13; i += 1) if (dither(i + k, y) > 0.35 + y / 300) s.shade(Math.round(24 + k * 62 + y * 0.36 + i), y, 1.2); },
  canopy: (s, n, tone = 'green') => { for (let i = 0; i < 24; i += 1) blob(s, i * 12 + noise(i, n) * 6, 2 + noise(i, n + 1) * 14 + Math.abs(i - 11) * 0.8, 12 + noise(i, n + 2) * 7, TREES[tone] || TREES.green, i); },
  gulls: (s, n) => { for (let i = 0; i < 5; i += 1) { const [x, y] = [30 + noise(i, n) * 190, 14 + noise(i, n + 1) * 34]; for (let k = 0; k < 6; k += 1) { s.rect(x - k, y - Math.round(Math.sin(k / 2) * 2), 1, 1, '#ffffff'); s.rect(x + k, y - Math.round(Math.sin(k / 2) * 2), 1, 1, '#ffffff'); } s.dot(Math.round(x), Math.round(y), '#6b7080'); } },
  ember: (s, n) => { for (let i = 0; i < 40; i += 1) s.rect(noise(i, n) * W, noise(i, n + 1) * H, 1 + (i % 2), 1, i % 2 ? '#ffc048' : '#f08038', true); },
  dark: (s) => { for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const d = Math.hypot((x - 128) / 110, (y - 120) / 74); if (d > dither(x, y) + 0.4) s.shade(x, y, 0.58); } },
};

/* ------------------------------------------------------------------ the picture */

export const ROAD_WORDS = Object.freeze({ grounds: Object.keys(GROUNDS), far: Object.keys(FAR), flat: Object.keys(FLAT), things: [...Object.keys(THINGS), 'woods'], air: Object.keys(AIR) });

const seedOf = (text) => [...String(text)].reduce((h, ch) => (Math.imul(h, 31) + ch.codePointAt(0)) >>> 0, 7) % 997;

export function paintRoad(recipe, sky = 'day', name = '') {
  const seed = seedOf(`${name}|${recipe}`);
  const words = String(recipe).split(/\s+/).filter(Boolean).map((word) => {
    const [head, ...rest] = word.split(':');
    const args = rest.join(':').split(',').filter((a) => a !== '');
    return head === 'far' ? [args[0], args.slice(1)] : [head, args];
  });
  const [[base, baseArgs]] = words;
  // The hour is not seen in a cave or a room; a wood has it.
  const s = sheet(sky, base === 'cave' || base === 'room' || base === 'void' ? 'day' : sky);
  s.inside = INSIDE.has(base);
  s.bare = BARE.has(base);
  if (!s.inside) {
    paintSky(s);
    if (!s.dark) for (let i = 0; i < 3; i += 1) cloud(s, 14 + i * 84 + noise(i, seed) * 40, 12 + noise(i, seed + 1) * 20, 26 + noise(i, seed + 2) * 26);
    for (const [word, args] of words.slice(1)) FAR[word]?.(s, seed, ...args);
  }
  GROUNDS[base]?.(s, seed, ...baseArgs);
  for (const [word, args] of words.slice(1)) FLAT[word]?.(s, seed, ...args);
  const standing = [];
  words.slice(1).forEach(([word, args], i) => {
    if (word === 'woods') standing.push(...woods(seed + i, ...args));
    else if (THINGS[word]) {
      // What stands on land keeps off the water of a shore.
      const y = Number(args[1]) || 120;
      const foot = AFLOAT.has(word) ? y : Math.max(y, dry(s, Number(args[0]) || 128, BROAD.has(word) ? 24 : 6) + 5);
      standing.push([HANGS.has(word) ? 0 : foot, (sh) => THINGS[word](sh, seed + i, ...(foot === y ? args : [args[0], foot, ...args.slice(2)]))]);
    }
  });
  for (const [, draw] of standing.sort((a, b) => a[0] - b[0])) draw(s);
  for (const [word, args] of words.slice(1)) AIR[word]?.(s, seed, ...args);
  return s.data;
}
