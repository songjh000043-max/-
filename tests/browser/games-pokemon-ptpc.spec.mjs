/** 재효의 PC(Pt 화면): 미리보기 | 6×5 박스, 늘 보이는 지닌 포켓몬, 메뉴 창, 끌어 옮기기, 지닌 물건 정리, 벽지 없음, 좁은 창. */
import { test, expect } from '@playwright/test';
import { heldOnPage, openJohto, patchState, setPane } from './games-kit.mjs';
import {
  createEmptyRegionState, createEmptySave, depositManyToBank, depositToPC, giveHeldItem, moveOrSwapSlot, normalizeRegionState, releasePokemon, sortAllBoxes, sortBox, swapHeldItems, takeHeldItem,
  takeHeldItems,  withdrawManyFromBank,
} from '../../public/v2/games/pokemon/engine/state.mjs';

test('도구 옮기기: 알에는 줄 수 없고, 거절되면 도구가 그대로 남는다', () => {
  const rs = createEmptyRegionState('sinnoh');
  const party = [{ key: '445', heldItem: 'leftovers' }, { key: '447', isEgg: true, heldItem: null }, { key: '398', heldItem: null }];
  Object.assign(rs, { party, bag: { 'oran-berry': 1 } });
  const at = (idx) => ({ area: 'party', idx });
  expect(giveHeldItem(rs, at(1), 'oran-berry')).toMatchObject({ ok: false, reason: expect.stringContaining('알') });
  expect(swapHeldItems(rs, at(0), at(1))).toMatchObject({ ok: false, reason: expect.stringContaining('알') });
  expect([rs.bag['oran-berry'], party[0].heldItem, party[1].heldItem]).toEqual([1, 'leftovers', null]);
  expect(swapHeldItems(rs, at(0), at(2)).ok).toBe(true);
  expect(takeHeldItem(rs, at(2)).ok).toBe(true);
  expect(rs.bag.leftovers).toBe(1);
  // Old saves keep their wallpaper number.
  rs.boxMeta = [{ name: '박스 1', wallpaper: 4 }];
  expect(normalizeRegionState(JSON.parse(JSON.stringify(rs))).boxMeta[0].wallpaper).toBe(4);
});

test('파티에는 알이 아닌 포켓몬이 한 마리는 남는다: 맡기기, 옮기기, 맞바꾸기, 놓아주기', () => {
  const at = (idx) => ({ area: 'party', idx });
  const box = (slotIdx) => ({ area: 'box', boxIdx: 0, slotIdx });
  const save = () => {
    const rs = createEmptyRegionState('sinnoh');
    rs.party = [{ uid: 'a', key: '445' }, { uid: 'egg', key: '447', isEgg: true }];
    rs.boxes[0][0] = { uid: 'egg2', key: '447', isEgg: true };
    rs.boxes[0][1] = { uid: 'b', key: '398' };
    return rs;
  };
  for (const go of [(rs) => depositToPC(rs, 0, 0), (rs) => releasePokemon(rs, at(0)), (rs) => moveOrSwapSlot(rs, at(0), box(5)),
    (rs) => moveOrSwapSlot(rs, at(0), box(0)), (rs) => moveOrSwapSlot(rs, box(0), at(0))]) {
    const rs = save();
    const was = structuredClone(rs);
    expect(go(rs)).toMatchObject({ ok: false, reason: expect.stringContaining('한 마리') });
    expect(rs).toEqual(was);
  }
  expect(depositToPC(save(), 1, 0).ok).toBe(true);
  expect(moveOrSwapSlot(save(), at(0), box(1)).ok).toBe(true);
});

async function open(page, over = {}, bank = []) {
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async ([over, bank]) => {
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), {
      store: { key: 'dc-game:pokemon:ptpc-test', set() {} }, points: { balance: () => 50, spend: () => true },
    });
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const debug = window.__pkDebug;
    const save = debug.getState();
    const mk = (key, level, more = {}) => Object.assign(createMon(debug.getDb(), key, level, { shiny: false }), more);
    const ids = debug.getDb().story.stages.map((s) => s.id);
    save.currentRegion = 'sinnoh';
    Object.assign(save.regions.sinnoh, {
      started: true, starterSlug: 'chimchar', starterKey: '390', stageId: 'ch02_route_203',
      completedStages: ids.slice(0, ids.indexOf('ch02_route_203') + 1),
      stageProgress: { dialogueIdx: 100, trainerIdx: 100, bossDone: true, rivalDone: true, afterDialogueIdx: 100 },
      party: [mk('445', 62, { heldItem: 'leftovers' }), mk('398', 50), mk('447', 1, { isEgg: true, eggStepsLeft: 900, eggStepsMax: 2560 })],
      bag: { 'oran-berry': 2, charcoal: 1, potion: 3 },
      ...over,
    });
    save.regions.sinnoh.boxes[0] = [mk('387', 5), mk('396', 6, { heldItem: 'sitrus-berry' }), mk('447', 1, { isEgg: true, eggStepsLeft: 900, eggStepsMax: 2560 }), ...Array(27).fill(null)];
    save.crossRegionBank = bank.map(([key, level]) => mk(key, level));
    await debug.setState(save);
  }, [over, bank]);
  await page.locator('[data-menu="pc"]').first().click();
}
const region = (page) => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
const saved = async (page) => JSON.stringify(await heldOnPage(page, 'dc-game:pokemon:ptpc-test'));
const shot = async (page, name) => {
  if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/${name}.png` });
};
const parts = (page) => {
  const pc = page.locator('[data-pk-modal="pc-box"]');
  return {
    pc,
    panel: pc.locator('.pk-pcx-modal'),
    tool: (id) => pc.locator(`[data-pk-pc="${id}"]`),
    box: (i) => pc.locator(`.pk-pcx-slot[data-pk-slot="${i}"]`),
    party: (i) => pc.locator(`.pk-pcx-pslot[data-pk-idx="${i}"]`),
    bag: (slug) => pc.locator(`[data-pk-pc-item="${slug}"]`),
    menu: pc.locator('.pk-ptp-menu'),
    pick: (id) => pc.locator(`[data-pk-pc-menu="${id}"]`),
  };
};
const center = async (node) => {
  const b = await node.boundingBox();
  return [b.x + b.width / 2, b.y + b.height / 2];
};
async function drag(page, from, to) {
  await from.scrollIntoViewIfNeeded();
  await to.scrollIntoViewIfNeeded();
  const [a, b] = [await center(from), await center(to)];
  await page.mouse.move(...a);
  await page.mouse.down();
  await page.mouse.move(...b, { steps: 10 });
  await page.mouse.up();
}

test('6×5 박스, 버튼은 한 가지 모양, 벽지 0건, 신오 PC와 전국 PC', async ({ page }) => {
  const wallpapers = [];
  page.on('request', (r) => /wallpaper/i.test(r.url()) && wallpapers.push(r.url()));
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  const { pc, panel, tool, box, party } = parts(page);
  await expect(pc.locator('.pk-pcx-slot')).toHaveCount(30);
  const grid = await pc.locator('.pk-pcx-grid').evaluate((el) => {
    const cells = [...el.children].map((c) => c.getBoundingClientRect());
    return { cols: new Set(cells.map((c) => Math.round(c.left))).size, rows: new Set(cells.map((c) => Math.round(c.top))).size, order: cells[6].top > cells[5].top && cells[5].left > cells[0].left };
  });
  expect(grid).toEqual({ cols: 6, rows: 5, order: true });
  // The preview takes about a third, the box the middle, the party the right. No stat card.
  const [card, boxRect, window] = await Promise.all([pc.locator('.pk-pcx-cardslot'), pc.locator('.pk-pcx-box'), panel].map((n) => n.boundingBox()));
  expect(card.width / window.width).toBeGreaterThan(0.26);
  expect(card.width / window.width).toBeLessThan(0.36);
  expect(boxRect.x).toBeGreaterThan(card.x + card.width);
  const seats = await pc.locator('.pk-pcx-party').boundingBox();
  expect(seats.x).toBeGreaterThanOrEqual(boxRect.x + boxRect.width);
  expect(seats.x + seats.width).toBeGreaterThan(window.x + window.width - 24);
  await expect(pc.locator('.pk-evcard, [data-pk-ev], [data-pk-iv], [data-pk-move]')).toHaveCount(0);
  await expect(party(0)).toBeVisible();

  // Only the pressed button tells the mode; nothing below the bar moves.
  for (const id of ['move', 'items', 'multi']) {
    if (id !== 'move') await tool(id).click();
    await expect(panel).toHaveAttribute('data-pk-pc-tool-mode', id);
    await expect(tool(id)).toHaveAttribute('aria-pressed', 'true');
    const at = await pc.locator('.pk-pcx-box').boundingBox();
    expect(at).toEqual(boxRect);
    await shot(page, `pc-mode-${id}`);
  }
  // Escape steps back: mode first, then the window.
  await page.keyboard.press('Escape');
  await expect(panel).toHaveAttribute('data-pk-pc-tool-mode', 'move');
  await expect(pc).toBeVisible();
  // Every button of the PC is the common one: same height, same letters, two looks (resting / pressed).
  const buttons = await pc.locator('.pk-pcx .pk-pt-btn:visible').evaluateAll((list) => list.map((n) => {
    const cs = getComputedStyle(n);
    return { h: n.getBoundingClientRect().height, font: cs.fontSize, look: [n.getAttribute('aria-pressed') === 'true', n.disabled, cs.color, cs.backgroundImage, cs.backgroundColor, cs.clipPath, cs.transform].join() };
  }));
  expect(new Set(buttons.map((b) => `${b.h} ${b.font}`))).toEqual(new Set(['40 14px']));
  expect(new Set(buttons.map((b) => b.look)).size).toBe(2);
  // No drawn hand: the chosen place has a frame, and the mouse shows its own hand over whatever can be pressed.
  expect(await pc.evaluate((root) => [root, ...root.querySelectorAll('*')].filter((n) => /hands/.test(getComputedStyle(n, '::after').backgroundImage)).length)).toBe(0);
  expect(await pc.locator('button:enabled:visible').evaluateAll((all) => [...new Set(all.map((n) => getComputedStyle(n).cursor))])).toEqual(['pointer']);
  expect(await pc.locator('.pk-pcx-slot.is-selected').evaluate((n) => getComputedStyle(n, '::after').borderTopWidth)).toBe('3px');

  await expect(pc.getByText(/벽지|배경/)).toHaveCount(0);
  await expect(pc.locator('[data-pk-pc*="wallpaper"], [class*="wallpaper"]')).toHaveCount(0);

  // An egg never tells what is inside.
  for (const egg of [box(2), party(2)]) {
    await egg.click();
    await expect(egg).toHaveAttribute('aria-label', '알');
    const info = pc.locator('.pk-pcx-card');
    await expect(info).toHaveAttribute('data-pk-egg', '1');
    await expect(info.locator('.pk-pcx-monname')).toHaveText('알');
    await expect(info).not.toContainText(/리오르|격투|Lv\.|♂|♀/);
    await expect(pc.locator('.pk-ptp-menu')).not.toContainText(/리오르|격투/);
    await expect(pc.locator('.pk-ptp-cmd', { hasText: '이동한다' })).toBeVisible();
    await page.keyboard.press('Escape');
  }

  await expect(pc.locator('[data-pk-pc-mode]')).toHaveText(['신오 PC', /^전국 PC/]);
  await tool('items').click();
  await pc.locator('[data-pk-pc-mode="bank"]').click();
  await expect(panel).toHaveAttribute('data-pk-pc-tool-mode', 'move');
  await expect(tool('items')).toBeDisabled();
  await expect(tool('multi')).toBeDisabled();
  await expect(pc.locator('.pk-pcx-items')).toBeHidden();
  await expect(pc).toContainText('전국 PC는 아직 잠겨 있어요');
  // The party keeps its place beside the bank.
  await expect(party(0)).toBeVisible();
  expect(await pc.locator('.pk-pcx-party').boundingBox()).toEqual(seats);
  await pc.locator('[data-pk-pc-mode="region"]').click();
  await expect(tool('items')).toBeEnabled();
  expect(wallpapers).toEqual([]);
});

test('전국 PC: 저장이 끝나기 전에 또 눌러도 한 마리만 나오고, 끝나면 다시 된다. 맡기기도 같다', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, { championCleared: true }, [['1', 5], ['4', 6], ['7', 7]]);
  const { pc, party, pick } = parts(page);
  const keys = () => page.evaluate(() => {
    const save = window.__pkDebug.getState();
    return { bank: save.crossRegionBank.map((m) => m.key), party: save.regions.sinnoh.party.map((m) => m.key) };
  });
  // Two whole choices in one task: nothing can be saved or drawn again in between.
  const twice = (slots, row) => page.evaluate(([slots, row]) => slots.map((slot) => {
    const root = document.querySelector('[data-pk-modal="pc-box"]');
    root.querySelector(slot).click();
    const button = root.querySelector(`[data-pk-pc-menu="${row}"]`);
    button?.click();
    return Boolean(button);
  }), [slots, row]);
  await pc.locator('[data-pk-pc-mode="bank"]').click();
  await expect(pc.locator('.pk-pcx-slot.is-filled')).toHaveCount(3);
  const at = (i) => `.pk-pcx-slot[data-pk-idx="${i}"]`;
  expect(await twice([at(0), at(1)], 'bank-withdraw')).toEqual([true, true]);
  await expect(pc.locator('.pk-pcx-slot.is-filled')).toHaveCount(2);
  expect(await keys()).toEqual({ bank: ['4', '7'], party: ['445', '398', '447', '1'] });
  // Done: the next one is the one that is pressed.
  await pc.locator(at(0)).click();
  await pick('bank-withdraw').click();
  await expect(pc.locator('.pk-pcx-slot.is-filled')).toHaveCount(1);
  expect(await keys()).toEqual({ bank: ['7'], party: ['445', '398', '447', '1', '4'] });
  // The same for handing over.
  const seat = (i) => `.pk-pcx-pslot[data-pk-idx="${i}"]`;
  expect(await twice([seat(3), seat(1)], 'bank-deposit')).toEqual([true, true]);
  await expect(pc.locator('.pk-pcx-slot.is-filled')).toHaveCount(2);
  expect(await keys()).toEqual({ bank: ['7', '1'], party: ['445', '398', '447', '4'] });
  // And that is over, too.
  await party(3).click();
  await pick('bank-deposit').click();
  await expect(pc.locator('.pk-pcx-slot.is-filled')).toHaveCount(3);
  expect(errors).toEqual([]);
});

test('전국 PC 여러 마리: 잃거나 겹치는 포켓몬 없이 옮기고, 자리만큼만 나오며, 챔피언 전에는 안 된다', () => {
  const make = (cleared = true) => {
    const save = createEmptySave();
    const rs = createEmptyRegionState('sinnoh');
    rs.championCleared = cleared;
    rs.party = [{ uid: 'p', key: '445' }];
    for (let i = 0; i < 28; i += 1) rs.boxes[0][i] = { uid: `a${i}`, key: '396' };
    rs.boxes[1][4] = { uid: 'b4', key: '387' };
    save.regions = { ...save.regions, sinnoh: rs };
    save.crossRegionBank = ['x', 'y', 'z', 'w'].map((uid) => ({ uid, key: '1' }));
    return [save, rs];
  };
  const all = (save, rs) => [...rs.party, ...rs.boxes.flat().filter(Boolean), ...save.crossRegionBank].map((m) => m.uid).sort();
  const [save, rs] = make();
  const before = all(save, rs);
  // Two places are free in the first box: two of three come, the rest keeps its order.
  expect(withdrawManyFromBank(save, 'sinnoh', [3, 0, 2], 0)).toMatchObject({ ok: true, mons: [{ uid: 'x' }, { uid: 'z' }], left: 1 });
  expect(save.crossRegionBank.map((m) => m.uid)).toEqual(['y', 'w']);
  expect(rs.pokedexCaught).toContain('1');
  expect(withdrawManyFromBank(save, 'sinnoh', [0], 0)).toMatchObject({ ok: false, reason: expect.stringContaining('가득') });
  expect(withdrawManyFromBank(save, 'sinnoh', [9], 1).ok).toBe(false);
  expect(withdrawManyFromBank(save, 'sinnoh', [0], 99).ok).toBe(false);
  expect(depositManyToBank(save, 'sinnoh', [{ boxIdx: 0, slotIdx: 0 }, { boxIdx: 1, slotIdx: 4 }, { boxIdx: 1, slotIdx: 5 }])).toMatchObject({ ok: true, left: 1, mons: [{ uid: 'a0' }, { uid: 'b4' }] });
  expect(all(save, rs)).toEqual(before);
  const [locked, lockedRs] = make(false);
  const was = structuredClone(locked);
  expect(depositManyToBank(locked, 'sinnoh', [{ boxIdx: 0, slotIdx: 0 }]).ok).toBe(false);
  expect(withdrawManyFromBank(locked, 'sinnoh', [0], 1).ok).toBe(false);
  expect(locked).toEqual(was);
  expect(lockedRs.boxes[0][0].uid).toBe('a0');
});

for (const [width, height] of [[1280, 800], [390, 844], [320, 640]]) {
  test(`전국 PC(${width}): 다중 선택으로 여러 마리를 맡기고 데려온다. 알은 남고, 저장된다`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await page.setViewportSize({ width, height });
    await open(page, { championCleared: true }, [['1', 5], ['4', 6], ['7', 7]]);
    const { pc, tool, box } = parts(page);
    const cell = (i) => pc.locator(`.pk-pcx-slot[data-pk-idx="${i}"]`);
    const keys = () => page.evaluate(() => {
      const save = window.__pkDebug.getState();
      const { boxes } = save.regions.sinnoh;
      return { bank: save.crossRegionBank.map((m) => m.key), boxes: [boxes[0], boxes[1]].map((b) => b.filter(Boolean).map((m) => m.key)) };
    });
    await tool('multi').click();
    await tool('multi-all').click(); // two and an egg
    await tool('multi-target').selectOption('bank');
    await tool('multi-move').click();
    await expect.poll(keys).toEqual({ bank: ['1', '4', '7', '387', '396'], boxes: [['447'], []] });
    await expect(pc).toContainText('2마리를 전국 PC에 맡겼어요. 알은 맡길 수 없어 그대로예요.');
    await expect(tool('multi-move')).toBeEnabled(); // the egg is still chosen
    await tool('multi-move').click();
    await expect(pc).toContainText('알은 전국 PC에 맡길 수 없어요.');
    await page.keyboard.press('Escape');

    await pc.locator('[data-pk-pc-mode="bank"]').click();
    await expect(tool('items')).toBeDisabled();
    await tool('multi').click();
    await expect(tool('multi-release')).toHaveCount(0);
    await expect(tool('multi-target').locator('option')).toHaveCount(18);
    await cell(0).click();
    await cell(3).click();
    await expect(cell(3)).toHaveClass(/is-picked/);
    await expect(pc.locator('.pk-pcx-multi-n')).toHaveText('2마리 골랐어요');
    const over = await pc.locator('.pk-pcx-multi').evaluate((n) => {
      const r = n.getBoundingClientRect();
      return [...n.children].filter((c) => { const b = c.getBoundingClientRect(); return b.right > r.right + 0.5 || b.bottom > r.bottom + 0.5 || c.scrollWidth > c.clientWidth + 1; }).length;
    });
    expect(over).toBe(0);
    await shot(page, `pc-bank-multi-${width}`);
    await tool('multi-target').selectOption('1');
    // Pressed twice before the save is written: moved once.
    await tool('multi-move').evaluate((n) => { n.click(); n.click(); });
    await expect.poll(keys).toEqual({ bank: ['4', '7', '396'], boxes: [['447'], ['1', '387']] });
    await expect(pc).toContainText('2마리를 박스 2로 데려왔어요.');
    // Whoever is left can be taken all at once; an empty bank still lets the mode be left.
    await tool('multi-all').click();
    await tool('multi-move').click();
    await expect.poll(async () => (await keys()).bank).toEqual([]);
    await expect(tool('multi')).toBeEnabled();
    await tool('multi').click();
    await expect(tool('multi')).toBeDisabled();
    expect((await keys()).boxes[1]).toEqual(['1', '387', '4', '7', '396']);
    expect(errors).toEqual([]);
  });
}

test('포켓몬 정리: 박스↔파티, ◀▶, 박스 이름, 박스 목록', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  const { pc, tool, box, party } = parts(page);
  const keys = async () => {
    const rs = await region(page);
    return { party: rs.party.map((m) => m.key), box: rs.boxes[0].slice(0, 4).map((m) => m?.key || null) };
  };
  await drag(page, box(0), party(1));
  await expect.poll(keys).toEqual({ party: ['445', '387', '447'], box: ['398', '396', '447', null] });
  await drag(page, party(1), box(3));
  await expect.poll(keys).toEqual({ party: ['445', '447'], box: ['398', '396', '447', '387'] });
  await drag(page, box(0), pc.getByRole('button', { name: '다음 박스' }));
  await expect.poll(async () => (await region(page)).boxes[1][0]?.key).toBe('398');
  await drag(page, box(1), pc.getByRole('button', { name: '이전 박스' }));
  await expect.poll(async () => (await region(page)).boxes[17][0]?.key).toBe('396');
  // The name plate takes a party Pokémon into the open box.
  await drag(page, party(1), pc.locator('.pk-pcx-title'));
  await expect.poll(async () => (await region(page)).boxes[0][0]?.isEgg).toBe(true);
  await tool('boxes').click();
  await expect(tool('boxes')).toHaveText('박스 목록');
  await expect(pc.locator('.pk-pcx-boxcell')).toHaveCount(18);
  await shot(page, 'pc-boxes');
  await drag(page, box(3), pc.locator('.pk-pcx-boxcell[data-pk-box="4"]'));
  await expect.poll(async () => (await region(page)).boxes[4][0]?.key).toBe('387');
});

test('지닌 물건 정리: 건네기, 옮기기·맞바꾸기, 빼기를 끌기와 누르기로 하고 저장된다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  const { pc, tool, box, party, bag } = parts(page);
  const items = async () => {
    const rs = await region(page);
    return [rs.party[0].heldItem, rs.party[1].heldItem, rs.boxes[0][0].heldItem, rs.boxes[0][1].heldItem].map((v) => v || null);
  };
  await tool('items').click();
  await expect(bag('potion')).toBeVisible();
  const faded = (slot) => slot.locator('.pk-pcx-icon').evaluate((el) => Number(getComputedStyle(el).opacity));
  expect(await faded(box(0))).toBeLessThan(0.6);
  expect(await faded(box(1))).toBe(1);

  // Drag: bag → Pokémon, Pokémon → empty-handed Pokémon, exchange, Pokémon → bag.
  await drag(page, bag('oran-berry'), box(0));
  await expect.poll(items).toEqual(['leftovers', null, 'oran-berry', 'sitrus-berry']);
  expect((await region(page)).bag['oran-berry']).toBe(1);
  await drag(page, party(0), party(1));
  await expect.poll(items).toEqual([null, 'leftovers', 'oran-berry', 'sitrus-berry']);
  await drag(page, party(1), box(1));
  await expect.poll(items).toEqual([null, 'sitrus-berry', 'oran-berry', 'leftovers']);
  await drag(page, box(1), pc.locator('.pk-pcx-items'));
  await expect.poll(items).toEqual([null, 'sitrus-berry', 'oran-berry', null]);
  await expect(bag('leftovers')).toBeVisible();
  // The Pokémon themselves stay where they were.
  expect((await region(page)).party.map((m) => m.key)).toEqual(['445', '398', '447']);

  // Tap: item, then where it goes.
  await bag('charcoal').click();
  await expect(tool('item-msg')).toHaveText('목탄을 어디로 옮길까요?');
  await party(0).click();
  await expect.poll(items).toEqual(['charcoal', 'sitrus-berry', 'oran-berry', null]);
  await box(0).click();
  await box(1).click();
  await expect.poll(items).toEqual(['charcoal', 'sitrus-berry', null, 'oran-berry']);
  await party(1).click();
  await tool('item-store').click();
  await expect.poll(items).toEqual(['charcoal', null, null, 'oran-berry']);
  expect((await region(page)).bag['sitrus-berry']).toBe(1);

  // An egg refuses, by drag and by tap, and nothing is lost.
  await drag(page, party(0), party(2));
  await expect(pc.locator('.pk-notice')).toContainText('알에는 도구를 지니게 할 수 없어요.');
  await bag('sitrus-berry').click();
  await box(2).click();
  await expect(pc.locator('.pk-notice')).toContainText('알에는');
  expect(await items()).toEqual(['charcoal', null, null, 'oran-berry']);
  expect((await region(page)).bag['sitrus-berry']).toBe(1);
  // Escape drops the picked-up item before it leaves the mode.
  await page.keyboard.press('Escape');
  await expect(tool('item-msg')).toHaveText('옮길 도구를 골라 주세요.');
  await expect(pc.locator('.pk-pcx-modal')).toHaveAttribute('data-pk-pc-tool-mode', 'items');
  await shot(page, 'pc-items-after');
  await expect.poll(() => saved(page)).toContain('"heldItem":"charcoal"');
});

test('지닌 포켓몬: 여는 버튼 없이 박스 옆에 늘 보이고, 2×3이 엇갈리며, 빈 칸으로 끌어 넣는다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  const { pc, panel, tool, box, party, bag } = parts(page);
  await expect(pc.locator('[data-pk-pc="party"], [data-pk-pc="party-close"]')).toHaveCount(0);
  await expect(pc.locator('.pk-pcx-party')).toContainText('3 / 6');
  await expect(party(5)).toBeVisible();
  // An empty place of the party takes a Pokémon at the end.
  await drag(page, box(0), party(3));
  await expect.poll(async () => (await region(page)).party.map((m) => m.key)).toEqual(['445', '398', '447', '387']);
  const seats = await pc.locator('.pk-pcx-pslot').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)]; }));
  expect(new Set(seats.map(([x]) => x)).size).toBe(2);
  for (const row of [0, 2, 4]) {
    expect(seats[row + 1][1] - seats[row][1]).toBe(16);
    expect(seats[row + 1][0]).toBeGreaterThan(seats[row][0]);
  }
  const grid = await pc.locator('.pk-pcx-grid').boundingBox();
  expect((await pc.locator('.pk-pcx-party').boundingBox()).x).toBeGreaterThan(grid.x + grid.width);
  await shot(page, 'pc-party');
  await drag(page, box(1), party(5));
  await expect.poll(async () => (await region(page)).party.at(-1).key).toBe('396');
  // A full party takes nobody from the menu.
  await page.evaluate(async () => {
    const save = window.__pkDebug.getState();
    save.regions.sinnoh.party.push(structuredClone(save.regions.sinnoh.party[0]));
    save.regions.sinnoh.boxes[0][5] = structuredClone(save.regions.sinnoh.party[1]);
    await window.__pkDebug.setState(save);
  });
  if (!(await pc.isVisible())) await page.locator('[data-menu="pc"]').first().click();
  await box(5).click();
  await expect(pc.locator('[data-pk-pc-menu="withdraw"]')).toBeDisabled();
  await expect(pc.locator('[data-pk-pc-menu="withdraw"]')).toHaveText('파티가 가득 찼어요');
  await page.keyboard.press('Escape');
  expect((await region(page)).party).toHaveLength(6);
  await tool('items').click();
  await drag(page, bag('charcoal'), party(1));
  await expect.poll(async () => (await region(page)).party[1].heldItem).toBe('charcoal');
  await expect(panel).toHaveAttribute('data-pk-pc-tool-mode', 'items');
});

test('메뉴 창: 방향키로 고르고, 바깥을 누르거나 Escape로 한 단계씩 닫히며, 도구를 바꿀 때 한 번 묻는다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  const { pc, tool, box, menu, pick } = parts(page);
  const at = async () => { const mon = (await region(page)).boxes[0][1]; return [mon.heldItem, (await region(page)).bag['sitrus-berry'] || 0]; };
  await box(1).click();
  await expect(pick('lift')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(pick('detail')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(pick('cancel')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(menu).toHaveCount(0);
  await expect(box(1)).toBeFocused();
  await box(1).click();
  await pc.locator('.pk-pcx-title').click({ position: { x: 4, y: 4 } });
  await expect(menu).toHaveCount(0);
  // Each step back closes one window.
  await box(1).click();
  await pick('give-item').click();
  await expect(menu.locator('.pk-ptp-cmd')).toHaveText(['가방에 넣는다', /목탄/, /오랭열매/, /상처약/, '그만두다']);
  await menu.locator('[data-pk-pc-give="potion"]').click();
  await expect(menu).toContainText('찌르꼬는 이미 자뭉열매를 지니고 있어요. 상처약으로 바꿀까요?');
  await page.keyboard.press('Escape');
  await expect(pick('give-item')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(pc).toBeVisible();
  expect(await at()).toEqual(['sitrus-berry', 0]);
  await box(1).click();
  await pick('give-item').click();
  await menu.locator('[data-pk-pc-give="potion"]').click();
  await pc.locator('[data-pk-swap="yes"]').click();
  await expect.poll(at).toEqual(['potion', 1]);
  // 정렬 is the same window, over its button.
  await tool('sort').click();
  await expect(menu).toBeVisible();
  const [pop, key] = [await menu.boundingBox(), await tool('sort').boundingBox()];
  expect(pop.y + pop.height).toBeLessThanOrEqual(key.y);
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(pc).toBeVisible();
});

test('메뉴: 일곱 동작, 이동한다로 집어 놓기, 마킹, 이름, 정렬, 검색, 다중 선택', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  const { pc, tool, box, party, menu, pick } = parts(page);
  const slots = async (i) => (await region(page)).boxes[i].map((m) => m?.key || null);
  const before = await pc.locator('.pk-pcx-grid').boundingBox();
  await box(1).click();
  await expect(menu.locator('.pk-ptp-cmd')).toHaveText(['이동한다', '능력치를 본다', '파티로 데려온다', '지닌 물건', '별명 바꾸기', '마킹', '놓아준다', '그만두다']);
  expect(await pc.locator('.pk-pcx-grid').boundingBox()).toEqual(before);
  await shot(page, 'pc-menu');
  // The same slot closes the menu, 그만두다 and Escape as well.
  await box(1).click();
  await expect(menu).toBeHidden();
  await box(1).click();
  await pick('cancel').click();
  await expect(menu).toBeHidden();

  // 이동한다: lifted → another page → empty place; Escape and 그만두다 put it back.
  await box(0).click();
  await pick('lift').click();
  await expect(box(0)).toHaveClass(/is-lifted/);
  await expect(pc.locator('.pk-pcx-holdicon')).toBeVisible();
  await expect(tool('hold-msg')).toHaveText('모부기를 어디로 옮길까요?');
  await page.keyboard.press('Escape');
  await expect(pc.locator('.is-lifted')).toHaveCount(0);
  await box(0).click();
  await pick('lift').click();
  await tool('hold-cancel').click();
  await expect(tool('hold-msg')).toHaveCount(0);
  await box(0).click();
  await pick('lift').click();
  await pc.getByRole('button', { name: '다음 박스' }).click();
  await expect(tool('hold-msg')).toBeVisible();
  await box(7).hover();
  await shot(page, 'pc-lift');
  await box(7).click();
  await expect.poll(async () => (await slots(1))[7]).toBe('387');
  await expect(tool('hold-msg')).toHaveCount(0);
  expect((await slots(0))[0]).toBe(null);
  // Exchange with a party member.
  await box(7).click();
  await pick('lift').click();
  await party(1).click();
  await expect.poll(async () => [(await region(page)).party[1].key, (await slots(1))[7]]).toEqual(['387', '398']);

  // 마킹 from the menu shows up in the preview too.
  await box(7).click();
  await pick('mark').click();
  await menu.locator('[data-pk-pc-mark="4"]').click();
  await expect.poll(async () => (await region(page)).boxes[1][7].markings[4]).toBe(true);
  await expect(pc.locator('.pk-pcx-card [data-pk-pc-mark="4"]')).toHaveAttribute('aria-pressed', 'true');
  await pick('back').click();
  await pick('give-item').click();
  await menu.locator('[data-pk-pc-give="charcoal"]').click();
  await expect.poll(async () => (await region(page)).boxes[1][7].heldItem).toBe('charcoal');
  await box(7).click();
  await pick('detail').click();
  await expect(pc.locator('.pk-pcx-layer')).toContainText('개체값 (IV)');
  await page.keyboard.press('Escape');

  await tool('rename').click();
  // High enough for a thumb, and inside the window of the title.
  const [field, title] = await Promise.all([tool('rename-input').boundingBox(), page.locator('.pk-pcx-title').first().boundingBox()]);
  expect(field.height).toBeGreaterThanOrEqual(39.5);
  expect([field.y >= title.y - 0.5, field.y + field.height <= title.y + title.height + 0.5]).toEqual([true, true]);
  await tool('rename-input').fill('바람 박스');
  await tool('rename-input').press('Enter');
  await expect(tool('rename')).toHaveText('바람 박스');
  await expect.poll(async () => (await region(page)).boxMeta[1].name).toBe('바람 박스');

  await pc.getByRole('button', { name: '이전 박스' }).click();
  await tool('sort').click();
  await pc.locator('[data-pk-pc-sort="level"]').click();
  await expect.poll(async () => (await slots(0)).slice(0, 3)).toEqual(['396', '447', null]);
  await tool('filter').click();
  await tool('search').fill('찌르호크');
  await expect(tool('found')).toContainText('1마리');
  await tool('found').click();
  await expect(tool('rename')).toHaveText('바람 박스');
  await expect(box(7)).toHaveClass(/is-match/);
  await pc.locator('[data-pk-pc-filter="reset"]').click();
  await tool('filter').click();
  await pc.getByRole('button', { name: '이전 박스' }).click();
  await tool('multi').click();
  await box(0).click();
  await box(1).click();
  await expect(menu).toBeHidden();
  await shot(page, 'pc-multi');
  await tool('multi-target').selectOption('2');
  await tool('multi-move').click();
  await expect.poll(async () => (await slots(2)).slice(0, 2)).toEqual(['396', '447']);
});

test('박스에 맡긴다: 연 박스가 가득 차면 자리가 있는 다음 박스로 가고 어디인지 말한다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  const { pc, party, pick } = parts(page);
  const notice = pc.locator('.pk-notice.is-on');
  const fill = async (count) => {
    await page.evaluate(async (n) => {
      const save = window.__pkDebug.getState();
      const { boxes } = save.regions.sinnoh;
      const seed = boxes[0][0];
      for (let b = 0; b < n; b += 1) boxes[b] = boxes[b].map((mon, i) => mon || { ...structuredClone(seed), uid: `full_${b}_${i}` });
      await window.__pkDebug.setState(save);
    }, count);
    if (!(await pc.isVisible())) await page.locator('[data-menu="pc"]').first().click();
  };
  await fill(2);
  await party(1).click();
  await pick('deposit').click();
  await expect(notice).toHaveText('박스 1이 가득 차 찌르호크를 박스 3에 맡겼어요.');
  await expect.poll(async () => (await region(page)).boxes[2][0]?.key).toBe('398');
  expect((await region(page)).party.map((m) => m.key)).toEqual(['445', '447']);
  // No room anywhere: it stays.
  await fill(18);
  await party(1).click();
  await pick('deposit').click();
  await expect(notice).toHaveText('박스가 모두 가득 찼어요.');
  expect((await region(page)).party.map((m) => m.key)).toEqual(['445', '447']);
});

test('놓아준다는 두 번 묻고, 싸울 수 있는 마지막 포켓몬은 파티를 떠나지 못한다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 900, height: 700 });
  await open(page);
  const { pc, tool, box, party, pick } = parts(page);
  await box(1).click();
  await pick('release').click();
  const ask = pc.getByRole('alertdialog');
  await tool('release-next').click();
  await expect(ask).toContainText('정말로 놓아줄까요?');
  await tool('release-cancel').click();
  expect((await region(page)).boxes[0][1].key).toBe('396');
  await box(1).click();
  await pick('release').click();
  await tool('release-next').click();
  await tool('release-confirm').click();
  await expect.poll(async () => (await region(page)).boxes[0][1]).toBe(null);
  // 찌르호크 leaves; then only 한카리아스 and the egg are left.
  await party(1).click();
  await pick('deposit').click();
  await expect.poll(async () => (await region(page)).party.length).toBe(2);
  const stays = async () => {
    await expect(pc.locator('.pk-notice.is-on')).toContainText('싸울 수 있는 포켓몬');
    expect((await region(page)).party.map((m) => m.key)).toEqual(['445', '447']);
  };
  await party(0).click();
  await pick('release').click();
  await expect(ask).toHaveCount(0);
  await stays();
  await drag(page, party(0), box(9));
  await stays();
  await drag(page, party(0), box(2)); // an egg in exchange cannot fight either
  await stays();
  await drag(page, box(0), party(0));
  await expect.poll(async () => (await region(page)).party[0].key).toMatch(/387|398/);
});

for (const [width, height] of [[420, 860], [390, 844], [360, 640], [320, 640]]) {
  test(`폰 ${width}: 넘침 0, 박스가 첫 화면에, 손가락으로 끌어 옮기기`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: true });
    const page = await context.newPage();
    await open(page);
    const { pc, tool, box, party, bag } = parts(page);
    const cdp = await context.newCDPSession(page);
    const touchDrag = async (a, b) => {
      const point = (x, y) => [{ x, y }];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(...a) });
      for (let i = 1; i <= 10; i++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(a[0] + ((b[0] - a[0]) * i) / 10, a[1] + ((b[1] - a[1]) * i) / 10) });
        await page.waitForTimeout(16);
      }
      // The finger rests before it lifts: after a flick, Chrome on Linux drops the next tap.
      await page.waitForTimeout(150);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    const noOverflow = async (label) => {
      const over = await pc.evaluate((root) => [document.documentElement.scrollWidth - innerWidth, ...[...root.querySelectorAll('.pk-modal-body, .pk-pcx, .pk-pcx-top, .pk-pcx-over, .pk-pcx-grid, .pk-pcx-card, .pk-pcx-party, .pk-pcx-tools, .pk-pcx-items')].map((n) => n.scrollWidth - n.clientWidth)]);
      expect(Math.max(...over), label).toBeLessThanOrEqual(0);
    };
    await noOverflow('move');
    const cell = await box(0).boundingBox();
    expect(cell.width).toBeGreaterThanOrEqual(44);
    const last = await box(29).boundingBox();
    expect(last.height).toBeGreaterThanOrEqual(43);
    expect(last.y + last.height).toBeLessThan(height);
    await shot(page, `pc-phone-${width}`);

    const top = () => pc.locator('.pk-modal-body').evaluate((el) => el.scrollTop);
    // The whole party stands under the box on the first screen.
    const seat = await party(0).boundingBox();
    expect(seat.y).toBeGreaterThan(last.y + last.height);
    const lowest = await party(5).boundingBox();
    expect(lowest.y + lowest.height).toBeLessThan(height - 8);
    await touchDrag(await center(box(0)), await center(party(1)));
    await expect.poll(async () => (await region(page)).party[1].key).toBe('387');
    expect(await top()).toBe(0);

    // The message about the drag lies on the title bar and lets taps through, however wide its text is.
    const note = pc.locator('.pk-pcx-modal > .pk-notice');
    await note.evaluate((el) => { el.style.width = '100%'; });
    await expect(note).toHaveClass(/is-on/);
    await page.evaluate(() => {
      window.__touch = [];
      for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'click']) document.addEventListener(type, (e) => window.__touch.push(`${type}:${e.target.dataset?.pkPc || e.target.className}`), true);
    });
    await tool('items').tap();
    await expect.poll(() => page.evaluate(() => window.__touch.join(' '))).toContain('click:items');
    await expect(note).toHaveClass(/is-on/);
    await note.evaluate((el) => { el.style.width = ''; });
    await expect(pc.locator('.pk-pcx-modal')).toHaveAttribute('data-pk-pc-tool-mode', 'items');
    await noOverflow('items');
    // Box, bag and party are on screen together even in the lowest window.
    const view = await pc.locator('.pk-modal-body').boundingBox();
    expect((await box(0).boundingBox()).y).toBeGreaterThanOrEqual(view.y);
    const lastSeat = await party(5).boundingBox();
    expect(lastSeat.y + lastSeat.height).toBeLessThanOrEqual(view.y + view.height);
    await touchDrag(await center(bag('oran-berry')), await center(party(1)));
    await expect.poll(async () => (await region(page)).party[1].heldItem).toBe('oran-berry');
    await bag('charcoal').tap();
    await box(0).tap();
    await expect.poll(async () => (await region(page)).boxes[0][0].heldItem).toBe('charcoal');
    await shot(page, `pc-phone-items-${width}`);
    await tool('multi').tap();
    await noOverflow('multi');
    await tool('multi').tap();
    await tool('filter').tap();
    await noOverflow('search');
    await tool('filter').tap();
    await box(1).tap();
    const pop = await pc.locator('.pk-ptp-menu').boundingBox();
    expect(pop.x).toBeGreaterThanOrEqual(0);
    expect(pop.x + pop.width).toBeLessThanOrEqual(width);
    expect(pop.y + pop.height).toBeLessThanOrEqual(height);
    await shot(page, `pc-phone-menu-${width}`);
    await pc.locator('[data-pk-pc-menu="cancel"]').tap();
    await tool('boxes').tap();
    await noOverflow('boxes');
    await pc.locator('[data-pk-pc-mode="bank"]').tap();
    await noOverflow('bank');
    await context.close();
  });
}

for (const width of [320, 390, 514]) {
  test(`좁은 창 ${width}: 알림은 제목 칸만 통째로 덮고, 위쪽 탭과 ×는 가리지 않는다`, async ({ page }) => {
    // 514px: the study pane beside a card, in a wide browser window.
    const pane = width === 514;
    await page.setViewportSize(pane ? { width: 1440, height: 900 } : { width, height: 844 });
    await open(page);
    if (pane) {
      await page.keyboard.press('Escape');
      await setPane(page, width);
      await page.locator('[data-menu="pc"]').first().click();
    }
    const { pc, panel, tool, bag, box } = parts(page);
    await tool('items').click();
    await bag('charcoal').click();
    await box(2).click();
    const note = panel.locator('> .pk-notice');
    await expect(note).toHaveClass(/is-on/);
    await expect(note).toContainText('알에는 도구를 지니게 할 수 없어요.');
    await expect.poll(() => note.evaluate((n) => n.getAnimations().length)).toBe(0);
    await shot(page, `pc-notice-${width}`);
    expect(await pc.evaluate((root) => {
      const [at, title, close, body] = ['.pk-pcx-modal > .pk-notice', '.pk-modal-title', '.pk-close-btn', '.pk-modal-body'].map((s) => root.querySelector(s).getBoundingClientRect());
      return { body: at.bottom <= body.top + 0.5, title: at.left <= title.left && at.right >= title.right && at.top <= title.top && at.bottom >= title.bottom, close: at.right <= close.left };
    })).toEqual({ body: true, title: true, close: true });
  });
}

test('낮은 폰의 지닌 물건 정리: 맨 아래 단추 다섯 개가 테두리까지 창 안에 있고, 박스 칸은 40px보다 작아지지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page);
  const { panel, tool, box } = parts(page);
  await tool('items').click();
  for (const [width, height] of [[320, 640], [360, 640], [340, 700], [412, 700], [390, 844]]) {
    await page.setViewportSize({ width, height });
    const room = await panel.evaluate((n) => {
      const body = n.querySelector('.pk-modal-body');
      body.scrollTop = 0;
      return Math.min(...[...n.querySelectorAll('.pk-pcx-key')].map((key) => body.getBoundingClientRect().bottom - key.getBoundingClientRect().bottom));
    });
    await expect(panel.locator('.pk-pcx-key')).toHaveCount(5);
    expect(room, `${width}×${height}`).toBeGreaterThanOrEqual(4);
    const cell = await box(0).boundingBox();
    expect(Math.min(cell.width, cell.height), `${width}×${height}`).toBeGreaterThanOrEqual(40);
    if (height === 640) await shot(page, `pc-items-low-${width}`);
  }
});

test('폰: 가방 도구 줄은 옆으로 밀면 넘어가고 도구가 집히지 않는다', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const page = await context.newPage();
  await open(page, { bag: { 'oran-berry': 2, 'sitrus-berry': 1, charcoal: 1, leftovers: 1, 'expert-belt': 1, 'mystic-water': 1, magnet: 1, 'lum-berry': 3 } });
  const { pc, tool } = parts(page);
  await tool('items').tap();
  const strip = pc.locator('.pk-pcx-items .pk-pcx-bag');
  const [x, y] = await center(strip);
  const cdp = await context.newCDPSession(page);
  await page.evaluate(() => {
    window.__ghosts = 0;
    new MutationObserver((list) => list.forEach((m) => m.addedNodes.forEach((n) => { if (n.classList?.contains('pk-drag-ghost')) window.__ghosts += 1; })))
      .observe(document.body, { childList: true, subtree: true });
  });
  await page.evaluate(() => {
    window.__touch = [];
    for (const type of ['pointerdown', 'pointermove', 'pointercancel', 'pointerup']) {
      document.addEventListener(type, (e) => window.__touch.push(`${type}@${Math.round(e.timeStamp)}:${Math.round(e.clientX)}`), true);
    }
  });
  // Real touch points: the browser itself decides that this is a scroll (it then sends `pointercancel`).
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= 10; i += 1) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - i * 16, y }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const seen = await page.evaluate(() => window.__touch.join(' '));
  expect(seen).toContain('pointercancel');
  await expect.poll(() => strip.evaluate((el) => el.scrollLeft), { message: seen }).toBeGreaterThan(80);
  expect(await page.evaluate(() => window.__ghosts)).toBe(0);
  await context.close();
});

for (const [width, height] of [[1280, 800], [390, 844]]) {
  test(`별명 바꾸기(${width}): 메뉴에서 바로, 3 P를 내고, 상세·목록·저장이 함께 바뀐다`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    const { pc, box, party, pick } = parts(page);
    await box(2).click();
    await expect(pick('cancel')).toBeVisible();
    await expect(pick('nickname')).toHaveCount(0); // an egg has no name yet
    await pick('cancel').click();
    await box(0).click();
    await pick('nickname').click();
    const layer = page.locator('.pk-pkd-layer');
    const input = layer.locator('[data-pk-name="input"]');
    await expect(input).toBeFocused();
    await expect(input).toHaveValue('모부기');
    await expect(layer.locator('[data-pk-name="save"]')).toHaveText('바꾼다 · 3 P');
    await expect(layer.locator('[data-pk-name="reset"]')).toBeDisabled();
    await shot(page, `pc-nickname-${width}`);
    await input.fill('새싹이');
    // The Enter that ends the composing of a letter is no answer.
    await input.evaluate((n) => n.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, isComposing: true })));
    expect((await region(page)).boxes[0][0].nickname).toBe('모부기');
    await input.press('Enter');
    await expect(layer.locator('.pk-modal-title')).toHaveText('새싹이');
    await expect(layer.locator('.pk-notice.is-on')).toContainText('새싹이라고 불러요');
    await expect(input).toHaveCount(0);
    expect(await saved(page)).toContain('새싹이');
    expect((await region(page)).pointsSpent).toBe(3);
    await page.keyboard.press('Escape');
    await expect(layer).toHaveCount(0);
    await expect(pc.locator('.pk-pcx-monname')).toHaveText('새싹이');

    // One of the party, from its page, and back to its own name.
    await party(0).click();
    await pick('detail').click();
    await expect(layer.locator('.pk-modal-title')).toHaveText('한카리아스');
    await layer.locator('[data-pk-detail="rename"]').click();
    await input.fill('  용  대장  ');
    await layer.locator('[data-pk-name="save"]').click();
    await expect(layer.locator('.pk-modal-title')).toHaveText('용 대장');
    await layer.locator('[data-pk-detail="rename"]').click();
    await layer.locator('[data-pk-name="reset"]').click();
    await expect(layer.locator('.pk-modal-title')).toHaveText('한카리아스');
    expect(await region(page)).toMatchObject({ pointsSpent: 9, party: [{ nickname: '한카리아스' }, {}, {}] });
  });
}

test('곤충채집 대회 중: 참가한 포켓몬은 놓아줄 수 없고, 여러 마리에 섞이면 묻지도 않고 모두 거절한다', async ({ page }) => {
  const { errors, at, region: johto } = await openJohto(page);
  await at('jh05_national_park', { party: [['157', 40], ['152', 5], ['10', 5]] });
  await patchState(page, async (save) => {
    const { joinContest } = await import('/v2/games/pokemon/engine/bug_contest.mjs');
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const db = window.__pkDebug.getDb();
    const rs = save.regions.johto;
    rs.boxes[0][0] = createMon(db, '179', 5);
    rs.boxes[0][2] = createMon(db, '16', 5);
    if (!joinContest(db, db.facilities.bugContest, rs).ok) throw new Error('the contest did not start');
  });
  const { pc, tool, box, party, pick } = parts(page);
  const owned = async () => { const rs = await johto(); return [rs.party.map((m) => m.uid), rs.boxes[0].map((m) => m?.uid ?? null)]; };
  const refused = async (was) => {
    await expect(pc.locator('.pk-notice.is-on')).toHaveText('곤충채집 대회에 참가 중인 포켓몬이에요.');
    await expect(pc.getByRole('alertdialog')).toHaveCount(0);
    expect(await owned()).toEqual(was);
  };
  // Alone, out of the party.
  await page.evaluate(() => window.__pkDebug.openMenu('pc'));
  const was = await owned();
  await party(0).click();
  await pick('release').click();
  await refused(was);

  // Several at once are picked in the boxes only. An entrant in there (a save from before the PC held it back) ends the contest as soon as the
  // game draws its board, so the window of the PC is put up on such a save by itself.
  await page.evaluate(async () => {
    const { renderPCBox } = await import('/v2/games/pokemon/ui/pt_pc.mjs');
    const save = window.__pkDebug.getState();
    const rs = save.regions.johto;
    rs.boxes[0][1] = rs.party.shift();
    window.__alone = rs;
    window.__changed = 0;
    document.querySelector('[data-pk-modal="pc-box"]').replaceWith(renderPCBox(window.__pkDebug.getDb(), rs, save, { onChange: () => { window.__changed += 1; } }));
  });
  const alone = () => page.evaluate(() => [window.__alone.party.map((m) => m.uid), window.__alone.boxes[0].slice(0, 3).map((m) => m?.uid), window.__alone.bugContest.run.leadUid, window.__changed]);
  const kept = await alone();
  expect([kept[1][1], kept[1].filter(Boolean).length, kept[3]]).toEqual([kept[2], 3, 0]);
  await tool('multi').click();
  for (const i of [0, 1, 2]) await box(i).click();
  await expect(pc.locator('.pk-pcx-multi-n')).toHaveText('3마리 골랐어요');
  await tool('multi-release').click();
  await refused(was);
  expect(await alone()).toEqual(kept);
  // Without the entrant the same button asks as ever.
  await box(1).click();
  await tool('multi-release').click();
  await expect(pc.getByRole('alertdialog')).toContainText('2마리');
  expect(errors).toEqual([]);
});

test('모든 박스 정렬: 잃거나 겹치는 포켓몬 없이 앞에서부터 채우고, 알은 맨 뒤에 있던 차례로 남는다', () => {
  const rs = createEmptyRegionState('sinnoh');
  let n = 0;
  for (const [b, i] of [[17, 29], [3, 4], [0, 7], [9, 0]]) rs.boxes[b][i] = { uid: `e${n += 1}`, key: String(n), level: 1, isEgg: true };
  for (let i = 0; i < 65; i += 1) rs.boxes[(i * 7) % 18][(i * 11) % 28 + 1] ??= { uid: `m${i}`, key: String(493 - i), level: 1 + (i % 9), nickname: `이름${i % 5}` };
  const uids = () => rs.boxes.flat().filter(Boolean).map((m) => m.uid);
  const before = uids().sort();
  rs.boxMeta[2].name = '내 박스';
  expect(sortAllBoxes(rs, 'nothing').ok).toBe(false);
  for (const mode of ['dex', 'level', 'name', 'type']) {
    expect(sortAllBoxes(rs, mode)).toMatchObject({ ok: true, count: before.length });
    expect(uids().sort()).toEqual(before);
    expect(rs.boxes.map((b) => b.length)).toEqual(Array(18).fill(30));
    const flat = rs.boxes.flat();
    expect(flat.slice(before.length).every((m) => m === null)).toBe(true);
    expect(flat.slice(before.length - 4, before.length).map((m) => m.uid)).toEqual(['e3', 'e2', 'e4', 'e1']);
  }
  sortAllBoxes(rs, 'level');
  const levels = rs.boxes.flat().filter((m) => m && !m.isEgg).map((m) => m.level);
  expect(levels).toEqual([...levels].sort((a, b) => b - a));
  expect(rs.boxMeta[2].name).toBe('내 박스');
  // One box: an Egg does not tell what is inside by its place either.
  rs.boxes[5] = [{ uid: 'egg', key: '1', isEgg: true }, { uid: 'a', key: '400', level: 3 }, ...Array(28).fill(null)];
  sortBox(rs, 5, 'dex');
  expect(rs.boxes[5].slice(0, 3).map((m) => m?.uid)).toEqual(['a', 'egg', undefined]);
});

test('도구 한꺼번에 빼기: 빈손은 지나치고, 가방에 정확히 그만큼 들어온다', () => {
  const rs = createEmptyRegionState('sinnoh');
  rs.bag = { leftovers: 1 };
  ['leftovers', null, 'charcoal', 'leftovers'].forEach((heldItem, i) => { rs.boxes[0][i] = { uid: `m${i}`, key: '396', heldItem }; });
  const locs = [0, 1, 2, 3, 9].map((slotIdx) => ({ area: 'box', boxIdx: 0, slotIdx }));
  expect(takeHeldItems(rs, locs).taken.map((t) => t.itemId)).toEqual(['leftovers', 'charcoal', 'leftovers']);
  expect(rs.bag).toEqual({ leftovers: 3, charcoal: 1 });
  expect(rs.boxes[0].slice(0, 4).map((m) => m.heldItem)).toEqual([null, null, null, null]);
  expect(takeHeldItems(rs, locs).ok).toBe(false);
  expect(rs.bag).toEqual({ leftovers: 3, charcoal: 1 });
});

for (const [width, height] of [[1280, 800], [700, 800], [390, 844], [320, 640]]) {
  test(`모든 박스 정렬과 도구 회수(${width}): 정렬을 되돌리고, 고른 포켓몬의 도구를 한 번에 가방에 넣는다`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await page.setViewportSize({ width, height });
    await open(page);
    await page.evaluate(async () => {
      const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
      const debug = window.__pkDebug;
      const save = debug.getState();
      const mk = (key, level, extra) => Object.assign(createMon(debug.getDb(), key, level, { shiny: false }), extra);
      const { boxes } = save.regions.sinnoh;
      boxes[4][9] = mk('25', 9, { heldItem: 'charcoal' });
      boxes[17][29] = mk('1', 30, { heldItem: 'leftovers' });
      await debug.setState(save);
    });
    if (!await page.locator('[data-pk-modal="pc-box"]').count()) await page.locator('[data-menu="pc"]').first().click();
    const { pc, tool, box, menu } = parts(page);
    const keys = async () => (await region(page)).boxes.map((b) => b.map((m) => m?.key || '').join()).join('/').replace(/,{2,}/g, ',');
    const first = async () => (await region(page)).boxes[0].slice(0, 6).map((m) => m?.key || null);
    const was = await keys();
    const by = (id) => menu.locator(`[data-pk-pc-sort="${id}"]`);
    await tool('sort').click();
    await expect(by('undo')).toHaveCount(0);
    await by('all').click();
    await expect(menu).toContainText('모든 박스를 앞에서부터 채워요.');
    await shot(page, `pc-sort-all-${width}`);
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    expect(await keys()).toBe(was);
    await tool('sort').click();
    await by('all').click();
    await by('dex').click();
    await expect.poll(first).toEqual(['1', '25', '387', '396', '447', null]);
    await expect(pc).toContainText('모든 박스를 도감순으로 정렬했어요.');
    await tool('sort').click();
    await shot(page, `pc-sort-undo-${width}`);
    await by('undo').click();
    await expect.poll(keys).toBe(was);
    await tool('sort').click();
    await expect(by('undo')).toHaveCount(0);
    await by('all').click();
    await by('dex').click();
    await expect.poll(first).toEqual(['1', '25', '387', '396', '447', null]);

    await tool('multi').click();
    await expect(tool('multi-take')).toBeDisabled();
    await box(2).click();
    await expect(tool('multi-take')).toBeDisabled(); // it holds nothing
    await tool('multi-all').click();
    await expect(tool('multi-all')).toBeFocused();
    await expect(tool('multi-take')).toBeEnabled();
    expect(await pc.locator('.pk-pcx-multi').evaluate((n) => {
      const r = n.getBoundingClientRect();
      return [...n.children].filter((c) => { const b = c.getBoundingClientRect(); return b.right > r.right + 0.5 || b.left < r.left - 0.5 || b.bottom > r.bottom + 0.5 || c.scrollWidth > c.clientWidth + 1; }).map((c) => c.textContent);
    })).toEqual([]);
    await shot(page, `pc-multi-take-${width}`);
    await tool('multi-take').click();
    await expect.poll(async () => (await region(page)).bag).toEqual({ 'oran-berry': 2, charcoal: 2, potion: 3, leftovers: 1, 'sitrus-berry': 1 });
    await expect(pc).toContainText('도구 3개를 가방에 넣었어요.');
    await expect(tool('multi-take')).toBeDisabled();
    await expect(pc.locator('.pk-pcx-multi-n')).toHaveText('5마리 골랐어요'); // still chosen
    await expect(tool('multi-all')).toBeFocused(); // the button pressed has nothing left to do
    // Something has moved since the sort: it can no longer be undone.
    await tool('multi-move').click();
    await page.keyboard.press('Escape');
    await tool('sort').click();
    await expect(by('undo')).toHaveCount(0);
    await expect.poll(async () => (await saved(page)).includes('"leftovers":1')).toBe(true);
    expect(errors).toEqual([]);
  });
}
