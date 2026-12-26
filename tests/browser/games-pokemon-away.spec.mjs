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
  bag: { 'poke-radar': 1, 'old-rod': 1 }, ...extra,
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
    const handle = await mount(host, { store: { key: 'dc-game:pokemon:away', set() {} }, points: {
      balance: () => left, spend: (n) => (left >= n ? ((left -= n), true) : false), onChange: (f) => { window.earn = (n) => { left += n; f(left); }; return () => {}; },
    } });
    // The same steps as `hideGame()` and `showGame()` of games-host.mjs.
    window.leave = () => { handle.pause(); host.remove(); };
    window.back = () => { slot.append(host); handle.resume(); };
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
