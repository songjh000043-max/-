import { test, expect } from '@playwright/test';
import { gameData } from './games-kit.mjs';

const { stages } = gameData('kanto_story');
const stage = (id) => stages.find((s) => s.id === id);

// [stage, leader, team (key, level), gift machine]
const GYMS = [
  ['kt02_pewter_gym', '웅', [['74', 12], ['95', 14]], 'tm-rock-tomb'],
  ['kt04_cerulean_gym', '이슬', [['120', 18], ['121', 21]], 'tm-water-pulse'],
  ['kt05_vermilion_gym', '마티스', [['100', 21], ['25', 18], ['26', 24]], 'tm-shock-wave'],
  ['kt07_celadon_gym', '민화', [['71', 29], ['114', 24], ['45', 29]], 'tm-giga-drain'],
  ['kt09_saffron_gym', '초련', [['64', 38], ['122', 37], ['49', 38], ['65', 43]], 'tm-calm-mind'],
  ['kt10_fuchsia_gym', '독수', [['109', 37], ['89', 39], ['109', 37], ['110', 43]], 'tm-toxic'],
  ['kt11_cinnabar_gym', '강연', [['58', 42], ['77', 40], ['78', 42], ['59', 47]], 'tm-fire-blast'],
  ['kt13_viridian_gym', '비주기', [['111', 45], ['51', 42], ['31', 44], ['34', 45], ['111', 50]], 'tm-earthquake'],
];

for (const [id, name, team, machine] of GYMS) {
  test(`${name} 관장은 원작 팀으로 싸우고 기술머신을 준다`, () => {
    const { boss, rewardItems } = stage(id);
    expect(boss).toMatchObject({ nameKo: name, role: 'leader', prizeMult: 25 });
    expect(boss.party.map((m) => [m.key, m.level])).toEqual(team);
    for (const k of ['intro', 'outro', 'rematchLineKo']) expect(boss[k].trim(), k).not.toBe('');
    for (const m of boss.party) expect(m.moves.length).toBeGreaterThan(0);
    expect(rewardItems.map((i) => i.slug)).toEqual([machine]);
  });
}

test('이슬은 수영장이 아니라 실내 발판에서 싸운다', () => {
  const s = stage('kt04_cerulean_gym');
  expect(`${s.enemyGround} ${s.playerGround}`).not.toContain('water');
});

test('상점 물건은 배지를 따라 차례로 늘어난다', () => {
  const tiers = stages.filter((s) => s.unlockMartTier).map((s) => [s.id, s.unlockMartTier]);
  expect(tiers).toEqual([['kt01_oaks_parcel', 1], ['kt02_pewter_gym', 2], ['kt05_vermilion_gym', 3], ['kt09_saffron_gym', 4], ['kt11_cinnabar_gym', 5], ['kt13_viridian_gym', 6]]);
});
