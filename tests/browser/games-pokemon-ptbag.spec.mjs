import { expect, test } from '@playwright/test';
import { pressAway } from './games-kit.mjs';

/** Mounts the game on route 203 with a full bag. `over` goes into the region. */
async function open(page, over = {}) {
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async (over) => {
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), {
      store: { key: 'dc-game:pokemon:ptbag-test', set() {} }, points: { balance: () => 50, spend: () => true },
    });
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const debug = window.__pkDebug;
    const db = debug.getDb();
    const save = debug.getState();
    save.currentRegion = 'sinnoh';
    const ids = db.story.stages.map((s) => s.id);
    const party = [createMon(db, '445', 60, { shiny: false }), createMon(db, '398', 50, { shiny: false }),
      Object.assign(createMon(db, '447', 1, { shiny: false }), { isEgg: true, eggStepsLeft: 900, eggStepsMax: 2560 })];
    party[0].heldItem = 'charcoal';
    party[1].hp = 10;
    Object.assign(save.regions.sinnoh, {
      started: true, starterSlug: 'turtwig', starterKey: '387', money: 90000, badges: ['1', '2'], stageId: 'ch02_route_203',
      completedStages: ids.slice(0, ids.indexOf('ch02_route_203') + 1),
      stageProgress: { dialogueIdx: 100, trainerIdx: 100, bossDone: true, rivalDone: true, afterDialogueIdx: 100 },
      bag: { potion: 3, 'poke-ball': 5, 'x-attack': 1, repel: 2, leftovers: 1, 'oran-berry': 2, 'explorer-kit': 1, 'jolly-mint': 1, 'tm-earthquake': 1 },
      party, ...over,
    });
    await debug.setState(save);
  }, over);
}
const region = (page) => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
const shot = async (page, name) => {
  if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/${name}.png` });
};
const overflow = (page) => page.evaluate(() => {
  const out = [];
  if (document.documentElement.scrollWidth > innerWidth) out.push('page');
  for (const node of document.querySelectorAll('.pk-bagx-win, .pk-bagx-win *, .pk-bagb, .pk-bagb *')) {
    const box = node.getBoundingClientRect();
    if (box.width && (box.right > innerWidth + 1 || box.left < -1)) out.push(node.className);
    if (box.width && /pk-bagx-list|pk-bagx-picker|pk-bagx-detail-body|pk-bag-list/.test(node.className) && node.scrollWidth > node.clientWidth) out.push(`${node.className} scroll`);
  }
  return out;
});

// Pocket → frame of the 8-pocket sheet (items, medicine, balls, TMs, berries, mail, battle items, key items).
const FRAMES = { all: 0, medicine: 1, balls: 2, battle: 6, held: 0, berries: 4, key: 7, tms: 3, hms: 3 };
const INSIDE = { all: 'item:potion', medicine: 'item:jolly-mint', balls: 'item:poke-ball', battle: 'item:x-attack', held: 'item:leftovers', berries: 'item:oran-berry', key: 'item:explorer-kit', tms: 'tm:earthquake', hms: 'hm:' };

for (const [gender, width, cell] of [['male', 1280, 192], ['female', 390, 128]]) {
  test(`가방 그림(${gender}, ${width}px): 주머니마다 빨간 표시가 맞는 칸으로 간다`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await open(page, { playerGender: gender });
    await page.locator('[data-menu="bag"]').click();
    const bag = page.locator('[data-pk-modal="bag"]');
    const sprite = bag.locator('.pk-bagx-sprite');
    await expect(sprite).toHaveCSS('background-image', new RegExp(`bag_sprite_${gender}\\.png`));
    await expect(sprite).toHaveCSS('background-size', `${cell}px ${cell * 8}px`);
    await expect(sprite).toHaveCSS('image-rendering', 'pixelated');
    await expect(bag.locator('[data-pk-bag-tab]')).toHaveCount(9);
    for (const [pocket, frame] of Object.entries(FRAMES)) {
      const tab = bag.locator(`[data-pk-bag-tab="${pocket}"]`);
      await tab.click();
      await expect(tab).toHaveAttribute('aria-pressed', 'true');
      await expect(bag.locator('.pk-bagx-pocketname')).toHaveText(await tab.getAttribute('aria-label'));
      await expect(sprite).toHaveCSS('background-position', new RegExp(`^0px (${frame ? `-${frame * cell}` : '-?0'})px$`));
      await expect(bag.locator(`[data-pk-bag-peek^="${INSIDE[pocket]}"]`).first()).toBeVisible();
      await expect(bag.locator('.pk-bagx-row.is-peek')).toHaveCount(1);
    }
    // The red mark itself: the marked pixels of two pockets are not in the same place.
    const marks = await page.evaluate(async (gender) => {
      const img = new Image();
      img.src = `/v2/games/pokemon/assets/ui/bag/bag_sprite_${gender}.png`;
      await img.decode();
      const canvas = Object.assign(document.createElement('canvas'), { width: 64, height: 512 });
      const g = canvas.getContext('2d');
      g.drawImage(img, 0, 0);
      return Array.from({ length: 8 }, (_, frame) => {
        const px = g.getImageData(0, frame * 64, 64, 64).data;
        let [n, x, y] = [0, 0, 0];
        for (let i = 0; i < px.length; i += 4) {
          if (px[i + 3] && px[i] > 220 && px[i + 1] < 170 && px[i + 2] < 170) { n += 1; x += (i / 4) % 64; y += Math.floor(i / 256); }
        }
        return [n, `${Math.round(x / n)},${Math.round(y / n)}`];
      });
    }, gender);
    expect(marks.every(([n]) => n > 40)).toBe(true);
    expect(new Set(marks.map(([, at]) => at)).size).toBe(8);
    // The dial walks through the pockets and wraps around.
    await bag.getByRole('button', { name: '다음 주머니' }).click();
    await expect(bag.locator('.pk-bagx-pocketname')).toHaveText('전체');
    await bag.getByRole('button', { name: '이전 주머니' }).click();
    await expect(bag.locator('.pk-bagx-pocketname')).toHaveText('비전머신');
    await shot(page, `ptbag-${gender}`);
  });
}

test('가방 검색: 어느 주머니에서든 가방 전체에서 찾고, 전체 칸은 글자, 도구 칸은 주머니 그림이다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  await page.locator('[data-menu="bag"]').click();
  const bag = page.locator('[data-pk-modal="bag"]');
  const tab = (id) => bag.locator(`[data-pk-bag-tab="${id}"]`);
  await expect(tab('all')).toHaveText('전체');
  await expect(tab('held').locator('.pk-bagx-ico')).toHaveCSS('background-position', '0px 0px');
  expect(new Set(await bag.locator('.pk-bagx-tabs .pk-bagx-ico').evaluateAll((all) => all.map((n) => n.style.backgroundPosition))).size).toBe(8);

  const box = bag.locator('[data-pk-bag-search]');
  const names = bag.locator('.pk-bagx-name');
  const name = bag.locator('.pk-bagx-pocketname');
  // From another pocket: the whole bag, and the box keeps the focus while typing.
  await tab('berries').click();
  await box.click();
  await page.keyboard.type('볼');
  await expect(names).toHaveText(['몬스터볼']);
  await expect(name).toHaveText('전체');
  await expect(box).toBeFocused();
  await expect(bag.locator('.pk-bagx-detail')).toContainText('몬스터볼');
  // Spaces do not matter; machines are found by the name of their move.
  await box.fill('상 처');
  await expect(names).toHaveText(['상처약']);
  await box.fill('지진');
  await expect(bag.locator('[data-pk-bag-peek="tm:earthquake"]')).toBeVisible();
  await expect(names).toHaveCount(1);
  await shot(page, 'ptbag-search');
  await box.fill('없는도구');
  await expect(bag.locator('.pk-bagx-list')).toContainText('그런 이름의 도구는 가방에 없어요.');
  // What was found is used like anything else.
  await box.fill('상처약');
  await bag.locator('[data-pk-bag-peek="item:potion"]').click();
  await page.locator('[data-pk-bag-act="use"]').click();
  await expect(bag.locator('.pk-bagx-picker')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(names).toHaveText(['상처약']);
  // Another pocket empties the box; so does clearing it.
  await tab('all').click();
  await expect(box).toHaveValue('');
  await expect.poll(() => names.count()).toBeGreaterThan(5);
  await box.fill('볼');
  await tab('medicine').click();
  await expect(box).toHaveValue('');
  await expect(name).toHaveText('회복');
});

test('가방 그림은 보이는 줄만 받는다: 다 가진 가방을 열어도 몇십 개, 내리면 그 줄의 그림이 나온다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  const total = await page.evaluate(async () => {
    const debug = window.__pkDebug;
    const save = debug.getState();
    const withIcon = Object.values(debug.getDb().items).filter((it) => it?.icon && it.slug);
    for (const it of withIcon) save.regions.sinnoh.bag[it.slug] = 5;
    await debug.setState(save);
    return withIcon.length;
  });
  const asked = new Set();
  page.on('request', (req) => { if (/\/assets\/items\//.test(req.url())) asked.add(req.url()); });
  await page.locator('[data-menu="bag"]').click();
  const list = page.locator('[data-pk-modal="bag"] .pk-bagx-list');
  /** The pictures of the rows in sight that are not there yet, and how many rows are in sight. */
  const inSight = () => list.evaluate((box) => {
    const frame = box.getBoundingClientRect();
    const imgs = [...box.querySelectorAll('.pk-bagx-rowicon img')].filter((img) => {
      const r = img.getBoundingClientRect();
      return r.bottom > frame.top && r.top < frame.bottom;
    });
    return { rows: imgs.length > 5, missing: imgs.filter((img) => !img.complete || !img.naturalWidth).length };
  });
  await expect.poll(inSight).toEqual({ rows: true, missing: 0 });
  await page.waitForLoadState('networkidle');
  expect(total).toBeGreaterThan(250);
  expect(asked.size, `${asked.size} / ${total}`).toBeLessThan(120);
  await shot(page, 'bag-lazy-top');
  for (const part of [0.5, 0.9]) {
    await list.evaluate((box, at) => { box.scrollTop = box.scrollHeight * at; }, part);
    await expect.poll(inSight).toEqual({ rows: true, missing: 0 });
  }
  await shot(page, 'bag-lazy-low');
});

test('가방에서 사용한다: 대상 고르기, 취소, Escape 단계 닫기, 최근 도구', async ({ page }) => {
  await open(page);
  await page.locator('[data-menu="bag"]').click();
  const bag = page.locator('[data-pk-modal="bag"]');
  const picker = bag.locator('.pk-bagx-picker');
  await bag.locator('[data-pk-bag-peek="item:poke-ball"]').click();
  await expect(bag.locator('.pk-ptp-cmd')).toHaveText(['건네준다', '그만두다']);
  await expect(bag.locator('.pk-bagx-detail')).toContainText('배틀용');
  await expect(bag.locator('.pk-bagx-detail button')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(bag.locator('.pk-ptp-menu')).toHaveCount(0);
  const use = async () => {
    await bag.locator('[data-pk-bag-peek="item:potion"]').click();
    await bag.locator('[data-pk-bag-act="use"]').click();
  };
  await bag.locator('[data-pk-bag-peek="item:potion"]').click();
  await expect(bag.locator('.pk-ptp-cmd')).toHaveText(['사용한다', '건네준다', '그만두다']);
  await bag.locator('[data-pk-bag-act="use"]').click();
  await expect(bag.locator('.pk-bagx-detail')).toContainText('상처약을 누구에게 사용할까요?');
  await expect(picker.locator('.pk-target-card')).toHaveCount(3);
  await expect(picker.locator('.pk-target-card').nth(0)).toBeDisabled();
  await expect(picker.locator('.pk-target-card').nth(2)).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(picker).toBeHidden();
  await expect(bag).toBeVisible();
  await use();
  await bag.getByRole('button', { name: '돌아가기' }).click();
  await expect(picker).toBeHidden();
  await use();
  await picker.locator('.pk-target-card').nth(1).click();
  await expect.poll(async () => (await region(page)).bag.potion).toBe(2);
  await expect(bag.locator('[data-pk-bag-peek="item:potion"] .pk-bagx-count')).toHaveText('×2');
  // The choice stays open for the next one, from the first use on.
  await expect(picker).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(picker).toBeHidden();
  await bag.locator('[data-pk-bag-recent="potion"]').click();
  await picker.locator('.pk-target-card').nth(1).click();
  await expect.poll(async () => (await region(page)).bag.potion).toBe(1);
  await expect(bag.locator('[data-pk-bag-peek="item:potion"] .pk-bagx-count')).toHaveText('×1'); // saved, and the bag opened anew
  await expect(picker).toBeVisible();
  // The last one is gone: back to the list.
  await picker.locator('.pk-target-card').nth(1).click();
  await expect.poll(async () => (await region(page)).bag.potion || 0).toBe(0);
  await expect(bag.locator('[data-pk-bag-peek="item:potion"]')).toHaveCount(0);
  await expect(picker).toBeHidden();
  await bag.getByRole('button', { name: '닫기' }).click();
  await expect(bag).toHaveCount(0);
});

test('도구가 남아도 더 쓸 포켓몬이 없으면 고르는 판이 닫힌다', async ({ page }) => {
  await open(page);
  await page.evaluate(async () => {
    const save = window.__pkDebug.getState();
    const mon = save.regions.sinnoh.party[1];
    mon.hp = mon.maxHp - 1;
    await window.__pkDebug.setState(save);
  });
  await page.locator('[data-menu="bag"]').click();
  const bag = page.locator('[data-pk-modal="bag"]');
  await bag.locator('[data-pk-bag-peek="item:potion"]').click();
  await bag.locator('[data-pk-bag-act="use"]').click();
  await bag.locator('.pk-target-card').nth(1).click();
  await expect(bag.locator('[data-pk-bag-peek="item:potion"] .pk-bagx-count')).toHaveText('×2');
  await expect(bag.locator('.pk-bagx-picker')).toBeHidden();
  await expect(bag.locator('[data-pk-bag-recent="potion"]')).toBeVisible();
});

test('가방에서 건네준다: 지니던 도구는 가방으로, 저장 요청', async ({ page }) => {
  await open(page);
  await page.evaluate(async () => {
    const { renderBag } = await import('/v2/games/pokemon/ui/menus.mjs');
    const debug = window.__pkDebug;
    window.saves = 0;
    window.rs = debug.getState().regions.sinnoh;
    document.querySelector('.game-host').append(renderBag(debug.getDb(), window.rs, {
      onUseItem() {}, onChange() { window.saves += 1; }, initialTab: 'held',
    }));
  });
  const bag = page.locator('[data-pk-modal="bag"]');
  await bag.locator('[data-pk-bag-peek="item:leftovers"]').click();
  await expect(bag.locator('.pk-ptp-cmd')).toHaveText(['건네준다', '그만두다']);
  await bag.locator('[data-pk-bag-act="give"]').click();
  const cards = bag.locator('.pk-target-card');
  await expect(cards.nth(0)).toContainText('목탄');
  await expect(cards.nth(1)).toContainText('지닌 물건 없음');
  await expect(cards.nth(2)).toBeDisabled();
  // Someone who holds an item is asked first; 그만두다 and a press outside change nothing.
  const held = () => page.evaluate(() => [window.rs.party[0].heldItem, window.rs.bag.leftovers || 0, window.saves]);
  await cards.nth(0).click();
  await expect(bag.locator('.pk-ptp-menu')).toContainText('이미 목탄을 지니고 있어요. 먹다남은음식으로 바꿀까요?');
  await bag.locator('[data-pk-swap="no"]').click();
  await cards.nth(0).click();
  await bag.locator('.pk-ptp-say').click();
  await expect(bag.locator('.pk-ptp-menu')).toHaveCount(0);
  await expect(cards.nth(0)).toBeVisible();
  expect(await held()).toEqual(['charcoal', 1, 0]);
  await cards.nth(0).click();
  await bag.locator('[data-pk-swap="yes"]').click();
  await expect(bag.locator('.pk-notice')).toContainText('먹다남은음식을 건네줬어요. 목탄은 가방에 넣었어요.');
  await expect(bag.locator('[data-pk-bag-peek="item:charcoal"]')).toHaveClass(/is-peek/);
  await expect(bag.locator('[data-pk-bag-peek="item:leftovers"]')).toHaveCount(0);
  const rs = await page.evaluate(() => window.rs);
  expect([rs.party[0].heldItem, rs.bag.charcoal, rs.bag.leftovers || 0]).toEqual(['leftovers', 1, 0]);
  expect(await page.evaluate(() => window.saves)).toBe(1);
});

test('게임 가방에서도 건네준다: 메뉴에 나오고 저장에 남는다', async ({ page }) => {
  await open(page);
  await page.locator('[data-menu="bag"]').click();
  const bag = page.locator('[data-pk-modal="bag"]');
  await bag.locator('[data-pk-bag-peek="item:leftovers"]').click();
  await bag.locator('[data-pk-bag-act="give"]').click();
  await bag.locator('.pk-target-card').nth(1).click();
  await expect(bag.locator('.pk-notice')).toContainText('건네줬어요');
  await expect.poll(async () => (await region(page)).party[1].heldItem).toBe('leftovers');
  expect((await region(page)).bag.leftovers || 0).toBe(0);
  await expect(bag).toBeVisible();
});

test('무엇이든 건네준다: 주머니마다 하나씩 지니게 되고, 중요한 도구와 머신에는 그 말이 없다', async ({ page }) => {
  await open(page);
  const every = { medicine: 'potion', balls: 'poke-ball', battle: 'x-attack', held: 'leftovers', evolution: 'thunder-stone', berries: 'oran-berry' };
  await page.evaluate(async (slugs) => {
    const save = window.__pkDebug.getState();
    for (const slug of slugs) save.regions.sinnoh.bag[slug] = 2;
    save.regions.sinnoh.bag['explorer-kit'] = 1;
    save.regions.sinnoh.party[1].heldItem = null;
    await window.__pkDebug.setState(save);
  }, Object.values(every));
  await page.locator('[data-menu="bag"]').click();
  const bag = page.locator('[data-pk-modal="bag"]');
  let before = null;
  for (const [pocket, slug] of Object.entries(every)) {
    await bag.locator(`[data-pk-bag-tab="${pocket === 'evolution' ? 'held' : pocket}"]`).click();
    await bag.locator(`[data-pk-bag-peek="item:${slug}"]`).click();
    await bag.locator('[data-pk-bag-act="give"]').click();
    await bag.locator('.pk-target-card').nth(1).click();
    if (before) await bag.locator('[data-pk-swap="yes"]').click();
    await expect.poll(async () => (await region(page)).party[1].heldItem, pocket).toBe(slug);
    const rs = await region(page);
    expect(rs.bag[slug], pocket).toBe(1);
    if (before) expect(rs.bag[before], `${before} back in the bag`).toBe(2);
    before = slug;
  }
  await bag.locator('[data-pk-bag-tab="key"]').click();
  await bag.locator('[data-pk-bag-peek="item:explorer-kit"]').click();
  await expect(bag.locator('.pk-ptp-cmd')).toHaveText(['사용한다', '그만두다']);
  await page.keyboard.press('Escape');
  await bag.locator('[data-pk-bag-tab="hms"]').click();
  await bag.locator('[data-pk-bag-peek^="hm:"]').first().click();
  await expect(bag.locator('.pk-ptp-menu')).toHaveCount(0);
  await bag.locator('[data-pk-bag-tab="tms"]').click();
  await bag.locator('[data-pk-bag-peek^="tm:"]').first().click();
  await expect(bag.locator('.pk-ptp-cmd')).toHaveText(['가르친다1 P', '그만두다']);
  // The rule itself refuses key items and machines too.
  const refused = await page.evaluate(async () => {
    const { giveHeldItem } = await import('/v2/games/pokemon/engine/state.mjs');
    const rs = structuredClone(window.__pkDebug.getState().regions.sinnoh);
    const { items } = window.__pkDebug.getDb();
    return ['explorer-kit', 'tm-earthquake'].map((slug) => {
      rs.bag[slug] = 1;
      return giveHeldItem(rs, { area: 'party', idx: 1 }, slug, { item: items?.[slug] }).ok;
    });
  });
  expect(refused).toEqual([false, false]);
});

test('배틀 효과가 없는 도구를 지녀도 배틀이 끝까지 돌아간다', async ({ page }) => {
  await open(page);
  const broken = await page.evaluate(async () => {
    const [{ createBattle, stepBattle }, { isHoldable }, { createMon }] = await Promise.all(['battle', 'state', 'pokemon'].map((n) => import(`/v2/games/pokemon/engine/${n}.mjs`)));
    const db = window.__pkDebug.getDb();
    const base = window.__pkDebug.getState().regions.sinnoh;
    const bad = [];
    const slugs = Object.values(db.items).filter(isHoldable).map((item) => item.slug);
    for (const slug of slugs) {
      try {
        const rs = structuredClone(base);
        rs.party = [Object.assign(createMon(db, '445', 50), { heldItem: slug })];
        const battle = createBattle(db, { kind: 'wild', wildMon: Object.assign(createMon(db, '399', 40), { heldItem: slug }), stageId: rs.stageId, regionState: rs });
        for (let turn = 0; turn < 4 && !battle.outcome; turn += 1) stepBattle(db, battle, { type: 'move', moveIdx: 0 }, rs);
        const mon = battle.playerSide.team[0];
        if (!Number.isFinite(mon.hp)) bad.push(`${slug}: hp ${mon.hp}`);
      } catch (error) {
        bad.push(`${slug}: ${error.message}`);
      }
    }
    return { n: slugs.length, bad };
  });
  expect(broken.bad).toEqual([]);
  expect(broken.n).toBeGreaterThan(150);
});

test('메뉴 창: 방향키·Enter·Escape·바깥 누르기로 쓰고, 초점이 줄로 돌아온다', async ({ page }) => {
  await open(page);
  await page.locator('[data-menu="bag"]').click();
  const bag = page.locator('[data-pk-modal="bag"]');
  const row = bag.locator('[data-pk-bag-peek="item:potion"]');
  const menu = bag.locator('.pk-ptp-menu');
  await row.focus();
  await page.keyboard.press('Enter');
  await expect(bag.locator('[data-pk-bag-act="use"]')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(bag.locator('[data-pk-bag-act="give"]')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(menu).toHaveCount(0);
  await expect(row).toBeFocused();
  await row.click();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(bag).toBeVisible();
  // Outside: the first press only closes. The row itself closes its own menu.
  await row.click();
  await bag.locator('.pk-bagx-sprite').click();
  await expect(menu).toHaveCount(0);
  await row.click();
  await row.click();
  await expect(menu).toHaveCount(0);
  // It never leaves the window, not even from the last row.
  await bag.locator('.pk-bagx-row').last().click();
  const [box, panel] = [await menu.boundingBox(), await bag.locator('.pk-bagx-win').boundingBox()];
  expect(box.y + box.height).toBeLessThanOrEqual(panel.y + panel.height);
  expect(box.x + box.width).toBeLessThanOrEqual(panel.x + panel.width);
});

test('학습장치: 중요한 도구에서 켜고 끄고, 저장에 남는다', async ({ page }) => {
  await open(page);
  await page.evaluate(async () => {
    const save = window.__pkDebug.getState();
    save.regions.sinnoh.bag['exp-share'] = 1;
    await window.__pkDebug.setState(save);
  });
  await page.locator('[data-menu="bag"]').click();
  const bag = page.locator('[data-pk-modal="bag"]');
  const row = bag.locator('[data-pk-bag-peek="item:exp-share"]');
  await bag.locator('[data-pk-bag-tab="key"]').click();
  await expect(row).toContainText('켜짐');
  await row.click();
  await expect(bag.locator('.pk-bagx-detail')).toContainText('배틀에 나가지 않은 포켓몬도 경험치를 절반 받아요.');
  await expect(bag.locator('.pk-ptp-cmd')).toHaveText(['끈다', '그만두다']);
  await bag.locator('[data-pk-bag-act="exp-share"]').click();
  await expect(row).toContainText('꺼짐');
  await expect(row).toBeFocused();
  await expect(bag.locator('.pk-bagx-detail')).toContainText('배틀에 나간 포켓몬만 경험치를 받아요.');
  expect((await region(page)).expShareOff).toBe(true);
  await row.click();
  await expect(bag.locator('.pk-ptp-cmd')).toHaveText(['켠다', '그만두다']);
  await bag.locator('[data-pk-bag-act="exp-share"]').click();
  await expect(row).toContainText('켜짐');
  expect((await region(page)).expShareOff).toBe(false);
});

test('가방 검색은 찾은 줄만 새로 만든다: 도구를 다 가지고 있어도 글자마다 전부 다시 그리지 않는다', async ({ page }) => {
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  const made = await page.evaluate(async () => {
    const [{ renderBag }, { loadRegion }, { createEmptyRegionState }] = await Promise.all([
      import('/v2/games/pokemon/ui/pt_bag.mjs'), import('/v2/games/pokemon/engine/region.mjs'), import('/v2/games/pokemon/engine/state.mjs')]);
    const db = await loadRegion('sinnoh');
    const rs = Object.assign(createEmptyRegionState('sinnoh'), { bag: Object.fromEntries(Object.keys(db.items).map((slug) => [slug, 3])) });
    document.body.replaceChildren(renderBag(db, rs, { onUseItem() {}, onClose() {}, onTeachMove() {} }));
    let n = 0;
    const create = document.createElement;
    document.createElement = function count(...a) { n += 1; return create.apply(this, a); };
    const type = (text) => { n = 0; const box = document.querySelector('[data-pk-bag-search]'); box.value = text; box.dispatchEvent(new Event('input')); return [n, document.querySelectorAll('.pk-bagx-row').length]; };
    return { all: document.querySelectorAll('.pk-bagx-row').length, few: type('이상한사탕') };
  });
  expect(made.all).toBeGreaterThan(300);
  expect(made.few[1]).toBeGreaterThan(0);
  expect(made.few[0]).toBeLessThan(60);
});

test('개발자 기술머신 전체 목록: 검색하고 가르칠 상대를 고른다', async ({ page }) => {
  await open(page);
  await page.evaluate(async () => {
    const { renderBag } = await import('/v2/games/pokemon/ui/menus.mjs');
    const debug = window.__pkDebug;
    document.querySelector('.game-host').append(renderBag(debug.getDb(), debug.getState().regions.sinnoh, {
      onUseItem() {}, onTeachMove: (...args) => { window.taught = args; }, devMode: true, initialTab: 'tms',
    }));
  });
  const bag = page.locator('[data-pk-modal="bag"]');
  expect(await bag.locator('[data-pk-tm]').count()).toBeGreaterThan(400);
  await page.getByLabel('기술머신 검색').fill('splash');
  await expect(page.getByLabel('기술머신 검색')).toBeFocused();
  await expect(bag.locator('[data-pk-tm]')).toHaveCount(1);
  await expect(bag.locator('[data-pk-tm="splash"]')).toHaveClass(/is-peek/);
  await expect(bag.locator('.pk-bagx-detail')).toContainText('튀어오르기');
  await bag.locator('[data-pk-tm="splash"]').click();
  await expect(bag.locator('.pk-ptp-cmd')).toHaveText(['가르친다', '그만두다']);
  await bag.locator('[data-pk-bag-act="teach"]').click();
  await bag.locator('.pk-target-card').nth(1).click();
  expect(await page.evaluate(() => window.taught)).toEqual(['splash', 1]);
});

for (const [width, height] of [[390, 844], [320, 640]]) {
  test(`가방과 배틀 가방 ${width}px: 가로로 넘치지 않는다`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page, { recentItem: 'potion', recentBattleItem: 'potion' });
    await page.locator('[data-menu="bag"]').click();
    const bag = page.locator('[data-pk-modal="bag"]');
    for (const pocket of Object.keys(FRAMES)) {
      await bag.locator(`[data-pk-bag-tab="${pocket}"]`).click();
      expect(await overflow(page), pocket).toEqual([]);
    }
    await bag.locator('[data-pk-bag-recent]').click();
    await expect(bag.locator('.pk-target-card')).toHaveCount(3);
    expect(await overflow(page), 'target choice').toEqual([]);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(bag).toHaveCount(0);
    // Alone with the wild Pokémon: no trainer steps up.
    await page.evaluate(() => { Math.random = () => 0.9; });
    await page.locator('[data-pk-action="wild"]').click();
    await page.locator('.pk-cmd-pad').getByRole('button', { name: /가방/ }).click();
    for (const pocket of ['balls', 'medicine', 'battle']) {
      await page.locator(`[data-pk-battle-pocket="${pocket}"]`).click();
      expect(await overflow(page), `battle ${pocket}`).toEqual([]);
    }
    await shot(page, `ptbag-battle-${width}`);
  });
}

test('배틀 가방: 주머니, 설명, 트레이너 배틀에는 볼이 없다, 최근 도구', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 900 });
  await open(page, { recentBattleItem: 'potion' });
  await page.evaluate(async () => {
    const debug = window.__pkDebug;
    const { createBattle } = await import('/v2/games/pokemon/engine/battle.mjs');
    const save = debug.getState();
    const rs = save.regions.sinnoh;
    rs.party[0].hp = 20;
    createBattle(debug.getDb(), { kind: 'trainer', enemyTrainer: { nameKo: '반바지 꼬마', party: [{ key: '399', level: 3 }] }, stageId: rs.stageId, regionState: rs });
    await debug.setState(save);
  });
  await page.locator('.pk-cmd-pad').getByRole('button', { name: /가방/ }).click();
  const bag = page.locator('.pk-bagb');
  await expect(bag.locator('[data-pk-battle-pocket]')).toHaveText(['회복', '배틀']);
  await expect(bag.locator('.pk-bag-item', { hasText: '볼' })).toHaveCount(0);
  await shot(page, 'ptbag-battle-trainer');
  await bag.locator('[data-pk-battle-pocket="medicine"]').click();
  await expect(bag.locator('.pk-bag-item')).toHaveCount(2);
  await bag.locator('.pk-bag-item', { hasText: '상처약' }).first().click();
  await expect(page.locator('.pk-dialogue-text')).toContainText('포켓몬의 HP를 20 회복한다');
  await pressAway(bag.locator('[data-pk-bag-use="no"]'));
  const panel = await page.locator('.pk-ctrl-battle').boundingBox();
  expect(panel.y + panel.height).toBeLessThanOrEqual(900);
  await expect(bag.locator('.pk-bag-recent')).toHaveAccessibleName('최근 상처약 ×3');
  await bag.locator('.pk-bag-recent').click();
  await expect(bag).toHaveCount(0);
  await page.locator('[data-pk-battle-party="item"] .pk-ptc').first().click();
  await expect.poll(async () => (await region(page)).bag.potion).toBe(2);
});
