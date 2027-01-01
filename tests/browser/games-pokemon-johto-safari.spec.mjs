/** Johto, Wave 3-A: the Safari Zone of twelve areas, the owner's two tasks, 24 blocks and what they bring in. */
import { test, expect } from '@playwright/test';
import { existsSync } from 'node:fs';
import * as safari from '../../public/v2/games/pokemon/engine/safari.mjs';
import { setClockHour } from '../../public/v2/games/pokemon/engine/clock.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { expectNoOverflow, gameData, openGame, patchState, readState } from './games-kit.mjs';

const data = gameData('johto_safari');
const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items', 'rules'].map((name) => [name, gameData(name)]));
const dbOf = (id) => ({ ...shared, region: gameData('regions').find((r) => r.id === id), rules: { ...shared.rules, ...gameData(`${id}_rules`) }, story: gameData(`${id}_story`), world: gameData(`${id}_world`) });
const db = { ...dbOf('johto'), safariAreas: data };
const { species } = shared.pokedex;
const area = (id) => data.areas.find((a) => a.id === id);
const METHODS = ['land', 'surf', 'old', 'good', 'super'];
const keysOf = (a, { base = true, bonus = true } = {}) => METHODS.flatMap((m) => [
  ...(base ? a.ways[m].slots.flat() : []), ...(bonus ? a.ways[m].bonus.flatMap((b) => b.mons) : []),
].map((s) => s.key));
/** The ones the Safari Zone owes the regional Pokédex (blueprint 6.13): caught here, or brought by a block. */
const OWED = ['25', '35', '39', '88', '89', '104', '105', '113', '115', '122', '125', '131', '198', '228', '229'];
const start = (more = {}) => Object.assign(createEmptyRegionState('johto'), { started: true, stageId: 'jrt_safari_gate', money: 5000, party: [createMon(db, '152', 40)], ...more });
const inside = (more = {}) => {
  const rs = start(more);
  expect(safari.enterSafariAreas(db, rs, { rng: () => 0 }).ok).toBe(true);
  return rs;
};
/** Catches `key` in the area on `zone`. */
function take(rs, key, zone = rs.safari.zone) {
  rs.safari.zone = zone;
  const battle = safari.createSafariBattle(db, rs, createMon(db, key, 15));
  expect(safari.stepSafariBattle(db, rs, battle, { type: 'ball' }, { rng: () => 0 }).outcome).toBe('caught');
  return battle;
}

/* ------------------------------------------------------------------ data */

test('자료: 에리어 12개, 열 칸의 표, 블록 24종, 기본 배치 10종, 배수 일곱 단계', () => {
  expect(data.areas.map((a) => a.nameKo)).toEqual(['초원', '꽃밭', '사바나', '바위산', '물가암반', '습지초원', '숲', '물가숲', '늪지대', '황무지', '산', '사막']);
  const bad = [];
  for (const a of data.areas) {
    for (const m of METHODS) {
      const { slots, bonus } = a.ways[m];
      if (![1, 3].includes(slots.length) || slots.some((s) => s.length !== 10)) bad.push(`${a.id} ${m}: 칸`);
      for (const { key, lv } of [...slots.flat(), ...bonus.flatMap((b) => b.mons)]) if (!Object.hasOwn(species, key) || !(lv >= 10 && lv <= 50)) bad.push(`${a.id} ${m} ${key} ${lv}`);
      if (bonus.some((b) => ![1, 3].includes(b.mons.length) || !Object.keys(b.need).every((k) => 'GFRW'.includes(k)))) bad.push(`${a.id} ${m}: 조건`);
    }
    for (const side of ['enemy', 'player']) if (!existsSync(new URL(`../../public/v2/games/pokemon/assets/grounds/${a.ground}_${side}_day.png`, import.meta.url))) bad.push(`${a.id}: 발판`);
  }
  expect(bad).toEqual([]);
  // Bonus rows that fit into 30 blocks: the figures of the blueprint and the one row for Pikachu.
  const needs = data.areas.flatMap((a) => METHODS.flatMap((m) => a.ways[m].bonus.map((b) => Object.values(b.need))));
  expect([1, 2, 3, 4].map((x) => needs.filter((n) => n.reduce((sum, v) => sum + Math.ceil(v / x), 0) <= 30).length)).toEqual([195, 221, 226, 229]);
  expect(new Set(data.areas.flatMap((a) => keysOf(a, { bonus: false }))).size).toBe(76);
  expect(data.blocks).toHaveLength(24);
  expect(data.kinds.map((k) => data.blocks.filter((b) => b.kind === k.id).length)).toEqual([3, 3, 3, 3, 12]);
  expect([1, 2, 3, 4].map((p) => data.blocks.filter((b) => b.pack === p).length)).toEqual([6, 6, 6, 6]);
  expect(new Set(data.blocks.filter((b) => b.pack === 1).map((b) => b.kind)).size).toBe(5);
  expect(data.layouts).toHaveLength(10);
  for (const l of data.layouts) expect([new Set(l).size, l[4], l.includes('desert'), l.every((id) => Boolean(area(id)))]).toEqual([6, 'peak', false, true]);
  expect(data.multipliers.map((m) => m.mult)).toEqual([1, 2, 3, 4, 5, 6, 7]);
});

test('사파리 몫의 성도 포켓몬 15종이 모두 살고, 서식지 표에도 나온다', () => {
  const all = new Set(data.areas.flatMap((a) => keysOf(a)));
  expect(OWED.filter((key) => !all.has(key))).toEqual([]);
  const rows = safari.safariHabitats(db);
  expect(OWED.filter((key) => !rows.some((r) => r.key === key))).toEqual([]);
  expect(rows.find((r) => r.key === '25')).toMatchObject({ zones: ['블록을 놓은 숲'], minLv: 20, maxLv: 20, lure: true });
  expect(rows.find((r) => r.key === '35' && !r.lure).when).toEqual([2]);
  // The marsh of the other region keeps its own rows, without any of these.
  expect(safari.safariHabitats(dbOf('sinnoh')).every((r) => r.zones.every(Number.isInteger) && !('lure' in r))).toBe(true);
});

/* ------------------------------------------------------------------ rules */

test('입장: 500원·볼 30개·걸음 없음, 배치는 한 번만 정해지고 볼이 떨어지면 끝난다', () => {
  expect(safari.enterSafariAreas(db, start({ money: 499 }), {}).ok).toBe(false);
  const rs = inside();
  expect(rs.money).toBe(4500);
  expect(rs.safari).toMatchObject({ active: true, zone: 5, balls: 30, steps: 0, layout: data.layouts[0], quest: 0 });
  expect(safari.safariOver(rs)).toBe('');
  for (const zone of [1, 2, 3, 6]) expect(safari.moveSafariZone(rs, zone).ok).toBe(true);
  expect(safari.moveSafariZone(rs, 7).ok).toBe(false);
  expect([rs.safari.steps, safari.safariOver(rs)]).toEqual([0, '']);
  const { mon } = safari.searchSafari(db, rs, { rng: () => 0 });
  expect(mon).toMatchObject({ metLocation: '사파리존', originRegion: 'johto' });
  expect(keysOf(area(rs.safari.layout[5]))).toContain(mon.key);
  const battle = safari.createSafariBattle(db, rs, mon);
  expect(battle).toMatchObject({ special: { kind: 'safari' }, stageId: null, noGain: true });
  expect(battle.enemyGround).toContain(area(rs.safari.layout[5]).ground);
  rs.safari.balls = 0;
  expect(safari.safariOver(rs)).toBe('balls');
  const { layout } = rs.safari;
  expect(safari.leaveSafari(rs)).toEqual({ caughtKeys: [], ballsLeft: 0 });
  expect(rs.safari).toMatchObject({ active: false, games: 1, layout });
  safari.enterSafariAreas(db, rs, { rng: () => 0.99 });
  expect(rs.safari.layout).toEqual(layout);
});

test('출현: 시간대마다 다른 표를 따르고, 몇 번을 찾아도 그 에리어의 종만 나온다', () => {
  for (const [hour, part] of [[8, 0], [12, 1], [22, 2]]) {
    setClockHour(hour);
    const rs = inside();
    for (const id of ['peak', 'meadow', 'desert', 'wasteland']) {
      rs.safari.layout = [id, ...data.layouts[0].filter((x) => x !== id)].slice(0, 6);
      rs.safari.zone = 1;
      const slots = area(id).ways.land.slots;
      const want = (slots[part] || slots[0]).map((s) => `${s.key}:${s.lv}`);
      const got = Array.from({ length: 10 }, (_, i) => safari.searchSafari(db, rs, { rng: () => (i + 0.5) / 10 }).mon).map((m) => `${m.key}:${m.level}`);
      expect(got, `${id} ${hour}`).toEqual(want);
    }
  }
  setClockHour(null);
});

test('바오바의 과제: 꼬마돌 → 전화 → 사막의 모래두지 → 전당 등록과 전화 → 블록', () => {
  const rs = inside();
  expect(safari.safariTask(rs)).toEqual({ key: '74', areaId: '' });
  expect([safari.canLayOut(rs), safari.setSafariArea(db, rs, 0, 'desert').ok]).toEqual([false, false]);
  take(rs, '81');
  expect(rs.safari.quest).toBe(0);
  take(rs, '74');
  expect(rs.safari).toMatchObject({ quest: 1, questTurns: 12, caughtEver: ['81', '74'] });
  expect(safari.tickSafariQuest(rs, 11).called).toBe(false);
  expect(safari.tickSafariQuest(rs, 1).called).toBe(true);
  expect(rs.safari.quest).toBe(2);
  // Not while the game is on; two areas never lie twice.
  expect(safari.setSafariArea(db, rs, 0, 'desert').ok).toBe(false);
  safari.leaveSafari(rs);
  expect(safari.setSafariArea(db, rs, 0, 'desert')).toEqual({ ok: true, swapped: false });
  expect(safari.setSafariArea(db, rs, 1, 'desert')).toEqual({ ok: true, swapped: true });
  expect(new Set(rs.safari.layout).size).toBe(6);
  safari.enterSafariAreas(db, rs);
  take(rs, '27', 5); // caught elsewhere it does not count
  expect(rs.safari.quest).toBe(2);
  take(rs, '27', 2);
  expect(rs.safari.quest).toBe(3);
  expect(safari.tickSafariQuest(rs, 50).called).toBe(false); // not before the Hall of Fame
  rs.championCleared = true;
  expect(safari.refreshSafariQuest(rs)).toBe(true);
  expect(rs.safari).toMatchObject({ quest: 4, packs: 1 });
  expect(safari.ownedBlocks(db, rs)).toHaveLength(6);
  for (const n of [12, 18, 24, 24]) {
    safari.leaveSafari(rs);
    expect(safari.ownedBlocks(db, rs)).toHaveLength(n);
    safari.enterSafariAreas(db, rs);
  }
});

test('블록: 점수 = 개수 × 배수, 조건을 채운 종이 앞 칸부터 자리를 차지한다', () => {
  const rs = inside({ championCleared: true });
  Object.assign(rs.safari, { quest: 4, packs: 4, layout: ['forest', 'swamp', 'meadow', 'wetland', 'peak', 'plains'], zone: 1 });
  const forest = area('forest');
  expect(safari.safariMultiplier(db, rs)).toMatchObject({ mult: 1, next: { mult: 2, needs: [{ id: 'badges', have: 0, need: 8 }, { id: 'species', have: 0, need: 10 }, { id: 'games', have: 0, need: 3 }] } });
  expect(safari.pressBlockCell(db, rs, 'forest', 0, 'no-such-block').ok).toBe(false);
  for (let i = 0; i < 4; i += 1) expect(safari.pressBlockCell(db, rs, 'forest', i, 'tree').ok).toBe(true);
  expect([safari.safariScores(db, rs, 'forest').F, safari.lured(db, rs, 'forest')]).toEqual([4, ['200']]);
  // A fifth tree is what Pikachu asks for.
  safari.pressBlockCell(db, rs, 'forest', 4, 'stump');
  expect(safari.lured(db, rs, 'forest')).toEqual(['200', '25']);
  const pool = safari.buildAreaPool(forest, 'land', 1, safari.safariScores(db, rs, 'forest'));
  expect(pool.slice(0, 2)).toEqual([{ key: '200', lv: 42 }, { key: '25', lv: 20 }]);
  expect(pool.slice(2)).toEqual(forest.ways.land.slots[1].slice(2));
  expect(safari.searchSafari(db, rs, { rng: () => 0.15 }).mon.key).toBe('25');
  // Eight badges double every block; the multiplier never falls and stops at the points a kind may have.
  rs.badges = Array(8).fill('x');
  expect([safari.safariMultiplier(db, rs).mult, safari.safariScores(db, rs, 'forest').F]).toEqual([2, 10]);
  rs.safari.games = 30;
  expect(safari.safariMultiplier(db, rs)).toEqual({ mult: 7, next: null });
  for (let i = 0; i < 30; i += 1) if (!rs.safari.blocks.forest.cells[i]) safari.pressBlockCell(db, rs, 'forest', i, 'small-rock');
  expect(safari.pressBlockCell(db, rs, 'forest', 30, 'tree').ok).toBe(false);
  expect(safari.safariScores(db, rs, 'forest')).toMatchObject({ F: 35, R: 175 });
  const land = safari.buildAreaPool(forest, 'land', 2, { G: 255, F: 255, R: 255, W: 255 });
  expect([land.length, land.map((s) => s.key)]).toEqual([10, forest.ways.land.bonus.slice(0, 10).map((b) => (b.mons[2] || b.mons[0]).key)]);
  // Pressing a block again takes it away.
  expect(safari.pressBlockCell(db, rs, 'forest', 0, 'tree')).toMatchObject({ ok: true, taken: 'tree', placed: null });
  expect(safari.clearBlocks(rs, 'forest')).toBe(true);
  expect(rs.safari.blocks).toEqual({});
});

test('저장: 다시 읽어도 같고, 깨진 값을 바로잡으며, 늪지의 저장에는 새 칸이 생기지 않는다', () => {
  const rs = inside({ championCleared: true });
  Object.assign(rs.safari, { quest: 4, packs: 2 });
  safari.pressBlockCell(db, rs, 'peak', 7, 'tree');
  const again = normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'johto');
  expect(again.safari).toEqual(rs.safari);
  const bad = safari.normalizeSafari({ layout: ['peak', 'peak'], quest: 9, packs: -1, blocks: { peak: { cells: ['<b>', 3] }, x: 1 }, caughtEver: 'x', games: 'y' });
  expect(bad).toMatchObject({ layout: [], quest: 4, packs: 1, blocks: {}, caughtEver: [], games: 0 });
  const mended = { safari: bad };
  expect(safari.prepareSafariAreas(db, mended, () => 0.5)).toBe(true);
  expect(mended.safari.layout).toEqual(data.layouts[5]);
  expect(Object.keys(safari.normalizeSafari()).sort()).toEqual(['active', 'balls', 'caughtKeys', 'dailyRareByZone', 'dailySeed', 'scopeUses', 'scopeZones', 'stageId', 'steps', 'unlimited', 'zone']);
});

/* ------------------------------------------------------------------ screens */

/** Closing and opening the app, once the last change is written. */
async function reopen(page) {
  await page.evaluate(() => window.__pkDebug.saveNow());
  await openGame(page);
}

async function boot(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !m.location().url.endsWith('favicon.ico')) errors.push(m.text()); });
  // Johto cannot be chosen from the list of regions yet: an app that is opened again would go back to the first one.
  await page.route(/\/data\/regions\.json$/, (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(gameData('regions').map((r) => (r.id === 'johto' ? { ...r, playable: true } : r))) }));
  await openGame(page);
  const visit = (more = {}) => patchState(page, async (whole, value) => {
    const { createEmptyRegionState: empty } = await import('/v2/games/pokemon/engine/state.mjs');
    const { createMon: make } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    whole.currentRegion = 'johto';
    whole.regions.johto = {
      ...empty('johto'), started: true, playerName: '금선', starterKey: '152', starterSlug: 'chikorita', money: 5000, stageId: 'jrt_safari_gate',
      completedStages: ['jh01_home_intro', 'jh01_elm_lab', 'jh01_mr_pokemon', 'jh06_lighthouse_cure', 'jrt_safari_gate'],
      stageProgress: { dialogueIdx: 200, afterDialogueIdx: 200, trainerIdx: 100, bossDone: true, rivalDone: true, wildBossDone: true },
      party: [make(window.__pkDebug.getDb(), '152', 40)], ...value,
    };
  }, more);
  const region = async () => (await readState(page)).regions.johto;
  const patch = (value) => patchState(page, (whole, v) => { Object.assign(whole.regions.johto.safari, v); }, value);
  return { errors, visit, region, patch };
}
const act = (page, id) => page.locator(`[data-pk-safari="${id}"]`);
const openDesk = async (page) => {
  const button = page.locator('[data-pk-facility="safari"], [data-pk-hub-holds~="safari"]').first();
  await button.click();
  if (await button.getAttribute('data-pk-hub-group')) await page.locator('.pk-hub-menu [data-pk-facility="safari"]').click();
};

async function fits(page, area_, name) {
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await expectNoOverflow(page);
    const bad = await page.evaluate((sel) => [...document.querySelectorAll(`${sel} *`)].flatMap((n) => {
      const r = n.getBoundingClientRect();
      if (!r.width || n.matches('.pk-close-btn')) return [];
      return [
        ...(r.right > innerWidth + 0.5 || r.left < -0.5 ? [`${n.className} ${r.left}~${r.right}`] : []),
        ...(n.tagName === 'BUTTON' && r.height < 39.5 ? [`${n.textContent} h${r.height}`] : []),
        ...(n.tagName === 'BUTTON' && n.scrollWidth > n.clientWidth + 1 ? [`${n.textContent} 잘림`] : []),
      ];
    }), area_);
    expect(bad, `${name} ${width}`).toEqual([]);
    if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/${name}-${width}.png` });
  }
}

test('화면: 입장 → 에리어 이동 → 배틀 → 새로고침 → 포획 → 과제 → 볼이 떨어져 종료', { tag: '@clock' }, async ({ page }) => {
  const { errors, visit, region, patch } = await boot(page);
  await visit();
  await openDesk(page);
  await expect(page.locator('[data-pk-modal="safari"]')).toContainText('꼬마돌을 1마리 잡아서');
  await expect(page.locator('[data-pk-modal="safari"] [data-pk-safari-cell]')).toHaveCount(6);
  await expect(act(page, 'layout')).toBeDisabled();
  await expect(act(page, 'blocks')).toBeDisabled();
  const { layout } = (await region()).safari; // written before it was shown
  await fits(page, '.pk-modal', 'area-desk');
  await act(page, 'enter').click();
  await expect(page.locator('.pk-header')).toContainText('바위산에리어');
  await expect(page.locator('.pk-journey')).toContainText('꼬마돌을 잡으세요');
  await expect(page.locator('.pk-dialogue-text')).toContainText('사파리볼 30개를 받았어요!');
  await fits(page, '.pk-controls-slot', 'area-game');
  // The lock and the word lie inside the button on the smallest phone, with room for a wider font.
  await page.setViewportSize({ width: 320, height: 640 });
  await expect(page.locator('[data-pk-safari-spot="surf"]')).toHaveAttribute('aria-disabled', 'true');
  await page.waitForTimeout(150);
  expect(await page.locator('.pk-sfa-cmds .pk-btn').evaluateAll((all) => Math.min(...all.map((n) => {
    const range = document.createRange();
    range.selectNodeContents(n);
    return n.clientWidth - range.getBoundingClientRect().width;
  })))).toBeGreaterThanOrEqual(3);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.locator('[data-pk-safari-cell="0"]').click();
  await expect(page.locator('.pk-header')).toContainText(area(layout[0]).longKo);
  await page.locator('[data-pk-safari-cell="4"]').click();
  await act(page, 'search').click();
  await expect(page.locator('[data-pk-safari-act="ball"]')).toBeEnabled();
  const foe = (await region()).activeBattle.enemySide.team[0].uid;
  // Closing and opening the app meets the same Pokémon.
  await reopen(page);
  await expect(page.locator('[data-pk-safari-act="ball"]')).toBeEnabled();
  expect((await region()).activeBattle.enemySide.team[0].uid).toBe(foe);
  await page.locator('[data-pk-safari-act="run"]').click();
  await expect(act(page, 'search')).toBeVisible();
  // The first slot of the rocky area is a Geodude at every hour.
  await page.evaluate(() => { window.__rand = Math.random; Math.random = () => 0; });
  await act(page, 'search').click();
  await expect(page.locator('[data-pk-safari-act="ball"]')).toBeEnabled();
  await page.locator('[data-pk-safari-act="ball"]').click();
  await expect(act(page, 'search')).toBeVisible();
  await page.evaluate(() => { Math.random = window.__rand; });
  let rs = await region();
  expect(rs.party.map((m) => m.key)).toEqual(['152', '74']);
  expect(rs.safari).toMatchObject({ balls: 29, quest: 1, told: 1, caughtEver: ['74'], caughtKeys: ['74'] });
  await patch({ balls: 1 });
  await act(page, 'search').click();
  await expect(page.locator('[data-pk-safari-act="ball"]')).toBeEnabled();
  await page.evaluate(() => { Math.random = () => 0.999; });
  await page.locator('[data-pk-safari-act="ball"]').click();
  await expect(page.locator('[data-pk-modal="safari-end"]')).toContainText('사파리볼을 모두 썼어요');
  await act(page, 'ok').click();
  rs = await region();
  expect(rs).toMatchObject({ stageId: 'jrt_safari_gate', activeBattle: null, safari: { active: false, games: 1, layout } });
  expect(rs.party).toHaveLength(2);
  expect(errors).toEqual([]);
});

test('화면: 에리어를 바꾸고 블록을 놓으면 저장되고, 새로고침해도 그대로다', async ({ page }) => {
  const { errors, visit, region } = await boot(page);
  await visit({ championCleared: true, badges: Array(8).fill('x'), safari: { layout: data.layouts[0], blocks: {}, quest: 4, questTurns: 0, games: 0, caughtEver: [], caughtKeys: [], packs: 1, told: 4 } });
  await openDesk(page);
  await act(page, 'layout').click();
  await expect(page.locator('[data-pk-modal="safari-layout"] [data-pk-safari-zone]')).toHaveCount(12);
  expect(await page.locator('.pk-sfa-area').evaluateAll((all) => [...new Set(all.map((n) => getComputedStyle(n).borderRadius))])).toEqual(['0px']); // plates of the games, not cards of a web page
  await fits(page, '.pk-modal', 'area-layout');
  await page.locator('[data-pk-safari-cell="0"]').click();
  await page.locator('[data-pk-safari-zone="desert"]').click();
  expect((await region()).safari.layout[0]).toBe('desert');
  await act(page, 'done').click();
  await expect(page.locator('[data-pk-modal="safari"]')).toContainText('사막');
  await act(page, 'blocks').click();
  await expect(page.locator('[data-pk-block]')).toHaveCount(6);
  await expect(page.locator('[data-pk-block-cell]')).toHaveCount(30);
  await page.locator('[data-pk-modal="safari-blocks"] [data-pk-safari-zone="forest"]').click();
  await page.locator('[data-pk-block="tree"]').click();
  for (let i = 0; i < 3; i += 1) await page.locator(`[data-pk-block-cell="${i}"]`).click();
  await page.locator('[data-pk-block="bench"]').click();
  await page.locator('[data-pk-block-cell="8"]').click();
  // Three trees at ×2: the row that asks for four points, and Pikachu's.
  await expect(page.locator('[data-pk-safari-lured="2"]')).toContainText('무우마, 피카츄');
  await expect(page.locator('[data-pk-block-kind="F"]')).toContainText('6점');
  await fits(page, '.pk-modal', 'area-blocks');
  await page.locator('[data-pk-block-cell="8"]').click();
  const blocks = { forest: { cells: Array.from({ length: 30 }, (_, i) => (i < 3 ? 'tree' : null)) } };
  expect((await region()).safari.blocks).toEqual(blocks);
  await reopen(page);
  expect((await region()).safari).toMatchObject({ blocks, layout: ['desert', ...data.layouts[0].slice(1)] });
  // Out in the area the blocks can be changed too, and `모두 치우기` asks once.
  await openDesk(page);
  await act(page, 'enter').click();
  await page.locator('[data-pk-safari-zone="forest"]').click();
  await expect(page.locator('.pk-dialogue-text')).toContainText('블록에 이끌려');
  await act(page, 'blocks').click();
  await act(page, 'clear').click();
  expect((await region()).safari.blocks).toEqual(blocks);
  await act(page, 'clear').click();
  expect((await region()).safari.blocks).toEqual({});
  await act(page, 'done').click();
  await act(page, 'leave').click();
  await act(page, 'leave-yes').click();
  expect((await region()).safari).toMatchObject({ active: false, games: 1, packs: 2 });
  expect(errors).toEqual([]);
});

test('화면: 자료를 받지 못하면 입구에서 알리고, 사파리 안에서는 다시 불러올 수 있다', async ({ page }) => {
  let down = true;
  await page.route(/johto_safari\.json$/, (route) => (down ? route.abort() : route.continue()));
  await openGame(page);
  await patchState(page, async (whole, layout) => {
    const { createEmptyRegionState: empty } = await import('/v2/games/pokemon/engine/state.mjs');
    const { createMon: make } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    whole.currentRegion = 'johto';
    whole.regions.johto = {
      ...empty('johto'), started: true, playerName: '금선', starterKey: '152', stageId: 'jrt_safari_gate', completedStages: ['jrt_safari_gate'],
      stageProgress: { dialogueIdx: 200, afterDialogueIdx: 200 }, party: [make(window.__pkDebug.getDb(), '152', 40)],
      safari: { active: true, zone: 5, balls: 12, stageId: 'jrt_safari_gate', layout, blocks: {}, caughtKeys: [], caughtEver: [], quest: 0, games: 0, packs: 1, told: 0 },
    };
  }, data.layouts[0]);
  await expect(page.locator('.pk-dialogue-text')).toContainText('준비하고 있어요');
  down = false;
  await act(page, 'retry').click();
  await expect(page.locator('.pk-header')).toContainText('바위산에리어');
  expect((await readState(page)).regions.johto.safari).toMatchObject({ balls: 12, layout: data.layouts[0] });
});
