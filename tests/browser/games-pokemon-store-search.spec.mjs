/** The search of the department stores: every floor at once, bought on the spot, the same box in every region. */
import { test, expect } from '@playwright/test';
import { deptStock, machineFloor } from '../../public/v2/games/pokemon/engine/item_sources.mjs';
import { findByWords, searchWords } from '../../public/v2/games/pokemon/ui/pt_bag.mjs';
import { expectNoOverflow, gameData, openFromMenu, openGame, openPlace, patchState, readState } from './games-kit.mjs';

const items = gameData('items');
const moves = gameData('moves');
const TM_PRICE = 2000;
/** `item` and `tm` are sold on another floor than `home`, the one that is open when the search begins; `tags`: some of the floors found for `기`. */
const STORES = [
  { region: 'sinnoh', home: '2F', homeItem: 'max-potion', item: 'protein', floor: '4F', english: 'protein', tm: 'earthquake', tmFloor: '3F', tags: ['1F', '2F', 'B1F'] },
  { region: 'johto', home: '2F', homeItem: 'potion', item: 'old-gateau', floor: '6F', english: 'old gateau', tm: 'giga-drain', tmFloor: '5F', tags: ['2F', '옥상'] },
  { region: 'kanto', home: '5F', homeItem: 'x-attack', item: 'fire-stone', floor: '4F', english: 'FireStone', tm: 'dig', tmFloor: '2F', tags: ['2F', '5F'] },
  { region: 'hoenn', home: '2F', homeItem: 'potion', item: 'fire-stone', floor: '5F', english: 'FireStone', tm: 'thunder', tmFloor: '4F', tags: ['2F', '3F'] },
];

/** The store of the region on screen. `champion`: the whole story is behind the player; otherwise it goes up to the town of the store. */
async function openStore(page, id, { champion = false, ...more } = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !m.location().url.endsWith('favicon.ico')) errors.push(`${m.text()} ${m.location().url}`); });
  await page.route(/\/data\/regions\.json$/, (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(gameData('regions').map((r) => (r.id === id ? { ...r, playable: true } : r))) }));
  const { stages } = gameData(`${id}_story`);
  const town = gameData(`${id}_world`).towns.find((t) => t.facilities?.includes('dept_store'));
  const stage = stages.find((s) => town.stageIds.includes(s.id) && s.type === 'town') || stages.find((s) => town.stageIds.includes(s.id));
  const ids = stages.map((s) => s.id);
  await openGame(page, { key: `dc-game:pokemon:store-${id}` });
  await patchState(page, async (whole, [region, stageId, completedStages, over]) => {
    const { createEmptyRegionState } = await import('/v2/games/pokemon/engine/state.mjs');
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    whole.currentRegion = region;
    whole.regions[region] = {
      ...createEmptyRegionState(region), started: true, playerName: '재효', starterKey: '1', starterSlug: 'bulbasaur', money: 50000, stageId, completedStages, badges: ['1', '2', '3'],
      stageProgress: { dialogueIdx: 999, afterDialogueIdx: 999, trainerIdx: 999, bossDone: true, rivalDone: true, wildBossDone: true },
      party: [['3', 60], ['16', 20]].map(([key, level]) => createMon(window.__pkDebug.getDb(), key, level, { shiny: false })), ...over,
    };
  }, [id, stage.id, champion ? ids : ids.slice(0, ids.indexOf(stage.id) + 1), { championCleared: champion, nationalDex: champion, ...more }]);
  await openPlace(page, 'dept_store');
  const win = page.locator('[data-pk-modal="dept-store"]');
  await expect(win).toBeVisible();
  return {
    errors, win, find: win.locator('[data-pk-store-search]'), on: win.locator('[data-pk-floor][aria-selected="true"]'), say: win.locator('[data-pk-fac-say]'),
    floor: (f) => win.locator(`[data-pk-floor="${f}"]`), item: (slug) => win.locator(`[data-pk-fac-item="${slug}"]`), tm: (slug) => win.locator(`[data-pk-tm="${slug}"]`),
    now: async () => (await readState(page)).regions[id],
  };
}
const shot = async (page, name) => { if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/store-search-${name}.png` }); };

const found = (query, list = [...Object.values(items), ...Object.values(moves)]) => findByWords(list, query, searchWords);

test('백화점: 네 지방 모두 살 수 있는 볼을 다 판다', () => {
  const balls = Object.values(items).filter((i) => i.pocket === 'balls' && i.buyPrice > 0 && i.slug !== 'premier-ball').map((i) => i.slug); // that one is a present
  expect(balls).toHaveLength(12);
  expect(deptStock({ items, world: gameData('sinnoh_world') }, '1F')).toEqual(expect.arrayContaining(balls));
  for (const { id: region } of gameData('regions').filter((r) => r.startStageId && r.files?.includes('facilities'))) {
    const { floors } = gameData(`${region}_facilities`).departmentStore;
    expect(floors.flatMap((f) => f.items || []), region).toEqual(expect.arrayContaining(balls));
  }
});

test('기술머신 층: 백화점이나 그 층 자료가 없는 지방에서도 멈추지 않는다', () => {
  for (const facilities of [{}, { departmentStore: {} }, { departmentStore: { floors: [] } }, { departmentStore: { floors: [{ id: '1F' }] } }]) expect(machineFloor({ facilities })).toBe('');
  expect(machineFloor({ facilities: { departmentStore: { floors: [{ id: '1F' }, { id: '4F', tms: ['dig'] }] } } })).toBe('4F');
});

test('찾기 규칙: 영어는 낱말 처음에서만 다음 낱말로 이어지고, 붙여 써도 띄어 써도 찾는다', () => {
  const slugs = (query) => found(query).map((thing) => thing.slug);
  // `adamanT Mint`: letters of two words that only happen to meet.
  expect(slugs('tm')).not.toContain('adamant-mint');
  expect(items['adamant-mint'].nameEn).toMatch(/t m/i);
  for (const query of ['hp', 'tm', 'pp']) {
    for (const thing of found(query)) {
      const starts = searchWords(thing).some((word) => String(word || '').toLowerCase().split(/[\s-]+/).some((part, i, parts) => part.includes(query) || parts.slice(i).join('').startsWith(query)));
      expect(starts, `${query} ${thing.slug}`).toBe(true);
    }
  }
  for (const [query, slug] of [['old gateau', 'old-gateau'], ['FireStone', 'fire-stone'], ['fire-stone', 'fire-stone'], ['gigadrain', 'giga-drain'], ['quake', 'earthquake'], ['xattack', 'x-attack'], ['칼 춤', 'swords-dance']]) expect(slugs(query), query).toEqual([slug]);
  expect(found('')).toHaveLength(Object.keys(items).length + Object.keys(moves).length);
});

test('찾기 규칙: 한글을 치는 동안에도 결과가 비지 않고, 맞는 이름이 있으면 그것만 나온다', () => {
  const goods = Object.values(items);
  for (const [slug, steps] of [
    ['potion', ['ㅅ', '사', '상', '상ㅊ', '상처', '상청', '상처야', '상처약']],
    ['revive', ['ㄱ', '기', '길', '기려', '기력', '기력ㅇ', '기력으', '기력의', '기력읮', '기력의조', '기력의족', '기력의조가', '기력의조각']],
    ['hp-up', ['ㅁ', '매', '맥', '맧', '맥스', '맥승', '맥스어', '맥스업']],
    ['bottle-cap', ['ㅇ', '으', '은', '은ㅇ', '은오', '은와', '은왕', '은왕ㄱ', '은왕고', '은왕과', '은왕관']],
    ['rare-candy', ['ㅇ', '이', '잇', '이사', '이상', '이상ㅎ', '이상하', '이상한', '이상한ㅅ', '이상한사', '이상한샅', '이상한사타', '이상한사탕']],
  ]) {
    expect(found(steps.at(-1), goods)).toContain(items[slug]); // 은왕관 is another name of the 은색병뚜껑
    for (const step of steps) expect(found(step, goods).length, step).toBeGreaterThan(0);
  }
  // A name that holds the letters as they stand: the half-typed ones stay out.
  expect(found('기', goods).every((item) => item.nameKo.includes('기'))).toBe(true);
  expect(found('없는도구')).toEqual([]);
  expect(found('상처약'.normalize('NFD'), goods)).toEqual(found('상처약', goods));
  expect(found('상처약', goods).length).toBeGreaterThan(1);
});

for (const s of STORES) {
  test(`${s.region}: 찾는 중에 창 폭이 바뀌어도 고른 물건과 개수, 보던 자리가 그대로다`, async ({ page }) => {
    await page.setViewportSize({ width: 1000, height: 700 });
    const { errors, win, find } = await openStore(page, s.region, { champion: true });
    await find.fill('기');
    const row = win.locator('.pk-shopx-row[data-pk-fac-item]').last();
    await row.click();
    const slug = await row.getAttribute('data-pk-fac-item');
    await win.locator('[data-pk-qty="input"]').fill('2');
    const list = win.locator('.pk-fx-found .pk-shopx-list');
    const scroll = () => list.evaluate((n) => ({ top: n.scrollTop, most: n.scrollHeight - n.clientHeight }));
    const paneWidth = () => win.locator('.pk-fx-found').evaluate((n) => n.offsetWidth);
    let { top } = await scroll();
    const wide = await paneWidth();
    for (const width of [500, 390, 1000]) {
      await page.setViewportSize({ width, height: 700 });
      if (width < 1000) await expect.poll(paneWidth).toBeLessThan(width);
      else await expect.poll(paneWidth).toBe(wide);
      await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
      await expect(win.locator(`.pk-shopx-row[data-pk-fac-item="${slug}"]`)).toHaveClass(/is-peek/);
      await expect(win.locator(`[data-pk-fac-buy="${slug}"]`)).toBeVisible();
      await expect(win.locator('[data-pk-qty="input"]')).toHaveValue('2');
      const now = await scroll();
      if (top > 0 && now.most > 0) expect(now.top).toBeGreaterThan(0);
      top = now.top;
      // The chosen row is in the list as a whole, however low the list has become.
      expect(await list.evaluate((n) => {
        const [box, row] = [n.getBoundingClientRect(), n.querySelector('.is-peek').getBoundingClientRect()];
        const edge = box.top + n.clientTop;
        return row.top >= edge - 1 && row.bottom <= edge + n.clientHeight + 1;
      }), `the chosen row at ${width}px`).toBe(true);
    }
    expect(errors).toEqual([]);
  });

  test(`${s.region}: 999개를 가진 도구는 가방이 찼다고, 가진 기술머신은 이미 있다고 알려 준다`, async ({ page }) => {
    const { errors, win, find, item, tm } = await openStore(page, s.region, { champion: true, bag: { [s.item]: 999, [`tm-${s.tm}`]: 1 } });
    const sum = win.locator('.pk-shopx-sum');
    await find.fill(items[s.item].nameKo);
    await item(s.item).click();
    await expect(sum).toHaveText('더 이상 담을 수 없어요');
    await expect(win.locator(`[data-pk-fac-buy="${s.item}"]`)).toBeDisabled();
    await shot(page, `${s.region}-full`);
    await find.fill(moves[s.tm].nameKo);
    await tm(s.tm).click();
    await expect(sum).toHaveText('이미 가지고 있는 기술머신이에요');
    await expect(win.locator(`[data-pk-buy-tm="${s.tm}"]`)).toBeDisabled();
    expect(errors).toEqual([]);
  });
}

test('장막백화점: 글자를 치는 중에도 찾은 물건이 남고, 기술머신 칸도 같은 규칙으로 찾는다', async ({ page }) => {
  const { errors, win, find, floor, item, tm } = await openStore(page, 'sinnoh');
  for (const word of ['ㅅ', '상ㅊ', '상처야']) {
    await find.fill(word);
    await expect(item('potion'), word).toHaveCount(1);
  }
  await shot(page, 'compose');
  await find.fill('포ㅍ');
  await expect(win.locator('[data-pk-store-link="poffin"]')).toHaveCount(1);
  await floor('3F').click();
  await win.locator('[data-pk-dept-part="tm"]').click();
  const search = win.locator('[data-pk-tm-search]');
  for (const [word, slug] of [['칼 춤', 'swords-dance'], ['gigadrain', 'giga-drain'], ['칼ㅊ', 'swords-dance']]) {
    await search.fill(word);
    await expect(win.locator('[data-pk-tm]'), word).toHaveCount(1);
    await expect(tm(slug)).toHaveCount(1);
  }
  expect(errors).toEqual([]);
});

for (const s of STORES) {
  test(`${s.region}: 다른 층 물건과 기술머신을 찾아 그 자리에서 사고, 층으로 돌아간다`, async ({ page }) => {
    // The TMs of the Johto store come in full after the League.
    const { errors, win, find, on, say, floor, item, tm, now } = await openStore(page, s.region, { champion: s.region === 'johto' });
    await expect(find).toBeVisible();
    await expect(find).not.toBeFocused();
    await floor(s.home).click();
    await expect(item(s.homeItem)).toBeVisible();

    // Typed letter by letter: the box stays the same one, the clerk says one thing.
    await find.evaluate((n) => { window.__box = n; });
    await find.pressSequentially(items[s.item].nameKo);
    await expect(find).toBeFocused();
    expect(await find.evaluate((n) => n === window.__box)).toBe(true);
    await expect(say).toHaveText('찾으시는 물건을 모아 봤어요.');
    await expect(on).toHaveCount(0);
    await expect(item(s.item)).toHaveCount(1);
    await expect(item(s.item).locator('.pk-shopx-floor')).toHaveText(s.floor);
    await item(s.item).click();
    await win.locator('[data-pk-qty="input"]').fill('2');
    await win.locator(`[data-pk-fac-buy="${s.item}"]`).click();
    const left = 50000 - items[s.item].buyPrice * 2;
    await expect.poll(async () => { const rs = await now(); return [rs.money, rs.bag[s.item]]; }).toEqual([left, 2]);
    await expect(item(s.item).locator('.pk-shopx-count')).toHaveText('×2');
    await expect(find).toHaveValue(items[s.item].nameKo);

    await find.fill(s.english);
    await expect(item(s.item)).toHaveCount(1);

    // TMs, by the name of the move and with the word itself.
    for (const word of [moves[s.tm].nameKo, `기술머신${moves[s.tm].nameKo}`]) {
      await find.fill(word);
      await expect(tm(s.tm)).toHaveCount(1);
    }
    await expect(tm(s.tm).locator('.pk-shopx-floor')).toHaveText(s.tmFloor);
    await tm(s.tm).click();
    await win.locator(`[data-pk-buy-tm="${s.tm}"]`).click();
    await expect.poll(async () => { const rs = await now(); return [rs.money, rs.bag[`tm-${s.tm}`]]; }).toEqual([left - TM_PRICE, 1]);

    // Nothing of that name; no line comes twice.
    await find.fill('없는도구');
    await expect(win.locator('.pk-shopx-list')).toHaveText('그런 이름의 도구는 이 백화점에 없어요.');
    await expect(win.locator('.pk-shopx-row')).toHaveCount(0);
    await find.fill('기');
    const names = await win.locator('.pk-shopx-row').evaluateAll((rows) => rows.map((n) => n.dataset.pkFacItem || `tm-${n.dataset.pkTm}`));
    expect(names.length).toBeGreaterThan(1);
    expect(new Set(names).size).toBe(names.length);

    // An empty box: the floor that was open. Spaces alone are an empty box too.
    for (const empty of ['', '  ']) {
      await find.fill('기');
      await expect(on).toHaveCount(0);
      await find.fill(empty);
      await expect(on).toHaveAttribute('data-pk-floor', s.home);
      await expect(item(s.homeItem)).toBeVisible();
      await expect(win.locator('.pk-shopx-floor')).toHaveCount(0);
    }

    // A floor tab, the one that was open too, ends the search.
    for (const f of [s.home, s.floor]) {
      await find.fill('기');
      await expect(on).toHaveCount(0);
      await floor(f).click();
      await expect(find).toHaveValue('');
      await expect(on).toHaveAttribute('data-pk-floor', f);
      await expect(item(f === s.home ? s.homeItem : s.item)).toBeVisible();
    }
    expect(errors).toEqual([]);
  });

  for (const [width, height] of [[1280, 800], [390, 844], [320, 640]]) {
    test(`${s.region} ${width}×${height}: 창 밖으로 넘치지 않고, 찾은 수가 달라도 창 높이가 그대로다`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      const { errors, win, find, item } = await openStore(page, s.region, { champion: true });
      const panel = win.locator('.pk-modal');
      const box = () => panel.evaluate((n) => {
        const r = n.getBoundingClientRect();
        const body = n.querySelector('.pk-modal-body');
        // The clerk's 80px picture stands in a narrower place on purpose: only its clear edges reach out.
        const out = [...n.querySelectorAll('*:not(.pk-fx-npc > img)')].filter((c) => { const b = c.getBoundingClientRect(); return b.width && c.checkVisibility() && (b.right > r.right + 1 || b.left < r.left - 1); }).map((c) => c.className);
        return { out, tall: r.height, inside: r.top >= -1 && r.bottom <= innerHeight + 1, wide: body.scrollWidth - body.clientWidth };
      });
      const field = await find.evaluate((n) => ({ h: n.offsetHeight, w: n.offsetWidth, room: n.closest('.pk-fac-content').clientWidth }));
      expect(field.h).toBeGreaterThanOrEqual(40);
      expect(field.w).toBeGreaterThanOrEqual(140);
      // No row of its own: beside the floor tabs, on a phone beside the money.
      // Both in one look: the window finds its height in the frame after it opens, and moves by half of it between two.
      const [at, beside] = await win.evaluate((n, other) => ['[data-pk-store-search]', other].map((q) => { const { x, y, width: w, height: h } = n.querySelector(q).getBoundingClientRect(); return { x, y, width: w, height: h }; }), width > 520 ? '.pk-fac-floors' : '.pk-fac-money');
      expect(Math.abs(at.y + at.height / 2 - beside.y - beside.height / 2)).toBeLessThan(3);
      expect(width > 520 ? at.x >= beside.x + beside.width : at.x + at.width <= beside.x).toBe(true);
      const heights = [];
      for (const word of ['기', moves[s.tm].nameKo, items[s.item].nameKo, '없는도구', items[s.item].nameKo]) {
        await find.fill(word);
        const seen = await box();
        expect(seen, `${word} ${width}`).toMatchObject({ out: [], inside: true, wide: 0 });
        heights.push(seen.tall);
        if (word === '기') await shot(page, `${s.region}-${width}-many`);
        if (word === '없는도구') await shot(page, `${s.region}-${width}-none`);
      }
      expect(Math.max(...heights.slice(2)) - Math.min(...heights.slice(2)), heights.join()).toBeLessThanOrEqual(1);

      // Down in the window the box is still in sight.
      await item(s.item).click();
      await win.locator('.pk-modal-body').evaluate((n) => { n.scrollTop = n.scrollHeight; });
      await expect(find).toBeInViewport({ ratio: 1 });
      await expect(win.locator(`[data-pk-fac-buy="${s.item}"]`)).toBeInViewport({ ratio: 1 });
      await shot(page, `${s.region}-${width}`);
      await expectNoOverflow(page);
      expect(errors).toEqual([]);
    });
  }
}

for (const s of STORES) {
  test(`${s.region}: 기술머신이 없는 가방은 그 지방 백화점의 기술머신 층을 알려 준다`, async ({ page }) => {
    const { errors, win, floor, tm } = await openStore(page, s.region);
    // Where the store really sells them.
    await floor(s.tmFloor).click();
    const part = win.locator('[data-pk-dept-part="tm"]');
    if (await part.count()) await part.click();
    await expect(tm(s.tm)).toHaveCount(s.region === 'johto' ? 0 : 1); // that one comes to the Johto store after the League
    await expect(win.locator('[data-pk-tm]').first()).toBeVisible();
    await win.locator('.pk-close-btn[data-pk-close]').click();
    await openFromMenu(page, 'bag');
    const bag = page.locator('[data-pk-modal="bag"]');
    await bag.locator('[data-pk-bag-tab="tms"]').click();
    await expect(bag.locator('.pk-bagx-list')).toContainText(`백화점 ${parseInt(s.tmFloor, 10)}층에서 살 수 있어요.`);
    await shot(page, `${s.region}-bag-tms-empty`);
    expect(errors).toEqual([]);
  });
}

test('장막백화점: 챔피언이 되기 전에는 금색병뚜껑이 나오지 않는다', async ({ page }) => {
  const { win, find, item } = await openStore(page, 'sinnoh');
  await find.fill('금색병뚜껑');
  await expect(win.locator('.pk-shopx-list')).toHaveText('그런 이름의 도구는 이 백화점에 없어요.');
  await expect(item('gold-bottle-cap')).toHaveCount(0);
});

test('장막백화점: 챔피언이 되면 금색병뚜껑도 찾는다', async ({ page }) => {
  const { find, item } = await openStore(page, 'sinnoh', { champion: true });
  await find.fill('금색병뚜껑');
  await expect(item('gold-bottle-cap').locator('.pk-shopx-floor')).toHaveText('4F');
});

test('찾은 물건의 층 표는 층 이름의 길이와 상관없이 폭이 같다', async ({ page }) => {
  for (const { region, tags: floors } of STORES) {
    const { win, find } = await openStore(page, region, { champion: true });
    await find.fill('기');
    const tags = await win.locator('.pk-shopx-floor').evaluateAll((all) => all.map((n) => ({ floor: n.textContent, left: n.getBoundingClientRect().left, wide: n.offsetWidth, cut: n.scrollWidth > n.clientWidth })));
    for (const floor of floors) expect(tags.map((t) => t.floor), region).toContain(floor);
    expect(new Set(tags.map((t) => t.wide)).size, region).toBe(1);
    expect(tags.some((t) => t.cut), region).toBe(false);
    await shot(page, `tags-${region}`);
  }
});

test('장막백화점: 포핀을 찾으면 지하 1층 포핀 매장으로 간다', async ({ page }) => {
  const { errors, win, find, on, floor } = await openStore(page, 'sinnoh');
  await find.fill('포핀');
  const way = win.locator('[data-pk-store-link="poffin"]');
  await expect(way).toContainText('B1F');
  await shot(page, 'poffin');
  await way.click();
  await expect(find).toHaveValue('');
  await expect(on).toHaveAttribute('data-pk-floor', 'B1F');
  await expect(win.locator('[data-pk-dept-part="poffin"]')).toHaveAttribute('aria-selected', 'true');
  await expect(win.locator('[data-pk-poffin]')).toHaveCount(10);
  // Back from a search the counter that was open is open again; another floor starts at its first one.
  await find.fill('볼');
  await find.fill('');
  await expect(win.locator('[data-pk-poffin]')).toHaveCount(10);
  await floor('3F').click();
  await expect(win.locator('[data-pk-dept-part="items"]')).toHaveAttribute('aria-selected', 'true');
  expect(errors).toEqual([]);
});
