/** Hoenn, Wave 2-B: the Pokémon League and the way home. */
import { test, expect } from '@playwright/test';
import { fitsWhen } from '../../public/v2/games/pokemon/engine/people.mjs';
import { gameData } from './games-kit.mjs';

const { stages } = gameData('hoenn_story');
const { people, gifts } = gameData('hoenn_world');
const region = gameData('regions').find((r) => r.id === 'hoenn');
const stage = (id) => stages.find((s) => s.id === id);

test('사천왕은 혁진·회연·미혜·권수 차례로 다섯 마리씩 싸운다', () => {
  expect(region.leagueStageIds).toEqual(['sidney', 'phoebe', 'glacia', 'drake', 'steven'].map((n) => `hn_lg_${n}`));
  const four = region.leagueStageIds.slice(0, 4).map((id) => stage(id).boss);
  expect(four.map((b) => [b.nameKo, b.party.at(-1).key, b.party.at(-1).level])).toEqual([['혁진', '359', 52], ['회연', '477', 53], ['미혜', '365', 54], ['권수', '373', 55]]);
  for (const b of four) {
    expect([b.role, b.party.length]).toEqual(['elite_four', 5]);
    for (const k of ['intro', 'outro', 'rematchLineKo']) expect(b[k].trim(), `${b.id} ${k}`).not.toBe('');
  }
});

test('챔피언 성호는 여섯 마리로 싸우고, 이기면 전당에 이름을 남긴다', () => {
  const { boss, isHallOfFame, afterDialogues } = stage('hn_lg_steven');
  expect(isHallOfFame).toBe(true);
  expect(boss).toMatchObject({ id: 'champion_steven', nameKo: '성호', role: 'champion', prizeMult: 50, healItems: ['full-restore', 'full-restore'] });
  expect(boss.party.map((m) => m.key)).toEqual(['227', '344', '306', '346', '348', '376']);
  expect(afterDialogues.length).toBeGreaterThan(0);
});

test('돌아온 길의 끝에서 등화도시로 안내하고, 종길이 무한티켓을 포인트 없이 준다', () => {
  expect(stage('hn_pg_homecoming').afterDialogues.at(-1).text).toContain('등화도시');
  expect(people.find((p) => p.items?.some((i) => i.slug === 'eon-ticket'))).toMatchObject({ at: 'petalburg', nameKo: '종길', after: 'hn_pg_homecoming', own: 'eon-ticket', take: false });
});

test('엔딩 뒤 털보박사는 고르지 않은 두 마리만 준다', () => {
  const rest = gifts.filter((g) => g.stageId === 'hn_pg_homecoming');
  expect(rest.map((g) => [g.key, g.level, g.when.path, g.when.not])).toEqual([['252', 5, 'starterSlug', 'treecko'], ['255', 5, 'starterSlug', 'torchic'], ['258', 5, 'starterSlug', 'mudkip']]);
  for (const starterSlug of ['treecko', 'torchic', 'mudkip']) expect(rest.filter((g) => fitsWhen(g.when, { starterSlug }))).toHaveLength(2);
});
