/** Johto: one place of the original, one place here. What lies and lives in the places that were split, the doors between them, and the saves from before. No page. */
import { test, expect } from '@playwright/test';
import { createBattle, devWinBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import { claimStageGifts } from '../../public/v2/games/pokemon/engine/gifts.mjs';
import { countFinds } from '../../public/v2/games/pokemon/engine/finds.mjs';
import { peopleAt } from '../../public/v2/games/pokemon/engine/people.mjs';
import { FIRST } from '../../public/v2/games/pokemon/engine/migrate.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { registerRegions } from '../../public/v2/games/pokemon/engine/region.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { advanceStage, getStage, getStageGates, getStageProgressSummary, settleBattleWin, travelThroughGate } from '../../public/v2/games/pokemon/engine/story.mjs';
import { waitingTrainers } from '../../public/v2/games/pokemon/engine/trainers.mjs';
import { gameData } from './games-kit.mjs';

const db = {
  ...Object.fromEntries(['pokedex', 'moves', 'abilities', 'items'].map((name) => [name, gameData(name)])),
  region: gameData('regions').find((r) => r.id === 'johto'), rules: { ...gameData('rules'), ...gameData('johto_rules') },
  story: gameData('johto_story'), world: gameData('johto_world'), mapInfo: gameData('johto_map_info'), rematches: gameData('johto_rematches'),
};
const { world } = db;
const [FRONT, DEEP] = ['jrt_mt_mortar', 'jrt_mt_mortar_deep'];
const copy = (x) => JSON.parse(JSON.stringify(x));
const PROG = { dialogueIdx: 0, afterDialogueIdx: 0, wildWins: 0, wildSteps: 0, trainerIdx: 0, bossDone: false, rivalDone: false, wildBossDone: false, rewardClaimed: false };
const save = (over = {}) => ({
  ...createEmptyRegionState('johto'), started: true, starterKey: '152', starterSlug: 'chikorita', party: [createMon(db, '152', 60)], stageId: 'jh07_route_42',
  badges: db.rules.badges.slice(0, 5).map((b) => b.id), hms: ['surf'], ...over,
});
/** A save as it was before the places were split. */
const old = (over) => normalizeRegionState(copy({ ...save(over), storyRev: 1 }), 'johto');

test('장소마다 제 것만: 도구의 원본 맵은 한 장소에만 있고, 나뉜 곳은 야생도 제 맵의 것이다', () => {
  const at = new Map();
  for (const [place, e] of Object.entries(world.routeItems)) for (const { id } of [...e.field, ...e.hidden]) {
    const map = id.replace(/_[fh]\d+$/, '');
    at.set(map, new Set([...(at.get(map) || []), place]));
  }
  // The well under Mt. Mortar is reached from both sides: by water, and down the waterfall.
  expect([...at].filter(([, places]) => places.size > 1).map(([map, places]) => [map, [...places].sort()])).toEqual([['mt_mortar_b1f', [FRONT, DEEP]]]);
  const lying = (id) => [...new Set(['field', 'hidden'].flatMap((k) => world.routeItems[id]?.[k] || []).map((e) => e.id.replace(/_[fh]\d+$/, '')))].sort();
  const table = Object.fromEntries(['jrt_cliff_edge_gate', 'jrt_route_47', 'jrt_cliff_cave', 'jrt_bellchime_trail', FRONT, DEEP].map((id) => [id, [getStage(db, id).encounters?.src || [], lying(id)]]));
  expect(table).toEqual({
    jrt_cliff_edge_gate: [['D48R0101'], ['cliff_edge_gate']], jrt_route_47: [['R47'], ['route_47']], jrt_cliff_cave: [['D50R0101'], ['cliff_cave']],
    jrt_bellchime_trail: [[], ['bellchime_trail']],
    [FRONT]: [['D38R0101', 'D38R0104'], ['mt_mortar_1f', 'mt_mortar_b1f']], [DEEP]: [['D38R0102', 'D38R0103'], ['mt_mortar_2f', 'mt_mortar_b1f', 'mt_mortar_back']],
  });
  expect(lying('jrt_bell_tower').every((map) => map.startsWith('bell_tower'))).toBe(true);
  // No trainer to beat first where nobody stands.
  for (const [id, e] of Object.entries(world.routeItems)) if (getStage(db, id)?.trainers.length === 0) expect(e.field.filter((x) => x.afterTrainerIdx != null), id).toEqual([]);
});

test('나뉜 곳의 문: 게이트와 동굴, 좁은길, 폭포 앞뒤가 원작 순서대로 이어진다', () => {
  const doors = (id) => world.gates[id].filter((g) => g.kind !== 'story').map((g) => `${g.direction} ${g.to}`);
  expect(doors('jrt_cliff_edge_gate')).toEqual(['east jh06_cianwood_city', 'west jrt_route_47']);
  expect(doors('jrt_route_47')).toEqual(['east jrt_cliff_edge_gate', 'north jrt_route_48', 'forward jrt_cliff_cave']);
  expect(doors('jrt_bellchime_trail')).toEqual(['back jh05_ecruteak_city', 'forward jrt_bell_tower']);
  expect(doors('jrt_tohjo_falls')).toEqual(['west jh01_home_intro', 'east jh11_route_27']);
  expect(doors('jh11_route_27')).toEqual(['west jrt_tohjo_falls', 'east jh11_route_26']);
  // Up the falls only with the machine and all eight badges; down again always.
  const rs = normalizeRegionState(save({ stageId: FRONT, completedStages: ['jh07_route_42'] }), 'johto');
  const up = () => getStageGates(db, world, rs, FRONT).find((g) => g.to === DEEP);
  expect([up().unlocked, up().lockReasonKo]).toEqual([false, world.hmPaths.mt_mortar_falls.lockKo]);
  Object.assign(rs, { hms: ['surf', 'waterfall'], badges: db.rules.badges.map((b) => b.id) });
  expect(travelThroughGate(db, world, rs, DEEP)).toMatchObject({ ok: true });
  expect(getStageGates(db, world, rs, DEEP).map((g) => [g.to, g.unlocked])).toEqual([[FRONT, true]]);
});

test('절구산 안쪽: 네 명을 이기면 배루키를 받고, 입구에는 트레이너가 없다', () => {
  expect(getStage(db, FRONT).trainers).toEqual([]);
  const rs = normalizeRegionState(save({ stageId: DEEP, hms: ['surf', 'waterfall'], badges: db.rules.badges.map((b) => b.id) }), 'johto');
  const met = [];
  for (let i = 0; i < 80 && !rs.completedStages.includes(DEEP); i += 1) {
    const { phase, stage, trainerIdx } = getStageProgressSummary(db, rs);
    if (!['wild', 'trainer'].includes(phase)) { advanceStage(db, rs, null, { world }); continue; }
    const battle = createBattle(db, { regionState: rs, stageId: DEEP, kind: phase, ...(phase === 'wild' ? { wildMon: createMon(db, '74', 14) } : { enemyTrainer: stage.trainers[trainerIdx], trainerIdx }) });
    if (phase === 'trainer') met.push(stage.trainers[trainerIdx].id);
    devWinBattle(db, battle, rs);
    rs.activeBattle = null;
    settleBattleWin(db, rs, battle, { world });
  }
  expect(met).toEqual(['poke_maniac_harrison', 'super_nerd_markus', 'super_nerd_hugh', 'black_belt_kiyo']);
  // Handed over with the last line, once.
  claimStageGifts(db, world, rs);
  expect([rs.giftsClaimed, rs.party.filter((m) => m.key === '236').length]).toEqual([['tyrogue'], 1]);
});

test('불탄탑의 불놀이꾼 둘, 라디오타워 위층 사람들은 원작 자리에 있고, 연결동굴 아래층은 파도타기 뒤다', () => {
  const tower = getStage(db, 'jh05_burned_tower');
  const rs = normalizeRegionState(save({ stageId: tower.id, completedStages: [tower.id] }), 'johto');
  expect(waitingTrainers(db, rs, { stage: tower }).map(({ trainer }) => [trainer.nameKo, trainer.party.map((m) => `${m.key}/${m.level}`).join(' ')])).toEqual([['정덕', '5/18'], ['청명', '109/16 58/17 109/16']]);
  expect(countFinds(world, rs, tower.id, db).items.some((i) => i.id === 'burned_tower_1f_f2')).toBe(true);
  const radio = (at) => peopleAt(db, normalizeRegionState(save({ completedStages: db.story.stages.map((s) => s.id) }), 'johto'), at).map((p) => p.id).filter((id) => /^radio_(sunny_day|powder)$/.test(id));
  expect([radio('goldenrod'), radio('jh08_radio_tower').sort()]).toEqual([[], ['radio_powder', 'radio_sunny_day']]);
  // The strong ones below Union Cave (Lv. 23 and up) come with Surf, so nobody has to beat them with one badge.
  expect(getStage(db, 'jh03_union_cave').extraTrainers.filter((t) => t.hm !== 'surf')).toEqual([]);
  // The notebook of the ruins is handed over once a tablet is solved, not at the first visit.
  expect(getStage(db, 'jrt_ruins_of_alph').dialogues.some((l) => /노트/.test(l.text))).toBe(false);
});

/* ------------------------------------------------------------------ saves from before */

test('새 저장: 만들자마자 다시 열어도, 새 이야기에서 어디까지 갔어도 옮겨지지 않는다', () => {
  // As in the game, where the list is read before the first save: `storyRev` of `regions.json` is the one the saves are moved to.
  registerRegions(gameData('regions'));
  try {
    const fresh = createEmptyRegionState('johto');
    const opened = normalizeRegionState(copy(fresh), 'johto');
    expect([fresh.storyRev, opened.storyRev]).toEqual([db.region.storyRev, db.region.storyRev]);
    for (const [k, v] of Object.entries(copy(fresh))) expect(opened[k], k).toEqual(v);
    expect(normalizeRegionState(copy(opened), 'johto')).toEqual(opened);
    // Places a rumour led straight to: nobody walked the way there, and it is not said they did.
    for (const place of ['jrt_bell_tower', 'jrt_route_47', 'jh11_route_27', FRONT]) {
      const rs = normalizeRegionState(copy(save({ completedStages: [place], stageProgressMemo: { [FRONT]: { ...PROG, wildSteps: 1 } } })), 'johto');
      expect([rs.completedStages, Object.keys(rs.stageProgressMemo), rs.hmPassed], place).toEqual([[place], [FRONT], []]);
    }
  } finally {
    registerRegions([FIRST.region]);
  }
});

test('옛 저장: 지나온 길에 새로 생긴 곳은 이미 지나온 곳이고, 낭떠러지동굴만 새로 남는다', () => {
  for (const [place, before] of [['jrt_bell_tower', 'jrt_bellchime_trail'], ['jrt_route_47', 'jrt_cliff_edge_gate'], ['jh11_route_27', 'jrt_tohjo_falls']]) {
    const ways = { '완료': { completedStages: [place] }, '서 있음': { stageId: place }, '가다 만 곳': { stageProgressMemo: { [place]: { ...PROG, trainerIdx: 1 } } } };
    for (const [how, over] of Object.entries(ways)) {
      const rs = old(over);
      expect([rs.completedStages.includes(before), rs.completedStages.includes('jrt_cliff_cave'), rs.storyRev], `${place} ${how}`).toEqual([true, false, 2]);
      if (how === '서 있음') expect(getStageGates(db, world, rs, place).find((g) => g.to === before).unlocked).toBe(true);
    }
    expect(old({}).completedStages, place).toEqual([]);
  }
  // Already over the falls: no second crossing scene.
  expect([old({ completedStages: ['jh11_route_27'] }).hmPassed, old({ completedStages: ['jh11_route_27', 'jh11_route_26'] }).hmPassed]).toEqual([[], ['tohjo_waterfall']]);
  // Both towers stay climbed.
  const rs = old({ completedStages: ['jrt_bell_tower', 'jh10_kimono_girls'], stageId: 'jrt_bell_tower', stageProgress: { ...PROG, dialogueIdx: 8 }, johto: { cover: '250' } });
  expect(getStageGates(db, world, rs).find((g) => g.to === 'jh10_cover_legend')).toMatchObject({ unlocked: true });
  expect(getStageProgressSummary(db, rs).phase).toBe('complete');
});

test('옛 저장의 절구산: 이긴 데까지 안쪽으로 옮기고, 도구·선물·이긴 기록은 그대로이며, 두 번 불러도 같다', () => {
  const kept = { collectedItems: ['mt_mortar_back_f1', 'mt_mortar_1f_f1'], collectedHiddenItems: ['bellchime_trail_h1', 'cliff_edge_gate_h1'], trainerWins: { poke_maniac_harrison: 0 }, bag: { ether: 3 } };
  const four = { ...PROG, trainerIdx: 4, dialogueIdx: 0, afterDialogueIdx: 7 };
  const line = { ...PROG, trainerIdx: 4, afterDialogueIdx: 3, scenes: { 'trainer:3': 1 } };
  const half = { ...PROG, trainerIdx: 2, wildSteps: 1 };
  const cases = [
    ['완료', { completedStages: [FRONT], metTrainers: { [FRONT]: [0, 1, 2, 3] }, giftsClaimed: ['tyrogue'] }, { stageId: 'jh07_route_42', done: [FRONT, DEEP], met: [0, 1, 2, 3] }],
    ['완료, 서 있음', { completedStages: [FRONT], stageId: FRONT, stageProgress: four, metTrainers: { [FRONT]: [0, 1, 2, 3] } }, { stageId: FRONT, done: [FRONT, DEEP], met: [0, 1, 2, 3] }],
    ['둘을 이기고 서 있음', { stageId: FRONT, stageProgress: half, metTrainers: { [FRONT]: [0, 1] } }, { stageId: DEEP, done: [FRONT], met: [0, 1], trainerIdx: 2 }],
    ['둘을 이기고 떠남', { stageProgressMemo: { [FRONT]: half }, metTrainers: { [FRONT]: [0, 1] } }, { stageId: 'jh07_route_42', done: [FRONT], met: [0, 1], memo: 2 }],
    ['대왕의 말을 듣는 중', { stageId: FRONT, stageProgress: line, metTrainers: { [FRONT]: [0, 1, 2, 3] } }, { stageId: DEEP, done: [FRONT], met: [0, 1, 2, 3], trainerIdx: 4 }],
    ['아무도 못 이김', { stageId: FRONT, stageProgress: { ...PROG, wildSteps: 1, scenes: { x: 1 } }, metTrainers: { [FRONT]: [0] } }, { stageId: FRONT, done: [], met: [0], trainerIdx: 0 }],
    ['가 본 적 없음', {}, { stageId: 'jh07_route_42', done: [] }],
  ];
  for (const [name, over, want] of cases) {
    const rs = old({ ...kept, ...over });
    expect([rs.stageId, rs.completedStages, rs.metTrainers[DEEP], rs.metTrainers[FRONT]], name).toEqual([want.stageId, want.done, want.met, undefined]);
    if (want.trainerIdx != null) expect(rs.stageProgress.trainerIdx, name).toBe(want.trainerIdx);
    expect(rs.stageProgressMemo[DEEP]?.trainerIdx, name).toBe(want.memo);
    expect(rs.stageProgressMemo[FRONT], name).toBeUndefined();
    expect(claimStageGifts(db, world, copy(rs)).map((g) => g.mon.key), `${name} 배루키`).toEqual(rs.completedStages.includes(DEEP) && !over.giftsClaimed ? ['236'] : []);
    for (const k of Object.keys(kept)) expect(rs[k], `${name} ${k}`).toEqual(kept[k]);
    expect(normalizeRegionState(copy(rs), 'johto'), `${name}: 두 번째`).toEqual(rs);
    // Never shut in, even without the machine for the falls.
    expect(getStageGates(db, world, rs).some((g) => g.unlocked), name).toBe(true);
    if (want.stageId === DEEP || want.memo) expect(getStageGates(db, world, rs, FRONT).find((g) => g.to === DEEP).unlocked, name).toBe(true);
  }
});

test('옛 저장의 절구산 배틀: 트레이너와 싸우던 중이면 그 배틀이 안쪽에서 끝난다', () => {
  const { trainers } = getStage(db, DEEP);
  for (const [name, over, idx, rematch] of [['첫 트레이너', { stageProgress: { ...PROG, wildSteps: 2 } }, 0, false], ['재대결', { completedStages: [FRONT], stageProgress: { ...PROG, trainerIdx: 4, afterDialogueIdx: 7 } }, 2, true]]) {
    const before = save({ stageId: FRONT, ...over });
    createBattle(db, { regionState: before, kind: 'trainer', enemyTrainer: trainers[idx], trainerIdx: idx, stageId: FRONT, rematch });
    const rs = old(before);
    expect([rs.stageId, rs.activeBattle.stageId, rs.completedStages.includes(FRONT)], name).toEqual([DEEP, DEEP, true]);
    const battle = rs.activeBattle;
    devWinBattle(db, battle, rs);
    rs.activeBattle = null;
    expect(settleBattleWin(db, rs, battle, { world }).ok, name).toBe(true);
    if (!rematch) expect(rs.stageProgress.trainerIdx, name).toBe(1);
    expect(rs.trainerWins[trainers[idx].id] != null || rs.metTrainers[DEEP].includes(idx), name).toBe(true);
  }
  const wild = save({ stageId: FRONT });
  createBattle(db, { regionState: wild, kind: 'wild', wildMon: createMon(db, '41', 14), stageId: FRONT });
  expect([old(wild).stageId, old(wild).activeBattle.stageId]).toEqual([FRONT, FRONT]);
});
