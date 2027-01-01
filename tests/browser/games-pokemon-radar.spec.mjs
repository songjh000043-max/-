/** Mass outbreaks, the Poké Radar and the time of day of wild Pokémon, by Platinum's own tables and rules. */
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import { drawPatch, drawWild, partsOf, swarmToday, wildPool, wildSpots } from '../../public/v2/games/pokemon/engine/wild.mjs';
import {
  enterPatch, radarShinyOdds, radarSpot, radarSpots, settleRadar, shakePatches, startRadar,
} from '../../public/v2/games/pokemon/engine/radar.mjs';
import { setClockHour } from '../../public/v2/games/pokemon/engine/clock.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { speedHoldReason } from '../../public/v2/games/pokemon/engine/speed.mjs';
import { nearestTo } from '../../public/v2/games/pokemon/ui/radar.mjs';
import { habitatLines } from '../../public/v2/games/pokemon/ui/habitats.mjs';

/** Opens a place of the board: a button of its own, or an entry of the group that holds it (`마을 시설`, `야외 활동`). */
async function openPlace(page, id) {
  const button = page.locator(`[data-pk-facility="${id}"], [data-pk-hub-holds~="${id}"]`).first();
  await button.click();
  if (await button.getAttribute('data-pk-hub-group')) await page.locator(`.pk-hub-menu [data-pk-facility="${id}"]`).click();
}

const json = (name) => JSON.parse(readFileSync(new URL(`../../public/v2/games/pokemon/data/${name}.json`, import.meta.url)));
const db = { pokedex: json('pokedex'), moves: json('moves'), abilities: json('abilities'), items: json('items'), rules: json('rules'), story: json('sinnoh_story'), world: json('sinnoh_world') };
const stage = (id) => story.getStage(db, id);
const LAB = 'pg_rowan_lab';
const DAY = 86400000;
const NOON = new Date(2026, 11, 24, 12).getTime();
const HUB = { dialogueIdx: 100, trainerIdx: 100, afterDialogueIdx: 100, wildSteps: 100, bossDone: true, rivalDone: true, wildBossDone: true, rewardClaimed: true };

/** A champion with the National Pokédex and the radar, standing in the cleared place `id`. */
function save(id, extra = {}) {
  return Object.assign(createEmptyRegionState('sinnoh'), {
    started: true, starterSlug: 'turtwig', starterKey: '387', party: [createMon(db, '387', 100)], playerName: '빛나',
    completedStages: [...db.story.stages.filter((s) => !s.postgame).map((s) => s.id), LAB, id], stageId: id, stageProgress: { ...HUB },
    hms: db.rules.hms.map((h) => h.id), badges: db.rules.badges.map((b) => b.id), championCleared: true, nationalDex: true, bag: { 'poke-radar': 1 }, ...extra,
  });
}
const outbreaks = db.story.stages.flatMap((s) => (s.encounters?.swarms || []).map((swarm) => ({ s, ...swarm })));
/** `n` draws as `{ key: share in % }`. */
function shares(draw, n = 6000) {
  const out = {};
  for (let i = 0; i < n; i += 1) { const k = draw(); out[k] = (out[k] || 0) + 100 / n; }
  return out;
}
/** Always the first / the last side of every roll. */
const low = () => 0;

test.afterEach(() => setClockHour(null));

test('시간대: 밤에만 나오는 종은 밤에만, 원작 확률로 나온다', () => {
  const road = stage('ch03_route_204');
  const rs = save(road.id, { nationalDex: false, completedStages: ['ch03_route_204'] });
  // The five species of the GBA cartridges come on top; without them the shares are the original's.
  const guests = new Set(road.encounters.pool.filter((e) => e.guest).map((e) => e.key));
  expect(guests.size).toBe(5);
  const at = (hour) => {
    setClockHour(hour);
    const got = Object.entries(shares(() => drawWild(db, road, rs, { spotId: 'main' }).mon.key));
    const usual = got.filter(([key]) => !guests.has(key));
    const all = usual.reduce((n, [, share]) => n + share, 0);
    expect(all).toBeGreaterThan(66);
    expect(all).toBeLessThan(77);
    return Object.fromEntries(usual.map(([key, share]) => [key, (share * 100) / all]));
  };
  const [morning, day, night] = [at(6), at(17), at(18)];
  expect([morning[41], day[41]]).toEqual([undefined, undefined]);
  expect(night[41]).toBeGreaterThan(7);
  expect(night[41]).toBeLessThan(13);
  expect(day[401]).toBeUndefined();
  expect(morning[401]).toBeGreaterThan(7);
  expect(night[265]).toBeUndefined();
  expect(day[406]).toBeGreaterThan(21);
  expect(at(5)[41]).toBeGreaterThan(7);
  expect(partsOf({ rate: [0, 0, 10] })).toEqual([2]);
  expect(partsOf({ rate: 10 })).toBeNull();
});

test('대량발생: 원작 22곳이 날마다 하나씩, 전국도감을 받은 뒤부터', () => {
  expect(outbreaks.length).toBe(22);
  const rs = save('ch03_route_204');
  expect(swarmToday(db, { ...rs, nationalDex: false, completedStages: [] }, NOON)).toBeNull();
  const seen = Array.from({ length: 80 }, (_, i) => swarmToday(db, rs, NOON + i * DAY).placeKo);
  expect(new Set(seen).size).toBe(outbreaks.length);
  // The same all day long, another place the next day of the same round.
  expect(swarmToday(db, rs, NOON + 11 * 3600000).placeKo).toBe(seen[0]);
  expect(seen.filter((id, i) => id === seen[i + 1]).length).toBeLessThan(4);
  for (const { s, key, spot, pool } of outbreaks) {
    expect(db.pokedex.species[key], s.id).toBeTruthy();
    expect(pool.filter((r) => r.rate > 0).reduce((n, r) => n + r.rate, 0), s.id).toBeGreaterThanOrEqual(20);
    expect(wildSpots(db, s, save(s.id)).map((x) => x.id), s.id).toContain(spot);
  }
});

test('대량발생하는 곳에서는 그 포켓몬이 열에 넷, 다른 날에는 나오지 않는다', () => {
  const road = stage('ch02_route_203');
  const rs = save(road.id);
  const real = Date.now;
  try {
    const day = Array.from({ length: 80 }, (_, i) => NOON + i * DAY).find((t) => swarmToday(db, rs, t).stage.id === road.id);
    Date.now = () => day;
    setClockHour(12);
    const during = shares(() => drawWild(db, road, rs, { spotId: 'main' }).mon.key);
    expect(during[104]).toBeGreaterThan(35);
    expect(during[104]).toBeLessThan(45);
    expect(wildSpots(db, road, rs).find((s) => s.id === 'main').todayKo).toBe('탕구리 대량발생');
    Date.now = () => day + DAY;
    expect(shares(() => drawWild(db, road, rs, { spotId: 'main' }).mon.key)[104]).toBeUndefined();
  } finally {
    Date.now = real;
  }
});

/** No place of Platinum has two patches of grass any more, now that each half of a road is its own. Both halves of Route 212 as one show the rule. */
function twoPatches() {
  const road = structuredClone(stage('rt_route_212'));
  const halves = [['north', stage('rt_route_212_north')], ['south', stage('rt_route_212')]];
  road.encounters = {
    pool: halves.flatMap(([spot, s]) => s.encounters.pool.filter((e) => !e.spot).map((e) => ({ ...e, spot }))),
    radar: Object.fromEntries(halves.map(([spot, s]) => [spot, s.encounters.radar.main])),
    spots: halves.map(([id, s]) => ({ id, nameKo: s.nameKo, kind: 'walk', bg: s.bg, enemyGround: s.enemyGround, playerGround: s.playerGround })),
  };
  return road;
}

test('모험하기는 대량발생하는 곳으로 넷 중 셋이 이어지고, 다른 날에는 어디든 똑같다', () => {
  const road = twoPatches();
  const [north, south] = ['north', 'south'];
  const other = stage('ch02_route_203');
  const rs = save(road.id);
  const real = Date.now;
  try {
    setClockHour(12);
    const own = { ...db, story: { ...db.story, stages: [road, other] } };
    const there = () => shares(() => drawWild(own, road, rs).spot.id);
    const days = Array.from({ length: 8 }, (_, i) => NOON + i * DAY);
    for (const spot of [north, south]) {
      road.encounters.swarms = [{ key: '104', spot, pool: [{ key: '104', minLv: 20, maxLv: 21, rate: 40 }] }];
      const day = days.find((t) => swarmToday(own, rs, t).stage.id === road.id);
      Date.now = () => day;
      expect(Math.abs(there()[spot] - 75), spot).toBeLessThan(6);
    }
    const quiet = days.find((t) => swarmToday(own, rs, t).stage.id !== road.id);
    Date.now = () => quiet;
    expect(Math.abs(there()[north] - 50)).toBeLessThan(6);
  } finally {
    Date.now = real;
  }
});

test('포켓트레: 세게 흔들리는 풀숲에만 숨은 종이 있고, 동굴과 물에서는 쓸 수 없다', () => {
  setClockHour(12);
  const road = stage('ch01_starter_pick');
  const rs = save(road.id);
  const hard = shares(() => drawPatch(db, road, rs, 'main', true).key);
  const soft = shares(() => drawPatch(db, road, rs, 'main', false).key);
  expect(hard[29] + hard[32]).toBeGreaterThan(18);
  expect(hard[29] + hard[32]).toBeLessThan(26);
  expect([soft[29], soft[32]]).toEqual([undefined, undefined]);
  for (const id of ['ch02_oreburgh_mine', 'rt_mt_coronet_1f', 'ch16_route_223', 'ev_rotom']) expect(radarSpots(db, stage(id), save(id)), id).toEqual([]);
  // Two roads in one place: that of the chain, else the player is asked.
  const two = save('rt_route_212');
  expect(radarSpot(db, twoPatches(), two)).toBeNull();
  two.radar = { stageId: 'rt_route_212', spot: 'south' };
  expect(radarSpot(db, twoPatches(), two).id).toBe('south');
  for (const id of ['rt_route_206', 'ch05_route_206_207', 'rt_route_212', 'rt_route_212_north']) expect(radarSpot(db, stage(id), save(id)).id, id).toBe('main'); // one road, nothing to choose
  for (const s of db.story.stages) for (const pool of Object.values(s.encounters?.radar || {})) for (const r of pool) expect(db.pokedex.species[r.key], `${s.id} ${r.key}`).toBeTruthy();
});

test('포켓트레 연쇄: 풀숲은 고리마다 하나, 같은 포켓몬이 이어지고 다른 포켓몬·도망·다른 곳에서 끊긴다', () => {
  setClockHour(12);
  const road = stage('ch03_route_204');
  const rs = save(road.id);
  const spot = radarSpot(db, road, rs);
  expect(startRadar(rs, road, spot)).toBe(true);
  for (let i = 0; i < 300; i += 1) {
    const patches = shakePatches(rs);
    expect(patches.map((p) => 4 - Math.max(Math.abs(p.x - 4), Math.abs(p.y - 4)))).toEqual([0, 1, 2, 3]);
    expect(patches.some((p) => p.x === 4 && p.y === 3)).toBe(false);
  }
  const first = enterPatch(db, road, rs, 0);
  expect([rs.radar.count, rs.radar.key, first.broke]).toEqual([1, first.mon.key, 0]);
  // Farther rings hold the chain better, a catch better still.
  const holds = (caught) => {
    const go = [0, 0, 0, 0];
    for (let i = 0; i < 4000; i += 1) shakePatches(rs, { caught }).forEach((p, r) => { go[r] += p.go / 40; });
    return go;
  };
  holds(false).forEach((n, r) => expect(Math.abs(n - [88, 68, 48, 28][r])).toBeLessThan(4));
  holds(true).forEach((n, r) => expect(Math.abs(n - [98, 78, 58, 38][r])).toBeLessThan(4));
  // A patch that holds: the very same species and level.
  rs.radar.patches = [{ x: 0, y: 0, hard: true, go: true, shiny: true }];
  const next = enterPatch(db, road, rs, 0);
  expect([next.mon.key, next.mon.level, next.mon.shiny, rs.radar.count]).toEqual([first.mon.key, first.mon.level, true, 2]);
  expect(settleRadar(rs, 'caught')).toBe(true);
  expect(rs.radar.patches).toHaveLength(4);
  // The chain waits in the save, and is lost by running away.
  expect(normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'sinnoh').radar).toEqual(rs.radar);
  expect(settleRadar(rs, 'ran')).toBe(false);
  expect(rs.radar).toBeUndefined();
  // Another species ends it after its battle.
  startRadar(rs, road, spot);
  Object.assign(rs.radar, { key: '143', level: 5, count: 7, patches: [{ x: 0, y: 0, hard: false, go: false, shiny: false }] });
  const other = enterPatch(db, road, rs, 0);
  expect([other.broke, other.mon.key === '143', settleRadar(rs, 'win', other.broke), rs.radar]).toEqual([7, false, false, undefined]);
  // Never the same tile for a chain in another place.
  startRadar(rs, road, spot);
  rs.radar.count = 3;
  expect(startRadar(rs, stage('ch02_route_203'), { id: 'main' })).toBe(true);
  expect(rs.radar.count).toBe(0);
});

test('이로치 풀숲은 연쇄가 길수록 잘 나와 40마리에서 200분의 1이 된다', () => {
  expect([1, 20, 40, 100].map(radarShinyOdds)).toEqual([8000, 4200, 200, 200]);
  const rs = { radar: { count: 40, hard: true, patches: [] } };
  expect(shakePatches(rs, { rng: low }).every((p) => p.shiny)).toBe(true);
  rs.radar.count = 0;
  expect(shakePatches(rs, { rng: low }).some((p) => p.shiny)).toBe(false);
});

test('도감 서식지에 시간대·대량발생·포켓트레가 적힌다', () => {
  expect(habitatLines(db, null, '163')).toContain('야생 · 영원의숲 (Lv.12, 밤에만)');
  expect(habitatLines(db, null, '104').some((l) => l.startsWith('대량발생 · 203번도로, 전국도감을 받은 뒤'))).toBe(true);
  expect(habitatLines(db, null, '29').some((l) => l.startsWith('포켓트레 · 201번도로의 세게 흔들리는 풀숲'))).toBe(true);
  expect(Object.keys(db.pokedex.species).filter((k) => habitatLines(db, null, k)[0] === '미발견')).toEqual([]);
});

test('전국도감을 받은 예전 저장에도 포켓트레가 들어온다', () => {
  const old = save('ch03_route_204', { bag: {} });
  expect(normalizeRegionState(JSON.parse(JSON.stringify(old)), 'sinnoh').bag['poke-radar']).toBe(1);
  const young = save('ch03_route_204', { bag: {}, nationalDex: false, completedStages: ['ch03_route_204'] });
  expect(normalizeRegionState(JSON.parse(JSON.stringify(young)), 'sinnoh').bag['poke-radar']).toBeUndefined();
  expect(speedHoldReason(db, old, { special: { kind: 'radar' }, enemySide: { team: [{ key: '396' }] } })).toBe('');
  expect(speedHoldReason(db, old, { special: { kind: 'radar' }, enemySide: { team: [{ key: '396', shiny: true }] } })).not.toBe('');
});

async function mountGame(page, rs, points = 500) {
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async ([regionState, bal]) => {
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), { store: { key: 'dc-game:pokemon:radar', set() {} }, points: { balance: () => bal, spend: () => true } });
    const { createEmptySave } = await import('/v2/games/pokemon/engine/state.mjs');
    const s = createEmptySave();
    s.currentRegion = 'sinnoh';
    Object.assign(s.regions.sinnoh, regionState);
    await window.__pkDebug.setState(s);
  }, [rs, points]);
}
const state = (page) => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);

test('화면: 포켓트레로 풀숲을 골라 싸우고, 이기면 풀숲이 다시 흔들린다', { tag: '@clock' }, async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const rs = save('ch03_route_204');
  rs.party[0].moves = [{ slug: 'crunch', pp: 15, maxPp: 15 }];
  await mountGame(page, rs);
  await openPlace(page, 'radar');
  const box = page.locator('[data-pk-modal="radar"]');
  await expect(box.locator('[data-pk-patch]')).toHaveCount(4);
  await expect(box.locator('[data-pk-radar="again"]')).toBeDisabled();
  await expect(box.locator('[data-pk-chain]')).toHaveText('연쇄0마리');
  const fits = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(fits).toBeLessThanOrEqual(0);
  await box.locator('[data-pk-patch="0"]').click();
  await expect.poll(async () => (await state(page)).activeBattle?.special?.kind).toBe('radar');
  const key = (await state(page)).radar.key;
  for (let i = 0; i < 6 && (await state(page)).activeBattle; i += 1) {
    await page.locator('[data-pk-cmd="fight"], .pk-cmd-fight').first().click({ timeout: 5000 }).catch(() => {});
    await page.locator('.pk-move-btn, [data-pk-move]').first().click({ timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(400);
  }
  await expect(box.locator('[data-pk-patch]')).toHaveCount(4, { timeout: 15000 });
  await expect(box.locator('[data-pk-chain]')).toHaveText(`${db.pokedex.species[key].nameKo} 연쇄 중1마리`);
  expect((await state(page)).radar).toMatchObject({ key, count: 1, stageId: 'ch03_route_204' });
  await box.locator('[data-pk-close]').click();
  await expect(page.locator('[data-pk-facility="radar"], [data-pk-hub-holds~="radar"]')).toBeVisible();
  expect(errors).toEqual([]);
});

test('누른 자리에서 가장 가까운 풀숲 하나만 고르고, 멀면 아무것도 고르지 않는다', () => {
  const box = (id, left, top, width = 32) => ({ id, getBoundingClientRect: () => ({ left, top, width, height: width }) });
  const pair = [box('a', 0, 0), box('b', 32, 0)];
  const at = (clientX, clientY, reach = 24) => nearestTo(pair, { clientX, clientY }, reach)?.id ?? null;
  expect([at(16, 16), at(31, 16), at(33, 16), at(28, 2)]).toEqual(['a', 'a', 'b', 'a']);
  expect([at(16, 40), at(16, 41), at(90, 16)]).toEqual(['a', null, null]);
  expect(nearestTo([], { clientX: 0, clientY: 0 }, 24)).toBeNull();
});

for (const [height, over] of [[844, 6], [600, 8]]) {
  test(`화면(높이 ${height}): 풀숲을 누르는 칸은 네 모서리까지 듣는다`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height });
    const patches = [[2, 4], [3, 4], [6, 2], [7, 7]].map(([x, y]) => ({ x, y, hard: false, go: true, shiny: false }));
    await mountGame(page, save('ch03_route_204', { radar: { stageId: 'ch03_route_204', spot: 'main', key: '396', level: 6, count: 3, hard: false, patches } }));
    await openPlace(page, 'radar');
    const r = await page.locator('[data-pk-patch="2"]').boundingBox();
    expect(r.height).toBe(r.width); // one tile, not as high as the buttons of the site
    await page.evaluate(() => {
      window.__pressed = [];
      for (const node of document.querySelectorAll('.pk-radar-patch')) node.addEventListener('click', (ev) => { ev.stopImmediatePropagation(); window.__pressed.push(node.dataset.pkPatch); }, true);
    });
    const out = over - 1;
    for (const x of [r.x - out, r.x + r.width + out]) for (const y of [r.y - out, r.y + r.height + out]) await page.mouse.click(x, y);
    expect(await page.evaluate(() => window.__pressed)).toEqual(['2', '2', '2', '2']);
  });
}

for (const [height, size] of [[844, 32], [600, 24]]) {
  test(`화면(높이 ${height}): 붙어 있는 풀숲의 가장자리를 눌러도 보이는 그 풀숲으로 들어간다`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height });
    // The later patch is drawn over the earlier one and reaches into it.
    const patches = [[2, 4], [3, 4], [6, 2], [7, 7]].map(([x, y]) => ({ x, y, hard: false, go: true, shiny: false }));
    await mountGame(page, save('ch03_route_204', { radar: { stageId: 'ch03_route_204', spot: 'main', key: '396', level: 6, count: 3, hard: false, patches } }));
    await openPlace(page, 'radar');
    const first = page.locator('[data-pk-patch="0"]');
    const r = await first.boundingBox();
    expect(Math.round(r.width)).toBe(size);
    await page.evaluate(() => {
      window.__pressed = [];
      document.querySelector('.pk-radar-field').addEventListener('click', (ev) => window.__pressed.push(ev.target.dataset.pkPatch));
    });
    await page.mouse.click(r.x + r.width - 2, r.y + r.height / 2);
    expect(await page.evaluate(() => window.__pressed)).toEqual(['0']);
    await expect.poll(async () => (await state(page)).activeBattle?.special?.kind).toBe('radar');
  });
}

test('화면: 연쇄가 몇 마리인지, 언제 왜 끊어졌는지 보인다', { tag: '@clock' }, async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const patches = (go) => [0, 1, 2, 3].map((i) => ({ x: i, y: 4 - (i % 2), hard: false, go, shiny: false }));
  const chain = (go, key = '396') => save('ch03_route_204', { radar: { stageId: 'ch03_route_204', spot: 'main', key, level: 6, count: 12, hard: false, patches: patches(go) } });
  const box = page.locator('[data-pk-modal="radar"]');
  const tag = page.locator('.pk-radar-tag');
  const button = page.locator('[data-pk-facility="radar"], [data-pk-hub-holds~="radar"]').first(); // alone, or in `야외 활동`
  const run = () => page.locator('.pk-controls-slot button', { hasText: '도망' }).first().click();
  const enter = async (rs) => {
    await mountGame(page, rs);
    await expect(button).toContainText('연쇄 12!');
    await openPlace(page, 'radar');
    await expect(box.locator('[data-pk-chain="12"]')).toBeVisible();
    await box.locator('[data-pk-patch="0"]').click();
  };
  // Goes on: the 13th, on the stage as long as the battle lasts. Fleeing ends it.
  await enter(chain(true));
  await expect(tag).toHaveText('연쇄 13');
  await run();
  await expect(box.locator('[data-pk-chain="lost"]')).toHaveText('찌르꼬 연쇄 끊어짐13마리');
  await expect(box).toContainText('포켓몬을 놓쳐서 연쇄가 끊어졌다');
  await expect(tag).toHaveCount(0);
  await expect(box.locator('[data-pk-patch]')).toHaveCount(0);
  expect((await state(page)).radar).toBeUndefined();
  // The next search starts from nothing.
  await box.locator('[data-pk-radar="again"]').click();
  await expect(box.locator('[data-pk-patch]')).toHaveCount(4);
  await expect(box.locator('[data-pk-chain="0"]')).toBeVisible();
  // Another species: told at once, and again after the battle.
  await enter(chain(false, '143'));
  await expect(tag).toHaveText('연쇄 끊어짐');
  await run();
  await expect(box.locator('[data-pk-chain="lost"]')).toHaveText('잠만보 연쇄 끊어짐12마리');
  await expect(box).toContainText('다른 포켓몬이 나와서 연쇄가 끊어졌다');
  await box.locator('[data-pk-close]').click();
  await expect(button).not.toContainText('연쇄');
  // Left behind in another place.
  await mountGame(page, { ...chain(true), stageId: 'ch02_route_203' });
  await expect(page.locator('.pk-alert')).toHaveText('찌르꼬 연쇄가 12마리에서 끊어졌어요.');
  expect((await state(page)).radar).toBeUndefined();
  // Lost with the last Pokémon: told at the Pokémon Center.
  const weak = chain(true, '68');
  weak.party = [{ ...createMon(db, '129', 1), hp: 1 }];
  weak.radar.level = 100;
  await enter(weak);
  for (let i = 0; i < 12 && (await state(page)).activeBattle; i += 1) {
    await page.locator('[data-pk-cmd="fight"], .pk-cmd-fight').first().click({ timeout: 3000 }).catch(() => {});
    await page.locator('.pk-move-btn, [data-pk-move]').first().click({ timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(300);
  }
  await expect(page.locator('.pk-alert')).toHaveText('괴력몬 연쇄가 13마리에서 끊어졌어요.', { timeout: 15000 });
  expect(errors).toEqual([]);
});

test('화면: 잔모래마을에서 오늘의 대량발생을 듣고, 타운맵과 그 길에도 나온다', { tag: '@clock' }, async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 24, 12));
  const rs = save('ch01_sandgem_lab');
  const today = swarmToday(db, rs, NOON);
  const name = db.pokedex.species[today.key].nameKo;
  await mountGame(page, rs);
  await openPlace(page, 'wild_swarm');
  await expect(page.locator('[data-pk-modal="swarm"]')).toContainText(today.placeKo);
  await expect(page.locator('[data-pk-modal="swarm"]')).toContainText(name);
  await page.locator('[data-pk-modal="swarm"] [data-pk-close]').click();
  await mountGame(page, save(today.stage.id));
  await expect(page.locator('.pk-ctrl-road')).toContainText(`${name} 대량발생!`);
});
