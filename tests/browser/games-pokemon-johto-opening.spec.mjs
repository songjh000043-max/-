/** Johto's first chapter as data: the name, the first partner, the stolen Pokémon and the first Silver. */
import { test, expect } from '@playwright/test';
import { gameData } from './games-kit.mjs';

const { stages } = gameData('johto_story');
const byId = Object.fromEntries(stages.map((s) => [s.id, s]));
const { species } = gameData('pokedex');
const STARTERS = { chikorita: '152', cyndaquil: '155', totodile: '158' };
const RIVAL = { chikorita: 'cyndaquil', cyndaquil: 'totodile', totodile: 'chikorita' };
const textOf = (list) => list.map((l) => l.text).join('\n');
const slugs = (id) => (byId[id].rewardItems || []).map((r) => `${r.slug}:${r.qty}`);

test('첫 장 여덟 곳이 차례대로 이어지고 이상한알은 받은 만큼 돌려준다', () => {
  expect(stages.filter((s) => s.chapter === 1).map((s) => s.id)).toEqual(['jh01_home_intro', 'jh01_elm_lab', 'jh01_route_29', 'jh01_cherrygrove', 'jh01_mr_pokemon', 'jh01_cherrygrove_rival', 'jh01_lab_theft', 'jh01_catch_lesson']);
  expect(slugs('jh01_elm_lab')).toEqual(['potion:5']);
  expect(slugs('jh01_mr_pokemon')).toEqual(['mystery-egg:1']);
  expect(byId.jh01_lab_theft.consumeItems).toEqual([{ slug: 'mystery-egg', qty: 1 }]);
  expect(slugs('jh01_catch_lesson')).toEqual(['poke-ball:5']);
  expect(byId.jh01_mr_pokemon.dialogues.some((l) => l.healParty)).toBe(true);
});

test('이름 묻기: 성별과 이름은 집에서, 라이벌 이름은 경찰관이 묻고 다시 정할 수 있다', () => {
  const home = byId.jh01_home_intro.dialogues;
  expect(home.slice(0, 2).map((l) => l.ask)).toEqual(['gender', 'playerName']);
  expect(home[2].choices.map((c) => c.back)).toEqual([undefined, 2]);
  const theft = byId.jh01_lab_theft.dialogues;
  const at = theft.findIndex((l) => l.ask === 'rivalName');
  expect(at).toBeGreaterThan(0);
  expect(theft[at + 1].choices.map((c) => c.back)).toEqual([undefined, 1]);
  expect(gameData('johto_world').config.text.introRivalLabelKo).toBe('라이벌의 이름'); // RG-02: without it the box was labelled with the name of the region
  // Nobody says his name before the player gave it.
  const before = ['jh01_home_intro', 'jh01_elm_lab', 'jh01_mr_pokemon', 'jh01_cherrygrove_rival'].map((id) => byId[id]);
  expect(JSON.stringify(before)).not.toContain('{rival}');
  expect(textOf(theft.slice(0, at + 1))).not.toContain('{rival}');
  const asks = stages.flatMap((s) => [...s.dialogues, ...s.afterDialogues]).filter((l) => l.ask).map((l) => l.ask);
  expect(asks).toEqual(['gender', 'playerName', 'rivalName']);
});

test('남녀에 따라 다른 말은 짝이 맞는다: 한쪽만 듣는 장면이 없다', () => {
  const lists = stages.flatMap((s) => [s.dialogues, s.afterDialogues, ...Object.values(s.scenes || {})].map((l) => [s.id, l]));
  const heard = (list, who) => list.filter((l) => l.when?.path !== 'playerGender' || l.when.equals === who).length;
  let pairs = 0;
  for (const [id, list] of lists) {
    const [m, f] = ['male', 'female'].map((who) => list.filter((l) => l.when?.path === 'playerGender' && l.when.equals === who).length);
    expect(m > 0, id).toBe(f > 0);
    expect(heard(list, 'male') > 0, id).toBe(list.some((l) => !l.when || l.when.path !== 'playerGender' || l.when.equals === 'male'));
    pairs += Math.min(m, f);
  }
  expect(pairs).toBeGreaterThan(40);
});

test('첫 실버: 세 갈래 모두 이쪽에 강한 포켓몬이고, 져도 이야기가 이어진다', () => {
  const s = byId.jh01_cherrygrove_rival;
  for (const [mine, key] of Object.entries(STARTERS)) {
    const t = s.starterRival[mine];
    expect([species[key].nameKo.length > 0, t.nameKo, t.party]).toEqual([true, '???', [expect.objectContaining({ key: STARTERS[RIVAL[mine]], level: 5 })]]);
  }
  expect(s.scenes.rivalLost.length).toBeGreaterThan(0);
  expect(textOf(s.scenes.rivalLost)).toBe(textOf(s.scenes.rivalWon));
});
