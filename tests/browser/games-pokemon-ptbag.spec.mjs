import { expect, test } from '@playwright/test';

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
const INSIDE = { all: 'item:potion', medicine: 'item:jolly-mint', balls: 'item:poke-ball', battle: 'item:repel', held: 'item:leftovers', berries: 'item:oran-berry', key: 'item:explorer-kit', tms: 'tm:earthquake', hms: 'hm:' };

for (const [gender, width, cell] of [['male', 1280, 128], ['female', 390, 64]]) {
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
    await expect(bag.locator('.pk-bagx-pocketname')).toHaveText('비전스킬(HM)');
    await shot(page, `ptbag-${gender}`);
  });
}

test('가방에서 사용한다: 대상 고르기, 취소, Escape 단계 닫기, 최근 도구', async ({ page }) => {
  await open(page);
  await page.locator('[data-menu="bag"]').click();
  const bag = page.locator('[data-pk-modal="bag"]');
  const picker = bag.locator('.pk-bagx-picker');
  await bag.locator('[data-pk-bag-peek="item:poke-ball"]').click();
  await expect(bag.getByRole('button', { name: '사용한다' })).toHaveCount(0);
  await expect(bag.locator('.pk-bagx-detail')).toContainText('배틀용');
  await bag.locator('[data-pk-bag-peek="item:potion"]').click();
  await bag.getByRole('button', { name: '사용한다' }).click();
  await expect(picker).toContainText('상처약을 누구에게 사용할까요?');
  await expect(picker.locator('.pk-target-card')).toHaveCount(3);
  await expect(picker.locator('.pk-target-card').nth(0)).toBeDisabled();
  await expect(picker.locator('.pk-target-card').nth(2)).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(picker).toBeHidden();
  await expect(bag).toBeVisible();
  await bag.getByRole('button', { name: '사용한다' }).click();
  await bag.getByRole('button', { name: '취소' }).click();
  await expect(picker).toBeHidden();
  await bag.getByRole('button', { name: '사용한다' }).click();
  await picker.locator('.pk-target-card').nth(1).click();
  await expect.poll(async () => (await region(page)).bag.potion).toBe(2);
  await expect(bag.locator('[data-pk-bag-peek="item:potion"] .pk-bagx-count')).toHaveText('×2');
  await bag.locator('[data-pk-bag-recent="potion"]').click();
  await picker.locator('.pk-target-card').nth(1).click();
  await expect.poll(async () => (await region(page)).bag.potion).toBe(1);
  // The choice stays open for the next one.
  await expect(picker).toBeVisible();
  await bag.locator('[data-pk-bag-recent="potion"]').click();
  await expect(picker).toBeHidden();
  await bag.locator('[data-pk-bag-act="close"]').click();
  await expect(bag).toHaveCount(0);
});

test('가방에서 지니게 한다: 지니던 도구는 가방으로, 저장 요청', async ({ page }) => {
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
  await expect(bag.getByRole('button', { name: '사용한다' })).toHaveCount(0);
  await bag.getByRole('button', { name: '지니게 한다' }).click();
  const cards = bag.locator('.pk-target-card');
  await expect(cards.nth(0)).toContainText('목탄과 바꾸기');
  await expect(cards.nth(1)).toContainText('지닌 도구 없음');
  await expect(cards.nth(2)).toBeDisabled();
  await cards.nth(0).click();
  await expect(bag.locator('.pk-notice')).toContainText('먹다남은음식을 지니게 했어요');
  await expect(bag.locator('[data-pk-bag-peek="item:charcoal"]')).toHaveClass(/is-peek/);
  await expect(bag.locator('[data-pk-bag-peek="item:leftovers"]')).toHaveCount(0);
  const rs = await page.evaluate(() => window.rs);
  expect([rs.party[0].heldItem, rs.bag.charcoal, rs.bag.leftovers || 0]).toEqual(['leftovers', 1, 0]);
  expect(await page.evaluate(() => window.saves)).toBe(1);
});

test('게임 가방에서도 지니게 한다: 버튼이 나오고 저장에 남는다', async ({ page }) => {
  await open(page);
  await page.locator('[data-menu="bag"]').click();
  const bag = page.locator('[data-pk-modal="bag"]');
  await bag.locator('[data-pk-bag-peek="item:leftovers"]').click();
  await bag.getByRole('button', { name: '지니게 한다' }).click();
  await bag.locator('.pk-target-card').nth(1).click();
  await expect(bag.locator('.pk-notice')).toContainText('지니게 했어요');
  await expect.poll(async () => (await region(page)).party[1].heldItem).toBe('leftovers');
  expect((await region(page)).bag.leftovers || 0).toBe(0);
  await expect(bag).toBeVisible();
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
  await bag.getByRole('button', { name: '가르치기' }).click();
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
    await page.locator('[data-pk-action="wild"]').click();
    await page.locator('.pk-cmd-pad').getByRole('button', { name: /가방/ }).click();
    for (const pocket of ['balls', 'medicine', 'battle']) {
      await page.locator(`[data-pk-battle-pocket="${pocket}"]`).click();
      expect(await overflow(page), `battle ${pocket}`).toEqual([]);
    }
    await shot(page, `ptbag-battle-${width}`);
  });
}

test('배틀 가방: 주머니, 설명줄, 트레이너 배틀의 볼, 최근 도구', async ({ page }) => {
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
  await bag.locator('[data-pk-battle-pocket="balls"]').click();
  await expect(bag.locator('.pk-bag-item')).toBeDisabled();
  await expect(bag.locator('.pk-bag-item')).toContainText('트레이너 배틀 사용 불가');
  await expect(bag.locator('.pk-bag-desc')).toHaveText('트레이너의 포켓몬은 잡을 수 없어요.');
  await shot(page, 'ptbag-battle-trainer');
  await bag.locator('[data-pk-battle-pocket="medicine"]').click();
  await expect(bag.locator('.pk-bag-item')).toHaveCount(2);
  await bag.locator('.pk-bag-item', { hasText: '상처약' }).hover();
  await expect(bag.locator('.pk-bag-desc')).toHaveText('상처약 · HP 20 회복');
  const panel = await page.locator('.pk-ctrl-battle').boundingBox();
  expect(panel.y + panel.height).toBeLessThanOrEqual(900);
  await expect(bag.locator('.pk-bag-recent')).toContainText('상처약 ×3');
  await bag.locator('.pk-bag-recent').click();
  await expect.poll(async () => (await region(page)).bag.potion).toBe(2);
});
