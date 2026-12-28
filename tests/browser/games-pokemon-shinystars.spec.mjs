/** 이로치가 배틀에 나설 때의 별: 야생, 상대, 내 포켓몬 모두, 나올 때마다 한 번. */
import { test, expect } from '@playwright/test';
import { shinyFrames, SHINY_BURST_MS } from '../../public/v2/games/pokemon/ui/shiny_show.mjs';

test.use({ actionTimeout: 8000 });

test('별의 움직임: 일곱 개가 돌며 퍼지고, 작은 별이 이어지고, 화면 밖으로 나가지 않고 끝난다', () => {
  const step = shinyFrames(() => 0.5);
  const frames = [];
  for (let f = step(); f; f = step()) frames.push(f);
  expect(frames).toHaveLength(49);
  const far = (s) => Math.hypot(s.x, s.y);
  const ring = (i) => frames[i].slice(0, 7).map(far);
  expect(Math.max(...ring(0)) - Math.min(...ring(0))).toBeLessThan(0.001); // a true circle
  expect(ring(20)[0]).toBeGreaterThan(ring(5)[0]);
  expect(ring(5)[0]).toBeGreaterThan(ring(0)[0]);
  // The first star has gone round more than half a turn by the end of its life.
  const angle = (s) => Math.atan2(s.y, s.x);
  let turned = 0;
  for (let i = 1; i < 26; i += 1) turned += Math.atan2(Math.sin(angle(frames[i][0]) - angle(frames[i - 1][0])), Math.cos(angle(frames[i][0]) - angle(frames[i - 1][0])));
  expect(Math.abs(turned)).toBeGreaterThan(Math.PI);
  for (const s of frames.flat()) {
    expect((far(s) + s.scale) * (4096 / 172)).toBeLessThan(92); // half of the canvas
    expect(s.alpha).toBeGreaterThanOrEqual(0);
    expect(s.alpha).toBeLessThanOrEqual(1);
  }
  expect(frames.at(-1).every((s) => s.scale < 0.5)).toBe(true);
  expect(SHINY_BURST_MS).toBeLessThan(1000);
});

const TRAINER = { titleKo: '반바지꼬마', nameKo: '용태', prizeMult: 4, party: [{ key: '399', level: 5 }, { key: '396', level: 6 }] };

/** A battle (`kind`) or the road; `shiny` = whose Pokémon are shiny. Every star show is noted in `window.stars`. */
async function open(page, { kind = null, shiny = [], fast = false, size = { width: 1280, height: 800 } }) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize(size);
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async (o) => {
    window.__pkFastAnim = true;
    window.stars = [];
    new MutationObserver((list) => {
      for (const n of list.flatMap((m) => [...m.addedNodes])) {
        if (n.className !== 'pk-shiny-fx') continue;
        const [box, sprite] = [n, n.parentElement.querySelector('.pk-sprite')].map((x) => x.getBoundingClientRect());
        window.stars.push({
          side: n.closest('.pk-actor-enemy') ? 'enemy' : 'player', trainer: sprite === null || n.parentElement.querySelector('.pk-is-trainer') !== null,
          off: Math.round(Math.abs(box.left + box.width / 2 - sprite.left - sprite.width / 2)), wide: box.width / Math.min(sprite.width, sprite.height),
        });
      }
    }).observe(document.documentElement, { childList: true, subtree: true });
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), {
      store: { key: 'dc-game:pokemon:shinystars-test', set() {} }, points: { balance: () => 50, spend: () => true },
    });
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const { createBattle } = await import('/v2/games/pokemon/engine/battle.mjs');
    const debug = window.__pkDebug, db = debug.getDb(), save = debug.getState();
    const make = (key, level, who) => createMon(db, key, level, { shiny: o.shiny.includes(who), moves: ['splash'] });
    const ids = db.story.stages.map((s) => s.id);
    save.currentRegion = 'sinnoh';
    const rs = save.regions.sinnoh;
    Object.assign(rs, {
      started: true, starterSlug: 'chimchar', starterKey: '390', money: 5000, badges: ['1'], stageId: 'ch02_route_203',
      completedStages: ids.slice(0, ids.indexOf('ch02_route_203')), stageProgress: { dialogueIdx: 100, trainerIdx: 0, faced: 0, rivalDone: true, scenes: { rival: 99, rivalWon: 99 } },
      party: [make('392', 40, 'lead'), make('448', 40, 'second')], bag: { 'poke-ball': 5 },
    });
    if (o.kind) {
      const stage = db.story.stages.find((s) => s.id === rs.stageId);
      const base = { regionState: rs, stageId: rs.stageId, bg: stage.bg, enemyGround: stage.enemyGround, playerGround: stage.playerGround };
      createBattle(db, o.kind === 'wild' ? { ...base, kind: 'wild', wildMon: make('399', 5, 'foe'), catchable: true } : { ...base, kind: 'trainer', enemyTrainer: o.trainer });
    }
    window.__pkFastAnim = o.fast;
    await debug.setState(save);
  }, { kind, shiny, fast, trainer: TRAINER });
  return errors;
}
const sides = (page) => page.evaluate(() => window.stars.map((s) => s.side));
const gone = (page) => expect(page.locator('.pk-shiny-fx')).toHaveCount(0, { timeout: 8000 });

for (const size of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`이로치를 만나면 별이 뜨고, 내보내는 이로치도 나올 때마다 뜬다 (${size.width})`, async ({ page }) => {
    const errors = await open(page, { shiny: ['second'], size });
    // The lowest roll of every dice: the one that turns up is shiny.
    await page.evaluate(() => { Math.random = () => 0; });
    await page.locator('.pk-controls-slot [data-pk-action="wild"]').first().click();
    await expect(page.locator('.pk-actor-enemy .pk-shiny-fx')).toBeVisible();
    await page.waitForTimeout(330);
    if (process.env.PK_SHOTS_DIR) await page.locator('.pk-stage').first().screenshot({ path: `${process.env.PK_SHOTS_DIR}/shiny-wild-${size.width}.png` });
    await gone(page);
    expect(await sides(page)).toEqual(['enemy']); // the first of the party is an ordinary one
    const [star] = await page.evaluate(() => window.stars);
    expect(star).toMatchObject({ trainer: false });
    expect(star.off).toBeLessThanOrEqual(1);
    expect(star.wide).toBeCloseTo(184 / 80, 1);
    await page.evaluate(() => { Math.random = () => 0.5; });
    await page.locator('.pk-cmd-mon:enabled').click();
    await page.locator('.pk-ptb .pk-ptc').nth(1).click();
    await page.locator('[data-pk-battle-cmd="switch"]').click();
    await expect(page.locator('.pk-actor-player .pk-shiny-fx')).toBeVisible();
    await page.waitForTimeout(200);
    if (process.env.PK_SHOTS_DIR) await page.locator('.pk-stage').first().screenshot({ path: `${process.env.PK_SHOTS_DIR}/shiny-own-${size.width}.png` });
    await gone(page);
    expect(await sides(page)).toEqual(['enemy', 'player']);
    // The turn is over and the battle drawn anew: nobody has come on, so no stars.
    await expect(page.locator('.pk-cmd-pad')).toBeVisible({ timeout: 15000 });
    await page.waitForTimeout(500);
    expect(await sides(page)).toEqual(['enemy', 'player']);
    expect(errors).toEqual([]);
  });
}

test('이로치가 아니면 별이 없고, 움직임을 줄인 화면에서는 뜨지 않는다', async ({ page }) => {
  await open(page, { kind: 'trainer', shiny: [] });
  await page.waitForTimeout(600);
  expect(await sides(page)).toEqual([]);
  await open(page, { kind: 'wild', shiny: ['foe', 'lead'], fast: true });
  await page.waitForTimeout(600);
  expect(await sides(page)).toEqual([]);
});

test('배틀을 떠나면 남은 별도 함께 사라진다', async ({ page }) => {
  await open(page, { kind: 'wild', shiny: ['foe', 'lead'] });
  await expect(page.locator('.pk-shiny-fx')).toHaveCount(2);
  await page.evaluate(async () => {
    const save = window.__pkDebug.getState();
    save.regions.sinnoh.activeBattle = null;
    await window.__pkDebug.setState(save);
  });
  await expect(page.locator('.pk-shiny-fx')).toHaveCount(0, { timeout: 400 });
});
