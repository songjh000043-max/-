/** The game stands beside the study card: a style that changes anywhere on the page must not make the browser look at the whole game again. */
import { test, expect } from '@playwright/test';
import { openGame } from './games-kit.mjs';

/**
 * Chrome keeps one list for all `:has()` rules of a page. One whose last part names no class (`X:has(…) > :not(.y)`, `> button`, `> *`)
 * makes every small change re-style everything: 345 elements instead of a dozen, in each answer of a card.
 */
test('화면 어디의 모양이 바뀌어도 게임 전체를 다시 계산하지 않는다', async ({ page }) => {
  await openGame(page);
  const cdp = await page.context().newCDPSession(page);
  const events = [];
  cdp.on('Tracing.dataCollected', ({ value }) => events.push(...value));
  await cdp.send('Tracing.start', { transferMode: 'ReportEvents', categories: 'devtools.timeline' });
  await page.evaluate(() => {
    const far = document.createElement('p');
    document.body.append(far);
    void far.offsetHeight;
    for (let i = 0; i < 6; i += 1) {
      far.style.setProperty('--far', `${i}px`);
      void far.offsetHeight;
    }
  });
  const over = new Promise((done) => { cdp.once('Tracing.tracingComplete', done); });
  await cdp.send('Tracing.end');
  await over;
  const counts = events.filter((e) => e.name === 'UpdateLayoutTree' && e.args?.elementCount != null).map((e) => e.args.elementCount);
  const all = await page.evaluate(() => document.querySelectorAll('.game-host *').length);
  expect(counts.length).toBeGreaterThanOrEqual(6);
  expect(counts.sort((a, b) => a - b)[Math.floor(counts.length / 2)]).toBeLessThan(all / 5);
});
