/** Opening the game: the save, the code and the data are asked for together, the first time a page opens it (`games/index.mjs`). */
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GAMES, POKEMON_MODULES } from '../../public/v2/games/index.mjs';
import { installServer } from './games-kit.mjs';

const ROOT = fileURLToPath(new URL('../../public/v2/games/pokemon/', import.meta.url));

test('미리 부르는 파일 목록은 게임이 쓰는 모듈 전부와 같다', () => {
  const seen = ['main.mjs'];
  for (const file of seen) {
    for (const [, from, only] of readFileSync(ROOT + file, 'utf8').matchAll(/^(?:import|export)\s[^;'"]*?from\s*['"](\.[^'"]+)['"]|^import\s*['"](\.[^'"]+)['"]/gm)) {
      const next = relative(ROOT, resolve(dirname(ROOT + file), from || only));
      if (!seen.includes(next)) seen.push(next);
    }
  }
  const listed = Object.entries(POKEMON_MODULES).flatMap(([dir, names]) => names.split(' ').map((n) => `${dir}/${n}.mjs`));
  expect(listed.sort()).toEqual(seen.slice(1).sort());
});

test('처음 열 때 저장을 코드보다 먼저 묻고, 한 번만 쓴다. 다시 열면 새로 묻는다', async ({ page }) => {
  const errors = [];
  const twice = new Map();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => { const u = new URL(r.url()).pathname; if (u.includes('/games/pokemon/')) twice.set(u, (twice.get(u) || 0) + 1); });
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(installServer);
  twice.clear();
  const got = await page.evaluate(async (entry) => {
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const base = window.__pkServer('open');
    const asked = [];
    const cloud = { ...base, load: () => { asked.push(performance.getEntriesByType('resource').some((r) => r.name.endsWith('/engine/battle.mjs'))); return base.load(); } };
    const { mount } = await import(new URL(entry, `${location.origin}/v2/games/`).href);
    const open = () => mount(document.querySelector('.game-host'), { cloud, store: { key: 'dc-game:pokemon:open', set() {} }, points: { balance: () => 5, spend: () => true } });
    const game = await open();
    const save = window.__pkDebug.getState();
    Object.assign(save, { currentRegion: 'sinnoh' });
    Object.assign(save.regions.sinnoh, { started: true, money: 777 });
    await window.__pkDebug.setState(save);
    await window.__pkDebug.saveNow();
    await game.unmount();
    await open();
    return [asked, window.__pkDebug.getState().regions.sinnoh.money];
  }, GAMES[0].entry);
  expect(got).toEqual([[false, true], 777]);
  expect([...twice].filter(([, n]) => n > 1)).toEqual([]); // nothing is fetched a second time for having been asked for early
  expect(errors).toEqual([]);
});
