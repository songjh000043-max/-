/**
 * The contracts new regions are built on, for every region with a story: the hooks a region brings (engine/region_contract.mjs), `features` and `config`
 * of its data, the handlers of new Gym kinds (engine/gym_registry.mjs) and the season (engine/clock.mjs). Engine and data only, no page.
 */
import { test, expect } from '@playwright/test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { getSeason, hourNow, SEASON_KO, SEASONS, seasonKo, setClockHour, setSeason } from '../../public/v2/games/pokemon/engine/clock.mjs';
import { collectTrainerFinds, countFinds, inReach, lookAround, pickUpPassed } from '../../public/v2/games/pokemon/engine/finds.mjs';
import { fitsFloor, isFloorKind, newFloor } from '../../public/v2/games/pokemon/engine/gym_floors.mjs';
import { actGym, freshBoard, gymBoard, leaveGymBoard, moveGym, newBoard, normalizeGymPuzzle, thingAt } from '../../public/v2/games/pokemon/engine/gym_puzzle.mjs';
import { GYM_METHODS, gymKindOf, registeredGymKinds, registerGymKind, unregisterGymKind } from '../../public/v2/games/pokemon/engine/gym_registry.mjs';
import { besideTile, floodGym, reachableTargets, slidesFrom } from '../../public/v2/games/pokemon/engine/gym_route.mjs';
import { FIRST, migrationOf } from '../../public/v2/games/pokemon/engine/migrate.mjs';
import * as R from '../../public/v2/games/pokemon/engine/region.mjs';
import {
  defineRegion, HERO_KINDS, hookErrors, HOOKS, PASSIVE_FEATURES, PLANNED_HOOKS, REQUIRED_CONFIG, validateRegionContract,
} from '../../public/v2/games/pokemon/engine/region_contract.mjs';
import { createEmptyRegionState, normalizeRegionState, normalizeSave } from '../../public/v2/games/pokemon/engine/state.mjs';
import { getStageGates } from '../../public/v2/games/pokemon/engine/story.mjs';
import { createGymPainter } from '../../public/v2/games/pokemon/ui/gym_paint.mjs';
import { flatMoves, flatStands, hallOf } from '../../public/v2/games/pokemon/ui/gym_paint_flat.mjs';
import { gameData, readRegions, startedRegions } from './games-kit.mjs';

const GAME = new URL('../../public/v2/games/pokemon/', import.meta.url);
const regions = readRegions();
R.registerRegions(regions);
const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items', 'rules', 'regions'].map((name) => [name, gameData(name)]));
const DBS = Object.fromEntries(startedRegions().map((id) => {
  const region = regions.find((r) => r.id === id);
  return [id, {
    ...shared, region, story: gameData(`${id}_story`), world: gameData(`${id}_world`), rules: { ...shared.rules, ...gameData(`${id}_rules`) },
    ...Object.fromEntries((region.files || []).map((kind) => [kind, gameData(`${id}_${kind}`)])),
  }];
}));
const each = Object.entries(DBS);

/** The code of the game, without its comments: `[path, text]`. */
const bare = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[\s;{}(,])\/\/.*$/gm, '$1');
const CODE = ['main.mjs', ...['engine', 'ui'].flatMap((dir) => readdirSync(new URL(`${dir}/`, GAME)).map((f) => `${dir}/${f}`))]
  .map((path) => [path, bare(readFileSync(new URL(path, GAME), 'utf8'))]);
const codeOf = (path) => CODE.find(([p]) => p === path)[1];
/** The names of `FEATURES`. main.mjs is a page's module, so they are read off its text. */
const FEATURES = [...(codeOf('main.mjs').match(/const FEATURES = \[([\s\S]*?)\n\];/)?.[1] || '').matchAll(/\['(\w+)', create\w+\]/g)].map(([, name]) => name);

test.afterEach(() => {
  setSeason(null);
  setClockHour(null);
  R.useRegion(null);
});

/* ------------------------------------------------------------------ regions */

test('지방 계약: 이야기가 있는 모든 지방이 훅·기능·설정·주인공 그림을 다 갖췄다', () => {
  expect(each.length).toBeGreaterThan(0);
  for (const [id, db] of each) {
    const errors = validateRegionContract({
      meta: db.region, db, own: R.ownOf(db), activeFeatures: FEATURES, hasAsset: (path) => existsSync(new URL(`assets/${path}`, GAME)),
      sharedArt: id === FIRST.region.id ? R.PLAYER_ART : {}, // another region that leaves one out would show the first one's hero
    });
    expect(errors, id).toEqual([]);
  }
});

test('훅: 지방 파일은 모두 defineRegion을 거치고, 코드가 부르는 훅과 표가 정확히 같다', () => {
  const files = CODE.filter(([path]) => /^engine\/region_(?!contract)\w+\.mjs$/.test(path));
  expect(files.length).toBeGreaterThan(0);
  for (const [path, text] of files) expect(text, path).toMatch(/export default defineRegion\(\{/);
  for (const [id, db] of each) expect([hookErrors(R.ownOf(db)), Object.isFrozen(R.ownOf(db)) || id === FIRST.region.id], id).toEqual([[], true]);
  const called = new Set();
  for (const [, text] of CODE) {
    for (const [, name] of text.matchAll(/own(?:Of|ById)\([^()]*(?:\([^()]*\)[^()]*)*\)\??\.(\w+)/g)) called.add(name);
    for (const [, names] of text.matchAll(/\{([^{}]*)\} = ownOf\(/g)) for (const part of names.split(',')) called.add(part.trim().match(/^\w+/)[0]);
  }
  expect([...called].sort()).toEqual(Object.keys(HOOKS).filter((name) => !PLANNED_HOOKS.includes(name)).sort());
  expect(R.HOOKS).toBe(HOOKS);
});

test('defineRegion: 모르는 훅과 틀린 모양은 바로 멈추고, 맞으면 같은 것을 얼려 돌려준다', () => {
  const fn = () => {};
  for (const [own, said] of [
    [{ onLeagueWins: fn }, /onLeagueWins: 모르는 열쇠/],
    [{ rules: { a: fn, b: true } }, /rules: 함수만 든 객체/],
    [{ rules: fn }, /rules/],
    [{ choices: [fn] }, /choices/],
    [{ onClear: null }, /onClear: .*null/],
    [{ spotShut: 'yes' }, /spotShut: 함수이어야 하는데 string/],
    [{ onBattleEnd: undefined }, /onBattleEnd: 함수이어야 하는데 undefined/],
    [{ assets: { frontMale: 3 } }, /assets: 글자만/],
    [{ assets: { frontMale: '' } }, /assets/],
    [{ leaguePrizes: 'metagrossite' }, /leaguePrizes: 글자 배열/],
    [{ roam: [] }, /roam: 객체이어야 하는데 array/],
    [{ seal: { needs: fn, broken: fn } }, /seal\.open: 없음/],
    [{ seal: { needs: fn, broken: fn, open: fn, shut: fn } }, /seal\.shut: 모르는 열쇠/],
    [{ soot: { max: '9999', held: fn, spend: fn } }, /soot\.max: 수이어야 하는데 string/],
    [{ mirage: fn }, /mirage: 객체이어야/],
    [null, /null/], [[], /array/], [fn, /function/],
  ]) expect(() => defineRegion(own), String(said)).toThrow(said);
  const own = { rules: { a: fn }, villains: ['plasma'], caps: {}, saveParts: {} };
  expect(defineRegion(own)).toBe(own);
  expect(Object.isFrozen(own)).toBe(true);
  expect(defineRegion({})).toEqual({});
});

test('기능: features의 이름은 모두 FEATURES이거나 설명용이고, 설명용을 코드가 묻는 곳은 없다', () => {
  expect(FEATURES.length).toBeGreaterThan(20);
  expect(FEATURES.filter((name) => PASSIVE_FEATURES.includes(name))).toEqual([]);
  const used = new Set(regions.flatMap((r) => r.features || []));
  expect([...used].filter((name) => !FEATURES.includes(name) && !PASSIVE_FEATURES.includes(name))).toEqual([]);
  expect(PASSIVE_FEATURES.filter((name) => !used.has(name))).toEqual([]);
  const asked = CODE.flatMap(([, text]) => [...text.matchAll(/hasFeature\([^()]*, '(\w+)'\)/g)].map(([, name]) => name));
  expect(asked.length).toBeGreaterThan(0);
  expect(asked.filter((name) => PASSIVE_FEATURES.includes(name) || !FEATURES.includes(name))).toEqual([]);
});

test('계약 검사는 빠진 것을 하나씩 짚는다: 유령 기능·겹친 기능·설정·주인공 그림', () => {
  const [id, db] = each.find(([, d]) => R.ownOf(d).assets);
  const check = (over = {}) => validateRegionContract({ meta: db.region, db, own: R.ownOf(db), activeFeatures: FEATURES, ...over });
  expect(check()).toEqual([]);
  expect(check({ meta: { ...db.region, features: [...db.region.features, 'ghostFeature', 'wild'] } })).toEqual([`${id} features.ghostFeature: FEATURES에도 PASSIVE_FEATURES에도 없음`, `${id} features.wild: 두 번 적힘`]);
  expect(check({ meta: { ...db.region, features: undefined } })).toHaveLength(1);
  const without = (key) => { const { [key]: gone, ...config } = db.world.config; return { ...db, world: { ...db.world, config } }; };
  for (const key of Object.keys(REQUIRED_CONFIG)) expect(check({ db: without(key) }), key).toEqual([expect.stringContaining(`config.${key}`)]);
  expect(check({ db: { ...db, world: {} } })).toEqual([`${id} config: 없음`]);
  expect(check({ own: { ...R.ownOf(db), assets: {} } })).toHaveLength(HERO_KINDS.length * 2);
  expect(check({ hasAsset: (path) => path !== R.playerArt(db, 'female', 'ride') })).toEqual([expect.stringContaining('rideFemale: 파일 없음')]);
  expect(check({ own: { ...R.ownOf(db), typo: 1 } })).toEqual([expect.stringContaining('typo: 모르는 열쇠')]);
});

test('필수 설정과 주인공 그림의 열쇠는 공용 코드가 실제로 읽는 것이다', () => {
  const rest = CODE.filter(([path]) => !/region_contract|migrate_/.test(path)).map(([, text]) => text).join('\n');
  for (const key of Object.keys(REQUIRED_CONFIG)) expect(rest, key).toMatch(new RegExp(`(?:configOf\\([^()]*\\)|config)\\??\\.${key}\\b|\\{[^{}]*\\b${key}\\b[^{}]*\\} = configOf\\(`));
  expect(Object.keys(R.PLAYER_ART).sort()).toEqual(HERO_KINDS.flatMap((kind) => [`${kind}Male`, `${kind}Female`]).sort());
});

test('새 저장은 정규화해도 그대로고, 두 번 정규화해도 한 번과 같다', () => {
  const copy = (v) => JSON.parse(JSON.stringify(v));
  for (const [id, db] of each) {
    expect(typeof migrationOf(id)?.migrate, id).toBe('function');
    for (const more of [{}, { started: true, playerGender: 'f', completedStages: [db.story.stages[0].id], badges: [db.rules.badges[0].id] }]) {
      const once = copy(normalizeRegionState({ ...createEmptyRegionState(id), ...more }, id));
      expect(copy(normalizeRegionState(copy(once), id)), `${id} ${Object.keys(more)}`).toEqual(once);
      expect(once).toMatchObject(more);
      const whole = copy(normalizeSave({ currentRegion: id, updatedAt: 1, regions: { [id]: once } }));
      expect(copy(normalizeSave(copy(whole))), `${id} 저장 전체`).toEqual(whole);
      expect([whole.currentRegion, whole.regions[id].stageId]).toEqual([id, once.stageId]);
    }
  }
});

test('줍는 물건: 닫힌 자리는 묻는 지방이 정한다. 지금 어느 지방을 하고 있는지는 상관없다', () => {
  for (const [path, text] of CODE) expect(text, path).not.toMatch(/ownOf\(\s*(?:null|undefined)?\s*\)/);
  const closing = each.filter(([, db]) => R.ownOf(db).spotShut && R.ownOf(db).mirage);
  expect(closing.length).toBeGreaterThan(0);
  for (const [id, db] of closing) {
    const own = R.ownOf(db);
    const [, other] = each.find(([, d]) => !R.ownOf(d).spotShut);
    const all = (place) => ['field', 'hidden'].flatMap((kind) => db.world.routeItems[place][kind] || []);
    const places = Object.keys(db.world.routeItems).filter((place) => new Set(all(place).map((e) => e.spot).filter(Boolean)).size > 1);
    let shut = 0;
    for (const place of places) {
      const rs = { ...createEmptyRegionState(id), stageId: place, devMode: true, collectedItems: [], collectedHiddenItems: [] };
      own.mirage.land(rs, { kind: place.split('_').at(-1), spot: all(place).find((e) => e.spot).spot });
      const open = all(place).filter((e) => !own.spotShut(rs, place, e.spot)).map((e) => e.id).sort();
      shut += all(place).length - open.length;
      const seen = (from) => countFinds(db.world, rs, place, from).items.map((e) => e.id).sort();
      R.useRegion(other); // another region is on screen
      expect(seen(db), `${id} ${place}`).toEqual(open);
      const { lying, hidden } = inReach(db.world, rs, place, Infinity, db);
      expect([...lying, ...hidden].map((e) => e.id).filter((e) => !open.includes(e)), place).toEqual([]);
      const taken = structuredClone(rs);
      collectTrainerFinds(db, db.world, taken, place, Infinity);
      while (pickUpPassed(db, db.world, taken, place, Infinity).length || lookAround(db, db.world, taken, place));
      expect([...taken.collectedItems, ...taken.collectedHiddenItems].filter((e) => !open.includes(e)), place).toEqual([]);
      R.useRegion(db); // and the other way round: a region without the hook shuts nothing
      expect(seen({ ...other, world: db.world }), place).toEqual(all(place).map((e) => e.id).sort());
    }
    expect(shut, id).toBeGreaterThan(0);
  }
});

/* ------------------------------------------------------------------ kinds of Gyms */

const KIND = 'test_belt';
/** A hall of five by five: a belt (3,2) turns the fence (2,1) before the leader off and on, a crank stands at (1,3). */
const HALL = {
  kind: KIND, theme: 'none', start: { room: 'hall', x: 2, z: 4, dir: 'u' }, leader: { room: 'hall', x: 1, z: 1, art: 'boss' }, trainers: [], statues: [],
  rooms: [{ id: 'hall', tiles: ['#####', '#...#', '#...#', '#...#', '##w##'], art: ['#####', '#...#', '#...#', '#...#', '##w##'] }],
};
const at = (x, z) => (b) => b.x === x && b.z === z;
const belt = (calls = []) => ({
  newFloor: () => ({ flip: 0 }),
  fitsFloor: (def, board) => board.flip < 2,
  outsideFloor: (def, board, fresh) => ({ ...fresh, flip: board.flip }),
  shutByFloor: (def, board, room, x, z) => (x === 2 && z === 1 && !board.flip) || (x === 1 && z === 2),
  floorThing: (def, x, z) => (x === 1 && z === 3 ? { kind: 'crank', i: 0 } : null),
  floorTrigger: (def, board, room, x, z) => (x === 3 && z === 2 ? { kind: 'belt' } : null),
  arriveOnFloor(def, board) {
    calls.push('arriveOnFloor');
    if (!at(3, 2)(board)) return null;
    board.flip ^= 1;
    return { frames: [{ type: 'belt', to: board.flip }] };
  },
  actGym: (def, board) => (at(2, 3)(board) && board.dir === 'l' ? { look: 'crank' } : null),
  floorTargets(def, board, flood) { const to = besideTile(flood, 1, 3); return to ? [{ key: 'crank', kind: 'crank', x: 1, z: 3, ...to }] : []; },
  slidesFrom: (def, board) => [{ dir: 'u', tiles: [[board.x, 1]] }],
});

test('체육관 종류 등록: 모르는 메서드·함수 아닌 것·빈 것·겹친 이름은 멈추고, 지우면 흔적이 없다', () => {
  const before = registeredGymKinds();
  const handler = belt();
  try {
    for (const [kind, bad, said] of [
      ['', handler, /kind/], [null, handler, /kind/], [KIND, null, /객체/], [KIND, [], /객체/], [KIND, {}, /하나도/],
      [KIND, { ...handler, newFlor: () => ({}) }, /newFlor/], [KIND, { newFloor: {} }, /newFloor/],
    ]) expect(() => registerGymKind(kind, bad), String(said)).toThrow(said);
    expect([gymKindOf(KIND), registeredGymKinds()]).toEqual([null, before]);
    registerGymKind(KIND, handler);
    registerGymKind(KIND, handler); // the very same one: a module that is read twice
    expect(() => registerGymKind(KIND, belt())).toThrow(/이미 등록된/);
    expect(gymKindOf(KIND)).toBe(handler);
    const list = registeredGymKinds();
    expect(list).toEqual([...before, KIND]);
    list.length = 0; // a copy
    expect(registeredGymKinds()).toEqual([...before, KIND]);
  } finally { expect(unregisterGymKind(KIND)).toBe(true); }
  expect([unregisterGymKind(KIND), gymKindOf(KIND), gymKindOf(undefined), registeredGymKinds()]).toEqual([false, null, null, before]);
});

test('체육관 종류 등록: 판·길·버튼·저장이 등록된 규칙을 따르고, 지우면 공용 규칙으로 돌아온다', () => {
  const db = { gym_puzzles: { gyms: { gym: HALL } } };
  const calls = [];
  registerGymKind(KIND, belt(calls));
  try {
    const board = newBoard(HALL);
    expect(board).toMatchObject({ room: 'hall', x: 2, z: 4, flip: 0 });
    expect([isFloorKind(KIND), newFloor(HALL), fitsFloor(HALL, { flip: 2 }), thingAt(HALL, board, 1, 3)]).toEqual([true, { flip: 0 }, false, { kind: 'crank', i: 0 }]);
    const names = () => reachableTargets(HALL, board).map((t) => `${t.kind}:${t.way.join('')}:${t.dir || ''}`);
    expect(names()).toEqual(['belt:uur:', 'crank:u:l']);
    expect([...floodGym(HALL, board).ends.keys()]).toEqual(['3,2']);
    expect(slidesFrom(HALL, board)).toEqual([{ dir: 'u', tiles: [[2, 1]] }]);
    moveGym(HALL, board, 'u');
    board.dir = 'l';
    expect(actGym(HALL, board)).toEqual({ look: 'crank' });
    moveGym(HALL, board, 'u');
    expect(moveGym(HALL, board, 'u').frames.map((f) => f.type)).toEqual(['bump']); // the fence is still shut
    expect(moveGym(HALL, board, 'r').frames.at(-1)).toEqual({ type: 'belt', to: 1 });
    expect([board.flip, calls.length > 0]).toEqual([1, true]);
    // The save keeps the board of the kind, and its rule says what is left of it outside.
    const rs = JSON.parse(JSON.stringify({ gymPuzzle: normalizeGymPuzzle({ boards: { gym: board } }) }));
    expect(gymBoard(db, rs, 'gym')).toMatchObject({ x: 3, z: 2, flip: 1 });
    leaveGymBoard(db, rs, 'gym');
    expect(gymBoard(db, rs, 'gym')).toMatchObject({ x: 2, z: 4, flip: 1 });
    rs.gymPuzzle.boards.gym.flip = 7;
    expect(gymBoard(db, rs, 'gym').flip).toBe(0); // what does not fit begins anew
    for (const dir of 'uu') moveGym(HALL, board, dir);
    expect(moveGym(HALL, board, 'l').frames.map((f) => f.type)).toEqual(['step']);
    expect(actGym(HALL, board)).toEqual({ boss: true }); // what the kind leaves open is the shared rule's
    expect(moveGym(HALL, board, 'l').boss).toBe(true);
  } finally { unregisterGymKind(KIND); }
  const plain = newBoard(HALL);
  expect([isFloorKind(KIND), 'flip' in plain, newFloor(HALL), thingAt(HALL, plain, 1, 3), slidesFrom(HALL, plain)]).toEqual([false, false, {}, null, []]);
  expect(reachableTargets(HALL, plain).map((t) => t.kind)).toEqual(['leader']);
});

test('체육관 종류 등록: 판 전체와 그림도 맡길 수 있다', () => {
  const painter = { draw() {} };
  const drawn = [];
  const whole = {
    newBoard: () => ({ room: 'hall', x: 1, z: 1, mine: true }), freshBoard: (def, board) => ({ ...board, again: true }), moveGym: (def, board, dir) => ({ frames: [], mine: dir }),
    floodGym: () => ({ rest: new Map(), ends: new Map(), mine: true }), createPainter: (def, { people }) => (people ? painter : null),
    hallOf: () => 'belt', flatMoves: (g, def, s) => drawn.push(s), flatStands: () => [{ px: 1, pz: 2, name: 'can' }],
  };
  registerGymKind(KIND, whole);
  try {
    const board = newBoard(HALL);
    expect([board.mine, freshBoard(HALL, board).again, moveGym(HALL, board, 'u').mine, floodGym(HALL, board).mine]).toEqual([true, true, 'u', true]);
    flatMoves(null, HALL, { board }, null);
    expect([createGymPainter(HALL, { people: {} }), hallOf(HALL), flatStands(HALL, { board }), drawn]).toEqual([painter, 'belt', [{ px: 1, pz: 2, name: 'can' }], [{ board }]]);
  } finally { unregisterGymKind(KIND); }
  expect(hallOf(HALL)).toBe('');
});

test('체육관 종류 등록: 메서드마다 묻는 곳이 있다', () => {
  const asking = CODE.filter(([path]) => /gym_(?:puzzle|floors|route|paint|paint_flat)\.mjs$/.test(path)).map(([, text]) => text).join('\n');
  for (const name of GYM_METHODS) expect(asking, name).toMatch(new RegExp(`(?:gymKindOf\\([^()]*\\)|kind)\\?\\.${name}\\?\\.\\(|own\\.${name}\\(|ownKo\\('${name}'\\)`));
});

/** The fewest presses to the leader with every trainer beaten, null = not within `most` boards. */
function pressesTo(def, most = 2500) {
  const rng = () => 0.5;
  const beaten = new Set(def.trainers.map((t) => t.id));
  const keyOf = ({ n, seen, folk, tried, lit, dir, ...rest }) => JSON.stringify(rest);
  const first = newBoard(def, rng);
  const done = new Set([keyOf(first)]);
  const row = [[first, 0]];
  for (const [from, far] of row) {
    if (done.size > most) return null;
    for (const dir of 'udlr') for (const use of [false, true]) {
      const board = structuredClone(from);
      if (use) board.dir = dir;
      const res = use ? actGym(def, board, { beaten, rng }) : moveGym(def, board, dir, { beaten, rng });
      if (res.boss) return far + 1;
      if (res.quiz != null) board.open |= 1 << res.quiz;
      const key = keyOf(board);
      if (res.leave || done.has(key)) continue;
      done.add(key);
      row.push([board, far + 1]);
    }
  }
  return 0;
}

test('있던 체육관은 그대로: 모든 판이 만들어지고 저장에서 돌아오며, 다른 종류를 등록해도 똑같이 움직인다', () => {
  let gyms = 0;
  let solved = 0;
  for (const [id, db] of each) for (const [stageId, def] of Object.entries(db.gym_puzzles?.gyms || {})) {
    const where = `${id} ${stageId} ${def.kind}`;
    gyms += 1;
    const walk = () => {
      let seed = 7;
      const rng = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
      const rs = {};
      const beaten = new Set(def.trainers.slice(0, 2).map((t) => t.id));
      gymBoard(db, rs, stageId, rng);
      const log = [];
      let left = null;
      for (let i = 0; i < 120; i += 1) {
        const board = gymBoard(db, rs, stageId, rng); // read back from the save every time
        if (left) expect(board, `${where}: 저장된 판을 버렸다`).toEqual(left);
        log.push(JSON.stringify([moveGym(def, board, 'udlr'[Math.floor(rng() * 4)], { beaten, rng }), i % 5 ? null : reachableTargets(def, board, { beaten }), slidesFrom(def, board), board]));
        left = structuredClone(board);
      }
      return log;
    };
    const before = walk();
    registerGymKind(KIND, belt());
    try { expect(walk(), where).toEqual(before); } finally { unregisterGymKind(KIND); }
    const presses = pressesTo(def);
    expect(presses, `${where}: 관장에게 가는 길이 없다`).not.toBe(0);
    if (presses) solved += 1;
  }
  expect(gyms).toBeGreaterThan(0);
  expect(solved / gyms).toBeGreaterThan(0.8); // the few floors with many more boards are solved in the specs of their own regions
});

/* ------------------------------------------------------------------ seasons */

test('계절: 달마다 봄·여름·가을·겨울이 돌고, 정하면 그대로 있고, 모르는 계절은 받지 않는다', () => {
  const month = (m, day = 1) => new Date(2027, m, day, 12);
  expect(Array.from({ length: 12 }, (_, m) => getSeason(month(m)))).toEqual([...SEASONS, ...SEASONS, ...SEASONS]);
  expect([getSeason(new Date(2027, 0, 31, 23, 59, 59)), getSeason(new Date(2027, 1, 1, 0, 0, 0))]).toEqual(['spring', 'summer']);
  expect(SEASONS.map((season) => seasonKo(season))).toEqual(['봄', '여름', '가을', '겨울']);
  expect(Object.keys(SEASON_KO)).toEqual([...SEASONS]);
  setClockHour(21);
  for (const season of SEASONS) {
    setSeason(season);
    expect([getSeason(), getSeason(month(0)), getSeason(month(3)), seasonKo()]).toEqual([season, season, season, SEASON_KO[season]]);
  }
  for (const wrong of ['fall', 'Spring', '봄', 0, 2, false, {}, ['spring']]) expect(() => setSeason(wrong), String(wrong)).toThrow(/모르는 계절/);
  expect([getSeason(), hourNow()]).toEqual(['winter', 21]); // a wrong one changes nothing, and the hour is a clock of its own
  for (const none of [null, undefined, '']) {
    setSeason('autumn');
    setSeason(none);
    expect([getSeason(month(0)), getSeason(month(1))]).toEqual(['spring', 'summer']);
  }
  expect(getSeason()).toBe(SEASONS[new Date().getMonth() % 4]);
});

test('계절 훅: 계절이 있는 지방만 계절을 알고, 고른 계절 → 달력 차례이며 시험의 계절이 맨 먼저다', () => {
  const jan = new Date(2027, 0, 5, 12);
  expect([getSeason(jan, 'winter'), getSeason(jan, null), getSeason(jan, undefined), getSeason(jan, 'fall')]).toEqual(['winter', 'spring', 'spring', 'spring']);
  expect(HOOKS.season).toBe('fn');
  for (const [id, db] of each) {
    const has = (db.region.features || []).includes('seasons');
    const fresh = createEmptyRegionState(id);
    expect(SEASONS.includes(R.seasonNow(db, fresh)), id).toBe(has);
    if (!has) expect([R.seasonNow(db, fresh), R.ownOf(db).season], id).toEqual([null, undefined]);
    setSeason('winter');
    expect([R.seasonNow(db, fresh), R.seasonNow(db, null)], id).toEqual(has ? ['winter', 'winter'] : [null, null]);
    setSeason(null);
  }
  expect(hookErrors({ season: 'spring' })).toHaveLength(1);
  expect(hookErrors({ season: () => null })).toEqual([]);
  // Nobody but the region's own question may look at the calendar: an older region would start to have seasons of its own.
  // (The picker itself says what the calendar has.)
  const askers = CODE.filter(([path, text]) => !['engine/clock.mjs', 'ui/seasons.mjs'].includes(path) && /\bgetSeason\(/.test(text)).map(([path]) => path);
  expect(askers).toEqual(['engine/region.mjs']);
});

/* ------------------------------------------------------------------ files */

// L-259: a door named after the very place it stands in says nothing, and two of them side by side cannot be told apart.
test('길 단추: 한 화면에 같은 이름이 둘 없고, 소문의 자리는 제가 선 장소의 이름을 쓰지 않는다', () => {
  for (const [id, db] of each) {
    const stages = db.story.stages.map((s) => s.id);
    const placeOf = Object.fromEntries(db.story.stages.map((s) => [s.id, s.locationKo]));
    const end = stages.indexOf(db.region.leagueStageIds.at(-1)) + 1;
    const twice = new Set();
    for (let n = 1; n <= stages.length; n += 1) {
      const done = stages.slice(0, n);
      // On the way only where the story stands; after the Champion every place can be walked to.
      for (const at of new Set([stages[n - 1], ...(n >= end ? done.filter((s) => !db.world.sceneOf?.[s]) : [])])) {
        const rs = { ...normalizeRegionState({ ...createEmptyRegionState(id), started: true }, id), completedStages: done, stageId: at, championCleared: n >= end };
        const names = getStageGates(db, db.world, rs).map((g) => g.labelKo);
        names.filter((name, i) => names.indexOf(name) !== i).forEach((name) => twice.add(`${at}: ${name}`));
      }
    }
    expect([...twice], `${id}: 같은 이름의 길`).toEqual([]);
    const own = (db.world.leads || []).filter((l) => l.placeKo && l.placeKo === placeOf[l.from]).map((l) => l.stageId);
    expect(own, `${id}: 선 장소의 이름을 쓴 소문`).toEqual([]);
  }
});

test('data·engine·ui 아래에는 폴더가 없다', () => {
  for (const dir of ['data', 'engine', 'ui']) expect(readdirSync(new URL(`${dir}/`, GAME), { withFileTypes: true }).filter((f) => f.isDirectory()).map((f) => f.name), dir).toEqual([]);
});
