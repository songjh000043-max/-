import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createEmptyRegionState, disableDevMode, enableDevMode, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import { setClockHour } from '../../public/v2/games/pokemon/engine/clock.mjs';
import * as safari from '../../public/v2/games/pokemon/engine/safari.mjs';
import * as honey from '../../public/v2/games/pokemon/engine/honey.mjs';

/** Opens a place of the board: a button of its own, or an entry of the group that holds it (`마을 시설`, `야외 활동`). */
async function openPlace(page, id) {
  const button = page.locator(`[data-pk-facility="${id}"], [data-pk-hub-holds~="${id}"]`).first();
  await button.click();
  if (await button.getAttribute('data-pk-hub-group')) await page.locator(`.pk-hub-menu [data-pk-facility="${id}"]`).click();
}

const json = (name) => JSON.parse(readFileSync(new URL('../../public/v2/games/pokemon/data/' + name + '.json', import.meta.url)));
const db = { pokedex: json('pokedex'), moves: json('moves'), items: json('items'), abilities: json('abilities'), rules: json('rules'), story: json('sinnoh_story'), world: json('sinnoh_world') };
const w = db.world;
const HOUR = 3600 * 1000;
const NOW = new Date('2026-12-23T12:00:00').getTime();
const start = (stageId, extra = {}) => Object.assign(createEmptyRegionState('sinnoh'), {
  started: true, stageId, party: [createMon(db, '399', 20)], ...extra,
});
/** Fixed answers first, then the last one again and again. */
const seq = (...list) => () => (list.length > 1 ? list.shift() : list[0]);

/* ------------------------------------------------------------------ */
/* Part 1: Safari Game                                                 */
/* ------------------------------------------------------------------ */

test('사파리: 입장료·볼·걸음, 구역 이동과 종료', () => {
  const rs = start('ch07_pastoria_gym', { money: 499 });
  expect(safari.enterSafari(rs, { now: NOW }).ok).toBe(false);
  expect(rs.money).toBe(499);
  rs.money = 1200;
  expect(safari.enterSafari(rs, { now: NOW }).ok).toBe(true);
  expect(rs.money).toBe(700);
  expect(rs.safari).toMatchObject({ active: true, zone: 1, balls: 30, steps: 30, dailySeed: '2026-12-23', caughtKeys: [] });
  expect(rs.bag['safari-ball']).toBeUndefined();
  expect(safari.enterSafari(rs, { now: NOW }).ok).toBe(false);
  expect(safari.moveSafariZone(rs, 1).ok).toBe(false);
  expect(safari.moveSafariZone(rs, 7).ok).toBe(false);
  expect(rs.safari.steps).toBe(30);
  expect(safari.moveSafariZone(rs, 6).ok).toBe(true);
  expect(rs.safari).toMatchObject({ zone: 6, steps: 29 });
  // 공중날기·소문 이동은 사파리 중에 막힌다.
  Object.assign(rs, { hms: ['fly'], visitedFlyIds: ['JUBILIFE_CITY'], championCleared: true });
  expect(story.flyTo(db, rs, 'JUBILIFE_CITY')).toMatchObject({ ok: false });
  expect(story.travelToVisitedStage(db, w, rs, 'ch07_pastoria_gym')).toMatchObject({ ok: false });
  rs.safari.steps = 1;
  expect(safari.searchSafari(db, rs, { now: NOW }).mon.metLocation).toBe('대습초원');
  expect(safari.safariOver(rs)).toBe('steps');
  expect(safari.searchSafari(db, rs, { now: NOW }).ok).toBe(false);
  rs.safari.caughtKeys.push('194');
  expect(safari.leaveSafari(rs)).toEqual({ caughtKeys: ['194'], ballsLeft: 30 });
  expect(rs.safari).toMatchObject({ active: false, balls: 0, steps: 0, caughtKeys: [] });
  expect(story.flyTo(db, rs, 'JUBILIFE_CITY').ok).toBe(true);
});

test('사파리: 구역 표와 오늘의 희귀종, 망원경', () => {
  expect(safari.SAFARI_ZONES).toHaveLength(6);
  for (const [key] of safari.SAFARI_ZONES.flat()) expect(db.pokedex.species[key], key).toBeTruthy();
  // 날짜만으로 정해지고, 여섯 희귀종이 매일 한 구역씩 나뉜다.
  const day = safari.safariDailyRares('2026-12-23');
  expect(safari.safariDailyRares('2026-12-23')).toEqual(day);
  expect([...day].sort()).toEqual([...safari.SAFARI_RARES].sort());
  const deals = new Set(Array.from({ length: 28 }, (_, i) => safari.safariDailyRares(`2026-02-${i + 1}`).join()));
  expect(deals.size).toBeGreaterThan(20);
  // 전국도감을 받으면 그날 바로 다른 목록이 된다: 여섯 구역에 서로 다른 종, 원작의 14종이 모두 나온다.
  const later = Array.from({ length: 365 }, (_, i) => safari.safariDailyRares(`day ${i}`, true));
  expect(later.every((d) => d.length === 6 && new Set(d).size === 6)).toBe(true);
  const days = (key) => later.filter((d) => d.includes(key)).length;
  expect(new Set(later.flat())).toEqual(new Set(safari.SAFARI_RARES_NATIONAL.map(([key]) => key)));
  expect(days('46')).toBeGreaterThan(90);
  expect(days('451')).toBeGreaterThan(days('46'));

  const rs = start('ch07_pastoria_gym', { money: 250 });
  const seen = safari.useSafariScope(rs, { now: NOW });
  expect(seen.shown).toHaveLength(3);
  expect(new Set(seen.shown.map((r) => r.zone)).size).toBe(3);
  for (const { zone, key } of seen.shown) expect(key).toBe(day[zone - 1]);
  expect(safari.useSafariScope(rs, { now: NOW }).ok).toBe(true);
  expect(safari.useSafariScope(rs, { now: NOW }).ok).toBe(false);
  expect(rs).toMatchObject({ money: 50, safari: { scopeUses: 2 } });
  // 자정이 지나면 새로 정해진다.
  expect(safari.syncSafariDay(rs, NOW + 24 * HOUR)).toBe(true);
  expect(rs.safari).toMatchObject({ dailySeed: '2026-12-24', scopeUses: 0, scopeZones: [] });
  expect(safari.syncSafariDay(rs, NOW + 24 * HOUR)).toBe(false);
  const champion = { ...rs, nationalDex: true, safari: { ...rs.safari } };
  expect(safari.syncSafariDay(champion, NOW + 24 * HOUR)).toBe(true);
  expect(normalizeRegionState(JSON.parse(JSON.stringify(champion))).safari.dailyRareByZone).toEqual(champion.safari.dailyRareByZone);
  expect(safari.syncSafariDay(champion, NOW + 24 * HOUR)).toBe(false);

  rs.money = 500;
  safari.enterSafari(rs, { now: NOW });
  for (let zone = 1; zone <= 6; zone += 1) {
    const met = new Set();
    const off = [];
    for (let i = 0; i < 1000; i += 1) {
      setClockHour(i % 2 ? 12 : 22); // both halves of the day
      Object.assign(rs.safari, { zone, steps: 30 });
      const { mon } = safari.searchSafari(db, rs, { now: NOW });
      const [, , lo, hi] = safari.SAFARI_ZONES[zone - 1].find(([k]) => k === mon.key) || [0, 0, 26, 30];
      if (!(mon.level >= Math.min(lo, 27) && mon.level <= hi)) off.push(`${mon.key} Lv.${mon.level}`);
      met.add(mon.key);
    }
    expect(off).toEqual([]);
    expect([...met].sort()).toEqual([...new Set([...safari.SAFARI_ZONES[zone - 1].map(([k]) => k), day[zone - 1]])].sort());
  }
  setClockHour(null);
});

test('사파리 배틀: 먹이·진흙·볼·도망가기, 포획 저장, 마지막 볼', () => {
  expect([-6, -1, 0, 1, 6].map(safari.safariStageMult)).toEqual([0.25, 2 / 3, 1, 1.5, 4]);
  expect(safari.safariCatchRate({ captureRate: 45 }, 0)).toBe(67);
  expect(safari.safariCatchRate({ captureRate: 45 }, 6)).toBe(255);
  expect(safari.safariCatchRate({ captureRate: 3 }, -6)).toBe(3);
  expect(safari.safariFleeChance({ captureRate: 45 }, 0)).toBeGreaterThan(safari.safariFleeChance({ captureRate: 255 }, 0));
  expect(safari.safariFleeChance({ fleeRate: 220 }, 6)).toBe(0.9);
  expect(safari.safariFleeChance({ fleeRate: 1 }, -6)).toBe(0.05);

  // 기절한 파티여도 싸울 수 있다.
  const rs = start('ch07_pastoria_gym', { money: 500 });
  rs.party[0].hp = 0;
  safari.enterSafari(rs, { now: NOW });
  const open = () => safari.createSafariBattle(db, rs, createMon(db, '194', 20));
  const stay = 0.999; // 도망 안 감 · 볼은 바로 튀어나옴
  let b = open();
  expect(rs.pokedexSeen).toContain('194');
  let res = safari.stepSafariBattle(db, rs, b, { type: 'bait' }, { rng: () => stay });
  expect(res).toMatchObject({ outcome: null, turnCost: 1 });
  expect(res.events[0].text).toBe('먹이를 던져주었다! 가까이에서 먹기 시작했다.');
  expect(b.safari).toEqual({ catchStage: -1, fleeStage: -1 });
  for (let i = 0; i < 9; i += 1) res = safari.stepSafariBattle(db, rs, b, { type: 'mud' }, { rng: () => stay });
  expect(res.events[0].text).toBe('진흙을 던졌다! 화가 난 모양이다!');
  expect(b.safari).toEqual({ catchStage: 6, fleeStage: 6 });
  expect(rs.safari.balls).toBe(30);
  res = safari.stepSafariBattle(db, rs, b, { type: 'ball' }, { rng: () => stay });
  expect(res).toMatchObject({ outcome: null, turnCost: 1 });
  expect(res.events[0]).toMatchObject({ type: 'ball', shakes: 0, caught: false });
  expect(rs.safari.balls).toBe(29);
  res = safari.stepSafariBattle(db, rs, b, { type: 'mud' }, { rng: () => 0 });
  expect(res.outcome).toBe('ran');
  expect(res.events.at(-1).text).toBe('야생 우파는 도망쳐 버렸다!');
  expect(safari.stepSafariBattle(db, rs, b, { type: 'ball' }).events[0].invalid).toBe(true);

  b = open();
  expect(safari.stepSafariBattle(db, rs, b, { type: 'run' })).toMatchObject({ outcome: 'ran', turnCost: 0 });
  // 파티 빈칸 → 파티, 가득 차면 PC.
  b = open();
  res = safari.stepSafariBattle(db, rs, b, { type: 'ball' }, { rng: () => 0 });
  expect(res).toMatchObject({ outcome: 'caught', turnCost: 1 });
  expect(res.events.map((e) => e.type)).toEqual(['ball', 'caught']);
  expect(rs.party[1]).toMatchObject({ key: '194', uid: b.enemySide.team[0].uid });
  while (rs.party.length < 6) rs.party.push(createMon(db, '399', 5));
  res = safari.stepSafariBattle(db, rs, open(), { type: 'ball' }, { rng: () => 0 });
  // 보낸 곳은 잡은 문장 다음 줄에서 따로 말한다.
  expect(res.events.at(-1).text).toContain('PC 박스');
  expect(rs.boxes.flat().filter(Boolean)).toHaveLength(1);
  expect(rs.pokedexCaught).toContain('194');
  expect(rs.safari).toMatchObject({ balls: 27, caughtKeys: ['194', '194'] });
  // 마지막 볼이 빗나가면 배틀도 끝난다.
  rs.safari.balls = 1;
  res = safari.stepSafariBattle(db, rs, open(), { type: 'ball' }, { rng: () => stay });
  expect(res.outcome).toBe('ran');
  expect(res.events.at(-1).text).toContain('사파리볼을 모두 썼습니다');
  expect(safari.safariOver(rs)).toBe('balls');
});

/* ------------------------------------------------------------------ */
/* Part 2: honey trees                                                 */
/* ------------------------------------------------------------------ */

test('꿀나무 21그루는 모두 실제 장소에 있고, 꿀은 사서 되팔아도 이득이 없다', () => {
  const trees = honey.honeyTrees(db);
  expect(trees).toHaveLength(21);
  expect(new Set(trees.map((t) => t.id)).size).toBe(21);
  expect(new Set(trees.map((t) => t.nameKo)).size).toBe(21);
  for (const t of trees) {
    expect(story.getStage(db, t.stageId), t.nameKo).toBeTruthy();
    expect(w.stageToMapId[t.stageId], t.nameKo).toBeTruthy();
  }
  for (const [key] of [...honey.HONEY_COMMON, ...honey.HONEY_RARE]) expect(db.pokedex.species[key], key).toBeTruthy();
  expect(db.items.honey.sellPrice).toBeLessThan(honey.HONEY_PRICE);
  const rs = start('side_floaroma_meadow', { money: 1100 });
  expect(story.buyFacilityItem(db, rs, 'honey', 10, honey.HONEY_PRICE).ok).toBe(true);
  expect(story.buyFacilityItem(db, rs, 'honey', 1, honey.HONEY_PRICE).ok).toBe(true);
  expect(rs).toMatchObject({ money: 0, bag: { honey: 11 } });
});

test('상점과 시설: 한 도구는 999개까지, 넘치면 돈도 도구도 그대로다', () => {
  for (const buy of [story.buyItem, story.buyFacilityItem]) {
    const rs = start('ch07_pastoria_gym', { money: 1e6, bag: { 'poke-ball': 990 } });
    expect(buy(db, rs, 'poke-ball', 10)).toEqual({ ok: false, reason: '더 이상 담을 수 없어요.' });
    expect([rs.money, rs.bag['poke-ball']]).toEqual([1e6, 990]);
    expect(buy(db, rs, 'poke-ball', 9).ok).toBe(true);
    const { money } = rs;
    expect(rs.bag['poke-ball']).toBe(999);
    expect(buy(db, rs, 'poke-ball', 1)).toEqual({ ok: false, reason: '더 이상 담을 수 없어요.' });
    expect([rs.money, rs.bag['poke-ball']]).toEqual([money, 999]);
    // An old save with more than that keeps them. Full comes before poor.
    Object.assign(rs, { money: 0, bag: { 'poke-ball': 1200 } });
    expect(buy(db, rs, 'poke-ball', 1).reason).toBe('더 이상 담을 수 없어요.');
    expect(rs.bag['poke-ball']).toBe(1200);
    expect(buy(db, rs, 'potion', 1).reason).toContain('돈이 모자라요');
  }
  // The present of the Friendly Shop never stands in the way.
  const rs = start('ch07_pastoria_gym', { money: 1e6, bag: { 'premier-ball': 999 } });
  expect(story.buyItem(db, rs, 'poke-ball', 10)).toMatchObject({ ok: true, bonusItem: 'premier-ball', bonusQty: 1 });
});

test('꿀나무: 6시간 또는 12턴이면 흔들리고, 24시간이 지나면 떠난다', () => {
  const id = 'honey_209';
  const rs = start('ch06_route_209');
  const apply = (now = NOW) => honey.applyHoney(db, rs, id, { now });
  const tree = () => rs.honeyTrees.trees[id];
  expect(apply().ok).toBe(false);
  rs.bag.honey = 5;
  expect(apply().ok).toBe(true);
  expect(rs.bag.honey).toBe(4);
  expect(rs.honeyTrees.munchlaxTreeIds).toHaveLength(4);
  expect(tree()).toMatchObject({ status: 'coated', appliedAt: NOW, turnsLeft: 12, pendingSpecies: null });
  expect(apply().ok).toBe(false);

  const hit = seq(0.5); // 꽝도 희귀도 아님
  expect(honey.refreshHoney(db, rs, { now: NOW + 6 * HOUR - 1, rng: hit })).toBe(false);
  expect(honey.refreshHoney(db, rs, { now: NOW + 6 * HOUR, rng: hit })).toBe(true);
  expect(tree()).toMatchObject({ status: 'shaking', shakingAt: NOW + 6 * HOUR });
  // 종은 흔들릴 때 정해져서 다시 불러와도 그대로다.
  const kept = tree().pendingSpecies;
  const again = normalizeRegionState(JSON.parse(JSON.stringify(rs)));
  honey.refreshHoney(db, again, { now: NOW + 7 * HOUR });
  expect(again.honeyTrees.trees[id].pendingSpecies).toBe(kept);
  expect(honey.refreshHoney(db, rs, { now: NOW + 30 * HOUR })).toBe(false);
  honey.refreshHoney(db, rs, { now: NOW + 30 * HOUR + 1 });
  expect(tree()).toMatchObject({ status: 'expired', pendingSpecies: null });
  // 오래 비운 동안 다녀간 경우도 만료로 본다.
  apply();
  honey.refreshHoney(db, rs, { now: NOW + 40 * HOUR, rng: hit });
  expect(tree().status).toBe('expired');

  apply();
  honey.tickHoneyTurns(db, rs, 11, { now: NOW + 1, rng: hit });
  expect(tree()).toMatchObject({ status: 'coated', turnsLeft: 1 });
  honey.tickHoneyTurns(db, rs, 1, { now: NOW + 2, rng: hit });
  expect(tree()).toMatchObject({ status: 'shaking', shakingAt: NOW + 2 });
  const mon = honey.takeHoneyMon(db, rs, id, { now: NOW + 3 });
  expect(mon.metLocation).toBe('209번도로');
  expect(mon.level).toBeGreaterThanOrEqual(5);
  expect(mon.level).toBeLessThanOrEqual(15);
  expect(tree()).toMatchObject({ status: 'empty', lastShaking: true, pendingSpecies: null });
  expect(honey.takeHoneyMon(db, rs, id, { now: NOW + 4 })).toBeNull();
  // 바로 다시 바르면 꽝이 없다.
  apply();
  honey.tickHoneyTurns(db, rs, 12, { now: NOW + 5, rng: seq(0.5, 0.0001) });
  expect(tree().status).toBe('shaking');
});

test('꿀나무 확률: 꽝 10%·희귀 20%·먹고자는 네 그루에서만 1%', () => {
  const n = 40000;
  let s = 7;
  const rng = () => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return s / 4294967296; };
  const roll = (opts) => {
    const c = {};
    for (let i = 0; i < n; i += 1) { const k = honey.rollHoneySpecies(opts, rng); c[k] = (c[k] || 0) + 1 / n; }
    return c;
  };
  const normal = roll();
  expect(normal.null).toBeCloseTo(0.1, 1);
  expect(normal['446']).toBeUndefined();
  expect(Object.keys(normal).sort()).toEqual(['190', '214', '265', '412', '415', '420', 'null']);
  expect(roll({ noMiss: true }).null).toBeUndefined();
  const munchlax = roll({ munchlax: true })['446'];
  expect(munchlax).toBeGreaterThan(0.007);
  expect(munchlax).toBeLessThan(0.013);
  // 저장마다 다른 네 그루.
  const sets = new Set(Array.from({ length: 12 }, () => honey.ensureMunchlaxTrees(db, start('ch06_route_209')).sort().join()));
  expect(sets.size).toBeGreaterThan(8);
});

test('다녀온 곳으로 이동해도 두고 온 진행이 남고, 리그·대사 중에는 막힌다', () => {
  const rs = start('ch06_route_210_215', {
    completedStages: ['ch03_valley_windworks'], stageProgress: { dialogueIdx: 99, trainerIdx: 1, wildSteps: 0, wildNeed: 2 },
  });
  expect(story.travelToVisitedStage(db, w, rs, 'ch15_route_222')).toMatchObject({ ok: false });
  expect(story.travelToVisitedStage(db, w, rs, 'ch03_valley_windworks').ok).toBe(true);
  expect(rs.stageId).toBe('ch03_valley_windworks');
  expect(story.travelToVisitedStage(db, w, rs, 'ch06_route_210_215')).toMatchObject({ ok: true, resumed: true });
  expect(rs.stageProgress).toMatchObject({ dialogueIdx: 99, trainerIdx: 1, wildNeed: 2 });
  rs.stageProgress.dialogueIdx = 0;
  expect(story.travelToVisitedStage(db, w, rs, 'ch03_valley_windworks').ok).toBe(false);
  const league = start('ch17_e4_flint', { completedStages: ['ch03_valley_windworks'], stageProgress: { dialogueIdx: 99 } });
  expect(story.travelToVisitedStage(db, w, league, 'ch03_valley_windworks')).toMatchObject({ ok: false, reason: '포켓몬리그 도전 중에는 이동할 수 없어요.' });
  league.activeBattle = { outcome: null };
  expect(story.travelToVisitedStage(db, w, league, 'ch03_valley_windworks').ok).toBe(false);
});

test('옛 저장·깨진 값도 안전하고, 개발자 모드를 끄면 바이트까지 되돌아온다', () => {
  const old = createEmptyRegionState('sinnoh');
  delete old.safari;
  delete old.honeyTrees;
  expect(normalizeRegionState(old)).toMatchObject({ safari: { active: false, balls: 0 }, honeyTrees: { munchlaxTreeIds: [], trees: {} } });
  const bad = normalizeRegionState({ ...old, safari: { active: true, zone: 99, balls: 'x', steps: -3, dailyRareByZone: ['1'], caughtKeys: 3 }, honeyTrees: { trees: { a: { status: 'shaking' }, b: null }, munchlaxTreeIds: 'x' } });
  expect(bad.safari).toMatchObject({ zone: 6, balls: 0, steps: 0, dailyRareByZone: [], caughtKeys: [] });
  expect(bad.honeyTrees.trees.a.status).toBe('empty');
  const src = start('ch06_route_209', { bag: { honey: 2 }, money: 900 });
  safari.enterSafari(src, { now: NOW });
  const copy = normalizeRegionState(src);
  copy.safari.caughtKeys.push('194');
  expect(src.safari.caughtKeys).toEqual([]);
  honey.applyHoney(db, src, 'honey_209', { now: NOW });

  const save = { currentRegion: 'sinnoh', regions: { sinnoh: src } };
  const before = JSON.stringify(src);
  enableDevMode(db, save, 'sinnoh', (k, l, o) => createMon(db, k, l, o));
  const dev = save.regions.sinnoh;
  safari.leaveSafari(dev);
  dev.money = 0;
  expect(safari.enterSafari(dev, { now: NOW }).ok).toBe(true);
  expect(safari.moveSafariZone(dev, 3).ok).toBe(true);
  expect(dev.safari.steps).toBe(30);
  const battle = safari.createSafariBattle(db, dev, createMon(db, '194', 20));
  expect(safari.stepSafariBattle(db, dev, battle, { type: 'ball' }, { rng: () => 0.999 }).turnCost).toBe(0);
  expect(dev.safari.balls).toBe(30);
  dev.safari.unlimited = false;
  dev.activeBattle = null;
  safari.moveSafariZone(dev, 4);
  expect(dev.safari.steps).toBe(29);
  expect(honey.forceHoneyShake(db, dev, 'honey_209', { now: NOW })).toBe(true);
  expect(dev.honeyTrees.trees.honey_209.status).toBe('shaking');
  disableDevMode(save);
  expect(JSON.stringify(save.regions.sinnoh)).toBe(before);
});

/* ------------------------------------------------------------------ */
/* Screens                                                             */
/* ------------------------------------------------------------------ */

async function boot(page, { admin = false } = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !m.location().url.endsWith('favicon.ico')) errors.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400 && !r.url().endsWith('favicon.ico')) errors.push(`${r.status()} ${r.url()}`); });
  await page.setViewportSize({ width: 1280, height: 860 });
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async (isAdmin) => {
    window.__pkFastAnim = true;
    window.__spent = 0;
    document.body.innerHTML = '<div class="game-host" data-game="pokemon"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    const listeners = new Set();
    window.__earn = (n) => { window.__bal += n; for (const fn of listeners) fn(window.__bal); };
    window.__bal = 50;
    await mount(document.querySelector('.game-host'), {
      user: { isAdmin },
      store: { key: 'dc-game:pokemon:facilities-test', set() {} },
      points: {
        balance: () => window.__bal,
        spend: (n) => { window.__spent += n; window.__bal -= n; for (const fn of listeners) fn(window.__bal); return true; },
        onChange: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
      },
    });
  }, admin);
  const visit = (stageId, extra = {}) => page.evaluate(async ([id, more]) => {
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const debug = window.__pkDebug;
    const save = debug.getState();
    save.currentRegion = 'sinnoh';
    const all = debug.getDb().story.stages.filter((s) => !s.postgame && s.type !== 'league').map((s) => s.id);
    Object.assign(save.regions.sinnoh, {
      started: true, stageId: id, activeBattle: null, bag: {}, money: 5000, playerName: '재효', giftsClaimed: ['togepi_egg', 'riolu_egg'],
      completedStages: all,
      stageProgress: { dialogueIdx: 100, afterDialogueIdx: 100, trainerIdx: 100, bossDone: true, rivalDone: true, wildBossDone: true },
      party: [createMon(debug.getDb(), '391', 24, { shiny: false })], ...more,
    });
    await debug.setState(save);
  }, [stageId, extra]);
  const region = () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
  const patch = (rs) => page.evaluate(async (next) => {
    const save = window.__pkDebug.getState();
    for (const [k, v] of Object.entries(next)) save.regions.sinnoh[k] = v && typeof v === 'object' && !Array.isArray(v) ? { ...save.regions.sinnoh[k], ...v } : v;
    await window.__pkDebug.setState(save);
  }, rs);
  const shot = async (name) => {
    if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/${name}.png` });
  };
  /** No sideways scrolling anywhere, 40 px buttons and 11 px text in `area`, at every pane width. */
  const fits = async (area, name) => {
    for (const width of [320, 360, 390, 420, 1280]) {
      await page.setViewportSize({ width, height: width === 1280 ? 860 : 800 });
      await page.waitForTimeout(60);
      const bad = await page.evaluate((sel) => {
        const out = [];
        const over = document.documentElement.scrollWidth - innerWidth;
        if (over > 0) out.push(`page +${over}`);
        const box = document.querySelector(sel);
        for (const n of [box, ...box.querySelectorAll('*')]) {
          const r = n.getBoundingClientRect();
          if (!r.width) continue;
          if (r.right > innerWidth + 0.5 || r.left < -0.5) out.push(`${n.className} ${r.left}-${r.right}`);
          if (n.tagName === 'BUTTON' && r.height < 39.5 && !n.matches('.pk-close-btn')) out.push(`${n.textContent} h${r.height}`);
          if (n.childElementCount === 0 && n.textContent.trim() && parseFloat(getComputedStyle(n).fontSize) < 11) out.push(`${n.textContent} font`);
          if (n.tagName === 'BUTTON' && n.scrollWidth > n.clientWidth + 1) out.push(`${n.textContent} clipped`);
        }
        return out;
      }, area);
      expect(bad, `${name} ${width}`).toEqual([]);
      if ([360, 390, 1280].includes(width)) await shot(`${name}-${width}`);
    }
    await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
    await page.setViewportSize({ width: 390, height: 800 });
    if (process.env.PK_SHOTS_DIR) await page.waitForTimeout(450); // 색 전환이 끝난 뒤에 찍는다
    await shot(`${name}-dark`);
    await page.evaluate(() => { delete document.documentElement.dataset.theme; });
    await page.setViewportSize({ width: 1280, height: 860 });
  };
  return { errors, visit, region, patch, shot, fits };
}
const act = (page, id) => page.locator(`[data-pk-safari="${id}"]`);

test('화면: 대습초원 — 입장·망원경·구역·배틀·새로고침·종료', { tag: '@clock' }, async ({ page }) => {
  const { errors, visit, region, patch, fits } = await boot(page);
  await visit('ch07_pastoria_gym');
  await page.locator('[data-pk-facility="safari"]').click();
  await act(page, 'scope').click();
  await expect(page.locator('[data-pk-safari-rare]:not([data-pk-safari-rare=""])')).toHaveCount(3);
  await fits('.pk-modal', 'safari-desk');
  await act(page, 'enter').click();
  await expect(page.locator('.pk-header')).toContainText('대습초원 1구역');
  await expect(page.locator('.pk-journey')).toContainText('남은 걸음 30');
  await expect(page.locator('.pk-dialogue-text')).toContainText('사파리볼 30개를 받았어요!'); // in the text box: a notice would cover the first Pokémon met
  expect(await region()).toMatchObject({ money: 4400, stageId: 'ch07_pastoria_gym', safari: { active: true, balls: 30, steps: 30 } });
  await page.locator('[data-pk-safari-zone="4"]').click();
  await expect(page.locator('.pk-header')).toContainText('대습초원 4구역');
  await expect(page.locator('[data-pk-safari-zone="4"]')).toHaveAttribute('aria-pressed', 'true');
  await fits('.pk-controls-slot', 'safari-zone');
  await act(page, 'desk').click();
  await expect(act(page, 'enter')).toHaveCount(0);
  await page.locator('.pk-close-btn').click();

  // 기절한 파티로도 야생을 찾고, 새로고침해도 같은 포켓몬이 기다린다.
  const party = (await region()).party.map((m) => ({ ...m, hp: 0 }));
  await patch({ party });
  await act(page, 'search').click();
  await expect(page.locator('[data-pk-safari-act]')).toHaveCount(4);
  await expect(page.locator('[data-pk-safari-act="ball"]')).toBeEnabled();
  await expect(page.locator('.pk-dialogue')).toContainText('재효는 무엇을 할까?');
  await expect(page.locator('.pk-journey')).toContainText('사파리볼을 던져 포켓몬을 잡으세요');
  await expect(page.locator('.pk-stage img[src*="player_male_back"]')).toBeVisible();
  const foe = (await region()).activeBattle.enemySide.team[0].uid;
  expect((await region()).safari.steps).toBe(28);
  await patch({});
  expect((await region()).activeBattle.enemySide.team[0].uid).toBe(foe);
  await expect(page.locator('[data-pk-safari-act]')).toHaveCount(4);
  await fits('.pk-controls-slot', 'safari-battle');

  // 진흙은 1 P, 도망가기는 0 P.
  await page.evaluate(() => { window.__rand = Math.random; Math.random = () => 0.999; });
  await page.locator('[data-pk-safari-act="mud"]').click();
  await expect(page.locator('[data-pk-safari-act="mud"]')).toBeEnabled();
  expect(await page.evaluate(() => window.__spent)).toBe(1);
  await page.locator('[data-pk-safari-act="run"]').click();
  await expect(act(page, 'search')).toBeVisible();
  expect(await page.evaluate(() => window.__spent)).toBe(1);

  // 포획은 파티로 가고 구역 화면으로 돌아온다.
  await page.evaluate(() => { Math.random = window.__rand; });
  await act(page, 'search').click();
  await expect(page.locator('[data-pk-safari-act="ball"]')).toBeEnabled();
  await page.evaluate(() => { Math.random = () => 0; });
  await page.locator('[data-pk-safari-act="ball"]').click();
  await expect(act(page, 'search')).toBeVisible();
  await page.evaluate(() => { Math.random = window.__rand; });
  let rs = await region();
  expect(rs.party).toHaveLength(2);
  expect(rs.safari).toMatchObject({ balls: 29, steps: 27 });
  expect(rs.pokedexCaught).toContain(rs.party[1].key);

  // 걸음이 끝나면 결과를 보여 주고 들판시티로.
  await patch({ safari: { steps: 1 } });
  await page.locator('[data-pk-safari-zone="2"]').click();
  await expect(page.locator('[data-pk-modal="safari-end"]')).toContainText('반납했어요');
  await fits('.pk-modal', 'safari-end');
  await act(page, 'ok').click();
  await expect(page.locator('.pk-header')).toContainText('들판시티');
  rs = await region();
  expect(rs).toMatchObject({ stageId: 'ch07_pastoria_gym', safari: { active: false, balls: 0, steps: 0 } });
  expect(rs.bag['safari-ball']).toBeUndefined();

  // 곁길 입구에서 들어가 마지막 볼을 놓치면 배틀째로 끝난다.
  await visit('side_great_marsh', { money: 600 });
  await expect(page.locator('[data-pk-action="wild"]')).toHaveCount(0);
  await fits('.pk-controls-slot [data-pk-facility="safari"]', 'safari-gate'); // 옆의 돌아가기 단추는 공용 화면 것
  await page.locator('[data-pk-facility="safari"]').click();
  await act(page, 'enter').click();
  await patch({ safari: { balls: 1 } });
  await act(page, 'search').click();
  await expect(page.locator('[data-pk-safari-act="ball"]')).toBeEnabled();
  await page.evaluate(() => { Math.random = () => 0.999; });
  await page.locator('[data-pk-safari-act="ball"]').click();
  await expect(page.locator('[data-pk-modal="safari-end"]')).toContainText('사파리볼을 모두 썼어요');
  await act(page, 'ok').click();
  expect(await region()).toMatchObject({ stageId: 'ch07_pastoria_gym', activeBattle: null, safari: { active: false } });
  await page.locator('[data-pk-facility="safari"]').click();
  await expect(act(page, 'enter')).toBeDisabled();
  expect(errors).toEqual([]);
});

test('화면: 대습초원에서 직접 퇴장하고, 개발자 모드는 무료·무제한', async ({ page }) => {
  const { errors, visit, region, shot } = await boot(page, { admin: true });
  await visit('ch07_pastoria_gym');
  await page.locator('[data-pk-facility="safari"]').click();
  await act(page, 'enter').click();
  await act(page, 'leave').click();
  await page.getByRole('button', { name: '계속한다' }).click();
  expect((await region()).safari.active).toBe(true);
  await act(page, 'leave').click();
  await act(page, 'leave-yes').click();
  await expect(page.locator('[data-pk-facility="safari"]')).toBeVisible();
  expect((await region()).safari.active).toBe(false);

  await page.evaluate(() => { window.__before = JSON.stringify(window.__pkDebug.getState().regions.sinnoh); });
  const devSwitch = page.locator('.pk-switch', { hasText: 'DEV' });
  await devSwitch.click();
  await expect.poll(async () => (await region()).devMode).toBe(true);
  await page.locator('[data-pk-facility="safari"]').click();
  await act(page, 'reroll').click();
  await expect(page.locator('[data-pk-safari-rare]:not([data-pk-safari-rare=""])')).toHaveCount(6);
  await shot('safari-desk-dev');
  await act(page, 'enter').click();
  await page.locator('[data-pk-safari-zone="5"]').click();
  expect((await region()).safari).toMatchObject({ zone: 5, steps: 30 });
  await act(page, 'unlimited').click();
  await page.locator('[data-pk-safari-zone="6"]').click();
  expect((await region()).safari).toMatchObject({ zone: 6, steps: 29 });
  await shot('safari-zone-dev');
  await devSwitch.click();
  await expect.poll(async () => (await region()).devMode).toBeUndefined();
  expect(await page.evaluate(() => JSON.stringify(window.__pkDebug.getState().regions.sinnoh) === window.__before)).toBe(true);
  expect(errors).toEqual([]);
});

test('화면: 꿀 가게·꿀나무 21곳·흔들리는 나무·다른 곳으로 이동', async ({ page }) => {
  const { errors, visit, region, fits } = await boot(page);
  await visit('side_floaroma_meadow');
  await openPlace(page, 'honey_shop');
  await page.locator('[data-pk-fac-item="honey"]').click(); // the row is chosen, the amount and the buy button are below it
  const honeyRow = page.locator('.pk-shopx-detail:visible');
  await honeyRow.locator('[data-pk-qty="input"]').fill('11');
  await honeyRow.locator('[data-pk-fac-buy="honey"]').click();
  expect(await region()).toMatchObject({ money: 3900, bag: { honey: 11 } });
  await fits('.pk-modal', 'honey-shop');
  await page.locator('[data-pk-honey="list"]').click();
  await expect(page.locator('[data-pk-honey-tree]')).toHaveCount(21);
  await page.locator('[data-pk-honey-tree="honey_209"] [data-pk-honey="go"]').click();
  expect((await region()).stageId).toBe('ch06_route_209');
  // The board is drawn after the save is written: a menu opened on the old one would be closed by the new one.
  await expect(page.locator('.pk-town-name')).toHaveText('209번도로');
  /** What the button of the trees says, wherever it stands. */
  const says = async (text) => {
    await expect(page.locator('[data-pk-facility="honey_trees"], [data-pk-hub-holds~="honey_trees"]')).toBeVisible();
    const group = page.locator('[data-pk-hub-holds~="honey_trees"]');
    if (await group.count()) await group.click();
    await expect(page.locator('[data-pk-facility="honey_trees"]')).toContainText(text);
    if (await group.count()) await page.keyboard.press('Escape');
  };
  await says('빈 나무');
  await openPlace(page, 'honey_trees');
  const row = page.locator('[data-pk-honey-tree="honey_209"]');
  await row.locator('[data-pk-honey="apply"]').click();
  await expect(row).toContainText('6시간 또는 12턴 남음');
  await fits('.pk-modal', 'honey-trees');
  await page.locator('.pk-close-btn').click();
  await says('6시간 남음');

  // 학습 포인트 12점이면 흔들린다(꽝이 아닌 값으로 고정).
  await page.evaluate(() => { window.__rand = Math.random; Math.random = () => 0.5; window.__earn(12); Math.random = window.__rand; });
  expect((await region()).honeyTrees.trees.honey_209.status).toBe('shaking');
  await page.evaluate(() => window.__pkDebug.setState(window.__pkDebug.getState()));
  // Seen without opening anything.
  await expect(page.locator('[data-pk-facility="honey_trees"], [data-pk-hub-holds~="honey_trees"]')).toContainText('흔들려요!');
  await openPlace(page, 'honey_trees');
  await expect(row).toContainText('흔들려요!');
  await fits('.pk-modal', 'honey-shaking');
  const key = (await region()).honeyTrees.trees.honey_209.pendingSpecies;
  await row.locator('[data-pk-honey="meet"]').click();
  await expect(page.getByText('싸우기')).toBeEnabled();
  let rs = await region();
  expect(rs.activeBattle).toMatchObject({ special: { kind: 'honey', treeId: 'honey_209' }, stageId: null });
  expect(rs.activeBattle.enemySide.team[0].key).toBe(key);
  expect(rs.honeyTrees.trees.honey_209).toMatchObject({ status: 'empty', lastShaking: true });
  await page.getByText('도망', { exact: true }).click();
  await says('빈 나무');
  rs = await region();
  expect(rs).toMatchObject({ activeBattle: null, stageId: 'ch06_route_209' });

  // 212번도로의 북쪽과 남쪽에 한 그루씩 있고, 안 가 본 곳은 잠긴다.
  await visit('rt_route_212', { completedStages: ['ch05_hearthome_intro', 'ch05_hearthome_gym', 'rt_route_212'] });
  await openPlace(page, 'honey_trees');
  await expect(page.locator('.pk-hny-row.is-here')).toHaveCount(1);
  await expect(page.locator('.pk-hny-row.is-here[data-pk-honey-tree="honey_212_south"]')).toBeVisible();
  await expect(page.locator('[data-pk-honey-tree="honey_222"] [data-pk-honey="go"]')).toBeDisabled();
  await visit('ch02_jubilife');
  await expect(page.locator('[data-pk-facility="honey_trees"], [data-pk-hub-holds~="honey_trees"]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('화면: 포켓몬센터는 다치거나 상태가 나쁘거나 PP가 줄었으면 회복 탭으로 열린다', async ({ page }) => {
  const { errors, visit, region } = await boot(page);
  await visit('ch02_jubilife');
  const box = page.locator('[data-pk-modal="center"]');
  for (const hurt of [{ hp: 1 }, { status: 'psn' }, { pp: 0 }]) {
    await page.evaluate(async (what) => {
      const save = window.__pkDebug.getState();
      const [mon] = save.regions.sinnoh.party;
      if (what.pp != null) mon.moves[0].pp = what.pp;
      else Object.assign(mon, what);
      await window.__pkDebug.setState(save);
    }, hurt);
    await page.locator('[data-pk-facility="center"]').click();
    await expect(box.locator('[data-pk-tab="heal"]'), JSON.stringify(hurt)).toHaveAttribute('aria-selected', 'true');
    await box.locator('[data-pk-action="center-heal"]').click();
    await expect(box.locator('[data-pk-action="center-heal"]')).toHaveText('모두 건강해요'); // healed, and still the same tab
    const [mon] = (await region()).party;
    expect([mon.hp, mon.status ?? null, mon.moves[0].pp]).toEqual([mon.maxHp, null, mon.moves[0].maxPp]);
    await page.keyboard.press('Escape');
    await expect(box).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test('화면: 시설 창은 한 가지 모양 — 네모 탭, 가방 줄을 고르면 아래 창에서 사고판다', async ({ page }) => {
  const { errors, visit, region, fits } = await boot(page);
  await visit('ch02_jubilife', { bag: { potion: 2 } });
  await page.locator('[data-pk-facility="center"]').click();
  const box = page.locator('[data-pk-modal="center"]');
  await expect(box.locator('.pk-modal')).toHaveClass(/pk-fx/);
  await expect(box.locator('.pk-fac-line')).toBeVisible();
  await expect(box.locator('[data-pk-shop-money]')).toHaveText('5,000원');
  const tabs = box.locator('[data-pk-tab]');
  await expect(tabs).toHaveCount(3);
  expect(await tabs.evaluateAll((list) => list.map((n) => `${n.getAttribute('role')} ${getComputedStyle(n).borderRadius}`))).toEqual(Array(3).fill('tab 0px'));
  // Everybody is well: it opens on the shop. The other tab is one press away.
  await expect(box.locator('[data-pk-tab="shop"]')).toHaveAttribute('aria-selected', 'true');
  await expect(box.locator('[data-pk-shop-item]:visible').first()).toBeVisible();
  await box.locator('[data-pk-tab="heal"]').click();
  await expect(box.locator('[data-pk-action="center-heal"]')).toHaveText('모두 건강해요');
  await expect(box.locator('.pk-ptc').first()).toBeVisible(); // the slots of the party screen
  await fits('[data-pk-modal="center"] .pk-modal', 'center-heal');

  await box.locator('[data-pk-tab="shop"]').click();
  const rows = box.locator('[data-pk-shop-item]:visible');
  await expect(rows.first()).toHaveClass(/is-peek/); // the first row is chosen
  await expect(rows.locator('button, input')).toHaveCount(0);
  const detail = box.locator('.pk-shopx-detail:visible');
  await expect(detail.locator('[data-pk-shop-buy]')).toHaveCount(1);
  await box.locator('[data-pk-shop-item="potion"]:visible').click();
  await expect(detail.locator('[data-pk-shop-buy="potion"]')).toHaveText('산다');
  await expect(detail).toContainText('가진 수 2');
  await detail.locator('[data-pk-qty="more"]').click();
  await fits('[data-pk-modal="center"] .pk-modal', 'center-buy');
  await detail.locator('[data-pk-shop-buy="potion"]').click();
  await expect.poll(async () => (await region()).bag.potion).toBe(4);
  await expect(detail).toContainText('가진 수 4');
  await expect(box.locator('[data-pk-shop-money]')).not.toHaveText('5,000원');

  await box.locator('[data-pk-tab="sell"]').click();
  await expect(detail.locator('[data-pk-shop-sell]')).toHaveText('판다');
  await fits('[data-pk-modal="center"] .pk-modal', 'center-sell');
  await detail.locator('[data-pk-qty="all"]').click();
  await detail.locator('[data-pk-shop-sell]').click();
  await expect.poll(async () => (await region()).bag.potion || 0).toBe(0);
  await expect(box.locator('[data-pk-shop-item="potion"]:visible')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('화면: 사기·팔기는 같은 자리를 연속으로 두 번 눌러도 한 번, 잠깐 뒤 다시 누르면 또 한 번', async ({ page }) => {
  const { errors, visit, region } = await boot(page);
  await visit('ch02_jubilife', { bag: { potion: 5 } });
  await page.locator('[data-pk-facility="center"]').click();
  const box = page.locator('[data-pk-modal="center"]');
  const count = async () => (await region()).bag.potion;
  const { money } = await region();
  await box.locator('[data-pk-shop-item="potion"]:visible').click();
  const buy = box.locator('[data-pk-shop-buy="potion"]:visible');
  await buy.dblclick();
  await expect.poll(count).toBe(6);
  await page.waitForTimeout(450);
  await buy.click();
  await expect.poll(count).toBe(7);
  const paid = money - (await region()).money;
  expect(paid).toBe(2 * db.items.potion.buyPrice);
  await box.locator('[data-pk-tab="sell"]').click();
  await box.locator('[data-pk-shop-item="potion"]:visible').click();
  const sell = box.locator('[data-pk-shop-sell]:visible');
  await sell.dblclick();
  await expect.poll(count).toBe(6);
  await page.waitForTimeout(450);
  expect(await count()).toBe(6);
  expect(errors).toEqual([]);
});

test('화면: 폰의 시설 창 — 사람이 잘리지 않고, 줄을 바꿔도 사는 단추가 제자리, 알림은 제목 칸을 통째로 덮는다', async ({ page }) => {
  const { errors, visit } = await boot(page);
  const town = db.world.towns.find((t) => t.facilities.includes('dept_store'));
  for (const [width, height] of [[390, 844], [320, 640]]) {
    await page.setViewportSize({ width, height });
    await visit(db.story.stages.find((s) => town.stageIds.includes(s.id)).id, { money: 10000 });
    await openPlace(page, 'dept_store');
    const panel = page.locator('.pk-modal.pk-fx');
    // The whole figure: every opaque pixel of the 80 px picture lies inside the window, and nothing cuts it off.
    expect(await panel.locator('.pk-fx-npc').evaluate(async (box) => {
      const img = box.querySelector('img');
      await img.decode();
      const pic = img.getBoundingClientRect(), body = box.closest('.pk-modal-body').getBoundingClientRect();
      return { size: pic.width, clip: getComputedStyle(box).overflow, above: pic.top < body.top - 0.5 };
    }), `person ${width}`).toEqual({ size: 80, clip: 'visible', above: false });

    for (const floor of ['1F', '3F']) {
      await page.locator(`[data-pk-floor="${floor}"]`).click();
      const rows = panel.locator('.pk-shopx-row');
      await expect(rows.nth(3)).toBeVisible();
      await expect.poll(() => rows.evaluateAll((list) => {
        const room = new Set(list.map((n) => { n.click(); return n.closest('.pk-shopx').querySelector('.pk-shopx-detail').offsetHeight; }));
        return room.size;
      }), { message: `button moves: ${floor} ${width}` }).toBe(1);
    }

    await page.locator('[data-pk-floor="1F"]').click();
    await panel.locator('.pk-shopx-row').first().click();
    await panel.locator('[data-pk-fac-buy]').click();
    await expect(panel.locator('.pk-notice')).toHaveClass(/is-on/);
    expect(await panel.evaluate((n) => {
      const of = (s) => n.querySelector(s).getBoundingClientRect();
      const note = of('.pk-notice'), title = of('.pk-modal-title'), sub = of('.pk-modal-sub'), close = of('.pk-close-btn'), body = of('.pk-modal-body');
      return [note.top <= title.top && note.bottom >= sub.bottom && note.left <= title.left, sub.top >= title.bottom - 1, note.right <= close.left, note.bottom <= body.top + 0.5];
    }), `notice ${width}`).toEqual([true, true, true, true]);
  }
  expect(errors).toEqual([]);
});

test('화면: 낮은 창의 백화점 — 어느 층에서도, 찾은 물건도 `산다`가 스크롤 없이 보인다', async ({ page }) => {
  const { errors, visit, shot } = await boot(page);
  const town = db.world.towns.find((t) => t.facilities.includes('dept_store'));
  for (const [width, height] of [[1180, 600], [1180, 680], [320, 640], [360, 640], [412, 700]]) {
    await page.setViewportSize({ width, height });
    await visit(db.story.stages.find((s) => town.stageIds.includes(s.id)).id, { money: 90000 });
    await openPlace(page, 'dept_store');
    const panel = page.locator('.pk-modal.pk-fx');
    const buy = panel.locator('.pk-shopx-detail:visible .pk-shopx-go > .pk-pt-btn');
    const inSight = async (at) => {
      await panel.locator('.pk-modal-body').evaluate((n) => { n.scrollTop = 0; });
      await expect(buy, at).toBeInViewport({ ratio: 1 });
      // The list still shows more than one thing at a time.
      expect(await panel.locator(':is(.pk-shopx-list, .pk-tm-list):visible').evaluate((n) => n.clientHeight), at).toBeGreaterThanOrEqual(80);
    };
    let floors = 0;
    for (const floor of await panel.locator('[data-pk-floor]').evaluateAll((all) => all.map((n) => n.dataset.pkFloor))) {
      await panel.locator(`[data-pk-floor="${floor}"]`).click();
      await expect(panel.locator(`[data-pk-floor="${floor}"]`)).toHaveAttribute('aria-selected', 'true');
      // The floors stand in one row, and each is wide enough to press.
      const tab = await panel.locator('.pk-fac-floors').evaluate((n) => ({ tall: n.offsetHeight, wide: Math.min(...[...n.children].map((t) => t.offsetWidth)) }));
      expect(tab.tall, `${width}`).toBeLessThan(60);
      expect(tab.wide, `${width}`).toBeGreaterThanOrEqual(40);
      const parts = await panel.locator('[data-pk-dept-part]').evaluateAll((all) => all.map((n) => n.dataset.pkDeptPart));
      for (const part of parts.length ? parts : ['']) {
        if (part) await panel.locator(`[data-pk-dept-part="${part}"]`).click();
        if (part === 'tm' && height < 700 && width < 600) { // the search of the TMs, their list and `산다` do not fit on a low phone
          await shot(`dept-low-tm-${width}x${height}`);
          continue;
        }
        const rows = panel.locator('.pk-shopx-row:visible');
        if (!(await rows.count())) continue; // a counter without a list
        await rows.first().click();
        if (!(await buy.count())) continue;
        await inSight(`${floor} ${part} ${width}×${height}`);
        floors += 1;
        if (floors === 1 || part === 'tm') await shot(`dept-low-${part || 'floor'}-${width}x${height}`);
      }
    }
    expect(floors).toBeGreaterThan(2);
    await panel.locator('[data-pk-store-search]').fill('기');
    await panel.locator('.pk-shopx-row:visible').first().click();
    await inSight(`찾기 ${width}×${height}`);
  }
  expect(errors).toEqual([]);
});
