/** Johto's screens and facilities at every size: nothing past the edge of the page or of its window. */
import { test, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { openJohto, openPlace, patchState, setPane } from './games-kit.mjs';

const SIZES = [[1280, 800, 'light'], [1280, 800, 'dark'], [1180, 600, 'light'], [420, 800, 'light'], [390, 844, 'light'], [320, 640, 'light'], [1440, 900, 'light', 420], [1440, 900, 'light', 320]];
const SHOTS = process.env.PK_SHOTS_DIR || '';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

/** What sticks out sideways: the page, the window, and everything in it that is not inside a box that scrolls by itself. */
const faults = (page) => page.evaluate(() => {
  const root = document.documentElement;
  const out = [];
  if (root.scrollWidth > root.clientWidth) out.push(`page +${root.scrollWidth - root.clientWidth}`);
  const top = [...document.querySelectorAll('.game-host .pk-modal-backdrop .pk-modal')].at(-1) || document.querySelector('.game-host');
  const box = top.getBoundingClientRect();
  const room = document.querySelector('.game-host').getBoundingClientRect();
  if (box.left < room.left - 1 || box.right > room.right + 1) out.push(`window ${Math.round(box.left)}~${Math.round(box.right)}`);
  for (const body of [top, ...top.querySelectorAll('.pk-modal-body')]) if (body.scrollWidth > body.clientWidth + 1) out.push(`${body.className} scrolls +${body.scrollWidth - body.clientWidth}`);
  const scrolls = (n) => { for (let p = n.parentElement; p && p !== top; p = p.parentElement) if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(p).overflowX)) return true; return false; };
  for (const n of top.querySelectorAll('button, input, p, strong, small, h3, table')) {
    const r = n.getBoundingClientRect();
    if (r.width && r.height && (r.right > Math.min(box.right, root.clientWidth) + 1.5 || r.left < Math.max(0, box.left) - 1.5) && !scrolls(n)) out.push(`${n.className || n.tagName} ${Math.round(r.left)}~${Math.round(r.right)} ${n.textContent.slice(0, 16)}`);
  }
  return out.slice(0, 5);
});
async function fits(page, name) {
  const bad = [];
  for (const [width, height, theme, pane = 0] of SIZES) {
    await page.setViewportSize({ width, height });
    await setPane(page, pane);
    await page.evaluate((t) => new Promise((done) => { document.documentElement.dataset.theme = t; requestAnimationFrame(() => requestAnimationFrame(done)); }), theme);
    const found = await faults(page);
    if (found.length) bad.push(`${name} ${pane ? `옆창 ${pane}` : `${width}×${height}`} ${theme}: ${found.join(' / ')}`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/fit-${name}-${width}x${height}-${theme}${pane || ''}.png` });
  }
  await setPane(page, 0);
  expect.soft(bad).toEqual([]);
  await page.setViewportSize({ width: SIZES[0][0], height: SIZES[0][1] });
}
const shut = async (page) => { while (await page.locator('.pk-modal-backdrop [data-pk-close]').count()) await page.locator('.pk-modal-backdrop [data-pk-close]').last().click(); };
const window_ = (page) => expect(page.locator('.pk-modal-backdrop .pk-modal').last()).toBeVisible();
/** Opens a facility of the place, looks at it at every size and closes it. */
async function look(page, id) {
  await openPlace(page, id);
  await window_(page);
  await fits(page, id);
}

test.beforeEach(({ page }) => { test.setTimeout(120000); return page.setViewportSize({ width: 1280, height: 800 }); });

test('주요 화면: 마을·도로·대사·배틀과 공용 창', async ({ page }) => {
  const { errors, at } = await openJohto(page);
  const bag = { potion: 3, 'poke-ball': 5, 'apricorn-box': 1, 'coin-case': 1, 'level-ball': 2 };
  await at('jh04_goldenrod_city', { bag });
  await fits(page, 'town');
  for (const menu of ['map', 'cards', 'pokedex', 'journey', 'bag', 'party', 'pc', 'regions']) {
    await page.evaluate((m) => window.__pkDebug.openMenu(m), menu);
    await window_(page);
    await fits(page, menu);
    await shut(page);
  }
  await at('jh05_route_37', { bag, fieldMoves: ['headbutt'] });
  await fits(page, 'road');
  await at('jpg_dojo', { until: 'jpg_home', championCleared: true, stageProgress: { dialogueIdx: 0 } });
  await fits(page, 'talk');
  await patchState(page, async (whole) => {
    const { createBattle } = await import('/v2/games/pokemon/engine/battle.mjs');
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const db = window.__pkDebug.getDb();
    const rs = whole.regions.johto;
    const stage = db.story.stages.find((s) => s.id === 'jh01_route_29');
    rs.stageId = stage.id;
    createBattle(db, { kind: 'wild', regionState: rs, stageId: stage.id, wildMon: createMon(db, '163', 5), catchable: true, bg: stage.bg, enemyGround: stage.enemyGround, playerGround: stage.playerGround });
  });
  await expect(page.locator('.pk-cmd-fight')).toBeEnabled({ timeout: 15000 });
  await fits(page, 'battle');
  await page.locator('.pk-cmd-fight').click();
  await fits(page, 'battle-moves');
  expect(errors).toEqual([]);
});

test('규토리와 필드 기술: 나무·케이스·강집·셰이커·박치기·라디오', async ({ page }) => {
  const { errors, at } = await openJohto(page);
  const apricorn = { box: { red: 40, blue: 3, yellow: 2, green: 1, pink: 5, white: 6, black: 99 }, trees: {}, blender: { colors: ['red', 'red', 'yellow'], turnsLeft: 0, extraTurns: 0, servings: 3 }, made: 12 };
  await at('jh05_route_37', { bag: { 'apricorn-box': 1 }, apricorn, fieldMoves: ['headbutt'] });
  await look(page, 'apricorn_tree');
  await page.locator('[data-pk-apricorn-open="box"]').click();
  await fits(page, 'apricorn_box');
  await page.locator('[data-pk-apricorn-open="juice"]').click();
  await fits(page, 'aprijuice');
  await shut(page);
  await at('jh02_route_31', { bag: { 'apricorn-box': 1 }, fieldMoves: ['headbutt'] });
  await look(page, 'headbutt_trees');
  await shut(page);
  await look(page, 'gear_radio');
  await shut(page);
  await at('jh03_azalea_town', { bag: { 'apricorn-box': 1 }, apricorn });
  await look(page, 'kurt');
  expect(errors).toEqual([]);
});

test('사파리와 곤충채집 대회: 접수·에리어·블록·안쪽 화면', async ({ page }) => {
  const { errors, at } = await openJohto(page);
  await at('jrt_safari_gate', { safari: { layout: ['forest', 'swamp', 'meadow', 'wetland', 'peak', 'plains'], quest: 4, packs: 5, told: 4, games: 3 } });
  await look(page, 'safari');
  for (const id of ['layout', 'blocks']) {
    await page.locator(`[data-pk-safari="${id}"]`).click();
    await expect(page.locator(`[data-pk-modal="safari-${id}"]`)).toBeVisible();
    await fits(page, `safari-${id}`);
    await page.locator('[data-pk-safari="done"]').click();
  }
  await page.locator('[data-pk-safari="enter"]').click();
  await expect(page.locator('[data-pk-safari="search"]')).toBeVisible();
  await fits(page, 'safari-inside');
  await at('jh05_national_park');
  await look(page, 'bug_contest');
  await page.locator('[data-pk-contest="join"]').click();
  await expect(page.locator('[data-pk-contest="search"]')).toBeVisible();
  await fits(page, 'contest-inside');
  await page.locator('[data-pk-contest="search"]').click();
  await expect(page.locator('[data-pk-contest="ball"]:enabled')).toBeVisible();
  await fits(page, 'contest-battle');
  expect(errors).toEqual([]);
});

test('알프의 유적과 포켓슬론: 석판·연구소·돔의 다섯 창구와 경기', async ({ page }) => {
  const { errors, at } = await openJohto(page);
  await at('jrt_ruins_of_alph', { bag: { 'old-amber': 1 }, alphRuins: { solved: ['kabuto'], rooms: ['kabuto'], letters: ['', 'b'], pages: 2 } });
  await look(page, 'alph_ruins');
  await page.locator('[data-pk-chamber="aerodactyl"]').click();
  await expect(page.locator('[data-pk-tile]')).toHaveCount(16);
  await fits(page, 'alph-tablet');
  await shut(page);
  await look(page, 'alph_lab');
  await shut(page);
  await at('jrt_pokeathlon', { pokeathlon: { suit: true, ap: 99999, cards: [1, 2, 3] }, party: [['25', 40], ['68', 40], ['134', 40]] });
  await openPlace(page, 'pokeathlon');
  const suit = page.locator('[data-pk-athlon="suit"]');
  if (await suit.count()) await suit.click();
  const tabs = page.locator('.pk-ath .pk-pt-tab');
  await expect(tabs).toHaveCount(5);
  for (const i of [1, 2, 3, 4, 0]) {
    await tabs.nth(i).click();
    await fits(page, `athlon-${i}`);
  }
  await page.locator('[data-pk-course="speed"]').click();
  await page.locator('[data-pk-athlon="suggest"]').click();
  await page.locator('[data-pk-athlon="enter"]').click();
  await expect(page.locator('[data-pk-athlon-phase="step"]')).toBeVisible();
  await fits(page, 'athlon-step');
  expect(errors).toEqual([]);
});

test('도장·프런티어·아지트 함정과 생활 시설', async ({ page }) => {
  const { errors, at } = await openJohto(page);
  const bag = { 'coin-case': 1, 'heart-scale': 3 };
  await at('jh04_goldenrod_city', { bag, gameCorner: { coins: 12345 }, rematch: { phones: ['zephyr', 'hive'], wins: {}, stamps: {} } });
  for (const id of ['dojo', 'dept_store', 'underground_path', 'game_corner', 'corner_prizes', 'radio_tower', 'name_rater']) {
    await look(page, id);
    await shut(page);
  }
  await at('jh09_blackthorn_city', { bag });
  await look(page, 'move_tutor');
  await page.locator('[data-pk-fac-pick="0"]').click();
  await expect(page.locator('[data-pk-remind-go]')).toBeEnabled();
  await fits(page, 'move_tutor-moves');
  await shut(page);
  await openPlace(page, 'move_deleter');
  await page.locator('[data-pk-service="next"]').click();
  await page.locator('[data-pk-service="next"]').click();
  await page.locator('[data-pk-fac-pick="0"]').click();
  await fits(page, 'move_deleter-moves');
  await page.locator('[data-pk-forget-go]').click();
  await fits(page, 'move_deleter-sure');
  await at('jpg_battle_frontier', { frontier: { bp: 300 } });
  for (const id of ['frontier', 'bp_exchange', 'move_tutor']) {
    await look(page, id);
    await shut(page);
  }
  await patchState(page, (whole) => {
    const stage = window.__pkDebug.getDb().story.stages.find((s) => s.id === 'jh07_rocket_hideout');
    const rs = whole.regions.johto;
    Object.assign(rs, { stageId: stage.id, stageProgress: { dialogueIdx: stage.dialogues.length, wildWins: 0, trainerIdx: stage.trainers.findIndex((t) => t.camera), bossDone: false } });
    rs.completedStages = rs.completedStages.filter((id) => id !== stage.id);
  });
  await look(page, 'rocket_trap');
  expect(errors).toEqual([]);
});
