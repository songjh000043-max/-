import { test, expect } from '@playwright/test';
import { gameData } from './games-kit.mjs';

const { stages } = gameData('kanto_story');
const { leads, gifts } = gameData('kanto_world');
const stage = (id) => stages.find((s) => s.id === id);
const slugs = (list) => (list || []).map((i) => i.slug);
const at = (id) => stages.findIndex((s) => s.id === id);

test('맡은 물건은 앞 스테이지에서 받고 전한 뒤에 가방에서 사라진다', () => {
  const chain = [['oaks-parcel', 'kt01_viridian_city', 'kt01_oaks_parcel'], ['gold-teeth', 'kt10_safari_zone', 'kt10_warden'], ['meteorite', 'kt12_celio', 'kt12_two_island_return'],
    ['tri-pass', 'kt12_celio', 'kpg_rainbow_pass'], ['ruby', 'kpg_ruby_path', 'kpg_rainbow_pass'], ['sapphire', 'kpg_rocket_warehouse', 'kpg_celio_sapphire']];
  for (const [slug, from, to] of chain) {
    expect(slugs(stage(from).rewardItems), slug).toContain(slug);
    expect(slugs(stage(to).consumeItems), slug).toContain(slug);
    expect(at(from), slug).toBeLessThan(at(to));
  }
  expect(stages.flatMap((s) => slugs(s.consumeItems)).sort()).toEqual(chain.map((c) => c[0]).sort());
});

test('마요를 지키면 달의돌을, 루비를 전하면 레인보우패스를 받는다', () => {
  expect(stage('kt12_berry_forest').wildBoss).toMatchObject({ key: '97', level: 30 });
  expect(slugs(stage('kt12_two_island_return').rewardItems)).toEqual(['moon-stone']);
  expect(slugs(stage('kpg_rainbow_pass').rewardItems)).toEqual(['rainbow-pass']);
});

test('전설은 다섯 종뿐이고 모두 소문으로 찾아가며 잡을 때까지 남는다', () => {
  const LEGENDS = { krt_articuno: ['144', 50], krt_zapdos: ['145', 50], krt_moltres: ['146', 50], kpg_mewtwo: ['150', 70], kpg_mew: ['151', 30] };
  const found = Object.fromEntries(stages.filter((s) => s.wildBoss?.untilCaught).map((s) => [s.id, [s.wildBoss.key, s.wildBoss.level]]));
  expect(found).toEqual(LEGENDS);
  for (const id of Object.keys(LEGENDS)) expect(leads.find((l) => l.stageId === id), id).toMatchObject({ kind: 'legend', atPlace: true });
  for (const l of leads) for (const k of ['hintKo', 'placeKo', 'lockReasonKo']) expect(l[k], `${l.stageId} ${k}`).toBeTruthy();
});

test('길을 막던 잠만보 둘은 놓치면 다시 만나고 붐볼은 두 번 나온다', () => {
  for (const id of ['krt_snorlax_12', 'krt_snorlax_16']) expect(stage(id).wildBoss).toMatchObject({ key: '143', level: 30, returns: true });
  expect(stage('krt_power_plant').wildBoss).toMatchObject({ key: '101', repeat: 2 });
});

test('격투 도장에서는 고른 한 마리만 받도록 선물마다 조건이 있다', () => {
  const dojo = gifts.filter((g) => g.stageId === 'krt_fighting_dojo');
  expect(dojo.map((g) => [g.key, g.when])).toEqual(['106', '107'].map((k) => [k, { path: 'kanto.dojo', equals: k }]));
});
