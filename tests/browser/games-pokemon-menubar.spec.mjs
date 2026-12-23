// 메뉴 창의 제목·× 바 통일, Pt 도감, 스프레이 스위치, 서 있는 트레이너의 대사.
import { test, expect } from '@playwright/test';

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

const MENUS = ['map', 'bag', 'party', 'pc', 'pokedex', 'cards', 'regions'];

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
    expect(g.errors).toEqual([]);
  });
}

test('스프레이 스위치: 켜면 하나 쓰고, 끄면 남은 수를 두었다가, 다시 켜면 그대로 이어 쓴다', async ({ page }) => {
  const g = await open(page, { width: 390, height: 844 });
  const spray = page.getByRole('switch', { name: '스프레이' });
  const line = page.locator('.pk-dialogue-text');
  await page.evaluate(() => window.__road('ch01_route_202', {}, { bag: { 'super-repel': 1 } }));
  await expect(spray).toHaveAttribute('aria-checked', 'false');
  await spray.click();
  await expect(spray).toHaveAttribute('aria-checked', 'true');
  await expect(spray).toContainText('트레이너 2명 남음');
  // 바로 만난 트레이너가 자기 대사를 한다
  await expect(line).toHaveText('눈이 마주쳤으니 승부다!');
  expect((await g.region()).bag['super-repel'] || 0).toBe(0);
  await spray.click();
  await expect(spray).toHaveAttribute('aria-checked', 'false');
  await expect(spray).toContainText('트레이너 2명 남겨 둠');
  await expect(page.locator('[data-pk-action="wild"]')).toContainText('야생 포켓몬 찾기');
  await spray.click();
  await expect(spray).toHaveAttribute('aria-checked', 'true');
  const rs = await g.region();
  expect([rs.repelRemaining, rs.repelActiveType, rs.repelHeld]).toEqual([2, 'super-repel', undefined]);
  expect(g.errors).toEqual([]);
});

test('개발자 모드: 스프레이 스위치가 야생 차단을 켜고 끄며, 서 있는 트레이너는 자기 대사를 한다', async ({ page }) => {
  const g = await open(page, { admin: true });
  const spray = page.getByRole('switch', { name: '스프레이' });
  await page.evaluate(() => window.__road('bz_route_230', {}, { devNoWild: false }));
  await expect(spray).toHaveAttribute('aria-checked', 'false');
  const cans = (await g.region()).bag.repel;
  await spray.click();
  await expect(spray).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('.pk-dialogue-text')).toHaveText(await page.evaluate(() => window.__pkDebug.getDb().story.stages.find((x) => x.id === 'bz_route_230').trainers[0].intro));
  await expect(page.locator('.pk-stage')).not.toContainText('야생 차단이 켜져');
  expect((await g.region()).devNoWild).toBe(true);
  expect((await g.region()).bag.repel).toBe(cans);
  await spray.click();
  await expect(spray).toHaveAttribute('aria-checked', 'false');
  expect((await g.region()).devNoWild).toBe(false);
  expect(g.errors).toEqual([]);
});

test('도로마다 만나는 트레이너는 저장된 자기 대사를 한다', async ({ page }) => {
  const g = await open(page);
  const wrong = await page.evaluate(async () => {
    const out = [];
    const road = window.__pkDebug.getDb().story.stages.filter((s) => ['route', 'cave', 'dungeon'].includes(s.type) && s.trainers?.length);
    for (const stage of road) {
      for (const [i, tr] of stage.trainers.entries()) {
        // Talks before this trainer (a rival at the entrance, a grunt's scene) are over.
        const scenes = Object.fromEntries(Object.keys(stage.scenes || {}).map((id) => [id, 99]));
        await window.__road(stage.id, { trainerIdx: i, wildSteps: 100, rivalDone: Boolean(stage.rivalFirst), scenes }, { repelRemaining: 1, repelActiveType: 'repel' });
        const text = document.querySelector('.pk-dialogue-text')?.textContent;
        // A trainer without lines of its own is reported by id.
        if (!tr.intro) out.push(tr.id);
        else if (text !== tr.intro) out.push([stage.id, tr.nameKo, text]);
      }
    }
    return [road.length > 10, out];
  });
  expect(wrong).toEqual([true, []]);
  expect(g.errors).toEqual([]);
});
