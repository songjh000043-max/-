/** 재효의 PC: 6×5 박스, 모드 세 개와 머리 색, 끌어 옮기기, 도구 정리, 벽지 없음, 좁은 창. */
import { test, expect } from '@playwright/test';
import { createEmptyRegionState, giveHeldItem, normalizeRegionState, swapHeldItems, takeHeldItem } from '../../public/v2/games/pokemon/engine/state.mjs';

test('도구 옮기기: 알에는 줄 수 없고, 거절되면 도구가 그대로 남는다', () => {
  const rs = createEmptyRegionState('sinnoh');
  const party = [{ key: '445', heldItem: 'leftovers' }, { key: '447', isEgg: true, heldItem: null }, { key: '398', heldItem: null }];
  Object.assign(rs, { party, bag: { 'oran-berry': 1 } });
  const at = (idx) => ({ area: 'party', idx });
  expect(giveHeldItem(rs, at(1), 'oran-berry')).toMatchObject({ ok: false, reason: expect.stringContaining('알') });
  expect(swapHeldItems(rs, at(0), at(1))).toMatchObject({ ok: false, reason: expect.stringContaining('알') });
  expect([rs.bag['oran-berry'], party[0].heldItem, party[1].heldItem]).toEqual([1, 'leftovers', null]);
  expect(swapHeldItems(rs, at(0), at(2)).ok).toBe(true);
  expect(takeHeldItem(rs, at(2)).ok).toBe(true);
  expect(rs.bag.leftovers).toBe(1);
  // Old saves keep their wallpaper number.
  rs.boxMeta = [{ name: '박스 1', wallpaper: 4 }];
  expect(normalizeRegionState(JSON.parse(JSON.stringify(rs))).boxMeta[0].wallpaper).toBe(4);
});

async function open(page, over = {}) {
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async (over) => {
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), {
      store: { key: 'dc-game:pokemon:ptpc-test', set() {} }, points: { balance: () => 50, spend: () => true },
    });
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const debug = window.__pkDebug;
    const save = debug.getState();
    const mk = (key, level, more = {}) => Object.assign(createMon(debug.getDb(), key, level, { shiny: false }), more);
    const ids = debug.getDb().story.stages.map((s) => s.id);
    save.currentRegion = 'sinnoh';
    Object.assign(save.regions.sinnoh, {
      started: true, starterSlug: 'chimchar', starterKey: '390', stageId: 'ch02_route_203',
      completedStages: ids.slice(0, ids.indexOf('ch02_route_203') + 1),
      stageProgress: { dialogueIdx: 100, trainerIdx: 100, bossDone: true, rivalDone: true, afterDialogueIdx: 100 },
      party: [mk('445', 62, { heldItem: 'leftovers' }), mk('398', 50), mk('447', 1, { isEgg: true, eggStepsLeft: 900, eggStepsMax: 2560 })],
      bag: { 'oran-berry': 2, charcoal: 1, potion: 3 },
      ...over,
    });
    save.regions.sinnoh.boxes[0] = [mk('387', 5), mk('396', 6, { heldItem: 'sitrus-berry' }), mk('447', 1, { isEgg: true, eggStepsLeft: 900, eggStepsMax: 2560 }), ...Array(27).fill(null)];
    await debug.setState(save);
  }, over);
  await page.locator('[data-menu="pc"]').first().click();
}
const region = (page) => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
const saved = (page) => page.evaluate(async () => {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('dc-game-pokemon', 1);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    const rows = await new Promise((resolve, reject) => {
      const store = db.transaction(db.objectStoreNames[0], 'readonly').objectStore(db.objectStoreNames[0]);
      const request = store.getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return JSON.stringify(rows);
  } finally {
    db.close();
  }
});
const shot = async (page, name) => {
  if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/${name}.png` });
};
const parts = (page) => {
  const pc = page.locator('[data-pk-modal="pc-box"]');
  return {
    pc,
    panel: pc.locator('.pk-pcx-modal'),
    tool: (id) => pc.locator(`[data-pk-pc="${id}"]`),
    box: (i) => pc.locator(`.pk-pcx-slot[data-pk-slot="${i}"]`),
    party: (i) => pc.locator(`.pk-pcx-pslot[data-pk-idx="${i}"]`),
    bag: (slug) => pc.locator(`[data-pk-pc-item="${slug}"]`),
  };
};
const center = async (node) => {
  const b = await node.boundingBox();
  return [b.x + b.width / 2, b.y + b.height / 2];
};
async function drag(page, from, to) {
  await from.scrollIntoViewIfNeeded();
  await to.scrollIntoViewIfNeeded();
  const [a, b] = [await center(from), await center(to)];
  await page.mouse.move(...a);
  await page.mouse.down();
  await page.mouse.move(...b, { steps: 10 });
  await page.mouse.up();
}

test('6×5 박스, 모드마다 다른 머리 색, 벽지 0건, 신오 PC와 전국 PC', async ({ page }) => {
  const wallpapers = [];
  page.on('request', (r) => /wallpaper/i.test(r.url()) && wallpapers.push(r.url()));
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  const { pc, panel, tool, box, party } = parts(page);
  await expect(pc.locator('.pk-pcx-slot')).toHaveCount(30);
  const grid = await pc.locator('.pk-pcx-grid').evaluate((el) => {
    const cells = [...el.children].map((c) => c.getBoundingClientRect());
    return { cols: new Set(cells.map((c) => Math.round(c.left))).size, rows: new Set(cells.map((c) => Math.round(c.top))).size, order: cells[6].top > cells[5].top && cells[5].left > cells[0].left };
  });
  expect(grid).toEqual({ cols: 6, rows: 5, order: true });
  const columns = await Promise.all(['.pk-pcx-cardslot', '.pk-pcx-main', '.pk-pcx-party'].map(async (q) => (await pc.locator(q).boundingBox()).x));
  expect(columns).toEqual([...columns].sort((a, b) => a - b));

  // The title bar is the common one; the line under the mode row carries the mode's colour.
  const row = panel.locator('.pk-pcx-top');
  for (const [id, color] of [['move', 'rgb(216, 80, 64)'], ['items', 'rgb(216, 152, 40)'], ['multi', 'rgb(40, 152, 216)']]) {
    if (id !== 'move') await tool(id).click();
    await expect(panel).toHaveAttribute('data-pk-pc-tool-mode', id);
    await expect(tool(id)).toHaveAttribute('aria-pressed', 'true');
    await expect(row).toHaveCSS('border-bottom-color', color);
    await shot(page, `pc-mode-${id}`);
  }
  // Escape steps back: mode first, then the window.
  await page.keyboard.press('Escape');
  await expect(panel).toHaveAttribute('data-pk-pc-tool-mode', 'move');
  await expect(pc).toBeVisible();

  await expect(pc.getByText(/벽지|배경/)).toHaveCount(0);
  await expect(pc.locator('[data-pk-pc*="wallpaper"], [class*="wallpaper"]')).toHaveCount(0);

  // An egg never tells what is inside.
  for (const egg of [box(2), party(2)]) {
    await egg.click();
    await expect(egg).toHaveAttribute('aria-label', '알');
    const card = pc.locator('.pk-pcx-card');
    await expect(card).toHaveAttribute('data-pk-egg', '1');
    await expect(card.locator('.pk-pcx-monname')).toHaveText('알');
    await expect(card).not.toContainText(/리오르|격투|Lv\.|♂|♀/);
  }

  await expect(pc.locator('[data-pk-pc-mode]')).toHaveText(['신오 PC', /^전국 PC/]);
  await tool('items').click();
  await pc.locator('[data-pk-pc-mode="bank"]').click();
  await expect(panel).toHaveAttribute('data-pk-pc-tool-mode', 'move');
  await expect(tool('items')).toBeDisabled();
  await expect(tool('multi')).toBeDisabled();
  await expect(pc.locator('.pk-pcx-items')).toBeHidden();
  await expect(pc).toContainText('전국 PC는 아직 잠겨 있어요');
  await pc.locator('[data-pk-pc-mode="region"]').click();
  await expect(tool('items')).toBeEnabled();
  expect(wallpapers).toEqual([]);
});

test('포켓몬 이동: 박스↔파티, ◀▶, 박스 이름, 박스 일람', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  const { pc, tool, box, party } = parts(page);
  const keys = async () => {
    const rs = await region(page);
    return { party: rs.party.map((m) => m.key), box: rs.boxes[0].slice(0, 4).map((m) => m?.key || null) };
  };
  await drag(page, box(0), party(1));
  await expect.poll(keys).toEqual({ party: ['445', '387', '447'], box: ['398', '396', '447', null] });
  await drag(page, party(1), box(3));
  await expect.poll(keys).toEqual({ party: ['445', '447'], box: ['398', '396', '447', '387'] });
  await drag(page, box(0), pc.getByRole('button', { name: '다음 박스' }));
  await expect.poll(async () => (await region(page)).boxes[1][0]?.key).toBe('398');
  await drag(page, box(1), pc.getByRole('button', { name: '이전 박스' }));
  await expect.poll(async () => (await region(page)).boxes[17][0]?.key).toBe('396');
  // The name plate takes a party Pokémon into the open box.
  await drag(page, party(1), pc.locator('.pk-pcx-title'));
  await expect.poll(async () => (await region(page)).boxes[0][0]?.isEgg).toBe(true);
  await tool('boxes').click();
  await expect(tool('boxes')).toHaveText('박스 일람');
  await expect(pc.locator('.pk-pcx-boxcell')).toHaveCount(18);
  await shot(page, 'pc-boxes');
  await drag(page, box(3), pc.locator('.pk-pcx-boxcell[data-pk-box="4"]'));
  await expect.poll(async () => (await region(page)).boxes[4][0]?.key).toBe('387');
});

test('도구 정리: 주기, 옮기기·맞바꾸기, 빼기를 끌기와 누르기로 하고 저장된다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  const { pc, tool, box, party, bag } = parts(page);
  const items = async () => {
    const rs = await region(page);
    return [rs.party[0].heldItem, rs.party[1].heldItem, rs.boxes[0][0].heldItem, rs.boxes[0][1].heldItem].map((v) => v || null);
  };
  await tool('items').click();
  await expect(bag('potion')).toHaveCount(0);
  const faded = (slot) => slot.locator('.pk-pcx-icon').evaluate((el) => Number(getComputedStyle(el).opacity));
  expect(await faded(box(0))).toBeLessThan(0.6);
  expect(await faded(box(1))).toBe(1);

  // Drag: bag → Pokémon, Pokémon → empty-handed Pokémon, exchange, Pokémon → bag.
  await drag(page, bag('oran-berry'), box(0));
  await expect.poll(items).toEqual(['leftovers', null, 'oran-berry', 'sitrus-berry']);
  expect((await region(page)).bag['oran-berry']).toBe(1);
  await drag(page, party(0), party(1));
  await expect.poll(items).toEqual([null, 'leftovers', 'oran-berry', 'sitrus-berry']);
  await drag(page, party(1), box(1));
  await expect.poll(items).toEqual([null, 'sitrus-berry', 'oran-berry', 'leftovers']);
  await drag(page, box(1), pc.locator('.pk-pcx-items'));
  await expect.poll(items).toEqual([null, 'sitrus-berry', 'oran-berry', null]);
  await expect(bag('leftovers')).toBeVisible();
  // The Pokémon themselves stay where they were.
  expect((await region(page)).party.map((m) => m.key)).toEqual(['445', '398', '447']);

  // Tap: item, then where it goes.
  await bag('charcoal').click();
  await expect(tool('item-msg')).toHaveText('목탄을 어디로 옮길까요?');
  await party(0).click();
  await expect.poll(items).toEqual(['charcoal', 'sitrus-berry', 'oran-berry', null]);
  await box(0).click();
  await box(1).click();
  await expect.poll(items).toEqual(['charcoal', 'sitrus-berry', null, 'oran-berry']);
  await party(1).click();
  await tool('item-store').click();
  await expect.poll(items).toEqual(['charcoal', null, null, 'oran-berry']);
  expect((await region(page)).bag['sitrus-berry']).toBe(1);

  // An egg refuses, by drag and by tap, and nothing is lost.
  await drag(page, party(0), party(2));
  await expect(pc.locator('.pk-notice')).toContainText('알에는 도구를 지니게 할 수 없어요.');
  await bag('sitrus-berry').click();
  await box(2).click();
  await expect(pc.locator('.pk-notice')).toContainText('알에는');
  expect(await items()).toEqual(['charcoal', null, null, 'oran-berry']);
  expect((await region(page)).bag['sitrus-berry']).toBe(1);
  // Escape drops the picked-up item before it leaves the mode.
  await page.keyboard.press('Escape');
  await expect(tool('item-msg')).toHaveText('옮길 도구를 선택하세요.');
  await expect(pc.locator('.pk-pcx-modal')).toHaveAttribute('data-pk-pc-tool-mode', 'items');
  await shot(page, 'pc-items-after');
  await expect.poll(() => saved(page)).toContain('"heldItem":"charcoal"');
});

for (const [width, height] of [[390, 844], [320, 640]]) {
  test(`폰 ${width}: 넘침 0, 박스가 첫 화면에, 손가락으로 끌어 옮기기`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: true });
    const page = await context.newPage();
    await open(page);
    const { pc, tool, box, party, bag } = parts(page);
    const cdp = await context.newCDPSession(page);
    const touchDrag = async (a, b) => {
      const point = (x, y) => [{ x, y }];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(...a) });
      for (let i = 1; i <= 10; i++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(a[0] + ((b[0] - a[0]) * i) / 10, a[1] + ((b[1] - a[1]) * i) / 10) });
        await page.waitForTimeout(16);
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    const noOverflow = async (label) => {
      const over = await pc.evaluate((root) => [document.documentElement.scrollWidth - innerWidth, ...[...root.querySelectorAll('.pk-modal-body, .pk-pcx, .pk-pcx-top, .pk-pcx-grid, .pk-pcx-card')].map((n) => n.scrollWidth - n.clientWidth)]);
      expect(Math.max(...over), label).toBeLessThanOrEqual(0);
    };
    await noOverflow('move');
    const cell = await box(0).boundingBox();
    expect(cell.width).toBeGreaterThanOrEqual(44);
    expect(cell.y + cell.height).toBeLessThan(height);
    await shot(page, `pc-phone-${width}`);

    const top = () => pc.locator('.pk-modal-body').evaluate((el) => el.scrollTop);
    await touchDrag(await center(box(0)), await center(party(1)));
    await expect.poll(async () => (await region(page)).party[1].key).toBe('387');
    expect(await top()).toBe(0);

    await tool('items').tap();
    await noOverflow('items');
    await touchDrag(await center(bag('oran-berry')), await center(party(1)));
    await expect.poll(async () => (await region(page)).party[1].heldItem).toBe('oran-berry');
    await bag('charcoal').tap();
    await box(0).tap();
    await expect.poll(async () => (await region(page)).boxes[0][0].heldItem).toBe('charcoal');
    await shot(page, `pc-phone-items-${width}`);
    await tool('multi').tap();
    await noOverflow('multi');
    await pc.locator('[data-pk-pc-mode="bank"]').tap();
    await noOverflow('bank');
    await context.close();
  });
}

test('폰: 가방 도구 줄은 옆으로 밀면 넘어가고 도구가 집히지 않는다', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const page = await context.newPage();
  await open(page, { bag: { 'oran-berry': 2, 'sitrus-berry': 1, charcoal: 1, leftovers: 1, 'expert-belt': 1, 'mystic-water': 1, magnet: 1, 'lum-berry': 3 } });
  const { pc, tool } = parts(page);
  await tool('items').tap();
  const strip = pc.locator('.pk-pcx-items .pk-pcx-bag');
  const [x, y] = await center(strip);
  const cdp = await context.newCDPSession(page);
  await page.evaluate(() => {
    window.__ghosts = 0;
    new MutationObserver((list) => list.forEach((m) => m.addedNodes.forEach((n) => { if (n.classList?.contains('pk-drag-ghost')) window.__ghosts += 1; })))
      .observe(document.body, { childList: true, subtree: true });
  });
  await page.evaluate(() => {
    window.__touch = [];
    for (const type of ['pointerdown', 'pointermove', 'pointercancel', 'pointerup']) {
      document.addEventListener(type, (e) => window.__touch.push(`${type}@${Math.round(e.timeStamp)}:${Math.round(e.clientX)}`), true);
    }
  });
  // Real touch points: the browser itself decides that this is a scroll (it then sends `pointercancel`).
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= 10; i += 1) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - i * 16, y }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const seen = await page.evaluate(() => window.__touch.join(' '));
  expect(seen).toContain('pointercancel');
  await expect.poll(() => strip.evaluate((el) => el.scrollLeft), { message: seen }).toBeGreaterThan(80);
  expect(await page.evaluate(() => window.__ghosts)).toBe(0);
  await context.close();
});
