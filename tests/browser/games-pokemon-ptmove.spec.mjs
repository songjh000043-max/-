/** 비전머신 기술의 연출: 처음 지날 때 컷인과 장면, 건너는 기술은 다시 지날 때도 짧게. 지방마다 데려가는 포켓몬. */
import { test, expect } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';

test.use({ actionTimeout: 8000 });
const ROOT = new URL('../../public/v2/games/pokemon/', import.meta.url);
const json = (name) => JSON.parse(readFileSync(new URL(`data/${name}.json`, ROOT)));
const REGIONS = [json('regions')].flatMap((d) => (Array.isArray(d) ? d : Object.values(d).find(Array.isArray))).filter((r) => r.startStageId).map((r) => r.id);

async function open(page, { region = 'sinnoh', stageId, hms, party, speed = false, passed = [], size = { width: 1280, height: 800 } }) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize(size);
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async (o) => {
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), {
      store: { key: 'dc-game:pokemon:move-test', set() {} }, points: { balance: () => 50, spend: () => true },
    });
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const debug = window.__pkDebug, save = debug.getState();
    save.currentRegion = o.region;
    save.speedMode = o.speed;
    await debug.setState(save); // the region is loaded with it
    const next = debug.getState(), db = debug.getDb(), rs = next.regions[o.region];
    const ids = db.story.stages.map((s) => s.id);
    Object.assign(rs, {
      started: true, starterSlug: 'x', starterKey: '387', money: 90000, badges: ['1', '2', '3', '4', '5', '6', '7', '8'], hms: o.hms, hmPassed: o.passed, speedMode: o.speed,
      championCleared: true, completedStages: ids, stageId: o.stageId,
      stageProgress: { dialogueIdx: 100, trainerIdx: 100, bossDone: true, rivalDone: true, wildBossDone: true, afterDialogueIdx: 100 },
      party: o.party.map(([key, moves]) => createMon(db, key, 60, { shiny: false, ...(moves ? { moves } : {}) })),
    });
    delete rs.currentFlyId;
    await debug.setState(next);
    window.log = [];
    const watch = () => {
      const show = document.querySelector('.pk-move');
      if (show) {
        window.log.push({
          at: performance.now(), phase: show.dataset.pkFlyPhase, move: show.dataset.pkMove, mode: show.dataset.pkFlyMode, text: show.querySelector('.pk-fly-caption').textContent,
          black: Number(getComputedStyle(show.querySelector('.pk-fly-cover')).opacity), stage: window.__pkDebug.getState().regions[o.region].stageId, inert: document.querySelector('.pk-controls-slot').closest('[inert]') !== null,
        });
      }
      requestAnimationFrame(watch);
    };
    watch();
    window.__pkFastAnim = false;
  }, { region, stageId, hms, party, speed, passed });
  return { errors, log: () => page.evaluate(() => window.log), stage: () => page.evaluate((r) => window.__pkDebug.getState().regions[r].stageId, region) };
}
const phases = (log) => log.map((f) => f.phase).filter((p, i, all) => p !== all[i - 1]);
/** Through the way to `to`, wherever its button is. */
const walk = async (page, to) => {
  const plate = page.locator('.pk-next-plate');
  const gate = page.locator(`[data-pk-gate="${to}"]`).first();
  await expect(gate).toBeAttached();
  // What was announced on arrival is read first.
  for (let i = 0; i < 6 && await plate.isVisible(); i += 1) {
    await plate.click();
    await page.waitForTimeout(80);
  }
  await gate.click();
};
const done = async (page, g) => {
  await expect.poll(async () => (await g.log()).length).toBeGreaterThan(2);
  await expect(page.locator('.pk-move')).toHaveCount(0);
  return g.log();
};

test('모든 길의 기술마다 장면과 그 지방의 대표 포켓몬이 있고, 그 지방의 주인공이 탄다', async ({ page }) => {
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  const scenes = await page.evaluate(async () => {
    const { SCENES } = await import('/v2/games/pokemon/ui/pt_move.mjs');
    return Object.fromEntries(Object.entries(SCENES).map(([id, s]) => [id, s.pics]));
  });
  const { species } = json('pokedex');
  for (const id of REGIONS) {
    const world = json(`${id}_world`);
    for (const [path, { hm }] of Object.entries(world.hmPaths)) {
      expect(Object.keys(scenes), `${id} ${path}`).toContain(hm);
      expect(species[world.config.fieldMons[hm]]?.nameKo, `${id} ${hm}`).toBeTruthy();
    }
  }
  for (const pic of new Set(Object.values(scenes).flat())) expect(existsSync(new URL(`assets/ui/move/${pic}.png`, ROOT)), pic).toBe(true);
  const rides = await page.evaluate(async (ids) => {
    const { playerArt } = await import('/v2/games/pokemon/engine/region.mjs');
    return ids.flatMap((id) => ['male', 'female'].map((g) => playerArt({ region: { id }, world: { config: {} } }, g, 'ride')));
  }, REGIONS);
  expect(new Set(rides).size).toBe(REGIONS.length * 2);
  for (const ride of rides) expect(existsSync(new URL(`assets/${ride}`, ROOT)), ride).toBe(true);
});

test('바위깨기: 처음 지날 때 비버통이 바위를 부수고, 캄캄한 동안 장소가 바뀌며, 다시 지날 때는 바로 간다', async ({ page }) => {
  const world = json('sinnoh_world');
  const [to] = world.gates.rt_ravaged_path.filter((g) => g.unlock?.hmPath).map((g) => g.to);
  const g = await open(page, { stageId: 'rt_ravaged_path', hms: ['rock-smash'], party: [['445', ['tackle']]] });
  await walk(page, to);
  const log = await done(page, g);
  expect(phases(log)).toEqual(['cut', 'act', 'dark', 'out']);
  expect(log[0].text).toBe('비버통의 바위깨기!');
  expect(log.every((f) => f.inert)).toBe(true);
  // What stood on the stage before never shows between the cut-in and the scene.
  const act = log.findIndex((f) => f.phase === 'act');
  expect(log[act].black).toBeGreaterThan(0.9);
  expect(log.filter((f) => f.phase === 'dark').every((f) => f.black > 0.99)).toBe(true);
  expect(await g.stage()).toBe(to);
  await expect(page.locator('.pk-evt-line, .pk-alert').filter({ hasText: '바위깨기로 길을 막은 바위를 부쉈다!' }).first()).toBeAttached();
  await page.evaluate(() => { window.log = []; });
  await walk(page, 'rt_ravaged_path');
  await expect.poll(g.stage).toBe('rt_ravaged_path');
  await walk(page, to);
  await expect.poll(g.stage).toBe(to);
  expect(await g.log()).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('파도타기: 아는 포켓몬이 있으면 그 포켓몬이 태우고, 다시 건널 때는 컷인 없이, 누르면 바로 건넌다', async ({ page }) => {
  const g = await open(page, { stageId: 'ch02_jubilife', hms: ['surf'], party: [['445', ['tackle']], ['395', ['surf']]], size: { width: 390, height: 844 } });
  const to = json('sinnoh_world').gates.ch02_jubilife.find((x) => x.unlock?.hmPath === 'route_218_sea').to;
  await walk(page, to);
  const first = await done(page, g);
  expect(first[0].text).toBe('엠페르트의 파도타기!');
  expect(phases(first)).toEqual(['cut', 'act', 'dark', 'out']);
  await page.evaluate(() => { window.log = []; });
  await walk(page, 'ch02_jubilife');
  const again = await done(page, g);
  expect(again.some((f) => f.phase === 'act')).toBe(true);
  expect(again.at(-1).at - again[0].at).toBeLessThan(first.at(-1).at - first[0].at - 300);
  expect(await g.stage()).toBe('ch02_jubilife');
  await walk(page, to);
  await page.locator('.pk-move').click();
  await expect(page.locator('.pk-move')).toHaveCount(0);
  expect(await g.stage()).toBe(to);
  await expect(page.locator('[data-pk-gate="ch02_jubilife"]').first()).toBeVisible();
  expect(g.errors).toEqual([]);
});

test('동작 줄이기에서는 짧은 암전 하나로 지나간다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const g = await open(page, { stageId: 'ch02_jubilife', hms: ['surf'], party: [['445']] });
  await walk(page, json('sinnoh_world').gates.ch02_jubilife.find((x) => x.unlock?.hmPath).to);
  const log = await done(page, g);
  expect(phases(log)).toEqual(['fade']);
  expect(g.errors).toEqual([]);
});

/** Every move once, in the place and the region it belongs to. */
for (const [region, stageId, path, width, height] of [
  ['sinnoh', 'ch04_eterna_forest', 'old_chateau', 1280, 800], ['sinnoh', 'rt_route_210', 'route_210_fog', 390, 844], ['sinnoh', 'rt_acuity_lakefront', 'lake_acuity_cliff', 844, 390],
  ['sinnoh', 'ch16_route_223', 'league_waterfall', 390, 844], ['johto', 'jh06_route_41', 'whirl_islands', 1280, 800], ['johto', 'jh09_ice_path', 'ice_path_boulders', 390, 844],
  ['johto', 'jpg_mt_silver', 'mt_silver_cliff', 390, 844], ['kanto', 'kpg_ruin_valley', 'dotted_hole_door', 390, 844], ['kanto', 'kt01_pallet_town', 'pallet_sea', 667, 375],
]) {
  test(`화면(${region} ${path} ${width}): 장면이 무대를 채우고 끝까지 이어진다`, async ({ page }) => {
    const world = json(`${region}_world`);
    const { hm } = world.hmPaths[path];
    const gate = world.gates[stageId].find((x) => x.unlock?.hmPath === path);
    const g = await open(page, { region, stageId, hms: [hm], party: [['445', ['tackle']]], size: { width, height } });
    await walk(page, gate.to);
    const show = page.locator('.pk-move[data-pk-fly-phase="act"]');
    await expect(show).toBeAttached();
    const [box, stage, name] = await page.evaluate(() => [document.querySelector('.pk-move-scene'), document.querySelector('.pk-stage')].map((n) => { const b = n.getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)]; }).concat(document.querySelector('.pk-move').dataset.pkMove));
    expect(name).toBe(hm);
    for (const i of [0, 1]) expect(Math.abs(box[i] - stage[i])).toBeLessThanOrEqual(8);
    if (process.env.PK_SHOTS_DIR) {
      await page.waitForTimeout(450);
      await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/move-${region}-${path}.png` });
    }
    const log = await done(page, g);
    expect(phases(log)).toEqual(['cut', 'act', 'dark', 'out']);
    expect(await g.stage()).toBe(gate.to);
    expect(g.errors).toEqual([]);
  });
}
