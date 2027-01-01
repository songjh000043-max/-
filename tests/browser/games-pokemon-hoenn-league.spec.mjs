/** Hoenn, Wave 2-B: the Pokémon League and the way home. */
import { test, expect } from '@playwright/test';
import { fitsWhen } from '../../public/v2/games/pokemon/engine/people.mjs';
import { gameData } from './games-kit.mjs';
import { openWalk } from './games-walk-kit.mjs';
import { useRegion } from '../../public/v2/games/pokemon/engine/region.mjs';
import { dailyBoss, isLeagueStronger, leagueOptions, leagueRoom, leagueRooms } from '../../public/v2/games/pokemon/engine/trainers.mjs';
import { itemSources } from '../../public/v2/games/pokemon/engine/item_sources.mjs';

const { stages } = gameData('hoenn_story');
const { people, gifts } = gameData('hoenn_world');
const region = gameData('regions').find((r) => r.id === 'hoenn');
const stage = (id) => stages.find((s) => s.id === id);

// `openWalk` plays in Hoenn: whatever runs next in this worker starts from the first region again.
test.afterAll(() => useRegion(null));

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

test('강해진 성호를 처음 이기면 메타그로스나이트를 한 번만 주고, 그 전 팀으로는 주지 않는다', async () => {
  const w = await openWalk('hoenn');
  const rs = w.newGame();
  w.follow(rs, { until: 'hn_lg_steven' });
  const again = () => {
    rs.leagueRun = { step: 0 };
    let res = null;
    for (let i = 0; rs.leagueRun && i < 9; i += 1) res = w.S.settleBattleWin(w.db, rs, { ...leagueOptions(leagueRoom(w.db, rs)), outcome: 'win' }, { world: w.world });
    return res.unlocked.rewards.map((r) => r.slug);
  };
  expect(isLeagueStronger(rs, w.db)).toBe(false);
  expect(again()).not.toContain('metagrossite');
  w.follow(rs);
  expect(isLeagueStronger(rs, w.db)).toBe(true);
  expect(again()).toContain('metagrossite');
  expect(again()).not.toContain('metagrossite');
  expect(rs.bag.metagrossite).toBe(1);
  expect(itemSources(w.db, 'metagrossite')).toEqual(['강해진 포켓몬리그를 처음 이기면 줘요']);
});

test('리그에 다시 도전하는 단추가 서는 마을이 지방마다 하나씩 있다', () => {
  for (const r of gameData('regions').filter((x) => x.startStageId)) {
    const db = { region: r };
    expect(gameData(`${r.id}_world`).towns.filter((t) => t.stageIds.includes(leagueRooms(db)[0])), r.id).toHaveLength(1);
  }
});

test('배틀리조트의 민진은 이긴 뒤 강한 팀으로 몇 번이든 받아 준다. 날아와도 만난다', async () => {
  const w = await openWalk('hoenn');
  const rs = w.newGame();
  rs.stageId = 'hn_pg_battle_resort';
  expect(dailyBoss(w.db, rs)).toBeNull();
  rs.completedStages.push('hn_pg_battle_resort');
  const strong = gameData('hoenn_rematches').again.wally_resort;
  for (const over of [{}, { stageId: 'hn_rt101', currentFlyId: w.world.towns.find((t) => t.stageIds.includes('hn_pg_battle_resort')).mapId }]) {
    const met = dailyBoss(w.db, Object.assign(rs, over));
    expect(met).toMatchObject({ ready: true, always: true, trainer: { party: strong.party } });
  }
  rs.currentFlyId = null;
  expect(dailyBoss(w.db, rs)).toBeNull();
});
