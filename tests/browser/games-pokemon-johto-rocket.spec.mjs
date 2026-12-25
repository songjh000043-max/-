/** Team Rocket in Johto: the well, the hideout, the Radio Tower with the choice of the wing, and Giovanni. */
import { test, expect } from '@playwright/test';
import { gameData } from './games-kit.mjs';

const { stages } = gameData('johto_story');
const byId = Object.fromEntries(stages.map((s) => [s.id, s]));
const items = gameData('items');
const ids = (s) => s.trainers.map((t) => t.id);
const slugs = (list) => (list || []).map((r) => r.slug);

test('간부 넷과 비주기가 원작 차례대로 나온다', () => {
  const { jh03_slowpoke_well: well, jh07_rocket_hideout: hideout, jh08_radio_tower: tower, jh08_underground: under, jh08_radio_tower_top: top, jpg_giovanni: past } = byId;
  expect([well.boss.id, hideout.boss.id, tower.boss.id, top.boss.id, past.boss.id]).toEqual(['rocket_proton_slowpoke_well', 'rocket_ariana_hideout', 'rocket_petrel_radio', 'rocket_archer_radio', 'rocket_giovanni']);
  expect([well.trainers.length, hideout.trainers.length, under.trainers.length, tower.trainers.length, top.trainers.length]).toEqual([3, 13, 9, 10, 4]);
  expect(ids(hideout).at(-1)).toBe('rocket_petrel_hideout');
  expect(ids(top).slice(-2)).toEqual(['rocket_proton_radio', 'rocket_ariana_radio']);
  expect([under.rivalFirst, Boolean(under.starterRival)]).toEqual([true, true]);
  for (const s of [well, hideout, tower, top, past]) expect(s.boss.isSpecialTrainer, s.id).toBe(true);
});

test('분노의 호수와 아지트: 갸라도스는 늘 빨간색이고 붐볼은 세 번, 목호가 곁에서 걷는다', () => {
  expect(byId.jh07_lake_of_rage.wildBoss).toMatchObject({ key: '130', level: 30, shiny: true, catchable: true });
  expect(slugs(byId.jh07_lake_of_rage.rewardItems)).toEqual(['red-scale']);
  expect(byId.jh07_rocket_hideout.wildBoss).toMatchObject({ key: '101', level: 23, repeat: 3 });
  expect(byId.jh07_rocket_hideout.partner.nameKo).toBe('목호');
});

test('열쇠는 쓰이기 전에 받는다: 지하의열쇠 → 카드키', () => {
  expect(slugs(byId.jh08_radio_tower.rewardItems)).toEqual(['basement-key']);
  expect(byId.jh08_radio_tower.nextStageId).toBe('jh08_underground');
  expect(slugs(byId.jh08_underground.rewardItems)).toEqual(['card-key']);
  expect(byId.jh08_underground.nextStageId).toBe('jh08_radio_tower_top');
});

test('날개 고르기: 두 날개를 한 번씩 확인하고, 고른 값마다 이야기와 보상이 갈린다', () => {
  const top = byId.jh08_radio_tower_top;
  const asks = top.afterDialogues.filter((l) => l.choices);
  expect(asks.map((l) => l.choices.map((c) => c.set?.value ?? c.back ?? null))).toEqual([['250', null], ['249', 1]]);
  expect(asks[1].when).toEqual({ path: 'johto.cover', not: '250' });
  expect(stages.flatMap((s) => [...s.dialogues, ...s.afterDialogues]).flatMap((l) => l.choices || []).filter((c) => c.set?.path === 'johto.cover').length).toBe(2);
  const told = (cover) => top.afterDialogues.filter((l) => l.when?.equals === cover).map((l) => l.text).join('');
  expect([told('250').includes('무지갯빛날개'), told('250').includes('은빛날개')]).toEqual([true, false]);
  expect([told('249').includes('은빛날개'), told('249').includes('무지갯빛날개')]).toEqual([true, false]);
  const gets = (id) => ['250', '249'].map((c) => slugs(byId[id].variants.map[c].rewardItems)[0]);
  expect([gets('jh08_radio_tower_top'), gets('jh10_kimono_girls'), gets('jpg_second_feather')]).toEqual([['rainbow-wing', 'silver-wing'], ['clear-bell', 'tidal-bell'], ['silver-wing', 'rainbow-wing']]);
  for (const s of stages.filter((x) => x.variants)) {
    expect(s.variants.by, s.id).toBe('johto.cover');
    expect(Object.keys(s.variants.map).sort(), s.id).toEqual(['249', '250', 'default']);
  }
  expect(['rainbow-wing', 'silver-wing', 'clear-bell', 'tidal-bell'].filter((slug) => !items[slug])).toEqual([]);
});

test('시간여행: 3년 전 → 동성폭포 → 지금의 사당', () => {
  const { dialogues, scenes, afterDialogues } = byId.jpg_giovanni;
  const cuts = [...dialogues, ...scenes.boss, ...afterDialogues].map((l) => l.sceneCut?.split('\n')[1]).filter(Boolean);
  expect(cuts).toEqual(['숲의 사당', '22번도로', '안쪽 방', '지금의 사당']);
});
