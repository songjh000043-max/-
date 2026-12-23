// 본가 Pt 화면 v2: 도감·트레이너 카드·지방 허브가 원본 그림으로 뜨고, 넘침·깨진 그림·예전 문구가 없다.
import { test, expect } from '@playwright/test';

test.use({ actionTimeout: 8000 });

async function open(page, { width, height, theme }) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  await page.setViewportSize({ width, height });
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.addStyleTag({ content: '*{transition:none!important}' });
  await page.evaluate(async (theme) => {
    document.documentElement.dataset.theme = theme;
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('../main.mjs');
    const { createMon } = await import('../engine/pokemon.mjs');
    await mount(document.querySelector('.game-host'), {
      user: { email: 'tester' }, store: { key: 'dc-game:pokemon:ptscreens-test', set() {} },
      points: { balance: () => 50, spend: () => true },
    });
    const debug = window.__pkDebug, db = debug.getDb(), save = debug.getState();
    const ids = db.story.stages.map((s) => s.id);
    save.currentRegion = 'sinnoh';
    Object.assign(save.regions.sinnoh, {
      started: true, stageId: 'ch01_route_202', completedStages: ids.slice(0, ids.indexOf('ch01_route_202')), activeBattle: null,
      badges: db.rules.badges.slice(0, 3).map((b) => b.id), hms: [], money: 12340, bag: { potion: 2 },
      stageProgress: { dialogueIdx: 100, trainerIdx: 0, wildWins: 0, wildSteps: 0, wildNeed: 2 },
      pokedexSeen: ['387', '392', '396'], pokedexCaught: ['387', '392'],
      party: [createMon(db, '392', 40), createMon(db, '448', 41)],
    });
    await debug.setState(save);
  }, theme);
  return errors;
}

// Every picture the screen uses (img and CSS art) has to decode; nothing may be wider than its window.
const inspect = (root) => root.evaluate(async (n) => {
  const urls = new Set([...n.querySelectorAll('img[src]')].map((i) => i.src));
  for (const e of [n, ...n.querySelectorAll('*')]) {
    for (const pseudo of [null, '::before', '::after']) {
      const s = getComputedStyle(e, pseudo);
      for (const v of [s.backgroundImage, s.borderImageSource]) for (const m of v.matchAll(/url\("([^"]+)"\)/g)) urls.add(m[1]);
    }
  }
  const broken = (await Promise.all([...urls].map(async (u) => {
    const i = new Image(); i.src = u;
    return i.decode().then(() => null, () => u);
  }))).filter(Boolean);
  const body = n.querySelector('.pk-modal-body');
  return {
    broken, art: [...urls].map((u) => u.split('/assets/')[1]).filter(Boolean),
    over: Math.max(document.documentElement.scrollWidth - innerWidth, body.scrollWidth - body.clientWidth),
    padding: getComputedStyle(body).padding, old: n.innerText.includes('강함을 ' + '본다'), color: getComputedStyle(body).backgroundColor, stripes: getComputedStyle(body).backgroundImage !== 'none',
  };
});

const SCREENS = [
  ['pokedex', 'ui/pokedex/name_tag.png', '.pk-dexx-detail'],
  ['cards', 'ui/trainer_card/front_0.png', '.pk-badge-case'],
  ['regions', 'ui/hub/standard_field.png', '[data-pk-reset]'],
];

for (const [width, height, theme] of [[1280, 800, 'light'], [1280, 800, 'dark'], [420, 800, 'light'], [390, 844, 'light'], [320, 640, 'dark']]) {
  test(`${width}px ${theme}: 도감·트레이너 카드·지방 허브가 원본 그림으로 꽉 차게 뜬다`, async ({ page }) => {
    const errors = await open(page, { width, height, theme });
    for (const [id, art, part] of SCREENS) {
      await page.evaluate((m) => window.__pkDebug.openMenu(m), id);
      const modal = page.locator('.pk-modal').first();
      await expect(modal.locator(part).first(), id).toBeVisible();
      const look = await inspect(modal);
      expect(look.broken, id).toEqual([]);
      expect(look.art, id).toContain(art);
      expect(look.over, id).toBeLessThanOrEqual(0);
      // Full bleed: any inset shows the screen's own colour, never the site's window behind it.
      if (look.padding !== '0px' && !look.stripes) expect(look.color, id).not.toMatch(/^(rgba\(0, 0, 0, 0\)|rgb\(255, 255, 255\))$/);
      expect(look.old, id).toBe(false);
      await page.locator('.pk-modal [data-pk-close]').first().click();
      await expect(page.locator('.pk-modal')).toHaveCount(0);
    }
    expect(errors).toEqual([]);
  });
}

test('트레이너 카드: 별은 업적 수만큼, 배지를 누르면 관장 정보, 기록은 열자마자 보인다', async ({ page }) => {
  const errors = await open(page, { width: 1280, height: 800, theme: 'light' });
  await page.evaluate(() => window.__pkDebug.openMenu('cards'));
  const modal = page.locator('.pk-modal').first();
  await expect(modal.locator('.pk-tcx')).toHaveClass(/is-star0/);
  await expect(modal).toContainText('12,340원');
  await expect(modal).toContainText('전당 등록 기록');
  await expect(modal.locator('.pk-badge-slot-btn.is-earned')).toHaveCount(3);
  const caption = modal.locator('.pk-tcx-caption');
  const before = await caption.textContent();
  await modal.locator('.pk-badge-slot-btn').first().click();
  await expect(caption).not.toHaveText(before);
  expect(errors).toEqual([]);
});
