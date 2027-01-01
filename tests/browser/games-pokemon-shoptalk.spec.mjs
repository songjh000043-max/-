/** 상점의 점원: 물건을 고르면 값을, 개수를 바꾸면 합계를, 사고팔면 인사를 한다. 어느 상점이나 같다. */
import { test, expect } from '@playwright/test';

test.use({ actionTimeout: 8000 });

async function open(page, extra = {}, size = { width: 390, height: 844 }) {
  await page.setViewportSize(size);
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async (over) => {
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), { store: { key: 'dc-game:pokemon:talk-test', set() {} }, points: { balance: () => 50, spend: () => true } });
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const debug = window.__pkDebug, db = debug.getDb(), save = debug.getState();
    save.currentRegion = 'sinnoh';
    const ids = db.story.stages.map((s) => s.id);
    Object.assign(save.regions.sinnoh, {
      started: true, starterSlug: 'turtwig', starterKey: '387', money: 5000, badges: ['1', '2', '3'], hms: [], bag: { potion: 5 },
      completedStages: ids.slice(0, ids.indexOf('ch02_jubilife') + 1), stageId: 'ch02_jubilife',
      stageProgress: { dialogueIdx: 100, trainerIdx: 100, bossDone: true, rivalDone: true, afterDialogueIdx: 100 },
      party: [createMon(db, '445', 60, { shiny: false })], ...over,
    });
    await debug.setState(save);
  }, extra);
}
const say = (page) => page.locator('[data-pk-fac-say] .pk-fac-line');
const top = (page) => page.locator('.pk-shopx-list').evaluate((n) => Math.round(n.getBoundingClientRect().top));
const shot = (page, name) => (process.env.PK_SHOTS_DIR ? page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/talk-${name}.png` }) : null);

for (const width of [390, 320, 1280]) {
  test(`포켓몬센터 상점(${width}): 간호순이 값과 합계를 말하고, 사고팔면 인사하며, 목록은 제자리에 있다`, async ({ page }) => {
    await open(page, {}, { width, height: 844 });
    await page.locator('[data-pk-facility="center"]').first().click();
    await page.locator('.pk-center-tabs [role="tab"]', { hasText: '사기' }).click();
    const hello = await say(page).textContent();
    expect(hello).toBe('무엇을 사시겠어요?');
    const at = await top(page);
    await page.locator('[data-pk-shop-item="poke-ball"]').click();
    await expect(say(page)).toHaveText('몬스터볼이군요! 하나에 200원입니다. 몇 개 드릴까요?');
    expect(await top(page)).toBe(at);
    await page.locator('[data-pk-qty="ten"]').click();
    await expect(say(page)).toHaveText('몬스터볼 10개, 합계 2,000원입니다.');
    await shot(page, `count-${width}`);
    await page.locator('[data-pk-shop-buy="poke-ball"]').click();
    await expect(say(page)).toHaveText('네, 여기 있습니다. 대단히 감사합니다! 프레미어볼 1개는 서비스로 드리겠습니다!');
    expect(await top(page)).toBe(at);
    await shot(page, `paid-${width}`);
    // Not enough money for even one: they say so.
    await page.locator('[data-pk-shop-item="super-potion"]').click();
    await page.locator('[data-pk-qty="all"]').click();
    await page.locator('[data-pk-shop-buy="super-potion"]').click();
    await page.locator('[data-pk-shop-item="super-potion"]').click();
    await expect(say(page)).toContainText(/돈이 부족하시군요!$/);

    await page.locator('.pk-center-tabs [role="tab"]', { hasText: '팔기' }).click();
    await expect(say(page)).toHaveText('무엇을 파시겠어요?');
    await page.locator('[data-pk-shop-item="potion"]').click();
    await expect(say(page)).toContainText(/^상처약이군요! 하나에 [\d,]+원으로 쳐 드리겠습니다\. 몇 개 파시겠습니까\?$/);
    await page.locator('[data-pk-qty="more"]').click();
    await expect(say(page)).toContainText(/^상처약 2개, 모두 [\d,]+원으로 쳐 드리겠습니다\.$/);
    await page.locator('[data-pk-shop-sell="potion"]').click();
    await expect(say(page)).toContainText(/^상처약 2개, 여기 [\d,]+원 드리겠습니다\. 감사합니다!$/);
    expect(await page.evaluate(() => window.__pkDebug.getState().regions.sinnoh.bag.potion)).toBe(3);
  });
}

test('다른 상점도 똑같이 말한다: 백화점은 점원답게, 한방약 가게는 어르신답게', async ({ page }) => {
  await open(page);
  await page.evaluate(async () => {
    const m = await import('/v2/games/pokemon/ui/menus.mjs');
    const { getState, getDb } = window.__pkDebug;
    window.showOne = (name) => {
      document.querySelector('.probe')?.remove();
      const box = Object.assign(document.createElement('div'), { className: 'probe' });
      box.append(m[name](getDb(), getState().regions.sinnoh, { ctx: { priceOf: () => 1 } }));
      document.querySelector('.game-host').append(box);
    };
  });
  for (const [name, pick, paid] of [
    ['renderDeptStoreModal', /이군요!|군요! 하나에 [\d,]+원입니다/, '네, 여기 있습니다. 대단히 감사합니다!'],
    ['renderFlowerShopModal', /이군요!|군요! 하나에 [\d,]+원입니다/, '네, 여기 있습니다. 대단히 감사합니다!'],
    ['renderHerbShopModal', /구나! 하나에 [\d,]+원이란다\. 몇 개 줄까\?/, '자, 여기 있다. 고맙구나!'],
  ]) {
    await page.evaluate((n) => window.showOne(n), name);
    await page.locator('.probe .pk-shopx-row').first().click();
    await expect(page.locator('.probe .pk-fac-line')).toContainText(pick);
    await page.locator('.probe .pk-shopx-go button').click();
    await expect(page.locator('.probe .pk-fac-line')).toHaveText(paid);
  }
});
