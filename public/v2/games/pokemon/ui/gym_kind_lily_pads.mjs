/**
 * The screen of the water with the lily pads (rules: engine/gym_kind_lily_pads.mjs): every pad is a cross of five tiles, its lanes are seen in the water, and
 * a pad that waits for the player is rimmed in gold. The ride can be taken back (`undo` of the frame, the button is that of ui/gym_puzzle.mjs).
 */
import { liliesOf, lilyRide, rules } from '../engine/gym_kind_lily_pads.mjs';
import { DIRS, roomOf, tileAt } from '../engine/gym_puzzle.mjs';
import { registerGymKind } from '../engine/gym_registry.mjs';
import { withJosa } from '../engine/josa.mjs';
import { FLAT_KIT } from './gym_paint_flat.mjs';
import { noise } from './road_paint.mjs';

const { T, box, ball, dusky, rim, hall } = FLAT_KIT;
const SIDE_KO = { u: '위쪽', l: '왼쪽', d: '아래쪽', r: '오른쪽' };
const CROSS = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];

/* ---------------- the tiles ---------------- */

const water = (lx, lz, px, pz, q) => {
  if (q.near(0, -1) === '.' && lz < 7) return lz < 1 ? '#0c3c5c' : lz < 6 ? '#3c84ac' : '#0c3c5c'; // the edge of the landing above
  const n = noise(px >> 2, pz >> 1);
  return n > 0.965 ? '#c4f0fc' : n > 0.86 ? '#58b4dc' : n < 0.12 ? '#2c84b8' : '#3c9ccc';
};
const landing = (lx, lz, px, pz, q) => {
  const e = rim(lx, lz, q, '.');
  const far = Math.min(e.l, e.r, e.u, e.d);
  if (!far) return '#0c3c5c';
  if (far < 3) return far < 2 ? '#ffffff' : '#a8d8ec';
  const [a, b, c] = dusky(q, lx, lz) ? ['#90b4c4', '#a8ccd8', '#bcdce4'] : ['#b4d4e0', '#d4ecf4', '#e8f8fc'];
  return !lx || !lz ? a : lx === 1 || lz === 1 ? c : b;
};
const FLOORS = hall({ floor: landing, top: ['#0c3c5c', '#88c8e4', '#4c94b8', '#58a0c4'], front: () => '#3c84ac', W: water });

/* ---------------- what changes on them ---------------- */

const byLane = new WeakMap();
/** The tiles of water every lane runs over, once for each floor: `Map('x,z' → across or not)`. */
function wakes(def) {
  if (!byLane.has(def)) {
    const out = new Map();
    for (const { x, z, dir, length } of def.lanes) {
      const [dx, dz] = DIRS[dir];
      for (let i = 1; i <= length; i += 1) if (tileAt(def.rooms[0], x + dx * i, z + dz * i) === 'q') out.set(`${x + dx * i},${z + dz * i}`, Boolean(dx));
    }
    byLane.set(def, out);
  }
  return byLane.get(def);
}
/** One pad: five round leaves that overlap, `gold` = it waits for the player. */
function pad(g, x, y, gold, lift) {
  for (const [grow, tone, down] of [[8.6, 'rgba(8,48,80,.45)', 3], [8.4, gold ? '#f8d030' : '#1c5c2c', 0], [7.2, '#48a848', 0]]) {
    for (const [a, b] of CROSS) { ball(g, x + 8 + a * T, y + 8 + b * T + down - lift, grow, grow, tone); if (grow < 8) box(g, x + (a < 0 ? -8 : a > 0 ? 8 : 1), y + (b < 0 ? -8 : b > 0 ? 8 : 1) - lift, a ? 16 : 14, b ? 16 : 14, tone); }
  }
  for (const [a, b] of CROSS) { ball(g, x + 7 + a * T, y + 7 + b * T - lift, 4.6, 4.2, '#68c45c'); box(g, x + 4 + a * T, y + 8 + b * T - lift, 8, 1, '#2c7c38'); box(g, x + 8 + a * T, y + 4 + b * T - lift, 1, 8, '#2c7c38'); }
}

function flatMoves(g, def, s, yOf) {
  for (const [key, across] of wakes(def)) { // a lane: two lines of light in the water
    const [x, z] = key.split(',').map(Number);
    const at = (s.tick * 3 + x * 5 + z * 7) % 10;
    for (const v of [3, 12]) if (across) box(g, x * T + at, yOf(z * T) + v, 6, 1, '#a8e4f8'); else box(g, x * T + v, yOf(z * T) + at, 1, 6, '#a8e4f8');
  }
  const pads = s.pads || liliesOf(s.board);
  const waits = new Set();
  if (!s.pads) for (const dir of Object.keys(DIRS)) { const go = lilyRide(def, s.board, s.board.x, s.board.z, dir); if (go) waits.add(go.i); }
  pads.forEach(([x, z], i) => pad(g, Math.round(x * T), Math.round(yOf(z * T)), waits.has(i), s.pads ? 0 : s.tick % 2));
}

/* ---------------- what happens ---------------- */

function showFrame(frame, { scene: s, go, play }) {
  if (frame.type !== 'lily') return undefined;
  const [dx, dz] = DIRS[frame.dir];
  const { i, far, push, was, then } = frame;
  const at = (list, no) => [list[no * 2], list[no * 2 + 1]];
  const middle = at(was, i);
  const set = (d) => { // the pad with the player on it, then the one it runs into
    const pads = liliesOf({ carts: was });
    const mine = Math.min(far, d);
    pads[i] = [middle[0] + dx * mine, middle[1] + dz * mine];
    if (push) { const more = Math.max(0, d - far); pads[push.i] = [pads[push.i][0] + dx * more, pads[push.i][1] + dz * more]; }
    s.pads = pads;
    return pads[i];
  };
  const all = far + (push?.far || 0);
  s.board.dir = frame.dir;
  return go(230, { x: middle[0], z: middle[1] }, (t) => { s.foot = t < 1 ? 1 : 0; s.hop = Math.sin(t * Math.PI) * 7; })
    .then((ok) => ok && (all ? play(Math.min(1100, 150 + 75 * all), (t) => { s.hop = 0; s.foot = 0; [s.x, s.z] = set(all * (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t))); }) : true))
    .then((ok) => {
      Object.assign(s, { pads: null, hop: 0, foot: 0 });
      Object.assign(s.board, { x: then[i * 2], z: then[i * 2 + 1], carts: [...frame.carts], open: s.board.open || (frame.opens ? 1 : 0) });
      return ok;
    });
}

/* ---------------- what is said ---------------- */

/** A tile of a pad that cannot be stepped on from here, or open water. */
function shutKo(def, board, { x, z }) {
  if (tileAt(roomOf(def, board.room), x, z) !== 'q') return undefined;
  const on = liliesOf(board).some(([a, b]) => Math.abs(a - x) + Math.abs(b - z) <= 1);
  return on ? '저 연잎까지 이어진 물길이 없다. 금빛으로 빛나는 연잎만 탈 수 있다.' : '물 위다. 연잎이 떠 있어야 건널 수 있다.';
}

registerGymKind('lily_pads', {
  ...rules,
  hallOf: () => 'lagoon',
  floorLook: () => ({ floors: FLOORS, empty: '#2c84b8', wall: () => '#16161c', back: [0, () => '#000000'], stands: {} }),
  flatMoves,
  flatStands: () => [],
  showFrame,
  howKo: () => '금빛으로 빛나는 연잎을 누르면 올라타고 물길 끝까지 미끄러져 간다. 잘못 탔으면 되돌리기로 한 번씩 되돌릴 수 있다.',
  noneKo: () => '탈 수 있는 연잎이 없어요 · 되돌리기나 처음부터를 눌러요',
  noWayKo: () => '물에 막혀 있다. 연잎을 타고 길을 이어 보자.',
  nameGoal: (t, def) => (t.kind === 'lily' ? `${SIDE_KO[def.lanes[t.lane].dir]} 연잎 타기` : undefined),
  shutKo,
  tellKo(last, frames, def) {
    if (last.type !== 'lily') return undefined;
    if (last.opens) return '지름길을 지나 입구 쪽으로 왔다! 아직 움직이지 않은 연잎들이 새 자리로 옮겨 갔다.';
    if (last.push) return last.push.far ? '연잎이 앞의 연잎을 물길 끝까지 밀어냈다!' : '앞의 연잎에 막혀 그 앞에서 멈췄다.';
    return last.far ? `연잎을 타고 ${withJosa(SIDE_KO[def.lanes[last.lane].dir], '으로', '로')} 미끄러져 갔다.` : '연잎이 막혀 제자리에 멈췄다.';
  },
});
