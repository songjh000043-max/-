import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { restoreFossil, getStageGates } from '../../public/v2/games/pokemon/engine/story.mjs';
import { rollHiddenFind } from '../../public/v2/games/pokemon/engine/finds.mjs';
import * as ug from '../../public/v2/games/pokemon/engine/underground.mjs';

const json = (name) => JSON.parse(readFileSync(new URL('../../public/v2/games/pokemon/data/' + name + '.json', import.meta.url)));
const db = { pokedex: json('pokedex'), moves: json('moves'), items: json('items'), abilities: json('abilities'), rules: json('rules'), story: json('sinnoh_story'), world: json('sinnoh_world') };
const fresh = (extra = {}) => Object.assign(createEmptyRegionState('sinnoh'), { started: true, party: [createMon(db, '399', 20)], ...extra });
/** Seeded numbers, so a failure repeats. */
const seeded = (seed) => () => {
  seed = (seed * 48271) % 2147483647;
  return seed / 2147483647;
};
/** A wall with exactly these pieces and layers. */
const wallOf = (items, { rocks = [], depth = 1, crack = 0 } = {}) => ({
  depth: Array(ug.WALL_CELLS).fill(depth), items: items.map((p) => ({ rot: 0, found: false, ...p })), rocks: rocks.map((p) => ({ rot: 0, ...p })), crack, state: 'digging',
});
const at = (x, y) => y * ug.WALL_COLS + x;

test('벽: 2~4개 보물이 겹치지 않게 묻히고, 가중치대로 나오며, 도구가 모두 있다', () => {
  for (const id of Object.keys(ug.TREASURES)) if (!ug.TREASURES[id].sphere) expect(db.items[id], id).toBeTruthy();
  expect(Object.keys(ug.TREASURES).filter((id) => id.endsWith('-plate'))).toHaveLength(17);
  const rng = seeded(20261223);
  const rs = fresh();
  const seen = {};
  const counts = {};
  const rocks = {};
  const N = 3000;
  let total = 0;
  for (let i = 0; i < N; i += 1) {
    const wall = ug.createWall(db, rs, { rng });
    counts[wall.items.length] = (counts[wall.items.length] || 0) + 1;
    rocks[wall.rocks.length] = (rocks[wall.rocks.length] || 0) + 1;
    const cells = [...wall.items, ...wall.rocks].flatMap((p) => ug.pieceCells(p).map((q) => q.c));
    expect(cells.length).toBeGreaterThan(0);
    expect(new Set(cells).size).toBe(cells.length);
    expect(wall.depth.every((d) => d >= 1 && d <= 6)).toBe(true);
    for (const p of wall.items) {
      seen[p.id] = (seen[p.id] || 0) + 1;
      total += 1;
      if (ug.TREASURES[p.id].sphere) expect(p.size >= 1 && p.size <= 99).toBe(true);
    }
  }
  expect(Object.keys(counts).sort()).toEqual(['2', '3', '4']);
  expect(Object.keys(rocks).sort()).toEqual(['0', '1', '2']);
  expect(Object.keys(seen).sort()).toEqual(Object.keys(ug.TREASURES).sort());
  const share = (f) => Object.keys(seen).filter(f).reduce((n, id) => n + seen[id], 0) / total;
  const spheres = share((id) => ug.TREASURES[id].sphere);
  expect(spheres).toBeGreaterThan(0.38);
  expect(spheres).toBeLessThan(0.56);
  expect(seen['heart-scale']).toBeGreaterThan(seen['skull-fossil'] * 2);
  expect(share((id) => id.endsWith('-fossil'))).toBeGreaterThan(0.02);
  expect(share((id) => ug.TREASURES[id].rare)).toBeLessThan(0.15);
});

test('곡괭이·해머: 파이는 깊이와 균열이 규칙대로고, 단단한 바위는 부서지지 않는다', () => {
  const rs = fresh();
  const put = (wall) => { rs.underground.activeWall = wall; return wall; };
  let wall = put(wallOf([{ id: 'revive', x: 0, y: 0 }], { depth: 6 }));
  ug.hitWall(db, rs, at(5, 5), 'pickaxe');
  expect([wall.depth[at(5, 5)], wall.depth[at(4, 5)], wall.depth[at(6, 5)], wall.depth[at(5, 4)], wall.depth[at(5, 6)], wall.depth[at(4, 4)]]).toEqual([4, 5, 5, 5, 5, 6]);
  expect(wall.crack).toBe(1);
  ug.hitWall(db, rs, at(9, 5), 'hammer');
  expect(wall.depth[at(9, 5)]).toBe(4);
  for (const [dx, dy] of ug.DIG_TOOLS.hammer.around) expect(wall.depth[at(9 + dx, 5 + dy)]).toBe(5);
  expect(wall.crack).toBe(3);
  // 가장자리는 반대쪽 줄로 넘어가지 않는다.
  ug.hitWall(db, rs, at(12, 2), 'hammer');
  expect(wall.depth[at(0, 3)]).toBe(6);
  expect(wall.depth[at(0, 2)]).toBe(6);

  wall = put(wallOf([{ id: 'revive', x: 0, y: 0 }], { rocks: [{ id: 'rock-sq', x: 5, y: 5 }], depth: 1 }));
  expect(ug.exposedPiece(wall, at(5, 5))).toBeNull();
  ug.hitWall(db, rs, at(5, 5), 'pickaxe');
  expect(ug.exposedPiece(wall, at(5, 5))).toMatchObject({ id: 'rock-sq', rock: true });
  wall.depth[at(4, 5)] = 3;
  const res = ug.hitWall(db, rs, at(5, 5), 'hammer');
  expect(res).toMatchObject({ ok: true, clang: true, changed: [] });
  expect(wall.depth[at(4, 5)]).toBe(3);
  expect(wall.crack).toBe(3);
  expect(ug.hitWall(db, rs, 999, 'pickaxe').ok).toBe(false);
  expect(ug.hitWall(db, rs, 3, 'drill').ok).toBe(false);
});

test('모든 칸이 드러나야 발굴되고, 다 파면 완료·49에서 붕괴한다', () => {
  const rs = fresh();
  const u = rs.underground;
  u.activeWall = wallOf([{ id: 'heart-scale', x: 1, y: 1 }, { id: 'red-s', x: 8, y: 6, size: 7 }], { crack: 40 });
  // 하트비늘은 L자 세 칸: 빈 모서리는 드러나지 않아도 된다.
  expect(ug.pieceCells(u.activeWall.items[0]).map((q) => q.c)).toEqual([at(1, 1), at(1, 2), at(2, 2)]);
  let res = ug.hitWall(db, rs, at(1, 1), 'pickaxe');
  expect(res.found).toEqual([]);
  expect(rs.bag['heart-scale']).toBeUndefined();
  res = ug.hitWall(db, rs, at(1, 2), 'pickaxe');
  expect(res.found.map((f) => f.nameKo)).toEqual(['하트비늘']);
  expect(rs.bag['heart-scale']).toBe(1);
  // 이미 얻은 보물은 다시 얻지 못한다.
  ug.hitWall(db, rs, at(1, 2), 'pickaxe');
  expect(rs.bag['heart-scale']).toBe(1);
  // 중단했다가 불러와도 벽은 그대로다.
  const again = normalizeRegionState(JSON.parse(JSON.stringify(rs)));
  expect(again.underground.activeWall).toEqual(u.activeWall);
  expect(ug.currentWall(db, again)).toEqual(u.activeWall);
  expect(ug.nextWall(db, again).ok).toBe(false);
  expect(again.underground.activeWall).toEqual(u.activeWall);
  res = ug.hitWall(db, again, at(8, 6), 'hammer');
  expect(res).toMatchObject({ state: 'cleared', found: [{ color: 'red', size: 7, nameKo: '빨강구슬' }] });
  expect(again.underground).toMatchObject({ wallsCleared: 1, wallsCollapsed: 0, totalFinds: 2 });
  expect(again.underground.spheres.red).toEqual([7]);
  expect(ug.nextWall(db, again).ok).toBe(true);
  expect(again.underground.activeWall.state).toBe('digging');

  // 붕괴: 드러난 것만 남는다.
  u.activeWall.crack = 48;
  u.activeWall.depth.fill(6);
  res = ug.hitWall(db, rs, at(5, 5), 'pickaxe');
  expect(res.state).toBe('collapsed');
  expect(u.activeWall.crack).toBe(49);
  expect(u.wallsCollapsed).toBe(1);
  expect(u.spheres.red).toEqual([]);
  expect(ug.hitWall(db, rs, at(5, 5), 'pickaxe').ok).toBe(false);
  // 49가 되는 그 한 번으로 마지막 보물이 드러나면 붕괴가 아니라 완료다.
  u.activeWall = wallOf([{ id: 'pearl-s', x: 3, y: 3, size: 5 }], { crack: 48 });
  expect(ug.hitWall(db, rs, at(3, 3), 'hammer').state).toBe('cleared');
  // DEV: 무너지지 않고 언제나 새 벽.
  u.activeWall = wallOf([{ id: 'revive', x: 0, y: 0 }], { crack: 48, depth: 6 });
  expect(ug.hitWall(db, rs, at(9, 9), 'hammer', { dev: true }).state).toBe('digging');
  expect(ug.nextWall(db, rs, { dev: true }).ok).toBe(true);
});

test('쐐기돌은 하나만: 이미 있거나 화강돌을 잡았으면 묻히지 않고, 돌탑 이벤트와 이어진다', () => {
  const rng = seeded(7);
  const stones = (rs, n = 2500) => {
    let k = 0;
    for (let i = 0; i < n; i += 1) k += ug.createWall(db, rs, { rng }).items.filter((p) => p.id === 'odd-keystone').length;
    return k;
  };
  expect(stones(fresh())).toBeGreaterThan(5);
  expect(stones(fresh({ bag: { 'odd-keystone': 1 } }))).toBe(0);
  expect(stones(fresh({ pokedexCaught: ['442'] }))).toBe(0);
  const rs = fresh({ stageId: 'ch06_route_209', completedStages: ['ch06_route_209'] });
  rs.underground.activeWall = wallOf([{ id: 'odd-keystone', x: 0, y: 0 }]);
  for (const [x, y] of [[1, 1], [2, 2], [1, 2], [2, 1], [0, 0], [3, 0], [0, 3], [3, 3]]) ug.hitWall(db, rs, at(x, y), 'hammer');
  expect(rs.bag['odd-keystone']).toBe(1);
  expect(getStageGates(db, db.world, rs, rs.stageId).find((g) => g.to === 'ev_spiritomb').unlocked).toBe(true);
  expect(rollHiddenFind(db, db.world, rs, 'ch06_route_210_215', () => 0)?.slug).not.toBe('odd-keystone');
  // 파는 사이에 도로에서 먼저 주웠으면, 아직 못 본 쐐기돌은 화석이 된다.
  const other = fresh();
  other.underground.activeWall = wallOf([{ id: 'odd-keystone', x: 0, y: 0 }]);
  other.bag['odd-keystone'] = 1;
  expect(ug.currentWall(db, other).items[0].id).toBe('skull-fossil');
});

test('지하에서 캔 화석이 무쇠시티에서 되살아난다', () => {
  for (const [slug, name, key] of [['skull-fossil', '두개의화석', '408'], ['armor-fossil', '방패의화석', '410']]) {
    const rs = fresh();
    rs.underground.activeWall = wallOf([{ id: slug, x: 4, y: 3 }]);
    const res = [[5, 4], [6, 5], [5, 5], [6, 4], [4, 3], [7, 3], [4, 6], [7, 6]].map(([x, y]) => ug.hitWall(db, rs, at(x, y), 'hammer')).find((r) => r.found?.length);
    expect(res.found[0].nameKo).toBe(name);
    expect(rs.bag[slug]).toBe(1);
    expect(restoreFossil(db, rs, slug)).toMatchObject({ ok: true, mon: { key, level: 20 } });
    expect(rs.bag[slug]).toBeUndefined();
  }
});

test('구슬: 합치기·나누기·지불 추천, 교역상은 날짜와 방문으로 정해진다', () => {
  const rs = fresh();
  const u = rs.underground;
  u.spheres.red = [60, 30, 12, 5];
  expect(ug.mergeSpheres(rs, 'red', [0]).ok).toBe(false);
  expect(ug.mergeSpheres(rs, 'red', [0, 1, 2]).reason).toContain('99');
  expect(ug.mergeSpheres(rs, 'red', [1, 2])).toMatchObject({ ok: true, size: 42 });
  expect(u.spheres.red).toEqual([60, 42, 5]);
  expect(ug.splitSphere(rs, 'red', 1, 42).ok).toBe(false);
  expect(ug.splitSphere(rs, 'red', 1, 12)).toMatchObject({ ok: true, sizes: [12, 30] });
  expect(u.spheres.red).toEqual([60, 30, 12, 5]);
  expect(ug.suggestPayment([60, 30, 12, 5], 17)).toEqual([2, 3]);
  expect(ug.suggestPayment([60, 30, 12, 5], 200)).toBeNull();
  for (let i = 0; i < 60; i += 1) ug.addSphere(rs, 'blue', 1);
  expect(u.spheres.blue.length).toBe(ug.SPHERE_LIMIT);
  expect(ug.sphereTotal(rs, 'blue')).toBe(60);

  const day = new Date(2026, 11, 23, 12).getTime();
  const first = ug.visitTrader(db, rs, day);
  expect(first.fresh).toBe(true);
  expect(first.offers).toHaveLength(7);
  expect(ug.visitTrader(db, rs, day + 3600e3)).toEqual({ ...first, fresh: false });
  for (let v = 1; v < 200; v += 1) {
    for (const o of ug.traderOffers(db, '2026-12-23', v)) {
      expect(o.kind === 'decor' ? ug.DECOR[o.id] : db.items[o.id], o.id).toBeTruthy();
      expect(o.need >= 1 && o.need <= 99 && ug.SPHERE_COLORS.includes(o.color)).toBe(true);
    }
  }
  const offer = first.offers[0];
  u.spheres[offer.color] = [offer.need - 1, 3];
  expect(ug.tradeOffer(db, rs, 0, [0]).ok).toBe(false);
  expect(ug.tradeOffer(db, rs, 0, [0, 0]).ok).toBe(false);
  expect(u.spheres[offer.color]).toHaveLength(2);
  expect(ug.tradeOffer(db, rs, 0, [0, 1])).toMatchObject({ ok: true, paid: offer.need + 2 });
  expect(u.spheres[offer.color]).toEqual([]);
  expect(rs.bag[offer.id]).toBe(1);
  expect(ug.tradeOffer(db, rs, 0, [0]).reason).toContain('이미');
  u.wallsCollapsed += 1;
  const second = ug.visitTrader(db, rs, day);
  expect(second.fresh).toBe(true);
  expect(second.offers.some((o) => o.sold)).toBe(false);
  expect(ug.visitTrader(db, rs, day + 86400e3).fresh).toBe(true);
});

test('비밀기지: 바위 12개, 장식 배치·이동·회수, 깃발 승급', () => {
  expect(Object.keys(ug.DECOR).length).toBeGreaterThanOrEqual(12);
  const rs = fresh();
  const { base } = rs.underground;
  expect(ug.placeDecor(rs, 'table', 2).ok).toBe(false);
  expect(ug.openBase(rs)).toBe(true);
  expect(ug.openBase(rs)).toBe(false);
  expect(base.grid).toHaveLength(30);
  expect(base.bouldersLeft).toBe(12);
  expect(ug.placeDecor(rs, 'table', ug.BOULDER_CELLS[0]).ok).toBe(false);
  expect(ug.placeDecor(rs, 'table', 2).ok).toBe(true);
  expect(base.inventory.table).toBeUndefined();
  expect(ug.moveDecor(rs, 2, 3).ok).toBe(true);
  ug.placeDecor(rs, 'chair', 2);
  ug.moveDecor(rs, 2, 3);
  expect([base.grid[2], base.grid[3]]).toEqual(['table', 'chair']);
  expect(ug.takeDecor(rs, 3)).toMatchObject({ ok: true, id: 'chair' });
  expect(base.inventory.chair).toBe(1);
  for (const cell of ug.BOULDER_CELLS.slice(0, 3)) expect(ug.clearBoulder(rs, cell).ok).toBe(true);
  expect(ug.clearBoulder(rs, ug.BOULDER_CELLS[3]).ok).toBe(false);
  rs.underground.wallsCleared += 1;
  expect(ug.clearBoulder(rs, ug.BOULDER_CELLS[3]).ok).toBe(true);
  expect(base.bouldersLeft).toBe(8);
  const free = base.grid.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0);
  base.inventory.plant = 20;
  let placed = 0;
  while (ug.placeDecor(rs, 'plant', free[placed]).ok) placed += 1;
  expect(ug.baseInfo(rs)).toMatchObject({ placed: 8, slots: 8 });

  rs.underground.totalFinds = 24;
  rs.underground.activeWall = wallOf([{ id: 'heart-scale', x: 1, y: 1 }]);
  expect(ug.rankInfo(rs)).toMatchObject({ left: 1, rank: { id: 'bronze' }, next: { id: 'silver' } });
  expect(ug.hitWall(db, rs, at(1, 2), 'hammer').rankUp).toMatchObject({ id: 'silver' });
  expect(rs.underground.rank).toBe('silver');
  expect(base.inventory['trophy-silver']).toBe(1);
  expect(ug.baseInfo(rs).slots).toBe(11);
  const back = normalizeRegionState(JSON.parse(JSON.stringify(rs))).underground;
  expect(back).toEqual(rs.underground);
  expect(ug.rankInfo({ underground: ug.normalizeUnderground({ totalFinds: 500 }) })).toMatchObject({ rank: { id: 'platinum' }, next: null, left: 0 });
});

test('정규화: 옛 저장·깨진 값도 안전하고, 언제나 분리된 새 객체다', () => {
  const plain = ug.normalizeUnderground();
  expect(plain).toMatchObject({ hasKit: false, wallsCleared: 0, rank: 'bronze', activeWall: null, base: { opened: false, bouldersLeft: 12 } });
  expect(ug.normalizeUnderground().spheres.red).not.toBe(plain.spheres.red);
  for (const bad of [null, 5, 'x', [], { spheres: 3, base: 'q', activeWall: [], shelf: 1 }]) expect(ug.normalizeUnderground(bad)).toEqual(plain);
  const messy = ug.normalizeUnderground({
    hasKit: true, totalFinds: '12', tradesCount: -4, rank: 'platinum', spheres: { red: [500, 'a', -1, 3, null], blue: 'zz' },
    base: { opened: true, grid: ['toString', 'table', 'boulder', 'boulder'], inventory: { chair: 2.7, constructor: 4, tv: -1 } },
  });
  expect(messy).toMatchObject({ hasKit: true, totalFinds: 12, tradesCount: 0, rank: 'bronze', spheres: { red: [99, 3], blue: [] } });
  expect(messy.base.grid.slice(0, 4)).toEqual([null, 'table', null, null]);
  expect(messy.base.inventory).toEqual({ chair: 2 });
  const good = wallOf([{ id: 'heart-scale', x: 1, y: 1 }]);
  expect(ug.normalizeUnderground({ activeWall: good }).activeWall).toEqual(good);
  for (const broken of [
    { ...good, depth: good.depth.slice(1) }, { ...good, depth: good.depth.map(() => 9) }, { ...good, items: [] },
    { ...good, items: [{ id: 'nope', x: 0, y: 0, rot: 0 }] }, { ...good, items: [{ ...good.items[0], x: 12 }] },
    { ...good, items: [good.items[0], good.items[0]] }, { ...good, items: [{ ...good.items[0], rot: 7 }] },
  ]) expect(ug.normalizeUnderground({ activeWall: broken }).activeWall).toBeNull();
  const old = createEmptyRegionState('sinnoh');
  delete old.underground;
  expect(normalizeRegionState(old).underground).toEqual(plain);
  const rs = fresh();
  expect(ug.hasExplorerKit(rs)).toBe(false);
  expect(ug.claimExplorerKit(rs)).toBe(true);
  expect(ug.claimExplorerKit(rs)).toBe(false);
  expect(rs.bag['explorer-kit']).toBe(1);
});

/* ------------------------------------------------------------------ */

async function boot(page, key, { admin = false } = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // The bare JSON page this starts from has no icon; the browser asks for one on its own.
  page.on('console', (m) => { if (m.type() === 'error' && !m.location().url.endsWith('/favicon.ico')) errors.push(`${m.text()} ${m.location().url}`); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async ([storeKey, isAdmin]) => {
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), { store: { key: storeKey, set() {} }, points: { balance: () => 50, spend: () => true }, user: { isAdmin } });
  }, [key, admin]);
  const visit = (stageId, extra = {}, { done = true, progress } = {}) => page.evaluate(async ([id, more, isDone, prog]) => {
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const { normalizeUnderground } = await import('/v2/games/pokemon/engine/underground.mjs');
    const debug = window.__pkDebug;
    const save = debug.getState();
    save.currentRegion = 'sinnoh';
    const all = debug.getDb().story.stages.filter((s) => !s.postgame && !s.side).map((s) => s.id);
    Object.assign(save.regions.sinnoh, {
      started: true, stageId: id, activeBattle: null, bag: {}, giftsClaimed: ['togepi_egg', 'riolu_egg'],
      completedStages: isDone ? [...all, id] : all.slice(0, all.indexOf(id)),
      stageProgress: prog || { dialogueIdx: 100, afterDialogueIdx: 100, trainerIdx: 100, bossDone: true, rivalDone: true, wildBossDone: true },
      party: [createMon(debug.getDb(), '399', 50, { shiny: false })], ...more, underground: normalizeUnderground(more.underground),
    });
    await debug.setState(save);
  }, [stageId, extra, done, progress]);
  const region = () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
  const shot = async (name) => {
    if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/underground-${name}.png` });
  };
  return { errors, visit, region, shot };
}

test('화면: 탐험세트를 받아 내려가고, 파고, 이어서 파고, 무너진다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const { errors, visit, region, shot } = await boot(page, 'dc-game:pokemon:ug-dig', { admin: true });
  await visit('ch04_eterna_gym');
  await expect(page.locator('[data-pk-facility="underground"]')).toHaveCount(0);
  await page.locator('[data-pk-facility="underground_man"]').click();
  await shot('man-1280');
  await page.locator('[data-pk-ug="kit"]').click();
  await expect.poll(async () => (await region()).underground.hasKit).toBe(true);
  expect((await region()).bag['explorer-kit']).toBe(1);
  await page.locator('.pk-close-btn').click();
  await expect(page.locator('[data-pk-facility="underground"]')).toContainText('지하통로');
  await page.locator('[data-pk-facility="underground_man"]').click();
  await expect(page.locator('[data-pk-ug="kit"]')).toHaveCount(0);
  await page.locator('[data-pk-ug="down"]').click();
  const grid = page.locator('[data-pk-ug="wall"]');
  await expect(grid.locator('.pk-ug-cell')).toHaveCount(130);

  // 묻힌 보물은 화면 어디에도 드러나지 않는다.
  const made = (await region()).underground.activeWall;
  expect(made.items.length).toBeGreaterThanOrEqual(2);
  await expect(grid.locator('.pk-ug-cell > *')).toHaveCount(0);
  const html = await page.locator('[data-pk-modal="underground"]').innerHTML();
  const names = await page.evaluate((ids) => ids.map((id) => window.__pkDebug.getDb().items[id]?.nameKo).filter(Boolean), made.items.map((p) => p.id));
  for (const secret of [...made.items.map((p) => p.id), ...names]) expect(html).not.toContain(secret);
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-pk-modal="underground"]')).toHaveCount(0);
  await page.locator('[data-pk-facility="underground"]').click();
  expect((await region()).underground.activeWall).toEqual(made);
  await page.locator('.pk-close-btn').click();

  const wall = {
    depth: made.depth.map((d, c) => ([14, 15, 27, 28, 40, 41, 74, 75, 76, 87, 88, 89, 100, 101, 102].includes(c) ? 1 : d)), crack: 0, state: 'digging',
    items: [{ id: 'fire-stone', x: 9, y: 5, rot: 1, found: false }, { id: 'blue-s', x: 1, y: 1, rot: 0, size: 6, found: false }, { id: 'skull-fossil', x: 4, y: 0, rot: 0, found: false }],
    rocks: [{ id: 'rock-t', x: 2, y: 7, rot: 0 }],
  };
  await visit('ch02_oreburgh_mine', { bag: { 'explorer-kit': 1 }, underground: { hasKit: true, activeWall: wall } });
  await page.evaluate(() => window.__pkDebug.openMenu('bag'));
  await page.locator('[data-pk-bag-tab="key"]').click();
  await page.locator('[data-pk-bag-peek="item:explorer-kit"]').click();
  await page.locator('[data-pk-bag-act="use"]').click();
  const cell = (x, y) => grid.locator(`[data-c="${y * 13 + x}"]`);
  await page.locator('[data-pk-ug-tool="hammer"]').click();
  await cell(10, 6).click();
  await expect(page.getByText('벽 균열 2 / 49')).toBeVisible();
  await expect.poll(async () => (await region()).bag['fire-stone']).toBe(1);
  await expect(page.locator('.pk-notice.is-on')).toContainText('불꽃의돌을 손에 넣었다!');
  await page.locator('[data-pk-ug-tool="pickaxe"]').click();
  await cell(1, 1).click();
  await expect(cell(1, 1).locator('.pk-ug-pic')).toHaveCount(1);
  await cell(5, 2).click();
  await shot('dig-1280');
  // 닫았다 열어도, 새로 불러와도 그대로 이어진다.
  await page.locator('.pk-close-btn').click();
  const kept = (await region()).underground.activeWall;
  expect(kept.crack).toBe(4);
  await page.locator('[data-pk-facility="underground"]').click();
  await expect(page.getByText('벽 균열 4 / 49')).toBeVisible();
  await expect(page.getByText('묻힌 보물 3개 중 1개 발굴')).toBeVisible();
  // 키보드로도 판다.
  await grid.press('ArrowUp');
  await grid.press('Enter');
  await expect(page.getByText('벽 균열 5 / 49')).toBeVisible();
  await page.locator('.pk-close-btn').click();

  await visit('ch02_oreburgh_mine', { bag: { 'explorer-kit': 1 }, underground: { hasKit: true, activeWall: { ...kept, crack: 48 } } });
  await page.locator('[data-pk-facility="underground"]').click();
  await cell(12, 9).click();
  await expect(page.locator('[data-pk-ug="result"]')).toContainText('벽이 무너졌어요!');
  await expect(page.locator('[data-pk-ug="result"]')).toContainText('불꽃의돌');
  await expect(page.locator('[data-pk-ug="result"]')).toContainText('보물 2개는');
  await shot('collapsed-1280');
  await page.locator('[data-pk-ug="next"]').click();
  await expect(page.getByText('벽 균열 0 / 49')).toBeVisible();
  await expect.poll(async () => (await region()).underground.activeWall.state).toBe('digging');
  await page.locator('.pk-close-btn').click();

  // DEV: 무너지지 않고, 언제든 새 벽. 움직임이 켜진 채로도 문제없다.
  await visit('ch04_eterna_gym', { bag: { 'explorer-kit': 1 }, underground: { hasKit: true, activeWall: { ...kept, crack: 48 } } });
  await page.evaluate(async () => {
    window.__pkFastAnim = false;
    const save = window.__pkDebug.getState();
    save.devMode = true;
    await window.__pkDebug.setState(save);
  });
  await page.locator('[data-pk-facility="underground"]').click();
  await page.locator('[data-pk-ug-tool="hammer"]').click();
  await cell(12, 9).click();
  await cell(1, 2).click();
  await expect.poll(async () => (await region()).underground.spheres.blue).toEqual([6]);
  await expect(page.getByText('벽 균열 48 / 49')).toBeVisible();
  await page.locator('[data-pk-ug="dev-new"]').click();
  await expect(page.getByText('벽 균열 0 / 49')).toBeVisible();
  await page.locator('.pk-close-btn').click();
  await page.evaluate(async () => {
    window.__pkFastAnim = true;
    const save = window.__pkDebug.getState();
    save.devMode = false;
    await window.__pkDebug.setState(save);
  });

  // 이야기 중·리그 도전 중에는 이유를 알려 주고 열지 않는다.
  const kit = { bag: { 'explorer-kit': 1 }, underground: { hasKit: true } };
  const refuse = async (text) => {
    await page.evaluate(() => window.__pkDebug.openMenu('bag'));
    await page.locator('[data-pk-bag-tab="key"]').click();
    await page.locator('[data-pk-bag-peek="item:explorer-kit"]').click();
    await page.locator('[data-pk-bag-act="use"]').click();
    await expect(page.locator('body')).toContainText(text);
    await expect(page.locator('[data-pk-modal="underground"]')).toHaveCount(0);
  };
  await visit('ch03_route_204', kit, { done: false, progress: { dialogueIdx: 0 } });
  await refuse('이야기가 끝나면 지하통로로 갈 수 있어요.');
  await visit('ch17_e4_bertha', kit, { done: false });
  await refuse('포켓몬리그 도전 중에는 지하통로로 갈 수 없어요.');
  expect(errors).toEqual([]);
});

test('화면: 교역상에서 바꾸고 비밀기지를 꾸미며, 좁은 폭에서도 넘치지 않는다', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-23T12:00:00'));
  await page.setViewportSize({ width: 1280, height: 800 });
  const { errors, visit, region, shot } = await boot(page, 'dc-game:pokemon:ug-base');
  const spheres = { red: [28, 14, 9, 6, 3], blue: [21, 17, 5, 2], green: [30, 12, 8, 1], diamond: [16, 9, 4], pearl: [22, 7, 5] };
  await visit('ch04_eterna_gym', { bag: { 'explorer-kit': 1 }, underground: { hasKit: true, spheres, totalFinds: 20 } });
  await page.locator('[data-pk-facility="underground"]').click();
  const tab = (id) => page.locator(`[data-pk-ug-tab="${id}"]`).click();
  await tab('trade');
  await expect(page.locator('[data-pk-ug-offer]')).toHaveCount(7);
  await page.locator('[data-pk-ug-color="red"]').click();
  const pouch = page.locator('[data-pk-ug="pouch"]');
  await pouch.locator('[data-pk-ug-sphere="3"]').click();
  await pouch.locator('[data-pk-ug-sphere="4"]').click();
  await page.locator('[data-pk-ug="merge"]').click();
  await expect.poll(async () => (await region()).underground.spheres.red).toEqual([28, 14, 9, 9]);
  await page.locator('[data-pk-ug="split"]').click();
  await expect.poll(async () => (await region()).underground.spheres.red).toEqual([28, 14, 9, 5, 4]);
  await page.locator('[data-pk-ug-color="red"]').click();

  // 살 수 있는 첫 물건을 추천 구슬로 바꾼다.
  const { offers } = await page.evaluate(async () => {
    const { visitTrader } = await import('/v2/games/pokemon/engine/underground.mjs');
    return visitTrader(window.__pkDebug.getDb(), window.__pkDebug.getState().regions.sinnoh);
  });
  const total = (list) => list.reduce((n, v) => n + v, 0);
  const before = await region();
  const index = offers.findIndex((o) => total(before.underground.spheres[o.color]) >= o.need);
  await page.locator(`[data-pk-ug-offer="${index}"] .pk-ug-offer-row`).click();
  await expect(page.locator('[data-pk-ug="deal-line"]')).toContainText('고른 합');
  await shot('trade-1280');
  await page.locator('[data-pk-ug="trade"]').click();
  await expect(page.locator(`[data-pk-ug-offer="${index}"]`)).toContainText('교환 완료');
  await expect.poll(async () => (await region()).underground.tradesCount).toBe(1);
  expect(total((await region()).underground.spheres[offers[index].color])).toBeLessThanOrEqual(total(before.underground.spheres[offers[index].color]) - offers[index].need);

  await tab('base');
  await page.locator('[data-pk-ug="base-open"]').click();
  const spot = (n) => page.locator(`[data-pk-ug-spot="${n}"]`);
  await page.locator('[data-pk-ug-decor="table"]').click();
  await spot(8).click();
  await spot(8).click();
  await spot(9).click();
  await expect.poll(async () => (await region()).underground.base.grid[9]).toBe('table');
  await spot(9).click();
  await page.locator('[data-pk-ug="take"]').click();
  await expect.poll(async () => (await region()).underground.base.inventory.table).toBe(1);
  await spot(0).click();
  await expect.poll(async () => (await region()).underground.base.bouldersLeft).toBe(11);
  await page.locator('.pk-close-btn').click();

  const live = (await region()).underground;
  live.base.grid = live.base.grid.map((v, i) => ({ 1: null, 2: 'shelf', 3: 'globe', 7: 'table', 8: 'doll-25', 9: 'plant', 13: 'mat', 15: 'doll-143', 16: 'tv', 20: 'trophy-gold', 22: 'bigplant', 27: 'crystal' })[i] ?? (i === 1 ? null : v));
  live.base.inventory = { chair: 1, lamp: 2, drum: 1, cushion: 1, 'doll-133': 1, 'trophy-bronze': 1 };
  live.totalFinds = 60;
  live.activeWall = {
    depth: Array.from({ length: 130 }, (_, c) => { const [x, y] = [c % 13, Math.floor(c / 13)]; return x > 0 && x < 8 && y > 1 && y < 8 ? ((x * y) % 7 === 3 ? 1 : 0) : (x + y * 2) % 6 + 1; }),
    crack: 38, state: 'digging', rocks: [{ id: 'rock-t', x: 1, y: 6, rot: 0 }],
    items: [{ id: 'armor-fossil', x: 1, y: 2, rot: 0, found: false }, { id: 'rare-bone', x: 5, y: 2, rot: 1, found: false }, { id: 'green-l', x: 5, y: 5, rot: 0, size: 18, found: false }],
  };
  await visit('ch04_eterna_gym', { bag: { 'explorer-kit': 1 }, underground: live });
  const fits = async (label) => {
    const bad = await page.evaluate(() => {
      const modal = document.querySelector('[data-pk-modal] .pk-modal');
      const out = [];
      if (document.documentElement.scrollWidth > innerWidth) out.push('page');
      for (const n of [modal, ...modal.querySelectorAll('*')]) {
        if (n.scrollWidth > n.clientWidth + 1 && !['SPAN', 'INPUT', 'STRONG', 'SMALL', 'I'].includes(n.tagName) && !n.matches('.pk-ug-cell')) out.push(`wide ${n.className}`);
        const size = parseFloat(getComputedStyle(n).fontSize);
        if (size < 11 && n.childNodes.length && [...n.childNodes].some((c) => c.nodeType === 3)) out.push(`small ${n.className}`);
        if (n.matches('.pk-ug-pane button, .pk-ug-modal .pk-tab') && n.getBoundingClientRect().height < 39.5) out.push(`short ${n.className} ${n.getBoundingClientRect().height}`);
      }
      return out;
    });
    expect(bad, label).toEqual([]);
  };
  for (const [width, height, dark] of [[1280, 800], [420, 860], [390, 844], [360, 780], [320, 640], [390, 844, true], [1280, 800, true]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate((on) => { document.documentElement.dataset.theme = on ? 'dark' : 'light'; }, dark);
    const name = `${width}${dark ? '-dark' : ''}`;
    await page.locator('[data-pk-facility="underground"]').click();
    await fits(`dig ${name}`);
    await shot(`wall-${name}`);
    await tab('trade');
    await page.locator('[data-pk-ug-color="green"]').click();
    await page.locator('[data-pk-ug-sphere="1"]').first().click();
    await page.locator('[data-pk-ug-offer]:not(:has(:disabled)) .pk-ug-offer-row').first().click();
    await fits(`trade ${name}`);
    await shot(`shop-${name}`);
    await tab('base');
    await page.locator('[data-pk-ug-decor="lamp"]').click();
    await fits(`base ${name}`);
    await shot(`base-${name}`);
    await page.locator('.pk-close-btn').click();
  }
  expect(errors).toEqual([]);
});

test('화면: 사파리 중이거나 배틀 중이면 탐험세트를 써도 내려가지 않는다', async ({ page }) => {
  const { errors, visit, region } = await boot(page, 'dc-game:pokemon:ug-lock');
  const kit = { bag: { 'explorer-kit': 1 }, underground: { hasKit: true } };
  const tryKit = async (reason) => {
    await page.evaluate(() => window.__pkDebug.openMenu('bag'));
    await page.locator('[data-pk-bag-tab="key"]').click();
    await page.locator('[data-pk-bag-peek="item:explorer-kit"]').click();
    await page.locator('[data-pk-bag-act="use"]').click();
    await expect(page.getByText(reason)).toBeVisible();
    await expect(page.locator('[data-pk-modal="underground"]')).toHaveCount(0);
  };
  const stageId = 'ch07_pastoria_gym';
  await visit(stageId, { ...kit, safari: { active: true, zone: 1, balls: 30, steps: 30, dailySeed: '', dailyRareByZone: [], scopeUses: 0, scopeZones: [], caughtKeys: [], stageId } });
  await tryKit('사파리 게임을 마치면');
  await page.getByRole('button', { name: /야생 찾기/ }).click();
  await expect.poll(async () => (await region()).activeBattle?.special?.kind).toBe('safari');
  await expect(page.locator('[data-pk-safari-act="ball"]')).toBeEnabled();
  await tryKit('배틀 중에는 지하통로로');
  await visit(stageId, { ...kit, safari: { active: false } });
  await page.evaluate(() => window.__pkDebug.openMenu('bag'));
  await page.locator('[data-pk-bag-tab="key"]').click();
  await page.locator('[data-pk-bag-peek="item:explorer-kit"]').click();
  await page.locator('[data-pk-bag-act="use"]').click();
  await expect(page.locator('[data-pk-modal="underground"]')).toBeVisible();
  expect(errors).toEqual([]);
});
