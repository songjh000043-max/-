/** Kanto, Wave 2-A: the ghosts of the Pokémon Tower, the two sleeping Snorlax, the five legends and the rules the region's data asks for by name. */
import { test, expect } from '@playwright/test';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { ownOf, regionRule } from '../../public/v2/games/pokemon/engine/region.mjs';
import { isLeagueStronger } from '../../public/v2/games/pokemon/engine/trainers.mjs';
import { gameData } from './games-kit.mjs';

const db = {
  ...Object.fromEntries(['pokedex', 'moves', 'abilities', 'items'].map((name) => [name, gameData(name)])),
  region: gameData('regions').find((r) => r.id === 'kanto'), rules: { ...gameData('rules'), ...gameData('kanto_rules') },
  story: gameData('kanto_story'), world: gameData('kanto_world'),
};
const { world } = db;
const BADGES = db.rules.badges.map((b) => b.id);
const HMS = db.rules.hms.map((h) => h.id);
const DEX150 = Array.from({ length: 150 }, (_, i) => String(i + 1));
const HUB = { dialogueIdx: 999, afterDialogueIdx: 999, trainerIdx: 999, bossDone: true, rivalDone: true, wildBossDone: true };
const chain = [];
for (let s = db.story.stages[0]; s; s = story.getStage(db, s.nextStageId)) chain.push(s.id);
const upTo = (id) => chain.slice(0, chain.indexOf(id) + 1);
const save = (over = {}) => normalizeRegionState({
  ...createEmptyRegionState('kanto'), started: true, playerName: '레드', starterKey: '1', starterSlug: 'bulbasaur', party: [createMon(db, '1', 50)], hms: HMS, badges: BADGES, stageProgress: { ...HUB }, ...over,
}, 'kanto');
const door = (rs, to, land = db) => story.getStageGates(land, land.world, rs).find((g) => g.to === to);
/** The data with stage `id` changed: the battles themselves are written by the next part of the wave. */
const withStage = (id, over) => ({ ...db, story: { ...db.story, stages: db.story.stages.map((s) => (s.id === id ? { ...s, ...over } : s)) } });

test('포켓몬타워: 실프스코프가 없으면 야생이 유령으로 보이고, 있으면 그대로 보인다', () => {
  const grass = { encounters: { pool: [{ key: '92', minLv: 15, maxLv: 15, rate: 100 }] } };
  for (const [id, veiled] of [['kt06_pokemon_tower', true], ['kt08_pokemon_tower_top', true], ['kt07_route_8', false]]) {
    const land = withStage(id, grass);
    const stage = story.getStage(land, id);
    const blind = story.findWild(land, stage, save({ stageId: id }), { rng: () => 0.5 });
    expect(blind.mon.key).toBe('92');
    expect(blind.disguise, id).toEqual(veiled ? { as: 'ghost', holdKo: '실프스코프가 있어야 해요' } : undefined);
    expect(story.findWild(land, stage, save({ stageId: id, bag: { 'silph-scope': 1 } }), { rng: () => 0.5 }).disguise, id).toBeUndefined();
  }
  const tower = (bag) => door(save({ stageId: 'kt06_pokemon_tower', completedStages: upTo('kt07_rocket_hideout'), badges: BADGES.slice(0, 4), bag }), 'kt08_pokemon_tower_top');
  expect([tower({}).unlocked, tower({ 'silph-scope': 1 }).unlocked]).toEqual([false, true]);
});

test('잠만보 두 마리: 포켓몬피리로 깨우고, 놓친 잠만보는 챔피언이 된 뒤 그 자리에 다시 선다', () => {
  const boss = { key: '143', level: 30, returns: true };
  for (const [road, id] of [['krt_route_12', 'krt_snorlax_12'], ['kt10_route_16', 'krt_snorlax_16']]) {
    const land = withStage(id, { wildBoss: boss });
    const at = (over) => door(save({ stageId: road, completedStages: [...upTo('kt08_mr_fuji'), road], ...over }), id, land);
    expect(at({}), id).toMatchObject({ unlocked: false, lockReasonKo: '포켓몬피리가 필요해요' });
    expect(at({ bag: { 'poke-flute': 1 } }).unlocked, id).toBe(true);
    const beaten = { bag: { 'poke-flute': 1 }, completedStages: [...upTo('kt08_mr_fuji'), road, id] };
    expect(at(beaten), id).toBeUndefined();
    expect(at({ ...beaten, championCleared: true })?.unlocked, id).toBe(true);
    expect(at({ ...beaten, championCleared: true, pokedexCaught: ['143'] }), id).toBeUndefined();
  }
});

test('전설 네 마리: 그 장소를 다 걸은 뒤에만 앞에 서고, 뮤츠는 니시키의 부탁 뒤다', () => {
  for (const [place, id, hm] of [['krt_power_plant', 'krt_zapdos'], ['kt11_seafoam_islands', 'krt_articuno', 'strength'], ['krt_mt_ember', 'krt_moltres', 'strength'], ['kpg_cerulean_cave', 'kpg_mewtwo', 'surf']]) {
    const before = chain.filter((x) => x !== place);
    const early = chain.includes(place) ? upTo(place) : chain;
    const at = (over) => door(save({ stageId: place, championCleared: true, completedStages: before, ...over }), id);
    // Still being walked: something is left to hear there.
    const busy = withStage(place, { dialogues: [{ speakerKo: '', textKo: '가' }, { speakerKo: '', textKo: '나' }] });
    expect(door(save({ stageId: place, championCleared: true, completedStages: early.filter((x) => x !== place), stageProgress: { dialogueIdx: 0 } }), id, busy), `${id} 먼저`).toMatchObject({ unlocked: false, lockReasonKo: expect.stringMatching(/열려요$/) });
    expect(at({ completedStages: [...before, place] }), id).toMatchObject({ unlocked: true });
    if (hm) expect(at({ completedStages: [...before, place], badges: BADGES.slice(0, 3) }).unlocked, `${id} 배지`).toBe(false);
    // Beaten is not caught: it waits there until it is.
    const key = story.getStage(db, id).wildBoss.key;
    expect(at({ completedStages: [...before, place, id] }), `${id} 놓친 뒤`).toMatchObject({ unlocked: true });
    expect(at({ completedStages: [...before, place, id], pokedexCaught: [key] }), `${id} 뒤`).toBeUndefined();
    expect(world.sceneOf[id] || place, id).toBe(place);
  }
  const city = (done) => door(save({ stageId: 'kt04_cerulean_city', championCleared: true, completedStages: done }), 'kpg_cerulean_cave');
  expect(city(upTo('kpg_rocket_warehouse'))).toMatchObject({ unlocked: false, lockReasonKo: '니시키의 부탁을 마치면 열려요' });
  expect(city(upTo('kpg_celio_sapphire')).unlocked).toBe(true);
});

test('뮤: 150종을 잡고, 강화 리그를 이기고, 저택 일지 네 권을 읽어야 한다. 셋 중 하나라도 빠지면 닫힌다', () => {
  const all = { pokedexCaught: DEX150, leagueStrongWins: 1, kanto: { diaries: ['diary_1', 'diary_2', 'diary_3', 'diary_4'] } };
  const ready = (over) => regionRule(db, save({ ...all, ...over }), 'mewReady');
  expect(ready({})).toBe(true);
  expect([ready({ pokedexCaught: DEX150.slice(1) }), ready({ leagueStrongWins: 0 }), ready({ kanto: { diaries: ['diary_1', 'diary_2', 'diary_3'] } })]).toEqual([false, false, false]);

  const rs = save({ stageId: 'kt11_pokemon_mansion', championCleared: true, completedStages: chain, pokedexCaught: DEX150.slice(1), leagueStrongWins: 1 });
  expect(door(rs, 'kpg_mansion_journal')).toMatchObject({ unlocked: false, lockReasonKo: '관동도감 150종을 모두 잡으면 열려요' });
  rs.pokedexCaught = [...DEX150];
  expect(door(rs, 'kpg_mansion_journal').unlocked).toBe(true);
  expect(door(rs, 'kpg_mew')).toMatchObject({ unlocked: false, lockReasonKo: '저택의 일지 네 장을 모두 읽으면 열려요' });
  // What the last page does is named by the data (`config.onClear`): a diary read in the story already counts, none twice.
  expect(world.config.onClear.kpg_mansion_journal).toBe('readDiaries');
  rs.kanto = { diaries: ['diary_2'] };
  ownOf(db).onClear.readDiaries(db, rs);
  ownOf(db).onClear.readDiaries(db, rs);
  expect(rs.kanto.diaries).toEqual(all.kanto.diaries);
  rs.completedStages.push('kpg_mansion_journal');
  expect(door(rs, 'kpg_mew').unlocked).toBe(true);
  rs.leagueStrongWins = 0;
  expect(door(rs, 'kpg_mew').unlocked).toBe(false);
});

test('강화 리그는 사파이어를 건넨 뒤부터, 카드 별의 조건은 저장에서만 읽는다', () => {
  const after = db.world.config.leagueStrongerAfter;
  expect([isLeagueStronger(save({ completedStages: [] }), db), isLeagueStronger(save({ completedStages: [after] }), db)]).toEqual([false, true]);
  const rule = (name, over) => regionRule(db, save(over), name);
  expect([rule('leagueRematch', {}), rule('leagueRematch', { leagueStrongWins: 1 })]).toEqual([false, true]);
  const tower = (clears) => regionRule(db, { trainerTower: { clears } }, 'towerCleared');
  expect([tower({ single: 1, knockout: 0 }), tower({ single: 1, knockout: 2 }), regionRule(db, {}, 'towerCleared')]).toEqual([false, true, false]);
  const chambers = db.story.stages.filter((s) => /_chamber$/.test(s.id));
  expect(chambers.length).toBe(7);
  const land = { ...db, story: { ...db.story, stages: db.story.stages.map((s) => (chambers.includes(s) ? { ...s, encounters: { pool: [{ key: '201', minLv: 25, maxLv: 25, rate: 100, looks: [`l${chambers.indexOf(s)}`] }] } } : s)) } };
  const met = (n) => regionRule(land, { looksSeen: { 201: Array.from({ length: n }, (_, i) => `l${i}`) } }, 'unownChambers');
  expect([met(6), met(7)]).toEqual([false, true]);
});
