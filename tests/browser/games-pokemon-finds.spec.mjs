/** 떨어진 도구와 숨은 도구: 원작 지도의 자리·개수, 비전기술이 필요한 곳, 길에서 줍기, '도구 찾기' 창의 버튼 하나(다우징머신). */
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { machineCatalog } from '../../public/v2/games/pokemon/engine/machines.mjs';
import { itemSources } from '../../public/v2/games/pokemon/engine/item_sources.mjs';
import { advanceStage, settleBattleWin, travelThroughGate } from '../../public/v2/games/pokemon/engine/story.mjs';
import { trainersLeft } from '../../public/v2/games/pokemon/engine/trainers.mjs';
import * as F from '../../public/v2/games/pokemon/engine/finds.mjs';

/** Opens a place of the board: a button of its own, or an entry of the group that holds it (`마을 시설`, `야외 활동`). */
async function openPlace(page, id) {
  const button = page.locator(`[data-pk-facility="${id}"], [data-pk-hub-holds~="${id}"]`).first();
  await button.click();
  if (await button.getAttribute('data-pk-hub-group')) await page.locator(`.pk-hub-menu [data-pk-facility="${id}"]`).click();
}

const ROOT = new URL('../../public/v2/games/pokemon/', import.meta.url);
const json = (name) => JSON.parse(readFileSync(new URL(`data/${name}.json`, ROOT)));
const db = Object.fromEntries(['pokedex', 'moves', 'items', 'abilities', 'rules', 'world', 'story'].map((k) => [k, json({ world: 'sinnoh_world', story: 'sinnoh_story' }[k] || k)]));
const w = db.world;
const places = Object.entries(w.routeItems);
const save = (extra = {}) => Object.assign(createEmptyRegionState('sinnoh'), { bag: {}, party: [createMon(db, '387', 30)] }, extra);
const of = (id, kind) => w.routeItems[id][kind].map((e) => e.item);

test('원작의 자리: 있는 곳에, 있는 도구가, 저마다 다른 이름표로 놓여 있다', () => {
  const towns = new Set(w.towns.map((t) => t.id));
  const stages = new Map(db.story.stages.map((s) => [s.id, s]));
  const hms = new Set(db.rules.hms.map((h) => h.id));
  const tms = machineCatalog(db);
  const all = places.flatMap(([, p]) => [...p.field, ...p.hidden]);
  expect(all.length).toBeGreaterThan(550);
  expect(new Set(all.map((e) => e.id)).size).toBe(all.length);
  for (const [id, { field, hidden, from = [] }] of places) {
    expect(towns.has(id) || stages.has(id), id).toBe(true);
    for (const f of from) expect(w.routeItems[f] && stages.has(f), `${id} ← ${f}`).toBeTruthy();
    const trainers = stages.get(id)?.trainers?.length || 0;
    for (const e of [...field, ...hidden]) {
      expect(e.item.startsWith('tm-') ? tms.has(e.item.slice(3)) : Boolean(db.items[e.item]), `${id} ${e.item}`).toBe(true);
      expect(e.qty >= 1 && e.labelKo.length > 1, e.id).toBe(true);
      for (const hm of e.hm || []) expect(hms.has(hm), e.id).toBe(true);
    }
    if (trainers) for (const e of field) expect(e.afterTrainerIdx >= 0 && e.afterTrainerIdx < trainers, e.id).toBe(true);
  }
  // Every place that is over hands its items on somewhere.
  const over = ['ch04_galactic_eterna', 'ch10_lake_valor', 'ch10_lake_verity', 'ch12_galactic_cyrus', 'ch12_galactic_hq', 'ev_rotom', 'side_great_marsh', 'pg_snowpoint_temple'];
  const handed = new Set(places.flatMap(([, p]) => p.from || []));
  for (const id of over) expect(handed.has(id), id).toBe(true);
  // A few of Platinum's own.
  expect(of('ch01_route_202', 'field')).toEqual(['potion']);
  expect(of('ch01_route_202', 'hidden')).toEqual(['stardust']);
  expect(of('ch02_route_203', 'field')).toEqual(['repel', 'poke-ball', 'x-defense']);
  expect(of('rt_oreburgh_gate', 'field')).toEqual(['tm-focus-punch', 'earth-plate', 'tm-brick-break', 'tm-flash', 'big-pearl']);
  expect(of('side_floaroma_meadow', 'hidden').filter((s) => s === 'honey')).toHaveLength(6);
  expect(w.routeItems.ch03_windworks_gate.field.find((e) => e.item === 'electirizer').hm).toEqual(['surf']);
  expect(w.routeItems.rt_oreburgh_gate.field.find((e) => e.item === 'tm-flash').hm).toEqual(['rock-smash']);
  expect(w.routeItems.pg_victory_road_marley.field.map((e) => e.item)).toContain('leftovers');
  expect(itemSources(db, 'earth-plate').join()).toContain('무쇠게이트 지하 1층에 떨어져 있어요 · 바위깨기·파도타기·괴력이 있어야 닿아요');
});

test('길: 트레이너를 이길 때마다 줍고, 비전기술이 생기면 못 갔던 곳의 도구를 줍는다. 숨은 도구는 야생을 이겨서는 나오지 않는다', () => {
  const road = 'ch02_route_203';
  const s = db.story.stages.find((x) => x.id === road);
  const rs = save({ stageId: road, stageProgress: { dialogueIdx: 100, rivalDone: true, trainerIdx: 0, wildSteps: 9, wildNeed: 0 } });
  const got = [];
  for (let i = 0; i < s.trainers.length; i++) {
    rs.stageProgress.lastBattle = { stageId: road, kind: 'trainer', trainerIdx: i, outcome: 'win' };
    rs.stageProgress.wildNeed = 0;
    got.push(...(advanceStage(db, rs, 'trainer', { world: w, rng: () => 0.99 }).roadItems || []).map((x) => x.slug));
  }
  expect(got.sort()).toEqual(['poke-ball', 'repel', 'x-defense']);
  expect(F.countFinds(w, rs, road, db)).toMatchObject({ fieldDone: 3, fieldTotal: 3, missing: { field: 0, open: 0 } });
  // The Oreburgh Gate next door is a place of its own, with things of its own.
  const cave = 'rt_oreburgh_gate';
  expect(F.countFinds(w, rs, cave, db)).toMatchObject({ fieldDone: 0, fieldTotal: 5, missing: { field: 5, open: 0 } });
  expect(F.countFinds(w, rs, cave, db).items.find((i) => i.slug === 'big-pearl').lockKo).toBe('바위깨기가 있으면 닿을 수 있어요');
  // Rock Smash learned since: one for each wild win here, then nothing more until the next HM.
  rs.hms = ['rock-smash'];
  expect([0, 1, 2].map(() => F.pickUpPassed(db, w, rs, cave, 5)[0]?.slug)).toEqual(['tm-flash', 'big-pearl', undefined]);
  rs.hms.push('surf', 'strength');
  expect(F.pickUpPassed(db, w, rs, cave, 5)[0].slug).toBe('tm-focus-punch');
  expect(rs.bag).toMatchObject({ 'tm-flash': 1, 'big-pearl': 1, 'tm-focus-punch': 1 });

  // Not yet walked past: nothing.
  expect(F.pickUpPassed(db, w, save(), 'ch01_route_202', 0)).toEqual([]);
  // Hidden ones are looked for: a wild win brings none of them, only the leftovers of a road where all are found, and only to the machine.
  const one = save({ stageId: 'ch01_route_202', bag: { [F.DOWSER]: 1 } });
  expect(F.rollHiddenFind(db, w, one, 'ch01_route_202', () => 0)).toBeNull();
  expect(one.collectedHiddenItems).toEqual([]);
  expect(F.lookAround(db, w, one, 'ch01_route_202', 0)).toMatchObject({ slug: 'stardust', labelKo: '202번도로', hidden: true, bonus: false });
  expect(F.rollHiddenFind(db, w, one, 'ch01_route_202', () => 0)).toMatchObject({ bonus: true });
  expect(F.rollHiddenFind(db, w, one, 'ch01_route_202', () => 0.35)).toBeNull();
  delete one.bag[F.DOWSER];
  expect(F.rollHiddenFind(db, w, one, 'ch01_route_202', () => 0)).toBeNull();
});

test('지진과 화염방사: 그곳의 트레이너를 모두 이겨야 얻고, 마지막 한 명을 이기는 순간 받는다', () => {
  for (const [id, slug] of [['ch05_wayward_cave', 'tm-earthquake'], ['rt_fuego_ironworks', 'tm-flamethrower']]) {
    const place = db.story.stages.find((x) => x.id === id);
    const extras = place.extraTrainers;
    const tm = (rs) => F.countFinds(w, rs, id, db).items.find((x) => x.slug === slug);
    const near = (rs) => F.inReach(w, rs, id, Infinity, db).lying.some((x) => x.item === slug);
    // Past the place in an older save, some of its people left behind: still not there.
    const over = save({ stageId: id, completedStages: [id], stageProgress: { dialogueIdx: 100, afterDialogueIdx: 100, trainerIdx: 100, wildSteps: 9 } });
    expect(trainersLeft(db, over, id), id).toBe(extras.length);
    expect([tm(over).lockKo, near(over)], id).toEqual(['트레이너를 모두 이기면 얻을 수 있어요', false]);
    while (F.lookAround(db, w, over, id)); // everything else there
    while (F.pickUpPassed(db, w, over, id, 99).length);
    expect(over.bag[slug], id).toBeUndefined();
    const won = extras.map((t) => settleBattleWin(db, over, { meet: { id: t.id, first: true, tier: 0 }, enemyTrainer: t }, { world: w }).roadItems.map((x) => x.slug));
    expect(won, id).toEqual([...extras.slice(1).map(() => []), [slug]]);
    expect([over.bag[slug], tm(over).collected], id).toEqual([1, true]);

    // On the way through for the first time: the story's own come first, then the others.
    const rs = save({ stageId: id, stageProgress: { dialogueIdx: 100, trainerIdx: 0, wildSteps: 9, wildNeed: 0 } });
    const own = place.trainers || [];
    own.forEach((t, i) => {
      rs.stageProgress.lastBattle = { stageId: id, kind: 'trainer', trainerIdx: i, outcome: 'win' };
      rs.stageProgress.wildNeed = 0;
      delete rs.stageProgress.afterScene;
      advanceStage(db, rs, 'trainer', { world: w, rng: () => 0.99 });
      expect(rs.bag[slug], `${id} ${t.id}`).toBeUndefined();
    });
    expect(trainersLeft(db, rs, id), id).toBe(extras.length);
    extras.forEach((t, i) => {
      delete rs.stageProgress.afterScene;
      rs.stageProgress.wildNeed = 0;
      settleBattleWin(db, rs, { meet: { id: t.id, first: true, tier: 0 }, enemyTrainer: t }, { world: w });
      expect(rs.bag[slug], `${id} ${t.id}`).toBe(i === extras.length - 1 ? 1 : undefined);
    });
  }
});

test('마을: 둘러보면 하나씩 나오고, 다녀온 아지트에 남은 도구도 여기서 찾는다', () => {
  const rs = save();
  const search = () => {
    const found = [];
    for (let it = F.lookAround(db, w, rs, 'eterna'); it; it = F.lookAround(db, w, rs, 'eterna')) found.push(it.slug);
    return found;
  };
  // What lies about is seen, what is hidden takes the machine.
  const lying = search();
  expect(lying.length).toBeGreaterThan(0);
  expect(F.inReach(w, rs, 'eterna').lying).toEqual([]);
  expect(F.inReach(w, rs, 'eterna').hidden).toHaveLength(4 - lying.length);
  expect(rs.dowsing).toBeNull();
  rs.stageId = 'ch04_eterna_gym';
  rs.bag[F.DOWSER] = 1;
  expect([...lying, ...search()]).toEqual(['super-potion', 'draco-plate', 'super-potion', 'great-ball']);
  expect(rs.dowsing).toBe('eterna');
  expect(F.countFinds(w, rs, 'eterna', db).missing).toMatchObject({ total: 2, open: 0 });
  rs.hms = ['cut'];
  expect(F.lookAround(db, w, rs, 'eterna').slug).toBe('tm-thief');
  rs.completedStages = ['ch04_galactic_eterna'];
  expect(F.countFinds(w, rs, 'eterna', db).missing.open).toBe(5);
  // The same ids: what was picked up inside does not lie there twice.
  const inside = save({ stageId: 'ch04_galactic_eterna' });
  expect(F.collectTrainerFinds(db, w, inside, 'ch04_galactic_eterna', 1)).toHaveLength(5);
  inside.completedStages = ['ch04_galactic_eterna'];
  expect(F.countFinds(w, inside, 'eterna', db).missing.open).toBe(4);
});

test('다우징머신: 쓴 곳을 떠날 때까지만 기억한다', () => {
  const rs = save({ bag: { [F.DOWSER]: 1 }, stageId: 'ch04_eterna_gym', dowsing: 'eterna' });
  expect(F.dowsingAt(w, rs, 'eterna')).toBe(true);
  expect(F.dowsingAt(w, rs, 'ch04_eterna_gym')).toBe(true); // the same town
  expect(F.dowsingAt(w, rs, 'ch05_cycling_road')).toBe(false);
  F.dropDowsingElsewhere(w, rs);
  expect(rs.dowsing).toBe('eterna');
  Object.assign(rs, { completedStages: db.story.stages.slice(0, db.story.stages.findIndex((s) => s.id === 'ch05_cycling_road')).map((s) => s.id),
    stageProgress: { ...rs.stageProgress, dialogueIdx: 100, trainerIdx: 100, bossDone: true, rivalDone: true, afterDialogueIdx: 100, rewardClaimed: true } });
  expect(travelThroughGate(db, w, rs, 'ch05_cycling_road')).toMatchObject({ ok: true });
  expect(rs.dowsing).toBeNull();
  // Flown away: the town landed in counts, not the stage left behind.
  Object.assign(rs, { stageId: 'ch04_eterna_gym', dowsing: 'eterna', currentFlyId: 'JUBILIFE_CITY' });
  F.dropDowsingElsewhere(w, rs);
  expect(rs.dowsing).toBeNull();
  // The save keeps it, and drops nonsense.
  expect(normalizeRegionState(save({ dowsing: 'eterna' })).dowsing).toBe('eterna');
  for (const bad of [undefined, 3, {}, true, '']) expect(normalizeRegionState(save({ dowsing: bad })).dowsing).toBeNull();
});

test('이야기에 꼭 필요한 도구는 다우징머신이 없어도 나온다', () => {
  for (const [id, quest] of Object.entries(w.questItems)) {
    const rs = save({ stageId: id, completedStages: [quest.afterStage].filter(Boolean) });
    expect(F.rollHiddenFind(db, w, rs, id, () => 0), id).toMatchObject({ slug: quest.item, quest: true });
    expect(rs.bag[quest.item], id).toBe(1);
    expect(F.rollHiddenFind(db, w, rs, id, () => 0), id).toBeNull();
  }
});

const PORT = process.env.PK_PORT || 4173;
const base = `http://127.0.0.1:${PORT}`;
async function open(page, state, points = 500, admin = false) {
  await page.goto(`${base}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async ([state, points, admin]) => {
    window.__paid = [];
    window.__left = points;
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    await mount(document.querySelector('.game-host'), { user: { isAdmin: admin }, store: { key: 'dc-game:pokemon:finds', set() {} }, points: {
      balance: () => window.__left,
      spend: async (n, why) => {
        await new Promise((r) => { setTimeout(r, 60); });
        if (window.__left < n) return false;
        window.__left -= n;
        window.__paid.push([n, why]);
        return true;
      },
    } });
    const d = window.__pkDebug;
    const s = d.getState();
    const ids = d.getDb().story.stages.map((x) => x.id);
    s.currentRegion = 'sinnoh';
    if (admin) s.devMode = true;
    Object.assign(s.regions.sinnoh, {
      started: true, playerName: '가나다', starterKey: '387', starterSlug: 'turtwig', completedStages: ids.slice(0, ids.indexOf(state.stageId) + (state.cleared ? 1 : 0)),
      bag: {}, collectedItems: [], collectedHiddenItems: [], dowsing: null, party: [createMon(d.getDb(), '387', 30)],
    }, state);
    await d.setState(s);
  }, [state, points, admin]);
}
const paid = (page) => page.evaluate(() => window.__paid.map(([n]) => n));
const region = (page) => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
const parts = (page) => {
  const win = page.locator('[data-pk-modal="finds"]');
  return { win, look: win.locator('[data-pk-finds="look"]'), note: win.locator('.pk-fnd-note'), rows: win.locator('.pk-road-item.is-got') };
};
const ETERNA = { stageId: 'ch04_eterna_gym', cleared: true, hms: ['rock-smash', 'cut'], stageProgress: { dialogueIdx: 100, trainerIdx: 2, bossDone: true, afterDialogueIdx: 100 } };

for (const [width, height] of [[1280, 800], [420, 800], [320, 640]]) {
  test(`도구 찾기 창 ${width}px: 버튼 하나로 떨어진 것도 숨은 것도 1 P에 하나씩 찾고, 길에서는 찾은 것을 본다`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const { win, look, note, rows } = parts(page);
    const shot = (name) => (process.env.PK_SHOTS_DIR ? page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/finds-${name}-${width}.png` }) : null);
    const lying = w.routeItems.eterna.field.length; // Cut is known, so the one behind the tree too
    await open(page, { ...ETERNA, bag: { 'dowsing-machine': 1 } });
    await openPlace(page, 'finds');
    await expect(rows).toHaveCount(0);
    await expect(look).toHaveText('다우징머신으로 찾는다1 P');
    await expect(look.locator('img')).toHaveCount(1);
    await expect(win.getByRole('switch')).toHaveCount(0);
    await expect(note).toHaveCount(0);
    await shot('town');
    const tall = async () => (await win.locator('.pk-fnd').first().boundingBox()).height;
    const was = await tall();
    let n = 0;
    while (await look.isEnabled()) {
      if (n === lying) {
        await expect(win).toContainText('다우징머신이 또 반응한다!');
        await shot('hidden');
      }
      await look.click();
      n += 1;
      await expect(rows).toHaveCount(n);
      if (await look.isEnabled()) await expect(look).toBeFocused();
      expect(Math.abs(await tall() - was), `${was} → ${await tall()}`).toBeLessThanOrEqual(1);
    }
    // One point for each, and none once there is nothing more.
    expect(n).toBeGreaterThan(lying);
    expect(await paid(page)).toEqual(Array(n).fill(1));
    expect((await region(page)).collectedHiddenItems).toHaveLength(n - lying);
    await expect(win.locator('[data-pk-road-item="tm-thief"]')).toContainText('기술머신 「도둑질」');
    expect(await win.locator('img').evaluateAll((l) => l.filter((i) => i.complete && !i.naturalWidth).map((i) => i.src))).toEqual([]);
    await expect(win.locator('.pk-fnd-place small')).toHaveText('1개는 파도타기가 있으면 닿을 수 있어요');
    expect(await win.evaluate((x) => x.scrollWidth - x.clientWidth)).toBeLessThanOrEqual(0);
    expect((await look.boundingBox()).height).toBeGreaterThanOrEqual(40);
    await shot('done');
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-pk-facility="finds"], [data-pk-hub-holds~="finds"]').first()).toBeVisible();

    await open(page, { stageId: 'ch07_route_214', cleared: true, hms: ['rock-smash', 'cut', 'surf'], stageProgress: { dialogueIdx: 100, trainerIdx: 4, afterDialogueIdx: 100 }, collectedItems: ['route_214_f2', 'route_214_f3', 'route_214_f4', 'route_214_f5'], collectedHiddenItems: ['route_214_h1', 'route_214_h2', 'route_214_h3'] });
    await expect(page.locator('.pk-road-collect')).toHaveText(/^도구 찾기\s*7\/\d+$/);
    await expect(page.locator('.pk-ctrl-road .pk-road-item')).toHaveCount(0); // three buttons fill the line
    expect(await page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight])).toEqual([0, 0]);
    await shot('road');
    await page.locator('.pk-road-collect').click();
    await expect(win.locator('[data-pk-finds-place="214번도로"] .pk-road-item.is-got')).toHaveCount(7);
    await expect(look).toBeEnabled(); // what was passed by on the way still lies there
    await expect(look).toHaveText('주위를 살펴본다1 P');
    await expect(note).toContainText('207번도로');
    expect(await paid(page)).toEqual([]);
    await shot('list');
  });
}

test('포인트: 모자라면 아무 일도 없고, 두 번 눌러도 한 번만 내고, 개발자 모드는 무료다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { win, look, rows } = parts(page);
  await open(page, { ...ETERNA, bag: { 'dowsing-machine': 1 } }, 1);
  await openPlace(page, 'finds');
  await look.evaluate((b) => { b.click(); b.click(); b.click(); });
  await expect(rows).toHaveCount(1);
  await page.waitForTimeout(200);
  expect(await paid(page)).toEqual([1]);
  await look.click();
  await expect(win).toContainText('학습 포인트 1 P가 있어야 해요');
  await expect(rows).toHaveCount(1);
  expect(await paid(page)).toEqual([1]);
  expect((await region(page)).collectedItems).toHaveLength(1);

  await open(page, { ...ETERNA, devMode: true }, 0, true);
  await openPlace(page, 'finds');
  await expect(look).toContainText('무료');
  await look.click();
  await expect(rows).toHaveCount(1);
  expect(await paid(page)).toEqual([]);
});

test('다우징머신이 없으면 누구에게 받는지 말하고, 숨은 도구는 찾을 수 없다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { win, look, note } = parts(page);
  await open(page, { ...ETERNA, bag: {}, stageId: 'ch04_eterna_gym', hms: [] });
  await openPlace(page, 'finds');
  await expect(look).toHaveText('주위를 살펴본다1 P');
  await expect(note).toHaveText(/207번도로에서 .+에게 다우징머신을 받으면 숨은 도구도 찾을 수 있어요/);
  while (await look.isEnabled()) {
    const had = (await paid(page)).length;
    await look.click();
    await expect.poll(async () => (await paid(page)).length).toBe(had + 1);
    await page.waitForTimeout(50);
  }
  expect((await region(page)).collectedHiddenItems).toEqual([]);
  if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/finds-none-390.png` });
  await expect(win).toContainText('눈에 띄는 것은 없다');
});

test('길에서도 다우징머신으로 숨은 도구를 찾는다: 1 P에 하나', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const { look, rows } = parts(page);
  await open(page, { stageId: 'ch07_route_214', cleared: true, hms: ['rock-smash', 'cut', 'surf'], bag: { 'dowsing-machine': 1 }, stageProgress: { dialogueIdx: 100, trainerIdx: 4, afterDialogueIdx: 100 },
    collectedItems: w.routeItems.ch07_route_214.field.map((e) => e.id) });
  await page.locator('.pk-road-collect').click();
  const had = await rows.count();
  await look.click();
  await expect(rows).toHaveCount(had + 1);
  if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/finds-roadon-1280.png` });
  const rs = await region(page);
  expect(rs.collectedHiddenItems).toHaveLength(1);
  expect(rs.dowsing).toBe('ch07_route_214');
  expect(await paid(page)).toEqual([1]);
});

test('가진 포인트는 머리줄처럼 쉼표를 찍어 보여 준다', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const { win } = parts(page);
  for (const [points, text] of [[1279, '1,279 P'], [999999, '999,999 P']]) {
    await open(page, { ...ETERNA, bag: { 'dowsing-machine': 1 } }, points);
    await openPlace(page, 'finds');
    await expect(win.locator('.pk-fx-coin')).toHaveText(text);
    expect(await win.evaluate((x) => x.scrollWidth - x.clientWidth)).toBeLessThanOrEqual(0);
  }
});
