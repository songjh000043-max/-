// Scenes that wait for a visit (`visits` of a stage): wherever the place is, in a town or not, its button is on the screen and goes on.
import { test, expect } from '@playwright/test';
import { gameData } from './games-kit.mjs';

/** Every region with a story to play, and the scenes in it that wait for a visit (a region may have none). */
const REGIONS = gameData('regions').filter((r) => r.startStageId).map((r) => r.id);
const visitsOf = (region) => gameData(`${region}_story`).stages.flatMap((s) => (s.visits || []).filter((v) => !v.gym).map((v) => ({ id: s.id, ...v })));

async function mountGame(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 402, height: 706 });
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async () => {
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), {
      store: { key: 'dc-game:pokemon:visits-test', set() {} }, points: { balance: () => 50, spend: () => true },
    });
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    window.__stand = async (region, id, progress) => {
      const s = window.__pkDebug.getState();
      s.currentRegion = region;
      await window.__pkDebug.setState(s);
      const db = window.__pkDebug.getDb();
      const save = window.__pkDebug.getState();
      const rs = save.regions[region];
      const by = Object.fromEntries(db.story.stages.map((x) => [x.id, x]));
      const chain = [];
      for (let x = db.story.stages[0]; x; x = by[x.nextStageId]) chain.push(x.id);
      const starter = db.region.starterIds[1];
      Object.assign(rs, { started: true, playerName: '빛나', starterKey: starter, stageId: id, currentFlyId: null, activeBattle: null,
        completedStages: chain.slice(0, chain.indexOf(id)), stageProgress: { dialogueIdx: 0, trainerIdx: 0, wildSteps: 9, ...progress },
        party: [createMon(db, '392', 60, { shiny: false })] });
      await window.__pkDebug.setState(save);
    };
  });
  return errors;
}

for (const region of REGIONS) {
  test(`${region}: a place to visit always has its button`, async ({ page }) => {
    test.setTimeout(60000);
    const visits = visitsOf(region);
    test.skip(!visits.length, '찾아가는 장면이 없는 지방');
    const errors = await mountGame(page);
    await page.evaluate((r) => window.__stand(r, window.__pkDebug.getState().regions[r]?.stageId || '', {}).catch(() => {}), region);
    for (const v of visits) {
      await page.evaluate(([r, id, at]) => window.__stand(r, id, { dialogueIdx: at }), [region, v.id, v.at]);
      const door = page.locator('.pk-controls-slot button', { hasText: v.label }).first();
      await expect(door, `${v.id} · ${v.label}`).toBeVisible();
      await expect(page.locator('.pk-dialogue-text')).not.toContainText('이미 지나온 곳');
      await door.click();
      await expect.poll(() => page.evaluate((r) => window.__pkDebug.getState().regions[r].stageProgress.enteredAt, region), v.id).toBe(v.at);
      await expect(page.locator('.pk-controls-slot button', { hasText: '다음' }).first(), v.id).toBeVisible();
    }
    expect(errors).toEqual([]);
  });
}

test('Celestic Ruins: from the town to the battle with Cyrus', async ({ page }) => {
  const errors = await mountGame(page);
  await page.evaluate(() => window.__stand('sinnoh', 'ch08_celestic_ruins', {}));
  const progress = () => page.evaluate(() => { const rs = window.__pkDebug.getState().regions.sinnoh; return { ...rs.stageProgress, foe: rs.activeBattle?.enemySide?.team?.length || 0 }; });
  await page.locator('.pk-controls-slot button', { hasText: '다음' }).first().click();
  await page.locator('.pk-controls-slot button', { hasText: '벽화 조사' }).click();
  // Line by line up to the battle. He asks once: standing up to him is the first answer.
  const fight = page.locator('.pk-controls-slot button', { hasText: '태홍과 승부' });
  const on = page.locator('.pk-controls-slot button').filter({ hasText: /^다음|이 세계를 지키겠어/ }).first();
  await expect(async () => {
    if (!await fight.isVisible()) await on.click({ timeout: 500 });
    await expect(fight).toBeVisible({ timeout: 50 });
  }).toPass({ timeout: 20000, intervals: [50] });
  expect((await progress()).dialogueIdx).toBe(13);
  await page.locator('.pk-controls-slot button', { hasText: '태홍과 승부' }).click();
  await expect.poll(async () => (await progress()).foe).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});
