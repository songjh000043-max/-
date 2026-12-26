import { test as base, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

/** Opens a place of the board: a button of its own, or an entry of the group that holds it (`마을 시설`, `야외 활동`). */
async function openPlace(page, id) {
  const button = page.locator(`[data-pk-facility="${id}"], [data-pk-hub-holds~="${id}"]`).first();
  await button.click();
  if (await button.getAttribute('data-pk-hub-group')) await page.locator(`.pk-hub-menu [data-pk-facility="${id}"]`).click();
}

const URL = `http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/`;
const faviconUrl = new globalThis.URL('/favicon.ico', URL).href;
const test = base.extend({
  browserErrors: [async ({ page }, use) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (message.type() !== 'error') return;
      if (message.location().url === faviconUrl && message.text().includes('404')) return;
      errors.push(message.text());
    });
    await page.addInitScript(() => {
      document.addEventListener('error', event => {
        if (event.target instanceof HTMLImageElement) console.error('Image failed to load', event.target.src);
      }, true);
    });
    await use();
    expect(errors, 'Console, page and image load errors').toEqual([]);
  }, { auto: true }],
});

test.use({ actionTimeout: 8000 });

const SHOT_DIR = process.env.PK_SHOTS_DIR || '';
const LEGACY_SHOT_DIR = SHOT_DIR ? path.join(SHOT_DIR, 'legacy') : '';
if (SHOT_DIR) fs.mkdirSync(SHOT_DIR, { recursive: true });
async function snap(page, fname, dir = SHOT_DIR, options = {}) {
  if (!dir) return;
  fs.mkdirSync(dir, { recursive: true });
  const toast = page.locator('#toast');
  if (await toast.isVisible()) {
    await toast.evaluate((el) => el.click());
    await expect(toast).toBeHidden();
  }
  await page.screenshot({ path: path.join(dir, fname), animations: 'disabled', ...options });
}

async function capture(page) {
  return SHOT_DIR ? page.screenshot({ animations: 'disabled' }) : null;
}

async function snapPair(page, first, fname) {
  if (!first) return;
  const second = await capture(page);
  const png = await page.evaluate(async (frames) => {
    const images = await Promise.all(frames.map(async (frame) => {
      const img = new Image();
      img.src = `data:image/png;base64,${frame}`;
      await img.decode();
      return img;
    }));
    const canvas = document.createElement('canvas');
    canvas.width = images[0].width + images[1].width;
    canvas.height = Math.max(images[0].height, images[1].height);
    const context = canvas.getContext('2d');
    context.drawImage(images[0], 0, 0);
    context.drawImage(images[1], images[0].width, 0);
    return canvas.toDataURL('image/png').split(',')[1];
  }, [first, second].map(frame => frame.toString('base64')));
  fs.writeFileSync(path.join(SHOT_DIR, fname), Buffer.from(png, 'base64'));
}

async function savedSinnoh(page) {
  return page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('dc-game-pokemon', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise((resolve, reject) => {
        const request = db.transaction('saves').objectStore('saves').getAll();
        request.onsuccess = () => resolve(request.result[0]?.regions.sinnoh);
        request.onerror = () => reject(request.error);
      });
    } finally {
      db.close();
    }
  });
}

async function openSite(page) {
  await page.goto(URL);
  await expect(page.locator('#main h1')).toHaveText('홈');
  await expect(page.locator('#syncStatus')).toContainText('기기 내 저장');
}

async function navTo(page, route) {
  if (await page.locator('#menu').isVisible() && !await page.locator('#sidebar').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#menu').click();
  }
  await page.locator(`[data-nav="${route}"]`).click();
  await page.waitForFunction(() => !document.getAnimations().some((a) => a.id === 'menu-enter' && a.playState === 'running'));
}

async function seedCards(page, targetCards) {
  const cards = Array.from({ length: targetCards }, (_, i) => ({
    id: `pkc${i}`,
    deckId: 'pkdeck',
    type: 'basic',
    front: `Q${i + 1}`,
    back: `A${i + 1}`,
  }));
  const state = {
    schema: 2,
    folders: [],
    decks: [{ id: 'pkdeck', name: 'PointSeed', folderId: null, color: 'none', description: '', studySettings: { gradingMode: 'individual', random: false, shuffleChoices: false } }],
    cards,
    ratings: {},
    events: [],
    trash: [],
    media: {},
    settings: {},
  };
  await navTo(page, 'settings');
  await page.locator('#backupFile').setInputFiles({ name: 'p.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(state)) });
  await page.locator('#modalOK').click();
  await expect(page.locator('#modal')).not.toBeVisible();
}

async function studyCards(page, targetCards) {
  await navTo(page, 'home');
  await page.locator('.decktile:not([data-recent])').filter({ hasText: 'PointSeed' }).locator('[data-action="study"][data-mode="continue"]').click();
  await page.locator('.decktile:not([data-recent])').filter({ hasText: 'PointSeed' }).locator('.study-how [data-as=""]').click();
  for (let i = 0; i < targetCards; i++) {
    await page.locator('[data-action="study-submit"]').click();
    await page.locator('[data-action="study-rate"][data-rating="known"]').click();
  }
  await expect(page.locator('#pointsChip b')).toHaveText(`${targetCards} P`);
}

async function enableGameAndOpen(page) {
  await navTo(page, 'settings');
  await expect(page.locator('#gameModeSwitch')).toBeVisible();
  await page.locator('#gameModeSwitch').check();
  await expect(page.locator('[data-nav="game"]')).toBeVisible();
  await navTo(page, 'game');
  await expect(page.locator('.game-host[data-game="pokemon"] .pk-root')).toBeVisible();
}

async function assertNoBrokenImages(page, label) {
  await page.evaluate(async () => {
    const imgs = Array.from(document.querySelectorAll('.game-host[data-game="pokemon"] img'));
    await Promise.all(imgs.map((img) => {
      const st = window.getComputedStyle(img);
      if (img.hidden || st.display === 'none' || st.visibility === 'hidden' || !img.getAttribute('src')) return null;
      if (img.complete) return null;
      return new Promise((resolve) => {
        const done = () => resolve();
        img.addEventListener('load', done, { once: true });
        img.addEventListener('error', done, { once: true });
        setTimeout(done, 4000);
      });
    }));
  });
  const broken = await page.evaluate(() => {
    const imgs = Array.from(document.querySelectorAll('.game-host[data-game="pokemon"] img'));
    return imgs
      .filter((img) => {
        const st = window.getComputedStyle(img);
        if (img.hidden || st.display === 'none' || st.visibility === 'hidden') return false;
        const src = img.getAttribute('src') || '';
        if (!src) return false;
        return !img.complete || img.naturalWidth === 0;
      })
      .map((img) => img.getAttribute('src'));
  });
  expect(broken, `Broken images at ${label}`).toEqual([]);
}

async function assertEnemyFeet(page, key, minGap = 0) {
  const sprite = page.locator(`.pk-sprite-enemy:is([src$="/${key}.png"], [src$="/${key}_female.png"])`);
  await expect(sprite).toBeVisible();
  const offsets = await sprite.evaluate(async (img) => {
    function opaqueBounds(image) {
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image, 0, 0);
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      let top = canvas.height;
      let bottom = 0;
      for (let y = 0; y < canvas.height; y++) {
        for (let x = 0; x < canvas.width; x++) {
          if (data[(y * canvas.width + x) * 4 + 3] < 128) continue;
          top = Math.min(top, y);
          bottom = Math.max(bottom, y + 1);
        }
      }
      if (bottom <= top) throw new Error('No opaque pixels');
      return { top: top / canvas.height, bottom: bottom / canvas.height };
    }
    const ground = document.querySelector('.pk-ground-enemy');
    await Promise.all([img.decode(), ground.decode()]);
    const spriteBounds = opaqueBounds(img);
    const groundBounds = opaqueBounds(ground);
    const actor = img.getBoundingClientRect();
    const pad = ground.getBoundingClientRect();
    const shadow = document.querySelector('.pk-enemy-shadow').getBoundingClientRect();
    const feet = actor.top + actor.height * spriteBounds.bottom;
    const centerY = pad.top + pad.height * (groundBounds.top + groundBounds.bottom) / 2;
    return {
      shadowX: Math.abs(shadow.left + shadow.width / 2 - (pad.left + pad.width / 2)),
      shadowY: Math.abs(shadow.top + shadow.height / 2 - centerY),
      gap: shadow.top + shadow.height / 2 - feet,
      top: actor.top + actor.height * spriteBounds.top - img.closest('.pk-stage').getBoundingClientRect().top,
      x: Math.abs(actor.left + actor.width / 2 - (pad.left + pad.width / 2)),
      y: Math.abs(actor.top + actor.height * spriteBounds.bottom
        - (pad.top + pad.height * (groundBounds.top + groundBounds.bottom) / 2)),
    };
  });
  expect(offsets.x, `Enemy ${key} horizontal anchor in CSS pixels`).toBeLessThanOrEqual(5);
  await expect(page.locator('.pk-enemy-shadow')).toBeVisible();
  expect(offsets.shadowX).toBeLessThanOrEqual(5);
  expect(offsets.shadowY).toBeLessThanOrEqual(5);
  expect(offsets.top, `Enemy ${key} top clearance in CSS pixels`).toBeGreaterThanOrEqual(0);
  if (minGap) expect(offsets.gap).toBeGreaterThanOrEqual(minGap);
  else if (key !== '487_origin') expect(offsets.y).toBeLessThanOrEqual(5);
  return offsets.top;
}

async function assertHeaderFits(page) {
  expect(await page.locator('.pk-header').evaluate((header) => header.scrollWidth - header.clientWidth)).toBeLessThanOrEqual(1);
}

async function assertScrollPosition(page, initialY, label) {
  const actualY = await page.evaluate(async () => {
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    return window.scrollY;
  });
  expect(Math.abs(actualY - initialY), `${label}: scrollY ${initialY} → ${actualY}`).toBeLessThanOrEqual(2);
}

async function assertMobileLayout(page, label) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth), label).toBeLessThanOrEqual(390);
  await assertNoBrokenImages(page, label);
}

async function clickInViewport(page, locator) {
  await expect(locator).toBeVisible();
  const point = await locator.evaluate((el) => {
    const { left, right, top, bottom } = el.getBoundingClientRect();
    const x = (left + right) / 2;
    const y = (Math.max(0, top) + Math.min(innerHeight, bottom)) / 2;
    return { x, y, hit: el.contains(document.elementFromPoint(x, y)) };
  });
  expect(point.hit, `Control must be reachable without scrolling at (${point.x}, ${point.y})`).toBe(true);
  await page.mouse.click(point.x, point.y);
}

async function tapMapZone(session, locator) {
  await expect(locator).toBeVisible();
  const { x, y, width, height } = await locator.boundingBox();
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: x + width / 2, y: y + height / 2 }],
  });
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

test('Pokémon Sinnoh: full core loop, points integration, menus, cross-region lock, pause/resume & visual shots', async ({ page }) => {
  test.setTimeout(120000);
  const consoleErrors = [];
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const txt = msg.text();
      const loc = msg.location()?.url || '';
      consoleErrors.push(`${txt}${loc ? ` (${loc})` : ''}`);
    }
  });

  await page.addInitScript(() => {
    // The local static server has no /favicon.ico. Use the site's bundled icon
    // so Chromium doesn't emit an unrelated 404 and all console errors count.
    document.addEventListener('DOMContentLoaded', () => {
      const icon = document.createElement('link');
      icon.rel = 'icon';
      icon.href = '/icons/icon-192.png';
      document.head.append(icon);
    }, { once: true });
    document.addEventListener('error', (e) => {
      if (e.target instanceof HTMLImageElement && e.target.closest('.game-host')) {
        console.error('Game image failed to load', e.target.src);
      }
    }, true);
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await openSite(page);
  await page.evaluate(() => { window.__pkFastAnim = true; });

  // Spend the first point in battle, then earn the rest by resuming this deck.
  await seedCards(page, 42);
  await studyCards(page, 1);
  await enableGameAndOpen(page);

  // 1. Region Hub: Sinnoh & Johto playable + 7 others greyed '준비중'
  const hub = page.locator('.pk-modal-backdrop[data-pk-modal="region-hub"]');
  await expect(hub).toBeVisible();
  await expect(hub).toContainText('신오지방');
  await expect(hub.getByRole('button', { name: '준비 중' })).toHaveCount(7);
  await expect(hub).toContainText('성도지방');
  await assertNoBrokenImages(page, 'region-hub');

  // Enter Sinnoh -> Rowan intro
  await hub.getByRole('button', { name: /신오/ }).first().click();
  await expect(hub).not.toBeVisible();
  await expect(page.locator('.pk-dialogue')).toContainText('마박사');
  await expect(page.locator('[data-pk-tray]:visible')).toHaveCount(0);
  await expect(page.locator('.pk-enemy-shadow')).toBeHidden();
  await assertNoBrokenImages(page, 'rowan-intro');

  const dialogue = page.locator('.pk-dialogue');
  const controls = page.locator('.pk-controls-slot');
  const skip = dialogue.getByRole('button', { name: '이 장면 건너뛰기' });
  const choices = controls.locator('.pk-btn-choice');
  const next = controls.locator('button.pk-btn-primary');
  const region = () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
  await expect(controls.getByRole('button', { name: /계속/ })).toHaveCount(0);
  await page.setViewportSize({ width: 320, height: 844 });
  const initialHeight = (await dialogue.boundingBox()).height;
  const lineCounts = new Set();
  const dialogueLines = () => dialogue.locator('.pk-dialogue-text').evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return new Set([...range.getClientRects()].map(({ top }) => Math.round(top))).size;
  });
  // A click finishes a line that is still typing and only then goes on, so wait for each line to be done.
  await page.evaluate(() => document.fonts.ready);
  for (let n = 1; n <= 13; n++) {
    await expect(dialogue).toContainText(`${n} / 30`);
    // Lines 6-10 are the questions and their confirmations: no "tap to go on" mark there.
    if (n >= 6 && n <= 10) await expect(dialogue).not.toHaveClass(/is-ready/);
    else await expect(dialogue).toHaveClass(/is-ready/);
    if (n === 13) await expect(dialogue).toContainText('세계로 뛰어들어라');
    lineCounts.add(await dialogueLines());
    // Rowan's questions: the box itself never moves on, the panel below answers.
    if (n === 6) await controls.getByRole('button', { name: '여자아이' }).click();
    else if (n === 7) {
      await controls.getByLabel('내 이름').fill('재효');
      await controls.getByRole('button', { name: '결정' }).click();
    } else if (n === 9) await controls.getByRole('button', { name: '결정' }).click();
    else if (n === 8 || n === 10) await controls.getByRole('button', { name: '네, 맞아요!' }).click();
    else await dialogue.click();
    expect((await dialogue.boundingBox()).height).toBeCloseTo(initialHeight, 0);
  }
  await expect(dialogue).toContainText('축복TV 방송');
  lineCounts.add(await dialogueLines());
  expect((await dialogue.boundingBox()).height).toBeCloseTo(initialHeight, 0);
  expect([...lineCounts].sort()).toEqual([1, 2]);
  await expect(page.locator('.pk-stage img[src*="rowan"]:visible')).toHaveCount(0);
  await page.setViewportSize({ width: 1280, height: 800 });

  async function setStage(stageId, dialogueIdx = 0, progress = {}) {
    await page.evaluate(async ({ stageId, dialogueIdx, progress }) => {
      const debug = window.__pkDebug;
      const save = debug.getState();
      Object.assign(save.regions.sinnoh, { stageId, activeBattle: null, stageProgress: { dialogueIdx, ...progress } });
      await debug.setState(save);
    }, { stageId, dialogueIdx, progress });
  }

  await skip.click();
  await expect(dialogue).not.toContainText('특집 방송');
  await setStage('ch01_starter_pick');
  await skip.click();
  await choices.filter({ hasText: '잘 모르겠어요' }).click();
  await dialogue.click();
  await dialogue.click();
  await expect(choices).toHaveCount(2);
  await choices.filter({ hasText: '진심으로 좋아해요' }).click();
  await dialogue.click();
  await dialogue.click();
  await skip.click();
  const starterModal = page.locator('.pk-modal-backdrop[data-pk-modal="starter-picker"]');
  await controls.getByRole('button', { name: '파트너 선택하기' }).click();
  await expect(starterModal).toBeVisible();
  await expect(starterModal).toContainText('모부기');
  await expect(starterModal).toContainText('불꽃숭이');
  await expect(starterModal).toContainText('팽도리');
  await assertNoBrokenImages(page, 'starter-picker');

  // Select Chimchar (불꽃숭이) and start rival 1 battle
  await starterModal.getByRole('button', { name: /불꽃숭이/ }).click();
  await starterModal.getByRole('button', { name: /이 파트너와 모험 시작/ }).click();
  await expect(starterModal).not.toBeVisible();
  await expect(dialogue).toContainText('팽도리! 너로 정했어');
  await skip.click();
  await expect(page.locator('.pk-stage.is-battle')).toBeVisible();
  await expect(page.locator('.pk-hud-enemy')).toContainText('팽도리');
  await assertNoBrokenImages(page, 'battle-start');
  await assertEnemyFeet(page, '393');
  const tray = page.locator('[data-pk-tray="enemy"]');
  const playerTray = page.locator('[data-pk-tray="player"]');
  await expect(playerTray).toBeVisible();
  await expect(playerTray.locator('[data-state]')).toHaveCount(6);
  await expect(page.getByRole('button', { name: '트레이너 카드', exact: true })).toBeVisible();
  await snap(page, '05_battle_both_trays.png', LEGACY_SHOT_DIR);
  await expect(tray).toHaveAttribute('aria-label', '남은 포켓몬 1/1');
  await expect(tray.locator('[data-state="alive"]')).toHaveCount(1);
  await expect(tray.locator('[data-state="empty"]')).toHaveCount(5);

  // Open the moves grid and verify it remains visible in both themes.
  await page.locator('.pk-cmd-fight').click();
  await expect(page.locator('.pk-moves-grid')).toBeVisible();

  // Verify dark mode styling on live battle
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  await expect(page.locator('.pk-moves-grid')).toBeVisible();
  await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });

  // 3. Battle turn spends exactly 1 P (1 P -> 0 P)
  await page.locator('.pk-moves-grid .pk-move-btn').first().click();
  await expect(page.locator('#pointsChip b')).toHaveText('0 P');
  await expect(page.locator('.pk-header')).toContainText('0 P');

  // 4. Pause & Resume keeps live battle intact without remounting
  await navTo(page, 'home');
  await navTo(page, 'game');
  await expect(page.locator('.pk-stage.is-battle')).toBeVisible();
  await expect(page.locator('#pointsChip b')).toHaveText('0 P');

  // 5. Reload the saved battle. No point means no turn or HP change.
  const savedBattle = (await region()).activeBattle;
  await page.reload();
  await page.evaluate(() => { window.__pkFastAnim = true; });
  await navTo(page, 'game');
  await expect(page.locator('.pk-stage.is-battle')).toBeVisible();
  await page.locator('.pk-cmd-fight').click();
  await page.locator('.pk-moves-grid .pk-move-btn').first().click();
  await expect(page.locator('.pk-low-points-banner')).toContainText('학습 포인트가 모자라요');
  expect((await region()).activeBattle).toEqual(savedBattle);
  await navTo(page, 'home');
  await page.locator('.decktile:not([data-recent])').filter({ hasText: 'PointSeed' }).locator('[data-action="study"][data-mode="continue"]').click();
  await page.locator('.decktile:not([data-recent])').filter({ hasText: 'PointSeed' }).locator('.study-how [data-as=""]').click();
  const embedded = page.locator('#studyGameSlot .pk-root');
  await expect(embedded).toBeVisible();
  const gameRoot = await embedded.elementHandle();
  const resize = page.getByRole('separator', { name: '게임창 크기 조절' });
  const widthBefore = await resize.getAttribute('aria-valuenow');
  await resize.press('ArrowLeft');
  await expect(resize).not.toHaveAttribute('aria-valuenow', widthBefore);
  await page.getByRole('button', { name: '게임창 숨기기' }).click();
  await expect(embedded).toBeHidden();
  await page.getByRole('button', { name: '게임창 보이기' }).click();
  await expect(embedded).toBeVisible();
  await expect.poll(async () => Number(await resize.getAttribute('aria-valuenow'))).toBeGreaterThanOrEqual(320);
  for (let i = 0; i < 15 && Number(await resize.getAttribute('aria-valuenow')) > 390; i++) await resize.press('ArrowRight');
  expect((await embedded.boundingBox()).width).toBeLessThanOrEqual(400);
  await assertHeaderFits(page);
  await assertNoBrokenImages(page, 'narrow split');
  await embedded.getByRole('button', { name: 'PC', exact: true }).click();
  const splitPC = page.locator('#studyGameSlot [data-pk-modal="pc-box"]');
  await expect(splitPC).toBeVisible();
  await splitPC.locator('.pk-pcx-pslot.is-filled').first().click();
  await assertNoBrokenImages(page, 'narrow split PC');
  expect(await splitPC.locator('.pk-modal-body').evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await snap(page, '02_pc_champions_narrow.png', LEGACY_SHOT_DIR);
  await splitPC.locator('.pk-close-btn').click();
  for (let i = 0; i < 37; i++) {
    await page.locator('[data-action="study-submit"]').click();
    await page.locator('[data-action="study-rate"][data-rating="known"]').click();
    if (i === 0) expect(await embedded.evaluate((root, original) => root === original, gameRoot)).toBe(true);
  }
  await navTo(page, 'game');
  await expect(page.locator('.pk-low-points-banner')).toHaveCount(0);

  // A level-13 starter one XP short of evolving wins on the next turn.
  await page.evaluate(async () => {
    const { expForLevel } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const debug = window.__pkDebug;
    const save = debug.getState();
    const rs = save.regions.sinnoh;
    const battle = rs.activeBattle;
    const db = debug.getDb();
    const starter = rs.party[0];
    const exp = expForLevel((db.pokedex.species || db.pokedex)['390'].growthRate, 14, db.rules) - 1;
    for (const mon of [starter, battle.playerSide.team[0]]) {
      Object.assign(mon, { level: 13, exp, hp: mon.maxHp, evs: { hp: 252, atk: 6, spa: 251 } });
      mon.stats.spe = 999;
    }
    battle.enemySide.team[0].hp = 1;
    await debug.setState(save);
    window.__pkFastAnim = false;
  });
  await page.locator('.pk-cmd-fight').click();
  await page.locator('.pk-move-btn').filter({ hasText: '할퀴기' }).click();
  await expect(page.locator('#pointsChip b')).toHaveText('36 P');
  const evolution = page.locator('[data-pk-modal="evolution"]');
  const evoStage = evolution.locator('.pk-evo-stage');
  await expect(evolution).toBeVisible({ timeout: 20_000 }); // after the whole turn, at its real pace
  await expect(page.locator('.pk-enemy-shadow')).toBeHidden();
  await expect(evoStage).toHaveCSS('background-image', /rgb\(111, 189, 240\)/);
  await expect(evoStage).toHaveAttribute('data-phase', /glow|morph/);
  await expect(evoStage.locator('.pk-evo-from')).toHaveCSS('filter', /drop-shadow/);
  await evolution.getByRole('button', { name: '진화 취소' }).click();
  await expect(evolution).toBeHidden();
  await page.evaluate(() => { window.__pkFastAnim = true; });
  expect((await region()).battlesWon).toBe(1);
  const evs = (await region()).party[0].evs;
  expect(evs.spa).toBe(252);
  expect(Math.max(...Object.values(evs))).toBe(252);
  expect(Object.values(evs).reduce((sum, value) => sum + value, 0)).toBe(510);

  const quizIndex = await page.evaluate(() => window.__pkDebug.getDb().story.stages
    .find((stage) => stage.id === 'ch02_jubilife').dialogues
    .findIndex((line) => line.choices?.some((choice) => choice.label === 'X')));
  await setStage('ch02_jubilife', quizIndex);
  const beforeQuiz = (await region()).bag;
  for (const ordinal of ['첫 번째', '두 번째', '세 번째']) {
    await expect(dialogue).toContainText(ordinal);
    await expect(dialogue).not.toContainText('포켓치');
    await choices.getByText('X', { exact: true }).click();
    await dialogue.click();
    await expect(dialogue).toContainText(ordinal);
    await choices.getByText('O', { exact: true }).click();
    await dialogue.click();
  }
  await dialogue.click();
  // The fisherman at the west gate talks after the quiz.
  await expect(dialogue).toContainText('낚시 좋아하니?');
  await dialogue.click();
  await expect(dialogue).toContainText('「낡은낚싯대」');
  await dialogue.click();
  await expect(dialogue).toContainText('상처약 5개와 몬스터볼 10개까지');
  await expect(dialogue).not.toContainText('포켓치');
  // The items are stage rewards, granted after the closing line. No Team Galactic on this first visit.
  await skip.click();
  expect((await region()).bag.potion - (beforeQuiz.potion || 0)).toBe(5);
  expect((await region()).bag['poke-ball'] - (beforeQuiz['poke-ball'] || 0)).toBe(10);
  expect((await region()).bag).toMatchObject({ 'town-map': 1, 'old-rod': 1 });
  await setStage('ch01_route_202');
  await skip.click();
  // 6. Test Route + Repel skip + 1 P Center + Mart Premier Ball bonus + all 7 menus
  await page.evaluate(async () => {
    const st = window.__pkDebug.getState();
    const rs = st.regions.sinnoh;
    rs.activeBattle = null;
    rs.bag = { 'poke-ball': 5, potion: 3, repel: 2, 'fire-stone': 1 };
    rs.money = 5000;
    rs.badges = ['coal', 'forest', 'relic', 'cobble'];
    rs.hms = ['rock-smash', 'cut', 'fly'];
    rs.visitedFlyIds = ['TWINLEAF_TOWN', 'SANDGEM_TOWN', 'JUBILIFE_CITY', 'OREBURGH_CITY'];
    rs.pokedexSeen = ['387', '390', '393', '396', '399'];
    rs.pokedexCaught = ['387', '390', '396'];
    if (rs.party[0]) rs.party[0].hp = Math.max(1, rs.party[0].maxHp - 5);
    await window.__pkDebug.setState(st);
  });

  // Repel skip straight to trainer!
  await page.locator('[data-pk-action="repel"]').click();
  await expect(page.locator('.pk-header')).toContainText('벌레 1명');
  await page.locator('[data-pk-action="wild"]').click();
  await expect(page.locator('.pk-stage.is-battle')).toBeVisible();
  await expect(page.locator('.pk-party-dots')).toBeVisible(); // trainer party dots!

  // Exit battle back to route for 1 P Center & menus
  await page.evaluate(async () => {
    const st = window.__pkDebug.getState();
    st.regions.sinnoh.activeBattle = null;
    await window.__pkDebug.setState(st);
  });

  // 1 P Pokemon Center heal (36 P -> 35 P)
  const centerButton = controls.locator('[data-pk-facility="center"]');
  await expect(centerButton).toHaveCount(0);
  await expect(controls.getByRole('button', { name: /상점/ })).toHaveCount(0);
  const center = page.locator('[data-pk-modal="center"]');
  for (const town of ['ch01_sandgem_lab', 'ch02_jubilife']) {
    await setStage(town, 100, { afterDialogueIdx: 100, trainerIdx: 100, bossDone: true });
    await expect(centerButton).toBeVisible();
    await centerButton.click();
    await expect(center.getByRole('tab', { name: '회복 1 P' })).toBeVisible();
    await expect(center.getByAltText('간호순')).toBeVisible(); // the nurse is her sprite beside the talk window now
    if (town === 'ch01_sandgem_lab') await page.keyboard.press('Escape');
  }
  await center.getByRole('button', { name: '포켓몬을 쉬게 한다 · 1 P' }).click();
  await expect(page.locator('#pointsChip b')).toHaveText('35 P');
  const restored = (await region()).party[0];
  expect(restored.hp).toBe(restored.maxHp);

  // Open Shop & buy 10 Poke Balls -> Premier Ball bonus!
  await center.getByRole('tab', { name: '사기' }).click();
  const shopModal = center;
  await expect(shopModal).toBeVisible();
  // A row is chosen first; its text, the amount and the one buy button are in the window below the list.
  await shopModal.locator('[data-pk-shop-item="poke-ball"]:visible').click();
  const ballRow = shopModal.locator('.pk-shopx-detail:visible');
  await expect(ballRow).toContainText('프레미어볼');
  await ballRow.locator('[data-pk-qty="input"]').fill('10');
  await ballRow.getByRole('button', { name: '산다' }).click();
  await expect.poll(() => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh.bag['poke-ball'])).toBeGreaterThanOrEqual(15);
  const afterBuy = await page.evaluate(() => window.__pkDebug.getState().regions.sinnoh.bag);
  expect(afterBuy['premier-ball']).toBe(1);
  await page.keyboard.press('Escape');
  await expect(shopModal).not.toBeVisible();

  // Town Map
  await page.locator('.pk-quick-menu button', { hasText: '타운맵' }).click();
  const mapModal = page.locator('.pk-modal-backdrop[data-pk-modal="town-map"]');
  await expect(mapModal).toBeVisible();
  await assertNoBrokenImages(page, 'town-map');
  const city = mapModal.locator('[data-pk-map-zone="OREBURGH_CITY"]');
  await expect(city).toHaveClass(/is-visited/);
  const unvisited = mapModal.locator('.pk-tmap-zone.is-locked').first();
  await expect(unvisited.locator('.pk-tmap-piece').first()).toHaveCSS('backdrop-filter', /grayscale/);
  await expect(city.locator('.pk-tmap-piece').first()).toHaveCSS('backdrop-filter', 'none');
  await expect(mapModal.locator('.pk-map-pin-dot')).toHaveCount(0);
  await expect(mapModal).not.toContainText('방문한 지역 빠른 선택');
  const info = mapModal.locator('.pk-tmap-info');
  for (const [id, label, description] of [
    ['ROUTE_202', '202번도로', /잔모래마을.*축복시티/],
    ['LAKE_VERITY', '진실호수', /엠라이트/],
  ]) {
    await mapModal.locator(`[data-pk-map-zone="${id}"] .pk-tmap-piece`).first().hover();
    await expect(info).toContainText(label);
    await expect(info).toContainText(description);
  }
  await city.locator('.pk-tmap-piece').first().hover();
  await expect(info).toContainText('체육관');
  await expect(mapModal.locator('.pk-tmap-info')).toContainText('무쇠시티');
  await city.locator('.pk-tmap-piece').first().click();
  await expect(mapModal).toBeHidden();
  await expect(page.locator('.pk-header')).toContainText('무쇠시티');
  expect((await region()).stageId).toBe('ch02_jubilife');
  await page.locator('.pk-quick-menu button', { hasText: '타운맵' }).click();
  await expect(city).toHaveClass(/is-current/);
  await expect(mapModal.locator('.pk-tmap-player-head')).toBeVisible();
  await snap(page, '07_town_map_player_head.png');
  await page.keyboard.press('Escape');
  await controls.locator('[data-pk-action="next"]').click();
  await expect(page.locator('.pk-header')).toContainText('축복시티');

  // Bag + HM Field Skills tab
  await page.locator('.pk-quick-menu button', { hasText: '가방' }).click();
  const bagModal = page.locator('.pk-modal-backdrop[data-pk-modal="bag"]');
  await expect(bagModal).toBeVisible();
  await expect(bagModal.locator('.pk-bagx-sprite')).toHaveCSS('background-image', /bag_sprite_(male|female)\.png/);
  await snap(page, '06_bag_clean.png', LEGACY_SHOT_DIR);
  await assertNoBrokenImages(page, 'bag');
  await bagModal.getByRole('button', { name: /비전머신/ }).click();
  await expect(bagModal).toContainText('바위깨기');
  await expect(bagModal).toContainText('공중날기');
  await page.keyboard.press('Escape');

  // Party + Summary
  await page.locator('.pk-quick-menu button', { hasText: '포켓몬' }).click();
  const partyModal = page.locator('.pk-modal-backdrop[data-pk-modal="party"]');
  await expect(partyModal).toBeVisible();
  await expect(partyModal.locator('.pk-party-card')).toHaveCount(6);
  await partyModal.locator('.pk-party-card').first().click();
  await partyModal.getByRole('button', { name: '능력치를 본다' }).click();
  const partyDetail = partyModal.locator('.pk-pkd-layer');
  await expect(partyDetail).toBeVisible();
  await expect(partyDetail.locator('[data-pk-total="bst"]')).toContainText('BST');
  const mark = partyDetail.locator('[data-pk-detail-mark="0"]');
  await mark.click();
  await expect(mark).toHaveAttribute('aria-pressed', 'true');
  await assertNoBrokenImages(page, 'party-summary');
  await page.keyboard.press('Escape');
  await expect(partyDetail).toBeHidden();
  await page.keyboard.press('Escape');

  // Pokédex
  await page.locator('.pk-quick-menu button', { hasText: '도감' }).click();
  const dexModal = page.locator('.pk-modal-backdrop[data-pk-modal="pokedex"]');
  await expect(dexModal).toBeVisible();
  await expect(dexModal).toContainText('신오도감');
  await expect(dexModal.getByRole('button', { name: '전국도감' })).toHaveCount(0);
  await expect(dexModal).toContainText('전국도감은 챔피언이 된 뒤 연구소에서 받아요');
  await expect(dexModal.locator('.pk-dexx-row')).toHaveCount(210);
  await dexModal.locator('.pk-dexx-row.is-caught').filter({ hasText: '불꽃숭이' }).click();
  await expect(dexModal.locator('.pk-dexx-detail')).toContainText('불꽃숭이');
  await dexModal.locator('.pk-dexx-row.is-caught').filter({ hasText: '모부기' }).click();
  await expect(dexModal.locator('.pk-dexx-detail')).toContainText('어린잎포켓몬');
  await expect(dexModal.locator('.pk-dexx-detail')).toContainText('흙으로 만들어진 등껍질은 물을 먹으면 한층 단단해진다. 호수 근처에서 살고 있다.');
  await snap(page, '07_pokedex_sinnoh_locked.png', LEGACY_SHOT_DIR);
  await page.keyboard.press('Escape');

  // PC Box + Cross-Region Bank LOCKED before Champion
  await page.evaluate(async () => {
    const st = window.__pkDebug.getState();
    st.crossRegionBank = [st.regions.sinnoh.party[0]];
    st.regions.sinnoh.championCleared = false;
    await window.__pkDebug.setState(st);
  });
  await page.locator('.pk-quick-menu button', { hasText: 'PC' }).click();
  const pcModal = page.locator('.pk-modal-backdrop[data-pk-modal="pc-box"]');
  await expect(pcModal).toBeVisible();
  await expect(pcModal.locator('.pk-pcx-slot')).toHaveCount(30);
  await expect(pcModal).toContainText('재효의 PC');
  await expect(pcModal.getByRole('button', { name: /벽지/ })).toHaveCount(0);
  await expect(pcModal.getByText(/\bVP\b/)).toHaveCount(0);
  await pcModal.locator('[data-pk-pc-mode="bank"]').click();
  await expect(pcModal).toContainText('챔피언');
  await page.keyboard.press('Escape');

  // Cross-Region Bank UNLOCKED after Champion + Trainer Card w/ 8 badges & Hall of Fame
  await page.evaluate(async () => {
    const st = window.__pkDebug.getState();
    const rs = st.regions.sinnoh;
    rs.badges = ['coal', 'forest', 'relic', 'cobble', 'fen', 'mine', 'icicle', 'beacon'];
    rs.championCleared = true;
    rs.hallOfFame = [{ clearedAt: Date.now(), party: [{ key: '390', nameKo: '불꽃숭이', level: 5 }] }];
    await window.__pkDebug.setState(st);
  });
  await page.locator('.pk-quick-menu button', { hasText: 'PC' }).click();
  await expect(page.locator('.pk-modal-backdrop[data-pk-modal="pc-box"]')).toBeVisible();
  await page.locator('.pk-modal-backdrop[data-pk-modal="pc-box"]').locator('[data-pk-pc-mode="bank"]').click();
  await expect(page.locator('.pk-modal-backdrop[data-pk-modal="pc-box"]')).toContainText('불꽃숭이');
  await page.keyboard.press('Escape');

  await page.locator('.pk-quick-menu button', { hasText: '트레이너 카드' }).click();
  const cardModal = page.locator('.pk-modal-backdrop[data-pk-modal="trainer-card"]');
  await expect(cardModal).toBeVisible();
  await expect(cardModal).toContainText('챔피언');
  await assertNoBrokenImages(page, 'trainer-card');
  await page.keyboard.press('Escape');

  await page.evaluate(async () => {
    const debug = window.__pkDebug;
    const save = debug.getState();
    const rs = save.regions.sinnoh;
    const db = debug.getDb();
    const { advanceStage } = await import('/v2/games/pokemon/engine/story.mjs');
    const stage = db.story.stages.find(stage => stage.id === 'pg_fight_area');
    rs.stageId = stage.id;
    rs.stageProgress = { dialogueIdx: stage.dialogues.length, trainerIdx: stage.trainers.length, rivalDone: true, afterDialogueIdx: stage.afterDialogues.length };
    advanceStage(db, rs);
    await debug.setState(save);
  });
  await expect.poll(async () => (await region()).completedStages).toContain('pg_fight_area');
  await page.getByRole('button', { name: '도감', exact: true }).click();
  await expect(dexModal.getByRole('button', { name: '신오도감' })).toBeVisible();
  await dexModal.getByRole('button', { name: '전국도감' }).click();
  await expect(dexModal.locator('.pk-dexx-row')).toHaveCount(474); // 445 + 성도 Wave 1의 29종
  const dexIds = (await dexModal.locator('.pk-dexx-no').allTextContents()).map(Number);
  expect(dexIds).toEqual([...dexIds].sort((a, b) => a - b));
  await snap(page, '08_pokedex_national_unlocked.png', LEGACY_SHOT_DIR);
  await page.keyboard.press('Escape');

  // Boss AI uses one potion before our status move and updates the enemy HUD.
  await page.evaluate(async () => {
    const st = window.__pkDebug.getState();
    const rs = st.regions.sinnoh;
    const gym = window.__pkDebug.getDb().story.stages.find((s) => s.id === 'ch02_oreburgh_gym');
    rs.stageId = gym.id;
    rs.repelRemaining = 0;
    rs.repelActiveType = null;
    rs.stageProgress = { dialogueIdx: gym.dialogues.length, trainerIdx: gym.trainers.length };
    await window.__pkDebug.setState(st);
  });
  await page.evaluate(() => { window.__pkFastAnim = false; });
  await next.click();
  const vs = page.locator('.pk-vs-banner');
  await expect(vs).toContainText('강석');
  await page.waitForTimeout(800);
  await expect(vs).toBeVisible();
  await expect(page.locator('.pk-enemy-shadow')).toBeHidden();
  await expect(page.locator('.pk-cmd-fight')).toBeHidden();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(vs.locator('.pk-vs-hint')).toHaveCSS('opacity', '0.95');
  await vs.click();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(vs).toBeHidden();
  await expect(page.locator('.pk-cmd-fight')).toBeEnabled();
  await page.evaluate(() => { window.__pkFastAnim = true; });
  await page.locator('.pk-cmd-fight').click();
  await expect(page.locator('.pk-eff-badge').first()).toBeVisible();
  await page.getByRole('button', { name: /뒤로/ }).click();
  await page.evaluate(async () => {
    const st = window.__pkDebug.getState();
    st.regions.sinnoh.activeBattle.enemySide.team[0].hp = 1;
    await window.__pkDebug.setState(st);
  });
  await page.locator('.pk-cmd-fight').click();
  await page.locator('.pk-move-btn').filter({ hasText: '째려보기' }).click();
  await expect(page.locator('.pk-cmd-fight')).toBeEnabled();
  const bossBattle = (await region()).activeBattle;
  expect(bossBattle.enemyHealItems).toEqual(['potion']);
  expect(bossBattle.log.filter((line) => line.includes('상처약'))).toHaveLength(1);
  const enemy = bossBattle.enemySide.team[0];
  expect(enemy.hp).toBe(21);
  await expect(page.locator('.pk-hud-enemy .pk-hp-text')).toHaveText(Math.ceil(2100 / enemy.maxHp) + '%');

  await page.evaluate(async () => {
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const debug = window.__pkDebug;
    const save = debug.getState();
    const team = save.regions.sinnoh.activeBattle.enemySide.team;
    team[0] = createMon(debug.getDb(), '445', 50);
    team[1].hp = 0;
    await debug.setState(save);
  });
  await expect(tray).toHaveAttribute('aria-label', '남은 포켓몬 2/3');
  await expect(tray.locator('[data-state="fnt"]')).toHaveCount(1);
  await assertEnemyFeet(page, '445');

  for (const key of ['448', '468', '41', '487_origin']) {
    await page.evaluate(async key => {
      const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
      const debug = window.__pkDebug;
      const save = debug.getState();
      save.regions.sinnoh.activeBattle.enemySide.team[0] = createMon(debug.getDb(), key === '487_origin' ? '487-origin' : key, 50);
      await debug.setState(save);
    }, key);
    const margin = await assertEnemyFeet(page, key, ['468', '41'].includes(key) ? 12 : 0);
    if (key === '468') await snap(page, '09_floating_shadow_togekiss.png', LEGACY_SHOT_DIR);
    if (key === '487_origin') console.log(`Giratina Origin top clearance: ${margin.toFixed(2)}px`);
  }

  await setStage('ch02_jubilife', quizIndex);
  await page.evaluate(async () => {
    const debug = window.__pkDebug;
    const save = debug.getState();
    const rs = save.regions.sinnoh;
    // Level 100: no level-up recomputes these stats, and the lead stands for the whole run (it goes on after this road).
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const { level, exp, stats, maxHp } = createMon(debug.getDb(), rs.party[0].key, 100);
    Object.assign(rs.party[0], { level, exp, maxHp, hp: 1, stats: { ...stats, atk: 999, spa: 999, spe: 999 } });
    rs.party[0].moves = [{ slug: 'flamethrower', pp: 40, maxPp: 40 }];
    rs.bag['quick-ball'] = 10;
    await debug.setState(save);
  });
  const speed = page.locator('input[data-pk-switch="speed"]');
  const speedModal = page.locator('[data-pk-modal="speed"]');
  const beforeSpeed = await region();
  await speed.click();
  await expect(speedModal.getByRole('button').filter({ hasText: /앞으로 쌓이는 포인트만|전부 사용|그만두다/ })).toHaveCount(3);
  await expect(speedModal.getByRole('button', { name: '앞으로 쌓이는 포인트만' })).toBeVisible();
  await speedModal.getByRole('button', { name: '그만두다' }).click();
  await expect(speed).not.toBeChecked();
  await speed.click();
  await page.evaluate(async () => {
    const { getStageProgressSummary } = await import('/v2/games/pokemon/engine/story.mjs');
    // A scene the player is about to read may open with its cut; nothing may stand between the battles.
    const telling = () => Boolean(getStageProgressSummary(window.__pkDebug.getDb(), window.__pkDebug.getState().regions.sinnoh).lines);
    const random = Math.random;
    Math.random = () => 0.4;
    window.__pkFastAnim = false;
    const interruptions = [];
    const observer = new MutationObserver((records) => {
      for (const { addedNodes, target, attributeName } of records) {
        if (attributeName === 'hidden' && target.matches('.pk-scene-cut, .pk-vs-banner') && !target.hidden
          && !(target.matches('.pk-scene-cut') && telling())) {
          interruptions.push(target.className);
        }
        for (const node of addedNodes) {
          if (node instanceof HTMLElement && node.matches('[data-pk-modal]')) {
            interruptions.push(node.dataset.pkModal);
          }
        }
      }
    });
    observer.observe(document.querySelector('.game-host'), {
      childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'],
    });
    window.__pkSpeedModalCheck = () => {
      observer.disconnect();
      Math.random = random;
      window.__pkFastAnim = true;
      return interruptions;
    };
  });
  await speedModal.getByRole('button', { name: /전부 사용/ }).click();
  await expect(speedModal).toBeHidden();
  await expect(speed).toBeChecked();
  // Every scene waits for the player, with the points kept; read on and speed mode goes on by itself.
  await expect(page.locator('.game-host')).toContainText('이야기를 읽으면 이어서 싸워요');
  await expect(page.locator('#pointsChip b')).not.toHaveText('0 P');
  await expect.poll(async () => {
    const answer = page.locator('.pk-ctrl-choices button').or(page.getByRole('button', { name: /^체육관$/ })).first();
    if (await answer.isVisible()) {
      await page.waitForTimeout(450); // taps in quick succession are held back on a fresh panel
      await answer.click({ timeout: 1000 }).catch(() => {});
    }
    if (await page.locator('#pointsChip b').textContent() !== '0 P') await page.keyboard.press('Enter');
    return page.locator('#pointsChip b').textContent();
  }, { timeout: 40000, intervals: [150] }).toBe('0 P');
  await expect.poll(async () => (await region()).completedStages).toContain('ch02_route_203');
  await expect.poll(async () => (await region()).party.length).toBeGreaterThan(beforeSpeed.party.length);
  const afterSpeed = await region();
  expect(afterSpeed.pointsSpent - beforeSpeed.pointsSpent
    - (afterSpeed.playTurns - beforeSpeed.playTurns)).toBeGreaterThanOrEqual(1); // a rest at the Center on the way: 1 P
  expect(afterSpeed.party[0].hp).toBeGreaterThan(1);
  await expect(page.locator('[data-pk-modal]:visible')).toHaveCount(0);
  // The rival's battle opens from the scene the player read: it reports back like any battle opened by hand.
  expect((await page.evaluate(() => window.__pkSpeedModalCheck())).filter((name) => name !== 'battle-result')).toEqual([]);

  const spentBeforeStudy = (await region()).pointsSpent;
  await navTo(page, 'home');
  await page.locator('.decktile:not([data-recent])').filter({ hasText: 'PointSeed' }).locator('[data-action="study"][data-mode="continue"]').click();
  await page.locator('.decktile:not([data-recent])').filter({ hasText: 'PointSeed' }).locator('.study-how [data-as=""]').click();
  await page.locator('[data-action="study-submit"]').click();
  await page.locator('[data-action="study-rate"][data-rating="known"]').click();
  await navTo(page, 'game');
  await expect.poll(async () => (await region()).pointsSpent).toBe(spentBeforeStudy + 1);
  await speed.click();
  await expect(speed).not.toBeChecked();

  // Earn the point for the mobile battle turn with speed mode off.
  await navTo(page, 'home');
  await page.locator('.decktile:not([data-recent])').filter({ hasText: 'PointSeed' }).locator('[data-action="study"][data-mode="continue"]').click();
  await page.locator('.decktile:not([data-recent])').filter({ hasText: 'PointSeed' }).locator('.study-how [data-as=""]').click();
  await page.locator('[data-action="study-submit"]').click();
  await page.locator('[data-action="study-rate"][data-rating="known"]').click();
  await navTo(page, 'game');

  // Lines the speed run left waiting (a lost battle, items) take the first taps.
  const waiting = page.locator('.pk-evt-line');
  while (await waiting.isVisible()) await waiting.click();
  const mobileShots = process.env.PK_MOBILE_SHOTS_DIR || '';
  const quick = (name) => page.locator('.pk-quick-menu').getByRole('button', { name, exact: true });
  const close = (modal) => modal.getByRole('button', { name: '닫기', exact: true }).first();
  await page.setViewportSize({ width: 390, height: 844 });
  await setStage('ch01_route_202', 1);
  const items = JSON.parse(fs.readFileSync(new globalThis.URL('../../public/v2/games/pokemon/data/items.json', import.meta.url)));
  await page.evaluate(async (slugs) => {
    const save = window.__pkDebug.getState();
    const rs = save.regions.sinnoh;
    rs.repelRemaining = 0;
    rs.repelActiveType = null;
    rs.bag = Object.fromEntries(slugs.map((slug) => [slug, 3]));
    await window.__pkDebug.setState(save);
  }, ['poke-ball', 'great-ball', 'repel', ...Object.keys(items).filter((slug) =>
    !['poke-ball', 'great-ball', 'repel'].includes(slug)).slice(0, 20)]);
  await quick('타운맵').click();
  const lockedCity = mapModal.locator('[data-pk-map-zone="SUNYSHORE_CITY"]');
  await expect(lockedCity).toHaveClass(/is-locked/);
  await expect(city).toHaveClass(/is-visited/);
  const zones = await mapModal.locator('.pk-tmap-zone').evaluateAll((elements) => elements.map((zone) => ({
    name: zone.dataset.pkMapZone,
    height: zone.getBoundingClientRect().height,
    expected: zone.parentElement.getBoundingClientRect().height * parseFloat(zone.style.height) / 100,
    lockedTown: zone.matches('.is-locked:not(.is-terrain)'),
  })));
  expect(zones.filter(({ lockedTown }) => lockedTown).length).toBeGreaterThan(0);
  for (const { name, height, expected, lockedTown } of zones) {
    expect(Math.abs(height - expected), name).toBeLessThanOrEqual(1.5);
    if (lockedTown) expect(height, name).toBeLessThan(28);
  }
  const touch = await page.context().newCDPSession(page);
  await touch.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await tapMapZone(touch, lockedCity);
  await expect(info).toContainText('물가시티');
  await expect(info).toContainText('아직 안 가 본 곳');
  await assertMobileLayout(page, 'mobile town map');
  await expect(mapModal.locator('.pk-tmap-player-head')).toHaveAttribute('src', /head_(male|female)\.png$/);
  const mobileMapShot = await capture(page);
  await snap(page, '01_mobile_town_map.png', mobileShots);
  await tapMapZone(touch, city);
  await expect(info).toContainText('무쇠시티');
  await touch.send('Emulation.setTouchEmulationEnabled', { enabled: false });
  await touch.detach();
  await close(mapModal).click();

  await page.setViewportSize({ width: 390, height: 700 });
  // The compact standalone game can fit entirely in Chrome's viewport. Add
  // trailing page content so window scrolling is exercised without resizing the game.
  await page.evaluate(async () => {
    // Let the previous modal close finish restoring its scroll position.
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    const footer = document.createElement('div');
    footer.id = 'pk-test-scroll-space';
    footer.style.cssText = 'position:absolute; top:840px; height:1px; width:1px; pointer-events:none';
    document.body.append(footer);
    window.scrollTo(0, 120);
  });
  const initialY = await page.evaluate(() => window.scrollY);
  expect(initialY).toBeGreaterThanOrEqual(100);
  const checkScroll = (label) => assertScrollPosition(page, initialY, label);
  await clickInViewport(page, dialogue);
  await expect(dialogue).toContainText('포켓몬은 건강한 상태면');
  await checkScroll('dialogue');
  await clickInViewport(page, skip);
  await checkScroll('skip dialogue');
  await snapPair(page, mobileMapShot, '10_mobile_road_and_map.png');
  await clickInViewport(page, controls.locator('[data-pk-action="wild"]'));
  await expect(page.locator('.pk-stage.is-battle')).toBeVisible();
  await checkScroll('start battle');
  const fight = page.locator('.pk-cmd-fight');
  await clickInViewport(page, fight);
  await expect(page.locator('.pk-moves-grid')).toBeVisible();
  await checkScroll('fight');
  await expect(tray).toBeHidden();
  // On a phone the picture is the computer's, only smaller: the row of balls has its place above the player's own window.
  await expect(playerTray).toBeVisible();
  await expect(playerTray.locator('[data-state]')).toHaveCount(6);
  const initialTurns = (await region()).playTurns;
  await clickInViewport(page, page.locator('.pk-move-btn').first());
  await checkScroll('select move');
  await expect.poll(async () => (await region()).playTurns).toBe(initialTurns + 1);
  await checkScroll('turn finished');
  await assertHeaderFits(page);
  await assertMobileLayout(page, 'mobile battle');
  await snap(page, '02_mobile_battle_scrolled.png', mobileShots);

  for (const [name, modal, action, selected] of [
    ['타운맵', mapModal, lockedCity.locator('.pk-tmap-piece').first(), '물가시티'],
    ['가방', bagModal, bagModal.getByRole('button', { name: /비전머신/ }), '바위깨기'],
    ['도감', dexModal, dexModal.locator('.pk-dexx-row').filter({ hasText: '모부기' }).first(), '어린잎포켓몬'],
    ['포켓몬', partyModal, partyModal.getByRole('button', { name: '능력치를 본다' }), '종족값'],
    ['PC', pcModal, pcModal.getByRole('button', { name: '다음 박스' }), '박스 2'],
  ]) {
    await clickInViewport(page, quick(name));
    await expect(modal).toBeVisible();
    await checkScroll(`open ${name}`);
    if (name === 'PC') {
      await pcModal.locator('[data-pk-pc-mode="region"]').click();
      await checkScroll('switch to Pokémon boxes');
    }
    if (name === '포켓몬') await partyModal.locator('.pk-party-card').first().click();
    if (name === '타운맵') await clickInViewport(page, action);
    else await action.click();
    await expect(modal).toContainText(selected);
    await checkScroll(`interact with ${name}`);
    if (name === '가방') {
      const sprayTab = bagModal.locator('[data-pk-bag-tab="held"]'); // sprays are general tools
      await sprayTab.click();
      await checkScroll('bag spray pocket');
      await expect(bagModal.locator('[data-pk-bag-peek="item:repel"]')).toBeVisible();
      await assertMobileLayout(page, 'bag spray pocket');
      await bagModal.getByRole('button', { name: '전체', exact: true }).click();
      await checkScroll('bag pocket change');
      const list = bagModal.locator('.pk-bagx-list');
      const repel = bagModal.locator('[data-pk-bag-peek="item:repel"]');
      await repel.click();
      await list.evaluate((el) => { el.scrollTop = 70; });
      const before = await list.evaluate((el) => el.scrollTop);
      expect(before).toBeGreaterThan(0);
      await bagModal.getByRole('button', { name: '사용한다' }).click();
      await expect.poll(async () => (await region()).bag.repel).toBe(2);
      await expect(repel.locator('.pk-bagx-count')).toHaveText('×2');
      expect(Math.abs(await list.evaluate((el) => el.scrollTop) - before)).toBeLessThanOrEqual(2);
      await checkScroll('bag rerender after using repel');
    }
    await assertMobileLayout(page, name);
    if (name === '포켓몬') await page.keyboard.press('Escape');
    await close(modal).click();
    await expect(modal).toBeHidden();
    await checkScroll(`close ${name}`);
  }

  await page.locator('#pk-test-scroll-space').evaluate((el) => el.remove());
  await page.setViewportSize({ width: 390, height: 844 });
  await quick('PC').click();
  await expect(pcModal).toContainText('재효의 PC');
  await pcModal.locator('.pk-pcx-pslot:not(.is-empty)').first().click();
  for (const selector of ['.pk-pcx-mark', '.pk-pcx-nav']) {
    const buttons = pcModal.locator(selector);
    expect(await buttons.count()).toBeGreaterThan(0);
    for (const height of await buttons.evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().height))) {
      expect(height, selector).toBeLessThan(44);
    }
  }
  await assertMobileLayout(page, 'mobile PC');
  if (mobileShots) {
    const mark = pcModal.locator('.pk-pcx-mark').first();
    await mark.evaluate((button) => {
      const body = button.closest('.pk-modal-body');
      const clipped = button.getBoundingClientRect().bottom - body.getBoundingClientRect().bottom;
      if (clipped > 0) body.scrollTop += clipped + 16;
    });
    await expect(mark).toBeInViewport();
    await expect(pcModal.locator('.pk-pcx-nav').first()).toBeInViewport();
    await snap(page, '03_mobile_pc_compact.png', mobileShots);
  }
  await close(pcModal).click();

  await page.locator('.pk-quick-menu button', { hasText: '지방' }).click();
  await expect(page.locator('.pk-modal-backdrop[data-pk-modal="region-hub"]')).toBeVisible();
  const mobileOverflowHub = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(mobileOverflowHub, 'Mobile region hub should not overflow horizontally').toBe(true);
  await page.keyboard.press('Escape');

  await navTo(page, 'home');
  await page.locator('.decktile:not([data-recent])').filter({ hasText: 'PointSeed' }).locator('[data-action="study"][data-mode="continue"]').click();
  await page.locator('.decktile:not([data-recent])').filter({ hasText: 'PointSeed' }).locator('.study-how [data-as=""]').click();
  await page.locator('[data-action="study-submit"]').click();
  await page.locator('[data-action="study-rate"][data-rating="known"]').click();
  await navTo(page, 'game');
  const resetPoints = page.locator('#pointsChip b');
  await expect(resetPoints).toHaveText('1 P');
  await page.locator('.pk-quick-menu button', { hasText: '지방' }).click();
  await hub.getByRole('button', { name: '현재 지방 초기화' }).click();
  await expect(hub.getByRole('button', { name: '초기화하기' })).toHaveCount(0);
  await hub.getByRole('button', { name: '계속', exact: true }).click();
  expect((await region()).party.length).toBeGreaterThanOrEqual(1);
  await hub.getByRole('button', { name: '초기화하기' }).click();
  await expect.poll(async () => (await region()).party).toHaveLength(0);
  await expect(resetPoints).toHaveText('1 P');

  // 8. Unmount cleanly when Game Mode turned off
  await hub.getByRole('button', { name: '신오 모험 시작' }).click();
  await expect(hub).toBeHidden();
  await navTo(page, 'settings');
  await page.locator('#gameModeSwitch').uncheck();
  await expect(page.locator('[data-nav="game"]')).toHaveCount(0);

  expect(await page.evaluate(() => typeof window.__pkDebug)).toBe('undefined');
  expect(pageErrors, 'Zero page errors expected').toEqual([]);
  expect(consoleErrors, 'Zero console errors expected').toEqual([]);
});

test('Pokémon DEV: administrator tools, free battle and exact save restoration', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.addInitScript(() => {
    window.__pkFastAnim = true;
    document.addEventListener('DOMContentLoaded', () => {
      const icon = document.createElement('link');
      icon.rel = 'icon';
      icon.href = '/icons/icon-192.png';
      document.head.append(icon);
    }, { once: true });
    document.addEventListener('error', (event) => {
      if (event.target instanceof HTMLImageElement && event.target.closest('.game-host')) {
        console.error('Game image failed to load', event.target.src);
      }
    }, true);
  });

  const adminEmail = 'songjh000043@gmail.com';
  const dev = page.locator('input[data-pk-switch="dev"]');
  const gear = page.locator('[data-pk-action="dev-panel"]');
  const panel = page.locator('[data-pk-modal="dev"]');
  const close = page.locator('.pk-modal-backdrop .pk-close-btn');
  const points = page.locator('.pk-points-pill');
  const region = () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);

  await openSite(page);
  await enableGameAndOpen(page);
  const hub = page.locator('[data-pk-modal="region-hub"]');
  await hub.getByRole('button', { name: /신오/ }).first().click();
  await expect(dev).toHaveCount(0);
  await page.evaluate((email) => window.__dcSetGameUser({ email, isAdmin: false }), adminEmail);
  await expect(page.locator('.pk-dialogue')).toBeVisible();
  await expect(dev).toHaveCount(0);
  await page.evaluate((email) => window.__dcSetGameUser({ email, isAdmin: true }), adminEmail);
  await expect(dev).not.toBeChecked();

  await page.evaluate(async () => {
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const debug = window.__pkDebug;
    const save = debug.getState();
    const rs = save.regions.sinnoh;
    rs.party = [createMon(debug.getDb(), '390', 12)];
    rs.bag = { potion: 3, repel: 2 };
    rs.money = 4321;
    await debug.setState(save);
  });
  const original = await region();
  const originalPoints = await points.textContent();
  expect(originalPoints).toContain('0 P');
  await expect(dev).toHaveAttribute('role', 'switch');
  await expect(page.locator('input[data-pk-switch="speed"]')).toHaveAttribute('role', 'switch');
  await dev.click();
  await expect(dev).toBeChecked();
  await expect(panel).toBeHidden();
  await expect.poll(async () => (await region()).party.length).toBe(1);
  const map = page.locator('[data-pk-modal="town-map"]');
  const openMap = () => page.locator('.pk-quick-menu button', { hasText: '타운맵' }).click();
  const zone = (id) => map.locator(`[data-pk-map-zone="${id}"] .pk-tmap-piece`).first();
  await openMap();
  await expect(map.locator('.pk-tmap-zone.is-available')).toHaveCount(61);
  await expect(map.locator('[aria-disabled="true"]')).toHaveCount(0);
  await expect(map).toContainText('모든 지역');
  const flightCheck = await page.evaluate(async () => {
    const { flyTo } = await import('/v2/games/pokemon/engine/story.mjs');
    const { getSinnohMapInfo } = await import('/v2/games/pokemon/ui/town_map.mjs');
    const info = getSinnohMapInfo();
    const db = window.__pkDebug.getDb();
    const rs = window.__pkDebug.getState().regions.sinnoh;
    const normal = { ...rs, devMode: false, hms: ['fly'] };
    return {
      blocked: [...info.places, ...info.terrain].filter(({ id }) => !flyTo(db, rs, id, info).ok),
      unknown: flyTo(db, rs, 'NOT_ON_MAP', info).ok,
      unvisited: flyTo(db, normal, 'SNOWPOINT_CITY', info).ok,
      terrain: flyTo(db, normal, 'ROUTE_202', info).ok,
    };
  });
  expect(flightCheck).toEqual({ blocked: [], unknown: false, unvisited: false, terrain: false });
  await zone('SNOWPOINT_CITY').hover();
  await snap(page, 'dev_fly_map.png');
  // An open rumour should not intercept the flight.
  await zone('SNOWPOINT_CITY').click();
  await expect(page.locator('.pk-header')).toContainText('선단시티');
  await expect(page.locator('[data-pk-gate="pg_regigigas"]')).toBeEnabled();
  // The city's own roads are there too, and so are a road's when flown straight to it.
  await expect(page.locator('[data-pk-gate="rt_acuity_lakefront"]')).toBeEnabled();
  await snap(page, 'dev_snowpoint.png');
  await openMap();
  await zone('LAKE_ACUITY').click();
  await expect(page.locator('[data-pk-gate="rt_acuity_lakefront"]')).toBeEnabled();
  await snap(page, 'dev_lake_acuity.png');
  await page.locator('.pk-dev-row [data-pk-dev="back"]').click();
  await expect(page.locator('.pk-header')).toContainText('선단시티');
  await openMap();
  await zone('ROUTE_202').click();
  await expect(page.locator('.pk-header')).toContainText('202번도로');
  await page.locator('[data-pk-gate="ch01_route_202"]').click();
  await expect.poll(async () => (await region()).stageId).toBe('ch01_route_202');
  await page.locator('.pk-dev-row [data-pk-dev="back"]').click();
  await expect(page.locator('[data-pk-town-map-id="ROUTE_202"]')).toBeVisible();
  await page.locator('.pk-dev-row [data-pk-dev="back"]').click();
  await expect(page.locator('.pk-header')).toContainText('선단시티');
  await openMap();
  await zone('VICTORY_ROAD').click();
  await expect(page.locator('.pk-header')).toContainText('챔피언로드');
  await openMap();
  await zone('POKEMON_LEAGUE').click();
  await expect(page.locator('.pk-header')).toContainText('포켓몬리그');
  await snap(page, 'dev_fly_league.png');
  const desktop = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  await openMap();
  await zone('GREAT_MARSH').click();
  await expect(page.locator('[data-pk-town-map-id="GREAT_MARSH"]')).toBeVisible();
  await snap(page, 'dev_fly_mobile.png');
  await page.setViewportSize(desktop);
  await page.getByRole('button', { name: /원래 위치로/ }).click();
  await expect.poll(async () => (await region()).currentFlyId).toBeFalsy();
  expect((await region()).visitedFlyIds).toEqual(original.visitedFlyIds);
  expect((await region()).hms).toEqual(original.hms);
  await page.getByRole('button', { name: 'PC', exact: true }).click();
  const pc = page.locator('[data-pk-modal="pc-box"]');
  await pc.locator('[data-pk-pc-mode="bank"]').click();
  await expect(pc).toContainText('개발자 모드에서는 전국 PC가 잠겨요');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '도감', exact: true }).click();
  const dex = page.locator('[data-pk-modal="pokedex"]');
  await expect(dex.getByRole('button', { name: '신오도감' })).toBeVisible();
  await dex.getByRole('button', { name: '전국도감' }).click();
  await expect(dex.locator('.pk-dexx-row')).toHaveCount(474); // 445 + 성도 Wave 1의 29종
  await page.keyboard.press('Escape');
  await page.locator('.pk-quick-menu').getByRole('button', { name: '포켓몬', exact: true }).click();
  await expect(page.locator('[data-pk-modal="party"] .pk-party-card:not(.is-empty)')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await gear.click();
  const modalSwitch = panel.locator('[data-pk-switch="dev-modal"]');
  await expect(modalSwitch).toHaveAttribute('role', 'switch');
  await expect(modalSwitch).toBeChecked();

  const arceus = (await region()).party[0];
  expect(arceus).toMatchObject({ key: '493', level: 100, shiny: true });
  expect(arceus.moves.map(({ slug }) => slug)).toEqual([
    'judgment', 'spacial-rend', 'roar-of-time', 'phantom-force',
  ]);
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });

  for (const destination of ['파티에 추가', 'PC 박스에 추가']) {
    await panel.getByLabel('포켓몬 검색').fill('445');
    await expect(panel.getByLabel('포켓몬 선택')).toHaveValue('445');
    await panel.getByRole('button', { name: destination, exact: true }).click();
  }
  await expect.poll(async () => (await region()).party.map(({ key }) => key)).toContain('445');
  await expect.poll(async () => (await region()).boxes.flat().filter(Boolean).map(({ key }) => key)).toContain('445');

  await panel.getByRole('button', { name: '기술머신 ×999' }).click();
  await page.getByLabel('기술머신 검색').fill('splash');
  const tm = page.locator('[data-pk-tm="splash"]');
  await expect(tm).toContainText('×999');
  await tm.click();
  await page.locator('[data-pk-bag-act="teach"]').click();
  await page.locator('.pk-target-card').filter({ hasText: '한카리아스' }).click();
  await page.locator('[data-pk-modal="move-learn"] .is-pick').first().click();
  await expect(tm).toContainText('×999');
  expect((await region()).party.find(({ key }) => key === '445').moves.map(({ slug }) => slug)).toContain('splash');
  await close.click();

  await gear.click();
  await panel.getByLabel('이동할 이야기').selectOption('ch02_route_203');
  await panel.getByRole('button', { name: '이동', exact: true }).click();
  await expect.poll(async () => (await region()).stageId).toBe('ch02_route_203');
  await gear.click();
  await panel.getByRole('button', { name: '직전으로 되돌리기' }).click();
  await expect.poll(async () => (await region()).stageId).toBe(original.stageId);
  await expect(panel).toBeVisible();
  await panel.getByLabel('이동할 이야기').selectOption('ch02_route_203');
  await panel.getByRole('button', { name: '이동', exact: true }).click();
  await expect.poll(async () => (await region()).stageId).toBe('ch02_route_203');
  const skipScene = page.getByRole('button', { name: '이 장면 건너뛰기' });
  await skipScene.click();
  // The rival stands at the entrance: he is beaten first.
  await expect(page.locator('.pk-stage.is-battle')).toBeVisible();
  await page.locator('[data-pk-dev="skip-battle"]').click();
  await skipScene.click();
  const explore = page.locator('[data-pk-action="wild"]');
  await expect(explore).toContainText('모험하기');

  await gear.click();
  const wild = panel.locator('[data-pk-switch="dev-spray"]');
  const header = page.locator('.pk-header');
  await expect(wild).toHaveAttribute('role', 'switch');
  await expect(wild).not.toBeChecked();
  await wild.click();
  await expect(wild).toBeChecked();
  await expect(header).toContainText('야생 차단 중');
  await expect(header).not.toContainText('회 남음');
  await wild.click();
  await expect(wild).not.toBeChecked();
  await expect(header).not.toContainText(/야생 차단 중|회 남음/);
  await close.click();
  await expect(explore).toContainText('모험하기');
  expect(Object.values((await region()).bag).every((quantity) => quantity === 999)).toBe(true);
  await explore.click();
  const fight = page.locator('.pk-cmd-fight');
  await expect(fight).toBeVisible();
  // Make the opponent land a damaging move with guaranteed paralysis before Arceus acts.
  await page.evaluate(async () => {
    const debug = window.__pkDebug;
    const save = debug.getState();
    const { team } = save.regions.sinnoh.activeBattle.enemySide;
    // Whoever turned up (a wild Pokémon or a trainer of the road) has one Pokémon: the battle ends with one move.
    team.length = 1;
    const enemy = team[0];
    enemy.stats.spe = 1000;
    enemy.moves = [{ slug: 'nuzzle', pp: 20, maxPp: 20 }];
    await debug.setState(save);
  });
  const shiny = page.locator('.pk-stage img[src$="493_shiny.png"]:visible');
  await expect.poll(() => shiny.first().evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
  await assertNoBrokenImages(page, 'DEV battle');

  await fight.click();
  const moves = page.locator('.pk-move-btn');
  await expect(moves).toHaveCount(4);
  for (const name of ['심판의뭉치', '공간절단', '시간의포효', '고스트다이브']) {
    await expect(moves.filter({ hasText: name })).toBeVisible();
  }
  const before = (await region()).activeBattle;
  expect(before.enemySide.team[0].hp).toBe(before.enemySide.team[0].maxHp);
  await moves.filter({ hasText: '심판의뭉치' }).click();
  await expect.poll(async () => (await region()).activeBattle).toBeNull();
  const won = await region();
  // The rival at the entrance and this wild one.
  expect(won.battlesWon).toBe(original.battlesWon + 2);
  expect(won.pointsSpent).toBe(original.pointsSpent);
  expect(won.party.map(({ level, exp }) => ({ level, exp })))
    .toEqual(before.playerSide.team.map(({ level, exp }) => ({ level, exp })));
  expect(won.party.map(mon => mon.evs)).toEqual(before.playerSide.team.map(mon => mon.evs));
  expect(won.party[0]).toMatchObject({ hp: arceus.hp, status: null, moves: arceus.moves });
  await expect(points).toHaveText(originalPoints);

  await explore.click();
  await expect(fight).toBeVisible();
  await page.getByRole('button', { name: '배틀 건너뛰기', exact: true }).click();
  await expect.poll(async () => (await region()).activeBattle).toBeNull();
  expect((await region()).battlesWon).toBe(won.battlesWon + 1);

  await page.evaluate(async battle => {
    const debug = window.__pkDebug;
    const save = debug.getState();
    save.regions.sinnoh.activeBattle = battle;
    await debug.setState(save);
    window.__pkFastAnim = false;
  }, before);
  await expect(page.locator('.pk-enemy-shadow')).toBeVisible();
  await page.locator('.pk-cmd-pad').getByRole('button', { name: /가방/ }).click();
  await page.locator('.pk-bag-list').getByRole('button', { name: /마스터볼/ }).click();
  await expect(page.locator('.pk-sprite-enemy.pk-caught-hide')).toBeAttached();
  await expect(page.locator('.pk-enemy-shadow')).toBeHidden();
  await expect.poll(async () => (await region()).activeBattle).toBeNull();
  await gear.click();
  await modalSwitch.click();
  await expect(dev).not.toBeChecked();
  expect(JSON.stringify(await region())).toBe(JSON.stringify(original));
  await expect(points).toHaveText(originalPoints);
  await assertNoBrokenImages(page, 'DEV disabled');
  expect(errors).toEqual([]);
});

async function dragSlot(page, from, to) {
  await from.scrollIntoViewIfNeeded();
  await to.scrollIntoViewIfNeeded();
  const source = await from.boundingBox();
  const target = await to.boundingBox();
  await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
  await page.mouse.down();
  await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 12 });
  await page.mouse.up();
}

test('Pokémon PC: 18 boxes, pointer dragging, tools and persistent customization', async ({ page }) => {
  await page.addInitScript(() => { window.__pkFastAnim = true; });
  await page.setViewportSize({ width: 1280, height: 900 });
  await openSite(page);
  await enableGameAndOpen(page);
  await page.locator('[data-pk-modal="region-hub"]').getByRole('button', { name: /신오/ }).first().click();
  const region = () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
  await page.evaluate(async () => {
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const debug = window.__pkDebug;
    const save = debug.getState();
    const rs = save.regions.sinnoh;
    const mon = (key, level = 10) => createMon(debug.getDb(), key, level);
    rs.party = [createMon(debug.getDb(), '390', 10, { moves: ['scratch', 'leer', 'ember'] }), mon('393')];
    Object.assign(rs.party[0].evs, { hp: 252, atk: 120, spe: 80 });
    Object.assign(rs.party[0].ivs, { hp: 31, atk: 0 });
    rs.boxes[0] = Array.from({ length: 30 }, (_, i) => mon(i === 0 ? '387' : '396', i + 1));
    rs.bag = { 'oran-berry': 2, 'sitrus-berry': 2 };
    await debug.setState(save);
  });

  const openPC = () => page.locator('.pk-quick-menu').getByRole('button', { name: 'PC', exact: true }).click();
  await openPC();
  const pc = page.locator('[data-pk-modal="pc-box"]');
  const tool = (id) => pc.locator(`[data-pk-pc="${id}"]`);
  const boxSlot = (i) => pc.locator(`.pk-pcx-slot[data-pk-slot="${i}"]`);
  const partySlot = (i) => pc.locator(`.pk-pcx-pslot[data-pk-idx="${i}"]`);
  const boxCell = (i) => pc.locator(`.pk-pcx-boxcell[data-pk-box="${i}"]`);

  expect((await region()).boxes.map((box) => box.length)).toEqual(Array(18).fill(30));
  await expect(pc.locator('.pk-pcx-slot.is-filled')).toHaveCount(30);
  await expect(partySlot(0)).toBeVisible();
  await partySlot(0).click();
  await expect(partySlot(0)).toHaveClass(/is-selected/);
  await expect(boxSlot(0)).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  expect(await pc.locator('.pk-pcx-grid').evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(6);
  await expect(pc.locator('.pk-evcard, [data-pk-ev], [data-pk-move]')).toHaveCount(0);
  await expect(pc.locator('[data-pk-pc-mode]')).toHaveText(['신오 PC', /^전국 PC/]);
  await expect(pc.locator('.pk-pcx-modes button')).toHaveText(['포켓몬 정리', '지닌 물건 정리']);
  await expect(pc.locator('.pk-pcx-tools button')).toHaveText(['박스 목록', '다중 선택', '정렬', '검색']);
  await snap(page, '08_pc_sinnoh_national_tabs.png');
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  await snap(page, '03_pc_champions_dark.png', LEGACY_SHOT_DIR);
  await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });

  const moveSlugs = () => region().then(rs => rs.party[0].moves.map(move => move.slug));
  const originalMoves = await moveSlugs();
  await tool('detail').click();
  const detail = pc.locator('.pk-pcx-layer');
  const moveRows = detail.locator('[data-pk-move]');
  await dragSlot(page, moveRows.nth(0), moveRows.nth(1));
  await expect.poll(moveSlugs).toEqual([originalMoves[1], originalMoves[0], ...originalMoves.slice(2)]);
  await expect(detail).toContainText('개체값 (IV)');
  await expect(detail).toContainText('노력치 (EV)');
  await expect(detail.locator('[data-pk-iv="hp"]')).toHaveText('31');
  await expect(detail.locator('[data-pk-iv="atk"]')).toHaveText('0');
  await expect(detail.locator('[data-pk-ev="hp"]')).toHaveText('252');
  await expect(detail).toContainText(/종족값.*BST/);
  await expect(detail).toContainText('실수치');
  await snap(page, '09_unified_detail_bst.png');
  const updatedMoves = await moveSlugs();
  const detailMoves = detail.locator('[data-pk-move]');
  await dragSlot(page, detailMoves.nth(1), detailMoves.nth(2));
  const savedMoves = [updatedMoves[0], updatedMoves[2], updatedMoves[1], ...updatedMoves.slice(3)];
  await expect.poll(async () => (await savedSinnoh(page))?.party[0]?.moves.map(move => move.slug)).toEqual(savedMoves);
  await page.reload();
  await navTo(page, 'game');
  await openPC();
  expect(await moveSlugs()).toEqual(savedMoves);
  await tool('boxes').click();
  await expect(pc.locator('.pk-pcx-boxcell')).toHaveCount(18);
  await dragSlot(page, boxSlot(0), boxCell(1));
  await expect.poll(async () => (await region()).boxes[1][0]?.key).toBe('387');
  await boxCell(1).click();
  await pc.getByRole('button', { name: '이전 박스' }).click();
  await expect(boxSlot(0)).toHaveClass(/is-empty/);
  await pc.getByRole('button', { name: '다음 박스' }).click();
  await expect(boxSlot(0)).toHaveClass(/is-filled/);
  await dragSlot(page, boxSlot(0), partySlot(1));
  await expect.poll(async () => (await region()).party.map(({ key }) => key)).toEqual(['390', '387']);
  await expect.poll(async () => (await region()).boxes[1][0]?.key).toBe('393');
  await dragSlot(page, partySlot(1), boxSlot(0));
  await expect.poll(async () => (await region()).party.map(({ key }) => key)).toEqual(['390', '393']);
  await dragSlot(page, partySlot(1), partySlot(0));
  await expect.poll(async () => (await region()).party.map(({ key }) => key)).toEqual(['393', '390']);

  await tool('boxes').click();
  await boxSlot(0).click();
  await page.keyboard.press('Escape');
  const marks = pc.locator('.pk-pcx-mark');
  await expect(marks).toHaveCount(6);
  for (let i = 0; i < 6; i++) {
    await marks.nth(i).click();
    await expect(marks.nth(i)).toHaveAttribute('aria-pressed', 'true');
    await marks.nth(i).click();
    await expect(marks.nth(i)).toHaveAttribute('aria-pressed', 'false');
  }
  await boxSlot(0).click();
  await tool('give-item').click();
  await pc.locator('[data-pk-pc-give="oran-berry"]').click();
  await expect.poll(async () => (await region()).boxes[1][0]?.heldItem).toBe('oran-berry');
  await partySlot(0).click();
  await tool('give-item').click();
  await pc.locator('[data-pk-pc-give="sitrus-berry"]').click();
  await expect.poll(async () => (await region()).party[0]?.heldItem).toBe('sitrus-berry');
  await boxSlot(0).click();
  await tool('take-item').click();
  await expect.poll(async () => Boolean((await region()).boxes[1][0]?.heldItem)).toBe(false);
  await pc.locator('[data-pk-pc-mode="region"]').click();

  await tool('filter').click();
  await tool('search').fill('모부기');
  await expect(tool('found')).toContainText('1');
  await pc.locator('[data-pk-pc-filter="type"]').selectOption('fire');
  await expect(tool('found')).toHaveText('0마리');
  await expect(tool('found')).toBeDisabled();
  await pc.locator('[data-pk-pc-filter="type"]').selectOption('');
  await tool('search').fill('');

  await tool('rename').click();
  await tool('rename-input').fill('검증 박스');
  await tool('rename-input').press('Enter');
  await expect.poll(async () => (await savedSinnoh(page))?.boxMeta[1]?.name).toBe('검증 박스');
  await page.keyboard.press('Escape');
  await page.reload();
  await navTo(page, 'game');
  await openPC();
  await tool('boxes').click();
  await boxCell(1).click();
  await expect(tool('rename')).toHaveText('검증 박스');

  await boxCell(0).click();
  await tool('multi').click();
  await boxSlot(1).click();
  await boxSlot(2).click();
  await tool('multi-target').selectOption('2');
  await tool('multi-move').click();
  await expect.poll(async () => (await region()).boxes[2].filter(Boolean).map(({ level }) => level)).toEqual([2, 3]);
  await boxCell(2).click();
  await tool('sort').click();
  await pc.locator('[data-pk-pc-sort="dex"]').click();
  await expect(pc).toContainText('도감순');
  await expect.poll(async () => (await region()).boxes[2].filter(Boolean).map(({ level }) => level)).toEqual([3, 2]);
  await tool('multi').click();
  await boxSlot(0).click();
  await tool('release').click();
  const release = pc.getByRole('alertdialog');
  await expect(release).toBeVisible();
  await release.getByRole('button', { name: '계속' }).click();
  await expect(release).toContainText('정말로 놓아줄까요?');
  await release.getByRole('button', { name: '놓아주기' }).click();
  await expect.poll(async () => (await region()).boxes[2].filter(Boolean)).toHaveLength(1);
  await pc.locator('.pk-close-btn').click();
  await expect(pc).toBeHidden();

  await page.locator('.pk-quick-menu').getByRole('button', { name: '포켓몬', exact: true }).click();
  const cards = page.locator('[data-pk-modal="party"] .pk-party-card');
  await dragSlot(page, cards.nth(1), cards.nth(0));
  await expect.poll(async () => (await region()).party.map(({ key }) => key)).toEqual(['390', '393']);
  await page.keyboard.press('Escape');

  await page.evaluate(async () => {
    const debug = window.__pkDebug;
    const save = debug.getState();
    save.regions.sinnoh.party.length = 1;
    await debug.setState(save);
  });
  await openPC();
  await tool('boxes').click();
  await boxCell(17).click();
  await dragSlot(page, partySlot(0), boxSlot(0));
  await expect(pc).toContainText('파티에 한 마리는 남겨 두어야 해요.');
  expect((await region()).boxes[17].filter(Boolean)).toHaveLength(0);
  await partySlot(0).click();
  await tool('release').click();
  await expect(pc.getByRole('alertdialog')).toHaveCount(0);
  await expect(pc).toContainText('파티에 한 마리는 남아 있어야 해요');
  expect((await region()).party).toHaveLength(1);
});

test('Pokémon Sinnoh: town art, local facilities and locked gates', async ({ page }) => {
  const townArtRequests = [];
  page.on('request', request => {
    if (new globalThis.URL(request.url()).pathname.includes('/assets/towns/')) townArtRequests.push(request.url());
  });
  await page.addInitScript(() => { window.__pkFastAnim = true; });
  await openSite(page);
  await seedCards(page, 5); // four walks to another place below, 1 P each
  await studyCards(page, 5);
  await enableGameAndOpen(page);
  await page.locator('[data-pk-modal="region-hub"]').getByRole('button', { name: /신오/ }).first().click();
  const facility = (id) => page.locator(`[data-pk-facility="${id}"]`);
  const modal = (id) => page.locator(`[data-pk-modal="${id}"]`);
  const region = () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);

  await page.evaluate(async () => {
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const debug = window.__pkDebug;
    const save = debug.getState();
    const rs = save.regions.sinnoh;
    rs.party = [
      createMon(debug.getDb(), '390', 10),
      createMon(debug.getDb(), '396', 10, { gender: 'm' }),
      createMon(debug.getDb(), '396', 10, { gender: 'f' }),
    ];
    rs.party[0].hp = 1;
    rs.money = 5000;
    await debug.setState(save);
  });
  async function visit(stageId) {
    await page.evaluate(async (stageId) => {
      const debug = window.__pkDebug;
      const save = debug.getState();
      const rs = save.regions.sinnoh;
      Object.assign(rs, {
        stageId, activeBattle: null,
        stageProgress: { dialogueIdx: 100, afterDialogueIdx: 100, trainerIdx: 100, bossDone: true, rivalDone: true },
      });
      if (!rs.completedStages.includes(stageId)) rs.completedStages.push(stageId);
      await debug.setState(save);
    }, stageId);
  }

  async function assertTownMap(id) {
    const layer = page.locator('.pk-town-layer.is-clickable');
    const map = layer.locator(`.pk-town-map[data-pk-town-map-id="${id}"]`);
    const art = map.locator('img.pk-town-art[src$="maps/fly_map.png"]');
    await expect(art).toBeVisible();
    await expect(map.locator('img.pk-town-player-head[src*="ui/map/head_"]')).toBeVisible();
    await assertNoBrokenImages(page, id);
    const geometry = await art.evaluate(img => {
      const bounds = img.getBoundingClientRect();
      const clip = img.closest('.pk-town-map').getBoundingClientRect();
      const wrap = img.closest('.pk-town-map');
      const head = wrap.querySelector('.pk-town-player-head').getBoundingClientRect();
      const here = wrap.querySelector('.pk-town-here').getBoundingClientRect();
      const nx = (v) => (v - bounds.left) / bounds.width * 256;
      const ny = (v) => (v - bounds.top) / bounds.height * 192;
      return {
        clipRatioError: Math.abs(clip.width / clip.height - 216 / 168),
        headInHere: Math.abs((head.left + head.right) / 2 - (here.left + here.right) / 2) < here.width / 2 + 8
          && Math.abs((head.top + head.bottom) / 2 - (here.top + here.bottom) / 2) < here.height / 2 + 8,
        viewOrigin: [nx(clip.left), ny(clip.top), nx(clip.right), ny(clip.bottom)].map(v => Math.round(v)),
        layerBg: getComputedStyle(img.closest('.pk-town-layer')).backgroundColor,
        naturalSize: [img.naturalWidth, img.naturalHeight],
        ratioError: Math.abs(bounds.width - bounds.height * img.naturalWidth / img.naturalHeight),
        // Map body (modal view) must sit fully inside the stage layer: 0px clipping of the map body.
        crop: (() => {
          const L = img.closest('.pk-town-layer').getBoundingClientRect();
          return [L.left - clip.left, clip.right - L.right, L.top - clip.top, clip.bottom - L.bottom]
            .map(px => Math.max(0, Math.round(px)));
        })(),
        // The art must fully cover the visible window (no gap showing the layer behind it).
        uncovered: [bounds.left - clip.left, clip.right - bounds.right, bounds.top - clip.top, clip.bottom - bounds.bottom]
          .map(px => Math.max(0, Math.round(px))),
      };
    });
    expect(geometry.naturalSize).toEqual([256, 192]);
    expect(geometry.ratioError).toBeLessThan(0.1);
    expect(geometry.crop).toEqual([0, 0, 0, 0]);
    expect(geometry.uncovered).toEqual([0, 0, 0, 0]);
    expect(geometry.clipRatioError).toBeLessThan(0.01);
    expect(geometry.viewOrigin).toEqual([20, 0, 236, 168]);
    expect(geometry.headInHere).toBe(true);
    expect(geometry.layerBg).toBe('rgb(24, 164, 189)');
    return layer;
  }

  const wave3Dir = SHOT_DIR && path.join(SHOT_DIR, 'wave3');
  await visit('ch01_rowan_intro');
  // Home: Mom stands there herself instead of the region map.
  await expect(page.locator('.pk-stage img[src*="johanna"]:visible')).toHaveCount(1);
  await expect(page.locator('.pk-speaker-tag')).toHaveText('엄마');
  await expect(facility('mom')).toContainText('내 집에서 쉬기');
  await expect(facility('center')).toHaveCount(0);
  await facility('mom').click();
  await expect.poll(async () => {
    const [mon] = (await region()).party;
    return mon.hp === mon.maxHp;
  }).toBe(true);
  await expect(page.locator('#pointsChip b')).toHaveText('5 P'); // resting at home is free
  await snap(page, '01_town_twinleaf_art_mom.png');

  await visit('ch02_jubilife');
  await expect(page.locator('[data-pk-gate]')).toHaveCount(4);
  const canalaveGate = page.locator('[data-pk-gate="ch09_route_218_canalave"]');
  await expect(canalaveGate).toBeDisabled();
  await expect(canalaveGate).toHaveAccessibleName(/파도타기를 얻으면 건널 수 있어요/);
  await snap(page, '02_town_jubilife_gates.png');

  const jubilifeMap = await assertTownMap('JUBILIFE_CITY');
  await snap(page, '04_town_jubilife_fullmap.png', wave3Dir);
  await jubilifeMap.click();
  await expect(modal('town-map')).toBeVisible();
  await modal('town-map').locator('.pk-close-btn').click();
  await jubilifeMap.click();
  const townMap = modal('town-map');
  await expect(townMap.locator('.pk-tmap.is-fly-locked[data-pk-fly="locked"]')).toBeVisible();
  await expect(townMap.locator('[data-pk-fly-banner="locked"]')).toContainText('장막시티 갤럭시단 창고에서 받을 수 있어요');
  await expect(townMap.locator('.pk-tmap-frame.is-fly-locked .pk-tmap-lockbadge')).toContainText('공중날기 잠김');
  await townMap.getByRole('button', { name: '떡잎마을', exact: true }).click();
  const fly = townMap.locator('.pk-tmap-fly.is-fly-locked[data-pk-fly-locked="1"]');
  await expect(fly).toContainText('공중날기 잠김');
  await expect(fly).toBeDisabled();
  await snap(page, '05_townmap_fly_locked.png', wave3Dir);
  await townMap.locator('.pk-close-btn').click();

  const desktopViewport = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  await assertTownMap('JUBILIFE_CITY');
  for (const w of [390, 320]) {
    await page.setViewportSize({ width: w, height: 844 });
    const over = await page.locator('.pk-gate-btn').evaluateAll(btns => btns.map(b => {
      const card = b.getBoundingClientRect();
      const worst = [b, ...b.querySelectorAll('*')].reduce((m, n) => Math.max(m, n.scrollWidth - n.clientWidth), 0);
      const inner = [...b.querySelectorAll('*')].reduce((m, n) => Math.max(m, n.getBoundingClientRect().right - card.right), -999);
      return { id: b.dataset.pkGate, overflow: b.scrollWidth - b.clientWidth, worst, inner };
    }));
    expect(over.length).toBeGreaterThan(0);
    for (const o of over) {
      expect(o.overflow, `${o.id}@${w}`).toBeLessThanOrEqual(0);
      expect(o.worst, `${o.id}@${w}`).toBeLessThanOrEqual(0);
      expect(o.inner, `${o.id}@${w}`).toBeLessThanOrEqual(0);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await snap(page, '06_mobile_390_town_fullmap.png', wave3Dir, { fullPage: true });
  await page.setViewportSize(desktopViewport);

  await page.evaluate(async () => {
    const debug = window.__pkDebug;
    const save = debug.getState();
    const rs = save.regions.sinnoh;
    rs.stageId = 'ch02_route_203';
    rs.stageProgress = { dialogueIdx: 4, rivalDone: true, wildWins: 2, wildSteps: 1, trainerIdx: 2 };
    rs.metTrainers.ch02_route_203 = [0, 1];
    // Both answered the Vs. Seeker.
    rs.seeker = { place: 'ch02_route_203', ready: debug.getDb().story.stages.find((s) => s.id === 'ch02_route_203').trainers.slice(0, 2).map((t) => t.id) };
    rs.collectedItems.push('route_203_f1');
    await debug.setState(save);
  });
  const back = page.locator('[data-pk-gate="ch02_jubilife"].is-return[data-pk-gate-dir="back"]');
  await expect(back).toBeEnabled();
  await expect(back).toHaveAccessibleName('축복시티로 돌아가기, 1 P');
  const trainers = page.locator('.pk-road-trainers .pk-road-trainer-name');
  await expect(trainers).toHaveText(['지수', '승우']);
  await expect(page.locator('.pk-road-trainers .pk-road-trainer-title')).toHaveText(['반바지꼬마', '반바지꼬마']);
  const road = page.locator('.pk-ctrl-road');
  const trainerButton = road.locator('[data-pk-action="wild"][data-pk-opens="trainer"]');
  await expect(trainerButton).toContainText('모험하기');
  await expect(road.locator('[data-pk-action="search"]')).toHaveCount(0);
  await expect(page.locator('.pk-root')).not.toContainText(/이\(가\)|은\(는\)|을\(를\)/);
  const before = await region();
  await back.click();
  await expect(page.locator('.pk-ctrl-town')).toBeVisible();
  await page.locator('[data-pk-gate="ch02_route_203"]').click();
  await expect(trainerButton).toBeVisible();
  await expect.poll(async () => {
    const { stageProgress, metTrainers, collectedItems, collectedHiddenItems } = await region();
    return { stageProgress, metTrainers, collectedItems, collectedHiddenItems };
  }).toMatchObject({
    stageProgress: before.stageProgress,
    metTrainers: before.metTrainers,
    collectedItems: before.collectedItems,
    collectedHiddenItems: before.collectedHiddenItems,
  });
  await snap(page, '02_route203_gate_cta_items_ab.png', wave3Dir);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(trainerButton).toBeVisible();
  await snap(page, '07_mobile_390_route203.png', wave3Dir, { fullPage: true });
  await page.setViewportSize(desktopViewport);

  const dialogue = page.locator('.pk-dialogue');
  const cyrus = page.locator('.pk-sprite-enemy[src$="/galactic_boss.png"]');
  await page.evaluate(async () => {
    const debug = window.__pkDebug;
    const save = debug.getState();
    save.regions.sinnoh.stageId = 'ch01_lake_verity';
    save.regions.sinnoh.stageProgress = { dialogueIdx: 3 };
    await debug.setState(save);
  });
  for (const idx of [3, 4, 5]) {
    await expect.poll(async () => (await region()).stageProgress.dialogueIdx).toBe(idx);
    await expect(cyrus).toBeVisible();
    if (idx === 4) await snap(page, '01_lake_verity_cyrus.png', wave3Dir);
    if (idx < 5) await dialogue.click();
  }
  await visit('ch01_lake_verity');
  await expect(page.locator('.pk-sprite-enemy[src$="/champion_cynthia.png"]:visible')).toHaveCount(0);

  let herbShot;
  for (const [stage, id, panel, title] of [
    ['ch01_sandgem_lab', 'lab', 'lab', '연구소'],
    ['ch02_oreburgh_gym', 'fossil', 'fossil', '화석'],
    ['ch03_floaroma_town', 'flower', 'flower', '플라워숍'],
    ['ch04_eterna_gym', 'herb', 'herb', '한방약 상점'],
    ['ch06_veilstone_gym', 'dept_store', 'dept-store', '백화점'],
    ['ch06_solaceon_town', 'daycare', 'daycare', '키우미집'],
  ]) {
    await visit(stage);
    await openPlace(page, id);
    const current = modal(panel);
    await expect(current).toContainText(title);
    await assertNoBrokenImages(page, title);
    if (id === 'herb') herbShot = await capture(page);
    if (id === 'dept_store') {
      for (let floor = 1; floor <= 5; floor++) {
        const button = current.locator(`[data-pk-floor="${floor}F"]`);
        await expect(button).toContainText(`${floor}F`);
        await button.click();
        await expect(button).toHaveAttribute('aria-selected', 'true');
        await expect(current.locator('.pk-fac-floor')).not.toContainText('null');
        await expect(current.locator('.pk-fac-floor .pk-fac-note')).toHaveCount(floor === 3 ? 1 : 0);
      }
      await snapPair(page, herbShot, '06_dept_herb_facility.png');
    }
    if (id === 'daycare') {
      await current.locator('[data-pk-dc="deposit"]').first().click();
      await current.locator('[data-pk-fac-pick="1"]').click();
      await expect(current.locator('[data-pk-dc="withdraw"]')).toHaveCount(1);
      await expect(current.locator('[data-pk-dc="compat"]')).toContainText('한 마리');
      await current.locator('[data-pk-dc="deposit"]').click();
      await current.locator('[data-pk-fac-pick="1"]').click();
      await expect(current.locator('[data-pk-dc="withdraw"]')).toHaveCount(2);
      await expect(current.locator('[data-pk-dc="compat"]')).toHaveAttribute('data-pk-dc-level', '2');
      await snap(page, '05_daycare_modal.png');
      await current.getByRole('button', { name: '닫기', exact: true }).first().click();
      // Seed the last breeding step, then let normal gate travel generate the egg.
      await page.evaluate(async () => {
        const debug = window.__pkDebug;
        const save = debug.getState();
        save.regions.sinnoh.daycare.stepCounter = 3;
        Math.random = () => 0.05;
        await debug.setState(save);
      });
      const gate = page.locator('[data-pk-gate="ch06_route_209"]');
      await gate.click();
      await expect.poll(async () => Boolean((await region()).daycare.egg)).toBe(true);
      await visit(stage);
      await openPlace(page, id);
      await current.locator('[data-pk-dc="egg-take"]').click();
      await expect.poll(async () => (await region()).party.some(mon => mon.isEgg)).toBe(true);
      await current.locator('[data-pk-dc="withdraw"]').first().click();
      await expect(current.locator('[data-pk-dc="withdraw"]')).toHaveCount(1);
      await current.getByRole('button', { name: '닫기', exact: true }).first().click();
      await page.evaluate(async () => {
        const debug = window.__pkDebug;
        const save = debug.getState();
        save.regions.sinnoh.party.find(mon => mon.isEgg).eggStepsLeft = 1;
        await debug.setState(save);
      });
      await gate.click();
      await expect.poll(async () => (await region()).party.some(mon => mon.hatched && mon.key === '396')).toBe(true);
      continue;
    }
    await current.getByRole('button', { name: '닫기', exact: true }).first().click();
  }
  await expect(page.locator('#pointsChip b')).toHaveText('1 P');
  expect(townArtRequests).toEqual([]);
});

test('Pokémon Sinnoh: spray counts, trainer victory, collectibles and rematch', async ({ page }) => {
  await page.addInitScript(() => { window.__pkFastAnim = true; });
  await openSite(page);
  await seedCards(page, 8);
  await studyCards(page, 8);
  await enableGameAndOpen(page);
  await page.locator('[data-pk-modal="region-hub"]').getByRole('button', { name: /신오/ }).first().click();
  const region = () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
  const wild = page.locator('[data-pk-action="wild"]');
  const spray = page.locator('[data-pk-action="repel"]');
  const picker = page.locator('[data-pk-modal="spray-picker"]');
  const expire = page.locator('[data-pk-modal="spray-expire"]');
  const road = 'ch01_route_202';
  const forward = page.locator('[data-pk-gate="ch02_jubilife"]');

  const volumes = await page.evaluate(async (road) => {
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const debug = window.__pkDebug;
    const save = debug.getState();
    const db = debug.getDb();
    Object.assign(save.regions.sinnoh, {
      stageId: road, activeBattle: null, stageProgress: { dialogueIdx: 100 },
      party: [createMon(db, '445', 100, { moves: ['dragon-claw'] })],
      bag: { repel: 2, 'super-repel': 1, 'max-repel': 1 },
    });
    Math.random = () => 0.05;
    await debug.setState(save);
    return ['ch16_victory_road', 'ch09_route_218_canalave']
      .map(id => db.story.stages.find(stage => stage.id === id).trainers.length);
  }, road);
  expect(volumes[0]).toBeGreaterThanOrEqual(12);
  expect(volumes[1]).toBeGreaterThanOrEqual(4);
  await expect(forward).toBeDisabled();
  async function flee() {
    await wild.click();
    await page.getByRole('button', { name: /도망.*배틀에서 벗어나기/ }).click();
    await expect(wild).toBeVisible();
  }
  await flee();
  await expect.poll(async () => (await region()).stageProgress.wildSteps).toBe(1);

  let pickerShot;
  for (const [slug, count, badge, quantity] of [
    ['max-repel', 3, '골드', 1],
    ['super-repel', 2, '실버', 1],
    ['repel', 1, '벌레', 2],
  ]) {
    await spray.click();
    const option = picker.locator(`[data-pk-spray="${slug}"]`);
    await expect(option.locator('.pk-spray-name')).toHaveText(new RegExp(`^.+ · ${count}명$`));
    await expect(option.locator('.pk-spray-qty')).toHaveText(`×${quantity}`);
    if (slug === 'max-repel') pickerShot = await capture(page);
    await option.click();
    await expect(page.locator('.pk-header')).toContainText(`${badge} ${count}명`);
    if (slug !== 'repel') {
      await page.evaluate(async (slug) => {
        const debug = window.__pkDebug;
        const save = debug.getState();
        const rs = save.regions.sinnoh;
        rs.repelRemaining = 0;
        rs.repelActiveType = null;
        rs.bag[slug] = 1;
        await debug.setState(save);
      }, slug);
    }
  }

  async function win() {
    const turn = (await region()).playTurns;
    await page.locator('.pk-stage.is-battle').waitFor();
    await page.locator('.pk-controls-slot .pk-cmd-fight').click();
    await page.locator('.pk-move-btn').first().click();
    await expect.poll(async () => (await region()).playTurns).toBe(turn + 1);
  }
  await wild.click();
  await win();
  await expect(expire).toContainText('스프레이의 효과가 떨어졌다! 또 쓰시겠습니까?');
  await expect(expire.locator('[data-pk-spray-answer="yes"]')).toBeVisible();
  await expect(expire.locator('[data-pk-spray-answer="no"]')).toBeVisible();
  await snapPair(page, pickerShot, '04_spray_picker_and_prompt.png');
  await expire.locator('[data-pk-spray-answer="yes"]').click();
  await expect.poll(async () => (await region()).repelRemaining).toBe(1);
  await expect.poll(async () => (await region()).collectedItems.length).toBeGreaterThan(0);
  await wild.click();
  await win();
  await expect(page.locator('.pk-evt-line')).toContainText('다 썼다.');

  await wild.click();
  await win();
  await page.getByRole('button', { name: '이 장면 건너뛰기' }).click();
  await expect(forward).toBeEnabled();
  expect((await region()).stageId).toBe(road);
  // The Vs. Seeker is what makes beaten trainers want another battle.
  const askers = page.getByRole('group', { name: '다시 겨루고 싶어 하는 트레이너' });
  await expect(askers).toBeHidden();
  await page.evaluate(async (road) => {
    const debug = window.__pkDebug;
    const save = debug.getState();
    save.regions.sinnoh.seeker = { place: road, ready: [debug.getDb().story.stages.find((s) => s.id === road).trainers[0].id] };
    save.regions.sinnoh.dowsing = road; // hidden items turn up only while the machine is on
    await debug.setState(save);
  }, road);
  await expect(askers).toBeVisible();
  await snap(page, '03_road_gates_met_trainers.png');
  await wild.click();
  await win();
  await expect.poll(async () => (await region()).collectedHiddenItems.length).toBeGreaterThan(0);
  await flee();

  const rematchLine = await page.evaluate((road) => window.__pkDebug.getDb().story.stages
    .find(stage => stage.id === road).trainers[0].rematchLineKo, road);
  await page.evaluate(() => { window.__pkFastAnim = false; });
  await page.locator('[data-pk-trainer-idx="0"]').click();
  await expect(page.locator('.pk-dialogue')).toContainText(rematchLine);
  await expect(page.locator('.pk-stage.is-battle')).toBeVisible();
});

test('Pokémon Sinnoh: road gates during story lines, item chips, turn prompt and trainer names', async ({ page }) => {
  await page.addInitScript(() => { window.__pkFastAnim = true; });
  await openSite(page);
  await seedCards(page, 6);
  await studyCards(page, 6);
  await enableGameAndOpen(page);
  await page.locator('[data-pk-modal="region-hub"]').getByRole('button', { name: /신오/ }).first().click();
  const region = () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
  const dialogue = page.locator('.pk-dialogue');
  const road = 'ch01_route_202';

  // Every trainer has a job title + personal name; no `A / B / C` suffixes remain and names never repeat in one place.
  // Team Galactic's grunts have no names of their own, as in Platinum.
  const names = await page.evaluate(() => window.__pkDebug.getDb().story.stages.map((stage) => ({
    id: stage.id,
    names: (stage.trainers || []).map((t) => (t.titleKo ? `${t.titleKo} ${t.nameKo}` : t.nameKo)),
  })));
  for (const { id, names: list } of names) {
    for (const n of list) expect(n, id).not.toMatch(/ [ABC]$|[♂♀]/);
    const named = list.filter((n) => n !== '갤럭시단 조무래기');
    expect(new Set(named).size, id).toBe(named.length);
  }
  expect(names.find((s) => s.id === road).names).toEqual(['반바지꼬마 용태', '짧은치마 루미', '반바지꼬마 승해']);

  // Unfinished road, still on its story lines: the way back is already there, and progress survives the trip.
  await page.evaluate(async (road) => {
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const debug = window.__pkDebug;
    const save = debug.getState();
    const rs = save.regions.sinnoh;
    Object.assign(rs, {
      stageId: road, activeBattle: null,
      stageProgress: { dialogueIdx: 1, wildWins: 0, wildSteps: 0, trainerIdx: 0 },
      party: [createMon(debug.getDb(), '390', 12, { moves: ['leer'] })],
    });
    for (const id of ['ch01_rowan_intro', 'ch01_lake_verity', 'ch01_starter_pick', 'ch01_home_rest', 'ch01_sandgem_lab', 'ch01_home_farewell']) {
      if (!rs.completedStages.includes(id)) rs.completedStages.push(id);
    }
    rs.completedStages = rs.completedStages.filter((id) => id !== road);
    await debug.setState(save);
  }, road);
  const back = page.locator('[data-pk-gate="ch01_sandgem_lab"]');
  await expect(page.locator('.pk-ctrl-dialogue-gates')).toBeVisible();
  await expect(back).toBeEnabled();
  await expect(page.locator('[data-pk-gate="ch02_jubilife"]')).toHaveCount(0);
  await snap(page, '20_road_202_story_back_gate.png');
  await back.click();
  await expect(page.locator('.pk-ctrl-town')).toBeVisible();
  expect((await region()).stageId).toBe('ch01_sandgem_lab');
  await page.locator('[data-pk-gate="ch01_route_202"]').click();
  await expect.poll(async () => (await region()).stageProgress.dialogueIdx).toBe(1);
  await expect(back).toBeEnabled();

  // Road screen (not cleared): back gate + item chips with progress, lying / hidden marks and ??? for the missing.
  await page.evaluate(async (road) => {
    const debug = window.__pkDebug;
    const save = debug.getState();
    const rs = save.regions.sinnoh;
    rs.stageProgress = { dialogueIdx: 100, wildWins: 1, wildSteps: 1, trainerIdx: 1 };
    rs.metTrainers[road] = [0];
    rs.seeker = { place: road, ready: [debug.getDb().story.stages.find((s) => s.id === road).trainers[0].id] };
    rs.collectedItems = ['route_202_f1'];
    await debug.setState(save);
  }, road);
  const panel = page.locator('.pk-ctrl-road');
  await expect(back).toBeEnabled();
  await expect(panel.locator('.pk-road-collect')).toHaveText(/^도구 찾기\s*1\/2$/);
  await expect(panel.locator('.pk-road-item')).toHaveCount(0); // the list stands in the window of `도구 찾기`
  await expect(page.locator('.pk-road-trainers .pk-road-trainer-name')).toHaveText(['용태']);
  await snap(page, '21_road_202_item_chips_trainer_name.png');
  await page.setViewportSize({ width: 320, height: 720 });
  expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await snap(page, '22_road_202_items_320.png', SHOT_DIR, { fullPage: true });
  await page.setViewportSize({ width: 1200, height: 900 });

  // Trainer battle: the personal name in the challenge, then the turn prompt replaces old lines.
  await page.locator('[data-pk-action="wild"][data-pk-opens="trainer"]').click();
  await page.locator('.pk-stage.is-battle').waitFor();
  await expect(dialogue).toContainText('불꽃숭이는 무엇을 할까?');
  await page.locator('.pk-controls-slot .pk-cmd-fight').click();
  await page.locator('.pk-move-btn', { hasText: '째려보기' }).click();
  await expect.poll(async () => (await region()).playTurns).toBeGreaterThan(0);
  await expect(dialogue).toContainText('불꽃숭이는 무엇을 할까?');
  await expect(page.locator('.pk-root')).not.toContainText(/이\(가\)|은\(는\)|을\(를\)|\(으\)로/);
  await snap(page, '23_battle_turn_prompt.png');
});

test('Pokémon UX 3: one screen without scrolling, event lines with item art, in-game alerts, keyboard and reading pace', async ({ page }) => {
  await page.addInitScript(() => { window.__pkFastAnim = true; });
  await openSite(page);
  await seedCards(page, 10);
  await studyCards(page, 8);
  await enableGameAndOpen(page);
  await page.locator('[data-pk-modal="region-hub"]').getByRole('button', { name: /신오/ }).first().click();
  const region = () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
  const dialogue = page.locator('.pk-dialogue');
  const road = 'ch01_route_202';
  const setRoad = (level = 12, moves = ['leer']) => page.evaluate(async ({ road, level, moves }) => {
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const debug = window.__pkDebug;
    const save = debug.getState();
    const rs = save.regions.sinnoh;
    Object.assign(rs, {
      stageId: road, activeBattle: null, repelRemaining: 0, repelActiveType: null,
      stageProgress: { dialogueIdx: 100, wildWins: 1, wildSteps: 1, trainerIdx: 0 },
      party: [createMon(debug.getDb(), '390', level, { moves })],
    });
    rs.bag = { 'poke-ball': 5 };
    rs.metTrainers[road] = [];
    rs.collectedItems = [];
    for (const id of ['ch01_rowan_intro', 'ch01_lake_verity', 'ch01_starter_pick', 'ch01_home_rest', 'ch01_sandgem_lab', 'ch01_home_farewell']) {
      if (!rs.completedStages.includes(id)) rs.completedStages.push(id);
    }
    rs.completedStages = rs.completedStages.filter((id) => id !== road);
    await debug.setState(save);
  }, { road, level, moves });
  const setTown = (id) => page.evaluate(async (id) => {
    const debug = window.__pkDebug;
    const save = debug.getState();
    const rs = save.regions.sinnoh;
    Object.assign(rs, { stageId: id, activeBattle: null, stageProgress: { dialogueIdx: 100, wildWins: 0, wildSteps: 0, trainerIdx: 0 } });
    if (!rs.completedStages.includes(id)) rs.completedStages.push(id);
    await debug.setState(save);
  }, id);
  // Every visible control (and the stage + dialogue) ends inside the visible height, with no scroll.
  const assertOneScreen = async (label, scope = '') => {
    const r = await page.evaluate((scope) => {
      const box = scope ? document.querySelector(scope) : null;
      const bottom = box ? box.getBoundingClientRect().bottom : innerHeight;
      const root = box ? box.querySelector('.pk-root') : document.querySelector('.pk-root');
      const nodes = [root.querySelector('.pk-viewport-card'),
        ...root.querySelectorAll('.pk-controls-slot button, .pk-quick-menu button')].filter((n) => n && n.offsetParent);
      return {
        scroll: box ? box.scrollTop : scrollY,
        over: nodes.map((n) => n.getBoundingClientRect().bottom - bottom).filter((d) => d > 1),
      };
    }, scope);
    expect(r.scroll, `${label}: no scroll`).toBe(0);
    expect(r.over, `${label}: controls below the fold`).toEqual([]);
  };

  for (const [name, vp] of [['desktop', { width: 1200, height: 900 }], ['mobile', { width: 390, height: 844 }]]) {
    await page.setViewportSize(vp);
    await setRoad();
    await expect(page.locator('.pk-ctrl-road')).toBeVisible();
    await page.evaluate(() => new Promise(requestAnimationFrame));
    await assertOneScreen(`${name} road`);
    await snap(page, `30_${name}_road_one_screen.png`);
    await setTown('ch01_sandgem_lab');
    const tour = page.getByRole('button', { name: '이 장면 건너뛰기' });
    if (await tour.isVisible()) await tour.click();
    await expect(page.locator('.pk-ctrl-town')).toBeVisible();
    await assertOneScreen(`${name} town`);
    await snap(page, `31_${name}_town_one_screen.png`);
    await setRoad();
    await page.locator('[data-pk-action="wild"][data-pk-opens="trainer"]').click();
    await expect(dialogue).toContainText('무엇을 할까?');
    await assertOneScreen(`${name} battle`);
    await snap(page, `32_${name}_battle_one_screen.png`);
  }
  await page.setViewportSize({ width: 1200, height: 900 });

  // In-game alert instead of the site toast: top of the stage, never over the buttons.
  await setRoad();
  // Click + measure inside the page in one go: on a slow CI runner the alert can hide again
  // before a separate boundingBox() round trip (it times out by design).
  const alertProbe = await page.evaluate(() => new Promise((resolve) => {
    document.querySelector('[data-pk-action="repel"]').click();
    const t0 = performance.now();
    const tick = () => {
      const a = document.querySelector('.pk-viewport-card .pk-alert');
      if (a && !a.hidden && a.textContent.includes('스프레이가 없어요')) {
        const ar = a.getBoundingClientRect();
        const sr = document.querySelector('.pk-stage').getBoundingClientRect();
        resolve({ ok: true, alertBottom: ar.bottom, stageBottom: sr.bottom });
      } else if (performance.now() - t0 > 5000) resolve({ ok: false });
      else requestAnimationFrame(tick);
    };
    tick();
  }));
  expect(alertProbe.ok).toBe(true);
  await expect(page.locator('#toast')).toBeHidden();
  expect(alertProbe.alertBottom).toBeLessThanOrEqual(alertProbe.stageBottom);
  await snap(page, '33_in_game_alert.png');

  // Reading pace (real animation timing): every battle line stays up at least ~0.9 s.
  await setRoad(60, ['ember', 'leer']);
  // Lines from the town tour skips above (test mode: they leave by themselves) are gone first.
  await expect(page.locator('.pk-evt-line')).toBeHidden();
  await page.evaluate(() => { window.__pkFastAnim = false; });
  await page.locator('[data-pk-action="wild"][data-pk-opens="trainer"]').click();
  await expect(dialogue).toContainText('무엇을 할까?', { timeout: 10000 });
  await page.evaluate(() => {
    const text = document.querySelector('.pk-dialogue-text');
    window.__pkLines = [];
    new MutationObserver(() => {
      const t = text.textContent;
      const last = window.__pkLines[window.__pkLines.length - 1];
      if (!last || last.t !== t) window.__pkLines.push({ t, at: performance.now() });
    }).observe(text, { childList: true, subtree: true, characterData: true });
  });
  await page.locator('.pk-controls-slot .pk-cmd-fight').click();
  await page.locator('.pk-move-btn', { hasText: '불꽃세례' }).click();
  // The first trainer Pokémon faints: the item found on the road waits as an event line with its art.
  const evt = page.locator('.pk-evt-line');
  await expect(evt).toContainText('손에 넣었다!', { timeout: 20000 });
  const lines = await page.evaluate(() => window.__pkLines);
  expect(lines.length).toBeGreaterThanOrEqual(3);
  for (let i = 0; i + 1 < lines.length; i++) {
    if (/무엇을 할까/.test(lines[i].t)) continue;
    expect(lines[i + 1].at - lines[i].at, `"${lines[i].t}" on screen`).toBeGreaterThanOrEqual(850);
  }
  const itemArt = page.locator('.pk-stage .pk-evt-item:not([hidden]) img');
  await expect(itemArt).toBeVisible();
  expect(await itemArt.getAttribute('src')).toMatch(/\/items\/.+\.png$/);
  expect(await itemArt.evaluate((img) => img.complete && img.naturalWidth > 0)).toBe(true);
  await snap(page, '34_item_event_line_with_art.png');
  await page.setViewportSize({ width: 390, height: 844 });
  await snap(page, '35_item_event_line_mobile.png');
  await page.setViewportSize({ width: 1200, height: 900 });
  // A plain letter key moves the event line on, like a tap; modifier keys and shortcuts do not.
  await page.locator('body').click({ position: { x: 5, y: 300 } });
  await page.keyboard.press('Shift');
  await page.keyboard.press('Control+KeyK');
  await expect(evt).toBeVisible();
  await page.waitForTimeout(250);
  await page.keyboard.press('KeyX');
  await expect(evt).toBeHidden();
  expect((await region()).collectedItems).toEqual(['route_202_f1']);

  // Keyboard skips a battle line's reading hold.
  await setRoad(60, ['ember', 'leer']);
  await page.locator('[data-pk-action="wild"][data-pk-opens="trainer"]').click();
  await expect(dialogue).toContainText('무엇을 할까?', { timeout: 10000 });
  await page.locator('.pk-controls-slot .pk-cmd-fight').click();
  await page.locator('.pk-move-btn', { hasText: '째려보기' }).click();
  await page.locator('body').click({ position: { x: 5, y: 300 } });
  const started = Date.now();
  while (Date.now() - started < 8000 && !(await dialogue.textContent()).includes('무엇을 할까?')) {
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(60);
  }
  await expect(dialogue).toContainText('무엇을 할까?');
  expect(Date.now() - started).toBeLessThan(3500);
  await page.evaluate(() => { window.__pkFastAnim = true; });

  // Story lines: any key advances like a click.
  await page.evaluate(async () => {
    const debug = window.__pkDebug;
    const save = debug.getState();
    const rs = save.regions.sinnoh;
    Object.assign(rs, { stageId: 'ch01_route_202', activeBattle: null, stageProgress: { dialogueIdx: 0, wildWins: 0, wildSteps: 0, trainerIdx: 0 } });
    await debug.setState(save);
  });
  const idx0 = (await region()).stageProgress.dialogueIdx;
  const line0 = await dialogue.textContent();
  await page.keyboard.press('KeyA');
  await expect.poll(async () => (await region()).stageProgress.dialogueIdx).toBe(idx0 + 1);
  await expect(dialogue).not.toHaveText(line0); // the move is saved first; a key before the next line is up does nothing
  await page.keyboard.press('ArrowDown');
  await expect.poll(async () => (await region()).stageProgress.dialogueIdx).toBe(idx0 + 2);

  // Study split pane: the game beside the card also fits without scrolling its pane.
  await navTo(page, 'home');
  await page.locator('.decktile:not([data-recent])').filter({ hasText: 'PointSeed' }).locator('[data-action="study"][data-mode="continue"]').click();
  await page.locator('.decktile:not([data-recent])').filter({ hasText: 'PointSeed' }).locator('.study-how [data-as=""]').click();
  await expect(page.locator('#studyGameSlot .pk-root')).toBeVisible();
  await setRoad();
  await expect(page.locator('#studyGameSlot .pk-ctrl-road')).toBeVisible();
  await page.evaluate(() => new Promise(requestAnimationFrame));
  await assertOneScreen('split road', '#studyGameSlot');
  await snap(page, '36_split_road_one_screen.png');
});

test('Pokémon engine 3: whiteout to the last Pokémon Center, taunt and gym trainer titles', async ({ page }) => {
  await page.addInitScript(() => { window.__pkFastAnim = true; });
  await openSite(page);
  await seedCards(page, 8);
  await studyCards(page, 8);
  await enableGameAndOpen(page);
  await page.locator('[data-pk-modal="region-hub"]').getByRole('button', { name: /신오/ }).first().click();
  const region = () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
  const dialogue = page.locator('.pk-dialogue');
  const road = 'ch02_route_203';

  // Gym trainers carry the gym title with their Pt personal name (job kept as `jobKo`).
  const gymNames = await page.evaluate(() => window.__pkDebug.getDb().story.stages
    .filter((s) => s.type === 'gym').flatMap((s) => s.trainers.map((t) => `${t.titleKo} ${t.nameKo}`)));
  expect(gymNames.length).toBe(16);
  for (const n of gymNames) expect(n).toMatch(/^체육관 트레이너 \S+$/);
  expect(gymNames).toContain('체육관 트레이너 진한');

  // Lose on Route 203 after beating two trainers: rushed back to Jubilife's Center, healed for free.
  await page.evaluate(async (road) => {
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const { createBattle } = await import('/v2/games/pokemon/engine/battle.mjs');
    const debug = window.__pkDebug;
    const db = debug.getDb();
    const save = debug.getState();
    const rs = save.regions.sinnoh;
    const order = db.story.stages.map((s) => s.id);
    const mon = createMon(db, '390', 8, { moves: ['scratch'] });
    mon.hp = 1;
    Object.assign(rs, {
      stageId: road, activeBattle: null, lastCenterStageId: 'ch02_jubilife', playerName: '재효',
      completedStages: order.slice(0, order.indexOf(road)),
      stageProgress: { dialogueIdx: 100, wildWins: 0, wildSteps: 3, trainerIdx: 2 },
      party: [mon],
    });
    const trainer = db.story.stages.find((s) => s.id === road).trainers[2];
    const battle = createBattle(db, { kind: 'trainer', regionState: rs, enemyTrainer: trainer, stageId: road });
    for (const foe of battle.enemySide.team) foe.stats.spe = 999;
    Math.random = () => 0.5;
    await debug.setState(save);
  }, road);
  await page.locator('.pk-stage.is-battle').waitFor();
  const before = await region();
  await page.locator('.pk-controls-slot .pk-cmd-fight').click();
  await page.locator('.pk-move-btn').first().click();
  // One line at a time on a dark screen: the money handed over, then the way to the Center.
  await expect(dialogue).toContainText('짧은치마 백화에게 64원을 건넸다…');
  await expect(page.locator('.pk-stage')).toHaveClass(/is-dark/);
  await page.locator('.pk-ctrl-whiteout .pk-next-plate').click();
  await expect(dialogue).toContainText('지친 포켓몬들을 안고 축복시티 포켓몬센터로 달려갔다');
  const lost = await region();
  expect(lost.stageId).toBe('ch02_jubilife');
  expect(lost.party[0].hp).toBe(lost.party[0].maxHp);
  expect(lost.pointsSpent).toBe((before.pointsSpent || 0) + 1);
  expect(lost.stageProgressMemo[road]).toMatchObject({ trainerIdx: 2, wildSteps: 3 });
  await snap(page, '30_whiteout_line.png');
  await page.locator('.pk-ctrl-whiteout .pk-next-plate').click();
  await expect(page.locator('.pk-stage')).not.toHaveClass(/is-dark/);
  await expect(dialogue).toContainText('축복시티 포켓몬센터입니다');
  await expect(page.locator('#pointsChip b')).toHaveText('7 P');
  await snap(page, '31_whiteout_center_nurse.png');

  // Back on the road: beaten trainers stay beaten, the lost one waits again.
  await page.locator(`[data-pk-gate="${road}"]`).click();
  await expect.poll(async () => (await region()).stageId).toBe(road);
  expect((await region()).stageProgress).toMatchObject({ trainerIdx: 2, wildSteps: 3 });

  // Taunt: the taunted foe cannot use Growl; its AI switches to attacks.
  await page.evaluate(async () => {
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const { createBattle } = await import('/v2/games/pokemon/engine/battle.mjs');
    const debug = window.__pkDebug;
    const db = debug.getDb();
    const save = debug.getState();
    const rs = save.regions.sinnoh;
    const mon = createMon(db, '390', 30, { moves: ['taunt', 'scratch'] });
    mon.stats.spe = 999;
    rs.party = [mon];
    const foe = createMon(db, '396', 12, { moves: ['growl', 'tackle'] });
    foe.stats.hp = foe.maxHp = foe.hp = 400;
    createBattle(db, { kind: 'wild', regionState: rs, wildMon: foe });
    await debug.setState(save);
  });
  await page.locator('.pk-stage.is-battle').waitFor();
  for (const move of ['도발', '할퀴기', '할퀴기']) {
    const turns = (await region()).playTurns;
    await page.locator('.pk-controls-slot .pk-cmd-fight').click();
    await page.locator('.pk-move-btn', { hasText: move }).click();
    await expect.poll(async () => (await region()).playTurns).toBe(turns + 1);
  }
  const log = (await region()).activeBattle.log;
  const tauntAt = log.findIndex((l) => l.includes('도발에 넘어가'));
  expect(tauntAt).toBeGreaterThan(-1);
  expect(log.slice(tauntAt).some((l) => l.includes('울음소리!'))).toBe(false);
  await snap(page, '32_taunt_battle.png');

  // Gym trainer challenge: the gym title and the personal name show in full (button, then the battle line).
  await page.evaluate(async () => {
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const debug = window.__pkDebug;
    const db = debug.getDb();
    const save = debug.getState();
    const rs = save.regions.sinnoh;
    const gym = db.story.stages.find((s) => s.id === 'ch02_oreburgh_gym');
    Object.assign(rs, {
      stageId: gym.id, activeBattle: null, repelRemaining: 0, repelActiveType: null,
      stageProgress: { dialogueIdx: gym.dialogues.length, trainerIdx: 0 },
      party: [createMon(db, '390', 20, { moves: ['scratch'] })],
    });
    await debug.setState(save);
    window.__pkFastAnim = false;
  });
  const challenge = page.locator('.pk-controls-slot').getByRole('button', { name: /트레이너와 승부/ });
  await expect(challenge).toContainText('진한 · 1/2');
  await snap(page, '33_gym_trainer_challenge.png');
  await expect(dialogue).toContainText('체육관 트레이너 진한');
  // A first tap may only close the previous battle's leftover overlay.
  await expect.poll(async () => {
    if (!(await region()).activeBattle) await challenge.click().catch(() => {});
    return Boolean((await region()).activeBattle);
  }).toBe(true);
  await expect(page.locator('.pk-stage.is-battle')).toBeVisible();
  await page.evaluate(() => { window.__pkFastAnim = true; });
});

test('Pokémon narrow window: no text below 11px, no cut-off labels, all quick menu buttons visible', async ({ page }) => {
  test.setTimeout(120000);
  await page.addInitScript(() => { window.__pkFastAnim = true; });
  await openSite(page);
  await seedCards(page, 10);
  await studyCards(page, 8);
  await enableGameAndOpen(page);
  await page.locator('[data-pk-modal="region-hub"]').getByRole('button', { name: /신오/ }).first().click();
  const road = 'ch01_route_202';
  const setRoad = () => page.evaluate(async (road) => {
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const debug = window.__pkDebug;
    const save = debug.getState();
    const rs = save.regions.sinnoh;
    Object.assign(rs, {
      stageId: road, activeBattle: null, repelRemaining: 0, money: 12345,
      stageProgress: { dialogueIdx: 100, wildWins: 1, wildSteps: 1, trainerIdx: 0 },
      party: [
        createMon(debug.getDb(), '390', 14, { moves: ['ember', 'leer', 'scratch', 'taunt'] }),
        createMon(debug.getDb(), '396', 10), createMon(debug.getDb(), '399', 9), createMon(debug.getDb(), '403', 8),
      ],
    });
    rs.bag = { 'poke-ball': 5, potion: 3, antidote: 1, 'escape-rope': 1, 'oran-berry': 2 };
    rs.metTrainers[road] = [];
    for (const id of ['ch01_rowan_intro', 'ch01_lake_verity', 'ch01_starter_pick', 'ch01_home_rest', 'ch01_sandgem_lab', 'ch01_home_farewell']) {
      if (!rs.completedStages.includes(id)) rs.completedStages.push(id);
    }
    rs.completedStages = rs.completedStages.filter((id) => id !== road);
    await debug.setState(save);
  }, road);
  // Visible text in the game (or in the open menu): ≥ 11px, nothing cut off, quick menu fully shown.
  const assertReadable = async (label, scope) => {
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const r = await page.evaluate((scope) => {
      const pkRoot = document.querySelector(`${scope} .pk-root`);
      const host = pkRoot.closest('.game-host');
      const modals = [...host.querySelectorAll('.pk-modal-backdrop')].filter((m) => m.getBoundingClientRect().height > 0);
      const top = modals.at(-1);
      const layer = top && [...top.querySelectorAll('.pk-pkd-layer, .pk-pcx-layer')].filter((l) => l.getBoundingClientRect().height > 0).at(-1);
      const root = layer || top?.querySelector('.pk-modal') || pkRoot;
      const box = root.getBoundingClientRect();
      const shown = (e) => {
        const b = e.getBoundingClientRect();
        if (b.width <= 1 || b.height <= 1 || e.closest('[hidden], [aria-hidden="true"]')) return false;
        if (b.bottom <= 0 || b.top >= innerHeight || b.right <= 0 || b.left >= innerWidth) return false;
        const hit = document.elementFromPoint(Math.min(innerWidth - 1, b.left + Math.min(6, b.width / 2)), Math.min(innerHeight - 1, b.top + b.height / 2));
        return Boolean(hit && (e.contains(hit) || hit.contains(e)));
      };
      const texts = [...root.querySelectorAll('*')].filter((e) => [...e.childNodes]
        .some((n) => n.nodeType === 3 && /[\p{L}\p{N}]/u.test(n.textContent)) && shown(e));
      const name = (e) => `${e.textContent.trim().replace(/\s+/g, ' ').slice(0, 24)} <${e.className || e.tagName}>`;
      const tiny = texts.filter((e) => parseFloat(getComputedStyle(e).fontSize) < 11 && !e.closest('.pk-pt-gauge')).map((e) => `${getComputedStyle(e).fontSize} ${name(e)}`);
      const clipped = texts.filter((e) => {
        const cs = getComputedStyle(e);
        // What an item does is cut to one line on purpose (`…`, all of it in the title).
        if (cs.overflowX === 'visible' || e.matches('input, textarea, select, .pk-bag-eff')) return false;
        return e.scrollWidth > e.clientWidth + 1;
      }).map(name);
      const outside = texts.filter((e) => {
        const b = e.getBoundingClientRect();
        return b.right > box.right + 1 || b.left < box.left - 1;
      }).map(name);
      const strip = pkRoot.querySelector('.pk-quick-menu').getBoundingClientRect();
      const quickOut = root === pkRoot
        ? [...pkRoot.querySelectorAll('.pk-quick-btn')].filter((b) => {
          const q = b.getBoundingClientRect();
          return q.width < 20 || q.left < strip.left - 1 || q.right > strip.right + 1 || b.scrollWidth > b.clientWidth + 1;
        }).map((b) => b.textContent)
        : [];
      return { width: Math.round(box.width), tiny, clipped, outside, quickOut };
    }, scope);
    expect(r.tiny, `${label} (${r.width}px): text below 11px`).toEqual([]);
    expect(r.clipped, `${label}: cut-off text`).toEqual([]);
    expect(r.outside, `${label}: text outside its box`).toEqual([]);
    expect(r.quickOut, `${label}: quick menu buttons cut`).toEqual([]);
  };
  const close = async (scope) => {
    for (let i = 0; i < 3; i++) {
      const button = page.locator(`${scope} .pk-modal-backdrop`).locator('[data-pk-detail="close"], [data-pk-close]').filter({ visible: true }).last();
      if (!await button.count()) break;
      await button.click();
    }
    await expect(page.locator(`${scope} .pk-modal-backdrop`)).toHaveCount(0);
  };
  const tour = async (label, scope) => {
    const S = (selector) => page.locator(`${scope} ${selector}`);
    await setRoad();
    await expect(S('.pk-ctrl-road')).toBeVisible();
    await assertReadable(`${label} road`, scope);
    await snap(page, `40_narrow_${label}_road.png`);
    for (const [menu, ready] of [['bag', '[data-pk-modal="bag"]'], ['pc', '[data-pk-modal="pc-box"]'], ['pokedex', '[data-pk-modal="pokedex"]'], ['party', '[data-pk-modal="party"]']]) {
      await S(`.pk-quick-btn[data-menu="${menu}"]`).click();
      await expect(S(ready)).toBeVisible();
      await assertReadable(`${label} ${menu}`, scope);
      if (menu === 'pc') {
        await S('.pk-pcx-pslot[data-pk-idx="0"]').click();
        await assertReadable(`${label} pc selected`, scope);
      }
      if (menu === 'party') {
        await S('.pk-party-card').first().click();
        await assertReadable(`${label} party menu`, scope);
        await S('[data-pk-party-detail]').click();
        await expect(S('[data-pk-mon-detail]')).toBeVisible();
        await assertReadable(`${label} party detail`, scope);
      }
      await snap(page, `41_narrow_${label}_${menu}.png`);
      await close(scope);
    }
    await S('[data-pk-action="wild"][data-pk-opens="trainer"]').click();
    await expect(S('.pk-dialogue')).toContainText('무엇을 할까?', { timeout: 15000 });
    await assertReadable(`${label} battle`, scope);
    await snap(page, `42_narrow_${label}_battle.png`);
    const back = S('.pk-controls-slot button').filter({ hasText: /^뒤로$/ });
    for (const [i, view] of [[0, 'moves'], [1, 'bag'], [2, 'party']]) {
      await S('.pk-cmd-pad .pk-cmd-btn').nth(i).click();
      await expect(back).toBeVisible();
      await assertReadable(`${label} battle ${view}`, scope);
      await back.click();
    }
  };

  // Study split window dragged to its narrowest.
  await page.setViewportSize({ width: 1440, height: 820 });
  await navTo(page, 'home');
  await page.locator('.decktile:not([data-recent])').filter({ hasText: 'PointSeed' }).locator('[data-action="study"][data-mode="continue"]').click();
  await page.locator('.decktile:not([data-recent])').filter({ hasText: 'PointSeed' }).locator('.study-how [data-as=""]').click();
  await expect(page.locator('#studyGameSlot .pk-root')).toBeVisible();
  const sep = page.getByRole('separator', { name: '게임창 크기 조절' });
  const b = await sep.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + 800, b.y + b.height / 2, { steps: 10 });
  await page.mouse.up();
  expect(await page.locator('#studyGameSlot .pk-root').evaluate((el) => el.getBoundingClientRect().width)).toBeLessThan(330);
  await tour('split', '#studyGameSlot');
  // A short window (1440×620): road and battle buttons without scrolling the pane.
  await page.setViewportSize({ width: 1440, height: 620 });
  await setRoad();
  await expect(page.locator('#studyGameSlot .pk-ctrl-road')).toBeVisible();
  const fits = () => page.evaluate(() => {
    const pane = document.querySelector('#studyGameSlot');
    const bottom = pane.getBoundingClientRect().bottom;
    const over = [...pane.querySelectorAll('.pk-controls-slot button')].filter((n) => n.offsetParent)
      .map((n) => n.getBoundingClientRect().bottom - bottom).filter((d) => d > 1);
    return { scroll: pane.scrollHeight - pane.clientHeight, over };
  });
  await expect.poll(fits).toEqual({ scroll: 0, over: [] });
  await assertReadable('split short road', '#studyGameSlot');
  await snap(page, '43_narrow_split_short_road.png');

  // Phone.
  await page.setViewportSize({ width: 390, height: 844 });
  await navTo(page, 'game');
  await expect(page.locator('.game-host[data-game="pokemon"] .pk-root')).toBeVisible();
  await tour('phone', '#main');
});

test('Pokémon road clear wording: "클리어!" only on the visit that cleared it', async ({ page }) => {
  await page.addInitScript(() => { window.__pkFastAnim = true; });
  await openSite(page);
  await seedCards(page, 4);
  await studyCards(page, 2);
  await enableGameAndOpen(page);
  await page.locator('[data-pk-modal="region-hub"]').getByRole('button', { name: /신오/ }).first().click();
  const road = 'ch01_route_202';
  const go = (stageId, cleared) => page.evaluate(async ({ stageId, cleared, road }) => {
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const debug = window.__pkDebug;
    const save = debug.getState();
    const rs = save.regions.sinnoh;
    Object.assign(rs, {
      stageId, activeBattle: null, repelRemaining: 0,
      stageProgress: { dialogueIdx: 100, wildWins: 2, wildSteps: 2, trainerIdx: 3 },
      party: [createMon(debug.getDb(), '390', 12, { moves: ['ember'] })],
    });
    for (const id of ['ch01_rowan_intro', 'ch01_lake_verity', 'ch01_starter_pick', 'ch01_home_rest', 'ch01_sandgem_lab', 'ch01_home_farewell']) {
      if (!rs.completedStages.includes(id)) rs.completedStages.push(id);
    }
    rs.completedStages = rs.completedStages.filter((id) => id !== road);
    if (cleared) rs.completedStages.push(road);
    await debug.setState(save);
  }, { stageId, cleared, road });
  const dialogue = page.locator('.pk-dialogue');
  const explore = page.locator('[data-pk-action="wild"]');
  // On the road while it gets cleared: the celebration line.
  await go(road, false);
  await go(road, true);
  // Professor's after-clear lines come first; skip them.
  const skip = page.getByRole('button', { name: '이 장면 건너뛰기' });
  if (await skip.isVisible()) await skip.click();
  await expect(dialogue).toContainText('202번도로는 다 지나왔어요');
  // Leave and come back: a plain revisit, no "클리어" anywhere on the road screen.
  await go('ch01_sandgem_lab', false);
  await expect(page.locator('.pk-ctrl-town, .pk-dialogue.is-story').first()).toBeVisible();
  await expect(dialogue).not.toContainText('202번도로');
  await go(road, true);
  if (await skip.isVisible()) await skip.click(); // the debug state resets the after-clear line index
  await expect(explore).toBeVisible();
  await expect(dialogue).not.toContainText('클리어');
  await expect(explore).toHaveAttribute('data-pk-tip', /지금은 (아침|낮|밤)/);
  await expect(page.locator('.pk-journey')).not.toContainText('클리어');
  await expect(page.locator('.pk-controls-slot')).not.toContainText('클리어');
});

// --- Screen transitions, checked frame by frame (requestAnimationFrame), with real animations on. ---
// Per frame: the old picture (the fading snapshot `.pk-stage-ghost`) and the new one never show at
// the same time, a sprite is never shown before its image is decoded, and the buttons area is never
// empty (where buttons belong).
function installFrameLog() {
  const stage = document.querySelector('.game-host[data-game="pokemon"] .pk-stage');
  const slot = document.querySelector('.game-host[data-game="pokemon"] .pk-controls-slot');
  const eff = (node) => {
    let o = 1;
    for (let n = node; n && n.nodeType === 1; n = n.parentElement) {
      if (n.hidden) return 0;
      const cs = getComputedStyle(n);
      if (cs.display === 'none' || cs.visibility === 'hidden') return 0;
      o *= Number(cs.opacity);
      if (n === stage || n === stage.parentElement) break;
    }
    return o;
  };
  const pics = (root) => (root ? Array.from(root.querySelectorAll('.pk-sprite, .pk-town-art')) : []);
  const tagEl = document.querySelector('.game-host[data-game="pokemon"] .pk-speaker-tag');
  const lineEl = document.querySelector('.game-host[data-game="pokemon"] .pk-dialogue-text');
  const typedEl = document.querySelector('.game-host[data-game="pokemon"] .pk-typed');
  const readText = () => ({
    tag: tagEl.hidden ? '' : tagEl.textContent,
    tagOn: eff(tagEl) > 0.1,
    line: typedEl.textContent,
    lineOn: eff(lineEl) > 0.1,
  });
  // `textEarly`: frames of the first screen change where the old picture is still at 50 %+ while a
  // new speaker name or a new line (vs the frame before the change began) is already visible.
  const log = {
    frames: 0, overlap: 0, halfLoaded: 0, emptyButtons: 0, sawGhost: false, minNew: 1, enemySrcs: [], stageHeights: [],
    textEarly: 0, ghostFrames: 0, running: true,
  };
  let prevText = readText();
  let base = null; // text on screen right before the first ghost
  let phase = 'before';
  const tick = () => {
    if (!log.running) return;
    log.frames += 1;
    const ghost = stage.parentElement.querySelector(':scope > .pk-stage-ghost');
    const real = pics(stage).filter((img) => !ghost || !ghost.contains(img));
    let newVis = 0;
    for (const img of real) {
      const o = eff(img);
      if (o > 0.05 && (!img.complete || img.naturalWidth === 0)) log.halfLoaded += 1;
      newVis = Math.max(newVis, o);
    }
    let oldVis = 0;
    for (const img of pics(ghost)) oldVis = Math.max(oldVis, eff(img));
    // Only one side changes when a Pokémon comes out: the other one stays where it is and is no overlap.
    const slotOf = (img) => ['pk-sprite-enemy', 'pk-sprite-player', 'pk-town-art'].find((k) => img.classList.contains(k));
    const going = new Set(pics(ghost).map(slotOf));
    const cameVis = Math.max(0, ...real.filter((img) => going.has(slotOf(img))).map(eff));
    if (oldVis > 0.05) log.sawGhost = true;
    const text = readText();
    if (phase === 'before' && ghost) {
      phase = 'ghost';
      base = prevText;
    }
    if (phase === 'ghost') {
      if (!ghost) phase = 'after';
      else {
        log.ghostFrames += 1;
        const newTag = text.tagOn && text.tag !== '' && text.tag !== base.tag;
        const newLine = text.lineOn && text.line !== '' && text.line !== base.line;
        if (oldVis >= 0.5 && (newTag || newLine)) log.textEarly += 1;
      }
    }
    prevText = text;
    if (cameVis > 0.5 && oldVis > 0.5) log.overlap += 1;
    log.minNew = Math.min(log.minNew, newVis);
    if (!slot.querySelector('button')) log.emptyButtons += 1;
    const src = stage.querySelector(':scope > .pk-actor-enemy .pk-sprite-enemy')?.getAttribute('src') || '';
    if (log.enemySrcs.at(-1) !== src) log.enemySrcs.push(src);
    const h = Math.round(stage.getBoundingClientRect().height);
    if (log.stageHeights.at(-1) !== h) log.stageHeights.push(h);
    requestAnimationFrame(tick);
  };
  window.__pkFrameLog = log;
  requestAnimationFrame(tick);
}

async function filmStrip(page, fname, action) {
  if (!SHOT_DIR) {
    await action();
    return;
  }
  const cdp = await page.context().newCDPSession(page);
  const frames = [];
  cdp.on('Page.screencastFrame', ({ data, sessionId }) => {
    frames.push(data);
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  const view = page.viewportSize();
  const box = await page.locator('.game-host[data-game="pokemon"] .pk-root').boundingBox();
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 80, maxWidth: view.width, maxHeight: view.height, everyNthFrame: 1 });
  try {
    await action();
  } finally {
    await cdp.send('Page.stopScreencast').catch(() => {});
    await cdp.detach().catch(() => {});
  }
  if (!frames.length) return;
  const picked = frames.length <= 12 ? frames : Array.from({ length: 12 }, (_, i) => frames[Math.round(i * (frames.length - 1) / 11)]);
  // Each frame cropped to the game (header … buttons), side by side in capture order.
  const png = await page.evaluate(async ({ list, box, viewW }) => {
    const imgs = await Promise.all(list.map(async (b64) => {
      const img = new Image();
      img.src = `data:image/jpeg;base64,${b64}`;
      await img.decode();
      return img;
    }));
    const k = imgs[0].width / viewW;
    const sx = box.x * k;
    const sy = box.y * k;
    const sw = box.width * k;
    const sh = Math.min(imgs[0].height - sy, box.height * k);
    const w = 300;
    const h = Math.round(sh * (w / sw));
    const cols = Math.min(6, imgs.length);
    const canvas = document.createElement('canvas');
    canvas.width = w * cols;
    canvas.height = h * Math.ceil(imgs.length / cols);
    const ctx = canvas.getContext('2d');
    imgs.forEach((img, i) => ctx.drawImage(img, sx, sy, sw, sh, (i % cols) * w, Math.floor(i / cols) * h, w, h));
    return canvas.toDataURL('image/png').split(',')[1];
  }, { list: picked, box, viewW: view.width });
  fs.writeFileSync(path.join(SHOT_DIR, fname), Buffer.from(png, 'base64'));
}

test('Pokémon transitions: old and new never on screen together, no blank buttons, no half-loaded sprite', async ({ page }) => {
  test.setTimeout(120000);
  await page.addInitScript(() => { window.__pkFastAnim = true; });
  await openSite(page);
  await seedCards(page, 6);
  await studyCards(page, 6);
  await enableGameAndOpen(page);
  await page.locator('[data-pk-modal="region-hub"]').getByRole('button', { name: /신오/ }).first().click();
  const road = 'ch01_route_202';
  const setRoad = (progress, cleared = false) => page.evaluate(async ({ road, progress, cleared }) => {
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const debug = window.__pkDebug;
    const save = debug.getState();
    const rs = save.regions.sinnoh;
    Object.assign(rs, {
      stageId: road, activeBattle: null, repelRemaining: 0, stageProgress: progress,
      party: [createMon(debug.getDb(), '445', 100, { moves: ['dragon-claw'] })],
    });
    rs.completedStages = rs.completedStages.filter((id) => id !== road);
    if (cleared) rs.completedStages.push(road);
    await debug.setState(save);
  }, { road, progress, cleared });
  async function measure(label, fname, action, { buttons = true, ghost = true } = {}) {
    // The starting picture was just put there without a transition: let it finish loading first.
    await page.waitForFunction(() => Array.from(document.querySelectorAll('.pk-stage img[src]'))
      .every((img) => img.complete && img.naturalWidth > 0));
    await page.evaluate(() => { window.__pkFastAnim = false; });
    await page.evaluate(installFrameLog);
    await filmStrip(page, fname, async () => {
      await action();
      await page.waitForTimeout(450); // the fade-in ends
    });
    const log = await page.evaluate(() => {
      window.__pkFrameLog.running = false;
      return window.__pkFrameLog;
    });
    await page.evaluate(() => { window.__pkFastAnim = true; });
    expect(log.frames, `${label}: frames logged`).toBeGreaterThan(10);
    expect(log.overlap, `${label}: frames with the old and the new picture both opaque`).toBe(0);
    expect(log.halfLoaded, `${label}: frames with a sprite shown before its image loaded`).toBe(0);
    if (buttons) expect(log.emptyButtons, `${label}: frames with an empty buttons area`).toBe(0);
    if (ghost) expect(log.sawGhost, `${label}: the old picture fades out`).toBe(true);
    expect(log.stageHeights, `${label}: the stage keeps its size`).toHaveLength(1);
    expect(log.textEarly, `${label}: frames with a new name / line over the old picture`).toBe(0);
    if (ghost) expect(log.ghostFrames, `${label}: the cross-fade stays short`).toBeLessThan(20);
    return log;
  }
  const wild = page.locator('[data-pk-action="wild"]');
  const fight = page.locator('.pk-ctrl-battle .pk-cmd-fight'); // `모험하기` of the road has the class too

  // 1) Road → trainer battle: the road's speaker fades out, the battle (trainer → Pokémon) fades in,
  //    and the battle's own (dimmed) buttons replace the road's at once.
  await setRoad({ dialogueIdx: 100, wildWins: 99, wildSteps: 99 });
  await expect(wild).toBeVisible();
  const toBattle = await measure('road → trainer battle', 'transition_01_road_to_trainer_battle.png', async () => {
    await wild.click();
    await expect(fight).toBeEnabled({ timeout: 20000 });
  });
  expect(toBattle.enemySrcs.length, 'trainer, then the sent-out Pokémon').toBeGreaterThanOrEqual(2);

  // 2) Battle won → back on the road.
  await measure('battle end → road', 'transition_02_battle_to_road.png', async () => {
    await fight.click();
    await page.locator('.pk-move-btn').first().click();
    // The next trainer is waiting (portrait) or the road is quiet (region map), by the roll of the road.
    await expect(page.locator('.pk-stage.is-story, .pk-stage.is-town')).toBeVisible({ timeout: 20000 });
    const skip = page.getByRole('button', { name: '이 장면 건너뛰기' });
    if (await skip.isVisible()) await skip.click();
    await expect(page.locator('.pk-controls-slot [data-pk-gate]').first()).toBeVisible({ timeout: 20000 });
  });

  // 3) Gate → town: the road fades out, the town map fades in.
  await page.evaluate(async () => {
    const debug = window.__pkDebug;
    const save = debug.getState();
    const rs = save.regions.sinnoh;
    const stages = debug.getDb().story.stages;
    const upTo = stages.findIndex((st) => st.id === 'ch02_route_203');
    for (const st of stages.slice(0, upTo)) if (!rs.completedStages.includes(st.id)) rs.completedStages.push(st.id);
    Object.assign(rs, { stageId: 'ch02_route_203', activeBattle: null, stageProgress: { dialogueIdx: 100, wildWins: 99, wildSteps: 99 } });
    await debug.setState(save);
  });
  // Item lines from the battle wait for a tap, and nobody stands on the stage while one is up.
  const evt = page.locator('.pk-evt-line');
  const clearLines = async () => {
    for (let i = 0; i < 8 && await evt.isVisible(); i++) {
      await page.waitForTimeout(300);
      await evt.click({ timeout: 1000 }).catch(() => {});
    }
    await expect(evt).toBeHidden();
  };
  await clearLines();
  const back = page.locator('[data-pk-gate="ch02_jubilife"]');
  await expect(back).toBeEnabled();
  await measure('gate → town', 'transition_03_gate_to_town.png', async () => {
    await back.click();
    await expect(page.locator('.pk-stage.is-town')).toBeVisible();
    await expect(page.locator('.pk-ctrl-town')).toBeVisible();
  });

  // 4) Story line with a new speaker: the old one fades out before the new one fades in.
  await page.evaluate(async () => {
    const debug = window.__pkDebug;
    const save = debug.getState();
    Object.assign(save.regions.sinnoh, { stageId: 'ch01_starter_pick', activeBattle: null, stageProgress: { dialogueIdx: 1 } });
    await debug.setState(save);
  });
  await clearLines();
  const tag = page.locator('.pk-speaker-tag');
  await expect(tag).toHaveText('용식');
  await page.waitForTimeout(1300); // the minimum reading time of the line
  const story = await measure('story speaker change', 'transition_04_story_speaker.png', async () => {
    await page.locator('.pk-dialogue').click();
    await expect(tag).toHaveText('마박사');
  }, { buttons: false });
  expect(story.minNew, 'the new speaker starts hidden').toBeLessThan(0.1);
});

test('Pokémon battle: EXP bar fills and hit lines read like the originals (no damage numbers)', async ({ page }) => {
  await page.addInitScript(() => { window.__pkFastAnim = true; });
  await openSite(page);
  await seedCards(page, 4);
  await studyCards(page, 4);
  await enableGameAndOpen(page);
  await page.locator('[data-pk-modal="region-hub"]').getByRole('button', { name: /신오/ }).first().click();

  const startPct = await page.evaluate(async () => {
    const { createMon, expForLevel } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const debug = window.__pkDebug;
    const save = debug.getState();
    const db = debug.getDb();
    const mon = createMon(db, '445', 30, { moves: ['dragon-claw'] });
    const growth = db.pokedex.species['445'].growthRate;
    const a = expForLevel(growth, 30, db.rules);
    const b = expForLevel(growth, 31, db.rules);
    mon.exp = a + Math.round((b - a) * 0.998); // all but there: even a far weaker opponent levels it up
    Object.assign(save.regions.sinnoh, {
      stageId: 'ch01_route_202', activeBattle: null, stageProgress: { dialogueIdx: 100 }, party: [mon],
    });
    Math.random = () => 0.05;
    await debug.setState(save);
    return 99.8;
  });
  await page.locator('[data-pk-action="wild"]').click();
  await page.locator('.pk-stage.is-battle').waitFor();
  await page.evaluate(async () => {
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const debug = window.__pkDebug;
    const save = debug.getState();
    save.regions.sinnoh.activeBattle.enemySide.team[0] = createMon(debug.getDb(), '445', 5); // dragon vs dragon: super effective
    await debug.setState(save);
  });
  const fill = page.locator('.pk-hud-player .pk-exp-fill');
  const width = () => fill.evaluate((el) => parseFloat(el.style.width));
  await expect.poll(width).toBeCloseTo(startPct, 0);

  await page.evaluate(() => {
    const log = window.__pkLog = { widths: [], lines: [] };
    const el = document.querySelector('.pk-hud-player .pk-exp-fill');
    new MutationObserver(() => log.widths.push(parseFloat(el.style.width))).observe(el, { attributes: true, attributeFilter: ['style'] });
    new MutationObserver(() => {
      const t = document.querySelector('.pk-dialogue-text')?.textContent?.trim();
      if (t && log.lines.at(-1) !== t) log.lines.push(t);
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
  });
  await page.locator('.pk-cmd-fight').click();
  await page.locator('.pk-move-btn').filter({ hasText: '드래곤클로' }).click();
  await expect.poll(() => page.evaluate(() => window.__pkLog.lines.some((l) => l.includes('경험치')))).toBe(true);
  const log = await page.evaluate(() => window.__pkLog);
  expect(log.lines.some((l) => l.includes('효과가 굉장했다!')), log.lines.join(' | ')).toBe(true);
  expect(log.lines.filter((l) => /\d+의 피해|피해를 \d/.test(l)), 'no damage numbers').toEqual([]);
  // Fills to the end, wraps to empty for the new level, then rises again.
  expect(log.widths).toContain(100);
  expect(log.widths.at(-1)).toBeGreaterThan(0);
  expect(log.widths.at(-1)).toBeLessThan(startPct);
});

test('Pokémon legends: clues, key items, roamers and catch-to-clear stages after the Champion', async ({ page }) => {
  test.setTimeout(180000);
  await page.addInitScript(() => { window.__pkFastAnim = true; });
  await openSite(page);
  await seedCards(page, 12);
  await studyCards(page, 8);
  await enableGameAndOpen(page);
  await page.locator('[data-pk-modal="region-hub"]').getByRole('button', { name: /신오/ }).first().click();

  // Story engine: the whole hunt on a detached save, in an order the player picks.
  const flow = await page.evaluate(async () => {
    const S = await import('/v2/games/pokemon/engine/story.mjs');
    const F = await import('/v2/games/pokemon/engine/finds.mjs');
    const { createEmptyRegionState } = await import('/v2/games/pokemon/engine/state.mjs').then((m) => ({
      createEmptyRegionState: () => m.normalizeRegionState({}),
    }));
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const { createBattle } = await import('/v2/games/pokemon/engine/battle.mjs');
    const { runSpeedMode } = await import('/v2/games/pokemon/engine/speed.mjs');
    const db = window.__pkDebug.getDb();
    const w = db.world;
    const rs = createEmptyRegionState();
    rs.party = [createMon(db, '445', 80)];
    rs.stageId = 'ch15_sunyshore_gym';
    const lead = (id) => S.getLegendLeads(db, w, rs).find((l) => l.stageId === id) || null;
    const out = { before: S.getLegendLeads(db, w, rs).length, beforeGo: S.travelToLead(db, w, rs, 'pg_uxie') };
    rs.championCleared = true;
    rs.completedStages = [...db.story.stages.filter((s) => !s.postgame).map((s) => s.id), 'pg_cynthia_rematch'];
    rs.pokedexSeen = ['487-origin'];
    out.start = S.getLegendLeads(db, w, rs).map((l) => [l.stageId, l.state, l.lockReasonKo]);
    const talk = () => {
      for (let i = 0; i < 20; i += 1) {
        const { phase } = S.getStageProgressSummary(db, rs);
        if (phase !== 'dialogue' && phase !== 'afterDialogue') return phase;
        S.advanceStage(db, rs);
      }
      return 'stuck';
    };
    const end = (outcome, kind = 'wildBoss') => {
      if (outcome === 'caught') rs.pokedexCaught.push(S.getStage(db, rs.stageId).wildBoss.key);
      rs.stageProgress.lastBattle = { kind, outcome, stageId: rs.stageId };
      return S.advanceStage(db, rs);
    };
    const hunt = (id) => {
      const go = S.travelToLead(db, w, rs, id);
      if (!go.ok) return `${id}: ${go.reason}`;
      const phase = talk();
      if (phase !== 'wildBoss') return phase;
      const key = S.getStage(db, id).wildBoss.key;
      rs.pokedexSeen.push(key);
      const ko = end('win');
      if (!ko.wildBossRetry || S.getStageProgressSummary(db, rs).phase !== 'wildBoss') return 'KO cleared the stage';
      // Walk out for a heal and come back: the intro is not replayed, the balls are not handed out twice.
      const balls = rs.bag['ultra-ball'];
      const exit = S.getStageGates(db, w, rs, id)[0];
      S.travelThroughGate(db, w, rs, exit.to);
      S.travelToLead(db, w, rs, id);
      if (S.getStageProgressSummary(db, rs).phase !== 'wildBoss' || rs.bag['ultra-ball'] !== balls) return 'not resumed';
      end('caught');
      talk();
      if (!rs.completedStages.includes(id)) return 'catch did not clear';
      return lead(id) === null ? 'caught' : 'still open';
    };
    out.phione = hunt('pg_phione');
    out.manaphy = hunt('pg_manaphy');
    out.letter = [lead('pg_shaymin').state, hunt('pg_oak_letter'), rs.bag['oaks-letter'], hunt('pg_shaymin')];
    out.lakes = [hunt('pg_uxie'), hunt('pg_azelf'), lead('pg_celestic_elder').state, hunt('pg_mesprit'), lead('pg_celestic_elder').state, lead('pg_mesprit').state];
    out.pillar = [lead('pg_palkia').state, hunt('pg_celestic_elder'), hunt('pg_palkia'), rs.bag['lustrous-orb'], lead('pg_azure_flute').state, hunt('pg_dialga'), rs.bag['adamant-orb']];
    out.arceus = [lead('pg_arceus').state, hunt('pg_azure_flute'), rs.bag['azure-flute'], lead('pg_arceus').state];
    const caught = rs.pokedexCaught;
    rs.pokedexCaught = Object.keys(db.pokedex.species).filter(k => !['493', '480'].includes(k));
    out.arceus.push(lead('pg_arceus').lockReasonKo, S.travelToLead(db, w, rs, 'pg_arceus', true).ok);
    rs.pokedexCaught = rs.pokedexCaught.filter(k => k !== '487').concat('480');
    out.arceus.push(hunt('pg_arceus'));
    rs.pokedexCaught = caught;
    out.moon = [hunt('pg_darkrai'), hunt('pg_canalave_sailor'), hunt('pg_cresselia'), rs.bag['lunar-wing'], hunt('pg_canalave_dream'), rs.bag['lunar-wing'] || 0, rs.bag['member-card'], hunt('pg_darkrai')];
    out.temple = [lead('ch09_iron_island'), hunt('pg_snowpoint_temple'), lead('pg_regigigas').state];
    for (const id of ['ch11_route_216_217', 'ch09_iron_island', 'ch16_victory_road']) {
      const go = S.travelToLead(db, w, rs, id);
      if (id === 'ch09_iron_island') {
        if (rs.stageId !== 'ch09_canalave_gym') throw new Error('missing ferry');
        S.travelThroughGate(db, w, rs, id);
      }
      const found = F.rollHiddenFind(db, w, rs, id, () => 0.1);
      out.temple.push(go.ok && found?.slug, lead(id));
    }
    out.temple.push(hunt('pg_regigigas'), rs.bag['regi-ice-piece'] || 0);
    out.giratina = hunt('pg_giratina');

    // Roamers: met on a road, HP and status kept, back at full health after a knock-out, gone when caught.
    const road = db.story.stages.find((s) => s.id === 'ch01_route_202');
    rs.stageId = road.id;
    rs.pokedexCaught = rs.pokedexCaught.filter((k) => k !== '481');
    out.noRoamer = S.rollWildEncounter(db, road, rs, { roamers: false, rng: () => 0 }).key;
    const meet = () => createBattle(db, { kind: 'wild', wildMon: S.rollWildEncounter(db, road, rs, { rng: () => 0 }), regionState: rs, stageId: road.id });
    let b = meet();
    const foe = () => b.enemySide.team[0];
    out.roamKey = foe().key;
    foe().hp = 10;
    foe().status = 'par';
    out.flee = [S.settleRoamerTurn(rs, b, { rng: () => 0.9 }), S.settleRoamerTurn(rs, b, { rng: () => 0 })?.type, b.outcome];
    b = meet();
    out.kept = [foe().hp, foe().status];
    foe().hp = 0;
    b.outcome = 'win';
    S.settleRoamerTurn(rs, b);
    b = meet();
    out.healed = [foe().hp === foe().maxHp, foe().status];
    b.outcome = 'caught';
    rs.pokedexCaught.push(foe().key);
    S.settleRoamerTurn(rs, b);
    out.roamLeft = Object.keys(rs.roamers);
    rs.activeBattle = null;

    // Old save that knocked Heatran out: it waits again, and the League rematch stays open.
    rs.completedStages.push('pg_fight_area', 'pg_stark_mountain');
    out.heatranLead = lead('pg_stark_mountain')?.state;
    S.travelToLead(db, w, rs, 'pg_stark_mountain');
    out.heatran = [S.getStageProgressSummary(db, rs).phase, end('win').wildBossRetry, S.getStageGates(db, w, rs, 'pg_stark_mountain')[0].unlocked];
    const speed = await runSpeedMode(db, rs, { points: { balance: () => 50, spend: () => true } }, { budget: 20, world: w });
    out.speed = [speed.reason, speed.turns];
    end('caught');
    out.heatran.push(S.getStageProgressSummary(db, rs).phase, rs.stageId);
    return out;
  });
  expect(flow.before).toBe(0);
  expect(flow.beforeGo).toEqual({ ok: false, reason: '챔피언이 된 뒤에 갈 수 있어요.' });
  const start = Object.fromEntries(flow.start.map(([id, state]) => [id, state]));
  for (const id of ['pg_uxie', 'pg_mesprit', 'pg_azelf', 'pg_snowpoint_temple', 'pg_canalave_sailor', 'pg_oak_letter', 'pg_phione', 'pg_manaphy', 'pg_giratina']) expect(start[id], id).toBe('open');
  for (const id of ['pg_dialga', 'pg_palkia', 'pg_regigigas', 'pg_cresselia', 'pg_darkrai', 'pg_shaymin', 'pg_arceus']) expect(start[id], id).toBe('locked');
  for (const [id, state, reason] of flow.start) if (state === 'locked') expect(reason, id).toContain('열려요');
  expect(flow.phione).toBe('caught');
  expect(flow.manaphy).toBe('caught');
  expect(flow.letter).toEqual(['locked', 'complete', 1, 'caught']);
  expect(flow.lakes).toEqual(['caught', 'caught', 'locked', 'complete', 'open', 'roaming']);
  expect(flow.pillar).toEqual(['locked', 'complete', 'caught', 1, 'locked', 'caught', 1]);
  expect(flow.arceus).toEqual(['locked', 'complete', 1, 'locked', expect.stringContaining('224/225'), false, 'caught']);
  expect(flow.moon).toEqual(['pg_darkrai: 여관에 들어갈 카드가 있으면 열려요', 'complete', 'complete', 1, 'complete', 0, 1, 'caught']);
  expect(flow.temple).toEqual([null, 'complete', 'locked', 'regi-ice-piece', null, 'regi-steel-piece', null, 'regi-rock-piece', null, 'caught', 0]);
  expect(flow.giratina).toBe('caught');
  expect(flow.noRoamer).not.toMatch(/^48[18]$/);
  expect(flow.roamKey).toBe('481');
  expect(flow.flee).toEqual([null, 'ran', 'ran']);
  expect(flow.kept).toEqual([10, 'par']);
  expect(flow.healed).toEqual([true, null]);
  expect(flow.roamLeft).toEqual(['488']);
  expect(flow.heatranLead).toBe('open');
  expect(flow.heatran).toEqual(['wildBoss', true, true, 'complete', 'pg_stark_mountain']);
  expect(flow.speed).toEqual(['legendary', 0]);

  // Screen: no rumours before the Champion, `?` marks and rows after.
  const setUp = (champion, fullDex = false) => page.evaluate(async ([champion, fullDex]) => {
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const debug = window.__pkDebug;
    const db = debug.getDb();
    const save = debug.getState();
    const rs = save.regions.sinnoh;
    rs.party = [createMon(db, '445', 90)];
    rs.hms = ['fly'];
    rs.championCleared = champion;
    rs.completedStages = db.story.stages.filter((s) => !s.postgame && (champion || !s.id.startsWith('ch17'))).map((s) => s.id);
    rs.pokedexCaught = fullDex ? Object.keys(db.pokedex.species).filter(k => k !== '493') : [];
    rs.stageProgressMemo = {};
    rs.pokedexSeen = ['480', '481', '482', '483', '484', '487-origin'];
    rs.bag = { 'ultra-ball': 5, 'master-ball': 1, 'oaks-letter': 1, 'lunar-wing': 1, 'member-card': 1, 'azure-flute': 1, 'regi-ice-piece': 1, 'regi-steel-piece': 1, 'regi-rock-piece': 1 };
    if (champion) rs.completedStages.push('pg_cynthia_rematch', 'pg_celestic_elder', 'pg_snowpoint_temple', 'pg_canalave_sailor');
    rs.stageId = 'ch09_canalave_gym';
    rs.stageProgress = { dialogueIdx: 100, afterDialogueIdx: 100, trainerIdx: 100, bossDone: true };
    rs.activeBattle = null;
    await debug.setState(save);
  }, [champion, fullDex]);
  const openMap = () => page.locator('.pk-quick-menu button', { hasText: '타운맵' }).click();
  await setUp(false);
  await openMap();
  const map = page.locator('[data-pk-modal="town-map"]');
  await expect(map.locator('.pk-tmap-zone').first()).toBeVisible();
  await expect(map.locator('.pk-tmap-lead, .pk-tmap-mark')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await setUp(true);
  await expect(page.locator('.pk-stage-root, .game-host').first()).toContainText('소문이 들려와요');
  await openMap();
  await expect(map.locator('.pk-tmap-mark').first()).toBeVisible();
  await snap(page, 'legend_town_map.png');
  await expect(map.locator('.pk-tmap-lead button')).toHaveCount(0);
  await map.locator('[data-pk-map-zone="SNOWPOINT_CITY"]').locator('.pk-tmap-mark').click();
  await expect(map).toBeHidden();
  expect(await page.evaluate(() => window.__pkDebug.getState().regions.sinnoh.stageId)).toBe('pg_regigigas');
  await setUp(true);
  await openMap();
  await page.setViewportSize({ width: 390, height: 844 });
  await map.locator('[data-pk-lead="pg_uxie"]').scrollIntoViewIfNeeded();
  await snap(page, 'legend_town_map_mobile.png');
  expect(await map.locator('.pk-tmap-leads').evaluate((n) => n.scrollWidth <= n.clientWidth)).toBe(true);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.keyboard.press('Escape');

  // Every legendary stage opens from the map, its intro and battle load their pictures.
  const bosses = { pg_uxie: '480', pg_azelf: '482', pg_dialga: '483', pg_palkia: '484', pg_regigigas: '486', pg_phione: '489', pg_manaphy: '490', pg_darkrai: '491', pg_shaymin: '492', pg_arceus: '493', pg_giratina: '487' };
  const roamers = { pg_mesprit: '481', pg_cresselia: '488' };
  const region = () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
  const skip = page.locator('.pk-dialogue').getByRole('button', { name: '이 장면 건너뛰기' });
  // Event lines (items found…) come one after another; tap until none is left.
  const clearLines = async () => {
    await expect(async () => {
      const line = page.locator('.pk-evt-line:visible');
      if (await line.count()) await line.click({ timeout: 500 }).catch(() => {});
      await page.waitForTimeout(120);
      expect(await line.count()).toBe(0);
    }).toPass({ timeout: 15000 });
  };
  for (const [id, key] of Object.entries({ ...bosses, ...roamers })) {
    await setUp(true, id === 'pg_arceus');
    await openMap();
    const mapId = await page.evaluate(id => window.__pkDebug.getDb().world.leads.find(l => l.stageId === id).mapId, id);
    await map.locator(`[data-pk-map-zone="${mapId}"] .pk-tmap-mark`).click({ timeout: 4000 });
    if (['MT_CORONET', 'CANALAVE_CITY'].includes(mapId)) {
      await page.locator(`[data-pk-destination="${id}"]`).click({ timeout: 4000 });
    }
    await expect(map).toBeHidden();
    const cut = page.locator('.pk-scene-cut');
    if (await cut.isVisible().catch(() => false)) await cut.click();
    await skip.click();
    expect((await region()).stageId).toBe(id);
    if (roamers[id]) {
      await expect.poll(async () => (await region()).roamers?.[key]?.level).toBe(50);
      expect((await region()).completedStages).toContain(id);
      if (id === 'pg_cresselia') await snap(page, 'legend_cresselia_gone.png');
      continue;
    }
    await clearLines();
    const fight = page.locator('[data-pk-opens="wildBoss"]');
    await expect(fight).toBeVisible();
    // 온 길로 돌아간다. 세 호수도 나가는 길은 호수 근처 하나뿐이다.
    await expect(page.locator('.pk-gate-btn')).toHaveCount(1);
    if (id === 'pg_shaymin') await expect(page.locator('[data-pk-gate="bz_route_224"]')).toBeVisible();
    if (id === 'pg_shaymin') await snap(page, 'legend_shaymin_intro.png');
    await fight.click();
    await expect(page.locator('.pk-cmd-fight')).toBeEnabled();
    const battle = (await region()).activeBattle;
    expect([battle.kind, battle.catchable, battle.enemySide.team[0].key]).toEqual(['wildBoss', true, key]);
    const loaded = await page.evaluate((key) => [...document.querySelectorAll('.game-host img')]
      .some((img) => img.src.endsWith(`/pokemon/front/${key}.png`) && img.naturalWidth > 0), key);
    expect(loaded, `${id} sprite`).toBe(true);
    await assertNoBrokenImages(page, id);
    await snap(page, `legend_${id}.png`);
  }

  // Knocked out → it stands up again; a Master Ball clears the stage for good.
  const action = async (hp) => page.evaluate(async (hp) => {
    const st = window.__pkDebug.getState();
    st.regions.sinnoh.activeBattle.enemySide.team[0].hp = hp;
    st.regions.sinnoh.activeBattle.enemySide.team[0].stats.spe = 1;
    st.regions.sinnoh.activeBattle.playerSide.team[0].moves = [{ slug: 'swift', pp: 20, maxPp: 20 }];
    await window.__pkDebug.setState(st);
  }, hp);
  await setUp(true);
  await openMap();
  await map.locator('[data-pk-map-zone="LAKE_ACUITY"] .pk-tmap-mark').click();
  const cut = page.locator('.pk-scene-cut');
  if (await cut.isVisible().catch(() => false)) await cut.click();
  await skip.click();
  await clearLines();
  await page.locator('[data-pk-opens="wildBoss"]').click();
  await expect(page.locator('.pk-cmd-fight')).toBeEnabled();
  await action(1);
  await page.locator('.pk-cmd-fight').click();
  await page.locator('.pk-move-btn').first().click();
  await expect(page.locator('.pk-evt-line')).toContainText('다시 도전하자');
  await snap(page, 'legend_retry.png');
  await clearLines();
  await page.locator('[data-pk-opens="wildBoss"]').click();
  await expect(page.locator('.pk-cmd-fight')).toBeEnabled();
  await page.locator('.pk-controls-slot button', { hasText: '가방' }).click();
  await page.locator('.pk-controls-slot button', { hasText: '마스터볼' }).click();
  await expect.poll(async () => (await region()).pokedexCaught).toContain('480');
  await expect.poll(async () => (await region()).stageProgress.wildBossDone).toBe(true);
  await clearLines();
  await skip.click();
  await expect.poll(async () => (await region()).completedStages).toContain('pg_uxie');
  await openMap();
  await expect(map.locator('.pk-tmap-lead').first()).toBeVisible();
  await expect(map.locator('[data-pk-lead="pg_uxie"]')).toHaveCount(0);
  await page.keyboard.press('Escape');

  // Key items sit in the bag with a description.
  await page.locator('.pk-quick-menu button', { hasText: '가방' }).click();
  const bag = page.locator('[data-pk-modal="bag"]');
  await bag.locator('[data-pk-bag-tab="key"]').click();
  await expect(bag.locator('.pk-bagx-row')).toHaveCount(7);
  await bag.locator('.pk-bagx-row').filter({ hasText: '오박사의편지' }).click();
  await expect(bag).toContainText('224번도로로 와 달라고');
  await snap(page, 'legend_bag.png');
});

test('Pokémon ferry: Canalave round trip, saved progress, library, arrival events and Arceus lock', async ({ page }) => {
  await page.addInitScript(() => { window.__pkFastAnim = true; });
  await openSite(page);
  await seedCards(page, 12);
  await studyCards(page, 8);
  await enableGameAndOpen(page);
  await page.locator('[data-pk-modal="region-hub"]').getByRole('button', { name: /신오/ }).first().click();
  const details = await page.evaluate(async () => {
    const dbg = window.__pkDebug;
    const db = dbg.getDb();
    const S = await import('/v2/games/pokemon/engine/story.mjs');
    const { normalizeRegionState } = await import('/v2/games/pokemon/engine/state.mjs');
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const { createBattle, stepBattle } = await import('/v2/games/pokemon/engine/battle.mjs');
    const save = dbg.getState();
    const rs = save.regions.sinnoh;
    const port = 'ch09_canalave_gym', island = 'ch09_iron_island', library = 'ch09_canalave_library';
    rs.party = [createMon(db, '445', 90)];
    rs.stageId = port;
    rs.stageProgress = { dialogueIdx: 100, trainerIdx: 100, bossDone: true, afterDialogueIdx: S.getStage(db, port).afterDialogues.length - 1 };
    S.advanceStage(db, rs);
    const result = { port: rs.stageId, cleared: rs.completedStages.includes(port) };
    await dbg.setState(save);
    const old = normalizeRegionState({ stageId: island, stageProgress: { dialogueIdx: 100, trainerIdx: 100, afterDialogueIdx: 10 }, completedStages: [port] });
    S.advanceStage(db, old);
    result.island = [old.stageId, S.getStageGates(db, db.world, old).map(g => g.to)];
    S.travelThroughGate(db, db.world, old, library);
    result.library = [old.stageId, old.stageProgress.dialogueIdx];
    const check = normalizeRegionState({ party: rs.party, bag: { 'master-ball': 1 }, stageId: 'pg_arceus' });
    const battle = createBattle(db, { kind: 'wildBoss', wildMon: createMon(db, '493', 80), catchable: true, regionState: check });
    const throwBall = () => stepBattle(db, battle, { type: 'ball', itemSlug: 'master-ball' }, check);
    throwBall();
    result.blocked = [battle.outcome, check.bag['master-ball']];
    check.pokedexCaught = Object.keys(db.pokedex.species).filter(k => k !== '493');
    throwBall();
    result.caught = battle.outcome;
    const road = S.getStage(db, 'ch01_route_202');
    result.extra = road.encounters.pool.filter(p => p.championOnly).map(p => {
      const stage = { ...road, encounters: { pool: [p] } };
      return [S.rollWildEncounter(db, stage, null), S.rollWildEncounter(db, stage, { championCleared: true }).key];
    });
    return result;
  });
  expect(details).toEqual({ port: 'ch09_canalave_gym', cleared: true,
    island: ['ch09_iron_island', ['ch09_canalave_library']], library: ['ch09_canalave_library', 6],
    blocked: [null, 1], caught: 'caught', extra: ['387','390','393','133'].map(k => [null, k]) });
  const read = () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
  const set = (values) => page.evaluate(async values => {
    const state = window.__pkDebug.getState();
    Object.assign(state.regions.sinnoh, values);
    await window.__pkDebug.setState(state);
  }, values);
  const outbound = page.getByRole('button', { name: '강철섬행 배 타기, 1 P', exact: true });
  const inbound = page.getByRole('button', { name: '운하시티로 돌아가기, 1 P', exact: true });
  await snap(page, 'ferry_port.png');
  await page.evaluate(() => { window.__pkFastAnim = false; });
  await page.bringToFront();
  await outbound.click();
  const ship = page.locator('.pk-ferry');
  await expect(ship).toBeVisible();
  await page.waitForTimeout(600);
  await snap(page, 'ferry_out.png');
  await ship.evaluateAll(([sea]) => sea?.click()); // a tap ends the trip; a slow computer may have arrived already
  await expect(ship).toHaveCount(0);
  await page.evaluate(() => { window.__pkFastAnim = true; });
  await set({ stageProgress: { dialogueIdx: 2 } });
  await expect(inbound).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => { window.__pkFastAnim = false; });
  await inbound.click();
  await expect(ship).toBeVisible();
  await page.waitForTimeout(650);
  await snap(page, 'ferry_return_mobile.png');
  await expect(ship).toHaveCount(0);
  await expect(outbound).toBeVisible();
  await page.evaluate(() => { window.__pkFastAnim = true; });
  await outbound.click();
  await expect(inbound).toBeVisible();
  expect((await read()).stageProgress.dialogueIdx).toBe(2);
  await set({ stageProgress: { dialogueIdx: 100, trainerIdx: 100, afterDialogueIdx: 4 },
    libraryPending: true, completedStages: ['ch09_canalave_gym', 'ch09_iron_island'] });
  await expect(page.locator('[data-pk-gate="ch10_lake_valor"]')).toHaveCount(0);
  await inbound.click();
  await expect.poll(async () => (await read()).stageId).toBe('ch09_canalave_library');
  await set({ stageId: 'ch01_route_202', stageProgress: { dialogueIdx: 100, trainerIdx: 100, afterDialogueIdx: 100 },
    libraryPending: false, completedStages: ['ch09_canalave_gym', 'ch01_route_202', 'ch01_sandgem_lab', 'pg_cynthia_rematch'],
    championCleared: true, hms: ['fly'], visitedFlyIds: ['CANALAVE_CITY', 'SNOWPOINT_CITY'] });
  // Walking into a place with a rumour never covers it: the rumour is one more button.
  await page.locator('[data-pk-gate="ch01_sandgem_lab"]').click();
  await expect.poll(async () => (await read()).stageId).toBe('ch01_sandgem_lab');
  await expect(page.locator('[data-pk-gate="pg_oak_letter"]')).toBeEnabled();
  await expect(page.locator('[data-pk-modal="arrival"]')).toHaveCount(0);
  await page.locator('[data-pk-gate="ch01_route_202"]').click();
  await expect.poll(async () => (await read()).stageId).toBe('ch01_route_202');
  await page.locator('[data-pk-gate="ch01_sandgem_lab"]').click();
  await page.locator('[data-pk-gate="pg_oak_letter"]').click();
  await expect.poll(async () => (await read()).stageId).toBe('pg_oak_letter');
  // The warm current (Phione) is out at sea on Route 220.
  await set({ stageId: 'rt_route_220', hms: ['fly', 'surf'], completedStages: [...(await read()).completedStages, 'rt_route_220'] }); // its trainers beaten
  await expect(page.locator('[data-pk-gate="pg_phione"]')).toBeEnabled();
  await expect(page.locator('[data-pk-modal="arrival"]')).toHaveCount(0);
  await set({ stageId: 'ch01_route_202', hms: ['fly'], currentFlyId: 'CANALAVE_CITY' });
  await outbound.click();
  await expect.poll(async () => (await read()).stageId).toBe('ch09_iron_island');
});

test('Pokémon gym visits, saved trainer wins, story log and guide settings', async ({ page }) => {
  await page.addInitScript(() => { window.__pkFastAnim = true; });
  await openSite(page);
  await seedCards(page, 12);
  await studyCards(page, 8);
  await enableGameAndOpen(page);
  await page.locator('[data-pk-modal="region-hub"]').getByRole('button', { name: /신오/ }).first().click();
  const setup = async (stageId, done = false) => page.evaluate(async ([stageId, done]) => {
    const debug = window.__pkDebug;
    const db = debug.getDb();
    const save = debug.getState();
    const rs = save.regions.sinnoh;
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const index = db.story.stages.findIndex(s => s.id === stageId);
    Object.assign(rs, { party: [createMon(db, '445', 95)], stageId, activeBattle: null,
      completedStages: db.story.stages.slice(0, index + Number(done)).map(s => s.id),
      stageProgress: done ? { dialogueIdx: 100, trainerIdx: 100, bossDone: true, afterDialogueIdx: 100 } : { dialogueIdx: 0 } });
    await debug.setState(save);
  }, [stageId, done]);
  const gym = page.locator('[data-pk-facility="gym"]');
  const exit = page.locator('[data-pk-action="leave-gym"]');
  const skip = page.getByRole('button', { name: '이 장면 건너뛰기' });
  const guide = page.locator('.pk-journey');
  const first = 'ch02_oreburgh_gym';
  await setup(first);
  await expect(gym).toBeEnabled();
  await expect(guide).toContainText('체육관');
  await page.keyboard.press('ArrowRight');
  await expect(gym).toBeVisible();
  await snap(page, 'gym_city.png');
  await guide.click();
  const log = page.locator('[data-pk-modal="journey"]');
  await expect(log.locator('li')).toHaveCount(11);
  await expect(log.locator('li').first()).toContainText('무쇠탄갱');
  await expect(log).not.toContainText(/\d+장/);
  await snap(page, 'guide_log.png');
  await log.locator('[data-pk-close]').click();
  await page.locator('[data-pk-guide-toggle]').click();
  await expect(guide.locator('.pk-journey-goal')).toBeHidden();
  await page.locator('[data-pk-guide-toggle]').click();
  await expect(guide.locator('.pk-journey-goal')).toBeVisible();
  await gym.click();
  await skip.click();
  const trainer = page.locator('[data-pk-opens="trainer"]');
  await expect(trainer).toContainText('1/2');
  for (let i = 1; i <= 2; i++) {
    await page.evaluate(async () => {
      const S = await import('/v2/games/pokemon/engine/story.mjs');
      const dbg = window.__pkDebug;
      const state = dbg.getState();
      S.advanceStage(dbg.getDb(), state.regions.sinnoh);
      await dbg.setState(state);
    });
    await exit.click();
    await expect(gym).toBeEnabled();
    await gym.click();
    if (i === 1) await expect(trainer).toContainText('2/2');
    else await expect(page.locator('[data-pk-opens="boss"]')).toContainText('관장');
  }
  await setup('ch15_sunyshore_gym');
  await skip.click();
  await page.locator('[data-pk-facility="visit"]').filter({hasText:'해변등대'}).click();
  await skip.click();
  await expect(gym).toBeEnabled();
  await setup(first, true);
  await gym.click();
  await expect(page.locator('[data-pk-destination]')).toHaveCount(3);
  await page.locator('[data-pk-destination="2"]').click();
  const vs = page.locator('.pk-vs-banner');
  if (await vs.isVisible()) await vs.click();
  await expect.poll(() => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh.activeBattle?.rematch)).toBe(true);
});
