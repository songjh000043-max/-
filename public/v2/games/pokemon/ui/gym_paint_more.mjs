/**
 * More floors and machinery for ui/gym_paint.mjs: a barn of webs, a way in the dark, a waterfall behind a dojo, a cave of ice, a sea of lava. The
 * floors are drawn from code, laid beside the originals; what somebody could take for a figure (people, blocks of ice) is a picture of the DS.
 */
import { noise } from './road_paint.mjs';

const T = 16;
const wrap = (v, n) => ((v % n) + n) % n;
const box = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
const ball = (g, cx, cy, rx, ry, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.fill(); };
/** Smooth noise, one bump about every `size` pixels. */
function cloud(x, y, size, salt = 0) {
  const [a, b] = [x / size, y / size];
  const [i, j] = [Math.floor(a), Math.floor(b)];
  const [u, v] = [a - i, b - j].map((t) => t * t * (3 - 2 * t));
  const n = (p, q) => noise(p + salt * 31, q + salt * 17);
  return (n(i, j) * (1 - u) + n(i + 1, j) * u) * (1 - v) + (n(i, j + 1) * (1 - u) + n(i + 1, j + 1) * u) * v;
}

/* ------------------------------------------------------------------ floors */

const PIT = { 9: 13, 24: 28.5 };
/** The dragon in the lava, as a line of `[x, z, half its width]`. */
const DRAGON = [[17, 6, 0.4], [17.2, 14, 1.4], [16.8, 22, 1.8], [15, 28, 2], [10, 33, 1.8], [7, 38, 1.7], [7.2, 46, 1.9], [11, 52, 2], [16, 57, 1.9], [18, 62, 1.6], [17.6, 68, 1.2], [14.6, 73, 0.8], [13.4, 79, 0.2]];
const WINGS = [[17, 16, 1.2], [13, 15, 0.9], [8, 14.4, 0.2], [17, 14, 1], [20, 12, 0.8], [21.8, 16.4, 0.2]];
function inBody(px, pz) {
  const [x, z] = [px / T, pz / T];
  for (const line of [DRAGON, WINGS]) {
    for (let i = 1; i < line.length; i += 1) {
      const [[ax, az, ar], [bx, bz, br]] = [line[i - 1], line[i]];
      const [dx, dz] = [bx - ax, bz - az];
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      if (Math.hypot(x - ax - dx * t, z - az - dz * t) < ar + (br - ar) * t) return true;
    }
  }
  return false;
}
const beside = (q, letters) => [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([dx, dz]) => letters.includes(q.near(dx, dz)));
/** How near the edge of the tile is towards tiles of these letters, in pixels (16 = none there). */
const edgeTo = (lx, lz, q, letters) => { const [l, r, u, d] = beside(q, letters); return Math.min(l ? lx : 16, r ? 15 - lx : 16, u ? lz : 16, d ? 15 - lz : 16); };
/** Boulders fitted together, about `size` pixels each: `tones` = light, body, edge, gap, other body. */
const rock = (px, pz, tones, size = 11) => {
  const [i, j] = [Math.floor(px / size), Math.floor(pz / (size * 0.75))];
  let [near, next, at] = [1e9, 1e9, null];
  for (let b = j - 1; b <= j + 1; b += 1) for (let a = i - 1; a <= i + 1; a += 1) {
    const [cx, cz] = [(a + 0.2 + noise(a, b) * 0.6) * size, (b + 0.2 + noise(b + 40, a) * 0.6) * size * 0.75];
    const far = Math.hypot(px - cx, (pz - cz) * 1.3);
    if (far < near) [next, near, at] = [near, far, [px - cx, pz - cz, noise(a + 9, b + 5)]]; else if (far < next) next = far;
  }
  const edge = next - near;
  if (edge < 1.1) return tones[3];
  if (at[0] + at[1] * 1.6 > size * 0.28) return tones[2];
  return at[0] + at[1] * 1.6 < -size * 0.2 ? tones[0] : at[2] > 0.5 ? tones[1] : tones[4];
};
/** Fallen leaves, one on another. */
const leaves = (px, pz) => {
  let tone = '#6c4614';
  for (const [salt, dark] of [[0, 1], [50, 0]]) {
    const [i, j] = [Math.floor((px + salt) / 5), Math.floor((pz + salt) / 4)];
    const n = noise(i + salt, j);
    const a = n * 6.3;
    const [u, v] = [wrap(px + salt, 5) - 2 - (n > 0.5 ? 0.6 : 0), wrap(pz + salt, 4) - 1.6];
    const [p, q] = [u * Math.cos(a) + v * Math.sin(a), v * Math.cos(a) - u * Math.sin(a)];
    if (Math.hypot(p / 2.8, q / 1.6) < 1) tone = (dark ? ['#8c5c18', '#a06c1c', '#7c5014'] : ['#d8a42c', '#c08420', '#e4bc48', '#b07418'])[Math.floor(noise(j, i + salt) * (dark ? 3 : 4))];
  }
  return tone;
};

export const FLOORS = {
  web: {
    g(lx, lz, px, pz) {
      const n = cloud(px, pz, 9);
      return n > 0.78 ? '#cfa468' : n < 0.2 ? '#b08448' : noise(px, pz) > 0.95 ? '#a07840' : '#c09454';
    },
    o(lx, lz, px, pz, q) {
      if (edgeTo(lx, lz, q, 'g') < 1 + noise(px >> 1, pz >> 1) * 4) return FLOORS.web.g(lx, lz, px, pz);
      return leaves(px, pz);
    },
    d(lx, lz) {
      const r = Math.hypot((lx - 7.5) / 8, (lz - 7) / 6);
      if (r > 1) return lz > 9 ? '#7c5a2c' : '#a87c44';
      if (lz > 10) return '#174a20';
      return (lx + lz * 3) % 7 < 2 ? '#52a03c' : lz < 4 ? '#3c8c34' : '#27702a';
    },
    k(lx, lz, px, pz, q) {
      if (q.near(0, -1) !== 'k' && lz < 5) return lz < 2 ? '#6c4a20' : '#3c2810';
      const cz = (PIT[q.z < 20 ? 9 : 24]) * T;
      // Spokes from the middle and straight threads from one to the next.
      const [dx, dz] = [px - 152, (pz - cz) * 1.45];
      const a = Math.atan2(dz, dx) / (Math.PI / 5) + 0.5;
      const part = (a - Math.floor(a) - 0.5) * (Math.PI / 5);
      const r = Math.hypot(dx, dz);
      const spoke = (Math.PI / 10 - Math.abs(part)) * r;
      const ring = wrap(r * Math.cos(part), 38);
      if (spoke < 1.6 || ring < 2.4) return spoke < 0.8 || ring < 1.2 ? '#6c6c72' : '#48484e';
      return '#08080b';
    },
    W: (lx, lz, px) => (lz > 12 ? '#7c5a30' : px % 12 === 0 ? '#8a6638' : '#a47c48'),
  },
  candle: {
    '.'(lx, lz, px, pz, q) {
      const rim = edgeTo(lx, lz, q, ' ');
      if (rim < 2) return rim ? '#c08878' : '#7c5048';
      const dark = (Math.floor(px / 8) + Math.floor(pz / 8)) % 2;
      return !(px % 8) || !(pz % 8) ? '#4c4854' : dark ? '#6c6474' : '#8a8090';
    },
    f(lx, lz, px, pz, q) {
      const flat = '.f'.includes(q.near(-1, 0)) && '.f'.includes(q.near(1, 0)) && !'.f'.includes(q.near(0, 1));
      const [u, v] = flat ? [lz, lx] : [lx, lz];
      if (u < 1 || u > 14) return '#5c3a34';
      if (u < 3 || u > 12) return '#b07868';
      return v % 5 === 4 ? '#3c2824' : v % 5 ? '#80605a' : '#a08078';
    },
  },
  waterfall: {
    w(lx, lz, px, pz) {
      const wave = Math.sin(px / 11 + Math.sin(pz / 6) * 1.4) + Math.sin((px + pz * 2) / 17);
      return wave > 1.55 ? '#dcf4ff' : wave > 1.1 ? '#8cc4e8' : cloud(px, pz, 12) > 0.6 ? '#5c88ac' : '#527c9e';
    },
    s(lx, lz, px, pz, q) {
      if (q.near(0, 1) !== 's' && lz > 12) return '#a88848';
      return noise(px >> 1, pz >> 1) > 0.9 ? '#c8a860' : cloud(px, pz, 10) > 0.62 ? '#e8d090' : '#dcc07c';
    },
    c: (lx, lz, px, pz) => rock(px, pz, ['#a0a098', '#84847c', '#54544e', '#34342f', '#74746c']),
    t: (lx, lz) => (lx < 1 || lx > 14 ? '#54504a' : ['#5c5850', '#e4e0d4', '#c4c0b4', '#a09c90'][lz % 4]),
    b: (lx, lz, px) => (lz < 5 ? (lz < 1 || px % 16 === 0 ? '#5c5c66' : '#a4a4b0') : px % 16 === 0 || lz === 5 ? '#4c3024' : px % 16 < 3 ? '#a07858' : '#7c5640'),
    o: (lx, lz, px, pz) => (pz % 8 === 0 || (px + (Math.floor(pz / 8) % 3) * 21) % 64 === 0 ? '#7c4c1c' : noise(Math.floor((px + (Math.floor(pz / 8) % 3) * 21) / 64), pz >> 3) > 0.5 ? '#c08c48' : '#b47e3c'),
    O: (lx, lz) => (!lz || !lx ? '#5c3818' : '#9c6830'),
    F(lx, lz, px, pz, q) {
      const wet = rock(px, pz, ['#4c6878', '#3c5464', '#2c404e', '#1c2c38', '#344c5a']);
      if (!q.on) return wet;
      const n = noise(px >> 1, 5);
      return n > 0.66 ? '#e8f8ff' : n > 0.33 ? '#a8d8f4' : '#74b4e0';
    },
    T: (lx, lz, px) => (lz < 6 ? '#5c4030' : (px + lz) % 13 < 2 ? '#a8e0f0' : '#2c8ca4'),
    g: (lx, lz, px) => (lz > 13 ? '#4c2410' : lz < 2 ? '#e8a45c' : px % 24 < 2 ? '#7c3c18' : px % 24 < 4 ? '#d88c48' : lz % 5 === 0 ? '#a85c28' : '#bc6c30'),
    R: (lx, lz, px, pz) => rock(px, pz, ['#c0c0b8', '#98988e', '#64645c', '#3c3c36', '#88887e']),
  },
  ice: {
    n(lx, lz, px, pz) {
      if (px % 16 === 0 || pz % 16 === 0) return '#143c50';
      const d = Math.abs(wrap(px, 16) - 8) + Math.abs(wrap(pz, 16) - 8);
      return d < 4 ? '#3c7888' : d < 5 ? '#1c4c60' : (px >> 4) + (pz >> 4) & 1 ? '#2c6476' : '#285c70';
    },
    y: (lx, lz, px, pz) => (cloud(px, pz, 13) > 0.52 ? (noise(px, pz) > 0.9 ? '#b8ccd4' : '#a4bcc6') : FLOORS.ice.n(lx, lz, px, pz)),
    W(lx, lz, px, pz) {
      const col = Math.floor((px + (noise(px >> 3, 9) > 0.5 ? 1 : 0)) / 8);
      const u = wrap(px, 8);
      if (!u) return '#3c8cb8';
      return u < 3 ? '#e4fbff' : noise(col, pz >> 4) > 0.5 ? '#8cd8f0' : '#a4e4f8';
    },
    b(lx, lz, px, pz, q) {
      if ('bW'.includes(q.near(0, -1)) && q.near(0, 1) !== 'b' && q.near(0, 1) !== 'W') { // the wall behind the floor, hung with icicles
        const drop = 5 + noise(px >> 2, 7) * 8;
        return lz < drop - Math.abs((px & 3) - 1.5) ? (px & 3 ? '#c8f2fc' : '#8cd4ec') : '#286880';
      }
      return px % 16 < 8 ? '#74c0dc' : '#8cd0e8';
    },
    /** One sheet of ice, with the light lying across it. */
    j(lx, lz, px, pz, q) {
      const rim = edgeTo(lx, lz, q, 'nyrRbW');
      if (rim < 2) return rim ? '#d4f6fc' : '#5cacc8';
      const s = wrap(px + pz, 56);
      const broken = noise((px - pz) >> 4, (px + pz) >> 3) > 0.28;
      if (px % 16 === 0 || pz % 16 === 0) return '#84d4ec';
      return broken && (s < 5 || (s > 9 && s < 12)) ? '#d8f8fe' : s < 28 ? '#a0e4f4' : '#90dcf0';
    },
    R: (lx, lz, px, pz, q) => (['j', 'R'].filter((c) => [[-1, 0], [1, 0], [0, -1], [0, 1]].some(([a, b]) => q.near(a, b) === c))[0] === 'j' ? FLOORS.ice.j(lx, lz, px, pz, q) : FLOORS.ice.n(lx, lz, px, pz)),
    r: (lx, lz, px, pz) => FLOORS.ice.n(lx, lz, px, pz),
  },
  lava: {
    '~'(lx, lz, px, pz, q) {
      const shore = edgeTo(lx, lz, q, 'arx ');
      if (shore < 2 + noise(px >> 1, pz >> 1) * 2) return shore < 1 ? '#3c1408' : '#f47c1c';
      const n = cloud(px, pz, 22) * 0.62 + cloud(px, pz, 8, 2) * 0.38;
      const tone = n > 0.7 ? '#fcb030' : n > 0.62 ? '#f87820' : n > 0.46 ? '#e83818' : n > 0.32 ? '#c81c10' : '#901008';
      if (!inBody(px, pz)) return tone;
      return n > 0.62 ? '#a82410' : n > 0.4 ? '#8c1408' : '#780c08';
    },
    r(lx, lz, px, pz, q) {
      const rim = edgeTo(lx, lz, q, 'a~x');
      if (rim < 3) return rim < 1 ? '#6c6450' : '#8c846c';
      const n = cloud(px, pz, 7);
      return n > 0.8 ? '#c4bc9c' : n < 0.2 ? '#948c70' : noise(px >> 1, pz >> 1) > 0.95 ? '#887f66' : '#b0a888';
    },
    x(lx, lz) {
      if (!lx || !lz) return '#0c0e12';
      if (lx < 2 || lz < 2) return '#4c525c';
      const r = Math.hypot(lx - 8, (lz - 10.5) * 1.6);
      if (r < 5 && lz > 8) return lx < 8 ? '#c04438' : '#8c2418';
      if (lz > 1 && lz <= 10 && Math.abs(lx - 8) < (lz - 1) * 0.48) return lx < 8 ? '#fff4f0' : lz > 7 ? '#d88c80' : '#dcccc8';
      return '#2a2e36';
    },
    q: (lx, lz, px, pz, q) => (edgeTo(lx, lz, q, 'x') < 3 ? '#50545c' : lx % 8 === 4 && lz % 8 === 4 ? '#585c66' : '#24262c'),
    a: (lx, lz, px, pz) => (noise(px >> 2, pz >> 2) > 0.7 ? '#28344a' : (px + pz) % 8 < 4 ? '#1c2434' : '#141a28'),
  },
};
FLOORS.web.h = FLOORS.web.o;
FLOORS.candle.e = FLOORS.candle['.'];

export const WALLS = {
  web: (v, rest, px, { art }) => (art === 'k' ? '#08080b' : '#6c4a20'),
  candle: (v, rest) => (rest < 1 ? '#2c1c1c' : '#5c3a34'),
  waterfall: (v, rest, px, { art, on }) => (art === 'F' && on ? FLOORS.waterfall.F(0, 0, px, v, { on }) : art === 'w' || art === 'F' ? '#3c6484' : rock(px, v + 40, ['#8c8c84', '#70706a', '#484842', '#2c2c28', '#62625c'])),
  lava: (v, rest, px, { art }) => (art === '~' ? '#5c1408' : '#1c2030'),
};
export const BACKS = {
  web: [4, () => '#7c5a30'],
  candle: [0, () => '#000000'],
  waterfall: [22, (px, v, { art }) => (art === 'g' ? (v < 3 ? '#e8a45c' : px % 24 < 3 || v % 7 === 0 ? '#6c3010' : '#a05020') : rock(px, v, ['#6c6c66', '#585852', '#3c3c38', '#24241f', '#4c4c47']))],
  lava: [6, () => '#141a28'],
};
export const VOID = { web: '#4c3418', candle: '#04050b', waterfall: '#1c1c1e', lava: '#07080d' };

/* ------------------------------------------------------------------ things */

/** Letters of the floors that something stands on. */
export const STANDS = { ice: { R: 'spike' } };
export const THINGS = {
  // A round tree of the wood round the town, its leaves hanging to a point.
  thatch: [38, 44, (g) => {
    ball(g, 19, 39, 15, 4.6, 'rgba(24,12,0,.4)');
    box(g, 15, 34, 8, 8, '#3c2408');
    for (const [y, half, tones] of [[36, 17, ['#443c14', '#6c6428', '#5c5420']], [26, 14, ['#544a18', '#847a30', '#6c6424']], [16, 9.5, ['#6c6020', '#b0a440', '#8c8030']]]) {
      const high = half * 1.15 + 3;
      for (let x = -half; x <= half; x += 1) {
        const t = Math.abs(x) / half;
        const a = y - high * Math.sqrt(1 - t * t);
        const b = y + 3 * Math.sqrt(1 - t * t) + (wrap(x, 4) < 2 ? 1.5 : -1);
        box(g, 19 + x, a, 1, b - a, tones[0]);
        if (t < 0.93) box(g, 19 + x, a + 1, 1, b - a - 3, x < -half * 0.2 ? tones[1] : tones[2]);
        if (wrap(x, 4) === 0 && t < 0.85) box(g, 19 + x, a + 3 + t * 3, 1, b - a - 4 - t * 3, tones[0]);
      }
    }
    g.fillStyle = '#d8c858'; g.beginPath(); g.moveTo(19, 0); g.lineTo(24, 10); g.quadraticCurveTo(19, 13, 14, 10); g.fill();
    g.fillStyle = '#f0e484'; g.beginPath(); g.moveTo(18.4, 2); g.lineTo(19, 10); g.lineTo(15.4, 9.6); g.fill();
  }],
  // The great oak behind the leader: the trunk with its roots, the leaves far over it.
  oak: [108, 74, (g) => {
    ball(g, 54, 68, 30, 5, 'rgba(24,12,0,.35)');
    g.fillStyle = '#2c1804'; g.beginPath(); g.moveTo(43, 34); g.quadraticCurveTo(44, 60, 26, 71); g.lineTo(46, 68); g.lineTo(54, 74); g.lineTo(62, 68); g.lineTo(82, 71); g.quadraticCurveTo(64, 60, 65, 34); g.fill();
    g.fillStyle = '#64441c'; g.beginPath(); g.moveTo(45, 34); g.quadraticCurveTo(46, 60, 32, 69); g.lineTo(47, 66); g.lineTo(54, 71); g.lineTo(61, 66); g.lineTo(76, 69); g.quadraticCurveTo(62, 60, 63, 34); g.fill();
    for (const [x, w, c] of [[48, 3, '#8c6430'], [53, 2, '#4c3010'], [57, 2, '#7c5828']]) box(g, x, 44, w, 22, c);
    ball(g, 54, 24, 53, 26, '#34300c'); ball(g, 54, 22, 51, 24, '#5c5420');
    for (let i = 0; i < 130; i += 1) {
      const a = i * 2.4; const r = Math.sqrt(1 - i / 130);
      const [x, y] = [54 + Math.cos(a) * r * 47, 21 + Math.sin(a) * r * 21];
      ball(g, x, y + 1, 5, 3.6, '#40390f'); ball(g, x, y, 4.6, 3.2, y > 30 ? '#6c6224' : y > 18 ? '#847830' : '#a09440'); ball(g, x - 1, y - 1, 2, 1.2, y > 24 ? '#8c8034' : '#c4b85c');
    }
  }],
  // Ice grown up from the ground in points.
  spike: [22, 27, (g) => {
    ball(g, 11, 24, 10, 2.8, 'rgba(8,48,72,.4)');
    for (const [x, y, half, foot] of [[4.5, 11, 4, 24], [17.5, 9, 4, 24], [11, 0, 5.6, 25], [7.5, 15, 3.6, 26], [15, 16, 3.4, 26]]) {
      g.fillStyle = '#1c6890'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + half + 0.8, foot); g.lineTo(x - half - 0.8, foot); g.fill();
      g.fillStyle = '#58c4e8'; g.beginPath(); g.moveTo(x, y + 1.6); g.lineTo(x + half - 0.4, foot - 1); g.lineTo(x - half + 0.4, foot - 1); g.fill();
      g.fillStyle = '#c4f4fe'; g.beginPath(); g.moveTo(x, y + 1.6); g.lineTo(x + half * 0.1, foot - 1); g.lineTo(x - half + 0.4, foot - 1); g.fill();
      g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(x - 0.2, y + 3); g.lineTo(x - half * 0.3, foot - 4); g.lineTo(x - half * 0.55, foot - 4); g.fill();
    }
  }],
  stand: [14, 26, (g) => {
    ball(g, 7, 22, 6.4, 3.4, '#2c3c3c'); ball(g, 7, 20.6, 5.8, 3, '#9c8060'); ball(g, 7, 20.4, 3, 1.6, '#c0bcb0');
    box(g, 5, 10, 4, 11, '#e8c8a4'); box(g, 5, 10, 1, 11, '#fff0e0');
    g.fillStyle = '#f8a020'; g.beginPath(); g.moveTo(7, 0); g.quadraticCurveTo(12, 7, 7, 10.5); g.quadraticCurveTo(2, 7, 7, 0); g.fill();
    ball(g, 7, 7, 1.8, 3, '#fff8c0');
  }],
  valve: [18, 18, (g) => {
    ball(g, 9, 9, 8.6, 8.6, '#1c2440'); g.lineWidth = 3; g.strokeStyle = '#4890e8'; g.beginPath(); g.arc(9, 9, 6.4, 0, 7); g.stroke();
    g.lineWidth = 2; g.beginPath(); for (let i = 0; i < 4; i += 1) { const a = (i * Math.PI) / 4; g.moveTo(9 - Math.cos(a) * 6, 9 - Math.sin(a) * 6); g.lineTo(9 + Math.cos(a) * 6, 9 + Math.sin(a) * 6); } g.strokeStyle = '#78b4f8'; g.stroke();
    ball(g, 9, 9, 2.4, 2.4, '#f4f8ff');
  }],
};

/* ------------------------------------------------------------------ machinery */

const SPIDER = { body: null };
/** A cart: the back of a spider of tin, two tiles long, six legs on the thread. */
function spider() {
  if (SPIDER.body) return SPIDER.body;
  const c = Object.assign(document.createElement('canvas'), { width: 40, height: 42 });
  const g = c.getContext('2d');
  g.lineCap = 'round';
  for (const side of [-1, 1]) for (const y of [11, 20, 29]) {
    for (const [w, tone] of [[6, '#5c5c14'], [4, '#dcdc5c']]) { g.lineWidth = w; g.strokeStyle = tone; g.beginPath(); g.moveTo(20 + side * 9, y); g.lineTo(20 + side * 17, y + 3); g.stroke(); }
    ball(g, 20 + side * 12, y, 3, 3, '#3c4450'); ball(g, 20 + side * 12, y, 1.4, 1.4, '#98a0ac');
  }
  ball(g, 20, 21, 13, 20, '#203010'); ball(g, 20, 20.5, 12, 19, '#74b838'); ball(g, 20, 21, 12, 14, '#4c8424'); ball(g, 20, 21, 10.4, 15, '#8cc848');
  box(g, 11, 9, 18, 24, '#6c6c1c'); box(g, 12, 10, 16, 22, '#a4a44c');
  for (const y of [17, 24]) box(g, 12, y, 16, 2, '#7c7c28');
  for (const [x, y] of [[20, 13], [20, 21], [20, 29]]) { ball(g, x, y, 2.6, 2.2, '#3c4450'); ball(g, x, y - 0.4, 1.2, 1, '#a0a8b4'); }
  ball(g, 20, 38, 7, 3.4, '#2c3038'); ball(g, 17, 38, 1.2, 1.2, '#f8f8d0'); ball(g, 23, 38, 1.2, 1.2, '#f8f8d0');
  SPIDER.body = c;
  return c;
}

const RAFTS = [];
/** A raft not turned: its middle button lies at `(48, 48)`. An iron frame round cobbles, open where one steps off. */
function raftPicture(shape) {
  if (RAFTS[shape]) return RAFTS[shape];
  const [right, below] = shape ? [27, 91] : [43, 75];
  const c = Object.assign(document.createElement('canvas'), { width: 100, height: 146 });
  const g = c.getContext('2d');
  g.translate(48, 48);
  box(g, -43, -43, 43 + right, 43 + below, '#101216');
  box(g, -42, -42, 41 + right, 41 + below, '#34383f');
  const deck = [-26, -26, 26 + (shape ? right : 26), 26 + (shape ? 74 : below)];
  box(g, ...deck, '#54403a');
  for (let v = deck[1]; v < deck[1] + deck[3]; v += 1) for (let u = deck[0]; u < deck[0] + deck[2]; u += 1) {
    const row = Math.floor((v + 200) / 9);
    const off = u + 200 + (row % 2) * 5 + (noise(row, 1) * 5 | 0);
    const [a, b] = [wrap(off, 11), wrap(v + 200, 9)];
    if (Math.hypot(a - 5, (b - 4) * 1.2) > 5.4) continue;
    box(g, u, v, 1, 1, ['#a89080', '#886c60', '#bca890', '#74605c'][Math.floor(noise(Math.floor(off / 11), row) * 4)]);
  }
  const bolts = [];
  for (let u = -34; u <= right - 8; u += 14) { bolts.push([u, -34]); if (shape) bolts.push([u, below - 9]); }
  for (let v = -20; v < below - (shape ? 14 : 4); v += 14) { bolts.push([-34, v]); if (!shape) bolts.push([34, v]); }
  for (const [u, v] of bolts) { ball(g, u, v, 3.4, 3.4, '#14161a'); ball(g, u, v, 2.6, 2.6, '#747a86'); ball(g, u - 0.7, v - 0.7, 1.1, 1.1, '#b4bac4'); }
  box(g, deck[0], deck[1], deck[2], 3, '#1c1412'); box(g, deck[0], deck[1], 3, deck[3], '#2c201c');
  ball(g, 0, 0, 7.6, 7.6, '#0c1c60'); ball(g, 0, 0, 6.2, 6.2, '#78ecfc'); ball(g, 0, 0, 4.8, 4.8, '#1c50f8'); ball(g, -1, -1, 1.6, 1.6, '#8cb4ff');
  for (const s of [-1, 1]) for (const [k, tone] of [[1, '#5c0c0c'], [0.76, '#f8d8a0'], [0.56, '#e81818']]) { g.fillStyle = tone; g.beginPath(); g.moveTo(s * (16 + 8 * k), 0); g.lineTo(s * (16 - 6 * k), 7.4 * k); g.lineTo(s * (16 - 6 * k), -7.4 * k); g.fill(); }
  RAFTS[shape] = c;
  return c;
}

/**
 * The parts of a Gym's floor that move. `flat(g, room, s, y0)` = on the floor under everybody; `stands(room, s, { put, own })` = what is sorted among
 * the people; `falls(g, s, y0)` = the water that falls. `y0(pz, h)` = the row of pixels a depth and a height are drawn on.
 */
export function machinesOf(def) {
  const cord = (g, points, tones, sag = 0) => {
    g.lineCap = 'round';
    for (const [w, tone, dy] of [[5, '#241808', 1], [3, tones[0], 0], [1, tones[1], -0.5]]) {
      g.lineWidth = w; g.strokeStyle = tone; g.beginPath();
      const [[ax, ay], [bx, by]] = points;
      g.moveTo(ax, ay + dy);
      if (sag) g.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + sag * 2 + dy, bx, by + dy); else g.lineTo(bx, by + dy);
      g.stroke();
    }
  };
  const node = ([x, z], y0) => [x * T + 8, y0((z + 1) * T, 0)];
  function threads(g, s, y0) {
    const { carts } = def;
    const flip = s.flip ?? s.board.flip;
    for (const x of [3, 9, 15]) for (const [a, b] of [[9, 17], [24, 32]]) cord(g, [[x * T + 8, y0(a * T, 0)], [x * T + 8, y0((x === 15 && a === 9 ? 15.8 : b + 1) * T, 0)]], ['#c8b078', '#f0e0b0']);
    for (const [x0, z0, x1, z1] of carts.threads) cord(g, [node([x0, z0], y0), node([x1, z1], y0)], ['#c8b078', '#f0e0b0']);
    carts.ropes.forEach(([x0, z0, x1, z1], i) => {
      const off = (flip >> i) & 1;
      g.globalAlpha = off ? 0.5 : 1;
      cord(g, [node([x0, z0], y0), node([x1, z1], y0)], i ? ['#c85c14', '#f8a050'] : ['#2478a4', '#6cc8ec'], off ? 11 : 0);
      g.globalAlpha = 1;
    });
    s.board.carts.forEach((stop, i) => {
      const [x, z] = s.cart?.i === i ? s.cart.at : carts.stops[stop];
      const pic = spider();
      g.drawImage(pic, Math.round(x * T + 8 - pic.width / 2), Math.round(y0(z * T, 0) - 4));
    });
  }
  function rafts(g, s, y0) {
    for (const [x, z, blue] of [...(def.pads || []).map((p) => [...p, false]), ...(def.padTo ? [[def.padTo[0], def.padTo[1], true]] : [])]) {
      const [cx, cy] = [x * T + 8, y0(z * T + 8, 0)];
      const [a, b] = blue ? ['#2c8ca8', '#a4f0fc'] : ['#889c18', '#f0f878'];
      ball(g, cx, cy, 7.6, 7.2, '#2c3038'); ball(g, cx, cy, 6.4, 6, b); ball(g, cx, cy, 4.8, 4.4, a); ball(g, cx, cy, 3.2, 2.9, s.tick % 2 ? '#ffffff' : b); ball(g, cx, cy, 1.4, 1.2, a);
    }
    s.board.rafts.forEach((raft, i) => {
      const [x, z, rot] = s.raft?.i === i ? s.raft.at : raft;
      const pic = raftPicture(def.rafts[i][3]);
      const [cx, cy] = [x * T + 8, y0(z * T + 8, 0)];
      for (const [dy, dark] of [[6, true], [0, false]]) {
        g.save();
        g.translate(Math.round(cx), Math.round(cy) + dy);
        g.rotate((rot * Math.PI) / 2);
        if (dark) { g.fillStyle = '#5c0c08'; const s1 = def.rafts[i][3]; g.fillRect(-43, -43, 43 + (s1 ? 27 : 43), 43 + (s1 ? 91 : 75)); } else g.drawImage(pic, -48, -48);
        g.restore();
      }
    });
  }
  return {
    flat(g, room, s, y0) {
      if (def.carts) threads(g, s, y0);
      if (def.rafts) rafts(g, s, y0);
    },
    /** A lever with its knob to the side it was thrown to. */
    lever(g, i, on) {
      const [pale, main, deep] = i ? ['#f8a090', '#d83828', '#7c1810'] : ['#8ce0fc', '#2c88c0', '#144868'];
      ball(g, 9, 17, 7.4, 2.6, 'rgba(24,12,0,.35)');
      box(g, 2, 9, 14, 8, '#282c34'); box(g, 3, 9, 6, 7, main); box(g, 9, 9, 6, 7, '#9ca4b4'); box(g, 3, 9, 12, 1, '#e4e8f0'); box(g, 6, 11, 6, 3, '#3c4048');
      g.lineCap = 'round'; const x = on ? 14 : 4;
      for (const [w, t] of [[4, '#282c34'], [2, '#c4c8d0']]) { g.lineWidth = w; g.strokeStyle = t; g.beginPath(); g.moveTo(9, 11); g.lineTo(x, 5); g.stroke(); }
      ball(g, x, 4, 3.8, 3.8, '#282c34'); ball(g, x, 4, 2.9, 2.9, main); ball(g, x - 0.8, 3.2, 1.1, 1.1, pale); box(g, 3, 15, 6, 1, deep);
    },
    /** The water in front of the leader, and the bridge across it. */
    water(g, s, y0) {
      const { x, z } = def.leader;
      const stop = s.stop ?? (s.board.winch ? 1 : 0);
      if (stop < 1) {
        const [x0, y1] = [(x - 1) * T, y0((z + 1) * T, 2)];
        const top = y0(4 * T, 10);
        g.globalAlpha = 0.62 * (1 - stop);
        for (let i = 0; i < 24; i += 1) {
          const px = x0 + 1 + ((i * 29) % 46);
          const at = top + wrap(i * 37 + s.tick * 23, y1 - top - 16);
          box(g, px, at, i % 3 ? 1 : 2, 12 + (i % 5) * 3, i % 2 ? '#ffffff' : '#c4ecff');
        }
        for (let i = 0; i < 9; i += 1) ball(g, x0 + 3 + i * 5.2, y1 - 3 + ((i + s.tick) % 3), 4.5, 2.6, i % 2 ? '#ffffff' : '#dcf4ff');
        g.globalAlpha = 1;
      }
    },
    bridge(g, y0) {
      const { x } = def.leader;
      const [x0, y] = [(x - 1) * T - 6, y0(5 * T, 8)];
      box(g, x0, y - 2, 60, 22, '#4c3018');
      for (let u = 0; u < 60; u += 6) { box(g, x0 + u, y - 1, 5, 17, u % 12 ? '#dcd0c0' : '#ece4d4'); box(g, x0 + u, y + 14, 5, 2, '#a89880'); }
      box(g, x0, y + 16, 60, 3, '#b45c28');
    },
  };
}
