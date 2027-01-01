/**
 * Level floors for ui/gym_paint.mjs: a power house, a garden under a roof, nine rooms in a row, a dojo of mats, a house over a volcano, a maze of low
 * walls, and eight halls more (engine/gym_floors.mjs). No tile lies higher than another here; walls are drawn as they are seen from above and a little from the south, their tops and their fronts.
 * Everything is drawn from code, laid beside the originals; what stands on the floor (statues, cans, trees, machines) is a picture of theirs.
 */
import { arrowAt, iceAt, isFenced, lightAt, shutTone, turnedBy } from '../engine/gym_floors.mjs';
import { besideCan, isGateOpen } from '../engine/gym_locks.mjs';
import { isSeen, roomOf } from '../engine/gym_puzzle.mjs';
import { gymKindOf } from '../engine/gym_registry.mjs';
import { glowAt } from '../engine/gym_route.mjs';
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

/* ------------------------------------------------------------------ eight halls more: tops of walls and one tile of their front */

/** Slabs of 16 pixels in two tones: `bright`, `dusk` = `[line, light edge, one, other]`. */
const slabs = (bright, dusk) => (lx, lz, px, pz, q) => {
  const [line, light, a, b] = dusky(q, lx, lz) ? dusk : bright;
  return !lx || !lz ? line : lx === 1 || lz === 1 ? light : (q.x + q.z) % 2 ? a : b;
};
/** Boards from left to right, eight pixels each. */
const boards = (bright, dusk) => (lx, lz, px, pz, q) => {
  const [line, light, a, b] = dusky(q, lx, lz) ? dusk : bright;
  const row = pz >> 3;
  const u = (px + row * 13) % 40;
  if (!(pz & 7) || !u) return line;
  return (pz & 7) === 1 ? light : noise(row, Math.floor((px + row * 13) / 40)) > 0.5 ? a : b;
};
/** A stand for one (`P` of the tiles): whoever the player meets there stands on it, nobody else ever does. `[edge, side, light, top]` over the floor round it. */
const podium = (floor, [edge, side, light, top] = ['#383848', '#8c8ca0', '#ffffff', '#d4d4e0']) => (lx, lz, px, pz, q) => {
  const e = Math.min(lx, 15 - lx, lz, 15 - lz);
  if (!e && (lx === 0 || lx === 15) && (lz === 0 || lz === 15)) return floor(lx, lz, px, pz, q);
  return !e ? edge : lz > 11 ? side : e === 1 ? light : top;
};
/** `top` = `[edge, rim, body, speck]`, `front` = its sixteen rows, or a painter of them. */
const hall = ({ floor, top: [edge, pale, body, speck], front, ...more }) => ({
  '.': floor,
  T(lx, lz, px, pz, q) {
    const e = rim(lx, lz, q, 'T ');
    const far = Math.min(e.l, e.r, e.u, e.d);
    return !far ? edge : far === 1 ? pale : noise(px >> 1, pz >> 1) > 0.93 ? speck : body;
  },
  F(lx, lz, px, pz, q) {
    if ((!lx && !'FTn '.includes(q.near(-1, 0))) || (lx === 15 && !'FTn '.includes(q.near(1, 0)))) return edge;
    return typeof front === 'function' ? front(lx, lz, px, pz, q) : front[lz];
  },
  P: podium(floor),
  ...more,
});
/** Steps up a wall, two tiles of them. */
const stair = ([edge, light, a, b]) => (lx, lz) => (!lx || lx === 15 ? edge : [light, a, a, b][lz & 3]);
/** The rail round a floor among the leaves: a rope over posts where the boards end. */
const railed = (floor) => (lx, lz, px, pz, q) => {
  const e = rim(lx, lz, q, '. ');
  const far = Math.min(e.l, e.r, e.u, e.d);
  if (far < 3) return (Math.min(e.l, e.r) < 3 && (pz & 7) > 5) || (Math.min(e.u, e.d) < 3 && (px & 7) > 5) ? '#6a4424' : ['#6a4424', '#e6c48c', '#a87444'][far];
  return floor(lx, lz, px, pz, q);
};
const space = (lx, lz, px, pz, q) => {
  const n = noise(px, pz);
  if (n > 0.991) return '#fff6c4';
  if (n > 0.978) return '#7c8ce0';
  return !lx || !lz ? '#2c3470' : (q.x + q.z) % 2 ? '#20265a' : '#242b64';
};
/** A stone that floats among the stars, its arrow in light; `glow` = the light it has. */
function flowStone(lx, lz, arrow, [body, dim, glow]) {
  const e = Math.min(lx, 15 - lx, lz, 15 - lz);
  if (!e) return '#141a44';
  if (e === 1) return lz === 14 || lx === 14 ? '#3a4490' : '#98a8f4';
  if (!arrow) return (lx === 7 || lx === 8) && (lz === 7 || lz === 8) ? glow : (lx + lz) % 4 ? body : dim;
  return [body, dim, glow][chevron(...TURN[arrow](lx, lz))];
}
const FLOW = ['#46529c', '#a8b4ff', '#fff4b0'];
const flowing = (lx, lz, px, pz, q) => flowStone(lx, lz, TURN[q.tile] ? q.tile : '', FLOW);
/** A tile of ice: `thin` it is clear, `cracked` it is pale with dark lines through it, `firm` it is thick and dull. */
const CRACKS = [[8, 1], [7, 2], [7, 3], [8, 4], [9, 5], [8, 6], [7, 7], [6, 8], [5, 9], [4, 9], [3, 10], [2, 11], [8, 8], [9, 9], [10, 9], [11, 10], [12, 11], [13, 12], [7, 9], [7, 10], [8, 11], [8, 12], [7, 13], [10, 5], [11, 4], [12, 4], [13, 3], [5, 6], [4, 5], [3, 5], [2, 4]];
function iceTile(lx, lz, like) {
  const e = Math.min(lx, 15 - lx, lz, 15 - lz);
  if (like === 'firm') return !e ? '#8cb0c8' : (lx * 3 + lz * 5) % 11 ? '#d4e6ee' : '#e8f4f8';
  if (like === 'cracked') return CRACKS.some(([x, z]) => x === lx && z === lz) ? '#1c4c88' : !e ? '#4c80b0' : '#8cbce0';
  const s = lx + lz;
  return !e ? '#58a8dc' : e === 1 ? '#c8f4ff' : (s > 10 && s < 13) || s === 15 ? '#ecffff' : '#84d4f8';
}

Object.assign(FLAT_FLOORS, {
  museum: hall({
    floor: slabs(['#a8906c', '#f4e8cc', '#dcc8a0', '#d0ba90'], ['#8c7454', '#d0bc94', '#b8a47c', '#ac9670']),
    top: ['#483428', '#b89468', '#94704c', '#a88058'],
    front: (lx, lz, px) => ['#483428', '#d8b484', '#c49c6c', '#b88c5c', '#8c6444', '#c49c6c', '#b88c5c', '#b88c5c', '#8c6444', '#7c5438', '#b88c5c', '#a87c50', '#8c6444', '#7c5438', '#5c3c2c', '#483428'][(lz + (noise(px >> 2, 3) > 0.6 && lz > 3 && lz < 12 ? 1 : 0)) & 15],
  }),
  gymnasium: hall({
    floor: boards(['#8c5c30', '#f0c888', '#dcac68', '#d4a05c'], ['#6c4424', '#c49c64', '#b08450', '#a87c48']),
    top: ['#28202c', '#847088', '#5c4c64', '#685870'],
    front: key('0112222232222340', { 0: '#28202c', 1: '#c8b4c4', 2: '#9c849c', 3: '#c04848', 4: '#5c4c64' }),
  }),
  power: hall({
    floor(lx, lz, px, pz, q) {
      const [line, light, a, stud] = dusky(q, lx, lz) ? ['#8c8c6c', '#b8b88c', '#a8a87c', '#7c7c60'] : ['#acac84', '#f0f0bc', '#dcdca4', '#98986c'];
      if (!lx || !lz) return line;
      return (lx === 3 || lx === 13) && (lz === 3 || lz === 13) ? stud : lx === 1 || lz === 1 ? light : a;
    },
    top: ['#303848', '#a8b8cc', '#74869c', '#8496ac'],
    front: (lx, lz, px) => (lz > 4 && lz < 8 ? ((px >> 2) + (lz >> 1)) % 4 < 2 ? '#f4d040' : '#303848' : key('0122200012222230', { 0: '#303848', 1: '#e4ecf4', 2: '#a8b8cc', 3: '#74869c' })[lz]),
  }),
  spa: hall({
    floor(lx, lz, px, pz, q) {
      const n = noise(px, pz);
      const low = q.room === 'b1';
      const [a, b, c] = low ? ['#a07c5c', '#8c6a4c', '#b48c68'] : dusky(q, lx, lz) ? ['#c8a474', '#b49064', '#d4b484'] : ['#ecd09c', '#dcbc84', '#f8e4b8'];
      return n > 0.93 ? c : n < 0.08 || (!((pz + (px >> 4) * 3) % 8) && n < 0.4) ? b : a;
    },
    top: ['#4c2c24', '#c4805c', '#9c5840', '#ac684c'],
    front: (lx, lz, px) => (lz === 0 || lz === 15 ? '#4c2c24' : lz < 3 ? '#e0a478' : lz > 12 ? '#6c3c2c' : (px & 7) === 0 ? '#8c5038' : (px & 7) === 1 ? '#dc9c70' : '#c07c58'),
  }),
  chambers: hall({
    floor: slabs(['#8ca89c', '#f4faf4', '#dcecdc', '#c4dccc'], ['#70887c', '#ccdcd0', '#b0c8b8', '#a0b8a8']),
    top: ['#304440', '#a0c0ac', '#6c9484', '#7ca494'],
    front: key('0112233333333450', { 0: '#304440', 1: '#fffbe8', 2: '#e8dcb8', 3: '#f4ecd0', 4: '#a87848', 5: '#7c5430' }),
  }),
  treetop: hall({
    floor: railed(boards(['#8c6034', '#e4bc80', '#cc9c60', '#c09054'], ['#6c4828', '#b89464', '#a47c4c', '#987044'])),
    top: ['#1c4c2c', '#64b454', '#3c8c40', '#4ca048'],
    front: (lx, lz, px, pz) => (!lz || lz === 15 ? '#143c24' : noise(px >> 1, pz >> 1) > 0.7 ? '#4ca048' : lz < 5 ? '#3c8c40' : '#28683a'),
  }),
  starlight: hall({
    floor: space,
    top: ['#10143c', '#c0a8f8', '#6c5cb8', '#8c7cd8'],
    front: key('0112223333333340', { 0: '#10143c', 1: '#ece0ff', 2: '#a894e8', 3: '#7c68c8', 4: '#4c3c94' }),
    '<': flowing, '>': flowing, '^': flowing, v: flowing, '+': flowing,
  }),
  thin_ice: hall({
    floor: slabs(['#6c98b8', '#f0fcff', '#c8e4f0', '#b8d8e8'], ['#547c9c', '#c4dcec', '#a0c4d8', '#94b8d0']),
    top: ['#24486c', '#e8fcff', '#a0d0ec', '#c0e4f8'],
    front: (lx, lz, px) => (!lz || lz === 15 ? '#24486c' : lz === 1 ? '#f4ffff' : lz > 6 + noise(px >> 1, 7) * 7 ? '#4888b8' : (px & 7) === 2 ? '#d8f4ff' : '#88c4e8'),
    k: (lx, lz) => iceTile(lx, lz, 'thin'),
    y: stair(['#24486c', '#ffffff', '#c8e4f0', '#7cacc8']),
    s: stair(['#24486c', '#d8ecf4', '#a0c4d8', '#5c8cac']),
  }),
  // A catwalk between two dark rows of seats: bright slabs, lamps along both edges, heads that look up.
  runway: hall({
    floor: slabs(['#b8a4d0', '#ffffff', '#f4ecfc', '#e6daf4'], ['#8c7ca8', '#d8ccec', '#c8bcdc', '#bcacd4']),
    top: ['#14101f', '#4c4068', '#2c2440', '#3a3054'],
    front: (lx, lz, px) => (!lz || lz === 15 ? '#14101f' : lz === 1 ? '#8c78b4' : lz > 12 ? '#2c2440' : (px & 15) < 2 ? '#3a3054' : (px & 15) < 4 ? '#8468b0' : '#5c4c84'),
    a: (lx, lz) => (lx === 0 || lx === 15 ? '#14101f' : Math.hypot(lx - 7.5, (lz & 7) - 3.5) < 2 ? '#fff4b0' : Math.hypot(lx - 7.5, (lz & 7) - 3.5) < 3.2 ? '#f0b838' : lx < 3 || lx > 12 ? '#6c5c94' : '#3a3054'),
    c(lx, lz, px, pz, q) {
      const n = noise(q.x * 3, q.z * 5);
      const [u, v] = [lx - 7.5, lz - 6];
      if (Math.hypot(u, v) < 3.6) return v < -0.5 || Math.abs(u) > 2.6 ? ['#54403c', '#2c2838', '#8c6c3c', '#6c4448'][Math.floor(n * 4)] : '#d8ac90';
      if (lz > 8 && lz < 14 && Math.abs(u) < 5.4 - (lz === 9 ? 1.6 : 0)) return ['#8c4c64', '#4c6494', '#5c7c58', '#94743c', '#6c5494'][Math.floor(n * 97) % 5];
      return lz > 13 ? '#14101f' : lz < 2 ? '#3c3454' : '#241d36';
    },
  }),
});
FLAT_FLOORS.power.p = FLAT_FLOORS.power['.'];
FLAT_FLOORS.chambers.n = FLAT_FLOORS.chambers.F;
/** The hall of each of those kinds. Their names in the data are those of the game. */
const HALLS = { museum_paths: 'museum', lit_floor: 'gymnasium', colour_fences: 'power', floor_holes: 'spa', ability_doors: 'chambers', turnstiles: 'treetop', arrow_switches: 'starlight', thin_ice: 'thin_ice', runway: 'runway' };
/** A theme may name a hall of its own (`runway`: the same kind as the dojo in the dark, a place of its own). */
export const hallOf = (def) => gymKindOf(def.kind)?.hallOf?.(def) ?? (HALLS[def.theme] || HALLS[def.kind] || '');

const NAMES = Object.keys(FLAT_FLOORS);
const each = (value) => Object.fromEntries(NAMES.map((name) => [name, value]));
export const FLAT_WALLS = each(() => '#16161c');
export const FLAT_BACKS = each([0, () => '#000000']);
export const FLAT_VOID = { electric: '#17171d', arbor: '#1d1a20', psychic: '#1b1c2a', ninja: '#201a1c', volcano: '#1d1b1f', ground: '#181b1d',
  museum: '#2c2018', gymnasium: '#141018', power: '#1c222c', spa: '#2c1814', chambers: '#1a2422', treetop: '#12301c', starlight: '#0c1030', thin_ice: '#142c44', runway: '#0e0a18' };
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
export function trimFlat(g, def, at, room) {
  const own = gymKindOf(def.kind);
  if (own?.trimFlat) { own.trimFlat(g, def, at, room); return; }
  if (hallOf(def)) { trimHall(g, def, at, room); return; }
  TRIMS[def.theme](g, at);
  const [cx, y] = [def.start.x * T + 8, at(def.start.z * T)];
  box(g, cx - 13, y + 4, 26, 16, '#7b7b7b'); box(g, cx - 12, y + 5, 24, 14, '#dee6e6'); box(g, cx - 11, y + 6, 22, 12, '#5294c5');
  for (const v of [13, 15, 16]) box(g, cx - 11, y + v, 22, 1, '#9cd5ff');
}

const mat = (g, cx, y) => {
  box(g, cx - 14, y + 2, 28, 14, '#40302c'); box(g, cx - 13, y + 3, 26, 12, '#f4ecdc'); box(g, cx - 12, y + 4, 24, 10, '#c84448');
  for (let v = 0; v < 4; v += 1) box(g, cx - 4 + v, y + 7 + v, 8 - v * 2, 1, '#fff4e0');
};
const FOSSILS = [
  (g) => { for (const a of [-3, 0, 3]) { box(g, 7 + a, 3, 2, 6 - Math.abs(a) / 3, '#6c5c4c'); box(g, 7 + a + Math.sign(a), 2, 1, 2, '#6c5c4c'); } ball(g, 8, 10, 4, 2.6, '#6c5c4c'); ball(g, 7.4, 9.4, 1.6, 0.8, '#b8a890'); },
  (g) => { box(g, 7, 6, 2, 7, '#6c5c4c'); for (const [x, y] of [[4, 11], [10, 11], [3, 13], [11, 13], [5, 3], [9, 3], [7, 2]]) box(g, x, y, 2, 2, '#6c5c4c'); ball(g, 8, 6, 3.4, 2.4, '#8c7860'); },
  (g) => { ball(g, 8, 8, 5, 5, '#6c5c4c'); ball(g, 8.6, 8.2, 3.4, 3.4, '#b8a890'); ball(g, 8.2, 8.6, 2, 2, '#6c5c4c'); box(g, 8, 8, 1, 1, '#f0e4cc'); },
  (g) => { ball(g, 8, 7, 5.4, 4, '#6c5c4c'); ball(g, 8, 6.4, 3.8, 2.4, '#9c8870'); box(g, 7, 9, 2, 5, '#6c5c4c'); box(g, 5, 6, 1, 1, '#2c1c14'); box(g, 10, 6, 1, 1, '#2c1c14'); },
  (g) => { ball(g, 8, 8, 4.6, 5.4, '#a85c10'); ball(g, 8, 7.6, 3.6, 4.4, '#f8b030'); ball(g, 6.8, 6, 1.4, 1.8, '#ffe890'); box(g, 8, 8, 2, 2, '#6c3408'); },
  (g) => { ball(g, 8, 9, 5, 4, '#4c4c5c'); ball(g, 8, 8.4, 4, 3, '#8c8c9c'); box(g, 4, 4, 3, 4, '#d84848'); box(g, 9, 4, 3, 4, '#4c78d8'); box(g, 4, 3, 3, 1, '#f4f4f8'); box(g, 9, 3, 3, 1, '#f4f4f8'); },
];
/** The mark of the Gym on the wall behind the leader: ring, body, light. */
const CREST = { museum: ['#483428', '#c89c5c', '#fff0c8'], gymnasium: ['#28202c', '#e87838', '#ffe0a8'], power: ['#303848', '#f4c828', '#fff8b0'], spa: ['#4c2c24', '#f05828', '#ffd880'], treetop: ['#143c24', '#78c0f0', '#f0fcff'], starlight: ['#10143c', '#f070b8', '#ffe0f4'], thin_ice: ['#24486c', '#3890e0', '#e0fcff'], runway: ['#3c3000', '#f8d020', '#fffbd0'], cocoons: ['#2c3c18', '#a8c838', '#f4ffc8'] };
const RUG = { museum: ['#483428', '#d8b070', '#8c4438', '#a85448'], gymnasium: ['#28202c', '#f0b050', '#c84c38', '#dc6448'], power: ['#303848', '#f4d040', '#4c6ca4', '#6484bc'], spa: ['#4c2c24', '#f8c070', '#b83c28', '#d05438'], chambers: ['#304440', '#f0dca0', '#4c7c6c', '#5c9080'], treetop: ['#4c3018', '#e8f0a8', '#4c94c8', '#68acdc'], starlight: ['#10143c', '#f8d870', '#8c50b0', '#a868cc'], thin_ice: ['#24486c', '#f0fcff', '#4888c8', '#60a0dc'], runway: ['#14101f', '#f8d020', '#3c3454', '#54487c'], cocoons: ['#3c3420', '#e8f0b8', '#6c8c3c', '#84a850'],
  mine: ['#38281c', '#f0b848', '#8c5430', '#a86c40'], wind_hall: ['#243850', '#f4fcff', '#5c9cd0', '#78b4e0'], lagoon: ['#0c3c5c', '#f4fcff', '#2c88b8', '#48a4d0'] };
const stars = { a: [[4, 5], [8, 3], [12, 6], [9, 9], [5, 12]], b: [[3, 9], [7, 5], [11, 5], [13, 10], [8, 12]] };
/** A door of stars: each has a sky of its own. */
function skyDoor(g, x, y, sky, open) {
  nest(g, x, y, 16, 16, ['#141a44', open ? '#fff0a0' : '#8890c8', '#141a44', open ? '#5438a4' : '#30386c']);
  const list = stars[sky];
  for (let i = 1; i < list.length; i += 1) for (let t = 0; t <= 6; t += 1) box(g, x + Math.round(list[i - 1][0] + ((list[i][0] - list[i - 1][0]) * t) / 6), y + Math.round(list[i - 1][1] + ((list[i][1] - list[i - 1][1]) * t) / 6), 1, 1, open ? '#b098f0' : '#5c68a8');
  for (const [a, b] of list) { box(g, x + a - 1, y + b, 3, 1, '#ffffff'); box(g, x + a, y + b - 1, 1, 3, '#ffffff'); }
}
/** What a room of those halls has on it for good: the rug and the mark of the leader, mats, show cases, ladders. */
function trimHall(g, def, at, room) {
  const name = hallOf(def);
  const { leader, partner } = def;
  if (leader.room === room.id) {
    const wide = partner ? 64 : 48;
    if (RUG[name]) nest(g, leader.x * T - 16, at(leader.z * T - 5), wide, 28, RUG[name]);
    let z = leader.z;
    while (z >= 0 && room.art[z][leader.x] !== 'F') z -= 1;
    if (z >= 0 && CREST[name]) sign(g, leader.x * T + (partner ? 16 : 8), at(z * T + 8), CREST[name]);
  }
  room.tiles.forEach((row, z) => { const wide = row.includes('www') ? 3 : 2; for (let x = row.indexOf('w'); x >= 0; x = row.indexOf('w', x + wide)) mat(g, (x + wide / 2) * T, at(z * T)); });
  (def.exhibits || []).forEach((o, i) => {
    if (o.room !== room.id) return;
    const [x, y] = [o.x * T, at(o.z * T)];
    nest(g, x, y - 1, 16, 17, ['#483428', '#f8f0dc', '#e0f0f0']);
    g.save(); g.translate(x, y); FOSSILS[i % FOSSILS.length](g); g.restore();
    for (let u = 0; u < 4; u += 1) box(g, x + 3 + u, y + 5 - u, 1, 1, '#ffffff');
  });
  if (room.exit) {
    const [x, y] = [room.exit.x * T, at(room.exit.z * T)];
    if (room.id === def.under) { box(g, x + 2, y - 12, 12, 27, '#24486c'); box(g, x + 4, y - 12, 8, 26, '#88b8d4'); } else nest(g, x + 1, y + 1, 14, 14, ['#24486c', '#6c98b8', '#0c2038']);
    for (const u of [3, 11]) box(g, x + u, y - (room.id === def.under ? 14 : 1), 2, room.id === def.under ? 28 : 15, '#e0a850');
    for (let v = room.id === def.under ? -10 : 2; v < 14; v += 4) { box(g, x + 4, y + v, 8, 2, '#f4cc78'); box(g, x + 4, y + v + 2, 8, 1, '#8c5c20'); }
  }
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
  const own = gymKindOf(def.kind);
  if (own?.flatMoves) { own.flatMoves(g, def, s, yOf); return; }
  const { board } = s;
  for (const [x, z] of def.warps || []) panel(g, x * T, yOf(z * T), isSeen(board, x, z), (s.tick + x + z) % 2);
  if (def.cans) [0, 1].forEach((i) => beam(g, yOf(i ? 115 : 107), board.locks > i ? 0 : s.beam?.i === i ? 1 - s.beam.t : 1, s.tick % 2));
  else (def.gates || []).forEach((tiles, i) => gate(g, tiles, yOf, s.gate?.i === i ? 1 - s.gate.t : isGateOpen(def, board, i, s.beaten) ? 0 : 1));
  if (hallOf(def)) hallMoves(g, def, s, yOf);
  if (def.kind === 'invisible_walls') for (const no of board.seen) { const [x, z] = [no % 128, Math.floor(no / 128)]; pane(g, x * T, yOf(z * T), s.glass?.x === x && s.glass.z === z ? 1 - s.glass.t : 0); }
}
/** What stands on the floor and changes: `{ px, pz, name, look }`, `look` = the picture in its row, a light on it. */
export function flatStands(def, s) {
  const own = gymKindOf(def.kind)?.flatStands?.(def, s);
  if (own != null) return own;
  const { board } = s;
  const has = (mask, i) => Boolean(((mask || 0) >> i) & 1);
  const near = board.locks === 1 ? besideCan(def, board.cans[0]) : [];
  return [
    ...(def.cans || []).map(([x, z], i) => ({ px: x * T + 8, pz: z * T + 14, name: 'can', dull: !board.locks && has(board.tried, i), lamp: board.locks === 2 ? board.cans.includes(i) : board.locks === 1 && board.cans[0] === i, near: near.includes(i) })),
    ...(def.cut || []).flatMap(([x, z], i) => (has(board.cut, i) && s.cutting?.i !== i ? [] : [{ px: x * T + 8, pz: z * T + 14, name: 'cut_tree', step: s.cutting?.i === i ? Math.min(3, Math.floor(s.cutting.t * 4)) : 0 }])),
  ];
}

/* ------------------------------------------------------------------ what changes in the eight halls */

/** One tile of a fence. Red = two bars, blue = a row of diamonds; `k` = how far it is up: open it leaves only its sockets in the floor. */
function fence(g, x, y, tone, along, k, tick) {
  const [dark, main, light] = tone === 'r' ? ['#701818', '#f04840', '#ffb8a0'] : ['#183078', '#3c84f8', '#b4dcff'];
  const put = (u, v, w, h, c) => (along ? box(g, x + u, y + v, w, h, c) : box(g, x + v, y + u, h, w, c));
  if (k < 0.5) {
    if (tone === 'r') for (const v of [4, 10]) for (const u of [2, 12]) put(u, v, 2, 2, dark);
    else for (const u of [3, 11]) { put(u, 6, 2, 4, dark); put(u - 1, 7, 4, 2, dark); }
    return;
  }
  g.globalAlpha = 0.3; put(0, 2, 16, 12, main); g.globalAlpha = 1;
  if (tone === 'r') for (const v of [3, 10]) { put(0, v - 1, 16, 5, dark); put(0, v, 16, 3, main); put(0, v, 16, 1, light); }
  else for (const c of [4, 12]) for (let d = -5; d < 5; d += 1) { const w = 4 - Math.abs(d + 0.5) + 0.5; put(c - w, 8 + d, w * 2, 1, Math.abs(d + 0.5) > 4 ? dark : d < -1 ? light : main); }
  for (let u = 0; u < 16; u += 1) put(u, 7 + [0, 1, 2, 1, 0, -1, -2, -1][(u + tick * 3) & 7], 1, 1, '#ffffff'); // the current runs along it
}
/** The switch of the fences: the mark of the colour that opens. */
function press(g, x, y, opens, down) {
  nest(g, x + 1, y + 1, 14, 14, ['#303848', '#e4ecf4', '#a8b8cc']);
  const [tone, light] = opens === 'r' ? ['#f04840', '#ffd0c0'] : ['#3c84f8', '#d0e8ff'];
  if (down) box(g, x + 3, y + 3, 10, 10, '#74869c');
  if (opens === 'r') for (const v of [5, 9]) { box(g, x + 4, y + v, 8, 2, tone); box(g, x + 4, y + v, 8, 1, light); }
  else for (let d = -4; d < 4; d += 1) { const w = 4 - Math.abs(d + 0.5) + 0.5; box(g, x + 8 - w, y + 8 + d, w * 2, 1, d < -1 ? light : tone); }
}
function pole(g, x, y) {
  ball(g, x + 8, y + 13, 6, 3, '#58604c'); box(g, x + 4, y - 2, 8, 15, '#303848'); box(g, x + 5, y - 1, 6, 13, '#a8b8cc'); box(g, x + 6, y - 1, 2, 13, '#f4f8fc');
  ball(g, x + 8, y - 2, 5, 4, '#303848'); ball(g, x + 8, y - 2.4, 4, 3, '#f4c828'); ball(g, x + 7, y - 3.4, 1.4, 1, '#fff8c8');
}
/** Steam in three pictures; `far` = how high it goes. */
function steam(g, x, y, far, step) {
  for (let i = 0; i < 4; i += 1) {
    const up = ((i * 3 + step) % 12) / 12;
    g.globalAlpha = 0.75 * (1 - up);
    ball(g, x + 8 + Math.sin(i * 2 + step) * 2, y + 7 - up * far, 2 + up * 4, 1.6 + up * 3, '#ffffff');
  }
  g.globalAlpha = 1;
}
/** A turnstile on its corner: arms `long` tiles to each side, turned by `turned` quarters. */
function arms(g, cx, cy, long, turned) {
  for (const [dy, dark, main, light] of [[2, 'rgba(20,32,16,.45)', null, null], [0, '#4c1c18', '#e8603c', '#ffc890']]) {
    g.save();
    g.translate(cx, cy + dy);
    g.rotate((turned * Math.PI) / 2);
    [...long].forEach((n) => {
      const far = Number(n) * T - 2;
      if (far > 0) {
        box(g, -3, -far, 6, far, dark);
        if (main) { box(g, -2, -far + 1, 4, far - 1, main); for (let v = 3; v < far; v += 6) box(g, -2, -v - 2, 4, 2, '#fff4dc'); }
      }
      g.rotate(Math.PI / 2);
    });
    g.restore();
    if (main) { ball(g, cx, cy, 5, 5, dark); ball(g, cx, cy, 4, 4, main); ball(g, cx - 1, cy - 1, 1.8, 1.8, light); }
  }
}
function starSwitch(g, x, y, on, blink) {
  box(g, x + 2, y + 6, 12, 9, '#10143c'); box(g, x + 3, y + 6, 10, 8, '#8c7cd8'); box(g, x + 3, y + 6, 10, 2, '#d8ccff');
  g.save(); g.translate(x + 8, y + 3);
  for (const [r, tone] of [[8, '#10143c'], [6.4, on ? '#ffd840' : blink ? '#fff0a8' : '#b8c0f0']]) {
    g.fillStyle = tone; g.beginPath();
    for (let i = 0; i < 10; i += 1) { const a = -Math.PI / 2 + (i * Math.PI) / 5; const k = i % 2 ? r * 0.46 : r; g.lineTo(Math.cos(a) * k, Math.sin(a) * k); }
    g.fill();
  }
  g.restore();
}
/** A door of a room: shut until its trainer is beaten. */
function roomDoor(g, x, y, open) {
  box(g, x - 2, y - 9, 20, 25, '#304440'); box(g, x - 1, y - 8, 18, 24, '#d8b060'); box(g, x + 1, y - 6, 14, 22, '#304440');
  if (open) { box(g, x + 2, y - 5, 12, 21, '#101c20'); for (let v = 0; v < 8; v += 1) box(g, x + 2 + (v >> 1), y + 8 + v, 12 - (v >> 1) * 2, 1, v > 3 ? '#fff0b8' : '#c8b478'); return; }
  box(g, x + 2, y - 5, 12, 20, '#a86c3c'); box(g, x + 2, y - 5, 12, 1, '#e0a868'); box(g, x + 7, y - 5, 2, 20, '#6c4020');
  for (const u of [3, 10]) for (const v of [-3, 5]) box(g, x + u, y + v, 3, 6, '#8c5428');
  box(g, x + 5, y + 3, 6, 5, '#f4c840'); box(g, x + 6, y + 1, 4, 2, '#c8ccd4'); box(g, x + 7, y + 5, 2, 2, '#5c3c08');
}
/** The rooms on a board on the wall, two rows of four: gold = its trainer is beaten, white = here, dark = still to come. The entrance is no room of it. */
function roomBoard(g, def, s, y) {
  const list = def.rooms.filter((r) => r.id !== def.start.room);
  box(g, 49, y - 1, 46, 17, '#304440'); box(g, 50, y, 44, 15, '#5c7c70');
  list.forEach((r, i) => {
    const [x, z] = [52 + (i % 4) * 10, y + 2 + (i >> 2) * 6];
    const own = def.trainers.find((t) => t.room === r.id);
    box(g, x, z, 9, 5, r.id === s.board.room ? '#ffffff' : '#203430');
    box(g, x + 1, z + 1, 7, 3, own && s.beaten.has(own.id) ? '#f8d048' : !own ? '#e86848' : r.id === s.board.room ? '#74a8f0' : '#48645c');
  });
}

function hallMoves(g, def, s, yOf) {
  const { board } = s;
  const room = roomOf(def, board.room);
  const tile = (x, z) => [x * T, yOf(z * T)];
  if (def.lights) for (const [x, z] of def.lights) { // a switch is seen in the dark too
    const [px, y] = tile(x, z);
    const on = board.x === x && board.z === z;
    ball(g, px + 8, y + 8, 7, 6, '#28202c'); ball(g, px + 8, y + 8, 6, 5, on ? '#fff0a0' : '#8c7890'); ball(g, px + 8, y + 8, 4, 3.2, on ? '#ffffff' : '#e8b048');
  }
  if (def.fences) {
    room.art.forEach((row, z) => [...row].forEach((c, x) => { if (c === 'p') pole(g, ...tile(x, z)); }));
    for (const tone of ['r', 'b']) for (const [x, z] of def.fences[tone]) {
      const along = 'p'.includes(room.art[z][x - 1] ?? ' ') || 'p'.includes(room.art[z][x + 1] ?? ' ');
      const up = isFenced(def, board, x, z) ? 1 : 0;
      fence(g, ...tile(x, z), tone, along, s.fence == null ? up : up ? 1 - s.fence : s.fence, s.tick);
    }
    for (const [x, z] of def.presses) press(g, ...tile(x, z), shutTone(board), board.x === x && board.z === z);
  }
  if (def.holes) for (const [i, [above, below, up]] of def.holes.entries()) {
    const [r, x, z] = above[0] === room.id ? above : below;
    if (r !== room.id) continue;
    const [px, y] = tile(x, z);
    const down = r === above[0];
    if (down) { ball(g, px + 8, y + 9, 7.6, 6.4, '#a87c4c'); ball(g, px + 8, y + 9, 6.4, 5.2, '#4c2c24'); ball(g, px + 8, y + 10, 5, 3.8, '#1c0c10'); } else {
      ball(g, px + 8, y + 10, 7, 5, up ? '#5c3c2c' : '#7c5c44'); ball(g, px + 8, y + 10, up ? 5 : 3, up ? 3.4 : 1.8, up ? '#f4fcff' : '#5c3c2c');
    }
    if (down || up) steam(g, px, y, up ? (down ? 12 : 26) : 9, ((s.tick + i) % 3) * 4);
  }
  for (const way of room.ways || []) roomDoor(g, ...tile(way.x, way.z), !way.id || s.beaten.has(way.id));
  if (def.kind === 'ability_doors') roomBoard(g, def, s, yOf(T));
  if (def.posts) def.posts.forEach(([x, z, long], i) => arms(g, x * T, yOf(z * T), long, s.turnstile?.i === i ? s.turnstile.at : turnedBy(board, i)));
  if (def.turns) {
    const blink = s.tick % 2 === 1;
    def.turns.forEach(([x, z, , sx, sz], i) => {
      const [px, y] = tile(x, z);
      const arrow = { u: '^', d: 'v', l: '<', r: '>' }[arrowAt(def, board, room, x, z)];
      for (let v = 0; v < T; v += 1) for (let u = 0; u < T; u += 1) box(g, px + u, y + v, 1, 1, flowStone(u, v, arrow, blink ? ['#7c4c9c', '#f0b8f8', '#ffffff'] : ['#64408c', '#d8a0f0', '#ffe470']));
      starSwitch(g, ...tile(sx, sz), Boolean((board.flip >> i) & 1), blink);
    });
    for (const [x, z] of def.pads) skyDoor(g, ...tile(x, z), 'a', true);
    skyDoor(g, ...tile(def.padTo[0], def.padTo[1]), 'b', false);
  }
  if (def.ice) room.tiles.forEach((row, z) => [...row].forEach((c, x) => {
    const [px, y] = tile(x, z);
    const like = iceAt(def, board, room, x, z);
    if (like && like !== 'thin') for (let v = 0; v < T; v += 1) for (let u = 0; u < T; u += 1) box(g, px + u, y + v, 1, 1, iceTile(u, v, like));
    if (c !== 'y') return;
    const no = def.ice.findIndex(([z0]) => z === z0 - 1 || z === z0 - 2);
    const up = (board.open >> no) & 1 ? s.stairs?.no === no ? 1 - s.stairs.t : 0 : 1;
    if (up <= 0) return;
    g.globalAlpha = Math.min(1, up * 1.2);
    box(g, px, y, 16, 16, '#3c78a8'); box(g, px + 1, y, 14, 16, '#a4dcf4');
    for (const [a, b] of [[4, 2], [9, 5], [3, 9], [11, 11]]) { box(g, px + a, y + b, 2, 4, '#ffffff'); box(g, px + a + 1, y + b + 4, 1, 1, '#ffffff'); }
    g.globalAlpha = 1;
  }));
}

/** The dark over a hall in three steps, tile by tile: the picture of the floor itself in full, half and faint light. Nothing is blurred. */
const dims = new Map();
export function shadeHall(g, def, s, floor, page) {
  const own = gymKindOf(def.kind);
  if (own?.shadeHall) { own.shadeHall(g, def, s, floor, page); return; }
  if (!dims.has(floor.canvas)) {
    dims.clear();
    dims.set(floor.canvas, ['rgba(12,8,22,.8)', 'rgba(14,10,26,.5)'].map((tone) => {
      const c = page(floor.canvas.width, floor.canvas.height);
      const q = c.getContext('2d');
      q.drawImage(floor.canvas, 0, 0);
      box(q, 0, 0, c.width, c.height, tone);
      return c;
    }));
  }
  const pics = dims.get(floor.canvas);
  const room = roomOf(def, s.board.room);
  const board = { ...s.board, x: Math.round(s.x), z: Math.round(s.z) };
  room.art.forEach((row, z) => [...row].forEach((c, x) => {
    const k = c === ' ' ? 2 : def.glow ? glowAt(def, x, z, s.beaten) : lightAt(def, board, x, z, s.beaten);
    if (k < 2) g.drawImage(pics[k], x * T, z * T + floor.top, T, T, x * T, z * T + floor.top, T, T);
  }));
}

/** What the pictures of a kind with a file of its own are made with, so that they belong to these. */
export const FLAT_KIT = { T, box, ball, nest, key, dusky, rim, slabs, boards, hall, podium, chevron, TURN, sign, mat };
