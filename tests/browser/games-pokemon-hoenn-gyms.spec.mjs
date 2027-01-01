/** Hoenn, Wave 2-B: eight Gyms, the twins of Mossdeep one after the other and the rival's three teams. */
import { test, expect } from '@playwright/test';
import { gameData } from './games-kit.mjs';

const { stages } = gameData('hoenn_story');
const stage = (id) => stages.find((s) => s.id === id);
const team = (foe) => foe.party.map((m) => [m.key, m.level]);

// [stage, leader, team (key, level), gift machine]
const GYMS = [
  ['hn_gym_rustboro', '원규', [['74', 12], ['299', 14]], ['tm-rock-tomb']],
  ['hn_gym_dewford', '철구', [['66', 14], ['296', 16]], ['tm-bulk-up']],
  ['hn_gym_mauville', '암페어', [['81', 19], ['100', 19], ['82', 21]], ['tm-volt-switch']],
  ['hn_gym_lavaridge', '민지', [['218', 26], ['322', 26], ['324', 28]], ['tm-overheat']],
  ['hn_gym_petalburg', '종길', [['289', 28], ['288', 28], ['289', 30]], ['tm-retaliate']],
  ['hn_gym_fortree', '은송', [['277', 33], ['279', 33], ['227', 33], ['334', 35]], ['tm-roost']],
  ['hn_gym_mossdeep', '란', [['337', 45]], ['tm-calm-mind']],
  ['hn_gym_sootopolis', '윤진', [['370', 44], ['340', 44], ['364', 44], ['119', 44], ['350', 46]], []],
];

for (const [i, [id, name, party, machine]] of GYMS.entries()) {
  test(`${name} 관장은 원작 팀으로 싸우고 ${i + 1}번째 배지를 준다`, () => {
    const { boss, rewardItems, unlockBadge } = stage(id);
    expect(boss).toMatchObject({ nameKo: name, role: 'leader', prizeMult: 30 });
    expect(team(boss)).toEqual(party);
    for (const k of ['intro', 'outro', 'rematchLineKo']) expect(boss[k].trim(), k).not.toBe('');
    expect(rewardItems.map((r) => r.slug)).toEqual(machine);
    expect(unlockBadge).toBe(i + 1);
  });
}

test('윤진을 이기면 기술머신 대신 폭포오르기를 쓸 수 있다', () => {
  expect(stage('hn_gym_sootopolis').unlockHm).toBe('waterfall');
});

test('풍과 란은 1:1로 잇따라 싸운다: 풍이 먼저, 상금은 란에게 이긴 뒤 한 번뿐이다', () => {
  const { trainers, boss, scenes } = stage('hn_gym_mossdeep');
  expect(trainers.at(-1)).toMatchObject({ id: 'leader_tate', nameKo: '풍', prizeMult: 0 });
  expect(team(trainers.at(-1))).toEqual([['338', 45]]);
  expect([boss.id, boss.prizeMult]).toEqual(['leader_liza', 30]);
  const between = [...(scenes[`trainer:${trainers.length - 1}`] || []), ...(scenes.boss || [])];
  expect(between.length).toBeGreaterThan(0);
  expect(between.filter((l) => l.healParty)).toEqual([]);
});

test('라이벌은 다섯 번 겨루고, 스타팅마다 마지막 한 마리가 다르다', () => {
  const ids = ['hn01_rival_rt103', 'hn03_rival_rt110', 'hn05_rival_rt119', 'hn06_rival_lilycove', 'hn_pg_homecoming'];
  expect(stages.filter((s) => s.starterRival).map((s) => s.id).sort()).toEqual([...ids].sort());
  const aces = ids.map((id) => ['treecko', 'torchic', 'mudkip'].map((k) => team(stage(id).starterRival[k]).at(-1)));
  expect(aces).toEqual([[['255', 5], ['258', 5], ['252', 5]], [['256', 20], ['259', 20], ['253', 20]], [['256', 33], ['259', 33], ['253', 33]], [['257', 39], ['260', 39], ['254', 39]], [['257', 50], ['260', 50], ['254', 50]]]);
});

test('민진은 보라시티·챔피언로드·배틀리조트에서 점점 강해진다', () => {
  const top = ['hn03_wally_mauville', 'hn08_wally_road', 'hn_pg_battle_resort'].map((id) => [stage(id).boss.nameKo, ...team(stage(id).boss).at(-1)]);
  expect(top).toEqual([['민진', '280', 17], ['민진', '475', 48], ['민진', '475', 66]]);
});
