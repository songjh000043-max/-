/** Kanto from the first line to the stronger League, Mewtwo and Mew, played through the engine: three starters. Then what hangs on it: gifts, people, ghosts, coins, letters, ships. */
import { test, expect } from '@playwright/test';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import { createBattle, devWinBattle, stepBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import { countFinds, inReach, lookAround } from '../../public/v2/games/pokemon/engine/finds.mjs';
import { claimGift, claimStageGifts, giftOffer, meetGift } from '../../public/v2/games/pokemon/engine/gifts.mjs';
import { checkTrade, measure, meetGiver, peopleAt, peopleItemLines, personState, sizeRecord, tradeWith } from '../../public/v2/games/pokemon/engine/people.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { runSpeedMode, speedHoldReason } from '../../public/v2/games/pokemon/engine/speed.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { canStartLeague, leagueOptions, leagueRoom, meetOptions } from '../../public/v2/games/pokemon/engine/trainers.mjs';
import { drawWild, wildBattleOpts } from '../../public/v2/games/pokemon/engine/wild.mjs';
import { gameData, openGame, patchState, readState } from './games-kit.mjs';

const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items'].map((name) => [name, gameData(name)]));
const db = {
  ...shared, region: gameData('regions').find((r) => r.id === 'kanto'), rules: { ...gameData('rules'), ...gameData('kanto_rules') },
  story: gameData('kanto_story'), world: gameData('kanto_world'), rematches: gameData('kanto_rematches'), mapInfo: gameData('kanto_map_info'),
};
const { world } = db;
const { leagueStageIds: LEAGUE } = db.region;
const chain = [];
for (let s = db.story.stages[0]; s; s = story.getStage(db, s.nextStageId)) chain.push(s.id);
const upTo = (id) => chain.slice(0, chain.indexOf(id) + 1);
const DONE = { dialogueIdx: 999, afterDialogueIdx: 999, trainerIdx: 999, bossDone: true, rivalDone: true, wildBossDone: true };
const STARTERS = [['1', 'bulbasaur', '이상해씨', '138', '106'], ['4', 'charmander', '파이리', '140', '107'], ['7', 'squirtle', '꼬부기', '138', '107']];
const save = (over = {}) => normalizeRegionState({
  ...createEmptyRegionState('kanto'), started: true, playerName: '레드', starterKey: '1', starterSlug: 'bulbasaur',
  party: [createMon(db, '1', 70)], stageId: 'kt03_route_3', ...over,
}, 'kanto');
/** What a closed and reopened page would bring back. */
const kept = (rs, k) => (k === 'party' ? rs.party.map((m) => [m.uid, m.key, m.level, m.isEgg === true, m.heldItem || null]) : JSON.parse(JSON.stringify(rs[k] ?? null)));
const reopen = (rs) => normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'kanto');

/* ------------------------------------------------------------------ the whole way */

/** Wins the battle on hand and tells the story so. */
function win(rs, battle, meet = null) {
  if (meet) battle.meet = meet;
  const bag = { ...rs.bag };
  devWinBattle(db, battle, rs);
  Object.assign(rs, { bag, activeBattle: null }); // the developer's win fills the bag with everything: the doors must open without it
  return story.settleBattleWin(db, rs, battle, { world });
}

/** Loses against `opts` and walks back to the very place that asked for the battle. */
function loseAndReturn(rs, opts, log) {
  const at = rs.stageId;
  const before = [...rs.completedStages];
  const battle = createBattle(db, { regionState: rs, ...opts });
  battle.outcome = 'loss';
  expect(story.settleLoss(db, rs, battle, world).ok, at).not.toBe(false);
  story.whiteoutToCenter(db, rs, world);
  expect([rs.completedStages, rs.activeBattle, rs.party.every((m) => m.hp === m.maxHp)], at).toEqual([before, null, true]);
  if (world.leads.some((l) => l.stageId === at)) expect(story.travelToLead(db, world, rs, at).ok, at).toBe(true); // a rumour stays open until it is over
  for (let i = 0; i < 12 && rs.stageId !== at; i += 1) {
    const hop = story.nextStoryHop(db, world, rs);
    expect(hop?.gate, `${at}: 진 뒤 ${rs.stageId}에서 돌아갈 문`).toMatchObject({ unlocked: true });
    expect(story.travelThroughGate(db, world, rs, hop.gate.to).ok).toBe(true);
  }
  expect(rs.stageId).toBe(at);
  log.lost.push(at);
}

/** The whole League once more. `loseAt`: the room where it goes wrong the first time. */
function strongLeague(rs, log) {
  const { league } = db.rematches;
  expect([story.advanceStage(db, rs, null, { world }).ok, canStartLeague(rs, db)]).toEqual([false, true]);
  for (const loseAt of [2, null]) {
    rs.leagueRun = { step: 0 };
    while (rs.leagueRun) {
      expect(rs.completedStages, `${rs.leagueRun.step}`).not.toContain('kpg_league_rematch');
      const room = leagueRoom(db, rs);
      const strong = league[room.trainer.id];
      const team = strong.party || strong.partyByStarter[rs.starterSlug];
      expect([room.trainer.party, room.trainer.healItems, room.trainer.partyByStarter], room.trainer.id).toEqual([team, strong.healItems, undefined]);
      const opts = leagueOptions(room);
      const battle = createBattle(db, { regionState: rs, ...opts });
      expect(battle.enemySide.team.map((m) => [m.key, m.level]), room.trainer.id).toEqual(team.map((m) => [m.key, m.level]));
      if (room.step === loseAt) {
        battle.meet = opts.meet;
        battle.outcome = 'loss';
        story.settleLoss(db, rs, battle, world);
        story.whiteoutToCenter(db, rs, world);
        expect([rs.leagueRun, rs.completedStages.includes('kpg_league_rematch'), Number(rs.leagueStrongWins) || 0, canStartLeague(rs, db)]).toEqual([null, false, 0, true]);
        break;
      }
      if (loseAt === null) log.league.push(room.trainer.id);
      expect(win(rs, battle, opts.meet).ok, room.trainer.id).toBe(true);
    }
  }
  expect([rs.leagueStrongWins, rs.completedStages.at(-1), log.league]).toEqual([1, 'kpg_league_rematch', Object.keys(league)]);
  return { ok: true };
}

/** One step of what is on screen, as a player would take it. */
function step(rs, log) {
  const summary = story.getStageProgressSummary(db, rs);
  const { phase, stage } = summary;
  if (stage.id === 'kt06_pokemon_tower' && phase === 'trainer' && !log.ghosts) {
    // Looking around before the Silph Scope: nobody can fight what cannot be made out, running away always works.
    const battle = createBattle(db, { regionState: rs, ...wildBattleOpts(story.findWild(db, stage, rs), stage.id) });
    expect([battle.disguise?.as, stepBattle(db, battle, { type: 'run' }, rs)]).toMatchObject(['ghost', { outcome: 'ran', turnCost: 0 }]);
    log.ghosts += 1;
  }
  if (phase === 'dialogue' || phase === 'afterDialogue') {
    const line = summary.lines[summary.current];
    expect(story.formatStoryText(line.text, rs, db), stage.id).not.toMatch(/[{}]|undefined|null/);
    if (line.ask) return story.answerStoryAsk(db, rs, line.ask === 'gender' ? 'female' : '');
    if (line.choices) {
      const on = line.choices.filter((c) => !c.back && !c.retry);
      story.settleChoice(db, rs, on.find((c) => log.picks.includes(c.set?.value)) || on.find((c) => !c.set));
    }
    return story.advanceStage(db, rs, null, { world });
  }
  if (summary.waiting) {
    expect(stage.id).toBe('kpg_league_rematch');
    return strongLeague(rs, log);
  }
  if (phase === 'starter') return story.pickStarter(db, rs, log.starter);
  if (phase === 'visit') return { ok: story.enterVisit(db, rs) };
  const street = phase === 'town' && summary.must.rest[0];
  let opts = null;
  if (phase === 'wild') opts = wildBattleOpts(story.findWild(db, stage, rs, { roamers: false }), stage.id);
  if (street) opts = meetOptions(db, rs, street.trainer, street.place);
  if (phase === 'trainer') opts = { ...story.getTrainerBattle(db, rs, summary), trainerIdx: summary.trainerIdx };
  if (phase === 'boss') opts = story.getBossBattle(rs, summary);
  if (phase === 'wildBoss') opts = { kind: 'wildBoss', wildMon: story.makeWildBoss(db, stage), catchable: true, stageId: stage.id };
  if (opts) {
    if (log.lose.includes(stage.id) && ['boss', 'wildBoss'].includes(phase) && !log.lost.includes(stage.id)) {
      loseAndReturn(rs, opts, log);
      return { ok: true };
    }
    const battle = createBattle(db, { regionState: rs, ...opts });
    if (summary.rivalBattle) log.rivals.push([stage.id, battle.enemySide.team.map((m) => m.key).join()]);
    if (opts.enemyTrainer) log.met.push(opts.enemyTrainer.id);
    if (phase === 'wildBoss' && story.mustCatch(stage, rs)) {
      battle.outcome = 'caught';
      rs.activeBattle = null;
      rs.pokedexCaught.push(stage.wildBoss.key);
      rs.stageProgress.lastBattle = { kind: 'wildBoss', outcome: 'caught', stageId: stage.id, trainerIdx: null, rematch: false };
      return story.settleBattleWin(db, rs, battle, { world });
    }
    return win(rs, battle, opts.meet);
  }
  if (!rs.completedStages.includes(stage.id)) return story.advanceStage(db, rs, null, { world });
  const hop = story.nextStoryHop(db, world, rs);
  return hop ? story.travelThroughGate(db, world, rs, hop.gate.to) : { ok: false, reason: '갈 곳 없음' };
}

const KEPT = ['completedStages', 'stageId', 'stageProgress', 'stageProgressMemo', 'kanto', 'badges', 'hms', 'bag', 'party', 'giftsClaimed', 'trainerWins', 'money'];

/** Plays on until `goal` is over. The page is closed and opened again every now and then. */
function playUntil(rs, log, goal) {
  for (let i = 0; i < 20000 && !rs.completedStages.includes(goal); i += 1) {
    const at = rs.stageId;
    const res = step(rs, log);
    if (!res?.ok) throw new Error(`막힘: ${at} ${story.getStageProgressSummary(db, rs).phase} ${res?.reason || ''}`);
    if (!world.gates[rs.stageId] && !LEAGUE.includes(rs.stageId)) throw new Error(`길 밖: ${rs.stageId}`);
    for (const id of rs.completedStages) if (!log.order.includes(id)) log.order.push(id);
    log.steps += 1;
    if (log.steps % 25) continue;
    const again = reopen(rs);
    for (const k of KEPT) expect(kept(again, k), `${rs.stageId} ${k}`).toEqual(kept(rs, k));
    for (const k of Object.keys(rs)) delete rs[k];
    Object.assign(rs, again);
  }
  expect(rs.completedStages, goal).toContain(goal);
}

/** Walks to a side place through open doors, playing whatever stands between. */
function walkTo(rs, log, goal) {
  for (let i = 0; i < 400 && !rs.completedStages.includes(goal); i += 1) {
    if (!rs.completedStages.includes(rs.stageId)) { playUntil(rs, log, rs.stageId); continue; }
    const from = new Map([[rs.stageId, null]]);
    let next = null;
    for (const id of from.keys()) {
      if (id === goal || (!next && id !== rs.stageId && !rs.completedStages.includes(id))) next = id;
      if (id === goal) break;
      if (id !== rs.stageId && !rs.completedStages.includes(id)) continue;
      for (const g of story.getStageGates(db, world, { ...rs, stageId: id, stageProgress: { ...DONE } }, id)) if (g.unlocked && !g.lead && !from.has(g.to)) from.set(g.to, id);
    }
    expect(next, `${goal}: ${rs.stageId}에서 갈 길`).not.toBeNull();
    while (from.get(next) !== rs.stageId) next = from.get(next);
    const res = story.travelThroughGate(db, world, rs, next);
    if (!res.ok) throw new Error(`막힘: ${rs.stageId} → ${next} ${res.reason}`);
  }
  expect(rs.completedStages, goal).toContain(goal);
}

for (const [starter, slug, nameKo, fossil, dojo] of STARTERS) {
  test(`완주: ${nameKo}, 첫 줄부터 강해진 리그와 뮤츠·뮤까지 (지고, 껐다 켜며)`, () => {
    test.setTimeout(180000);
    const rs = reopen({ ...createEmptyRegionState('kanto'), storyRev: db.region.storyRev, started: true, stageId: db.region.startStageId });
    const log = { starter, picks: [fossil, dojo], steps: 0, ghosts: 0, order: [], met: [], rivals: [], lost: [], league: [], lose: ['kt02_pewter_gym', 'kt09_silph_co_top', ...LEAGUE, 'kpg_mewtwo'] };
    // One of the three fetches the bicycle and rides down the Cycling Road; the others go round by the snoring one of Route 12.
    const rides = starter === '4';
    playUntil(rs, log, 'kt05_ss_anne_captain');
    if (rides) for (const id of ['vermilion_voucher', 'cerulean_bike']) expect(meetGiver(rs, world.people.find((p) => p.id === id)).ok, id).toBe(true);
    playUntil(rs, log, 'kt14_champion_green');
    expect([rs.starterKey, rs.starterSlug, rs.badges.length, rs.championCleared, rs.hallOfFame.length, rs.kanto.fossil]).toEqual([starter, slug, 8, true, 1, fossil]);
    playUntil(rs, log, 'kpg_national_dex');
    claimStageGifts(db, world, rs);
    expect(rs.giftsClaimed.filter((id) => id.startsWith('starter_rest_')).sort()).toEqual(STARTERS.filter(([key]) => key !== starter).map(([, s]) => `starter_rest_${s}`));
    playUntil(rs, log, 'kpg_league_rematch');
    expect(chain.filter((id) => !log.order.includes(id))).toEqual(rides ? [] : ['kt10_route_17', 'kt10_route_18']);
    expect(log.lost).toEqual(['kt02_pewter_gym', 'kt09_silph_co_top', ...LEAGUE]);
    expect(log.ghosts).toBeGreaterThan(0);
    // Every meeting with Green answers the starter; nobody of the road is fought twice.
    for (const [id, team] of log.rivals) expect(team, id).toBe(story.getStage(db, id).starterRival[slug].party.map((m) => m.key).join());
    expect(log.rivals.length).toBeGreaterThan(5);
    const road = log.met.filter((id) => !/^(rival|leader|elite|champion|boss)/.test(id));
    expect(road.filter((id, i) => road.indexOf(id) !== i)).toEqual([]);
    // The things of the story are there once.
    expect(['silph-scope', 'lift-key', 'card-key', 'secret-key'].map((s) => rs.bag[s])).toEqual([1, 1, 1, 1]);

    // The dojo, where the other of the two never comes.
    walkTo(rs, log, 'krt_fighting_dojo');
    claimStageGifts(db, world, rs);
    expect([rs.kanto.dojo, rs.giftsClaimed.filter((id) => id.startsWith('hitmon'))]).toEqual([dojo, [dojo === '106' ? 'hitmonlee' : 'hitmonchan']]);

    // The rumours after the League. Whatever a rumour waits for is walked first.
    for (const { stageId, need } of world.leads) {
      const state = () => story.getLegendLeads(db, world, rs).find((l) => l.stageId === stageId)?.state;
      for (const id of need.stages || []) walkTo(rs, log, id);
      if (need.rule) {
        expect(state(), `${stageId}: 150마리 전`).not.toBe('open');
        rs.pokedexCaught = Array.from({ length: 150 }, (_, i) => String(i + 1));
      }
      if (rs.completedStages.includes(stageId)) continue; // met on the way
      expect(state(), stageId).toBe('open');
      expect(story.travelToLead(db, world, rs, stageId).ok, stageId).toBe(true);
      if (rs.stageId !== stageId) walkTo(rs, log, stageId);
      else playUntil(rs, log, stageId);
    }
    expect(rs.completedStages).toEqual(expect.arrayContaining(['krt_zapdos', 'krt_articuno', 'krt_moltres', 'kpg_mewtwo', 'kpg_mansion_journal', 'kpg_mew']));
    expect([rs.kanto.diaries.length, ['144', '145', '146', '150', '151'].every((k) => rs.pokedexCaught.includes(k)), log.lost.at(-1)]).toEqual([4, true, 'kpg_mewtwo']);
    for (const k of KEPT) expect(kept(reopen(rs), k), k).toEqual(kept(rs, k));
  });
}

/* ------------------------------------------------------------------ gifts and people */

test('마을의 선물: 잉어킹은 500원, 이브이는 한 번, 화석은 가진 것만 되살리고 하나씩 맡긴다', () => {
  const rs = save({ completedStages: upTo('kt11_cinnabar_island'), money: 499, bag: {} });
  const offer = (id) => giftOffer(db, world, rs, id);
  const [karp] = offer('magikarp_man').open;
  expect([claimGift(db, rs, karp).reason, rs.money, rs.party.length]).toEqual(['돈이 모자라요.', 499, 1]);
  rs.money = 700;
  expect([claimGift(db, rs, karp).mon.key, rs.money, offer('magikarp_man').open, claimGift(db, rs, karp).ok]).toEqual(['129', 200, [], false]);
  expect(offer('mansion_roof').open.map((g) => g.key)).toEqual(['133']);
  // Nothing to revive: he asks for a fossil and hands nothing over.
  expect(offer('fossil_lab')).toMatchObject({ open: [], waitKo: '', last: { thanksKo: expect.stringContaining('갖고 있지 않군') } });
  rs.bag = { 'old-amber': 2, 'helix-fossil': 1 };
  expect(offer('fossil_lab').open.map((g) => g.key)).toEqual(['138', '142']);
  expect(offer('fossil_lab').open.every((g) => g.askKo && g.offerKo && g.thanksKo)).toBe(true);
  expect(claimGift(db, rs, offer('fossil_lab').open[1]).mon.key).toBe('142');
  expect(rs.bag).toEqual({ 'old-amber': 1, 'helix-fossil': 1 });
  expect(claimGift(db, rs, offer('fossil_lab').open[0]).mon.key).toBe('138');
  expect([rs.bag, offer('fossil_lab').open]).toEqual([{ 'old-amber': 1 }, []]);
  expect(giftOffer(db, world, save(), 'fossil_lab')).toBeNull();
  for (const g of world.gifts.filter((x) => x.facility)) expect(world.towns.filter((t) => t.facilities.includes(g.facility)), g.id).toHaveLength(1);
});

test('여행하는 신사: 맨 앞 포켓몬이 아주 잘 따라야 토게피의 알을 맡긴다', () => {
  const rs = save({ completedStages: ['kpg_water_labyrinth'], stageId: 'kpg_water_labyrinth' });
  const p = peopleAt(db, rs, 'kpg_water_labyrinth').find((x) => x.id === 'togepi_gentleman');
  rs.party[0].happiness = 254;
  expect([personState(rs, p), meetGift(db, world, rs, p)]).toEqual(['wait', { ok: false, lineKo: p.waitKo }]);
  rs.party[0].happiness = 255;
  expect([personState(rs, p), meetGift(db, world, rs, p)]).toMatchObject(['new', { ok: true, lineKo: p.lineKo, mon: { isEgg: true, speciesKey: '175' } }]);
  expect([personState(rs, p), meetGift(db, world, rs, p).ok, rs.party.length]).toEqual(['done', false, 2]);
});

test('주민: 조수는 잡은 수를 보고, 음료는 하나만 받고, 만청은 고르지 않은 화석을 준다', () => {
  const rs = save({ pokedexCaught: Array.from({ length: 19 }, (_, i) => String(i + 1)), bag: { lemonade: 3 }, kanto: { fossil: '138' }, completedStages: ['kt14_champion_green'] });
  const by = (id) => world.people.find((p) => p.id === id);
  expect(meetGiver(rs, by('aide_everstone'))).toMatchObject({ ok: false, lineKo: expect.stringContaining('20종류') });
  rs.pokedexCaught.push('20');
  expect(meetGiver(rs, by('aide_everstone')).ok).toBe(true);
  expect([meetGiver(rs, by('roof_lemonade')).ok, rs.bag.lemonade, meetGiver(rs, by('memorial_facade')).ok, rs.bag.lemonade]).toEqual([true, 2, true, 1]);
  const miguel = () => peopleAt(db, rs, 'kt03_mt_moon').map((p) => p.id);
  expect(miguel()).toEqual(['miguel_dome_fossil']);
  rs.kanto.fossil = '140';
  expect(miguel()).toEqual(['miguel_helix_fossil']);
});

test('교환과 크기: 데려온 쪽에 맞는 포켓몬이 오고, 기록은 사람마다 따로 남는다', () => {
  const rs = save();
  const by = (id) => world.people.find((p) => p.id === id);
  for (const [id, sent, came] of [['trade_nidoran_f', '29', '32'], ['trade_nidorina', '33', '30'], ['trade_lickitung', '80', '108'], ['trade_mr_mime', '63', '122']]) {
    rs.party[1] = createMon(db, '16', 20);
    expect([personState(rs, by(id)), checkTrade(db, rs, by(id), 1).ok], id).toEqual(['wait', false]);
    rs.party[1] = createMon(db, sent, 20);
    expect([personState(rs, by(id)), tradeWith(db, rs, by(id), 1).mon.key, personState(rs, by(id))], id).toEqual(['new', came, 'done']);
    expect(tradeWith(db, rs, by(id), 1).ok, id).toBe(false);
  }
  expect(peopleItemLines(db).filter(([slug]) => !db.items[slug] && !slug?.startsWith('tm-'))).toEqual([]);
  const karp = by('route12_magikarp');
  const bug = by('water_path_heracross');
  expect([sizeRecord(rs), sizeRecord(rs, karp), sizeRecord(rs, bug)]).toEqual([600, 900, 1500]);
  const big = Array.from({ length: 60 }, () => createMon(db, '129', 20)).find((mon) => { rs.party[1] = mon; return personState(rs, karp) === 'new'; });
  expect(big).toBeTruthy();
  const res = measure(rs, karp, 1);
  expect([res.state, res.items, sizeRecord(rs, karp), sizeRecord(rs, bug), sizeRecord(rs)]).toEqual(['bigger', karp.items, res.mm, 1500, 600]);
  expect(measure(rs, karp, 1).state).toBe('same');
  expect(sizeRecord(reopen(rs), karp)).toBe(res.mm);
  expect(measure(rs, bug, 1).ok).toBe(false);
});

/* ------------------------------------------------------------------ the tower, the coins, the letters */

test('포켓몬타워의 유령: 정체도 도감도 없고, 싸울 수 없고, 언제나 달아날 수 있다', async () => {
  const rs = save({ stageId: 'kt06_pokemon_tower', completedStages: upTo('kt06_pokemon_tower').slice(0, -1), stageProgress: { dialogueIdx: 999 }, bag: { 'poke-ball': 5 } });
  const stage = story.getStage(db, 'kt06_pokemon_tower');
  const seen = [...rs.pokedexSeen];
  const found = story.findWild(db, stage, rs);
  const battle = createBattle(db, { regionState: rs, ...wildBattleOpts(found, stage.id) });
  expect([battle.enemySide.team[0].nickname, battle.catchable, battle.canRun, rs.pokedexSeen]).toEqual(['유령', false, true, seen]);
  expect(speedHoldReason(db, rs, battle)).toBe('실프스코프가 있어야 해요');
  const pp = battle.playerSide.team[0].moves.map((m) => m.pp);
  const hp = [battle.playerSide.team[0].hp, battle.enemySide.team[0].hp];
  const turn = stepBattle(db, battle, { type: 'move', moveIdx: 0 }, rs);
  expect(turn.events.map((e) => e.text).join('|')).toMatch(/무서워서 움직일 수 없다!\|유령: 물러가라/);
  expect([turn.turnCost, turn.outcome, battle.playerSide.team[0].moves.map((m) => m.pp), [battle.playerSide.team[0].hp, battle.enemySide.team[0].hp]]).toEqual([0, null, pp, hp]);
  expect(stepBattle(db, battle, { type: 'ball', itemSlug: 'poke-ball' }, rs).events[0].invalid).toBe(true);
  expect([stepBattle(db, battle, { type: 'run' }, rs).outcome, rs.bag['poke-ball'], rs.stageProgress.wildSteps]).toEqual(['ran', 5, 1]);
  // Speed mode leaves the one on hand to the player.
  createBattle(db, { regionState: rs, ...wildBattleOpts(story.findWild(db, stage, rs), stage.id) });
  expect(await runSpeedMode(db, rs, { points: { spend: () => true, balance: () => 50 } }, { world, maxTurns: 5 })).toMatchObject({ turns: 0, reason: 'by_hand', holdKo: '실프스코프가 있어야 해요' });
  rs.activeBattle = null;
  rs.bag['silph-scope'] = 1;
  const plain = story.findWild(db, stage, rs);
  expect([plain.disguise, rs.pokedexSeen.includes(String(plain.mon.key))]).toEqual([undefined, true]);
});

test('게임코너의 숨은 코인: 코인케이스가 있어야 줍고, 가방이 아니라 케이스로 들어간다', () => {
  const rs = save({ stageId: 'kt07_celadon_city', completedStages: upTo('kt07_celadon_city'), dowsing: 'celadon', bag: { 'dowsing-machine': 1 } });
  const coins = () => inReach(world, rs, 'celadon').hidden.filter((e) => e.item === 'coins').length;
  const listed = countFinds(world, rs, 'celadon', db).items.filter((i) => i.nameKo === '코인');
  expect([coins(), listed.length, new Set(listed.map((i) => i.lockKo))]).toEqual([0, 12, new Set(['코인케이스가 있으면 주울 수 있어요'])]);
  rs.bag['coin-case'] = 1;
  expect(coins()).toBe(12);
  for (let i = 0; i < 60 && coins(); i += 1) lookAround(db, world, rs, 'celadon');
  expect([coins(), rs.gameCorner.coins, rs.bag.coins, rs.bag['coin-case']]).toEqual([0, 260, undefined, 1]);
});

test('이야기가 건네는 열쇠는 바닥에 한 번 더 놓이지 않는다', () => {
  const twice = Object.entries(world.routeItems).flatMap(([id, { field }]) => field.filter((e) => !e.story
    && /key|scope|teeth/.test(e.item) && story.getStage(db, id)?.rewardItems.some((r) => r.slug === e.item)).map((e) => e.id));
  expect(twice).toEqual([]);
  expect(Object.values(world.routeItems).flatMap((v) => v.field).filter((e) => e.story).map((e) => e.item).sort()).toEqual(['card-key', 'gold-teeth', 'lift-key', 'secret-key', 'silph-scope']);
  const rs = save({ completedStages: ['kt07_rocket_hideout'] });
  expect(countFinds(world, rs, 'kt07_rocket_hideout', db).items.map((i) => i.slug)).not.toContain('silph-scope');
});

test('안농 석실 7곳: 뽑힌 줄의 글자가 나와 28글자를 모두 만날 수 있다', () => {
  const met = new Set();
  for (const stage of db.story.stages.filter((s) => /^kpg_\w+_chamber$/.test(s.id))) {
    const rs = save({ stageId: stage.id, completedStages: db.story.stages.map((s) => s.id) });
    const own = new Set(stage.encounters.pool.flatMap((e) => e.looks));
    const here = new Set(Array.from({ length: 1500 }, () => drawWild(db, stage, rs).mon.look || own.values().next().value));
    expect([...here].filter((l) => !own.has(l)), stage.id).toEqual([]);
    for (const l of here) met.add(l);
  }
  expect(met.size).toBe(28);
});

/* ------------------------------------------------------------------ on screen */

/** The region is not open for everybody yet. */
async function openKanto(page, over) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route(/\/data\/regions\.json$/, (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(gameData('regions').map((r) => (r.id === 'kanto' ? { ...r, playable: true } : r))) }));
  await openGame(page, { isAdmin: true });
  const at = (value) => patchState(page, async (whole, v) => {
    const { createEmptyRegionState: empty } = await import('/v2/games/pokemon/engine/state.mjs');
    const { createMon: make } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const { party = [['1', 70]], ...rest } = v;
    whole.currentRegion = 'kanto';
    whole.regions.kanto = { ...empty('kanto'), started: true, playerName: '레드', starterKey: '1', starterSlug: 'bulbasaur', money: 5000, party: party.map(([key, level]) => make(window.__pkDebug.getDb(), key, level, { shiny: false })), ...rest };
  }, value);
  await at(over);
  return { errors, at, now: async () => (await readState(page)).regions.kanto };
}
const shot = async (page, name) => { if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/kanto-${name}.png` }); };
const openFacility = async (page, id) => {
  const button = page.locator(`[data-pk-facility="${id}"]`);
  if (!await button.count()) await page.getByRole('button', { name: /마을 시설/ }).click();
  await button.click();
};
const talkTo = async (page, id) => {
  await openFacility(page, 'people');
  await page.locator(`[data-pk-destination="${id}"]`).first().click();
};

test('화면: 항구의 배편은 단추 하나로 묶이고, 고르면 그 섬으로 간다', async ({ page }) => {
  const { errors, now } = await openKanto(page, { stageId: 'kt05_vermilion_city', completedStages: db.story.stages.map((s) => s.id), stageProgress: DONE, championCleared: true, bag: { 'tri-pass': 1, 'rainbow-pass': 1 } });
  const ship = page.locator('[data-pk-gate="ferries"]');
  await expect(ship).toHaveCount(1);
  await expect(ship).toContainText('바다날쌩마호');
  await expect(page.locator('[data-pk-gate^="kpg_"], [data-pk-gate="kt12_one_island"]')).toHaveCount(0);
  await ship.click();
  await expect(page.locator('[data-pk-ferry]')).toHaveCount(7);
  await shot(page, 'ferry');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-pk-ferry]')).toHaveCount(0);
  await ship.click();
  await page.locator('[data-pk-ferry="kpg_five_island"]').click();
  await expect.poll(async () => (await now()).stageId).toBe('kpg_five_island');
  expect(errors).toEqual([]);
});

test('화면: 화석 박사는 가진 화석만 묻고, 신사는 알을, 교환은 두 갈래를 모두 보여 준다', async ({ page }) => {
  const all = db.story.stages.map((s) => s.id);
  const base = { completedStages: all, stageProgress: DONE, championCleared: true };
  const { errors, at, now } = await openKanto(page, { ...base, stageId: 'kt11_cinnabar_island', bag: { 'old-amber': 1, 'dome-fossil': 1 } });
  await openFacility(page, 'fossil_lab');
  await expect(page.locator('[data-pk-gift-pick]')).toHaveCount(2);
  await shot(page, 'fossil');
  await page.locator('[data-pk-gift-pick="fossil_aerodactyl"]').click();
  await page.locator('[data-pk-gift="fossil_aerodactyl"]').click();
  await expect(page.locator('.pk-modal')).toContainText('프테라를 받았다!');
  expect([(await now()).bag, (await now()).party.map((m) => m.key)]).toEqual([{ 'dome-fossil': 1 }, ['1', '142']]);
  await at({ ...base, stageId: 'krt_route_11', party: [['1', 70], ['33', 20]] });
  await talkTo(page, 'trade_nidorina');
  await expect(page.locator('.pk-modal .pk-ppl-row')).toHaveCount(2);
  await shot(page, 'trade');
  await at({ ...base, stageId: 'krt_route_12', party: [['1', 70], ['129', 20]] });
  await talkTo(page, 'route12_magikarp');
  await expect(page.locator('.pk-modal')).toContainText('지금까지 가장 큰 잉어킹 · 90.0cm');
  await expect(page.locator('.pk-modal')).not.toContainText(/총어|[{}]|undefined/);
  await shot(page, 'size');
  expect(errors).toEqual([]);
});

test('화면: 유령은 이름을 감추고, 달아나면 길이 이어진다', async ({ page }) => {
  const { errors, now } = await openKanto(page, { stageId: 'kt06_pokemon_tower', completedStages: upTo('kt06_pokemon_tower'), stageProgress: DONE });
  await page.evaluate(() => { globalThis.__pkFastAnim = true; });
  await page.locator('[data-pk-action="wild"]').click();
  await expect.poll(async () => (await now()).activeBattle?.disguise?.as).toBe('ghost');
  await expect(page.locator('.pk-root')).toContainText('유령');
  await expect(page.locator('.pk-root')).not.toContainText(/고오스|고우스트|탕구리/);
  await shot(page, 'ghost');
  expect(errors).toEqual([]);
});

test('화면: 타운맵은 패스로 갈 수 있는 섬의 쪽만 연다', async ({ page }) => {
  const base = { stageId: 'kt05_vermilion_city', completedStages: upTo('kt05_vermilion_city'), stageProgress: DONE, visitedFlyIds: ['PALLET_TOWN', 'VERMILION_CITY'] };
  const { errors, at } = await openKanto(page, base);
  const pages = async (bag) => {
    await at({ ...base, bag });
    await page.getByRole('button', { name: '타운맵', exact: true }).click();
    await expect(page.locator('.pk-tmap-img')).toBeVisible();
    const names = await page.locator('[data-pk-map-page]').allTextContents();
    return names;
  };
  expect(await pages({})).toEqual([]);
  expect(await pages({ 'tri-pass': 1 })).toEqual(['본토', '1·2·3섬']);
  expect(await pages({ 'rainbow-pass': 1 })).toEqual(['본토', '1·2·3섬', '4·5섬', '6·7섬']);
  await shot(page, 'pages');
  expect(errors).toEqual([]);
});
