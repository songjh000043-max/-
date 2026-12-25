/** From the eighth badge to the Hall of Fame and the legends after it: three starters times two wings must all get through. */
import { test, expect } from '@playwright/test';
import { createBattle, devWinBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import { leagueOptions, leagueRoom } from '../../public/v2/games/pokemon/engine/trainers.mjs';
import { gameData, openJohto, openPlace, playUntil } from './games-kit.mjs';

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

/* ------------------------------------------------------------------ the stronger League */

const AGAIN = 'jpg_league_rematch';
const db = {
  ...Object.fromEntries(['pokedex', 'moves', 'abilities', 'items'].map((name) => [name, gameData(name)])), region: gameData('regions').find((r) => r.id === 'johto'),
  rules: { ...gameData('rules'), ...gameData('johto_rules') }, story: { stages }, world: gameData('johto_world'), rematches: gameData('johto_rematches'),
};
const upTo = (id) => stages.slice(0, stages.findIndex((s) => s.id === id) + 1).map((s) => s.id);
const leaders = Object.fromEntries(db.rules.badges.map((b) => [b.leaderId, 1]));
const READ = { dialogueIdx: 999, afterDialogueIdx: 999, trainerIdx: 999, bossDone: true, rivalDone: true, wildBossDone: true };
const champion = (over = {}) => normalizeRegionState({
  ...createEmptyRegionState('johto'), started: true, playerName: '금선', playerGender: 'female', starterKey: '152', starterSlug: 'chikorita', championCleared: true, nationalDex: true,
  badges: db.rules.badges.map((b) => b.id), party: [createMon(db, '157', 90)], stageId: AGAIN, completedStages: upTo('jpg_dojo'), stageProgress: { ...READ },
  rematch: { stamps: {}, wins: { ...leaders }, phones: [] }, ...over,
}, 'johto');
/** One room of the League: won, or lost. */
function room(rs, win = true) {
  const opts = leagueOptions(leagueRoom(db, rs));
  const battle = createBattle(db, { regionState: rs, ...opts });
  battle.meet = opts.meet;
  if (win) {
    devWinBattle(db, battle, rs);
    rs.activeBattle = null;
    return story.settleBattleWin(db, rs, battle, { world: db.world });
  }
  battle.outcome = 'lose';
  rs.activeBattle = null;
  return story.settleLoss(db, rs, battle, db.world);
}
const reached = (rs) => rs.completedStages.includes(AGAIN);

test('리그 재도전: 대사만으로는 끝나지 않고, 강해진 다섯 명을 모두 이겨야 은빛산 길이 이어진다', () => {
  expect(byId[AGAIN].clearRule).toBe('johtoLeagueCleared');
  const rs = champion();
  expect(story.getStageProgressSummary(db, rs)).toMatchObject({ phase: 'town', waiting: true });
  expect(story.advanceStage(db, rs, null, { world: db.world })).toMatchObject({ ok: false, reason: expect.stringContaining('챔피언 목호') });
  // Four rooms, then a loss in the fifth: from the start again.
  rs.leagueRun = { step: 0 };
  for (let i = 0; i < 4; i += 1) room(rs);
  expect([rs.leagueRun, reached(rs)]).toEqual([{ step: 4 }, false]);
  room(rs, false);
  expect([rs.leagueRun, reached(rs), rs.rematch.wins.champion_lance]).toEqual([null, false, undefined]);
  rs.leagueRun = { step: 0 };
  for (let i = 0; i < 4; i += 1) expect(room(rs).unlocked).toBeUndefined();
  const last = room(rs);
  expect([reached(rs), rs.leagueRun, rs.rematch.wins.champion_lance]).toEqual([true, null, 1]);
  expect(last.unlocked).toMatchObject({ hallOfFame: expect.anything(), rewards: [{ slug: story.LEAGUE_PRIZE, qty: 1 }] });
  expect(normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'johto').rematch).toEqual(rs.rematch);
  expect(story.nextStoryHop(db, db.world, rs, AGAIN).goal.id).toBe('jpg_oak_silver');
});

test('리그 재도전: 관장 여덟 명 전의 약한 팀은 세지 않고, 대사보다 먼저 이긴 강한 팀은 센다', () => {
  const rs = champion({ stageId: 'jh11_indigo_plateau', completedStages: upTo('jpg_home'), rematch: { stamps: {}, wins: {}, phones: [] } });
  const run = () => { rs.leagueRun = { step: 0 }; while (rs.leagueRun) room(rs); };
  run();
  expect([rs.rematch.wins.champion_lance, reached(rs)]).toEqual([undefined, false]);
  rs.rematch.wins = { ...leaders };
  rs.completedStages.push('jpg_dojo');
  run();
  expect([rs.rematch.wins.champion_lance, reached(rs)]).toEqual([1, false]);
  Object.assign(rs, { stageId: AGAIN, stageProgress: { dialogueIdx: 0 } });
  for (let i = 0; i < 9 && !reached(rs); i += 1) story.advanceStage(db, rs, null, { world: db.world });
  expect(reached(rs)).toBe(true);
});

test('화면: 석영고원에서 강해진 리그에 도전하고, 목호를 이기면 전당 등록과 함께 다음 이야기가 열린다', async ({ page }) => {
  test.setTimeout(90000);
  const game = await openJohto(page, { key: 'dc-game:pokemon:johto-league' });
  const base = { until: 'jpg_dojo', completedStages: upTo('jpg_dojo'), championCleared: true, nationalDex: true, rematch: { stamps: {}, wins: leaders, phones: [] }, party: [['157', 90], ['149', 90]] };
  await game.at(AGAIN, base);
  await expect(page.locator('.pk-dialogue')).toContainText('다시 도전해 보세요');
  await openPlace(page, 'league_again');
  await page.getByRole('button', { name: /도전한다/ }).click();
  await expect(page.locator('.pk-dialogue')).toContainText(byId.jh12_e4_will.boss.rematchLineKo.slice(0, 12));
  const fight = async (id) => {
    await page.locator('.pk-controls-slot [data-pk-action="next"]:enabled').click();
    await expect.poll(async () => (await game.region()).activeBattle?.enemyTrainer?.id, { timeout: 20000 }).toBe(id);
    const { activeBattle } = await game.region();
    expect(activeBattle.enemySide.team.map((m) => [m.key, m.level])).toEqual(db.rematches.league[id].party.map((m) => [m.key, m.level]));
  };
  await fight('elite_four_will');
  await game.at(AGAIN, { ...base, leagueRun: { step: 4 } });
  await fight('champion_lance');
  // One blow from the end.
  await game.reopen();
  await page.evaluate(async () => {
    const save = window.__pkDebug.getState();
    const { enemySide } = save.regions.johto.activeBattle;
    enemySide.team.forEach((m, i) => { m.hp = i === enemySide.activeIdx ? 1 : 0; });
    save.regions.johto.activeBattle.enemyHealItems = [];
    await window.__pkDebug.setState(save);
  });
  const rs = await playUntil(page, (now) => reached(now) && !now.activeBattle);
  expect([rs.leagueRun, rs.rematch.wins.champion_lance, rs.hallOfFame.length, rs.bag['ability-patch']]).toEqual([null, 1, 1, 1]);
  // The Egg and the Dratini that joined on the way: whoever has hatched has a picture in the Hall of Fame.
  expect(rs.hallOfFame[0].party.map((m) => m.key)).toEqual(rs.party.filter((m) => !m.isEgg).map((m) => m.key));
  expect(rs.party.some((m) => m.isEgg)).toBe(true);
  expect(game.errors).toEqual([]);
});
