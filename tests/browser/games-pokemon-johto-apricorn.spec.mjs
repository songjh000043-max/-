/** Johto, Wave 3-A: apricorn trees, the box, Kurt's balls on the spot, the Aprijuice shaker, headbutt trees and the radio. */
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import * as apricorn from '../../public/v2/games/pokemon/engine/apricorn.mjs';
import { treeKind } from '../../public/v2/games/pokemon/engine/headbutt.mjs';
import { trainerNo } from '../../public/v2/games/pokemon/engine/people.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { expectNoOverflow, gameData, openGame, patchState, readState } from './games-kit.mjs';

const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items', 'rules'].map((name) => [name, gameData(name)]));
const db = { ...shared, region: gameData('regions').find((r) => r.id === 'johto'), rules: { ...shared.rules, ...gameData('johto_rules') }, story: gameData('johto_story'), world: gameData('johto_world') };
const save = (more = {}) => Object.assign(createEmptyRegionState('johto'), { started: true, bag: { 'apricorn-box': 1 }, badges: [], completedStages: ['jh03_slowpoke_well'] }, more);
const DAY1 = new Date('2026-12-26T12:00:00').getTime();
const DAY2 = new Date('2026-12-27T00:01:00').getTime();
const COUNT = { red: 2, yellow: 3, blue: 3, green: 7, pink: 3, white: 2, black: 4 };
const BALLS = { red: 'level-ball', yellow: 'moon-ball', blue: 'lure-ball', green: 'friend-ball', pink: 'love-ball', white: 'fast-ball', black: 'heavy-ball' };

/* ------------------------------------------------------------------ rules */

test('나무 24그루: 색별 수가 원작과 같고, 하루 또는 12턴이면 다시 열린다', () => {
  const trees = apricorn.apricornTrees(db);
  expect(trees).toHaveLength(24);
  expect(new Set(trees.map((t) => t.id)).size).toBe(24);
  expect(Object.fromEntries(apricorn.COLORS.map((c) => [c, trees.filter((t) => t.color === c).length]))).toEqual(COUNT);
  const rs = save();
  const [id, color] = ['jh02_route_30:green', 'green'];
  const tree = trees.find((t) => t.id === id);
  expect(apricorn.pickApricorn(db, rs, id, { now: DAY1 })).toEqual({ ok: true, color });
  expect(rs.apricorn.box.green).toBe(1);
  expect(rs.apricorn.trees[id]).toEqual({ stamp: '2026-12-26', turns: 12 });
  expect(apricorn.pickApricorn(db, rs, id, { now: DAY1 }).ok).toBe(false);
  // Eleven turns are not enough, the twelfth is.
  apricorn.tickApricorn(rs, 11);
  expect(apricorn.treeState(db, rs, tree, DAY1)).toMatchObject({ ripe: false, turns: 1 });
  apricorn.tickApricorn(rs, 1);
  expect(apricorn.treeState(db, rs, tree, DAY1).ripe).toBe(true);
  // The next day comes without a single battle; a clock set back does not give another one.
  expect(apricorn.pickApricorn(db, rs, id, { now: DAY1 }).ok).toBe(true);
  expect(apricorn.treeState(db, rs, tree, DAY2).ripe).toBe(true);
  expect(apricorn.treeState(db, rs, tree, DAY1 - 5 * 86400000).ripe).toBe(false);
  // A full box leaves the tree alone; without the box, or without the way there, nothing is picked.
  Object.assign(rs.apricorn, { trees: {}, box: { ...rs.apricorn.box, green: 99 } });
  expect(apricorn.pickApricorn(db, rs, id, { now: DAY1 }).reason).toContain('더 담을 수 없어요');
  expect(rs.apricorn.trees).toEqual({});
  expect(apricorn.pickApricorn(db, save({ bag: {} }), id).reason).toContain('규토리케이스');
  expect(apricorn.pickApricorn(db, rs, 'jh05_route_35:green', { now: DAY1 }).reason).toBe('파도타기로 갈 수 있어요');
});

test('강집: 우물 사건 뒤에 규토리 수만큼 볼 7종을 그 자리에서 받는다', () => {
  const rs = save({ apricorn: { box: Object.fromEntries(apricorn.COLORS.map((c) => [c, 3])) } });
  for (const color of apricorn.COLORS) {
    expect(shared.items[apricorn.apricornOf(color).item], color).toBeTruthy();
    expect(apricorn.craftBalls(rs, color, 2, db)).toEqual({ ok: true, ball: BALLS[color], qty: 2 });
    expect([rs.bag[BALLS[color]], rs.apricorn.box[color], Boolean(shared.items[BALLS[color]])]).toEqual([2, 1, true]);
  }
  expect(rs.apricorn.made).toBe(14);
  expect(apricorn.craftBalls(rs, 'red', 2, db)).toEqual({ ok: false, reason: '빨간규토리가 모자라요.' });
  expect(apricorn.craftBalls(rs, 'red', 0, db).ok).toBe(false);
  rs.bag['level-ball'] = 999;
  expect(apricorn.craftBalls(rs, 'red', 1, db).reason).toContain('999개');
  expect(rs.apricorn.box.red).toBe(1);
  expect(apricorn.craftBalls(save({ completedStages: [], apricorn: { box: { red: 5 } } }), 'red', 1, db).ok).toBe(false);
});

test('규드링크: 맛 계산과 배틀 4턴, 3회분, 더 넣으면 처음부터', () => {
  // The two examples of the blueprint: speed, power, technique, stamina, jump.
  expect(apricorn.juiceEffect(Array(5).fill('red'))).toEqual([-1, 2, -1, 1, -1]);
  expect(apricorn.juiceEffect(['red', 'red', 'red', 'yellow', 'black'])).toEqual([0, 2, 0, 1, 0]);
  expect(apricorn.juiceEffect(['white', 'white', 'white'])).toEqual([1, 1, 1, 1, 1]);
  expect(apricorn.juiceEffect(['black'])).toEqual([0, 0, 0, 0, 0]);
  expect(apricorn.juiceNameKo([-1, 2, -1, 1, -1])).toBe('파워드링크');
  expect(apricorn.juiceNameKo([1, 1, 1, 1, 1])).toBe('무미드링크');
  const rs = save({ apricorn: { box: { red: 6 } } });
  expect(apricorn.addToBlender(db, rs, 'red').ok).toBe(false);
  expect([apricorn.giveBlender(rs), apricorn.giveBlender(rs)]).toEqual([true, false]);
  for (let i = 0; i < 5; i += 1) expect(apricorn.addToBlender(db, rs, 'red').ok).toBe(true);
  expect(apricorn.addToBlender(db, rs, 'red').ok).toBe(false);
  expect(apricorn.tickApricorn(rs, 3).juice).toBe(false);
  expect(apricorn.tickApricorn(rs, 1).juice).toBe(true);
  expect(apricorn.juiceState(rs)).toMatchObject({ state: 'ready', servings: 3, nameKo: '파워드링크', smooth: 1 });
  // Eight more turns make it smooth: nothing goes down any more.
  apricorn.tickApricorn(rs, 8);
  expect(apricorn.juiceState(rs).effect).toEqual([0, 2, 0, 1, 0]);
  const mon = { nickname: '치코리타', aprijuice: [2, 2, 2, 2, 2] };
  for (let i = 0; i < 3; i += 1) expect(apricorn.drinkJuice(rs, mon).ok).toBe(true);
  expect(mon.aprijuice).toEqual([0, 2, 0, 1, 0]);
  expect([apricorn.drinkJuice(rs, mon).ok, apricorn.juiceState(rs).state]).toEqual([false, 'empty']);
  apricorn.addToBlender(db, rs, 'red');
  apricorn.tickApricorn(rs, 4);
  apricorn.addApricorns(rs, 'blue', 1);
  apricorn.addToBlender(db, rs, 'blue');
  expect(apricorn.juiceState(rs)).toMatchObject({ state: 'shaking', turnsLeft: 4, servings: 0 });
});

test('저장: 깨진 값을 바로잡고, 새 객체를 돌려주며, 다시 읽어도 같다', () => {
  expect(apricorn.normalizeApricorn(null)).toEqual({ trees: {}, box: { red: 0, yellow: 0, blue: 0, green: 0, pink: 0, white: 0, black: 0 }, made: 0, blender: null });
  const bad = apricorn.normalizeApricorn({ trees: { 'azalea:white': { stamp: 'x' }, '../': { stamp: '2026-12-26' }, 'violet:yellow': { stamp: '2026-12-26', turns: 99 } }, box: { red: 500, blue: -3, gold: 9 }, made: '7', blender: { colors: ['red', 'gold', 'red', 'red', 'red', 'red', 'red'], turnsLeft: 9, servings: 8 } });
  expect(bad.trees).toEqual({ 'violet:yellow': { stamp: '2026-12-26', turns: 12 } });
  expect(bad.box).toMatchObject({ red: 99, blue: 0 });
  expect([bad.box.gold, bad.made, bad.blender]).toEqual([undefined, 7, { colors: Array(5).fill('red'), turnsLeft: 4, extraTurns: 0, servings: 3 }]);
  const again = apricorn.normalizeApricorn(bad);
  expect(again).toEqual(bad);
  again.box.red = 1;
  expect(bad.box.red).toBe(99);
  const rs = save();
  apricorn.pickApricorn(db, rs, 'violet:yellow', { now: DAY1 });
  expect(normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'johto').apricorn).toEqual(rs.apricorn);
});

/* ------------------------------------------------------------------ screens */

/** Closing and opening the app, once the last change is written. */
async function reopen(page) {
  await page.evaluate(() => window.__pkDebug.saveNow());
  await openGame(page);
}

/** The features are registered by main.mjs once Wave 3 is merged; until then the page gets a copy of it that has them. */
async function registered(page) {
  await page.route(/\/v2\/games\/pokemon\/main\.mjs$/, (route) => {
    let body = readFileSync(new URL('../../public/v2/games/pokemon/main.mjs', import.meta.url), 'utf8');
    for (const [name, file, id] of [['createApricornFeature', 'apricorn', 'apricorn'], ['createFieldToolsFeature', 'field_tools', 'wild']]) {
      if (!body.includes(name)) body = `import { ${name} } from './ui/${file}.mjs';\n${body.replace('const FEATURES = [\n', `const FEATURES = [\n  ['${id}', ${name}],\n`)}`;
    }
    return route.fulfill({ contentType: 'text/javascript', body });
  });
}

async function boot(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !m.location().url.endsWith('favicon.ico')) errors.push(m.text()); });
  await registered(page);
  // Johto cannot be chosen from the list of regions yet: an app that is opened again would go back to the first one.
  await page.route(/\/data\/regions\.json$/, (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(gameData('regions').map((r) => (r.id === 'johto' ? { ...r, playable: true } : r))) }));
  await openGame(page);
  const visit = (stageId, more = {}) => patchState(page, async (whole, [id, value]) => {
    const { createEmptyRegionState: empty } = await import('/v2/games/pokemon/engine/state.mjs');
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    whole.currentRegion = 'johto';
    whole.regions.johto = {
      ...empty('johto'), started: true, playerName: '금선', starterKey: '152', starterSlug: 'chikorita', money: 3000, stageId: id,
      completedStages: ['jh01_home_intro', 'jh01_elm_lab', 'jh01_route_29', 'jh01_mr_pokemon', 'jh02_route_30', 'jh02_route_31', 'jh02_violet_city', 'jh03_azalea_town', 'jh03_slowpoke_well', 'jh04_ilex_forest', 'jh05_route_37'],
      stageProgress: { dialogueIdx: 200, afterDialogueIdx: 200, trainerIdx: 100, bossDone: true, rivalDone: true, wildBossDone: true },
      party: [createMon(window.__pkDebug.getDb(), '152', 40)], bag: { 'apricorn-box': 1 }, ...value,
    };
  }, [stageId, more]);
  const region = async () => (await readState(page)).regions.johto;
  return { errors, visit, region };
}

/** A button of the board, or an entry of the group that holds it. */
async function openPlace(page, id) {
  const button = page.locator(`[data-pk-facility="${id}"], [data-pk-hub-holds~="${id}"]`).first();
  await button.click();
  if (await button.getAttribute('data-pk-hub-group')) await page.locator(`.pk-hub-menu [data-pk-facility="${id}"]`).click();
}

/** Nothing sticks out of the window and every button can be pressed with a thumb, on a phone and on a desk. */
async function fits(page, name) {
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await expectNoOverflow(page);
    const bad = await page.evaluate(() => [...document.querySelectorAll('.pk-modal *')].flatMap((n) => {
      const r = n.getBoundingClientRect();
      if (!r.width || n.matches('.pk-close-btn')) return [];
      return [
        ...(r.right > innerWidth + 0.5 || r.left < -0.5 ? [`${n.className} ${r.left}~${r.right}`] : []),
        ...(n.tagName === 'BUTTON' && r.height < 39.5 ? [`${n.textContent} h${r.height}`] : []),
        ...(n.tagName === 'BUTTON' && n.scrollWidth > n.clientWidth + 1 ? [`${n.textContent} 잘림`] : []),
      ];
    }));
    expect(bad, `${name} ${width}`).toEqual([]);
    if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/${name}-${width}.png` });
  }
}

test('화면: 37번도로의 세 그루를 따고, 새로고침해도 빈 나무이며, 강집에게 바로 볼을 받는다', async ({ page }) => {
  const { errors, visit, region } = await boot(page);
  await visit('jh05_route_37');
  await openPlace(page, 'apricorn_tree');
  const trees = page.locator('[data-pk-tree]');
  await expect(trees).toHaveCount(3);
  await fits(page, 'apricorn-tree');
  for (const color of ['red', 'blue', 'black']) {
    await page.locator(`[data-pk-tree="jh05_route_37:${color}"]`).click();
    await expect(page.locator(`[data-pk-tree="jh05_route_37:${color}"]`)).toBeDisabled();
  }
  let rs = await region();
  expect([rs.apricorn.box.red, rs.apricorn.box.blue, rs.apricorn.box.black, rs.pointsSpent]).toEqual([1, 1, 1, 3]);
  // Closing and opening the app: the trees are still bare.
  await reopen(page);
  await openPlace(page, 'apricorn_tree');
  for (const btn of await trees.all()) await expect(btn).toBeDisabled();
  await page.locator('[data-pk-apricorn-open="box"]').click();
  await expect(page.locator('[data-pk-modal="apricorn_box"] [data-pk-tree-at]')).toHaveCount(24);
  await fits(page, 'apricorn-box');

  await visit('jh03_azalea_town', { apricorn: { ...rs.apricorn, box: { ...rs.apricorn.box, red: 5 } } });
  await openPlace(page, 'kurt');
  await expect(page.locator('[data-pk-modal="kurt"] [data-pk-apricorn]')).toHaveCount(7);
  await expect(page.locator('[data-pk-apricorn="green"]')).toBeDisabled();
  await page.locator('[data-pk-apricorn="red"]').click();
  await page.locator('[data-pk-qty="more"]').click();
  await page.locator('[data-pk-qty="more"]').click();
  await fits(page, 'apricorn-kurt');
  await page.locator('[data-pk-craft="ok"]').click();
  await expect(page.locator('[data-pk-fac-say]')).toContainText('레벨볼 3개');
  rs = await region();
  expect([rs.bag['level-ball'], rs.apricorn.box.red, rs.apricorn.made, rs.pointsSpent]).toEqual([3, 2, 3, 1]);
  await reopen(page);
  expect((await region()).bag['level-ball']).toBe(3);
  expect(errors).toEqual([]);
});

test('화면: 포인트가 없으면 열매가 그대로이고, 우물 사건 전에는 공방이 없다', async ({ page }) => {
  const { visit, region } = await boot(page);
  // The site refuses to spend points that are not there.
  await page.evaluate(async () => {
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), {
      user: { isAdmin: false }, toast() {}, store: { key: 'dc-game:pokemon:poor', set() {} }, points: { balance: () => 0, spend: () => false, onChange: () => () => {} },
    });
  });
  await visit('jh05_route_37');
  await openPlace(page, 'apricorn_tree');
  await page.locator('[data-pk-tree="jh05_route_37:red"]').click();
  await expect(page.locator('[data-pk-modal="apricorn_tree"]')).toContainText('학습 포인트 1 P가 있어야 해요');
  await expect(page.locator('[data-pk-tree="jh05_route_37:red"]')).toBeEnabled();
  expect((await region()).apricorn?.box?.red || 0).toBe(0);
  await visit('jh03_azalea_town', { completedStages: ['jh02_route_30', 'jh03_azalea_town'] });
  await expect(page.locator('[data-pk-facility="kurt"], [data-pk-hub-holds~="kurt"]')).toHaveCount(0);
});

test('화면: 규셰이커에 규토리를 넣고, 완성된 규드링크를 먹인다', async ({ page }) => {
  const { errors, visit, region } = await boot(page);
  await visit('jh05_route_37', { apricorn: { box: { red: 5, yellow: 1 }, blender: { colors: [] } } });
  await openPlace(page, 'apricorn_tree');
  await page.locator('[data-pk-apricorn-open="box"]').click();
  await page.locator('[data-pk-apricorn-open="juice"]').click();
  for (let i = 0; i < 3; i += 1) await page.locator('[data-pk-juice-add="red"]').click();
  await page.locator('[data-pk-juice-add="yellow"]').click();
  await expect(page.locator('[data-pk-juice="shaking"]')).toContainText('배틀 4턴이면 완성');
  await fits(page, 'aprijuice');
  const rs = await region();
  await visit('jh05_route_37', { apricorn: { ...rs.apricorn, blender: { ...rs.apricorn.blender, turnsLeft: 0, servings: 3 } } });
  await openPlace(page, 'apricorn_tree');
  await page.locator('[data-pk-apricorn-open="box"]').click();
  await page.locator('[data-pk-apricorn-open="juice"]').click();
  await expect(page.locator('[data-pk-juice="ready"]')).toContainText('파워드링크');
  await fits(page, 'aprijuice-ready');
  await page.locator('[data-pk-fac-pick="0"]').click();
  expect((await region()).party[0].aprijuice).toEqual([-1, 2, 0, 1, -1]);
  expect((await region()).apricorn.blender.servings).toBe(2);
  expect(errors).toEqual([]);
});

test('화면: 박치기 나무 — 배워야 보이고, 반응 없는 나무는 기억되며, 나머지는 야생 포켓몬이 떨어진다', async ({ page }) => {
  const { errors, visit, region } = await boot(page);
  await visit('jh02_route_31');
  await expect(page.locator('[data-pk-facility="headbutt_trees"], [data-pk-hub-holds~="headbutt_trees"]')).toHaveCount(0);
  await visit('jh02_route_31', { fieldMoves: ['headbutt'] });
  await openPlace(page, 'headbutt_trees');
  await expect(page.locator('[data-pk-headbutt]')).toHaveCount(5);
  await fits(page, 'headbutt');
  const { playerName, playerGender } = await region();
  const no = trainerNo(playerName, playerGender);
  const kinds = [0, 1, 2, 3, 4].map((n) => treeKind(no, 'jh02_route_31', n));
  const still = kinds.indexOf('none');
  await page.locator(`[data-pk-headbutt="${still}"]`).click();
  await expect(page.locator('[data-pk-tree-say]')).toContainText('아무 일도 일어나지 않았다');
  await expect(page.locator(`[data-pk-headbutt="${still}"]`)).toContainText('조용해요');
  expect((await region()).headbutt).toEqual({ jh02_route_31: [still] });
  await page.locator(`[data-pk-headbutt="${kinds.indexOf('rare')}"]`).click();
  await expect.poll(async () => (await region()).activeBattle?.enemySide.team.length).toBe(1);
  const { activeBattle } = await region();
  const rare = db.story.stages.find((s) => s.id === 'jh02_route_31').encounters.pool.filter((e) => e.spot === 'headbutt-rare').map((e) => e.key);
  expect(rare).toContain(activeBattle.enemySide.team[0].key);
  expect(activeBattle).toMatchObject({ kind: 'wild', stageId: 'jh02_route_31' });
  await expect(page.locator('[data-pk-modal="headbutt"]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('화면: 라디오 — 전국도감 뒤에 두 사운드와 끄기를 고르고, 새로고침해도 흐른다', async ({ page }) => {
  const { errors, visit, region } = await boot(page);
  await visit('jh02_route_31');
  await expect(page.locator('[data-pk-facility="gear_radio"], [data-pk-hub-holds~="gear_radio"]')).toHaveCount(0);
  await visit('jh02_route_31', { nationalDex: true });
  await openPlace(page, 'gear_radio');
  await expect(page.locator('[data-pk-radio]')).toHaveCount(3);
  await expect(page.locator('[data-pk-radio="hoenn"]')).toContainText('호연 사운드');
  await expect(page.locator('[data-pk-radio="hoenn"] small')).toHaveText('소곤룡 · 직구리'); // only who comes, not who makes room
  await expect(page.locator('[data-pk-radio="sinnoh"]')).toContainText('신오 사운드');
  await expect(page.locator('[data-pk-radio="off"]')).toHaveAttribute('aria-pressed', 'true');
  await fits(page, 'radio');
  await page.locator('[data-pk-radio="hoenn"]').click();
  await expect(page.locator('[data-pk-radio-say]')).toContainText('호연 사운드가 흐른다');
  expect((await region()).radio).toBe('hoenn');
  await reopen(page);
  expect((await region()).radio).toBe('hoenn');
  await openPlace(page, 'gear_radio');
  await expect(page.locator('[data-pk-radio="hoenn"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-pk-radio="off"]').click();
  await page.locator('[data-pk-radio-ok]').click();
  await expect(page.locator('[data-pk-modal="radio"]')).toHaveCount(0);
  expect((await region()).radio).toBeUndefined();
  expect(errors).toEqual([]);
});
