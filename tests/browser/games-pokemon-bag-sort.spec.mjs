/** The order of the bag: the newest first or by name, in every pocket and in what the search finds, kept in the save. */
import { test, expect } from '@playwright/test';
import { bagSortOf, noteBagOrder, setBagSort, sortBag } from '../../public/v2/games/pokemon/engine/bag_order.mjs';
import { gameData, openGame, openPlace, patchState, readState } from './games-kit.mjs';

const items = gameData('items');
const moves = gameData('moves');
const KEY = 'dc-game:pokemon:bag-sort';
const byName = (names) => [...names].sort((a, b) => a.localeCompare(b, 'ko', { numeric: true }));
const itemNames = (...slugs) => slugs.map((slug) => items[slug].nameKo);

/** The game in Veilstone City: its department store is open and two things lie about. */
async function open(page, bag, over = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !m.location().url.endsWith('favicon.ico')) errors.push(`${m.text()} ${m.location().url}`); });
  await openGame(page, { key: KEY });
  const ids = gameData('sinnoh_story').stages.map((s) => s.id);
  const stageId = 'ch06_veilstone_gym';
  await patchState(page, async (whole, [stage, completedStages, value]) => {
    const { createEmptyRegionState } = await import('/v2/games/pokemon/engine/state.mjs');
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    whole.currentRegion = 'sinnoh';
    whole.regions.sinnoh = {
      ...createEmptyRegionState('sinnoh'), started: true, playerName: '재효', starterKey: '387', starterSlug: 'turtwig', money: 50000, stageId: stage, completedStages, badges: ['1', '2', '3'],
      stageProgress: { dialogueIdx: 999, afterDialogueIdx: 999, trainerIdx: 999, bossDone: true, rivalDone: true, wildBossDone: true },
      party: [Object.assign(createMon(window.__pkDebug.getDb(), '445', 60, { shiny: false }), { hp: 10 })], ...value,
    };
  }, [stageId, ids.slice(0, ids.indexOf(stageId) + 1), { bag, ...over }]);
  return errors;
}
const parts = (page) => {
  const bag = page.locator('[data-pk-modal="bag"]');
  return {
    bag, names: bag.locator('.pk-bagx-name'), find: bag.locator('[data-pk-bag-search]'),
    sort: (id) => bag.locator(`[data-pk-bag-sort="${id}"]:visible`), tab: (id) => bag.locator(`[data-pk-bag-tab="${id}"]`), row: (key) => bag.locator(`[data-pk-bag-peek="${key}"]`),
    openBag: () => page.locator('[data-menu="bag"]').click(), close: () => bag.locator('.pk-close-btn[data-pk-close]').click(),
  };
};
/** Reading a save hands out the key items it lacks: the lines without them. */
const KEYS = new Set(Object.values(items).filter((i) => i.pocket === 'key').map((i) => i.nameKo));
const expectLines = (names, want) => expect.poll(async () => (await names.allTextContents()).filter((t) => !KEYS.has(t))).toEqual(want);
/** The same of the list on the disk. */
const saved = async (page) => { const got = await onDisk(page); return { ...got, order: got.order?.filter((slug) => items[slug]?.pocket !== 'key') ?? null }; };
const region = async (page) => (await readState(page)).regions.sinnoh;
/** What the disk holds, not what the screen shows: only that is still there after a reload. */
const onDisk = (page) => page.evaluate(async (key) => {
  const db = await new Promise((ok, no) => { const r = indexedDB.open('dc-game-pokemon'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const save = await new Promise((ok, no) => { const r = db.transaction('saves').objectStore('saves').get(key); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  db.close();
  const rs = save?.regions?.sinnoh;
  return { sort: rs?.bagSort ?? null, order: rs?.bagOrder ?? null };
}, KEY);
async function buy(page, slug) {
  await openPlace(page, 'dept_store');
  const store = page.locator('[data-pk-modal="dept-store"]');
  const had = (await region(page)).bag[slug] || 0;
  await store.locator('[data-pk-store-search]').fill(items[slug].nameKo);
  await store.locator(`[data-pk-fac-item="${slug}"]`).click();
  await store.locator('[data-pk-qty="input"]').fill('1');
  await store.locator(`[data-pk-fac-buy="${slug}"]`).click();
  await expect.poll(async () => (await region(page)).bag[slug]).toBe(had + 1);
  await store.locator('.pk-close-btn[data-pk-close]').click();
  await expect(store).toHaveCount(0);
}
const shot = async (page, name) => { if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/bag-sort-${name}.png` }); };

test('순서 기록: 늘어난 것만 맨 뒤로 가고, 처음 본 저장은 견주지 않는다', () => {
  const rs = { bag: { a: 1, b: 2, c: 1 } };
  noteBagOrder(rs);
  expect(rs.bagOrder).toEqual(['a', 'b', 'c']);
  // Nothing changed: not even the list is another one.
  const same = rs.bagOrder;
  noteBagOrder(rs);
  expect(rs.bagOrder).toBe(same);
  rs.bag.b = 1; // used
  noteBagOrder(rs);
  expect(rs.bagOrder).toBe(same);
  rs.bag = { ...rs.bag, a: 2 }; // the bag may be another object
  noteBagOrder(rs);
  expect(rs.bagOrder).toEqual(['b', 'c', 'a']);
  delete rs.bag.c;
  rs.bag.d = 1;
  noteBagOrder(rs);
  expect(rs.bagOrder).toEqual(['b', 'a', 'd']);
  // The save of another device: other counts, nothing of it just got. Only what the list lacks is new.
  const other = { bag: { d: 9, e: 1, a: 9, b: 9 }, bagOrder: ['b', 'a', 'd'] };
  noteBagOrder(other);
  expect(other.bagOrder).toEqual(['b', 'a', 'd', 'e']);
  other.bag.b = 10;
  noteBagOrder(other);
  expect(other.bagOrder).toEqual(['a', 'd', 'e', 'b']);
  const empty = { bag: {} };
  noteBagOrder(empty);
  expect(empty).toEqual({ bag: {} });

  const keys = { slugOf: (x) => x, nameOf: (x) => ({ a: '나10', b: '나9', d: '가', e: '다' })[x] };
  expect(sortBag(other, ['a', 'b', 'd', 'e'], keys)).toEqual(['b', 'e', 'd', 'a']);
  expect(sortBag(other, ['a', 'b', 'd', 'e'], { ...keys, devMode: true })).toEqual(['a', 'b', 'd', 'e']);
  setBagSort(other, 'name');
  expect(sortBag(other, ['a', 'b', 'd', 'e'], keys)).toEqual(['d', 'b', 'a', 'e']);
  setBagSort(other, 'new');
  expect('bagSort' in other).toBe(false);
  expect(bagSortOf(other)).toBe('new');
});

test('줍고 사면 맨 위로, 쓰면 그대로, 새로고침 뒤에도 순서와 고른 정렬이 남는다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const errors = await open(page, { 'max-potion': 2, 'poke-ball': 1, antidote: 1 });
  const { bag, names, sort, row, openBag, close } = parts(page);
  // An old save without a list: the first thing got is the last line.
  await openBag();
  await expect(names).toHaveText(itemNames('antidote', 'poke-ball', 'max-potion'));
  await expect(sort('new')).toHaveAttribute('aria-pressed', 'true');
  await expect(sort('name')).toHaveAttribute('aria-pressed', 'false');
  await close();

  await openPlace(page, 'finds');
  const finds = page.locator('[data-pk-modal="finds"]');
  await finds.locator('[data-pk-finds="look"]').click();
  await expect.poll(async () => (await region(page)).bag['rare-candy']).toBe(1);
  await finds.locator('.pk-close-btn[data-pk-close]').click();
  await openBag();
  await expect(names).toHaveText(itemNames('rare-candy', 'antidote', 'poke-ball', 'max-potion'));
  await close();

  await buy(page, 'max-potion');
  await openBag();
  const newest = itemNames('max-potion', 'rare-candy', 'antidote', 'poke-ball');
  await expect(names).toHaveText(newest);
  await shot(page, 'new');

  // One is used up: fewer, in the same place.
  await useOne(page, bag, row);
  await expect(names).toHaveText(newest);

  await sort('name').click();
  await expect(names).toHaveText(byName(newest));
  await expect(sort('name')).toHaveAttribute('aria-pressed', 'true');
  await expect(sort('new')).toHaveAttribute('aria-pressed', 'false');
  await shot(page, 'name');
  const order = ['poke-ball', 'antidote', 'rare-candy', 'max-potion'];
  await expect.poll(() => onDisk(page)).toEqual({ sort: 'name', order });
  await openGame(page, { key: KEY });
  await openBag();
  await expect(sort('name')).toHaveAttribute('aria-pressed', 'true');
  await expectLines(names, byName(newest));
  await sort('new').click();
  await expectLines(names, newest);
  await expect.poll(() => saved(page)).toEqual({ sort: null, order });
  expect(errors).toEqual([]);
});

/** Uses the one Max Potion bought before on the hurt Pokémon. */
async function useOne(page, bag, row) {
  await row('item:max-potion').click();
  await bag.locator('[data-pk-bag-act="use"]').click();
  await bag.locator('.pk-target-card').first().click();
  await expect.poll(async () => (await region(page)).bag['max-potion']).toBe(2);
  await expect(row('item:max-potion').locator('.pk-bagx-count')).toHaveText('×2');
}

test('새로고침하자마자 이미 가진 도구를 사도 맨 위로 온다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const errors = await open(page, { 'max-potion': 3, 'poke-ball': 1, antidote: 1 });
  await expect.poll(() => onDisk(page)).toEqual({ sort: null, order: ['max-potion', 'poke-ball', 'antidote'] });
  await openGame(page, { key: KEY });
  await buy(page, 'max-potion');
  const { names, openBag } = parts(page);
  await openBag();
  await expect(names.first()).toHaveText(items['max-potion'].nameKo);
  await expectLines(names, itemNames('max-potion', 'antidote', 'poke-ball'));
  expect(errors).toEqual([]);
});

test('주머니와 찾은 결과에 같이 듣고, 찾는 말과 고른 도구가 그대로다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const heal = ['super-potion', 'max-potion', 'potion', 'hyper-potion'];
  const errors = await open(page, { ...Object.fromEntries(heal.map((slug) => [slug, 1])), 'poke-ball': 1, 'great-ball': 1, 'tm-earthquake': 1, 'tm-dig': 1, 'tm-giga-drain': 1 });
  const { bag, names, find, sort, tab, row, openBag } = parts(page);
  await openBag();
  await tab('balls').click();
  await expect(names).toHaveText(itemNames('great-ball', 'poke-ball'));
  await sort('name').click();
  await expect(names).toHaveText(byName(itemNames('great-ball', 'poke-ball')));
  await sort('new').click();

  await find.fill('상처약');
  const found = itemNames(...heal.filter((slug) => items[slug].nameKo.includes('상처약')).reverse());
  expect(found.length).toBeGreaterThan(2);
  await expect(names).toHaveText(found);
  await row('item:super-potion').click();
  await page.keyboard.press('Escape');
  await sort('name').click();
  await expect(names).toHaveText(byName(found));
  await expect(find).toHaveValue('상처약');
  await expect(row('item:super-potion')).toHaveClass(/is-peek/);
  // Items and machines in one order.
  await find.fill('기');
  const mixed = await names.allTextContents();
  await expect(row('tm:giga-drain')).toBeVisible();
  const hms = await bag.locator('[data-pk-bag-peek^="hm:"]').count();
  expect(mixed.slice(0, mixed.length - hms)).toEqual(byName(mixed.slice(0, mixed.length - hms)));

  // The machines have the same keys beside their own search.
  await tab('tms').click();
  const machines = (...slugs) => slugs.map((slug) => moves[slug].nameKo);
  await expect(sort('name')).toHaveAttribute('aria-pressed', 'true');
  await expect(names).toHaveText(byName(machines('earthquake', 'dig', 'giga-drain')));
  await row('tm:dig').click();
  await page.keyboard.press('Escape');
  await sort('new').click();
  await expect(names).toHaveText(machines('giga-drain', 'dig', 'earthquake'));
  await expect(row('tm:dig')).toHaveClass(/is-peek/);
  await bag.locator('[data-pk-tm-search]').fill(moves.earthquake.nameKo);
  await sort('name').click();
  await expect(names).toHaveText(machines('earthquake'));
  await expect(bag.locator('[data-pk-tm-search]')).toHaveValue(moves.earthquake.nameKo);

  // The HMs stand by their number: nothing to choose.
  await tab('hms').click();
  await expect(bag.locator('[data-pk-bag-sort]:visible')).toHaveCount(0);
  const codes = (await names.allTextContents()).map((t) => t.slice(0, 4));
  expect(codes).toEqual([...codes].sort());
  expect(errors).toEqual([]);
});

test('기술머신 주머니: 전체에서 찾고 정렬한 뒤 돌아와도 모두 있고, 순서가 단추와 같다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = await open(page, { 'tm-earthquake': 1, 'tm-dig': 1, 'tm-giga-drain': 1 });
  const { bag, names, find, sort, tab, openBag } = parts(page);
  const machines = (...slugs) => slugs.map((slug) => moves[slug].nameKo);
  const count = bag.locator('.pk-tm-pocket .pk-row-between > .pk-muted');
  await openBag();
  await tab('tms').click();
  await expect(names).toHaveText(machines('giga-drain', 'dig', 'earthquake'));
  // The search shows the same rows: they come back.
  await tab('all').click();
  await find.fill(moves.earthquake.nameKo);
  await expect(names).toHaveText(machines('earthquake'));
  await tab('tms').click();
  await expect(names).toHaveText(machines('giga-drain', 'dig', 'earthquake'));
  await expect(count).toHaveText('3 / 3종');
  // Sorted in another pocket.
  await tab('all').click();
  await sort('name').click();
  await tab('tms').click();
  await expect(sort('name')).toHaveAttribute('aria-pressed', 'true');
  await expect(names).toHaveText(byName(machines('earthquake', 'dig', 'giga-drain')));
  await shot(page, 'tms-return');
  // Its own search words are still there.
  await bag.locator('[data-pk-tm-search]').fill(moves.dig.nameKo);
  await tab('all').click();
  await tab('tms').click();
  await expect(bag.locator('[data-pk-tm-search]')).toHaveValue(moves.dig.nameKo);
  await expect(names).toHaveText(machines('dig'));
  expect(errors).toEqual([]);
});

for (const [width, height] of [[1280, 800], [390, 844], [320, 640]]) {
  test(`${width}×${height}: 아무것도 누르지 않고 정렬하면 첫 줄이 골라지고 맨 위가 보인다`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const many = Object.keys(items).filter((slug) => ['medicine', 'held', 'berries'].includes(items[slug].pocket)).slice(0, 60);
    const errors = await open(page, Object.fromEntries(many.map((slug) => [slug, 2])));
    const { bag, names, sort, tab, openBag } = parts(page);
    await openBag();
    await tab('all').click();
    for (const id of ['name', 'new']) {
      await sort(id).click();
      await expect(bag.locator('.pk-bagx-row').first()).toHaveClass(/is-peek/);
      await expect(names.first()).toBeInViewport({ ratio: 1 });
      await expect(sort(id)).toBeInViewport({ ratio: 1 });
      expect(await bag.locator('.pk-bagx-list').evaluate((n) => n.scrollTop)).toBe(0);
      await expect(bag.locator('.pk-bagx-detail-head strong')).toHaveText(await names.first().textContent());
    }
    await shot(page, `newest-${width}`);
    expect(errors).toEqual([]);
  });
}

test('백화점의 기술머신 층에는 정렬 단추가 없고, 개발자 가방은 두 순서 모두 열린다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const errors = await open(page, { potion: 1 });
  await openPlace(page, 'dept_store');
  const store = page.locator('[data-pk-modal="dept-store"]');
  await store.locator('[data-pk-floor="3F"]').click();
  await store.locator('[data-pk-dept-part="tm"]').click();
  await expect(store.locator('[data-pk-tm-search]')).toBeVisible();
  await expect(page.locator('[data-pk-bag-sort]')).toHaveCount(0);
  await store.locator('.pk-close-btn[data-pk-close]').click();

  await page.evaluate(async () => {
    const { renderBag } = await import('/v2/games/pokemon/ui/menus.mjs');
    const { refillDevBag } = await import('/v2/games/pokemon/engine/state.mjs');
    const db = window.__pkDebug.getDb();
    const rs = window.__pkDebug.getState().regions.sinnoh;
    refillDevBag(db, rs);
    document.querySelector('.game-host').append(renderBag(db, rs, { onUseItem() {}, onTeachMove() {}, devMode: true, initialTab: 'all' }));
  });
  const { names, sort, tab } = parts(page);
  for (const pocket of ['medicine', 'tms']) {
    await tab(pocket).click();
    const all = await names.count();
    expect(all).toBeGreaterThan(20);
    await sort('name').click();
    const sorted = await names.allTextContents();
    expect(sorted).toEqual(byName(sorted));
    await sort('new').click();
    await expect(names).toHaveCount(all);
  }
  expect(errors).toEqual([]);
});

for (const [width, height] of [[1280, 800], [768, 1024], [390, 844], [320, 640]]) {
  test(`${width}×${height}: 넘치지 않고, 단추는 40px 이상이고, 고른 도구가 보이는 곳으로 온다`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const many = Object.keys(items).filter((slug) => ['medicine', 'held', 'berries'].includes(items[slug].pocket)).slice(0, 60);
    const errors = await open(page, { ...Object.fromEntries(many.map((slug) => [slug, 2])), 'tm-dig': 1, 'tm-earthquake': 1 });
    const { bag, find, sort, tab, row, openBag } = parts(page);
    const over = () => bag.evaluate((n) => [...n.querySelectorAll('*')].filter((c) => {
      const b = c.getBoundingClientRect();
      const list = c.closest('.pk-bagx-list')?.getBoundingClientRect();
      return b.width && c.checkVisibility() && (b.right > innerWidth + 1 || b.left < -1 || (list && (b.right > list.right + 1 || b.left < list.left - 1)));
    }).map((c) => c.className));
    const sizes = async () => {
      for (const id of ['new', 'name']) {
        const box = await sort(id).boundingBox();
        expect(Math.min(box.width, box.height), id).toBeGreaterThanOrEqual(40);
        expect(await sort(id).evaluate((n) => n.scrollWidth - n.clientWidth), id).toBeLessThanOrEqual(0);
      }
    };
    await openBag();
    await tab('all').click();
    await sizes();
    expect(await over()).toEqual([]);
    const [box, key] = [await find.boundingBox(), await sort('new').boundingBox()];
    expect(box.width).toBeGreaterThanOrEqual(100);
    expect(box.x + box.width).toBeLessThanOrEqual(key.x);
    expect(Math.abs(box.y + box.height / 2 - key.y - key.height / 2)).toBeLessThan(2);
    await expect(find).toHaveAttribute('placeholder', box.width < 146 ? '도구 찾기' : '가방에서 도구 찾기');
    await shot(page, `all-${width}`);

    const mark = row(`item:${many[30]}`);
    await mark.click();
    await page.keyboard.press('Escape');
    for (const id of ['name', 'new']) {
      await bag.locator('.pk-bagx-list').evaluate((n) => { n.scrollTop = 0; }); // the keys scroll away with the list on a phone
      await sort(id).click();
      await expect(mark).toHaveClass(/is-peek/);
      await expect(mark).toBeInViewport({ ratio: 1 });
    }

    await tab('tms').click();
    await sizes();
    expect(await over()).toEqual([]);
    await shot(page, `tms-${width}`);
    expect(errors).toEqual([]);
  });
}
