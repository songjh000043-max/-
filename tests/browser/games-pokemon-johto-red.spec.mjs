/** Red on the summit of Mt. Silver: his team, his silence, and what waits after him. */
import { test, expect } from '@playwright/test';
import { gameData } from './games-kit.mjs';

const { stages } = gameData('johto_story');
const byId = Object.fromEntries(stages.map((s) => [s.id, s]));
const { gifts, people } = gameData('johto_world');
const red = byId.jpg_red;

test('레드의 팀은 원작의 여섯 마리 그대로다', () => {
  expect(red.boss).toMatchObject({ id: 'trainer_red', nameKo: '레드', role: 'champion', prizeMult: 50, isSpecialTrainer: true, healItems: Array(4).fill('full-restore') });
  expect(red.boss.party.map((p) => [p.key, p.level])).toEqual([['25', 88], ['131', 80], ['143', 82], ['3', 84], ['6', 84], ['9', 84]]);
  expect(red.boss.party[0]).toMatchObject({ heldItem: 'light-ball', moves: ['volt-tackle', 'iron-tail', 'quick-attack', 'thunderbolt'] });
  expect(red.boss.party.every((p) => p.moves.length === 4)).toBe(true);
  expect(red.weather).toBe('hail');
});

test('레드는 말하지 않는다: 어디에서나 「……」뿐이다', () => {
  const { intro, outro, rematchLineKo } = red.boss;
  expect([intro, outro, rematchLineKo]).toEqual(['……', '……', '……']);
  const said = [...red.dialogues, ...red.afterDialogues, ...Object.values(red.scenes || {}).flat()].filter((l) => l.nameKo === '레드');
  expect(said.length).toBeGreaterThan(0);
  expect(new Set(said.map((l) => l.text))).toEqual(new Set(['……']));
});

test('은빛산으로 가는 길: 도장 → 리그 재도전 → 오박사의 허락 → 28번도로 → 정상', () => {
  const road = [];
  for (let s = byId.jpg_home; s; s = byId[s.nextStageId]) road.push(s.id);
  expect(road).toEqual(['jpg_home', 'jpg_dojo', 'jpg_league_rematch', 'jpg_oak_silver', 'jpg_route_28', 'jpg_mt_silver', 'jpg_mt_silver_cave', 'jpg_red']);
  expect(byId.jpg_oak_silver.unlockHm).toBe('rock-climb');
  expect(gifts.filter((g) => g.after === 'jpg_red').map((g) => g.key)).toEqual(['1', '4', '7']);
});

test('관동의 첫 포켓몬은 레드 전까지 손에 들어오지 않는다: 야생·선물·교환 어디에도 없다', () => {
  const start = (key) => Number(key) < 10;
  expect(stages.filter((s) => start(s.wildBoss?.key) || (s.roamers || []).some((r) => start(r.key))).map((s) => s.id)).toEqual([]);
  expect(people.filter((p) => p.give && start(p.give.key)).map((p) => p.id)).toEqual([]);
  expect(gifts.filter((g) => start(g.key) && g.after !== 'jpg_red').map((g) => g.id)).toEqual([]);
});
