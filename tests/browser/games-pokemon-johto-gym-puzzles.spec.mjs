/** The five Gyms of the second region with machinery on their floors: carts on threads, a floor nobody sees, a waterfall and its wheel, blocks of ice, rafts on lava. */
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { cartAt, isStuck, raftAt, raftWay } from '../../public/v2/games/pokemon/engine/gym_machines.mjs';
import {
  actGym, DIRS, GYM_SKIP_COST, gymBoard, isDeaf, isKnown, landOn, moveGym, newBoard, resetGymBoard, roomOf, thingAt, tileAt,
} from '../../public/v2/games/pokemon/engine/gym_puzzle.mjs';
import { floodGym, pathToTile, reachableTargets, slidesFrom, stepToward } from '../../public/v2/games/pokemon/engine/gym_route.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { expectNoOverflow, gameData, openGame, patchState, playUntil, readState, winBattle } from './games-kit.mjs';

const REGION = 'johto';
const story = gameData(`${REGION}_story`);
const db = { gym_puzzles: gameData(`${REGION}_gym_puzzles`), story, rules: gameData('rules') };
const { gyms, people } = db.gym_puzzles;
const [WEB, DARK, FALL, ICE, LAVA] = Object.keys(gyms);
const stageOf = (id) => story.stages.find((s) => s.id === id);
const folkOf = (id) => { const s = stageOf(id); return [...s.trainers, ...(s.extraTrainers || [])].map((t) => t.id); };
const everybody = (def) => new Set(def.trainers.map((t) => t.id));
const steady = () => 0.5;
const at = (id, over = {}) => {
  const def = gyms[id];
  const b = { ...newBoard(def, steady), ...over };
  if (over.h == null) b.h = landOn(def, b, roomOf(def, b.room), b.x, b.z, 8)?.h ?? 0;
  return b;
};

/* ---------------- the way to the leader ---------------- */

/** One thing a player does: a press of a way, or `*` = what lies before them. */
const doIt = (def, b, how, beaten) => (how === '*' ? actGym(def, b, { beaten }) : moveGym(def, b, how, { beaten, rng: steady }));
const keyOf = (def, { n, folk, lit, dir, ...rest }) => JSON.stringify(rest) + (def.carts || def.winch ? dir : '');
/** The shortest way to the leader, or null. */
function plan(def, from, beaten = everybody(def)) {
  const ways = [...Object.keys(DIRS), ...(def.carts || def.winch ? ['*'] : [])];
  const seen = new Set([keyOf(def, from)]);
  let row = [{ b: from, way: '' }];
  while (row.length) {
    const next = [];
    for (const { b: was, way } of row) {
      for (const how of ways) {
        const b = structuredClone(was);
        const res = doIt(def, b, how, beaten);
        if (res.boss) return way + how;
        const key = keyOf(def, b);
        if (res.leave || seen.has(key)) continue;
        seen.add(key);
        next.push({ b, way: way + how });
      }
    }
    row = next;
  }
  return null;
}
const walk = (def, b, way, beaten = everybody(def)) => [...way].flatMap((how) => doIt(def, b, how, beaten).frames || []);

/** A way as the taps that do the same: `{ at, h, board }`, the board after it. `press` = one careful step. */
function tapsOf(def, from, way) {
  const beaten = everybody(def);
  const b = structuredClone(from);
  const taps = [];
  let walked = null;
  for (const how of way) {
    const was = structuredClone(b);
    const res = doIt(def, b, how, beaten);
    const frames = res.frames || [];
    const step = frames.find((f) => f.type === 'step');
    const [dx, dz] = DIRS[was.dir];
    if (how !== '*' && !res.boss && !step) continue; // only turned to what comes next
    if (!def.falls && step && !res.boss && frames.length === 1 && tileAt(roomOf(def, was.room), step.x, step.z) !== 'i') { walked = structuredClone(b); continue; }
    const icy = step && tileAt(roomOf(def, was.room), step.x, step.z) === 'i';
    if (icy && walked) taps.push({ at: [walked.x, walked.z], h: walked.h, board: walked });
    walked = null;
    if (res.boss) taps.push({ leader: true, at: [def.leader.x, def.leader.z], h: was.h });
    else if (how === '*') taps.push({ at: [was.x + dx, was.z + dz], h: was.h, board: structuredClone(b), kind: frames[0].type });
    else taps.push({ at: [step.x, step.z], h: step.h, board: structuredClone(b), kind: icy ? 'slide' : frames.at(-1).type });
  }
  return taps;
}

/* ---------------- the data ---------------- */

test('자료: 다섯 체육관의 트레이너·관장이 이야기와 같고 모두 바닥 위에 서 있으며, 나머지 셋은 원작처럼 퍼즐이 없다', () => {
  expect(Object.values(gyms).map((g) => g.kind)).toEqual(['web_carts', 'invisible_floor', 'waterfall_winch', 'ice_blocks', 'lava_platforms']);
  expect(story.stages.filter((s) => s.type === 'gym' && !gyms[s.id]).length).toBe(3);
  const region = gameData('regions').find((r) => r.id === REGION);
  expect([region.features.includes('gymPuzzle'), region.files.includes('gym_puzzles')]).toEqual([true, true]);
  for (const [id, def] of Object.entries(gyms)) {
    expect([...everybody(def)].sort(), id).toEqual(folkOf(id).sort());
    const b = newBoard(def, steady);
    expect(roomOf(def, b.room).tiles[b.z][b.x], `${id} 문`).not.toBe('#');
    for (const p of [...def.trainers, ...(def.guide ? [def.guide] : [])]) expect(landOn(def, b, roomOf(def, p.room), p.x, p.z, 10), `${id} ${p.id} ${p.x},${p.z}`).not.toBeNull();
    for (const room of def.rooms) for (const rows of [room.tiles, room.art, room.h, room.h2, room.up, room.look].filter(Boolean)) {
      expect([rows.length, new Set(rows.map((r) => r.length)).size, rows[0].length], `${id} ${room.id}`).toEqual([room.tiles.length, 1, room.tiles[0].length]);
    }
  }
  expect([gyms[DARK].falls.length, gyms[LAVA].rafts.length, gyms[LAVA].pads.length, gyms[ICE].rooms.map((r) => r.blocks.length)]).toEqual([15, 3, 3, [2, 2, 3]]);
});

test('자료: 사람과 얼음 블록은 원작 그림이고, 코드로 그린 것이 없다', () => {
  const file = (name) => readFileSync(new URL(`../../public/v2/games/pokemon/assets/${name}`, import.meta.url));
  const png = file(people.sheet);
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([12 * 32, Object.keys(people.rows).length * 32]);
  const used = new Set([...Object.values(people.players), ...Object.values(gyms).flatMap((def) => [...def.trainers, def.leader, ...(def.guide ? [def.guide] : [])].flatMap((p) => [p.art, p.won].filter(Boolean)))]);
  expect([...used].sort()).toEqual(Object.keys(people.rows).sort());
  expect(used.size).toBe(17);
  const block = file(people.things.ice_block);
  expect([block.readUInt32BE(16), block.readUInt32BE(20)]).toEqual([32, 512]);
});

for (const [id, def] of Object.entries(gyms)) {
  test(`탐색: ${stageOf(id).locationKo} 체육관은 트레이너를 만나 가며 문에서 관장까지 갈 수 있다`, () => {
    const b = newBoard(def, steady);
    const won = new Set();
    let boss = false;
    for (let round = 0; round < 12 && !boss; round += 1) {
      const way = plan(def, structuredClone(b));
      expect(way, `${id} ${JSON.stringify(b)}`).not.toBeNull();
      for (const how of way) {
        const res = doIt(def, b, how, won);
        boss = Boolean(res.boss);
        if (res.meet) { won.add(res.meet.id); break; }
        const last = res.frames?.at(-1);
        if (last?.type === 'bump' && last.id && !won.has(last.id)) { won.add(last.id); break; } // spoken to and beaten
      }
    }
    expect(boss, id).toBe(true);
  });
}

/* ---------------- the machinery ---------------- */

test('거미 카트: 줄을 따라 건너편 정거장에 서고, 레버 두 개가 네 가지 길을 만든다. 끊어진 줄로는 가지 않는다', () => {
  const def = gyms[WEB];
  const { stops, routes, levers } = def.carts;
  expect([stops.length, def.carts.start.length, new Set(levers.map((l) => l[2])).size]).toEqual([12, 4, 2]);
  let rides = 0;
  for (const flip of [0, 1, 2, 3]) {
    const floor = roomOf(def, 'main').tiles.flatMap((row, pz) => [...row].flatMap((c, px) => (c === '.' ? [[px, pz]] : [])));
    for (const [px, pz] of floor) for (const dir of 'udlr') {
      const [x, z] = [px + DIRS[dir][0], pz + DIRS[dir][1]];
      const b = at(WEB, { flip, x: px, z: pz });
      if (thingAt(def, b, px, pz)) continue;
      const cart = cartAt(def, b, x, z);
      const [ride] = walk(def, b, dir).filter((f) => f.type === 'ride');
      expect(Boolean(ride), `${flip} ${x},${z}`).toBe(Boolean(cart?.route));
      if (!ride) continue;
      rides += 1;
      expect(b.carts[ride.cart]).toBe(ride.to);
      expect(ride.path[0]).toEqual(stops[ride.from].slice(0, 2));
      expect(ride.path.at(-1)).toEqual(stops[ride.to].slice(0, 2));
      expect(tileAt(roomOf(def, 'main'), b.x, b.z)).toBe('.');
      expect(routes.some(([p, q]) => (p === ride.from && q === ride.to) || (q === ride.from && p === ride.to))).toBe(true);
    }
  }
  expect(rides).toBeGreaterThan(12);
  // The way to the leader needs both levers.
  const way = plan(def, newBoard(def, steady));
  expect([...way].filter((c) => c === '*').length).toBe(2);
  // Each lever is thrown and thrown back.
  const [lx, lz, i] = levers[0];
  const dir = 'udlr'.split('').find((d) => tileAt(roomOf(def, 'main'), lx - DIRS[d][0], lz - DIRS[d][1]) === '.');
  const b = at(WEB, { x: lx - DIRS[dir][0], z: lz - DIRS[dir][1], dir });
  expect(actGym(def, b).frames).toEqual([{ type: 'lever', i, to: 1 << i }]);
  actGym(def, b);
  expect(b.flip).toBe(0);
});

test('쌍둥이: 두 사람이 한 이름으로 서 있고, 어느 쪽에게 걸려도 같은 승부이며, 이기면 둘 다 이긴 것이다', () => {
  const def = gyms[WEB];
  const twins = def.trainers.filter((t) => def.trainers.filter((o) => o.id === t.id).length > 1);
  expect(twins.map((t) => [t.x, t.z]).sort()).toEqual([[2, 7], [3, 7]]);
  for (const t of twins) {
    const b = at(WEB, { x: t.x, z: 8, dir: 'u' });
    expect(actGym(def, b, { beaten: new Set() }).meet).toMatchObject({ id: twins[0].id, x: t.x, z: t.z });
    expect(actGym(def, b, { beaten: new Set([t.id]) }).meet ?? null).toBeNull();
  }
  const beaten = new Set([twins[0].id]);
  expect(reachableTargets(def, at(WEB, { x: 4, z: 8 }), { beaten }).filter((t) => t.id === twins[0].id)).toEqual([]);
  expect(reachableTargets(def, at(WEB, { x: 4, z: 8 })).filter((t) => t.id === twins[0].id).map((t) => t.x).sort()).toEqual([2, 3]);
});

test('보이지 않는 바닥: 열다섯 구역은 모두 입구로 떨어지고, 밟아 본 칸만 길로 치며, 멀리 가는 길은 알려 주지 않는다', () => {
  const def = gyms[DARK];
  const [fx, fz, fdir] = def.fallTo;
  expect([fx, fz, fdir]).toEqual([16, 49, 'u']);
  const hit = new Set();
  def.falls.forEach(([x0, z0, w, d], i) => {
    for (let x = x0; x < x0 + w; x += 1) for (let z = z0; z < z0 + d; z += 1) for (const dir of 'udlr') {
      const [px, pz] = [x - DIRS[dir][0], z - DIRS[dir][1]];
      const b = at(DARK, { x: px, z: pz });
      if (tileAt(roomOf(def, 'main'), px, pz) !== '.' || thingAt(def, b, px, pz)) continue;
      const last = walk(def, b, dir).at(-1);
      if (last.type !== 'fall') continue;
      hit.add(i);
      expect([last.why, b.x, b.z, b.dir]).toEqual(['fall', fx, fz, fdir]);
    }
  });
  // One hole of a single tile lies behind a medium, who never leaves her place.
  const rest = [...def.falls.keys()].filter((i) => !hit.has(i)).map((i) => def.falls[i]);
  expect(rest.length).toBe(1);
  expect(def.trainers.some((t) => t.x === rest[0][0] + 1 && t.z === rest[0][1])).toBe(true);
  // Only what was trodden is known, and stays so after a fall and in the save.
  const b = newBoard(def, steady);
  const way = plan(def, structuredClone(b));
  walk(def, b, way.slice(0, 16));
  expect(b.lit.length).toBeGreaterThan(3);
  const seen = [...floodGym(def, b, { beaten: everybody(def) }).rest.values()];
  expect(seen.every((s) => isKnown(def, b, s.x, s.z))).toBe(true);
  expect(pathToTile(def, b, def.leader.x, def.leader.z + 1, { beaten: everybody(def) })).toBeNull();
  expect(reachableTargets(def, b).some((t) => t.kind === 'leader')).toBe(false);
  expect([stepToward(b, b.x + 5, b.z + 1), stepToward(b, b.x - 1, b.z - 4), stepToward(b, b.x, b.z)]).toEqual(['r', 'u', '']);
});

test('폭포 손잡이: 돌리기 전에는 관장이 듣지 못하고, 아래에서 위를 보고 돌리면 폭포가 멈춰 도전할 수 있다', () => {
  const def = gyms[FALL];
  const { leader, winch } = def;
  const b = at(FALL, { x: leader.x, z: leader.z + 1, dir: 'u', h: 2 });
  expect(isDeaf(def, b)).toBe(true);
  expect(moveGym(def, structuredClone(b), 'u', { beaten: everybody(def) })).toMatchObject({ frames: [{ type: 'bump', on: 'deaf' }] });
  expect(actGym(def, b, { beaten: everybody(def) })).toMatchObject({ look: 'deaf' });
  const up = { ...b, x: winch.x, z: winch.z + 1, h: 10 };
  expect(actGym(def, up).frames).toEqual([{ type: 'winch' }]);
  expect([up.winch, isDeaf(def, up)]).toEqual([1, false]);
  expect(actGym(def, up)).toMatchObject({ look: 'winch' });
  expect(moveGym(def, { ...b, winch: 1 }, 'u', { beaten: everybody(def) }).boss).toBe(true);
  // Nobody walks through the water that falls.
  expect(floodGym(def, newBoard(def, steady), { beaten: everybody(def) }).rest.has(`${leader.x},${leader.z - 1}`)).toBe(false);
});

test('얼음 블록: 미끄러져 부딪히면 밀려나 막힐 때까지 가고, 둘이 맞닿으면 굳는다. 처음부터는 그 방만 되돌린다', () => {
  const def = gyms[ICE];
  // Every slide of a wide search: what a push may do.
  const beaten = everybody(def);
  const kinds = { moved: 0, stayed: 0, locked: 0 };
  for (const room of def.rooms) {
    const from = def.rooms.find((r) => r.exit?.room === room.id)?.exit.to;
    const start = { ...at(ICE, from ? { room: room.id, x: from[0], z: from[1], h: 0 } : {}), blocks: room.blocks.map((p) => [...p]), stuck: 0 };
    const seen = new Set();
    const row = [start];
    for (const b of row) {
      if (seen.size > 2500) break;
      for (const dir of 'udlr') {
        const c = structuredClone(b);
        const { frames, leave } = moveGym(def, c, dir, { beaten });
        const push = frames.find((f) => f.type === 'push');
        if (push) {
          const [i, [dx, dz]] = [push.i, push.dir];
          expect([dx, dz]).toEqual(DIRS[dir]);
          expect(isStuck(b, i)).toBe(false); // ice that has set is never moved
          expect(c.blocks[i]).toEqual(push.to);
          kinds[`${push.from}` === `${push.to}` ? 'stayed' : 'moved'] += 1;
          const next = c.blocks.findIndex(([x, z], j) => j !== i && x === push.to[0] + dx && z === push.to[1] + dz);
          // Against another block both set; against somebody who stands there only this one; against a wall none.
          expect([push.lock, push.mate ?? -1]).toEqual([Boolean(thingAt(def, c, push.to[0] + dx, push.to[1] + dz)), next]);
          expect(isStuck(c, i)).toBe(push.lock);
          if (next >= 0) { kinds.locked += 1; expect(isStuck(c, next)).toBe(true); }
        }
        const key = keyOf(def, c);
        if (leave || c.room !== room.id || seen.has(key)) continue;
        seen.add(key);
        row.push(c);
      }
    }
  }
  expect(kinds.moved).toBeGreaterThan(10);
  expect(kinds.locked).toBeGreaterThan(3);
  // Standing beside one and leaning on it does nothing.
  const [bx, bz] = def.rooms[0].blocks[0];
  const near = at(ICE, { x: bx, z: bz + 1, h: 0, dir: 'u' });
  expect(actGym(def, near)).toMatchObject({ look: 'block' });
  // The second room begins again, the player stays in it.
  const rs = createEmptyRegionState(REGION);
  const b = gymBoard(db, rs, ICE, steady);
  Object.assign(b, { room: 'r2', x: 5, z: 11, blocks: [[5, 6], [8, 6]], stuck: 3 });
  const again = resetGymBoard(db, rs, ICE, steady);
  const { back } = roomOf(def, 'r2');
  expect(again).toMatchObject({ room: 'r2', x: back.x, z: back.z, blocks: roomOf(def, 'r2').blocks, stuck: 0 });
});

test('용암 발판: 화살표는 그쪽으로 멀리, 단추는 반의반 바퀴. 부딪히면 제자리로 돌아오고, 워프 패드는 입구로 보낸다', () => {
  const def = gyms[LAVA];
  const beaten = everybody(def);
  const seen = new Set();
  const row = [newBoard(def, steady)];
  const kinds = { drive: 0, turn: 0, bonk: 0, pad: 0 };
  for (const b of row) {
    for (const dir of 'udlr') {
      const c = structuredClone(b);
      const res = moveGym(def, c, dir, { beaten });
      const raft = res.frames.find((f) => f.type === 'raft');
      const fall = res.frames.find((f) => f.type === 'fall');
      if (fall) { kinds.pad += 1; expect([fall.why, c.x, c.z, c.dir]).toEqual(['pad', ...def.padTo]); }
      if (raft) {
        kinds[raft.bonk ? 'bonk' : raft.act] += 1;
        const { from, to } = raft;
        if (raft.bonk) expect(to).toEqual(from);
        else if (raft.act === 'turn') expect(to).toEqual([from[0], from[1], (from[2] + 1) % 4]);
        else expect(to).toEqual([from[0] + DIRS[raft.dir][0] * raft.far, from[1] + DIRS[raft.dir][1] * raft.far, from[2]]);
        expect(raftAt(c, c.x, c.z), JSON.stringify(raft)).toBeTruthy(); // whoever rides stays on it
        if (raft.act === 'drive' && !raft.bonk) expect(raftWay(c, raft.i, raftAt(c, c.x, c.z).part)).toBe(raft.dir);
      }
      const key = keyOf(def, c);
      if (res.boss || res.leave || seen.has(key)) continue;
      seen.add(key);
      row.push(c);
    }
  }
  for (const [kind, n] of Object.entries(kinds)) expect(n, kind).toBeGreaterThan(0);
});

test('저장: 다섯 체육관의 카트·레버·발판·블록·밟은 칸이 다시 읽어도 같고, 망가진 판은 새로 만든다', () => {
  for (const [id, def] of Object.entries(gyms)) {
    const rs = Object.assign(createEmptyRegionState(REGION), { stageId: id });
    const b = gymBoard(db, rs, id, steady);
    const way = plan(def, structuredClone(b));
    walk(def, b, way.slice(0, -4));
    const again = normalizeRegionState(JSON.parse(JSON.stringify(rs)), REGION);
    expect(gymBoard(db, again, id), id).toEqual(b);
    expect(plan(def, structuredClone(gymBoard(db, again, id))), id).toHaveLength(4);
    for (const broken of [{ carts: [99] }, { rafts: 'x' }, { blocks: [[1]] }, { x: 0, z: roomOf(def, b.room).tiles.length - 1 }]) {
      const [key] = Object.keys(broken);
      if (!(key in b)) continue;
      again.gymPuzzle.boards[id] = { ...structuredClone(b), ...broken };
      const read = gymBoard(db, normalizeRegionState(JSON.parse(JSON.stringify(again)), REGION), id, steady);
      expect(read, `${id} ${key}`).toEqual(newBoard(def, steady));
    }
  }
});

/* ---------------- on the stage ---------------- */

const canvas = (page) => page.locator('.pk-gym-canvas');
const act = (page, name) => page.locator(`[data-pk-gym-act="${name}"]`);
const line = (page) => page.locator('.pk-dialogue');
const goal = (page, text) => page.locator('[data-pk-gym-goal]').filter({ hasText: text });
const spot = (page) => canvas(page).evaluate((c) => [c.dataset.pkRoom, c.dataset.pkAt, c.dataset.pkDir].join(' '));
const settled = async (page) => {
  await expect(canvas(page)).toHaveAttribute('data-pk-walk', '');
  await expect(canvas(page)).toHaveAttribute('data-pk-pan', '');
};
const regionOf = async (page) => { const save = await readState(page); return save.regions[save.currentRegion]; };
const boardOf = async (page, id) => (await regionOf(page)).gymPuzzle.boards[id];
const shot = async (page, name) => { if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/${name}.png` }); };
const inside = (stage) => ({ dialogueIdx: stage.dialogues.length, enteredAt: stage.visits.find((v) => v.gym)?.at ?? stage.dialogues.length });
const boards = (id, over) => ({ gymPuzzle: { boards: { [id]: over }, solved: [], skipped: [] } });
const alone = (id) => ({ trainerWins: Object.fromEntries(folkOf(id).map((t) => [t, 0])) });

const stand = (page, id, over = {}) => patchState(page, async (save, [region, stageId, more, prog]) => {
  const game = window.__pkDebug.getDb();
  const { createEmptyRegionState: empty, normalizeRegionState: read } = await import('/v2/games/pokemon/engine/state.mjs');
  const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
  const { stages } = await (await fetch(`/v2/games/pokemon/data/${region}_story.json`)).json();
  save.currentRegion = region;
  save.regions[region] = read({
    ...empty(region), started: true, playerName: '금선', playerGender: 'female', starterKey: '152', starterSlug: 'chikorita', money: 5000, stageId,
    completedStages: stages.slice(0, stages.findIndex((s) => s.id === stageId)).map((s) => s.id), stageProgress: { ...prog, trainerIdx: 0, bossDone: false },
    party: [createMon(game, '149', 90, { shiny: false })], ...more,
  }, region);
}, [REGION, id, over, inside(stageOf(id))]);
async function enter(page, id, over = {}, opts = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openGame(page, opts);
  await stand(page, id, over);
  await expect(canvas(page)).toHaveAttribute('data-pk-gym-canvas', id);
  return errors;
}
const pointOf = (page, [x, z], h = 0) => canvas(page).evaluate((c, [tx, tz, up]) => {
  const [ox, oy, k] = c.dataset.pkCorner.split(',').map(Number);
  const box = c.getBoundingClientRect();
  return [box.x + ((ox + (tx * 16 + 8) * k) * box.width) / c.width, box.y + ((oy + (tz * 16 + 8 - up * 5) * k) * box.height) / c.height];
}, [x, z, h]);
const tap = async (page, spotAt, h = 0) => page.mouse.click(...await pointOf(page, spotAt, h));
/** Taps nearer floor until `at` is on the picture: a long floor is shown part by part. */
async function comeNear(page, id, from, to) {
  const def = gyms[id];
  const shown = async ([x, z], h) => { const [a, b] = [await pointOf(page, [x, z], h), await canvas(page).boundingBox()]; return a[1] > b.y + 4 && a[1] < b.y + b.height - 4; };
  while (!(await shown(to.at, to.h))) {
    const b = await boardOf(page, id) || from;
    const { way } = reachableTargets(def, b, { beaten: everybody(def) }).find((t) => t.x === to.at[0] && t.z === to.at[1]) || { way: pathToTile(def, b, ...to.at, { beaten: everybody(def) }) };
    let [x, z] = [b.x, b.z];
    let best = null;
    for (const dir of way.slice(0, -1)) { x += DIRS[dir][0]; z += DIRS[dir][1]; if (await shown([x, z])) best = [x, z]; }
    await tap(page, best);
    await expect.poll(() => spot(page)).toMatch(new RegExp(` ${best} `));
    await settled(page);
  }
}
const reached = async (page, id) => {
  await expect(canvas(page)).toBeHidden();
  const rs = await regionOf(page);
  expect([rs.gymPuzzle.solved, rs.stageProgress.puzzleReachedBoss]).toEqual([[id], true]);
};
const LASTING = ['carts', 'flip', 'winch', 'rafts', 'blocks', 'stuck'];

for (const [id, def] of Object.entries(gyms)) {
  test(`눌러서 풀기: ${stageOf(id).locationKo}, 처음에는 맵만, 다음에는 버튼이 있으면 버튼으로`, async ({ page }) => {
    test.setTimeout(120000);
    const start = newBoard(def, steady);
    const errors = await enter(page, id, { ...alone(id), ...boards(id, start) });
    await expect(page.locator('[data-pk-gym-dir], .pk-gym-pad')).toHaveCount(0);
    await expect(page.locator('.pk-gym-tools button')).toHaveText(['처음부터', `건너뛰기 · ${GYM_SKIP_COST} P`, '나가기']);
    const taps = tapsOf(def, start, plan(def, structuredClone(start)));
    const kinds = new Set(taps.map((t) => t.kind).filter(Boolean));
    let pressed = 0;
    for (const buttons of [false, true]) {
      if (buttons) await stand(page, id, { ...alone(id), ...boards(id, start) });
      for (const [i, t] of taps.entries()) {
        const key = t.leader ? 'leader' : t.kind === 'lever' ? `lever:${t.at}` : t.kind === 'winch' ? 'winch' : `spot:${t.at}`;
        const button = page.locator(`[data-pk-gym-goal="${key}"]`);
        if (buttons && await button.count()) { await button.click(); pressed += 1; } else { await comeNear(page, id, start, t); await tap(page, t.at, t.h); }
        if (t.leader) break;
        const { room, x, z } = t.board;
        await expect.poll(() => spot(page), `${i}: ${JSON.stringify(t)}`).toMatch(new RegExp(`^${room} ${x},${z} `));
        await settled(page);
        if (t.kind === 'lever') await expect(line(page)).toContainText(/(파란|빨간) 레버를 당겼다! (파란|주황) 줄이 (풀렸다|이어졌다)/);
        const now = await boardOf(page, id);
        for (const part of LASTING) if (t.board[part] != null) expect(now[part], `${i} ${part}`).toEqual(t.board[part]);
      }
      await reached(page, id);
    }
    expect([...kinds].sort()).toEqual({ [WEB]: ['lever', 'ride'], [DARK]: ['step'], [FALL]: ['winch'], [ICE]: ['door', 'slide'], [LAVA]: ['raft'] }[id]);
    expect(pressed).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });
}

test('무대: 쌍둥이 한쪽을 누르면 한 번 싸우고, 이기면 둘 다 인사만 한다', async ({ page }) => {
  test.setTimeout(90000);
  const [one, two] = gyms[WEB].trainers.filter((t) => t.z === 7 && t.x < 4);
  await enter(page, WEB, boards(WEB, at(WEB, { x: 4, z: 8, dir: 'l' })));
  await expect(page.locator('[data-pk-gym-kind="trainer"]').filter({ hasText: '말 걸기' })).toHaveCount(new Set(reachableTargets(gyms[WEB], at(WEB, { x: 4, z: 8 })).filter((t) => t.kind === 'trainer').map((t) => t.id)).size);
  await tap(page, [two.x, two.z]);
  await expect.poll(async () => (await regionOf(page)).activeBattle?.gymPuzzle).toEqual({ stageId: WEB, trainerId: one.id });
  await winBattle(page);
  await playUntil(page, (s) => !s.activeBattle);
  await expect(canvas(page)).toBeVisible();
  await expect(page.locator(`[data-pk-gym-goal^="trainer:${one.id}"]`)).toHaveCount(0);
  for (const t of [one, two]) {
    await tap(page, [t.x, t.z]);
    await expect(line(page)).toContainText(stageOf(WEB).trainers.find((p) => p.id === t.id).talkKo);
    await settled(page);
  }
  expect((await regionOf(page)).activeBattle).toBeNull();
});

test('무대: 어두운 바닥은 어디를 눌러도 한 걸음이고, 떨어지면 입구 앞이며 이긴 사람은 그대로다. 이기면 촛불이 꺼진다', async ({ page }) => {
  test.setTimeout(90000);
  const def = gyms[DARK];
  const start = newBoard(def, steady);
  const way = plan(def, structuredClone(start));
  // The first step that would lead into nothing.
  const b = structuredClone(start);
  let fall = null;
  for (const how of way) {
    walk(def, b, how);
    const dir = 'lrud'.split('').find((d) => walk(def, structuredClone(b), d).at(-1)?.type === 'fall');
    if (dir) { fall = dir; break; }
  }
  await enter(page, DARK, { ...alone(DARK), ...boards(DARK, b) });
  await expect(page.locator('.pk-gym-goals')).toContainText('한 걸음');
  // The leader far off: one step, and no way is told.
  const near = structuredClone(b);
  const dir = stepToward(b, def.leader.x, def.leader.z);
  walk(def, near, dir);
  await tap(page, [b.x, b.z - 6]);
  await expect.poll(() => spot(page)).toBe(`main ${near.x},${near.z} ${near.dir}`);
  await stand(page, DARK, { ...alone(DARK), ...boards(DARK, b) });
  await tap(page, [b.x + DIRS[fall][0] * 3, b.z + DIRS[fall][1] * 3]);
  await expect.poll(() => spot(page)).toBe(`main ${def.fallTo[0]},${def.fallTo[1]} u`);
  await expect(line(page)).toContainText('발밑이 푹 꺼졌다');
  expect(Object.keys((await regionOf(page)).trainerWins).length).toBe(folkOf(DARK).length);
  await expect(page.locator('.game-host')).toContainText('500 P');
  // A medium is beaten: the flame goes out, and the picture is the one without it.
  const t = def.trainers.find((o) => o.won);
  const [d] = Object.entries(DIRS).find(([, [dx, dz]]) => { const c = at(DARK, { x: t.x - dx, z: t.z - dz }); return tileAt(roomOf(def, 'main'), c.x, c.z) === '.' && !def.falls.some(([x, z, w, h]) => c.x >= x && c.x < x + w && c.z >= z && c.z < z + h); });
  const from = at(DARK, { x: t.x - DIRS[d][0], z: t.z - DIRS[d][1], dir: d });
  await stand(page, DARK, boards(DARK, from));
  await tap(page, [t.x, t.z]);
  await expect.poll(async () => (await regionOf(page)).activeBattle?.gymPuzzle?.trainerId).toBe(t.id);
  await winBattle(page);
  await playUntil(page, (s) => !s.activeBattle);
  await expect(line(page)).toContainText('촛불이 꺼졌다');
  await settled(page);
  expect((await boardOf(page, DARK)).x).toBe(from.x);
  await shot(page, 'gym-candle-out');
});

test('무대: 폭포가 흐르면 관장에게 말이 닿지 않고, 손잡이를 돌리면 도전 버튼이 나온다', async ({ page }) => {
  const def = gyms[FALL];
  await enter(page, FALL, alone(FALL));
  await goal(page, '에게 말 걸기').click();
  await expect(line(page)).toContainText('폭포 소리');
  expect((await regionOf(page)).gymPuzzle.solved).toEqual([]);
  await expect(goal(page, '도전')).toHaveCount(0);
  await goal(page, '손잡이 돌리기').click();
  await expect(line(page)).toContainText('폭포가 멈췄다');
  expect((await boardOf(page, FALL)).winch).toBe(1);
  await shot(page, 'gym-winch-done');
  await page.evaluate(() => window.__pkDebug.saveNow());
  await openGame(page);
  await expect(goal(page, '도전')).toHaveText(`관장 ${stageOf(FALL).boss.nameKo}에게 도전`);
  await tap(page, [def.leader.x, def.leader.z], 2);
  await reached(page, FALL);
});

test('무대: 얼음길 끝에 밀릴 얼음이 있으면 알 수 있고, 처음부터를 누르면 그 방 입구에서 얼음만 되돌아온다', async ({ page }) => {
  const def = gyms[ICE];
  const start = newBoard(def, steady);
  const taps = tapsOf(def, start, plan(def, structuredClone(start)));
  const i = taps.findIndex((t, n) => n && `${t.board?.blocks}` !== `${taps[n - 1].board.blocks}`);
  const before = taps[i - 1].board;
  const lane = slidesFrom(def, before).find((l) => l.push);
  expect(before.blocks).toContainEqual(lane.push);
  await enter(page, ICE, { ...alone(ICE), ...boards(ICE, before) });
  await tap(page, lane.tiles[0]);
  await expect(line(page)).toContainText('얼음덩이');
  expect((await boardOf(page, ICE)).blocks).not.toEqual(before.blocks);
  const other = at(ICE, { room: 'r2', x: 2, z: 13, h: 0, blocks: [[5, 6], [8, 6]] });
  await stand(page, ICE, { ...alone(ICE), ...boards(ICE, other) });
  await act(page, 'reset').click();
  const { back, blocks } = roomOf(def, 'r2');
  await expect.poll(() => spot(page)).toBe(`r2 ${back.x},${back.z} u`);
  await expect(line(page)).toContainText('얼음덩이도 처음 자리');
  expect((await boardOf(page, ICE)).blocks).toEqual(blocks);
  expect(Object.keys((await regionOf(page)).trainerWins).length).toBe(folkOf(ICE).length);
});

test('무대: 넓은 두 체육관은 구역마다 화면이 따라가고, 그 안의 사람은 다 보인다', async ({ page }) => {
  for (const id of [DARK, LAVA]) {
    const def = gyms[id];
    const start = newBoard(def, steady);
    await enter(page, id, { ...alone(id), ...boards(id, start) });
    const seen = new Set();
    const { sections } = def.rooms[0];
    const stops = tapsOf(def, start, plan(def, structuredClone(start))).filter((t) => t.board).map((t) => t.board);
    for (const b of stops.filter((_, i) => i % 4 === 0 || i === stops.length - 1)) {
      await stand(page, id, { ...alone(id), ...boards(id, b) });
      const no = Number(await canvas(page).getAttribute('data-pk-band'));
      seen.add(no);
      expect(b.z >= sections[no][0] && b.z <= sections[no][1], `${id} ${b.z}`).toBe(true);
      const view = await canvas(page).boundingBox();
      await expect.poll(async () => { const [x, y] = await pointOf(page, [b.x, b.z]); return x > view.x && x < view.x + view.width && y > view.y && y < view.y + view.height; }).toBe(true);
    }
    expect(seen.size, id).toBeGreaterThanOrEqual(sections.length - 1);
  }
});

test('화면: 네 가지 크기에서 다섯 체육관이 넘치지 않고, 버튼은 두 줄에 40px을 지킨다', async ({ page }) => {
  test.setTimeout(120000);
  await enter(page, WEB);
  const places = Object.entries(gyms).flatMap(([id, def]) => def.rooms.map((room) => {
    const from = def.rooms.find((r) => r.exit?.room === room.id)?.exit.to;
    return [id, room.id, from ? { ...at(id, { room: room.id, x: from[0], z: from[1], h: 0 }), blocks: room.blocks } : newBoard(def, steady)];
  }));
  for (const [w, h] of [[1280, 800], [1180, 600], [390, 844], [320, 640]]) {
    await page.setViewportSize({ width: w, height: h });
    for (const [id, room, b] of places) {
      await stand(page, id, boards(id, b));
      await expect(canvas(page)).toHaveAttribute('data-pk-gym-canvas', id);
      expect(await spot(page)).toContain(`${room} `);
      await expectNoOverflow(page);
      const bad = await page.evaluate(() => {
        const out = [];
        const all = [...document.querySelectorAll('.pk-gym-ctrl button')];
        for (const n of all) {
          const r = n.getBoundingClientRect();
          if (r.width < 40 || r.height < 40) out.push(`${n.textContent} ${r.width}×${r.height}`);
          if (n.scrollWidth > n.clientWidth || n.scrollHeight > n.clientHeight) out.push(`${n.textContent} 글자 넘침`);
          if (r.left < 0 || r.right > innerWidth || r.bottom > innerHeight) out.push(`${n.textContent} 화면 밖`);
        }
        if (new Set(all.map((n) => Math.round(n.getBoundingClientRect().top))).size > 2) out.push('버튼 줄');
        const say = document.querySelector('.pk-dialogue');
        const [text, box] = [say.querySelector('.pk-dialogue-text').getBoundingClientRect(), say.getBoundingClientRect()];
        if (text.top < box.top || text.bottom > box.bottom || text.right > box.right) out.push('대사 넘침');
        return out;
      });
      expect(bad, `${id} ${room} ${w}×${h}`).toEqual([]);
      await shot(page, `gym-${id}-${room}-${w}x${h}`);
    }
  }
});
