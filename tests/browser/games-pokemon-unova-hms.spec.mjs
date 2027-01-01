/** Unova, Wave 2-A: six hidden moves with their badges, and the 25 ways they open. */
import { test, expect } from '@playwright/test';
import { flyTo, getStage, getStageGates, isStoryPast } from '../../public/v2/games/pokemon/engine/story.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { hasHM, hmBadgeLockKo } from '../../public/v2/games/pokemon/engine/region.mjs';
import { gameData } from './games-kit.mjs';

const db = {
  ...Object.fromEntries(['pokedex', 'moves', 'abilities', 'items'].map((name) => [name, gameData(name)])),
  region: gameData('regions').find((r) => r.id === 'unova'), rules: { ...gameData('rules'), ...gameData('unova_rules') },
  story: gameData('unova_story'), world: gameData('unova_world'),
};
const { world } = db;
const BADGES = db.rules.badges.map((b) => b.id);
const NEED = { cut: 2, strength: 2, fly: 4, surf: 5, waterfall: 8, dive: 8 };
const all = db.story.stages.map((s) => s.id);
const teacherOf = (hm) => db.rules.hms.find((h) => h.id === hm).unlockStageId;
const save = (over = {}) => normalizeRegionState({
  ...createEmptyRegionState('unova'), started: true, starterKey: '495', starterSlug: 'snivy', party: [createMon(db, '495', 50)], ...over,
}, 'unova');
const rows = Object.entries(world.gates).flatMap(([from, list]) => list.map((g) => ({ from, ...g }))).filter((g) => g.unlock?.hmPath);

test('하나 비전머신 6종: 받은 뒤에도 배지가 있어야 쓴다', () => {
  expect(Object.fromEntries(db.rules.hms.map((h) => [h.id, h.needBadge]))).toEqual(NEED);
  for (const hm of db.rules.hms) {
    const short = save({ hms: [hm.id], badges: BADGES.slice(0, hm.needBadge - 1) });
    const ready = save({ hms: [hm.id], badges: BADGES.slice(0, hm.needBadge) });
    expect([hasHM(short, hm.id, db), hasHM(ready, hm.id, db), hasHM(save({ badges: BADGES }), hm.id, db)], hm.id).toEqual([false, true, false]);
    expect(hmBadgeLockKo(db, short, hm.id), hm.id).toMatch(new RegExp(`^${db.rules.badges[hm.needBadge - 1].nameKo}[이가] 있으면 쓸 수 있어요$`));
    expect(hmBadgeLockKo(db, ready, hm.id) || null, hm.id).toBe(null);
    expect(getStage(db, hm.unlockStageId).unlockHm, hm.id).toBe(hm.id);
    expect(world.hmUseKo[hm.id], hm.id).toBeTruthy();
  }
});

test('하나 비전 길 25곳: 이름과 문구가 갖춰져 있고, 10곳이 문을 잠그고 15곳은 장소 안에 있다', () => {
  const used = new Set(rows.map((g) => g.unlock.hmPath));
  const count = {};
  for (const [id, { hm, lockKo, passKo, placeKo }] of Object.entries(world.hmPaths)) {
    const { nameKo } = db.rules.hms.find((h) => h.id === hm);
    expect([lockKo.includes(nameKo), passKo.startsWith(nameKo), Boolean(placeKo)], id).toEqual([true, true, true]);
    count[hm] = (count[hm] || 0) + 1;
  }
  expect([count, used.size]).toEqual([{ cut: 8, strength: 10, surf: 4, waterfall: 2, dive: 1 }, 10]);
  expect(Object.keys(world.hmPaths).filter((id) => !used.has(id))).toEqual(['virbank_complex_tree', 'route_16_tree', 'route_2_tree', 'route_13_trees', 'route_23_trees', 'victory_road_trees', 'treehollow_trees',
    'seaside_cave_boulders', 'route_23_boulders', 'giant_chasm_boulders', 'victory_road_boulders', 'clay_tunnel_boulders', 'abyssal_rooms', 'victory_road_falls', 'route_14_falls']);
  for (const g of rows) expect(world.hmPaths[g.unlock.hmPath]?.hm, `${g.from}→${g.to}`).toBe(g.unlock.requireHm);
});

test('하나 비전 길: 기술이 없으면 막는 것을, 배지가 없으면 배지를 말하고, 둘 다 있으면 열린다', () => {
  const chain = [];
  for (let x = db.story.stages[0]; x; x = getStage(db, x.nextStageId)) chain.push(x.id);
  const tried = new Set();
  const known = [];
  for (const g of rows) {
    const { hmPath, requireHm: hm, requireStageCleared } = g.unlock;
    const at = `${g.from}→${g.to}`;
    // The day before the move is taught, with nobody having been behind the door; what else the door asks for is done.
    const teacher = chain.indexOf(teacherOf(hm));
    const completedStages = all.filter((id) => id !== g.to && world.sceneOf[id] !== g.to && !(teacher >= 0 && chain.indexOf(id) >= teacher) && id !== teacherOf(hm));
    const rs = (hms, badges, past = []) => save({ completedStages: [...completedStages, ...past, ...(requireStageCleared ? [requireStageCleared] : [])], stageId: g.from, championCleared: true, hms, badges });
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
  expect(known.sort()).toEqual([]);
  expect(tried.size).toBe(10);
});

test('공중날기: 넷째 배지 전에는 배지를 말하고, 얻으면 가 본 마을로 난다', () => {
  const map = gameData('unova_map_info');
  const [home] = map.places;
  const at = { hms: ['fly'], visitedFlyIds: [home.id], stageId: 'un04_bianca_fly', completedStages: all.slice(0, all.indexOf('un04_bianca_fly') + 1) };
  const info = { places: map.places.map((e) => ({ ...e, flyable: true })), terrain: map.terrain };
  const { nameKo } = db.rules.badges[3];
  expect(flyTo(db, save({ ...at, badges: BADGES.slice(0, 3) }), home.id, info)).toMatchObject({ ok: false, reason: expect.stringMatching(new RegExp(`^${nameKo}[이가] 있으면 쓸 수 있어요$`)) });
  expect(flyTo(db, save({ ...at, badges: BADGES.slice(0, 4) }), home.id, info).ok).toBe(true);
});
