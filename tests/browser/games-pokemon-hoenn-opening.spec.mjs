/** Hoenn, Wave 2-B: the first hour. Names, the bag of Professor Birch, the first battle and the colour that decides which organisation is met. */
import { test, expect } from '@playwright/test';
import { gameData } from './games-kit.mjs';

const { stages } = gameData('hoenn_story');
const { config } = gameData('hoenn_world');
const stage = (id) => stages.find((s) => s.id === id);

test('첫 장면은 성별·이름·옆집 친구의 이름을 묻고, 다시 정하면 묻던 줄로 돌아간다', () => {
  const { dialogues } = stage('hn01_littleroot_intro');
  expect(dialogues.filter((l) => l.ask).map((l) => l.ask)).toEqual(['gender', 'playerName', 'rivalName']);
  expect(config.intro.fields).toEqual(['gender', 'playerName', 'rivalName']);
  const asked = dialogues.findIndex((l) => l.ask === 'playerName');
  expect(dialogues[asked + 1].choices.map((c) => c.back)).toEqual([undefined, 2]);
  const rival = dialogues.findIndex((l) => l.ask === 'rivalName');
  expect(dialogues[rival + 1].choices.map((c) => c.back)).toEqual([undefined, 1]);
  expect(JSON.stringify(dialogues.slice(0, rival + 1))).not.toContain('{rival}');
});

test('털보박사를 쫓는 포챠나 Lv.2는 잡을 수 없고, 이겨야 이야기가 이어진다', () => {
  expect(stage('hn01_birch_rescue').wildBoss).toMatchObject({ key: '261', level: 2, catchable: false });
});

test('라이벌은 고른 스타팅에 강한 스타팅으로 겨룬다', () => {
  const { starterRival, scenes } = stage('hn01_rival_rt103');
  const first = Object.fromEntries(Object.entries(starterRival).map(([k, r]) => [k, r.party.map((m) => [m.key, m.level])]));
  expect(first).toEqual({ treecko: [['255', 5]], torchic: [['258', 5]], mudkip: [['252', 5]] });
  for (const k of ['rival', 'rivalWon']) expect(scenes[k].length, k).toBeGreaterThan(0);
});

test('뉴스에 나온 옷 색을 한 번 고르면 갈래가 정해지고, 두 갈래에서 같은 것을 묻는다', () => {
  const { variants, mustPlay, rewardItems } = stage('hn01_pokedex');
  expect([variants.by, mustPlay, rewardItems]).toEqual(['variant', true, [{ slug: 'poke-ball', qty: 10 }, { slug: 'exp-share', qty: 1 }]]);
  for (const side of ['ruby', 'sapphire', 'default']) {
    const asked = variants.map[side].dialogues.filter((l) => l.choices);
    expect(asked, side).toHaveLength(1);
    expect(asked[0].choices.map((c) => c.set)).toEqual(['ruby', 'sapphire'].map((value) => ({ path: 'variant', value })));
  }
  const after = (side) => variants.map[side].dialogues.map((l) => l.text).join('\n');
  expect([after('ruby').includes('붉은 옷의 무리는'), after('sapphire').includes('푸른 옷의 무리는')]).toEqual([true, true]);
});

test('민진은 랄토스를 잡고, 등화숲의 연구원은 다친 포켓몬을 정말로 회복시킨다', () => {
  expect(stage('hn02_wally_catch').dialogues.some((l) => l.text.includes('랄토스'))).toBe(true);
  const { variants } = stage('hn02_woods_grunt');
  for (const side of ['ruby', 'sapphire']) expect(variants.map[side].afterDialogues.filter((l) => l.healParty).map((l) => l.healBy), side).toEqual(['데봉 연구원']);
});
