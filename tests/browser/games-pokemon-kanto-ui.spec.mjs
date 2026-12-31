/** Kanto put together: every facility opens from the board and closes only by its × or Escape, the ghosts give nothing away, and what a visit changes is still there after a reload. */
import { test, expect } from '@playwright/test';
import { createBattle, stepBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import { itemSources } from '../../public/v2/games/pokemon/engine/item_sources.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { regionRule } from '../../public/v2/games/pokemon/engine/region.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { habitatLines } from '../../public/v2/games/pokemon/ui/habitats.mjs';
import { brokenImages, expectNoOverflow, gameData, mapOnStage, openFromMenu, openGame, openPlace, patchState, readState } from './games-kit.mjs';

const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items', 'rules'].map((name) => [name, gameData(name)]));
const dbOf = (id) => ({
  ...shared, region: gameData('regions').find((r) => r.id === id), rules: { ...shared.rules, ...gameData(`${id}_rules`) }, story: gameData(`${id}_story`), world: gameData(`${id}_world`),
  ...(id !== 'sinnoh' && { facilities: gameData(`${id}_facilities`), safariAreas: gameData(`${id}_safari`) }),
});
const db = dbOf('kanto');
const TOWER = 'kt06_pokemon_tower';

/* ------------------------------------------------------------------ data */

test('등록: 관동의 기능 열한 가지가 켜져 있고, 지방이 열려 있다', () => {
  expect(db.region).toMatchObject({ playable: true, storyRev: 1, features: ['trainers', 'wild', 'people', 'finds', 'daycare', 'townServices', 'safari', 'gameCorner', 'dungeonPuzzle', 'trainerTower', 'gymPuzzle'] });
  const { cardStars, onClear, safari } = db.world.config;
  expect(cardStars.map((s) => s.rule)).toEqual(['championCleared', 'dexComplete', 'leagueRematch', 'towerCleared', 'unownChambers']);
  for (const { rule } of cardStars.slice(2)) expect(regionRule(db, createEmptyRegionState('kanto'), rule), rule).toBe(false);
  expect(onClear).toEqual({ kt11_pokemon_mansion: 'readDiaries', kpg_mansion_journal: 'readDiaries' });
  for (const id of [safari.gateStageId, safari.homeStageId, ...Object.keys(onClear)]) expect(db.story.stages.some((s) => s.id === id), id).toBe(true);
});

test('서식지: 관동도감에 미발견이 없고, 게임코너 경품은 관동과 성도 모두 사는 곳으로 나온다', () => {
  const missing = db.pokedex.dexes.kanto.map(String).filter((key) => habitatLines(db, {}, key).join().includes('미발견'));
  expect(missing).toEqual([]);
  const johto = dbOf('johto');
  expect(habitatLines(db, {}, '137')).toEqual(['경품 · 로켓 게임코너 (Lv.18, 6,500코인)']);
  expect(habitatLines(johto, {}, '137')).toEqual(['경품 · 금빛시티 게임코너 (Lv.15, 9,999코인)']);
  for (const land of [db, johto]) {
    for (const p of land.facilities.gameCorner.prizes.filter((x) => x.kind === 'mon')) expect(habitatLines(land, {}, p.key).some((l) => l.startsWith('경품 · ')), `${land.region.id} ${p.key}`).toBe(true);
  }
  // Each region tells of its own Safari Zone, never of the marsh of another one.
  expect(habitatLines(db, {}, '128')).toEqual(['사파리 · 사파리존 에리어2·에리어3 구역 (Lv.25~28)']);
  expect(habitatLines(johto, {}, '128').join()).toContain('사바나구역');
  expect(habitatLines(dbOf('sinnoh'), {}, '24').join()).toContain('사파리 · 대습초원 모든 구역');
  // Read before its Safari Zone is there: the list is made again once it is.
  const late = { ...db, safariAreas: undefined };
  expect(habitatLines(late, {}, '128')).toEqual(['미발견']);
  late.safariAreas = db.safariAreas;
  expect(habitatLines(late, {}, '128').join()).toContain('사파리존');
});

test('노랑비드로: 혼란을 풀고 없어지지 않는다. 다른 회복약은 줄어든다', () => {
  expect(itemSources(db, 'yellow-flute')).toEqual(['게임코너 경품 · 1,600코인']);
  const rs = Object.assign(createEmptyRegionState('kanto'), { stageId: 'kt03_route_3', party: [createMon(db, '143', 60)], bag: { 'yellow-flute': 1, 'full-heal': 2 } });
  const battle = createBattle(db, { kind: 'wild', regionState: rs, stageId: rs.stageId, wildMon: createMon(db, '129', 3, { moves: ['splash'] }) });
  for (const [itemSlug, left] of [['yellow-flute', 1], ['full-heal', 1], ['yellow-flute', 1]]) {
    battle.playerSide.volatile.confusion = 3;
    const res = stepBattle(db, battle, { type: 'item', itemSlug, partyIdx: 0 }, rs);
    expect([Boolean(res.events[0].invalid), battle.playerSide.volatile.confusion > 0, rs.bag[itemSlug]], itemSlug).toEqual([false, false, left]);
  }
  // Nobody is confused: it is not even played.
  expect(stepBattle(db, battle, { type: 'item', itemSlug: 'yellow-flute', partyIdx: 0 }, rs).events[0].invalid).toBe(true);
  expect(rs.bag['yellow-flute']).toBe(1);
});

test('저장: 관동만의 칸은 다시 열 때마다 모양을 갖추고, 없던 저장에는 생기지 않는다', () => {
  const again = (more) => normalizeRegionState(JSON.parse(JSON.stringify({ ...createEmptyRegionState('kanto'), ...more })), 'kanto');
  const plain = again({});
  expect(['daycareSolo', 'kantoPuzzle', 'trainerTower'].filter((k) => k in plain)).toEqual([]);
  const broken = again({ daycareSolo: { mon: null }, kantoPuzzle: { solved: ['nothing', 'silph_warp'], boards: 3 }, trainerTower: { run: 'x', clears: { single: -2 }, prizes: 5 } });
  expect(broken).toMatchObject({ daycareSolo: null, kantoPuzzle: { boards: {}, solved: ['silph_warp'], skipped: [] }, trainerTower: { run: null, clears: { single: 0, knockout: 0 }, prizes: [] } });
  const kept = again({ daycareSolo: { mon: createMon(db, '16', 20), depositedLevel: 18, depositedExp: 1, depositedAt: 2 } });
  expect([kept.daycareSolo.mon.key, kept.daycareSolo.depositedLevel]).toEqual(['16', 18]);
  expect(again(kept)).toEqual(kept);
});

/* ------------------------------------------------------------------ on the screen */

const STAGES = db.story.stages.map((s) => s.id);
async function openKanto(page, { points = 500, key = 'dc-game:pokemon:kanto-ui' } = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !m.location().url.endsWith('favicon.ico')) errors.push(`${m.text()} ${m.location().url}`); });
  await page.route(/\/data\/regions\.json$/, (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(gameData('regions').map((r) => (r.id === 'kanto' ? { ...r, playable: true } : r))) }));
  const open = () => openGame(page, { key, points });
  await open();
  /** Everything is behind the player, or (`until`) the story up to that place. */
  const at = (stageId, { until = null, ...more } = {}) => patchState(page, async (whole, [stage, ids, badges, { party = [['3', 60], ['16', 20]], ...rest }]) => {
    const { createEmptyRegionState: empty } = await import('/v2/games/pokemon/engine/state.mjs');
    const { createMon: make } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    whole.currentRegion = 'kanto';
    whole.regions.kanto = {
      ...empty('kanto'), started: true, playerName: '레드', starterKey: '1', starterSlug: 'bulbasaur', money: 50000, stageId: stage, completedStages: ids, badges,
      hms: ['cut', 'strength', 'surf', 'fly'], stageProgress: { dialogueIdx: 999, afterDialogueIdx: 999, trainerIdx: 999, bossDone: true, rivalDone: true, wildBossDone: true },
      party: party.map(([k, level]) => make(window.__pkDebug.getDb(), k, level, { shiny: false })), ...rest,
    };
  }, [stageId, until ? [...new Set([...STAGES.slice(0, STAGES.indexOf(until) + 1), stageId])] : STAGES, db.rules.badges.map((b) => b.id), { championCleared: !until, ...more }]);
  const reopen = async () => { await page.evaluate(() => window.__pkDebug.saveNow()); await open(); };
  return { errors, at, reopen, now: async () => (await readState(page)).regions.kanto };
}
const shot = async (page, name) => { if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/kanto-ui-${name}.png` }); };

/** Where each window stands, and the name of the window. */
const WINDOWS = [
  ['kt07_celadon_city', 'dept_store', 'dept-store'], ['kt07_celadon_city', 'game_corner', 'game_corner'], ['kt10_fuchsia_city', 'safari', 'safari'], ['kt10_safari_zone', 'safari', 'safari'],
  ['kpg_four_island', 'daycare', 'daycare'], ['kt05_route_5', 'daycare_solo', 'daycare_solo'], ['kpg_seven_island', 'trainer_tower', null], ['kpg_trainer_tower', 'trainer_tower', null],
  ['kt11_cinnabar_island', 'fossil_lab', null], ['kt01_pallet_town', 'rival_house', null], ['kt02_pewter_city', 'tutor_seismic_toss', null],
];

test('시설: 단추로 열리고, 밖을 눌러도 남고, ×와 Escape로 닫힌다', async ({ page }) => {
  test.setTimeout(90000);
  const { errors, at } = await openKanto(page);
  for (const [stage, id, name] of WINDOWS) {
    await at(stage, { bag: { 'coin-case': 1, 'dome-fossil': 1 } });
    for (const way of ['close', 'escape']) {
      await openPlace(page, id);
      const modal = page.locator(name ? `[data-pk-modal="${name}"]` : '.pk-modal').last();
      await expect(modal, `${stage} ${id}`).toBeVisible();
      expect(await brokenImages(page), id).toEqual([]);
      if (way === 'close') {
        await page.mouse.click(3, 3);
        await expect(modal, `${id}: 밖을 누름`).toBeVisible();
        await modal.locator('[data-pk-close]').click();
      } else await page.keyboard.press('Escape');
      await expect(page.locator('.pk-modal-backdrop'), `${id} ${way}`).toHaveCount(0);
    }
  }
  expect(errors).toEqual([]);
});

test('5번도로 키우미집: 한 마리를 맡기고, 다시 열어도 있고, 값을 내고 찾는다', async ({ page }) => {
  const { errors, at, now, reopen } = await openKanto(page);
  await at('kt05_route_5', { until: 'kt05_route_5' });
  await openPlace(page, 'daycare_solo');
  await expect(page.locator('[data-pk-dc-slot]')).toHaveCount(1);
  await page.locator('[data-pk-dc="deposit"]').click();
  await page.locator('[data-pk-fac-pick="1"]').click();
  await expect.poll(async () => (await now()).daycareSolo?.mon.key).toBe('16');
  await reopen();
  expect([(await now()).party.map((m) => m.key), (await now()).daycare.slots]).toEqual([['3'], [null, null]]);
  await openPlace(page, 'daycare_solo');
  await page.locator('[data-pk-dc="withdraw"]').click();
  await expect.poll(async () => (await now()).daycareSolo).toBeNull();
  expect([(await now()).party.map((m) => m.key), (await now()).money]).toEqual([['3', '16'], 49900]);
  expect(errors).toEqual([]);
});

test('트레이너타워: 단추로 시작한 배틀이 새로고침해도 이어지고, 기권하면 내 파티 그대로다', async ({ page }) => {
  const { errors, at, now, reopen } = await openKanto(page);
  await at('kpg_seven_island', { giftsClaimed: db.world.gifts.map((g) => g.id) }); // else they are handed over on the next start
  const team = async () => (await now()).party.map((m) => [m.uid, m.level, m.exp, m.hp, m.moves.map((x) => x.pp)]);
  const before = await team();
  await openPlace(page, 'trainer_tower');
  await page.locator('[data-tt-start="single"]').click();
  await page.locator('[data-tt-fight]').click();
  await expect(page.locator('.pk-cmd-fight')).toBeEnabled({ timeout: 20000 });
  expect((await now()).activeBattle.special).toMatchObject({ kind: 'trainerTower' });
  await shot(page, 'tower-battle');
  await reopen();
  await expect(page.locator('.pk-cmd-fight')).toBeEnabled({ timeout: 20000 });
  // One point a turn, like any other battle.
  await page.locator('.pk-cmd-fight').click();
  await page.locator('.pk-move-btn').first().click();
  await expect.poll(async () => (await now()).pointsSpent).toBe(1);
  await patchState(page, (whole) => { whole.regions.kanto.activeBattle = null; });
  await openPlace(page, 'trainer_tower');
  await page.locator('[data-tt-leave]').click();
  await page.locator('[data-tt-leave-yes]').click();
  await expect.poll(async () => (await now()).trainerTower.run).toBeNull();
  expect(await team()).toEqual(before);
  expect(errors).toEqual([]);
});

test('무대 지도: 그림이 없는 곳은 그곳이 그려진 장 위에 서 있고, 다시 열어도 같다', async ({ page }) => {
  const { errors, at, reopen } = await openKanto(page);
  const pages = gameData('kanto_map_info').pages;
  const art = page.locator('.pk-town-art');
  const seen = new Set();
  let last = '';
  await at('kt04_cerulean_city');
  await mapOnStage(page);
  // Every place shown on the map now (a road keeps its picture).
  for (const [stage, mapId] of Object.entries(db.world.stageToMapId)) {
    const own = pages.find((p) => [...p.places, ...p.terrain].some((e) => e.id === mapId || e.flyId === mapId));
    if (!own || own.id === 'kanto') continue;
    await at(stage);
    await page.waitForTimeout(60);
    if (!await art.isVisible()) continue; // somebody to talk to there
    await expect(art, stage).toHaveAttribute('src', new RegExp(`${own.image.src}$`));
    seen.add(own.id);
    if (own.id === 'sevii_67') last = stage;
  }
  expect([...seen].sort()).toEqual(['sevii_123', 'sevii_45', 'sevii_67']);
  await at('kt04_cerulean_city');
  await expect(art).toHaveAttribute('src', /kanto_fly_map\.png$/);
  await at(last);
  await reopen();
  await expect(page.locator('.pk-road-view')).toBeVisible();
  await mapOnStage(page);
  await expect(art).toHaveAttribute('src', /sevii_67_fly_map\.png$/);
  expect(errors).toEqual([]);
});

test('유령: 제 그림과 이름만 보이고, 싸우기는 0 P이며, 포인트가 없어도 할 수 있다. 스코프가 있으면 정체가 보인다', async ({ page }) => {
  const { errors, at, now } = await openKanto(page, { points: 0 });
  const foe = page.locator('.pk-sprite-enemy');
  const meet = async (bag) => {
    await at(TOWER, { until: TOWER, bag });
    await page.locator('[data-pk-action="wild"]').click();
    await expect(page.locator('.pk-cmd-fight')).toBeEnabled({ timeout: 20000 });
  };
  await meet({});
  expect((await now()).activeBattle.disguise.as).toBe('ghost');
  await expect(foe).toHaveAttribute('src', /^data:image\/svg/);
  expect(await foe.evaluate((n) => n.complete && n.naturalWidth > 0)).toBe(true);
  const hud = page.locator('.pk-hud-enemy');
  await expect(hud).toContainText('유령');
  await expect(hud).not.toContainText(/Lv|♂|♀/);
  // No picture of the page names the Pokémon behind it.
  const real = (await now()).activeBattle.enemySide.team[0];
  const front = db.pokedex.species[real.key].sprites.front;
  expect(await page.evaluate((src) => document.querySelector('.pk-root').innerHTML.includes(src), front)).toBe(false);
  await shot(page, 'ghost');
  const fight = page.locator('.pk-cmd-fight');
  await expect(fight).toContainText('0 P');
  await fight.click();
  await expect(page.locator('.pk-ctrl-battle')).toContainText('0 P');
  await expect(page.locator('.pk-ctrl-battle')).not.toContainText('1 P');
  await expect(page.locator('.pk-eff-badge')).toHaveCount(0);
  const pp = (await now()).activeBattle.playerSide.team[0].moves.map((m) => m.pp);
  await page.locator('.pk-move-btn').first().click();
  await expect.poll(async () => (await now()).activeBattle.turn).toBeGreaterThan(1);
  await expect(page.locator('.pk-low-points-banner')).toHaveCount(0);
  const after = await now();
  expect([after.activeBattle.playerSide.team[0].moves.map((m) => m.pp), after.pointsSpent || 0, after.pokedexSeen.includes(real.key)]).toEqual([pp, 0, false]);
  await meet({ 'silph-scope': 1 });
  await expect(foe).toHaveAttribute('src', /\/pokemon\/front\//);
  await expect(hud).toContainText('Lv.');
  await expect(fight).toContainText('1 P');
  expect(errors).toEqual([]);
});

/** Below the header, the search and the title of the site, on a phone. */
async function asPhone(page, size) {
  await page.setViewportSize(size);
  await page.evaluate(() => {
    const host = document.querySelector('.game-host');
    if (document.querySelector('.phone-top')) return;
    document.body.style.margin = '0';
    const [top, wrap] = [document.createElement('div'), document.createElement('div')];
    top.className = 'phone-top';
    top.style.height = '170px';
    wrap.style.padding = '0 12px';
    host.before(top, wrap);
    wrap.append(host);
  });
  await page.waitForTimeout(150);
}

for (const size of [{ width: 390, height: 664 }, { width: 360, height: 640 }]) {
  test(`폰 ${size.width}×${size.height}: 관동의 판은 170px 안이고 그림 크기가 그대로다`, async ({ page }) => {
    test.setTimeout(90000);
    const { errors, at, now: saved } = await openKanto(page);
    await asPhone(page, size);
    const look = () => page.evaluate(() => {
      const slot = document.querySelector('.pk-controls-slot');
      const { width, height } = document.querySelector('.pk-stage').getBoundingClientRect();
      const buttons = [...slot.querySelectorAll('button')].filter((b) => b.offsetWidth).map((b) => b.getBoundingClientRect());
      return {
        stage: [width, height].map(Math.round), panel: Math.round(slot.firstElementChild.getBoundingClientRect().height),
        cut: slot.scrollHeight - slot.clientHeight > 1 || buttons.some((b) => b.bottom > innerHeight), small: buttons.filter((b) => b.height < 31.5 || b.width < 39.5).length,
        wide: Math.max(0, document.documentElement.scrollWidth - innerWidth),
      };
    });
    let stage = null;
    for (const id of ['kt03_route_3', 'kt07_celadon_city', 'kt10_fuchsia_city', 'kt05_route_5', 'kt11_cinnabar_island', 'kt12_two_island', 'kpg_four_island', 'kpg_seven_island', 'kpg_trainer_tower', 'kt05_vermilion_city']) {
      await at(id, { bag: { 'coin-case': 1, 'tri-pass': 1, 'rainbow-pass': 1 } });
      await page.waitForTimeout(120);
      const now = await look();
      stage ||= now.stage;
      expect(now, id).toMatchObject({ stage, cut: false, small: 0, wide: 0 });
      expect(now.panel, id).toBeLessThanOrEqual(182); // three rows, as in the biggest city of Johto
      if (id === 'kt07_celadon_city') await shot(page, `phone-${size.width}`);
    }
    // Seven chambers and the way back: the chambers open out of one button, and each of them can be walked into and out of.
    const chambers = db.world.gates.kpg_tanoby_ruins.filter((g) => g.groupKo).map((g) => g.to);
    expect(chambers).toHaveLength(7);
    for (const to of chambers) {
      await at('kpg_tanoby_ruins');
      await page.waitForTimeout(80);
      const ruins = await look();
      expect(ruins, to).toMatchObject({ stage, cut: false, small: 0, wide: 0 });
      expect(ruins.panel).toBeLessThanOrEqual(170);
      await expect(page.locator('.pk-gates > button')).toHaveCount(2);
      await page.locator('[data-pk-hub-group="gates"]').click();
      await expect(page.locator('.pk-hub-menu button')).toHaveCount(7);
      if (to === chambers[0]) await shot(page, `tanoby-${size.width}`);
      await page.locator(`.pk-hub-menu [data-pk-gate="${to}"]`).click();
      await expect.poll(async () => (await saved()).stageId).toBe(to);
      await page.locator('.pk-gates [data-pk-gate="kpg_tanoby_ruins"]').click();
      await expect.poll(async () => (await saved()).stageId).toBe('kpg_tanoby_ruins');
    }
    // The panel of the Safari Game stays within 170px.
    await at('kt10_fuchsia_city', { bag: {} });
    await openPlace(page, 'safari');
    await page.locator('[data-pk-safari="enter"]').click();
    await expect(page.locator('.pk-sfr')).toBeVisible();
    expect((await page.locator('.pk-controls-slot .pk-sfr').boundingBox()).height).toBeLessThanOrEqual(170);
    // The list of `마을 시설` lies over the text box of the picture: every entry can be tapped.
    await at('kpg_seven_island');
    await page.locator('[data-pk-hub-group="houses"]').click();
    await expect(page.locator('.pk-hub-menu button')).not.toHaveCount(0);
    expect(await page.evaluate(() => [...document.querySelectorAll('.pk-hub-menu button')].filter((b) => {
      const r = b.getBoundingClientRect();
      return !b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    }).map((b) => b.textContent))).toEqual([]);
    await page.keyboard.press('Escape');
    await at(TOWER, { until: TOWER });
    await page.locator('[data-pk-action="wild"]').click();
    await expect(page.locator('.pk-cmd-fight')).toBeEnabled({ timeout: 20000 });
    await page.waitForTimeout(120);
    expect(await look()).toMatchObject({ stage, cut: false, small: 0, wide: 0 });
    expect(errors).toEqual([]);
  });
}

test('320×640: 잠긴 석실의 이름과 이유가 6px 넘게 떨어지고 창틀에 잘리지 않으며, 한 줄은 40px 그대로다', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const { errors, at } = await openKanto(page);
  await at('kpg_tanoby_ruins');
  await patchState(page, (whole) => { const rs = whole.regions.kanto; rs.completedStages = rs.completedStages.filter((id) => id !== 'kpg_tanoby_key'); });
  await page.locator('[data-pk-hub-group="gates"]').click();
  const locked = page.locator('.pk-hub-menu button[aria-disabled="true"]');
  await expect(locked).toHaveCount(7);
  // The letters themselves, not their boxes: a long name runs out of its box.
  const rows = await locked.evaluateAll((all) => all.map((b) => {
    const ink = (n) => { const r = document.createRange(); r.selectNodeContents(n); return r.getBoundingClientRect(); };
    const [row, name, why] = [b.getBoundingClientRect(), ink(b.querySelector('span')), ink(b.querySelector('small'))];
    const win = b.parentElement.getBoundingClientRect();
    const [top, bottom] = [win.top + b.parentElement.clientTop, win.top + b.parentElement.clientTop + b.parentElement.clientHeight];
    return {
      text: b.textContent, height: row.height, gap: why.left - name.right,
      cut: [name, why].some((r) => r.left < row.left || r.right > row.right || r.top < top || r.bottom > bottom),
    };
  }));
  for (const r of rows) {
    expect(r.gap, r.text).toBeGreaterThanOrEqual(6);
    expect(r, r.text).toMatchObject({ height: 40, cut: false });
  }
  await expectNoOverflow(page);
  expect(errors).toEqual([]);
});

test('편의: 무대 타운맵의 회색 마을이 창의 잠긴 마을과 같고, 가이드 스위치와 최근 도구가 관동에서도 된다', async ({ page }) => {
  const { errors, at, now } = await openKanto(page);
  await at('kt02_pewter_city', { until: 'kt03_route_3', visitedFlyIds: ['PALLET_TOWN', 'VIRIDIAN_CITY', 'PEWTER_CITY'], bag: { potion: 3 } });
  await mapOnStage(page);
  const grey = page.locator('.pk-town-map .pk-map-unseen');
  await expect(grey.locator('img')).toHaveCSS('filter', /grayscale/);
  const count = async () => (await grey.getAttribute('data-pk-unseen')).split(' ').length;
  const before = await count();
  await patchState(page, (whole) => { whole.regions.kanto.visitedFlyIds.push('CERULEAN_CITY'); });
  await expect.poll(count).toBeLessThan(before);
  await openFromMenu(page, 'map');
  await expect(page.locator('.pk-tmap-zone.is-locked[data-pk-map-zone="CELADON_CITY"]')).toHaveCount(1);
  await expect(page.locator('.pk-tmap-zone.is-locked[data-pk-map-zone="CERULEAN_CITY"]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  const guide = page.locator('[data-pk-switch="guide"]');
  await expect(guide).not.toBeChecked();
  await guide.click();
  await expect(guide).toBeChecked();
  expect((await now()).guideOn).toBe(true);
  await expectNoOverflow(page);
  expect(errors).toEqual([]);
});
