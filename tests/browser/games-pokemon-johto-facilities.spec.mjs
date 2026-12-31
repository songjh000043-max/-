/** Johto: shops and houses of the facilities file — department store, underground passage, prizes, the twelve houses — and the alarms of the hideout. */
import { test, expect } from '@playwright/test';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import {
  bargainBought, bargainPrice, buyBargain, cornerPrizes, cutHair, fillLine, floorStock, forgetBlock, forgetMove, friendLine, gateOpen, houseGift, houseLines, takePrize,
} from '../../public/v2/games/pokemon/engine/town_services.mjs';
import { withJosa } from '../../public/v2/games/pokemon/engine/josa.mjs';
import { itemSources } from '../../public/v2/games/pokemon/engine/item_sources.mjs';
import { machineCatalog } from '../../public/v2/games/pokemon/engine/machines.mjs';
import { FOSSIL_SPECIES } from '../../public/v2/games/pokemon/engine/story.mjs';
import { expectNoOverflow, gameData, openGame, patchState, readState } from './games-kit.mjs';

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

const GOLDENROD = 'jh04_goldenrod_city';
const TUNNEL = 'jrt_goldenrod_tunnel';
const under = data.undergroundPath;
const house = (id) => data.houses.find((h) => h.id === id);
const LEAGUE = { until: 'jh12_champion_lance' };

/* ------------------------------------------------------------------ data */

test('조건 열쇠와 장소는 실제 스테이지·마을이고, 도구와 기술머신은 모두 있다', () => {
  const ids = new Set(db.story.stages.map((s) => s.id));
  expect(Object.values(data.gates).filter((id) => !ids.has(id))).toEqual([]);
  const keys = [];
  const walk = (o) => {
    if (!o || typeof o !== 'object') return;
    if (typeof o.gate === 'string') keys.push(o.gate);
    Object.values(o).forEach(walk);
  };
  walk({ ...data, gates: null });
  expect(keys.filter((k) => !data.gates[k])).toEqual([]);
  const towns = new Set(db.world.towns.map((t) => t.id));
  for (const h of data.houses) expect(towns.has(h.town), h.id).toBe(true);
  expect(data.apricorn.trees).toEqual(db.world.apricornTrees);
  expect(Object.values(data.apricorn.trees).flat().length).toBe(24);
  // Sinnoh reads none of this: a region without the file has no gate open.
  expect(gateOpen(data, saveAt(GOLDENROD), 'league')).toBe(false);
  expect([gateOpen(data, saveAt(GOLDENROD, LEAGUE), 'league'), gateOpen(data, saveAt(GOLDENROD), null)]).toEqual([true, true]);
});

test('버튼 없던 시설 열두 곳: 아홉 곳은 여기, 세 곳은 맡은 기능이 있고 겹치지 않는다', () => {
  const twelve = ['kurt', 'charcoal', 'radio_tower', 'bike', 'dojo', 'dance', 'dowsing', 'fishing_guru', 'pharmacy', 'souvenir', 'move_tutor', 'bp_exchange'];
  const mine = data.houses.map((h) => h.id).filter((id) => twelve.includes(id));
  // The Day Care is none of the twelve: the game's own window, whose door is on Route 34 (`at`).
  const [others, roads] = [data.elsewhere.filter((e) => !e.at), data.elsewhere.filter((e) => e.at)];
  expect(roads).toEqual([{ id: 'daycare', ownedBy: 'daycare', at: 'jh04_route_34' }]);
  expect([...mine, ...others.map((e) => e.id)].sort()).toEqual([...twelve].sort());
  expect(Object.fromEntries(others.map((e) => [e.id, e.ownedBy]))).toEqual({ kurt: 'apricorn', dojo: 'battleground', bp_exchange: 'frontier' });
  for (const id of mine) expect(db.world.towns.find((t) => t.id === house(id).town).facilities, id).toContain(id);
  for (const h of data.houses) {
    const early = houseLines(data, saveAt(GOLDENROD, { until: 'jh01_home_intro', completedStages: [] }), h);
    const late = houseLines(data, saveAt(GOLDENROD, LEAGUE), h);
    for (const t of [...early, ...late]) expect(t, h.id).toMatch(/[가-힣]/);
  }
});

test('백화점: 여덟 층, 5층은 처음 12종에 리그 뒤 관동 25종, 옥상은 리그 뒤', () => {
  const store = data.departmentStore;
  expect(store.floors.map((f) => f.id)).toEqual(['1F', '2F', '3F', '4F', '5F', '6F', '옥상', 'B1F']);
  const early = saveAt(GOLDENROD);
  const late = saveAt(GOLDENROD, LEAGUE);
  const at = (rs, id) => floorStock(data, rs, store.floors.find((f) => f.id === id));
  expect([at(early, '5F').tms.length, at(late, '5F').tms.length, new Set(at(late, '5F').tms).size]).toEqual([12, 37, 37]);
  expect([at(early, '옥상').items.length, at(late, '옥상').items.length > 40]).toEqual([0, true]);
  const catalog = machineCatalog(db);
  expect(at(late, '5F').tms.filter((t) => !catalog.has(t.slice(3)))).toEqual([]);
  for (const f of store.floors) for (const slug of at(late, f.id).items) expect(db.items[slug]?.buyPrice > 0, slug).toBe(true);
});

test('연결의끈: 금빛 백화점 4F에서 배지 조건 없이 8,000원, 통신 진화 넷의 길이 열린다', () => {
  const floor = data.departmentStore.floors.find((f) => f.id === '4F');
  expect(floor.labelKo).toBe('영양제 · 진화 도구');
  // Sold as soon as the town is reached, as on the 4F of the first region: nothing to wait for.
  expect(floorStock(data, saveAt(GOLDENROD, { badges: [] }), floor).items).toContain('linking-cord');
  expect(db.items['linking-cord'].buyPrice).toBe(8000);
  expect(itemSources(db, 'linking-cord')[0]).toBe('금빛 백화점 4F · 8,000원');
  for (const key of ['64', '67', '75', '93']) expect(pokedex.species[key].evolutions.some((e) => e.item === 'linking-cord'), key).toBe(true);
});

test('미용실: 형 10·30·60%, 동생 60·30·10%, 둘이 하루 한 번을 나눠 쓴다', () => {
  const [elder, younger] = under.barbers;
  expect([elder.price, elder.odds, younger.price, younger.odds]).toEqual([500, [[1, 10], [5, 30], [10, 60]], 300, [[1, 60], [5, 30], [10, 10]]]);
  const now = Date.parse('2026-12-26T12:00:00');
  const cut = (id, roll, more = {}) => {
    const rs = saveAt(TUNNEL);
    Object.assign(rs.party[0], { happiness: 100, ...more });
    return cutHair(under, rs, id, 0, { now, rng: () => roll }).gained;
  };
  expect([0.09, 0.1, 0.39, 0.4].map((r) => cut('elder', r))).toEqual([1, 5, 5, 10]);
  expect([0.59, 0.6, 0.89, 0.9].map((r) => cut('younger', r))).toEqual([1, 5, 5, 10]);
  expect([cut('elder', 0.9, { heldItem: 'soothe-bell' }), cut('elder', 0.9, { happiness: 250 })]).toEqual([15, 5]);
  const rs = saveAt(TUNNEL);
  expect(cutHair(under, rs, 'elder', 0, { now }).ok).toBe(true);
  expect([cutHair(under, rs, 'younger', 0, { now }).reason, rs.money]).toEqual([younger.lines.closed, 49500]);
  expect(cutHair(under, normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'johto'), 'elder', 0, { now }).ok).toBe(false);
  for (let day = 1; day <= 7; day += 1) expect(cutHair(under, rs, 'elder', 0, { now: now + day * 864e5 }).ok, `${day}일 뒤`).toBe(true);
  expect(cutHair(under, saveAt(TUNNEL, { money: 299 }), 'younger', 0, { now })).toMatchObject({ ok: false, reason: younger.lines.poor });
});

test('할인도구점: 정가의 90%로 품목마다 하루 하나, 되팔아도 남지 않는다', () => {
  const rs = saveAt(TUNNEL, { money: 100000 });
  const now = Date.parse('2026-12-26T12:00:00');
  for (const slug of under.bargain.items) expect(bargainPrice(db, under, slug) > (db.items[slug].sellPrice ?? 0), slug).toBe(true);
  expect(buyBargain(db, under, rs, 'nugget', { now }).ok).toBe(true);
  expect([rs.money, rs.bag.nugget, bargainBought(rs, now)]).toEqual([91000, 1, ['nugget']]);
  expect([buyBargain(db, under, rs, 'nugget', { now }).ok, buyBargain(db, under, rs, 'pearl', { now }).ok, buyBargain(db, under, rs, 'potion', { now }).ok]).toEqual([false, true, false]);
  const back = normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'johto');
  expect([buyBargain(db, under, back, 'nugget', { now }).ok, buyBargain(db, under, back, 'nugget', { now: now + 864e5 }).ok]).toEqual([false, true]);
});

test('게임코너 경품: 여섯 포켓몬은 Lv.15, 폴리곤 9,999코인, 업그레이드는 리그 뒤', () => {
  const rs = saveAt(GOLDENROD, { bag: { 'coin-case': 1 }, gameCorner: { coins: 10000 } });
  expect(cornerPrizes(data, rs).filter((p) => p.key).map((p) => [p.key, p.level, p.coins])).toEqual([['63', 15, 200], ['23', 15, 700], ['27', 15, 700], ['147', 15, 2100], ['133', 15, 6666], ['137', 15, 9999]]);
  expect(takePrize(db, data, rs, 'up-grade').ok).toBe(false);
  expect(takePrize(db, data, rs, '137')).toMatchObject({ ok: true, storedIn: 'party', mon: { key: '137', level: 15, metLocation: '금빛시티 게임코너' } });
  expect([rs.gameCorner.coins, rs.pokedexCaught.includes('137'), takePrize(db, data, rs, '63').ok]).toEqual([1, true, false]);
  Object.assign(rs, { gameCorner: { coins: 10000 }, completedStages: done('jh12_champion_lance') });
  expect([takePrize(db, data, rs, 'up-grade').ok, rs.bag['up-grade']]).toEqual([true, 1]);
  Object.assign(rs, { gameCorner: { coins: 500 }, party: Array.from({ length: 6 }, () => createMon(db, '10', 5)), boxes: Array.from({ length: 18 }, () => Array(30).fill({ key: '10' })) });
  expect([takePrize(db, data, rs, '63').ok, rs.gameCorner.coins]).toEqual([false, 500]);
});

test('미획득 종: 대회·경품·화석과 그 진화로 열 종이 채워진다', () => {
  const direct = new Set([
    ...Object.values(data.bugContest.tables).flat().map((r) => r.key), ...data.gameCorner.prizes.map((p) => p.key).filter(Boolean), ...data.alphRuins.fossils.map((f) => FOSSIL_SPECIES[f.item]),
  ]);
  const reach = new Set(direct);
  for (const key of reach) for (const [, to] of JSON.stringify(pokedex.species[key].evolutions || pokedex.species[key].evolvesTo || []).matchAll(/"(\d+)"/g)) if (pokedex.species[to]) reach.add(to);
  expect(['123', '127', '212', '137', '233', '138', '139', '140', '141', '142'].filter((k) => !reach.has(k))).toEqual([]);
});

test('집: 친밀도 여섯 단계, 대단한낚싯대는 리그 뒤 한 번, 조사는 이름을 따른다', () => {
  const friend = house('friend_check');
  expect(friend.steps.map((s) => s.min)).toEqual([250, 200, 150, 100, 50, 0]);
  expect(new Set([255, 249, 199, 149, 99, 49].map((happiness) => friendLine(friend, { happiness }))).size).toBe(6);
  const guru = house('fishing_guru');
  expect(houseGift(data, saveAt(GOLDENROD), guru)).toBe(null);
  expect(houseGift(data, saveAt(GOLDENROD, LEAGUE), guru).slug).toBe('super-rod');
  expect(houseGift(data, saveAt(GOLDENROD, { ...LEAGUE, bag: { 'super-rod': 1 } }), guru)).toBe(null);
  expect(fillLine(under.moods[10], { mon: '이브이' }, withJosa)).toBe('이브이는 매우 기쁜 듯하다!');
  expect(fillLine(under.moods[1], { mon: '핫삼' }, withJosa)).toBe('핫삼은 조금 기쁜 듯하다');
});

/* ------------------------------------------------------------------ in the game */

const atTown = (id, more) => {
  const { stageIds } = db.world.towns.find((t) => t.id === id);
  return saveAt(stageIds.find((s) => db.story.stages.find((x) => x.id === s)?.type !== 'gym'), { ...LEAGUE, ...more });
};
/** Presses `다음` until the person is done. */
async function hearOut(page) {
  const next = page.locator('[data-pk-service="next"]');
  while (await next.count()) await next.click();
}

test('열두 시설 전수: 맡은 곳마다 버튼이 하나씩 있고 창이 열린다. 넘긴 세 곳에는 겹치는 버튼이 없다', async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 390, height: 844 });
  const own = ['charcoal', 'radio_tower', 'bike', 'name_rater', 'friend_check', 'dance', 'dowsing', 'fishing_guru', 'pharmacy', 'souvenir', 'move_tutor', 'move_deleter'];
  await openJohto(page, atTown('azalea'));
  for (const town of [...new Set(data.houses.map((h) => h.town)), 'blackthorn', 'frontier']) {
    await patchState(page, (save, rs) => { save.regions.johto = rs; }, atTown(town, { bag: { bicycle: 1, 'good-rod': 1 } }));
    for (const id of own.filter((x) => house(x).town === town)) {
      await expect(place(page, id), id).toHaveCount(1);
      await openPlace(page, id);
      await expect(page.locator(`[data-pk-house="${id}"]`)).toBeVisible();
      await hearOut(page);
      await expectNoOverflow(page);
      await page.locator('[data-pk-close]').click();
      await expect(page.locator('.pk-modal-backdrop')).toHaveCount(0);
    }
  }
});

test('34번도로 키우미집: 두 마리를 맡기고 알을 받는다. 다른 길에는 단추가 없다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openJohto(page, saveAt('jh04_route_34', { party: [['157', 40], ['25', 20, { gender: 'f' }], ['25', 20, { gender: 'm' }]] }));
  await openPlace(page, 'daycare');
  const house = page.locator('[data-pk-modal="daycare"]');
  await expect(house).toContainText('34번도로');
  await expect(house.locator('[data-pk-dc-slot]')).toHaveCount(2);
  for (let i = 0; i < 2; i += 1) {
    await house.locator('[data-pk-dc="deposit"]').first().click();
    await page.locator('[data-pk-fac-pick="1"]').click();
  }
  await expect.poll(async () => (await region(page)).daycare.slots.map((s) => s?.mon.key)).toEqual(['25', '25']);
  await expectNoOverflow(page);
  await page.locator('[data-pk-close]').click();
  await patchState(page, (save) => { const rs = save.regions.johto; rs.daycare.egg = { speciesKey: '172' }; });
  await openPlace(page, 'daycare');
  await page.locator('[data-pk-dc="egg-take"]').click();
  await expect.poll(async () => (await region(page)).party.map((m) => Boolean(m.isEgg))).toEqual([false, true]);
  await page.locator('[data-pk-close]').click();
  await patchState(page, (save, rs) => { save.regions.johto = rs; }, saveAt('jh05_route_35'));
  await expect(page.locator('[data-pk-gate]').first()).toBeVisible();
  await expect(place(page, 'daycare')).toHaveCount(0);
});

test('담청시티: 리그 뒤 대단한낚싯대를 받는다. 황토마을: 분노의호두과자 300원', async ({ page }) => {
  await openJohto(page, atTown('olivine', { bag: { 'good-rod': 1 } }));
  await openPlace(page, 'fishing_guru');
  await hearOut(page);
  await page.locator('[data-pk-service="gift"]').click();
  await hearOut(page);
  expect(await region(page)).toMatchObject({ pointsSpent: 1, bag: { 'super-rod': 1 } });
  await patchState(page, (save, rs) => { save.regions.johto = rs; }, atTown('mahogany'));
  await openPlace(page, 'souvenir');
  await page.locator('[data-pk-fac-buy="rage-candy-bar"]').click();
  expect(await region(page)).toMatchObject({ money: 49700, bag: { 'rage-candy-bar': 1 } });
});

test('검은먹시티 기술마니아: 하트비늘 한 장에 기술 하나, 네 개를 알면 잊을 기술을 고른다', async ({ page }) => {
  await openJohto(page, atTown('blackthorn', { party: [['157', 40], ['152', 30]] }));
  await openPlace(page, 'move_tutor');
  await expect(page.locator('[data-pk-house="move_tutor"]')).toContainText('무료봉사는 싫어');
  await page.locator('[data-pk-house="move_tutor"] .pk-fac-mon:enabled, [data-pk-house="move_tutor"] button:has(img):enabled').first().click();
  await expect(page.locator('[data-pk-remind-go]')).toBeDisabled();
  await patchState(page, (save) => { const rs = save.regions.johto; rs.bag = { 'heart-scale': 2 }; rs.party[1].moves = rs.party[1].moves.slice(0, 2); });
  const mon = async (i) => (await region(page)).party[i].moves.map((m) => m.slug);
  const go = async (i) => {
    await openPlace(page, 'move_tutor');
    await page.locator('[data-pk-house="move_tutor"] button:has(img)').nth(i).click();
    const slug = await page.locator('[data-pk-remind-move]').first().getAttribute('data-pk-remind-move');
    await page.locator('[data-pk-remind-go]').click();
    return slug;
  };
  const first = await go(1);
  await expect.poll(() => mon(1)).toContain(first);
  await expect(page.locator('[data-pk-scales]')).toHaveAttribute('data-pk-scales', '1');
  await page.locator('[data-pk-close]').click();
  const before = await mon(0);
  expect(before).toHaveLength(4);
  const second = await go(0);
  await page.locator('.pk-win-move.is-pick').nth(1).click();
  await expect.poll(() => mon(0)).toEqual([before[0], second, before[2], before[3]]);
  expect((await region(page)).bag['heart-scale']).toBeUndefined();
  await expect(page.locator('[data-pk-house="move_tutor"]')).toBeVisible();
});

test('깜빡아저씨: 비전기술도 잊고, 마지막 한 기술과 알은 건드리지 않는다', () => {
  const rs = saveAt('jh09_blackthorn_city', { party: [['157', 40], ['152', 5, { isEgg: true }]] });
  const [mon] = rs.party;
  mon.moves = ['cut', 'surf', 'tackle'].map((slug) => ({ slug, pp: 5, maxPp: 5 }));
  expect(forgetMove(rs, 0, 'ember')).toMatchObject({ ok: false });
  expect(forgetMove(Object.assign(rs, { activeBattle: { outcome: null } }), 0, 'cut').ok).toBe(false);
  rs.activeBattle = null;
  expect([forgetMove(rs, 0, 'cut').ok, forgetMove(rs, 0, 'surf').ok]).toEqual([true, true]);
  expect(mon.moves).toEqual([{ slug: 'tackle', pp: 5, maxPp: 5 }]);
  expect([forgetBlock(mon), forgetMove(rs, 0, 'tackle').ok, mon.moves.length]).toEqual(['기술이 하나뿐이에요', false, 1]);
  rs.party[1].isEgg = true;
  expect([forgetBlock(rs.party[1]), forgetMove(rs, 1, 'tackle').ok]).toEqual(['알이에요', false]);
});

test('검은먹시티 깜빡아저씨: 고르고 한 번 더 답해야 잊는다. 기술이 하나면 고를 수 없다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openJohto(page, atTown('blackthorn', { party: [['157', 40], ['152', 30]] }));
  await patchState(page, (save) => {
    const { party } = save.regions.johto;
    party[0].moves = ['surf', 'tackle'].map((slug) => ({ slug, pp: 5, maxPp: 5 }));
    party[1].moves = party[1].moves.slice(0, 1);
  });
  const known = async () => (await region(page)).party.map((m) => m.moves.map((x) => x.slug));
  const [, one] = await known();
  await openPlace(page, 'move_deleter');
  const win = page.locator('[data-pk-house="move_deleter"]');
  await hearOut(page);
  await expect(win.locator('[data-pk-fac-pick="1"]')).toBeDisabled();
  await expect(win).toContainText('기술이 하나뿐이에요');
  const ask = async () => {
    await win.locator('[data-pk-fac-pick="0"]').click();
    await win.locator('[data-pk-forget-move="surf"]').click();
    await expectNoOverflow(page);
    await win.locator('[data-pk-forget-go="surf"]').click();
    await expect(win).toContainText('파도타기를 잊어도 괜찮은 거지?');
    await expectNoOverflow(page);
  };
  await ask();
  await win.locator('[data-pk-forget="no"]').click();
  expect(await known()).toEqual([['surf', 'tackle'], one]);
  await ask();
  await win.locator('[data-pk-forget="yes"]').click();
  await expect(win).toContainText('파도타기를 잊어버렸네!');
  expect(await known()).toEqual([['tackle'], one]);
  await expect(win.locator('[data-pk-fac-pick="0"]')).toBeDisabled();
});

test('금빛시티: 백화점·지하통로·경품·퀴즈·이름 감정사', async ({ page }) => {
  test.setTimeout(120000);
  await openJohto(page, atTown('goldenrod', { party: [['157', 40], ['133', 5]], bag: { 'coin-case': 1 }, gameCorner: { coins: 9999 } }));
  await openPlace(page, 'dept_store');
  await page.locator('[data-pk-floor="5F"]').click();
  await expect(page.locator('[data-pk-tm]')).toHaveCount(37);
  await page.locator('[data-pk-tm="giga-drain"]').click();
  await page.locator('[data-pk-buy-tm="giga-drain"]').click();
  expect(await region(page)).toMatchObject({ money: 48000, bag: { 'tm-giga-drain': 1 } });
  await page.locator('[data-pk-close]').click();

  await openPlace(page, 'underground_path');
  await page.locator('[data-pk-fac-pick="1"]').click();
  await expect(page.locator('[data-pk-hair]')).toBeVisible();
  await page.locator('[data-pk-path-shop="younger"]').click();
  await expect(page.locator('[data-pk-fac-pick="1"]')).toBeDisabled();
  await page.locator('[data-pk-path-shop="bargain"]').click();
  await page.locator('[data-pk-fac-buy="nugget"]').click();
  await expect(page.locator('[data-pk-fac-buy="nugget"]')).toBeDisabled();
  await expect(page.locator('.pk-shopx-sum')).toHaveText('오늘은 이미 샀어요');
  expect(await region(page)).toMatchObject({ money: 48000 - 500 - 9000, bag: { nugget: 1 } });
  await page.locator('[data-pk-close]').click();

  await openPlace(page, 'corner_prizes');
  await page.locator('[data-pk-prize="137"]').click();
  await page.locator('[data-pk-prize-take="137"]').click();
  await expect(page.locator('[data-pk-corner-coins]')).toHaveText('0코인');
  expect((await region(page)).party.at(-1)).toMatchObject({ key: '137', level: 15 });
  await page.locator('[data-pk-close]').click();

  await openPlace(page, 'radio_tower');
  await page.locator('[data-pk-service="quiz"]').click();
  await hearOut(page);
  for (const yes of ['yes', 'yes', 'yes', 'yes', 'yes', 'no']) await page.locator(`[data-pk-quiz="${yes}"]`).click();
  await hearOut(page);
  expect((await region(page)).johto.gear.radio).toBe(true);
  await page.locator('[data-pk-close]').click();
  await openPlace(page, 'radio_tower');
  await expect(page.locator('[data-pk-service="quiz"]')).toHaveCount(0);
  await page.locator('[data-pk-service="lucky"]').click();
  await expect(page.locator('[data-pk-lucky]')).toHaveText(/^\d{5}$/);
  await page.locator('[data-pk-close]').click();

  await openPlace(page, 'name_rater');
  await page.locator('[data-pk-fac-pick="0"]').click();
  await page.locator('[data-pk-service-name]').fill('불꽃이');
  await page.locator('[data-pk-service="rename"]').click();
  await expect(page.locator('[data-pk-fac-say]')).toContainText('불꽃이');
  expect(await region(page)).toMatchObject({ pointsSpent: 3 });
  expect((await region(page)).party[0].nickname).toBe('불꽃이');
});

/* ------------------------------------------------------------------ hideout */

test('아지트: 함정을 해제하면 울리지 않고, 밟으면 배틀, 카메라는 다음 조무래기를 부른다', async ({ page }) => {
  test.setTimeout(90000);
  const HIDEOUT = 'jh07_rocket_hideout';
  const stage = db.story.stages.find((s) => s.id === HIDEOUT);
  const first = stage.trainers.findIndex((t) => t.camera);
  const rs = saveAt(HIDEOUT, { until: 'jh07_lake_of_rage' });
  rs.completedStages = rs.completedStages.filter((id) => id !== HIDEOUT);
  rs.stageProgress = { dialogueIdx: stage.dialogues.length, wildWins: 0, trainerIdx: first, bossDone: false };
  await openJohto(page, rs);
  // The button stands on the picture itself: another region takes it away, the way back brings it again.
  const go = (id) => page.evaluate(async (id) => {
    const save = window.__pkDebug.getState();
    save.currentRegion = id;
    await window.__pkDebug.setState(save);
  }, id);
  await expect(page.locator('.pk-trap-open')).toBeVisible();
  await go('sinnoh');
  await expect(page.locator('.pk-trap-open')).toHaveCount(0);
  await go('johto');
  await openPlace(page, 'rocket_trap');
  const win = page.locator('[data-pk-modal="rocket-trap"]');
  await expect(win.locator('[data-pk-trap]')).toHaveCount(6);
  await win.locator('[data-pk-trap-off="b2f_1"]').click();
  await expect(win.locator('[data-pk-trap="b2f_1"]')).toHaveAttribute('data-pk-trap-state', 'off');
  await win.locator('[data-pk-trap-step="b2f_2"]').click();
  await expect(page.locator('.pk-cmd-run:enabled')).toBeVisible({ timeout: 20000 });
  expect(await region(page)).toMatchObject({ activeBattle: { special: { kind: 'rocket_trap', trap: 'b2f_2' } }, stageProgress: { traps: ['b2f_1', 'b2f_2'], trainerIdx: first } });
  await page.locator('.pk-cmd-run').click();
  await expect(place(page, 'rocket_trap')).toBeVisible({ timeout: 20000 });
  await openPlace(page, 'rocket_trap');
  await expect(win.locator('[data-pk-trap="b2f_2"]')).toHaveAttribute('data-pk-trap-state', 'off');
  await win.locator('[data-pk-trap-step="camera"]').click();
  await expect.poll(async () => (await region(page)).activeBattle?.enemyTrainer?.id, { timeout: 20000 }).toBe(stage.trainers[first].id);
  expect((await region(page)).activeBattle.special).toBeUndefined();
});
