// The game on a phone, below the site's own header, search and title (170px): the picture is nearly as wide as the phone and
// the same size on every board, the HP windows leave the foe free, and the talk window takes no room while nobody talks.
import { test, expect } from '@playwright/test';

const SITE_TOP = 170;

/** `at` with everything before it done. `battle`: a wild Pokémon at once. `fast: false`: with the real reading times. */
async function open(page, size, { at = 'ch03_route_204', battle = null, rs = {}, points = 50, fast = true } = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize(size);
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async ([top, at, battle, more, points, fast]) => {
    window.__pkFastAnim = fast;
    document.body.innerHTML = `<div style="height:${top}px"></div><div style="padding:0 12px"><div class="game-host"></div></div>`;
    document.body.style.margin = '0';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), {
      store: { key: 'dc-game:pokemon:phone-test', set() {} }, points: { balance: () => points, spend: () => points > 0 },
    });
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const { createBattle } = await import('/v2/games/pokemon/engine/battle.mjs');
    window.__at = async (id, more = {}, foe = null) => {
      const debug = window.__pkDebug, db = debug.getDb(), save = debug.getState();
      save.currentRegion = 'sinnoh';
      save.speedMode = false;
      const ids = db.story.stages.map((s) => s.id);
      const make = (k, l, o) => createMon(db, k, l, { shiny: false, ...o });
      const rs = save.regions.sinnoh;
      Object.assign(rs, {
        started: true, playerName: '빛나', starterSlug: 'chimchar', starterKey: '390', badges: ['coal'], stageId: id, currentFlyId: '', activeBattle: null,
        completedStages: ids.slice(0, ids.indexOf(id)), stageProgress: { dialogueIdx: 100, trainerIdx: 0, wildWins: 0, wildSteps: 9 },
        party: [make('392', 40, { moves: ['swift', 'flamethrower', 'close-combat', 'slash'] }), make('448', 41), make('25', 22), make('130', 33), make('396', 14), make('399', 12)],
        bag: { potion: 3, 'poke-ball': 5, 'great-ball': 2 }, ...more,
      });
      if (foe) rs.activeBattle = createBattle(db, { kind: 'wild', wildMon: make(foe, 20), catchable: true, stageId: id, regionState: rs });
      await debug.setState(save);
    };
    await window.__at(at, more, battle);
  }, [SITE_TOP, at, battle, rs, points, fast]);
  await page.waitForTimeout(150);
  return errors;
}
const goTo = async (page, ...args) => { await page.evaluate((a) => window.__at(...a), args); await page.waitForTimeout(150); };

/** What the screen looks like now, in whole pixels. */
const look = (page) => page.evaluate(() => {
  const q = (s) => document.querySelector(`.game-host ${s}`);
  const box = (s) => q(s).getBoundingClientRect();
  const over = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)) / (b.width * b.height || 1);
  const stage = box('.pk-stage');
  const slot = q('.pk-controls-slot');
  const buttons = [...slot.querySelectorAll('button')].filter((b) => b.offsetWidth).map((b) => b.getBoundingClientRect());
  return {
    stage: [stage.width, stage.height].map(Math.round),
    share: stage.width / (innerWidth - 24),
    talk: q('.pk-root').dataset.pkTalk,
    talkOnPicture: q('.pk-dialogue').offsetWidth ? over(box('.pk-dialogue'), stage) > 0 : null,
    foeCovered: q('.pk-hud-player').offsetWidth ? Math.max(over(box('.pk-hud-player'), box('.pk-sprite-enemy')), over(box('.pk-hud-enemy'), box('.pk-sprite-enemy'))) : 0,
    small: buttons.filter((b) => b.height < 31.5 || b.width < 39.5).length, // the tabs of the bag reach 9px beyond their edge
    cut: slot.scrollHeight - slot.clientHeight > 1 || buttons.some((b) => b.bottom > innerHeight),
    page: [Math.max(0, document.documentElement.scrollHeight - innerHeight - 1), Math.max(0, document.documentElement.scrollWidth - innerWidth)].join(),
  };
});

for (const [size, share] of [[{ width: 402, height: 706 }, 0.97], [{ width: 390, height: 664 }, 0.82], [{ width: 360, height: 640 }, 0.79], [{ width: 320, height: 640 }, 0.88]]) {
  test(`폰 ${size.width}×${size.height}: 그림이 폭을 채우고 모든 판에서 같은 크기, HP 창이 상대를 가리지 않는다`, async ({ page }) => {
    const errors = await open(page, size);
    const road = await look(page);
    expect(road.share).toBeGreaterThan(share);
    const same = async (label) => {
      const now = await look(page);
      expect(now.stage, `${label}: 그림 크기`).toEqual(road.stage);
      expect([now.cut, now.page, now.small], `${label}: 잘림·스크롤·작은 단추`).toEqual([false, '0,0', 0]);
      expect(now.foeCovered, `${label}: 상대가 가려짐`).toBeLessThan(0.04);
      return now;
    };
    await same('길');
    for (const id of ['ch02_oreburgh_city', 'ch07_pastoria_rival', 'ch01_home_rest', 'rt_mt_coronet_1f']) {
      await goTo(page, id);
      await same(id);
    }
    await goTo(page, 'ch03_route_204', {}, '399');
    expect((await same('명령')).talk).toBe('flow');
    for (const cls of ['fight', 'bag', 'mon']) {
      await page.locator(`.pk-ctrl-battle .pk-cmd-${cls}`).click();
      const now = await same(cls);
      expect(now.talk, cls).toBe(cls === 'fight' ? 'flow' : 'off');
      await page.locator('.pk-ctrl-battle .pk-pt-back').click();
    }
    expect(errors).toEqual([]);
  });
}

for (const size of [{ width: 844, height: 390 }, { width: 667, height: 375 }, { width: 568, height: 320 }]) {
  test(`눕힌 폰 ${size.width}×${size.height}: 그림 옆에 단추가 서고, 게임까지 밀면 그림·말·단추가 한 화면에 다 보인다`, async ({ page }) => {
    const errors = await open(page, { width: 390, height: 844 });
    const upright = (await look(page)).stage;
    await page.setViewportSize(size); // turned while it is open
    const side = () => page.evaluate(() => {
      const box = (s) => document.querySelector(`.game-host ${s}`).getBoundingClientRect();
      scrollTo(0, scrollY + box('.pk-view-row').top - 4);
      const [card, slot, stage] = ['.pk-viewport-card', '.pk-controls-slot', '.pk-stage'].map(box);
      return { beside: slot.left >= card.right && Math.abs(slot.top - card.top) < 1, seen: card.bottom <= innerHeight + 1 && slot.bottom <= innerHeight + 1,
        hidden: document.querySelector('.pk-controls-slot').scrollHeight - Math.ceil(slot.height), stage: [stage.width, stage.height].map(Math.round), wide: document.documentElement.scrollWidth - innerWidth };
    });
    await expect.poll(async () => (await side()).beside).toBe(true);
    const road = await side();
    expect(await page.locator('.pk-root').evaluate((n) => getComputedStyle(n).isolation)).toBe('isolate'); // the menu row never lies over the head of the site
    expect(road.stage[1]).toBeGreaterThanOrEqual(size.height > 330 ? 170 : 120);
    const all = async (label) => {
      const now = await side();
      expect([now.beside, now.seen, now.wide], label).toEqual([true, true, 0]);
      expect(now.hidden, `${label}: 밀어야 보이는 단추`).toBeLessThanOrEqual(size.height > 330 ? 1 : 60);
      expect(now.stage, `${label}: 그림 크기`).toEqual(road.stage);
    };
    await all('길');
    await goTo(page, 'ch02_oreburgh_city');
    await all('마을');
    await goTo(page, 'ch03_route_204', {}, '399');
    await all('명령');
    for (const cls of ['fight', 'bag', 'mon']) {
      await page.locator(`.pk-ctrl-battle .pk-cmd-${cls}`).click();
      await all(cls);
      await page.locator('.pk-ctrl-battle .pk-pt-back').click();
    }
    await goTo(page, 'ch03_route_204');
    await page.setViewportSize({ width: 390, height: 844 }); // and back
    await expect.poll(async () => (await look(page)).stage).toEqual(upright);
    expect(errors).toEqual([]);
  });
}

test('폰: 장소의 말은 그림 아래쪽에 잠깐 떴다가 사라지고, 같은 말은 다시 뜨지 않는다', async ({ page }) => {
  const errors = await open(page, { width: 390, height: 664 }, { fast: false });
  const talk = page.locator('.pk-dialogue');
  await expect(talk).toBeVisible();
  const first = await look(page);
  expect([first.talk, first.talkOnPicture]).toEqual(['over', true]);
  // A tap puts it away at once.
  await talk.click();
  await expect(talk).toBeHidden();
  await goTo(page, 'ch03_route_204');
  await expect(talk).toBeHidden();
  // Other words, elsewhere: they go by themselves, and the picture never moves.
  await goTo(page, 'ch02_oreburgh_city');
  await expect(talk).toBeVisible();
  await expect(talk).toBeHidden({ timeout: 15000 });
  expect((await look(page)).stage).toEqual(first.stage);
  expect(errors).toEqual([]);
});

test('폰: 배틀에서 안 되는 까닭은 가방·포켓몬 판을 연 채로도 보인다', async ({ page }) => {
  const errors = await open(page, { width: 390, height: 664 }, { battle: '399' });
  await page.locator('.pk-cmd-mon').click();
  const talk = page.locator('.pk-dialogue');
  await expect(talk).toBeHidden();
  await page.locator('.pk-ptb .pk-ptc').first().click();
  await page.locator('[data-pk-battle-cmd]').first().click();
  await expect(talk).toBeVisible();
  await expect(talk).toContainText('이미 나와 있어요');
  expect((await look(page)).talkOnPicture).toBe(true);
  expect(errors).toEqual([]);
});

test('폰: 포인트가 모자랄 때도 그림은 그대로, 스프레이 남은 수는 한 줄', async ({ page }) => {
  const errors = await open(page, { width: 402, height: 706 }, { points: 0, rs: { repelRemaining: 2, repelActiveType: 'repel' } });
  const road = await look(page);
  const left = page.locator('.pk-spray-switch > small');
  await expect(left).toHaveText('2명 동안');
  expect(await left.evaluate((n) => n.getBoundingClientRect().height)).toBeLessThan(18);
  await goTo(page, 'ch03_route_204', {}, '399');
  await page.locator('.pk-cmd-fight').click();
  await page.locator('.pk-move-btn').first().click();
  await expect(page.locator('.pk-low-points-banner')).toBeVisible();
  const low = await look(page);
  expect([low.stage, low.cut, low.page]).toEqual([road.stage, false, '0,0']);
  // 34px to see, 40px to hit: a press just beyond the border still counts.
  expect(await page.locator('.pk-low-points-actions > button').evaluateAll((list) => list.map((b) => {
    const r = b.getBoundingClientRect();
    return [r.top - 2, r.bottom + 2].every((y) => document.elementFromPoint(r.left + r.width / 2, y) === b);
  }))).toEqual([true, true, true]);
  expect(errors).toEqual([]);
});

test('컴퓨터 화면과 학습 옆 창에서는 말하는 창이 늘 그림 아래에 있다', async ({ page }) => {
  const errors = await open(page, { width: 1280, height: 860 });
  await expect(page.locator('.pk-dialogue')).toBeVisible();
  expect((await look(page)).talkOnPicture).toBe(false);
  await page.setViewportSize({ width: 415, height: 1000 });
  await page.waitForTimeout(150);
  await expect(page.locator('.pk-dialogue')).toBeVisible();
  expect((await look(page)).talkOnPicture).toBe(false);
  expect(errors).toEqual([]);
});
