/** Day and night by the player's clock: backdrops, battles that keep their light, evolution, Dusk Balls, the Great Marsh, the DEV clock. */
import { test, expect } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import * as clock from '../../public/v2/games/pokemon/engine/clock.mjs';
import * as safari from '../../public/v2/games/pokemon/engine/safari.mjs';
import { createBattle, stepBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import { endSkyForme, useGracidea } from '../../public/v2/games/pokemon/engine/gifts.mjs';
import { createMon, getLevelUpEvolutionCandidates } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { createEmptyRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';

const ROOT = new URL('../../public/v2/games/pokemon/', import.meta.url);
const json = (name) => JSON.parse(readFileSync(new URL(`data/${name}.json`, ROOT)));
const db = { pokedex: json('pokedex'), moves: json('moves'), abilities: json('abilities'), items: json('items'), rules: json('rules'), story: json('sinnoh_story'), world: json('sinnoh_world') };
const PLAIN = { bg: 'bg/plain_day.png', enemyGround: 'grounds/grass_enemy_day.png', playerGround: 'grounds/grass_player_day.png' };
const lit = (sky) => ({ bg: `bg/plain_${sky}.png`, enemyGround: `grounds/grass_enemy_${sky}.png`, playerGround: `grounds/grass_player_${sky}.png` });
const save = (extra = {}) => Object.assign(createEmptyRegionState('sinnoh'), {
  started: true, starterSlug: 'turtwig', starterKey: '387', party: [createMon(db, '387', 50)], playerName: '빛나', stageId: 'rt_route_205', ...extra,
});
const wild = (rs, scene = PLAIN) => createBattle(db, { kind: 'wild', regionState: rs, wildMon: createMon(db, '399', 5), ...scene });

test.afterEach(() => clock.setClockHour(null));

test('시간대 경계: 아침 06시, 낮 10시, 노을 17시, 밤 18시', { tag: '@clock' }, async ({ page }) => {
  const at = {
    '05:59': ['밤', 'night'], '06:00': ['아침', 'day'], '09:59': ['아침', 'day'], '10:00': ['낮', 'day'],
    '16:59': ['낮', 'day'], '17:00': ['낮', 'evening'], '17:59': ['낮', 'evening'], '18:00': ['밤', 'night'],
  };
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  for (const [time, [part, sky]] of Object.entries(at)) {
    // The real clock of the browser, not a forced hour.
    await page.clock.setFixedTime(new Date(`2026-12-23T${time}:00`));
    expect(await page.evaluate(async () => {
      const c = await import('/v2/games/pokemon/engine/clock.mjs');
      return [c.dayPart().nameKo, c.timedArt('bg/plain_day.png'), c.isNight()];
    }), time).toEqual([part, `bg/plain_${sky}.png`, sky === 'night']);
  }
});

test('그림: 바깥만 시간대로 바뀌고 발판은 배경의 빛을 따르며, 파일이 모두 있다', () => {
  for (const [hour, sky] of [[12, 'day'], [17, 'evening'], [21, 'night']]) expect(clock.timedScene(PLAIN, hour)).toEqual(lit(sky));
  for (const same of ['bg/cave_2_day.png', 'bg/indoors_1_day.png', 'bg/indoors_2_night.png', 'bg/cynthia_day.png', 'bg/battle_tower_day.png',
    'bg/distortion_world_day.png', 'bg/city_evening.png', 'bg/water_night.png', 'grounds/cave_enemy_all.png', '', undefined]) expect(clock.timedArt(same, 21)).toBe(same);
  // A scene written as night has night pads at noon; a cave keeps its day pads at night.
  expect(clock.timedScene({ ...PLAIN, bg: 'bg/mountain_night.png' }, 12)).toEqual({ ...lit('night'), bg: 'bg/mountain_night.png' });
  expect(clock.timedScene({ ...PLAIN, bg: 'bg/cave_1_day.png' }, 21)).toEqual({ ...PLAIN, bg: 'bg/cave_1_day.png' });

  const scenes = [PLAIN];
  const walk = (o) => {
    if (!o || typeof o !== 'object') return;
    if (typeof o.bg === 'string') scenes.push(o);
    Object.values(o).forEach(walk);
  };
  walk(db.story);
  walk(db.world);
  for (const ground of ['water', 'mud']) scenes.push({ bg: 'bg/water_day.png', enemyGround: `grounds/${ground}_enemy_day.png`, playerGround: `grounds/${ground}_player_day.png` });
  expect(scenes.length).toBeGreaterThan(400);
  const files = new Set(scenes.flatMap((s) => [12, 17, 21].flatMap((h) => Object.values(clock.timedScene(s, h)))).filter(Boolean));
  for (const f of files) expect(existsSync(new URL(`assets/${f}`, ROOT)), f).toBe(true);
  expect([...files].filter((f) => /_(evening|night)\.png$/.test(f)).length).toBeGreaterThan(40);
});

test('배틀은 시작한 때의 빛으로 끝까지 가고, 다크볼은 밤의 바깥과 동굴에서 3배다', () => {
  const rs = save({ bag: { 'dusk-ball': 5 } });
  clock.setClockHour(12);
  const day = wild(rs);
  expect(day).toMatchObject(PLAIN);
  clock.setClockHour(21);
  stepBattle(db, day, { type: 'move', moveIdx: 0 }, rs);
  expect(day).toMatchObject(PLAIN);
  expect(clock.isDarkBattle(day)).toBe(false);
  const night = wild(save());
  expect(night).toMatchObject(lit('night'));
  const dark = (bg, hour) => { clock.setClockHour(hour); const b = wild(save(), { ...PLAIN, bg }); clock.setClockHour(12); return clock.isDarkBattle(b); };
  expect([12, 17, 18, 5, 6].map((h) => dark('bg/plain_day.png', h))).toEqual([false, false, true, true, false]);
  expect(dark('bg/mountain_evening.png', 21)).toBe(true); // Route 227 always looks like dusk
  expect(dark('bg/mountain_evening.png', 12)).toBe(false);
  expect(dark('bg/cave_1_day.png', 12)).toBe(true);
  expect(dark('bg/indoors_1_day.png', 21)).toBe(false);

  // The throw itself: 26% against 12% (×3 at night). 3,000 throws each keep a lucky streak far below the line, and a ball without its bonus fails.
  const thrown = (hour) => {
    clock.setClockHour(hour);
    let caught = 0;
    for (let i = 0; i < 3000; i += 1) {
      const mine = save({ bag: { 'dusk-ball': 5 } });
      const b = createBattle(db, { kind: 'wild', regionState: mine, wildMon: createMon(db, '398', 50), ...PLAIN });
      const res = stepBattle(db, b, { type: 'ball', itemSlug: 'dusk-ball' }, mine);
      if (res.outcome === 'caught') caught += 1;
    }
    return caught;
  };
  expect(thrown(22)).toBeGreaterThan(thrown(12) * 1.5);
});

test('이브이는 낮에 에브이, 밤에 블래키가 되고, 스카이폼 쉐이미는 밤에 돌아온다', () => {
  const eevee = Object.assign(createMon(db, '133', 20), { happiness: 255 });
  const goes = (hour) => { clock.setClockHour(hour); return getLevelUpEvolutionCandidates(db, eevee, {}).map((x) => x.nameKo); };
  expect([5, 6, 17, 18].map(goes)).toEqual([['블래키'], ['에브이'], ['에브이'], ['블래키']]);

  const rs = save();
  const shaymin = createMon(db, '492', 30);
  rs.party.push(shaymin);
  clock.setClockHour(17);
  expect(useGracidea(db, rs, shaymin).ok).toBe(true);
  expect(endSkyForme(db, rs)).toEqual([]);
  expect(shaymin.key).toBe('shaymin-sky');
  clock.setClockHour(18);
  expect(endSkyForme(db, rs)).toEqual(['밤이 되어 쉐이미가 랜드폼으로 돌아갔다!']);
  expect(shaymin.key).toBe('492');
  expect(endSkyForme(db, rs)).toEqual([]);
  expect(useGracidea(db, rs, shaymin)).toEqual({ ok: false, msg: '낮(06~18시)에만 쓸 수 있어요' });
});

test('계절을 고르지 않으면 달력 그대로고, 시각을 정해도 계절은 그대로다', () => {
  const days = Array.from({ length: 12 }, (_, m) => new Date(2027, m, 15, 12));
  const plain = days.map((d) => clock.getSeason(d));
  expect(plain).toEqual([...clock.SEASONS, ...clock.SEASONS, ...clock.SEASONS]);
  for (const none of [undefined, null, '', 'fall']) expect(days.map((d) => clock.getSeason(d, none)), String(none)).toEqual(plain);
  clock.setClockHour(23);
  expect(days.map((d) => clock.getSeason(d))).toEqual(plain);
});

test('대습초원: 밤에만 부우부·야부엉이 나오고 트로피우스는 낮에만 나온다', () => {
  const rs = save({ money: 5000 });
  safari.enterSafari(rs);
  rs.safari.dailyRareByZone = Array(6).fill('451');
  const met = (zone, hour) => {
    clock.setClockHour(hour);
    return new Set(Array.from({ length: 700 }, () => {
      Object.assign(rs.safari, { zone, steps: 30 });
      return safari.searchSafari(db, rs).mon.key;
    }));
  };
  for (const hour of [6, 12, 17]) expect([met(1, hour).has('357'), met(1, hour).has('164'), met(5, hour).has('163')]).toEqual([true, false, false]);
  for (const hour of [18, 0, 5]) expect([met(1, hour).has('357'), met(1, hour).has('164'), met(5, hour).has('163')]).toEqual([false, true, true]);
  clock.setClockHour(21);
  expect(safari.createSafariBattle(db, rs, createMon(db, '194', 28))).toMatchObject({ bg: 'bg/plain_night.png', enemyGround: 'grounds/mud_enemy_night.png' });
});

/* ------------------------------------------------------------------ */

async function boot(page, { over = {}, time = '12:00', admin = false, size = { width: 1280, height: 800 } } = {}) {
  await page.setViewportSize(size);
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.clock.setFixedTime(new Date(`2026-12-23T${time}:00`));
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async ([rs, isAdmin]) => {
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    window.__game = await mount(document.querySelector('.game-host'), { user: { isAdmin }, store: { key: 'dc-game:pokemon:daynight', set() {} }, points: { balance: () => 5000, spend: () => true } });
    const state = window.__pkDebug.getState();
    state.currentRegion = 'sinnoh';
    Object.assign(state.regions.sinnoh, rs);
    await window.__pkDebug.setState(state);
  }, [save(over), admin]);
  return errors;
}
const region = (page) => page.evaluate(() => { const s = window.__pkDebug.getState(); return s.regions[s.currentRegion]; });
const shown = (page) => page.evaluate(() => ['.pk-bg', '.pk-ground-enemy', '.pk-ground-player']
  .map((q) => document.querySelector(q)?.getAttribute('src')?.split('/assets/')[1]));

test('화면: 배틀 중에 밤이 되어도 그림은 그대로고, 배틀이 끝나면 밤 배경이 된다', { tag: '@clock' }, async ({ page }) => {
  const errors = await boot(page, { time: '17:59' });
  const rs = save();
  clock.setClockHour(17);
  rs.activeBattle = wild(rs);
  await page.evaluate(async (over) => {
    const state = window.__pkDebug.getState();
    Object.assign(state.regions.sinnoh, over);
    await window.__pkDebug.setState(state);
  }, rs);
  const want = Object.values(lit('evening'));
  await expect.poll(() => shown(page)).toEqual(want);
  await page.clock.setFixedTime(new Date('2026-12-23T18:00:00'));
  await page.evaluate(() => window.__pkDebug.setState(window.__pkDebug.getState()));
  await expect.poll(() => shown(page)).toEqual(want);
  await page.evaluate(async () => {
    const state = window.__pkDebug.getState();
    state.regions.sinnoh.activeBattle = null;
    await window.__pkDebug.setState(state);
  });
  await expect.poll(async () => (await shown(page))[0]).toMatch(/_night\.png$/);
  expect(errors).toEqual([]);
});

test('화면: 밤이 되면 쉐이미가 한마디와 함께 랜드폼으로 돌아온다', { tag: '@clock' }, async ({ page }) => {
  const party = [createMon(db, '387', 50), createMon(db, 'shaymin-sky', 30)];
  const errors = await boot(page, { over: { party }, time: '17:59' });
  expect((await region(page)).party[1].key).toBe('shaymin-sky');
  await page.clock.setFixedTime(new Date('2026-12-23T18:00:00'));
  await page.evaluate(() => window.__pkDebug.openMenu('party'));
  await expect.poll(async () => (await region(page)).party[1].key).toBe('492');
  await page.keyboard.press('Escape');
  await expect(page.locator('.game-host')).toContainText('밤이 되어 쉐이미가 랜드폼으로 돌아갔다!');
  expect(errors).toEqual([]);
});

for (const size of [{ width: 1280, height: 800 }, { width: 320, height: 640 }]) {
  test(`개발자 시간(${size.width}): 아침·낮·밤을 고르고, 개발자 모드를 끄면 실제 시각이다`, { tag: '@clock' }, async ({ page }) => {
    const errors = await boot(page, { admin: true, size, over: { party: [createMon(db, '387', 50)] } });
    await page.evaluate(() => window.__pkDebug.openMenu('dev'));
    await expect(page.locator('[data-pk-dev-hour]')).toHaveCount(0); // only with dev mode on
    const dev = page.locator('[data-pk-modal="dev"]');
    await dev.getByRole('switch', { name: '개발자 모드' }).click();
    await expect(page.locator('[data-pk-dev-hour]')).toHaveText(['실제 시각', '아침', '낮', '밤']);
    const hour = () => page.evaluate(async () => (await import('/v2/games/pokemon/engine/clock.mjs')).hourNow());
    for (const [pick, h, note] of [['21', 21, '지금 21시 · 밤'], ['8', 8, '지금 8시 · 아침'], ['real', 12, '지금 12시 · 낮'], ['21', 21, '지금 21시 · 밤']]) {
      await page.locator(`[data-pk-dev-hour="${pick}"]`).click();
      await expect(page.locator(`[data-pk-dev-hour="${pick}"]`)).toHaveAttribute('aria-pressed', 'true');
      await expect(dev).toContainText(note);
      expect(await hour()).toBe(h);
    }
    for (const b of await page.locator('[data-pk-dev-hour]').all()) {
      const box = await b.evaluate((n) => [n.scrollWidth - n.clientWidth, n.getBoundingClientRect().height, n.getClientRects().length]);
      expect(box[0]).toBeLessThanOrEqual(0);
      expect(box[1]).toBeGreaterThanOrEqual(40);
    }
    if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/dev-${size.width}.png` });
    expect(JSON.stringify(await page.evaluate(() => window.__pkDebug.getState()))).not.toContain('"clockHour"');
    await dev.getByRole('switch', { name: '개발자 모드' }).click();
    await expect.poll(hour).toBe(12);
    expect(errors).toEqual([]);
  });
}
