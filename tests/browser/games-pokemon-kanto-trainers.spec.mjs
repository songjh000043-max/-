/** Kanto, Wave 2-C: the 429 trainers of its roads, caves and halls, and those who answer the Vs. Seeker. Data against the engine that reads it; no page. */
import { test, expect } from '@playwright/test';
import { existsSync } from 'node:fs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { getRematchableTrainers, trainerScene } from '../../public/v2/games/pokemon/engine/story.mjs';
import { mustCount, rematchTeam } from '../../public/v2/games/pokemon/engine/trainers.mjs';
import { gameData } from './games-kit.mjs';

const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items', 'rules'].map((name) => [name, gameData(name)]));
const story = gameData('kanto_story');
const rematches = gameData('kanto_rematches');
const db = { ...shared, region: gameData('regions').find((r) => r.id === 'kanto'), rules: { ...shared.rules, ...gameData('kanto_rules') }, story, world: gameData('kanto_world'), rematches };
const stage = (id) => story.stages.find((s) => s.id === id);
/** Three of the 429 are the bosses of their story and stand there only once. */
const TOLD = ['super_nerd_miguel', 'black_belt_koichi', 'scientist_gideon'];
const all = story.stages.flatMap((s) => [...s.trainers, ...(s.extraTrainers || []), ...(TOLD.includes(s.boss?.id) ? [{ ...s.boss, jobKo: s.boss.titleKo, noRematch: true }] : [])].map((t) => ({ ...t, at: s })));
const byId = new Map(all.map((t) => [t.id, t]));
const extras = story.stages.flatMap((s) => (s.extraTrainers || []).map((t) => [s.id, t.id, t.hm]));
const hmIds = db.rules.hms.map((h) => h.id);
const asset = (path) => existsSync(new URL(`../../public/v2/games/pokemon/assets/${path}`, import.meta.url));

/** What is wrong with a team: species, level, moves, held item. */
function teamFaults(name, party) {
  const bad = [];
  if (!(party.length >= 1 && party.length <= 6)) bad.push(`${name}: ${party.length}마리`);
  party.forEach((m, i) => {
    const at = `${name} ${i + 1}`;
    if (!shared.pokedex.species[m.key]) bad.push(`${at}: 없는 종 ${m.key}`);
    if (!(m.level >= 1 && m.level <= 100)) bad.push(`${at}: 레벨 ${m.level}`);
    if (m.moves && !(m.moves.length >= 1 && m.moves.length <= 4 && m.moves.every((x) => shared.moves[x]))) bad.push(`${at}: 기술 ${m.moves}`);
    if (m.heldItem && !shared.items[m.heldItem]) bad.push(`${at}: 도구 ${m.heldItem}`);
  });
  return bad;
}

test('일반 트레이너 429명: 이름·직업·그림·팀이 온전하고 한 번씩만 나온다', () => {
  expect([all.length, byId.size]).toEqual([429, 429]);
  const bad = all.flatMap((t) => [
    ...(t.nameKo && t.jobKo && t.role === 'trainer' && t.prizeMult >= 1 ? [] : [`${t.id}: 빈칸`]),
    ...(asset(t.sprite) ? [] : [`${t.id}: ${t.sprite}`]),
    ...((t.healItems || []).filter((x) => !shared.items[x]).map((x) => `${t.id}: ${x}`)),
    ...teamFaults(t.id, t.party),
  ]);
  expect(bad).toEqual([]);
  for (const t of all) for (const m of t.party) expect(createMon(db, m.key, m.level, { moves: m.moves }).moves.length, t.id).toBeGreaterThan(0);
});

test('대사 세 줄: 비지 않고 56자 이하, 괄호 조사와 남은 표시가 없다', () => {
  const bad = [];
  for (const t of all) for (const key of ['intro', 'outro', 'rematchLineKo']) {
    const text = (t[key] || '').replace(/\{(player|rival)\}/g, '○○○');
    if (!text.trim() || text.length > 56 || /[{}]|\((이|가|을|를|은|는|과|와)\)/.test(text)) bad.push(`${t.id} ${key}: ${text}`);
  }
  expect(bad).toEqual([]);
});

test('더블 14팀은 이어지는 1:1: 두 사람이 한 이름으로 서고 더블 표시가 없다', () => {
  const pairs = all.filter((t) => t.nameKo.includes('&'));
  expect(pairs).toHaveLength(14);
  expect(pairs.filter((t) => t.party.length !== 2).map((t) => t.id)).toEqual([]);
  expect(all.filter((t) => 'double' in t || 'tag' in t || t.withIds).map((t) => t.id)).toEqual([]);
  expect(all.filter((t) => /로켓단 조무래기/.test(t.nameKo) && t.titleKo).map((t) => t.id)).toEqual([]); // nameless, and said once
});

test('물 위에는 헤엄치거나 낚시하는 사람만 선다', () => {
  const bad = all.filter((t) => /water/.test(trainerScene(t.at, t).enemyGround) && !/swimmer|tuber|sailor|fisher/.test(t.sprite));
  expect(bad.map((t) => t.id)).toEqual([]);
  expect(all.filter((t) => t.bg && ![t.bg, t.enemyGround, t.playerGround].every((x) => x && asset(x))).map((t) => t.id)).toEqual([]);
});

test('물·나무·바위 너머의 15명은 조건이 붙어 길을 막지 않는다', () => {
  expect(extras).toHaveLength(15);
  expect(extras.filter(([, , hm]) => !hmIds.includes(hm))).toEqual([]);
  expect(story.stages.flatMap((s) => s.trainers).filter((t) => t.hm).map((t) => t.id), '`trainers`의 hm은 읽히지 않는다').toEqual([]);
  expect(extras.map(([, id, hm]) => `${id} ${hm}`).sort()).toEqual([
    'aroma_lady_rose surf', 'camper_justin cut', 'crush_girl_jocelyn strength', 'crush_kin_ron_mya cut', 'lass_crissy surf', 'picnicker_becky cut', 'picnicker_celia cut',
    'pkmn_ranger_beth strength', 'pkmn_ranger_logan strength', 'pokemaniac_mark surf', 'swimmer_female_denise surf', 'swimmer_female_tisha surf', 'swimmer_male_samir surf',
    'twins_miu_mia surf', 'young_couple_lea_jed cut']);
  const rs = { stageId: 'krt_route_15', stageProgress: { trainerIdx: 0 }, completedStages: [], trainerWins: {}, hms: [], bag: {} };
  expect(mustCount(db, rs, stage('krt_route_15')).total).toBe(8); // three of the eleven stand behind trees
  expect(mustCount(db, { ...rs, stageId: 'krt_mt_ember' }, stage('krt_mt_ember')).total).toBe(0);
});

test('이야기의 차례: 포켓몬타워 7층은 꼭대기 장면, 마지막 사람은 마지막에', () => {
  const ids = (id) => stage(id).trainers.map((t) => t.id);
  expect([ids('kt06_pokemon_tower').length, ids('kt08_pokemon_tower_top').length]).toEqual([13, 3]);
  expect([ids('kt09_silph_co').length, ids('kt09_silph_co_top').length]).toEqual([28, 2]);
  expect(ids('kt05_ss_anne')).toHaveLength(16);
  expect(['kt04_route_24', 'kpg_lost_cave', 'kt12_three_island'].map((id) => ids(id).at(-1))).toEqual(['team_rocket_grunt_6', 'lady_selphy', 'cue_ball_paxton']);
  expect(['kt03_mt_moon', 'krt_fighting_dojo', 'kpg_rocket_warehouse'].map((id) => stage(id).boss.id)).toEqual(TOLD);
  expect(story.stages.flatMap((s) => s.trainers.filter((t) => t.id === s.boss?.id).map((t) => t.id)), '보스가 길에 또 서지 않는다').toEqual([]);
  // The words before a trainer stand before the one they are about.
  expect([stage('kt04_route_24').trainers[6].id, Object.keys(stage('kt04_route_24').scenes)]).toEqual(['team_rocket_grunt_6', ['trainer:6']]);
  expect(Object.keys(stage('kpg_rocket_warehouse').scenes)).toContain('trainer:4');
});

test('배틀서처에 응하는 221명 = 싱글 208 + 더블 13, 강한 팀은 85명 130팀', () => {
  const answer = all.filter((t) => !t.noRematch);
  expect([answer.length, answer.filter((t) => t.nameKo.includes('&')).length]).toEqual([221, 13]);
  expect(answer.filter((t) => ['gym', 'league', 'rocket'].includes(t.at.type)).map((t) => `${t.at.id} ${t.id}`).filter((x) => !x.startsWith('kpg_five_isle_meadow'))).toEqual([]);
  const teams = Object.entries(rematches.trainers);
  expect([teams.length, teams.flatMap(([, v]) => v).filter(Boolean).length]).toEqual([85, 130]);
  const bad = [];
  for (const [id, tiers] of teams) {
    if (!byId.has(id) || byId.get(id).noRematch) bad.push(`${id}: 응하지 않는 사람`);
    if (tiers.length > 5 || !tiers.at(-1)) bad.push(`${id}: 단계 ${tiers.length}`);
    let top = Math.max(...byId.get(id).party.map((m) => m.level));
    tiers.forEach((team, i) => {
      if (!team) return;
      bad.push(...teamFaults(`${id} ${i + 1}단계`, team.party));
      const now = Math.max(...team.party.map((m) => m.level));
      if (now <= top) bad.push(`${id} ${i + 1}단계: Lv.${top} → ${now}`);
      top = now;
    });
  }
  expect(bad).toEqual([]);
});

test('엔진: 이긴 사람만 다시 겨루고, 빈 단계에서는 바로 아래 팀이 나온다', () => {
  const road = stage('kt03_route_3');
  const rs = { stageId: road.id, stageProgress: { trainerIdx: 0 }, completedStages: [road.id], metTrainers: { [road.id]: road.trainers.map((_, i) => i) }, trainerWins: {}, bag: {}, hms: [] };
  expect(getRematchableTrainers(db, rs, road.id)).toHaveLength(8);
  const hall = stage('kt02_pewter_gym');
  expect(getRematchableTrainers(db, { ...rs, stageId: hall.id, completedStages: [hall.id], metTrainers: { [hall.id]: [0] } }, hall.id)).toEqual([]);
  const ben = byId.get('youngster_ben');
  const steps = (n) => ({ ...db, world: { ...db.world, config: { ...db.world.config, seekerSteps: Array.from({ length: n }, () => ({ whenKo: '', item: 'vs-seeker' })) } } });
  const at = (level, won) => rematchTeam(steps(level), { bag: { 'vs-seeker': 1 }, trainerWins: { youngster_ben: won }, completedStages: [] }, ben);
  expect([at(1, 0).tier, at(2, 1).tier, at(3, 1).tier, at(5, 3).tier]).toEqual([1, 1, 3, 4]);
  expect(at(3, 1).trainer.party.map((m) => [m.key, m.level])).toEqual([['20', 28], ['23', 28]]);
});

test('강화 리그: 사천왕 넷과 스타팅 셋에 맞춘 그린, 기술 넷씩', () => {
  const { champion_green: green, ...four } = rematches.league;
  expect(Object.keys(four)).toEqual(['elite_four_lorelei', 'elite_four_bruno', 'elite_four_agatha', 'elite_four_lance']);
  expect(Object.keys(green.partyByStarter)).toEqual(['bulbasaur', 'charmander', 'squirtle']);
  const teams = [...Object.entries(four).map(([id, t]) => [id, t.party]), ...Object.entries(green.partyByStarter)];
  expect(teams.flatMap(([id, party]) => teamFaults(id, party))).toEqual([]);
  expect(teams.flatMap(([id, party]) => party.filter((m) => m.moves?.length !== 4).map((m) => `${id} ${m.key}`))).toEqual([]);
  // His last one beats the starter the player chose.
  expect(Object.values(green.partyByStarter).map((p) => p.at(-1).key)).toEqual(['6', '9', '3']);
  expect([...Object.values(four), green].map((t) => t.healItems.length)).toEqual([2, 2, 2, 2, 4]);
});
