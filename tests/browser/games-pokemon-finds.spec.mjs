/** 떨어진 도구와 숨은 도구: 원작 지도의 자리·개수, 비전기술이 필요한 곳, 길에서 줍기, 마을의 '도구 찾기' 창. */
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { createEmptyRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { machineCatalog } from '../../public/v2/games/pokemon/engine/machines.mjs';
import { itemSources } from '../../public/v2/games/pokemon/engine/item_sources.mjs';
import { advanceStage } from '../../public/v2/games/pokemon/engine/story.mjs';
import * as F from '../../public/v2/games/pokemon/engine/finds.mjs';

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
  expect(of('ch02_route_203', 'field')).toEqual(expect.arrayContaining(['repel', 'poke-ball', 'x-defense', 'tm-focus-punch', 'earth-plate', 'tm-brick-break', 'tm-flash', 'big-pearl']));
  expect(of('side_floaroma_meadow', 'hidden').filter((s) => s === 'honey')).toHaveLength(6);
  expect(w.routeItems.ch03_windworks_gate.field.find((e) => e.item === 'electirizer').hm).toEqual(['surf']);
  expect(w.routeItems.ch02_route_203.field.find((e) => e.item === 'tm-flash').hm).toEqual(['rock-smash']);
  expect(w.routeItems.pg_victory_road_marley.field.map((e) => e.item)).toContain('leftovers');
  expect(itemSources(db, 'earth-plate').join()).toContain('무쇠게이트 지하 1층에 떨어져 있어요 · 바위깨기·파도타기·괴력이 있어야 닿아요');
});

test('길: 트레이너를 이길 때마다 줍고, 비전기술이 생기면 못 갔던 곳의 도구를, 야생을 이기면 숨은 도구를 찾는다', () => {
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
  expect(F.countFinds(w, rs, road, db)).toMatchObject({ fieldDone: 3, fieldTotal: 8, missing: { field: 5, open: 0 } });
  expect(F.countFinds(w, rs, road, db).items.find((i) => i.slug === 'big-pearl').lockKo).toBe('바위깨기가 있으면 닿을 수 있어요');
  // Rock Smash learned since: one for each wild win here, then nothing more until the next HM.
  rs.hms = ['rock-smash'];
  expect([0, 1, 2].map(() => F.pickUpPassed(db, w, rs, road, 5)[0]?.slug)).toEqual(['tm-flash', 'big-pearl', undefined]);
  rs.hms.push('surf', 'strength');
  expect(F.pickUpPassed(db, w, rs, road, 5)[0].slug).toBe('tm-focus-punch');
  expect(rs.bag).toMatchObject({ 'tm-flash': 1, 'big-pearl': 1, 'tm-focus-punch': 1 });

  // Not yet walked past: nothing. The more is hidden, the sooner some of it is found; at last the leftovers.
  expect(F.pickUpPassed(db, w, save(), 'ch01_route_202', 0)).toEqual([]);
  const deep = save({ hms: db.rules.hms.map((h) => h.id) });
  expect(F.rollHiddenFind(db, w, save(), 'ch01_route_202', () => 0.35)).toBeNull();
  expect(F.rollHiddenFind(db, w, deep, 'ch13_mt_coronet_climb', () => 0.35)).toMatchObject({ hidden: true, bonus: false });
  const one = save();
  expect(F.rollHiddenFind(db, w, one, 'ch01_route_202', () => 0)).toMatchObject({ slug: 'stardust', labelKo: '202번도로' });
  expect(F.rollHiddenFind(db, w, one, 'ch01_route_202', () => 0)).toMatchObject({ bonus: true });
});

test('마을: 둘러보면 하나씩 나오고, 다녀온 아지트에 남은 도구도 여기서 찾는다', () => {
  const rs = save();
  const found = [];
  for (let it = F.lookAround(db, w, rs, 'eterna'); it; it = F.lookAround(db, w, rs, 'eterna')) found.push(it.slug);
  expect(found).toEqual(['super-potion', 'draco-plate', 'super-potion', 'great-ball']);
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

const PORT = process.env.PK_PORT || 4173;
const base = `http://127.0.0.1:${PORT}`;
async function open(page, state) {
  await page.goto(`${base}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async (state) => {
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    await mount(document.querySelector('.game-host'), { store: { key: 'dc-game:pokemon:finds', set() {} }, points: { balance: () => 500, spend: () => true } });
    const d = window.__pkDebug;
    const s = d.getState();
    const ids = d.getDb().story.stages.map((x) => x.id);
    s.currentRegion = 'sinnoh';
    Object.assign(s.regions.sinnoh, {
      started: true, playerName: '가나다', starterKey: '387', starterSlug: 'turtwig', completedStages: ids.slice(0, ids.indexOf(state.stageId) + (state.cleared ? 1 : 0)),
      bag: {}, party: [createMon(d.getDb(), '387', 30)],
    }, state);
    await d.setState(s);
  }, state);
}

for (const [width, height] of [[1280, 800], [420, 800], [320, 640]]) {
  test(`도구 찾기 창 ${width}px: 마을에서 둘러보고, 길에서는 찾은 것을 본다`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page, { stageId: 'ch04_eterna_gym', cleared: true, hms: ['rock-smash', 'cut'], stageProgress: { dialogueIdx: 100, trainerIdx: 2, bossDone: true, afterDialogueIdx: 100 } });
    await page.locator('[data-pk-facility="finds"]').click();
    const win = page.locator('[data-pk-modal="finds"]');
    const look = win.locator('[data-pk-finds="look"]');
    await expect(win.locator('.pk-road-item.is-got')).toHaveCount(0);
    await look.click();
    await expect(win.locator('[data-pk-found="super-potion"]')).toContainText('좋은상처약을 찾았다!');
    await expect(win.locator('.pk-road-item.is-got')).toHaveCount(1);
    for (let i = 0; i < 4; i++) await look.click();
    await expect(look).toHaveCount(0);
    await expect(win.locator('[data-pk-road-item="tm-thief"]')).toContainText('기술머신 「도둑질」');
    expect(await win.locator('img').evaluateAll((l) => l.filter((i) => i.complete && !i.naturalWidth).map((i) => i.src))).toEqual([]);
    await expect(win.locator('.pk-fnd-place small')).toHaveText('1개는 파도타기가 있으면 닿을 수 있어요');
    expect(await win.evaluate((n) => n.scrollWidth - n.clientWidth)).toBeLessThanOrEqual(0);
    if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/finds-town-${width}.png` });
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-pk-facility="finds"]')).toContainText('파도타기가 있으면');

    await open(page, { stageId: 'ch07_route_214_213', cleared: true, hms: ['rock-smash', 'cut', 'surf'], stageProgress: { dialogueIdx: 100, trainerIdx: 6, afterDialogueIdx: 100 }, collectedItems: ['route_214_f2', 'route_214_f3', 'route_214_f4', 'route_214_f5'], collectedHiddenItems: ['route_214_h1', 'route_214_h2', 'route_214_h3'] });
    await expect(page.locator('.pk-road-collect')).toHaveText(/^찾은 도구 7\/\d+$/);
    // Wide: the last two of each kind found. Narrow: only what is still there.
    await expect(page.locator('.pk-ctrl-road .pk-road-item.is-got').filter({ visible: true })).toHaveCount(width > 1000 ? 4 : 0);
    await expect(page.locator('.pk-ctrl-road .pk-road-item.is-missing').filter({ visible: true })).toHaveCount(2);
    expect(await page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight])).toEqual([0, 0]);
    if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/finds-road-${width}.png` });
    await page.locator('.pk-road-collect').click();
    await expect(win.locator('[data-pk-finds-place="214번도로"] .pk-road-item.is-got')).toHaveCount(7);
    await expect(win.locator('[data-pk-finds="look"]')).toHaveCount(0);
    if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/finds-list-${width}.png` });
  });
}
