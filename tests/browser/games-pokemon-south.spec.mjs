/** South of Sandgem: Route 219 → Route 220 → Route 221 (Platinum), and the Great Marsh with its original tables. */
import { test, expect } from '@playwright/test';
import { openFromMenu } from './games-kit.mjs';
import { existsSync, readFileSync } from 'node:fs';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import { mustCount, recordTrainerWin } from '../../public/v2/games/pokemon/engine/trainers.mjs';
import { drawWild } from '../../public/v2/games/pokemon/engine/wild.mjs';
import * as safari from '../../public/v2/games/pokemon/engine/safari.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { setClockHour } from '../../public/v2/games/pokemon/engine/clock.mjs';
import { journeyGuide } from '../../public/v2/games/pokemon/engine/guide.mjs';

const ROOT = new URL('../../public/v2/games/pokemon/', import.meta.url);
const json = (name) => JSON.parse(readFileSync(new URL(`data/${name}.json`, ROOT)));
const db = { pokedex: json('pokedex'), moves: json('moves'), abilities: json('abilities'), items: json('items'), rules: json('rules'), story: json('sinnoh_story') };
const w = db.world = json('sinnoh_world');
const stage = (id) => story.getStage(db, id);
const chain = [];
for (let s = db.story.stages[0]; s; s = stage(s.nextStageId)) chain.push(s.id);
const [TOWN, R219, R220, R221] = ['ch01_sandgem_lab', 'rt_route_219', 'rt_route_220', 'rt_route_221'];
const HUB = { dialogueIdx: 100, afterDialogueIdx: 100, trainerIdx: 100, bossDone: true, rivalDone: true, wildBossDone: true, rewardClaimed: true };

/** Stands in `id`, the story done before `next`. */
function save(next, id = TOWN, extra = {}) {
  const done = next ? chain.slice(0, chain.indexOf(next)) : [...chain];
  const got = (key) => done.map((x) => stage(x)[key]).filter(Boolean);
  return Object.assign(createEmptyRegionState('sinnoh'), {
    started: true, starterSlug: 'turtwig', starterKey: '387', party: [createMon(db, '387', 70), createMon(db, '398', 70)], playerName: '빛나',
    completedStages: done, stageId: id, stageProgress: done.includes(id) ? { ...HUB } : {}, hms: got('unlockHm'),
    badges: got('unlockBadge').map((n) => db.rules.badges[n - 1].id), visitedFlyIds: [...new Set(['TWINLEAF_TOWN', ...got('unlockFly')])],
    championCleared: done.includes('ch17_champion_cynthia'), ...extra,
  });
}
const now = (rs) => story.getStageProgressSummary(db, rs);
const gate = (rs, to) => story.getStageGates(db, w, rs).find((g) => g.to === to);
const go = (rs, to) => { const res = story.travelThroughGate(db, w, rs, to); expect(res, `${rs.stageId} → ${to}`).toMatchObject({ ok: true }); return res; };
const play = (rs) => { const id = rs.stageId; for (let i = 0; i < 200 && !rs.completedStages.includes(id); i += 1) story.advanceStage(db, rs, null, { world: w }); };
/** Everybody who has to be beaten here is. */
const beat = (rs) => {
  for (const { trainer, extra } of mustCount(db, rs, now(rs).stage).rest) {
    if (extra) recordTrainerWin(rs, trainer);
    else rs.stageProgress.trainerIdx = now(rs).stage.trainers.length;
  }
};
const AFTER_SURF = 'ch09_route_218_canalave';

test('잔모래마을에서 파도타기로 219번도로 → 220번수로 → 221번도로 끝까지 갔다가 돌아온다', () => {
  const early = save('ch02_jubilife');
  const lock = '바다가 길을 막고 있어요. 파도타기를 얻으면 건널 수 있어요';
  expect(gate(early, R219)).toMatchObject({ unlocked: false, lockReasonKo: lock, direction: 'south' });
  expect(story.travelThroughGate(db, w, early, R219)).toMatchObject({ ok: false, reason: lock });

  const rs = save(AFTER_SURF);
  expect(gate(rs, R219)).toMatchObject({ unlocked: true, isStoryNext: false });
  expect(go(rs, R219).hmPass).toEqual({ hm: 'surf', textKo: '파도타기로 219번도로의 바다로 나아갔다!' });
  // Whoever goes on beats the trainers first; the way back is always open.
  const quick = structuredClone(rs);
  expect(gate(quick, R220)).toMatchObject({ unlocked: false, lockReasonKo: '트레이너를 모두 이기면 열려요' });
  go(quick, TOWN);
  expect(quick.completedStages).toEqual(rs.completedStages);

  for (const [id, next] of [[R219, R220], [R220, R221], [R221, R220]]) {
    expect(rs.stageId).toBe(id);
    // Out and back between two battles: the trainers beaten stay beaten.
    for (let i = 0; i < 50 && !(now(rs).phase === 'trainer' && now(rs).trainerIdx === 1); i += 1) story.advanceStage(db, rs, null, { world: w });
    const side = { [R219]: TOWN, [R220]: R219, [R221]: R220 }[id];
    expect(story.getWaysOut(db, w, rs).map((g) => g.to), id).toEqual([side]);
    go(rs, side);
    go(rs, id);
    expect(rs.stageProgress.trainerIdx, id).toBe(1);
    play(rs);
    expect(rs.completedStages, id).toContain(id);
    go(rs, next);
  }
  expect(rs.visitedFlyIds).toContain('ROUTE_221'); // Pal Park, on the Fly map
  expect(story.flyTo(db, rs, 'ROUTE_221')).toMatchObject({ ok: true, locationKo: '팔파크' });
  expect(story.flyHubStage(db, w, { ...rs, currentFlyId: 'ROUTE_221' }).id).toBe(R221);
  go(rs, R219);
  go(rs, TOWN);
  // Every item of the three roads is Platinum's.
  const lying = (kind) => Object.fromEntries([R219, R220, R221].map((id) => [id, w.routeItems[id][kind].map((e) => e.item)]));
  expect(lying('field')).toEqual({ [R219]: ['antidote'], [R220]: ['carbos', 'splash-plate', 'max-repel'], [R221]: ['protein', 'tm-x-scissor', 'ultra-ball', 'pure-incense'] });
  expect(lying('hidden')).toEqual({ [R219]: ['zinc'], [R220]: ['big-pearl', 'zinc'], [R221]: ['hyper-potion', 'big-mushroom', 'ultra-ball', 'carbos', 'max-revive'] });
  for (const id of [R219, R220, R221]) for (const e of w.routeItems[id].field) expect(rs.collectedItems, e.id).toContain(e.id);
});

test('원작 트레이너 열다섯 명, 이야기의 다음 목적지가 아닌 곁길', () => {
  const teams = (id) => stage(id).trainers.map((t) => `${t.nameKo} ${t.party.map((p) => `${p.key}@${p.level}`).join(' ')}`);
  expect(teams(R219)).toEqual(['태진 422@31 422@33', '미진 183@31 183@33']);
  expect(teams(R220)).toEqual(['미지 456@35', '보라 118@30 118@30 118@31 119@33', '천지 223@32 72@30 224@34', '월남 279@33 423@33', '로미 418@32 308@32 119@32', '사강 419@35', '잠수 73@35']);
  expect(teams(R221)).toEqual(['딜런 223@33 419@33', '미미 55@35', '창공 456@30 456@32 456@34', '섀넌 421@34 184@34 428@35', '홍인 176@35', '강철 398@35 203@36']);
  for (const id of [R219, R220, R221]) {
    expect(chain).not.toContain(id);
    expect(stage(id)).toMatchObject({ passage: true, nextStageId: null });
    for (const t of stage(id).trainers) expect(existsSync(new URL(`assets/${t.sprite}`, ROOT)), t.sprite).toBe(true);
  }
  // Wherever the story stands, the marked way never leads into them, and from them it leads back.
  for (const next of chain.slice(chain.indexOf(AFTER_SURF), chain.indexOf('pg_fight_area'))) {
    expect(gate(save(next), R219).isStoryNext, next).toBe(false);
    if (stage(next).type !== 'league') expect(gate(save(next, R221, { stageProgress: { dialogueIdx: 100 } }), R220).isStoryNext, next).toBe(true);
  }
  const rs = save(AFTER_SURF, R220, { stageProgress: { dialogueIdx: 100 } });
  expect(journeyGuide(db, rs, now(rs))).not.toContain('트레이너');
});

test('야생: 풀숲과 물의 표가 원작과 같고, 어느 표에서든 뽑힌다', () => {
  const table = (id, spot) => Object.fromEntries(stage(id).encounters.pool.filter((e) => (e.spot || '') === spot).map((e) => [e.key, [e.rate, e.minLv, e.maxLv]]));
  expect(table(R221, '')).toEqual({ 419: [[25, 25, 35], 28, 31], 203: [25, 28, 30], 315: [[25, 25, 15], 28, 30], 185: [25, 29, 31] });
  // Before the National Pokédex, so no mass outbreak joins in.
  const diver = { hms: ['surf'], bag: { 'old-rod': 1, 'good-rod': 1, 'super-rod': 1 } };
  for (const id of [R219, R220, R221]) {
    // No grass on 219 and 220: the sea is their main table.
    expect(table(id, id === R221 ? 'surf' : '')).toEqual({ 72: [60, 20, 30], 278: [30, 20, 30], 73: [9, 20, 40], 279: [1, 20, 40] });
    expect(table(id, 'old')).toEqual({ 129: [100, 3, 15] });
    expect(table(id, 'good')).toEqual({ 129: [65, 10, 25], 456: [30, 15, 20], 457: [5, 25, 35] });
    expect(table(id, 'super')).toEqual(id === R220 ? { 130: [60, 30, 55], 457: [35, 30, 55], 170: [5, 20, 50] } : { 130: [65, 30, 55], 457: [35, 30, 55] });
    const { pool } = stage(id).encounters;
    for (const spot of ['', 'surf', 'old', 'good', 'super']) {
      const rows = pool.filter((e) => (e.spot || '') === spot && db.pokedex.species[e.key]);
      if (!rows.length) continue;
      const met = new Set(Array.from({ length: 1500 }, () => drawWild(db, stage(id), diver, { spotId: spot || 'main' }).mon.key));
      expect([...met].sort(), `${id} ${spot}`).toEqual(rows.map((e) => e.key).sort());
    }
  }
});

test('피오네 소문은 220번수로 위의 장면이고, 지도에서도 같은 곳이다', () => {
  const lead = w.leads.find((l) => l.stageId === 'pg_phione');
  expect(lead).toMatchObject({ from: R220, mapId: w.stageToMapId[R220] });
  expect(gate(save(null), 'pg_phione')).toBeUndefined();
  const before = save(AFTER_SURF, R220, { stageProgress: { dialogueIdx: 100 } });
  expect(gate(before, 'pg_phione')).toBeUndefined();
  const rs = save(null);
  go(rs, R219);
  beat(rs);
  go(rs, R220);
  expect(gate(rs, 'pg_phione')).toMatchObject({ unlocked: false, lead: true, lockReasonKo: '트레이너를 모두 이기면 열려요' });
  beat(rs);
  expect(gate(rs, 'pg_phione')).toMatchObject({ unlocked: true, lead: true, labelKo: '따뜻한 물결' });
  go(rs, 'pg_phione');
  go(rs, R220);
  // A save left in the scene from the old Sandgem door walks out to the road and home.
  const old = normalizeRegionState(save(null, 'pg_phione', { stageProgress: { dialogueIdx: 2 } }));
  for (const id of [R220, R219, TOWN]) go(old, id);
  expect(w.honeyTrees.find((t) => t.nameKo === '221번도로').stageId).toBe(R221);
});

/* ------------------------------------------------------------------ */

// Platinum: `[%, lowest level, highest level]`; `[morning, day, night]` where the hour matters.
const Z12 = { 194: [40, 28, 30], 400: [20, 28, 28], 357: [[20, 20, 0], 28, 30], 195: [10, 30, 30], 193: [5, 30, 31], 114: [5, 30, 31], 164: [[0, 0, 20], 28, 30] };
const Z34 = { 194: [30, 27, 29], 400: [[30, 30, 20], 27, 28], 114: [[25, 25, 15], 27, 30], 195: [10, 29, 29], 193: [5, 29, 30], 164: [[0, 0, 10], 28, 28], 163: [[0, 0, 10], 27, 27] };
const Z56 = { 194: [30, 26, 28], 400: [[30, 30, 20], 26, 27], 193: [[25, 25, 15], 26, 29], 195: [10, 28, 28], 114: [5, 28, 29], 163: [[0, 0, 20], 26, 27] };
const WATER = { surf: { 194: [90, 20, 30], 195: [10, 20, 40] }, old: { 129: [100, 3, 15] }, good: { 129: [65, 10, 25], 339: [35, 10, 25] }, super: { 130: [60, 30, 55], 318: [35, 30, 55], 340: [5, 20, 50] } };
const asTable = (rows) => Object.fromEntries(rows.map(([key, ...r]) => [key, r]));

test('대습초원: 구역마다 뽑히는 종·비율·레벨이 원작 표와 같고, 희귀종은 우파 자리 10%를 대신한다', () => {
  // Arbok: the original's FireRed cartridge, on top of the table.
  const arbok = (lv) => ({ 24: [8, lv, lv] });
  expect(safari.SAFARI_ZONES.map(asTable)).toEqual([[Z12, 30], [Z12, 30], [Z34, 29], [Z34, 29], [Z56, 28], [Z56, 28]].map(([z, lv]) => ({ ...z, ...arbok(lv) })));
  expect(Object.fromEntries(Object.entries(safari.SAFARI_WATER).map(([k, rows]) => [k, asTable(rows)]))).toEqual(WATER);
  expect([...safari.SAFARI_RARES].sort()).toEqual(['114', '193', '357', '451', '453', '455']); // the lookout list without Wooper and Quagsire
  expect(Object.fromEntries(safari.SAFARI_RARES_NATIONAL)).toEqual({ 46: 2, 102: 2, 114: 1, 115: 2, 193: 1, 285: 2, 316: 2, 352: 2, 357: 1, 451: 5, 452: 2, 453: 4, 454: 1, 455: 3 }); // after the National Pokédex, Quagsire's 2 left out
  const rs = save('ch07_pastoria_galactic', 'ch07_pastoria_gym', { money: 5000 });
  safari.enterSafari(rs);
  rs.safari.dailyRareByZone = ['451', '453', '455', '451', '453', '455'];
  const N = 4000;
  const draw = (zone, spot) => {
    const met = {};
    for (let i = 0; i < N; i += 1) {
      Object.assign(rs.safari, { zone, steps: 30 });
      const { mon } = safari.searchSafari(db, rs, { spot });
      const m = met[mon.key] ||= { n: 0, lo: 99, hi: 0 };
      Object.assign(m, { n: m.n + 1, lo: Math.min(m.lo, mon.level), hi: Math.max(m.hi, mon.level) });
    }
    return met;
  };
  for (const [part, hour] of [6, 12, 0].entries()) [Z12, Z12, Z34, Z34, Z56, Z56].forEach((zone, i) => {
    setClockHour(hour);
    const table = Object.fromEntries(Object.entries(zone).map(([k, [r, ...lv]]) => [k, [Array.isArray(r) ? r[part] : r, ...lv]]).filter(([, [r]]) => r > 0));
    const rare = rs.safari.dailyRareByZone[i];
    // The day's rare one keeps its 10%; Arbok shares the other 90% with the usual ones (90 + 8).
    const usual = { ...table, 194: [table[194][0] - 10, ...table[194].slice(1)], ...arbok([30, 30, 29, 29, 28, 28][i]) };
    const want = { ...Object.fromEntries(Object.entries(usual).map(([k, [r, ...lv]]) => [k, [(r * 90) / 98, ...lv]])), [rare]: [10, i < 2 ? 28 : i < 4 ? 28 : 27, i < 2 ? 30 : i < 4 ? 29 : 28] };
    const met = draw(i + 1, '');
    expect(Object.keys(met).sort(), `${i + 1}구역`).toEqual(Object.keys(want).sort());
    for (const [key, [rate, lo, hi]] of Object.entries(want)) {
      expect(Math.abs((met[key].n / N) * 100 - rate), `${i + 1}구역 ${key}`).toBeLessThan(4);
      expect([met[key].lo, met[key].hi], `${i + 1}구역 ${key}`).toEqual([lo, hi]);
    }
  });
  setClockHour(null);
  // Water: nothing without the move or the rod.
  Object.assign(rs, { hms: [], bag: {} });
  expect(safari.safariSpots(rs)).toEqual([]);
  expect(safari.searchSafari(db, rs, { spot: 'surf' }).ok).toBe(false);
  Object.assign(rs, { hms: ['surf'], bag: { 'old-rod': 1, 'good-rod': 1, 'super-rod': 1 } });
  for (const [spot, table] of Object.entries(WATER)) {
    expect(Object.keys(draw(1, spot)).sort(), spot).toEqual(Object.keys(table).filter((k) => db.pokedex.species[k]).sort());
  }
});

test('대습초원 서식지 줄: 종마다 장소·구역·레벨이 한 줄씩 나온다', () => {
  const rows = safari.safariHabitats();
  expect(rows.find((r) => r.key === '194' && !r.spot)).toEqual({ key: '194', spot: '', zones: [1, 2, 3, 4, 5, 6], minLv: 26, maxLv: 30, rare: false });
  expect(rows.find((r) => r.key === '357' && !r.rare)).toMatchObject({ zones: [1, 2], minLv: 28, maxLv: 30 });
  expect(rows.find((r) => r.key === '357' && !r.rare).when).toEqual([0, 1]);
  expect(rows.filter((r) => ['163', '164'].includes(r.key))).toEqual([
    { key: '164', spot: '', zones: [1, 2, 3, 4], minLv: 28, maxLv: 30, rare: false, when: [2] },
    { key: '163', spot: '', zones: [3, 4, 5, 6], minLv: 26, maxLv: 27, rare: false, when: [2] },
  ]);
  expect(rows.filter((r) => r.when)).toHaveLength(3);
  expect(rows.find((r) => r.key === '455')).toMatchObject({ rare: true, zones: [1, 2, 3, 4, 5, 6], minLv: 27, maxLv: 30 });
  expect(rows.find((r) => r.key === '455').national).toBeUndefined();
  expect(rows.find((r) => r.key === '46')).toMatchObject({ rare: true, national: true, zones: [1, 2, 3, 4, 5, 6] });
  expect(rows.find((r) => r.key === '339')).toMatchObject({ spot: 'good', minLv: 10, maxLv: 25 });
});

/* ------------------------------------------------------------------ */

for (const size of [{ width: 1280, height: 800 }, { width: 320, height: 640 }]) {
  test(`화면(${size.width}): 잔모래마을에서 바다로 나가 팔파크 앞까지 걷고, 날아서 다시 온다`, async ({ page }) => {
    await page.setViewportSize(size);
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
    await page.addStyleTag({ url: '/v2/style.css' });
    await page.evaluate(async () => {
      window.__pkFastAnim = true;
      document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
      const { mount } = await import('/v2/games/pokemon/main.mjs');
      await mount(document.querySelector('.game-host'), { store: { key: 'dc-game:pokemon:south-test', set() {} }, points: { balance: () => 5000, spend: () => true } });
    });
    const region = () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
    const show = (over) => page.evaluate(async (rs) => {
      const state = window.__pkDebug.getState();
      state.currentRegion = 'sinnoh';
      Object.assign(state.regions.sinnoh, { currentFlyId: null, activeBattle: null }, rs);
      await window.__pkDebug.setState(state);
    }, over);
    const travel = async (id) => {
      await page.locator(`[data-pk-gate="${id}"]`).click();
      await expect.poll(async () => (await region()).stageId, { message: id }).toBe(id);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), id).toBeLessThanOrEqual(0);
    };
    await show(save('ch02_jubilife'));
    await expect(page.locator(`[data-pk-gate="${R219}"]`)).toBeDisabled();
    await expect(page.locator(`[data-pk-gate="${R219}"]`)).toHaveAccessibleName(/파도타기를 얻으면/);
    // Read already, trainers waiting: the gates are there from the first screen.
    const read = { dialogueIdx: 100, wildNeed: 0 };
    await show(save('ch10_lake_valor', TOWN, { stageProgressMemo: { [R219]: read, [R220]: read, [R221]: read } }));
    for (const id of [R219, R220, R221]) {
      await travel(id);
      await expect(page.locator('.pk-header')).toContainText(stage(id).nameKo);
    }
    await expect(page.locator(`[data-pk-gate="${R220}"]`)).toBeVisible();
    for (const id of [R220, R219, TOWN]) await travel(id);

    // The road cleared: Pal Park can be flown to, and the player stands on Route 221.
    const rs = await region();
    await show({ completedStages: [...rs.completedStages, R221], visitedFlyIds: [...rs.visitedFlyIds, 'ROUTE_221'] });
    await openFromMenu(page, 'map');
    await page.locator('[data-pk-map-zone="PAL_PARK"] .pk-tmap-piece').click();
    await expect.poll(async () => (await region()).stageId).toBe(R221);
    expect((await region()).currentFlyId || null).toBe(null);
    await expect(page.locator(`[data-pk-gate="${R220}"]`)).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test('화면: 대습초원에서 가진 낚싯대로 물 포켓몬을 만난다', { tag: '@clock' }, async ({ page }) => {
  await page.setViewportSize({ width: 420, height: 800 });
  await page.clock.setFixedTime(new Date('2026-12-23T12:00:00'));
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  const rs = save('ch07_pastoria_galactic', 'ch07_pastoria_gym', { bag: { 'old-rod': 1, 'good-rod': 1 }, safari: { active: true, stageId: 'ch07_pastoria_gym', zone: 2, balls: 30, steps: 30, caughtKeys: [], unlimited: true } });
  await page.evaluate(async (over) => {
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), { store: { key: 'dc-game:pokemon:south-marsh', set() {} }, points: { balance: () => 5000, spend: () => true } });
    const state = window.__pkDebug.getState();
    state.currentRegion = 'sinnoh';
    Object.assign(state.regions.sinnoh, over);
    await window.__pkDebug.setState(state);
  }, rs);
  await expect(page.locator('[data-pk-safari-spot]')).toHaveText(['낚시']);
  await page.locator('[data-pk-safari-spot="fish"]').click();
  await expect(page.locator('.pk-fish-pick')).toHaveText(['낡은낚싯대1 P', '좋은낚싯대1 P']);
  expect((await page.evaluate(() => window.__pkDebug.getState().regions.sinnoh)).safari.steps).toBe(30); // opening the rods takes no step
  await page.evaluate(async () => {
    const real = Math.random;
    Math.random = () => 0;
    document.querySelector('[data-pk-fish-rod="old"]').click();
    await new Promise((done) => { setTimeout(done, 0); }); // the point is paid before the line is thrown
    Math.random = real;
  });
  await expect(page.locator('.pk-fish')).toHaveAttribute('data-pk-fish', 'bite');
  await page.locator('.pk-fish-pull').click();
  await expect(page.locator('[data-pk-safari-act="ball"]')).toBeEnabled();
  const now0 = await page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
  expect(now0.activeBattle.enemySide.team[0].key).toBe('129');
  expect(now0.activeBattle.bg).toBe('bg/water_day.png');
  expect(now0.safari.steps).toBe(29);
});
