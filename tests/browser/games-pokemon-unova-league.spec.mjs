/** Unova, Wave 2-B: the Pokémon League, its second round and the strong teams behind the ending. */
import { test, expect } from '@playwright/test';
import { gameData } from './games-kit.mjs';
import { openWalk } from './games-walk-kit.mjs';
import { useRegion } from '../../public/v2/games/pokemon/engine/region.mjs';
import { canStartLeague, isLeagueStronger, leagueOptions, leagueRoom } from '../../public/v2/games/pokemon/engine/trainers.mjs';

const { stages } = gameData('unova_story');
const region = gameData('regions').find((r) => r.id === 'unova');
const stage = (id) => stages.find((s) => s.id === id);
const ROOMS = ['shauntal', 'grimsley', 'caitlin', 'marshal', 'iris'].map((n) => `un_lg_${n}`);

// `openWalk` plays in Unova: whatever runs next in this worker starts from the first region again.
test.afterAll(() => useRegion(null));

/** A save in front of room `id`, the ones before it behind. */
function before(w, id) {
  const rs = w.newGame();
  return Object.assign(rs, {
    starterKey: '495', starterSlug: 'snivy', variant: 'black2', stageId: id, completedStages: w.chain.slice(0, w.chain.indexOf(id)), badges: w.db.rules.badges.map((b) => b.id),
    party: [w.mon.createMon(w.db, '497', 60)],
    // L-121: the stages behind are only marked as over. Their two gifts are marked as well, or the engine hands them over late and the party grows.
    giftsClaimed: ['driftveil_zorua', 'rt006_deerling'],
  });
}
/** Presses on till `until`: every battle is won. */
function play(w, rs, until) {
  for (let i = 0; i < 600 && !until(); i += 1) {
    const act = w.screenOf(rs, { quick: true }).acts.find((a) => a.story);
    if (act) act.run();
    else w.S.advanceStage(w.db, rs, null, { world: w.world });
  }
  expect(until()).toBe(true);
}

test('사천왕은 망초·블래리·카틀레야·연무 차례로 네 마리씩 싸운다', () => {
  expect(region.leagueStageIds).toEqual(ROOMS);
  const four = ROOMS.slice(0, 4).map((id) => stage(id).boss);
  expect(four.map((b) => [b.nameKo, b.party.map((m) => m.key)])).toEqual([
    ['망초', ['563', '426', '623', '609']], ['블래리', ['510', '560', '553', '625']], ['카틀레야', ['518', '579', '561', '576']], ['연무', ['538', '539', '620', '534']],
  ]);
  for (const b of four) {
    expect([b.role, b.prizeMult, b.party.map((m) => m.level)], b.id).toEqual(['elite_four', 30, [56, 56, 56, 58]]);
    for (const k of ['intro', 'outro', 'rematchLineKo']) expect(b[k].trim(), `${b.id} ${k}`).not.toBe('');
  }
});

test('챔피언 아이리스는 여섯 마리로 싸우고, 이기면 전당에 이름을 남긴다', () => {
  const { boss, isHallOfFame, afterDialogues } = stage('un_lg_iris');
  expect(isHallOfFame).toBe(true);
  expect(stages.filter((s) => s.isHallOfFame).map((s) => s.id)).toEqual(['un_lg_iris']);
  expect(boss).toMatchObject({ id: 'champion_iris', nameKo: '아이리스', role: 'champion', prizeMult: 50, byHand: true });
  expect(boss.party.map((m) => [m.key, m.level])).toEqual([['635', 57], ['621', 57], ['567', 57], ['306', 57], ['131', 57], ['612', 59]]);
  expect(afterDialogues.length).toBeGreaterThan(0);
});

test('어느 방에서 지든 이긴 방은 이긴 채이고, 진 방부터 다시 싸운다', async () => {
  const w = await openWalk('unova');
  ROOMS.forEach((id, step) => {
    const rs = before(w, id);
    play(w, rs, () => w.summary(rs).phase === 'boss');
    w.lose(rs, 'boss', w.stage(id, rs).boss);
    expect(ROOMS.filter((r) => rs.completedStages.includes(r)), id).toEqual(ROOMS.slice(0, step));
    expect([rs.championCleared, rs.hallOfFame.length, rs.party[0].hp > 0], id).toEqual([false, 0, true]);
    const back = w.reload(rs);
    back.stageId = id;
    const met = [];
    play(w, back, () => {
      if (!back.completedStages.includes(back.stageId) && w.summary(back).phase === 'boss' && met.at(-1) !== back.stageId) met.push(back.stageId);
      return back.completedStages.includes('un_lg_iris');
    });
    expect(met, id).toEqual(ROOMS.slice(step));
  });
});

test('알을 데리고 챔피언을 이겨도 전당에는 싸운 포켓몬만 남는다', async () => {
  const w = await openWalk('unova');
  const rs = before(w, 'un_lg_iris');
  rs.party = [w.mon.createMon(w.db, '497', 60), { ...w.mon.createMon(w.db, '636', 1), isEgg: true }, w.mon.createMon(w.db, '612', 60)];
  play(w, rs, () => rs.completedStages.includes('un_lg_iris'));
  expect(rs.championCleared).toBe(true);
  expect(rs.hallOfFame.map((h) => h.party.map((m) => m.key))).toEqual([['497', '612']]);
  expect(rs.party.map((m) => Boolean(m.isEgg))).toEqual([false, true, false]);
  play(w, rs, () => rs.completedStages.includes('un_pg_homecoming'));
});

test('다시 도전하는 리그: 첫 챔피언 뒤에 열리고, 용나선탑까지 끝내야 강해진다', async () => {
  const w = await openWalk('unova');
  const rs = before(w, 'un_lg_iris');
  expect(canStartLeague(rs, w.db)).toBe(false);
  play(w, rs, () => rs.completedStages.includes('un_lg_iris'));
  expect([canStartLeague(rs, w.db), isLeagueStronger(rs, w.db)]).toEqual([true, false]);
  rs.leagueRun = { step: 0 };
  const met = [];
  for (let i = 0; rs.leagueRun && i < 9; i += 1) {
    const room = leagueRoom(w.db, rs);
    met.push(room.stage.id);
    expect(room.trainer.intro, room.stage.id).toBe(room.stage.boss.rematchLineKo);
    w.S.settleBattleWin(w.db, rs, { ...leagueOptions(room), outcome: 'win' }, { world: w.world });
  }
  expect([met, rs.hallOfFame.length]).toEqual([ROOMS, 2]);
  rs.completedStages = [...w.chain];
  expect(isLeagueStronger(rs, w.db)).toBe(true);
});

test('강해진 리그는 용나선탑 뒤에 다섯 사람이 여섯 마리씩, 한 사람씩 차례로 싸운다', () => {
  const s = stage('un_pg_league_strong');
  expect(s.after).toBe('un_pg_dragonspiral');
  const five = [...s.trainers, s.boss];
  expect(five.map((t) => [t.nameKo, t.party.length])).toEqual([['망초', 6], ['블래리', 6], ['카틀레야', 6], ['연무', 6], ['아이리스', 6]]);
  five.forEach((t, i) => {
    const first = stage(ROOMS[i]).boss;
    expect(Math.max(...t.party.map((m) => m.level)), t.id).toBeGreaterThan(Math.max(...first.party.map((m) => m.level)));
    expect(t.id, t.nameKo).not.toBe(first.id);
  });
});
