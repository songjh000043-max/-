import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { installServer, openFromMenu, sentSave, SITE_KEY, withServer } from './games-kit.mjs';

// Keyboard, click and scroll behaviour of the Pokémon game screen: the game never scrolls the page,
// lines never get selected or outlined, and nothing stays blocked once the game is left.
const URL = `http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/`;
const SHOT_DIR = process.env.PK_SHOTS_DIR || '';
if (SHOT_DIR) fs.mkdirSync(SHOT_DIR, { recursive: true });
const snap = async (page, name) => {
  if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, name + '.png'), animations: 'disabled' });
};

test.use({ actionTimeout: 8000 });

async function navTo(page, route) {
  if (await page.locator('#menu').isVisible() && !await page.locator('#sidebar').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#menu').click();
  }
  await page.locator(`[data-nav="${route}"]`).click();
  await page.waitForFunction(() => !document.getAnimations().some((a) => a.id === 'menu-enter' && a.playState === 'running'));
}

/** Opens the site with a small deck, earns `points` by studying, turns game mode on and starts Sinnoh. */
async function openGame(page, points = 6) {
  await withServer(page);
  await page.addInitScript(() => {
    window.__pkFastAnim = true;
    // Live document / window listeners by type, to prove the game lets go of its own.
    const live = window.__live = new Map();
    const { addEventListener: add, removeEventListener: remove } = EventTarget.prototype;
    EventTarget.prototype.addEventListener = function (type, fn, ...rest) {
      if ((this === document || this === window) && typeof fn === 'function') {
        if (!live.has(type)) live.set(type, new Set());
        live.get(type).add(fn);
      }
      return add.call(this, type, fn, ...rest);
    };
    EventTarget.prototype.removeEventListener = function (type, fn, ...rest) {
      if (this === document || this === window) live.get(type)?.delete(fn);
      return remove.call(this, type, fn, ...rest);
    };
  });
  await page.goto(URL);
  await expect(page.locator('#main h1')).toHaveText('홈');
  const state = {
    schema: 2, folders: [],
    decks: [{ id: 'pkdeck', name: 'PointSeed', folderId: null, color: 'none', description: '', studySettings: { gradingMode: 'individual', random: false, shuffleChoices: false } }],
    cards: Array.from({ length: points + 4 }, (_, i) => ({ id: `pkc${i}`, deckId: 'pkdeck', type: 'basic', front: `Q${i + 1}`, back: `A${i + 1}` })),
    ratings: {}, events: [], trash: [], media: {}, settings: {},
  };
  await navTo(page, 'settings');
  await page.locator('#backupFile').setInputFiles({ name: 'p.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(state)) });
  await page.locator('#modalOK').click();
  await expect(page.locator('#modal')).not.toBeVisible();
  await startStudy(page);
  for (let i = 0; i < points; i++) {
    await page.locator('[data-action="study-submit"]').click();
    await page.locator('[data-action="study-rate"][data-rating="known"]').click();
  }
  await navTo(page, 'settings');
  await page.locator('#gameModeSwitch').check();
  await navTo(page, 'game');
  await expect(page.locator('.game-host[data-game="pokemon"] .pk-root')).toBeVisible();
  await page.locator('[data-pk-modal="region-hub"]').getByRole('button', { name: /신오/ }).first().click();
  await expect(page.locator('[data-pk-modal="region-hub"]')).toHaveCount(0);
}

async function startStudy(page) {
  await navTo(page, 'home');
  await page.locator('.decktile:not([data-recent])').filter({ hasText: 'PointSeed' }).locator('[data-action="study"][data-mode="continue"]').click();
  await page.locator('.decktile:not([data-recent])').filter({ hasText: 'PointSeed' }).locator('.study-how [data-as=""]').click();
}

/** Puts the save on one of the screens under test. */
async function setScreen(page, kind) {
  await page.evaluate(async (kind) => {
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const debug = window.__pkDebug;
    const db = debug.getDb();
    const save = debug.getState();
    const rs = save.regions.sinnoh;
    const order = db.story.stages.map((s) => s.id);
    const upTo = (id) => order.slice(0, order.indexOf(id));
    const team = () => ['390', '396', '403', '399', '406', '129'].map((key, i) =>
      createMon(db, key, 14 - i, key === '390' ? { moves: ['scratch', 'leer', 'ember', 'taunt'] } : {}));
    Object.assign(rs, { started: true, activeBattle: null, currentFlyId: null, repelRemaining: 0, repelActiveType: null, money: 3000 });
    rs.bag = { 'poke-ball': 5, potion: 3, antidote: 2, 'super-potion': 1, 'great-ball': 2, 'oran-berry': 2 };
    rs.party = team();
    if (kind === 'dialogue' || kind === 'choice') {
      Object.assign(rs, {
        stageId: 'ch01_lake_verity', completedStages: upTo('ch01_lake_verity'),
        stageProgress: { dialogueIdx: kind === 'choice' ? 5 : 0, wildWins: 0, wildSteps: 0, trainerIdx: 0 },
      });
    } else if (kind === 'road') {
      const road = 'ch01_route_202';
      Object.assign(rs, {
        stageId: road, completedStages: upTo(road),
        stageProgress: { dialogueIdx: 100, wildWins: 1, wildSteps: 1, trainerIdx: 0 },
      });
      rs.metTrainers[road] = [];
    } else if (kind === 'town') {
      const id = 'ch06_veilstone_gym';
      Object.assign(rs, {
        stageId: id, completedStages: [...upTo(id), id],
        stageProgress: { dialogueIdx: 100, afterDialogueIdx: 100, trainerIdx: 100, bossDone: true, rivalDone: true },
      });
    } else if (kind === 'postgame') {
      Object.assign(rs, { stageId: null, completedStages: order.slice(), championCleared: true, stageProgress: {} });
    }
    await debug.setState(save);
  }, kind);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

/** Every scroll box around (and inside) the game with its position, plus the page itself. */
const scrollState = (page) => page.evaluate(() => {
  const out = { page: [scrollX, scrollY] };
  const host = document.querySelector('.game-host[data-game="pokemon"]');
  let i = 0;
  for (let p = host; p; p = p.parentElement) out['up' + (i++) + ':' + (p.id || p.className || p.tagName)] = [p.scrollLeft, p.scrollTop];
  return out;
});

/** Layout numbers of the game screen: page / pane overflow, covered parts, small text, small targets. */
const measure = (page, scope = '') => page.evaluate((scope) => {
  const pane = scope ? document.querySelector(scope) : null;
  const root = (pane || document).querySelector('.pk-root');
  const se = document.scrollingElement;
  const vis = (n) => n.getClientRects().length && getComputedStyle(n).visibility !== 'hidden';
  const boxBottom = pane ? pane.getBoundingClientRect().bottom : innerHeight;
  const boxTop = pane ? pane.getBoundingClientRect().top : 0;
  const rr = root.getBoundingClientRect();
  // Site chrome on top of the game: anything fixed/sticky outside the game that overlaps its box.
  const CLIPS = '.pk-bag-list, .pk-controls-slot.is-scroll, .pk-road-strip, .pk-road-trainers-list';
  const covered = [];
  for (const n of root.querySelectorAll('button, .pk-dialogue, .pk-stage')) {
    if (!vis(n)) continue;
    const r = n.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    // Scrolled out of its own area inside the game (the buttons area, the bag, a chip strip): not covered.
    let cut = false;
    for (let c = n.parentElement?.closest(CLIPS); c && !cut; c = c.parentElement?.closest(CLIPS)) {
      const b = c.getBoundingClientRect();
      cut = r.top < b.top - 1 || r.bottom > b.bottom + 1 || r.left < b.left - 1 || r.right > b.right + 1;
    }
    if (cut) continue;
    for (const [x, y] of [[r.left + r.width / 2, r.top + 2], [r.left + r.width / 2, r.bottom - 2]]) {
      if (x < 0 || x > innerWidth) continue;
      const hit = document.elementFromPoint(x, y);
      // Inside a sideways strip a button may be clipped by its own strip: only foreign covers count.
      if (!hit || !(hit.closest('.game-host') || hit.contains(root))) {
        covered.push((n.textContent || n.className).trim().slice(0, 16) + '@' + Math.round(y));
        break;
      }
    }
  }
  const tiny = [...root.querySelectorAll('*')].filter((n) => vis(n) && [...n.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim())
    && parseFloat(getComputedStyle(n).fontSize) < 11).map((n) => n.textContent.trim().slice(0, 14) + ':' + getComputedStyle(n).fontSize);
  // (The quick menu row has its own short-window size, older than the fit rule: not measured here.)
  const small = [...root.querySelectorAll('.pk-controls-slot button')].filter((n) => vis(n) && !n.disabled)
    .filter((n) => { const r = n.getBoundingClientRect(); return r.height < 39.5 || r.width < 39.5; })
    .map((n) => (n.textContent || n.className).trim().slice(0, 14) + ':' + Math.round(n.getBoundingClientRect().height)); // (the width follows the column)
  return {
    pageOver: se.scrollHeight - se.clientHeight,
    paneOver: pane ? pane.scrollHeight - pane.clientHeight : 0,
    below: Math.max(0, Math.round(rr.bottom - boxBottom)),
    above: Math.max(0, Math.round(boxTop - rr.top)),
    xOver: Math.max(0, se.scrollWidth - se.clientWidth),
    covered, tiny, small,
  };
}, scope);

const SIZES = [[1280, 800], [1440, 900], [1024, 700], [1920, 1080], [420, 800], [390, 844], [320, 640]];

const settle = async (page) => {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.waitForTimeout(60);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
};
const hideToast = (page) => page.evaluate(() => { const t = document.getElementById('toast'); if (t && !t.hidden) t.click(); });
const region = (page) => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
const lineIdx = async (page) => (await region(page)).stageProgress.dialogueIdx;
const fast = (page, on) => page.evaluate((on) => { window.__pkFastAnim = on; }, on);

async function startBattle(page, scope = '') {
  await setScreen(page, 'road');
  await page.locator(`${scope} [data-pk-action="wild"][data-pk-opens="trainer"]`).click();
  await expect(page.locator(`${scope} .pk-dialogue`)).toContainText('무엇을 할까?', { timeout: 15000 });
}

/** A lost battle: the "눈앞이 깜깜해졌다" screen with its one button. */
async function whiteOut(page) {
  await page.evaluate(async () => {
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const { createBattle } = await import('/v2/games/pokemon/engine/battle.mjs');
    const debug = window.__pkDebug;
    const db = debug.getDb();
    const save = debug.getState();
    const rs = save.regions.sinnoh;
    const road = 'ch02_route_203';
    const order = db.story.stages.map((s) => s.id);
    const mon = createMon(db, '390', 8, { moves: ['scratch'] });
    mon.hp = 1;
    Object.assign(rs, {
      stageId: road, activeBattle: null, currentFlyId: null, lastCenterStageId: 'ch02_jubilife',
      completedStages: order.slice(0, order.indexOf(road)),
      stageProgress: { dialogueIdx: 100, wildWins: 0, wildSteps: 3, trainerIdx: 2 },
      party: [mon],
    });
    const trainer = db.story.stages.find((s) => s.id === road).trainers[2];
    const battle = createBattle(db, { kind: 'trainer', regionState: rs, enemyTrainer: trainer, stageId: road });
    for (const foe of battle.enemySide.team) foe.stats.spe = 999;
    window.__rnd = Math.random;
    Math.random = () => 0.5;
    await debug.setState(save);
  });
  await page.locator('.pk-stage.is-battle').waitFor();
  await page.locator('.pk-controls-slot .pk-cmd-fight').click();
  await page.locator('.pk-move-btn').first().click();
  await expect(page.locator('.pk-ctrl-whiteout')).toBeVisible({ timeout: 15000 });
  await page.evaluate(() => { Math.random = window.__rnd; });
}

/** One screen at one size: nothing to scroll, nothing covered, and fitting never shrank text or targets. */
async function expectFits(page, label, [w, h], scope = '') {
  await page.setViewportSize({ width: w, height: 2400 });
  await settle(page);
  const roomy = await measure(page, scope);
  await page.setViewportSize({ width: w, height: h });
  await settle(page);
  await hideToast(page);
  await settle(page);
  const m = await measure(page, scope);
  const at = `${label} ${w}x${h}`;
  expect(m.pageOver, `${at}: page scrolls`).toBe(0);
  expect(m.paneOver, `${at}: pane scrolls`).toBe(0);
  expect(m.below, `${at}: game below the fold`).toBe(0);
  expect(m.above, `${at}: game above the top`).toBe(0);
  expect(m.xOver, `${at}: sideways overflow`).toBe(0);
  expect(m.covered, `${at}: covered by the site`).toEqual([]);
  expect(m.tiny.filter((t) => !roomy.tiny.includes(t)), `${at}: text shrunk to fit`).toEqual([]);
  expect(m.small.filter((t) => !roomy.small.includes(t)), `${at}: targets shrunk to fit`).toEqual([]);
  const scroll = await page.evaluate((scope) => [scrollY, scope ? document.querySelector(scope).scrollTop : 0], scope);
  expect(scroll, `${at}: scrolled`).toEqual([0, 0]);
}

test('게임 화면은 어떤 창 크기에서도 세로 스크롤 없이 들어온다', async ({ page }) => {
  test.setTimeout(300000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await openGame(page);
  const all = async (label) => {
    for (const size of SIZES) {
      await expectFits(page, label, size);
      if (SHOT_DIR && [1280, 1024, 420, 390, 320].includes(size[0])) await snap(page, `fit_${label}_${size[0]}`);
    }
  };
  for (const kind of ['dialogue', 'choice', 'road', 'town', 'postgame']) {
    await setScreen(page, kind);
    await all(kind);
  }
  // A town with many places on a very low window: the buttons scroll inside their own area only.
  await setScreen(page, 'town');
  await page.setViewportSize({ width: 320, height: 560 });
  await settle(page);
  const inner = await page.evaluate(async () => {
    const slot = document.querySelector('.pk-controls-slot');
    slot.scrollTop = 9999;
    await new Promise((r) => requestAnimationFrame(r));
    return { scrolls: slot.scrollHeight > slot.clientHeight, moved: slot.scrollTop > 0, page: scrollY, h: slot.clientHeight };
  });
  expect(inner).toMatchObject({ scrolls: true, moved: true, page: 0 });
  expect(inner.h).toBeGreaterThanOrEqual(96);
  await snap(page, 'fit_town_320_scrolled');

  await page.setViewportSize({ width: 1280, height: 800 });
  await startBattle(page);
  await all('battle');
  const back = page.locator('.pk-controls-slot button').filter({ hasText: /^뒤로$|돌아가기/ });
  for (const [i, view] of [[0, 'moves'], [1, 'bag'], [2, 'party']]) {
    await page.setViewportSize({ width: 1280, height: 800 });
    await settle(page);
    await page.locator('.pk-cmd-pad .pk-cmd-btn').nth(i).click();
    await expect(back).toBeVisible();
    await all(`battle-${view}`);
    await back.click();
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await whiteOut(page);
  await all('whiteout');
});

test('학습 화면 옆 게임창(320·420·600px)에서도 게임창 안이 스크롤되지 않는다', async ({ page }) => {
  test.setTimeout(300000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openGame(page);
  const pane = '#studyGameSlot';
  for (const width of [320, 420, 600]) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate((w) => localStorage.setItem('dc2-study-game-width', String(w)), width);
    await navTo(page, 'home'); // a page opened again in the middle of a study goes back to its card
    await expect(page.locator('#main h1')).toHaveText('홈');
    await page.reload();
    await expect(page.locator('#main h1')).toHaveText('홈');
    await startStudy(page);
    await expect(page.locator(`${pane} .pk-root`)).toBeVisible();
    await settle(page);
    expect(Math.abs(await page.locator('.study-game-pane').evaluate((el) => el.getBoundingClientRect().width) - width)).toBeLessThanOrEqual(2);
    for (const kind of ['dialogue', 'choice', 'road', 'town', 'postgame', 'battle']) {
      if (kind === 'battle') await startBattle(page, pane);
      else await setScreen(page, kind);
      for (const size of [[1440, 900], [1280, 800], [1920, 1080]]) await expectFits(page, `pane${width} ${kind}`, size, pane);
      await page.setViewportSize({ width: 1440, height: 900 });
      await settle(page);
      await snap(page, `pane${width}_${kind}`);
    }
  }
});

test('작은 화면에서 가이드를 켜도 꺼도 메뉴 단추의 가운데는 그 단추다', async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 402, height: 706 });
  await openGame(page);
  await setScreen(page, 'town');
  await hideToast(page);
  const toggle = page.locator('[data-pk-switch="guide"]');
  const guide = page.locator('.pk-journey');
  for (const [width, height] of [[320, 640], [402, 706]]) {
    await page.setViewportSize({ width, height });
    for (const on of [false, true]) {
      if (await toggle.isChecked() !== on) await toggle.click();
      await expect(toggle).toBeChecked({ checked: on });
      await expect(guide).not.toHaveClass(/is-folding/);
      await settle(page);
      const hits = await page.locator('.pk-menu-btn').evaluateAll((buttons) => buttons.map((b) => {
        const r = b.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return [b.textContent, b.contains(hit) ? 'ok' : String(hit?.className || hit?.tagName)];
      }));
      const at = `${width}x${height} guide ${on ? 'on' : 'off'}`;
      expect(hits, at).toHaveLength(1);
      expect(hits.filter(([, hit]) => hit !== 'ok'), at).toEqual([]);
      await snap(page, `quick_guide_${on ? 'on' : 'off'}_${width}`);
    }
  }
});

test('키·휠로 페이지가 밀리지 않고, 메뉴 목록과 입력칸은 제 할 일을 한다', async ({ page }) => {
  test.setTimeout(180000);
  await page.setViewportSize({ width: 1024, height: 700 });
  await openGame(page);
  await hideToast(page);
  // Make the page scrollable on purpose: a key that slips through would move it.
  await page.evaluate(() => {
    const spacer = document.createElement('div');
    spacer.id = 'pkSpacer';
    spacer.style.height = '1600px';
    document.body.append(spacer);
    scrollTo(0, 60);
  });
  const KEYS = [' ', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'PageDown', 'PageUp', 'End', 'Home', 'Shift+ '];
  const still = async (label, act) => {
    const before = await scrollState(page);
    await act();
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    expect(await scrollState(page), `${label}: something scrolled`).toEqual(before);
  };
  const allKeys = async (label) => {
    for (const key of KEYS) await still(`${label} [${key}]`, () => page.keyboard.press(key));
  };
  // The spacer really scrolls when the game is not involved (sanity for everything below).
  expect(await page.evaluate(() => document.scrollingElement.scrollHeight - innerHeight)).toBeGreaterThan(1000);

  // A line being typed, then held keys.
  await fast(page, false);
  await setScreen(page, 'dialogue');
  await page.locator('body').click({ position: { x: 4, y: 400 } });
  await allKeys('typing');
  await setScreen(page, 'dialogue');
  // A held key is one press: it finished the typing or went on by one line, it never ran through the lines.
  for (const [label, key] of [['held Space', ' '], ['held ArrowDown', 'ArrowDown']]) {
    const before = await lineIdx(page);
    await still(label, async () => {
      await page.keyboard.down(key);
      for (let i = 0; i < 8; i++) await page.keyboard.down(key);
      await page.keyboard.up(key);
    });
    expect(await lineIdx(page) - before, label).toBeLessThanOrEqual(1);
  }

  // Battle being set up (busy, VS cut), then the battle itself.
  await setScreen(page, 'road');
  await page.locator('[data-pk-action="wild"][data-pk-opens="trainer"]').click();
  await allKeys('battle intro');
  await fast(page, true);
  // (The VS cut waits for a tap or a key.)
  await expect.poll(async () => {
    await page.keyboard.press('a');
    return page.locator('.pk-dialogue').textContent();
  }, { timeout: 20000 }).toContain('무엇을 할까?');
  await allKeys('battle');
  expect((await region(page)).activeBattle.turn || 0, 'keys never chose a move').toBeLessThanOrEqual(1);

  // A button holding the keyboard focus.
  await setScreen(page, 'road');
  await page.keyboard.press('Tab');
  await page.locator('.pk-menu-btn').evaluate((b) => b.focus({ preventScroll: true }));
  for (const key of ['ArrowDown', 'ArrowUp', 'PageDown', 'End', 'Home']) await still(`focused button [${key}]`, () => page.keyboard.press(key));

  // An open menu: keys and the wheel move its list, never the page behind it.
  await openFromMenu(page, 'pokedex');
  const dex = page.locator('[data-pk-modal="pokedex"]');
  await expect(dex).toBeVisible();
  const list = dex.locator('.pk-dexx-list');
  expect(await list.evaluate((el) => el.scrollHeight > el.clientHeight + 40)).toBe(true);
  await page.evaluate(() => document.activeElement?.blur?.());
  await allKeys('menu, focus on the page');
  await list.hover();
  const top0 = await list.evaluate((el) => el.scrollTop);
  await still('wheel on the list', () => page.mouse.wheel(0, 240));
  await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBeGreaterThan(top0);
  // At the end of the list the wheel stops there.
  await list.evaluate((el) => { el.scrollTop = el.scrollHeight; });
  await still('wheel past the end of the list', () => page.mouse.wheel(0, 600));
  await dex.locator('.pk-modal-head').hover();
  await still('wheel on the menu bar', () => page.mouse.wheel(0, 400));
  await page.mouse.move(6, 6);
  await still('wheel on the backdrop', () => page.mouse.wheel(0, 400));
  expect(await page.evaluate(() => [...document.querySelectorAll('.pk-modal-backdrop, .pk-dexx-list')]
    .map((n) => getComputedStyle(n).overscrollBehaviorY))).toEqual(['contain', 'contain']);

  // A text field keeps Space and the arrows for itself.
  const search = dex.getByLabel('도감 검색');
  await search.click();
  await page.keyboard.type('a b');
  await expect(search).toHaveValue('a b');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  expect(await search.evaluate((el) => el.selectionStart)).toBe(1);
  await page.keyboard.press('ArrowRight');
  expect(await search.evaluate((el) => el.selectionStart)).toBe(2);
  await page.keyboard.press(' ');
  await expect(search).toHaveValue('a  b');
  await search.fill('');
  await search.evaluate((el) => el.blur());
  await page.keyboard.press('Escape');
  await expect(dex).toHaveCount(0);

  // Without the game on screen the same keys scroll the page again.
  await navTo(page, 'home');
  await page.evaluate(() => { document.activeElement?.blur?.(); scrollTo(0, 0); });
  await page.keyboard.press('End');
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(200);
});

test('대사창은 테두리도 글자 선택도 생기지 않고, 클릭한 버튼에 포커스 표시가 남지 않는다', async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await openGame(page);
  const dialogue = page.locator('.pk-dialogue');
  const selected = () => page.evaluate(() => String(getSelection()));
  const ring = () => dialogue.evaluate((el) => {
    const cs = getComputedStyle(el);
    return { shadow: cs.boxShadow, outline: cs.outlineStyle === 'none' || parseFloat(cs.outlineWidth) === 0, focused: document.activeElement === el };
  });

  // Nothing in the game can be text-selected; a text field still can.
  await setScreen(page, 'road');
  await openFromMenu(page, 'pokedex');
  await expect(page.locator('[data-pk-modal="pokedex"]')).toBeVisible();
  const select = await page.evaluate(() => Object.fromEntries(['.pk-dialogue', '.pk-dialogue-text', '.pk-evt-line', '.pk-stage',
    '.pk-header', '.pk-menu-btn', '.pk-controls-slot button', '.pk-modal', '.pk-modal button', '.pk-modal input[type="search"]']
    .map((sel) => { const cs = getComputedStyle(document.querySelector(sel)); return [sel, cs.userSelect || cs.webkitUserSelect]; })));
  for (const [sel, value] of Object.entries(select)) expect(value, sel).toBe(sel.includes('input') ? 'text' : 'none');
  expect(await dialogue.evaluate((el) => getComputedStyle(el).webkitTouchCallout ?? 'none')).toBe('none');
  await page.keyboard.press('Escape');
  await expect(page.locator('.pk-modal-backdrop')).toHaveCount(0);
  await page.keyboard.press('Escape'); // the menu it was opened from
  await expect(page.locator('.pk-start-menu')).toHaveCount(0);

  // Double click, triple click, a drag across the line, a double click on the stage.
  for (const [label, act] of [
    ['double click', () => dialogue.dblclick()],
    ['triple click', () => dialogue.click({ clickCount: 3 })],
    ['four fast clicks', async () => { for (let i = 0; i < 4; i++) await dialogue.click({ delay: 0 }); }],
    ['drag', async () => {
      const b = await dialogue.boundingBox();
      await page.mouse.move(b.x + 12, b.y + b.height / 2);
      await page.mouse.down();
      await page.mouse.move(b.x + b.width - 12, b.y + b.height / 2 + 6, { steps: 6 });
      await page.mouse.up();
    }],
    ['double click on the stage', () => page.locator('.pk-stage').dblclick({ position: { x: 30, y: 30 } })],
  ]) {
    await setScreen(page, 'dialogue');
    await act();
    expect(await selected(), `${label}: text selected`).toBe('');
    expect((await ring()).shadow, `${label}: ring`).toBe('none');
  }
  await snap(page, 'input_after_clicks');

  // A selection that is already there goes away with the next line.
  await setScreen(page, 'dialogue');
  await page.evaluate(() => {
    const range = document.createRange();
    range.selectNodeContents(document.querySelector('.pk-dialogue-text'));
    getSelection().removeAllRanges();
    getSelection().addRange(range);
  });
  const ranged = () => page.evaluate(() => !getSelection().isCollapsed);
  expect(await ranged()).toBe(true);
  await page.keyboard.press('ArrowRight');
  expect(await ranged()).toBe(false);
  expect(await selected()).toBe('');

  // Keys on the focused dialogue box: lines move on, no ring of any kind.
  await setScreen(page, 'dialogue');
  await dialogue.click();
  const from = await lineIdx(page);
  for (const [i, key] of ['Enter', ' ', 'ArrowRight', 'a'].entries()) {
    // The first press may only finish the line that is still appearing: one line per key either way.
    await expect.poll(async () => {
      if (await lineIdx(page) === from + i) await page.keyboard.press(key);
      return lineIdx(page);
    }, key).toBe(from + i + 1);
  }
  expect(await ring()).toEqual({ shadow: 'none', outline: true, focused: true });
  await snap(page, 'input_keys_no_ring');

  // A button pressed with the mouse: the next key is the dialogue's, not a second press of that button.
  await setScreen(page, 'dialogue');
  const menuBtn = page.locator('.pk-menu-btn');
  await openFromMenu(page, 'bag');
  await expect(page.locator('[data-pk-modal="bag"]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.pk-modal-backdrop')).toHaveCount(0);
  const at = await lineIdx(page);
  await page.keyboard.press(' ');
  await expect.poll(() => lineIdx(page)).toBe(at + 1);
  await expect(page.locator('.pk-modal-backdrop')).toHaveCount(0);
  expect(await menuBtn.evaluate((b) => b.matches(':focus-visible') || b.matches(':focus'))).toBe(false);
  expect(await page.evaluate(() => [...document.querySelectorAll('.game-host button')].filter((b) => b.matches(':focus-visible')).length)).toBe(0);
  await snap(page, 'input_mouse_then_key');

  // A button reached with the keyboard keeps its focus mark and its own Enter.
  await page.keyboard.press('Tab');
  await menuBtn.evaluate((b) => b.focus({ preventScroll: true }));
  expect(await menuBtn.evaluate((b) => b.matches(':focus-visible'))).toBe(true);
  await page.keyboard.press('Enter');
  await expect(page.locator('.pk-start-row.is-at')).toHaveText('가방'); // the command used last
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-pk-modal="bag"]')).toBeVisible();
  expect(await lineIdx(page)).toBe(at + 1);
});

test('연타해도 대사는 한 줄씩 넘어가고, 뒤따라 나온 선택지·배틀 버튼을 눌러 버리지 않는다', async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await openGame(page);
  const dialogue = page.locator('.pk-dialogue');

  // Six taps in the same instant: one line, not six (a tap during the save used to move on again).
  await setScreen(page, 'dialogue');
  const a = await lineIdx(page);
  await page.evaluate(() => { const box = document.querySelector('.pk-dialogue'); for (let i = 0; i < 6; i++) box.click(); });
  await expect.poll(() => lineIdx(page)).toBe(a + 1);
  await page.waitForTimeout(200);
  expect(await lineIdx(page)).toBe(a + 1);
  // The same with keys, and with the "next" button.
  await page.evaluate(() => { for (let i = 0; i < 6; i++) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
  await expect.poll(() => lineIdx(page)).toBe(a + 2);
  await page.waitForTimeout(200);
  expect(await lineIdx(page)).toBe(a + 2);

  // Typed lines: every line is seen whole before the next one (two taps a line at the fastest).
  await fast(page, false);
  await setScreen(page, 'dialogue');
  const b = await lineIdx(page);
  const seen = await page.evaluate(async () => {
    const box = document.querySelector('.pk-dialogue');
    const text = () => box.querySelector('.pk-dialogue-text').textContent;
    const lines = [];
    for (let i = 0; i < 8; i++) {
      box.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 45));
      lines.push(text());
    }
    return lines;
  });
  const moved = await lineIdx(page) - b;
  expect(moved).toBeGreaterThanOrEqual(1);
  expect(moved, 'never more than one line per two taps').toBeLessThanOrEqual(4);
  expect(new Set(seen).size, 'each line shown before the next').toBeGreaterThanOrEqual(moved);

  // Mashing the line right before a question: the choices appear, none of them gets pressed.
  await page.evaluate(async () => {
    const debug = window.__pkDebug;
    const save = debug.getState();
    save.regions.sinnoh.stageProgress.dialogueIdx = 4;
    await debug.setState(save);
  });
  const question = '호수의 전설 따위에 이끌려 온 건가';
  const slotBox = await page.locator('.pk-controls-slot').boundingBox();
  for (let i = 0; i < 12; i++) {
    await dialogue.click({ delay: 0 });
    await page.waitForTimeout(70);
  }
  await expect(page.locator('.pk-ctrl-choices')).toBeVisible();
  await expect(dialogue).toContainText(question);
  expect(await lineIdx(page), 'still on the question').toBe(5);
  // Taps that land where the choices have just appeared are not answers.
  await page.evaluate(async () => {
    const debug = window.__pkDebug;
    const save = debug.getState();
    save.regions.sinnoh.stageProgress.dialogueIdx = 3;
    await debug.setState(save);
  });
  await page.evaluate(() => new Promise((r) => setTimeout(r, 500)));
  await watchBoard(page, 'choice');
  for (let i = 0; i < 60 && !(await board(page)).late; i++) {
    await page.mouse.click(slotBox.x + slotBox.width / 2, slotBox.y + 30);
    await page.waitForTimeout(40);
  }
  // (A slow machine taps too late to tell: only a tap within the first quarter of a second counts here.)
  if ((await board(page)).late < 250) {
    await expect(page.locator('.pk-ctrl-choices')).toBeVisible();
    await expect(dialogue).toContainText(question);
    expect(await lineIdx(page), 'still on the question').toBe(5);
  }
  await page.evaluate(async () => {
    const debug = window.__pkDebug;
    const save = debug.getState();
    save.regions.sinnoh.stageProgress.dialogueIdx = 5;
    await debug.setState(save);
  });
  await expect(page.locator('.pk-ctrl-choices')).toBeVisible();
  await snap(page, 'input_mash_choice');
  // A deliberate press a moment later works as always.
  await page.waitForTimeout(450);
  await page.locator('.pk-ctrl-choices .pk-btn-choice').first().click();
  await expect(dialogue).not.toContainText(question);

  // Mashing Space while a battle starts: the battle waits at its first prompt, no command chosen.
  await setScreen(page, 'road');
  await page.waitForTimeout(500);
  await page.locator('[data-pk-action="wild"][data-pk-opens="trainer"]').click();
  const until = Date.now() + 20000;
  while (Date.now() < until && !(await dialogue.textContent()).includes('무엇을 할까?')) {
    await page.keyboard.press(' ');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(50);
  }
  for (let i = 0; i < 6; i++) { await page.keyboard.press(' '); await page.keyboard.press('Enter'); }
  await expect(dialogue).toContainText('무엇을 할까?');
  await expect(page.locator('.pk-cmd-pad')).toBeVisible();
  const battle = (await region(page)).activeBattle;
  expect(battle.outcome || null).toBe(null);
  expect(battle.turn || 0).toBeLessThanOrEqual(1);
  await snap(page, 'input_mash_battle');
});

/** From now on: when the board `key` opens (`at`), and how long after that the first press on the page came (`late`, ms). */
const watchBoard = (page, key) => page.evaluate((key) => {
  const seen = window.__board = { at: 0, late: 0 };
  const slot = document.querySelector('.pk-controls-slot');
  const look = () => {
    if (slot.dataset.pkCtl === key && !slot.inert) seen.at = performance.now();
    else requestAnimationFrame(look);
  };
  look();
  document.addEventListener('click', () => { if (seen.at && !seen.late) seen.late = performance.now() - seen.at; }, true);
}, key);
const board = (page) => page.evaluate(() => window.__board);

test('대사를 연타하다 배틀 단추가 뜨면 바로 눌린다: 계속 눌러도, 다른 곳을 누르다 와도', async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await openGame(page);
  const slot = page.locator('.pk-controls-slot');
  const fight = page.locator('.pk-cmd-fight');
  const center = async (locator) => {
    const box = await locator.boundingBox();
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  let at = null; // where 싸우기 stands
  for (const from of ['fight', 'dialogue']) {
    await fast(page, true);
    await setScreen(page, 'road');
    if (!at) {
      await page.locator('[data-pk-action="wild"][data-pk-opens="trainer"]').click();
      await expect(slot).toHaveAttribute('data-pk-ctl', 'battle:root');
      await expect(fight).toBeVisible();
      at = await center(fight);
      await setScreen(page, 'road');
    }
    await fast(page, false);
    const mash = from === 'fight' ? at : await center(page.locator('.pk-dialogue'));
    await page.waitForTimeout(500);
    await page.locator('[data-pk-action="wild"][data-pk-opens="trainer"]').click();
    await watchBoard(page, 'battle:root');
    const until = Date.now() + 25000;
    while (Date.now() < until && !(await board(page)).at) {
      await page.mouse.click(...mash);
      await page.waitForTimeout(90);
    }
    // Before, every tap that was swallowed made the wait longer: 싸우기 never opened while the presses went on.
    let presses = 0;
    while (presses < 12 && await slot.getAttribute('data-pk-ctl') !== 'battle:moves') {
      await page.mouse.click(...at);
      presses += 1;
      await page.waitForTimeout(90);
    }
    expect(presses, from).toBeLessThanOrEqual(from === 'fight' ? 6 : 1);
    expect((await region(page)).activeBattle.turn || 0, 'no move was chosen by the way').toBeLessThanOrEqual(1);
  }
});

test('학습 화면 옆에서는 카드 쪽 키와 스크롤을 뺏지 않고, 게임을 벗어나면 막아 둔 것이 풀린다', async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openGame(page);
  const own = () => page.evaluate(() => {
    const has = (type, mark) => [...(window.__live.get(type) || [])].filter((fn) => String(fn).includes(mark)).length;
    return { keydown: has('keydown', 'handleDialogueAdvance'), resize: has('resize', 'syncFit') };
  });
  expect(await own()).toEqual({ keydown: 1, resize: 1 });

  await startStudy(page);
  const pane = page.locator('#studyGameSlot');
  await expect(pane.locator('.pk-root')).toBeVisible();
  await setScreen(page, 'dialogue');
  const idx = await lineIdx(page);
  const paneTop = () => pane.evaluate((el) => el.scrollTop);

  // Focus on the card side: the card shortcut works, the game does not move.
  const prompt = page.locator('.active-study .prompt').first();
  const card1 = await prompt.textContent();
  await page.evaluate(() => document.activeElement?.blur?.());
  await page.keyboard.press('t');
  await expect(prompt).not.toHaveText(card1);
  const card2 = await prompt.textContent();
  await page.keyboard.press(' ');
  expect(await lineIdx(page)).toBe(idx);
  // The game leaves the card side's scroll keys and wheel alone.
  const untouched = await page.evaluate(() => {
    const out = {};
    for (const key of ['PageDown', 'End', 'ArrowDown']) {
      const ev = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      // Only the game's own listener is asked: the card screen may use the key itself.
      for (const fn of window.__live.get('keydown')) if (String(fn).includes('handleDialogueAdvance')) fn.call(document, ev);
      out[key] = ev.defaultPrevented;
    }
    const wheel = new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true });
    document.querySelector('.active-study').dispatchEvent(wheel);
    out.wheel = wheel.defaultPrevented;
    return out;
  });
  expect(untouched).toEqual({ PageDown: false, End: false, ArrowDown: false, wheel: false });

  // Focus inside the game: keys move the game's line, the card stays as it is, the pane does not scroll.
  await pane.locator('.pk-dialogue').click();
  const mid = await lineIdx(page);
  // (The first press may only finish the line that is still appearing: one line per key either way.)
  for (const [i, key] of ['ArrowDown', ' ', 't'].entries()) {
    await expect.poll(async () => {
      if (await lineIdx(page) === mid + i) await page.keyboard.press(key);
      return lineIdx(page);
    }, key).toBe(mid + i + 1);
  }
  for (const key of ['PageDown', 'End', 'Home']) await page.keyboard.press(key);
  expect(await lineIdx(page)).toBe(mid + 3);
  await expect(prompt).toHaveText(card2);
  expect(await paneTop()).toBe(0);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await snap(page, 'input_embedded');

  // Leaving the study screen pauses the game: its key listener is gone.
  await navTo(page, 'settings');
  await expect(page.locator('#gameModeSwitch')).toBeVisible();
  expect((await own()).keydown).toBe(0);
  // Game mode off unmounts it: nothing of the game is left listening.
  await page.locator('#gameModeSwitch').uncheck();
  await expect.poll(() => page.evaluate(() => typeof window.__pkDebug)).toBe('undefined');
  expect(await own()).toEqual({ keydown: 0, resize: 0 });
  expect(await page.locator('.game-host').count()).toBe(0);
  // The page scrolls with the keys again.
  await page.evaluate(() => {
    const spacer = document.createElement('div');
    spacer.style.height = '1600px';
    document.body.append(spacer);
    document.activeElement?.blur?.();
  });
  await page.keyboard.press('End');
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(200);
});

test('Escape: 수량 칸에서는 창이 닫히고, 조합 중이거나 글자가 든 검색칸·사이트 대화상자·옆 학습 화면의 것은 그대로 둔다', async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openGame(page);
  await setScreen(page, 'town');
  const open = async (id) => {
    await page.evaluate((menu) => window.__pkDebug.openMenu(menu), id);
    await expect(page.locator(`[data-pk-modal="${id}"]`)).toBeVisible();
    return page.locator(`[data-pk-modal="${id}"]`);
  };

  // The amount of the shop: a letter being composed keeps its Escape, the next one closes the window.
  const shop = await open('shop');
  await shop.locator('[data-pk-shop-item]').first().click();
  const amount = shop.locator('[data-pk-qty="input"]:visible');
  await amount.click();
  await amount.evaluate((el) => el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true, isComposing: true })));
  await expect(amount).toBeFocused();
  await expect(shop).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(shop).toHaveCount(0);

  // A search with text in it is emptied first; the window closes on the next press.
  let dex = await open('pokedex');
  const search = dex.getByLabel('도감 검색');
  await search.fill('모');
  await search.press('Escape');
  await expect(dex).toBeVisible();
  await search.fill('');
  await search.press('Escape');
  await expect(dex).toHaveCount(0);

  // A dialog of the site over the game: only the dialog closes.
  dex = await open('pokedex');
  await page.evaluate(() => {
    const dialog = document.createElement('dialog');
    dialog.id = 'pkSiteDialog';
    dialog.innerHTML = '<button type="button">확인</button>';
    document.body.append(dialog);
    dialog.showModal();
    dialog.querySelector('button').focus();
  });
  await page.keyboard.press('Escape');
  await expect(page.locator('#pkSiteDialog')).not.toBeVisible();
  await expect(dex).toBeVisible();
  await page.evaluate(() => { document.querySelector('#pkSiteDialog').remove(); document.activeElement?.blur?.(); });
  await page.keyboard.press('Escape');
  await expect(dex).toHaveCount(0);

  // Beside the study screen: Escape on the card side is not the game's; on the page itself or in the game it is.
  await startStudy(page);
  await expect(page.locator('#studyGameSlot .pk-root')).toBeVisible();
  dex = await open('pokedex');
  const taken = () => page.evaluate(() => {
    let prevented = false;
    const target = document.querySelector('.active-study button');
    for (const fn of window.__live.get('keydown')) {
      if (String(fn).includes('handleDialogueAdvance')) fn.call(document, { key: 'Escape', target, preventDefault() { prevented = true; } });
    }
    return prevented;
  });
  expect(await taken()).toBe(false);
  await expect(dex).toBeVisible();
  await page.evaluate(() => document.activeElement?.blur?.());
  await page.keyboard.press('Escape');
  await expect(dex).toHaveCount(0);

  // A click on an empty part of a window puts the focus on `#main`, which holds the game: still the game's Escape.
  for (const id of ['pokedex', 'bag']) {
    const win = await open(id);
    await win.locator('.pk-modal-title').first().click();
    expect(await page.evaluate(() => document.activeElement.id), id).toBe('main');
    await snap(page, `pane_escape_${id}`);
    await page.keyboard.press('Escape');
    await expect(win, id).toHaveCount(0);
  }
});

/** What the server has of Sinnoh once everything is sent that the game kept by itself. */
const onDisk = async (page, key = SITE_KEY) => (await sentSave(page, key))?.regions.sinnoh;

test('턴 연출 중에 새로고침해도 낸 1P와 그 턴이 함께 남는다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openGame(page);
  await startBattle(page);
  const chip = page.locator('#pointsChip b');
  const pointsNow = async () => Number((await chip.textContent()).replace(/\D/g, ''));
  const [before, points] = [await region(page), await pointsNow()];
  await expect.poll(async () => (await onDisk(page))?.activeBattle?.turn).toBe(before.activeBattle.turn);
  // A move that ends nothing, at the pace a player sees it.
  await fast(page, false);
  await page.locator('.pk-cmd-fight').click();
  await page.locator('.pk-move-btn', { hasText: '째려보기' }).click();
  await expect.poll(async () => (await onDisk(page)).activeBattle?.turn, { intervals: [30] }).toBe(before.activeBattle.turn + 1);
  // The scene is still playing: nothing can be chosen yet.
  expect(await page.evaluate(() => [...document.querySelectorAll('.pk-cmd-fight, .pk-move-btn')].some((b) => !b.disabled && b.getClientRects().length && !b.closest('[inert]') && document.querySelector('.pk-next-cover').hidden))).toBe(false);
  const kept = await onDisk(page);
  expect(kept.activeBattle.outcome).toBeFalsy();
  expect(kept.pointsSpent).toBe((before.pointsSpent || 0) + 1);

  await page.reload();
  await navTo(page, 'game');
  await expect(page.locator('.pk-stage.is-battle')).toBeVisible();
  await expect(page.locator('.pk-cmd-fight')).toBeVisible({ timeout: 15000 });
  const after = await region(page);
  expect(after.activeBattle.turn).toBe(before.activeBattle.turn + 1);
  const hpOf = (rs) => [rs.activeBattle.playerSide, rs.activeBattle.enemySide].map((side) => side.team.map((m) => m.hp));
  expect(hpOf(after)).toEqual(hpOf(kept));
  expect(after.pointsSpent).toBe((before.pointsSpent || 0) + 1);
  expect(await pointsNow()).toBe(points - 1);
});

/** The game alone on a page, one hit away from beating the first trainer of Route 202. `__earn(n)` = points from cards. */
async function lastHit(page, key, { speed = false } = {}) {
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(installServer);
  await page.evaluate(async ([key, speed]) => {
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    let left = 50;
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    window.__game = await mount(document.querySelector('.game-host'), { store: { key: `dc-game:pokemon:${key}`, set() {} }, cloud: window.__pkServer(key), points: {
      balance: () => left, spend: (n) => (left >= n ? ((left -= n), true) : false), onChange: (f) => { window.__earn = (n) => { left += n; f(left); }; return () => {}; },
    } });
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const { createBattle } = await import('/v2/games/pokemon/engine/battle.mjs');
    const debug = window.__pkDebug, save = debug.getState(), db = debug.getDb();
    save.currentRegion = 'sinnoh';
    save.speedMode = speed;
    const rs = save.regions.sinnoh, road = 'ch01_route_202';
    const order = db.story.stages.map((s) => s.id);
    Object.assign(rs, { started: true, stageId: road, completedStages: order.slice(0, order.indexOf(road)), money: 3000,
      stageProgress: { dialogueIdx: 100, wildWins: 1, wildSteps: 1, trainerIdx: 0 }, party: [createMon(db, '390', 40, { moves: ['ember'] })] });
    createBattle(db, { kind: 'trainer', regionState: rs, enemyTrainer: db.story.stages.find((s) => s.id === road).trainers[0], stageId: road });
    rs.activeBattle.enemySide.team.length = 1;
    rs.activeBattle.enemySide.team[0].hp = 1;
    rs.activeBattle.playerSide.team[0].stats.spe = 999;
    Math.random = () => 0.5;
    await debug.setState(save);
  }, [key, speed]);
}

for (const speed of [false, true]) {
  test(`이긴 연출 중에는 상금만 먼저 저장되지 않는다: 끝난 뒤 상금과 진행이 함께 남는다 (${speed ? '스피드 모드' : '직접 배틀'})`, async ({ page }) => {
    await lastHit(page, `settle-${speed}`, { speed });
    const kept = async () => { const rs = await onDisk(page, `settle-${speed}`); return { money: rs.money, trainerIdx: rs.stageProgress.trainerIdx, battle: Boolean(rs.activeBattle) }; };
    const before = { money: 3000, trainerIdx: 0, battle: true };
    await expect.poll(kept).toEqual(before);
    await fast(page, false);
    if (speed) await page.evaluate(() => window.__earn(1));
    else {
      await page.locator('.pk-cmd-fight').click();
      await page.locator('.pk-move-btn').first().click();
    }
    await expect.poll(async () => (await region(page)).money, { intervals: [30] }).toBeGreaterThan(3000);
    // The scene still plays. The switch of the header saves, and so does anything else pressed now.
    expect((await region(page)).stageProgress.trainerIdx).toBe(0);
    await page.locator('input[data-pk-switch="speed"]').evaluate((n) => n.click());
    await page.evaluate(() => window.__pkDebug.saveNow());
    expect(await kept()).toEqual(before);
    await fast(page, true);
    await expect.poll(async () => (await kept()).trainerIdx, { timeout: 20000 }).toBe(1);
    expect((await kept()).money).toBe((await region(page)).money);
    expect((await kept()).money).toBeGreaterThan(3000);
  });
}

test('답을 기다리는 물음은 배틀 옆에서 묻지 않고, 저장해도 남아 있다가 배틀이 끝나면 묻는다', async ({ page }) => {
  await lastHit(page, 'ask-wait');
  // The save of someone who closed the game on a question and is in a battle now.
  await page.evaluate(async () => {
    await window.__pkDebug.sendNow();
    await window.__game.unmount();
    const { heldSave, holdSave } = await import('/v2/games/pokemon/engine/state.mjs');
    const store = { key: 'dc-game:pokemon:ask-wait', set() {} };
    const save = heldSave({ store });
    const [mon] = save.regions.sinnoh.party;
    for (const team of [save.regions.sinnoh.party, save.regions.sinnoh.activeBattle.playerSide.team]) team[0].moves = ['ember', 'leer', 'scratch', 'growl'].map((slug) => ({ slug, pp: 20, maxPp: 20 }));
    save.regions.sinnoh.pendingAsk = [{ kind: 'move', uid: 'gone', moveSlug: 'taunt' }, { kind: 'move', uid: mon.uid, moveSlug: 'taunt' }];
    holdSave({ store }, save);
    const { packSave } = await import('/v2/games/pokemon/engine/cloud.mjs');
    const cloud = window.__pkServer('ask-wait');
    await cloud.save(await packSave(save, { id: 'was', tab: 'was', no: 1, open: false }), (await cloud.load()).rev);
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), { store, cloud, points: { balance: () => 50, spend: () => true } });
  });
  const modal = page.locator('[data-pk-modal]');
  await expect(page.locator('.pk-cmd-fight')).toBeEnabled();
  await page.waitForTimeout(200);
  await expect(modal).toHaveCount(0);
  await page.evaluate(() => window.__pkDebug.saveNow());
  expect((await onDisk(page, 'ask-wait')).pendingAsk).toHaveLength(2);
  await page.locator('.pk-cmd-fight').click();
  await page.locator('.pk-move-btn').first().click();
  await expect(modal).toContainText('도발', { timeout: 15000 });
  await page.locator('[data-pk-modal="move-learn"]').getByRole('button', { name: '배우지 않기' }).click();
  await page.locator('[data-pk-learn-skip="yes"]').click();
  await expect(modal).toHaveCount(0);
  await expect.poll(async () => (await onDisk(page, 'ask-wait')).pendingAsk ?? null).toBe(null);
});

test('폰의 뒤로 가기(가장자리 쓸기·뒤로 단추)는 게임 안에서 한 걸음이고, 나가려면 이어서 한 번 더', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openGame(page);
  const inGame = () => expect(page.locator('#main h1')).toHaveText('게임');
  const back = () => page.evaluate(() => history.back());
  const asked = page.locator('.pk-alert', { hasText: '한 번 더 뒤로 가면 게임에서 나가요' });
  await expect(page.locator('.game-host button[data-action="home"]')).toHaveCount(0); // the game answers by itself (`handle.back()`)
  // A window, then the menu.
  await page.evaluate(() => window.__pkDebug.openMenu('regions'));
  await expect(page.locator('[data-pk-modal="region-hub"]')).toBeVisible();
  await back();
  await expect(page.locator('[data-pk-modal]')).toHaveCount(0);
  await inGame();
  await page.locator('.pk-menu-btn').click();
  await expect(page.locator('.pk-start-menu')).toBeVisible();
  await back();
  await expect(page.locator('.pk-start-menu')).toHaveCount(0);
  await inGame();
  await expect(asked).toBeHidden();
  // A board of the battle, then the battle itself: it asks, and playing on takes the question back.
  await page.evaluate(async () => {
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const { createBattle } = await import('/v2/games/pokemon/engine/battle.mjs');
    const { getState, setState, getDb } = window.__pkDebug;
    const save = getState();
    const rs = save.regions.sinnoh;
    Object.assign(rs, { started: true, playerName: '빛나', starterKey: '390', party: [createMon(getDb(), '392', 40)] });
    rs.activeBattle = createBattle(getDb(), { kind: 'wild', wildMon: createMon(getDb(), '396', 5), catchable: true, stageId: rs.stageId, regionState: rs });
    await setState(save);
  });
  await page.locator('.pk-cmd-fight').click();
  await expect(page.locator('.pk-move-btn').first()).toBeVisible();
  await back();
  await expect(page.locator('.pk-cmd-fight')).toBeVisible();
  await inGame();
  await expect(asked).toBeHidden();
  await back();
  await expect(asked).toBeVisible();
  await inGame();
  await page.locator('.pk-cmd-fight').click();
  await back();
  await expect(page.locator('.pk-cmd-fight')).toBeVisible();
  await inGame();
  // Twice in a row: out to the site, and nothing of the game is left holding the back there.
  await back();
  await expect(asked).toBeVisible();
  await back();
  await expect(page.locator('#main h1')).toHaveText('홈');
  await navTo(page, 'game');
  await expect(page.locator('.pk-cmd-fight')).toBeVisible();
  await back();
  await expect(asked).toBeVisible();
  await inGame();
});

test('폰: 어느 창도 뒤 화면을 다시 계산하는 필터(backdrop-filter)를 쓰지 않는다', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await openGame(page);
  for (const id of ['bag', 'party', 'pc', 'pokedex', 'cards', 'regions', 'points']) {
    await page.evaluate((menu) => window.__pkDebug.openMenu(menu), id);
    await expect(page.locator('[data-pk-modal]')).toHaveCount(1);
    expect(await page.evaluate(() => [...document.querySelectorAll('.game-host *')].filter((n) => (getComputedStyle(n).backdropFilter || 'none') !== 'none').map((n) => n.className)), id).toEqual([]);
  }
  await context.close();
});
