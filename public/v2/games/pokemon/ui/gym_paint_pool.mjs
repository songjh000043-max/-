/**
 * The basin of the Gym whose water rises and falls (`water_levels`; gym_paint.mjs asks for it). Three things have to be told apart at a glance: how high a
 * floor lies (each height has a stone of its own, and its edge the colour of the button that brings the water there), what is under water, and whether a
 * raft lies level with the way beside it. So lower floors show the inside of the walls round them, as seen from above into a pit, and a raft far
 * below is narrower, darker and hidden by what stands before it; level with a way it lays a bright ramp across.
 */
import { noise } from './road_paint.mjs';

const T = 16;
/** The water stands a little lower than the floor it is level with: the edge stays to be seen. */
export const POOL_LIP = 0.6;
/** How much higher a low wall stands than the floor beside it: what cannot be crossed looks like it. */
export const POOL_CURB = 1;

/** Stone by height: `[joint, pane, mark, edge in the light]`. */
const STONES = [
  ['#5c6c90', '#7484a8', '#68789c', '#a0aecc'],
  ['#78b0a8', '#a0d4c8', '#8cc4b8', '#e0fff4'],
  ['#d4c498', '#f4e8c8', '#e8d8b0', '#fffef4'],
];
/** The edge above a wall, by height: the colour of the button for the water of that height. */
const EDGES = ['#f88818', '#18b838', '#3878f0'];
const stoneNo = (h) => (h < 2 ? 0 : h < 6 ? 1 : 2);

/** A tile of the floor; `c.curb` = the top of a wall nobody walks on. */
export function poolFloor(lx, lz, px, pz, c) {
  if (c.curb) return lx < 1 || lz < 1 ? '#7c8498' : (lx + lz) % 8 < 1 ? '#a4acbc' : '#bcc4d0';
  const [line, base, mark] = STONES[stoneNo(c.h)];
  if (lx < 1 || lz < 1) return line;
  return ((lx > 3 && lx < 7) || (lx > 8 && lx < 12)) && ((lz > 3 && lz < 7) || (lz > 8 && lz < 12)) ? mark : base;
}
/** The line of light along an edge beyond which it goes down. */
export const poolEdge = (c) => (c.curb ? '#e8ecf4' : STONES[stoneNo(c.h)][3]);

/** The wall below a floor: its edge, then courses of stone that grow darker on the way down. */
export function poolWall(v, rest, px, { h }) {
  if (v < 2) return EDGES[stoneNo(h)];
  const dark = Math.min(4, Math.floor((v - 2) / 5));
  const tones = ['#a8b0c4', '#949cb4', '#8088a4', '#6c7494', '#5c6484'];
  const joint = (v - 2) % 5 === 4 || (px + ((v - 2) / 5 & 1) * 6) % 12 === 0;
  return rest < 1 ? '#485070' : joint ? tones[Math.min(4, dark + 2)] : tones[dark];
}

/** How many pixels of the wall beside it show on a floor `drop` lower. */
export const sideWidth = (drop) => (drop > 1.5 ? Math.min(5, Math.round(drop * 0.6)) : 0);
/** That wall, `i` pixels from its top edge; the one in the west lies in the shade. */
export const poolSide = (i, n, west) => (i < 1 ? (west ? '#78809c' : '#d0d8e4') : west ? (i < n - 1 ? '#565e80' : '#444c6c') : i < n - 1 ? '#a0a8c0' : '#8890ac');

/** The water `deep` half tiles deep at a point of the floor: `{ tone, k }` = what lies over the ground there and how thick. */
export function poolWater(px, pz, deep) {
  const row = Math.floor(pz / 6);
  const u = (((px + row * 17) % 26) + 26) % 26;
  const long = 5 + Math.floor(noise(row, Math.floor((px + row * 17) / 26)) * 8);
  const v = ((pz % 6) + 6) % 6;
  const bend = u < 2 || u > long - 2 ? 1 : 0;
  if (u < long && v === 2 + bend) return { tone: '#b0ecff', k: 0.8 };
  if (u < long && v === 3 + bend) return { tone: '#1c68b8', k: 0.5 };
  return deep > 5 ? { tone: '#1c64c0', k: 0.86 } : { tone: '#2c90e0', k: 0.5 + deep * 0.05 };
}

/** What the ways at the ends of a raft are: `[{ dir, x, z, h }]`, the tiles it can lie level with (`h` null = the raft beside it, which always does). */
function landings(room, rafts, [x, a, b]) {
  const num = (rows, cx, cz) => { const c = rows?.[cz]?.[cx]; return c == null || c === '-' ? null : parseInt(c, 36); };
  const afloat = (cx, cz) => rafts.some(([p, q, r]) => p === cx && cz >= Math.floor(q) && cz <= Math.floor(r));
  const open = (cx, cz) => '.D'.includes(room.tiles[cz]?.[cx] ?? '#');
  const out = [];
  const add = (dir, cx, cz) => { if (afloat(cx, cz)) { if (dir === 'l') out.push({ dir, x: cx, z: cz, h: null }); } else if (open(cx, cz)) out.push({ dir, x: cx, z: cz, h: num(room.h, cx, cz) ?? 0 }); };
  const [first, last] = [Math.floor(a), Math.floor(b)];
  const gate = (z) => 'HML'.includes(room.tiles[z][x]);
  if (gate(first)) add('u', x, first - 1);
  if (gate(last)) add('d', x, last + 1);
  for (let z = first; z <= last; z += 1) if (!gate(z)) { add('l', x - 1, z); add('r', x + 1, z); }
  return out;
}

const plans = new WeakMap();
/** The rafts of a room with their landings and how high the ground beside them stands. */
function raftsOf(def, room) {
  if (!plans.has(def)) plans.set(def, def.boards.map((raft) => ({ raft, ends: landings(room, def.boards, raft) })));
  return plans.get(def);
}
/** Which landings every raft lies level with while the water stands at `level`. */
export const raftLinks = (def, room, level) => raftsOf(def, room).map(({ raft, ends }) => ({ x: raft[0], a: raft[1], b: raft[2], links: ends.filter((e) => Math.abs((e.h ?? level) - level) < 0.25).map((e) => e.dir) }));

/** Paints the rafts on the water at `level`, pixel row by pixel row: what stands before one hides it. `put(x, y, w, h, tone)` draws. */
export function paintRafts(g, def, room, floor, level, y0) {
  const { depth, w } = floor;
  const box = (x, y, n, m, tone) => { g.fillStyle = tone; g.fillRect(x, y, n, m); };
  for (const { raft: [x, a, b], ends } of raftsOf(def, room)) {
    const beside = ends.filter((e) => 'lr'.includes(e.dir));
    const drop = Math.max(0, ...beside.map((e) => (e.h ?? level) - level));
    const inset = Math.max(1, sideWidth(drop));
    const [left, n] = [x * T + inset, T - inset * 2];
    const [from, to] = [Math.round(a * T), Math.round(b * T)];
    const dim = drop > 1.5 ? Math.min(0.42, drop * 0.055) : 0;
    const shown = (pz) => { const y = y0(pz, level); return y >= 0 && depth[y * w + x * T + 8] <= pz + 2; };
    for (let pz = from; pz < to + 4; pz += 1) {
      if (!shown(pz)) continue;
      const y = y0(pz, level);
      if (pz >= to) { // its front, and the shade on the water
        if (pz < to + 3) box(left, y, n, 1, pz < to + 2 ? '#7c4c18' : '#4c2c10');
        else box(left, y, n + 2, 1, 'rgba(8,24,72,.4)');
        continue;
      }
      const v = (pz - from) % 6;
      box(left, y, n, 1, v === 5 ? '#8c5820' : v === 0 ? '#ffd880' : v < 3 ? '#eca848' : '#dc9438');
      box(left, y, 1, 1, '#fff0b8');
      box(left + n - 1, y, 1, 1, '#8c5820');
      if (n > 9) { box(left + 2, y, 1, 1, '#a46c28'); box(left + n - 3, y, 1, 1, '#a46c28'); }
      if (!dim) box(left + n, y, 2, 1, 'rgba(8,24,72,.32)');
      else box(left, y, n, 1, `rgba(20,28,80,${dim.toFixed(2)})`);
    }
    for (const { dir, z, h } of ends) { // level with the way: a ramp from the raft onto its edge
      if (Math.abs((h ?? level) - level) > 0.25) continue;
      if (dir === 'l' || dir === 'r') {
        const at = dir === 'l' ? x * T - 4 : x * T + T - 3;
        ramp(box, at, y0(z * T, level) + 2, 7, 12, false);
      } else {
        const [p, q] = dir === 'u' ? [Math.floor(a) * T - 4, from + 2] : [to - 2, (Math.floor(b) + 1) * T + 4];
        ramp(box, x * T + 2, y0(p, level), 12, q - p, true);
      }
    }
  }
}
/** A plate of bright metal, ribbed across the way over it. */
function ramp(box, x, y, w, h, along) {
  box(x - 1, y - 1, w + 2, h + 2, '#50586c');
  box(x, y, w, h, '#f8fcff');
  for (let i = 1; i < (along ? h : w); i += 2) box(along ? x : x + i, along ? y + i : y, along ? w : 1, along ? 1 : h, '#b4c0d0');
  if (along) { box(x, y, 2, h, '#38e070'); box(x + w - 2, y, 2, h, '#38e070'); } else { box(x, y, w, 2, '#38e070'); box(x, y + h - 2, w, 2, '#38e070'); }
}
