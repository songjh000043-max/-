/** Kanto, Wave 2-A: seven hidden moves with their badges, and the ways they open. */
import { test, expect } from '@playwright/test';
import { flyTo, getStage, getStageGates, isStoryPast } from '../../public/v2/games/pokemon/engine/story.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { hasHM, hmBadgeLockKo } from '../../public/v2/games/pokemon/engine/region.mjs';
import { gameData } from './games-kit.mjs';

const db = {
  ...Object.fromEntries(['pokedex', 'moves', 'abilities', 'items'].map((name) => [name, gameData(name)])),
  region: gameData('regions').find((r) => r.id === 'kanto'), rules: { ...gameData('rules'), ...gameData('kanto_rules') },
  story: gameData('kanto_story'), world: gameData('kanto_world'),
};
const { world } = db;
const BADGES = db.rules.badges.map((b) => b.id);
const NEED = { flash: 1, cut: 2, fly: 3, strength: 4, surf: 5, 'rock-smash': 6, waterfall: 7 };
const chain = [];
for (let s = db.story.stages[0]; s; s = getStage(db, s.nextStageId)) chain.push(s.id);
const all = db.story.stages.map((s) => s.id);
const save = (over = {}) => normalizeRegionState({
  ...createEmptyRegionState('kanto'), started: true, playerName: '레드', starterKey: '1', starterSlug: 'bulbasaur', party: [createMon(db, '1', 30)], stageId: 'kt01_route_1', ...over,
}, 'kanto');

test('관동 비전기술 7종: 받은 뒤에도 배지가 있어야 쓴다', () => {
  expect(Object.fromEntries(db.rules.hms.map((h) => [h.id, h.needBadge]))).toEqual(NEED);
  expect(Object.keys(world.hmUseKo).sort()).toEqual(Object.keys(NEED).sort());
  for (const hm of db.rules.hms) {
    const short = save({ hms: [hm.id], badges: BADGES.slice(0, hm.needBadge - 1) });
    const ready = save({ hms: [hm.id], badges: BADGES.slice(0, hm.needBadge) });
    expect([hasHM(short, hm.id, db), hasHM(ready, hm.id, db), hasHM(save({ badges: BADGES }), hm.id, db)], hm.id).toEqual([false, true, false]);
    expect(hmBadgeLockKo(db, short, hm.id), hm.id).toMatch(new RegExp(`^${db.rules.badges[hm.needBadge - 1].nameKo}[이가] 있으면 쓸 수 있어요$`));
    expect(getStage(db, hm.unlockStageId).unlockHm, hm.id).toBe(hm.id);
  }
});

test('관동 비전 길: 게이트마다 기술이 없으면 막는 것을, 배지가 없으면 배지를 말하고, 둘 다 있으면 열린다', () => {
  const used = new Set();
  const bag = Object.fromEntries(Object.values(world.gates).flat().map((g) => g.unlock?.requireItem).filter(Boolean).map((slug) => [slug, 1]));
  for (const [from, list] of Object.entries(world.gates)) {
    for (const g of list.filter((x) => x.unlock?.hmPath)) {
      const { hmPath } = g.unlock;
      const { hm, lockKo } = world.hmPaths[hmPath];
      used.add(hmPath);
      const at = `${from}>${g.to}`;
      // Everything done but the place behind and the story after it; before the move is taught nobody has been over there.
      const until = [].concat(g.until || []);
      const end = Math.min(...[g.to, ...until].map((id) => chain.indexOf(id)).filter((i) => i >= 0), 999);
      const teacher = db.rules.hms.find((h) => h.id === hm).unlockStageId;
      const done = all.filter((id) => id !== g.to && !until.includes(id) && (!chain.includes(id) || chain.indexOf(id) < end));
      const open = (over) => getStageGates(db, world, save({ completedStages: done, stageId: from, championCleared: true, bag, pokedexCaught: Array.from({ length: 150 }, (_, i) => String(i + 1)), ...over }), from).find((x) => x.to === g.to);
      if (chain.includes(g.to) && isStoryPast(db, save({ completedStages: done, badges: BADGES }), g.to)) continue;
      const none = open({ hms: Object.keys(NEED).filter((id) => id !== hm), badges: BADGES, completedStages: done.filter((id) => id !== teacher && !(chain.includes(teacher) && chain.indexOf(id) > chain.indexOf(teacher) && id !== g.after)) });
      // (Whoever stands where it is taught has it as soon as the place is done.)
      if (none && from !== teacher && !(g.after && chain.indexOf(g.after) > chain.indexOf(teacher) && chain.includes(teacher))) expect([none.unlocked, none.lockReasonKo], at).toEqual([false, lockKo]);
      const short = open({ hms: Object.keys(NEED), badges: BADGES.slice(0, NEED[hm] - 1) });
      expect([short.unlocked, short.lockReasonKo], at).toEqual([false, expect.stringMatching(/있으면 쓸 수 있어요$/)]);
      expect(open({ hms: Object.keys(NEED), badges: BADGES }), at).toMatchObject({ unlocked: true });
    }
  }
  // The back door of the museum is no gate: what waits there asks for the move by itself.
  expect(Object.keys(world.hmPaths).filter((id) => !used.has(id))).toEqual(['pewter_museum_tree']);
  for (const [id, { hm, lockKo, passKo, placeKo }] of Object.entries(world.hmPaths)) {
    const { nameKo } = db.rules.hms.find((h) => h.id === hm);
    expect([lockKo.includes(nameKo), passKo.startsWith(nameKo), Boolean(placeKo)], id).toEqual([true, true, true]);
  }
});

test('플래시: 조수는 포켓몬 10종을 잡아야 만나 준다', () => {
  const at = { stageId: 'kt02_route_2', completedStages: [...chain.slice(0, chain.indexOf('kt05_vermilion_gym') + 1)], hms: ['cut'], badges: BADGES.slice(0, 3) };
  const door = (n) => getStageGates(db, world, save({ ...at, pokedexCaught: Array.from({ length: n }, (_, i) => String(i + 10)) })).find((g) => g.to === 'krt_flash_aide');
  expect(door(9)).toMatchObject({ unlocked: false, lockReasonKo: '포켓몬 10종을 잡으면 열려요' });
  expect(door(10)).toMatchObject({ unlocked: true, lockReasonKo: null });
});

test('공중날기: 오렌지배지 전에는 배지를 말하고, 얻으면 섬에서도 본토로 난다', () => {
  const at = { hms: ['fly'], visitedFlyIds: ['PALLET_TOWN', 'ONE_ISLAND'], stageId: 'kt12_one_island', completedStages: ['kt12_one_island'] };
  const pages = gameData('kanto_map_info').pages;
  const info = { places: pages.flatMap((p) => p.places.map((e) => ({ ...e, flyable: true }))), terrain: pages.flatMap((p) => p.terrain) };
  expect(flyTo(db, save({ ...at, badges: BADGES.slice(0, 2) }), 'PALLET_TOWN', info)).toMatchObject({ ok: false, reason: '오렌지배지가 있으면 쓸 수 있어요' });
  expect(flyTo(db, save({ ...at, badges: BADGES.slice(0, 3) }), 'PALLET_TOWN', info).ok).toBe(true);
});
