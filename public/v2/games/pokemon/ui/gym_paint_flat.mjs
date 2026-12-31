/**
 * Level floors for ui/gym_paint.mjs: a power house, a garden under a roof, nine rooms in a row, a dojo of mats, a house over a volcano, a maze of low
 * walls. No tile lies higher than another here; walls are drawn as they are seen from above and a little from the south, their tops and their fronts.
 * Everything is drawn from code, laid beside the originals; what stands on the floor (statues, cans, trees, machines) is a picture of theirs.
 */
import { besideCan, isGateOpen } from '../engine/gym_locks.mjs';
import { isSeen } from '../engine/gym_puzzle.mjs';
import { noise } from './road_paint.mjs';

const T = 16;
const box = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
const ball = (g, cx, cy, rx, ry, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.fill(); };
/** Boxes one in another, a pixel smaller each time. */
const nest = (g, x, y, w, h, tones) => tones.forEach((c, i) => { if (c) box(g, x + i, y + i, w - i * 2, h - i * 2, c); });
const key = (line, tones) => [...line].map((c) => tones[c]);

/** Is this quarter of the tile in the shade of a wall? */
const dusky = (q, lx, lz) => (q.dusk >> ((lz >> 3) * 2 + (lx >> 3))) & 1;
/** How far this pixel is from where the tiles of `letters` end, by side: `{ l, r, u, d }`, corners that jut in counted too (20 = nowhere near). */
function rim(lx, lz, q, letters) {
  const on = (dx, dz) => letters.includes(q.near(dx, dz));
  const [L, R, U, D] = [on(-1, 0), on(1, 0), on(0, -1), on(0, 1)];
  const out = { l: L ? 20 : lx, r: R ? 20 : 15 - lx, u: U ? 20 : lz, d: D ? 20 : 15 - lz };
  const corner = (a, b, x, z, side) => { if (a && b && !on(...x)) out[side] = Math.min(out[side], z); };
  corner(L, U, [-1, -1], Math.max(lx, lz), lx >= lz ? 'l' : 'u');
  corner(R, U, [1, -1], Math.max(15 - lx, lz), 15 - lx >= lz ? 'r' : 'u');
  corner(L, D, [-1, 1], Math.max(lx, 15 - lz), lx >= 15 - lz ? 'l' : 'd');
  corner(R, D, [1, 1], Math.max(15 - lx, 15 - lz), 15 - lx >= 15 - lz ? 'r' : 'd');
  return out;
}

/* ------------------------------------------------------------------ floors */

const ELECTRIC = key('0111122333445677775667756777773e', { 0: '#b4b4a4', 1: '#ffffff', 2: '#d5d5de', 3: '#b4b4f6', 4: '#a08c50', 5: '#bd9431', 6: '#deb441', 7: '#eec552', e: '#838383' });
ELECTRIC[30] = '#52526a';
const ARBOR = key('abbbcccadeffffffffffffffkkkkdbcca'.slice(0, 32), { a: '#735a62', b: '#f6bd73', c: '#bd7383', d: '#8b8b94', e: '#ded5f6', f: '#eeeeff', k: '#debdf6' });
const NINJA = key('ijjjjkkkkgljkkkkgljkkkkgljkkkigl', { i: '#9c8339', j: '#f6ee94', k: '#d5c56a', g: '#52526a', l: '#7b7b7b' });
const VOLCANO = key('efffegfeghiiiiiiiilllligfeeeejgg', { e: '#83c573', f: '#cdee73', g: '#5a735a', h: '#8b8b94', i: '#cdbdbd', j: '#52526a', l: '#b49cac' });
const GROUND = key('hiiihjkjklmmmmmmmmmnnnnihjkhjjkj', { h: '#b4b4a4', i: '#e6e6e6', j: '#7b7b7b', k: '#52526a', l: '#b47352', m: '#d59c7b', n: '#d59c7b' });
/** The row of a wall two tiles high: its lower half begins where the letter above is its own. */
const down = (q, lz, letter) => (q.near(0, -1) === letter ? 16 : 0) + lz;

/** An arrow of light pointing down, in a dark tile: which of its two parts is here (0 = none). `u` across, `v` along. */
function chevron(u, v) {
  const c = Math.abs(u - 7.5) - 0.5;
  for (const [part, w] of [[1, v], [2, v - 6]]) if (w >= 2 && w <= 7 && c <= 4 && c >= 5 - w && c <= 7 - w) return part;
  return 0;
}
const TURN = { '<': (x, z) => [z, 15 - x], '>': (x, z) => [z, x], '^': (x, z) => [x, 15 - z], v: (x, z) => [x, z] };

export const FLAT_FLOORS = {
  electric: {
    '.'(lx, lz, px, pz, q) {
      const [u, v] = [lx & 7, lz & 7];
      const [a, b, c] = dusky(q, lx, lz) ? ['#cdc57b', '#a4a462', '#bdb46a'] : ['#dede94', '#bdb46a', '#cdc57b'];
      return !u || u === 7 || !v || v === 7 ? a : u === 1 || v === 1 ? b : c;
    },
    W(lx, lz, px, pz, q) {
      const row = down(q, lz, 'W');
      return row > 6 && row < 10 && (px & 7) < 2 + (row - 7) ? '#838383' : ELECTRIC[row];
    },
    l(lx, lz, px, pz, q) { return lx < 6 ? ELECTRIC[down(q, lz, 'l')] : lx < 8 ? ['#838383', '#52526a'][lx - 6] : FLAT_FLOORS.electric['.'](lx, lz, px, pz, q); },
    r(lx, lz, px, pz, q) { return lx > 9 ? ELECTRIC[down(q, lz, 'r')] : lx > 7 ? ['#52526a', '#838383'][lx - 8] : FLAT_FLOORS.electric['.'](lx, lz, px, pz, q); },
    '(': (lx) => (lx < 10 ? null : lx === 10 || lx === 15 ? '#b4b4a4' : '#ffffff'),
    ')': (lx) => (lx > 5 ? null : !lx || lx === 5 ? '#b4b4a4' : '#ffffff'),
  },
  arbor: {
    g(lx, lz, px, pz, q) {
      const [a, b, c, d] = dusky(q, lx, lz) ? ['#31bdac', '#299c9c', '#297b7b', '#41e6bd'] : ['#41e6bd', '#31bdac', '#299c9c', '#41f6e6'];
      if ((q.x + q.z) % 2) {
        for (const [cx, cz] of [[5, 1], [1, 6], [9, 10]]) {
          const [x, z] = [Math.abs(lx - cx), Math.abs(lz - cz)];
          if (z === 1 ? x === 0 || x === 2 : !z && (x === 1 || x === 3)) return !z && x === 1 ? c : b;
        }
        return a;
      }
      return [[4, 1], [3, 6], [10, 10], [13, 13]].some(([x, z]) => (lx === x || lx === x + 1) && (lz === z || lz === z + 1)) || (lx === 1 && !lz) || (lx === 7 && lz === 8) ? d : a;
    },
    d(lx, lz, px, pz, q) {
      const e = rim(lx, lz, q, 'dO ');
      const far = Math.min(e.l, e.r, e.u);
      if (!e.d) return '#836a4a';
      if (far < 6) return far < 1 ? '#31bdac' : far < 2 ? (noise(px, pz) > 0.5 ? '#9c8341' : '#ac9c4a') : far < 4 ? '#836a4a' : '#cdb46a';
      const n = noise(px, pz);
      if (dusky(q, lx, lz)) return n > 0.95 ? '#decd62' : n < 0.05 ? '#ac9c6a' : '#cdb46a';
      return n > 0.96 ? '#e6de6a' : n < 0.035 ? '#cdb46a' : '#decd62';
    },
    W: (lx, lz, px, pz, q) => ARBOR[down(q, lz, 'W')],
    O(lx, lz, px, pz, q) {
      if (q.z === 18) return lx < 1 || lx > 14 ? '#52526a' : lz < 1 || lz === 11 ? '#8b8b94' : lz < 11 ? '#debdf6' : lz < 13 ? '#f6bd73' : '#bd7383';
      if (q.z === 0 && lz < 4) return lz ? '#f6bd73' : '#735a62';
      return !lx ? '#735a62' : lx === 15 ? '#52526a' : lx === 1 || lx === 14 ? '#bd7383' : '#f6bd73';
    },
  },
  psychic: {
    '.'(lx, lz, px, pz, q) {
      const [a, b, c] = dusky(q, lx, lz) ? ['#6a7bac', '#8394c5', '#7b7b83'] : ['#8394c5', '#9cace6', '#6a7bac'];
      const side = Math.min(lx, 15 - lx);
      if (!lz || !side) return a;
      const row = (lz - 1) % 5;
      if (row === 4) return side < 2 ? a : c;
      return side < 2 && !row ? a : side < 2 && row === 3 ? c : b;
    },
    W(lx, lz, px, pz, q) {
      const row = down(q, lz, 'W');
      const edge = !(px & 7) || (px & 7) === 7;
      if (row < 5) return edge && row % 4 === 0 ? '#decdff' : '#ffffff';
      if (row === 5) return '#decdff';
      if (row < 23) return edge ? '#b48bde' : '#cdacf6';
      if (row < 25 || row === 31 || edge) return row === 23 && [2, 3, 4, 5].includes(px & 7) ? '#b4ffc5' : '#7b7b83';
      return row < 27 ? '#ffe694' : '#f6a473';
    },
    P(lx, lz, px, pz, q) {
      if (!(q.z % 8) && lz < 12) return !lx ? '#94949c' : lx === 15 ? '#52526a' : lx === 14 || lz > 8 ? '#decdff' : '#ffffff';
      if (q.z > 21 && lx > 0 && lx < 15 && (lx < 5 || lx > 10)) return '#cdacf6';
      return key('ebbbgffffffbbbaf', { e: '#94949c', b: '#ffffff', g: '#c5bdd5', f: '#52526a', a: '#decdff' })[lx];
    },
  },
  ninja: {
    '.'(lx, lz, px, pz, q) {
      const dusk = dusky(q, lx, lz);
      if (!lx || !lz || lx === 15 || lz === 15) return dusk ? '#b48b7b' : '#cda49c';
      // Only who looks closely sees it: the corners of some mats are a little paler. Something stands on those.
      if (q.tile === 'x' && (lz === 1 || lz === 13) && (lx < 3 || lx > 12)) return dusk ? '#ffdec5' : '#ffeeee';
      const odd = (((lx - 1) >> 1) + ((lz - 1) >> 1)) % 2;
      if (odd) return dusk ? '#c59c94' : '#eeb4a4';
      return (lz - 1) % 2 ? (dusk ? '#ac8373' : '#c59c94') : dusk ? '#eeb4a4' : '#ffdec5';
    },
    W: (lx, lz, px, pz, q) => { const row = down(q, lz, 'W'); return row % 7 === 2 && row > 2 && row < 24 && lx > 3 && lx < 12 ? '#9c8339' : NINJA[row]; },
  },
  volcano: {
    '.'(lx, lz, px, pz, q) {
      const [a, b, c, d] = dusky(q, lx, lz) ? ['#52526a', '#6a5a52', '#947352', '#ac835a'] : ['#947352', '#ac835a', '#d5ac5a', '#e6b45a'];
      const [u, v] = [lx & 7, lz & 7];
      const [x, y] = [Math.min(u, 7 - u), Math.min(v, 7 - v)];
      if (!x || !y) return x + y < 2 ? a : b;
      return lx >> 3 === lz >> 3 && (u === 1 || v === 1) && u < 7 && v < 7 && !(u === 1 && v === 1) ? d : c;
    },
    W: (lx, lz, px, pz, q) => VOLCANO[down(q, lz, 'W')],
    T(lx, lz, px, pz, q) {
      const e = rim(lx, lz, q, 'T');
      const far = Math.min(e.l, e.r, e.u, e.d);
      if (!far) return e.l && e.u ? '#52526a' : '#5a735a';
      return far === 1 ? '#83c573' : '#cdee73';
    },
    F(lx, lz, px, pz, q) {
      if ((!lx && q.near(-1, 0) !== 'F') || (lx === 15 && q.near(1, 0) !== 'F')) return '#52526a';
      return key('mijhiiiiiiiihihj', { m: '#e6debd', i: '#cdbdbd', j: '#52526a', h: '#8b8b94' })[lz];
    },
  },
  ground: {
    '.'(lx, lz, px, pz, q) {
      if (TURN[q.tile]) {
        if (!lx || !lz || lx === 15 || lz === 15) return '#eeeeee';
        return ['#62627b', '#52de7b', '#83ffa4'][chevron(...TURN[q.tile](lx, lz))];
      }
      if (q.tile === 'o') {
        if (lx === 15 || lz === 15) return '#8b8b94';
        if (!lx || !lz) return '#ffffde';
        const [u, v] = [(lx - 2) % 4, (lz - 2) % 4];
        if (lx < 2 || lz < 2 || lx > 12 || lz > 12 || u === 3 || v === 3) return '#f6ee94';
        return u === 2 || v === 2 ? '#cdc56a' : '#ffffde';
      }
      const [a, b] = dusky(q, lx, lz) ? ['#8bbdb4', '#6a9c94'] : ['#b4ded5', '#8bbdb4'];
      if (lx > 4 && lz > 4 && lx < 12 && lz < 12) return b; // one stone as large as four
      return lx % 4 && lz % 4 ? b : a;
    },
    W(lx, lz, px, pz, q) {
      const row = down(q, lz, 'W');
      return row > 18 && row < 23 && Math.abs((lx & 7) - 3.5) <= row - 18.5 ? '#e6bd7b' : GROUND[row];
    },
    T(lx, lz, px, pz, q) {
      const { l, r, u, d } = rim(lx, lz, q, 'T');
      const [a, b] = [Math.min(l, u), Math.min(r, d)];
      if (Math.min(a, b) > 4) return '#b4b4a4';
      if (a <= b) return a ? ['', '#7b7b7b', '#b4b4a4', '#b4b4a4', '#7b7b7b'][a] : FLAT_FLOORS.ground['.'](lx, lz, px, pz, q);
      if (d <= r) return ['#52526a', '#7b7b7b', '#7b7b7b', '#b4b4a4', '#d5d5d5'][d];
      return ['#7b7b7b', '#52526a', '#b4b4a4', '#b4b4a4', '#d5d5d5'][r];
    },
    F(lx, lz, px, pz, q) {
      if (lx === 15 && q.near(1, 0) !== 'F') return '#52526a';
      if (!lx && q.near(-1, 0) !== 'F') return lz > 2 ? '#e6bd7b' : '#7b7b7b';
      return key('jjklmmmmmmmmmmkj', { j: '#7b7b7b', k: '#52526a', l: '#b47352', m: '#d59c7b' })[lz];
    },
  },
};
FLAT_FLOORS.arbor.f = FLAT_FLOORS.arbor.g;
FLAT_FLOORS.arbor.t = FLAT_FLOORS.arbor.g;
FLAT_FLOORS.ninja.x = FLAT_FLOORS.ninja['.'];

const NAMES = Object.keys(FLAT_FLOORS);
const each = (value) => Object.fromEntries(NAMES.map((name) => [name, value]));
export const FLAT_WALLS = each(() => '#16161c');
export const FLAT_BACKS = each([0, () => '#000000']);
export const FLAT_VOID = { electric: '#17171d', arbor: '#1d1a20', psychic: '#1b1c2a', ninja: '#201a1c', volcano: '#1d1b1f', ground: '#181b1d' };
/** Letters of the floors that one of the original's things stands on. */
export const FLAT_STANDS = { arbor: { t: 'tree', f: 'flower' } };
export const isFlat = (theme) => NAMES.includes(theme);

/* ------------------------------------------------------------------ what never moves */

/** The sign of the Gym over the middle of its back wall. */
function sign(g, x, y, [ring, body, light]) {
  box(g, x - 4, y - 8, 9, 6, '#dedee6'); box(g, x - 5, y - 8, 1, 6, '#8b8b94'); box(g, x + 5, y - 8, 1, 6, '#8b8b94');
  ball(g, x + 0.5, y + 0.5, 5.4, 5.4, ring); ball(g, x + 0.5, y + 0.5, 4, 4, body); ball(g, x - 0.4, y - 0.6, 1.8, 1.8, light);
}
/** A coil on the wall, `w` wide. */
function coil(g, x, y) {
  box(g, x, y + 5, 24, 5, '#52526a'); box(g, x + 1, y + 6, 22, 3, '#94a4b4');
  box(g, x + 4, y, 16, 15, '#52526a'); box(g, x + 5, y + 1, 14, 13, '#7b7b83');
  for (let u = 5; u < 19; u += 3) box(g, x + u, y + 1, 2, 13, u % 2 ? '#d5e0ee' : '#acbdcd');
}
const TRIMS = {
  electric(g, at) {
    for (const x of [20, 132]) coil(g, x, at(12));
    for (const x of [4, 148]) coil(g, x, at(107));
    for (const x of [48, 112]) { // the pillars beside the leader
      box(g, x, at(16), 16, 39, '#52526a');
      for (let u = 1; u < 15; u += 1) box(g, x + u, at(17), 1, 28, u % 5 === 0 ? '#838383' : u % 5 === 4 ? '#b4b4a4' : '#ffffff');
      box(g, x + 1, at(45), 14, 6, '#eec552'); box(g, x + 1, at(45), 14, 1, '#bd9431'); box(g, x + 1, at(50), 14, 4, '#7b94c5');
      box(g, x + 1, at(54), 14, 1, '#526a9c');
    }
    box(g, 66, at(27), 44, 24, '#52526a'); box(g, 67, at(28), 42, 21, '#ffffb4');
    for (let y = 0; y < 21; y += 1) for (let x = 0; x < 42; x += 1) if ((x + Math.floor(y / 7) * 5) % 14 === 0 || (y % 7 === 6 && (x + Math.floor(y / 7) * 5) % 14 < 8)) { box(g, 67 + x, at(28) + y, 1, 1, '#bdbd73'); box(g, 68 + x, at(28) + y, x < 41 ? 1 : 0, 1, '#ffffff'); }
    box(g, 66, at(49), 44, 1, '#eedea4'); box(g, 66, at(50), 44, 1, '#838383');
    for (const x of [32, 128]) { // what feeds the beams
      box(g, x, at(108), 16, 28, '#52526a'); box(g, x + 1, at(109), 14, 9, '#eef0ff'); box(g, x + 1, at(118), 14, 17, '#acbdcd');
      for (const u of [3, 11]) { box(g, x + u, at(105), 2, 8, '#94a4b4'); box(g, x + u, at(109), 2, 3, '#d84838'); }
      for (const u of [2, 9]) ball(g, x + u + 2.5, at(121), 2.4, 1.6, '#ffde62');
      for (let u = 1; u < 15; u += 1) box(g, x + u, at(125), 1, 3, (u >> 1) % 2 ? '#52526a' : '#deb441');
      for (let u = 2; u < 14; u += 2) box(g, x + u, at(130), 1, 4, '#52526a');
    }
    sign(g, 87, at(9), ['#838383', '#f6bd31', '#fff6a4']);
  },
  arbor(g, at) {
    for (const x of [65, 81, 113, 129]) {
      box(g, x, at(11), 14, 16, '#52526a'); box(g, x + 1, at(10), 12, 16, '#52526a');
      box(g, x + 1, at(12), 12, 7, '#6ac5ff'); box(g, x + 1, at(20), 12, 6, '#7b9cf6');
      for (let u = 0; u < 5; u += 1) { box(g, x + 2 + u, at(17 - u), 2, 1, '#9ce6ff'); box(g, x + 8, at(17), 3, 1, '#9ce6ff'); }
      box(g, x + 7, at(11), 1, 15, '#52526a');
    }
    sign(g, 104, at(9), ['#735a62', '#7b9cf6', '#ffe673']);
  },
  psychic(g, at) {
    for (const r of [0, 8, 16]) for (const c of [0, 10, 20]) for (const x of [1, 7]) {
      const [px, y] = [(c + x) * T, at(r * T)];
      box(g, px, y, 16, 32, '#94949c'); box(g, px + 1, y, 14, 32, '#decdff'); box(g, px + 2, y, 12, 6, '#ffffff'); box(g, px + 3, y + 7, 10, 25, '#cdacf6');
      box(g, px + 7, y + 6, 2, 24, '#7b7b83'); box(g, px + 7, y + 16, 2, 7, '#41cd52'); box(g, px + 7, y + 18, 2, 3, '#b4ffc5');
      box(g, px + 1, y + 30, 14, 1, '#ffffff'); box(g, px + 1, y + 31, 14, 3, '#cdacf6'); box(g, px + 2, y + 34, 12, 1, '#94949c');
    }
    for (const [row, count, dx] of [[0, 4, 0], [1, 3, 8]]) for (let i = 0; i < count; i += 1) { // the rug of the leader
      const [cx, cy] = [208 + dx + i * 16, at(180) + row * 8];
      for (const [rad, tone] of [[8, '#52526a'], [7, '#e68be6'], [4, '#b47b94'], [3, '#ffdeff']]) for (let y = -rad; y < rad; y += 1) { const w = rad - Math.abs(y + 0.5); box(g, cx - w, cy + y, w * 2, 1, tone); }
      if (!row) for (let y = 1; y < 7; y += 1) box(g, cx + y - 1, cy - 7 + y - 1, 2, 1, '#ffffff');
    }
    sign(g, 231, at(136), ['#7b7b83', '#f6a473', '#ffe694']);
  },
  ninja(g, at) {
    for (const x of [21, 85, 133, 197]) {
      nest(g, x, at(8), 22, 13, ['#9c8339', '#f6ee94']);
      for (let u = 2; u < 20; u += 1) box(g, x + u, at(10), 1, 9, u % 4 === 1 ? '#9c8339' : u % 4 === 2 ? '#dee6ff' : '#73acde');
    }
    for (const x of [0, 3, 11, 14]) {
      const px = x * T;
      box(g, px + 3, at(5), 10, 26, '#52526a'); box(g, px + 4, at(5), 8, 26, '#398373'); box(g, px + 6, at(5), 4, 26, '#296a52');
      for (const [y, h] of [[4, 6], [28, 6]]) { box(g, px + 2, at(y), 12, h, '#9c8339'); box(g, px + 3, at(y), 10, h - 1, '#d5c56a'); box(g, px + 4, at(y), 4, h - 2, '#f6ee94'); }
      box(g, px + 4, at(34), 8, 2, '#7b7b7b');
    }
    // The stage of the leader: eight sides, studs round it.
    const slab = (r, tone) => { for (let y = -r; y < r; y += 1) { const cut = Math.max(0, Math.abs(y + 0.5) - r + 6); box(g, 120 - r + cut, at(217) + y, (r - cut) * 2, 1, tone); } };
    slab(21, '#838383'); slab(20, '#b4b4a4'); slab(19, '#52526a'); slab(18, '#838383');
    for (let a = -12; a <= 12; a += 8) for (const [x, y] of [[a, -17], [a, 15], [-17, a], [15, a]]) box(g, 120 + x, at(217) + y, 2, 2, '#b4b4a4');
    slab(15, '#ffc562');
    sign(g, 119, at(9), ['#52526a', '#d59c9c', '#ffe6de']);
  },
  volcano(g, at) {
    const pipe = key('jwnooooppppooooonwj', { j: '#52526a', w: '#7b62ff', n: '#9483b4', o: '#cdbde6', p: '#f6f6ff' });
    for (let y = 9; y < 328; y += 1) {
      const cap = y < 15 ? Math.max(0, 14 - y) : 0;
      pipe.forEach((tone, u) => { if (u >= cap && u < 19 - cap) box(g, 174 + u, at(y), 1, 1, y === 327 ? '#52526a' : tone); });
      if (y % 16 < 4 && y > 20) for (const u of [3 + (y % 16), 15 - (y % 16)]) box(g, 174 + u, at(y), 2, 1, '#9483b4');
    }
    nest(g, 67, at(59), 42, 27, ['#52526a', '#e694ff', '#a45aac']);
    for (let y = 0; y < 21; y += 1) for (let x = 0; x < 36; x += 1) if (Math.abs((x % 9) - 4) + Math.abs((y % 7) - 3) === 3 || x % 9 === 4) box(g, 70 + x, at(62) + y, 1, 1, '#c573cd');
    sign(g, 87, at(9), ['#5a735a', '#f6732a', '#ffd552']);
  },
  ground(g, at) {
    box(g, 19, at(29), 42, 24, '#52526a'); box(g, 20, at(28), 40, 24, '#8b8b94'); box(g, 20, at(40), 40, 11, '#c5bdd5'); box(g, 23, at(29), 34, 20, '#dee673');
    for (let y = 0; y < 20; y += 1) for (let x = 0; x < 34; x += 1) if (y < 11 ? (x + y) % 7 === 0 : (x + y) % 9 === 0) box(g, 23 + x, at(29) + y, 1, 1, y < 11 ? '#8b8b52' : '#f6f6c0'); else if (y < 11) box(g, 23 + x, at(29) + y, 1, 1, '#bdc552');
    box(g, 20, at(51), 40, 2, '#8b8b94');
    sign(g, 39, at(9), ['#52526a', '#8bbdb4', '#e6ffff']);
  },
};
/** The things on the walls, the rug of the leader and the mat at the door. `at(y)` = the row of the picture a row of the floor lies on. */
export function trimFlat(g, def, at) {
  TRIMS[def.theme](g, at);
  const [cx, y] = [def.start.x * T + 8, at(def.start.z * T)];
  box(g, cx - 13, y + 4, 26, 16, '#7b7b7b'); box(g, cx - 12, y + 5, 24, 14, '#dee6e6'); box(g, cx - 11, y + 6, 22, 12, '#5294c5');
  for (const v of [13, 15, 16]) box(g, cx - 11, y + v, 22, 1, '#9cd5ff');
}

/* ------------------------------------------------------------------ what changes */

/** A panel that leads somewhere else. One that was used shines in gold. */
function panel(g, x, y, known, lit) {
  nest(g, x, y, 16, 16, ['#52526a', '#ffffff', '#52526a', known ? '#f0b030' : '#62c5ee', known ? '#fff0b0' : '#cdf6ff']);
  nest(g, x + 5, y + 5, 6, 6, ['#52526a', known ? '#f0b030' : '#62c5ee', lit ? '#ffffff' : known ? '#fff0b0' : '#cdf6ff']);
}
/** A beam of light between the two machines, `k` = how strong. */
function beam(g, y, k, tick) {
  if (k <= 0) return;
  g.globalAlpha = k;
  box(g, 59, y - 2, 58, 6, 'rgba(172,255,230,.4)'); box(g, 58, y - 1, 60, 4, '#20b4e6'); box(g, 58, y, 60, 2, '#e6ffff');
  for (const x of [62, 114]) for (const [w, h, tone] of [[11 - tick, 3, '#20b4e6'], [3, 11 - tick, '#20b4e6'], [7, 7, '#5ce6f6'], [9, 1, '#ffffff'], [1, 9, '#ffffff'], [3, 3, '#ffffff']]) box(g, x - w / 2 + 0.5, y + 1 - h / 2 + 0.5, w, h, tone);
  g.globalAlpha = 1;
}
/** A door: two leaves beside each other, or one seen from its edge where it closes a way from left to right. `k` = how much of it is up. */
function gate(g, tiles, yOf, k) {
  if (k <= 0) return;
  const [[x, z]] = tiles;
  if (tiles.every(([a]) => a === x)) {
    const [top, h] = [yOf((z - 1) * T) + 1, Math.round(46 * k)];
    box(g, x * T + 3, top, 10, h, '#7b524a'); box(g, x * T + 4, top + 1, 8, Math.max(0, h - 16), '#ff8b4a');
    if (h > 17) { box(g, x * T + 4, top + h - 15, 8, 14, '#b49cac'); for (let y = 3; y < 10; y += 3) box(g, x * T + 4, top + h - 15 + y, 8, 1, '#cdbdbd'); box(g, x * T + 4, top + h - 4, 8, 3, '#b46262'); }
    return;
  }
  for (const [a, b] of tiles) {
    const [px, foot, h] = [a * T, yOf(b * T) + 14, Math.round(21 * k)];
    box(g, px, foot - h, 16, h, '#52526a');
    box(g, px + 1, foot - h, 14, Math.min(h, 6), '#ff8b4a'); if (h > 7) box(g, px + 1, foot - h + 6, 14, 2, '#b46262');
    for (let y = 9; y < h - 1; y += 1) box(g, px + 1, foot - h + y, 14, 1, h - y < 4 ? '#b46262' : y % 2 ? '#b49cac' : '#cdbdbd');
  }
}
/** A wall that was found: a pane of something like glass over the tile, `flash` = how brightly it still rings (1 = just now). */
function pane(g, x, y, flash) {
  box(g, x, y, 16, 16, `rgba(126,214,255,${0.42 + flash * 0.4})`);
  box(g, x, y, 16, 1, '#e6fbff'); box(g, x, y, 1, 16, '#e6fbff'); box(g, x, y + 15, 16, 1, '#4a86b4'); box(g, x + 15, y, 1, 16, '#4a86b4');
  for (let u = 0; u < 6; u += 1) { box(g, x + 3 + u, y + 9 - u, 2, 1, 'rgba(255,255,255,.85)'); if (u < 4) box(g, x + 8 + u, y + 12 - u, 1, 1, 'rgba(255,255,255,.7)'); }
  if (flash > 0) box(g, x, y, 16, 16, `rgba(255,255,255,${flash * 0.75})`);
}

/** On the floor under everybody. `s` is the scene of ui/gym_puzzle.mjs, `yOf(pz)` the row a depth is drawn on. */
export function flatMoves(g, def, s, yOf) {
  const { board } = s;
  for (const [x, z] of def.warps || []) panel(g, x * T, yOf(z * T), isSeen(board, x, z), (s.tick + x + z) % 2);
  if (def.cans) [0, 1].forEach((i) => beam(g, yOf(i ? 115 : 107), board.locks > i ? 0 : s.beam?.i === i ? 1 - s.beam.t : 1, s.tick % 2));
  else (def.gates || []).forEach((tiles, i) => gate(g, tiles, yOf, s.gate?.i === i ? 1 - s.gate.t : isGateOpen(def, board, i, s.beaten) ? 0 : 1));
  if (def.kind === 'invisible_walls') for (const no of board.seen) { const [x, z] = [no % 128, Math.floor(no / 128)]; pane(g, x * T, yOf(z * T), s.glass?.x === x && s.glass.z === z ? 1 - s.glass.t : 0); }
}
/** What stands on the floor and changes: `{ px, pz, name, look }`, `look` = the picture in its row, a light on it. */
export function flatStands(def, s) {
  const { board } = s;
  const has = (mask, i) => Boolean(((mask || 0) >> i) & 1);
  const near = board.locks === 1 ? besideCan(def, board.cans[0]) : [];
  return [
    ...(def.cans || []).map(([x, z], i) => ({ px: x * T + 8, pz: z * T + 14, name: 'can', dull: !board.locks && has(board.tried, i), lamp: board.locks === 2 ? board.cans.includes(i) : board.locks === 1 && board.cans[0] === i, near: near.includes(i) })),
    ...(def.cut || []).flatMap(([x, z], i) => (has(board.cut, i) && s.cutting?.i !== i ? [] : [{ px: x * T + 8, pz: z * T + 14, name: 'cut_tree', step: s.cutting?.i === i ? Math.min(3, Math.floor(s.cutting.t * 4)) : 0 }])),
  ];
}
