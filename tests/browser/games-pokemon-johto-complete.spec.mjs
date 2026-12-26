/** Johto from the first line to Red and Giovanni, played through the engine: three starters × two feathers. Then what waits after Red: gifts, trades, the hail, the legend that got away. */
import { test, expect } from '@playwright/test';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import { createBattle, devWinBattle, stepBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import { claimGift, giftOffer } from '../../public/v2/games/pokemon/engine/gifts.mjs';
import { checkTrade, peopleAt, personState, tradeWith } from '../../public/v2/games/pokemon/engine/people.mjs';
import { countFinds, inReach } from '../../public/v2/games/pokemon/engine/finds.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { regionOf, useRegion } from '../../public/v2/games/pokemon/engine/region.mjs';
import { canStartLeague, dailyBoss, dailyBossOptions, leagueOptions, leagueRoom, meetOptions, recordDailyWin, seekerLevel } from '../../public/v2/games/pokemon/engine/trainers.mjs';
import { habitatLines } from '../../public/v2/games/pokemon/ui/habitats.mjs';
import { gameData, openGame, patchState, readState } from './games-kit.mjs';

const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items'].map((name) => [name, gameData(name)]));
const dbOf = (id) => ({
  ...shared, region: gameData('regions').find((r) => r.id === id), rules: { ...gameData('rules'), ...gameData(`${id}_rules`) },
  story: gameData(`${id}_story`), world: gameData(`${id}_world`), rematches: gameData(`${id}_rematches`), mapInfo: gameData(`${id}_map_info`),
});
const db = dbOf('johto');
const { world } = db;
const save = (over = {}) => normalizeRegionState({
  ...createEmptyRegionState('johto'), started: true, playerName: '금선', playerGender: 'female', starterKey: '152', starterSlug: 'chikorita',
  party: [createMon(db, '152', 70)], stageId: 'jh01_route_29', ...over,
}, 'johto');
const chain = [];
for (let s = db.story.stages[0]; s; s = story.getStage(db, s.nextStageId)) chain.push(s.id);
const DONE = { dialogueIdx: 999, afterDialogueIdx: 999, trainerIdx: 999, bossDone: true, rivalDone: true, wildBossDone: true };

/* ------------------------------------------------------------------ the whole way */

/** One step of what is on screen, as a player would take it. `catching`: legends are caught instead of beaten. */
function step(rs, cover, log) {
  const summary = story.getStageProgressSummary(db, rs);
  const { phase, stage } = summary;
  // A road before its part of the story: half of the walks look around there, the others go on as soon as its trainers let them.
  if (cover === '249' && stage.storyAfter && !rs.completedStages.includes(stage.id) && story.isWayThrough(db, rs, stage)) {
    const { gate } = story.nextStoryHop(db, world, rs);
    if (gate.unlocked) return story.travelThroughGate(db, world, rs, gate.to);
  }
  if (phase === 'dialogue' || phase === 'afterDialogue') {
    const line = summary.lines[summary.current];
    if (line.ask) return story.answerStoryAsk(db, rs, line.ask === 'gender' ? 'female' : '');
    if (line.choices) {
      const on = line.choices.filter((c) => !c.back && !c.retry);
      story.settleChoice(db, rs, on.find((c) => c.set?.value === cover) || on.find((c) => !c.set));
    }
    return story.advanceStage(db, rs, null, { world });
  }
  if (summary.waiting && stage.id === 'jpg_league_rematch') {
    // Neither the lines nor four rooms of five are enough: the whole League with its stronger teams.
    const { league } = db.rematches;
    expect([story.advanceStage(db, rs, null, { world }).ok, canStartLeague(rs, db), log.mons]).toEqual([false, true, undefined]);
    log.mons = [];
    rs.leagueRun = { step: 0 };
    while (rs.leagueRun) {
      expect(rs.completedStages, `${rs.leagueRun.step}`).not.toContain(stage.id);
      const room = leagueRoom(db, rs);
      expect([room.trainer.party, room.trainer.healItems], room.trainer.id).toEqual([league[room.trainer.id].party, league[room.trainer.id].healItems]);
      const battle = createBattle(db, { regionState: rs, ...leagueOptions(room) });
      battle.meet = leagueOptions(room).meet;
      log.mons.push([room.trainer.id, battle.enemySide.team.length]);
      devWinBattle(db, battle, rs);
      rs.activeBattle = null;
      expect(story.settleBattleWin(db, rs, battle, { world }).ok, room.trainer.id).toBe(true);
    }
    expect(log.mons).toEqual(Object.keys(league).map((id) => [id, 6]));
    expect([rs.stageId, rs.completedStages.at(-1), story.nextStoryHop(db, world, rs).goal.id]).toEqual([stage.id, stage.id, 'jpg_oak_silver']);
    return { ok: true };
  }
  if (summary.waiting) {
    // The dojo: reading its lines is not enough, all eight leaders have to be beaten there.
    expect([stage.id, story.advanceStage(db, rs, null, { world }).ok, rs.completedStages.includes(stage.id), seekerLevel(rs, db)]).toEqual(['jpg_dojo', false, false, 3]);
    db.rules.badges.forEach((b, i) => {
      expect(story.settleRuleStages(db, rs, world), `${i}`).toBeNull();
      recordDailyWin(rs, b.leaderId);
    });
    expect([Boolean(story.settleRuleStages(db, rs, world)), seekerLevel(rs, db)]).toEqual([true, 4]);
    return { ok: true };
  }
  if (phase === 'starter') return story.pickStarter(db, rs, log.starter);
  if (phase === 'visit') return { ok: story.enterVisit(db, rs) };
  const base = { regionState: rs, stageId: stage.id };
  let battle = null;
  if (phase === 'wild') battle = createBattle(db, { ...base, kind: 'wild', wildMon: story.findWild(db, stage, rs, { roamers: false }).mon });
  const street = phase === 'town' && summary.must.rest[0]; // whoever waits in the streets of a town
  if (phase === 'trainer' || street) {
    const opts = street ? meetOptions(db, rs, street.trainer, street.place) : story.getTrainerBattle(db, rs, summary);
    battle = createBattle(db, { regionState: rs, ...opts, trainerIdx: summary.trainerIdx });
    if (opts.meet) battle.meet = opts.meet;
  }
  if (phase === 'boss') battle = createBattle(db, { ...base, ...story.getBossBattle(rs, summary) });
  if (phase === 'wildBoss') battle = createBattle(db, { ...base, kind: 'wildBoss', wildMon: story.makeWildBoss(db, stage), catchable: true });
  if (battle) {
    log.battles += 1;
    const team = rs.party.map((m) => m.uid);
    if (phase === 'wildBoss' && story.mustCatch(stage, rs)) {
      battle.outcome = 'caught';
      rs.pokedexCaught.push(stage.wildBoss.key);
      rs.stageProgress.lastBattle = { kind: 'wildBoss', outcome: 'caught', stageId: stage.id, trainerIdx: null, rematch: false };
    } else devWinBattle(db, battle, rs);
    rs.activeBattle = null;
    const res = story.settleBattleWin(db, rs, battle, { world });
    expect(rs.party.slice(0, team.length).map((m) => m.uid), stage.id).toEqual(team);
    if (stage.partner) {
      log.partner += 1;
      expect(rs.party.filter((m) => !m.isEgg).every((m) => m.maxHp > 0 && m.moves.length > 0), stage.id).toBe(true);
      const again = normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'johto');
      expect([again.party.map((m) => m.uid), again.stageId, again.stageProgress.trainerIdx, again.bag], stage.id).toEqual([rs.party.map((m) => m.uid), rs.stageId, rs.stageProgress.trainerIdx, rs.bag]);
    }
    return res;
  }
  if (!rs.completedStages.includes(stage.id)) return story.advanceStage(db, rs, null, { world });
  const hop = story.nextStoryHop(db, world, rs);
  return hop ? story.travelThroughGate(db, world, rs, hop.gate.to) : { ok: false, reason: '갈 곳 없음' };
}

function playUntil(rs, cover, log, goal, order) {
  for (let i = 0; i < 30000 && !rs.completedStages.includes(goal); i += 1) {
    const at = rs.stageId;
    const res = step(rs, cover, log);
    if (!res?.ok) throw new Error(`막힘: ${at} ${story.getStageProgressSummary(db, rs).phase} ${res?.reason || ''}`);
    if (!world.gates[rs.stageId] && !regionOf(db).leagueStageIds.includes(rs.stageId)) throw new Error(`길 밖: ${rs.stageId}`);
    for (const id of rs.completedStages) if (!order.includes(id)) order.push(id);
  }
  expect(rs.completedStages, goal).toContain(goal);
}

for (const [starter, nameKo] of [['152', '치코리타'], ['155', '브케인'], ['158', '리아코']]) {
  for (const cover of ['250', '249']) {
    test(`완주: ${nameKo} × ${cover === '250' ? '무지갯빛날개' : '은빛날개'}, 첫 줄부터 레드와 비주기까지`, () => {
      test.setTimeout(180000);
      const rs = { ...createEmptyRegionState('johto'), storyRev: db.region.storyRev };
      Object.assign(rs, { started: true, stageId: db.region.startStageId });
      const log = { starter, battles: 0, partner: 0 };
      const order = [];
      playUntil(rs, cover, log, 'jpg_red', order);
      const walked = order.filter((id) => chain.includes(id));
      const early = (list) => list.filter((id) => id !== 'jh02_route_30'); // its trainers stand before Mr. Pokémon's house
      expect(walked.length).toBe(chain.length);
      expect(early(walked)).toEqual(early(chain));
      expect([rs.starterKey, rs.johto.cover, rs.badges.length, rs.hms.length, rs.championCleared, rs.hallOfFame.length]).toEqual([starter, cover, 8, 8, true, 2]);
      expect([rs.fieldMoves, Object.keys(rs.roamers).sort(), rs.johto.suicuneSeen.length]).toEqual([['headbutt'], ['243', '244'], 3]);
      expect(rs.rematch.phones.length).toBe(8);
      expect(log.partner).toBeGreaterThan(0);
      // The rumours after the Hall of Fame, in the order they open.
      for (let left = 30; left > 0 && !rs.completedStages.includes('jpg_giovanni'); left -= 1) {
        const open = story.getLegendLeads(db, world, rs).filter((l) => l.state === 'open' && !['jh10_cover_legend', 'jpg_silver_league'].includes(l.stageId));
        expect(open.length, '열린 소문').toBeGreaterThan(0);
        expect(story.travelToLead(db, world, rs, open[0].stageId).ok, open[0].stageId).toBe(true);
        if (rs.stageId !== open[0].stageId) {
          // The legend waits at the end of a place that has not been walked yet.
          expect(open[0].stageId).toBe('jpg_second_legend');
          playUntil(rs, cover, log, rs.stageId, order);
          expect(story.travelThroughGate(db, world, rs, open[0].stageId).ok).toBe(true);
        }
        playUntil(rs, cover, log, open[0].stageId, order);
      }
      expect(rs.completedStages).toContain('jpg_giovanni');
      expect(rs.johto.suicuneSeen.length).toBe(5);
      expect(rs.pokedexCaught).toEqual(expect.arrayContaining(['245', '251', cover === '250' ? '249' : '250']));
      const again = normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'johto');
      for (const k of ['completedStages', 'johto', 'rematch', 'badges', 'hms', 'bag', 'fieldMoves']) expect(again[k], k).toEqual(rs[k]);
    });
  }
}

/* ------------------------------------------------------------------ after Red */

test('오박사의 관동 스타팅: 레드를 이긴 횟수만큼 한 마리씩 셋까지, 레드와는 하루 한 번', () => {
  const rs = save({ stageId: 'jpg_red', completedStages: chain.slice(0, -1), stageProgress: { ...DONE } });
  expect([giftOffer(db, world, rs, 'oak_starter'), dailyBoss(db, rs)]).toEqual([null, null]);
  rs.completedStages.push('jpg_red');
  const keys = () => giftOffer(db, world, rs, 'oak_starter').open.map((g) => g.key);
  expect(keys()).toEqual(['1', '4', '7']);
  const take = (key) => claimGift(db, rs, giftOffer(db, world, rs, 'oak_starter').open.find((g) => g.key === key));
  expect(take('4')).toMatchObject({ ok: true, mon: { key: '4', level: 5 } });
  expect([keys(), giftOffer(db, world, rs, 'oak_starter').waitKo.length > 0]).toEqual([[], true]);
  const beatRed = () => {
    const found = dailyBoss(db, rs);
    const battle = createBattle(db, { regionState: rs, ...dailyBossOptions(found) });
    battle.meet = dailyBossOptions(found).meet;
    devWinBattle(db, battle, rs);
    rs.activeBattle = null;
    expect(story.settleBattleWin(db, rs, battle, { world })).toMatchObject({ rematch: true, stageCompleted: false });
  };
  expect(dailyBoss(db, rs).ready).toBe(true);
  beatRed();
  expect([dailyBoss(db, rs).ready, dailyBoss(db, rs, Date.now() + 86400000 * 1.5).ready, rs.rematch.wins.trainer_red]).toEqual([false, true, 1]);
  expect(keys()).toEqual(['1', '7']);
  take('1');
  expect(keys()).toEqual([]);
  beatRed();
  take('7');
  expect([rs.party.slice(1).map((m) => m.key), giftOffer(db, world, rs, 'oak_starter')]).toMatchObject([['4', '1', '7'], { open: [], waitKo: '' }]);
  expect(normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'johto').rematch).toEqual(rs.rematch);
  // The way up to him stays open.
  expect(story.getStageGates(db, world, rs, 'jpg_mt_silver_cave').find((g) => g.to === 'jpg_red').unlocked).toBe(true);
});

test('마을의 선물: 이수재는 인주시티 뒤에, 단단지는 도구째로, 큰형님의 알은 부화한 뒤에 다음 것', () => {
  const rs = save();
  expect(giftOffer(db, world, rs, 'bill')).toBeNull();
  rs.completedStages = ['jh05_ecruteak_city'];
  expect(giftOffer(db, world, rs, 'bill').open.map((g) => g.key)).toEqual(['133']);
  expect(claimGift(db, rs, giftOffer(db, world, rs, 'shuckle').open[0]).mon).toMatchObject({ key: '213', level: 20, heldItem: 'berry-juice' });
  const egg = () => giftOffer(db, world, rs, 'primo').open.map((g) => g.key);
  for (const key of ['179', '194', '218']) {
    expect(egg()).toEqual([key]);
    const { mon } = claimGift(db, rs, giftOffer(db, world, rs, 'primo').open[0]);
    expect([mon.isEgg, egg()]).toEqual([true, []]);
    mon.isEgg = false;
  }
  expect(giftOffer(db, world, rs, 'primo')).toMatchObject({ open: [], waitKo: '' });
  // Whoever gives something away lives in a town that says so.
  for (const g of world.gifts.filter((x) => x.facility)) expect(world.towns.filter((t) => t.facilities.includes(g.facility)).map((t) => t.nameKo), g.id).toEqual([g.placeKo]);
});

test('교환: 규리는 알과 특별한 모습만 빼고 누구든 강철톤과 바꾸고, 미사는 신뇽♀만 받는다', () => {
  const rs = save({ completedStages: ['jpg_home'] });
  const jasmine = peopleAt(db, rs, 'olivine').find((p) => p.id === 'trade_steelix');
  expect(peopleAt(db, save(), 'olivine').some((p) => p.id === 'trade_steelix')).toBe(false);
  const put = (key, over) => { rs.party[1] = Object.assign(createMon(db, key, 33), over); return checkTrade(db, rs, jasmine, 1).ok; };
  expect([put('16', { isEgg: true }), put('487-origin'), put('16')]).toEqual([false, false, true]);
  expect(personState(rs, jasmine)).toBe('new');
  expect(tradeWith(db, rs, jasmine, 1).mon).toMatchObject({ key: '208', nickname: '철톤', level: 33, nature: 'brave', heldItem: 'soothe-bell', ability: 'rock-head', ot: { name: '규리' } });
  expect([personState(rs, jasmine), habitatLines(db, rs, '208').join()]).toEqual(['done', expect.stringContaining('규리가 어떤 포켓몬이든 바꿔 줘요')]);
  const misa = world.people.find((p) => p.id === 'trade_dodrio');
  rs.party[1] = createMon(db, '148', 40, { gender: 'm' });
  expect([checkTrade(db, rs, misa, 1), personState(rs, misa)]).toEqual([{ ok: false, label: '신뇽♀만 돼요' }, 'wait']);
  rs.party[1] = createMon(db, '148', 40, { gender: 'f' });
  expect([checkTrade(db, rs, misa, 1).ok, personState(rs, misa)]).toEqual([true, 'new']);
});

test('은빛산 정상: 싸라기눈이 처음부터 끝까지 내리고, 얼음 타입이 아니면 매 턴 1/16을 잃는다', () => {
  const run = (key) => {
    const rs = save({ stageId: 'jpg_red', party: [createMon(db, key, 100)] });
    const battle = createBattle(db, { regionState: rs, kind: 'wild', wildMon: createMon(db, '87', 50), stageId: 'jpg_red' });
    battle.enemySide.team[0].moves = [{ slug: 'growl', pp: 40, maxPp: 40 }];
    battle.playerSide.team[0].moves = [{ slug: 'splash', pp: 40, maxPp: 40 }];
    const events = [...battle.introEvents];
    for (let i = 0; i < 7; i += 1) events.push(...stepBattle(db, battle, { type: 'move', moveIdx: 0 }, rs).events);
    return { battle, texts: events.map((e) => e.text || '').join('|') };
  };
  const plain = run('143');
  const mon = plain.battle.playerSide.team[0];
  expect(plain.battle.weather).toBe('hail');
  expect(plain.texts).toContain('싸라기눈이 세차게 내리고 있다!');
  expect(mon.maxHp - mon.hp).toBe(7 * Math.floor(mon.maxHp / 16));
  const ice = run('471').battle;
  expect([ice.playerSide.team[0].hp, ice.enemySide.team[0].hp]).toEqual([ice.playerSide.team[0].maxHp, ice.enemySide.team[0].maxHp]);
});

test('놓친 표지 전설: 전당 등록 뒤 소문으로 돌아와 잡을 때까지 남는다', () => {
  for (const [cover, name] of [['250', '칠색조'], ['249', '루기아']]) {
    const rs = save({ johto: { cover }, completedStages: chain.slice(0, chain.indexOf('jh10_cover_legend') + 1), stageId: 'jh11_route_27', stageProgress: { ...DONE } });
    const lead = () => story.getLegendLeads(db, world, rs).find((l) => l.stageId === 'jh10_cover_legend');
    expect(lead()).toBeUndefined();
    Object.assign(rs, { championCleared: true, completedStages: chain.slice(0, chain.indexOf('jpg_home') + 1) });
    expect(lead().state, name).toBe('open');
    // First to the place it is told at, and up from there; once that is walked, straight to the scene.
    const [place, mapId] = cover === '250' ? ['jrt_bell_tower', 'BELL_TOWER'] : ['jrt_whirl_islands', 'WHIRL_ISLANDS'];
    expect([lead().mapId, story.travelToLead(db, world, rs, 'jh10_cover_legend')], name).toMatchObject([mapId, { ok: true, to: place }]);
    const spot = () => story.getStageGates(db, world, rs).find((g) => g.to === 'jh10_cover_legend');
    expect([spot().lead, spot().unlocked, spot().lockReasonKo], name).toEqual([true, false, expect.stringMatching(/가면 열려요$/)]);
    rs.completedStages.push(place);
    expect(spot().unlocked, name).toBe(true);
    Object.assign(rs, { stageId: 'jh11_route_27', stageProgress: { ...DONE } });
    expect(story.travelToLead(db, world, rs, 'jh10_cover_legend')).toMatchObject({ ok: true, to: 'jh10_cover_legend' });
    const now = () => story.getStageProgressSummary(db, rs);
    expect([now().phase, now().labelKo]).toEqual(['wildBoss', name]);
    const fight = (outcome) => {
      rs.stageProgress.lastBattle = { kind: 'wildBoss', outcome, stageId: rs.stageId, trainerIdx: null, rematch: false };
      if (outcome === 'caught') rs.pokedexCaught.push(cover);
      return story.advanceStage(db, rs, null, { world });
    };
    expect([fight('win').wildBossRetry, now().phase]).toEqual([true, 'wildBoss']);
    fight('caught');
    expect([now().phase, lead()]).toEqual(['complete', undefined]);
  }
});

test('32번도로 도구와 아저씨: 도로에서 만나고, 풀베기는 배지까지 있어야 닿는다', () => {
  expect(world.routeItems.route32_center).toBeUndefined();
  const rs = save({ stageId: 'jh03_route_32', hms: ['cut'], badges: ['zephyr'], completedStages: ['jh03_route_32'] });
  expect(peopleAt(db, rs, 'jh03_route_32').map((p) => p.id)).toContain('route32_lure');
  useRegion(db);
  try {
    const behindTree = () => countFinds(world, rs, 'jh03_route_32', db).items.find((i) => i.id === 'route_32_h3').lockKo;
    const near = () => inReach(world, rs, 'jh03_route_32').hidden.some((e) => e.id === 'route_32_h3');
    expect([behindTree(), near()]).toEqual(['인섹트배지가 있으면 쓸 수 있어요', false]);
    rs.badges.push('hive');
    expect([behindTree(), near()]).toEqual(['', true]);
    rs.hms = [];
    expect([behindTree(), near()]).toEqual(['풀베기가 있으면 닿을 수 있어요', false]);
    // The man in the well asks for two of them the same way.
    const well = world.people.find((p) => p.id === 'well_kings_rock');
    const asks = (hms, badges) => { Object.assign(rs, { hms, badges: db.rules.badges.slice(0, badges).map((b) => b.id) }); return personState(rs, well); };
    expect([asks(['surf'], 8), asks(['strength'], 8), asks(['strength', 'surf'], 2), asks(['strength', 'surf'], 8)]).toEqual(['wait', 'wait', 'wait', 'new']);
  } finally { useRegion(null); }
});

/* ------------------------------------------------------------------ on screen */

const errorsOf = (page) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
};
async function openJohto(page, over) {
  await openGame(page, { isAdmin: true });
  await patchState(page, async (whole, value) => {
    const { createEmptyRegionState: empty } = await import('/v2/games/pokemon/engine/state.mjs');
    const { createMon: make } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    whole.currentRegion = 'johto';
    whole.regions.johto = { ...empty('johto'), started: true, playerName: '금선', starterKey: '152', starterSlug: 'chikorita', party: [make(window.__pkDebug.getDb(), '152', 70)], ...value };
  }, over);
}
const open = async (page, id) => {
  const button = page.locator(`[data-pk-facility="${id}"]`);
  if (!await button.count()) await page.getByRole('button', { name: /마을 시설/ }).click();
  await button.click();
};

test('화면: 오박사에게서 고르고, 레드와 다시 겨루고, 비전머신 칸과 배지 케이스에 빈 값이 없다', async ({ page }) => {
  const errors = errorsOf(page);
  await openJohto(page, { stageId: 'jpg_oak_silver', completedStages: chain, stageProgress: DONE, championCleared: true, badges: db.rules.badges.map((b) => b.id), hms: ['cut'] });
  await open(page, 'oak_starter');
  await expect(page.locator('[data-pk-gift-pick]')).toHaveCount(3);
  await page.locator('[data-pk-gift-pick="kanto_squirtle"]').click();
  await page.locator('[data-pk-gift="kanto_squirtle"]').click();
  await expect(page.locator('.pk-modal')).toContainText('꼬부기를 받았다!');
  expect((await readState(page)).regions.johto.party.map((m) => m.key)).toEqual(['152', '7']);
  await patchState(page, (whole) => { whole.regions.johto.badges = ['zephyr']; });
  await page.evaluate(() => window.__pkDebug.openMenu('bag'));
  await page.getByRole('button', { name: '다음 주머니' }).click();
  await page.getByRole('button', { name: '이전 주머니' }).click();
  for (let i = 0; i < 8 && await page.locator('.pk-bagx-pocketname').textContent() !== '비전머신'; i += 1) await page.getByRole('button', { name: '다음 주머니' }).click();
  await expect(page.locator('.pk-modal')).toContainText('인섹트배지가 있으면 쓸 수 있어요');
  await expect(page.locator('.pk-modal')).toContainText('아직 받지 못했어요');
  await expect(page.locator('.pk-modal')).not.toContainText('undefined');
  await patchState(page, (whole) => { whole.regions.johto.stageId = 'jpg_red'; });
  await open(page, 'boss_again');
  await expect.poll(async () => (await readState(page)).regions.johto.activeBattle?.enemyTrainer?.id).toBe('trainer_red');
  await expect(page.locator('.pk-weather-pill')).toHaveText('싸라기눈'); // it never ends: no turns
  expect(errors).toEqual([]);
});

test('화면: 배지 케이스 그림이 없어도 깨진 그림이 없다', async ({ page }) => {
  await openJohto(page, { stageId: 'jh05_ecruteak_city', completedStages: chain.slice(0, 30), stageProgress: DONE, badges: ['zephyr', 'hive', 'plain'] });
  await page.evaluate(() => window.__pkDebug.openMenu('cards'));
  await expect(page.locator('.pk-tcard')).toBeVisible();
  await expect(page.locator('.pk-badge-case.is-bare .pk-badge-slot-btn')).toHaveCount(8);
  expect(await page.evaluate(async () => {
    const imgs = [...document.querySelectorAll('.pk-badge-case img')];
    await Promise.all(imgs.map((i) => i.decode().catch(() => {})));
    return imgs.filter((i) => !i.naturalWidth || /null|undefined/.test(i.src)).length;
  })).toBe(0);
});
