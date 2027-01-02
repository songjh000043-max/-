/** The six Gyms of Kanto with something on their floors: switches in cans, trees to cut, panels, walls nobody sees, questions at the doors, arrows. */
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { ARROWS, answerQuiz, besideCan, gateAt, isGateOpen } from '../../public/v2/games/pokemon/engine/gym_locks.mjs';
import {
  actGym, DIRS, GYM_SKIP_COST, gymBoard, isGymPuzzleSolved, isSeen, landOn, moveGym, newBoard, resetGymBoard, roomOf, tileAt,
} from '../../public/v2/games/pokemon/engine/gym_puzzle.mjs';
import { floodGym, pathToTile, reachableTargets, spinFrom } from '../../public/v2/games/pokemon/engine/gym_route.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { expectNoOverflow, gameData, openGame, patchState, playUntil, readState, winBattle } from './games-kit.mjs';

const REGION = 'kanto';
const story = gameData(`${REGION}_story`);
const db = { gym_puzzles: gameData(`${REGION}_gym_puzzles`), story, rules: gameData('rules') };
const { gyms, people } = db.gym_puzzles;
const [CANS, TREES, WARPS, GLASS, QUIZ, SPIN] = Object.keys(gyms);
const badgesOf = gameData(`${REGION}_rules`).badges.map((b) => b.id);
const stageOf = (id) => story.stages.find((s) => s.id === id);
const folkOf = (id) => stageOf(id).trainers.map((t) => t.id);
const steady = () => 0.5;
/** Rolls the same numbers every time. */
const dice = (seed) => { let n = seed; return () => { n = (n * 16807) % 2147483647; return n / 2147483647; }; };
const at = (id, over = {}) => ({ ...newBoard(gyms[id], steady), ...over });
/** Everybody was beaten, but where they keep the doors: there the questions are what is asked for. */
const noneLeft = (id) => new Set(gyms[id].quiz ? [] : folkOf(id));

/* ---------------- the way to the leader ---------------- */

/** Goes for one target as the screen does it: the way, the turn, the press, the right answer. What happened last. */
function use(def, board, t, beaten, rng = steady) {
  for (const dir of t.way) {
    const res = moveGym(def, board, dir, { beaten, rng });
    if (res.meet || res.frames.some((f) => f.on === 'glass')) return res;
  }
  if (!t.dir) return {};
  board.dir = t.dir;
  const res = actGym(def, board, { beaten, rng });
  return res.quiz == null ? res : answerQuiz(def, board, res.quiz, def.quiz[res.quiz].yes);
}
function targetsOf(def, board, beaten) {
  const flood = floodGym(def, board, { beaten });
  const targets = reachableTargets(def, board, { beaten }, flood);
  // Where one tap leads only so far, bare floor is somewhere to go as well.
  const floor = def.stride ? [...flood.rest.values()].filter((s) => s.back).map(({ x, z }) => ({ key: `floor:${x},${z}`, kind: 'floor', x, z, way: pathToTile(def, board, x, z, { beaten }) })) : [];
  return [...targets, ...floor];
}
/** Those a player goes for who knows the way: nobody to battle, no can without a switch. */
const wanted = (def, board, beaten) => targetsOf(def, board, beaten).filter((t) => !['trainer', 'photo'].includes(t.kind) && (t.kind !== 'can' || t.i === board.cans[board.locks]));
/** The fewest taps that lead to the leader: `[{ key, kind, at, board }]`, `board` = how it stands after each. */
function plan(id, from = newBoard(gyms[id], steady)) {
  const def = gyms[id];
  const beaten = noneLeft(id);
  const keyOf = ({ n, folk, dir, seen: _, ...rest }) => JSON.stringify(rest);
  const seen = new Set([keyOf(from)]);
  let row = [{ board: from, taps: [] }];
  while (row.length) {
    const next = [];
    for (const { board, taps } of row) {
      for (const t of wanted(def, board, beaten)) {
        const after = structuredClone(board);
        const { boss } = use(def, after, t, beaten);
        const all = [...taps, { key: t.key, kind: t.kind, at: [t.x, t.z], board: after }];
        if (boss) return all;
        if (seen.has(keyOf(after))) continue;
        seen.add(keyOf(after));
        next.push({ board: after, taps: all });
      }
    }
    row = next;
  }
  return null;
}

/* ---------------- the data ---------------- */

test('자료: 여섯 체육관의 트레이너·관장이 이야기와 같고 모두 바닥 위에 서 있으며, 회색·블루는 원작처럼 퍼즐이 없다', () => {
  expect(Object.values(gyms).map((g) => g.kind)).toEqual(['trash_cans', 'cut_trees', 'warp_rooms', 'invisible_walls', 'quiz_doors', 'spin_tiles']);
  expect(story.stages.filter((s) => s.type === 'gym' && !gyms[s.id]).map((s) => s.id)).toEqual(['kt02_pewter_gym', 'kt04_cerulean_gym']);
  const region = gameData('regions').find((r) => r.id === REGION);
  expect([region.features.includes('gymPuzzle'), region.files.includes('gym_puzzles'), region.storyRev]).toEqual([true, true, 1]);
  for (const [id, def] of Object.entries(gyms)) {
    expect(def.trainers.map((t) => t.id).sort(), id).toEqual(folkOf(id).sort());
    const b = newBoard(def, steady);
    const room = roomOf(def, 'main');
    expect(tileAt(room, b.x, b.z), `${id} 문`).toBe('w');
    for (const p of [...def.trainers, def.leader, ...(def.guide ? [def.guide] : [])]) expect(landOn(def, b, room, p.x, p.z, 0), `${id} ${p.art} ${p.x},${p.z}`).not.toBeNull();
    for (const rows of [room.tiles, room.art, room.dusk]) {
      expect([rows.length, new Set(rows.map((r) => r.length)).size, rows[0].length], id).toEqual([room.tiles.length, 1, room.tiles[0].length]);
    }
  }
  const sizes = Object.values(gyms).map((g) => [g.rooms[0].tiles[0].length, g.rooms[0].tiles.length]);
  expect(sizes).toEqual([[11, 21], [13, 20], [29, 25], [15, 23], [30, 25], [20, 24]]);
  expect([gyms[CANS].cans.length, gyms[TREES].cut.length, gyms[WARPS].warps.length, gyms[WARPS].rooms[0].sections.length, gyms[QUIZ].quiz.length, gyms[QUIZ].gates.length]).toEqual([15, 3, 30, 9, 6, 6]);
});

test('자료: 사람 스물셋과 소품은 원작 그림이고, 코드로 그린 사람이 없다', () => {
  const sizeOf = (name) => { const png = readFileSync(new URL(`../../public/v2/games/pokemon/assets/${name}`, import.meta.url)); return [png.readUInt32BE(16), png.readUInt32BE(20)]; };
  expect(sizeOf(people.sheet)).toEqual([12 * 32, 23 * 32]);
  const used = new Set([...Object.values(people.players), ...Object.values(gyms).flatMap((def) => [...def.trainers, def.leader, ...(def.guide ? [def.guide] : [])].map((p) => p.art))]);
  expect([...used].sort()).toEqual(Object.keys(people.rows).sort());
  expect(used.size).toBe(23);
  const [w, h] = sizeOf(people.things.props);
  for (const [name, [x, y, dx, dy]] of Object.entries(people.props)) expect(x + dx <= w && y + dy <= h, name).toBe(true);
  expect(Object.keys(people.props)).toContain('cut_tree');
});

for (const [id, def] of Object.entries(gyms)) {
  test(`탐색: ${stageOf(id).locationKo} 체육관은 트레이너를 만나 가며 누를 수 있는 곳만 눌러 관장까지 갈 수 있다`, () => {
    for (const seed of [7, 77, 777]) {
      const rng = dice(seed);
      const b = newBoard(def, rng);
      const beaten = new Set();
      const used = new Map();
      let boss = false;
      for (let n = 0; n < 600 && !boss; n += 1) {
        const cost = (t) => (t.kind === 'leader' ? -1 : t.kind === 'trainer' ? 9 : t.kind === 'photo' ? 99 : (t.kind === 'quiz' ? 0 : 2) + 2 * (used.get(t.key) || 0) + rng());
        const near = def.cans && b.locks === 1 ? besideCan(def, b.cans[0]) : null;
        const [t] = targetsOf(def, b, beaten).filter((o) => !near || o.kind !== 'can' || near.includes(o.i)).map((o) => [cost(o), o]).sort((p, q) => p[0] - q[0]).map(([, o]) => o);
        expect(t, `${id} ${JSON.stringify(b)}`).toBeTruthy();
        used.set(t.key, (used.get(t.key) || 0) + 1);
        const res = use(def, b, t, beaten, rng);
        if (res.meet) beaten.add(res.meet.id);
        boss = Boolean(res.boss);
      }
      expect(boss, `${id} ${seed}`).toBe(true);
    }
  });
}

/* ---------------- the locks ---------------- */

test('갈색 쓰레기통: 두 스위치는 늘 옆 통이고, 하나를 찾은 뒤 틀리면 둘 다 새로 숨으며, 둘을 찾아야 장벽이 꺼진다', () => {
  const def = gyms[CANS];
  const pairs = new Set();
  const rng = dice(3);
  for (let i = 0; i < 2000; i += 1) {
    const { cans: [a, b] } = newBoard(def, rng);
    expect(besideCan(def, a)).toContain(b);
    pairs.add(`${a},${b}`);
  }
  expect(pairs.size).toBe(44); // each two neighbours of five by three, either way round
  const beaten = noneLeft(CANS);
  const search = (b, i, roll = steady) => actGym(def, Object.assign(b, { x: def.cans[i][0], z: def.cans[i][1] + 1, dir: 'u' }), { beaten, rng: roll });
  const b = at(CANS, { cans: [7, 2] });
  const shut = () => def.gates[0].every(([x, z]) => landOn(def, b, roomOf(def, 'main'), x, z, 0) == null || !isGateOpen(def, b, 0, beaten));
  expect(search(b, 0)).toEqual({ look: 'can', i: 0 });
  expect([b.locks, b.tried]).toEqual([0, 1]);
  expect(search(b, 7).frames).toEqual([{ type: 'switch', n: 1, i: 7 }]);
  expect([b.locks, shut()]).toEqual([1, true]);
  expect(search(b, 12, dice(5)).frames).toEqual([{ type: 'relock', i: 12 }]);
  expect([b.locks, b.tried, besideCan(def, b.cans[0]).includes(b.cans[1])]).toEqual([0, 0, true]);
  search(b, b.cans[0]);
  expect(search(b, b.cans[1]).frames[0]).toMatchObject({ type: 'switch', n: 2 });
  expect(isGateOpen(def, b, 0, beaten)).toBe(true);
  expect(reachableTargets(def, b, { beaten }).map((t) => t.kind)).toContain('leader');
  expect(reachableTargets(def, at(CANS), { beaten }).map((t) => t.kind)).not.toContain('leader');
});

test('무지개 나무: 앞에 서서 베면 길이 열리고, 하나도 베지 않으면 관장에게 닿지 않는다', () => {
  const def = gyms[TREES];
  const beaten = noneLeft(TREES);
  const b = at(TREES);
  expect(reachableTargets(def, b, { beaten }).some((t) => t.kind === 'leader')).toBe(false);
  const before = floodGym(def, b, { beaten }).rest.size;
  const tree = reachableTargets(def, b, { beaten }).find((t) => t.kind === 'tree');
  expect(use(def, b, tree, beaten).frames).toEqual([{ type: 'cut', i: tree.i, x: tree.x, z: tree.z }]);
  expect(b.cut).toBe(1 << tree.i);
  expect(floodGym(def, b, { beaten }).rest.has(`${tree.x},${tree.z}`)).toBe(true);
  expect(floodGym(def, b, { beaten }).rest.size).toBeGreaterThan(before);
});

test('노랑 워프: 패널 서른 개가 둘씩 오가고, 밟아 본 패널은 표시되며, 관장 방에도 패널로만 들어간다', () => {
  const def = gyms[WARPS];
  const beaten = noneLeft(WARPS);
  const roomNo = (x, z) => def.rooms[0].sections.findIndex(([x0, z0, x1, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1);
  for (const [x, z, tx, tz] of def.warps) {
    expect(def.warps.find(([a, b]) => a === tx && b === tz)?.slice(2), `${x},${z}`).toEqual([x, z]);
    expect(roomNo(x, z)).not.toBe(roomNo(tx, tz));
    const b = at(WARPS, { x, z: z - 1, dir: 'd' });
    const { frames } = moveGym(def, b, 'd', { beaten });
    expect(frames.at(-1)).toMatchObject({ type: 'fall', why: 'warp' });
    expect([b.x, b.z, isSeen(b, x, z), isSeen(b, tx, tz)]).toEqual([tx, tz, true, true]);
  }
  expect(plan(WARPS).filter((t) => t.kind === 'warp').length).toBe(4);
  expect(roomNo(def.leader.x, def.leader.z)).toBe(4);
});

test('연분홍 투명 벽: 부딪히기 전에는 어디에도 드러나지 않고, 부딪힌 벽만 남아 그다음 길이 비켜 간다', () => {
  const def = gyms[GLASS];
  const beaten = noneLeft(GLASS);
  const room = roomOf(def, 'main');
  const walls = room.tiles.flatMap((row, z) => [...row].flatMap((c, x) => (c === 'x' ? [[x, z]] : [])));
  expect(walls.length).toBe(54);
  const fresh = floodGym(def, at(GLASS), { beaten }).rest;
  for (const [x, z] of walls) expect(fresh.has(`${x},${z}`), `${x},${z}`).toBe(true); // it looks like floor
  const b = at(GLASS);
  let bumps = 0;
  for (let n = 0; n < 60; n += 1) {
    const t = reachableTargets(def, b, { beaten }).find((o) => o.kind === 'leader');
    const res = use(def, b, t, beaten);
    if (res.boss) break;
    const bump = res.frames.at(-1);
    expect(bump).toMatchObject({ type: 'bump', on: 'glass', fresh: true }); // never the same one twice
    expect(tileAt(room, bump.x, bump.z)).toBe('x');
    bumps += 1;
    expect([b.seen.length, tileAt(room, b.x, b.z)]).toEqual([bumps, '.']);
  }
  expect(bumps).toBeGreaterThan(10);
  expect(b.seen.length).toBeLessThan(walls.length);
  expect(Math.abs(b.x - def.leader.x) + Math.abs(b.z - def.leader.z)).toBe(1);
});

test('홍련 퀴즈: 맞히면 그 문만 열리고, 틀리면 문 지기가 옆까지 걸어와 싸우며, 이기면 열린다', () => {
  const def = gyms[QUIZ];
  expect(def.quiz.map((q) => q.yes)).toEqual([true, false, false, false, true, false]);
  const free = new Set();
  def.quiz.forEach((q, i) => {
    const who = def.trainers.find((t) => t.id === q.id);
    expect(gateAt(def, ...def.gates[i][0])).toBe(i);
    q.x.forEach((x, half) => {
      const b = at(QUIZ, { x, z: q.z + 1, dir: 'u' });
      expect(actGym(def, b, { beaten: free })).toEqual({ quiz: i });
      expect(answerQuiz(def, structuredClone(b), i, q.yes)).toEqual({ right: true, frames: [{ type: 'gate', i }], meet: null });
      const { right, meet } = answerQuiz(def, b, i, !q.yes);
      expect([right, meet.id, meet.come, b.open]).toEqual([false, q.id, q.come[half], 0]);
      // They walk over floor and end beside the player.
      let [wx, wz] = [who.x, who.z];
      for (const step of meet.come) {
        [wx, wz] = [wx + DIRS[step][0], wz + DIRS[step][1]];
        expect(tileAt(roomOf(def, 'main'), wx, wz), `${q.id} ${half}`).toBe('.');
        expect([wx, wz]).not.toEqual([b.x, b.z]);
      }
      expect(Math.abs(wx - b.x) + Math.abs(wz - b.z), `${q.id} ${half}`).toBe(1);
    });
    expect([isGateOpen(def, at(QUIZ), i, free), isGateOpen(def, at(QUIZ), i, new Set([q.id])), isGateOpen(def, at(QUIZ, { open: 1 << i }), i, free)]).toEqual([false, true, true]);
  });
  expect(def.trainers.filter((t) => !def.quiz.some((q) => q.id === t.id)).map((t) => t.id)).toEqual(['super_nerd_erik']);
  expect(actGym(def, at(QUIZ, { x: def.photo.x, z: def.photo.z + 1, dir: 'u' }), { beaten: free })).toEqual({ look: 'photo' });
});

test('상록 화살표: 한 번 밟으면 멈추는 곳까지 한 번 옮겨지고, 가는 길에 다른 화살표를 몰래 밟지 않는다', () => {
  const def = gyms[SPIN];
  const beaten = noneLeft(SPIN);
  const room = roomOf(def, 'main');
  const isArrow = (x, z) => Boolean(ARROWS[tileAt(room, x, z)]);
  const seen = new Set();
  const row = [at(SPIN)];
  let rides = 0;
  for (const b of row) {
    for (const t of reachableTargets(def, b, { beaten })) {
      if (t.kind !== 'spin') continue;
      let [x, z] = [b.x, b.z];
      for (const dir of t.way) { expect(x === b.x && z === b.z ? false : isArrow(x, z)).toBe(false); [x, z] = [x + DIRS[dir][0], z + DIRS[dir][1]]; }
      expect([x, z]).toEqual([t.x, t.z]);
      const c = structuredClone(b);
      use(def, c, t, beaten);
      expect(t.tiles).toEqual(spinFrom(def, b, t.x, t.z));
      expect([c.x, c.z]).toEqual(t.tiles.at(-1));
      expect(isArrow(c.x, c.z)).toBe(false);
      rides += 1;
      if (!seen.has(`${c.x},${c.z}`)) { seen.add(`${c.x},${c.z}`); row.push(c); }
    }
  }
  expect(rides).toBeGreaterThan(8);
  // Nobody can stop the player in the middle of a ride.
  for (const t of def.trainers) for (const dir of t.dirs) for (let i = 1; i <= t.sight; i += 1) {
    const tile = tileAt(room, t.x + DIRS[dir][0] * i, t.z + DIRS[dir][1] * i);
    if (tile === '#') break;
    expect('<>^vo'.includes(tile), `${t.id} ${dir}${i}`).toBe(false);
  }
});

test('상록 미로: 한 번 눌러 가는 거리는 열두 걸음까지라, 처음부터 관장까지 데려다주는 버튼이 없다', () => {
  const def = gyms[SPIN];
  const beaten = noneLeft(SPIN);
  const flood = floodGym(def, at(SPIN), { beaten });
  expect(Math.max(...[...flood.rest.values(), ...flood.ends.values()].map((s) => s.far))).toBe(def.stride);
  expect(reachableTargets(def, at(SPIN), { beaten }).map((t) => t.kind)).not.toContain('leader');
  expect(plan(SPIN).length).toBeGreaterThan(3);
});

test('저장: 스위치·나무·패널·벽·문이 다시 읽어도 같고, 망가진 판은 새로 만든다. 처음부터는 모두 되돌린다', () => {
  for (const [id, def] of Object.entries(gyms)) {
    const rs = Object.assign(createEmptyRegionState(REGION), { stageId: id });
    const b = gymBoard(db, rs, id, steady);
    for (let i = 0; i < 2; i += 1) use(def, b, wanted(def, b, noneLeft(id)).find((t) => t.kind !== 'floor'), noneLeft(id));
    expect(b, id).not.toEqual(newBoard(def, steady));
    const again = normalizeRegionState(JSON.parse(JSON.stringify(rs)), REGION);
    expect(gymBoard(db, again, id), id).toEqual(b);
    for (const broken of [{ cans: [0, 99] }, { cans: 'x' }, { locks: 9 }, { x: 0, z: 0 }]) {
      const [key] = Object.keys(broken);
      if (!(key in b)) continue;
      again.gymPuzzle.boards[id] = { ...structuredClone(b), ...broken };
      const read = gymBoard(db, normalizeRegionState(JSON.parse(JSON.stringify(again)), REGION), id, steady);
      expect(read, `${id} ${key}`).toEqual(newBoard(def, steady));
    }
    const { n: _, ...reset } = resetGymBoard(db, rs, id, steady);
    const { n: __, ...first } = newBoard(def, steady);
    expect(reset, id).toMatchObject({ x: first.x, z: first.z, ...(def.cut && { cut: 0 }), ...(def.cans && { locks: 0, tried: 0 }), ...(def.quiz && { open: 0 }) });
  }
});

test('옛 저장: 창에서 갈색·노랑 퍼즐을 푼 사람은 다시 풀지 않고, 다른 체육관은 그대로 남는다', () => {
  const rs = normalizeRegionState({ ...createEmptyRegionState(REGION), kantoPuzzle: { boards: {}, solved: ['vermilion_trash', 'saffron_warp'], skipped: [] } }, REGION);
  expect(Object.keys(gyms).filter((id) => isGymPuzzleSolved(rs, id))).toEqual([CANS, WARPS]);
  expect(Object.keys(gyms).filter((id) => isGymPuzzleSolved(createEmptyRegionState(REGION), id))).toEqual([]);
});

/* ---------------- on the stage ---------------- */

const canvas = (page) => page.locator('.pk-gym-canvas');
const act = (page, name) => page.locator(`[data-pk-gym-act="${name}"]`);
const line = (page) => page.locator('.pk-dialogue');
/** The floor itself is what is pressed: below it stand the tools of the Gym (or, while a machine asks, its two answers), never a list of things to do. */
const bare = (page) => expect(page.locator('.pk-gym-ctrl button:visible:not([data-pk-gym-act]):not([data-pk-gym-answer]), [data-pk-gym-goal]')).toHaveCount(0);
const answer = (page, yes) => page.locator(`[data-pk-gym-answer="${yes ? 'yes' : 'no'}"]`);
const spot = (page) => canvas(page).evaluate((c) => c.dataset.pkAt);
const settled = async (page) => {
  await expect(canvas(page)).toHaveAttribute('data-pk-walk', '');
  await expect(canvas(page)).toHaveAttribute('data-pk-pan', '');
};
const regionOf = async (page) => { const save = await readState(page); return save.regions[save.currentRegion]; };
const boardOf = async (page, id) => (await regionOf(page)).gymPuzzle.boards[id];
const shot = async (page, name) => { if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/${name}.png` }); };
const boards = (id, over) => ({ gymPuzzle: { boards: { [id]: over }, solved: [], skipped: [] } });
const winsOf = (ids) => ({ trainerWins: Object.fromEntries(ids.map((t) => [t, 0])) });

const stand = (page, id, over = {}) => patchState(page, async (save, [region, stageId, more, badges]) => {
  const game = window.__pkDebug.getDb();
  const { createEmptyRegionState: empty, normalizeRegionState: read } = await import('/v2/games/pokemon/engine/state.mjs');
  const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
  const { stages } = await (await fetch(`/v2/games/pokemon/data/${region}_story.json`)).json();
  const no = stages.findIndex((s) => s.id === stageId);
  const told = stages[no].dialogues.length;
  save.currentRegion = region;
  save.regions[region] = read({
    ...empty(region), started: true, playerName: '리프', playerGender: 'female', starterKey: '1', starterSlug: 'bulbasaur', money: 5000, stageId,
    badges: badges.slice(0, stages.slice(0, no).filter((s) => s.type === 'gym').length), hms: ['cut'],
    completedStages: stages.slice(0, no).map((s) => s.id), stageProgress: { dialogueIdx: told, enteredAt: told, trainerIdx: 0, bossDone: false },
    party: [createMon(game, '149', 90, { shiny: false })], ...more,
  }, region);
}, [REGION, id, over, badgesOf]);
async function enter(page, id, over = {}, opts = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openGame(page, opts);
  await stand(page, id, over);
  await expect(canvas(page)).toHaveAttribute('data-pk-gym-canvas', id);
  await settled(page);
  return errors;
}
const pointOf = (page, [x, z]) => canvas(page).evaluate((c, [tx, tz]) => {
  const [ox, oy, k] = c.dataset.pkCorner.split(',').map(Number);
  const box = c.getBoundingClientRect();
  return [box.x + ((ox + (tx * 16 + 8) * k) * box.width) / c.width, box.y + ((oy + (tz * 16 + 8) * k) * box.height) / c.height];
}, [x, z]);
/** A pinch on a trackpad round the point `[x, y]` of the page, `n` small steps in (or out, below 0). */
const pinch = (page, n, [x, y]) => canvas(page).evaluate(async (c, [steps, clientX, clientY]) => {
  for (let i = 0; i < Math.abs(steps); i += 1) {
    c.dispatchEvent(new WheelEvent('wheel', { deltaY: steps > 0 ? -30 : 30, ctrlKey: true, clientX, clientY, bubbles: true, cancelable: true }));
    await new Promise((done) => { requestAnimationFrame(done); });
  }
}, [n, x, y]);
const tap = async (page, at0) => page.mouse.click(...await pointOf(page, at0));
/** As `tap`, for what may stand in a room that is not on the screen: then the small chart in the corner shows that room first. */
const find = async (page, id, [x, z]) => {
  await settled(page);
  const box = await canvas(page).boundingBox();
  const [px, py] = await pointOf(page, [x, z]);
  if (px < box.x + 8 || px > box.x + box.width - 8 || py < box.y + 8 || py > box.y + box.height - 8) {
    const room = gyms[id].rooms[0];
    const no = room.sections.findIndex(([x0, z0, x1, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1);
    const [x0, z0, x1, z1] = room.sections[no];
    const k = 46 / room.tiles[0].length;
    await page.mouse.click(box.x + box.width - 54 + ((x0 + x1 + 1) / 2) * k, box.y + 8 + ((z0 + z1 + 1) / 2) * k);
    await expect(canvas(page)).toHaveAttribute('data-pk-peek', String(no));
    await settled(page);
  }
  await tap(page, [x, z]);
};
/** The walls nobody sees are known here, but for the ones a test is about. */
const start = (id) => {
  const def = gyms[id];
  const b = newBoard(def, steady);
  if (id === GLASS) roomOf(def, 'main').tiles.forEach((row, z) => [...row].forEach((c, x) => { if (c === 'x') moveGym(def, { ...b, x: x - 1, z }, 'r', { beaten: noneLeft(id) }); }));
  return b;
};
const LASTING = ['cut', 'open', 'locks'];

for (const [id, def] of Object.entries(gyms)) {
  test(`눌러서 풀기: ${stageOf(id).locationKo}, 넓은 화면에서도 폰에서도 맵만 눌러`, async ({ page }) => {
    test.setTimeout(120000);
    const from = start(id);
    // Past the arrows of the last Gym there is a way on foot as well: here it begins with a ride.
    const ride = id === SPIN && wanted(def, from, noneLeft(id)).filter((t) => t.kind === 'spin').at(-1);
    const after = structuredClone(from);
    if (ride) use(def, after, ride, noneLeft(id));
    const taps = [...(ride ? [{ key: ride.key, kind: 'spin', at: [ride.x, ride.z], board: structuredClone(after) }] : []), ...plan(id, after)];
    const wins = winsOf([...noneLeft(id)]);
    const errors = await enter(page, id, { ...wins, ...boards(id, from) });
    await expect(page.locator('[data-pk-gym-dir], .pk-gym-pad')).toHaveCount(0);
    await expect(page.locator('.pk-puzzle-open')).toHaveCount(0);
    await expect(page.locator('.pk-gym-tools button').filter({ hasText: '건너뛰기' })).toHaveText(`건너뛰기 · ${GYM_SKIP_COST} P`);
    for (const phone of [false, true]) {
      if (phone) {
        await page.setViewportSize({ width: 390, height: 844 });
        await stand(page, id, { ...wins, ...boards(id, from) });
        await settled(page);
      }
      for (const [i, t] of taps.entries()) {
        await (id === QUIZ ? find(page, id, t.at) : tap(page, t.at));
        if (t.kind === 'leader') break;
        if (t.kind === 'quiz') {
          await expect(line(page)).toContainText('퀴즈!');
          const { yes } = def.quiz[Number(t.key.split(':')[1])];
          await expect(page.locator('.pk-gym-ctrl button:visible')).toHaveText(['예 (O)', '아니오 (X)']);
          await answer(page, yes).click();
          await expect(line(page)).toContainText('정답! 문이 열렸다');
        }
        await expect.poll(() => spot(page), `${i}: ${t.key}`).toBe(`${t.board.x},${t.board.z}`);
        await settled(page);
        await bare(page);
        const now = await boardOf(page, id);
        for (const part of LASTING) if (t.board[part] != null) expect(now[part], `${i} ${part}`).toEqual(t.board[part]);
      }
      await expect(canvas(page)).toBeHidden();
      const rs = await regionOf(page);
      expect([rs.gymPuzzle.solved, rs.stageProgress.puzzleReachedBoss]).toEqual([[id], true]);
      await expect(page.locator('.pk-puzzle-open')).toHaveCount(0);
    }
    expect([...new Set(taps.map((t) => t.kind))]).toEqual({ [CANS]: ['can', 'leader'], [TREES]: ['tree', 'leader'], [WARPS]: ['warp', 'leader'], [GLASS]: ['leader'], [QUIZ]: ['quiz', 'leader'], [SPIN]: ['spin', 'floor', 'leader'] }[id]);
    expect(errors).toEqual([]);
  });
}

test('무대: 갈색은 첫 스위치를 찾고 다른 통을 뒤지면 장벽이 다시 켜진다. 새로고침해도 이어진다', async ({ page }) => {
  const def = gyms[CANS];
  const b = at(CANS, { cans: [7, 8] });
  await enter(page, CANS, { ...winsOf(folkOf(CANS)), ...boards(CANS, b) });
  await tap(page, def.cans[0]);
  await expect(line(page)).toContainText('쓰레기뿐');
  expect((await boardOf(page, CANS)).tried).toBe(1);
  await settled(page);
  await tap(page, def.cans[7]);
  await expect(line(page)).toContainText('스위치를 찾았다');
  await settled(page);
  await page.evaluate(() => window.__pkDebug.saveNow());
  await openGame(page);
  await expect(canvas(page)).toBeVisible();
  expect(await boardOf(page, CANS)).toMatchObject({ cans: [7, 8], locks: 1 });
  await tap(page, def.cans[14]);
  await expect(line(page)).toContainText('장벽이 다시 켜지고');
  expect((await boardOf(page, CANS)).locks).toBe(0);
});

test('무대: 연분홍은 벽에 부딪히면 그 앞에 서서 표시만 남기고, 다음 길을 대신 찾아가지 않는다', async ({ page }) => {
  const def = gyms[GLASS];
  const beaten = noneLeft(GLASS);
  const b = at(GLASS);
  await enter(page, GLASS, { ...winsOf([...beaten]), ...boards(GLASS, b) });
  for (const n of [1, 2]) {
    const t = reachableTargets(def, b, { beaten }).find((o) => o.kind === 'leader');
    use(def, b, t, beaten);
    await tap(page, [def.leader.x, def.leader.z]);
    await expect(line(page)).toContainText('보이지 않는 벽에 부딪혔다');
    await settled(page);
    await page.waitForTimeout(400); // nothing goes on by itself
    const now = await boardOf(page, GLASS);
    expect([now.x, now.z, now.seen]).toEqual([b.x, b.z, b.seen]);
    expect(now.seen.length).toBe(n);
  }
  await expect(canvas(page)).toBeVisible();
});

test('무대: 홍련은 틀리면 문 지기와 싸우고, 이기면 문이 열린다. 다른 곳을 누르면 문제가 접힌다', async ({ page }) => {
  test.setTimeout(90000);
  const def = gyms[QUIZ];
  await enter(page, QUIZ, boards(QUIZ, at(QUIZ)));
  await tap(page, [def.quiz[0].x[1], def.quiz[0].z]);
  await expect(line(page)).toContainText(def.quiz[0].askKo);
  await tap(page, [25, 18]);
  await expect(answer(page, true)).toBeHidden();
  await expect(act(page, 'leave')).toBeVisible();
  await expect.poll(() => spot(page)).toBe('25,18');
  await settled(page);
  await tap(page, [def.quiz[0].x[1], def.quiz[0].z]);
  await expect(answer(page, false)).toBeVisible();
  await expect(act(page, 'leave')).toBeHidden();
  await page.keyboard.press('x');
  await expect.poll(async () => (await regionOf(page)).activeBattle?.gymPuzzle).toEqual({ stageId: QUIZ, trainerId: def.quiz[0].id });
  expect((await regionOf(page)).activeBattle.special ?? null).toBeNull();
  await winBattle(page);
  await playUntil(page, (s) => !s.activeBattle);
  await expect(canvas(page)).toBeVisible();
  await expect(line(page)).toContainText('이기자 문이 열렸다');
  await settled(page);
  await tap(page, [def.quiz[1].x[1], def.quiz[1].z]); // the way on is open
  await expect(line(page)).toContainText(def.quiz[1].askKo);
  // The picture on the wall of the last room.
  await stand(page, QUIZ, boards(QUIZ, at(QUIZ, { x: 4, z: 6, open: 63 })));
  await tap(page, [def.photo.x, def.photo.z]);
  await expect(line(page)).toContainText('등나무 할아버지');
});

test('무대: 옛 창에서 푼 갈색·노랑은 퍼즐 없이 이어지고, 마을에도 무대에도 옛 창의 단추가 없다', async ({ page }) => {
  await openGame(page);
  const { puzzles } = gameData(`${REGION}_facilities`);
  for (const [id, old] of [[CANS, 'vermilion_trash'], [WARPS, 'saffron_warp']]) {
    await stand(page, id, { kantoPuzzle: { boards: {}, solved: [old], skipped: [] } });
    await expect(canvas(page)).toHaveCount(0);
    await expect(page.locator('.pk-puzzle-open')).toHaveCount(0);
    await expect(page.locator('.pk-controls-slot')).toContainText('트레이너');
    await stand(page, id, { currentFlyId: gameData(`${REGION}_world`).towns.find((t) => t.id === puzzles[old].town).mapId });
    await expect(page.locator('.pk-controls-slot')).not.toContainText('트레이너');
    await expect(page.locator(`[data-pk-facility="${old}"], [data-pk-place="${old}"]`)).toHaveCount(0);
    await expect(page.locator('.game-host')).not.toContainText(puzzles[old].titleKo);
  }
});

test('건너뛰기는 3 P이고, 이긴 체육관은 들어가면 바로 0 P로 퍼즐이 뜨며 저장은 그대로다', async ({ page }) => {
  await enter(page, SPIN);
  await act(page, 'skip').click();
  await page.locator('[data-pk-gym-skip="yes"]').click();
  await expect(canvas(page)).toBeHidden();
  await expect(page.locator('.game-host')).toContainText('497 P');
  const done = await regionOf(page);
  expect([done.gymPuzzle.skipped, done.stageProgress.trainerIdx]).toEqual([[SPIN], 0]);
  await patchState(page, (save, [id, badges]) => {
    const rs = save.regions[save.currentRegion];
    rs.completedStages.push(id);
    rs.stageProgress = { dialogueIdx: 99, trainerIdx: 99, bossDone: true, afterDialogueIdx: 99 };
    rs.badges = badges;
  }, [SPIN, badgesOf]);
  await page.locator('.pk-controls-slot button, .pk-hub-card').filter({ hasText: '체육관' }).first().click();
  await expect(canvas(page)).toBeVisible();
  await expect(act(page, 'skip')).toHaveCount(0);
  const before = JSON.stringify((await regionOf(page)).gymPuzzle);
  const [first] = plan(SPIN);
  await tap(page, first.at);
  await expect.poll(() => spot(page)).toBe(`${first.board.x},${first.board.z}`);
  await act(page, 'leave').click();
  await expect(canvas(page)).toBeHidden();
  expect(JSON.stringify((await regionOf(page)).gymPuzzle)).toBe(before);
  await expect(page.locator('.game-host')).toContainText('497 P');
});

test('화면: 가까이 보기에서도 구석에 선 주인공이 다 보인다', async ({ page }) => {
  await enter(page, WARPS);
  await pinch(page, 12, await pointOf(page, [14, 20]));
  await expect(canvas(page)).toHaveAttribute('data-pk-view', 'near');
  for (const [id, corners] of [[WARPS, [[27, 23], [1, 2], [27, 2]]], [GLASS, [[14, 21], [0, 2]]], [SPIN, [[18, 22], [0, 22]]]]) {
    for (const [x, z] of corners) {
      await stand(page, id, { ...winsOf([...noneLeft(id)]), ...boards(id, at(id, { x, z })) });
      await expect.poll(() => spot(page)).toBe(`${x},${z}`);
      const view = await canvas(page).boundingBox();
      const half = await canvas(page).evaluate((c) => (8 * Number(c.dataset.pkCorner.split(',')[2]) * c.getBoundingClientRect().width) / c.width);
      const [px, py] = await pointOf(page, [x, z]);
      expect([px - half >= view.x - 1, px + half <= view.x + view.width + 1, py - half >= view.y - 1, py + half <= view.y + view.height + 1], `${id} ${x},${z}`).toEqual([true, true, true, true]);
    }
  }
});

test('화면: 네 가지 크기에서 여섯 체육관이 넘치지 않고, 버튼은 한 줄에 40px을 지킨다', async ({ page }) => {
  test.setTimeout(120000);
  await enter(page, CANS);
  const places = Object.keys(gyms).map((id) => [id, newBoard(gyms[id], steady)]);
  for (const [w, h] of [[1280, 800], [1180, 600], [390, 844], [320, 640]]) {
    await page.setViewportSize({ width: w, height: h });
    for (const [id, b] of places) {
      await stand(page, id, boards(id, b));
      await expect(canvas(page)).toHaveAttribute('data-pk-gym-canvas', id);
      if (gyms[id].quiz) { // with the question out and its answers
        await find(page, id, [gyms[id].quiz[0].x[1], gyms[id].quiz[0].z]);
        await expect(answer(page, true)).toBeVisible();
      }
      await expectNoOverflow(page);
      await expect(page.locator('[data-pk-gym-dir], .pk-gym-pad')).toHaveCount(0);
      const bad = await page.evaluate(() => {
        const out = [];
        const all = [...document.querySelectorAll('.pk-gym-row:not([hidden]) button')];
        for (const n of all) {
          const r = n.getBoundingClientRect();
          if (r.width < 40 || r.height < 40) out.push(`${n.textContent} ${r.width}×${r.height}`);
          if (n.scrollWidth > n.clientWidth || n.scrollHeight > n.clientHeight) out.push(`${n.textContent} 글자 넘침`);
          if (r.left < 0 || r.right > innerWidth || r.bottom > innerHeight) out.push(`${n.textContent} 화면 밖`);
        }
        if (new Set(all.map((n) => Math.round(n.getBoundingClientRect().top))).size > 1) out.push('버튼 줄');
        const say = document.querySelector('.pk-dialogue');
        const [text, box] = [say.querySelector('.pk-dialogue-text').getBoundingClientRect(), say.getBoundingClientRect()];
        if (text.top < box.top || text.bottom > box.bottom || text.right > box.right) out.push('대사 넘침');
        return out;
      });
      expect(bad, `${id} ${w}×${h}`).toEqual([]);
      await shot(page, `gym-${id}-${w}x${h}`);
    }
  }
});
