/** Johto: the bug-catching contest of the National Park — tables, opponents, score, places and prizes, and one contest played through. */
import { test, expect } from '@playwright/test';
import {
  createEmptyRegionState, createEmptySave, depositToCrossRegionBank, depositToPC, moveOrSwapSlot, normalizeRegionState, releasePokemon, reorderParty,
} from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import {
  chooseCaught, contestOf, contestOver, contestScore, drawContestWild, drawOpponents, joinBlock, joinContest, normalizeBugContest, rankContest, searchContest,
  settleContest, stepContest, afterContestBattle, claimPendingPrize, nextTable,
} from '../../public/v2/games/pokemon/engine/bug_contest.mjs';
import { payThenDo } from '../../public/v2/games/pokemon/engine/points.mjs';
import { expectNoOverflow, gameData, openGame, patchState, readState, sentSave } from './games-kit.mjs';

const pokedex = gameData('pokedex');
Object.setPrototypeOf(pokedex.species, pokedex.trainerSpecies || Object.prototype);
const data = gameData('johto_facilities');
const db = {
  pokedex, ...Object.fromEntries(['moves', 'abilities', 'items'].map((name) => [name, gameData(name)])),
  region: gameData('regions').find((r) => r.id === 'johto'), rules: { ...gameData('rules'), ...gameData('johto_rules') },
  story: gameData('johto_story'), world: gameData('johto_world'), facilities: data,
};
const done = (until) => { const ids = db.story.stages.map((s) => s.id); return ids.slice(0, ids.indexOf(until) + 1); };
/** A save standing at `stageId`, everything up to `until` behind it. */
function saveAt(stageId, { until = stageId.startsWith('jrt_') ? 'jh04_goldenrod_city' : stageId, party = [['157', 40]], ...more } = {}) {
  const rs = createEmptyRegionState('johto');
  return Object.assign(rs, {
    started: true, playerName: '금선', playerGender: 'female', stageId, completedStages: [...new Set([...done(until), stageId])], money: 50000,
    party: party.map(([key, level, opts]) => createMon(db, key, level, opts)),
    badges: ['zephyr', 'hive', 'plain'], stageProgress: { dialogueIdx: 99, afterDialogueIdx: 99, wildWins: 99, trainerIdx: 99, bossDone: true },
  }, more);
}
const seq = (...values) => { let i = 0; return () => values[Math.min(i++, values.length - 1)]; };

/** Opens the game in Johto on the save `rs`, which is not open for everybody yet: an app that is opened again would go back to the first region. */
async function openJohto(page, rs, { points = 500, key = 'dc-game:pokemon:johto-facilities' } = {}) {
  await page.route(/\/data\/regions\.json$/, (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(gameData('regions').map((r) => (r.id === 'johto' ? { ...r, playable: true } : r))) }));
  await openGame(page, { points, key });
  await patchState(page, (save, region) => { save.currentRegion = 'johto'; save.regions.johto = region; }, rs);
}
/** A place of the board: a button of its own, or an entry of the group that holds it (`마을 시설`, `근처 시설`). */
const place = (page, id) => page.locator(`[data-pk-facility="${id}"], [data-pk-hub-holds~="${id}"]`);
async function openPlace(page, id) {
  await place(page, id).first().click();
  const entry = page.locator(`.pk-hub-menu [data-pk-facility="${id}"]`);
  if (await entry.count()) await entry.click();
}
const region = async (page) => (await readState(page)).regions.johto;

const cfg = data.bugContest;
const PARK = 'jh05_national_park';
const TIERS = ['basic', '2', '4', '6'];

/* ------------------------------------------------------------------ rules */

test('출현표: 네 표 모두 열 줄에 합이 100이고, 스라크와 쁘사이저가 5%씩 있다', () => {
  expect(Object.keys(cfg.tables).sort()).toEqual([...TIERS].sort());
  for (const id of TIERS) {
    const rows = cfg.tables[id];
    expect([rows.length, rows.reduce((n, r) => n + r.rate, 0)], id).toEqual([10, 100]);
    expect(rows.slice(-2).map((r) => [r.key, r.rate, r.score]), id).toEqual([['123', 5, 100], ['127', 5, 100]]);
    for (const r of rows) expect(pokedex.species[r.key]?.types, `${id} ${r.key}`).toContain('bug');
  }
  expect(drawContestWild(cfg.tables.basic, seq(0, 0))).toEqual({ key: '10', level: 7 });
  expect(drawContestWild(cfg.tables.basic, seq(0.19, 0.999))).toEqual({ key: '10', level: 18 });
  expect(drawContestWild(cfg.tables.basic, seq(0.2, 0))).toEqual({ key: '13', level: 7 });
  expect(drawContestWild(cfg.tables['6'], seq(0.9, 0))).toEqual({ key: '123', level: 27 });
  expect(drawContestWild(cfg.tables['4'], seq(0.999, 0.999))).toEqual({ key: '127', level: 28 });
});

test('빛나는부적: 대회의 포켓몬도 세 배 잘 빛난다', () => {
  const real = Math.random;
  const shiny = (bag, n) => {
    const rs = saveAt(PARK);
    rs.bag = bag;
    joinContest(db, cfg, rs, { now: new Date(2026, 0, 6, 12), rng: () => 0 });
    Math.random = () => n / 4096;
    try { return searchContest(db, cfg, rs, { rng: () => 0 }).mon?.shiny; } finally { Math.random = real; }
  };
  expect([shiny({}, 0.9), shiny({}, 1), shiny({ 'shiny-charm': 1 }, 2.9), shiny({ 'shiny-charm': 1 }, 3)]).toEqual([true, false, true, false]);
});

test('상대: 열 명 가운데 서로 다른 다섯 명, 점수는 기준 ± 폭 안이고 표에 나오는 종만 잡는다', () => {
  expect(cfg.opponents.map((o) => o.nameKo)).toEqual(['미키', '태민', '혜리', '인명', '정남', '웅일', '미지', '희주', '동석', '지선']);
  for (const table of TIERS) {
    const keys = new Set(cfg.tables[table].map((r) => r.key));
    for (const o of cfg.opponents) for (const p of o.picks[table]) expect(keys.has(p.key), `${table} ${o.nameKo} ${p.key}`).toBe(true);
    for (let i = 0; i < 60; i += 1) {
      const five = drawOpponents(cfg, table);
      expect(new Set(five.map((n) => n.id)).size).toBe(5);
      for (const n of five) {
        const p = cfg.opponents[n.id].picks[table].find((x) => x.key === n.species);
        expect(n.score >= p.base - p.spread && n.score < p.base + p.spread, JSON.stringify(n)).toBe(true);
      }
    }
  }
});

test('점수: 종 + 레벨 + 개체값 + HP로 400점까지, 같은 점수면 플레이어가 위', () => {
  const ivs = Object.fromEntries(['hp', 'atk', 'def', 'spa', 'spd', 'spe'].map((k) => [k, 31]));
  const best = createMon(db, '123', 14, { ivs });
  expect(contestScore(cfg.tables.basic, best)).toBe(400);
  expect(contestScore(cfg.tables.basic, { ...best, level: 13, hp: 1, maxHp: 40, ivs: {} })).toBe(100 + 92 + 0 + 2);
  expect(contestScore(cfg.tables.basic, null)).toBe(0);
  const npcs = [400, 390, 10, 5, 1].map((score, id) => ({ id, score, species: '10' }));
  expect(rankContest({ caught: best, npcs }, cfg.tables.basic)[0].me).toBe(true);
  expect(rankContest({ caught: null, npcs }, cfg.tables.basic).at(-1).me).toBe(true);
});

test('참가: 첫 싸울 수 있는 한 마리, 파티와 PC가 모두 차면 못 하고, 표는 전국도감 뒤 화 → 목 → 토로 돈다', () => {
  const rs = saveAt(PARK, { party: [['1', 5], ['157', 40], ['152', 5]] });
  rs.party[0].hp = 0;
  expect(joinContest(db, cfg, rs).lead).toBe(rs.party[1]);
  expect([rs.bugContest.run.balls, rs.bugContest.run.national, rs.party.length]).toEqual([20, false, 3]);
  expect(joinBlock(rs)).toContain('이미');
  rs.bugContest = undefined;
  rs.party = Array.from({ length: 6 }, () => createMon(db, '10', 5));
  rs.boxes = Array.from({ length: 18 }, () => Array.from({ length: 30 }, () => rs.party[0]));
  expect(joinBlock(rs)).toContain('가득');
  rs.boxes[3][4] = null;
  expect(joinBlock(rs)).toBe('');
  rs.party.forEach((m) => { m.hp = 0; });
  expect(joinBlock(rs)).toContain('싸울 수 있는');

  const late = saveAt(PARK, { until: 'jpg_home', nationalDex: true });
  const seen = [];
  for (let i = 0; i < 4; i += 1) {
    seen.push(nextTable(late));
    joinContest(db, cfg, late);
    settleContest(db, cfg, late);
    late.bugContest.run = null;
  }
  expect(seen).toEqual(['2', '4', '6', '2']);
  const early = saveAt(PARK);
  joinContest(db, cfg, early);
  settleContest(db, cfg, early);
  expect([nextTable(early), early.bugContest.day]).toEqual(['basic', 2]);
});

/** Catches whatever is met until something came into the net. */
function catchOne(rs) {
  for (let i = 0; i < 40; i += 1) {
    contestOf(rs).run.balls = 20;
    rs.party.forEach((m) => { m.hp = m.maxHp; });
    const { battle } = searchContest(db, cfg, rs);
    let res;
    do res = stepContest(db, cfg, rs, battle, { type: 'ball' }); while (!res.outcome && contestOf(rs).run.balls > 0);
    rs.activeBattle = null;
    afterContestBattle(rs);
    if (res.outcome === 'caught') return res;
  }
  throw new Error('못 잡음');
}

test('배틀: 파티와 가방은 그대로 두고, 잡은 포켓몬은 따로 들고 있다가 바꿀지 고른다', () => {
  const rs = saveAt(PARK, { party: [['157', 40], ['152', 5]], bag: { potion: 2, 'poke-ball': 3 } });
  joinContest(db, cfg, rs);
  const { battle } = searchContest(db, cfg, rs);
  expect([battle.special.kind, battle.stageId, battle.playerSide.team.length, battle.catchable]).toEqual(['bugContest', null, 1, true]);
  for (const action of [{ type: 'item', itemSlug: 'potion', partyIdx: 0 }, { type: 'switch', partyIdx: 1 }]) expect(stepContest(db, cfg, rs, battle, action).events[0].invalid).toBe(true);
  rs.activeBattle = null;
  afterContestBattle(rs);
  catchOne(rs);
  const first = contestOf(rs).run.caught;
  expect([first.metLocation, first.ball]).toEqual(['자연공원', 'sport-ball']);
  expect([rs.party.length, rs.bag]).toEqual([2, { potion: 2, 'poke-ball': 3 }]);
  expect(rs.pokedexCaught).toContain(first.key);
  catchOne(rs);
  const { fresh } = contestOf(rs).run;
  expect(searchContest(db, cfg, rs).ok).toBe(false);
  // Closed and opened again: both are still there.
  const back = normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'johto');
  expect([contestOf(back).run.caught.uid, contestOf(back).run.fresh.uid]).toEqual([first.uid, fresh.uid]);
  expect([contestOf(back).run.caught.ball, contestOf(back).run.fresh.ball]).toEqual(['sport-ball', 'sport-ball']);
  chooseCaught(rs, false);
  expect(contestOf(rs).run.caught.uid).toBe(first.uid);
  catchOne(rs);
  const second = contestOf(rs).run.fresh;
  chooseCaught(rs, true);
  expect(contestOf(rs).run.caught.uid).toBe(second.uid);
  const lead = rs.party[0].uid;
  rs.party.reverse();
  settleContest(db, cfg, rs);
  expect([rs.party[0].uid, rs.party.at(-1).uid, rs.party.length]).toEqual([lead, second.uid, 3]);
  expect(normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'johto').party.map((m) => m.ball)).toEqual([undefined, undefined, 'sport-ball']);
});

test('참가 중인 포켓몬은 심사 전까지 PC·전국 PC·놓아주기로 떠나지 못하고, 다른 포켓몬은 그대로 된다', () => {
  const [party, box] = [(idx) => ({ area: 'party', idx }), (slotIdx) => ({ area: 'box', boxIdx: 0, slotIdx })];
  const ways = {
    맡기기: (rs) => depositToPC(rs, 0, 0),
    놓아주기: (rs) => releasePokemon(rs, party(0)),
    '빈 칸으로': (rs) => moveOrSwapSlot(rs, party(0), box(3)),
    '박스와 맞바꾸기': (rs) => moveOrSwapSlot(rs, party(0), box(0)),
    '박스에서 맞바꾸기': (rs) => moveOrSwapSlot(rs, box(0), party(0)),
    '전국 PC': (rs, save) => depositToCrossRegionBank(save, 'johto', 'party', 0),
  };
  const enter = () => {
    const save = createEmptySave();
    const rs = save.regions.johto = saveAt(PARK, { party: [['157', 40], ['152', 5], ['10', 5]], championCleared: true });
    rs.boxes[0][0] = createMon(db, '179', 5);
    expect(joinContest(db, cfg, rs).ok).toBe(true);
    return { save, rs };
  };
  for (const [name, go] of Object.entries(ways)) {
    const { save, rs } = enter();
    const was = structuredClone(save);
    expect(go(rs, save), name).toMatchObject({ ok: false, reason: '곤충채집 대회에 참가 중인 포켓몬이에요.' });
    expect(save, name).toEqual(was);
    settleContest(db, cfg, rs);
    expect(go(rs, save).ok, `${name}: 심사 뒤`).toBe(true);
  }
  const { rs } = enter();
  expect(releasePokemon(rs, party(1)).ok).toBe(true);
  expect(depositToPC(rs, 1, 0).ok).toBe(true);
  expect(reorderParty(enter().rs, 0, 1).ok).toBe(true);
});

test('참가한 포켓몬이 이미 없는 예전 저장: 도망으로 끝내고 심사를 받는다', () => {
  const rs = saveAt(PARK, { party: [['157', 40], ['152', 5]] });
  joinContest(db, cfg, rs);
  const caught = contestOf(rs).run.caught = createMon(db, '123', 20);
  const { battle } = searchContest(db, cfg, rs);
  rs.party.shift();
  expect(stepContest(db, cfg, rs, battle, { type: 'move', moveIdx: 0 })).toMatchObject({ turnCost: 0, events: [{ invalid: true, text: expect.stringContaining('도망') }] });
  expect(stepContest(db, cfg, rs, battle, { type: 'run' })).toMatchObject({ outcome: 'ran', turnCost: 0 });
  rs.activeBattle = null;
  expect(afterContestBattle(rs)).toBe('faint'); // over: nobody is left to fight with
  expect(settleContest(db, cfg, rs).ok).toBe(true);
  expect(rs.party.some((m) => m.uid === caught.uid)).toBe(true);
});

test('풀숲 조사: 만날 수 없으면 0P, 만나면 1P', async () => {
  let spent = 0;
  const pay = (rs) => payThenDo(rs, { points: { spend: (n) => { spent += n; return true; } } }, {
    cost: cfg.searchCost, reasonKo: '곤충채집 대회', whatKo: '풀숲을 조사하려면', run: (r) => searchContest(db, cfg, r),
  });
  const rs = saveAt(PARK);
  joinContest(db, cfg, rs);
  rs.party[0].hp = 0;
  const was = structuredClone(rs);
  expect([(await pay(rs)).ok, spent]).toEqual([false, 0]);
  expect(rs).toEqual(was);
  rs.party[0].hp = 10;
  const res = await pay(rs);
  expect([res.ok, spent, res.battle === rs.activeBattle]).toEqual([true, 1, true]);
});

test('참가한 포켓몬이 쓰러지면 상금을 잃지 않고 심사로 간다', () => {
  const rs = saveAt(PARK, { party: [['10', 2]], money: 1234 });
  joinContest(db, cfg, rs);
  const { battle } = searchContest(db, cfg, rs);
  Object.assign(battle.playerSide.team[0], { hp: 1 });
  battle.enemySide.team[0].stats.atk = 999;
  battle.enemySide.team[0].moves = [{ slug: 'tackle', pp: 35, maxPp: 35 }];
  let res;
  for (let i = 0; i < 60 && !res?.outcome; i += 1) res = stepContest(db, cfg, rs, battle, { type: 'move', moveIdx: 1 });
  expect(res.outcome).toBe('lose');
  expect(res.events.some((e) => /깜깜/.test(e.text || ''))).toBe(false);
  afterContestBattle(rs);
  expect(contestOver(rs)).toBe('faint');
  const end = settleContest(db, cfg, rs);
  expect([end.place, end.score, end.prize, rs.money, rs.party[0].hp > 0]).toEqual([6, 0, 'shed-shell', 1234, true]);
});

test('상품: 전국도감 전 1위는 태양의돌, 뒤에는 돌 열 가지, 가방이 가득하면 게이트에서 맡아 준다', () => {
  const prizeFor = (score, more = {}) => {
    const rs = saveAt(PARK, more);
    joinContest(db, cfg, rs);
    const { run } = contestOf(rs);
    run.caught = createMon(db, '123', run.national ? 28 : 14);
    run.npcs = [score, score - 1, 3, 2, 1].map((n, id) => ({ id, score: n, species: '10' }));
    return { rs, end: settleContest(db, cfg, rs, { rng: () => 0.999 }) };
  };
  expect(prizeFor(0).end).toMatchObject({ place: 1, prize: 'sun-stone', held: false });
  expect(prizeFor(0, { until: 'jpg_home', nationalDex: true }).end.prize).toBe('oval-stone');
  expect(prizeFor(400).end.prize).toBe('sitrus-berry');
  expect(cfg.prizes).toMatchObject({ second: 'everstone', rest: 'shed-shell' });
  expect(new Set(cfg.prizes.firstNational).size).toBe(10);
  const { rs, end } = prizeFor(0, { bag: { 'sun-stone': 999 } });
  expect([end.held, rs.bugContest.pendingPrize, rs.bugContest.wins]).toEqual([true, 'sun-stone', 1]);
  expect(claimPendingPrize(rs)).toBe(null);
  rs.bag['sun-stone'] = 3;
  expect([claimPendingPrize(rs), rs.bag['sun-stone'], rs.bugContest.pendingPrize]).toEqual(['sun-stone', 4, null]);
});

test('저장: 잘못된 값은 버리고 언제나 새 객체를 준다', () => {
  for (const raw of [undefined, null, 3, [], { day: 9, wins: -1, run: { leadUid: 1 } }]) expect(normalizeBugContest(raw)).toEqual({ day: 2, run: null, wins: 0, best: 0, pendingPrize: null });
  const raw = { day: 4 };
  expect(normalizeBugContest(raw)).not.toBe(raw);
  const run = { leadUid: 'a', npcs: Array(5).fill({ id: 1, score: 9999, species: 10 }), balls: 99, phase: 'judge' };
  expect(normalizeBugContest({ run }).run).toBe(null);
  expect(normalizeBugContest({ run: { ...run, phase: 'walk' } }).run).toMatchObject({ balls: 20, npcs: Array(5).fill({ id: 1, score: 400, species: '10' }) });
});

/* ------------------------------------------------------------------ in the game */

for (const width of [1200, 390]) {
  test(`대회를 한 번 돈다: 접수 → 풀숲 → 새로고침 → 콤페볼 → 심사 → 상품 (${width}px)`, async ({ page }) => {
    test.setTimeout(120000);
    await page.setViewportSize({ width, height: 844 });
    const start = saveAt(PARK, { party: [['157', 45], ['152', 5]] });
    await openJohto(page, start, { points: 200 });
    await openPlace(page, 'bug_contest');
    const desk = page.locator('[data-pk-modal="bug-contest"]');
    await expect(desk.locator('[data-pk-contest-kind]')).toHaveCount(10);
    await expectNoOverflow(page);
    await desk.locator('[data-pk-contest="join"]').click();
    await expect(page.locator('[data-pk-contest-balls="20"]')).toBeVisible();
    await expect(page.locator('[data-pk-gate]')).toHaveCount(0);
    const points = await page.evaluate(() => window.__pkDebug.getState().regions.johto.pointsSpent || 0);
    await page.locator('[data-pk-contest="search"]').click();
    await expect(page.locator('[data-pk-contest="ball"]:enabled')).toBeVisible();
    const met = (await region(page)).activeBattle.enemySide.team[0].uid;
    expect((await region(page)).pointsSpent).toBe(points + 1);
    // Reload in the middle of the battle: the same Pokémon, the same balls.
    expect((await sentSave(page, 'dc-game:pokemon:johto-facilities')).regions.johto.activeBattle?.enemySide.team[0].uid).toBe(met);
    await openGame(page, { points: 200, key: 'dc-game:pokemon:johto-facilities' });
    await expect(page.locator('[data-pk-contest="ball"]:enabled')).toBeVisible();
    expect((await region(page)).activeBattle.enemySide.team[0].uid).toBe(met);
    await page.locator('[data-pk-contest="fight"]').click();
    const pp = (await region(page)).activeBattle.playerSide.team[0].moves[0].pp;
    await page.locator('[data-pk-contest="back"]').click();
    await page.locator('[data-pk-contest="fight"]').click();
    // A weak hit of a wild one that cannot fall: the chosen move is the one used.
    await patchState(page, (save) => { Object.assign(save.regions.johto.activeBattle.enemySide.team[0], { hp: 999, maxHp: 999 }); });
    await page.locator('.pk-move-btn').first().click();
    await expect(page.locator('[data-pk-contest="ball"]:enabled')).toBeVisible({ timeout: 20000 });
    expect((await region(page)).activeBattle.playerSide.team[0].moves[0].pp).toBe(pp - 1);
    // One ball left, and it cannot miss: one catch and the contest is over.
    await patchState(page, (save) => {
      const rs = save.regions.johto;
      rs.bugContest.run.balls = 1;
      Object.assign(rs.activeBattle.enemySide.team[0], { hp: 1, status: 'slp', sleepTurns: 9, key: '10' });
    });
    await page.locator('[data-pk-contest="ball"]:enabled').click();
    const next = page.locator('[data-pk-contest="next"]');
    await expect(next).toBeVisible({ timeout: 20000 });
    const mid = await region(page);
    expect([mid.bugContest.run.phase, mid.activeBattle]).toEqual(['judge', null]);
    for (let i = 0; i < 30 && !(await page.locator('[data-pk-contest-rank]').count()); i += 1) await next.click();
    await expect(page.locator('[data-pk-contest-rank]')).toHaveCount(6);
    await expectNoOverflow(page);
    await next.click();
    await expect(place(page, 'bug_contest')).toBeVisible();
    const after = await region(page);
    expect(after.bugContest.run).toBe(null);
    expect(after.party.slice(0, 2).map((m) => m.uid)).toEqual(start.party.map((m) => m.uid));
    expect(Object.entries(after.bag).reduce((n, [slug, qty]) => n + (slug === 'exp-share' ? 0 : qty), 0)).toBe(1);
  });
}

test('그만두기와 두 마리 고르기, 스피드 모드 막기', async ({ page }) => {
  const rs = saveAt('jh05_route_36');
  joinContest(db, cfg, rs);
  rs.bugContest.run.caught = createMon(db, '13', 9);
  rs.bugContest.run.fresh = createMon(db, '123', 14);
  rs.bag['vs-seeker'] = 1;
  await openJohto(page, rs);
  await expect(page.locator('[data-pk-contest="search"]')).toHaveCount(0);
  await page.locator('[data-pk-contest="swap"]').click();
  await expect(page.locator('[data-pk-contest="search"]')).toBeVisible();
  expect((await region(page)).bugContest.run.caught.key).toBe('123');
  // The Vs. Seeker finds nobody while the contest is on: a loss there would carry the player off to a Center.
  await page.evaluate(() => window.__pkDebug.openMenu('bag'));
  await page.locator('[data-pk-bag-tab="key"]').click();
  await page.locator('[data-pk-bag-peek="item:vs-seeker"]').click();
  await page.locator('[data-pk-bag-act="use"]').click();
  await expect(page.getByText('지금 하던 일을 마친 뒤에 쓸 수 있어요.').first()).toBeVisible();
  await expect(page.locator('[data-pk-seek], [data-pk-seeker]')).toHaveCount(0);
  await page.locator('[data-pk-contest="quit"]').click();
  await page.locator('[data-pk-contest="quit-no"]').click();
  await expect(page.locator('[data-pk-contest="search"]')).toBeVisible();
  await page.locator('[data-pk-contest="quit"]').click();
  await page.locator('[data-pk-contest="quit-yes"]').click();
  await expect(page.locator('[data-pk-contest="next"]')).toBeVisible();
  expect((await region(page)).party.map((m) => m.key)).toEqual(['157', '123']);
});
