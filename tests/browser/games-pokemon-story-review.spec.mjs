/** The story of every region read through in developer mode: no line is left out of the list, and a scene is told without moving the save. */
import { test, expect } from '@playwright/test';
import { registerRegions } from '../../public/v2/games/pokemon/engine/region.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { createEmptyRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { syncRivalName } from '../../public/v2/games/pokemon/engine/story.mjs';
import { reviewAxes, reviewPicks, storyReview } from '../../public/v2/games/pokemon/engine/story_review.mjs';
import { expectNoOverflow, gameData, openGame, openRegions, readRegions, readState } from './games-kit.mjs';

const regions = readRegions();
registerRegions(regions);
const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items', 'rules'].map((name) => [name, gameData(name)]));
const dbOf = (id) => ({
  ...shared, region: regions.find((r) => r.id === id), story: gameData(`${id}_story`), world: gameData(`${id}_world`),
  rules: { ...shared.rules, ...gameData(`${id}_rules`) }, facilities: gameData(`${id}_facilities`),
});
/** Spoken by nobody: names, signs, buttons, goals. */
const NOT_SAID = new Set(['nameKo', 'titleKo', 'descKo', 'locationKo', 'goalKo', 'winKo', 'healBy', 'jobKo', 'sceneCut', 'emptyKo', 'landKo', 'label', 'placeKo',
  'giverKo', 'hiddenKo', 'subtitleKo', 'nickname', 'name', 'appKo', 'source', 'adapted', 'scenery']);

const plain = (text) => text.replace('{hand}', '오른손').replace('{size}', '30.0cm');

for (const id of openRegions()) {
  test(`${id}: 모든 이야기·배틀·마을 사람 대사가 목록에 빠짐없이 있다`, () => {
    const db = dbOf(id);
    const rs = { ...createEmptyRegionState(id), rivalName: '나라' };
    /** Every line of the data files, with the other friend called as the hero of this gender hears it. */
    const linesFor = (playerGender) => {
      syncRivalName(db, { ...rs, playerGender });
      const out = [];
      const collect = (node, key, path) => {
        if (typeof node === 'string') {
          if (/[가-힣]/.test(node) && !NOT_SAID.has(key)) out.push({ text: plain(node), path });
        } else if (Array.isArray(node)) node.forEach((v) => collect(v, key, path));
        else if (node) for (const [k, v] of Object.entries(node)) collect(v, k, `${path}.${k}`);
      };
      for (const stage of db.story.stages) {
        const maps = Object.values(stage.variants?.map || {});
        // What every branch tells in its own words is never read from the stage itself.
        const own = Object.fromEntries(Object.entries(stage).filter(([k]) => !(stage.variants?.map.default && maps.every((m) => k in m))));
        collect(own, '', stage.id);
      }
      collect([db.world.people, db.world.gifts, db.world.towns.map((t) => [t.npc, t.extraTrainers]), db.world.leads?.map((l) => l.hintKo)], '', 'world');
      for (const h of db.facilities.houses || []) collect([h.lines, h.heal, h.books].flat().map((x) => x?.pages), '', h.id);
      return out;
    };
    const [asBoy, asGirl] = ['male', 'female'].map(linesFor);

    // Every combination of hero, partner and choices.
    const combos = reviewAxes(db).reduce((all, { path, options }) => all.flatMap((c) => options.map((o) => ({ ...c, [path]: o.value }))), [{}]);
    const said = new Set();
    for (const picks of combos) {
      const chapters = storyReview(db, { ...rs, playerGender: picks.playerGender }, picks);
      const events = chapters.flatMap((c) => c.places.flatMap((p) => p.events));
      expect(new Set(events.map((e) => e.id)).size).toBe(events.length);
      expect(events.every((e) => e.titleKo && e.lines.length && e.lines.every((l) => l.text))).toBe(true);
      expect(new Set(chapters.flatMap((c) => c.places.map((p) => p.stageId))).size).toBeGreaterThan(db.story.stages.length * 0.95);
      for (const e of events) for (const l of e.lines) said.add(l.text);
    }
    const names = (text) => text.replace(/\{[^}]+\}/g, '…');
    const heard = new Set([...said].map(names));
    expect(asBoy.filter(({ text }, i) => !heard.has(names(text)) && !heard.has(names(asGirl[i].text))).map(({ text, path }) => `${path}: ${text}`)).toEqual([]);
    expect(reviewPicks(db, rs).playerGender).toBe('male');
  });
}

for (const size of [{ width: 1280, height: 800 }, { width: 375, height: 667 }]) {
  test(`개발자 모드(${size.width}): 장면을 골라 무대에서 보고, 앞뒤로 넘기고, 그만 보면 있던 자리다`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewportSize(size);
    await openGame(page, { isAdmin: true });
    const openDev = () => page.evaluate(() => window.__pkDebug.openMenu('dev'));
    await page.evaluate(async (rs) => {
      const state = window.__pkDebug.getState();
      state.currentRegion = 'sinnoh';
      Object.assign(state.regions.sinnoh, rs);
      await window.__pkDebug.setState(state);
    }, { started: true, starterSlug: 'turtwig', starterKey: '387', playerName: '나라', party: [createMon(dbOf('sinnoh'), '387', 20)], stageId: 'ch03_valley_windworks' });
    await openDev();
    await expect(page.locator('[data-pk-dev="review"]')).toHaveCount(0); // only with dev mode on
    await page.locator('[data-pk-modal="dev"]').getByRole('switch', { name: '개발자 모드' }).click();
    await page.locator('[data-pk-dev="review"]').click();
    const list = page.locator('[data-pk-modal="story-review"]');
    await expect(list.locator('.pk-rv-place.is-now')).toBeInViewport(); // opens at the place the save stands at
    const before = await readState(page);

    await list.locator('[data-pk-review-pick="chapter"]').selectOption('2');
    await expectNoOverflow(page);
    for (const b of await list.locator('.pk-rv-place .pk-pt-btn').all()) {
      const box = await b.evaluate((n) => [n.scrollWidth - n.clientWidth, n.getBoundingClientRect().height]);
      expect(box[0]).toBeLessThanOrEqual(0);
      expect(box[1]).toBeGreaterThanOrEqual(40);
    }
    if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/review-list-${size.width}.png` });
    await list.locator('[data-pk-review="ch02_oreburgh_gym:boss"]').click();
    const bar = page.locator('.pk-rv-bar');
    await expect(bar).toContainText('배틀 · 무쇠체육관 관장 강석');
    const key = (id) => page.locator(`[data-pk-review-key="${id}"]`);
    const words = page.locator('.pk-dialogue');
    const first = await words.innerText();
    await key('next').click();
    await expect.poll(() => words.innerText()).not.toBe(first);
    await page.keyboard.press('ArrowLeft');
    await expect.poll(() => words.innerText()).toBe(first);
    await words.click();
    await expect.poll(() => words.innerText()).not.toBe(first);
    if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/review-${size.width}.png` });
    await expectNoOverflow(page);

    // Into the next scene and back to the last line of this one.
    await key('next-scene').click();
    await expect(bar).toContainText('마무리 이야기');
    await key('back').click();
    await expect(bar).toContainText('배틀 · 무쇠체육관 관장 강석');

    // Another partner: the rival comes with another team, the scene stays.
    await key('list').click();
    await list.locator('[data-pk-review-pick="chapter"]').selectOption('1');
    await list.locator('[data-pk-review="ch01_starter_pick:rival"]').click();
    await expect(bar).toContainText('라이벌');
    const team = async () => {
      for (let i = 0; i < 20 && !(await bar.innerText()).includes('Lv.'); i += 1) await key('next').click();
      return bar.innerText();
    };
    const one = await team();
    await key('list').click();
    await list.locator('[data-pk-review-pick="starterKey"]').selectOption('393');
    await list.locator('[data-pk-review="ch01_starter_pick:rival"]').click();
    expect(await team()).not.toBe(one);

    await key('stop').click();
    await expect(bar).toHaveCount(0);
    const after = await readState(page);
    expect(after.regions.sinnoh).toEqual(before.regions.sinnoh);

    // The same place played for real.
    await openDev();
    await page.locator('[data-pk-dev="review"]').click();
    await list.locator('[data-pk-review-pick="chapter"]').selectOption('2');
    await list.locator('[data-pk-review-go="ch02_oreburgh_gym"]').click();
    await expect.poll(async () => (await readState(page)).regions.sinnoh.stageId).toBe('ch02_oreburgh_gym');
    expect(errors).toEqual([]);
  });
}
