/** From the eighth badge to the Hall of Fame and the legends after it: three starters times two wings must all get through. */
import { test, expect } from '@playwright/test';
import { gameData } from './games-kit.mjs';

const { stages } = gameData('johto_story');
const byId = Object.fromEntries(stages.map((s) => [s.id, s]));
const { species } = gameData('pokedex');
const { leads } = gameData('johto_world');
/** A stage as this save sees it. */
const seen = (id, cover) => ({ ...byId[id], ...(byId[id].variants?.map[cover] || {}) });
const heard = (list, cover) => (list || []).filter((l) => l.when?.path !== 'johto.cover' || ('equals' in l.when ? l.when.equals === cover : l.when.not !== cover));

test('용의 굴: 다섯 물음에 답해야 여덟 번째 배지를 받는다', () => {
  const den = byId.jh09_dragons_den;
  const quiz = den.afterDialogues.filter((l) => l.choices);
  expect(quiz.map((l) => l.choices.map((c) => (c.retry ? '×' : c.label)))).toEqual([['동료', '×', '친구'], ['작전', '육성', '×'], ['×', '강한 사람', '누구든지'], ['애정', '×', '지식'], ['×', '어느 쪽이든', '×']]);
  expect(den.unlockBadge).toBe(8);
});

test('전통무용수 다섯은 회복 없이 이어지고 두 번째부터 앞말이 있다', () => {
  const { trainers, boss, scenes } = byId.jh10_kimono_girls;
  expect([...trainers, boss].map((t) => [t.nameKo, t.party.length, t.party[0].key, t.party[0].level, t.noRematch])).toEqual([
    ['옥희', 1, '197', 38, true], ['수정', 1, '196', 38, true], ['난주', 1, '136', 38, true], ['예솔', 1, '135', 38, true], ['태희', 1, '134', 38, true]]);
  expect(Object.keys(scenes)).toEqual(['trainer:1', 'trainer:2', 'trainer:3', 'boss']);
});

for (const starter of ['chikorita', 'cyndaquil', 'totodile']) {
  for (const cover of ['250', '249']) {
    test(`갈래 ${starter} × ${cover === '250' ? '무지갯빛날개' : '은빛날개'}: 표지 전설·두 번째 전설·실버가 모두 맞물린다`, () => {
      const other = cover === '250' ? '249' : '250';
      const at = { 250: 'jrt_bell_tower', 249: 'jrt_whirl_islands' };
      expect(seen('jh10_cover_legend', cover)).toMatchObject({ placeStageId: at[cover], wildBoss: { key: cover, level: 45, untilCaught: false } });
      expect(seen('jpg_second_legend', cover)).toMatchObject({ placeStageId: at[other], wildBoss: { key: other, level: 70, untilCaught: true } });
      const name = (key) => species[key].nameKo;
      for (const id of ['jh10_kimono_girls', 'jh10_cover_legend']) {
        const s = byId[id];
        const talk = JSON.stringify([s.dialogues, s.afterDialogues].map((l) => heard(l, cover)));
        expect([talk.includes(name(cover)), talk.includes(name(other))], `${id} ${cover}`).toEqual([id === 'jh10_cover_legend' || talk.includes(name(cover)), false]);
      }
      expect(heard(byId.jpg_second_legend.dialogues, cover).map((l) => l.nameKo)).toEqual([name(other)]);
      for (const s of stages.filter((x) => x.starterRival)) expect(s.starterRival[starter]?.party.length, s.id).toBeGreaterThan(0);
      for (const s of stages.filter((x) => x.dialogues.length)) expect(heard(s.dialogues, cover).length, s.id).toBeGreaterThan(0);
      const wings = [seen('jh08_radio_tower_top', cover), seen('jpg_second_feather', cover)].flatMap((s) => s.rewardItems.map((r) => r.slug));
      expect(wings.sort()).toEqual(['rainbow-wing', 'silver-wing']);
    });
  }
}

test('사천왕과 목호: 원작 차례와 레벨, 목호를 이기면 전당에 오른다', () => {
  const league = ['jh12_e4_will', 'jh12_e4_koga', 'jh12_e4_bruno', 'jh12_e4_karen', 'jh12_champion_lance'].map((id) => byId[id]);
  expect(league.map((s) => [s.boss.id, s.boss.role, s.boss.party.length])).toEqual([['elite_four_will', 'elite_four', 5], ['elite_four_koga', 'elite_four', 5], ['elite_four_bruno', 'elite_four', 5], ['elite_four_karen', 'elite_four', 5], ['champion_lance', 'champion', 6]]);
  expect(stages.filter((s) => s.isHallOfFame).map((s) => s.id)).toEqual(['jh12_champion_lance']);
});

test('챔피언 뒤의 전설: 스이쿤·세레비는 잡을 때까지 남고, 소문은 앞 이야기 순서로 열린다', () => {
  expect(byId.jpg_suicune.wildBoss).toMatchObject({ key: '245', level: 40, untilCaught: true });
  expect(byId.jpg_celebi.wildBoss).toMatchObject({ key: '251', level: 30, untilCaught: true });
  expect(byId.jpg_celebi.consumeItems).toEqual([{ slug: 'gs-ball', qty: 1 }]);
  expect(byId.jpg_gs_ball.dialogues.length).toBe(12);
  expect(byId.jpg_gs_ball.dialogues.every((l) => l.source === 'authored_link_no_kr_crystal')).toBe(true);
  expect(byId.jh05_burned_tower.roamers.map((r) => [r.key, r.level])).toEqual([['243', 40], ['244', 40]]);
  const order = leads.map((l) => l.stageId);
  for (const l of leads) for (const id of l.need.stages || []) if (order.includes(id)) expect(order.indexOf(id), l.stageId).toBeLessThan(order.indexOf(l.stageId));
});

test('용의 굴 태그: 실버와 한 팀이 되어 이향과 목호를 하나씩 잇달아 이긴다', () => {
  const s = byId.jpg_dragons_den_tag;
  expect([s.trainers.map((t) => t.id), s.partner.nameKo, s.starterRival ?? null]).toEqual([['clair_dragons_den', 'lance_dragons_den'], '{rival}', null]);
});
