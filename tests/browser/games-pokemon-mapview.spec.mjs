/** The town map over the picture (`타운맵` in its corner): its switch, the words of a place in the talk window, flights, and what puts it away. Every open region. */
import { test, expect } from '@playwright/test';
import { brokenImages, expectNoOverflow, flyOnMap, gameData, mapWords, openGame, openRegions, patchState, readState, turnMap } from './games-kit.mjs';

const SHOTS = process.env.PK_SHOTS_DIR || '';
const shot = (page, name) => (SHOTS ? page.screenshot({ path: `${SHOTS}/mapview-${name}.png` }) : null);
const mark = (page) => page.locator('input[data-pk-switch="map"]');
const mapOf = (region) => { const info = gameData(`${region}_map_info`); return info.pages ? info.pages.flatMap((p) => p.places) : info.places; };
const stagesOf = (region) => gameData(`${region}_story`).stages;
/** The first place of a kind with a picture of its own, far enough for a few towns to be known. */
const placeOf = (region, type) => stagesOf(region).filter((s) => s.type === type)[3].id;

/** Stands at `stageId`: with its story told (`over`), or at its first line. */
const stand = (page, region, stageId, { over = true, all = false, more = {} } = {}) => patchState(page, async (save, [id, at, done, whole, own, towns]) => {
  const { createEmptyRegionState: empty, normalizeRegionState: read } = await import('/v2/games/pokemon/engine/state.mjs');
  const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
  const json = (name) => fetch(`/v2/games/pokemon/data/${name}.json`).then((r) => r.json());
  const [{ stages }, rules] = await Promise.all([json(`${id}_story`), json(`${id}_rules`)]);
  const no = stages.findIndex((s) => s.id === at);
  const told = done ? { dialogueIdx: 999, afterDialogueIdx: 999, trainerIdx: 999, bossDone: true, rivalDone: true, wildBossDone: true } : { dialogueIdx: 0 };
  save.currentRegion = id;
  save.regions[id] = read({
    ...empty(id), started: true, playerName: '재효', rivalName: '용식', playerGender: 'female', variant: id === 'unova' ? 'black2' : undefined, money: 5000, stageId: at,
    completedStages: (whole ? stages : stages.slice(0, no + (done ? 1 : 0))).map((s) => s.id), stageProgress: told,
    championCleared: whole, nationalDex: whole, badges: rules.badges.map((b) => b.id), hms: rules.hms.map((h) => h.id), visitedFlyIds: towns,
    party: [createMon(window.__pkDebug.getDb(), '448', 60, { shiny: false })], ...own,
  }, id);
}, [region, stageId, over, all, more, mapOf(region).map((p) => p.flyId)]);

const boot = async (page, size) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize(size);
  await openGame(page);
  return errors;
};

for (const region of openRegions()) {
  for (const [name, size] of [['pc', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }], ['small', { width: 320, height: 640 }], ['wide', { width: 844, height: 390 }]]) {
    test(`${region} ${name}: 지도는 그림 자리에 다 들어오고, 모든 곳의 설명이 대사창에서 잘리지 않는다`, async ({ page }) => {
      test.setTimeout(90000);
      const errors = await boot(page, size);
      await stand(page, region, placeOf(region, 'route'), { all: true });
      const box = () => page.evaluate(() => ['.pk-stage', '.pk-dialogue'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); }));
      const before = await box();
      const map = await turnMap(page);
      await expect(page.locator('.pk-modal')).toHaveCount(0);
      expect((await box())[0], '무대 크기').toEqual(before[0]);
      const pages = page.locator('[data-pk-map-page]');
      for (let i = 0; i < Math.max(1, await pages.count()); i += 1) {
        if (await pages.count()) await pages.nth(i).click();
        await expect.poll(() => map.locator('.pk-tmap-img').evaluate((n) => n.complete && n.naturalWidth > 0)).toBe(true);
        const bad = await map.evaluate((layer) => {
          const out = [];
          const stage = document.querySelector('.pk-stage').getBoundingClientRect();
          const inside = (r, o) => r.left >= o.left - 1 && r.top >= o.top - 1 && r.right <= o.right + 1 && r.bottom <= o.bottom + 1;
          const frame = layer.querySelector('.pk-tmap-frame').getBoundingClientRect();
          if (!inside(frame, stage)) out.push(`지도가 무대 밖 ${JSON.stringify([frame, stage])}`);
          const say = document.querySelector('.pk-map-say');
          const talk = document.querySelector('.pk-dialogue');
          const corner = document.querySelector('.pk-map-switch input').getBoundingClientRect();
          for (const zone of layer.querySelectorAll('.pk-tmap-zone')) {
            const r = zone.getBoundingClientRect();
            // A town at the edge is easier to hit than it looks: its middle counts.
            const [cx, cy] = [(r.left + r.right) / 2, (r.top + r.bottom) / 2];
            if (cx < frame.left || cy < frame.top || cx > frame.right || cy > frame.bottom) out.push(`${zone.dataset.pkMapZone} 지도 밖`);
            if (cx > corner.left && cy < corner.bottom) out.push(`${zone.dataset.pkMapZone} 스위치 밑`);
            zone.focus({ preventScroll: true });
            const o = talk.getBoundingClientRect();
            if (!say.querySelector('.pk-map-name').textContent || !say.querySelector('.pk-map-text').textContent) out.push(`${zone.dataset.pkMapZone} 글 없음`);
            for (const n of say.querySelectorAll('.pk-map-name, .pk-map-kind, .pk-map-text, .pk-map-fly:not([hidden])')) {
              if (!n.matches('.pk-map-fly') && n.scrollWidth > n.clientWidth + 1) out.push(`${zone.dataset.pkMapZone} ${n.className} 가로 넘침`);
              if (!inside(n.getBoundingClientRect(), o)) out.push(`${zone.dataset.pkMapZone} ${n.className} 대사창 밖`);
            }
            for (const tag of layer.querySelectorAll('.pk-tmap-tag')) if (!inside(tag.getBoundingClientRect(), stage)) out.push(`${tag.textContent} 이름표가 무대 밖`);
          }
          return out;
        });
        expect(bad).toEqual([]);
        if (await pages.count()) await shot(page, `${region}-${name}-${i}`);
      }
      await expectNoOverflow(page);
      expect(await brokenImages(page)).toEqual([]);
      await shot(page, `${region}-${name}`);
      await turnMap(page, false);
      expect(await box()).toEqual(before);
      expect(errors).toEqual([]);
    });
  }

  test(`${region}: 스위치로 켜고 끄며, 한 번 누르면 설명, 날기 단추로 난다`, async ({ page }) => {
    const errors = await boot(page, { width: 1280, height: 800 });
    await stand(page, region, placeOf(region, 'route'), { all: true });
    await page.evaluate(() => { window.__pkDebug.getDb().rules.pointCosts.fly = 0; });
    const towns = mapOf(region);
    const here = (await readState(page)).regions[region].stageId;
    const map = await turnMap(page);
    const first = (await page.locator('[data-pk-map-page]').count()) ? towns.find((p) => p.id === 'VERMILION_CITY') : towns[3];
    if (await page.locator('[data-pk-map-page]').count()) await page.locator('[data-pk-map-page]').first().click();
    await map.locator(`[data-pk-map-zone="${first.id}"] .pk-tmap-piece`).first().click();
    await expect(mapWords(page).locator('.pk-map-name')).toHaveText(first.nameKo);
    await expect(mapWords(page).locator('.pk-map-text')).toContainText(first.summaryKo.slice(0, 12));
    expect((await readState(page)).regions[region].stageId).toBe(here); // looked at, not gone to
    await page.keyboard.press('Escape');
    await expect(map).toBeHidden();
    await expect(mark(page)).not.toBeChecked();
    await expect(mapWords(page)).toHaveCount(0);
    await turnMap(page);
    if (await page.locator('[data-pk-map-page]').count()) await page.locator('[data-pk-map-page]').first().click();
    await flyOnMap(page, first.id);
    await expect(page.locator('.pk-header')).toContainText(first.nameKo);
    await expect(mark(page)).not.toBeChecked();
    expect(errors).toEqual([]);
  });
}

test('이야기 중에 켠 지도는 넘기면 먼저 닫히고, 대사는 서 있던 줄에서 이어진다', async ({ page }) => {
  const errors = await boot(page, { width: 390, height: 844 });
  await stand(page, 'sinnoh', placeOf('sinnoh', 'route'), { over: false });
  const talk = page.locator('.pk-dialogue');
  const line = async () => (await readState(page)).regions.sinnoh.stageProgress.dialogueIdx || 0;
  const cut = page.locator('.pk-scene-cut');
  if (await cut.isVisible().catch(() => false)) await cut.click();
  const at = await line();
  const map = await turnMap(page);
  await expect(mapWords(page)).toBeVisible();
  await talk.click({ position: { x: 8, y: 8 } });
  await expect(map).toBeHidden();
  expect(await line()).toBe(at);
  await expect(talk).not.toHaveClass(/is-map/);
  expect(errors).toEqual([]);
});

test('배틀이 시작되면 지도가 걷히고 스위치를 쓸 수 없으며, 끝나면 다시 쓸 수 있다', async ({ page }) => {
  const errors = await boot(page, { width: 390, height: 844 });
  await stand(page, 'sinnoh', placeOf('sinnoh', 'route'));
  const map = await turnMap(page);
  await page.locator('[data-pk-action="wild"]').click();
  await expect(page.locator('.pk-cmd-fight')).toBeEnabled();
  await expect(map).toBeHidden();
  await expect(mark(page)).toBeDisabled();
  await expect(page.locator('.pk-map-switch')).toBeHidden(); // the corner is the weather's
  await page.locator('.pk-cmd-run').click();
  await expect(page.locator('.pk-cmd-run')).toHaveCount(0);
  await expect(mark(page)).toBeEnabled();
  await expect(page.locator('.pk-map-switch')).toBeVisible();
  expect(errors).toEqual([]);
});

test('스위치는 `타운맵`이고 그림의 오른쪽 위 모서리에 있으며, 눌러도 대사가 넘어가지 않는다', async ({ page }) => {
  const errors = await boot(page, { width: 390, height: 844 });
  await stand(page, 'sinnoh', placeOf('sinnoh', 'route'), { over: false });
  await expect(page.locator('.pk-header [data-pk-switch="map"]')).toHaveCount(0);
  await expect(page.locator('.pk-map-switch')).toHaveText('타운맵');
  for (const size of [{ width: 1280, height: 800 }, { width: 390, height: 844 }, { width: 320, height: 640 }, { width: 844, height: 390 }]) {
    await page.setViewportSize(size);
    await expect.poll(() => page.evaluate(() => {
      const [s, o] = ['.pk-map-switch', '.pk-stage'].map((q) => document.querySelector(q).getBoundingClientRect());
      const edge = document.querySelector('.pk-stage');
      return [Math.abs(s.top - o.top - edge.clientTop) <= 1, Math.abs(o.right - s.right - edge.clientLeft) <= 1, s.width < o.width / 3];
    }), `${size.width}`).toEqual([true, true, true]);
    const hit = await mark(page).boundingBox();
    expect(Math.min(hit.width, hit.height), `${size.width}`).toBeGreaterThanOrEqual(38);
  }
  const at = async () => (await readState(page)).regions.sinnoh.stageProgress.dialogueIdx || 0;
  const before = await at();
  await page.locator('.pk-map-switch').click();
  await expect(page.locator('.pk-map-layer .pk-tmap')).toBeVisible();
  await page.locator('.pk-map-switch').click();
  await expect(page.locator('.pk-map-layer')).toBeHidden();
  expect(await at()).toBe(before);
  expect(errors).toEqual([]);
});

test('메뉴에는 타운맵이 없다', async ({ page }) => {
  await boot(page, { width: 390, height: 844 });
  await stand(page, 'sinnoh', placeOf('sinnoh', 'route'));
  await page.locator('.pk-menu-btn').click();
  await expect(page.locator('.pk-start-row').first()).toBeVisible();
  await expect(page.locator('.pk-start-row[data-menu="map"]')).toHaveCount(0);
});
