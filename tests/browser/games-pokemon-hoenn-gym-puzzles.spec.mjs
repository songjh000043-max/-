/** The eight Gyms of Hoenn and their floors: show cases, a dark hall, fences of two colours, holes and geysers, doors, turnstiles, arrows of light, thin ice. */
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { arrowAt, FLOOR_KINDS, iceAt, iceLeft, isFenced, lightAt, turnedBy } from '../../public/v2/games/pokemon/engine/gym_floors.mjs';
import {
  actGym, DIRS, GYM_SKIP_COST, gymBoard, isGymPuzzleSolved, landOn, leaveGymBoard, moveGym, newBoard, pairAgain, roomOf, solveGymPuzzle, tileAt,
} from '../../public/v2/games/pokemon/engine/gym_puzzle.mjs';
import { floodGym, pathToTile, reachableTargets } from '../../public/v2/games/pokemon/engine/gym_route.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { runSpeedMode } from '../../public/v2/games/pokemon/engine/speed.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { gameData } from './games-kit.mjs';

const REGION = 'hoenn';
const story = gameData(`${REGION}_story`);
const world = gameData(`${REGION}_world`);
const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items'].map((name) => [name, gameData(name)]));
const db = {
  ...shared, gym_puzzles: gameData(`${REGION}_gym_puzzles`), story, world, region: gameData('regions').find((r) => r.id === REGION), rules: { ...gameData('rules'), ...gameData(`${REGION}_rules`) },
};
const { gyms, people } = db.gym_puzzles;
const [MUSEUM, LIGHTS, FENCES, HOLES, DOORS, GATES, ARROWS, ICE] = Object.keys(gyms);
const stageOf = (id) => story.stages.find((s) => s.id === id);
/** Those who stand on the board: Tate is no trainer of it, he waits beside Liza. */
const folkOf = (id) => stageOf(id).trainers.map((t) => t.id).filter((t) => !t.startsWith('leader_'));
const everybody = (id) => new Set(folkOf(id));
const at = (id, over = {}) => ({ ...newBoard(gyms[id]), ...over });
const goalsOf = (id, b, beaten = everybody(id)) => reachableTargets(gyms[id], b, { beaten });
const keyOf = ({ n, dir, seen, ...rest }) => JSON.stringify(rest);

/* ---------------- the data ---------------- */

test('자료: 여덟 체육관의 규칙·트레이너·관장이 이야기와 같고, 모두 바닥 위에 서 있다', () => {
  expect(Object.values(gyms).map((g) => g.kind)).toEqual([...FLOOR_KINDS]);
  expect(Object.keys(gyms)).toEqual(story.stages.filter((s) => s.type === 'gym').map((s) => s.id));
  expect(Object.values(gyms).map((g) => g.id)).toEqual(['rustboro_museum', 'dewford_lights', 'mauville_fences', 'lavaridge_geysers', 'petalburg_doors', 'fortree_turnstiles', 'mossdeep_arrows', 'sootopolis_ice']);
  expect(Object.values(gyms).map((g) => g.trainers.length)).toEqual([3, 3, 4, 7, 7, 5, 6, 8]);
  for (const [id, def] of Object.entries(gyms)) {
    expect(def.trainers.map((t) => t.id).sort(), id).toEqual(folkOf(id).sort());
    const b = newBoard(def);
    expect(tileAt(roomOf(def, b.room), b.x, b.z), `${id} 문`).toBe('w');
    for (const p of [...def.trainers, def.leader, def.partner, def.guide, ...(def.chats || [])].filter(Boolean)) {
      expect(landOn(def, b, roomOf(def, p.room), p.x, p.z, 0), `${id} ${p.art} ${p.x},${p.z}`).not.toBeNull();
      expect(people.rows[p.art], `${id} ${p.art}`).toBeTruthy();
    }
    for (const room of def.rooms) for (const rows of [room.tiles, room.art, room.dusk]) expect([rows.length, new Set(rows.map((r) => r.length)).size, rows[0].length], `${id} ${room.id}`).toEqual([room.tiles.length, 1, room.tiles[0].length]);
  }
});

test('자료: 인물 시트는 스물여덟 줄이고 모두 쓰인다. 여덟째 관장은 윤진이다', () => {
  const png = readFileSync(new URL(`../../public/v2/games/pokemon/assets/${people.sheet}`, import.meta.url));
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([12 * 32, 28 * 32]);
  const used = new Set([...Object.values(people.players), ...Object.values(gyms).flatMap((def) => [...def.trainers, ...(def.chats || []), def.leader, def.partner, def.guide].filter(Boolean).map((p) => p.art))]);
  expect([...used].sort()).toEqual(Object.keys(people.rows).sort());
  expect(Object.values(people.rows).map(([row]) => row)).toEqual(Array.from({ length: 28 }, (_, i) => i));
  expect([gyms[ICE].leader.art, stageOf(ICE).boss.nameKo]).toEqual(['wallace', '윤진']);
});

test('장소 그림: 길 62곳, 마을과 이름 있는 곳 30곳, 바닷속 7곳이 모두 다르다', () => {
  const roads = story.stages.map((s) => s.scenery?.picture).filter(Boolean);
  const under = story.stages.map((s) => s.scenery?.underPicture).filter(Boolean);
  const places = Object.values(world.pictures);
  expect([roads.length, places.length, under.length]).toEqual([62, 30, 7]);
  expect(new Set([...roads, ...places, ...under]).size).toBe(99);
});

/* ---------------- the way to the leader ---------------- */

/** Every board that can be reached, by presses and by what the player uses. Which of them have no way on to the leader? */
function explore(id, most = 60000) {
  const def = gyms[id];
  const beaten = everybody(id);
  const seen = new Map();
  const row = [];
  const from = [];
  const put = (b, by) => { const k = keyOf(b); let i = seen.get(k); if (i == null) { i = seen.size; seen.set(k, i); row.push(b); from.push([]); } if (by != null) from[i].push(by); };
  put(newBoard(def));
  const won = [];
  for (let i = 0; i < row.length && row.length < most; i += 1) for (const dir of 'udlr') for (const use of [false, true]) {
    const b = structuredClone(row[i]);
    if (use) b.dir = dir;
    const res = use ? actGym(def, b, { beaten }) : moveGym(def, b, dir, { beaten });
    if (res.boss) won.push(i);
    else if (!res.leave) put(b, i);
  }
  const good = new Set(won);
  for (const i of good) for (const j of from[i]) good.add(j);
  return { states: row.length, leader: won.length > 0, lost: row.filter((_, i) => !good.has(i)) };
}
for (const id of Object.keys(gyms).filter((k) => k !== ICE)) {
  test(`탐색: ${stageOf(id).locationKo} 체육관은 어떤 상태에서도 관장에게 갈 수 있다`, () => {
    const { states, leader, lost } = explore(id);
    expect([leader, states < 60000, lost.slice(0, 3)]).toEqual([true, true, []]);
  });
}

/** A way over every tile of a room of ice, from where it is entered. */
function strokeOf(no) {
  const def = gyms[ICE];
  const { tiles } = def.rooms[0];
  const [z0, z1] = def.ice[no];
  const cells = tiles.flatMap((r, z) => [...r].map((c, x) => [x, z, c])).filter(([, z, c]) => c === 'k' && z >= z0 && z <= z1);
  const no2 = new Map(cells.map(([x, z], i) => [`${x},${z}`, i]));
  const near = cells.map(([x, z]) => Object.entries(DIRS).map(([d, [a, b]]) => [no2.get(`${x + a},${z + b}`), d]).filter(([v]) => v != null));
  const seen = new Set([cells.findIndex(([x, z]) => z === z1 && tiles[z + 1][x] !== '#')]);
  const way = [];
  const go = (now) => {
    if (seen.size === cells.length) return true;
    let ends = 0;
    for (let i = 0; i < cells.length; i += 1) if (!seen.has(i)) { const open = near[i].filter(([j]) => !seen.has(j) || j === now).length; if (!open) return false; if (open === 1) ends += 1; }
    if (ends > 1) return false;
    return near[now].some(([j, d]) => { if (seen.has(j)) return false; seen.add(j); way.push(d); if (go(j)) return true; seen.delete(j); way.pop(); return false; });
  };
  return go([...seen][0]) ? way : null;
}
const press = (def, b, way, beaten) => { let res; for (const dir of way) res = moveGym(def, b, dir, { beaten }); return res; };

test('루네 얼음: 세 방 모두 한 번씩만 밟고 지날 수 있고, 다 밟으면 계단이 열려 관장까지 간다', () => {
  const def = gyms[ICE];
  const beaten = everybody(ICE);
  const b = at(ICE);
  const room = def.rooms[0];
  const sizes = [];
  for (const [no, [z0, z1]] of def.ice.entries()) {
    // Up the stairs to the first tile of the room, then over all of it.
    for (let i = 0; i < 9 && !(tileAt(room, b.x, b.z) === 'k' && b.z === z1); i += 1) {
      const way = pathToTile(def, b, 8, z1, { beaten }) || [...floodGym(def, b, { beaten }).rest.values()].sort((p, q) => p.z - q.z)[0];
      press(def, b, Array.isArray(way) ? way : pathToTile(def, b, way.x, way.z, { beaten }), beaten);
    }
    expect([b.room, b.z], `방 ${no}`).toEqual(['f1', z1]);
    sizes.push(iceLeft(def, b) + 1);
    expect(moveGym(def, structuredClone(at(ICE, { x: 8, z: z0 })), 'u', { beaten }).frames[0].type, '아직 막힌 계단').toBe('bump');
    const { frames } = press(def, b, strokeOf(no), beaten);
    expect(frames.at(-1), `방 ${no}`).toEqual({ type: 'stairs', no });
    expect([b.cracks, iceAt(def, b, room, b.x, b.z)]).toEqual([[], 'firm']);
  }
  expect(sizes).toEqual([7, 19, 40]);
  expect(b.open).toBe(7);
  let boss = false;
  for (let i = 0; i < 9 && !boss; i += 1) {
    const leader = goalsOf(ICE, b).find((t) => t.kind === 'leader');
    if (leader) boss = Boolean(press(def, b, [...leader.way, leader.dir], beaten).boss);
    else { const { x, z } = [...floodGym(def, b, { beaten }).rest.values()].sort((p, q) => p.z - q.z)[0]; press(def, b, pathToTile(def, b, x, z, { beaten }), beaten); }
  }
  expect(boss).toBe(true);
});

/* ---------------- the machinery ---------------- */

test('루네 얼음: 금 간 칸을 또 밟으면 아래층 같은 자리로 떨어지고, 방을 나오면 다시 얼고, 연 계단은 그대로다', () => {
  const def = gyms[ICE];
  const beaten = everybody(ICE);
  const b = at(ICE, { x: 8, z: 20 });
  expect(moveGym(def, b, 'u', { beaten }).frames.at(-1)).toMatchObject({ type: 'crack', left: 6 });
  moveGym(def, b, 'u', { beaten });
  expect([b.cracks.length, iceAt(def, b, def.rooms[0], 8, 19)]).toEqual([2, 'cracked']);
  expect(goalsOf(ICE, b).some((t) => t.kind === 'crack')).toBe(true);
  const walked = floodGym(def, b, { beaten });
  expect(Math.max(...[...walked.rest.values()].map((s) => s.thin))).toBeLessThanOrEqual(3); // no more than three tiles at a time
  expect(walked.rest.has('8,19')).toBe(false); // and never over a crack
  const fall = moveGym(def, b, 'd', { beaten });
  expect(fall.frames.at(-1)).toMatchObject({ type: 'door', why: 'drop' });
  expect([b.room, b.x, b.z, b.cracks]).toEqual(['b1', 8, 19, []]);
  const back = at(ICE, { x: 8, z: 19, open: 0, cracks: [19 * 128 + 8] });
  expect(moveGym(def, back, 'd', { beaten }).frames.at(-1)).toEqual({ type: 'freeze' });
  expect(back.cracks).toEqual([]);
  const rs = { stageId: ICE, stageProgress: {}, gymPuzzle: { boards: { [ICE]: at(ICE, { room: 'b1', x: 6, z: 24, open: 3 }) }, solved: [], skipped: [] } };
  leaveGymBoard(db, rs, ICE);
  expect(rs.gymPuzzle.boards[ICE]).toMatchObject({ room: 'f1', x: 8, z: 25, open: 3 });
});

test('무로 불빛: 스위치에 서 있는 동안 그 통로가 밝고, 이긴 사람 둘레 다섯 칸은 계속 밝고, 모두 이기면 도장이 다 밝다', () => {
  const def = gyms[LIGHTS];
  const none = new Set();
  const [[x, z, [x0, z0]]] = def.lights;
  expect([lightAt(def, at(LIGHTS, { x, z }), x0, z0, none), lightAt(def, at(LIGHTS), x0, z0, none)]).toEqual([2, 0]);
  const b = at(LIGHTS);
  expect([1, 2, 3, 4].map((d) => lightAt(def, b, b.x, b.z - d, none))).toEqual([2, 2, 1, 0]);
  const [t] = def.trainers;
  expect([5, 6, 7].map((d) => lightAt(def, b, t.x, t.z - d, new Set([t.id])))).toEqual([2, 1, 0]);
  expect(lightAt(def, b, 1, 7, everybody(LIGHTS))).toBe(2);
  expect(lightAt(def, b, def.leader.x, def.leader.z, none)).toBe(2);
  expect(floodGym(def, b, { beaten: everybody(LIGHTS) }).rest.has('9,7')).toBe(true); // the dark is floor all the same
});

test('보라 울타리: 밟을 때마다 빨강과 파랑이 서로 바뀌고, 닫힌 울타리 위에 서는 일이 없다', () => {
  const def = gyms[FENCES];
  const beaten = everybody(FENCES);
  const b = at(FENCES);
  const press1 = goalsOf(FENCES, b).filter((t) => t.kind === 'fence');
  expect([press1.length > 0, new Set(press1.map((t) => t.opens)).size]).toEqual([true, 1]);
  const [t] = press1;
  const shut = ['r', 'b'].map((c) => def.fences[c].every(([x, z]) => isFenced(def, b, x, z)));
  expect(shut).toEqual([false, true]);
  expect(press(def, b, t.way, beaten).frames.at(-1)).toEqual({ type: 'fence', to: 1 });
  expect(['r', 'b'].map((c) => def.fences[c].every(([x, z]) => isFenced(def, b, x, z)))).toEqual([true, false]);
  const both = new Set(Object.values(def.fences).flat().map(String));
  expect(def.presses.filter((p) => both.has(String(p)))).toEqual([]);
});

test('용암 구멍: 같은 자리의 위아래 층으로 옮기고, 지나온 구멍은 번호로 기억된다. 김이 약하면 올라가지 못한다', () => {
  const def = gyms[HOLES];
  const beaten = everybody(HOLES);
  expect(def.holes.length).toBe(20);
  const covered = []; // the five upstairs sit up to the neck in one, as in the original
  for (const [i, [above, below, up]] of def.holes.entries()) {
    const [room, x, z] = above;
    if (def.trainers.some((t) => t.room === room && t.x === x && t.z === z)) { covered.push(i); continue; }
    const near = Object.entries(DIRS).find(([, [dx, dz]]) => tileAt(roomOf(def, room), x - dx, z - dz) === '.' && !def.holes.some(([[, a, c]]) => a === x - dx && c === z - dz) && !def.statues.some((s) => s.room === room && s.x === x - dx && s.z === z - dz));
    expect(near, `구멍 ${i + 1}`).toBeTruthy();
    const b = at(HOLES, { room, x: x - near[1][0], z: z - near[1][1] });
    moveGym(def, b, near[0], { beaten });
    expect([b.room, b.x, b.z, b.seen], `구멍 ${i + 1}`).toEqual([...below, [i]]);
    if (!up) expect(goalsOf(HOLES, at(HOLES, { room: 'b1', x: 0, z: 21 })).some((t) => t.kind === 'hole' && t.i === i)).toBe(false);
  }
  expect(covered.length).toBe(5);
});

test('등화 문: 방의 트레이너를 이겨야 열리고, 문패는 다음 방의 이름이고, 되돌아갈 수 있으며, 종길은 보는 것만으로 싸우지 않는다', () => {
  const def = gyms[DOORS];
  for (const room of def.rooms) for (const way of room.ways || []) {
    expect(roomOf(def, way.to).nameKo).toBe(way.signKo);
    const shut = at(DOORS, { room: room.id, x: way.x, z: 2 });
    if (way.id) { expect(moveGym(def, shut, 'u', { beaten: new Set() }).frames[0].type, `${room.id}→${way.to}`).toBe('bump'); }
    const b = at(DOORS, { room: room.id, x: way.x, z: 2 });
    moveGym(def, b, 'u', { beaten: everybody(DOORS) });
    expect([b.room, b.x, b.z]).toEqual([way.to, ...way.at]);
    moveGym(def, b, 'd', { beaten: everybody(DOORS) });
    expect(b.room, `${way.to}에서 되돌아가기`).toBe(room.id);
  }
  const b = at(DOORS, { room: 'norman', x: 4, z: 5 });
  expect(moveGym(def, b, 'u', { beaten: new Set() })).toMatchObject({ boss: false, meet: null });
  expect(goalsOf(DOORS, b)[0]).toMatchObject({ kind: 'leader' });
});

test('검방울 회전문: 팔을 밀면 반의반 바퀴 돌고, 누름 한 번에 한 문만 돌고, 벽에 걸리면 밀리지 않는다', () => {
  const def = gyms[GATES];
  const beaten = everybody(GATES);
  const b = at(GATES);
  const [t] = goalsOf(GATES, b).filter((o) => o.kind === 'turnstile');
  const before = turnedBy(b, t.i);
  const { frames } = press(def, b, t.way, beaten);
  expect(frames.filter((f) => f.type === 'turnstile')).toEqual([{ type: 'turnstile', i: t.i, from: before, by: t.by, to: (before + t.by + 4) % 4 }]);
  expect([b.x, b.z]).toEqual([t.x, t.z]);
  let [stuck, turned] = [0, 0];
  for (const room of def.rooms) room.tiles.forEach((row, z) => [...row].forEach((c, x) => { for (const dir of 'udlr') { if (c !== '.') return; const o = at(GATES, { x, z }); const was = o.turns; const [f] = moveGym(def, o, dir, { beaten }).frames; if (f?.on === 'arm') { stuck += 1; expect([o.turns, o.x, o.z]).toEqual([was, x, z]); } else if (f?.type === 'turnstile') turned += 1; } }));
  expect(turned).toBeGreaterThan(5);
  expect(stuck).toBeGreaterThan(0);
});

test('이끼 화살표: 끝까지 흘러가고, 별 스위치가 화살표를 돌리고, 풍 다음에 란과 싸운다', () => {
  const def = gyms[ARROWS];
  const beaten = everybody(ARROWS);
  const b = at(ARROWS);
  const spin = goalsOf(ARROWS, b).find((t) => t.kind === 'spin' && t.tiles.length > 4);
  const { frames } = press(def, b, spin.way, beaten);
  expect(frames.filter((f) => f.type === 'glide').length).toBe(spin.tiles.length - 1);
  expect([b.x, b.z]).toEqual(spin.tiles.at(-1));
  def.turns.forEach(([x, z], i) => expect(arrowAt(def, at(ARROWS), def.rooms[0], x, z), `스위치 ${i}`).not.toBe(arrowAt(def, at(ARROWS, { flip: 1 << i }), def.rooms[0], x, z)));

  const stage = stageOf(ARROWS);
  const rs = { ...createEmptyRegionState(REGION), stageId: ARROWS, stageProgress: { trainerIdx: 0 } };
  solveGymPuzzle(db, rs, ARROWS);
  expect(stage.trainers[rs.stageProgress.trainerIdx].id).toBe('leader_tate');
  rs.stageProgress.trainerIdx += 1; // Tate was beaten, Liza was not
  expect(pairAgain(db, rs)).toBe(false);
  rs.stageProgress.outsideGym = true;
  expect([pairAgain(db, rs), stage.trainers[rs.stageProgress.trainerIdx].id]).toEqual([true, 'leader_tate']);
});

test('이끼 스피드 모드: 란에게 지면 손으로 할 때처럼 풍부터 다시 싸운다', async () => {
  const stage = stageOf(ARROWS);
  const party = [createMon(db, '129', 5, { moves: ['splash'], shiny: false })];
  const before = db.story.stages.slice(0, db.story.stages.indexOf(stage)).map((s) => s.id);
  const rs = normalizeRegionState({
    ...createEmptyRegionState(REGION), started: true, starterKey: '252', starterSlug: 'treecko', party, badges: ['1', '2', '3', '4', '5', '6'], completedStages: before, stageId: ARROWS,
    stageProgress: { dialogueIdx: 999, trainerIdx: stage.trainers.length }, gymPuzzle: { solved: [ARROWS], skipped: [], boards: {} },
  }, REGION);
  const met = [];
  const api = { points: { balance: () => 999, spend: () => true, onChange: () => () => {} } };
  await runSpeedMode(db, rs, api, {
    world: db.world, goesOn: () => met.length < 2,
    onTurn: (battle) => { const who = battle.enemyTrainer?.id; if (who && met.at(-1) !== who) met.push(who); },
  });
  expect(met).toEqual(['leader_liza', 'leader_tate']);
});

/* ---------------- saving ---------------- */

test('저장: 판의 상태는 새로고침해도 같고, 망가진 판은 처음부터다. 건너뛰면 트레이너가 차례로 나온다', () => {
  for (const [id, def] of Object.entries(gyms)) {
    const rs = { ...createEmptyRegionState(REGION), stageId: id, stageProgress: { trainerIdx: 0 } };
    const b = gymBoard(db, rs, id);
    for (let i = 0; i < 3; i += 1) { const t = goalsOf(id, b).find((o) => !['leader', 'crack', 'exhibit', 'chat', 'back', 'trainer'].includes(o.kind)); if (t) press(def, b, t.way, everybody(id)); }
    if (def.ice) press(def, b, pathToTile(def, b, 8, 19, { beaten: everybody(id) }) || [], everybody(id));
    const again = normalizeRegionState(JSON.parse(JSON.stringify(rs)), REGION);
    expect(gymBoard(db, again, id), id).toEqual(b);
    for (const broken of [{ x: 0, z: 0 }, { room: 'nowhere' }, { flip: 99 }, { turns: 4 ** 9 }, { open: 99 }, { cracks: 'x' }, { seen: 'x' }]) {
      const [key] = Object.keys(broken);
      if (!(key in b) || (key === 'x' && tileAt(roomOf(def, newBoard(def).room), 0, 0) !== '#')) continue;
      again.gymPuzzle.boards[id] = { ...structuredClone(b), ...broken };
      expect(gymBoard(db, normalizeRegionState(JSON.parse(JSON.stringify(again)), REGION), id), `${id} ${key}`).toEqual(newBoard(def));
    }
    const skipped = { ...createEmptyRegionState(REGION), stageId: id, stageProgress: { trainerIdx: 0 } };
    solveGymPuzzle(db, skipped, id, { skipped: true });
    expect([isGymPuzzleSolved(skipped, id), skipped.stageProgress.trainerIdx, skipped.gymPuzzle.skipped]).toEqual([true, 0, [id]]);
  }
  expect(GYM_SKIP_COST).toBe(3);
});

/* ---------------- on a page ---------------- */

const BASE = '/v2/games/pokemon/';
const canvas = (page) => page.locator('.pk-gym-canvas');
const settled = async (page) => { for (const name of ['data-pk-walk', 'data-pk-pan']) await expect(canvas(page)).toHaveAttribute(name, ''); };
/** The floor of a Gym by itself, with a story around it that only counts: what the player pays, whom they battle, who is beaten. */
async function mountGym(page, id, { width = 390, height = 330, over = {}, wins = [] } = {}) {
  await page.setViewportSize({ width, height: height + 420 });
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}${BASE}style.css`);
  await page.setContent(`<!doctype html><body style="margin:0"><div class="game-host" data-game="pokemon"><div class="pk-root"><div id="view" style="position:relative;height:${height}px"></div><p id="line"></p><div id="controls" class="pk-controls-slot"></div><div id="modal"></div></div></div>`);
  await page.evaluate(async ([base, region, stageId, more, won]) => {
    globalThis.__pkFastAnim = true;
    const json = async (name) => (await fetch(`${base}data/${name}.json`)).json();
    const { createGymPuzzleFeature } = await import(`${base}ui/gym_puzzle.mjs`);
    const { normalizeGymPuzzle, newBoard: fresh } = await import(`${base}engine/gym_puzzle.mjs`);
    const { recordTrainerWin } = await import(`${base}engine/trainers.mjs`);
    const game = { region: { id: region }, story: await json(`${region}_story`), gym_puzzles: await json(`${region}_gym_puzzles`) };
    const stage = game.story.stages.find((s) => s.id === stageId);
    const rs = { stageId, party: [{ hp: 1 }], completedStages: [], stageProgress: { dialogueIdx: stage.dialogues.length, enteredAt: stage.dialogues.length, trainerIdx: 0 }, trainerWins: Object.fromEntries(won.map((t) => [t, 0])),
      gymPuzzle: { boards: { [stageId]: { ...fresh(game.gym_puzzles.gyms[stageId]), ...more } }, solved: [], skipped: [] } };
    const log = globalThis.__gym = { rs, paid: [], fights: [], left: 0 };
    const [view, line, slot, modal] = ['view', 'line', 'controls', 'modal'].map((name) => document.getElementById(name));
    const feature = createGymPuzzleFeature({
      db: game, rs: () => rs, isBusy: () => false, devOn: () => false, toast() {}, updateHeader() {}, openModal: (node) => modal.replaceChildren(node), closeModal: () => modal.replaceChildren(),
      persist: async () => { rs.gymPuzzle = normalizeGymPuzzle(JSON.parse(JSON.stringify(rs.gymPuzzle))); },
      renderCurrentView: () => { if (!feature.ownsView(rs)) view.replaceChildren(); else feature.renderView(); feature.onView(rs); },
      stageUI: { showTownScene: ({ message, view: node }) => { line.textContent = message; if (node.parentNode !== view) view.replaceChildren(node); }, setRoadTrainers() {} },
      renderControls: (_, { node }) => slot.replaceChildren(node), leaveGym: () => { log.left += 1; }, payFor: async ({ cost, run }) => { log.paid.push(cost); return run(rs); },
      startBattle: async (opts) => { log.fights.push({ gymPuzzle: opts.gymPuzzle, special: opts.special ?? null }); recordTrainerWin(rs, stage.trainers.find((t) => t.id === opts.gymPuzzle.trainerId)); feature.renderView(); },
    });
    feature.renderView();
  }, [BASE, REGION, id, over, wins]);
  await expect(canvas(page)).toHaveAttribute('data-pk-gym-canvas', id);
  await settled(page);
}
/** A pinch on a trackpad round the point `[x, y]` of the page, `n` small steps in (or out, below 0). */
const pinch = (page, n, [x, y]) => canvas(page).evaluate(async (c, [steps, clientX, clientY]) => {
  for (let i = 0; i < Math.abs(steps); i += 1) {
    c.dispatchEvent(new WheelEvent('wheel', { deltaY: steps > 0 ? -30 : 30, ctrlKey: true, clientX, clientY, bubbles: true, cancelable: true }));
    await new Promise((done) => { requestAnimationFrame(done); });
  }
}, [n, x, y]);
const middleOf = (page, at0) => canvas(page).evaluate((c, [tx, tz]) => { const [ox, oy, k] = c.dataset.pkCorner.split(',').map(Number); const box = c.getBoundingClientRect(); return [box.x + ((ox + (tx * 16 + 8) * k) * box.width) / c.width, box.y + ((oy + (tz * 16 + 8) * k) * box.height) / c.height]; }, at0);
const tap = async (page, x, z) => {
  const [px, py] = await canvas(page).evaluate((c, [tx, tz]) => { const [ox, oy, k] = c.dataset.pkCorner.split(',').map(Number); const box = c.getBoundingClientRect(); return [box.x + ((ox + (tx * 16 + 8) * k) * box.width) / c.width, box.y + ((oy + (tz * 16 + 8) * k) * box.height) / c.height]; }, [x, z]);
  await page.mouse.click(px, py);
};
/** The presses to the leader, trainers beaten already. */
function pressesOf(id) {
  const def = gyms[id];
  const beaten = everybody(id);
  const row = [{ b: newBoard(def), way: [] }];
  const seen = new Set([keyOf(row[0].b)]);
  for (const { b, way } of row) for (const dir of 'udlr') for (const use of [false, true]) {
    const next = structuredClone(b);
    if (use) next.dir = dir;
    const res = use ? actGym(def, next, { beaten }) : moveGym(def, next, dir, { beaten });
    if (use && res.frames?.[0]?.type !== 'star' && !res.boss) continue;
    const all = [...way, { dir, from: b, to: next, boss: Boolean(res.boss) }];
    if (res.boss) return all;
    if (!res.leave && !seen.has(keyOf(next))) { seen.add(keyOf(next)); row.push({ b: next, way: all }); }
  }
  return null;
}

for (const id of Object.keys(gyms).filter((k) => k !== ICE)) {
  test(`맵만 눌러 풀기: ${stageOf(id).locationKo}`, async ({ page }) => {
    test.setTimeout(120000);
    await mountGym(page, id, { wins: folkOf(id) });
    await expect(page.locator('[data-pk-gym-dir], .pk-gym-pad')).toHaveCount(0);
    for (const { dir, from, to, boss } of pressesOf(id)) {
      await tap(page, from.x + DIRS[dir][0], from.z + DIRS[dir][1]);
      if (boss) break;
      await expect.poll(() => canvas(page).evaluate((c) => `${c.dataset.pkRoom} ${c.dataset.pkAt}`)).toBe(`${to.room} ${to.x},${to.z}`);
      await settled(page);
      await expect(page.locator('.pk-gym-ctrl button:visible:not([data-pk-gym-act])')).toHaveCount(0);
    }
    await expect(canvas(page)).toHaveCount(0);
    expect(await page.evaluate(() => [globalThis.__gym.rs.gymPuzzle.solved, globalThis.__gym.paid])).toEqual([[id], []]);
  });
}

test('맵만 눌러 풀기: 루네의 첫 얼음 방을 누르고, 남은 얼음이 줄고, 계단이 열린다', async ({ page }) => {
  await mountGym(page, ICE, { over: { x: 8, z: 20 }, wins: folkOf(ICE) });
  const b = at(ICE, { x: 8, z: 20 });
  for (const dir of ['u', ...strokeOf(0)]) {
    await tap(page, b.x + DIRS[dir][0], b.z + DIRS[dir][1]);
    moveGym(gyms[ICE], b, dir, { beaten: everybody(ICE) });
    await expect(canvas(page)).toHaveAttribute('data-pk-at', `${b.x},${b.z}`);
    await expect(canvas(page)).toHaveAttribute('data-pk-left', `${iceLeft(gyms[ICE], b)}`);
  }
  await expect(page.locator('#line')).toContainText('계단이 열렸다');
});

test('트레이너와 눈이 마주치면 체육관 퍼즐의 배틀이고, 지방 특수 배틀이 아니다', async ({ page }) => {
  await mountGym(page, MUSEUM);
  await expect(page.locator('#line')).toContainText('맵의 바닥을 누르면 그리로 걸어가요.');
  await tap(page, 5, 12);
  await expect.poll(() => page.evaluate(() => globalThis.__gym.fights)).toEqual([{ gymPuzzle: { stageId: MUSEUM, trainerId: 'youngster_josh' }, special: null }]);
});

for (const [width, height] of [[320, 290], [360, 300], [390, 330], [1180, 330]]) {
  test(`네 구석: ${width}px에서 여덟 판의 구석 바닥이 처음 보기와 가까이 보기 모두에서 눌린다`, async ({ page }) => {
    test.setTimeout(120000);
    for (const [id, def] of Object.entries(gyms)) {
      const room = roomOf(def, def.start.room);
      const [w, d] = [room.tiles[0].length, room.tiles.length];
      const floor = room.tiles.flatMap((r, z) => [...r].map((c, x) => [x, z, c])).filter(([x, z, c]) => '.k'.includes(c) && ![...def.trainers, def.leader, def.partner, def.guide, ...def.statues, ...(def.chats || [])].some((p) => p?.room === room.id && p.x === x && p.z === z)
        && !(def.holes || []).some(([[r, a, b]]) => r === room.id && a === x && b === z) && !(def.fences && isFenced(def, newBoard(def), x, z)));
      for (const [cx, cz] of [[0, 0], [w - 1, 0], [0, d - 1], [w - 1, d - 1]]) {
        const [x, z] = [...floor].sort((a, b) => Math.hypot(a[0] - cx, a[1] - cz) - Math.hypot(b[0] - cx, b[1] - cz))[0];
        await mountGym(page, id, { width, height, over: { x, z }, wins: folkOf(id) });
        for (let i = 0; i < 2; i += 1) {
          const [inside, side] = await canvas(page).evaluate((c, [tx, tz]) => { const [ox, oy, k] = c.dataset.pkCorner.split(',').map(Number); const u = c.width / c.clientWidth; const [px, py] = [(ox + (tx * 16 + 8) * k) / u, (oy + (tz * 16 + 8) * k) / u]; return [px > 4 && py > 4 && px < c.clientWidth - 4 && py < c.clientHeight - 4, (16 * k) / u]; }, [x, z]);
          expect(inside, `${id} ${x},${z} ${i}`).toBe(true);
          if (!i && await canvas(page).getAttribute('data-pk-view') === 'near') expect(side, id).toBeGreaterThanOrEqual(22);
          await pinch(page, side < 22 ? 8 : -30, await middleOf(page, [x, z]));
        }
      }
    }
  });
}

test('작은 지도: 다른 구역을 누르면 보기만 하고 움직이지 않는다', async ({ page }) => {
  await mountGym(page, GATES);
  const at0 = await canvas(page).getAttribute('data-pk-at');
  const box = await canvas(page).boundingBox();
  await page.mouse.click(box.x + box.width - 15, box.y + 15); // the part to the north-east
  await expect(canvas(page)).toHaveAttribute('data-pk-peek', '1');
  await expect(canvas(page)).toHaveAttribute('data-pk-at', at0);
  await page.mouse.click(box.x + box.width - 15, box.y + 15);
  await expect(canvas(page)).toHaveAttribute('data-pk-peek', '');
});

test('건너뛰기는 3P를 한 번 내고, 나가기는 문밖으로 나간다', async ({ page }) => {
  await mountGym(page, FENCES);
  await page.locator('[data-pk-gym-act="leave"]').click();
  expect(await page.evaluate(() => globalThis.__gym.left)).toBe(1);
  await page.locator('[data-pk-gym-act="skip"]').click();
  await page.locator('[data-pk-gym-skip="yes"]').click();
  await expect.poll(() => page.evaluate(() => [globalThis.__gym.paid, globalThis.__gym.rs.gymPuzzle.skipped])).toEqual([[GYM_SKIP_COST], [FENCES]]);
});
