/** unova ui: 화면의 글·그림. */
import { test, expect } from '@playwright/test';
import { openGame } from './games-kit.mjs';

test.fixme('TODO unova ui: 화면의 글·그림', () => {});

test('계절 창: 지금의 계절을 말하는 글이 바탕에 묻히지 않는다', async ({ page }) => {
  await openGame(page, { key: 'dc-game:pokemon:unova-ui-seasons' });
  await page.evaluate(async () => {
    const { createSeasonsFeature } = await import('/v2/games/pokemon/ui/seasons.mjs');
    const rs = { unova: { seasonOverride: 'winter' } };
    createSeasonsFeature({ db: { region: { id: 'unova' } }, rs: () => rs, isBusy: () => false, persist: async () => {}, closeModal() {}, openModal: (node) => document.querySelector('.game-host').append(node) }).open();
  });
  const line = page.locator('.pk-season-now');
  await expect(line).toHaveText('지금은 겨울이에요.');
  const ratio = await line.evaluate((node) => {
    const rgb = (css) => css.match(/[\d.]+/g).map(Number);
    const light = (css) => { const [r, g, b] = rgb(css).map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    let under = node;
    while (under && (rgb(getComputedStyle(under).backgroundColor)[3] ?? 1) === 0) under = under.parentElement;
    const [a, b] = [getComputedStyle(node).color, getComputedStyle(under).backgroundColor].map(light).sort((x, y) => y - x);
    return (a + 0.05) / (b + 0.05);
  });
  expect(ratio).toBeGreaterThan(4.5);
});
