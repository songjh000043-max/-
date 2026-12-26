import { test, expect } from '@playwright/test';
import { gameData } from './games-kit.mjs';

const { stages } = gameData('kanto_story');
const stage = (id) => stages.find((s) => s.id === id);

test('사천왕 네 명은 칸나, 시바, 국화, 목호 차례로 다섯 마리씩 싸운다', () => {
  const four = ['lorelei', 'bruno', 'agatha', 'lance'].map((n) => stage(`kt14_e4_${n}`).boss);
  expect(four.map((b) => b.nameKo)).toEqual(['칸나', '시바', '국화', '목호']);
  for (const b of four) {
    expect(b.role).toBe('elite_four');
    expect(b.party).toHaveLength(5);
    for (const k of ['intro', 'outro', 'rematchLineKo']) expect(b[k].trim()).not.toBe('');
  }
});

test('챔피언 그린은 내 스타팅에 따라 마지막 포켓몬이 달라지고 회복약 넷을 쓴다', () => {
  const { boss, isHallOfFame } = stage('kt14_champion_green');
  expect(isHallOfFame).toBe(true);
  expect(boss).toMatchObject({ nameKo: '{rival}', role: 'champion', healItems: Array(4).fill('full-restore') });
  const aces = Object.fromEntries(Object.entries(boss.partyByStarter).map(([k, p]) => [k, [p.length, p.at(-1).key, p.at(-1).level]]));
  expect(aces).toEqual({ bulbasaur: [6, '6', 63], charmander: [6, '9', 63], squirtle: [6, '3', 63] });
  expect(boss.party).toEqual(boss.partyByStarter.bulbasaur);
});

test('강화 리그의 그린도 세 갈래 팀을 갖는다', () => {
  const { rivalBranches } = stage('kpg_league_rematch');
  expect(Object.keys(rivalBranches)).toEqual(['bulbasaur', 'charmander', 'squirtle']);
  for (const r of Object.values(rivalBranches)) {
    expect(r.party).toHaveLength(6);
    expect(Math.min(...r.party.map((m) => m.level))).toBeGreaterThanOrEqual(72);
  }
});
