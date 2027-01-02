/** The floors inside the Gyms: every one of them can be walked to its leader, its machinery works as in the originals, and the walk, the battles on it, the save and the price of skipping go together. */
import { test, expect } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import {
  actGym, clockStage, DIRS, GYM_PUZZLE_KO, GYM_SKIP_COST, gymBeaten, gymBoard, gymPuzzleOpen, isGymPuzzleSolved, landOn, moveGym, newBoard, normalizeGymPuzzle,
  personAt, resetGymBoard, roomOf, solveGymPuzzle, spottedBy, thingAt, tileAt,
} from '../../public/v2/games/pokemon/engine/gym_puzzle.mjs';
import { GYM_METHODS, gymKindOf, registeredGymKinds } from '../../public/v2/games/pokemon/engine/gym_registry.mjs';
import { floodGym, litAt, pathToTile, reachableTargets, slidesFrom } from '../../public/v2/games/pokemon/engine/gym_route.mjs';
import { runSpeedMode } from '../../public/v2/games/pokemon/engine/speed.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import '../../public/v2/games/pokemon/ui/gym_kind_directed_rides.mjs';
import '../../public/v2/games/pokemon/ui/gym_kind_lily_pads.mjs';
import '../../public/v2/games/pokemon/ui/gym_kind_wind_gusts.mjs';
import { raftLinks } from '../../public/v2/games/pokemon/ui/gym_paint_pool.mjs';
import { expectNoOverflow, gameData, openGame, patchState, playUntil, readState, winBattle } from './games-kit.mjs';

const REGION = 'sinnoh';
const story = gameData(`${REGION}_story`);
const db = { gym_puzzles: gameData(`${REGION}_gym_puzzles`), story, rules: gameData('rules') };
const { gyms } = db.gym_puzzles;
const [CLOCK, DARK, BAGS, WATER, LIFTS, ICE, GEARS] = Object.keys(gyms);
const stageOf = (id) => story.stages.find((s) => s.id === id);
const folkOf = (id) => { const s = stageOf(id); return [...s.trainers, ...(s.extraTrainers || [])].map((t) => t.id); };
const everybody = (def) => new Set(def.trainers.map((t) => t.id));
const steady = () => 0.3;
/** A board of `def` with some of it changed; it stands on the floor. */
const board = (def, over = {}) => {
  const b = { ...newBoard(def, steady), ...over };
  if (over.h == null) b.h = landOn(def, b, roomOf(def, b.room), b.x, b.z, 0)?.h ?? 0;
  return b;
};
/** Plays `way` letter by letter; every frame that came out of it. */
const walk = (def, b, way, beaten = everybody(def)) => [...way].flatMap((dir) => moveGym(def, b, dir, { beaten, rng: steady }).frames);

/* ---------------- the way to the leader ---------------- */

const keyOf = ({ n, dir, folk, ...rest }) => JSON.stringify(rest);
const beside = (def, b, id) => Object.keys(DIRS).find((d) => thingAt(def, b, b.x + DIRS[d][0], b.z + DIRS[d][1])?.person?.id === id);
/** The shortest way to the leader (or beside the trainer `to`), or null. Whoever is not in `beaten` is walked into like everybody else. */
function plan(def, from, beaten, to = '') {
  const seen = new Set([keyOf(from)]);
  let row = [{ b: from, back: null }];
  while (row.length) {
    const next = [];
    for (const s of row) {
      for (const dir of Object.keys(DIRS)) {
        const b = structuredClone(s.b);
        const res = moveGym(def, b, dir, { beaten, rng: steady });
        const now = { b, back: s, dir };
        if (to ? beside(def, b, to) : res.boss) { const way = []; for (let t = now; t.back; t = t.back) way.unshift(t.dir); return way; }
        const key = keyOf(b);
        if (res.boss || res.leave || seen.has(key)) continue;
        seen.add(key);
        next.push(now);
      }
    }
    row = next;
  }
  return null;
}
/** The same for the punching bags: the floor is flooded on a plain grid, the engine is asked for the hits only. */
function planBags(def) {
  const beaten = everybody(def);
  const [{ tiles, h }] = def.rooms;
  const W = tiles[0].length;
  const base = tiles.flatMap((r) => [...r].map((c) => (c === '#' ? 1 : 0)));
  for (const p of [...def.trainers, def.leader, ...(def.guide ? [def.guide] : [])]) base[p.z * W + p.x] = 1;
  const high = h.flatMap((r) => [...r].map((c) => (c === '-' ? -9 : parseInt(c, 36))));
  const step = { u: -W, d: W, l: -1, r: 1 };
  const goal = (def.leader.z + 1) * W + def.leader.x;
  const flood = (b) => {
    const grid = Uint8Array.from(base);
    b.bags.forEach(([x, z]) => { grid[z * W + x] = 2; });
    def.tires.forEach(([x, z], i) => { if (!((b.gone >> i) & 1)) grid[z * W + x] = 1; });
    const from = new Map([[b.z * W + b.x, null]]);
    const hits = [];
    for (const s of from.keys()) {
      for (const dir of Object.keys(step)) {
        const t = s + step[dir];
        if (grid[t] === 2) hits.push([s, dir]);
        else if (!grid[t] && !from.has(t) && Math.abs(high[t] - high[s]) < 2.5) from.set(t, [s, dir]);
      }
    }
    return { from, hits };
  };
  const wayIn = (from, s) => { let out = ''; for (let p = from.get(s); p; p = from.get(p[0])) out = p[1] + out; return out; };
  const seen = new Set();
  let row = [{ b: newBoard(def), way: '' }];
  while (row.length) {
    const next = [];
    for (const { b, way } of row) {
      const { from, hits } = flood(b);
      if (from.has(goal)) return [...`${way}${wayIn(from, goal)}u`];
      const key = `${Math.min(...from.keys())}|${b.bags}|${b.gone}`;
      if (seen.has(key)) continue;
      seen.add(key);
      for (const [s, dir] of hits) {
        const c = { ...b, x: s % W, z: Math.floor(s / W), dir, bags: b.bags.map((p) => [...p]) };
        const { frames: [hit] } = actGym(def, c, { beaten });
        if (`${hit.from}` !== `${hit.to}`) next.push({ b: c, way: way + wayIn(from, s) + dir });
      }
    }
    row = next;
  }
  return null;
}
/** Plays from the door like a player: whoever is met is beaten and stays so. `{ met, way, boss }`, `way` = every press. */
function playThrough(def) {
  const b = newBoard(def, steady);
  const won = new Set(def.clock ? def.trainers.map((t) => t.id).filter((id) => !def.clock.order.includes(id)) : []);
  const met = [];
  let way = '';
  for (let round = 0; round <= def.trainers.length; round += 1) {
    // The hands of the clock turn when somebody is spoken to and beaten.
    const next = def.clock?.order.find((id) => !won.has(id));
    if (next) {
      const to = beside(def, b, next) ? [] : plan(def, structuredClone(b), won, next);
      if (!to || plan(def, structuredClone(b), won)) return { met, way, boss: false };
      for (const dir of to) moveGym(def, b, dir, { beaten: won });
      way += to.join('');
      b.dir = beside(def, b, next);
      met.push(actGym(def, b, { beaten: won }).meet.id);
      won.add(next);
      continue;
    }
    const found = def.tires ? planBags(def) : plan(def, structuredClone(b), def.clock ? won : everybody(def));
    if (!found) return { met, way, boss: false };
    for (const dir of found) {
      const res = moveGym(def, b, dir, { beaten: won, rng: steady });
      way += dir;
      if (res.boss) return { met, way, boss: true };
      if (!res.meet) continue;
      won.add(res.meet.id);
      met.push(res.meet.id);
      if (!def.tires) break;
    }
  }
  return { met, way, boss: false };
}

test('자료: 일곱 체육관의 트레이너·관장이 이야기와 같고, 모두 바닥 위에 서 있다', () => {
  expect(Object.values(gyms).map((g) => g.kind)).toEqual(['clock', 'dark_doors', 'bags_tires', 'water_levels', 'moving_platforms', 'ice_snowballs', 'rotating_gears']);
  const without = story.stages.filter((s) => s.type === 'gym' && !gyms[s.id]).map((s) => s.badgeId ?? s.id);
  expect(without.length, `퍼즐 없는 체육관: ${without}`).toBe(1); // the first Gym has none in the original
  for (const [id, def] of Object.entries(gyms)) {
    expect(def.trainers.map((t) => t.id).sort(), id).toEqual(folkOf(id).sort());
    const b = newBoard(def, steady);
    expect(roomOf(def, b.room).tiles[b.z][b.x], `${id} 문`).not.toBe('#');
    for (const p of [...def.trainers, def.leader, ...(def.guide ? [def.guide] : []), ...def.statues]) {
      const room = roomOf(def, p.room);
      expect(landOn(def, b, room, p.x, p.z), `${id} ${p.id || ''} ${p.x},${p.z}`).not.toBeNull();
      expect(room.art[p.z][p.x], `${id} ${p.id || ''}의 바닥 그림`).not.toBe(' ');
    }
    for (const room of def.rooms) {
      const size = [room.tiles[0].length, room.tiles.length];
      for (const rows of [room.tiles, room.art, room.h, room.h2, room.up].filter(Boolean)) expect([rows[0].length, rows.length, new Set(rows.map((r) => r.length)).size], `${id} ${room.id}`).toEqual([...size, 1]);
    }
  }
  expect([gyms[LIFTS].lifts.length, gyms[LIFTS].rooms.length, gyms[ICE].snowballs.length, gyms[GEARS].rooms.length, gyms[DARK].rooms.length]).toEqual([24, 4, 19, 3, 3]);
});

for (const [id, def] of Object.entries(gyms)) {
  test(`탐색: ${stageOf(id).locationKo} 체육관은 문에서 관장까지 걸어갈 수 있다`, () => {
    const run = playThrough(def);
    expect(run.boss, JSON.stringify(run)).toBe(true);
    expect(run.way.length).toBeGreaterThan(20);
    if (def.clock) expect(run.met.sort()).toEqual([...def.clock.order].sort());
  });
}

/* ---------------- the machinery ---------------- */

test('자료: 바닥 위의 모든 사람이 원작 그림 한 줄씩이고, 코드로 그린 사람은 없다', () => {
  const game = new URL('../../public/v2/games/pokemon/', import.meta.url);
  const { sheet, players, rows } = db.gym_puzzles.people;
  const file = new URL(`assets/${sheet}`, game);
  expect(existsSync(file)).toBe(true);
  const png = readFileSync(file);
  // Up, down, left, right × standing and both feet, 32 × 32 each.
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([12 * 32, Object.keys(rows).length * 32]);
  expect(Object.values(rows).map(([row]) => row)).toEqual(Object.keys(rows).map((_, i) => i));
  const arts = Object.values(gyms).flatMap((def) => [...def.trainers, def.leader, ...(def.guide ? [def.guide] : [])].map((p) => p.art));
  for (const art of [...arts, ...Object.values(players)]) expect(rows[art], art).toBeTruthy();
  expect(new Set([...arts, ...Object.values(players)]).size).toBe(Object.keys(rows).length);
  expect(Object.values(gyms).map((def) => def.leader.art)).toEqual(['gardenia', 'fantina', 'maylene', 'crasher_wake', 'byron', 'candice', 'volkner']);
  expect(players).toEqual({ m: 'player_m', f: 'player_f' });
  expect(gyms[GEARS].trainers.find((t) => t.id === 'poke_kid_meghan').art).toBe('pikachu');
  expect(readFileSync(new URL('ui/gym_paint.mjs', game), 'utf8')).not.toMatch(/const (?:BODY|HEAD|LEGS|LOOKS)\b/);
});

test('빙판: 내리막에서 빨라지고 오르막에서 느려지며, 모자라면 되돌아온다. 눈덩이는 달려야만 부서진다', () => {
  const def = gyms[ICE];
  const run = board(def, { x: 12, z: 25 });
  const frames = walk(def, run, 'u');
  const speeds = frames.filter((f) => f.type === 'slide').map((f) => f.speed);
  expect(Math.max(...speeds)).toBe(3);
  expect(speeds.indexOf(3)).toBeLessThan(speeds.lastIndexOf(1)); // faster on the way down, slower on the way up
  expect(frames.filter((f) => f.type === 'break').map((f) => [f.x, f.z])).toEqual([[12, 21], [12, 18], [12, 8]]);
  expect([frames.at(-1).type, run.x, run.z]).toEqual(['back', 12, 6]); // the last slope was one too many
  expect([16, 0, 9].map((i) => (run.broken >> i) & 1)).toEqual([1, 1, 1]);

  const still = board(def, { x: 12, z: 22 });
  expect(walk(def, still, 'u').map((f) => [f.type, f.on])).toEqual([['bump', 'snowball']]);
  expect(still.broken).toBe(0);
  expect(actGym(def, still).look).toBe('snowball');
  // Ice carries on to the next thing in the way; snow does not.
  const flat = board(def, { x: 9, z: 26 });
  expect(walk(def, flat, 'l').at(-1).type).toBe('slide');
  expect(flat.x).toBeLessThan(8);
  const snow = board(def, { x: 11, z: 28 });
  walk(def, snow, 'u');
  expect([snow.x, snow.z]).toEqual([11, 27]);
});

test('꽃시계: 이길 때마다 바늘이 돌아 길이 바뀌고, 셋을 이기면 분수가 멈춘다', () => {
  const def = gyms[CLOCK];
  const { order, times, maps, fountain } = def.clock;
  expect([times[0], times[3], times.length, maps.length]).toEqual([[7, 25], [0, 45], 5, 5]);
  const won = new Set(def.trainers.map((t) => t.id).filter((who) => !order.includes(who)));
  // Each of them is reached only after the one before, the leader last.
  order.forEach((id, i) => {
    const b = newBoard(def);
    expect([...order.slice(i), ''].map((who) => Boolean(plan(def, structuredClone(b), won, who))), `${i}명을 이긴 뒤`).toEqual([true, ...order.slice(i).map(() => false)]);
    won.add(id);
  });
  expect(plan(def, newBoard(def), won)).not.toBeNull();
  expect(clockStage(def, won)).toBe(3);
  expect(new Set(fountain).size).toBeGreaterThan(1);
});

test('손전등 방: 무늬와 같은 문만 다음 방으로 통하고, 틀리면 처음 방에서 무늬가 바뀐다', () => {
  const def = gyms[DARK];
  const before = (room, door) => ({ room: room.id, x: room.doors[door][1], z: room.doors[door][2] + 1 });
  const [one, two] = def.rooms;
  for (const [room, next] of [[one, 'two'], [two, 'boss']]) {
    for (let door = 0; door < room.doors.length; door += 1) {
      const b = board(def, { ...before(room, door), door: 1, clue: [5, 5], dir: 'u' });
      const last = walk(def, b, 'u').at(-1);
      expect([last.type, last.why, b.room], `${room.id} ${room.doors[door][0]}`).toEqual(door === 1 ? ['door', 'right', next] : ['door', 'wrong', 'one']);
      if (door !== 1) expect([b.x, b.z]).toEqual([def.start.x, def.start.z]);
    }
  }
  // The lit tile is always one that can be stepped on, and names the door.
  for (let i = 0; i < 40; i += 1) {
    const b = newBoard(def, () => (i * 0.37 + 0.01) % 1);
    expect(one.clue[b.clue[1]][b.clue[0]]).toBe('x');
    expect(actGym(def, { ...b, x: b.clue[0], z: b.clue[1] }, { beaten: everybody(def) })).toEqual({ look: 'clue', mark: one.doors[b.door][0] });
  }
});

test('샌드백은 레일 끝까지 미끄러져 타이어를 무너뜨리고, 통로가 열린다', () => {
  const def = gyms[BAGS];
  const b = newBoard(def);
  const hits = [];
  for (const dir of planBags(def)) {
    const was = b.gone;
    const [f] = moveGym(def, b, dir, { beaten: everybody(def) }).frames;
    if (f?.type !== 'bag') continue;
    hits.push(f);
    expect(b.bags[f.i]).toEqual(f.to);
    expect(b.gone === was).toBe(f.tire == null);
    if (f.tire == null) continue;
    const [tx, tz] = def.tires[f.tire];
    expect([f.to[0] + DIRS[f.dir][0], f.to[1] + DIRS[f.dir][1]]).toEqual([tx, tz]); // it stops where the tires stood behind
    expect(thingAt(def, b, tx, tz)).toBeNull();
  }
  expect(hits.length).toBeGreaterThan(5);
  expect(hits.some((f) => Math.abs(f.to[0] - f.from[0]) + Math.abs(f.to[1] - f.from[1]) > 1)).toBe(true);
  // From the side a bag does not leave its rail, and nobody walks through one.
  const fresh = newBoard(def);
  const [x, z] = fresh.bags[0];
  expect(thingAt(def, fresh, x, z)).toEqual({ kind: 'bag', i: 0 });
});

test('물 높이: 세 버튼이 저마다의 높이로 바꾸고, 그 높이에서만 지나는 길이 있다', () => {
  const def = gyms[WATER];
  const { levels } = def.water;
  expect([levels, new Set(def.buttons.map((b) => b[2])).size]).toEqual([[0, 4, 8], 3]);
  for (const to of [0, 1, 2]) {
    let pressed = 0;
    for (const [x, z] of def.buttons.filter((b) => b[2] === to)) {
      for (const level of [0, 1, 2].filter((v) => v !== to)) {
        for (const way of ['ud', 'du', 'lr', 'rl']) {
          const b = { ...newBoard(def), x, z, level };
          b.h = landOn(def, b, roomOf(def, 'main'), x, z, 8).h;
          const frames = walk(def, b, way);
          if (frames.filter((f) => f.type === 'step').length !== 2 || frames.some((f) => f.type === 'water' && f !== frames.at(-1))) continue;
          expect(frames.at(-1), `${x},${z}`).toMatchObject({ type: 'water', from: level, to });
          expect(b.level).toBe(to);
          pressed += 1;
        }
      }
    }
    expect(pressed, `높이 ${to}`).toBeGreaterThan(0);
  }
  // Water covers what lies below it and carries a board across.
  const sunk = roomOf(def, 'main').tiles.flatMap((row, z) => [...row].flatMap((c, x) => (c === 'D' ? [[x, z]] : [])));
  const wet = (level) => sunk.filter(([x, z]) => landOn(def, { ...newBoard(def), level }, roomOf(def, 'main'), x, z, levels[level]).wet).length;
  expect(wet(2)).toBeGreaterThan(wet(0));
});

test('물 높이: 그림에서 발판이 놓인 판자만 건널 수 있고, 건널 수 있는 판자에는 모두 발판이 놓인다', () => {
  const def = gyms[WATER];
  const room = roomOf(def, 'main');
  const shown = { 0: 0, 1: 0, 2: 0 };
  for (const level of [0, 1, 2]) for (const { x, a, b, links } of raftLinks(def, room, def.water.levels[level])) {
    const [first, last] = [Math.floor(a), Math.floor(b)];
    const open = new Set();
    for (let z = first; z <= last; z += 1) for (const dir of 'udlr') {
      if ((dir === 'u' && z !== first) || (dir === 'd' && z !== last)) continue; // along the raft itself
      const on = { ...newBoard(def, steady), x, z, level };
      on.h = def.water.levels[level];
      const { frames } = moveGym(def, on, dir, { beaten: everybody(def) });
      const onto = [x + DIRS[dir][0], z + DIRS[dir][1]];
      if (dir !== 'l' && def.boards.some(([p, q, r]) => p === onto[0] && onto[1] >= Math.floor(q) && onto[1] <= Math.floor(r))) continue; // rafts end to end are one; between two side by side lies one plate, drawn with the right one
      if (frames.some((f) => f.type === 'step')) open.add(dir);
    }
    expect([...new Set(links)].sort(), `${x},${a} 물 ${level}`).toEqual([...open].sort());
    shown[level] += links.length;
  }
  expect(Math.min(...Object.values(shown))).toBeGreaterThan(5);
});

test('승강기: 올라서면 저쪽 끝으로 가고, 저쪽에 있는 승강기 자리에는 들어갈 수 없다', () => {
  const def = gyms[LIFTS];
  const all = everybody(def);
  let rides = 0;
  for (const [i, lift] of def.lifts.entries()) {
    const [here, there] = lift.atB ? [lift.b, lift.a] : [lift.a, lift.b];
    for (const [end, on] of [[here, true], [there, false]]) {
      const room = roomOf(def, end[0]);
      for (const [dir, [dx, dz]] of Object.entries(DIRS)) {
        const [x, z] = [end[1] - dx, end[2] - dz];
        if ((room.tiles[z]?.[x] ?? '#') === '#' || thingAt(def, newBoard(def), x, z, room.id)) continue;
        const b = { ...newBoard(def), room: room.id, x, z };
        const last = moveGym(def, b, dir, { beaten: all }).frames.at(-1);
        if (!on) { expect(last?.type, `${i}`).not.toBe('lift'); continue; }
        if (last?.type !== 'lift') continue;
        rides += 1;
        expect([b.room, b.x, b.z], `${i}`).toEqual(there);
        expect((b.lifts >> i) & 1).toBe(lift.atB ? 0 : 1);
      }
    }
  }
  expect(rides).toBeGreaterThanOrEqual(def.lifts.length - 2);
});

test('톱니바퀴: 초록·파랑은 반의반 바퀴, 빨강은 반 바퀴 돌고 다리가 옮겨 간다', () => {
  const def = gyms[GEARS];
  const tones = { g: new Set(), b: new Set(), r: new Set() };
  for (const room of def.rooms) {
    expect(room.shut.length).toBe(4);
    for (const [x, z, turn, tone] of room.buttons) {
      tones[tone].add(turn);
      for (const rot of [0, 1, 2, 3]) {
        const dir = Object.keys(DIRS).find((d) => {
          const c = board(def, { room: room.id, x: x - DIRS[d][0], z: z - DIRS[d][1], rot });
          return walk(def, c, d).at(-1)?.type === 'gears';
        });
        if (!dir) continue;
        const b = board(def, { room: room.id, x: x - DIRS[dir][0], z: z - DIRS[dir][1], rot });
        expect(walk(def, b, dir).at(-1)).toMatchObject({ from: rot, turn, to: (rot + turn + 4) % 4 });
        expect(room.shut[b.rot]).not.toEqual(room.shut[rot]);
      }
    }
  }
  expect([[...tones.g, ...tones.b].every((t) => Math.abs(t) === 1), [...tones.r]]).toEqual([true, [2]]);
});

/** A way of presses as the taps that do the same: `{ tile }`, `{ slide }`, `{ spot }`, `{ bag, dir }`, `{ leader }`, each with the height `h` it lies on and the board after it. */
function tapsOf(def, from, way, beaten) {
  const b = structuredClone(from);
  const taps = [];
  let walked = false;
  for (const dir of way) {
    const was = structuredClone(b);
    const bags = structuredClone(b.bags);
    const res = moveGym(def, b, dir, { beaten, rng: steady });
    const first = res.frames[0];
    const icy = first && tileAt(roomOf(def, was.room), first.x, first.z) === 'i';
    if (!res.boss && !icy && res.frames.every((f) => ['step', 'jump'].includes(f.type))) { walked = true; continue; }
    const step = res.frames.find((f) => f.type === 'step');
    if (res.boss) taps.push({ leader: true, at: [def.leader.x, def.leader.z], h: was.h });
    else if (icy) {
      if (walked) taps.push({ tile: true, at: [was.x, was.z], h: was.h, board: was });
      taps.push({ slide: dir, at: [step.x, step.z], h: step.h, board: structuredClone(b) });
    } else if (first.type === 'bag') taps.push({ bag: first.i, dir, at: bags[first.i], h: was.h, board: structuredClone(b) });
    else taps.push({ spot: true, at: [step.x, step.z], h: step.h, board: structuredClone(b) });
    walked = false;
  }
  return taps;
}

/* ---------------- kinds that bring their own rules ---------------- */

const OWN_KINDS = ['directed_rides', 'lily_pads', 'wind_gusts'];
const GAME = new URL('../../public/v2/games/pokemon/', import.meta.url);

test('제 규칙을 가져온 세 종류: 규칙은 화면 없이도 돌고, 모르는 장면은 공용 코드에 맡기며, 파일은 정한 길이를 넘지 않는다', () => {
  expect(registeredGymKinds().filter((k) => OWN_KINDS.includes(k)).sort()).toEqual(OWN_KINDS);
  for (const kind of OWN_KINDS) {
    const own = gymKindOf(kind);
    expect(Object.keys(own).filter((m) => !GYM_METHODS.includes(m)), kind).toEqual([]);
    for (const m of ['newFloor', 'fitsFloor', 'moveGym', 'floorTrigger', 'howKo', 'tellKo', 'floorLook', 'showFrame']) expect(typeof own[m], `${kind} ${m}`).toBe('function');
    // A promise for a frame it does not know would swallow the frames everybody shares.
    expect(own.showFrame.constructor.name, kind).toBe('Function');
    for (const type of ['step', 'bump', 'nobody-knows-this']) expect(own.showFrame({ type }, { def: {}, scene: { board: {} } }), `${kind} ${type}`).toBeUndefined();
    const [rules, screen] = ['engine', 'ui'].map((dir) => readFileSync(new URL(`${dir}/gym_kind_${kind}.mjs`, GAME), 'utf8'));
    expect([rules.trimEnd().split('\n').length <= 260, screen.trimEnd().split('\n').length <= 220], kind).toEqual([true, true]);
    expect(rules, kind).not.toMatch(/\b(document|window|navigator)\b|from '\.\.\/ui\//);
    // Steps alone move these floors: no clock, no calendar. And no region is called by its name.
    for (const text of [rules, screen]) expect(text, kind).not.toMatch(/Date\b|setTimeout|setInterval|performance\.now|'(sinnoh|kanto|johto|hoenn|unova)'/);
  }
});

test('제 규칙을 가져온 세 종류: 새 판은 저장에 들어가고, 망가진 판은 처음부터 다시 선다', () => {
  const own = gameData('unova_gym_puzzles').gyms;
  const db2 = { gym_puzzles: { gyms: own } };
  for (const kind of OWN_KINDS) {
    const [id, def] = Object.entries(own).find(([, d]) => d.kind === kind);
    const rs = { stageId: id };
    const fresh = structuredClone(gymBoard(db2, rs, id, steady));
    expect(fresh, id).toMatchObject({ room: def.start.room, x: def.start.x, z: def.start.z });
    rs.gymPuzzle = normalizeGymPuzzle(JSON.parse(JSON.stringify(rs.gymPuzzle)));
    expect(gymBoard(db2, rs, id, steady), id).toEqual(fresh);
    for (const field of { directed_rides: ['open'], lily_pads: ['carts', 'flip', 'open'], wind_gusts: ['turns'] }[kind]) {
      const broken = structuredClone(fresh);
      delete broken[field];
      rs.gymPuzzle.boards[id] = broken;
      expect(gymBoard(db2, rs, id, steady), `${id} ${field}`).toEqual(fresh);
    }
  }
});

test('사람이 지키는 칸 P는 어느 쪽에서도 밟을 수 없고, 거기 선 저장은 받지 않는다', () => {
  const tiles = ['#####', '#...#', '#.P.#', '#...#', '#####'];
  const def = { id: 'p_tile', kind: 'plain', start: { room: 'main', x: 1, z: 3 }, rooms: [{ id: 'main', tiles }], trainers: [], leader: { art: 'x', room: 'main', x: 9, z: 9 }, statues: [] };
  for (const [dir, [dx, dz]] of Object.entries(DIRS)) {
    const b = { ...newBoard(def, steady), x: 2 - dx, z: 2 - dz };
    const { frames } = moveGym(def, b, dir, { beaten: new Set(), rng: steady });
    expect([frames.at(-1).type, b.x, b.z], dir).toEqual(['bump', 2 - dx, 2 - dz]);
  }
  expect(floodGym(def, newBoard(def, steady)).rest.has('2,2')).toBe(false);
  const rs = { gymPuzzle: normalizeGymPuzzle({ boards: { p: { ...newBoard(def, steady), x: 2, z: 2 } }, solved: [], skipped: [] }) };
  expect(gymBoard({ gym_puzzles: { gyms: { p: def } } }, rs, 'p', steady)).toMatchObject({ x: 1, z: 3 });
});

test('앞선 네 지방의 스물여섯 판은 새 칸도 새 종류도 쓰지 않아 공용 규칙 그대로 돈다', () => {
  const old = gameData('regions').filter((r) => r.startStageId && r.gen < 5).flatMap(({ id }) => Object.entries(gameData(`${id}_gym_puzzles`).gyms));
  expect(old.length).toBe(26);
  for (const [id, def] of old) {
    expect(gymKindOf(def.kind), id).toBeNull();
    expect([def.glow, def.rides, def.wind, def.lilies, def.undo, def.trainers.some((t) => t.trigger)], id).toEqual([undefined, undefined, undefined, undefined, undefined, false]);
    expect(def.rooms.some((room) => room.tiles.some((r) => /[Pq]/.test(r))), id).toBe(false);
  }
});

test('누를 곳: 걸어갈 수 있는 바닥은 규칙 그대로 이어지고, 풀이의 모든 장치가 누를 수 있는 것으로 나온다', () => {
  for (const [id, def] of Object.entries(gyms)) {
    const beaten = everybody(def);
    const b = newBoard(def, steady);
    delete b.folk;
    const way = def.tires ? planBags(def) : plan(def, structuredClone(b), beaten);
    const kinds = new Set();
    for (const tap of tapsOf(def, b, way, beaten)) {
      const { rest } = floodGym(def, b, { beaten });
      for (const { x, z, h } of rest.values()) {
        const c = structuredClone(b);
        const frames = walk(def, c, pathToTile(def, b, x, z, { beaten }), beaten);
        expect([c.room, c.x, c.z, c.h], `${id} ${x},${z}`).toEqual([b.room, x, z, h]);
        expect(frames.every((f) => ['step', 'jump'].includes(f.type)), `${id} ${x},${z}`).toBe(true); // nothing is set off on the way
      }
      const targets = reachableTargets(def, b, { beaten });
      const [x, z] = tap.at;
      if (tap.tile) expect(rest.has(`${x},${z}`)).toBe(true);
      else if (tap.slide) {
        expect(pathToTile(def, b, x, z, { beaten })).toBeNull(); // ice is no floor to walk to
        const lane = slidesFrom(def, b).find((l) => l.dir === tap.slide);
        expect([lane.tiles[0], lane.end]).toEqual([[x, z], [tap.board.x, tap.board.z]]);
        kinds.add('slide');
      } else {
        const target = targets.find((t) => t.x === x && t.z === z);
        expect(target, `${id} ${x},${z}`).toBeTruthy();
        if (tap.bag != null) expect(target.pushes.map((p) => p.dir)).toContain(tap.dir);
        kinds.add(target.kind);
      }
      if (tap.board) Object.assign(b, structuredClone(tap.board));
      delete b.folk;
    }
    expect([...kinds].sort(), id).toEqual({ [CLOCK]: ['leader'], [DARK]: ['door', 'leader'], [BAGS]: ['bag', 'leader'], [WATER]: ['leader', 'water'], [LIFTS]: ['leader', 'lift'], [ICE]: ['leader', 'slide'], [GEARS]: ['exit', 'gears', 'leader'] }[id]);
  }
  // The dark stays dark: the torch falls on what is near or ahead.
  const dark = { ...newBoard(gyms[DARK], steady), x: 8, z: 9, dir: 'u' };
  expect([[8, 5], [9, 8], [8, 2], [12, 7], [4, 2]].map(([x, z]) => litAt(gyms[DARK], dark, x, z))).toEqual([true, true, false, false, false]);
});

test('시선: 눈이 마주친 트레이너만 걸어오고, 이긴 트레이너와 벽 너머는 보지 않는다', () => {
  for (const [id, def] of Object.entries(gyms)) {
    for (const t of def.trainers.filter((p) => p.sight > 0)) {
      const b = { ...newBoard(def, steady), room: t.room, ...(def.water ? { level: 0 } : {}) };
      delete b.folk;
      const spot = personAt(def, b, t);
      const room = roomOf(def, t.room);
      const [x, z] = [spot.x + DIRS[spot.dir][0], spot.z + DIRS[spot.dir][1]];
      if ((room.tiles[z]?.[x] ?? '#') !== '.' || thingAt(def, b, x, z)) continue;
      Object.assign(b, { x, z, h: landOn(def, b, room, x, z, landOn(def, b, room, spot.x, spot.z, 8).h).h });
      const others = new Set([...everybody(def)].filter((who) => who !== t.id));
      expect(spottedBy(def, b, others)?.id, `${id} ${t.id}`).toBe(t.id);
      expect(spottedBy(def, b, everybody(def)), `${id} ${t.id}`).toBeNull();
    }
    // Those who do not look around battle only when spoken to, and a bump says who it was.
    for (const t of def.trainers.filter((p) => !p.sight)) {
      const b = newBoard(def, steady);
      const [dir, [dx, dz]] = Object.entries(DIRS).find(([, [a, c]]) => (roomOf(def, t.room).tiles[t.z - c]?.[t.x - a] ?? '#') !== '#');
      Object.assign(b, { room: t.room, x: t.x - dx, z: t.z - dz, dir });
      b.h = landOn(def, b, roomOf(def, t.room), b.x, b.z, landOn(def, b, roomOf(def, t.room), t.x, t.z, 0).h).h;
      expect(moveGym(def, b, dir, { beaten: new Set() }).frames.at(-1), `${id} ${t.id}`).toMatchObject({ type: 'bump', id: t.id });
      expect(actGym(def, b, { beaten: new Set() }).meet?.id).toBe(t.id);
    }
  }
});

/* ---------------- the save ---------------- */

/** Every line was read and the player went in. */
const inside = (stage) => ({ dialogueIdx: stage.dialogues.length, enteredAt: stage.visits.find((v) => v.gym).at });
const inGym = (id, over = {}) => Object.assign(createEmptyRegionState(REGION), {
  started: true, stageId: id, stageProgress: { ...inside(stageOf(id)), trainerIdx: 0, bossDone: false },
}, over);

test('저장: 하던 자리와 풀이가 다시 읽어도 같고, 망가진 값은 버린다. 스피드 모드는 퍼즐 앞에서 멈춘다', async () => {
  for (const [id, def] of Object.entries(gyms)) {
    const rs = inGym(id);
    expect(gymPuzzleOpen(db, rs)).toBe(true);
    expect(gymPuzzleOpen(db, inGym(id, { stageProgress: { dialogueIdx: 0 } }))).toBe(false); // its story lines first
    expect(gymPuzzleOpen(db, inGym(id, { stageProgress: { dialogueIdx: stageOf(id).dialogues.length, enteredAt: inside(stageOf(id)).enteredAt, outsideGym: true } }))).toBe(false);
    const b = gymBoard(db, rs, id, steady);
    for (const dir of 'uulurru') moveGym(def, b, dir, { beaten: everybody(def), rng: steady });
    const again = normalizeRegionState(JSON.parse(JSON.stringify(rs)), REGION);
    expect(again.gymPuzzle, id).toEqual(rs.gymPuzzle);
    expect(gymBoard(db, again, id), id).toEqual(b);
    again.gymPuzzle.boards[id].x = 0; // inside a wall: a new board
    expect(gymBoard(db, again, id, steady), id).toEqual(newBoard(def, steady));
    expect(resetGymBoard(db, rs, id, steady)).toEqual(newBoard(def, steady));
    solveGymPuzzle(db, rs, id);
    expect([isGymPuzzleSolved(rs, id), gymPuzzleOpen(db, rs), rs.gymPuzzle.boards[id], rs.stageProgress.trainerIdx, rs.stageProgress.puzzleReachedBoss]).toEqual([true, false, undefined, stageOf(id).trainers.length, true]);
  }
  expect(normalizeGymPuzzle({ boards: { a: 1, b: { room: 'x', x: -1, z: 0, dir: 'u' } }, solved: ['a', 'a', 3], skipped: null })).toEqual({ boards: {}, solved: ['a'], skipped: [] });
  const rs = inGym(ICE);
  const res = await runSpeedMode(db, rs, { points: { spend: () => true, balance: () => 50 } }, { maxTurns: 5 });
  expect(res).toMatchObject({ turns: 0, pointsSpent: 0, reason: 'by_hand', holdKo: GYM_PUZZLE_KO });
});

test('물가: 해변등대에서 돌아온 뒤에도 문으로 걸어 들어가야 퍼즐이 시작된다', () => {
  const lines = stageOf(GEARS).dialogues.length;
  expect(gymPuzzleOpen(db, inGym(GEARS, { stageProgress: { dialogueIdx: lines, enteredAt: 6, trainerIdx: 0 } }))).toBe(false);
  expect(gymPuzzleOpen(db, inGym(GEARS, { stageProgress: { dialogueIdx: lines, enteredAt: lines, trainerIdx: 0 } }))).toBe(true);
});

test('건너뛰기는 푼 것으로만 치고 트레이너는 그대로 남는다', () => {
  const rs = inGym(GEARS);
  solveGymPuzzle(db, rs, GEARS, { skipped: true });
  expect([rs.gymPuzzle.solved, rs.gymPuzzle.skipped, rs.stageProgress.trainerIdx, rs.stageProgress.puzzleReachedBoss]).toEqual([[GEARS], [GEARS], 0, undefined]);
  expect(gymBeaten(stageOf(GEARS), rs).size).toBe(0);
});

/* ---------------- on the stage ---------------- */

const canvas = (page) => page.locator('.pk-gym-canvas');
const act = (page, name) => page.locator(`[data-pk-gym-act="${name}"]`);
const line = (page) => page.locator('.pk-dialogue');
const spot = (page) => canvas(page).evaluate((c) => [c.dataset.pkRoom, c.dataset.pkAt, c.dataset.pkDir].join(' '));
const regionOf = async (page) => { const save = await readState(page); return save.regions[save.currentRegion]; };
const shot = async (page, name) => { if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/${name}.png` }); };

/** The player inside the Gym `id` with one strong Pokémon; `over` = more of the state of the region. */
async function enter(page, id, over = {}, opts = {}) {
  await openGame(page, opts);
  await stand(page, id, over);
}
const stand = (page, id, over = {}) => patchState(page, async (save, [region, stageId, more, inside]) => {
  const game = window.__pkDebug.getDb();
  const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
  const { stages } = game.story;
  const at = stages.findIndex((s) => s.id === stageId);
  save.currentRegion = region;
  Object.assign(save.regions[region], {
    started: true, stageId, completedStages: stages.slice(0, at).map((s) => s.id), stageProgress: { ...inside, trainerIdx: 0, bossDone: false },
    party: [createMon(game, '484', 90, { shiny: false })], ...more,
  });
}, [REGION, id, over, inside(stageOf(id))]);
const boards = (id, over) => ({ gymPuzzle: { boards: { [id]: over }, solved: [], skipped: [] } });
/** The floor itself is what is pressed: below it stand the tools of the Gym (or, while a machine asks, its two answers), never a list of things to do. */
const bare = (page) => expect(page.locator('.pk-gym-ctrl button:visible:not([data-pk-gym-act]):not([data-pk-gym-answer]), [data-pk-gym-goal]')).toHaveCount(0);
/** Where the middle of a tile (at height `h`) is on the page. */
const pointOf = (page, [x, z], h = 0) => canvas(page).evaluate((c, [tx, tz, up]) => {
  const [ox, oy, k] = c.dataset.pkCorner.split(',').map(Number);
  const box = c.getBoundingClientRect();
  return [box.x + ((ox + (tx * 16 + 8) * k) * box.width) / c.width, box.y + ((oy + (tz * 16 + 8 - up * Number(c.dataset.pkRise)) * k) * box.height) / c.height];
}, [x, z, h]);
const settled = (page) => expect(canvas(page)).toHaveAttribute('data-pk-walk', '');
/** A pinch on a trackpad round the point `[x, y]` of the page, `n` small steps in (or out, below 0). */
const pinch = (page, n, [x, y]) => canvas(page).evaluate(async (c, [steps, clientX, clientY]) => {
  for (let i = 0; i < Math.abs(steps); i += 1) {
    c.dispatchEvent(new WheelEvent('wheel', { deltaY: steps > 0 ? -30 : 30, ctrlKey: true, clientX, clientY, bubbles: true, cancelable: true }));
    await new Promise((done) => { requestAnimationFrame(done); });
  }
}, [n, x, y]);
async function tap(page, at, h = 0) {
  await page.mouse.click(...await pointOf(page, at, h));
}
/** The arrow beside a bag that can be pushed more than one way: a tile away, where tiles are small a finger's width. */
async function arrowOf(page, [x, z], dir) {
  const [[px, py], [qx]] = [await pointOf(page, [x, z]), await pointOf(page, [x + 1, z])];
  const far = Math.max(qx - px, 22);
  return [px + DIRS[dir][0] * far, py + DIRS[dir][1] * far];
}
/** The quiet keys of a computer. */
async function keys(page, way) {
  for (const dir of way) {
    await page.keyboard.press({ u: 'ArrowUp', d: 'ArrowDown', l: 'ArrowLeft', r: 'ArrowRight' }[dir]);
    await settled(page);
  }
}

/** The battle on screen is lost on the next turn: the player is slow and has 1 HP left. */
async function loseBattle(page) {
  await patchState(page, (save) => {
    const battle = save.regions[save.currentRegion].activeBattle;
    for (const m of battle.playerSide.team) Object.assign(m, { hp: 1, ability: null, stats: { ...m.stats, spe: 1, def: 1, spd: 1 } });
    for (const m of battle.playerSide.team) for (const move of m.moves) Object.assign(move, { slug: 'growl' });
    for (const m of battle.enemySide.team) m.stats.spe = 999;
  });
  return playUntil(page, (s) => !s.activeBattle);
}

test('무대: 부딪히면 말을 걸라고 알려 주고, 말을 걸어 이기면 같은 자리로 돌아와 시계가 돈다. 새로고침해도 그대로다', async ({ page }) => {
  test.setTimeout(90000);
  await enter(page, CLOCK);
  await expect(canvas(page)).toBeVisible();
  expect(await spot(page)).toBe('main 11,27 u');
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  for (const key of ['ArrowUp', 'w', 'ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowRight', 'd']) await page.keyboard.press(key);
  await expect.poll(() => spot(page)).toBe('main 13,22 r');
  await page.keyboard.press('ArrowRight');
  await expect(line(page)).toContainText('트레이너를 누르면 말을 건다');
  expect((await regionOf(page)).activeBattle).toBeNull();
  await bare(page);
  await tap(page, [14, 22]);
  await expect.poll(async () => (await regionOf(page)).activeBattle?.gymPuzzle).toEqual({ stageId: CLOCK, trainerId: gyms[CLOCK].clock.order[0] });
  expect((await regionOf(page)).activeBattle.special ?? null).toBeNull();
  await winBattle(page);
  const rs = await playUntil(page, (s) => !s.activeBattle);
  expect(rs.stageProgress.trainerIdx).toBe(1);
  await expect(canvas(page)).toBeVisible();
  expect(await spot(page)).toBe('main 13,22 r');
  await expect(line(page)).toContainText('꽃시계');
  await tap(page, [14, 22]);
  await expect(line(page)).toContainText(stageOf(CLOCK).trainers[0].talkKo);
  await shot(page, 'gym-clock-won');
  await page.evaluate(() => window.__pkDebug.saveNow());
  await openGame(page);
  await expect(canvas(page)).toBeVisible();
  expect(await spot(page)).toBe('main 13,22 r');
  expect((await regionOf(page)).stageProgress.trainerIdx).toBe(1);
});

/** How much of a picture of the sheet stands on the canvas, pixel by pixel, with its soles on a tile: 1 = all of it. */
const seen = (page, art, dir, [x, z], h = 0) => canvas(page).evaluate(async (c, [src, line, col, tx, tz, height]) => {
  const { assetUrl, loadImage } = await import('/v2/games/pokemon/ui/assets.mjs');
  const img = loadImage(`${assetUrl(src)}?check`);
  await img.decode();
  const cell = Object.assign(document.createElement('canvas'), { width: 32, height: 32 }).getContext('2d');
  cell.drawImage(img, col * 32, line * 32, 32, 32, 0, 0, 32, 32);
  const want = cell.getImageData(0, 0, 32, 32).data;
  const [ox, oy, k] = c.dataset.pkCorner.split(',').map(Number);
  const got = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let [all, same] = [0, 0];
  for (let i = 0; i < 32 * 32; i += 1) {
    if (!want[i * 4 + 3]) continue;
    const X = Math.floor(ox + (tx * 16 - 8 + (i % 32) + 0.5) * k);
    const Y = Math.floor(oy + (tz * 16 - 15 - height * Number(c.dataset.pkRise) + Math.floor(i / 32) + 0.5) * k);
    if (X < 0 || Y < 0 || X >= c.width || Y >= c.height) continue;
    all += 1;
    const at = (Y * c.width + X) * 4;
    if ([0, 1, 2].every((j) => Math.abs(got[at + j] - want[i * 4 + j]) <= 1)) same += 1;
  }
  return all ? same / all : 0;
}, [db.gym_puzzles.people.sheet, db.gym_puzzles.people.rows[art][0], 'udlr'.indexOf(dir) * 3, x, z, h]);

test('무대: 광휘와 빛나가 네 방향 모두 원작 그림 그대로 서고, 그림이 늦게 와도 저절로 나타난다', async ({ page }) => {
  let release;
  const held = new Promise((done) => { release = done; });
  await page.route('**/gym_sprites/sinnoh.png', async (route) => { await held; await route.continue(); });
  const def = gyms[CLOCK];
  const at = [12, 24];
  await enter(page, CLOCK, boards(CLOCK, board(def, { x: at[0], z: at[1], dir: 'd' })));
  await pinch(page, 30, await pointOf(page, at)); // as close as it goes, where every pixel of the picture is a whole number of the screen's
  expect(await canvas(page).evaluate((c) => c.width > 0 && Boolean(c.dataset.pkCorner))).toBe(true);
  release(); // nothing is pressed from here on
  await expect.poll(() => seen(page, 'player_m', 'd', at)).toBe(1);
  expect(await seen(page, 'gym_guide', 'd', [def.guide.x, def.guide.z])).toBe(1);
  await shot(page, 'gym-hero-m');
  for (const [art, playerGender] of [['player_m', 'male'], ['player_f', 'female']]) {
    for (const dir of 'udlr') {
      await stand(page, CLOCK, { playerGender, ...boards(CLOCK, board(def, { x: at[0], z: at[1], dir })) });
      await expect.poll(() => seen(page, art, dir, at), `${art} ${dir}`).toBe(1);
    }
  }
  await shot(page, 'gym-hero-f');
  // The guide turns to whoever speaks to them.
  await stand(page, CLOCK, boards(CLOCK, board(def, { x: def.guide.x + 1, z: def.guide.z, dir: 'l' })));
  await tap(page, [def.guide.x, def.guide.z]);
  await page.mouse.move(2, 2); // the frame round what the mouse is over would lie on the picture
  await expect.poll(() => seen(page, 'gym_guide', 'r', [def.guide.x, def.guide.z])).toBeGreaterThan(0.9);
});

test('무대: 눈이 마주치면 느낌표가 뜨고 걸어와 싸운다. 지면 센터로 가고 푼 만큼은 남는다', async ({ page }) => {
  test.setTimeout(90000);
  const def = gyms[GEARS];
  const b = newBoard(def, steady);
  let next = '';
  for (const dir of plan(def, structuredClone(b), everybody(def))) {
    if (moveGym(def, structuredClone(b), dir, { beaten: new Set(), rng: steady }).meet) { next = dir; break; }
    moveGym(def, b, dir, { beaten: new Set(), rng: steady });
  }
  expect(next).not.toBe('');
  const after = structuredClone(b);
  const { meet } = moveGym(def, after, next, { beaten: new Set(), rng: steady });
  await enter(page, GEARS, boards(GEARS, b));
  await page.evaluate(() => { window.__pkFastAnim = false; });
  await page.keyboard.press({ u: 'ArrowUp', d: 'ArrowDown', l: 'ArrowLeft', r: 'ArrowRight' }[next]);
  await expect(canvas(page)).toHaveAttribute('data-pk-bang', meet.id);
  await shot(page, 'gym-gears-bang');
  await page.evaluate(() => { window.__pkFastAnim = true; });
  await expect.poll(async () => (await regionOf(page)).activeBattle?.gymPuzzle?.trainerId, { timeout: 15000 }).toBe(meet.id);
  // The battle is lost: the Pokémon Center, and the board waits inside.
  const lost = await loseBattle(page);
  expect(lost.gymPuzzle.boards[GEARS]).toMatchObject({ x: after.x, z: after.z, rot: after.rot });
  expect(lost.gymPuzzle.solved).toEqual([]);
});

test('무대: 관장 앞에 서면 바로 관장이고, 다시 들어와도 퍼즐로 돌아가지 않는다', async ({ page }) => {
  const def = gyms[ICE];
  const { x, z } = def.leader;
  await enter(page, ICE, boards(ICE, board(def, { x, z: z + 1 })));
  await bare(page);
  await tap(page, [x, z], landOn(def, board(def, { x, z: z + 1 }), roomOf(def, 'main'), x, z, 8).h);
  await expect(canvas(page)).toBeHidden();
  const rs = await regionOf(page);
  expect([rs.gymPuzzle.solved, rs.gymPuzzle.boards, rs.stageProgress.puzzleReachedBoss, rs.stageProgress.trainerIdx]).toEqual([[ICE], {}, true, stageOf(ICE).trainers.length]);
  await page.evaluate(() => window.__pkDebug.saveNow());
  await openGame(page);
  await expect(page.locator('.pk-controls-slot')).toContainText('다음');
  await expect(canvas(page)).toHaveCount(0);
  const met = await playUntil(page, (s) => Boolean(s.activeBattle));
  expect([met.activeBattle.enemyTrainer?.id, met.activeBattle.gymPuzzle]).toEqual([stageOf(ICE).boss.id, undefined]);
  // Beaten by the leader: the floor stays solved, the next try starts in front of them.
  const lost = await loseBattle(page);
  expect([lost.gymPuzzle.solved, lost.stageProgress.puzzleReachedBoss, lost.stageProgress.bossDone]).toEqual([[ICE], true, false]);
  await stand(page, ICE, { gymPuzzle: lost.gymPuzzle, stageProgress: { ...lost.stageProgress, outsideGym: false } });
  await expect(page.locator('.pk-controls-slot')).toContainText('관장');
  await expect(canvas(page)).toBeHidden();
});

test('무대: 처음부터는 0 P, 건너뛰기는 3 P이고 개발자는 0 P다', async ({ page }) => {
  await enter(page, WATER);
  await tap(page, [13, 39], landOn(gyms[WATER], newBoard(gyms[WATER]), roomOf(gyms[WATER], 'main'), 13, 39, 8).h);
  await expect.poll(() => spot(page)).toBe('main 13,39 u');
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('r');
  expect(await spot(page)).toBe('main 13,42 u');
  await keys(page, 'u');
  await act(page, 'reset').click();
  expect(await spot(page)).toBe('main 13,42 u');
  await expect(page.locator('.game-host')).toContainText('500 P');
  await act(page, 'skip').click();
  await page.locator('[data-pk-gym-skip="no"]').click();
  await expect(canvas(page)).toBeVisible();
  await act(page, 'skip').click();
  await expect(page.locator('.pk-modal-backdrop')).toContainText(`${GYM_SKIP_COST} P`);
  await shot(page, 'gym-skip');
  await page.locator('[data-pk-gym-skip="yes"]').click();
  await expect(canvas(page)).toBeHidden();
  await expect(page.locator('.game-host')).toContainText('497 P');
  const rs = await regionOf(page);
  expect([rs.gymPuzzle.skipped, rs.stageProgress.trainerIdx, rs.stageProgress.puzzleReachedBoss ?? false]).toEqual([[WATER], 0, false]);
  await expect(page.locator('.pk-controls-slot')).toContainText('트레이너');

  await enter(page, WATER, {}, { isAdmin: true, key: 'dc-game:pokemon:gym-dev' });
  await patchState(page, (save) => { save.devMode = true; });
  await expect(act(page, 'skip')).toHaveText('건너뛰기');
  await act(page, 'skip').click();
  await page.locator('[data-pk-gym-skip="yes"]').click();
  await expect(canvas(page)).toBeHidden();
  await expect(page.locator('.game-host')).toContainText('500 P');
});

test('무대: 바닥을 누르면 그리로 걷고, 가는 길에 다른 곳을 누르면 바꾸며, 트레이너를 누르면 다가가 말을 건다', async ({ page }) => {
  await enter(page, CLOCK);
  await expect(page.locator('[data-pk-gym-dir], .pk-gym-pad')).toHaveCount(0);
  await expect(page.locator('.pk-gym-tools button')).toHaveText(['처음부터', `건너뛰기 · ${GYM_SKIP_COST} P`, '나가기']);
  await expect(canvas(page)).toHaveAttribute('data-pk-view', 'all');
  await tap(page, [12, 24]);
  await expect.poll(() => spot(page)).toMatch(/^main 12,24/);
  await page.evaluate(() => { window.__pkFastAnim = false; });
  await tap(page, [2, 20]);
  await expect.poll(async () => (await spot(page)) !== 'main 12,24 u' && !(await spot(page)).startsWith('main 12,24')).toBe(true);
  await tap(page, [11, 26]);
  await expect.poll(() => spot(page), { timeout: 8000 }).toMatch(/^main 11,26/);
  await page.evaluate(() => { window.__pkFastAnim = true; });
  await settled(page);
  // Close by it works the same.
  await pinch(page, 6, await pointOf(page, [14, 22]));
  await expect(canvas(page)).toHaveAttribute('data-pk-view', 'near');
  await tap(page, [14, 22]);
  await expect.poll(async () => (await regionOf(page)).activeBattle?.gymPuzzle?.trainerId).toBe(gyms[CLOCK].clock.order[0]);
});

/** Everybody of the Gym is beaten already: only the floor is left. */
const alone = (id) => ({ trainerWins: Object.fromEntries(folkOf(id).map((t) => [t, 0])) });
const boardOf = async (page, id) => (await regionOf(page)).gymPuzzle.boards[id];
const reached = async (page, id) => {
  await expect(canvas(page)).toBeHidden();
  const rs = await regionOf(page);
  expect([rs.gymPuzzle.solved, rs.stageProgress.puzzleReachedBoss]).toEqual([[id], true]);
};
for (const id of [CLOCK, BAGS, WATER, LIFTS, ICE, GEARS]) {
  test(`맵만 눌러 풀기: ${stageOf(id).locationKo}`, async ({ page }) => {
    const def = gyms[id];
    const beaten = everybody(def);
    const start = newBoard(def, steady);
    await enter(page, id, { ...alone(id), ...boards(id, start) });
    const taps = tapsOf(def, start, def.tires ? planBags(def) : plan(def, structuredClone(start), beaten), beaten);
    let pushed = 0;
    for (const [i, t] of taps.entries()) {
      await tap(page, t.at, t.h);
      if (t.bag != null) {
        const before = await boardOf(page, id);
        if (`${before.bags[t.bag]}` === `${t.at}`) { // more than one way to push it: arrows lie round it
          await expect(line(page)).toContainText('어느 쪽으로 밀까');
          await page.mouse.click(...await arrowOf(page, t.at, t.dir));
          pushed += 1;
        }
      }
      if (t.leader) break;
      const { room, x, z } = t.board;
      await expect.poll(() => spot(page), `${i}: ${JSON.stringify(t)}`).toMatch(new RegExp(`^${room} ${x},${z} `));
      await settled(page);
      await bare(page);
      const now = await boardOf(page, id);
      for (const key of ['broken', 'gone', 'level', 'lifts', 'rot', 'bags']) if (t.board[key] != null) expect(now[key], `${i} ${key}`).toEqual(t.board[key]);
    }
    if (id === BAGS) expect(pushed).toBeGreaterThan(0);
    if (id === ICE) expect(taps.filter((t) => t.slide).length).toBeGreaterThan(3); // one tap, one slide
    await reached(page, id);
  });
}

test('맵만 눌러 풀기: 연고는 어두운 채로, 비춰 본 문은 멀리서도 눌러 들어가고 벽을 누르면 가까운 바닥으로 간다', async ({ page }) => {
  const def = gyms[DARK];
  await enter(page, DARK, { ...alone(DARK), ...boards(DARK, board(def, { x: 8, z: 10, clue: [9, 8], door: 1 })) });
  await bare(page);
  await tap(page, [9, 9]);
  await expect(line(page)).toContainText('네모 무늬');
  await tap(page, [2, 9]); // a wall
  await expect.poll(() => spot(page)).toMatch(/^one (1,9|2,8|2,10) /);
  await tap(page, [8, 5]);
  await expect.poll(() => spot(page)).toMatch(/^one 8,5 /);
  await tap(page, roomOf(def, 'one').doors[1].slice(1));
  await expect.poll(() => spot(page)).toMatch(/^two /);
  await settled(page);
  const { door } = await boardOf(page, DARK);
  await tap(page, roomOf(def, 'two').doors[door].slice(1)); // a door that is known may be tapped from afar
  await expect.poll(() => spot(page)).toMatch(/^boss /);
  await settled(page);
  await tap(page, [def.leader.x, def.leader.z]);
  await reached(page, DARK);
});

test('무대: 손가락이 조금 빗나가도 가까운 스위치를 밟고, 마우스는 누른 바닥으로만 간다', async ({ page }) => {
  const def = gyms[GEARS];
  await page.setViewportSize({ width: 390, height: 844 });
  await enter(page, GEARS, alone(GEARS));
  const [x, z] = reachableTargets(def, newBoard(def, steady), { beaten: everybody(def) }).filter((t) => t.kind === 'gears').map((t) => [t.x, t.z])[0];
  const h = landOn(def, newBoard(def), roomOf(def, 'r1'), x, z, 0).h;
  const miss = async (pointerType, dy) => {
    const [px, py] = await pointOf(page, [x, z], h);
    await canvas(page).evaluate((c, [clientX, clientY, type]) => c.dispatchEvent(new PointerEvent('click', { clientX, clientY, pointerType: type, bubbles: true })), [px + 14, py + dy, pointerType]);
  };
  await miss('touch', 8); // off the bridge
  await expect.poll(async () => (await boardOf(page, GEARS))?.rot).toBe(1);
  await expect(line(page)).toContainText('톱니바퀴');
});

test('무대: 두 쪽으로 밀 수 있는 샌드백은 맵의 화살표로 고른다', async ({ page }) => {
  const def = gyms[BAGS];
  const beaten = everybody(def);
  const b = newBoard(def, steady);
  let bag = null;
  for (const dir of planBags(def)) {
    bag = reachableTargets(def, b, { beaten }).find((t) => t.kind === 'bag' && t.pushes.length > 1);
    if (bag) break;
    moveGym(def, b, dir, { beaten, rng: steady });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await enter(page, BAGS, { ...alone(BAGS), ...boards(BAGS, b) });
  await bare(page);
  await tap(page, [bag.x, bag.z]);
  await expect(line(page)).toContainText('어느 쪽으로 밀까');
  await bare(page);
  await shot(page, 'gym-bag-choice');
  const { dir } = bag.pushes[1];
  await page.mouse.click(...await arrowOf(page, [bag.x, bag.z], dir));
  const want = structuredClone(b);
  walk(def, want, [...bag.pushes[1].way, dir], beaten);
  await expect.poll(async () => (await boardOf(page, BAGS)).bags).toEqual(want.bags);
});

test('무대: 얼음 위는 한 번에 한 줄만 미끄러지고, 먼 얼음을 눌러도 저절로 풀리지 않는다', async ({ page }) => {
  const def = gyms[ICE];
  const at = { room: 'main', x: 12, z: 25, dir: 'u' };
  const b = board(def, { ...at, h: landOn(def, newBoard(def), roomOf(def, 'main'), 12, 25, 6).h });
  await enter(page, ICE, { ...alone(ICE), ...boards(ICE, b) });
  const lanes = slidesFrom(def, b);
  expect(lanes.length).toBeGreaterThan(1);
  await bare(page);
  await shot(page, 'gym-ice-lanes');
  await tap(page, [def.leader.x, def.leader.z], landOn(def, b, roomOf(def, 'main'), def.leader.x, def.leader.z, 8).h);
  await expect(line(page)).toContainText('길이 없다');
  expect(await spot(page)).toBe('main 12,25 u');
  const up = lanes.find((l) => l.dir === 'u');
  expect(up.breaks.length).toBeGreaterThan(1);
  const last = up.breaks.at(-1);
  await tap(page, last, landOn(def, b, roomOf(def, 'main'), ...last, b.h).h); // anywhere on the lane, a snowball on it too
  await expect.poll(() => spot(page)).toBe(`main ${up.end.join(',')} u`);
  expect((await boardOf(page, ICE)).broken.toString(2).replaceAll('0', '').length).toBe(up.breaks.length);
});

test('이긴 체육관: 들어가면 바로 퍼즐이고, 모두 말만 하며, 저장도 포인트도 그대로다', async ({ page }) => {
  await enter(page, ICE);
  await patchState(page, (save, id) => {
    const rs = save.regions[save.currentRegion];
    rs.completedStages.push(id);
    rs.stageProgress = { dialogueIdx: 99, trainerIdx: 99, bossDone: true, afterDialogueIdx: 99 };
    rs.badges = window.__pkDebug.getDb().rules.badges.slice(0, 7).map((x) => x.id);
  }, ICE);
  await page.locator('.pk-controls-slot button, .pk-hub-card').filter({ hasText: '체육관' }).first().click();
  const kept = async () => { const rs = await regionOf(page); return JSON.stringify([rs.gymPuzzle, rs.trainerWins, rs.money, rs.party, rs.completedStages, rs.stageProgress, rs.activeBattle]); };
  await expect(canvas(page)).toBeVisible();
  await expect(page.locator('.pk-modal-backdrop')).toHaveCount(0);
  const before = await kept();
  await expect(act(page, 'skip')).toHaveCount(0);
  await expect(page.locator('.pk-gym-tools button')).toHaveText(['처음부터', '나가기']);
  const { way } = playThrough(gyms[ICE]);
  const b = newBoard(gyms[ICE], steady);
  const beaten = new Set();
  for (const dir of way.slice(0, -1)) {
    const { meet } = moveGym(gyms[ICE], b, dir, { beaten });
    if (meet) beaten.add(meet.id);
    await keys(page, dir);
    await expect(canvas(page)).toBeVisible();
    expect(await spot(page)).toBe(`main ${b.x},${b.z} ${b.dir}`);
  }
  await tap(page, [gyms[ICE].leader.x, gyms[ICE].leader.z], landOn(gyms[ICE], b, roomOf(gyms[ICE], 'main'), gyms[ICE].leader.x, gyms[ICE].leader.z, 8).h);
  await expect(line(page)).toContainText(stageOf(ICE).boss.talkKo);
  await expect(canvas(page)).toBeVisible();
  for (const [width, height] of [[1280, 800], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await expectNoOverflow(page);
    await shot(page, `gym-leader-talks-${width}`);
  }
  expect(await kept()).toBe(before);
  await act(page, 'leave').click();
  await expect(canvas(page)).toBeHidden();
  expect(await kept()).toBe(before);
  await expect(page.locator('.game-host')).toContainText('500 P');
});

test('화면: 체육관 그림은 아래 빈자리까지 커지고, 떨리지 않고, 나가면 제 크기로 돌아온다', async ({ page }) => {
  await enter(page, CLOCK);
  const stage = () => page.evaluate(() => { const r = document.querySelector('.pk-stage').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; });
  const frames = () => page.evaluate(async () => { // the heights of the picture over a while
    const seen = new Set();
    for (let i = 0; i < 20; i += 1) { await new Promise((done) => { requestAnimationFrame(done); }); seen.add(Math.round(document.querySelector('.pk-stage').getBoundingClientRect().height)); }
    return seen.size;
  });
  for (const [w, h] of [[390, 844], [1280, 800]]) {
    await page.setViewportSize({ width: w, height: h });
    await stand(page, 'ch07_pastoria_gym');
    await expect.poll(async () => { const [a, b] = await stage(); return b / a; }, `${w}×${h}`).toBeGreaterThan(0.8);
    expect(await frames()).toBe(1);
    await expectNoOverflow(page);
    await act(page, 'leave').click();
    await expect(canvas(page)).toBeHidden();
    await expect.poll(async () => { const [a, b] = await stage(); return Math.abs(b / a - 1 / 1.6); }).toBeLessThan(0.02);
    expect(await frames()).toBe(1);
  }
});

test('화면: 네 가지 크기에서 일곱 체육관이 넘치지 않고, 맵 전체가 보이며, 버튼은 한 줄에 40px을 지킨다', async ({ page }) => {
  test.setTimeout(120000);
  await enter(page, CLOCK);
  for (const [w, h] of [[1280, 800], [1180, 600], [390, 844], [320, 640]]) {
    await page.setViewportSize({ width: w, height: h });
    for (const id of Object.keys(gyms)) {
      await stand(page, id);
      await expect(canvas(page)).toHaveAttribute('data-pk-gym-canvas', id);
      await expectNoOverflow(page);
      const bad = await page.evaluate(() => {
        const out = [];
        for (const b of document.querySelectorAll('.pk-gym-row:not([hidden]) button')) {
          const r = b.getBoundingClientRect();
          if (r.width < 40 || r.height < 40) out.push(`${b.textContent} ${r.width}×${r.height}`);
          if (b.scrollWidth > b.clientWidth || b.scrollHeight > b.clientHeight) out.push(`${b.textContent} 글자 넘침`);
          if (r.left < 0 || r.right > innerWidth || r.bottom > innerHeight) out.push(`${b.textContent} 화면 밖`);
        }
        const c = document.querySelector('.pk-gym-canvas');
        const view = c.parentElement.getBoundingClientRect();
        const box = c.getBoundingClientRect();
        if (Math.abs(view.width - box.width) > 1 || Math.abs(view.height - box.height) > 1) out.push('무대와 그림의 크기');
        const rows = new Set([...document.querySelectorAll('.pk-gym-row:not([hidden]) button')].map((b) => Math.round(b.getBoundingClientRect().top)));
        if (rows.size > 1 || document.querySelector('[data-pk-gym-dir]')) out.push('버튼 줄');
        if (c.dataset.pkView !== 'all') out.push('전체 보기가 아님');
        const say = document.querySelector('.pk-dialogue');
        const [text, room] = [say.querySelector('.pk-dialogue-text').getBoundingClientRect(), say.getBoundingClientRect()];
        if (text.top < room.top || text.bottom > room.bottom || text.right > room.right) out.push('대사 넘침');
        return out;
      });
      expect(bad, `${id} ${w}×${h}`).toEqual([]);
      // Every tile that can be stood on, and every person, is in the picture; the floor fills it from top to bottom or from side to side.
      const start = newBoard(gyms[id], steady);
      const { room } = start;
      const view = await canvas(page).boundingBox();
      const spots = [...roomOf(gyms[id], room).tiles.flatMap((row, z) => [...row].flatMap((c, x) => (c === '#' ? [] : [[x, z]]))), ...gyms[id].trainers.filter((t) => t.room === room).map((t) => [t.x, t.z])];
      const [o, one] = [await pointOf(page, [0, 0]), await pointOf(page, [1, 1])];
      const rise = await canvas(page).evaluate((c) => Number(c.dataset.pkRise));
      const ys = spots.map(([x, z]) => o[1] + (one[1] - o[1]) * (z - ((landOn(gyms[id], start, roomOf(gyms[id], room), x, z, 0)?.h ?? 0) * rise) / 16));
      const xs = spots.map(([x]) => o[0] + (one[0] - o[0]) * x);
      const [l, t, r, b] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      expect(l >= view.x && t >= view.y - 1 && r <= view.x + view.width && b <= view.y + view.height, `${id} ${w}×${h} 맵`).toBe(true);
      expect(Math.max((r - l) / view.width, (b - t) / view.height), `${id} ${w}×${h} 크기`).toBeGreaterThan(0.72);
      await shot(page, `gym-${id}-${w}x${h}`);
    }
  }
});
