/** Hoenn put together: every feature is switched on, every facility opens from the board and closes by its × or Escape, and Mega Evolution shows in the battle, the party, the summary, the bag and on the card. Open to everybody since Wave 5. */
import { test, expect } from '@playwright/test';
import { collectDaycareEgg, DAYCARES, depositToDaycare, getDaycareCompatibility, getDaycareStatus, tickDaycareProgress, withdrawFromDaycare } from '../../public/v2/games/pokemon/engine/daycare.mjs';
import { itemSources } from '../../public/v2/games/pokemon/engine/item_sources.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { hasFeature } from '../../public/v2/games/pokemon/engine/region.mjs';
import { createEmptyRegionState, createEmptySave, normalizeSave } from '../../public/v2/games/pokemon/engine/state.mjs';
import { habitatLines } from '../../public/v2/games/pokemon/ui/habitats.mjs';
import { brokenImages, expectNoOverflow, gameData, openFromMenu, openGame, openJohto, openPlace, othersOf, patchState, readState, turnMap } from './games-kit.mjs';

const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items', 'rules'].map((name) => [name, gameData(name)]));
const db = {
  ...shared, region: gameData('regions').find((r) => r.id === 'hoenn'), rules: { ...shared.rules, ...gameData('hoenn_rules') }, story: gameData('hoenn_story'), world: gameData('hoenn_world'),
  facilities: gameData('hoenn_facilities'), frontier: { ...gameData('frontier'), ...gameData('hoenn_frontier') },
};
const STAGES = db.story.stages.map((s) => s.id);
const BADGES = db.rules.badges.map((b) => b.id);
const { megaForms, species } = shared.pokedex;

/* ------------------------------------------------------------------ data */

test('등록: 기능 열일곱 가지가 켜져 있고, 정식 공개되었다', () => {
  // L-121: `playable` was false until Wave 5 opened the region.
  expect(db.region).toMatchObject({ playable: true, status: '플레이 가능', mechanics: ['mega'], files: ['facilities', 'gym_puzzles', 'frontier'] });
  expect(db.region.features).toHaveLength(17);
  for (const id of ['sootGlass', 'regiSeal', 'soaring', 'trickHouse', 'dungeonPuzzle', 'gymPuzzle', 'frontier', 'dive']) expect(hasFeature(db, id), id).toBe(true);
  // L-121: 'dive' left this list when 하나지방 began. It dives as well, in 물결만 and the 해저유적.
  for (const id of othersOf('hoenn')) for (const own of ['sootGlass', 'regiSeal', 'soaring', 'trickHouse', 'mega']) expect(gameData('regions').find((r) => r.id === id).features, `${id} ${own}`).not.toContain(own);
});

test('도감: 211종 모두 얻는 곳이 있고, 도구도 모두 얻는 곳이 있다. 나누어 준 적 없는 돌은 빠진다', () => {
  const dex = shared.pokedex.dexes.hoenn.map(String);
  expect(dex).toHaveLength(211);
  expect(dex.filter((key) => habitatLines(db, {}, key).join().includes('미발견'))).toEqual([]);
  const mine = Object.values(shared.items).filter((i) => i.regionKo === db.region.nameKo && !i.distributionOnly);
  expect(mine.filter((i) => !itemSources(db, i.slug).length).map((i) => i.slug)).toEqual([]);
  expect(Object.values(shared.items).filter((i) => i.distributionOnly).map((i) => i.slug)).toEqual(['diancite']);
});

test('키우미집 두 곳: 117번도로와 배틀리조트는 맡긴 포켓몬도 알도 따로이고, 다른 지방 저장에는 둘째 칸이 생기지 않는다', () => {
  const { breed, second } = DAYCARES;
  const towns = db.world.towns.filter((t) => t.facilities?.some((f) => f.startsWith('daycare')));
  expect([towns.map((t) => [t.nameKo, t.facilities.filter((f) => f.startsWith('daycare'))]), db.facilities.elsewhere.find((e) => e.id === 'daycare').at]).toEqual([[['배틀리조트', ['daycare_second']]], 'hn_rt117']);
  const mon = (key, gender) => createMon(db, key, 20, { gender, shiny: false });
  const rs = { ...createEmptyRegionState('hoenn'), started: true, money: 50000, party: [mon('252', 'm'), mon('263', 'f'), mon('263', 'm'), mon('300', 'f'), mon('261', 'm')] };
  const keys = (house) => getDaycareStatus(db, rs, house).slots.map((slot) => slot?.mon.key ?? null);
  const tick = () => tickDaycareProgress(db, rs, null, 4, { rng: () => 0 });
  for (let i = 0; i < 2; i += 1) expect(depositToDaycare(db, rs, 1).ok).toBe(true);
  // Looked into and played on with: a house nobody used leaves nothing in the save.
  expect([keys(breed), keys(second), tick().eggCreated, 'daycareSecond' in rs]).toEqual([['263', '263'], [null, null], true, false]);
  expect(depositToDaycare(db, rs, 1, second)).toMatchObject({ ok: true, slotIdx: 0 });
  expect([getDaycareCompatibility(db, rs).level, getDaycareCompatibility(db, rs, second).pair]).toEqual([2, false]);
  expect(depositToDaycare(db, rs, 1, second)).toMatchObject({ ok: true, slotIdx: 1 });
  expect([keys(breed), keys(second), rs.party.length]).toEqual([['263', '263'], ['300', '261'], 1]);
  expect([getDaycareCompatibility(db, rs).eggSpeciesKey, getDaycareCompatibility(db, rs, second)]).toMatchObject(['263', { level: 1, eggSpeciesKey: '300' }]);
  // An egg waits at the first house; the second one lays its own.
  const first = rs.daycare.egg;
  const laid = tick();
  expect([laid.eggCreated, laid.egg === rs.daycareSecond.egg, rs.daycareSecond.egg.speciesKey, rs.daycare.egg === first, first.speciesKey]).toEqual([true, true, '300', true, '263']);
  rs.daycareSecond.slots[0].mon.exp += 20000;
  expect(tick().leveled.filter((x) => x.store === 'daycareSecond').map((x) => x.slotIdx)).toContain(0);
  const again = (regions) => normalizeSave(JSON.parse(JSON.stringify({ ...createEmptySave(), currentRegion: 'hoenn', regions }))).regions;
  const saved = again({ hoenn: rs }).hoenn;
  for (const store of ['daycare', 'daycareSecond']) expect([store, saved[store].slots.map((x) => x.mon.uid), saved[store].egg.uid]).toEqual([store, rs[store].slots.map((x) => x.mon.uid), rs[store].egg.uid]);
  expect(again({ hoenn: saved }).hoenn).toEqual(saved);
  expect(again({ hoenn: { ...rs, daycareSecond: { slots: [{ mon: null }], egg: 3, stepCounter: -1 } } }).hoenn.daycareSecond).toEqual({ slots: [null, null], egg: null, stepCounter: 0 });
  // Taking from one leaves the other as it was.
  const before = JSON.stringify(rs.daycare);
  expect(collectDaycareEgg(db, rs, second)).toMatchObject({ ok: true, egg: { speciesKey: '300' } });
  expect([collectDaycareEgg(db, rs, second).ok, withdrawFromDaycare(db, rs, 0, second).mon.key, keys(second), JSON.stringify(rs.daycare) === before]).toEqual([false, '300', [null, '261'], true]);
  expect([collectDaycareEgg(db, rs).egg.speciesKey, withdrawFromDaycare(db, rs, 1).ok, keys(breed), keys(second)]).toEqual(['263', true, ['263', null], [null, '261']]);
  // A save from before, and the other regions: no second house is made up.
  const others = othersOf('hoenn');
  expect(others.length).toBe(4);
  const all = again(Object.fromEntries([...others, 'hoenn'].map((id) => [id, { ...createEmptyRegionState(id), started: true, daycare: { slots: [rs.daycare.slots[0], null], egg: null, stepCounter: 2 } }])));
  for (const [id, state] of Object.entries(all)) {
    tickDaycareProgress(db, state, null, 4, { rng: () => 0 });
    expect([id, 'daycareSecond' in state, state.daycare.slots[0].mon.key]).toEqual([id, false, '263']);
  }
});

/* ------------------------------------------------------------------ on the screen */

async function openHoenn(page, { key = 'dc-game:pokemon:hoenn-ui', points = 500 } = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !m.location().url.endsWith('favicon.ico')) errors.push(`${m.text()} ${m.location().url}`); });
  await page.route(/\/data\/regions\.json$/, (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(gameData('regions').map((r) => (r.id === 'hoenn' ? { ...r, playable: true } : r))) }));
  await openGame(page, { key, points });
  /** Everything is behind the player but `open`, or (`until`) the story up to that place. */
  const at = (stageId, { until = null, open = null, party = [['6', 60, { heldItem: 'charizardite-x' }], ['321', 50], ['384', 70]], ...more } = {}) => patchState(page, async (whole, [stage, ids, badges, hms, team, over]) => {
    const { createEmptyRegionState, normalizeRegionState } = await import('/v2/games/pokemon/engine/state.mjs');
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    whole.currentRegion = 'hoenn';
    whole.regions.hoenn = normalizeRegionState({
      ...createEmptyRegionState('hoenn'), started: true, variant: 'ruby', playerName: '봄이', starterKey: '252', starterSlug: 'treecko', money: 50000, stageId: stage, completedStages: ids, badges, hms,
      stageProgress: { dialogueIdx: 999, afterDialogueIdx: 999, trainerIdx: 999, bossDone: true, rivalDone: true, wildBossDone: true },
      party: team.map(([k, level, opts]) => createMon(window.__pkDebug.getDb(), k, level, { shiny: false, ...opts })), ...over,
    }, 'hoenn');
  }, [stageId, until ? [...new Set([...STAGES.slice(0, STAGES.indexOf(until)), ...(open ? [] : [stageId])])] : STAGES.filter((id) => id !== open), BADGES, db.rules.hms.map((h) => h.id), party,
    { championCleared: !until, nationalDex: !until, bag: { 'mega-bracelet': 1, 'soot-sack': 1, 'eon-flute': 1, 'root-fossil': 1 }, ...more }]);
  return { errors, at, now: async () => (await readState(page)).regions.hoenn };
}
const shot = async (page, name) => { if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/hoenn-ui-${name}.png` }); };

/** Where each window stands, and the name of the window. */
const WINDOWS = [
  ['hn_tw_littleroot', 'lab', 'lab'], ['hn_tw_rustboro', 'fossil', 'fossil'], ['hn_tw_lilycove', 'dept_store', 'dept-store'], ['hn_tw_lilycove', 'move_deleter', 'town-house'],
  ['hn_pg_battle_resort', 'frontier', 'frontier'], ['hn_pg_battle_resort', 'bp_exchange', 'frontier'], ['hn_pg_battle_resort', 'move_tutor', 'frontier'], ['hn_pg_battle_resort', 'daycare_second', 'daycare_second'],
  ['hn_rt113', 'soot_glass', 'soot-glass'], ['hn_trick_house', 'trick_house', 'dungeon-puzzle-house'], ['hn_sealed_chamber', 'regi_seal', 'regi-seal'], ['hn_tw_mossdeep', 'soaring', 'soaring'],
  ['hn_rt117', 'daycare', 'daycare'], ['hn_tw_mauville', 'food_court', 'town-house'], ['hn_tw_mauville', 'tutor_grass_pledge', 'move-tutor'], ['hn_tw_mauville', 'ultimate_studio', 'move-tutor'],
  ['hn_tw_slateport', 'market', 'town-house'], ['hn_tw_lavaridge', 'herb_shop', 'town-house'], ['hn_tw_lavaridge', 'hot_spring', 'town-house'], ['hn_rt114', 'berries', 'berries'],
];
for (const [part, list] of [['앞', WINDOWS.slice(0, 10)], ['뒤', WINDOWS.slice(10)]]) {
  test(`시설(${part}): 단추로 열리고, 밖을 눌러도 남고, ×와 Escape로 닫힌다`, async ({ page }) => {
    test.setTimeout(90000);
    const { errors, at } = await openHoenn(page);
    for (const [stage, id, name] of list) {
      await at(stage);
      for (const way of ['close', 'escape']) {
        await openPlace(page, id);
        const modal = page.locator(`[data-pk-modal="${name}"]`).last();
        await expect(modal, `${stage} ${id}`).toBeVisible();
        expect(await brokenImages(page), id).toEqual([]);
        if (way === 'close') {
          await page.mouse.click(3, 3);
          await expect(modal, `${id}: 밖을 누름`).toBeVisible();
          await modal.locator('[data-pk-close]').first().click();
        } else await page.keyboard.press('Escape');
        await expect(page.locator('.pk-modal-backdrop'), `${id} ${way}`).toHaveCount(0);
      }
    }
    expect(errors).toEqual([]);
  });
}

test('키우미집 두 곳: 117번도로에 맡긴 포켓몬은 배틀리조트에 없고, 저마다 따로 맡고 돌려준다', async ({ page }) => {
  const { errors, at, now } = await openHoenn(page);
  const slots = page.locator('[data-pk-dc-slot]');
  const empty = page.locator('.pk-dc-slot.is-empty');
  const open = async (id, place) => {
    await openPlace(page, id);
    const modal = page.locator(`[data-pk-modal="${id}"]`);
    await expect(modal).toContainText(place);
    await expect(slots).toHaveCount(2);
    return modal;
  };
  const leave = async (modal) => {
    await modal.locator('[data-pk-close]').first().click();
    await expect(page.locator('.pk-modal-backdrop')).toHaveCount(0);
  };
  const kept = async () => { const rs = await now(); return [rs.daycare, rs.daycareSecond].map((house) => house?.slots.map((slot) => slot?.mon.key ?? null)); };
  await at('hn_rt117');
  let modal = await open('daycare', '117번도로');
  await expect(empty).toHaveCount(2);
  await empty.first().locator('[data-pk-dc="deposit"]').click();
  await page.locator('[data-pk-fac-pick="1"]').click();
  await expect.poll(kept).toEqual([['321', null], undefined]);
  await leave(modal);
  await patchState(page, (whole) => { whole.regions.hoenn.stageId = 'hn_pg_battle_resort'; });
  modal = await open('daycare_second', '배틀리조트');
  await expect(modal).not.toContainText('117번도로');
  await expect(empty).toHaveCount(2);
  await shot(page, 'daycare-second');
  await empty.first().locator('[data-pk-dc="deposit"]').click();
  await page.locator('[data-pk-fac-pick="1"]').click();
  await expect.poll(kept).toEqual([['321', null], ['384', null]]);
  await expect(empty).toHaveCount(1);
  await modal.locator('[data-pk-dc="withdraw"]').click();
  await expect.poll(kept).toEqual([['321', null], [null, null]]);
  await leave(modal);
  await patchState(page, (whole) => { whole.regions.hoenn.stageId = 'hn_rt117'; });
  modal = await open('daycare', '117번도로');
  await expect(empty).toHaveCount(1);
  await leave(modal);
  expect((await now()).party.map((mon) => mon.key)).toEqual(['6', '384']);
  expect(errors).toEqual([]);
});

test('체육관: 여덟 곳 모두 본편에서 맵 판이 뜨고, 깨진 그림이 없다', async ({ page }) => {
  test.setTimeout(90000);
  const { errors, at } = await openHoenn(page);
  for (const id of Object.keys(gameData('hoenn_gym_puzzles').gyms)) {
    await at(id, { until: id, open: id, stageProgress: { dialogueIdx: 999, trainerIdx: 0 } });
    await expect(page.locator('.pk-gym-canvas'), id).toHaveAttribute('data-pk-gym-canvas', id);
    expect(await brokenImages(page), id).toEqual([]);
  }
  expect(errors).toEqual([]);
});

test('다이빙: 바닷속을 다녀오면 그곳 그림이 바닷속이 되고, 모험하기나 다른 곳으로 가면 물 위로 돌아온다', async ({ page }) => {
  const { errors, at, now } = await openHoenn(page);
  const view = page.locator('.pk-road-view');
  const line = page.locator('.pk-dialogue-text');
  await at('hn_rt124');
  const above = await view.getAttribute('src');
  const dive = async () => {
    await openPlace(page, 'wild_dive');
    await expect.poll(async () => (await now()).activeBattle?.kind, { timeout: 15000 }).toBe('wild');
    await patchState(page, (whole) => { whole.regions.hoenn.activeBattle = null; });
    await expect(line).toContainText('바닷속이다');
  };
  await dive();
  const under = await view.getAttribute('src');
  expect(under).not.toBe(above);
  await shot(page, 'under-water');
  await page.locator('.pk-gates [data-pk-gate="hn_rt126"]').click();
  await expect.poll(async () => (await now()).stageId).toBe('hn_rt126');
  await expect(line).not.toContainText('바닷속이다');
  await at('hn_rt124');
  expect(await view.getAttribute('src')).toBe(above);
  // Up out of the Sealed Chamber: still below the water of Route 134.
  await at('hn_sealed_chamber');
  await page.locator('.pk-gates [data-pk-gate="hn_rt134"]').click();
  await expect.poll(async () => (await now()).stageId).toBe('hn_rt134');
  await expect(line).toContainText('바닷속이다', { timeout: 15000 });
  expect(errors).toEqual([]);
});

test('사막의 화석: 고르지 않으면 다시 묻고, 캐면 고고고글과 함께 받는다', async ({ page }) => {
  const { errors, at, now } = await openHoenn(page);
  const id = 'hn04_go_goggles';
  const { dialogues } = db.story.stages.find((s) => s.id === id);
  await at(id, { until: id, open: id, bag: {}, stageProgress: { dialogueIdx: dialogues.findIndex((l) => l.choices), afterDialogueIdx: 0, trainerIdx: 0 } });
  const answer = (text) => page.getByRole('button', { name: text }).click();
  const onward = page.getByRole('button', { name: '다음', exact: true });
  const next = (text) => expect(async () => {
    if (await onward.count()) await onward.click({ timeout: 500 });
    await expect(page.getByRole('button', { name: text })).toBeVisible({ timeout: 300 });
  }).toPass({ timeout: 15000 });
  await next('발톱화석을 볼래요');
  await answer('발톱화석을 볼래요');
  await next('뿌리화석을 볼래요');
  await answer('뿌리화석을 볼래요');
  await next('네, 뿌리화석을 캘래요!');
  expect((await now()).hoenn.fossil).toBeNull();
  await answer('네, 뿌리화석을 캘래요!');
  await expect(async () => {
    if (!(await now()).completedStages.includes(id)) await onward.click({ timeout: 500 });
    expect((await now()).completedStages).toContain(id);
  }).toPass({ timeout: 15000 });
  const rs = await now();
  expect([rs.hoenn.fossil, rs.bag['go-goggles'], rs.bag['root-fossil'], rs.bag['claw-fossil'] || 0]).toEqual(['345', 1, 1, 0]);
  expect(errors).toEqual([]);
});

/* ------------------------------------------------------------------ Mega Evolution */

test('메가 스위치: 켜고 싸우면 메가진화하고, 파티 창에도 그 모습이 보이며, 저장한 포켓몬은 본모습 그대로다', async ({ page }) => {
  test.setTimeout(60000);
  await page.setViewportSize({ width: 390, height: 844 });
  const { errors, at, now } = await openHoenn(page);
  await at('hn_rt113');
  await page.locator('[data-pk-action="wild"]').click();
  await expect(page.locator('.pk-cmd-fight')).toBeEnabled({ timeout: 20000 });
  // Somebody who stays for a while.
  await patchState(page, (whole) => { const [foe] = whole.regions.hoenn.activeBattle.enemySide.team; Object.assign(foe.stats, { hp: 9999, def: 999, spd: 999 }); foe.hp = 9999; foe.maxHp = 9999; });
  await page.locator('.pk-cmd-fight').click();
  const mega = page.locator('.pk-mega-btn');
  await expect(mega).toHaveAttribute('data-pk-mega', 'ready');
  await mega.click();
  await expect(page.locator('.pk-mega-btn')).toHaveAttribute('aria-checked', 'true');
  await shot(page, 'mega-on');
  await page.locator('.pk-move-btn').first().click();
  await expect.poll(async () => (await now()).activeBattle.playerSide.team[0].megaKey, { timeout: 20000 }).toBe('6-mega-x');
  await expect(page.locator('.pk-cmd-mon')).toBeEnabled({ timeout: 20000 });
  await page.locator('.pk-cmd-mon').click();
  const cards = page.locator('.pk-party-btn');
  await expect(cards.first().locator('.pk-ptc-icon')).toHaveAttribute('src', /6_mega_x\.png$/);
  await expect(cards.nth(1).locator('.pk-ptc-icon')).not.toHaveAttribute('src', /mega/);
  await shot(page, 'mega-party');
  const rs = await now();
  expect(JSON.stringify(rs.party)).not.toContain('mega-x"');
  expect(rs.party.map((m) => m.key)).toEqual(['6', '321', '384']);
  expect(errors).toEqual([]);
});

test('파티: 제 돌을 지닌 포켓몬에만 점과 안내가 붙고, 메가뱅글이 없으면 붙지 않는다', async ({ page }) => {
  const { errors, at } = await openHoenn(page);
  const party = [['6', 60, { heldItem: 'charizardite-x' }], ['321', 50, { heldItem: 'charizardite-x' }], ['384', 70]];
  await at('hn_tw_mauville', { party });
  await openFromMenu(page, 'party');
  await expect(page.locator('.pk-pt-megadot')).toHaveCount(1);
  await expect(page.locator('.pk-ptx-card').first()).toHaveAttribute('aria-label', /메가진화할 수 있어요/);
  await expect(page.locator('.pk-ptx-card').nth(1)).not.toHaveAttribute('aria-label', /메가진화/);
  const dot = await page.locator('.pk-pt-megadot').boundingBox();
  expect([dot.width, dot.height].map(Math.round)).toEqual([6, 6]);
  await page.keyboard.press('Escape');
  await at('hn_tw_mauville', { party, bag: {} });
  await openFromMenu(page, 'party');
  await expect(page.locator('.pk-ptx-card').first()).toBeVisible();
  await expect(page.locator('.pk-pt-megadot')).toHaveCount(0);
  expect(errors).toEqual([]);
});

/** The summary of party slot `i`. */
const detailOf = async (page, i) => {
  await openFromMenu(page, 'party');
  await page.locator('.pk-ptx-card').nth(i).click();
  await page.locator('.pk-ptp-cmd').first().click();
  await expect(page.locator('[data-pk-detail-layer]')).toBeVisible();
};
const shutAll = async (page) => { for (const at of ['[data-pk-detail="close"]', '[data-pk-modal="party"] [data-pk-close]']) await page.locator(at).click(); };

test('상세: 메가 단추가 본 모습은 그림과 수치로, 못 본 모습은 그림자로 보여 주고 저장에는 아무것도 남기지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 600 });
  const { errors, at, now } = await openHoenn(page);
  await at('hn_tw_mauville', { hoenn: { megaSeen: ['6-mega-x', '384-mega'] }, party: [['6', 60, { heldItem: 'charizardite-x' }], ['384', 70], ['383', 70], ['321', 50]] });
  const before = JSON.stringify((await now()).party);
  await detailOf(page, 0);
  const layer = page.locator('[data-pk-detail-layer]');
  const [x, y] = ['6-mega-x', '6-mega-y'].map((key) => layer.locator(`[data-pk-form="${key}"]`));
  expect(await layer.locator('[data-pk-form]').allTextContents()).toEqual(['메가 X', '메가 Y']);
  const card = layer.locator('.pk-pcx-layer-card');
  const tall = () => card.evaluate((n) => [n.scrollHeight, n.clientHeight]);
  const base = () => layer.locator('[data-pk-base]').allTextContents();
  const own = [await tall(), await base()];
  await x.click();
  await expect(x).toBeFocused();
  await expect(layer.locator('.pk-mdv-big')).toHaveAttribute('src', /6_mega_x\.png$/);
  expect((await base()).map(Number)).toEqual(['hp', 'atk', 'def', 'spa', 'spd', 'spe'].map((k) => megaForms['6-mega-x'].baseStats[k]));
  expect(await layer.locator('[data-pk-more]').allTextContents()).toEqual(['+46', '+33', '+21']);
  await expect(layer.locator('.pk-mdv-types')).toContainText('드래곤');
  await expect(layer.locator('[data-pk-part="ability"]')).toContainText(shared.abilities[megaForms['6-mega-x'].ability].nameKo);
  expect(await tall()).toEqual(own[0]); // not a pixel longer, and nothing to scroll
  expect(own[0][0]).toBe(own[0][1]);
  await shot(page, 'detail-mega');
  await y.click();
  await expect(x).toHaveAttribute('aria-pressed', 'false');
  await expect(layer.locator('.pk-mdv-unmet')).toHaveText('아직 본 적 없는 모습이에요');
  expect([await base(), await layer.locator('[data-pk-more]').count(), await tall()]).toEqual([own[1], 0, own[0]]);
  await y.click();
  await expect(layer.locator('.pk-mdv-unmet')).toHaveCount(0);
  await shutAll(page);
  await detailOf(page, 1);
  await layer.locator('[data-pk-form="384-mega"]').click();
  await expect(layer.locator('.pk-mdv-held-text')).toContainText('화룡점정을 익히면 메가진화해요');
  await shutAll(page);
  await detailOf(page, 2);
  await expect(layer.locator('[data-pk-form]')).toHaveText('원시');
  await shutAll(page);
  await detailOf(page, 3); // Wailord has no other form
  await expect(layer.locator('[data-pk-form]')).toHaveCount(0);
  expect(JSON.stringify((await now()).party)).toBe(before);
  expect(errors).toEqual([]);
});

test('다른 지방: 같은 포켓몬과 돌이라도 점도 메가 단추도 없다', async ({ page }) => {
  const { errors, at } = await openJohto(page);
  await at('jt02_violet_city', { party: [['6', 60], ['150', 70]], bag: { 'mega-bracelet': 1, 'charizardite-x': 1 } });
  await patchState(page, (whole) => { whole.regions.johto.party[0].heldItem = 'charizardite-x'; });
  await openFromMenu(page, 'party');
  await expect(page.locator('.pk-ptx-card').first()).toBeVisible();
  await expect(page.locator('.pk-pt-megadot')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await detailOf(page, 0);
  await expect(page.locator('[data-pk-form], .pk-mdv-forms, .pk-ivev-more')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('가방: 돌마다 누구의 것인지 적혀 있고, `나이트`를 치면 돌만 남으며, 숨긴 돌은 보이지 않는다', async ({ page }) => {
  const { errors, at } = await openHoenn(page);
  const stones = Object.values(megaForms).filter((f) => f.item && species[f.base]).map((f) => f.item);
  await at('hn_tw_mauville', { bag: { ...Object.fromEntries(stones.map((s) => [s, 1])), diancite: 1, leftovers: 1, potion: 3 } });
  await openFromMenu(page, 'bag');
  const bag = page.locator('[data-pk-modal="bag"]');
  await bag.locator('[data-pk-bag-search]').fill('나이트');
  await expect(bag.locator('.pk-bagx-list')).not.toContainText('디안시나이트');
  await expect(bag.locator('.pk-bagx-list')).not.toContainText('먹다남은음식');
  await bag.locator('[data-pk-bag-search]').fill('리자몽나이트X');
  await expect(bag.locator('.pk-bagx-detail-head')).toContainText('리자몽나이트X');
  await expect(bag.locator('.pk-bagx-detail-meta')).toContainText('리자몽 전용');
  await shot(page, 'bag-stone');
  expect(errors).toEqual([]);
});

/* ------------------------------------------------------------------ card, Pokédex, map */

test('트레이너 카드: 배지 여덟 칸이 제 그림이고, 별 다섯은 하나씩 켜진다', async ({ page }) => {
  const { errors, at } = await openHoenn(page);
  const usable = Object.keys(megaForms).filter((key) => !megaForms[key].pending && species[megaForms[key].base]);
  expect(usable).toHaveLength(48);
  for (const [stars, over] of [[1, {}], [2, { leagueStrongWins: 1 }], [3, { leagueStrongWins: 1, frontier: { best: { maison_super: 50 } } }], [4, { leagueStrongWins: 1, frontier: { best: { maison_super: 50 } }, hoenn: { megaSeen: usable } }]]) {
    await at('hn_tw_mauville', over);
    await openFromMenu(page, 'cards');
    const card = page.locator('[data-pk-modal="cards"], .pk-modal').last();
    await expect(card.locator('.pk-tcx')).toHaveClass(new RegExp(`is-star${stars}`));
    if (stars === 1) {
      await expect(card.locator('.pk-badge-slot-btn.is-earned')).toHaveCount(8);
      expect(await card.locator('.pk-badge-case img').evaluateAll((all) => all.map((i) => i.src.split('/assets/')[1]))).toEqual(db.rules.badges.map((b) => b.icon));
      expect(await brokenImages(page)).toEqual([]);
      await shot(page, 'card');
    }
    await page.keyboard.press('Escape');
  }
  expect(errors).toEqual([]);
});

test('트레이너 카드: 메가진화 별이 다음 차례일 때만 다른 지방 포켓몬이 필요하다는 한 줄이 붙고, 다른 세 지방에는 없다', async ({ page }) => {
  const NOTE = '다른 지방의 포켓몬도 필요해요';
  const { errors, at } = await openHoenn(page);
  const dex = shared.pokedex.dexes.hoenn.map(String);
  const before = { pokedexSeen: dex, pokedexCaught: dex, leagueStrongWins: 1 };
  for (const [next, over] of [['배틀하우스 50연승', before], ['메가진화 전부 보기', { ...before, frontier: { best: { maison_super: 50 } } }]]) {
    await at('hn_tw_mauville', over);
    await openFromMenu(page, 'cards');
    const row = page.locator('.pk-tcx-row', { hasText: '다음 별' });
    await expect(row.locator('strong')).toHaveText(next);
    await expect(page.locator('.pk-tcx-note')).toHaveText(next === '메가진화 전부 보기' ? [NOTE] : []);
    await page.keyboard.press('Escape');
  }
  await openFromMenu(page, 'cards');
  for (const width of [320, 390, 1180]) {
    await page.setViewportSize({ width, height: 640 });
    const note = page.locator('.pk-tcx-note');
    expect(await note.evaluate((n) => { const r = document.createRange(); r.selectNodeContents(n); return [r.getClientRects().length, n.previousElementSibling.textContent, n.scrollWidth <= n.clientWidth]; }), `${width}`).toEqual([1, '다음 별메가진화 전부 보기', true]);
    await expectNoOverflow(page);
  }
  const others = await page.evaluate(async (ids) => {
    const [{ loadRegion }, { renderTrainerCard }, { createEmptyRegionState }] = await Promise.all(['engine/region', 'ui/pt_card', 'engine/state'].map((f) => import(`/v2/games/pokemon/${f}.mjs`)));
    return Promise.all(ids.map(async (id) => {
      const db = await loadRegion(id);
      const node = renderTrainerCard(db, createEmptyRegionState(id));
      return [db.world.config.cardStars.filter((s) => 'noteKo' in s).length, node.querySelectorAll('.pk-tcx-note').length, node.textContent.includes('다음 별')];
    }));
  }, othersOf('hoenn'));
  expect(others).toEqual(othersOf('hoenn').map(() => [0, 0, true]));
  expect(errors).toEqual([]);
});

test('도감과 타운맵: 호연도감은 211칸이고, 지도는 한 장이며, 간 적 없는 곳으로는 날아가지 않는다', async ({ page }) => {
  const { errors, at } = await openHoenn(page);
  await at('hn_tw_mauville', { visitedFlyIds: ['LITTLEROOT_TOWN', 'MAUVILLE_CITY'] });
  await openFromMenu(page, 'pokedex');
  await expect(page.locator('[data-pk-modal="pokedex"]')).toBeVisible();
  await expect(page.locator('[data-pk-dex-key]')).toHaveCount(211);
  expect(await page.locator('[data-pk-dex-key]').evaluateAll((all) => [all[0], all.at(-1)].map((n) => n.dataset.pkDexKey))).toEqual(['252', '386']);
  await page.keyboard.press('Escape');
  await expect(page.locator('.pk-start-menu')).toBeVisible(); // back in the menu, which lies over the corner
  await page.keyboard.press('Escape');
  await expect(page.locator('.pk-start-menu')).toBeHidden();
  await turnMap(page);
  await expect(page.locator('.pk-tmap-img')).toHaveAttribute('src', /hoenn_fly_map\.png$/);
  await expect(page.locator('.pk-tmap-zone.is-locked[data-pk-map-zone="LILYCOVE_CITY"]')).toHaveCount(1);
  await expect(page.locator('.pk-tmap-zone.is-locked[data-pk-map-zone="LITTLEROOT_TOWN"]')).toHaveCount(0);
  await expect(page.locator('.pk-tmap')).not.toContainText('환상');
  await shot(page, 'map');
  await expectNoOverflow(page);
  expect(errors).toEqual([]);
});

test('창공: 하늘과 환상의 장소에는 같은 이름의 단추가 둘 나오지 않고, 내려선 자리의 도구만 남는다', async ({ page }) => {
  const { errors, at } = await openHoenn(page);
  for (const id of ['hn_soaring_sky', 'hn_mi_cave', 'hn_mi_forest', 'hn_mi_island', 'hn_mi_mountain']) {
    await at(id);
    await expect(page.locator('[data-pk-facility="soaring"]'), id).toHaveCount(1);
    const names = await page.locator('.pk-controls-slot button:visible').evaluateAll((all) => all.map((b) => (b.querySelector('strong') || b).textContent.trim()));
    expect(new Set(names).size, `${id} ${names.join(' · ')}`).toBe(names.length);
    expect(names.some((n) => n.startsWith('환상')), id).toBe(false);
  }
  expect(errors).toEqual([]);
});
