/** Leaving the game with a timed window open: the site takes the whole `.game-host` off the page (`hideGame()`), and coming back goes on from there. */
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { openPlace } from './games-kit.mjs';
import { createEmptyRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon, expForLevel } from '../../public/v2/games/pokemon/engine/pokemon.mjs';

const json = (name) => JSON.parse(readFileSync(new URL(`../../public/v2/games/pokemon/data/${name}.json`, import.meta.url)));
const db = { pokedex: json('pokedex'), moves: json('moves'), abilities: json('abilities'), items: json('items'), rules: { ...json('rules'), ...json('sinnoh_rules') }, story: json('sinnoh_story') };
const ROAD = 'ch03_route_204';
const HUB = { dialogueIdx: 100, trainerIdx: 100, afterDialogueIdx: 100, wildSteps: 100, bossDone: true, rivalDone: true, wildBossDone: true, rewardClaimed: true };

/** A champion on Route 204, which has water for the rod and grass for the radar. */
const champion = (extra = {}) => Object.assign(createEmptyRegionState('sinnoh'), {
  started: true, starterSlug: 'turtwig', starterKey: '387', party: [createMon(db, '387', 100)], playerName: '빛나', playerGender: 'female',
  completedStages: [...db.story.stages.filter((s) => !s.postgame).map((s) => s.id), 'pg_rowan_lab', ROAD], stageId: ROAD, stageProgress: { ...HUB },
  hms: db.rules.hms.map((h) => h.id), badges: db.rules.badges.map((b) => b.id), championCleared: true, nationalDex: true,
  bag: { 'poke-radar': 1, 'old-rod': 1, 'good-rod': 1 }, ...extra,
});
/** One Rare Candy before Grotle. */
const nearly = () => champion({ party: [createMon(db, '387', 17, { moves: ['tackle'] })], bag: { 'rare-candy': 1 } });

async function open(page, fast) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(15000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async (fastAnim) => {
    window.__pkFastAnim = fastAnim;
    document.body.innerHTML = '<div id="gameSlot"><div class="game-host" data-game="pokemon"></div></div><div id="toast" hidden></div>';
    const slot = document.getElementById('gameSlot');
    const host = window.gameHost = slot.firstChild;
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    let left = 500;
    let tell = () => {};
    // Like the site's wallet, it tells the new balance after spending as well as after earning.
    const change = (n) => { left += n; tell(left); };
    window.earn = change;
    const handle = await mount(host, { store: { key: 'dc-game:pokemon:away', set() {} }, points: {
      balance: () => left, spend: (n) => left >= n && (change(-n), true), onChange: (f) => { tell = f; return () => { tell = () => {}; }; },
    } });
    // The same steps as `hideGame()` and `showGame()` of games-host.mjs.
    window.leave = () => { handle.pause(); host.remove(); };
    window.back = () => { slot.append(host); handle.resume(); };
    window.quit = () => handle.unmount();
    // How often an open window looks whether the game is back (`backInView`).
    const later = window.setTimeout;
    window.looks = 0;
    window.setTimeout = (fn, ms, ...rest) => { if (ms === 250) window.looks += 1; return later(fn, ms, ...rest); };
    // Acts in the very change that brings `selector` up, so no machine is too slow for the short moments.
    window.when = (selector, act) => {
      const seen = new MutationObserver(() => { if (document.querySelector(selector)) { seen.disconnect(); act(); } });
      seen.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-pk-fish', 'data-phase'] });
    };
    /** Presses `selector` (a rod, `다시 던진다`): the line bites as soon as it can. `hook`: and it is pulled in time. */
    window.cast = (selector, hook) => {
      const real = Math.random;
      Math.random = () => 0;
      setTimeout(() => { Math.random = real; }, 0);
      if (hook) window.when('.pk-fish[data-pk-fish="bite"]', () => document.querySelector('.pk-fish-pull').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })));
      document.querySelector(selector).click();
    };
  }, fast);
  const region = () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
  return {
    errors,
    region,
    show: (rs, speedMode = false) => page.evaluate(async ([over, speed]) => {
      const state = window.__pkDebug.getState();
      Object.assign(state, { currentRegion: 'sinnoh', speedMode: speed });
      state.regions.sinnoh = over;
      await window.__pkDebug.setState(state);
    }, [rs, speedMode]),
    leave: () => page.evaluate(() => window.leave()),
    leaveWhen: (selector) => page.evaluate((s) => window.when(s, window.leave), selector),
    back: () => page.evaluate(() => window.back()),
    gone: () => expect.poll(() => page.evaluate(() => window.gameHost.isConnected), { timeout: 15000 }).toBe(false),
    /** What is in the game while it is off the page. */
    has: (selector) => page.evaluate((s) => Boolean(window.gameHost.querySelector(s)), selector),
    cast: (selector, hook = false) => page.evaluate(([s, h]) => window.cast(s, h), [selector, hook]),
    /** The battle is there and has come to the player's turn: nothing of its opening is left for the next step to meet. */
    battle: async (kind) => {
      await expect.poll(async () => { const b = (await region()).activeBattle; return b?.special?.kind ?? b?.kind; }, { timeout: 15000 }).toBe(kind);
      await expect(page.locator('.pk-cmd-fight')).toBeEnabled({ timeout: 20000 });
    },
    /** Steps into the farthest patch and leaves before the first step is over. */
    walkAndLeave: async () => {
      await openPlace(page, 'radar');
      await expect(page.locator('[data-pk-patch]')).toHaveCount(4);
      await page.evaluate(() => { document.querySelector('[data-pk-patch="0"]').click(); window.leave(); });
    },
    candy: async () => {
      await page.evaluate(() => window.__pkDebug.openMenu('bag'));
      await page.locator('[data-pk-bag-peek="item:rare-candy"]').click();
      await page.locator('[data-pk-bag-act="use"]').click();
      await page.locator('.pk-target-card').first().evaluate((n) => n.click()); // the game may leave in this very press
    },
    /** Closed while the game is away, and back in the same moment: the window may still be fading out. */
    closeAndBack: () => page.evaluate(() => { window.gameHost.querySelector('[data-pk-modal] [data-pk-close]').click(); window.back(); }),
    shot: async (name) => { if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/away-${name}.png` }); },
  };
}

for (const fast of [true, false]) {
  const pace = fast ? '빠른 모드' : '평소 속도';

  test(`낚시(${pace}): 고르는 창·던진 줄·낚아 올리는 중에 다녀와도 끝까지 이어진다`, async ({ page }) => {
    test.setTimeout(60000);
    const g = await open(page, fast);
    const fish = page.locator('.pk-fish');
    // Asked for a rod.
    await g.show(champion());
    await openPlace(page, 'wild_fish');
    await expect(fish).toHaveAttribute('data-pk-fish', 'ask');
    await g.shot('fish-before');
    await g.leave();
    await page.waitForTimeout(400);
    await g.back();
    await g.shot('fish-back');
    await g.cast('[data-pk-fish-rod="old"]', true);
    await g.battle('wild');
    await expect(fish).toHaveCount(0);

    // The line is out: nobody was there to press, and it can be thrown again.
    await g.show(champion());
    await openPlace(page, 'wild_fish');
    await g.leaveWhen('.pk-fish[data-pk-fish="wait"]');
    await g.cast('[data-pk-fish-rod="old"]');
    await g.gone();
    await page.waitForTimeout(400);
    await g.back();
    await expect(fish).toHaveAttribute('data-pk-fish', 'late');
    await page.waitForTimeout(450); // the guard against a press meant for the `!`
    // Coming out of the water: the battle waits for the player.
    await g.leaveWhen('.pk-fish[data-pk-fish="hook"]');
    await g.cast('[data-pk-fish-act="again"]', true);
    await g.gone();
    await page.waitForTimeout(1200);
    expect((await g.region()).activeBattle).toBeFalsy();
    expect(await g.has('.pk-fish[data-pk-fish="hook"]')).toBe(true);
    await g.back();
    await g.battle('wild');
    await expect(fish).toHaveCount(0);
    await g.shot('fish-battle');
    expect(g.errors).toEqual([]);
  });

  test(`진화(${pace}): 도중에 다녀오면 장면이 이어지고 확인까지 간다`, async ({ page }) => {
    test.setTimeout(60000);
    const g = await open(page, fast);
    const scene = page.locator('[data-pk-modal="evolution"]');
    await g.show(nearly());
    await g.leaveWhen(`.pk-evo-stage[data-phase="${fast ? 'still' : 'morph'}"]`);
    await g.candy();
    await g.gone();
    await page.waitForTimeout(1200);
    expect(await g.has('[data-pk-evo="cancel"]')).toBe(true); // it did not go on unseen
    await g.back();
    await expect(scene.locator('[data-pk-evo="confirm"]')).toHaveText('확인', { timeout: 15000 });
    await expect(scene).toContainText('수풀부기로 진화했다!');
    await g.shot('evolution');
    await scene.locator('[data-pk-evo="confirm"]').click();
    await expect.poll(async () => (await g.region()).party[0].key).toBe('388');
    await expect(scene).toHaveCount(0);
    expect(g.errors).toEqual([]);
  });

  test(`스피드 모드 진화(${pace}): 닫힐 때 자리를 비웠어도 돌아오면 저절로 닫히고 다음 점수가 쓰인다`, async ({ page }) => {
    test.setTimeout(60000);
    const g = await open(page, fast);
    const scene = page.locator('[data-pk-modal="evolution"]');
    const mon = createMon(db, '387', 17, { moves: ['tackle', 'razor-leaf'] });
    const ids = db.story.stages.map((s) => s.id);
    mon.exp = expForLevel(db.pokedex.species['387'].growthRate, 18, db.rules) - 1;
    await g.show(Object.assign(createEmptyRegionState('sinnoh'), {
      started: true, stageId: ROAD, completedStages: ids.slice(0, ids.indexOf(ROAD)), stageProgress: { dialogueIdx: 100, trainerIdx: 0 }, party: [mon],
    }), true);
    await g.leaveWhen('.pk-evo-stage[data-phase="done"]');
    await page.evaluate(() => window.earn(12));
    await g.gone();
    await page.waitForTimeout(2200); // it would have closed by now
    expect(await g.has('[data-pk-modal="evolution"]')).toBe(true);
    await g.back();
    await expect(scene).toHaveCount(0); // nobody taps
    const before = (await g.region()).pointsSpent;
    await page.evaluate(() => window.earn(1));
    await expect.poll(async () => (await g.region()).pointsSpent, { timeout: 15000 }).toBeGreaterThan(before);
    expect((await g.region()).party[0].key).toBe('388');
    expect(g.errors).toEqual([]);
  });

  test(`포켓트레(${pace}): 풀숲으로 걷는 중에 다녀오면 돌아온 뒤 배틀이 시작된다`, async ({ page }) => {
    const g = await open(page, fast);
    await g.show(champion());
    await g.walkAndLeave();
    await page.waitForTimeout(1200);
    expect((await g.region()).activeBattle).toBeFalsy();
    await g.back();
    await g.battle('radar');
    await expect(page.locator('[data-pk-modal="radar"]')).toHaveCount(0);
    await g.shot('radar-battle');
    expect(g.errors).toEqual([]);
  });

  test(`닫은 창(${pace}): 자리를 비운 사이 닫히면 돌아와도 아무 일도 일어나지 않는다`, async ({ page }) => {
    test.setTimeout(60000);
    const g = await open(page, fast);
    const quiet = async () => {
      await page.waitForTimeout(1000);
      expect((await g.region()).activeBattle).toBeFalsy();
    };
    await g.show(champion());
    await openPlace(page, 'wild_fish');
    await g.leaveWhen('.pk-fish[data-pk-fish="hook"]');
    await g.cast('[data-pk-fish-rod="old"]', true);
    await g.gone();
    await page.waitForTimeout(900);
    await g.closeAndBack();
    await quiet();
    await expect(page.locator('.pk-fish')).toHaveCount(0);

    await g.show(champion());
    await g.walkAndLeave();
    await page.waitForTimeout(900);
    await g.closeAndBack();
    await quiet();
    await expect(page.locator('[data-pk-modal="radar"]')).toHaveCount(0);

    await g.show(nearly());
    await g.leaveWhen(`.pk-evo-stage[data-phase="${fast ? 'still' : 'morph'}"]`);
    await g.candy();
    await g.gone();
    await page.waitForTimeout(900);
    await g.closeAndBack();
    await quiet();
    await expect(page.locator('[data-pk-modal="evolution"]')).toHaveCount(0);
    expect((await g.region()).party[0].key).toBe('387');
    expect(g.errors).toEqual([]);
  });
}

const seekerRoad = () => champion({ bag: { 'vs-seeker': 1 } });

test('배틀서처: 신호를 보내는 중에 다녀오면 돌아온 뒤 대답이 이어서 나온다', async ({ page }) => {
  const g = await open(page, false);
  const box = page.locator('[data-pk-modal="seeker"]');
  await g.show(seekerRoad());
  await openPlace(page, 'vs-seeker');
  await expect(box).toContainText('신호가 퍼져 나간다');
  await g.leave();
  await page.waitForTimeout(3000); // the whole signal would have been over by now
  expect(await g.has('.pk-seek.is-seeking .is-waiting')).toBe(true);
  await g.back();
  await expect(box.locator('.pk-seek.is-seeking')).toHaveCount(0, { timeout: 15000 });
  await expect(box.locator('.pk-seek-row')).not.toHaveCount(0);
  await expect(box.locator('.is-waiting')).toHaveCount(0);
  await expect(box).not.toContainText('신호가 퍼져 나간다');
  await g.shot('seeker-back');
  expect(g.errors).toEqual([]);
});

for (const [name, place, bar, total, rs] of [
  ['포켓트레', 'radar', '.pk-radar-again > i', 4000, champion],
  ['배틀서처', 'vs-seeker', '.pk-seek-again > i', 8000, seekerRoad],
]) {
  test(`충전 막대(${name}): 다녀와도 흐른 시간만큼 차 있다`, async ({ page }) => {
    const g = await open(page, true);
    await g.show(rs());
    await openPlace(page, place);
    const filled = () => page.evaluate((s) => {
      const node = window.gameHost.querySelector(s);
      return { time: node.getAnimations()[0]?.currentTime ?? null, share: new DOMMatrix(getComputedStyle(node).transform).a };
    }, bar);
    await expect.poll(async () => (await filled()).time).toBeGreaterThan(0);
    const before = await filled();
    await g.leave();
    await page.waitForTimeout(1500);
    await g.back();
    const after = await filled();
    expect(after.time - before.time).toBeGreaterThanOrEqual(1450);
    expect(Math.abs(after.share - after.time / total)).toBeLessThan(0.05);
    expect(g.errors).toEqual([]);
  });
}

/** Each way of leaving with a window that waits for the game to come back. */
const WAITING = {
  낚시: async (page, g) => {
    await g.show(champion());
    await openPlace(page, 'wild_fish');
    await g.leaveWhen('.pk-fish[data-pk-fish="hook"]');
    await g.cast('[data-pk-fish-rod="old"]', true);
    await g.gone();
  },
  포켓트레: async (page, g) => {
    await g.show(champion());
    await g.walkAndLeave();
  },
  배틀서처: async (page, g) => {
    await g.show(seekerRoad());
    await openPlace(page, 'vs-seeker');
    await expect(page.locator('.pk-seek.is-seeking')).toHaveCount(1);
    await g.leave();
  },
};
for (const [name, leaveOpen] of Object.entries(WAITING)) {
  test(`자리를 비운 채 unmount()(${name}): 기다리던 창이 끝나고 아무것도 남지 않는다`, async ({ page }) => {
    const g = await open(page, false);
    const looks = () => page.evaluate(() => window.looks);
    await leaveOpen(page, g);
    const before = await looks();
    await expect.poll(looks).toBeGreaterThan(before + 1); // it waits while the game is away
    await page.evaluate(() => window.quit());
    await page.waitForTimeout(400); // the last look
    const last = await looks();
    await page.waitForTimeout(1200);
    expect(await looks()).toBe(last);
    expect(await page.evaluate(() => window.gameHost.childElementCount)).toBe(0);
    expect(g.errors).toEqual([]);
  });
}

test('포켓트레: 걷는 중에 다녀온 직후 `다시 찾기`를 눌러도 가던 풀숲은 그대로다', async ({ page }) => {
  const g = await open(page, false);
  await g.show(champion());
  await g.walkAndLeave();
  await expect.poll(() => g.has('[data-pk-radar="again"]:not(:disabled)')).toBe(true); // charged meanwhile
  const patches = async () => (await g.region()).radar.patches;
  const before = await patches();
  // Read in the same moment: a quarter of a second later the walk goes on, and its battle takes the patches away.
  const after = await page.evaluate(() => { window.back(); document.querySelector('[data-pk-radar="again"]').click(); return window.__pkDebug.getState().regions.sinnoh.radar.patches; });
  expect(after).toEqual(before);
  await g.battle('radar');
  expect(g.errors).toEqual([]);
});

test('지방 자료를 받는 동안 다녀왔는데 받지 못하면 단추가 회색으로 남지 않는다', async ({ page }) => {
  let fail;
  const held = new Promise((done) => { fail = done; });
  let waiting = 0;
  await page.route(/\/data\/johto_world\.json$/, async (route) => { waiting += 1; await held; await route.abort(); });
  const g = await open(page, true);
  await g.show(champion());
  const wild = page.locator('[data-pk-action="wild"]').first();
  await expect(wild).toBeEnabled();
  await page.locator('.pk-quick-menu button', { hasText: '지방' }).click();
  const hub = page.locator('[data-pk-modal="region-hub"]');
  await hub.locator('.pk-region-card', { hasText: '성도지방' }).getByRole('button').first().click();
  await expect.poll(() => waiting).toBe(1);
  await page.keyboard.press('Escape');
  await expect(hub).toHaveCount(0);
  await g.leave();
  await g.back();
  await expect(wild).toBeDisabled(); // nothing starts while the files are read
  fail();
  await expect(wild).toBeEnabled();
  expect(await page.evaluate(() => window.__pkDebug.getState().currentRegion)).toBe('sinnoh');
  expect(g.errors).toEqual([]);
});

test('자리를 비운 동안에는 낚시·포핀 냄비·룰렛이 화면을 그리지 않고, 돌아오면 이어진다', async ({ page }) => {
  test.setTimeout(60000);
  const g = await open(page, false);
  await page.evaluate(() => {
    const real = window.requestAnimationFrame;
    window.frames = 0;
    window.requestAnimationFrame = (fn) => { window.frames += 1; return real.call(window, fn); };
  });
  const frames = (ms) => page.evaluate(async (t) => { const from = window.frames; await new Promise((done) => { setTimeout(done, t); }); return window.frames - from; }, ms);
  const rests = async () => {
    expect(await frames(400)).toBeGreaterThan(3);
    await g.leave();
    await page.waitForTimeout(100); // the frame already asked for
    expect(await frames(700)).toBe(0);
    await g.back();
    await expect.poll(() => frames(200)).toBeGreaterThan(2);
  };
  await g.show(champion());
  await openPlace(page, 'wild_fish');
  await expect(page.locator('.pk-fish-scene')).toHaveAttribute('data-ready', '1');
  await rests();
  await page.keyboard.press('Escape');
  await expect(page.locator('.pk-fish')).toHaveCount(0);

  await g.show(champion({ stageId: 'ch05_hearthome_gym', bag: { 'poffin-case': 1, 'chesto-berry': 2 } }));
  await openPlace(page, 'poffin_house');
  await page.locator('[data-pk-pof="cook"]').click();
  await expect(page.locator('[data-pk-pof="pot"]')).toBeFocused();
  await rests();
  await expect(page.locator('[data-pk-pof="pot"]')).toHaveCount(1);

  await g.show(champion({ stageId: 'pg_fight_area', completedStages: [...champion().completedStages, 'pg_fight_area'], party: ['445', '395', '143'].map((k) => createMon(db, k, 60)) }));
  await page.locator('[data-pk-facility="frontier"]').click();
  await page.locator('[data-fr-facility="arcade"]').click();
  for (const i of [0, 1, 2]) await page.locator(`[data-fr-pick="${i}"]`).click();
  await page.locator('[data-fr-start]').click();
  await expect(page.locator('[data-fr-cell]')).toHaveCount(16);
  const lit = () => page.evaluate(() => [...window.gameHost.querySelectorAll('[data-fr-cell]')].findIndex((n) => n.classList.contains('is-on')));
  const first = await lit();
  await expect.poll(lit).not.toBe(first);
  await g.leave();
  await page.waitForTimeout(150);
  const still = await lit();
  await page.waitForTimeout(500);
  expect(await lit()).toBe(still);
  await g.back();
  await expect.poll(lit).not.toBe(still);
  expect(g.errors).toEqual([]);
});
