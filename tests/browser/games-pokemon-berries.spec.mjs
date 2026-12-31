/** 열매 밭: 플라티나의 부드러운 흙 118곳. 자리·처음 열매·성장·비료·저장과 창. */
import { test, expect } from '@playwright/test';
import { takeGift } from './games-kit.mjs';
import { existsSync, readFileSync } from 'node:fs';
import * as B from '../../public/v2/games/pokemon/engine/berries.mjs';
import { itemSources } from '../../public/v2/games/pokemon/engine/item_sources.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { personState } from '../../public/v2/games/pokemon/engine/people.mjs';
import {
  createEmptyRegionState, createEmptySave, disableDevMode, enableDevMode, normalizeRegionState,
} from '../../public/v2/games/pokemon/engine/state.mjs';

/** Opens a place of the board: a button of its own, or an entry of the group that holds it (`마을 시설`, `야외 활동`). */
async function openPlace(page, id) {
  const button = page.locator(`[data-pk-facility="${id}"], [data-pk-hub-holds~="${id}"]`).first();
  await button.click();
  if (await button.getAttribute('data-pk-hub-group')) await page.locator(`.pk-hub-menu [data-pk-facility="${id}"]`).click();
}

const ROOT = new URL('../../public/v2/games/pokemon/', import.meta.url);
const json = (name) => JSON.parse(readFileSync(new URL(`data/${name}.json`, ROOT)));
const db = Object.fromEntries(['pokedex', 'moves', 'items', 'abilities', 'rules', 'world', 'story'].map((k) => [k, json({ world: 'sinnoh_world', story: 'sinnoh_story' }[k] || k)]));
const fields = db.world.berryFields;
const T0 = Date.UTC(2026, 11, 24);
const at = (hours) => T0 + hours * 3600000;
const save = (bag = {}, extra = {}) => Object.assign(createEmptyRegionState('sinnoh'), { bag, hms: db.rules.hms.map((h) => h.id), ...extra });
const soil = (rs, no, hours) => {
  const field = fields.find((f) => f.soils.some(([n]) => n === no));
  return B.fieldsAt(db, rs, field.at, at(hours)).flatMap((f) => f.soils).find((s) => s.no === no);
};
/** Bare soil 0 with `slug` planted at hour 0. */
function planted(slug, mulch = null) {
  const rs = save({ [slug]: 1, sprayduck: 1, ...(mulch ? { [mulch]: 1 } : {}) });
  B.harvest(db, rs, [0], at(0));
  if (mulch) expect(B.spreadMulch(db, rs, [0], mulch, at(0))).toBe(1);
  expect(B.plant(db, rs, [0], slug, at(0))).toBe(1);
  return rs;
}

// The first berry of each soil in the original's order (berry_init.h).
const FIRST = 'oran1 cheri1 chesto1 pecha1 oran1 pecha1 razz2 bluk2 cheri1 oran2 sitrus1 wepear2 wepear2 kelpsy1 cheri1 pecha1 oran1 oran1 rawst1 rawst1 razz1 razz1 cheri1 oran1 oran1 bluk1 nanab2 razz2 bluk2 pinap2 leppa1 chesto1 razz1 razz1 persim1 nanab1 nanab1 figy1 aspear1 aspear1 razz1 pinap1 sitrus1 chesto1 wiki1 aguav1 pecha1 aspear1 iapapa1 grepa1 sitrus1 aspear1 tamato1 lum1 pecha1 pinap1 pinap1 pinap1 persim1 persim1 nanab1 nanab1 aguav1 iapapa1 rawst1 rawst1 cheri1 sitrus1 chesto1 pomeg1 pecha2 bluk2 wiki1 mago1 rawst1 persim1 figy1 pinap2 leppa1 pecha1 mago1 hondew1 wiki2 mago2 aguav2 qualot1 sitrus2 bluk3 nanab3 wepear3 pomeg1 pomeg1 hondew2 hondew2 kelpsy1 kelpsy1 tamato1 tamato1 qualot1 qualot1 pomeg1 pomeg1 hondew1 hondew1 tamato1 tamato1 grepa1 grepa1 qualot1 qualot1 lum1 leppa1 qualot2 grepa2 kelpsy2 kelpsy2 grepa1 grepa1'.split(' ');

test('흙 118곳이 원작의 처음 열매로 한 번씩 있고, 모두 갈 수 있는 곳에 있다', () => {
  const soils = fields.flatMap((f) => f.soils).sort((a, b) => a[0] - b[0]);
  expect(soils.map(([no]) => no)).toEqual(FIRST.map((_, i) => i));
  expect(soils.map(([, slug, n]) => slug.replace('-berry', '') + n)).toEqual(FIRST);
  expect(new Set(fields.map((f) => f.placeKo)).size).toBe(30);
  const towns = new Set(db.world.towns.map((t) => t.id));
  const stages = new Set(db.story.stages.map((s) => s.id));
  for (const f of fields) {
    expect(towns.has(f.at) || stages.has(f.at), f.at).toBe(true);
    for (const hm of f.hm || []) expect(db.rules.hms.some((h) => h.id === hm), hm).toBe(true);
  }
  for (const slug of [B.SPRAYDUCK, ...B.MULCHES.filter(Boolean)]) expect(existsSync(new URL(`assets/${db.items[slug].icon}`, ROOT)), slug).toBe(true);
});

test('심은 열매는 원작 시간에 다섯 단계로 자라고, 바싹 마른 시간만큼 덜 열린다', () => {
  const rs = planted('cheri-berry'); // 3 hours a stage, 15 of moisture an hour
  expect(rs.bag['cheri-berry']).toBeUndefined();
  expect([0, 2.9, 3, 6, 9, 11.9, 12].map((h) => soil(rs, 0, h).stage)).toEqual([1, 1, 2, 3, 4, 4, 5]);
  expect([0, 1, 4, 6, 7].map((h) => soil(rs, 0, h).moisture)).toEqual([100, 85, 40, 10, 0]);
  expect([0, 4, 7].map((h) => B.soilState(soil(rs, 0, h)))).toEqual(['moist', 'dry', 'dust']);
  expect(B.minutesToFruit(db, soil(rs, 0, 4))).toBe(8 * 60);
  expect(soil(rs, 0, 12).count).toBe(2); // never watered: at least two

  const once = planted('cheri-berry');
  expect(B.water(db, once, [0], at(6))).toBe(1);
  expect(soil(once, 0, 12).count).toBe(5);
  const late = planted('cheri-berry');
  B.water(db, late, [0], at(8)); // one hour too late
  expect(soil(late, 0, 12).count).toBe(4);
  const thirsty = planted('wepear-berry'); // ten berries at best
  for (const h of [2, 4, 6]) B.water(db, thirsty, [0], at(h));
  expect(soil(thirsty, 0, 8).count).toBe(10);
  expect(B.water(db, thirsty, [0], at(8))).toBe(0); // fruit does not dry
  delete thirsty.bag.sprayduck;
  expect(B.water(db, thirsty, [0], at(20))).toBe(0);
});

test('따지 않은 열매는 네 단계 동안 달려 있다가 다시 돋고, 열 번이면 나무가 없어진다', () => {
  const rs = planted('cheri-berry');
  expect([12, 23.9, 24, 33, 45].map((h) => soil(rs, 0, h).stage)).toEqual([5, 5, 2, 5, 2]);
  expect([212.9, 213].map((h) => soil(rs, 0, h).stage)).toEqual([5, 0]);
  expect(soil(rs, 0, 24 * 365 * 20)).toMatchObject({ stage: 0, berry: null, mulch: 0 });
});

test('비료 네 가지: 빈 흙에만 뿌리고, 시간·물기·달린 시간·다시 돋는 횟수를 바꾼다', () => {
  const growth = planted('cheri-berry', 'growth-mulch');
  expect([8.9, 9].map((h) => soil(growth, 0, h).stage)).toEqual([4, 5]);
  expect(soil(growth, 0, 1).moisture).toBe(78);
  const damp = planted('cheri-berry', 'damp-mulch');
  expect([17.9, 18].map((h) => soil(damp, 0, h).stage)).toEqual([4, 5]);
  expect(soil(damp, 0, 1).moisture).toBe(93);
  const stable = planted('cheri-berry', 'stable-mulch');
  expect([29.9, 30].map((h) => soil(stable, 0, h).stage)).toEqual([5, 2]);
  const gooey = planted('cheri-berry', 'gooey-mulch');
  expect([317.9, 318].map((h) => soil(gooey, 0, h).stage)).toEqual([5, 0]);

  const rs = save({ 'growth-mulch': 2, 'damp-mulch': 1, 'oran-berry': 1 });
  expect(B.spreadMulch(db, rs, [0], 'growth-mulch', at(0))).toBe(0); // a tree stands there
  B.harvest(db, rs, [0], at(0));
  expect(B.spreadMulch(db, rs, [0], 'growth-mulch', at(0))).toBe(1);
  expect(B.spreadMulch(db, rs, [0], 'damp-mulch', at(0))).toBe(0); // already spread
  expect(rs.bag).toMatchObject({ 'growth-mulch': 1, 'damp-mulch': 1 });
  expect(rs.berries.soils[0]).toBe(1);
  B.plant(db, rs, [0], 'oran-berry', at(0));
  B.harvest(db, rs, [0], at(12));
  expect(soil(rs, 0, 12).mulch).toBe(0); // gone with the tree
});

test('나눠서 흐른 시간은 한 번에 흐른 시간과 같다', () => {
  for (const slug of ['cheri-berry', 'wepear-berry', 'tamato-berry', 'starf-berry']) {
    let step = { ...soil(planted(slug), 0, 0) };
    const first = step;
    let minutes = 0;
    for (let i = 1; minutes < 60 * 24 * 40; i += 1) {
      const m = (i * 37) % 211;
      minutes += m;
      step = B.growSoil(db, step, m);
      expect(step, `${slug} ${minutes}`).toEqual(B.growSoil(db, first, minutes));
    }
  }
});

test('밭은 처음 온 때부터 자라고, 비전기술이 있어야 닿는 밭은 닿은 때부터 자란다', () => {
  const rs = save({}, { hms: [] });
  expect(soil(rs, 51, 500)).toMatchObject({ stage: 5, count: 1 });
  expect(B.visitFields(db, rs, 'rt_route_212_north', at(0))).toBe(true);
  expect(B.visitFields(db, rs, 'rt_route_212_north', at(1))).toBe(false);
  expect(rs.berries).toEqual({ seen: { 51: at(0) / 60000 }, soils: {} });
  expect([11.9, 12].map((h) => soil(rs, 51, h).stage)).toEqual([5, 2]);
  const locked = B.fieldsAt(db, rs, 'rt_route_212_north', at(0)).find((f) => f.id === 53);
  expect(locked).toMatchObject({ soils: [], size: 2, lockKo: '파도타기가 있으면 닿을 수 있어요' });
  expect(B.harvest(db, rs, [53], at(0))).toEqual({ got: [], full: false });
  rs.hms = ['surf'];
  expect(B.visitFields(db, rs, 'rt_route_212_north', at(90))).toBe(true);
  expect(rs.berries.seen[53]).toBe(at(90) / 60000);
  expect(soil(rs, 53, 91).stage).toBe(5);
  // The two halves of Route 205 and the ironworks across the water each have their own field.
  expect(['rt_route_205', 'rt_route_205_north', 'rt_fuego_ironworks'].map((id) => B.fieldsAt(db, rs, id, at(0)).map((f) => f.id))).toEqual([[2], [14], [10]]);
  expect(B.visitFields(db, rs, 'twinleaf', at(0))).toBe(false);
});

test('열매를 따면 가방에 들어가고 흙이 비며, 가방이 가득하면 나무에 남는다', () => {
  const rs = save({ 'razz-berry': 998, 'oran-berry': 2 });
  expect(B.harvest(db, rs, [6, 7, 8, 9], at(0))).toEqual({ got: [{ slug: 'bluk-berry', qty: 2 }, { slug: 'cheri-berry', qty: 1 }, { slug: 'oran-berry', qty: 2 }], full: true });
  expect(rs.bag).toEqual({ 'razz-berry': 998, 'bluk-berry': 2, 'cheri-berry': 1, 'oran-berry': 4 });
  expect([6, 7, 8, 9].map((no) => soil(rs, no, 0).stage)).toEqual([5, 0, 0, 0]);
  expect(B.plant(db, rs, [6, 7, 8, 9], 'bluk-berry', at(0))).toBe(2); // only two in the Bag
  expect(rs.bag['bluk-berry']).toBeUndefined();
  expect(B.plant(db, rs, [9], 'potion', at(0))).toBe(0);
  rs.bag['red-apricorn'] = 1; // shares the pocket, but it is no berry
  expect([B.plant(db, rs, [9], 'red-apricorn', at(0)), rs.bag['red-apricorn']]).toEqual([0, 1]);
  expect(B.plant(db, rs, [9], 'starf-berry', at(0))).toBe(0);
});

test('저장: 옛 저장·망가진 값·뒤로 간 시계도 열리고, 모든 흙을 바꿔도 7KB를 넘지 않는다', () => {
  const old = save();
  delete old.berries;
  expect(normalizeRegionState(old).berries).toEqual({ seen: {}, soils: {} });
  const row = [149, 1, 180, 0, 0, 0, 100, 5, 0, 1000];
  const broken = { seen: { 0: 5, 2: -1, 3: '9', x: 1, length: 4 }, soils: { 0: row, 1: 4, 2: 5, 3: [1, 2], 4: row.with(1, 9), 5: row.with(2, NaN), 6: null, 7: 'length' } };
  expect(B.normalizeBerries(broken)).toEqual({ seen: { 0: 5 }, soils: { 0: row, 1: 4 } });
  for (const bad of [null, 3, 'x', [], { seen: [], soils: 'a' }]) expect(B.normalizeBerries(bad)).toEqual({ seen: {}, soils: {} });

  const rs = planted('cheri-berry');
  B.visitFields(db, rs, 'floaroma', at(0));
  expect(soil(rs, 0, -500).stage).toBe(1); // the clock was set back: nothing moves
  expect(B.visitFields(db, rs, 'floaroma', at(-500))).toBe(true);
  expect(soil(rs, 0, -500 + 12).stage).toBe(5); // and it grows on from there
  expect(rs.berries.seen[0]).toBe(at(-500) / 60000);

  const all = save({ 'starf-berry': 999 });
  for (const f of fields) B.visitFields(db, all, f.at, at(0));
  B.harvest(db, all, FIRST.map((_, i) => i), at(0));
  expect(B.plant(db, all, FIRST.map((_, i) => i), 'starf-berry', at(0))).toBe(118);
  expect(JSON.stringify(all.berries).length).toBeLessThan(7000);
  expect(normalizeRegionState(JSON.parse(JSON.stringify(all))).berries).toEqual(all.berries);
});

test('개발자 모드에서 바꾼 밭은 끄면 원래대로 돌아온다', () => {
  const state = createEmptySave();
  state.currentRegion = 'sinnoh';
  Object.assign(state.regions.sinnoh, planted('cheri-berry'), { started: true, hms: [], party: [createMon(db, '387', 9)] });
  const before = structuredClone(state.regions.sinnoh.berries);
  enableDevMode(db, state, 'sinnoh', (key, level, opts) => createMon(db, key, level, opts));
  const rs = state.regions.sinnoh;
  expect(B.fieldsAt(db, rs, 'ch04_eterna_forest', at(0))[0].soils).toHaveLength(4); // every field in reach
  expect(B.ripenSoils(db, rs, [0], at(0))).toBe(1);
  expect(soil(rs, 0, 0)).toMatchObject({ stage: 5, count: 5 });
  B.harvest(db, rs, [0, 6], at(0));
  disableDevMode(state);
  expect(state.regions.sinnoh.berries).toEqual(before);
});

test('물뿌리개·나무열매서처·비료를 주는 사람과 도구 도감의 얻는 곳', () => {
  const by = (id) => db.world.people.find((p) => p.id === id);
  expect(by('flower_sprayduck')).toMatchObject({ at: 'floaroma', items: [{ slug: 'sprayduck', qty: 1 }] });
  expect(by('berry_searcher')).toMatchObject({ at: 'rt_route_208', appKo: '나무열매서처' });
  expect(by('mulch_shop').stock).toEqual(B.MULCHES.slice(1));
  expect(B.MULCHES.slice(1).map((s) => db.items[s].buyPrice)).toEqual([200, 200, 200, 200]);
  expect(personState(save(), by('mulch_shop'))).toBe('shop');
  expect(itemSources(db, 'cheri-berry').join('\n')).toContain('꽃향기마을의 열매 밭');
  expect(itemSources(db, 'wepear-berry').join('\n')).toContain('골풀무제철소 앞의 열매 밭 (4개)');
  expect(itemSources(db, 'tamato-berry').join('\n')).toContain('212번도로 북쪽의 열매 밭 · 파도타기가 있어야 닿아요');
  expect(itemSources(db, 'growth-mulch').join('\n')).toContain('208번도로');
  expect(itemSources(db, 'sprayduck').join('\n')).toContain('꽃향기마을');
  expect(itemSources(db, 'starf-berry').join('\n')).not.toContain('열매 밭');
});

/* ------------------------------------------------------------------ 화면 */

const HUB = { dialogueIdx: 100, afterDialogueIdx: 100, wildSteps: 100, wildWins: 100, trainerIdx: 100, bossDone: true, rivalDone: true };
async function open(page, stageId, extra = {}, viewport = { width: 1280, height: 800 }) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewportSize(viewport);
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async (o) => {
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), { store: { key: 'dc-game:pokemon:berries', set() {} }, points: { balance: () => 50, spend: () => true } });
    const d = window.__pkDebug;
    const { createEmptySave: empty } = await import('/v2/games/pokemon/engine/state.mjs');
    const { createMon: make } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const all = d.getDb().story.stages;
    const byId = Object.fromEntries(all.map((s) => [s.id, s]));
    const done = [];
    for (let s = all[0]; s && s.id !== 'pg_fight_area'; s = byId[s.nextStageId]) done.push(s.id);
    const next = empty();
    next.currentRegion = 'sinnoh';
    Object.assign(next.regions.sinnoh, {
      started: true, playerName: '빛나', playerGender: 'female', starterKey: '387', starterSlug: 'turtwig', completedStages: done, stageId: o.stageId, stageProgress: o.HUB, bag: {}, money: 5000,
      hms: done.map((id) => byId[id].unlockHm).filter(Boolean), party: [make(d.getDb(), '387', 40)],
    }, o.extra);
    await d.setState(next);
  }, { stageId, extra, HUB });
  return { errors, rs: () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh) };
}
const shot = async (page, name) => { if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/${name}.png` }); };
/** The whole window stands on screen: nothing scrolls, nothing is cut, every button can be hit. */
const flaws = (page) => page.evaluate(() => {
  const modal = document.querySelector('.pk-modal');
  const box = modal.getBoundingClientRect();
  const out = [];
  if (box.top < 0 || box.bottom > innerHeight + 1) out.push('window off screen');
  if (document.documentElement.scrollWidth > innerWidth) out.push('page wider than the screen');
  for (const node of [modal, ...modal.querySelectorAll('*')]) {
    if (/auto|scroll/.test(getComputedStyle(node).overflowY) && node.scrollHeight > node.clientHeight + 1) out.push(`scrolls: ${node.className}`);
  }
  for (const b of modal.querySelectorAll('.pk-bry button')) {
    const r = b.getBoundingClientRect();
    if (r.width < 40 || r.height < 40) out.push(`small: ${b.textContent}`);
    if (b.scrollWidth > b.clientWidth + 1 || r.right > box.right || r.bottom > box.bottom) out.push(`cut: ${b.textContent}`);
  }
  return out;
});

for (const [width, height] of [[1280, 800], [420, 800], [390, 844], [320, 640]]) {
  test(`흙 네 곳이 한 화면에 서고, 따고 심고 물을 준다 (${width})`, async ({ page }) => {
    const g = await open(page, 'rt_route_212_north', { bag: { sprayduck: 1, 'damp-mulch': 1, 'oran-berry': 3 }, people: { done: ['berry_searcher'] } }, { width, height });
    await openPlace(page, 'berries');
    await expect(page.locator('[data-pk-soil]')).toHaveCount(4);
    await expect(page.locator('[data-pk-stage="5"]')).toHaveCount(4);
    expect(await flaws(page)).toEqual([]);
    await page.locator('[data-pk-soil="53"]').click(); // a ripe tree is picked at once
    await expect(page.locator('[data-pk-soil="53"]')).toHaveAttribute('data-pk-stage', '0');
    expect((await g.rs()).bag['lum-berry']).toBe(1);
    await page.locator('[data-pk-berries="pick"]').click();
    await expect(page.locator('[data-pk-stage="0"]')).toHaveCount(4);
    expect(await flaws(page)).toEqual([]);
    expect((await g.rs()).bag).toMatchObject({ 'aspear-berry': 1, 'sitrus-berry': 1, 'lum-berry': 1, 'tamato-berry': 1 });

    await page.locator('[data-pk-soil="50"]').click();
    await page.locator('[data-pk-berries="mulch-one"]').click();
    await page.locator('[data-pk-mulch="damp-mulch"]').click();
    await expect(page.locator('[data-pk-soil="50"]')).toContainText('축축이');
    await page.locator('[data-pk-berries="plant"]').click();
    expect(await flaws(page)).toEqual([]);
    await page.locator('[data-pk-plant="oran-berry"]').click();
    await expect(page.locator('[data-pk-stage="1"]')).toHaveCount(3);
    await page.locator('[data-pk-soil][data-pk-stage="1"]').first().click();
    await expect(page.locator('.pk-modal')).toContainText('오랭열매를 심은 흙이다. 16시간 뒤에 열매가 열린다.');
    await expect(page.locator('[data-pk-berries="water-one"]')).toHaveCount(0); // still wet

    // Fifteen hours later the soil is dry as dust; the window is opened again.
    await page.evaluate(async () => {
      const s = structuredClone(window.__pkDebug.getState());
      for (const row of Object.values(s.regions.sinnoh.berries.soils)) if (Array.isArray(row)) row[9] -= 60 * 15;
      await window.__pkDebug.setState(s);
    });
    if (await page.locator('.pk-modal [data-pk-soil]').count()) await page.keyboard.press('Escape');
    await openPlace(page, 'berries');
    await expect(page.locator('[data-pk-moist="dust"]')).not.toHaveCount(0);
    expect(await flaws(page)).toEqual([]);
    await page.locator('[data-pk-berries="water"]').click();
    await expect(page.locator('[data-pk-moist="moist"]')).toHaveCount(3);
    await page.locator('[data-pk-berries="board"]').click();
    await expect(page.locator('.pk-bry-board')).toContainText('익은 열매가 달린 나무');
    expect(await flaws(page)).toEqual([]);
    await page.locator('[data-pk-berries="back"]').click();
    await shot(page, `berries-${width}`);
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-pk-facility="berries"], [data-pk-hub-holds~="berries"]')).toBeVisible();
    expect(g.errors).toEqual([]);
  });
}

test('닿을 수 없는 밭만 있는 길에는 단추가 없고, 일부만 닿으면 이유를 보여 준다', async ({ page }) => {
  let g = await open(page, 'ch04_eterna_forest', { hms: [] });
  await expect(page.locator('.pk-controls-slot button').first()).toBeVisible();
  await expect(page.locator('[data-pk-facility="berries"], [data-pk-hub-holds~="berries"]')).toHaveCount(0);
  g = await open(page, 'rt_route_212_north', { hms: ['cut'] });
  await openPlace(page, 'berries');
  await expect(page.locator('[data-pk-soil]')).toHaveCount(2);
  await expect(page.locator('[data-pk-field="53"]')).toHaveText('212번도로 북쪽 · 파도타기가 있으면 닿을 수 있어요');
  expect((await page.locator('.pk-bry-field > .pk-fx-note').allTextContents()).filter((t) => t === '212번도로 북쪽').length).toBeLessThanOrEqual(1); // one name for two patches side by side
  expect(g.errors).toEqual([]);
});

test('열매 할아버지의 집에서 서처를 받고 비료를 산다', async ({ page }) => {
  const g = await open(page, 'rt_route_208', {}, { width: 390, height: 844 });
  await page.locator('[data-pk-facility="people"]').click();
  await page.locator('[data-pk-destination="berry_searcher"]').click();
  await takeGift(page);
  await expect(page.locator('.pk-modal')).toContainText('나무열매서처를 받았다!');
  await expect(page.locator('.pk-bry-board')).toContainText('208번도로');
  await page.keyboard.press('Escape');
  await page.locator('[data-pk-facility="people"]').click();
  await page.locator('[data-pk-destination="mulch_shop"]').click();
  await expect(page.locator('.pk-modal')).toContainText('무럭무럭비료');
  await page.locator('[data-pk-fac-buy="growth-mulch"]:visible').first().click();
  await expect.poll(async () => (await g.rs()).bag['growth-mulch'] || 0).toBe(1);
  expect((await g.rs()).money).toBe(4800);
  expect(g.errors).toEqual([]);
});

test('밭 단추가 더해져도 길과 마을의 그림이 작아지지 않는다', async ({ page }) => {
  for (const [stage, width, height] of [['ch06_route_210_215', 390, 844], ['rt_route_210', 390, 844], ['ch07_route_214', 390, 844], ['rt_route_212', 420, 800], ['ch07_pastoria', 390, 844], ['ch07_pastoria', 320, 640], ['ch02_floaroma', 320, 640]]) {
    const id = db.story.stages.find((s) => s.id === stage)?.id || db.world.towns.find((t) => stage.endsWith(t.id)).stageIds.filter((x) => !/library|galactic/.test(x)).at(-1);
    await open(page, id, {}, { width, height });
    const button = page.locator('[data-pk-facility="berries"], [data-pk-hub-holds~="berries"]');
    await expect(button).toBeVisible();
    // The stage takes a few frames to settle into its height: read it once it stands still.
    const tall = () => page.locator('.pk-stage').evaluate(async (n) => {
      await document.fonts.ready;
      let last = 0;
      for (let same = 0; same < 10;) {
        await new Promise((r) => requestAnimationFrame(r));
        const h = Math.round(n.getBoundingClientRect().height);
        same = h === last ? same + 1 : 0;
        last = h;
      }
      return last;
    });
    const before = await tall();
    await page.evaluate(async () => { window.__pkDebug.getDb().world.berryFields = []; await window.__pkDebug.setState(window.__pkDebug.getState()); });
    await expect(button).toHaveCount(0);
    expect(before, `${id} ${width}`).toBeGreaterThanOrEqual(await tall());
  }
});
