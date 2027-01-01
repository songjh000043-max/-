/**
 * The screen of the hall of gusts (rules: engine/gym_kind_wind_gusts.mjs): the floor where the wind blows is bare, the floor it does not reach is laid with
 * mats, and the wheels on the walls turn faster and change their colour before a gust. How many steps are left is always said in words as well.
 */
import { gustTo, isWarned, rules, stepsLeft, windAt } from '../engine/gym_kind_wind_gusts.mjs';
import { registerGymKind } from '../engine/gym_registry.mjs';
import { FLAT_KIT } from './gym_paint_flat.mjs';
import { noise } from './road_paint.mjs';

const { T, box, ball, nest, dusky, rim, slabs, hall } = FLAT_KIT;

/* ---------------- the tiles ---------------- */

const bare = slabs(['#8ca4b8', '#e4f0f8', '#c4d8e8', '#b8cede'], ['#7088a0', '#b8ccdc', '#98b0c4', '#8ca4ba']);
const calm = (lx, lz, px, pz, q) => {
  const e = rim(lx, lz, q, 's');
  if (Math.min(e.l, e.r, e.u, e.d) < 1) return '#3c6c3c';
  return (px + pz) % 8 === 0 || (px - pz + 800) % 8 === 0 ? '#5c9c54' : '#7cbc6c';
};
const FLOORS = hall({
  floor: bare,
  top: ['#243850', '#a8c8e4', '#7498bc', '#80a4c8'],
  front: (lx, lz, px) => (!lz || lz === 15 ? '#243850' : lz === 1 ? '#d8ecfc' : lz > 11 ? '#3c5c80' : (px & 15) === 0 ? '#3c5c80' : (px & 15) === 1 ? '#a8c8e4' : '#6488b0'),
  s: calm,
  B(lx, lz, px, pz, q) { // a low wall: the top in its upper half, its front below
    const [L, R] = ['BTF'.includes(q.near(-1, 0)), 'BTF'.includes(q.near(1, 0))];
    if ((!L && !lx) || (!R && lx === 15) || !lz || lz === 15) return '#243850';
    return lz < 7 ? (lz === 1 ? '#fff0c8' : '#e8b850') : lz === 7 ? '#8c5c18' : (px >> 2) % 2 ? '#c48c30' : '#d49c3c';
  },
  y: (lx, lz, px, pz, q) => (lz > 4 && lz < 11 ? ((px >> 2) + (lz > 7 ? 1 : 0)) % 2 ? '#f8f8f8' : '#d84838' : bare(lx, lz, px, pz, q)),
  c: (lx, lz, px, pz, q) => { const r = Math.hypot(lx - 7.5, lz - 7.5); return r > 7.6 ? bare(lx, lz, px, pz, q) : r > 6.4 ? '#20242c' : r > 4.6 ? '#8c98a8' : r > 3.8 ? '#20242c' : noise(px, pz) > 0.9 ? '#2c303c' : '#0c0e14'; },
});

/* ---------------- what changes on them ---------------- */

/** A wheel on a wall, `turn` eighths of a round; warned it is red. */
function vane(g, x, y, turn, warned) {
  const [main, light] = warned ? ['#e84830', '#ffd0a0'] : ['#3c8cd8', '#d8f0ff'];
  ball(g, x + 8, y + 7, 7.4, 7.4, '#243850'); ball(g, x + 8, y + 7, 6.4, 6.4, warned ? '#5c2018' : '#dcecf8');
  g.save(); g.translate(x + 8, y + 7); g.rotate((turn * Math.PI) / 4);
  for (let i = 0; i < 4; i += 1) { box(g, 0, -6, 3, 6, main); box(g, 0, -6, 1, 5, light); g.rotate(Math.PI / 2); }
  g.restore();
  ball(g, x + 8, y + 7, 1.6, 1.6, '#f8d850');
}
function flatMoves(g, def, s, yOf) {
  const warned = isWarned(def, s.board);
  const speed = s.wind ? 3 : warned ? 2 : 1;
  const turn = s.wind ? Math.floor(s.wind.t * 16) : s.tick * speed;
  for (const [x, z] of def.vanes || []) vane(g, x * T, yOf(z * T), turn, warned || Boolean(s.wind));
  if (warned && !s.wind) { // where the next gust would leave the player
    const to = gustTo(def, s.board);
    if (to && to.z > s.board.z) {
      const [px, y] = [to.x * T, yOf(to.z * T)];
      g.globalAlpha = s.tick % 2 ? 0.85 : 0.5;
      nest(g, px + 1, y + 1, 14, 14, ['#e84830']); box(g, px + 3, y + 3, 10, 10, '#ffe4d0'); for (let v = 0; v < 4; v += 1) box(g, px + 4 + v, y + 6 + v, 8 - v * 2, 1, '#e84830');
      g.globalAlpha = 1;
    }
  }
  if (!s.wind) return;
  for (let i = 0; i < 130; i += 1) { // streaks of wind, only where it blows
    const x = 1 + ((i * 7) % 21);
    const z = ((i * 13) % 42) + ((s.wind.t * 9 + i * 0.37) % 6);
    if (windAt(def, x, Math.floor(z)) !== '0') continue;
    box(g, x * T + ((i * 5) % 14), yOf(Math.round(z * T)), 1, 7 + (i % 3) * 4, i % 2 ? 'rgba(255,255,255,.9)' : 'rgba(90,150,210,.8)');
  }
}

/* ---------------- what happens ---------------- */

function showFrame(frame, { scene: s, go, play, change, after }) {
  if (frame.type === 'gust') {
    s.board.turns = 1;
    const end = (ok) => { Object.assign(s, { wind: null, foot: 0, hop: 0 }); Object.assign(s.board, { x: frame.x, z: frame.z }); return ok; };
    if (!frame.far) return play(460, (t) => { s.wind = { t }; }).then(end);
    return play(220, (t) => { s.wind = { t: t / 3 }; })
      .then((ok) => ok && go(Math.min(700, 170 + 70 * frame.far), frame, (t) => { s.wind = { t: 0.33 + t * 0.67 }; s.hop = Math.sin(t * Math.PI) * 5; }))
      .then(end);
  }
  if (frame.type === 'cannon') return go(420, { x: frame.from.x, z: frame.from.z - 1.5 }, (t) => { s.hop = t * 34; }).then((ok) => (ok ? change(() => { s.hop = 0; s.board.turns = after.turns; }, 160) : false));
  return undefined;
}

/* ---------------- what is said ---------------- */

const leftKo = (def, board) => (board.turns ? `돌풍까지 ${stepsLeft(def, board)}걸음` : '');

registerGymKind('wind_gusts', {
  ...rules,
  hallOf: () => 'wind_hall',
  floorLook: () => ({ floors: FLOORS, empty: '#1c2c40', wall: () => '#16161c', back: [0, () => '#000000'], stands: {} }),
  flatMoves,
  flatStands: () => [],
  showFrame,
  howKo: (def) => `${def.wind.every}걸음마다 돌풍이 불어 아래로 밀려난다. 초록 깔개가 깔린 바람막이 뒤에 서면 버틸 수 있다.`,
  noneKo: (def, board) => (leftKo(def, board) ? `${leftKo(def, board)} · 맵에서 갈 곳을 눌러요` : '맵에서 갈 곳을 눌러요'),
  noWayKo: () => '난간에 막혀 그쪽으로 이어진 길이 없다. 옆길로 돌아가 보자.',
  nameGoal: (t) => (t.kind === 'cannon' ? '대포로 입구에 가기' : undefined),
  tellKo(last, frames, def, board) {
    if (last.type === 'cannon') return '펑! 대포에서 날아올라 입구로 돌아왔다.';
    if (last.type === 'gust') return last.held ? `돌풍이 불었지만 바람막이 뒤라 버텼다! ${leftKo(def, board)}.` : last.far ? `돌풍에 ${last.far}칸 밀려났다! 다음 ${leftKo(def, board)}.` : `돌풍이 불었지만 더 밀려날 곳이 없어 버텼다. ${leftKo(def, board)}.`;
    if (last.type !== 'step' || !board.turns || windAt(def, board.x, board.z) === '4') return undefined;
    return isWarned(def, board) ? `${leftKo(def, board)}! 바람개비가 빨갛게 돈다. 초록 깔개로 피하자.` : `${leftKo(def, board)}.`;
  },
});
