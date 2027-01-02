/** A Gym already won: its floor is there at once and everybody on it only talks. And the picture of a floor that fingers, a trackpad and the mouse make larger and move. */
import { test, expect } from '@playwright/test';
import { expectNoOverflow, gameData, openGame, openRegions, patchState, readState } from './games-kit.mjs';

const GYMS = openRegions().flatMap((region) => {
  const boards = gameData(`${region}_gym_puzzles`).gyms;
  return gameData(`${region}_story`).stages.filter((s) => s.type === 'gym').map((stage) => ({ region, stage, def: boards[stage.id] || null }));
});
const folkOf = (stage) => [...stage.trainers, ...(stage.extraTrainers || []), stage.boss];
const gymOf = (id) => GYMS.find((g) => g.stage.id === id);

test('말: 열린 지방의 체육관 트레이너와 관장은 모두 이긴 뒤에 할 말이 따로 있다', () => {
  expect(GYMS.length).toBeGreaterThanOrEqual(40);
  const said = [];
  for (const { region, stage } of GYMS) {
    for (const foe of folkOf(stage)) {
      const at = `${region} ${stage.id} ${foe.id}`;
      expect(foe.talkKo?.trim(), at).toBeTruthy();
      expect([...foe.talkKo].length, `${at} ${foe.talkKo}`).toBeLessThanOrEqual(56);
      expect([foe.intro, foe.outro, foe.rematchLineKo], at).not.toContain(foe.talkKo);
      expect(foe.talkKo, at).not.toMatch(/[{}]|재대결|연습 삼아/);
      said.push(foe.talkKo);
    }
  }
  expect(said.filter((x, i) => said.indexOf(x) !== i)).toEqual([]);
});

/* ---------------- on the stage ---------------- */

const canvas = (page) => page.locator('.pk-gym-canvas');
const act = (page, name) => page.locator(`[data-pk-gym-act="${name}"]`);
const line = (page) => page.locator('.pk-dialogue');
const shot = async (page, name) => { if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/${name}.png` }); };
const regionOf = async (page) => { const save = await readState(page); return save.regions[save.currentRegion]; };
/** All that a visit must leave alone. */
const kept = async (page) => { const rs = await regionOf(page); return JSON.stringify([rs.gymPuzzle, rs.trainerWins, rs.money, rs.party, rs.completedStages, rs.stageProgress, rs.activeBattle, rs.rematch]); };
/** In the town of the Gym `id`, which is won, with everything before it. */
async function inTown(page, id) {
  const { region } = gymOf(id);
  await patchState(page, async (save, [to, stageId]) => {
    save.currentRegion = to;
    save.started = true;
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const db = window.__pkDebug.getDb();
    const { createEmptyRegionState } = await import('/v2/games/pokemon/engine/state.mjs');
    save.regions[to] = { ...createEmptyRegionState(to), ...save.regions[to] };
    Object.assign(save.regions[to], { started: true, party: [createMon(db, '149', 90, { shiny: false })], activeBattle: null, gymPuzzle: { boards: {}, solved: [], skipped: [] }, stageId });
  }, [region, id]);
  await patchState(page, (save, stageId) => {
    const db = window.__pkDebug.getDb();
    const { stages } = db.story;
    const at = stages.findIndex((s) => s.id === stageId);
    const rs = save.regions[save.currentRegion];
    Object.assign(rs, { stageId, currentFlyId: null, completedStages: stages.slice(0, at + 1).map((s) => s.id), stageProgress: { dialogueIdx: 99, trainerIdx: 99, bossDone: true, afterDialogueIdx: 99 } });
    rs.badges = db.rules.badges.map((b) => b.id);
  }, id);
}
const gymButton = (page) => page.locator('.pk-controls-slot button, .pk-hub-card').filter({ hasText: '체육관' }).first();
async function visit(page, id) {
  await inTown(page, id);
  await gymButton(page).click();
  await expect(canvas(page)).toHaveAttribute('data-pk-gym-canvas', id);
}
const pointOf = (page, [x, z]) => canvas(page).evaluate((c, [tx, tz]) => {
  const [ox, oy, k] = c.dataset.pkCorner.split(',').map(Number);
  const box = c.getBoundingClientRect();
  return [box.x + ((ox + (tx * 16 + 8) * k) * box.width) / c.width, box.y + ((oy + (tz * 16 + 8) * k) * box.height) / c.height];
}, [x, z]);
const zoomOf = async (page) => Number(await canvas(page).getAttribute('data-pk-zoom'));
const at = (page) => canvas(page).getAttribute('data-pk-at');
const resting = async (page) => { for (const name of ['data-pk-walk', 'data-pk-pan']) await expect(canvas(page)).toHaveAttribute(name, ''); };
/** One notch of the wheel over `[x, y]` and the picture after it; true = the page does not get it. */
const wheel = (page, [clientX, clientY], init) => canvas(page).evaluate(async (c, [x, y, more]) => {
  const ev = new WheelEvent('wheel', { clientX: x, clientY: y, bubbles: true, cancelable: true, ...more });
  c.dispatchEvent(ev);
  await new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); });
  return ev.defaultPrevented;
}, [clientX, clientY, init]);
const middle = async (page) => { const b = await canvas(page).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };

const PUZZLE = GYMS.filter((g) => g.def);
const PLAIN = GYMS.filter((g) => !g.def);

test('이긴 체육관: 퍼즐이 있으면 들어가자마자 그 판이고, 관장은 말만 한다 (다섯 지방 모두)', async ({ page }) => {
  test.setTimeout(240000);
  await openGame(page);
  for (const { stage } of PUZZLE) {
    await visit(page, stage.id);
    await expect(page.locator('.pk-modal-backdrop'), stage.id).toHaveCount(0);
    await expect(page.locator('.pk-gym-tools button').last(), stage.id).toHaveText('나가기');
    await expect(page.locator('.pk-map-switch'), stage.id).toBeHidden(); // every corner of the floor can be tapped
    await expect(act(page, 'skip'), stage.id).toHaveCount(0);
    await expect(page.locator('.game-host'), stage.id).not.toContainText(/연습|재대결|다시 풀어|가까이 보기|전체 보기/);
    const before = await kept(page);
    await act(page, 'leave').click();
    await expect(canvas(page), stage.id).toHaveCount(0);
    await expect(page.locator('.pk-map-switch'), stage.id).toBeVisible();
    await expect(gymButton(page), stage.id).toHaveAttribute('data-pk-tip', `관장 ${stage.boss.nameKo}`);
    expect(await kept(page), stage.id).toBe(before);
  }
  await expect(page.locator('.game-host')).toContainText('500 P');
});

test('퍼즐 없는 체육관: 관장이 무대에 나와 한마디 하고 마을로 돌아간다', async ({ page }) => {
  test.setTimeout(120000);
  await openGame(page);
  expect(PLAIN.length).toBeGreaterThan(0);
  for (const [i, { stage }] of PLAIN.entries()) {
    await page.setViewportSize(i % 2 ? { width: 390, height: 844 } : { width: 1280, height: 800 });
    await inTown(page, stage.id);
    const before = await kept(page);
    const town = await line(page).textContent();
    await page.evaluate(() => { window.__pkFastAnim = false; });
    await gymButton(page).click();
    await expect(line(page), stage.id).toContainText(stage.boss.talkKo.slice(0, 24));
    await expect(page.locator('.pk-modal-backdrop'), stage.id).toHaveCount(0);
    await shot(page, `greet-${stage.id}`);
    await expect.poll(() => line(page).textContent(), { timeout: 15000, message: stage.id }).toBe(town);
    await page.evaluate(() => { window.__pkFastAnim = true; });
    await expect(gymButton(page), stage.id).toBeVisible();
    expect(await kept(page), stage.id).toBe(before);
  }
});

test('화면: 가장 긴 말도 대사 창을 넘치지 않는다', async ({ page }) => {
  await openGame(page);
  await visit(page, ROSE);
  const lines = PUZZLE.flatMap(({ stage, def }) => [
    ...folkOf(stage).map((p) => `${p.nameKo}: “${p.talkKo}”`),
    ...(def.partner ? [[stage.trainers.at(-1), stage.boss].map((p) => `${p.nameKo}: “${p.talkKo}”`).join('\n')] : []),
  ]);
  for (const [width, height] of [[1280, 800], [390, 844], [320, 640]]) {
    await page.setViewportSize({ width, height });
    const over = await page.evaluate((all) => {
      const box = document.querySelector('.pk-dialogue');
      const text = box.querySelector('.pk-dialogue-text');
      const was = text.textContent;
      const bad = all.filter((t) => { text.textContent = t; const [a, b] = [text.getBoundingClientRect(), box.getBoundingClientRect()]; return a.top < b.top || a.bottom > b.bottom || a.right > b.right || text.scrollHeight > text.clientHeight + 1; });
      text.textContent = was;
      return bad;
    }, lines);
    expect(over, `${width}`).toEqual([]);
  }
});

const ROSE = 'kt07_celadon_gym';

test('이긴 체육관: 싸운 적 없는 트레이너도 다가가면 말만 하고, 몇 번이고 그렇다', async ({ page }) => {
  await openGame(page);
  await visit(page, ROSE);
  const before = await kept(page);
  const [{ id, nameKo, talkKo }] = gymOf(ROSE).stage.trainers;
  const spot = gymOf(ROSE).def.trainers.find((t) => t.id === id);
  await page.mouse.click(...await pointOf(page, [spot.x, spot.z]));
  await expect(line(page)).toContainText(talkKo);
  await resting(page);
  await expect(line(page)).toContainText(nameKo);
  await shot(page, 'trainer-talks');
  await act(page, 'reset').click();
  await expect(line(page)).not.toContainText(talkKo);
  await page.mouse.click(...await pointOf(page, [spot.x, spot.z]));
  await expect(line(page)).toContainText(talkKo);
  await expect(canvas(page)).toBeVisible();
  expect(await kept(page)).toBe(before);
});

test('트랙패드: 오므리고 벌리면 손가락 밑을 두고 부드럽게 커지고, 커진 채로도 누른 칸으로 걷고, 화면은 따라간다', async ({ page }) => {
  await openGame(page);
  await visit(page, ROSE);
  await page.setViewportSize({ width: 1280, height: 800 });
  // The picture has the size of the new window once it stays the same from one look to the next.
  let seen = 0;
  await expect.poll(async () => { const was = seen; seen = await zoomOf(page); return seen === was; }, { intervals: [150] }).toBe(true);
  const whole = await zoomOf(page);
  await expect(canvas(page)).toHaveAttribute('data-pk-view', 'all');
  await shot(page, 'desktop-whole');
  const mid = await middle(page);
  // The whole floor: a plain scroll is the page's.
  expect(await wheel(page, mid, { deltaY: 60 })).toBe(false);
  // A pinch goes up in small steps, and the page never gets it.
  const [px, pz] = (await at(page)).split(',').map(Number);
  const [fx, fy] = await pointOf(page, [px, pz]);
  const focus = [fx, fy - 40];
  const under = (p) => canvas(page).evaluate((c, [x, y]) => { const [ox, oy, k] = c.dataset.pkCorner.split(',').map(Number); const b = c.getBoundingClientRect(); return [(((x - b.x) * c.width) / b.width - ox) / k, (((y - b.y) * c.height) / b.height - oy) / k]; }, p);
  const sizes = [whole];
  let last = null;
  for (let i = 0; i < 12; i += 1) {
    expect(await wheel(page, focus, { deltaY: -8, ctrlKey: true })).toBe(true);
    sizes.push(await zoomOf(page));
    last = await under(focus);
  }
  for (let i = 1; i < sizes.length; i += 1) expect(sizes[i] / sizes[i - 1], `${i}: ${sizes}`).toBeGreaterThanOrEqual(1);
  for (let i = 1; i < sizes.length; i += 1) expect(sizes[i] / sizes[i - 1], `${i}: ${sizes}`).toBeLessThan(1.12);
  expect(sizes.at(-1)).toBeGreaterThan(whole * 1.5);
  await wheel(page, focus, { deltaY: -4, ctrlKey: true });
  const now = await under(focus);
  for (const i of [0, 1]) expect(Math.abs(now[i] - last[i]), `${last} → ${now}`).toBeLessThan(1.5);
  expect(await page.evaluate(() => visualViewport.scale)).toBe(1);
  // Close by the scroll moves the view, up to the edge of the floor; then it is the page's again.
  const corner = () => canvas(page).getAttribute('data-pk-corner');
  const was = await corner();
  expect(await wheel(page, mid, { deltaY: -40 })).toBe(true);
  expect(await corner()).not.toBe(was);
  for (let i = 0; i < 60; i += 1) await wheel(page, mid, { deltaY: -120 });
  const edge = await corner();
  await page.waitForTimeout(320);
  expect(await wheel(page, mid, { deltaY: -120 })).toBe(false);
  expect(await corner()).toBe(edge);
  // Whoever walks is followed.
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('ArrowUp');
  await resting(page);
  const box = await canvas(page).boundingBox();
  const spot = (await at(page)).split(',').map(Number);
  const [hx, hy] = await pointOf(page, spot);
  expect([hx > box.x, hx < box.x + box.width, hy > box.y, hy < box.y + box.height]).toEqual([true, true, true, true]);
  // All the way out it is the whole floor again.
  for (let i = 0; i < 20; i += 1) await wheel(page, mid, { deltaY: 30, ctrlKey: true });
  await expect(canvas(page)).toHaveAttribute('data-pk-view', 'all');
  expect(await zoomOf(page)).toBeCloseTo(whole, 2);
  // And in it stops.
  for (let i = 0; i < 30; i += 1) await wheel(page, mid, { deltaY: -30, ctrlKey: true });
  const most = await zoomOf(page);
  await wheel(page, mid, { deltaY: -30, ctrlKey: true });
  expect(await zoomOf(page)).toBe(most);
  await shot(page, 'desktop-zoomed');
});

test('마우스: 커진 그림은 끌어서 옮기고, 끈 것은 누른 것이 아니다', async ({ page }) => {
  await openGame(page);
  await visit(page, ROSE);
  const start = await at(page);
  const [px, pz] = start.split(',').map(Number);
  const here = await pointOf(page, [px, pz]);
  for (let i = 0; i < 8; i += 1) await wheel(page, here, { deltaY: -30, ctrlKey: true });
  const corner = async () => (await canvas(page).getAttribute('data-pk-corner')).split(',').map(Number);
  const before = await corner();
  const [mx, my] = await middle(page);
  await page.mouse.move(mx, my);
  await page.mouse.down();
  await page.mouse.move(mx, my + 20, { steps: 4 });
  await page.mouse.move(mx, my + 80, { steps: 8 });
  await page.mouse.up();
  await resting(page);
  const after = await corner();
  expect(after[1]).toBeGreaterThan(before[1]);
  expect(await at(page)).toBe(start);
  // A tap on the tile beside the player, wherever the picture stands now, goes there.
  await wheel(page, [mx, my], { deltaY: 300 });
  await resting(page);
  await page.mouse.click(...await pointOf(page, [px, pz - 1]));
  await expect.poll(() => at(page)).not.toBe(start);
});

test('손가락: 두 손가락으로 벌리면 커지고, 그동안 걷지 않으며, 전체 보기에서 한 손가락은 페이지의 것이다', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 2 });
  const page = await context.newPage();
  await openGame(page);
  await visit(page, ROSE);
  const cdp = await context.newCDPSession(page);
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  const frame = () => page.evaluate(() => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); }));
  const start = await at(page);
  const whole = await zoomOf(page);
  await expect(canvas(page)).toHaveCSS('touch-action', 'pan-x pan-y');
  await shot(page, 'phone-whole');
  const [mx, my] = await middle(page);
  await touch('touchStart', [[mx - 20, my], [mx + 20, my]]);
  const sizes = [whole];
  for (let d = 24; d <= 72; d += 6) {
    await touch('touchMove', [[mx - d, my], [mx + d, my]]);
    await frame();
    sizes.push(await zoomOf(page));
  }
  await touch('touchEnd', []);
  await frame();
  for (let i = 1; i < sizes.length; i += 1) expect(sizes[i], `${sizes}`).toBeGreaterThanOrEqual(sizes[i - 1]);
  expect(sizes.at(-1)).toBeGreaterThan(whole * 1.5);
  expect(await page.evaluate(() => visualViewport.scale)).toBe(1);
  await page.waitForTimeout(350);
  expect(await at(page)).toBe(start);
  await shot(page, 'phone-zoomed');
  // One finger moves the picture now.
  await expect(canvas(page)).not.toHaveCSS('touch-action', 'pan-x pan-y');
  const before = await canvas(page).getAttribute('data-pk-corner');
  await touch('touchStart', [[mx, my]]);
  for (let d = 10; d <= 60; d += 10) { await touch('touchMove', [[mx + d, my + d]]); await frame(); }
  await touch('touchEnd', []);
  await resting(page);
  expect(await canvas(page).getAttribute('data-pk-corner')).not.toBe(before);
  expect(await at(page)).toBe(start);
  // A tap walks.
  await touch('touchStart', [[mx - 72, my], [mx + 72, my]]);
  for (let d = 66; d >= 12; d -= 6) { await touch('touchMove', [[mx - d, my], [mx + d, my]]); await frame(); }
  await touch('touchEnd', []);
  await expect(canvas(page)).toHaveAttribute('data-pk-view', 'all');
  expect(await zoomOf(page)).toBeCloseTo(whole, 2);
  const [px, pz] = start.split(',').map(Number);
  await page.touchscreen.tap(...await pointOf(page, [px, pz - 1]));
  await expect.poll(() => at(page)).not.toBe(start);
  await expectNoOverflow(page);
  await context.close();
});

test('나갔다 다시 들어오면 새 그림이고, 옛 그림은 아무것도 듣지 않는다', async ({ page }) => {
  await openGame(page);
  await visit(page, ROSE);
  const old = await canvas(page).elementHandle();
  await act(page, 'leave').click();
  await expect(canvas(page)).toHaveCount(0);
  await gymButton(page).click();
  await expect(canvas(page)).toBeVisible();
  expect(await old.evaluate((c) => { const ev = new WheelEvent('wheel', { deltaY: -30, ctrlKey: true, cancelable: true }); c.dispatchEvent(ev); return ev.defaultPrevented; })).toBe(false);
});
