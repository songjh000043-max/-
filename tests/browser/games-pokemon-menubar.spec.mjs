// 메뉴 창의 제목·× 바 통일, Pt 도감, 스프레이 스위치, 서 있는 트레이너의 대사.
import { test, expect } from '@playwright/test';
import { openFromMenu } from './games-kit.mjs';

test.use({ actionTimeout: 8000 });

async function open(page, { width = 1280, height = 800, theme = 'light', admin = false } = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewportSize({ width, height });
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.addStyleTag({ content: '*{transition:none!important}' });
  await page.evaluate(async ({ theme, admin }) => {
    document.documentElement.dataset.theme = theme;
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('../main.mjs');
    const { createMon } = await import('../engine/pokemon.mjs');
    await mount(document.querySelector('.game-host'), {
      user: { email: 'tester', isAdmin: admin },
      store: { key: 'dc-game:pokemon:menubar-test', set() {} }, points: { balance: () => 50, spend: () => true },
    });
    const debug = window.__pkDebug, db = debug.getDb();
    window.__road = async (stageId, progress, extra = {}) => {
      const save = debug.getState();
      save.currentRegion = 'sinnoh';
      save.devMode = admin;
      const ids = db.story.stages.map((s) => s.id);
      const rs = save.regions.sinnoh;
      delete rs.repelHeld;
      Object.assign(rs, {
        started: true, stageId, completedStages: ids.slice(0, ids.indexOf(stageId)), activeBattle: null, badges: [], hms: [],
        repelRemaining: 0, repelActiveType: null, championCleared: false, bag: { repel: 2 },
        stageProgress: { dialogueIdx: 100, trainerIdx: 0, wildWins: 0, wildSteps: 0, wildNeed: 2, ...progress },
        pokedexSeen: ['387', '388', '390', '396'], pokedexCaught: ['387', '396'],
        party: [createMon(db, '392', 40), createMon(db, '448', 41)], ...extra,
      });
      if (admin) rs.devMode = true;
      await debug.setState(save);
    };
    await window.__road('ch01_route_202', {});
  }, { theme, admin });
  return { errors, region: () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh) };
}

const shot = (page, name) => (process.env.PK_SHOTS_DIR
  ? page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/menubar-${name}.png` }) : null);

const MENUS = ['map', 'bag', 'party', 'pc', 'pokedex', 'cards', 'regions', 'points'];
const menuList = (page) => page.locator('.pk-start-menu');

for (const [width, height, theme] of [[1280, 800, 'light'], [390, 844, 'dark'], [320, 640, 'light']]) {
  test(`${width}px ${theme}: 모든 메뉴와 포켓몬 상세의 제목·× 바가 똑같다`, async ({ page }) => {
    const g = await open(page, { width, height, theme });
    const bar = (root) => root.evaluate((n) => {
      const pick = (e, keys) => Object.fromEntries(keys.map((k) => [k, getComputedStyle(e)[k]]));
      const x = n.querySelector('.pk-close-btn'), b = n.getBoundingClientRect(), xb = x.getBoundingClientRect();
      return {
        height: Math.round(b.height),
        xFromRight: Math.round(b.right - xb.right), xFromTop: Math.round(xb.top - b.top), xSize: [xb.width, xb.height],
        bar: pick(n, ['backgroundColor', 'backgroundImage', 'borderBottomColor', 'borderBottomWidth']),
        title: pick(n.querySelector('.pk-modal-title'), ['color', 'fontSize', 'fontWeight', 'backgroundColor', 'textShadow']),
        x: pick(x, ['color', 'backgroundColor', 'backgroundImage', 'borderColor', 'borderRadius']),
        frame: pick(n.parentElement, ['borderRadius', 'borderTopWidth', 'borderTopColor', 'boxShadow']),
        cut: n.querySelector('.pk-modal-title').scrollWidth > n.querySelector('.pk-modal-title').clientWidth,
      };
    });
    const looks = {};
    for (const id of MENUS) {
      await page.evaluate((m) => window.__pkDebug.openMenu(m), id);
      await page.mouse.move(1, 1);
      looks[id] = await bar(page.locator('.pk-modal-head').first());
      if (id === 'party') {
        await page.locator('.pk-ptc').first().click();
        await page.locator('[data-pk-party-detail]').click();
        await page.mouse.move(1, 1);
        looks.detail = await bar(page.locator('.pk-mdv-head'));
        await page.locator('[data-pk-detail="close"]').click();
      }
      await page.locator('.pk-modal [data-pk-close]').first().click();
      await expect(page.locator('.pk-modal')).toHaveCount(0);
    }
    for (const [id, look] of Object.entries(looks)) expect(look, id).toEqual(looks.map);
    expect(looks.map.cut).toBe(false);
    expect(g.errors).toEqual([]);
  });

  test(`${width}px ${theme}: 도감은 목록·항목이 넘치지 않고, 누른 포켓몬의 정보가 보인다`, async ({ page }) => {
    const g = await open(page, { width, height, theme });
    await page.evaluate(() => window.__pkDebug.openMenu('pokedex'));
    const dex = page.locator('[data-pk-modal="pokedex"]');
    await expect(dex.locator('.pk-dexx-row')).toHaveCount(210);
    await expect(dex.locator('[data-pk-dex-lock]')).toBeVisible();
    await dex.locator('[data-pk-dex-key="387"]').click();
    await expect(dex.locator('[data-pk-dex-key="387"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(dex.locator('.pk-dexx-detail')).toContainText('어린잎포켓몬');
    await expect(dex.locator('.pk-dexx-stat')).toHaveCount(6);
    await shot(page, `dex-${width}`);
    // 진화를 누르면 그 포켓몬으로 (만나기만 한 종은 종족값을 숨긴다)
    await dex.locator('[data-pk-dex-evo="388"]').click();
    await expect(dex.locator('.pk-dexx-name')).toHaveText('수풀부기');
    await expect(dex.locator('.pk-dexx-stat strong').first()).toHaveText('?');
    await dex.getByLabel('도감 검색').fill('찌르꼬');
    await expect(dex.locator('.pk-dexx-row')).toHaveCount(1);
    await dex.getByLabel('도감 검색').fill('');
    await dex.getByRole('button', { name: '포획', exact: true }).click();
    await expect(dex.locator('.pk-dexx-row')).toHaveCount(2);
    const over = await dex.evaluate((n) => [document.documentElement.scrollWidth - innerWidth,
      ...[...n.querySelectorAll('.pk-modal-body, .pk-pt-tools, .pk-dexx, .pk-dexx-list, .pk-dexx-detail, .pk-dexx-facts, .pk-pt-seg button')].map((e) => e.scrollWidth - e.clientWidth)]);
    expect(Math.max(...over)).toBeLessThanOrEqual(0);
    // 못 잡음 = met, not caught: together with 포획 it is everyone met, and nobody unknown is in it.
    const keysOf = async (name) => {
      await dex.getByRole('button', { name, exact: true }).click();
      return dex.locator('.pk-dexx-row').evaluateAll((list) => list.map((n) => n.dataset.pkDexKey));
    };
    const [met, got, missing] = [await keysOf('발견'), await keysOf('포획'), await keysOf('못 잡음')];
    await shot(page, `dex-missing-${width}`);
    expect(missing).toContain('388');
    expect(missing.filter((k) => got.includes(k))).toEqual([]);
    expect([...missing, ...got].sort()).toEqual([...met].sort());
    expect(await dex.locator('.pk-pt-seg button').evaluateAll((list) => list.filter((n) => n.scrollWidth > n.clientWidth || n.getBoundingClientRect().height > 60).map((n) => n.textContent))).toEqual([]);
    expect(g.errors).toEqual([]);
  });
}

test('도감을 도구 쪽에서 닫아도 다음에 그대로 다시 열린다', async ({ page }) => {
  const g = await open(page);
  const dex = page.locator('[data-pk-modal="pokedex"]');
  const openDex = () => openFromMenu(page, 'pokedex');
  await openDex();
  await dex.locator('[data-pk-dex-kind="item"]').click();
  await expect(dex.locator('.pk-modal-title')).toHaveText('도구 도감');
  await dex.locator('[data-pk-close]').click();
  await expect(dex).toHaveCount(0);
  // By way of the PC, as it was reported.
  await openFromMenu(page, 'pc');
  await page.locator('[data-pk-modal="pc-box"] .pk-close-btn').click();
  await openDex();
  await expect(dex.locator('.pk-modal-title')).toHaveText('도구 도감');
  await expect(dex.locator('.pk-modal-sub')).toHaveText(/^모두 \d+종$/);
  await dex.locator('[data-pk-dex-kind="mon"]').click();
  await expect(dex.locator('.pk-dexx-list')).toBeVisible();
  expect(g.errors).toEqual([]);
});

const pressMenuButton = async (page) => {
  const b = await page.locator('.pk-menu-btn').boundingBox();
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
};

test('큰 화면: 열린 창 뒤로 보이는 메뉴 단추를 누르면 한 번에 메뉴로 넘어간다', async ({ page }) => {
  const g = await open(page, { width: 1920, height: 1080 });
  const press = async (id) => {
    if (!await menuList(page).count()) await pressMenuButton(page);
    await expect(menuList(page)).toHaveCount(1);
    await page.locator(`.pk-start-row[data-menu="${id}"]`).click();
  };
  const shown = () => page.evaluate(() => [...document.querySelectorAll('[data-pk-modal]')].map((n) => n.dataset.pkModal).join());
  const name = {};
  for (const id of MENUS) {
    await press(id);
    await expect.poll(shown).not.toBe('');
    name[id] = await shown();
    await page.keyboard.press('Escape');
    await expect.poll(shown).toBe('');
  }
  expect(new Set(Object.values(name)).size).toBe(MENUS.length);
  for (const from of MENUS) for (const to of MENUS) {
    if (from === to) continue;
    await press(from);
    await expect.poll(shown, `${from}`).toBe(name[from]);
    await pressMenuButton(page);
    await expect.poll(shown, `${from}: closed`).toBe('');
    await press(to);
    await expect.poll(shown, `${from} -> ${to}`).toBe(name[to]);
  }
  expect(g.errors).toEqual([]);
});

test('창 바깥을 눌러도 창이 닫히지 않는다: 메뉴, 그 안의 능력치 창, 기술 배우기, 진화', async ({ page }) => {
  const g = await open(page, { width: 1920, height: 1080 });
  const shown = () => page.evaluate(() => [...document.querySelectorAll('[data-pk-modal]')].map((n) => n.dataset.pkModal).join());
  const outside = async () => {
    for (const [x, y] of [[5, 1070], [1900, 300], [960, 1075]]) await page.mouse.click(x, y);
    await page.waitForTimeout(60);
  };
  for (const id of MENUS) {
    await openFromMenu(page, id);
    await expect.poll(shown).not.toBe('');
    const name = await shown();
    await outside();
    expect(await shown(), id).toBe(name);
    await page.keyboard.press('Escape');
    await expect.poll(shown).toBe('');
  }
  // The detail window inside the party stays too; a press on the menu button still leaves for the menu at once.
  await openFromMenu(page, 'party');
  await page.locator('[data-pk-modal="party"] .pk-party-card').first().click();
  await page.locator('[data-pk-modal="party"]').getByRole('button', { name: '능력치를 본다' }).click();
  await expect(page.locator('.pk-pkd-layer')).toBeVisible();
  await outside();
  await expect(page.locator('.pk-pkd-layer')).toBeVisible();
  await pressMenuButton(page);
  await expect(page.locator('.pk-start-row.is-at')).toHaveText('포켓몬');
  expect(await shown()).toBe('');
  await openFromMenu(page, 'pokedex');
  await expect.poll(shown).toBe('pokedex');
  // Escape in an empty search box closes the window like anywhere else in it.
  const search = page.getByLabel('도감 검색');
  await search.fill('모부기');
  await search.press('Escape');
  expect(await shown()).toBe('pokedex');
  await search.fill('');
  await search.press('Escape');
  await expect.poll(shown).toBe('');
  // Windows that wait for an answer: not even the menu button closes them.
  await page.evaluate(async () => {
    const debug = window.__pkDebug, db = debug.getDb();
    const { createMon } = await import('../engine/pokemon.mjs');
    const mon = createMon(db, '390', 8);
    mon.moves = ['scratch', 'leer', 'ember', 'growl'].map((slug) => ({ slug, pp: 5, maxPp: 5 }));
    mon.exp = 900;
    await window.__road('ch01_route_202', {}, { party: [mon, createMon(db, '129', 19)], bag: { 'rare-candy': 2 } });
    debug.openMenu('bag');
  });
  const candy = async (idx) => {
    await page.locator('[data-pk-bag-peek="item:rare-candy"]').click();
    await page.locator('[data-pk-bag-act="use"]').click();
    await page.locator('.pk-target-card').nth(idx).click();
  };
  await candy(1);
  await expect.poll(shown).toBe('evolution');
  await outside();
  await pressMenuButton(page);
  expect(await shown()).toBe('evolution');
  await expect(page.locator('[data-pk-evo="confirm"]')).toBeVisible();
  await page.locator('[data-pk-evo="confirm"]').click();
  await expect.poll(async () => (await g.region()).party[1].key).toBe('130');
  await expect.poll(shown).toBe('bag');
  await page.locator('.pk-target-card').nth(0).click(); // one candy is left: its choice is open again
  await expect.poll(shown).toBe('move-learn');
  await outside();
  await pressMenuButton(page);
  expect(await shown()).toBe('move-learn');
  await expect(page.locator('[data-pk-learn-skip]')).toHaveCount(0);
  await shot(page, 'learn-stays');
  await page.locator('[data-pk-modal="move-learn"] .is-pick').first().click();
  await expect.poll(async () => (await g.region()).party[0].moves[0].slug).toBe('taunt');
  expect(g.errors).toEqual([]);
});

test('메뉴: 원작 순서로 오른쪽에 뜨고, 커서만 색이 있으며, 창을 닫으면 쓰던 자리로 돌아온다', async ({ page }) => {
  const g = await open(page, { width: 390, height: 664 });
  const list = menuList(page);
  const at = page.locator('.pk-start-row.is-at');
  const button = page.locator('.pk-menu-btn');
  // The coloured half of the sheet; both sheets are there.
  const hue = (id) => page.locator(`.pk-start-row[data-menu="${id}"] .pk-start-icon`).evaluate((n) => parseFloat(getComputedStyle(n).backgroundPositionX) < 0);
  await page.evaluate(() => window.__road('ch01_route_202', {}, { playerName: '빛나리' }));
  await expect(page.locator('.pk-start-row')).toHaveCount(0);
  await button.click();
  await expect(page.locator('.pk-start-row')).toHaveText(['도감', '포켓몬', '가방', '빛나리', '타운맵', 'PC', '지방', '포인트 상점', '닫는다']);
  await expect(page.getByRole('button', { name: '트레이너 카드 (빛나리)' })).toBeVisible();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await expect(at).toHaveText('도감');
  expect([await hue('pokedex'), await hue('party')]).toEqual([true, false]);
  const art = await page.evaluate(() => Promise.all(['.pk-start-icon', '.pk-start-menu', '.is-at::after'].map(async (what) => {
    const [css, part] = what.split('::');
    const style = getComputedStyle(document.querySelector(css), part ? `::${part}` : null);
    const img = new Image();
    img.src = (part || css === '.pk-start-menu' ? style.borderImageSource : style.backgroundImage).slice(5, -2);
    await img.decode();
    return `${img.src.split('/').slice(-2).join('/')} ${img.naturalWidth}x${img.naturalHeight}`;
  })));
  expect(art).toEqual(['start_menu/icons.png 64x288', 'hub/standard_field.png 24x24', 'start_menu/cursor.png 92x26']);
  await shot(page, 'start-390');
  // Round and round with the arrows; Escape and X close it.
  await page.keyboard.press('ArrowUp');
  await expect(at).toHaveText('닫는다');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(at).toHaveText('포켓몬');
  expect([await hue('pokedex'), await hue('party')]).toEqual([false, true]);
  await page.keyboard.press('Escape');
  await expect(list).toHaveCount(0);
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await page.keyboard.press('x');
  await expect(list).toHaveCount(1);
  await page.keyboard.press('x');
  await expect(list).toHaveCount(0);
  // The button, a press beside it and the last line close it as well.
  for (const shut of [() => button.click(), () => page.mouse.click(40, 200), () => page.locator('.pk-start-row[data-menu="close"]').click()]) {
    await button.click();
    await expect(list).toHaveCount(1);
    await shut();
    await expect(list).toHaveCount(0);
  }
  // Back from a window: the menu again, on the same command.
  await openFromMenu(page, 'bag');
  await expect(page.locator('[data-pk-modal="bag"]')).toBeVisible();
  await expect(list).toHaveCount(0);
  await page.locator('[data-pk-modal="bag"] .pk-close-btn').click();
  await expect(at).toHaveText('가방');
  await page.keyboard.press('Escape');
  // A window opened elsewhere closes to where the player stands.
  await page.evaluate(() => window.__pkDebug.openMenu('party'));
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-pk-modal]')).toHaveCount(0);
  await page.waitForTimeout(50);
  await expect(list).toHaveCount(0);
  // All of it is within the window, whatever its size, and every line is a thumb high.
  for (const [width, height, row] of [[1280, 800, 48], [391, 700, 48], [320, 568, 48], [844, 390, 32]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(80);
    await button.click();
    const fit = await list.evaluate((n) => {
      const r = n.getBoundingClientRect();
      return { in: r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight, scrolls: getComputedStyle(n).overflowY !== 'visible' || n.lastElementChild.getBoundingClientRect().bottom > r.bottom,
        rows: [...n.children].map((b) => Math.round(b.getBoundingClientRect().height)), cut: [...n.querySelectorAll('.pk-ptp-what')].filter((s) => s.scrollWidth > s.clientWidth).length };
    });
    expect(fit, `${width}×${height}`).toEqual({ in: true, scrolls: false, rows: Array(9).fill(row), cut: 0 });
    await shot(page, `start-${width}`);
    await page.keyboard.press('Escape');
  }
  expect(g.errors).toEqual([]);
});

test('트레이너가 기다리는 건물 앞에서도 시설 단추가 모두 열리고, 두 번 눌러도 열린 창이 남는다', async ({ page }) => {
  const g = await open(page);
  const board = page.locator('.pk-controls-slot');
  const shown = () => page.evaluate(() => document.querySelector('[data-pk-modal]')?.dataset.pkModal || '');
  for (const at of ['ch03_jubilife_galactic', 'ch08_celestic_town']) {
    await page.evaluate((at) => window.__road(at, {}), at);
    await expect(board).toContainText('모험하기');
    const people = board.locator('[data-pk-facility="people"]');
    const box = await people.boundingBox();
    await page.mouse.click(box.x + 20, box.y + 8);
    await expect.poll(shown, at).not.toBe('');
    await page.waitForTimeout(160);
    await page.mouse.click(box.x + 20, box.y + 8);
    await page.waitForTimeout(60);
    expect(await shown(), at).not.toBe('');
    await page.keyboard.press('Escape');
    await expect.poll(shown).toBe('');
  }
  expect(g.errors).toEqual([]);
});

test('스프레이 스위치: 켜면 하나 쓰고, 끄면 남은 수를 두었다가, 다시 켜면 그대로 이어 쓴다', async ({ page }) => {
  const g = await open(page, { width: 390, height: 844 });
  const spray = page.getByRole('switch', { name: '스프레이' });
  const line = page.locator('.pk-dialogue-text');
  await page.evaluate(() => window.__road('ch01_route_202', {}, { bag: { 'super-repel': 1 } }));
  await expect(spray).toHaveAttribute('aria-checked', 'false');
  await spray.click();
  await expect(spray).toHaveAttribute('aria-checked', 'true');
  await expect(spray).toContainText('2명 동안');
  // 아직 아무도 만나지 않았다: 트레이너는 `모험하기`를 눌러야 나온다
  await expect(line).not.toHaveText('눈이 마주쳤으니 승부다!');
  expect((await g.region()).bag['super-repel'] || 0).toBe(0);
  await spray.click();
  await expect(spray).toHaveAttribute('aria-checked', 'false');
  await expect(spray).toContainText('2명 남겨 둠');
  await expect(page.locator('[data-pk-action="wild"]')).toContainText('모험하기');
  await spray.click();
  await expect(spray).toHaveAttribute('aria-checked', 'true');
  const rs = await g.region();
  expect([rs.repelRemaining, rs.repelActiveType, rs.repelHeld]).toEqual([2, 'super-repel', undefined]);
  expect(g.errors).toEqual([]);
});

test('스프레이 고르기: 마지막에 쓴 종류가 맨 위에 온다', async ({ page }) => {
  const g = await open(page, { width: 390, height: 844 });
  await page.evaluate(() => window.__road('ch01_route_202', {}, { bag: { repel: 3, 'super-repel': 3, 'max-repel': 3 }, lastRepel: undefined }));
  const spray = page.getByRole('switch', { name: '스프레이' });
  const rows = () => page.locator('[data-pk-spray]').evaluateAll((list) => list.map((n) => n.dataset.pkSpray));
  await spray.click();
  await expect(page.locator('[data-pk-spray]')).toHaveCount(3);
  expect(await rows()).toEqual(['repel', 'super-repel', 'max-repel']);
  await page.locator('[data-pk-spray="super-repel"]').click();
  await expect(spray).toHaveAttribute('aria-checked', 'true');
  await page.evaluate(async () => {
    const save = window.__pkDebug.getState();
    Object.assign(save.regions.sinnoh, { repelRemaining: 0, repelActiveType: null }); // used up on the road
    await window.__pkDebug.setState(save);
  });
  await spray.click();
  await expect(page.locator('[data-pk-spray]')).toHaveCount(3);
  expect(await rows()).toEqual(['super-repel', 'repel', 'max-repel']);
  await shot(page, 'spray-last');
  expect(g.errors).toEqual([]);
});

test('스프레이가 켜져 있으면 다 이긴 길에서도 야생이 나오지 않고, 끄면 나온다', async ({ page }) => {
  const g = await open(page, { width: 390, height: 844 });
  await page.evaluate(() => window.__road('ch01_route_202', { trainerIdx: 99, afterDialogueIdx: 99 }, { completedStages: ['ch01_route_202'], repelRemaining: 2, repelActiveType: 'super-repel' }));
  const spray = page.getByRole('switch', { name: '스프레이' });
  const go = page.locator('[data-pk-action="wild"]');
  await expect(spray).toContainText('2명 동안');
  // Nobody is left to meet: the place says so before the button is pressed.
  await expect(go).toContainText('스프레이가 켜져 있어요');
  await expect(page.locator('.pk-root')).toContainText('스프레이가 켜져 있어요! 만날 트레이너가 더 없으니');
  await shot(page, 'spray-idle');
  for (let i = 0; i < 3; i += 1) {
    await go.click();
    await expect(page.locator('.pk-alert').filter({ hasText: '스프레이를 꺼 주세요' })).toBeVisible();
    expect((await g.region()).activeBattle).toBeFalsy();
  }
  await spray.click();
  await expect(spray).toContainText('2명 남겨 둠');
  await expect(go).not.toContainText('스프레이');
  await expect(page.locator('.pk-root')).not.toContainText('스프레이가 켜져 있어요');
  await go.click();
  await expect.poll(async () => (await g.region()).activeBattle?.kind).toBe('wild');
  expect(g.errors).toEqual([]);
});

test('스프레이가 다 떨어지면 가방에 있는 종류를 모두 보여 주고, 고르면 바로 켜진다', async ({ page }) => {
  const g = await open(page, { width: 390, height: 844 });
  const spray = page.getByRole('switch', { name: '스프레이' });
  const go = page.locator('[data-pk-action="wild"]');
  const say = page.locator('[data-pk-spray-msg]');
  // One trainer beaten with the last of a `repel`; `bag` = what else there is.
  const runOut = async (bag) => {
    await page.evaluate((bag) => window.__road('ch01_route_202', {}, { bag, repelRemaining: 1, repelActiveType: 'repel' }), bag);
    await page.evaluate(() => { for (const m of window.__pkDebug.getState().regions.sinnoh.party) m.level = 100; });
    await go.click();
    await page.locator('.pk-stage.is-battle').waitFor();
    for (let i = 0; i < 12 && (await g.region()).activeBattle; i += 1) {
      const fight = page.locator('.pk-controls-slot .pk-cmd-fight');
      await expect.poll(async () => await fight.isEnabled().catch(() => false) || !(await g.region()).activeBattle).toBe(true);
      if (!(await g.region()).activeBattle) break;
      await fight.click();
      await page.locator('.pk-move-btn').first().click();
      await page.waitForTimeout(150);
    }
  };
  await runOut({ 'super-repel': 2, 'max-repel': 1 }); // none of the same kind
  await expect(say).toHaveText(['스프레이의 효과가 떨어졌다!', '어느 것을 또 쓰시겠습니까?']);
  await expect(page.locator('[data-pk-spray]')).toHaveCount(2);
  await shot(page, 'spray-out');
  await page.locator('[data-pk-spray="max-repel"]').click();
  await expect(spray).toHaveAttribute('aria-checked', 'true');
  await expect(spray).toContainText('3명 동안');

  await runOut({ 'super-repel': 1 }); // one other kind: 예 / 아니오
  await expect(page.locator('[data-pk-spray-left]')).toHaveText('실버스프레이 ×1 남음');
  await page.locator('[data-pk-spray-answer="no"]').click();
  await expect(spray).toHaveAttribute('aria-checked', 'false');
  expect((await g.region()).bag['super-repel']).toBe(1);

  await runOut({ 'super-repel': 1, repel: 1 });
  await page.locator('[data-pk-spray-answer="no"]').click(); // none of them
  await expect(spray).toHaveAttribute('aria-checked', 'false');
  await runOut({});
  await expect(page.locator('.pk-evt-line')).toContainText('이제 야생 포켓몬도 나와요.');
  expect(g.errors).toEqual([]);
});

test('개발자 모드: 스프레이 스위치가 야생 차단을 켜고 끈다', async ({ page }) => {
  const g = await open(page, { admin: true });
  const spray = page.getByRole('switch', { name: '스프레이' });
  await page.evaluate(() => window.__road('bz_route_230', {}, { devNoWild: false }));
  await expect(spray).toHaveAttribute('aria-checked', 'false');
  const cans = (await g.region()).bag.repel;
  await spray.click();
  await expect(spray).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('.pk-stage')).not.toContainText('야생 차단이 켜져');
  expect((await g.region()).devNoWild).toBe(true);
  expect((await g.region()).bag.repel).toBe(cans);
  await spray.click();
  await expect(spray).toHaveAttribute('aria-checked', 'false');
  expect((await g.region()).devNoWild).toBe(false);
  expect(g.errors).toEqual([]);
});

test('도로의 트레이너는 모두 자기 대사가 있고, 모험하기를 눌러 만나면 그 말로 시작한다', async ({ page }) => {
  const g = await open(page);
  const [roads, silent] = await page.evaluate(() => {
    const road = window.__pkDebug.getDb().story.stages.filter((s) => ['route', 'cave', 'dungeon'].includes(s.type) && s.trainers?.length);
    return [road.length, road.flatMap((s) => s.trainers).filter((tr) => !tr.intro).map((tr) => tr.id)];
  });
  expect(roads).toBeGreaterThan(10);
  expect(silent).toEqual([]);
  for (const [id, trainerIdx] of [['ch01_route_202', 1], ['bz_route_230', 0], ['ch16_victory_road', 3]]) {
    await open(page); // a fresh game: the battle before is still telling its first lines
    const intro = await page.evaluate(async ([road, idx]) => {
      window.__pkFastAnim = true;
      const stage = window.__pkDebug.getDb().story.stages.find((s) => s.id === road);
      const scenes = Object.fromEntries(Object.keys(stage.scenes || {}).map((x) => [x, 99]));
      await window.__road(road, { trainerIdx: idx, wildSteps: 100, rivalDone: Boolean(stage.rivalFirst), scenes }, { repelRemaining: 1, repelActiveType: 'repel' });
      window.__pkFastAnim = false;
      return stage.trainers[idx].intro;
    }, [id, trainerIdx]);
    await expect(page.locator('.pk-dialogue-text')).not.toHaveText(intro);
    await page.locator('[data-pk-action="wild"]').click();
    await expect(page.locator('.pk-dialogue-text')).toHaveText(intro);
  }
  expect(g.errors).toEqual([]);
});
