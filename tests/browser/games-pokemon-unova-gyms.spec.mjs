/** Unova: eight leaders, their badges, their teams and what they say; and the six floors that have something to work out. Aspertia and Virbank are plain halls. */
import { test, expect } from '@playwright/test';
import { existsSync } from 'node:fs';
import { lilyRide, liliesOf } from '../../public/v2/games/pokemon/engine/gym_kind_lily_pads.mjs';
import { rideShut } from '../../public/v2/games/pokemon/engine/gym_kind_directed_rides.mjs';
import { stepsLeft, windAt } from '../../public/v2/games/pokemon/engine/gym_kind_wind_gusts.mjs';
import {
  actGym, DIRS, freshBoard, GYM_SKIP_COST, gymBoard, gymPuzzleOpen, isGymPuzzleSolved, leaveGymBoard, moveGym, newBoard, normalizeGymPuzzle, resetGymBoard, roomOf, solveGymPuzzle, tileAt,
} from '../../public/v2/games/pokemon/engine/gym_puzzle.mjs';
import { glowAt, reachableTargets } from '../../public/v2/games/pokemon/engine/gym_route.mjs';
import { createEmptyRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { gameData } from './games-kit.mjs';

const { stages } = gameData('unova_story');
const { badges } = gameData('unova_rules');
const { species } = gameData('pokedex');
const moves = gameData('moves');
const abilities = gameData('abilities');
const items = gameData('items');
const size = (t) => t.replace(/\{\w+\}/g, '가나다').length;
const has = (p) => existsSync(new URL(`../../public/v2/games/pokemon/assets/${p}`, import.meta.url));

// [stage, leader, name, badge, [species, level]…, TM]
const LEADERS = [
  ['un_gym_aspertia', 'leader_cheren', '체렌', '베이직배지', [['504', 11], ['506', 13]], 'tm-work-up'],
  ['un_gym_virbank', 'leader_roxie', '보미카', '톡식배지', [['109', 16], ['544', 18]], 'tm-venoshock'],
  ['un_gym_castelia', 'leader_burgh', '아티', '비틀배지', [['541', 22], ['557', 22], ['542', 24]], 'tm-struggle-bug'],
  ['un_gym_nimbasa', 'leader_elesa', '카밀레', '볼트배지', [['587', 28], ['180', 28], ['523', 30]], 'tm-volt-switch'],
  ['un_gym_driftveil', 'leader_clay', '야콘', '퀘이크배지', [['552', 31], ['28', 31], ['530', 33]], 'tm-bulldoze'],
  ['un_gym_mistralton', 'leader_skyla', '풍란', '제트배지', [['528', 37], ['227', 37], ['581', 39]], 'tm-acrobatics'],
  ['un_gym_opelucid', 'leader_drayden', '사간', '레전드배지', [['621', 46], ['330', 46], ['612', 48]], 'tm-dragon-tail'],
  ['un_gym_humilau', 'leader_marlon', '시즈', '웨이브배지', [['565', 49], ['321', 49], ['593', 51]], 'tm-scald'],
];
const gyms = stages.filter((s) => s.type === 'gym');

test('체육관 여덟 곳이 이야기의 차례대로 서고, 배지를 하나씩 준다', () => {
  expect(gyms.map((s) => s.id)).toEqual(LEADERS.map(([id]) => id));
  expect(gyms.map((s) => s.unlockBadge)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  expect(gyms.map((s) => badges.find((b) => b.index === s.unlockBadge)).map((b) => [b.leaderId, b.leaderNameKo, b.nameKo])).toEqual(LEADERS.map(([, id, name, badge]) => [id, name, badge]));
  expect(badges.filter((b) => !has(b.icon)).map((b) => b.id)).toEqual([]);
});

for (const [id, leader, name, badge, team, tm] of LEADERS) {
  test(`${badge}: ${name}의 팀과 레벨과 말`, () => {
    const s = stages.find((x) => x.id === id);
    expect(s.boss).toMatchObject({ id: leader, nameKo: name, role: 'leader', prizeMult: 30 });
    expect(s.boss.party.map((m) => [m.key, m.level])).toEqual(team);
    expect(Object.keys(s.boss)).not.toContain('byHand');
    for (const k of ['intro', 'outro', 'rematchLineKo']) {
      expect(s.boss[k]?.trim(), k).toBeTruthy();
      expect(size(s.boss[k]), k).toBeLessThanOrEqual(56);
    }
    expect(s.rewardItems.map((r) => r.slug)).toContain(tm);
    expect(moves[tm.slice(3)], tm).toBeTruthy();
    // Whoever gives the badge has something to say before the battle and after it.
    expect([s.dialogues.length + (s.scenes?.boss?.length || 0) > 0, s.afterDialogues.some((l) => l.nameKo === name)]).toEqual([true, true]);
  });
}

test('관장과 체육관 트레이너의 그림·종·기술·특성·도구가 모두 정말 있다', () => {
  for (const s of gyms) {
    expect(s.trainers.length, s.id).toBeGreaterThan(0);
    for (const foe of [...s.trainers, s.boss]) {
      expect(has(foe.sprite), `${foe.id} ${foe.sprite}`).toBe(true);
      for (const k of ['intro', 'outro', 'rematchLineKo']) expect(foe[k]?.trim(), `${foe.id} ${k}`).toBeTruthy();
      for (const m of foe.party) {
        expect(species[m.key], `${foe.id} ${m.key}`).toBeTruthy();
        // Without a list of its own a Pokémon knows what its level teaches it.
        if (foe === s.boss) expect(m.moves.length, `${foe.id} ${m.key}`).toBeGreaterThan(0);
        expect((m.moves || []).filter((x) => !moves[x.slug ?? x]), `${foe.id} ${m.key}`).toEqual([]);
        if (m.ability) expect(abilities[m.ability], `${foe.id} ${m.ability}`).toBeTruthy();
        if (m.heldItem) expect(items[m.heldItem], `${foe.id} ${m.heldItem}`).toBeTruthy();
      }
    }
    const top = Math.max(...s.boss.party.map((m) => m.level));
    expect(s.trainers.flatMap((t) => t.party).filter((m) => m.level > top).length, s.id).toBe(0);
  }
  const ids = gyms.flatMap((s) => [...s.trainers, s.boss]).map((f) => f.id);
  expect(new Set(ids).size).toBe(ids.length);
});

/* ---------------- the floors ---------------- */

const puzzles = gameData('unova_gym_puzzles');
const floors = puzzles.gyms;
const [CASTELIA, NIMBASA, DRIFTVEIL, MISTRALTON, OPELUCID, HUMILAU] = Object.keys(floors);
const PLAIN = ['un_gym_aspertia', 'un_gym_virbank'];
const everybody = (id) => new Set(floors[id].trainers.map((t) => t.id));
/** What a board is like: not how often was pressed, nor where somebody looks. */
const keyOf = ({ n, dir, seen, ...rest }) => JSON.stringify(rest);
/** The shortest way from the door to the leader, and the one on which every trainer is beaten, as they were found on the terrain of the original (`u3` = up three times). */
const WAYS = {
  un_gym_castelia: ['u7 r2 u3 r7 u3 r u2 r2 u d10 r5 u r2 u2 l r2 u2 l3 u2 r u8',
    'u7 r2 u3 r7 u3 r u2 r2 u d10 r5 u r2 u2 l r2 u2 l r3 l5 u2 r u8'],
  un_gym_nimbasa: ['u8 l u46 r',
    'u8 l u46 r'],
  un_gym_driftveil: ['u13 l5 u15 r3 d r2 d2 r3 u r2 u8 r3 d r2 d2 r3 u r2 u2',
    'u13 l5 u15 r3 d r2 d2 r8 u r2 u2 l3 r11 u r2 u8 d3 l13 u l2 u5 d3 l8 d l2 d5 u9 r18 l6 d l2 d5 r3 u r2 u2'],
  un_gym_mistralton: ['u6 r u6 r2 u3 r u r3 u d u r2 u9 l u3 d3 l d5 l3 u d u d u d2 l2 d l5 u3 l6 u5 r u8 d u r5 u2 r5 u7 l9 u6 l r15 u2 r2 u11 l7 u2 l2',
    'u6 r u6 r2 u3 r u r3 u d u r2 u9 l u3 d3 l d5 l3 u d u d u d2 l2 d l5 u3 l6 u5 r u8 l2 u2 r u3 d u d2 r4 u4 r2 u2 r5 u7 l9 u6 l r15 u2 r2 u11 l7 u2 l2'],
  un_gym_opelucid: ['u8 l8 u27 d8 u l u4 d3 r u l u4 d3 r u4',
    'u8 l8 u27 d8 u l u4 d3 r2 u4 d3 l u l u4 d3 r2 u4 d3 l u4'],
  un_gym_humilau: ['u10 l7 u6 r u9 r2 u2 d3 r5 u3 r u11 l21 u8 r3 u9 l3 u l u r2 d r d r2 l d2 u l2 r u7',
    'u10 l7 u6 r u9 r2 u2 d3 r5 u3 r u11 l21 u10 r2 d l2 r u3 d3 r16 u18 d2 l4 u l u r2 d r d r2 l d2 u l2 r u7'],
};
const spell = (way) => way.split(' ').flatMap((w) => [...w[0].repeat(Number(w.slice(1)) || 1)]);

/** Plays a way from the door. Whoever sees the player is beaten, whoever stands in the way is spoken to; a button in a wall is pressed. */
function play(id, way) {
  const def = floors[id];
  const board = newBoard(def);
  const beaten = new Set();
  const frames = [];
  const take = (res) => { frames.push(...(res?.frames || [])); if (res?.meet) beaten.add(res.meet.id ?? res.meet); return res; };
  let boss = false;
  for (const dir of spell(way)) {
    const was = keyOf(board);
    const res = take(moveGym(def, board, dir, { beaten }));
    expect(res.leave, id).toBe(false);
    boss ||= res.boss;
    if (!boss && !res.meet && was === keyOf(board)) { board.dir = dir; boss ||= Boolean(take(actGym(def, board, { beaten }))?.boss); }
  }
  if (!boss) boss = moveGym(def, board, 'u', { beaten }).boss; // the way ends before the leader
  return { board, beaten, frames, boss };
}

/** Every board that can be reached with all trainers beaten: how many, and those from which no way leads to the leader. */
function explore(id, beaten = everybody(id), most = 60000) {
  const def = floors[id];
  const seen = new Map();
  const row = [];
  const from = [];
  const put = (b, by) => { const k = keyOf(b); let i = seen.get(k); if (i == null) { i = seen.size; seen.set(k, i); row.push(b); from.push([]); } if (by != null) from[i].push(by); };
  put(newBoard(def));
  const won = new Set();
  for (let i = 0; i < row.length && row.length < most; i += 1) for (const dir of Object.keys(DIRS)) for (const use of [false, true]) {
    const b = structuredClone(row[i]);
    if (use) b.dir = dir;
    const res = use ? actGym(def, b, { beaten }) : moveGym(def, b, dir, { beaten });
    if (res.boss) won.add(i);
    else if (!res.leave) put(b, i);
  }
  const good = new Set(won);
  for (const i of good) for (const j of from[i]) good.add(j);
  return { states: row.length, leader: won.size > 0, lost: row.filter((_, i) => !good.has(i)) };
}

test('판 자료: 여섯 체육관의 트레이너와 관장이 이야기와 같고 모두 바닥 위에 서 있다. 부채시티와 비이크시티는 판이 없다', () => {
  expect(Object.keys(floors)).toEqual(LEADERS.map(([id]) => id).filter((id) => !PLAIN.includes(id)));
  expect(Object.values(floors).map((d) => [d.id, d.kind])).toEqual([
    ['castelia_rides', 'directed_rides'], ['nimbasa_lights', 'lit_floor'], ['driftveil_belts', 'directed_rides'],
    ['mistralton_wind', 'wind_gusts'], ['opelucid_rides', 'directed_rides'], ['humilau_pads', 'lily_pads'],
  ]);
  for (const [id, def] of Object.entries(floors)) {
    expect(def.trainers.map((t) => t.id).sort(), id).toEqual(stages.find((s) => s.id === id).trainers.map((t) => t.id).sort());
    for (const p of [...def.trainers, def.leader, def.guide]) {
      expect('#q~x', `${id} ${p.art}`).not.toContain(tileAt(roomOf(def, p.room), p.x, p.z));
      expect(puzzles.people.rows[p.art], `${id} ${p.art}`).toBeTruthy();
    }
    for (const room of def.rooms) expect(new Set(room.tiles.map((r) => r.length)).size, `${id} ${room.id}`).toBe(1);
  }
});

for (const [id, [shortest, whole]] of Object.entries(WAYS)) {
  test(`정답 재생: ${stages.find((s) => s.id === id).locationKo} 체육관은 가장 짧은 길로도, 모두와 싸우는 길로도 관장에게 닿는다`, () => {
    expect(play(id, shortest).boss).toBe(true);
    const all = play(id, whole);
    expect(all.boss).toBe(true);
    // Only somebody who looks round may happen to look the other way.
    expect(floors[id].trainers.filter((p) => !all.beaten.has(p.id) && p.dirs.length < 2).map((p) => p.id)).toEqual([]);
  });

  test(`탐색: ${stages.find((s) => s.id === id).locationKo} 체육관에는 막다른 상태가 하나도 없다`, () => {
    const { states, leader, lost } = explore(id);
    expect([leader, states < 60000, lost.slice(0, 3)]).toEqual([true, true, []]);
  });
}

test('처음부터와 건너뛰기: 판만 처음으로 돌아가고, 건너뛰면 푼 것으로 치며 트레이너는 남는다', () => {
  expect(GYM_SKIP_COST).toBe(3);
  for (const id of Object.keys(floors)) {
    const stage = stages.find((s) => s.id === id);
    const db = { gym_puzzles: puzzles, story: { stages } };
    const rs = { ...createEmptyRegionState(), stageId: id, stageProgress: { dialogueIdx: stage.dialogues.length, trainerIdx: 0 } };
    expect(gymPuzzleOpen(db, rs), id).toBeTruthy();
    const fresh = keyOf(gymBoard(db, rs, id));
    for (const dir of spell(WAYS[id][0]).slice(0, 20)) moveGym(floors[id], gymBoard(db, rs, id), dir, { beaten: everybody(id) });
    expect(keyOf(gymBoard(db, rs, id)), id).not.toBe(fresh);
    expect(normalizeGymPuzzle(structuredClone(rs.gymPuzzle)), id).toEqual(rs.gymPuzzle);
    expect(keyOf(resetGymBoard(db, rs, id)), id).toBe(keyOf(freshBoard(floors[id], newBoard(floors[id]))));
    solveGymPuzzle(db, rs, id, { skipped: true });
    expect([isGymPuzzleSolved(rs, id), rs.beatenTrainers || []], id).toEqual([true, []]);
  }
});

test('구름시티: 아티의 방에서 연 고치는 나갔다 와도 열려 있다', () => {
  const def = floors[CASTELIA];
  const opener = def.rides.findIndex((r) => r.sets);
  const shut = def.rides.findIndex((r) => r.flag);
  const board = newBoard(def);
  expect(rideShut(def, board, shut, everybody(CASTELIA))).toBe('flag');
  const { room, x, z, dir } = def.rides[opener];
  Object.assign(board, { room, x, z });
  expect(moveGym(def, board, dir, { beaten: everybody(CASTELIA) }).frames.at(-1)).toMatchObject({ type: 'carry', i: opener, opens: true });
  expect(rideShut(def, board, shut, everybody(CASTELIA))).toBe('');
  const db = { gym_puzzles: puzzles, story: { stages } };
  const rs = { ...createEmptyRegionState(), stageId: CASTELIA };
  Object.assign(gymBoard(db, rs, CASTELIA), board);
  leaveGymBoard(db, rs, CASTELIA);
  expect(gymBoard(db, rs, CASTELIA)).toMatchObject({ ...def.start, open: 1, dir: expect.any(String) });
});

test('뇌문시티: 모델을 하나 이길 때마다 다음 무대가 밝아지고, 모두 이기면 어두운 곳이 없다', () => {
  const def = floors[NIMBASA];
  const beaten = new Set();
  const bright = () => def.rooms[0].tiles.reduce((n, r, z) => n + [...r].filter((_, x) => glowAt(def, x, z, beaten)).length, 0);
  const steps = [bright()];
  for (const [x0, z0, , , id] of def.glow.filter((g) => g[4])) {
    expect(glowAt(def, x0, z0, beaten), id).toBe(0);
    beaten.add(id);
    expect(glowAt(def, x0, z0, beaten), id).toBe(2);
    steps.push(bright());
  }
  expect(steps).toEqual([...steps].sort((a, b) => a - b));
  expect([steps.length, steps.at(-1)]).toEqual([4, def.rooms[0].tiles.length * def.rooms[0].tiles[0].length]);
});

test('물풍경시티: 벨트는 한쪽으로만 실어 나르고, 발판 서른여섯 곳이 모두 이어져 있다', () => {
  const def = floors[DRIFTVEIL];
  expect([def.plates.length, def.rides.length]).toEqual([36, 82]);
  const board = newBoard(def);
  for (const [i, r] of def.rides.entries()) {
    const b = { ...structuredClone(board), x: r.x, z: r.z };
    expect(moveGym(def, b, r.dir, { beaten: everybody(DRIFTVEIL) }).frames, `벨트 ${i}`).toEqual([expect.objectContaining({ type: 'carry', i, stop: true })]);
    expect([b.room, b.x, b.z], `벨트 ${i}`).toEqual(r.to);
    expect(tileAt(def.rooms[0], b.x, b.z), `벨트 ${i}`).not.toBe('#');
  }
  expect(play(DRIFTVEIL, WAYS[DRIFTVEIL][1]).board.seen.length).toBeGreaterThan(10);
});

test('궐수시티: 바람은 걸음으로만 세고, 열다섯 걸음마다 불며, 바람막이 뒤에서는 밀리지 않는다', () => {
  const def = floors[MISTRALTON];
  expect(def.wind).toMatchObject({ every: 15, warn: 8 });
  expect(tileAt(def.rooms[0], 11, 37)).toBe('N');
  for (const way of WAYS[MISTRALTON]) {
    const { frames } = play(MISTRALTON, way);
    const gusts = frames.filter((f) => f.type === 'gust');
    expect(gusts.length).toBeGreaterThan(3);
    for (const g of gusts) expect([g.x, g.z >= g.from.z, g.held ? g.z : null]).toEqual([g.from.x, true, g.held ? g.from.z : null]);
  }
  const b = newBoard(def);
  const beaten = everybody(MISTRALTON);
  for (const dir of spell(WAYS[MISTRALTON][0]).slice(0, 12)) moveGym(def, b, dir, { beaten });
  const left = stepsLeft(def, b);
  expect(left).toBeGreaterThan(0);
  const wall = Object.keys(DIRS).find((d) => { const c = structuredClone(b); return moveGym(def, c, d, { beaten }).frames[0].type === 'bump'; });
  if (wall) { moveGym(def, b, wall, { beaten }); expect(stepsLeft(def, b), '부딪힌 것은 걸음이 아니다').toBe(left); }
  expect(windAt(def, def.start.x, def.start.z)).not.toBe('0');
  // Whoever climbs into the cannon is back where it drops them, and the count is over.
  const [x, z] = def.wind.rows.flatMap((r, j) => [...r].flatMap((c, i) => (c === '3' ? [[i, j]] : [])))[0];
  const shot = { ...newBoard(def), x, z: z + 1, turns: 4 };
  expect(moveGym(def, shot, 'u', { beaten }).frames.at(-1)).toMatchObject({ type: 'cannon', x: def.wind.back[0], z: def.wind.back[1] });
  expect(shot.turns).toBe(0);
});

test('쌍용시티: 그 단을 지키는 트레이너를 이겨야 용이 움직이고, 사람이 선 자리는 밟지 못한다', () => {
  const def = floors[OPELUCID];
  const nobody = new Set();
  const held = def.rides.map((r, i) => [r, i]).filter(([r]) => r.need);
  expect(held.length).toBeGreaterThan(0);
  for (const [r, i] of held) expect([rideShut(def, { ...newBoard(def), open: 1 }, i, nobody), rideShut(def, { ...newBoard(def), open: 1 }, i, new Set(r.need.slice(0, 1)))]).toEqual(['need', '']);
  let spots = 0;
  for (const room of def.rooms) room.tiles.forEach((row, z) => [...row].forEach((c, x) => {
    if (c !== 'P') return;
    spots += 1;
    for (const [dir, [dx, dz]] of Object.entries(DIRS)) {
      const b = { ...newBoard(def), room: room.id, x: x - dx, z: z - dz };
      if ('#'.includes(tileAt(room, b.x, b.z))) continue;
      moveGym(def, b, dir, { beaten: everybody(OPELUCID) });
      expect([b.x, b.z], `${room.id} ${x},${z} ${dir}`).not.toEqual([x, z]);
    }
  }));
  expect(spots).toBe(3);
});

test('기하시티: 연잎은 길의 끝까지 실어 나르고, 탄 것만 되돌릴 수 있으며, 지름길은 안 움직인 잎만 옮긴다', () => {
  const def = floors[HUMILAU];
  expect([def.lanes.length, def.lilies.length, def.liliesLater.length, def.undo]).toEqual([37, 11, 11, true]);
  const board = newBoard(def);
  const beaten = everybody(HUMILAU);
  let rides = 0;
  let opened = 0;
  for (const dir of spell(WAYS[HUMILAU][0])) {
    const before = structuredClone(board);
    const { frames } = moveGym(def, board, dir, { beaten });
    const lily = frames.find((f) => f.type === 'lily');
    expect(frames.some((f) => f.undo)).toBe(Boolean(lily));
    if (!lily) { expect(board.carts).toEqual(before.carts); continue; }
    rides += 1;
    expect(lily).toMatchObject(lilyRide(def, before, before.x, before.z, dir));
    if (!lily.push) expect(lily.far).toBe(def.lanes[lily.lane].length - 3);
    expect(liliesOf(board)[lily.i]).toEqual([board.x, board.z]);
    // Taken back, the same press does the same again.
    const again = structuredClone(before);
    moveGym(def, again, dir, { beaten });
    expect(again).toEqual(board);
    if (lily.opens) { opened += 1; liliesOf(board).forEach((p, i) => { if (!((board.flip >> i) & 1)) expect(p, `잎 ${i}`).toEqual(def.liliesLater[i]); }); }
  }
  expect(rides).toBeGreaterThan(8);
  const short = def.lanes[def.shortcut];
  const b = { ...newBoard(def), x: short.x, z: short.z };
  b.carts.splice(0, 2, short.x + DIRS[short.dir][0] * 2, short.z + DIRS[short.dir][1] * 2);
  b.flip = 1;
  const { frames: [lily] } = moveGym(def, b, short.dir, { beaten });
  expect(lily).toMatchObject({ type: 'lily', opens: true });
  liliesOf(b).forEach((p, i) => { if (!((b.flip >> i) & 1)) expect(p, `잎 ${i}`).toEqual(def.liliesLater[i]); });
});

test('누를 곳: 여섯 체육관 모두 문에서 누를 것이 있고, 그 길을 밟으면 정말 거기에 닿는다', () => {
  for (const [id, def] of Object.entries(floors)) {
    const beaten = everybody(id);
    const goals = reachableTargets(def, newBoard(def), { beaten });
    expect(goals.length, id).toBeGreaterThan(0);
    for (const goal of goals.filter((t) => ['ride', 'plate', 'lily'].includes(t.kind))) {
      const b = newBoard(def);
      let res;
      for (const dir of goal.way) res = moveGym(def, b, dir, { beaten });
      expect(res.frames.map((f) => f.type), `${id} ${goal.key}`).toContain({ ride: 'carry', plate: 'plate', lily: 'lily' }[goal.kind]);
    }
  }
});
