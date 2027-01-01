/**
 * Unova's screens at every size: the row of the seasons on the Town Map, the two sheets of a Pokémon, and the facilities of this region. Nothing past the edge of the page or of its window,
 * nothing to scroll where everything fits, and no text that falls apart where the letters are wider. The other regions have no season anywhere.
 */
import { test, expect } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { gameData, openGame, openPlace, othersOf, patchState, turnMap } from './games-kit.mjs';

const SIZES = [[320, 640], [360, 640], [390, 844], [844, 390], [1180, 600], [1280, 800]];
const SHOTS = process.env.PK_SHOTS_DIR || '';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const RULES = gameData('unova_rules');
const STORY = gameData('unova_story').stages.map((s) => s.id);
/** The check of the tidy spec itself, so that both always ask the same: what is wrong with the texts of the top window. */
const TIDY = readFileSync(new URL('./games-pokemon-tidy.spec.mjs', import.meta.url), 'utf8').match(/^const TIDY = (\(\) => \{\n[\s\S]*?\n\});$/m)[1];

/** What sticks out sideways: the page, the window, and everything in it that is not inside a box that scrolls by itself. */
const faults = (page) => page.evaluate(() => {
  const root = document.documentElement;
  const out = [];
  if (root.scrollWidth > root.clientWidth) out.push(`page +${root.scrollWidth - root.clientWidth}`);
  const host = document.querySelector('.game-host');
  const top = [...host.querySelectorAll('.pk-pkd-layer .pk-pcx-layer-card, .pk-modal-backdrop .pk-modal')].at(-1) || host;
  const [box, room] = [top.getBoundingClientRect(), host.getBoundingClientRect()];
  if (box.left < room.left - 1 || box.right > room.right + 1) out.push(`window ${Math.round(box.left)}~${Math.round(box.right)}`);
  if (top !== host && (box.top < -1 || box.bottom > innerHeight + 1)) out.push(`window ${Math.round(box.top)}~${Math.round(box.bottom)} of ${innerHeight}`);
  for (const name of top.querySelectorAll('.pk-mdv-plate strong')) if (name.scrollWidth > name.clientWidth + 1) out.push(`name cut ${name.textContent}`);
  for (const body of [top, ...top.querySelectorAll('.pk-modal-body')]) if (body.scrollWidth > body.clientWidth + 1) out.push(`${body.className} scrolls +${body.scrollWidth - body.clientWidth}`);
  const scrolls = (n) => { for (let p = n.parentElement; p && p !== top; p = p.parentElement) if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(p).overflowX)) return true; return false; };
  for (const n of top.querySelectorAll('button, input, p, strong, small, h3, table')) {
    const r = n.getBoundingClientRect();
    if (r.width && r.height && (r.right > Math.min(box.right, root.clientWidth) + 1.5 || r.left < Math.max(0, box.left) - 1.5) && !scrolls(n)) out.push(`${n.className || n.tagName} ${Math.round(r.left)}~${Math.round(r.right)} ${n.textContent.slice(0, 16)}`);
  }
  return out.slice(0, 5);
});

/** `at(stageId, more)`: the whole story is behind the player. `region` = another one of those that are open. */
async function open(page, region = 'unova') {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route(/\/data\/regions\.json$/, (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(gameData('regions').map((r) => ({ ...r, playable: true }))) }));
  await openGame(page, { key: `dc-game:pokemon:unova-fit-${region}`, points: 1279 });
  const own = region === 'unova' ? { stages: STORY, rules: RULES } : { stages: gameData(`${region}_story`).stages.map((s) => s.id), rules: gameData(`${region}_rules`) };
  const at = (stageId, { party = null, ...more } = {}) => patchState(page, async (whole, [id, stage, ids, badges, hms, team, over]) => {
    const { createEmptyRegionState, normalizeRegionState } = await import('/v2/games/pokemon/engine/state.mjs');
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const db = window.__pkDebug.getDb();
    // The longest names and moves there are.
    const longest = (list) => [...list].sort((a, b) => b.nameKo.length - a.nameKo.length);
    const moves = longest(Object.values(db.moves)).slice(0, 4).map((m) => m.slug);
    const make = ([key, level, opts]) => createMon(db, key, level, { moves, shiny: false, nature: 'naughty', ...opts });
    whole.currentRegion = id;
    whole.regions[id] = normalizeRegionState({
      ...createEmptyRegionState(id), started: true, playerName: '재효재효', money: 9999999, stageId: stage, completedStages: ids, badges, hms,
      stageProgress: { dialogueIdx: 999, afterDialogueIdx: 999, trainerIdx: 999, bossDone: true, rivalDone: true, wildBossDone: true }, championCleared: true, nationalDex: true,
      bag: { potion: 99, 'poke-ball': 99 }, party: (team || longest(Object.values(db.pokedex.species)).slice(0, 6).map((s) => [s.key, 100])).map(make), ...over,
    }, id);
  }, [region, stageId, own.stages, own.rules.badges.map((b) => b.id), own.rules.hms.map((h) => h.id), party, {
    ...(region === 'unova' ? { variant: 'black2', starterKey: '495', starterSlug: 'snivy', unova: { keys: { blackCity: true, whiteForest: true } } } : {}), ...more }]);
  return { errors, at, stages: own.stages };
}
const shut = async (page) => { while (await page.locator('.pk-modal-backdrop [data-pk-close]').count()) await page.locator('.pk-modal-backdrop [data-pk-close]').last().click(); };
const frames = (page) => page.evaluate(() => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); }));
const windowUp = (page) => expect(page.locator('.pk-modal-backdrop .pk-modal').last()).toBeVisible();
const menu = async (page, id) => { await page.evaluate((m) => window.__pkDebug.openMenu(m), id); await windowUp(page); };

/** The site on a phone: `top` above the game, 12px beside it, the letters 6% wider than here. */
async function asPhone(page, { width, height, top }) {
  await page.setViewportSize({ width, height });
  await page.addStyleTag({ content: '.game-host, .game-host * { letter-spacing: 0.06em !important; }' });
  await page.evaluate((px) => {
    const host = document.querySelector('.game-host');
    document.body.style.margin = '0';
    const [head, wrap] = [document.createElement('div'), document.createElement('div')];
    head.style.height = `${px}px`;
    wrap.style.padding = '0 12px';
    host.before(head, wrap);
    wrap.append(host);
  }, top);
}

/** The facilities that came with this region; the first six are the ones the region was asked for, the rest are shared windows with new contents. */
const PLACES = [
  ['un_sports_dome', 'rotation:dome'], ['un_royal_unova', 'rotation:cruise'], ['un_pwt', 'pwt'], ['un_black_tower', 'infinityTower'], ['un_join_avenue', 'joinAvenue'], ['un_medal_office', 'medalRally'],
  ['un_tw_nimbasa', 'lost_item'], ['un_shopping_mall', 'dept_store'], ['un_tw_undella', 'relic_collector'], ['un_rt005', 'hollow_02'],
];

/** Each stop calls `look(name)`. */
const TOURS = {
  async 메뉴(page, at, look) {
    await at('un_tw_castelia');
    await look('town');
    for (const id of ['cards', 'pokedex', 'journey', 'bag', 'party', 'pc', 'regions']) {
      await menu(page, id);
      await look(id);
      await shut(page);
    }
    // Two forms, each with a name of its own, and the window that changes them.
    await at('un_tw_castelia', { party: [['646', 100], ['643', 100], ['641', 100], ['649', 100]], bag: { 'dna-splicers': 1, 'reveal-glass': 1 } });
    await menu(page, 'party');
    for (const i of [0, 2, 3]) {
      await page.locator('.pk-ptx-card').nth(i).click();
      await page.locator('.pk-ptp-cmd').first().click();
      await look(`detail-${i}`);
      await page.locator('[data-pk-detail="close"]').click();
    }
    await shut(page);
    await menu(page, 'party');
    await page.locator('.pk-ptx-card').first().click();
    await page.locator('[data-pk-party-cmd="form"]').click();
    await windowUp(page);
    await look('form-change');
    await shut(page);
  },
  async 시설(page, at, look) {
    for (const [stage, id] of PLACES) {
      await at(stage);
      await openPlace(page, id);
      await windowUp(page);
      await look(id.replace(':', '-'));
      await shut(page);
    }
  },
};

for (const [name, tour] of Object.entries(TOURS)) {
  test(`${name}: 여섯 화면 크기에서 가로로 넘치지 않고 창이 화면 안에 선다`, async ({ page }) => {
    test.setTimeout(150000);
    const { errors, at } = await open(page);
    const bad = [];
    await tour(page, at, async (stop) => {
      for (const [width, height] of SIZES) {
        await page.setViewportSize({ width, height });
        await frames(page);
        const found = await faults(page);
        if (found.length) bad.push(`${stop} ${width}×${height}: ${found.join(' / ')}`);
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/unova-${stop}-${width}x${height}.png` });
      }
      await page.setViewportSize({ width: 1180, height: 800 });
    });
    expect(bad).toEqual([]);
    expect(errors).toEqual([]);
  });

  test(`${name}: 글자가 6% 넓은 폰에서도 글자가 꺾이거나 겹치거나 잘리지 않는다`, async ({ page }) => {
    test.setTimeout(150000);
    const { errors, at } = await open(page);
    await asPhone(page, { width: 360, height: 640, top: 170 });
    const bad = [];
    await tour(page, at, async (stop) => {
      await page.waitForTimeout(120);
      const found = await page.evaluate(`(${TIDY})()`);
      if (found.length) bad.push(`${stop}: ${found.join(' / ')}`);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/unova-wide-${stop}.png` });
    });
    expect(bad).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('타운맵의 계절 줄: 다섯 폭에서 한 줄로 서고, 글이 잘리지 않으며, 지도와 겹치지 않고 누를 만큼 크다', async ({ page }) => {
  test.setTimeout(60000);
  const { errors, at } = await open(page);
  await at('un_tw_castelia', { unova: { keys: { blackCity: true, whiteForest: true }, seasonOverride: 'winter' } });
  const bad = [];
  // 440 and 441: one pixel apart, on both sides of the width where the row goes beside the line above the map.
  for (const [width, height] of [[320, 640], [390, 844], [440, 900], [441, 900], [1280, 800]]) {
    await page.setViewportSize({ width, height });
    await turnMap(page);
    await frames(page);
    const seen = await page.evaluate(() => {
      const row = document.querySelector('.pk-season-row');
      const box = (n) => n.getBoundingClientRect();
      const buttons = [...row.children];
      const apart = (a, b) => a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1;
      const rest = [document.querySelector('.pk-map-layer'), ...document.querySelectorAll('.pk-controls-slot > *')].filter((n) => !n.contains(row) && box(n).height);
      return {
        count: buttons.length,
        lines: new Set(buttons.map((b) => Math.round(box(b).top))).size,
        cut: buttons.filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent),
        small: buttons.filter((b) => box(b).width < 40 || box(b).height < 35.5).map((b) => `${b.textContent} ${Math.round(box(b).width)}×${Math.round(box(b).height)}`),
        over: rest.filter((n) => !apart(box(n), box(row))).map((n) => n.className),
        touching: buttons.slice(1).filter((b, i) => box(b).left < box(buttons[i]).right).map((b) => b.textContent),
      };
    });
    const wrong = [...await faults(page), ...(JSON.stringify(seen) === JSON.stringify({ count: 5, lines: 1, cut: [], small: [], over: [], touching: [] }) ? [] : [JSON.stringify(seen)])];
    if (wrong.length) bad.push(`${width}×${height}: ${wrong.join(' / ')}`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/unova-seasons-${width}.png` });
    await shut(page);
  }
  expect(bad).toEqual([]);
  expect(errors).toEqual([]);
});

test('상세 1180×600: 모습이 여럿인 포켓몬도 스크롤 없이 한눈에 들어온다', async ({ page }) => {
  const { errors, at } = await open(page);
  await at('un_tw_castelia', { party: [['646', 100], ['641', 100], ['649', 100], ['555', 100], ['497', 100]] });
  await page.setViewportSize({ width: 1180, height: 600 });
  await menu(page, 'party');
  const bad = [];
  for (let i = 0; i < 5; i += 1) {
    await page.locator('.pk-ptx-card').nth(i).click();
    await page.locator('.pk-ptp-cmd').first().click();
    const layer = page.locator('[data-pk-detail-layer]');
    await expect(layer).toBeVisible();
    await frames(page);
    bad.push(...await layer.evaluate((root, at) => [root, ...root.querySelectorAll('*')]
      .filter((n) => /(auto|scroll)/.test(getComputedStyle(n).overflowY) && n.scrollHeight > n.clientHeight + 1).map((n) => `${at} ${n.className} +${n.scrollHeight - n.clientHeight}`), i));
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/unova-detail-1180x600-${i}.png` });
    await page.locator('[data-pk-detail="close"]').click();
  }
  expect(bad).toEqual([]);
  expect(errors).toEqual([]);
});

for (const region of othersOf('unova')) {
  test(`${region}: 타운맵과 트레이너 카드, 무대 어디에도 계절이 없다`, async ({ page }) => {
    const { errors, at, stages } = await open(page, region);
    await at(stages.at(-1));
    const seasons = () => page.locator('[class*="pk-season"], [data-pk-season], .has-season').count();
    expect(await seasons()).toBe(0);
    for (const id of ['map', 'cards']) {
      if (id === 'map') await page.evaluate(() => window.__pkDebug.openMenu('map'));
      else await menu(page, id);
      if (id === 'map') await expect(page.locator('.pk-tmap')).toBeVisible();
      expect(await seasons(), id).toBe(0);
      await shut(page);
    }
    expect(errors).toEqual([]);
  });
}
