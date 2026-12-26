import { test, expect } from '@playwright/test';
import { gameData } from './games-kit.mjs';

const { stages } = gameData('kanto_story');
const stage = (id) => stages.find((s) => s.id === id);
const slugs = (list) => (list || []).map((i) => i.slug);
const at = (id) => stages.findIndex((s) => s.id === id);

test('비주기는 아지트, 실프주식회사, 상록체육관에서 차례로 강해진다', () => {
  const top = ['kt07_rocket_hideout', 'kt09_silph_co_top', 'kt13_viridian_gym'].map((id) => stage(id).boss);
  expect(top.map((b) => b.nameKo)).toEqual(['비주기', '비주기', '비주기']);
  expect(top.map((b) => Math.max(...b.party.map((m) => m.level)))).toEqual([29, 41, 50]);
});

test('실프스코프를 얻은 뒤에 유령의 정체를 밝히고 등나무노인에게 피리를 받는다', () => {
  expect(slugs(stage('kt07_rocket_hideout').rewardItems)).toEqual(['lift-key', 'silph-scope']);
  expect(at('kt07_rocket_hideout')).toBeLessThan(at('kt08_pokemon_tower_top'));
  const { wildBoss, scenes, afterDialogues } = stage('kt08_pokemon_tower_top');
  expect(wildBoss).toMatchObject({ key: '105', level: 30, catchable: false });
  expect(scenes.wildBoss.at(-1).text).toContain('실프스코프');
  expect(afterDialogues.some((l) => l.speaker === 'fuji' && l.sceneCut)).toBe(true);
  expect(slugs(stage('kt08_mr_fuji').rewardItems)).toEqual(['poke-flute']);
});

test('실프주식회사에서 카드키를 찾고 사장에게 마스터볼을 받는다', () => {
  expect(slugs(stage('kt09_silph_co').rewardItems)).toEqual(['card-key']);
  expect(slugs(stage('kt09_silph_co_top').rewardItems)).toEqual(['master-ball']);
});

test('화석을 노리던 만청과 창고의 스미오는 원작 팀으로 막아선다', () => {
  expect(stage('kt03_mt_moon').boss.party.map((m) => [m.key, m.level])).toEqual([['88', 12], ['100', 12], ['109', 12]]);
  const gideon = stage('kpg_rocket_warehouse');
  expect(gideon.boss.party.map((m) => m.key)).toEqual(['100', '101', '81', '82', '137']);
  expect(slugs(gideon.rewardItems)).toEqual(['sapphire']);
});
