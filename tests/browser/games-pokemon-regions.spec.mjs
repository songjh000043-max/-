/** Regions side by side, on a test region of two stages (tests/fixtures/pk-region): its files, its save, its way in, and no region named in shared code. */
import { test, expect } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { loadFacilities } from '../../public/v2/games/pokemon/engine/town_services.mjs';
import { loadSafariAreas } from '../../public/v2/games/pokemon/engine/safari.mjs';
import { loadMapInfo, readJson } from '../../public/v2/games/pokemon/engine/region.mjs';
import { createEmptySave, disableDevMode, enableDevMode, keepDevBackup, normalizeRegionState, normalizeSave, refillDevBag, resetRegionSave } from '../../public/v2/games/pokemon/engine/state.mjs';
import { closedRegions, expectNoOverflow, openFromMenu, openGame, patchState, playUntil, readRegions, readState, routeTestRegion, setPane, TEST_REGION } from './games-kit.mjs';

const GAME = new URL('../../public/v2/games/pokemon/', import.meta.url);
const hubOf = (page) => page.locator('[data-pk-modal="region-hub"]');
const cardOf = (page, name) => hubOf(page).locator('.pk-region-card', { hasText: name });
/** Regions nobody can enter yet; none of them one day. */
const SHUT = closedRegions().map((id) => readRegions().find((r) => r.id === id));
const openHub = (page) => openFromMenu(page, 'regions');
const current = async (page) => (await readState(page)).currentRegion;
const watch = (page) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && /config\.text|pokemon/.test(m.text())) errors.push(m.text()); });
  return errors;
};
/** The regions of a save as they are read back: fields a new Pokémon has not got yet are filled in on every load. */
const asLoaded = (save) => normalizeSave(save).regions;
/** A Sinnoh worth losing: money, bag, badge, box and party of its own. */
const richSinnoh = async (save) => {
  const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
  const db = window.__pkDebug.getDb();
  save.currentRegion = 'sinnoh';
  const rs = save.regions.sinnoh;
  Object.assign(rs, { started: true, playerName: '재효', starterKey: '387', starterSlug: 'turtwig', stageId: 'ch01_sandgem_lab', money: 4321, bag: { potion: 3 }, badges: ['coal'] });
  rs.completedStages = ['ch01_rowan_intro', 'ch01_lake_verity', 'ch01_starter_pick', 'ch01_home_rest'];
  rs.party = [createMon(db, '387', 12)];
  rs.boxes[0][3] = createMon(db, '399', 4);
};

for (const size of [{ width: 1200, height: 900 }, { width: 390, height: 844 }]) {
  test(`시험 지방 왕복(${size.width}): 시작 → 배틀 → 저장 → 신오 → 다시 시험 지방`, async ({ page }) => {
    test.setTimeout(150000);
    await page.setViewportSize(size);
    const errors = watch(page);
    const { asked } = await routeTestRegion(page);
    await openGame(page);
    await patchState(page, richSinnoh);
    const sinnoh = (await readState(page)).regions.sinnoh;

    // Only the region being played is read.
    expect(asked).toContain('sinnoh_story');
    expect(asked.filter((name) => name.startsWith(TEST_REGION))).toEqual([]);

    await openHub(page);
    await expect(cardOf(page, '시험지방')).toContainText('0/1');
    if (SHUT.length) await expect(cardOf(page, SHUT[0].nameKo).getByRole('button')).toBeDisabled();
    await expect(cardOf(page, '호연지방').getByRole('button')).toBeEnabled();
    await expect(cardOf(page, '관동지방').getByRole('button')).toBeEnabled();
    await expect(cardOf(page, '성도지방').getByRole('button')).toBeEnabled();
    await cardOf(page, '시험지방').getByRole('button', { name: '시험 모험 시작' }).click();
    await expect(hubOf(page)).toBeHidden();
    await expect.poll(() => current(page)).toBe(TEST_REGION);
    for (const kind of ['story', 'world', 'rules', 'rematches', 'map_info']) {
      await expect.poll(() => asked.filter((name) => name === `${TEST_REGION}_${kind}`).length, { message: kind }).toBe(1);
    }
    // Neither the files of regions nobody chose, nor the facility this region has not got.
    expect(asked.filter((name) => /^(kanto|johto|hoenn|unova|kalos|alola|galar|paldea)_|^testland_frontier$/.test(name))).toEqual([]);
    expect((await readState(page)).regions[TEST_REGION]).toMatchObject({ stageId: 'tl01_start', rivalName: '가람', party: [], badges: [], money: 3000, storyRev: 1 });

    // The first partner, then the rival who answers it.
    await expect(page.locator('.pk-dialogue')).toContainText('시험지방에 온 것을 환영하네');
    const starter = page.locator('[data-pk-modal="starter-picker"]');
    await expect(async () => {
      if (!await starter.isVisible()) {
        const open = page.locator('.pk-ctrl-starter .pk-btn');
        await (await open.count() ? open.first() : page.locator('.pk-dialogue')).click({ timeout: 1000 });
      }
      await expect(starter).toBeVisible({ timeout: 700 });
    }).toPass({ timeout: 15000 });
    await expect(starter).toContainText('시험박사의 연구소');
    await expect(starter.locator('[data-pk-starter]')).toHaveCount(3);
    await starter.locator('[data-pk-starter="161"]').click();
    await starter.getByRole('button', { name: '이 파트너와 모험 시작' }).click();
    await expect.poll(async () => (await readState(page)).regions[TEST_REGION].party[0]?.key).toBe('161');
    expect((await readState(page)).regions[TEST_REGION].party[0]).toMatchObject({ originRegion: TEST_REGION, metLocation: '시험마을' });
    // Strong enough to win every battle of the test.
    await patchState(page, async (save) => {
      const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
      save.regions.testland.party = [createMon(window.__pkDebug.getDb(), '161', 60, { moves: ['tackle'] })];
    });
    await playUntil(page, (rs) => Boolean(rs.activeBattle) && !rs.activeBattle.outcome);
    expect((await readState(page)).regions[TEST_REGION].activeBattle.enemyTrainer).toMatchObject({ id: 'rival_testland_sentret' });
    await playUntil(page, (rs) => rs.completedStages.includes('tl01_start'));
    await page.locator('[data-pk-gate="tl02_road"]').click();
    await playUntil(page, (rs) => rs.stageId === 'tl02_road' && rs.stageProgress.dialogueIdx >= 1);

    // The badge line shows the picture the region gives its badge (`icon`), not the one of its number.
    await page.evaluate(() => {
      window.__pkSeen = new Set();
      const note = () => document.querySelectorAll('.game-host img').forEach((img) => window.__pkSeen.add(img.src.split('/assets/')[1]));
      new MutationObserver(note).observe(document.querySelector('.game-host'), { subtree: true, childList: true, attributes: true, attributeFilter: ['src'] });
    });
    await playUntil(page, (rs) => rs.completedStages.includes('tl02_road'));
    const seen = await page.evaluate(() => [...window.__pkSeen]);
    expect(seen).toContain('ui/badge_3.png');
    expect(seen).not.toContain('ui/badge_1.png');

    const before = await readState(page);
    const mine = before.regions[TEST_REGION];
    expect(mine).toMatchObject({ badges: ['testland-badge'], completedStages: ['tl01_start', 'tl02_road'], battlesWon: 2 });
    // Byte for byte: nothing done here touched Sinnoh.
    expect(before.regions.sinnoh).toEqual(sinnoh);

    // The shared screens speak of this region.
    await openFromMenu(page, 'cards');
    const card = page.locator('[data-pk-modal="trainer-card"]');
    await expect(card).toContainText('시험지방');
    await expect(card).toContainText('1/1');
    await expect(card.locator('.pk-badge-slot-btn')).toHaveCount(1);
    await expect(card.locator('.pk-tcx-hero')).toHaveAttribute('src', /trainers\/ace_trainer_male\.png$/);
    // The current region's own card says nothing of Sinnoh; the all-regions board lists every playable region.
    expect(await card.evaluate((n) => { const c = n.cloneNode(true); c.querySelector('[data-pk-all-regions]')?.remove(); return c.textContent; })).not.toContain('신오');
    await expectNoOverflow(page);
    if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/region-card-${size.width}.png` });
    await page.keyboard.press('Escape');

    // Closed and opened again: the test region, and only its files.
    // The save is written behind the scene: wait until the disk has all of it.
    await expect.poll(async () => asLoaded(await page.evaluate(async () => {
      const { loadSave } = await import('/v2/games/pokemon/engine/state.mjs');
      return loadSave({ store: { key: 'dc-game:pokemon:kit' } });
    }))).toEqual(asLoaded(before));
    asked.length = 0;
    await openGame(page);
    await expect.poll(() => current(page)).toBe(TEST_REGION);
    expect(asLoaded(await readState(page))).toEqual(asLoaded(before));
    expect(asked).toContain('testland_story');
    expect(asked.filter((name) => name.startsWith('sinnoh_'))).toEqual([]);

    // To Sinnoh and back.
    await openHub(page);
    await cardOf(page, '신오지방').getByRole('button', { name: '모험 계속하기' }).click();
    await expect.poll(() => current(page)).toBe('sinnoh');
    expect(await page.evaluate(() => window.__pkDebug.getDb().region.id)).toBe('sinnoh');
    expect(asLoaded(await readState(page))).toEqual(asLoaded(before));
    await openHub(page);
    await cardOf(page, '시험지방').getByRole('button', { name: '모험 계속하기' }).click();
    await expect.poll(() => current(page)).toBe(TEST_REGION);
    await expect(page.locator('.pk-header')).toContainText('시험도로');
    expect(asLoaded(await readState(page))).toEqual(asLoaded(before));
    // One `db` for each region: coming back reads nothing again.
    expect(asked.filter((name) => name === 'testland_story')).toHaveLength(1);
    expect(asked.filter((name) => name === 'sinnoh_story')).toHaveLength(1);
    expect(errors).toEqual([]);
  });
}

/** Runs `body` with files that come when it says so, and a clock of its own for the looks every five seconds. */
async function withSlowNet(body) {
  const real = { fetch: globalThis.fetch, setInterval: globalThis.setInterval, clearInterval: globalThis.clearInterval };
  const asked = [];
  let look = null;
  globalThis.setInterval = (fn, ms, ...rest) => (ms === 5000 ? ((look = fn), 'look') : real.setInterval(fn, ms, ...rest));
  globalThis.clearInterval = (id) => { if (id === 'look') look = null; else real.clearInterval(id); };
  globalThis.fetch = (url, { signal } = {}) => new Promise((answer, reject) => {
    const file = { url: String(url) };
    signal.addEventListener('abort', () => reject(signal.reason));
    file.open = () => {
      answer(new Response(new ReadableStream({
        start(stream) {
          file.send = (text) => stream.enqueue(new TextEncoder().encode(text));
          file.end = () => stream.close();
          signal.addEventListener('abort', () => stream.error(signal.reason));
        },
      })));
    };
    asked.push(file);
  });
  const settle = () => new Promise((done) => { setTimeout(done, 5); });
  try {
    await body({ asked, settle, looks: async (n) => { for (let i = 0; i < n; i += 1) { look?.(); await settle(); } }, watching: () => Boolean(look) });
  } finally {
    Object.assign(globalThis, real);
  }
}

test('멈춘 요청: 30초 동안 아무것도 오지 않으면 끊기고, 다시 부르면 새로 받는다', async () => {
  await withSlowNet(async ({ asked, settle, looks, watching }) => {
    // No answer at all.
    const first = loadMapInfo('sinnoh').then(() => 'read', () => 'given up');
    await looks(5);
    expect(await Promise.race([first, settle().then(() => 'waiting')])).toBe('waiting');
    await looks(1);
    expect(await first).toBe('given up');
    expect(watching()).toBe(false);
    // The next call asks again, and gets it.
    const second = loadMapInfo('sinnoh');
    expect(asked).toHaveLength(2);
    asked[1].open();
    await settle();
    asked[1].send(JSON.stringify(JSON.parse(readFileSync(new URL('data/sinnoh_map_info.json', GAME)))));
    asked[1].end();
    expect((await second).places.length).toBeGreaterThan(0);
    // Stuck in the middle of the file.
    const half = readJson('half.json').then(() => 'read', () => 'given up');
    asked[2].open();
    await settle();
    asked[2].send('{"a":');
    await settle();
    await looks(6);
    expect(await half).toBe('given up');
    expect(watching()).toBe(false);
  });
});

test('시설 자료도 오다가 멈추면 포기하고, 다시 열면 다시 받는다', async () => {
  await withSlowNet(async ({ asked, settle, looks, watching }) => {
    const db = { region: { id: 'johto' }, world: { config: { safari: { zonesFile: 'johto_safari.json' } } } };
    for (const load of [loadFacilities, loadSafariAreas]) {
      const at = asked.length;
      const first = load(db).then(() => 'read', () => 'given up');
      asked[at].open();
      await settle();
      await looks(6);
      expect(await first).toBe('given up');
      const second = load(db);
      expect(asked).toHaveLength(at + 2);
      asked[at + 1].open();
      await settle();
      asked[at + 1].send('{"areas":[]}');
      asked[at + 1].end();
      expect(await second).toEqual({ areas: [] });
      expect(watching()).toBe(false);
    }
  });
});

test('느린 요청: 조금씩이라도 오면 끊지 않고, 뒤에서 기다리는 파일도 기다려 준다', async () => {
  await withSlowNet(async ({ asked, settle, looks, watching }) => {
    const slow = readJson('slow.json');
    const behind = readJson('behind.json');
    asked[0].open();
    await settle();
    const bytes = '{"name":"신오"}';
    for (const char of bytes) {
      await looks(5);
      asked[0].send(char);
      await settle();
    }
    asked[0].end();
    expect(await slow).toEqual({ name: '신오' });
    asked[1].open();
    await settle();
    asked[1].send('[1]');
    asked[1].end();
    expect(await behind).toEqual([1]);
    expect(watching()).toBe(false);
  });
});

test('지방 자료를 받지 못하면 하던 지방에 그대로 있고, 다시 고르면 들어간다', async ({ page }) => {
  const { asked, block } = await routeTestRegion(page);
  await openGame(page);
  await patchState(page, richSinnoh);
  const before = await readState(page);
  block.add('world');
  await openHub(page);
  const go = cardOf(page, '시험지방').getByRole('button', { name: '시험 모험 시작' });
  await go.click();
  await expect(page.locator('.game-host')).toContainText('지방을 불러오지 못했어요');
  const after = await readState(page);
  expect(after.currentRegion).toBe('sinnoh');
  expect(after.regions).toEqual(before.regions);
  expect(await page.evaluate(() => window.__pkDebug.getDb().region.id)).toBe('sinnoh');
  await expect(hubOf(page)).toBeVisible();
  await expect(go).not.toHaveAttribute('aria-busy');
  block.clear();
  await go.click();
  await expect.poll(() => current(page)).toBe(TEST_REGION);
  expect(asked.filter((name) => name === 'testland_world')).toHaveLength(2);
});

test('좁은 창의 알림은 제목 칸을 통째로 덮고 ×는 비켜 가며, 창이 닫히면 무대의 제자리로 돌아온다', async ({ page }) => {
  const { block } = await routeTestRegion(page);
  await openGame(page);
  await patchState(page, richSinnoh);
  block.add('world');
  const alert = page.locator('.pk-alert');
  for (const [size, pane] of [[{ width: 390, height: 844 }, 0], [{ width: 320, height: 640 }, 0], [{ width: 1440, height: 900 }, 420]]) {
    const at = pane ? `옆 창 ${pane}` : `${size.width}px`;
    await page.setViewportSize(size);
    if (pane) await setPane(page, pane);
    await openHub(page);
    await cardOf(page, '시험지방').getByRole('button', { name: '시험 모험 시작' }).click();
    await expect(alert).toHaveText(/지방을 불러오지 못했어요/);
    await expect(alert).toHaveClass(/is-on-head/);
    await expect.poll(() => alert.evaluate((n) => n.getAnimations().length)).toBe(0);
    if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/regions-alert-${pane || size.width}.png` });
    const covers = () => hubOf(page).evaluate((root) => {
      const of = (s) => root.querySelector(s).getBoundingClientRect();
      const [note, head, title, close, body] = ['.pk-alert', '.pk-modal-head', '.pk-modal-title', '.pk-close-btn', '.pk-modal-body'].map(of);
      return { title: note.left <= title.left && note.right >= title.right && note.top <= title.top && note.bottom >= title.bottom, close: note.right <= close.left, body: note.bottom <= body.top + 0.5, inside: note.left >= head.left && note.top >= head.top };
    });
    const over = { title: true, close: true, body: true, inside: true };
    expect(await covers(), at).toEqual(over);
    // The window stands on the bottom: when it gets lower its title goes down, and the alert with it.
    const top = () => hubOf(page).locator('.pk-modal-head').evaluate((n) => n.getBoundingClientRect().top);
    const was = await top();
    await hubOf(page).locator('.pk-modal-body').evaluate((n) => { n.style.height = '120px'; n.style.flex = 'none'; });
    if (!pane) expect(await top(), at).toBeGreaterThan(was + 40);
    await expect.poll(covers, { message: at }).toEqual(over);
    await hubOf(page).locator('.pk-close-btn').click();
    await expect(hubOf(page)).toHaveCount(0);
    expect(await alert.evaluate((n) => [n.style.cssText, n.classList.contains('is-on-head'), n.classList.contains('is-in-modal')]), at).toEqual(['', false, false]);
  }
});

test('지방 자료를 받는 동안에는 배틀이 시작되지 않고, 다 받으면 그 지방으로 들어간다', async ({ page }) => {
  const errors = watch(page);
  await routeTestRegion(page);
  let release;
  const held = new Promise((done) => { release = done; });
  let waiting = 0;
  await page.route(/\/data\/testland_world\.json$/, async (route) => {
    waiting += 1;
    await held;
    await route.fallback();
  });
  await openGame(page);
  await patchState(page, richSinnoh);
  await patchState(page, (save) => {
    const order = window.__pkDebug.getDb().story.stages.map((s) => s.id);
    const road = 'ch01_route_202';
    Object.assign(save.regions.sinnoh, {
      stageId: road, completedStages: order.slice(0, order.indexOf(road)), metTrainers: { [road]: [] },
      stageProgress: { dialogueIdx: 100, wildWins: 1, wildSteps: 1, trainerIdx: 0 },
    });
  });
  const wild = page.locator('[data-pk-action="wild"]').first();
  await expect(wild).toBeEnabled();
  const before = await readState(page);
  await openHub(page);
  await cardOf(page, '시험지방').getByRole('button', { name: '시험 모험 시작' }).click();
  await expect.poll(() => waiting).toBe(1);
  // The pressed button says so, and so does a second press; there is no battle to wait for.
  const going = cardOf(page, '시험지방').locator('.pk-hubx-go');
  await expect(going).toHaveText('불러오는 중…');
  await expect(going).toHaveAttribute('aria-busy', 'true');
  await going.click();
  await expect(page.locator('.game-host')).toContainText('지방을 불러오고 있어요. 잠시만 기다려 주세요.');
  await expect(going).toHaveText('불러오는 중…');
  await page.keyboard.press('Escape');
  await expect(hubOf(page)).toHaveCount(0);
  await wild.evaluate((b) => b.click()); // (it may be greyed out meanwhile)
  await page.waitForTimeout(300); // long enough for a battle to have begun
  const during = await readState(page);
  expect(during.currentRegion).toBe('sinnoh');
  expect(during.regions.sinnoh.activeBattle ?? null).toBeNull();
  release();
  await expect.poll(() => current(page)).toBe(TEST_REGION);
  expect(asLoaded(await readState(page)).sinnoh).toEqual(asLoaded(before).sinnoh);
  // Nothing stays locked: the first line of the new region moves on.
  await playUntil(page, (rs) => rs.stageProgress.dialogueIdx >= 1);
  expect(errors).toEqual([]);
});

test('준비 중인 지방: 일반 계정은 못 들어가고, 관리자는 개발자 모드에서만 들어간다', async ({ page }) => {
  const errors = watch(page);
  const { asked } = await routeTestRegion(page, { playable: false, status: '준비중' });
  await openGame(page);
  await patchState(page, richSinnoh);
  await openHub(page);
  await expect(cardOf(page, '시험지방').getByRole('button', { name: '준비 중' })).toBeDisabled();

  await openGame(page, { isAdmin: true });
  const before = await readState(page);
  await openHub(page);
  await expect(cardOf(page, '시험지방').getByRole('button', { name: '준비 중' })).toBeDisabled();
  await page.keyboard.press('Escape');
  const dev = page.locator('input[data-pk-switch="dev"]');
  await dev.click();
  await expect(dev).toBeChecked();
  await openHub(page);
  // A region without a beginning stays shut even here. (One that has a `startStageId` and is not open yet lets a developer in.)
  const blank = SHUT.find((r) => !r.startStageId);
  if (blank) await expect(cardOf(page, blank.nameKo).getByRole('button', { name: '준비 중' })).toBeDisabled();
  expect(asked.filter((name) => name.startsWith(TEST_REGION))).toEqual([]);
  await cardOf(page, '시험지방').getByRole('button', { name: '시험 모험 시작' }).click();
  await expect.poll(() => current(page)).toBe(TEST_REGION);
  await expect(page.locator('.pk-dialogue')).toContainText('시험지방에 온 것을 환영하네');

  // Developer mode off: back to Sinnoh as it was, and the region is shut again.
  await dev.click();
  await expect(dev).not.toBeChecked();
  await expect.poll(async () => (await readState(page)).currentRegion ?? 'none').not.toBe(TEST_REGION);
  expect((await readState(page)).regions.sinnoh).toEqual(before.regions.sinnoh);
  await expect(cardOf(page, '시험지방').getByRole('button', { name: '준비 중' })).toBeDisabled();
  expect(errors).toEqual([]);
});

test('개발자 모드로 다녀온 지방도 끄면 켜기 전 그대로다: 도구 999개도, 만든 포켓몬도 남지 않는다', async ({ page }) => {
  const errors = watch(page);
  await openGame(page, { isAdmin: true });
  await patchState(page, richSinnoh);
  // A Johto adventure of its own, and Sinnoh again.
  await patchState(page, async (save) => {
    const { normalizeRegionState } = await import('/v2/games/pokemon/engine/state.mjs');
    save.regions.johto = normalizeRegionState({ started: true, money: 777, bag: { potion: 2 }, badges: ['zephyr'] }, 'johto');
  });
  const before = asLoaded(await readState(page));
  const dev = page.locator('input[data-pk-switch="dev"]');
  await dev.click();
  await expect(dev).toBeChecked();
  await openHub(page);
  await cardOf(page, '성도지방').locator('.pk-hubx-go').click();
  await expect.poll(() => current(page)).toBe('johto');
  await expect.poll(async () => (await readState(page)).regions.johto.bag['master-ball']).toBe(999);
  await dev.click();
  await expect(dev).not.toBeChecked();
  await expect.poll(async () => (await readState(page)).devMode === true).toBe(false);
  const after = asLoaded(await readState(page));
  delete after.johto.bagOrder; // written down when the bag is first shown; it names the real two items, no more
  expect(after.johto).toEqual(before.johto);
  expect(after.sinnoh).toEqual(before.sinnoh);
  expect(errors).toEqual([]);
});

/* ------------------------------------------------------------------ */
/* Shared code                                                         */
/* ------------------------------------------------------------------ */

const files = (dir) => readdirSync(new URL(dir, GAME), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(`${dir}${f.name}/`) : f.name.endsWith('.mjs') ? [`${dir}${f.name}`] : []));

test('개발자 모드 중에 지방을 초기화해도 끄면 새 시작으로 돌아오고, 다른 지방은 켜기 전 그대로다', () => {
  const db = { items: { potion: {}, 'master-ball': {} } };
  const makeMon = (key) => ({ uid: `dev-${key}`, key, level: 100, hp: 1, moves: [] });
  const played = () => normalizeSave({ ...createEmptySave(), currentRegion: 'sinnoh', regions: {
    sinnoh: { started: true, money: 4321, bag: { potion: 3 }, badges: ['coal'] }, johto: { started: true, money: 777, bag: { potion: 2 } } } });
  // What main.mjs does on a region's card: the copy, then the save that fills the bag.
  const enter = (save, id) => {
    save.currentRegion = id;
    keepDevBackup(save, id);
    refillDevBag(db, save.regions[id]);
  };
  const real = played().regions;
  const fresh = normalizeSave(createEmptySave()).regions.sinnoh;

  let save = played();
  expect(keepDevBackup(save, 'johto')).toBe(false); // only while it is on
  expect(save.devBackup).toBeUndefined();
  enableDevMode(db, save, 'sinnoh', makeMon);
  enter(save, 'johto');
  save = normalizeSave(JSON.parse(JSON.stringify(save))); // closed and opened in between
  enter(save, 'sinnoh'); // the copy of the first time stays
  disableDevMode(save);
  expect(save.regions).toEqual(real);

  save = played();
  enableDevMode(db, save, 'sinnoh', makeMon);
  enter(save, 'johto');
  resetRegionSave(save, 'sinnoh');
  expect(save.devMode).toBe(true); // Johto still waits for its own back
  refillDevBag(db, save.regions.sinnoh);
  disableDevMode(save);
  expect(save.devBackup).toBeUndefined();
  expect(save.regions.sinnoh).toEqual(fresh);
  expect(save.regions.johto).toEqual(real.johto);

  // The only region of developer mode: beginning anew ends it, as before.
  save = played();
  enableDevMode(db, save, 'sinnoh', makeMon);
  resetRegionSave(save, 'sinnoh');
  expect([save.devMode, save.devBackup]).toEqual([false, undefined]);
  expect(save.regions).toEqual({ sinnoh: fresh, johto: real.johto });
});

test('새 버전이 저장한 storyRev는 옛 버전이 열어도 내려가지 않는다', () => {
  // Lowered, the newer version would move the save a second time (L-145).
  const rev = (id, storyRev) => normalizeRegionState({ started: true, storyRev }, id).storyRev;
  for (const id of ['johto', 'kanto']) {
    const now = rev(id, undefined);
    expect([rev(id, 1), rev(id, now), rev(id, now + 1)], id).toEqual([now, now, now + 1]);
  }
});

test('공용 코드에 지방 이름이 박혀 있지 않고, 지방별 화면 사본이 없다', () => {
  // Sinnoh's old saves, and the list of such files.
  const own = ['engine/migrate_sinnoh.mjs', 'engine/migrate.mjs'];
  const all = ['main.mjs', ...files('engine/'), ...files('ui/')];
  expect(all.length).toBeGreaterThan(80);
  expect(all.filter((f) => /^ui\/(?:.*\/)?(?:sinnoh|johto|kanto|hoenn|testland|hg|frlg|em)_?\w*\.mjs$/.test(f))).toEqual([]);
  const named = all.filter((f) => !own.includes(f)).flatMap((f) => readFileSync(new URL(f, GAME), 'utf8').split('\n')
    .flatMap((line, i) => (/sinnoh|신오|['"`](?:johto|kanto|hoenn)['"`]/.test(line) ? [`${f}:${i + 1} ${line.trim()}`] : [])));
  expect(named).toEqual([]);
});
