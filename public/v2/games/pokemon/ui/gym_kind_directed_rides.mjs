/**
 * The screen of the Gyms whose ways are rides that lead one way (rules: engine/gym_kind_directed_rides.mjs): cocoons on threads of silk, belts between the
 * platforms of a mine (`plates`), and the heads of stone dragons (`switch`). One set of frames, one set of words by what the data of the floor has.
 */
import { plateAt, rideBack, rideShut, rules } from '../engine/gym_kind_directed_rides.mjs';
import { DIRS, roomOf } from '../engine/gym_puzzle.mjs';
import { registerGymKind } from '../engine/gym_registry.mjs';
import { withJosa } from '../engine/josa.mjs';
import { FLAT_KIT } from './gym_paint_flat.mjs';
import { noise } from './road_paint.mjs';

const { T, box, ball, nest, dusky, rim, slabs, hall, podium, chevron, TURN } = FLAT_KIT;
const SIDE_KO = { u: '위쪽', l: '왼쪽', d: '아래쪽', r: '오른쪽' };
const ARROW = { u: '^', d: 'v', l: '<', r: '>' };
/** Which of the three places it is. */
const styleOf = (def) => (def.plates ? 'mine' : def.switch ? 'dragons' : 'cocoons');

/* ---------------- the tiles ---------------- */

const mossy = (lx, lz, px, pz, q) => {
  const n = noise(px, pz);
  const [a, b, c, d] = dusky(q, lx, lz) ? ['#8c9c5c', '#7c8c50', '#a0b06c', '#c8d0a8'] : ['#b4c47c', '#a4b46c', '#c8d48c', '#f0f4dc'];
  if ((px * 3 + pz * 5) % 61 === 0 || (px * 5 - pz * 2) % 73 === 0) return d; // threads that lie about
  return n > 0.92 ? c : n < 0.1 ? b : a;
};
const planks = (lx, lz, px, pz, q) => {
  const e = rim(lx, lz, q, '.');
  const far = Math.min(e.l, e.r, e.u, e.d);
  if (!far) return '#2c2018';
  if (far < 3) return ((lx + lz) >> 2) % 2 ? '#f0c038' : '#38302c'; // where a platform ends
  if (!(pz & 7)) return '#5c3c24';
  return (pz & 7) === 1 ? '#c89460' : noise(px >> 3, pz >> 3) > 0.5 ? '#a87448' : '#9c6840';
};
const shaft = (lx, lz, px, pz) => {
  const n = noise(px >> 2, pz >> 2);
  return n > 0.965 ? '#6c5440' : n > 0.9 ? '#33281f' : (pz >> 4) % 4 === 0 && (pz & 15) < 2 ? '#2e241c' : '#241b15';
};
const LOOKS = {
  cocoons: {
    empty: '#1c2410',
    floors: hall({
      floor: mossy,
      top: ['#2c3418', '#7c8c44', '#586830', '#66783a'],
      front: (lx, lz, px) => (!lz || lz === 15 ? '#2c2014' : lz < 3 ? '#b09060' : (px & 7) === 0 ? '#4c341c' : noise(px >> 1, lz >> 2) > 0.72 ? '#dce4c4' : (px & 7) < 3 ? '#8c6438' : '#74522e'),
      o(lx, lz, px, pz, q) { // a post that is wound in silk
        const [u, v] = [Math.abs(lx - 7.5), lz];
        if (u > 5.5 || v > 13) return mossy(lx, lz, px, pz, q);
        return u > 4.5 || v === 13 ? '#5c6040' : (v + (lx >> 2)) % 4 === 0 ? '#b8bc9c' : u < 2 ? '#ffffff' : '#e4e8cc';
      },
    }),
  },
  mine: {
    empty: '#241b15',
    floors: hall({
      floor: planks,
      top: ['#2c2018', '#8c6c50', '#64493a', '#705444'],
      front: (lx, lz, px) => (!lz || lz === 15 ? '#2c2018' : lz === 1 ? '#a88464' : noise(px >> 2, lz >> 2) > 0.8 ? '#8c6c50' : (px & 15) < 3 ? '#a87448' : '#54402f'),
      k: shaft,
      o(lx, lz, px, pz) { // the lift of a lookout
        const e = Math.min(lx, 15 - lx, lz, 15 - lz);
        return !e ? '#1c2024' : e === 1 ? '#f0c038' : e < 4 ? '#5c6874' : Math.abs(lx - 7.5) <= lz - 4 && lz < 9 ? '#ffffff' : Math.abs(lx - 7.5) < 2 && lz > 8 && lz < 12 ? '#ffffff' : '#8c9cac';
      },
      p(lx, lz, px, pz) { const u = Math.abs(lx - 7.5); return u > 5 || lz > 13 ? '#2c2018' : lz < 4 ? '#f0c038' : u > 4 ? '#3c3430' : (lz >> 1) % 2 ? '#8c9cac' : '#74808c'; },
    }),
  },
  dragons: {
    empty: '#0d0f1c',
    floors: hall({
      floor: slabs(['#70748c', '#c4c8dc', '#a0a4bc', '#9498b0'], ['#585c74', '#9ca0b8', '#8084a0', '#747894']),
      top: ['#1c2034', '#64688c', '#40445f', '#4a4e6c'],
      front: (lx, lz, px) => (!lz || lz === 15 ? '#1c2034' : lz === 1 ? '#8c90b4' : lz > 12 ? '#34384f' : (px & 15) < 3 ? '#c8a040' : '#545878'),
      g(lx, lz, px, pz, q) { // the back of a dragon of stone, seen from above: scales and a ridge
        const e = rim(lx, lz, q, 'gP.');
        const far = Math.min(e.l, e.r, e.u, e.d);
        if (far < 2) return far ? '#3c6478' : '#14222e';
        const [u, v] = [(px + ((pz >> 2) % 2) * 4) & 7, pz & 3];
        return v === 3 || (v === 2 && (u < 2 || u > 5)) ? '#3c7088' : v === 0 && u > 2 && u < 5 ? '#a4dce4' : '#64a4b8';
      },
      P: podium(() => '#64a4b8', ['#3c2c0c', '#a87820', '#fff4b0', '#e8bc48']),
    }),
  },
};

/* ---------------- what changes on them ---------------- */

const COCOON = { f1: ['#4878b8', '#cce4ff'], f2: ['#3c9050', '#ccf4cc'], f3: ['#c87828', '#ffe4bc'], burgh: ['#a83c8c', '#ffd0f0'] };
/** A cocoon on the wall ahead of whoever stands there; its opening has the colour of the floor it leads to. */
function cocoon(g, x, y, room, shut, tick) {
  const [ring, light] = COCOON[room] || COCOON.f1;
  for (const u of [-5, 0, 5]) box(g, x + 8 + u, y - 12 + Math.abs(u), 1, 12, '#f4f8e8');
  ball(g, x + 8, y + 7, 8, 9.4, '#54583c'); ball(g, x + 8, y + 6.6, 7, 8.4, '#e8ecd4'); ball(g, x + 6.4, y + 3.4, 3, 3.4, '#ffffff');
  for (let v = 1; v < 14; v += 4) box(g, x + 3 + (v & 1), y + v, 10, 1, '#c4c8a4');
  if (shut) { for (const u of [-3, 0, 3]) { box(g, x + 5, y + 8 + u, 7, 1, '#8c9070'); box(g, x + 8 + u, y + 5, 1, 7, '#8c9070'); } return; }
  ball(g, x + 8, y + 8.4, 4.4, 5.4, ring); ball(g, x + 8, y + 8.8, 3.2, 4.2, tick ? light : '#ffffff');
}
/** A belt from one platform to the next: its halves run both ways where there is a way back. */
function belt(g, def, i, yOf, step) {
  const ride = def.rides[i];
  const [dx, dz] = DIRS[ride.dir];
  const back = rideBack(def, i) >= 0;
  const [x1, z1] = [ride.to[1], ride.to[2]];
  for (let [x, z] = [ride.x + dx, ride.z + dz]; x !== x1 || z !== z1; x += dx, z += dz) {
    if (plateAt(def, x, z) >= 0) continue;
    const [px, y] = [x * T, yOf(z * T)];
    const put = (u, v, w, h, c) => (dx ? box(g, px + u, y + v, w, h, c) : box(g, px + v, y + u, h, w, c));
    put(0, 0, 16, 16, '#14100c'); put(0, 1, 16, 14, '#8c98a4'); put(0, 2, 16, 12, '#3c444c'); put(0, 8, 16, 1, '#5c6874');
    for (const [half, way] of back ? [[3, dx + dz], [9, -dx - dz]] : [[6, dx + dz]]) for (let k = 0; k < 2; k += 1) {
      const at = (((k * 8 + step * 3 * way) % 16) + 16) % 16;
      for (let v = 0; v < 4; v += 1) put((((at + (way > 0 ? -1 : 1) * Math.abs(v - 1.5)) % 16) + 16) & 15, half + v, 2, 1, '#f8d850');
    }
  }
}
/** A plate on the back of a dragon: gold with the way it goes, grey while it lies still. */
function saddle(g, x, y, dir, shut, blink) {
  nest(g, x, y, 16, 16, shut ? ['#14181f', '#6c7480', '#4c545f'] : ['#3c2408', '#ffe890', '#c84c38']);
  const tones = shut ? ['', '#6c7480', '#848c98'] : ['', blink ? '#ffffff' : '#ffe890', '#ffe890'];
  for (let v = 2; v < 14; v += 1) for (let u = 2; u < 14; u += 1) { const part = chevron(...TURN[ARROW[dir]](u, v)); if (part) box(g, x + u, y + v, 1, 1, tones[part]); }
}

function flatMoves(g, def, s, yOf) {
  const { board } = s;
  const room = roomOf(def, board.room);
  const style = styleOf(def);
  const at = (x, z) => [x * T, yOf(z * T)];
  for (const [i, ride] of def.rides.entries()) {
    if (ride.room !== room.id) continue;
    const shut = Boolean(rideShut(def, board, i, s.beaten));
    if (style === 'mine') { const back = rideBack(def, i); if (back < 0 || back > i) belt(g, def, i, yOf, s.ride?.step ?? s.tick); }
    else if (style === 'dragons') saddle(g, ...at(ride.x, ride.z), ride.dir, shut, s.tick % 2);
    else cocoon(g, ...at(ride.x + DIRS[ride.dir][0], ride.z + DIRS[ride.dir][1]), ride.to[0], shut, s.tick % 2);
  }
  (def.plates || []).forEach(([x, z], i) => { // a lamp on every platform: it burns where somebody has been
    const [px, y] = at(x, z);
    const on = board.seen.includes(i);
    ball(g, px + 8, y + 8, 4, 3.2, '#2c2018'); ball(g, px + 8, y + 8, 3, 2.3, on ? '#58e888' : '#74808c'); if (on) ball(g, px + 7, y + 7.4, 1.2, 0.8, '#eafff0');
  });
  if (def.switch?.room === room.id) {
    const [px, y] = at(def.switch.x, def.switch.z);
    nest(g, px + 1, y + 1, 14, 14, ['#14181f', '#e4ecf4', '#74808c']); ball(g, px + 8, y + 8, 4.6, 4, board.open ? '#38c868' : '#d84838'); ball(g, px + 7, y + 6.8, 1.6, 1.1, '#ffffff');
  }
  if (s.ride?.thread) { // the silk the player glides along
    const [[ax, az], [bx, bz]] = s.ride.thread;
    g.strokeStyle = '#ffffff'; g.lineWidth = 1; g.globalAlpha = 0.9;
    g.beginPath(); g.moveTo(ax * T + 8, yOf(az * T) - 12); g.lineTo(bx * T + 8, yOf(bz * T) - 12); g.stroke(); g.globalAlpha = 1;
  }
}

/* ---------------- what happens ---------------- */

function showFrame(frame, { def, scene: s, go, play, change, burst }) {
  const style = styleOf(def);
  if (frame.type === 'view') { s.wide = true; return play(260, () => {}); }
  if (frame.type === 'plate') { s.board.open = 1; return burst(frame.x, frame.z, ['#ffffff', '#58e888', '#f8d850']); }
  if (frame.type !== 'carry') return undefined;
  const { from, to, dir } = frame;
  s.board.dir = dir;
  const end = (ok) => { Object.assign(s, { ride: null, hop: 0, foot: 0 }); if (from.room === to.room) Object.assign(s.board, { x: to.x, z: to.z, dir: frame.face }); return ok; };
  if (style === 'mine') return go(Math.min(900, 65 * def.rides[frame.i].slide + 130), to, (t) => { s.foot = 0; s.ride = { step: s.tick + Math.floor(t * 12) }; }).then(end);
  if (from.room === to.room) return go(600, to, (t) => { s.hop = Math.sin(t * Math.PI) * (style === 'dragons' ? 22 : 12); s.ride = style === 'cocoons' ? { thread: [[from.x, from.z], [to.x, to.z]] } : null; }).then(end);
  // Somewhere else: into the cocoon, or up on the neck of the dragon, and it is dark for a moment.
  const [dx, dz] = DIRS[dir];
  return go(300, { x: from.x + dx * 0.7, z: from.z + dz * 0.7 }, (t) => { s.hop = t * 10; s.ride = null; }).then((ok) => (ok ? change(() => { s.hop = 0; }, 150) : false)).then(end);
}

/* ---------------- what is said ---------------- */

const KO = {
  cocoons: {
    how: '벽에 붙은 고치를 누르면 실을 타고 다른 곳으로 옮겨 간다. 구멍의 색이 같으면 같은 층으로 이어진다.',
    none: '고치 앞까지 걸어가 보세요', noWay: '그쪽으로는 바로 이어진 길이 없다. 고치를 타고 돌아가 보자.',
    name: (r) => `${r.labelKo} 고치 타기`, shut: '이 고치는 실로 꽁꽁 막혀 있다. 아티의 방 안쪽에서만 열린다.',
    carried: (r, f) => `${f.opens ? '막혀 있던 고치가 열렸다! ' : ''}실을 타고 ${withJosa(r.labelKo, '으로', '로')} 왔다.`,
  },
  mine: {
    how: '노란 화살표가 흐르는 벨트를 누르면 다음 발판까지 실려 간다. 초록 불이 켜진 발판은 이미 가 본 곳이다.',
    none: '벨트를 눌러 다른 발판으로 가 보세요', noWay: '그 발판까지는 한 번에 갈 수 없다. 벨트를 하나씩 타고 가 보자.',
    name: (r) => `${SIDE_KO[r.dir]} 벨트 타기`, shut: '', carried: (r) => `벨트에 실려 ${SIDE_KO[r.dir]} 발판에 닿았다.`,
  },
  dragons: {
    how: '금빛 발판을 밟으면 용의 머리를 타고 옮겨 간다. 회색 발판은 그 단의 트레이너를 이기면 움직인다.',
    none: '길을 지키는 트레이너를 누르면 승부할 수 있어요', noWay: '그쪽으로는 바로 이어진 길이 없다. 용의 머리를 타고 가 보자.',
    name: (r) => `${withJosa(r.labelKo, '으로', '로')} 타기`, shut: '용이 꿈쩍도 하지 않는다. 이 단을 지키는 트레이너를 이기면 움직일 것 같다.',
    carried: (r) => `용의 머리를 타고 ${withJosa(r.labelKo, '으로', '로')} 왔다.`,
  },
};
const shutWord = (def, why) => (def.switch && why === 'flag' ? '용이 아직 잠들어 있다. 앞에 있는 스위치를 밟으면 깨어날 것 같다.' : KO[styleOf(def)].shut);

registerGymKind('directed_rides', {
  ...rules,
  hallOf: styleOf,
  floorLook: (def) => ({ ...LOOKS[styleOf(def)], wall: () => '#16161c', back: [0, () => '#000000'], stands: {} }),
  flatMoves,
  flatStands: () => [],
  showFrame,
  howKo: (def) => KO[styleOf(def)].how,
  noneKo: (def) => KO[styleOf(def)].none,
  noWayKo: (def) => KO[styleOf(def)].noWay,
  nameGoal: (t, def) => (t.kind === 'ride' ? KO[styleOf(def)].name(def.rides[t.i]) : t.kind === 'plate' ? '스위치 밟기' : t.kind === 'view' ? '전망 승강기 타기' : undefined),
  /** A ride nobody can take yet. Who was beaten is not known here: what the board tells is enough for the cocoon and the sleeping dragon. */
  shutKo(def, board, { x, z }) {
    const i = def.rides.findIndex((r) => r.room === board.room && r.flag && !board.open && r.x + (r.on ? 0 : DIRS[r.dir][0]) === x && r.z + (r.on ? 0 : DIRS[r.dir][1]) === z);
    return i < 0 ? undefined : shutWord(def, 'flag');
  },
  tellKo(last, frames, def) {
    if (last.type === 'view') return '승강기가 높이 올라가 갱도 전체가 내려다보인다. 다음에 갈 발판을 골라 보자.';
    if (last.type === 'plate') return '철컥! 잠들어 있던 용이 깨어났다. 앞으로 가면 머리에 올라탈 수 있다.';
    if (last.type === 'carry') return KO[styleOf(def)].carried(def.rides[last.i], last);
    return (last.type === 'bump' && last.on === 'ride') || last.why ? shutWord(def, last.why) : undefined;
  },
});
