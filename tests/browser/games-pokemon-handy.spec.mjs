/** 자잘한 편의: 가이드 접기, 도로 타운맵, 기술 떠올리기, 성격 민트, 최근에 쓴 도구. */
import { test, expect } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';

/** Opens a place of the board: a button of its own, or an entry of the group that holds it (`마을 시설`, `야외 활동`). */
async function openPlace(page, id) {
  const button = page.locator(`[data-pk-facility="${id}"], [data-pk-hub-holds~="${id}"]`).first();
  await button.click();
  if (await button.getAttribute('data-pk-hub-group')) await page.locator(`.pk-hub-menu [data-pk-facility="${id}"]`).click();
}

const ROOT = new URL('../../public/v2/games/pokemon/', import.meta.url);
const json = (name) => JSON.parse(readFileSync(new URL(`data/${name}.json`, ROOT)));
const db = { pokedex: json('pokedex'), moves: json('moves'), items: json('items'), abilities: json('abilities'), rules: json('rules'), story: json('sinnoh_story'), world: json('sinnoh_world') };
const MINTS = Object.values(db.items).filter((it) => it.mint);

test('성격 민트 21종: 능력만 바뀌고 원래 성격은 남으며, 마을마다 두 종류씩 판다', () => {
  expect(MINTS).toHaveLength(21);
  for (const it of MINTS) {
    expect(db.rules.natures.find((n) => n.slug === it.mint).name_ko + '민트').toBe(it.nameKo);
    expect(existsSync(new URL(`assets/${it.icon}`, ROOT)), it.icon).toBe(true);
  }
  const shops = db.world.towns.filter((t) => t.hasCenter && !t.facilities.includes('dept_store'));
  for (const t of shops) expect(story.getTownMints(db, t), t.nameKo).toHaveLength(2);
  expect(new Set(shops.flatMap((t) => t.mints)).size).toBe(21);

  const rs = createEmptyRegionState('sinnoh');
  const mon = createMon(db, '445', 80, { nature: 'modest', ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 } });
  Object.assign(rs, { party: [mon], bag: { 'jolly-mint': 2, 'modest-mint': 1 } });
  const before = { ...mon.stats };
  expect(story.useFieldItem(db, rs, 'jolly-mint', 0).ok).toBe(true);
  expect(mon).toMatchObject({ nature: 'modest', mint: 'jolly' });
  expect(mon.stats.spe).toBeGreaterThan(before.spe);
  expect(mon.stats.spa).toBeLessThan(before.spa);
  expect(story.useFieldItem(db, rs, 'jolly-mint', 0).ok).toBe(false);
  expect(rs.bag['jolly-mint']).toBe(1);
  expect(normalizeRegionState(JSON.parse(JSON.stringify(rs))).party[0].mint).toBe('jolly');
  expect(story.useFieldItem(db, rs, 'modest-mint', 0).ok).toBe(true);
  expect(mon.mint).toBeUndefined();
  expect(mon.stats).toEqual(before);
});

test('기술 떠올리기: 하트비늘 한 개가 들고, 없거나 배틀 중이면 못 한다', () => {
  const rs = createEmptyRegionState('sinnoh');
  const mon = createMon(db, '445', 80);
  const at = { area: 'party', idx: 0 };
  Object.assign(rs, { party: [mon], money: 90000, bag: {} });
  const [past] = story.getLearnablePastMoves(db, mon);
  const first = mon.moves[0].slug;
  expect(story.remindMove(db, rs, at, past.slug, 0).reason).toContain('하트비늘이 없어요');
  expect(mon.moves[0].slug).toBe(first);
  rs.bag['heart-scale'] = 2;
  expect(story.remindMove(db, rs, at, past.slug, null).ok).toBe(false);
  expect(rs.bag['heart-scale']).toBe(2);
  expect(story.remindMove(db, rs, at, past.slug, 0)).toMatchObject({ ok: true, learned: past.slug, replaced: first });
  expect([mon.moves[0].slug, rs.bag['heart-scale'], rs.money]).toEqual([past.slug, 1, 90000]);
  rs.activeBattle = { outcome: null };
  const [next] = story.getLearnablePastMoves(db, mon);
  expect(story.remindMove(db, rs, at, next.slug, 0).reason).toContain('배틀이 끝난 뒤');
});

async function open(page, patch) {
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async (over) => {
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), {
      store: { key: 'dc-game:pokemon:handy-test', set() {} }, points: { balance: () => 50, spend: () => true },
    });
    const { createMon: make } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const debug = window.__pkDebug;
    const save = debug.getState();
    save.currentRegion = 'sinnoh';
    const ids = debug.getDb().story.stages.map((s) => s.id);
    Object.assign(save.regions.sinnoh, {
      started: true, starterSlug: 'turtwig', starterKey: '387', money: 90000, badges: ['1', '2', '3'], hms: ['fly'],
      completedStages: ids.slice(0, ids.indexOf(over.stageId) + 1), stageProgress: { dialogueIdx: 100, trainerIdx: 100, bossDone: true, rivalDone: true, afterDialogueIdx: 100 },
      visitedFlyIds: ['TWINLEAF_TOWN', 'JUBILIFE_CITY', 'OREBURGH_CITY'],
      party: [make(debug.getDb(), '445', 60, { shiny: false, nature: 'modest' }), make(debug.getDb(), '398', 50, { shiny: false })], ...over,
    });
    await debug.setState(save);
  }, patch);
}
const region = (page) => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
const shot = async (page, name) => {
  if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/${name}.png` });
};

test('무대의 타운맵: 아직 안 가 본 마을은 회색이고, 가 보면 색이 돌아온다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, { stageId: 'ch02_route_203' });
  const veils = page.locator('.pk-town-map .pk-town-veil');
  const grey = () => page.evaluate(() => {
    const [map, all] = [document.querySelector('.pk-town-canvas').getBoundingClientRect(), [...document.querySelectorAll('.pk-town-veil')]];
    const { places, image } = window.__pkDebug.getDb().mapInfo;
    return places.filter((p) => p.rects.every(([x, y, w, h]) => all.some((n) => {
      const box = n.getBoundingClientRect();
      const [cx, cy] = [map.left + (x + w / 2) / image.width * map.width, map.top + (y + h / 2) / image.height * map.height];
      return box.left < cx && box.right > cx && box.top < cy && box.bottom > cy;
    }))).map((p) => p.id);
  });
  await expect(veils.first()).toHaveCSS('backdrop-filter', /grayscale/);
  const before = await grey();
  expect(before).toContain('SNOWPOINT_CITY');
  expect(before).toContain('ETERNA_CITY');
  for (const id of ['TWINLEAF_TOWN', 'JUBILIFE_CITY', 'OREBURGH_CITY']) expect(before).not.toContain(id);
  await shot(page, 'road-map-grey');
  // The same towns as on the town map itself.
  await page.locator('.pk-quick-btn[data-menu="map"]').click();
  const locked = await page.locator('.pk-tmap-zone.is-locked').evaluateAll((all) => all.map((n) => n.dataset.pkMapZone));
  expect(before.sort()).toEqual(locked.sort());
  await page.keyboard.press('Escape');
  await page.evaluate(async () => {
    const save = window.__pkDebug.getState();
    save.regions.sinnoh.visitedFlyIds.push('ETERNA_CITY');
    await window.__pkDebug.setState(save);
  });
  await expect.poll(grey).not.toContain('ETERNA_CITY');
});

for (const [label, size] of [['pc', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]]) {
  test(`화면(${label}): 가이드 스위치, 도로 타운맵, 최근 도구, 기술 떠올리기, 민트 매장`, async ({ page }) => {
    await page.setViewportSize(size);
    await open(page, { stageId: 'ch02_route_203', bag: { 'rare-candy': 5, potion: 3, 'jolly-mint': 1, 'heart-scale': 1 } });
    // Road = the region map with the player on it.
    await expect(page.locator('.pk-town-map')).toBeVisible();
    await expect(page.locator('.pk-town-map')).toHaveAttribute('data-pk-town-map-id', 'ROUTE_203');
    await expect(page.locator('.pk-town-name')).toHaveText('203번도로');
    await expect(page.locator('.pk-town-player')).toBeVisible();
    await expect(page.locator('[data-pk-action="wild"]')).toBeEnabled();
    await shot(page, `road-map-${label}`);
    // Guide: off until it is wanted; on and off with the same switch, right above the game.
    const guide = page.locator('.pk-journey');
    const arrow = page.locator('[data-pk-guide-toggle]');
    const top = () => page.locator('.pk-stage').evaluate((n) => n.getBoundingClientRect().top);
    const shut0 = await top();
    await expect(guide.locator('.pk-journey-goal')).toBeHidden();
    await arrow.click();
    await expect(arrow).toHaveAttribute('aria-checked', 'true');
    await expect(guide.locator('.pk-journey-goal')).toBeVisible();
    const open0 = await top();
    await arrow.click();
    await expect(guide.locator('.pk-journey-goal')).toBeHidden();
    await expect(arrow).toHaveAttribute('aria-checked', 'false');
    expect(await top()).toBe(shut0);
    // Only a small tab is left, and the game moves up into the room of the line.
    await expect(arrow).toHaveText('가이드');
    expect(await arrow.evaluate((n) => [n.offsetHeight <= 20, n.offsetWidth < 90])).toEqual([true, true]);
    expect(open0 - await top()).toBeGreaterThan(13);
    await shot(page, `guide-off-${label}`);
    await arrow.click();
    await expect(guide.locator('.pk-journey-goal')).toBeVisible();
    // Bag: the last used item again, without looking for it.
    await page.locator('[data-menu="bag"]').click();
    const bag = page.locator('[data-pk-modal="bag"]');
    await expect(bag.locator('[data-pk-bag-recent]')).toHaveCount(0);
    await bag.locator('[data-pk-bag-peek="item:rare-candy"]').click();
    await bag.getByRole('button', { name: '사용한다' }).click();
    await bag.locator('.pk-target-card').nth(1).click();
    await expect.poll(async () => (await region(page)).bag['rare-candy']).toBe(4);
    await page.waitForTimeout(400);
    for (let i = 0; i < 5 && !(await bag.isVisible()); i += 1) await page.keyboard.press('Escape');
    if (!(await bag.isVisible())) await page.locator('[data-menu="bag"]').click();
    await bag.locator('[data-pk-bag-recent="rare-candy"]').click();
    await expect(bag.locator('.pk-bagx-picker .pk-target-card')).toHaveCount(2);
    await shot(page, `bag-recent-${label}`);
    await bag.locator('.pk-bagx-picker .pk-target-card').nth(1).click();
    await expect.poll(async () => (await region(page)).bag['rare-candy']).toBe(3);
    await page.locator('[data-pk-close]').first().click();
    // PC: a forgotten move comes back for a Heart Scale.
    await page.locator('[data-menu="pc"]').click();
    const pc = page.locator('[data-pk-modal="pc-box"]');
    await pc.locator('[data-pk-drop-area="party"]').first().click();
    await pc.locator('[data-pk-pc-menu="detail"]').click();
    await pc.locator('[data-pk-detail="remind"]').click();
    const first = page.locator('[data-pk-remind]').first();
    const slug = await first.getAttribute('data-pk-remind');
    await shot(page, `remind-list-${label}`);
    await first.click();
    await page.locator('[data-pk-forget="0"]').click();
    await expect.poll(async () => (await region(page)).party[0].moves[0].slug).toBe(slug);
    const after = await region(page);
    expect([after.money, after.bag['heart-scale']]).toEqual([90000, undefined]);
    await expect(page.locator('[data-pk-learn]')).toHaveCount(0);
    await expect(page.locator('[data-pk-scales="0"]')).toBeVisible();
    await shot(page, `remind-done-${label}`);
  });
}

test('민트 매장과 공중날기 표시, 배틀 가방의 최근 도구', async ({ page }) => {
  await open(page, { stageId: 'ch02_jubilife', bag: { potion: 3, 'jolly-mint': 1 }, recentBattleItem: 'potion' });
  await page.locator('[data-menu="map"]').click();
  await expect(page.locator('[data-pk-fly-banner="open"] img')).toBeVisible();
  await expect(page.locator('.pk-tmap')).not.toContainText('✈');
  await shot(page, 'fly');
  await page.locator('[data-pk-close]').first().click();
  await page.locator('[data-pk-facility="center"]').click();
  const center = page.locator('.pk-modal').last();
  await center.getByRole('tab', { name: '사기' }).click();
  await expect(center.locator('.pk-shop-mints')).toBeVisible();
  await expect(center.locator('[data-pk-shop-item$="-mint"]:visible')).toHaveCount(2);
  await center.locator('[data-pk-shop-item="hasty-mint"]:visible').click();
  await shot(page, 'mint-shop');
  await center.locator('.pk-shopx-detail:visible').getByRole('button', { name: '산다' }).click();
  await expect.poll(async () => (await region(page)).bag['hasty-mint']).toBe(1);
  await page.locator('[data-pk-close]').first().click();
  await page.evaluate(async () => {
    const debug = window.__pkDebug;
    const { createBattle } = await import('/v2/games/pokemon/engine/battle.mjs');
    const { createMon: make } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const save = debug.getState();
    const rs = save.regions.sinnoh;
    rs.party[0].hp = 20;
    createBattle(debug.getDb(), { kind: 'wild', wildMon: make(debug.getDb(), '399', 3), stageId: rs.stageId, regionState: rs });
    await debug.setState(save);
  });
  await page.getByRole('button', { name: /^가방/ }).last().click();
  const recent = page.locator('.pk-bag-recent');
  await expect(recent).toHaveAccessibleName('최근 상처약 ×3');
  await shot(page, 'battle-recent');
  await recent.click();
  // Healing items always ask who gets them.
  await page.locator('[data-pk-battle-party="item"] .pk-ptc').first().click();
  await expect.poll(async () => (await region(page)).bag.potion).toBe(2);
});

test('장막 백화점 지하 1층에서 민트 21종을 모두 판다', async ({ page }) => {
  await open(page, { stageId: 'ch06_veilstone_gym' });
  await openPlace(page, 'dept_store');
  await page.locator('[data-pk-floor="B1F"]').click();
  await expect(page.locator('[data-pk-fac-item$="-mint"]')).toHaveCount(21);
  await shot(page, 'dept-mint');
});

test('가이드 접기: 글이 위로 말려 올라가며 닫히고, 도중에 다시 눌러도 제자리로 펴진다', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 640 });
  await open(page, { stageId: 'ch02_route_203' });
  const guide = page.locator('.pk-journey');
  const arrow = page.locator('[data-pk-guide-toggle]');
  await arrow.click();
  await expect(guide).not.toHaveClass(/is-folding|is-off/);
  await page.evaluate(() => { window.__pkFastAnim = false; });
  const height = () => guide.evaluate((n) => n.offsetHeight);
  const full = await height();
  // Held still at the start and in the middle: the words are still there, and go up only, however few they are.
  const mid = await page.evaluate(() => {
    const line = document.querySelector('.pk-journey');
    const words = document.querySelector('.pk-journey-goal');
    words.textContent = '한 줄';
    const before = words.getBoundingClientRect().top;
    document.querySelector('[data-pk-guide-toggle]').click();
    const [run] = line.getAnimations();
    run.pause();
    const upAt = (ms) => { run.currentTime = ms; return before - words.getBoundingClientRect().top; };
    return { start: upAt(0), up: upAt(85), height: line.offsetHeight, shown: words.offsetHeight > 0 };
  });
  expect(Math.abs(mid.start)).toBeLessThan(1);
  expect(mid.shown).toBe(true);
  expect(mid.height).toBeLessThan(full);
  expect(mid.up).toBeGreaterThan(3);
  await arrow.click(); // changed their mind
  await expect(guide).not.toHaveClass(/is-folding|is-off/);
  await expect.poll(height).toBe(full);
  await expect(guide.locator('.pk-journey-goal')).toBeVisible();
  await arrow.click();
  await expect(guide).not.toHaveClass(/is-folding/);
  await expect(guide).toHaveClass(/is-off/);
  await expect(guide.locator('.pk-journey-goal')).toBeHidden();
});
