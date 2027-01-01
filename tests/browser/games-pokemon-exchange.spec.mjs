/** 포인트 상점: 오늘의 도구, 오늘의 포켓몬(30 P), 이로치 부스트(100 P), 새로고침(10 P). 메뉴의 한 줄. */
import { test, expect } from '@playwright/test';
import { isDeepStrictEqual } from 'node:util';
import { createBattle, stepBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import { dayNumber, setClockHour } from '../../public/v2/games/pokemon/engine/clock.mjs';
import { boostLeft, canRefresh, goodsEver, goodsToday, monsToday, refreshShelf, startBoost, takeGoods, takeMon } from '../../public/v2/games/pokemon/engine/exchange.mjs';
import { itemSources } from '../../public/v2/games/pokemon/engine/item_sources.mjs';
import { payThenDo } from '../../public/v2/games/pokemon/engine/points.mjs';
import { createMon, isHiddenAbility } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { dexOrderOf } from '../../public/v2/games/pokemon/engine/region.mjs';
import { runSpeedMode, speedHoldReason } from '../../public/v2/games/pokemon/engine/speed.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { callWild, drawWild, TREE_SPOTS, wildBattleOpts, wildFolk, wildPool } from '../../public/v2/games/pokemon/engine/wild.mjs';
import { noCallKo } from '../../public/v2/games/pokemon/ui/wild.mjs';
import { expectNoOverflow, gameData, openFromMenu, openGame, openJohto, patchState } from './games-kit.mjs';

const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items', 'rules'].map((name) => [name, gameData(name)]));
const load = (r) => ({
  ...shared, region: r, rules: { ...shared.rules, ...gameData(`${r.id}_rules`) }, story: gameData(`${r.id}_story`), world: gameData(`${r.id}_world`),
  ...Object.fromEntries((r.files || []).map((kind) => [kind, gameData(`${r.id}_${kind}`)])),
});
/** Every region with a story, also one that is checked before it opens. */
const REGIONS = gameData('regions').filter((r) => r.startStageId).map(load);
const [sinnoh] = REGIONS;
const species = shared.pokedex.species;
const EVERYBODY = Object.keys(species);
const RODS = { 'old-rod': 1, 'good-rod': 1, 'super-rod': 1 };
const HUB = { dialogueIdx: 999, afterDialogueIdx: 999, trainerIdx: 999, wildSteps: 999, bossDone: true, rivalDone: true, wildBossDone: true, rewardClaimed: true };

/** Everything of the story done, standing in `stageId`. */
const stand = (db, stageId, extra = {}) => Object.assign(createEmptyRegionState(db.region.id), {
  started: true, championCleared: true, nationalDex: true, completedStages: db.story.stages.map((s) => s.id), hms: db.rules.hms.map((h) => h.id), badges: db.rules.badges.map((b) => b.id),
  visitedFlyIds: db.story.stages.map((s) => s.unlockFly).filter(Boolean), stageId, stageProgress: { ...HUB }, party: [createMon(db, '143', 60, { shiny: false })], ...extra,
});
/** One more wild Pokémon, never shiny by itself. */
const meet = (db, rs, opts = {}, key = '396') => createBattle(db, { kind: 'wild', wildMon: createMon(db, key, 5, { shiny: false }), catchable: true, regionState: rs, ...opts });
const foe = (battle) => battle.enemySide.team[0];

test.afterEach(() => setClockHour(null));

/* ------------------------------------------------------------------ 이로치 부스트 */

test('부스트: 다섯 번 안에 꼭 한 번 나오고, 몇 번째인지는 고르다', () => {
  const at = [0, 0, 0, 0, 0];
  const rs = stand(sinnoh, 'ch01_route_202');
  for (let n = 0; n < 10000; n += 1) {
    delete rs.shinyBoost;
    expect(startBoost(sinnoh, rs).ok).toBe(true);
    let i = 0;
    while (!foe(meet(sinnoh, rs)).shiny) i += 1;
    at[i] += 1;
  }
  expect(at.reduce((a, b) => a + b)).toBe(10000);
  for (const n of at) expect(Math.abs(n - 2000), at.join()).toBeLessThan(250);
});

test('부스트: 못 잡으면 다음 만남이 또 이로치이고, 잡으면 끝난다', () => {
  const rs = stand(sinnoh, 'ch01_route_202', { shinyBoost: { left: 1 }, bag: { 'master-ball': 1 } });
  for (const end of ['run', 'win', 'lose', 'run']) {
    const battle = meet(sinnoh, rs);
    expect(foe(battle).shiny, end).toBe(true);
    expect(rs.shinyBoost, end).toEqual({ left: 1, uid: foe(battle).uid });
    if (end === 'win') foe(battle).hp = 0;
    rs.activeBattle = null;
  }
  const battle = meet(sinnoh, rs);
  const res = stepBattle(sinnoh, battle, { type: 'ball', itemSlug: 'master-ball' }, rs);
  expect(res.outcome).toBe('caught');
  expect(rs.party.at(-1).shiny).toBe(true);
  expect(rs.shinyBoost).toBeUndefined();
  expect(boostLeft(rs)).toBe(0);
  // A shiny one of its own accord, caught in the meantime, leaves the count alone.
  Object.assign(rs, { shinyBoost: { left: 3 }, bag: { 'master-ball': 1 } });
  const lucky = createBattle(sinnoh, { kind: 'wild', wildMon: createMon(sinnoh, '396', 5, { shiny: true }), regionState: rs });
  expect(stepBattle(sinnoh, lucky, { type: 'ball', itemSlug: 'master-ball' }, rs).outcome).toBe('caught');
  expect(rs.shinyBoost).toEqual({ left: 3 });
});

test('부스트: 전설·이야기·떠돌이·잡을 수 없는 배틀·자기 규칙이 있는 곳은 세지 않고, 켜진 동안 또 살 수 없다', () => {
  const rs = stand(sinnoh, 'ch01_route_202', { shinyBoost: { left: 1 } });
  const roamer = createMon(sinnoh, '396', 5, { shiny: false });
  rs.roamers = { 396: roamer };
  const legend = EVERYBODY.find((k) => species[k].isLegendary);
  const kept = [
    meet(sinnoh, rs, { wildMon: roamer }), meet(sinnoh, rs, { catchable: false }), meet(sinnoh, rs, { kind: 'wildBoss' }), meet(sinnoh, rs, {}, legend),
    ...['safari', 'bugContest', 'rocket_trap', 'story'].map((kind) => meet(sinnoh, rs, { special: { kind } })),
  ];
  expect(kept.map((b) => foe(b).shiny)).toEqual(kept.map(() => false));
  expect(rs.shinyBoost).toEqual({ left: 1 });
  for (const kind of [null, 'wild', 'radar', 'honey', 'resort']) expect(foe(meet(sinnoh, rs, kind ? { special: { kind } } : {})).shiny, String(kind)).toBe(true);
  // Drawn but not met (a fish that got away) counts for nothing.
  rs.shinyBoost = { left: 4 };
  rs.bag = { ...RODS };
  for (let i = 0; i < 20; i += 1) drawWild(sinnoh, sinnoh.story.stages.find((s) => s.id === 'ch03_route_204'), rs, { spotId: 'old' });
  expect(rs.shinyBoost).toEqual({ left: 4 });
  expect(startBoost(sinnoh, rs)).toMatchObject({ ok: false, msg: expect.stringContaining('4번') });
  // It survives the way every save takes (reload, another device).
  expect(normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'sinnoh').shinyBoost).toEqual({ left: 4 });
});

test('스피드 모드: 부스트로 나온 이로치와 불러낸 포켓몬 앞에서 기다린다', async () => {
  const rs = stand(sinnoh, 'ch01_route_202', { shinyBoost: { left: 1 } });
  expect(speedHoldReason(sinnoh, rs, meet(sinnoh, rs))).toContain('이로치');
  delete rs.shinyBoost;
  expect(speedHoldReason(sinnoh, rs, meet(sinnoh, rs))).toBe('');
  for (const special of [undefined, { kind: 'wild' }]) {
    meet(sinnoh, rs, { lure: true, special });
    const res = await runSpeedMode(sinnoh, rs, { points: { balance: () => 9, spend: () => true } }, { budget: 3, world: sinnoh.world });
    expect(res).toMatchObject({ reason: 'by_hand', turns: 0, pointsSpent: 0, holdKo: '불러낸 포켓몬은 직접 만나 보세요' });
  }
});

/* ------------------------------------------------------------------ 오늘의 포켓몬 */

const DAY = 86400000;
const NOON = new Date(2026, 0, 5, 12).getTime();

test('오늘의 포켓몬: 1년 내내 여섯 마리, 자정까지 같고, 모두 가 본 곳에 살며, 돌아가며 거의 다 나온다', () => {
  const bad = []; // one look at every day
  for (const db of REGIONS) {
    const rs = stand(db, db.region.startStageId, { bag: { ...RODS } });
    const folk = wildFolk(db, [...db.story.stages, ...db.world.towns], rs);
    const seen = new Set();
    for (let d = 0; d < 365; d += 1) {
      const now = new Date(2026, 0, 5 + d, 12).getTime();
      const rows = monsToday(db, rs, db.world, now);
      const sure = (ok, what) => { if (!ok) bad.push(`${db.region.id} ${d}: ${what} ${rows.map((r) => r.key)}`); };
      sure(new Set(rows.map((r) => r.key)).size === 6, '여섯 마리');
      sure(d % 30 || isDeepStrictEqual(monsToday(db, rs, db.world, now + 11 * 3600000), rows), '자정까지 같음');
      for (const r of rows) {
        sure(wildPool(r.place).some((e) => String(e.key) === r.key) && !TREE_SPOTS.includes(r.spot.id), `${r.key}: 그곳에 살지 않음`);
        sure(!species[r.key].isLegendary && !species[r.key].isMythical && r.key !== '201', `${r.key}: 부르면 안 됨`);
        seen.add(r.key);
      }
    }
    expect(seen.size, db.region.id).toBeGreaterThan(folk.length * 0.95);
    // At the beginning only those of the first roads, and none before the first of them.
    const early = stand(db, db.region.startStageId, { completedStages: [], visitedFlyIds: [], championCleared: false, hms: [], bag: {} });
    const first = db.story.stages.find((s) => s.type === 'route' && wildPool(s).length);
    early.stageId = first.id;
    const here = new Set(wildPool(first).map((e) => String(e.key)));
    const rows = monsToday(db, early, db.world, NOON);
    expect(rows.length, first.id).toBeGreaterThan(0);
    expect(rows.every((r) => here.has(r.key)), first.id).toBe(true);
  }
  expect(bad).toEqual([]);
});

test('오늘의 포켓몬: 누구를 불러도 개체값 셋이 최대에 숨겨진 특성, 레벨과 풍경은 사는 곳 것', () => {
  for (const db of REGIONS) {
    const counts = {};
    const rs = stand(db, db.region.startStageId, { bag: { ...RODS } });
    for (const row of wildFolk(db, [...db.story.stages, ...db.world.towns], rs)) {
      const { mon, spot } = callWild(db, rs, row);
      expect([mon.key, mon.level >= row.minLv && mon.level <= row.maxLv, wildBattleOpts({ mon, spot }).bg], `${row.place.id} ${row.key}`).toEqual([row.key, true, row.spot.bg]);
      expect(isHiddenAbility(db, mon), row.key).toBe(Boolean(species[row.key].hiddenAbility));
      const best = Object.entries(mon.ivs).filter(([, v]) => v === 31).map(([s]) => s);
      expect(best.length, row.key).toBeGreaterThanOrEqual(3);
      for (const s of best) counts[s] = (counts[s] || 0) + 1;
    }
    expect(Object.keys(counts), db.region.id).toHaveLength(6); // any of the six can be a good one
  }
});

test('오늘의 포켓몬: 하루에 세 번까지, 오늘의 도구와 함께 세고, 날이 바뀌면 새로, 시계를 돌려도 그대로다', () => {
  const rs = stand(sinnoh, 'ch01_route_202');
  const [first] = monsToday(sinnoh, rs, sinnoh.world, NOON);
  const [goods] = goodsToday(sinnoh, rs, NOON);
  for (let left = 3; left > 0; left -= 1) {
    expect(monsToday(sinnoh, rs, sinnoh.world, NOON)[0]).toMatchObject({ key: first.key, left });
    expect(takeMon(sinnoh, rs, first.key, sinnoh.world, NOON).ok).toBe(true);
  }
  expect(takeGoods(sinnoh, rs, goods.slug, 1, NOON).ok).toBe(true);
  expect(rs.pointShop).toEqual({ day: dayNumber(NOON), bought: { [`mon:${first.key}`]: 3, [goods.slug]: 1 } });
  for (const now of [NOON, NOON - 3 * DAY]) expect(takeMon(sinnoh, rs, first.key, sinnoh.world, now)).toMatchObject({ ok: false, msg: expect.stringContaining('내일') });
  expect(takeMon(sinnoh, rs, '483', sinnoh.world, NOON).ok).toBe(false);
  expect(monsToday(sinnoh, rs, sinnoh.world, NOON + DAY).every((r) => r.left === 3)).toBe(true);
  expect(normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'sinnoh').pointShop).toEqual(rs.pointShop);
});

test('오늘의 포켓몬: 도로·마을·야생이 없는 길 어디서나 부르고, 체육관과 이야기 도중에는 까닭을 말한다', () => {
  const why = (id, extra) => noCallKo(sinnoh, stand(sinnoh, id, extra));
  expect(why('ch01_route_202')).toBe('');
  expect(why('ch01_route_202', { currentFlyId: sinnoh.world.towns.find((t) => t.mapId).mapId })).toBe('');
  expect(why('ch02_oreburgh_gym')).toContain('밖으로 나가서');
  expect(why('ch01_route_202', { leagueRun: { step: 0 } })).toContain('밖으로 나가서');
  expect(why('ch01_route_202', { completedStages: ['ch01_rowan_intro'], stageProgress: { dialogueIdx: 0, trainerIdx: 0 } })).toContain('이야기');
});

/* ------------------------------------------------------------------ 새로고침 */

test('새로고침: 모두 한 바퀴 돌 때까지 겹치지 않는 새 여섯이 오고, 다른 진열은 그대로이며, 날이 바뀌면 처음으로', () => {
  for (const db of REGIONS) {
    const rs = stand(db, db.region.startStageId, { bag: { ...RODS } });
    const mons = (now = NOON) => monsToday(db, rs, db.world, now);
    const goods = (now = NOON) => goodsToday(db, rs, now);
    const [firstMons, firstGoods] = [mons(), goods()];
    takeMon(db, rs, firstMons[0].key, db.world, NOON);
    takeGoods(db, rs, firstGoods[0].slug, 1, NOON);
    const folk = wildFolk(db, [...db.story.stages, ...db.world.towns], rs).length;
    const seen = new Set(firstMons.map((r) => r.key));
    for (let n = 1; n < Math.floor(folk / 6); n += 1) {
      expect(refreshShelf(db, rs, 'mons', db.world, NOON).ok).toBe(true);
      expect(mons().every((r) => r.left === 3 && !seen.has(r.key)), `${db.region.id} ${n}`).toBe(true);
      for (const r of mons()) seen.add(r.key);
    }
    // The other shelf keeps what is on it and what was taken from it.
    expect(goods()[0]).toEqual({ ...firstGoods[0], left: firstGoods[0].max - 1 });
    const kept = mons();
    expect(refreshShelf(db, rs, 'goods', db.world, NOON).ok).toBe(true);
    expect(goods().map((r) => r.groupKo)).toEqual(firstGoods.map((r) => r.groupKo));
    expect(goods().every((r) => r.left === r.max)).toBe(true);
    for (const i of [2, 3, 4, 5]) expect(goods()[i].slug, `${db.region.id} ${i}`).not.toBe(firstGoods[i].slug);
    expect(mons()).toEqual(kept);
    // What is bought now counts on this shelf, also after a reload.
    takeGoods(db, rs, goods()[2].slug, 1, NOON);
    const back = normalizeRegionState(JSON.parse(JSON.stringify(rs)), db.region.id);
    expect(goodsToday(db, back, NOON)[2].left).toBe(0);
    // The next day is the one everybody has, whatever was paid for the day before.
    expect(mons(NOON + DAY)).toEqual(monsToday(db, { ...rs, pointShop: undefined }, db.world, NOON + DAY));
    expect(goods(NOON + DAY)).toEqual(goodsToday(db, { ...rs, pointShop: undefined }, NOON + DAY));
  }
});

test('새로고침: 처음 길처럼 바뀔 것이 없으면 받지 않고, 다 부른 뒤에는 다시 채운다', async () => {
  const first = sinnoh.story.stages.find((s) => s.type === 'route' && wildPool(s).length);
  const rs = stand(sinnoh, first.id, { completedStages: [], visitedFlyIds: [], championCleared: false, hms: [], bag: {} });
  expect(monsToday(sinnoh, rs, sinnoh.world, NOON).length).toBeLessThanOrEqual(6);
  expect(canRefresh(sinnoh, rs, 'mons', sinnoh.world, NOON)).toBe(false);
  const paidFor = [];
  const deed = { cost: sinnoh.rules.pointCosts.refresh, reasonKo: '포켓몬 상점 새로고침', whatKo: '새로고침하려면', run: (r) => refreshShelf(sinnoh, r, 'mons', sinnoh.world, NOON) };
  const api = { points: { spend: async (n) => { paidFor.push(n); return true; } } };
  expect((await payThenDo(rs, api, deed)).ok).toBe(false);
  expect([paidFor, rs.pointShop]).toEqual([[], undefined]);
  const [{ key }] = monsToday(sinnoh, rs, sinnoh.world, NOON);
  takeMon(sinnoh, rs, key, sinnoh.world, NOON);
  expect((await payThenDo(rs, api, deed)).ok).toBe(true);
  expect(paidFor).toEqual([10]);
  expect(monsToday(sinnoh, rs, sinnoh.world, NOON).find((r) => r.key === key).left).toBe(3);
});

/* ------------------------------------------------------------------ 오늘의 도구 */

test('오늘의 도구: 1년 내내 여섯 개, 겹치지 않고, 묶음·값·개수가 정한 대로다', () => {
  const bad = []; // one look at all of them: a thousand days, six things each
  for (const db of REGIONS) {
    const useful = new Set(dexOrderOf(db).flatMap((k) => species[k]?.evolutions || []).flatMap((e) => [e.item, e.heldItem]));
    for (const champion of [false, true]) {
      const rs = { championCleared: champion, bag: {} };
      const seen = new Set();
      const good = /^(5×3|8×2|10×1|10×2|3×3)$/;
      const terms = [good, good, /^8×1$/, /^20×1$/, /^20×1$/, champion ? /^(25|40|50)×1$/ : /^25×1$/];
      for (let d = 0; d < 365; d += 1) {
        const now = new Date(2026, 0, 5 + d, 12).getTime(); // noon by the clock, also where summer time moves it
        const rows = goodsToday(db, rs, now);
        const sure = (ok, what) => { if (!ok) bad.push(`${db.region.id} ${champion} ${d}: ${what} ${JSON.stringify(rows)}`); };
        sure(rows.map((r) => r.groupKo).join() === '키우기,키우기,진화 도구,지닌 도구,지닌 도구,귀한 것', '묶음');
        sure(new Set(rows.map((r) => r.slug)).size === 6, '여섯 개');
        sure(rows.every((r) => db.items[r.slug]?.icon), '그림');
        sure(isDeepStrictEqual(goodsToday(db, rs, now + 11 * 3600000), rows), '자정까지 같음');
        sure(useful.has(rows[2].slug), '쓰이는 진화 도구');
        sure(rows.every((r, i) => terms[i].test(`${r.cost}×${r.max}`)), '값과 개수');
        rows.forEach((r) => seen.add(r.slug));
      }
      const rare = ['ability-capsule', 'gold-bottle-cap', 'ability-patch', 'bottle-cap'].filter((s) => seen.has(s));
      expect(rare).toEqual(champion ? ['ability-capsule', 'gold-bottle-cap', 'ability-patch', 'bottle-cap'] : ['ability-capsule']);
      expect(seen.size).toBeGreaterThan(champion ? 40 : 37);
    }
  }
  expect(bad).toEqual([]);
  // Two regions, two shelves.
  const week = (db) => Array.from({ length: 7 }, (_, d) => goodsToday(db, {}, NOON + d * DAY).map((r) => r.slug).join()).join('|');
  expect(new Set(REGIONS.map(week)).size).toBe(REGIONS.length);
});

test('오늘의 도구: 하루 개수와 가방 999개를 지키고, 날이 바뀌면 새로, 시계를 돌려도 다시 살 수 없다', () => {
  const rs = { bag: {}, championCleared: true };
  const [first] = goodsToday(sinnoh, rs, NOON);
  expect(takeGoods(sinnoh, rs, first.slug, first.max + 1, NOON).ok).toBe(false);
  expect(takeGoods(sinnoh, rs, 'potion', 1, NOON)).toMatchObject({ ok: false, gone: true });
  expect(rs.pointShop).toBeUndefined();
  expect(takeGoods(sinnoh, rs, first.slug, first.max, NOON).ok).toBe(true);
  expect(rs.bag[first.slug]).toBe(first.max);
  expect(rs.pointShop).toEqual({ day: dayNumber(NOON), bought: { [first.slug]: first.max } });
  expect(takeGoods(sinnoh, rs, first.slug, 1, NOON).ok).toBe(false);
  // The clock set back: still the day of the last purchase.
  expect(goodsToday(sinnoh, rs, NOON - 3 * DAY)).toEqual(goodsToday(sinnoh, rs, NOON));
  expect(takeGoods(sinnoh, rs, first.slug, 1, NOON - 3 * DAY).ok).toBe(false);
  expect(goodsToday(sinnoh, rs, NOON + DAY).every((r) => r.left === r.max)).toBe(true);
  // A purchase made with a clock that ran months ahead does not close the shop until that day comes.
  const ahead = { championCleared: true, bag: {} };
  expect(takeGoods(sinnoh, ahead, goodsToday(sinnoh, ahead, NOON + 90 * DAY)[0].slug, 1, NOON + 90 * DAY).ok).toBe(true);
  expect(goodsToday(sinnoh, ahead, NOON)).toEqual(goodsToday(sinnoh, { championCleared: true }, NOON));
  expect(goodsToday(sinnoh, ahead, NOON + DAY)).toEqual(goodsToday(sinnoh, { championCleared: true }, NOON + DAY));
  const other = goodsToday(sinnoh, rs, NOON)[5];
  rs.bag[other.slug] = 999;
  expect(takeGoods(sinnoh, rs, other.slug, 1, NOON)).toMatchObject({ ok: false, msg: expect.stringContaining('가방') });
  expect(normalizeRegionState(JSON.parse(JSON.stringify({ ...createEmptyRegionState('sinnoh'), pointShop: rs.pointShop })), 'sinnoh').pointShop).toEqual(rs.pointShop);
});

test('도구 도감: 나오는 도구마다 포인트 상점이 구하는 곳의 마지막 줄에 있다', () => {
  for (const db of REGIONS) {
    expect(db.rules.pointCosts).toMatchObject({ lure: 30, shinyBoost: 100, refresh: 10 });
    const ever = goodsEver(db);
    expect(new Set(ever.map(([s]) => s)).size).toBe(ever.length);
    for (const [slug, cost, champion] of ever) expect(itemSources(db, slug).at(-1), slug).toBe(`포인트 상점에 가끔 나와요 · ${champion ? '챔피언이 된 뒤부터 · ' : ''}${cost} P`);
  }
});

test('포인트: 모자라면 그대로이고, 있으면 값만큼 한 번만 낸다', async () => {
  const purse = (left) => ({ paid: [], get points() { return { spend: async (n, why) => { if (left < n) return false; left -= n; this.paid.push([n, why]); return true; } }; } });
  const rs = stand(sinnoh, 'ch01_route_202');
  const deed = { cost: 100, reasonKo: '포켓몬 이로치 부스트', whatKo: '이로치 부스트를 켜려면', run: (r) => startBoost(sinnoh, r) };
  const poor = purse(99);
  expect(await payThenDo(rs, poor, deed)).toMatchObject({ ok: false, unpaid: true, msg: '이로치 부스트를 켜려면 학습 포인트 100 P가 있어야 해요.' });
  expect([rs.shinyBoost, poor.paid]).toEqual([undefined, []]);
  const rich = purse(250);
  expect((await payThenDo(rs, rich, deed)).ok).toBe(true);
  expect(rs.shinyBoost).toEqual({ left: 5 });
  expect((await payThenDo(rs, rich, deed)).ok).toBe(false); // already on: free
  expect(rich.paid).toEqual([[100, '포켓몬 이로치 부스트']]);
});

/* ------------------------------------------------------------------ 화면 */

const player = { playerName: '빛나', playerGender: 'female', starterKey: '387', starterSlug: 'turtwig', money: 3000 };
const ROAD = 'ch01_route_202';

/** The game in Sinnoh with `left` points; the site answers a moment later, so a second tap can come in between. */
async function open(page, state, left, admin = false) {
  await openGame(page, { isAdmin: admin, key: 'dc-game:pokemon:exchange' });
  await page.evaluate(async ([n, isAdmin]) => {
    window.__left = n;
    window.__paid = [];
    window.__heard = [];
    document.querySelector('.game-host').replaceWith(Object.assign(document.createElement('div'), { className: 'game-host' }));
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), { user: { isAdmin }, toast() {}, store: { key: 'dc-game:pokemon:exchange', set() {} }, points: {
      balance: () => window.__left,
      spend: async (cost, why) => {
        await new Promise((done) => { setTimeout(done, 60); });
        if (window.__left < cost) return false;
        window.__left -= cost;
        window.__paid.push([cost, why]);
        return true;
      },
      onChange: (cb) => { window.__heard.push(cb); return () => {}; },
    } });
  }, [left, admin]);
  await patchState(page, (save, [rs, dev]) => {
    save.currentRegion = 'sinnoh';
    if (dev) save.devMode = true;
    save.regions.sinnoh = rs;
  }, [state, admin]);
}
const region = (page) => page.evaluate(() => { const s = window.__pkDebug.getState(); return s.regions[s.currentRegion]; });
const paid = (page) => page.evaluate(() => window.__paid);
const tapTwice = (locator) => locator.evaluate((n) => { n.click(); n.click(); });
const pill = (page) => page.locator('.pk-points-pill');
const openShop = (page) => openFromMenu(page, 'points');
const win = (page) => page.locator('[data-pk-modal="exchange"]');
const asked = (page) => page.locator('[data-pk-modal="exchange-ask"]');
const tab = (page, id) => win(page).locator(`[data-pk-exchange-tab="${id}"]`);
const say = (page) => win(page).locator('.pk-notice');

test('화면: 메뉴의 포인트 상점을 누르면 세 탭이 열리고, 본 탭을 기억하며, 카드 학습은 창 안의 단추로 간다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, stand(sinnoh, ROAD, { ...player, pokedexSeen: [] }), 1234);
  await page.evaluate(() => {
    const home = Object.assign(document.createElement('button'), { onclick: () => { window.__home = true; } });
    home.dataset.nav = 'home';
    document.body.append(home);
  });
  await openShop(page);
  await expect(win(page).locator('.pk-modal-title')).toHaveText('포인트 상점');
  // The number in the header is only a number.
  expect(await pill(page).evaluate((n) => [n.tagName, getComputedStyle(n).cursor])).toEqual(['SPAN', 'auto']);
  await expect(win(page).locator('[role="tab"]')).toHaveText(['오늘의 도구', '오늘의 포켓몬', '이로치 부스트']);
  await expect(win(page).locator('[data-pk-goods]')).toHaveCount(6);
  await expect(win(page).locator('[data-pk-exchange="points"]')).toHaveText('1,234 P');
  await tab(page, 'mons').click();
  await expect(win(page).locator('[data-pk-call]')).toHaveCount(6);
  await expect(win(page).locator('.pk-ptp-say')).toContainText('랜덤으로 3개는 개체값(타고난 능력치)이 최대치예요');
  // Each card says what is special about that one.
  for (const card of await win(page).locator('[data-pk-call]').all()) {
    const { hiddenAbility, abilities } = species[await card.getAttribute('data-pk-call')];
    await expect(card.locator('.pk-fx-mon-gifts > span')).toHaveText([hiddenAbility ? `숨겨진 특성 ${shared.abilities[hiddenAbility].nameKo}` : `특성 ${abilities.map((a) => shared.abilities[a].nameKo).join(' 또는 ')}`, '개체값 3개 최대']);
  }
  await win(page).locator('[data-pk-close]').click();
  await expect(win(page)).toHaveCount(0);
  await openShop(page);
  await expect(tab(page, 'mons')).toHaveAttribute('aria-selected', 'true');
  // A card learned beside the game shows at once.
  await page.evaluate(() => { window.__left += 2; for (const cb of window.__heard) cb(window.__left); });
  await expect(win(page).locator('[data-pk-exchange="points"]')).toHaveText('1,236 P');
  await win(page).getByRole('button', { name: '카드 학습하러 가기' }).click();
  await expect(win(page)).toHaveCount(0);
  expect(await page.evaluate(() => window.__home)).toBe(true);
});

test('화면: 오늘의 도구를 바꾸면 포인트·가방·머리줄이 바뀌고, 30 P부터는 한 번 더 묻는다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, stand(sinnoh, ROAD, player), 1000);
  await openShop(page);
  await tab(page, 'goods').click();
  // The clock of the page decides what is on the shelf.
  const rows = await page.evaluate(async () => (await import('/v2/games/pokemon/engine/exchange.mjs')).goodsToday(window.__pkDebug.getDb(), { championCleared: true }));
  let left = 1000;
  for (const { slug, cost } of rows) {
    await win(page).locator(`[data-pk-goods="${slug}"]`).click();
    await tapTwice(win(page).locator(`[data-pk-goods-buy="${slug}"]`));
    if (cost >= 30) {
      await expect(asked(page)).toContainText('바꿀까요?');
      expect((await region(page)).bag[slug] || 0).toBe(0);
      await page.waitForTimeout(450); // both taps of `tapTwice` are at the same place: later than a double tap
      await tapTwice(asked(page).locator('[data-pk-exchange-ask="yes"]'));
    }
    left -= cost;
    await expect(say(page)).toContainText('받았어요');
    await expect(win(page).locator('[data-pk-exchange="points"]')).toHaveText(`${left} P`);
    await expect(pill(page)).toHaveText(`${left} P`);
    expect((await region(page)).bag[slug]).toBe(1);
  }
  const reasons = await paid(page);
  expect(reasons.map(([n]) => n)).toEqual(rows.map((r) => r.cost));
  for (const [, why] of reasons) expect(why).toMatch(/^포켓몬 교환 /);
  // The rare one is one a day.
  await win(page).locator(`[data-pk-goods="${rows[5].slug}"]`).click();
  await expect(win(page).locator('.pk-shopx-sum')).toHaveText('오늘은 다 바꿨어요');
  await expect(win(page).locator(`[data-pk-goods-buy="${rows[5].slug}"]`)).toBeDisabled();
});

test('화면: 이로치 부스트를 켜면 머리줄에 남은 만남이 보이고, 켜진 동안 또 살 수 없다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, stand(sinnoh, ROAD, player), 120);
  await expect(page.locator('.pk-boost-pill')).toBeHidden();
  await openShop(page);
  await tab(page, 'boost').click();
  await win(page).locator('[data-pk-exchange="boost"]').click();
  await asked(page).locator('[data-pk-exchange-ask="no"]').click();
  expect(await paid(page)).toEqual([]);
  await win(page).locator('[data-pk-exchange="boost"]').click();
  await tapTwice(asked(page).locator('[data-pk-exchange-ask="yes"]'));
  await expect(say(page)).toContainText('이로치 부스트를 켰어요');
  await expect(win(page).locator('[data-pk-exchange="boost"]')).toBeDisabled();
  await expect(win(page).locator('[data-pk-exchange="boost"]')).toContainText('5번');
  await expect(page.locator('.pk-boost-pill')).toHaveText('이로치 5');
  expect(await paid(page)).toEqual([[100, '포켓몬 이로치 부스트']]);
  expect((await region(page)).shinyBoost).toEqual({ left: 5 });
});

test('화면: 오늘의 포켓몬은 30 P로 바로 배틀이 되고, 다시 열어도 그 포켓몬이 서 있다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, stand(sinnoh, ROAD, { ...player, pokedexSeen: [], repelRemaining: 3, repelActiveType: 'max-repel', shinyBoost: { left: 1 } }), 40);
  await openShop(page);
  await tab(page, 'mons').click();
  const card = win(page).locator('[data-pk-call]').first();
  const key = await card.getAttribute('data-pk-call');
  await card.click();
  const perks = asked(page).locator('[data-pk-call-perks]');
  await expect(perks).toContainText('랜덤으로 3개는 개체값');
  const hidden = shared.abilities[species[key].hiddenAbility];
  if (hidden) await expect(perks).toContainText(`숨겨진 특성 ${hidden.nameKo}: ${hidden.descKo}`);
  await tapTwice(asked(page).locator('[data-pk-exchange-ask="yes"]'));
  await expect(page.locator('.pk-cmd-fight')).toBeEnabled({ timeout: 20000 });
  await expect(page.locator('.pk-modal')).toHaveCount(0);
  await expect(pill(page)).toHaveText('10 P');
  expect(await paid(page)).toEqual([[30, '포켓몬 오늘의 만남']]);
  const { activeBattle, pointShop } = await region(page);
  const [mon] = activeBattle.enemySide.team;
  expect([mon.key, mon.shiny, activeBattle.lure, activeBattle.special.kind, pointShop.bought]).toEqual([key, true, true, 'wild', { [`mon:${key}`]: 1 }]);
  expect(Object.values(mon.ivs).filter((v) => v === 31).length).toBeGreaterThanOrEqual(3);
  // In a battle nobody can be called, but everybody is still to be seen.
  await openShop(page);
  await expect(win(page).locator('[data-pk-exchange-why]')).toContainText('배틀이 끝난 뒤');
  await expect(win(page).locator('[data-pk-call]:disabled')).toHaveCount(6);
  await expect(win(page).locator(`[data-pk-call="${key}"] [data-pk-call-left]`)).toHaveText('남은 수 2');
  await tab(page, 'goods').click();
  await expect(win(page).locator('[data-pk-goods]')).toHaveCount(6);
});

test('화면: 새로고침은 10 P로 그 자리에서 새로 진열하고, 두 번 눌러도 한 번만 낸다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, stand(sinnoh, ROAD, { ...player, pokedexSeen: [] }), 25);
  await openShop(page);
  const keys = (attr) => win(page).locator(`[${attr}]`).evaluateAll((all, a) => all.map((n) => n.getAttribute(a)), attr);
  const again = (id) => win(page).locator(`[data-pk-refresh="${id}"]`);
  const goods = await keys('data-pk-goods');
  await expect(again('goods')).toHaveText('새로고침 · 10 P');
  await again('goods').dblclick();
  await expect(say(page)).toContainText('새 도구들이 들어왔어요');
  await expect(pill(page)).toHaveText('15 P');
  expect(await keys('data-pk-goods')).not.toEqual(goods);
  await tab(page, 'mons').click();
  const mons = await keys('data-pk-call');
  await page.waitForTimeout(450);
  await again('mons').click();
  await expect(say(page)).toContainText('새 포켓몬들이 왔어요');
  expect((await keys('data-pk-call')).filter((k) => mons.includes(k))).toEqual([]);
  expect(await paid(page)).toEqual([[10, '포켓몬 상점 새로고침'], [10, '포켓몬 상점 새로고침']]);
  // Too few points: nothing changes.
  const now = await keys('data-pk-call');
  await page.waitForTimeout(450);
  await again('mons').click();
  await expect(say(page)).toContainText('새로고침하려면 학습 포인트 10 P가 있어야 해요');
  expect(await keys('data-pk-call')).toEqual(now);
  expect((await region(page)).pointShop).toMatchObject({ bought: {}, turns: { goods: 1, mons: 1 } });
});

test('화면: 포인트가 모자라면 까닭을 말하고 아무것도 바뀌지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, stand(sinnoh, ROAD, { ...player, pokedexSeen: [] }), 2);
  await openShop(page);
  await tab(page, 'mons').click();
  await win(page).locator('[data-pk-call]').first().click();
  await asked(page).locator('[data-pk-exchange-ask="yes"]').click();
  await expect(say(page)).toContainText('오늘의 포켓몬을 만나려면 학습 포인트 30 P가 있어야 해요');
  await tab(page, 'boost').click();
  await win(page).locator('[data-pk-exchange="boost"]').click();
  await asked(page).locator('[data-pk-exchange-ask="yes"]').click();
  await expect(say(page)).toContainText('100 P가 있어야 해요');
  await tab(page, 'goods').click();
  await expect(win(page).locator('.pk-shopx-sum')).toHaveText('포인트가 모자라요');
  await expect(win(page).locator('[data-pk-goods-buy]')).toBeDisabled();
  const rs = await region(page);
  expect([rs.activeBattle, rs.shinyBoost, rs.pointShop, await paid(page)]).toEqual([null, undefined, undefined, []]);
});

test('화면: 개발자 모드에서는 한 점도 나가지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, stand(sinnoh, ROAD, { ...player, pokedexSeen: [] }), 3, true);
  await openShop(page);
  await tab(page, 'boost').click();
  await expect(win(page).locator('[data-pk-exchange="boost"]')).toHaveText('부스트를 켠다');
  await win(page).locator('[data-pk-exchange="boost"]').click();
  await asked(page).locator('[data-pk-exchange-ask="yes"]').click();
  await expect(say(page)).toContainText('켰어요');
  expect(await paid(page)).toEqual([]);
});

test('화면: 성도에서도 같은 창으로 부르고 바꾼다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const g = await openJohto(page, { key: 'dc-game:pokemon:exchange-johto' });
  await g.at('jh01_route_29', { pokedexSeen: EVERYBODY });
  await openShop(page);
  await tab(page, 'mons').click();
  await expect(win(page).locator('[data-pk-call]').first()).toBeVisible();
  await tab(page, 'goods').click();
  await expect(win(page).locator('[data-pk-goods]')).toHaveCount(6);
  await tab(page, 'mons').click();
  await win(page).locator('[data-pk-call]').first().click();
  await asked(page).locator('[data-pk-exchange-ask="yes"]').click();
  await expect(page.locator('.pk-cmd-fight')).toBeEnabled({ timeout: 20000 });
  expect((await g.region()).activeBattle.lure).toBe(true);
  expect(g.errors).toEqual([]);
});

for (const [width, height] of [[320, 640], [375, 812], [1280, 800]]) {
  test(`화면: ${width}px에서 세 탭과 물음 창, 머리줄이 넘치거나 한 자씩 꺾이지 않는다`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page, stand(sinnoh, ROAD, { ...player, pokedexSeen: EVERYBODY, shinyBoost: { left: 5 } }), 12345);
    const shot = (name) => (process.env.PK_SHOTS_DIR ? page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/exchange-${width}-${name}.png` }) : null);
    /** Boxes wider than their room, and words broken in the middle (a text of one word on two lines). */
    const faults = (root) => root.evaluate((n) => [...n.querySelectorAll('*')].flatMap((e) => {
      const out = [];
      if (e.clientWidth && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'visible' && !e.matches('input')) out.push(`넘침 ${e.className}`);
      const text = e.childElementCount ? '' : e.textContent.trim();
      if (text && !/\s/.test(text) && e.clientHeight && getComputedStyle(e).display !== 'none') {
        const range = document.createRange();
        range.selectNodeContents(e);
        if (new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1) out.push(`꺾임 ${text}`);
      }
      return out;
    }));
    await expect(page.locator('.pk-boost-pill')).toHaveText('이로치 5');
    expect(await page.locator('.pk-header').evaluate((n) => n.scrollWidth - n.clientWidth)).toBeLessThanOrEqual(0);
    await shot('head');
    await openShop(page);
    for (const id of ['mons', 'boost', 'goods']) {
      await tab(page, id).click();
      expect(await faults(win(page)), id).toEqual([]);
      await expectNoOverflow(page);
      await shot(id);
    }
    await tab(page, 'mons').click();
    await win(page).locator('[data-pk-call]').first().click();
    expect(await faults(asked(page))).toEqual([]);
    await shot('ask');
  });
}
