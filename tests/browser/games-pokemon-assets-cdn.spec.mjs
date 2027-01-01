/** 그림의 주소: 운영 사이트에서는 CDN, 그 밖에서는 코드 옆의 `assets/`. 캔버스에 그린 그림도 읽을 수 있다. 진짜 서버에는 아무것도 묻지 않는다. */
import { test, expect } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';
import { CDN_ASSETS_BASE, LOCAL_ASSETS_BASE, assetsBaseFor, assetUrl, normalizeAssetRel } from '../../public/v2/games/pokemon/ui/assets.mjs';
import { openPlace } from './games-kit.mjs';

const GAME = new URL('../../public/v2/games/pokemon/', import.meta.url);
const PUBLIC = new URL('../../public/', import.meta.url);
const LIVE = 'https://f-flash.web.app';
const TYPES = { mjs: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png', svg: 'image/svg+xml', html: 'text/html', woff2: 'font/woff2' };

test('규칙: 운영 주소 네 곳만 CDN을 쓰고, 두 주소 모두 같은 이름으로 읽힌다', () => {
  for (const host of ['f-flash.web.app', 'f-flash.firebaseapp.com', 'daily-cards-8fe0b.web.app', 'daily-cards-8fe0b.firebaseapp.com']) expect(assetsBaseFor(host), host).toBe(CDN_ASSETS_BASE);
  for (const host of ['localhost', '127.0.0.1', '', undefined, 'f-flash--pr12-abc.web.app', 'x.f-flash.web.app']) expect(assetsBaseFor(host), String(host)).toBe(LOCAL_ASSETS_BASE);
  expect(assetUrl('pokemon/box/387.png')).toBe(`${LOCAL_ASSETS_BASE}pokemon/box/387.png`); // no page: Node
  for (const base of [CDN_ASSETS_BASE, LOCAL_ASSETS_BASE, 'https://elsewhere.test/v2/games/pokemon/assets/']) expect(normalizeAssetRel(`${base}pokemon/front/387.png?v=1`), base).toBe('pokemon/front/387.png');
  expect(normalizeAssetRel('roark')).toBe('trainers/roark.png');
});

test('규칙: 그림의 주소는 assets.mjs만 알고, 캔버스에 쓸 그림은 loadImage로 부른다', () => {
  const files = ['engine', 'ui'].flatMap((dir) => readdirSync(new URL(`${dir}/`, GAME)).map((f) => `${dir}/${f}`)).concat('main.mjs').filter((f) => f.endsWith('.mjs') && f !== 'ui/assets.mjs');
  for (const file of files) {
    const text = readFileSync(new URL(file, GAME), 'utf8');
    expect(/new URL\([^)]*assets\//.test(text), `${file}: assetUrl`).toBe(false);
    if (file !== 'ui/shiny_show.mjs') expect(/new Image\b(?!Data)/.test(text), `${file}: loadImage`).toBe(false); // its star is in the code itself
  }
  expect(readFileSync(new URL('style.css', GAME), 'utf8')).not.toMatch(/url\(["']?assets\//);
});

test('운영 주소에서: 모든 그림이 CDN에서 오고, 스파·비전기술·낚시·체육관의 캔버스를 읽을 수 있다', async ({ page }) => {
  page.setDefaultTimeout(10000);
  const [asked, errors] = [{ cdn: 0, urls: [], beside: [], other: [] }, []];
  page.on('pageerror', (e) => errors.push(String(e)));
  // Stand-ins for both servers. The CDN sends the header it sends in `sync-game-assets.sh`.
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === 'data:' || url.protocol === 'blob:') return route.continue();
    const cdn = url.href.startsWith(CDN_ASSETS_BASE);
    if (!cdn && url.origin !== LIVE) { asked.other.push(url.href); return route.abort(); }
    if (cdn) { asked.cdn += 1; asked.urls.push(url.pathname); }
    else if (url.pathname.includes('/games/pokemon/assets/')) asked.beside.push(url.pathname);
    try {
      let body = readFileSync(cdn ? new URL(url.href.slice(CDN_ASSETS_BASE.length), new URL('assets/', GAME)) : new URL(url.pathname.slice(1), PUBLIC));
      // `__pkDebug` is there on a local address only; this stand-in for the live one is allowed it.
      if (url.pathname.endsWith('/pokemon/main.mjs')) body = String(body).replace('function isLocalHost() {', '$& return true;');
      return await route.fulfill({ body, contentType: TYPES[url.pathname.split('.').pop()] || 'text/plain', headers: cdn ? { 'access-control-allow-origin': '*' } : {} });
    } catch {
      if (!url.pathname.endsWith('/favicon.ico')) errors.push(`404 ${url.href}`);
      return route.fulfill({ status: 404, body: '' });
    }
  });
  await page.goto(`${LIVE}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async () => {
    window.__pkFastAnim = false;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), { store: { key: 'dc-game:pokemon:cdn-test', set() {} }, points: { balance: () => 50, spend: () => true } });
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const d = window.__pkDebug;
    const db = d.getDb();
    const save = d.getState();
    save.currentRegion = 'sinnoh';
    Object.assign(save.regions.sinnoh, {
      started: true, stageId: 'bz_resort_area', championCleared: true, completedStages: db.story.stages.filter((s) => !s.side).map((s) => s.id), money: 50000, bag: {},
      stageProgress: { dialogueIdx: 100, afterDialogueIdx: 100, trainerIdx: 100, bossDone: true, rivalDone: true, wildBossDone: true, rewardClaimed: true },
      party: [['448', 60], ['130', 55]].map(([k, lv]) => createMon(db, k, lv, { shiny: false })),
    });
    const rs = save.regions.sinnoh;
    rs.hallOfFame = [{ date: Date.now(), party: rs.party.map((m) => ({ uid: m.uid, key: m.key, nickname: m.nickname, level: m.level })) }]; // lets them into the spa
    await d.setState(save);
  });
  const menu = page.locator('.pk-menu-btn');
  await menu.click();
  await expect(page.locator('.pk-start-menu')).toHaveCSS('border-image-source', `url("${CDN_ASSETS_BASE}ui/hub/standard_field.png")`);
  await page.keyboard.press('Escape');

  // What a canvas would do without CORS, so that the readings below prove something.
  const read = (cors) => page.evaluate(async ([src, own]) => {
    const { loadImage } = await import('/v2/games/pokemon/ui/assets.mjs');
    const img = own ? loadImage(src) : Object.assign(new Image(), { src });
    await img.decode();
    const c = Object.assign(document.createElement('canvas'), { width: 8, height: 8 });
    c.getContext('2d').drawImage(img, 0, 0);
    try { return c.getContext('2d').getImageData(0, 0, 8, 8).data.length; } catch (e) { return e.name; }
  }, [`${CDN_ASSETS_BASE}ui/resort/pond.png`, cors]);
  expect([await read(false), await read(true)]).toEqual(['SecurityError', 256]);
  /** Colours on the canvas on screen; throws when it holds a picture that came without CORS. */
  const inked = (selector) => page.locator(selector).first().evaluate((c) => c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 3 && v));

  await openPlace(page, 'ribbon_syndicate');
  await page.locator('[data-pk-floor="spa"]').click();
  await page.locator('[data-pk-fac-pick="0"]').click();
  await expect.poll(() => inked('.pk-rs canvas')).toBe(true);
  await expect(page.locator('.pk-fac-line')).toContainText('보송보송');
  await page.locator('.pk-close-btn').click();

  await openPlace(page, 'resort_pond');
  await expect(page.locator('.pk-rs-pond canvas')).toHaveAttribute('data-ready', '1');
  await expect.poll(() => inked('.pk-rs-pond canvas')).toBe(true); // drawn a frame after it is ready
  await page.locator('.pk-close-btn').click();

  await page.evaluate(async () => {
    const { playFieldMove } = await import('/v2/games/pokemon/ui/pt_move.mjs');
    const rs = window.__pkDebug.getState().regions.sinnoh;
    window.__move = playFieldMove(document.querySelector('.pk-stage'), { hm: 'surf', mon: rs.party[1], species: window.__pkDebug.getDb().pokedex.species['130'], nameKo: '갸라도스', moveKo: '파도타기' });
  });
  await expect(page.locator('.pk-move-scene')).toBeVisible();
  await expect.poll(() => inked('.pk-move-scene')).toBe(true);
  await page.evaluate(() => window.__move);

  await page.evaluate(async () => {
    const d = window.__pkDebug;
    const save = d.getState();
    const stages = d.getDb().story.stages;
    const i = stages.findIndex((s) => s.id === 'ch04_eterna_gym');
    Object.assign(save.regions.sinnoh, { stageId: stages[i].id, championCleared: false, completedStages: stages.slice(0, i).map((s) => s.id), stageProgress: { dialogueIdx: stages[i].dialogues.length, enteredAt: stages[i].visits.find((v) => v.gym).at, trainerIdx: 0, bossDone: false } });
    await d.setState(save);
  });
  await expect.poll(() => asked.urls.some((u) => u.endsWith('/ui/gym_sprites/sinnoh.png'))).toBe(true);
  await expect.poll(() => inked('.pk-gym-canvas')).toBe(true);

  await page.evaluate(() => window.__pkDebug.openMenu('map'));
  await expect.poll(() => page.locator('.pk-map-layer img').evaluateAll((list, base) => list.length > 0 && list.every((n) => n.src.startsWith(base) || n.src.startsWith('data:')), CDN_ASSETS_BASE)).toBe(true);
  expect(asked.cdn).toBeGreaterThan(10);
  expect(asked.beside).toEqual([]);
  expect(asked.other).toEqual([]);
  expect(errors).toEqual([]);
});
