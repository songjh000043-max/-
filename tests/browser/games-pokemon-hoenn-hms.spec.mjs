/** Hoenn, Wave 2-A: seven hidden moves with their badges, and the 32 ways they open. */
import { test, expect } from '@playwright/test';
import { flyTo, getStage, getStageGates, isStoryPast } from '../../public/v2/games/pokemon/engine/story.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { hasHM, hmBadgeLockKo } from '../../public/v2/games/pokemon/engine/region.mjs';
import { gameData } from './games-kit.mjs';

const db = {
  ...Object.fromEntries(['pokedex', 'moves', 'abilities', 'items'].map((name) => [name, gameData(name)])),
  region: gameData('regions').find((r) => r.id === 'hoenn'), rules: { ...gameData('rules'), ...gameData('hoenn_rules') },
  story: gameData('hoenn_story'), world: gameData('hoenn_world'),
};
const { world } = db;
const BADGES = db.rules.badges.map((b) => b.id);
const NEED = { cut: 1, 'rock-smash': 3, strength: 4, surf: 5, fly: 6, dive: 7, waterfall: 8 };
const all = db.story.stages.map((s) => s.id);
const save = (over = {}) => normalizeRegionState({
  ...createEmptyRegionState('hoenn'), started: true, playerName: '봄이', starterKey: '252', starterSlug: 'treecko', party: [createMon(db, '252', 50)], ...over,
}, 'hoenn');
const rows = Object.entries(world.gates).flatMap(([from, list]) => list.map((g) => ({ from, ...g }))).filter((g) => g.unlock?.hmPath);

test('호연 비전기술 7종: 받은 뒤에도 배지가 있어야 쓴다', () => {
  expect(Object.fromEntries(db.rules.hms.map((h) => [h.id, h.needBadge]))).toEqual(NEED);
  for (const hm of db.rules.hms) {
    const short = save({ hms: [hm.id], badges: BADGES.slice(0, hm.needBadge - 1) });
    const ready = save({ hms: [hm.id], badges: BADGES.slice(0, hm.needBadge) });
    expect([hasHM(short, hm.id, db), hasHM(ready, hm.id, db), hasHM(save({ badges: BADGES }), hm.id, db)], hm.id).toEqual([false, true, false]);
    expect(hmBadgeLockKo(db, short, hm.id), hm.id).toMatch(new RegExp(`^${db.rules.badges[hm.needBadge - 1].nameKo}[이가] 있으면 쓸 수 있어요$`));
    expect(getStage(db, hm.unlockStageId).unlockHm, hm.id).toBe(hm.id);
  }
});

test('호연 비전 길 32곳: 이름과 문구가 갖춰져 있고, 21곳이 문을 잠그고 11곳은 장소 안에 있다', () => {
  const used = new Set(rows.map((g) => g.unlock.hmPath));
  expect([Object.keys(world.hmPaths).length, used.size]).toEqual([32, 21]);
  expect(Object.keys(world.hmPaths).filter((id) => !used.has(id))).toEqual(['rustboro_tree', 'route_117_grass', 'route_120_grass', 'jagged_rocks', 'fiery_boulder', 'route_118_river', 'safari_pond', 'sea_mauville_deep', 'seabeds',
    'meteor_falls_deep', 'victory_falls']);
  for (const [id, { hm, lockKo, passKo, placeKo }] of Object.entries(world.hmPaths)) {
    const { nameKo } = db.rules.hms.find((h) => h.id === hm);
    expect([lockKo.includes(nameKo), passKo.startsWith(nameKo), Boolean(placeKo)], id).toEqual([true, true, true]);
  }
  for (const g of rows) expect(world.hmPaths[g.unlock.hmPath]?.hm, `${g.from}→${g.to}`).toBe(g.unlock.requireHm);
});

test('호연 비전 길: 기술이 없으면 막는 것을, 배지가 없으면 배지를 말하고, 둘 다 있으면 열린다', () => {
  const chain = [];
  for (let x = db.story.stages[0]; x; x = getStage(db, x.nextStageId)) chain.push(x.id);
  const tried = new Set();
  const known = [];
  for (const g of rows) {
    const { hmPath, requireHm: hm } = g.unlock;
    const at = `${g.from}→${g.to}`;
    // The day before the move is taught, with nobody having been behind the door.
    const teacher = chain.indexOf(db.rules.hms.find((h) => h.id === hm).unlockStageId);
    const completedStages = all.filter((id) => id !== g.to && world.sceneOf[id] !== g.to && !(teacher >= 0 && chain.indexOf(id) >= teacher) && id !== db.rules.hms.find((h) => h.id === hm).unlockStageId);
    const rs = (hms, badges, past = []) => save({ completedStages: [...completedStages, ...past], stageId: g.from, championCleared: true, hms, badges });
    const door = (hms, badges, past) => getStageGates(db, world, rs(hms, badges, past), g.from).find((x) => x.to === g.to && x.hmPath === hmPath);
    if (isStoryPast(db, rs([], BADGES), g.to)) { known.push(at); continue; } // walked there by another way long ago: never shut again
    const none = door(Object.keys(NEED).filter((id) => id !== hm), BADGES);
    expect([none?.unlocked, none?.lockReasonKo], at).toEqual([false, world.hmPaths[hmPath].lockKo]);
    const short = door(Object.keys(NEED), BADGES.slice(0, NEED[hm] - 1));
    expect([short.unlocked, short.lockReasonKo], at).toEqual([false, hmBadgeLockKo(db, save({ hms: [hm], badges: BADGES.slice(0, NEED[hm] - 1) }), hm)]);
    // (With the trainers standing here beaten: they hold whoever goes somewhere new.)
    expect(door(Object.keys(NEED), BADGES, [g.from]), at).toMatchObject({ unlocked: true, lockReasonKo: null });
    tried.add(hmPath);
  }
  // The way home over the same water or through the same rocks: the story has been there before the move is taught.
  expect(known.sort()).toEqual(['hn_rt103→hn_rt110', 'hn_rt105→hn_rt104', 'hn_rt105→hn_rt106', 'hn_rt107→hn_tw_dewford', 'hn_rt108→hn_rt109', 'hn_rt115→hn_tw_rustboro', 'hn_tw_verdanturf→hn_rusturf_tunnel']);
  expect(tried.size).toBe(21);
});

test('공중날기: 깃털배지 전에는 배지를 말하고, 얻으면 배틀리조트에서도 본토로 난다', () => {
  const map = gameData('hoenn_map_info');
  const at = { hms: ['fly'], visitedFlyIds: ['LITTLEROOT_TOWN', 'BATTLE_RESORT'], stageId: 'hn_pg_battle_resort', completedStages: ['hn_pg_battle_resort'] };
  const info = { places: map.places.map((e) => ({ ...e, flyable: true })), terrain: map.terrain };
  expect(flyTo(db, save({ ...at, badges: BADGES.slice(0, 5) }), 'LITTLEROOT_TOWN', info)).toMatchObject({ ok: false, reason: '깃털배지가 있으면 쓸 수 있어요' });
  expect(flyTo(db, save({ ...at, badges: BADGES.slice(0, 6) }), 'LITTLEROOT_TOWN', info).ok).toBe(true);
});
