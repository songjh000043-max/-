/** 낚시 as in Platinum: which rod, the wait, the `!` and the moment to press. */
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { EMPTY_FRAMES, biteChance, castRod } from '../../public/v2/games/pokemon/engine/fishing.mjs';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import { rodSpots, searchSpots } from '../../public/v2/games/pokemon/engine/wild.mjs';
import { rollPond } from '../../public/v2/games/pokemon/engine/resort.mjs';
import { createEmptyRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';

/** Opens a place of the board: a button of its own, or an entry of the group that holds it (`마을 시설`, `야외 활동`). */
async function openPlace(page, id) {
  const button = page.locator(`[data-pk-facility="${id}"], [data-pk-hub-holds~="${id}"]`).first();
  await button.click();
  if (await button.getAttribute('data-pk-hub-group')) await page.locator(`.pk-hub-menu [data-pk-facility="${id}"]`).click();
}

const json = (name) => JSON.parse(readFileSync(new URL(`../../public/v2/games/pokemon/data/${name}.json`, import.meta.url)));
const db = { pokedex: json('pokedex'), moves: json('moves'), abilities: json('abilities'), items: json('items'), rules: json('rules'), story: json('sinnoh_story'), world: json('sinnoh_world') };
const ROAD = 'ch03_route_204';
const chain = [];
for (let s = db.story.stages[0]; s; s = story.getStage(db, s.nextStageId)) chain.push(s.id);

/** A cast with fixed rolls (`bite`, `wait`) on a clock that stands at 0. */
const cast = (rod, bite, wait = 0, lead = null) => {
  const rolls = [bite, wait];
  return castRod({ rod, lead, rng: () => rolls.shift() ?? 0, now: () => 0 });
};
const CAST = (34 / 30) * 1000;

test('규칙: 낚싯대마다 물 확률과 누를 시간이 다르고, 점착·흡반이 앞에 서면 두 배로 문다', () => {
  expect(['old', 'good', 'super'].map((r) => biteChance(r))).toEqual([25, 50, 75]);
  for (const ability of ['sticky-hold', 'suction-cups']) expect(['old', 'good', 'super'].map((r) => biteChance(r, { ability }))).toEqual([50, 100, 100]);
  expect(biteChance('old', { ability: 'sticky-hold', isEgg: true })).toBe(25);
  expect(biteChance('old', { ability: 'swift-swim' })).toBe(25);
  expect(['old', 'good', 'super'].map((r) => cast(r, 0).limit)).toEqual([1500, 1000, 500]);
  // 1 to 4 times 30 frames until the `!`.
  expect([0, 0.25, 0.5, 0.999].map((w) => Math.round(cast('old', 0, w).waitTo - CAST))).toEqual([1000, 2000, 3000, 4000]);
  expect([cast('old', 0.249).waitTo < cast('old', 0.25).waitTo, Math.round(cast('old', 0.25).waitTo - CAST)]).toEqual([true, (EMPTY_FRAMES / 30) * 1000]);
});

test('규칙: 제때 당기면 낚이고, 느낌표 전이면 이르고, 지나면 달아나고, 안 물면 그대로 끝난다', () => {
  const upTo = (line) => { line.tick(CAST + 1); return line.tick(line.waitTo); };
  for (const [rod, limit] of [['old', 1500], ['good', 1000], ['super', 500]]) {
    const hit = cast(rod, 0);
    expect(hit.phase).toBe('cast');
    expect(hit.pull(100)).toBe('cast'); // still throwing: nothing happens
    expect(hit.tick(CAST + 1)).toBe('wait');
    expect(hit.tick(hit.waitTo - 1)).toBe('wait');
    expect(hit.tick(hit.waitTo)).toBe('bite');
    hit.shown(hit.waitTo + 40); // painted late: the time starts there
    expect(hit.tick(hit.waitTo + 40 + limit)).toBe('bite');
    expect(hit.pull(hit.waitTo + 40 + limit)).toBe('hook');
    expect(hit.over).toBe(true);

    const slow = cast(rod, 0);
    upTo(slow);
    slow.shown(slow.waitTo);
    expect(slow.pull(slow.waitTo + limit + 1)).toBe('late');
    const asleep = cast(rod, 0);
    upTo(asleep);
    asleep.shown(asleep.waitTo);
    expect(asleep.tick(asleep.waitTo + limit + 1)).toBe('late');
    expect(asleep.pull(asleep.waitTo + limit + 2)).toBe('late');
  }
  const early = cast('old', 0);
  early.tick(CAST + 1);
  expect(early.pull(CAST + 500)).toBe('early');
  // The press came before the `!`, only its turn came after.
  const queued = cast('old', 0);
  upTo(queued);
  expect(queued.pull(queued.waitTo - 5)).toBe('early');
  // An empty line looks the same until its time is over.
  const empty = cast('super', 0.99);
  empty.tick(CAST + 1);
  expect(empty.tick(CAST + 3999)).toBe('wait');
  expect(empty.tick(CAST + 4001)).toBe('none');
  const emptyEarly = cast('super', 0.99);
  emptyEarly.tick(CAST + 1);
  expect(emptyEarly.pull(CAST + 2000)).toBe('early');
});

test('모험하기는 낚싯대를 던지지 않고, 연못은 낚싯대마다 다르다', () => {
  const place = story.getStage(db, ROAD);
  const rs = { ...createEmptyRegionState('sinnoh'), stageId: ROAD, bag: { 'old-rod': 1, 'super-rod': 1 }, stageProgress: { spot: 'old' } };
  expect(searchSpots(db, place, rs).every((s) => s.kind === 'walk')).toBe(true);
  expect(story.findWild(db, place, rs, { roamers: false }).spot.kind).toBe('walk');
  expect(rodSpots(db, place, rs).map((s) => s.id)).toEqual(['old', 'super']);
  expect(rodSpots(db, story.getStage(db, 'ch01_route_201'), rs)).toEqual([]);
  for (const [rod, lo, hi] of [['old', 3, 15], ['good', 10, 35]]) {
    for (let i = 0; i < 200; i += 1) {
      const r = rollPond(Math.random, rod);
      expect(r.key === '129' && r.level >= lo && r.level <= hi).toBe(true);
    }
  }
});

test('작명가·기술 매니아·기술 잊기는 어디에도 없다', () => {
  const gone = ['name_rater', 'move_reminder', 'move_deleter'];
  for (const t of db.world.towns) expect(t.facilities.filter((f) => gone.includes(f)), t.id).toEqual([]);
});

/* ------------------------------------------------------------------ */

const save = (extra = {}) => {
  const done = chain.slice(0, chain.indexOf(ROAD));
  return Object.assign(createEmptyRegionState('sinnoh'), {
    started: true, starterSlug: 'turtwig', starterKey: '387', party: [createMon(db, '387', 70)], playerName: '빛나', playerGender: 'female', completedStages: done, stageId: ROAD,
    stageProgress: { dialogueIdx: 100, trainerIdx: 0, afterDialogueIdx: 0, wildSteps: 0, wildNeed: 0 }, visitedFlyIds: ['TWINLEAF_TOWN'],
    bag: { 'old-rod': 1, 'good-rod': 1, 'super-rod': 1 }, ...extra,
  });
};

async function open(page, { size = { width: 1280, height: 800 }, fast = true } = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize(size);
  page.setDefaultTimeout(10000);
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async (fastAnim) => {
    window.__pkFastAnim = fastAnim;
    window.spent = [];
    // What the line does next: `roll` = the first two rolls after a rod is chosen (or `[bite, wait]`), `press` = the phase that is answered.
    window.next = (roll, press = '') => {
      const real = Math.random;
      const rolls = [roll].flat();
      Math.random = () => (rolls.length > 1 ? rolls.shift() : rolls[0]);
      window.press = press;
      setTimeout(() => { Math.random = real; }, 0);
    };
    new MutationObserver(() => {
      const phase = document.querySelector('.pk-fish')?.dataset.pkFish;
      if (!phase || window.press !== phase) return;
      window.press = '';
      document.querySelector('.pk-fish-pull').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
    }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['data-pk-fish'] });
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), { store: { key: 'dc-game:pokemon:fishing-test', set() {} }, points: { balance: () => 5000, spend: (n, why) => { window.spent.push([n, why]); return true; } } });
  }, fast);
  const phase = (id) => expect(page.locator('.pk-fish')).toHaveAttribute('data-pk-fish', id);
  const region = () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
  return {
    errors,
    phase,
    region,
    say: page.locator('.pk-fish .pk-ptp-say'),
    show: (rs, extra = {}) => page.evaluate(async ([over, more]) => {
      const state = window.__pkDebug.getState();
      Object.assign(state, { currentRegion: 'sinnoh', speedMode: false }, more);
      Object.assign(state.regions.sinnoh, { currentFlyId: null, stageProgressMemo: {}, activeBattle: null, repelRemaining: 0 }, over);
      await window.__pkDebug.setState(state);
    }, [rs, extra]),
    fish: () => openPlace(page, 'wild_fish'),
    /** Presses `selector` with the rolls of the cast fixed. */
    go: (selector, roll, press) => page.evaluate(([sel, r, p]) => {
      const node = document.querySelector(sel);
      window.next(r, p);
      node.click();
    }, [selector, roll, press]),
    /** With one rod the button itself throws the line. */
    throwOne: async (roll, press) => {
      const group = page.locator('[data-pk-hub-group][data-pk-hub-holds~="wild_fish"]');
      const held = await group.count();
      if (held) await group.first().click();
      await page.evaluate(([sel, r, p]) => {
        const node = document.querySelector(sel);
        window.next(r, p);
        node.click();
      }, [`${held ? '.pk-hub-menu ' : ''}[data-pk-facility="wild_fish"]`, roll, press]);
    },
    async fits() {
      const over = await page.evaluate(() => {
        const box = document.querySelector('.pk-fish')?.closest('.pk-modal').getBoundingClientRect();
        const out = [...document.querySelectorAll('.pk-fish :is(button, canvas, .pk-ptp-say)')].filter((n) => {
          const r = n.getBoundingClientRect();
          return r.width && (r.right > box.right + 0.5 || r.left < box.left - 0.5 || r.bottom > box.bottom + 0.5 || n.scrollWidth > n.clientWidth + 1);
        });
        return [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight, out.length];
      });
      expect(Math.max(...over), String(over)).toBeLessThanOrEqual(0);
    },
    shot: async (name) => { if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/${name}-${size.width}.png` }); },
  };
}

for (const size of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`화면(${size.width}): 낚싯대를 고르고, 이르거나 늦거나 안 물면 그 자리에서 다시, 제때 당기면 배틀`, async ({ page }) => {
    const g = await open(page, { size });
    await g.show(save());
    const button = page.locator('.pk-controls-slot [data-pk-facility="wild_fish"]');
    await expect(button).toHaveText('낚시');
    await g.fish();
    await expect(page.locator('.pk-fish-pick')).toHaveText(['낡은낚싯대1 P', '좋은낚싯대1 P', '대단한낚싯대1 P']);
    await expect(page.locator('.pk-fish-pick img')).toHaveCount(3);
    await expect(page.locator('.pk-fish-scene')).toHaveAttribute('data-ready', '1');
    await expect(g.say).toHaveText('어느 낚싯대로 낚시할까요?');
    await g.fits();
    await g.shot('fish-rods');

    await g.go('[data-pk-fish-rod="old"]', 0.99); // nothing bites
    await expect(page.locator('.pk-fish-pull')).toHaveText('당긴다');
    await expect(page.locator('.pk-fish-rod')).toHaveText('낡은낚싯대');
    await g.phase('none');
    await expect(g.say).toContainText('아무것도 물지 않았어요');
    await g.fits();
    await g.shot('fish-none');
    await page.waitForTimeout(450);
    await g.go('[data-pk-fish-act="again"]', [0, 0.99], 'wait'); // pressed too early; the longest wait, so a slow frame does not step over it
    await g.phase('early');
    await expect(g.say).toContainText('너무 일찍');
    await page.waitForTimeout(450);
    await page.locator('[data-pk-fish-act="rods"]').click();
    await g.phase('ask');
    await g.go('[data-pk-fish-rod="super"]', 0); // nobody presses
    await g.phase('bite');
    // A press meant for the `!` does not throw the line again: it comes with the very change to "too late".
    await page.evaluate(async () => {
      const box = document.querySelector('.pk-fish');
      while (box.dataset.pkFish !== 'late') await new Promise(requestAnimationFrame);
      document.querySelector('[data-pk-fish-act="again"]').click();
    });
    await expect(g.say).toContainText('한발 늦었어요');
    await g.phase('late');
    expect((await g.region()).activeBattle).toBeFalsy();
    await page.waitForTimeout(450);
    await g.go('[data-pk-fish-act="again"]', 0, 'bite');
    await expect.poll(async () => (await g.region()).activeBattle?.kind).toBe('wild');
    const battle = (await g.region()).activeBattle;
    expect(['119', '130', '340']).toContain(battle.enemySide.team[0].key);
    expect(battle).toMatchObject({ stageId: ROAD, bg: expect.stringContaining('water') });
    await expect(page.locator('.pk-fish')).toHaveCount(0);
    // Four lines thrown, 1 P each: neither the early or late press nor the guarded one costs anything.
    expect(await page.evaluate(() => window.spent.map(([n]) => n))).toEqual([1, 1, 1, 1]);
    expect(g.errors).toEqual([]);
  });
}

test('화면: 낚싯대가 하나면 묻지 않고 던진다. 버튼이 값을 먼저 말하고, 포인트가 모자라면 던지지 않는다', async ({ page }) => {
  const g = await open(page, { size: { width: 390, height: 844 } });
  await g.show(save({ bag: { 'good-rod': 1 } }));
  await expect(page.locator('.pk-controls-slot [data-pk-facility="wild_fish"]')).toHaveText('낚시1 P');
  await g.throwOne(0.99);
  await g.phase('none');
  await expect(page.locator('.pk-fish-rod')).toHaveText('좋은낚싯대');
  await expect(page.locator('.pk-fish-pick')).toHaveCount(0);
  await expect(page.locator('[data-pk-fish-act="rods"]')).toHaveCount(0); // no other rod to change to
  expect(await page.evaluate(() => window.spent.map(([n]) => n))).toEqual([1]);
  await g.fits();
  await page.locator('.pk-close-btn').click();
  // Two rods: asked again, and nothing is paid before the answer.
  await g.show(save({ bag: { 'old-rod': 1, 'good-rod': 1 } }));
  await expect(page.locator('.pk-controls-slot [data-pk-facility="wild_fish"]')).toHaveText('낚시');
  await g.fish();
  await g.phase('ask');
  await expect(page.locator('.pk-fish-pick')).toHaveCount(2);
  expect(await page.evaluate(() => window.spent.length)).toBe(1);
  expect(g.errors).toEqual([]);
});

test('화면: 평소 속도에서 느낌표가 뜬 뒤 스페이스로 낚고, 닫으면 아무 일도 없고, 스피드 모드도 눌러야 한다', async ({ page }) => {
  const g = await open(page, { fast: false });
  await g.show(save({ bag: { 'old-rod': 1 }, currentFlyId: 'TWINLEAF_TOWN' }));
  await expect(page.locator('.pk-controls-slot [data-pk-facility="wild_surf"], .pk-controls-slot [data-pk-hub-holds~="wild_surf"]')).toHaveCount(0);
  await expect(page.locator('.pk-controls-slot [data-pk-facility="wild_fish"], .pk-controls-slot [data-pk-hub-holds~="wild_fish"]')).toBeVisible();
  await g.throwOne(0.2);
  await g.phase('cast');
  await g.phase('wait');
  await page.waitForTimeout(150);
  await g.shot('fish-wait');
  await page.locator('.pk-close-btn').click();
  await page.waitForTimeout(3500); // the `!` would have come and gone
  expect((await g.region()).activeBattle).toBeFalsy();
  await expect(page.locator('.pk-fish')).toHaveCount(0);

  await g.throwOne(0);
  await g.phase('bite');
  await page.keyboard.press('Space');
  await g.phase('hook');
  await g.shot('fish-hook');
  await expect.poll(async () => (await g.region()).activeBattle?.special?.kind).toBe('wild');
  expect((await g.region()).activeBattle).toMatchObject({ stageId: null, kind: 'wild' });
  await expect(page.locator('.pk-cmd-fight')).toBeEnabled({ timeout: 20000 });

  await g.show(save({ bag: { 'old-rod': 1 }, currentFlyId: 'TWINLEAF_TOWN' }), { speedMode: true });
  await g.throwOne(0);
  await g.phase('bite');
  await g.shot('fish-bite');
  await g.phase('late'); // 1.5 seconds without a press
  expect((await g.region()).activeBattle).toBeFalsy();
  expect(g.errors).toEqual([]);
});

test('화면: 움직임 줄이기에서도 느낌표가 뜨고, 싸울 포켓몬이 없으면 던지지 않는다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const g = await open(page, { fast: false, size: { width: 390, height: 844 } });
  await g.show(save({ party: [{ ...createMon(db, '387', 70), hp: 0 }] }));
  await g.fish();
  await expect(page.locator('.pk-fish')).toHaveCount(0);
  await g.show(save());
  await g.fish();
  await g.go('[data-pk-fish-rod="old"]', 0);
  await g.phase('bite');
  await g.shot('fish-bite');
  await page.locator('.pk-fish-scene').click(); // anywhere in the window
  await expect.poll(async () => (await g.region()).activeBattle?.kind).toBe('wild');
  expect(g.errors).toEqual([]);
});
