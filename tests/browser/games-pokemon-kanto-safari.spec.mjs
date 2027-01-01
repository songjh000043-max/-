/** Kanto, Wave 3-A: the Safari Zone of four fixed areas, both Day Cares, the department store and the exchange of the Game Corner. */
import { test, expect } from '@playwright/test';
import { existsSync } from 'node:fs';
import { setClockHour } from '../../public/v2/games/pokemon/engine/clock.mjs';
import { DAYCARES, depositToDaycare, getDaycareFee, getDaycareStatus, normalizeDaycareSolo, tickDaycareProgress, withdrawFromDaycare } from '../../public/v2/games/pokemon/engine/daycare.mjs';
import { buyPrize, cornerWords, monPrizesOf, PRIZES, prizesOf } from '../../public/v2/games/pokemon/engine/game_corner.mjs';
import { itemSources } from '../../public/v2/games/pokemon/engine/item_sources.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import * as safari from '../../public/v2/games/pokemon/engine/safari.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { floorStock, takePrize } from '../../public/v2/games/pokemon/engine/town_services.mjs';
import { expectNoOverflow, gameData, openGame, patchState, readState } from './games-kit.mjs';

const GATE = 'kt10_safari_zone';
const data = gameData('kanto_safari');
const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items', 'rules'].map((name) => [name, gameData(name)]));
const { species } = shared.pokedex;

/** What the integration adds to the shared files, added here where it is still missing. */
const withSafari = (r) => (r.id === 'kanto' ? { ...r, playable: true, features: [...new Set([...r.features, 'safari'])] } : r);
const regions = gameData('regions').map(withSafari);
function kantoWorld() {
  const world = gameData('kanto_world');
  world.config.safari = { placeKo: '사파리존', gateStageId: GATE, homeStageId: 'kt10_fuchsia_city', ...world.config.safari };
  const add = (id, ...facilities) => { const t = world.towns.find((x) => x.id === id); t.facilities = [...new Set([...t.facilities, ...facilities])]; };
  add('celadon', 'dept_store', 'game_corner');
  add('fuchsia', 'safari');
  add('four', 'daycare');
  return world;
}
const dbOf = (id) => ({
  ...shared, region: regions.find((r) => r.id === id), rules: { ...shared.rules, ...gameData(`${id}_rules`) }, story: gameData(`${id}_story`), world: id === 'kanto' ? kantoWorld() : gameData(`${id}_world`),
  ...(id !== 'sinnoh' && { facilities: gameData(`${id}_facilities`), safariAreas: gameData(`${id}_safari`) }),
});
const db = dbOf('kanto');
const { facilities } = db;
const mon = (key, level = 30, more = {}) => createMon(db, key, level, more);
const start = (more = {}) => Object.assign(createEmptyRegionState('kanto'), { started: true, stageId: GATE, money: 5000, party: [mon('1', 40), mon('16', 20)], ...more });
const inside = (more = {}) => {
  const rs = start(more);
  expect(safari.enterSafariAreas(db, rs).ok).toBe(true);
  return rs;
};
const place = (id) => data.areas.findIndex((a) => a.id === id) + 1;
const METHODS = ['land', 'surf', 'old', 'good', 'super'];
/** `rng` that gives these numbers, then the last one for good. */
const seq = (...list) => () => (list.length > 1 ? list.shift() : list[0]);
const reload = (rs) => normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'kanto');

/* ------------------------------------------------------------------ Safari Zone: data */

test('사파리 자료: 네 에리어의 자리마다 몫이 100이고, 종·레벨·발판이 실제로 있다', () => {
  expect(data.rules).toMatchObject({ fixed: true, fee: 500, balls: 30, steps: 30, startCell: 0, stoneKo: '돌' });
  expect(data.areas.map((a) => [a.id, a.longKo])).toEqual([['center', '중앙에리어'], ['east', '에리어1'], ['north', '에리어2'], ['west', '에리어3']]);
  const bad = [];
  for (const a of data.areas) {
    expect(Object.keys(a.ways)).toEqual(METHODS);
    for (const m of METHODS) {
      const { rates } = a.ways[m];
      if (Math.abs(rates.reduce((n, r) => n + r.rate, 0) - 100) > 1e-9) bad.push(`${a.id} ${m}: 합`);
      if (new Set(rates.map((r) => r.key)).size !== rates.length) bad.push(`${a.id} ${m}: 두 번`);
      for (const r of rates) if (!species[r.key] || !(r.rate > 0) || !(r.minLv >= 5 && r.maxLv >= r.minLv && r.maxLv <= 40)) bad.push(`${a.id} ${m} ${r.key}`);
    }
    for (const side of ['enemy', 'player']) if (!existsSync(new URL(`../../public/v2/games/pokemon/assets/grounds/${a.ground}_${side}_day.png`, import.meta.url))) bad.push(`${a.id}: 발판`);
    // Ways go both ways, and every tile has a place of its own.
    for (const to of a.exits) if (!data.areas.find((b) => b.id === to)?.exits.includes(a.id)) bad.push(`${a.id} → ${to}`);
  }
  expect(bad).toEqual([]);
  expect(new Set(data.areas.map((a) => String(a.at))).size).toBe(4);
  const share = (id, key) => data.areas.find((a) => a.id === id).ways.land.rates.find((r) => r.key === key)?.rate;
  expect([share('center', '113'), share('north', '113'), share('west', '128'), share('north', '128'), share('east', '115'), share('west', '115'), share('center', '123'), share('east', '127')]).toEqual([1, 4, 4, 1, 4, 1, 2, 0.5]);
});

test('사파리와 경품이 남은 11종을 모두 채우고, 관동도감 밖의 종은 없다', () => {
  const here = new Set(data.areas.flatMap((a) => METHODS.flatMap((m) => a.ways[m].rates.map((r) => r.key))));
  const got = new Set([...here, ...monPrizesOf(db).map((p) => p.key)]);
  for (let n = -1; n !== got.size;) {
    n = got.size;
    for (const key of [...got]) for (const { toKey } of species[key].evolutions || []) got.add(toKey);
  }
  expect(['111', '112', '113', '115', '123', '127', '128', '137', '147', '148', '149'].filter((key) => !got.has(key))).toEqual([]);
  expect([...here].filter((key) => !(Number(key) >= 10 && Number(key) <= 151))).toEqual([]);
  const rows = safari.safariHabitats(db);
  expect(rows.find((r) => r.key === '128')).toMatchObject({ spot: '', zones: ['에리어2·에리어3 '], minLv: 25, maxLv: 28, lure: false });
  expect(rows.find((r) => r.key === '147')).toMatchObject({ spot: 'super', zones: ['모든 '], minLv: 15, maxLv: 25 });
  expect(rows.every((r) => !r.when)).toBe(true);
});

/* ------------------------------------------------------------------ Safari Zone: rules */

test('입장: 500원·볼 30개·조사 30번, 네 에리어는 늘 같은 자리이고 이어진 곳으로만 간다', () => {
  expect(safari.enterSafariAreas(db, start({ money: 499 })).ok).toBe(false);
  const rs = inside();
  expect(rs.money).toBe(4500);
  expect(rs.safari).toMatchObject({ active: true, fixed: true, zone: 1, balls: 30, steps: 30, layout: ['center', 'east', 'north', 'west'], quest: 0, blocks: {} });
  expect(safari.prepareSafariAreas(db, rs)).toBe(false);
  const go = (id) => safari.moveSafariZone(rs, place(id), db).ok;
  expect([go('east'), go('west'), go('north'), go('west'), go('east'), go('center')]).toEqual([true, false, true, true, false, true]);
  expect([safari.moveSafariZone(rs, 5, db).ok, safari.moveSafariZone(rs, 0, db).ok]).toEqual([false, false]);
  expect(rs.safari.steps).toBe(30); // walking on costs nothing
  // Nothing of the other kind of zone: no tasks, no layout, no blocks, no calls.
  expect([safari.safariTask(rs), safari.canLayOut(rs), safari.canPlaceBlocks(rs), safari.lured(db, rs, 'center'), safari.refreshSafariQuest(rs), safari.tickSafariQuest(rs, 50)])
    .toEqual([null, false, false, [], false, { changed: false, called: false }]);
  expect(safari.setSafariArea(db, rs, 0, 'west').ok).toBe(false);
});

test('조사 30번이면 끝나고, 나가면 볼을 반납한다. 새로고침해도 그 자리다', () => {
  let rs = inside();
  for (let i = 0; i < 12; i += 1) expect(safari.searchSafari(db, rs).ok).toBe(true);
  safari.moveSafariZone(rs, place('north'), db);
  rs = reload(rs);
  expect(rs.safari).toMatchObject({ active: true, fixed: true, zone: 3, steps: 18, balls: 30, layout: ['center', 'east', 'north', 'west'] });
  expect(reload(rs).safari).toEqual(rs.safari);
  for (let i = 0; i < 18; i += 1) expect(safari.searchSafari(db, rs).ok).toBe(true);
  expect([safari.safariOver(rs), safari.searchSafari(db, rs).ok]).toEqual(['steps', false]);
  expect(safari.leaveSafari(rs)).toEqual({ caughtKeys: [], ballsLeft: 30 });
  expect(rs.safari).toMatchObject({ active: false, balls: 0, steps: 0 });
  expect(safari.enterSafariAreas(db, rs).ok).toBe(true); // again the same day
  // A broken save: the areas come back, the place stays inside them.
  const odd = normalizeRegionState({ ...rs, safari: { ...rs.safari, zone: 6, layout: ['center', 'center'] } }, 'kanto');
  expect(odd.safari.layout).toEqual([]);
  expect(safari.prepareSafariAreas(db, odd)).toBe(true);
  expect(odd.safari.layout).toHaveLength(4);
  expect(normalizeRegionState({ ...rs, safari: { ...rs.safari, zone: 6 } }, 'kanto').safari.zone).toBe(4);
});

test('뽑기는 몫대로이고, 요일과 시간이 달라도 같다', () => {
  const rs = inside();
  const pick = (rolls, spot = '') => { rs.safari.steps = 30; const { mon: m } = safari.searchSafari(db, rs, { rng: seq(...rolls), spot }); return [m.key, m.level]; };
  expect([pick([0, 0]), pick([0.199, 0.99]), pick([0.2, 0]), pick([0.995, 0])]).toEqual([['102', 24], ['102', 25], ['111', 25], ['113', 23]]);
  try {
    const seen = new Set();
    for (const hour of [3, 8, 14, 21]) {
      setClockHour(hour);
      for (let day = 0; day < 7; day += 1) seen.add(String(safari.searchSafari(db, (rs.safari.steps = 30, rs), { rng: seq(0.97, 0), now: Date.UTC(2026, 11, 20 + day, hour) }).mon.key));
    }
    expect([...seen]).toEqual(['127']);
  } finally { setClockHour(null); }
  // Water needs the move or the rod.
  expect(safari.searchSafari(db, rs, { spot: 'surf' }).ok).toBe(false);
  Object.assign(rs, { bag: { 'super-rod': 1 }, devMode: true });
  expect([pick([0.995, 0], 'super'), pick([0.85, 0], 'super'), pick([0, 0], 'surf')]).toEqual([['148', 25], ['147', 15], ['54', 20]]);
  expect(pick([0, 0])[0]).toBe('102');
});

test('볼 던지기: 두 번 돌려도, 새로고침한 뒤에도 결과가 같고 볼은 한 개만 준다', () => {
  for (const [rolls, outcome] of [[[0, 0, 0, 0, 0], 'caught'], [[0.999, 0], 'ran'], [[0.999, 0.999], null]]) {
    const rs = inside();
    const battle = safari.createSafariBattle(db, rs, mon('113', 23), '', seq(...rolls));
    expect(battle).toMatchObject({ special: { kind: 'safari' }, noGain: true, safari: { stoneKo: '돌' } });
    const once = (from) => {
      const copy = reload(from);
      const res = safari.stepSafariBattle(db, copy, copy.activeBattle, { type: 'ball' }); // chance of its own
      return [res.outcome, res.turnCost, copy.safari.balls, copy.party.length, res.events.map((e) => e.text)];
    };
    const tries = Array.from({ length: 6 }, () => once(rs));
    expect(new Set(tries.map(String)).size).toBe(1);
    const res = safari.stepSafariBattle(db, rs, battle, { type: 'ball' });
    expect([res.outcome, res.turnCost, rs.safari.balls, rs.party.length]).toEqual([outcome, 1, 29, outcome === 'caught' ? 3 : 2]);
    expect(tries[0].slice(0, 4)).toEqual([outcome, 1, 29, outcome === 'caught' ? 3 : 2]);
    // The picture that flies is the Nest Ball's; the ball that is kept is the Safari Ball.
    expect(new Set(res.events.filter((e) => e.ballSlug).map((e) => e.ballSlug))).toEqual(new Set(['nest-ball']));
    expect(reload(rs).party.map((m) => m.ball)).toEqual(outcome === 'caught' ? [undefined, undefined, 'safari-ball'] : [undefined, undefined]);
  }
});

test('먹이와 돌: 돌은 잡기 쉽고 도망도 쉬우며, 진흙이라고 말하지 않는다', () => {
  const rs = inside();
  const battle = safari.createSafariBattle(db, rs, mon('111', 25), '', () => 0.999);
  const stone = safari.stepSafariBattle(db, rs, battle, { type: 'mud' }, { rng: () => 0.999 });
  expect(stone.events[0].text).toBe('돌을 던졌다! 화가 난 모양이다!');
  expect([battle.safari.catchStage, battle.safari.fleeStage, battle.turn]).toEqual([1, 1, 2]);
  safari.stepSafariBattle(db, rs, battle, { type: 'bait' }, { rng: () => 0.999 });
  expect([battle.safari.catchStage, battle.safari.fleeStage, rs.safari.balls]).toEqual([0, 0, 30]);
  expect(safari.stepSafariBattle(db, rs, battle, { type: 'run' })).toMatchObject({ outcome: 'ran', turnCost: 0 });
});

test('신오와 성도의 사파리는 그대로: 저장 모양·걸음·배치·진흙', () => {
  const marsh = createEmptyRegionState('sinnoh');
  Object.assign(marsh, { stageId: 'side_great_marsh', money: 5000 });
  expect(Object.keys(marsh.safari)).toEqual(['active', 'zone', 'balls', 'steps', 'dailySeed', 'dailyRareByZone', 'scopeUses', 'scopeZones', 'caughtKeys', 'stageId', 'unlimited']);
  expect(safari.enterSafari(marsh).ok).toBe(true);
  expect([safari.moveSafariZone(marsh, 6).ok, marsh.safari.steps]).toEqual([true, 29]);
  const old = safari.createSafariBattle(dbOf('sinnoh'), marsh, mon('194', 28));
  expect(old.safari).toEqual({ catchStage: 0, fleeStage: 0 });
  expect(safari.stepSafariBattle(dbOf('sinnoh'), marsh, old, { type: 'mud' }, { rng: () => 0.999 }).events[0].text).toBe('진흙을 던졌다! 화가 난 모양이다!');
  const johto = dbOf('johto');
  const rs = Object.assign(createEmptyRegionState('johto'), { stageId: 'jrt_safari_gate', money: 5000 });
  expect(safari.enterSafariAreas(johto, rs, { rng: () => 0 }).ok).toBe(true);
  expect(rs.safari).toMatchObject({ zone: 5, steps: 0, layout: johto.safariAreas.layouts[0] });
  expect('fixed' in rs.safari).toBe(false);
  expect([safari.moveSafariZone(rs, 1).ok, safari.searchSafari(johto, rs).ok, safari.safariOver(rs), safari.safariTask(rs)]).toEqual([true, true, '', { key: '74', areaId: '' }]);
  expect(safari.normalizeSafari({ layout: ['center', 'east', 'north', 'west'] }).layout).toEqual([]); // six places there
});

/* ------------------------------------------------------------------ Day Cares */

test('키우미집 두 곳: 한 칸짜리는 알이 없고, 두 곳이 함께 자라며 값은 같다', () => {
  let rs = start({ party: [mon('1', 40), mon('16', 20, { gender: 'f' }), mon('132', 30), mon('19', 10)] });
  const solo = DAYCARES.raise;
  expect(depositToDaycare(db, rs, 3, solo)).toMatchObject({ ok: true, slotIdx: 0 });
  expect(depositToDaycare(db, rs, 2, solo)).toMatchObject({ ok: false, reason: expect.stringContaining('1마리만') });
  expect(depositToDaycare(db, rs, 2).ok).toBe(true);
  expect(depositToDaycare(db, rs, 1).ok).toBe(true);
  expect(depositToDaycare(db, rs, 0, solo).ok).toBe(false); // the last one able to fight stays
  expect([rs.party.length, rs.daycare.slots.map((s) => s.mon.key), rs.daycareSolo.mon.key]).toEqual([1, ['132', '16'], '19']);
  rs = reload(rs);
  expect([rs.daycareSolo.mon.key, rs.daycareSolo.depositedLevel]).toEqual(['19', 10]);
  const res = tickDaycareProgress(db, rs, null, 40, { rng: () => 0 });
  expect(res.eggCreated).toBe(true);
  expect(res.leveled.find((l) => l.store === 'daycareSolo')).toMatchObject({ slotIdx: 0, oldLevel: 10 });
  const status = getDaycareStatus(db, rs, solo);
  expect(status).toMatchObject({ hasEgg: false, compatibility: { pair: false, level: 0 }, handedOn: [] });
  expect(status.slots).toHaveLength(1);
  expect(status.slots[0].levelsGained).toBeGreaterThan(0);
  const fee = getDaycareFee(rs.daycareSolo);
  expect(fee).toBe(100 + 100 * status.slots[0].levelsGained);
  const { stepCounter } = rs.daycare;
  rs.money = fee - 1;
  expect(withdrawFromDaycare(db, rs, 0, solo).ok).toBe(false);
  rs.money = fee;
  expect(withdrawFromDaycare(db, rs, 0, solo)).toMatchObject({ ok: true, fee, destination: 'party' });
  expect([rs.daycareSolo, rs.money, rs.daycare.stepCounter, rs.daycare.slots.filter(Boolean).length, Boolean(rs.daycare.egg)]).toEqual([null, 0, stepCounter, 2, true]);
});

test('한 칸짜리 키우미집의 저장: 깨진 값은 버리고, 다른 지방에는 칸이 생기지 않는다', () => {
  for (const bad of [undefined, null, 3, 'x', [], {}, { mon: 1 }, { mon: {} }]) expect(normalizeDaycareSolo(bad)).toBeNull();
  const kept = normalizeDaycareSolo({ mon: mon('16', 20), depositedLevel: 18, extra: 1 });
  expect(kept).toMatchObject({ depositedLevel: 18, mon: { key: '16' } });
  expect(normalizeDaycareSolo(kept)).toEqual(kept);
  const rs = Object.assign(createEmptyRegionState('sinnoh'), { party: [mon('1', 40), mon('16', 20)] });
  expect(depositToDaycare(db, rs, 1).ok).toBe(true);
  expect(tickDaycareProgress(db, rs, null, 3).leveled.every((l) => !('store' in l))).toBe(true);
  expect('daycareSolo' in rs).toBe(false);
});

/* ------------------------------------------------------------------ department store, Game Corner */

test('백화점: 여섯 층의 물건이 원작과 같고, 모두 값과 그림이 있다', () => {
  const { floors } = facilities.departmentStore;
  expect(floors.map((f) => f.id)).toEqual(['1F', '2F', '3F', '4F', '5F', '옥상']);
  const stock = Object.fromEntries(floors.map((f) => [f.id, floorStock(facilities, start(), f)]));
  // 4F: the five of the original and the Linking Cord, which stands in for trading (sold on the 4F of every region's store).
  expect(floors.map((f) => [stock[f.id].items.length, stock[f.id].tms.length])).toEqual([[0, 0], [20, 6], [0, 0], [6, 0], [13, 0], [3, 0]]);
  for (const f of floors) if (!stock[f.id].items.length) expect(f.lineKo, f.id).toBeTruthy();
  const slugs = floors.flatMap((f) => stock[f.id].items);
  expect(slugs.filter((slug) => !(shared.items[slug]?.buyPrice > 0))).toEqual([]);
  expect(floors.flatMap((f) => stock[f.id].tms).filter((tm) => !shared.moves[tm.slice(3)])).toEqual([]);
  expect(slugs).not.toContain('tea');
  for (const slug of [...slugs, 'tm-dig']) expect(itemSources(db, slug).join(), slug).toContain('무지개백화점');
});

test('경품 16줄: 싼 버전의 레벨과 코인, 코인이 모자라면 주지 않고 가득 차면 PC로', () => {
  expect(prizesOf(db)).toEqual([['smoke-ball', 800], ['miracle-seed', 1000], ['charcoal', 1000], ['mystic-water', 1000], ['yellow-flute', 1600],
    ['tm-ice-beam', 4000], ['tm-iron-tail', 3500], ['tm-thunderbolt', 4000], ['tm-shadow-ball', 4500], ['tm-flamethrower', 4000]]);
  expect(monPrizesOf(db).map((p) => [p.key, p.level, p.coins])).toEqual([['63', 7, 120], ['35', 8, 500], ['127', 18, 2500], ['147', 18, 2800], ['123', 25, 5500], ['137', 18, 6500]]);
  const rs = start({ bag: { 'coin-case': 1 } });
  rs.gameCorner.coins = 8099;
  expect(takePrize(db, facilities, rs, '137')).toMatchObject({ ok: true, storedIn: 'party', mon: { key: '137', level: 18, originRegion: 'kanto', metLocation: '로켓 게임코너' } });
  expect(buyPrize(rs, 'yellow-flute', 1, db).ok).toBe(false);
  rs.gameCorner.coins += 1;
  expect(buyPrize(rs, 'yellow-flute', 1, db).ok).toBe(true);
  expect([rs.gameCorner.coins, rs.bag['yellow-flute'], rs.pokedexCaught]).toEqual([0, 1, ['137']]);
  rs.gameCorner.coins = 240;
  rs.party = Array.from({ length: 6 }, () => mon('16', 5));
  expect(takePrize(db, facilities, rs, '63')).toMatchObject({ ok: true, storedIn: 'pc' });
  expect(rs.gameCorner.coins).toBe(120);
  expect(itemSources(db, 'yellow-flute')).toEqual(['게임코너 경품 · 1,600코인']);
});

test('신오와 성도의 경품은 그대로', () => {
  expect(prizesOf(dbOf('sinnoh'))).toEqual(PRIZES);
  const johto = dbOf('johto');
  expect([prizesOf(johto).length, monPrizesOf(johto), monPrizesOf(dbOf('sinnoh'))]).toEqual([10, [], []]);
  expect(cornerWords(johto, johto.world.config.gameCorner)).toMatchObject({ titleKo: '게임코너', cityKo: '금빛시티', caseSayKo: expect.stringContaining('광대') });
  expect(cornerWords(db)).toMatchObject({ titleKo: '로켓 게임코너', cityKo: '무지개시티', caseHintKo: expect.stringContaining('식당') });
});

/* ------------------------------------------------------------------ screens */

const act = (page, id) => page.locator(`[data-pk-safari="${id}"]`);
const reopen = async (page) => {
  await page.evaluate(() => window.__pkDebug.saveNow());
  await openGame(page);
};

async function boot(page, more = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !m.location().url.endsWith('favicon.ico')) errors.push(m.text()); });
  const answer = (body) => (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
  await page.route(/\/data\/regions\.json$/, answer(regions));
  await page.route(/\/data\/kanto_world\.json$/, answer(kantoWorld()));
  await openGame(page);
  await patchState(page, async (whole, value) => {
    const { loadRegion } = await import('/v2/games/pokemon/engine/region.mjs');
    const { createEmptyRegionState: empty } = await import('/v2/games/pokemon/engine/state.mjs');
    const { createMon: make } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const kanto = await loadRegion('kanto');
    const { party = [['1', 40], ['16', 20]], ...rest } = value;
    whole.currentRegion = 'kanto';
    whole.regions.kanto = {
      ...empty('kanto'), started: true, playerName: '리프', starterKey: '1', starterSlug: 'bulbasaur', money: 5000, stageId: 'kt10_safari_zone',
      completedStages: kanto.story.stages.slice(0, 1 + kanto.story.stages.findIndex((s) => s.id === 'kt10_safari_zone')).map((s) => s.id),
      stageProgress: { dialogueIdx: 200, afterDialogueIdx: 200, trainerIdx: 100, bossDone: true, rivalDone: true, wildBossDone: true }, hms: ['surf'],
      badges: kanto.rules.badges.slice(0, 5).map((b) => b.id), // Surf works from the fifth on
      giftsClaimed: ['lapras'], // handed over at Silph, long before
      party: party.map(([key, level]) => make(kanto, key, level)), ...rest,
    };
  }, more);
  return { errors, region: async () => (await readState(page)).regions.kanto };
}
const openFacility = async (page, id) => {
  const button = page.locator(`[data-pk-facility="${id}"], [data-pk-hub-holds~="${id}"]`).first();
  await button.click();
  if (await button.getAttribute('data-pk-hub-group')) await page.locator(`.pk-hub-menu [data-pk-facility="${id}"]`).click();
};

async function fits(page, area, name) {
  for (const width of [320, 420, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await expectNoOverflow(page);
    const bad = await page.evaluate((sel) => [...document.querySelectorAll(`${sel} button`)].filter((n) => n.getClientRects().length && n.scrollWidth > n.clientWidth + 1).map((n) => n.textContent), area);
    expect(bad, `${name} ${width}`).toEqual([]);
    if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/${name}-${width}.png` });
  }
}

test('화면: 사파리 입장 → 이어진 에리어로만 이동 → 배틀 → 새로고침 → 포획 → 조사를 다 써서 종료', { tag: '@clock' }, async ({ page }) => {
  const { errors, region } = await boot(page);
  await openFacility(page, 'safari');
  await expect(page.locator('[data-pk-modal="safari"]')).toContainText('풀숲과 물가를 30번 살피는 동안');
  await expect(page.locator('[data-pk-modal="safari"] [data-pk-safari-cell]')).toHaveCount(4);
  await expect(act(page, 'layout')).toHaveCount(0);
  await fits(page, '.pk-modal', 'kanto-safari-desk');
  // The page behind the window does not close it.
  await page.mouse.click(4, 4);
  await expect(page.locator('[data-pk-modal="safari"]')).toBeVisible();
  await act(page, 'enter').click();
  await expect(page.locator('.pk-header')).toContainText('중앙에리어');
  await fits(page, '.pk-controls-slot', 'kanto-safari-game');
  await page.setViewportSize({ width: 390, height: 640 });
  expect((await page.locator('.pk-controls-slot .pk-sfr').boundingBox()).height).toBeLessThanOrEqual(170);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.locator('[data-pk-safari-zone="west"]').click();
  await expect(page.locator('.pk-header')).toContainText('에리어3');
  await expect(page.locator('[data-pk-safari-zone="east"]')).toBeDisabled();
  await expect(page.locator('[data-pk-safari-spot="surf"]')).not.toHaveAttribute('aria-disabled', 'true');
  await expect(page.locator('[data-pk-safari-spot="fish"]')).toHaveAttribute('aria-disabled', 'true');
  await page.evaluate(() => { window.__rand = Math.random; Math.random = () => 0; });
  await act(page, 'search').click();
  await expect(page.locator('[data-pk-safari-act="mud"]')).toContainText('돌 던지기');
  await expect(page.locator('[data-pk-safari-act="ball"]')).toBeEnabled();
  const foe = (await region()).activeBattle.enemySide.team[0].uid;
  await reopen(page); // chance is free again, the throw is not
  await expect(page.locator('[data-pk-safari-act="ball"]')).toBeEnabled();
  expect((await region()).activeBattle.enemySide.team[0].uid).toBe(foe);
  await page.locator('[data-pk-safari-act="ball"]').click();
  await expect(act(page, 'search')).toBeVisible();
  let rs = await region();
  expect(rs.party.map((m) => m.key)).toEqual(['1', '16', '84']);
  expect(rs.safari).toMatchObject({ balls: 29, steps: 29, zone: 4, caughtKeys: ['84'] });
  await patchState(page, (whole) => { whole.regions.kanto.safari.steps = 1; });
  await act(page, 'search').click();
  await page.locator('[data-pk-safari-act="run"]').click();
  await expect(page.locator('[data-pk-modal="safari-end"]')).toContainText('30번 모두 살폈어요');
  await act(page, 'ok').click();
  rs = await region();
  expect([rs.stageId, rs.safari.active, rs.activeBattle]).toEqual(['kt10_fuchsia_city', false, null]);
  expect(errors).toEqual([]);
});

test('화면: 4섬의 키우미집과 한 칸짜리 창', async ({ page }) => {
  const all = gameData('kanto_story').stages.map((s) => s.id);
  const { errors, region } = await boot(page, { stageId: 'kpg_four_island', completedStages: all, championCleared: true });
  await openFacility(page, 'daycare');
  await expect(page.locator('[data-pk-modal="daycare"] [data-pk-dc-slot]')).toHaveCount(2);
  await page.locator('[data-pk-modal="daycare"] .pk-close-btn').click();
  // The window of the other house, as the integration opens it.
  await page.evaluate(async () => {
    const { renderDaycareModal } = await import('/v2/games/pokemon/ui/menus.mjs');
    const { loadRegion } = await import('/v2/games/pokemon/engine/region.mjs');
    const save = window.__pkDebug.getState();
    window.__rs = save.regions.kanto;
    document.querySelector('.game-host').append(renderDaycareModal(await loadRegion('kanto'), window.__rs, { mode: 'raise' }));
  });
  const solo = page.locator('[data-pk-modal="daycare_solo"]');
  await expect(solo.locator('[data-pk-dc-slot]')).toHaveCount(1);
  await fits(page, '.pk-modal', 'kanto-daycare-solo');
  await solo.locator('[data-pk-dc="deposit"]').click();
  await solo.locator('[data-pk-fac-pick="1"]').click();
  expect(await page.evaluate(() => [window.__rs.daycareSolo?.mon.key, window.__rs.party.length])).toEqual(['16', 1]);
  expect((await region()).daycare.slots).toEqual([null, null]);
  expect(errors).toEqual([]);
});

test('화면: 백화점 여섯 층과 게임코너의 경품 16줄', async ({ page }) => {
  const { errors, region } = await boot(page, { stageId: 'kt07_celadon_city', bag: { 'coin-case': 1 }, gameCorner: { coins: 7000, history: [], round: null, tm64: 0 } });
  await openFacility(page, 'dept_store');
  await expect(page.locator('[data-pk-floor]')).toHaveCount(6);
  await fits(page, '.pk-modal', 'kanto-store');
  await page.locator('[data-pk-floor="4F"]').click();
  await page.locator('[data-pk-fac-item="thunder-stone"]').click();
  await page.locator('[data-pk-fac-buy="thunder-stone"]').click();
  expect((await region()).bag['thunder-stone']).toBe(1);
  await page.locator('[data-pk-modal="dept-store"] .pk-close-btn').click();
  await openFacility(page, 'game_corner');
  await expect(page.locator('[data-pk-modal="game_corner"]')).toContainText('로켓 게임코너');
  await page.locator('[data-pk-corner-tab="prizes"]').click();
  await expect(page.locator('[data-pk-prize]')).toHaveCount(16);
  await fits(page, '.pk-modal', 'kanto-prizes');
  await page.locator('[data-pk-prize="137"]').click();
  await page.locator('[data-pk-prize-buy="137"]').click();
  const rs = await region();
  expect([rs.gameCorner.coins, rs.party.at(-1).key, rs.party.at(-1).level]).toEqual([500, '137', 18]);
  expect(errors).toEqual([]);
});
