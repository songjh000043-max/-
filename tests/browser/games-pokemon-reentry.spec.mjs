/**
 * Going back: what one could enter in the original after its story stays open here too. A dungeon keeps its door, and a building whose
 * scene is over gets a button in its town (`houses[].after`), with the person who lives there and a line for today.
 */
import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { brokenImages, expectNoOverflow, gameData, openJohto, openPlace, openRegions } from './games-kit.mjs';
import { openWalk } from './games-walk-kit.mjs';
import { housesAt } from '../../public/v2/games/pokemon/engine/town_services.mjs';

const SHOTS = process.env.PK_SHOTS_DIR;
const shot = async (page, name) => { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: `${SHOTS}/${name}.png` }); } };

/** Places that are open once the story is over, and the few that are really gone in the original. */
const PLACES = {
  sinnoh: { open: ['ch12_galactic_hq', 'ch12_galactic_cyrus', 'pg_giratina', 'pg_cresselia', 'pg_darkrai', 'pg_shaymin'] },
  johto: { open: ['jh08_underground'] },
  kanto: { open: ['kpg_tanoby_key'] },
  hoenn: { open: [] },
  unova: { open: [] },
};
const regions = openRegions();
const facilities = (id) => gameData(`${id}_facilities`);
const reopened = (id) => facilities(id).houses.filter((h) => h.after);

/** Everything done, everybody caught, every key item and move in hand. */
function everything(w) {
  const rs = w.newGame();
  const gates = Object.values(w.world.gates).flat();
  Object.assign(rs, {
    started: true, championCleared: true, completedStages: w.stages.map((s) => s.id), badges: w.db.rules.badges.map((b) => b.id), hms: w.db.rules.hms.map((h) => h.id),
    foundPlaces: gates.filter((g) => g.hidden).map((g) => g.to), giftsClaimed: w.stages.filter((s) => s.wildBoss).map((s) => `boss:${s.id}`),
    visitedFlyIds: w.world.towns.filter((t) => t.flyId).map((t) => t.flyId), pokedexCaught: Object.keys(w.db.pokedex.species), pokedexSeen: Object.keys(w.db.pokedex.species),
  });
  for (const g of gates) if (g.unlock?.requireItem) rs.bag[g.unlock.requireItem] = 1;
  for (const s of w.stages) for (const x of s.rewardItems || []) rs.bag[x.slug] ||= 1;
  return rs;
}
/** Every place one can walk or sail to, beginning in the towns. */
function reach(w, rs) {
  const seen = new Set(w.world.towns.map((t) => t.stageIds[0]));
  const todo = [...seen];
  while (todo.length) {
    const from = todo.shift();
    for (const g of w.S.getStageGates(w.db, w.world, { ...rs, stageId: from, currentFlyId: null }, from)) if (g.unlocked && !seen.has(g.to)) { seen.add(g.to); todo.push(g.to); }
  }
  return seen;
}

for (const id of regions) {
  test(`${id}: 이야기가 끝나도 다시 들어갈 수 있는 곳은 열려 있다`, async () => {
    const w = await openWalk(id);
    const open = reach(w, everything(w));
    expect(PLACES[id], '새 지방은 여기에도 적는다').toBeTruthy();
    expect(PLACES[id].open.filter((x) => !open.has(x))).toEqual([]);
  });

  test(`${id}: 이야기가 지나간 집은 그 장면이 끝난 뒤에만 버튼이 생기고, 같은 이름의 문과 겹치지 않는다`, async () => {
    const w = await openWalk(id);
    const rs = everything(w);
    const open = reach(w, rs);
    const data = facilities(id);
    expect(reopened(id).length).toBeGreaterThan(0);
    for (const h of reopened(id)) {
      const town = w.world.towns.find((t) => t.id === h.town);
      expect(w.stage(h.after), `${h.id} ${h.after}`).toBeTruthy();
      expect(town, `${h.id} ${h.town}`).toBeTruthy();
      const places = h.at ? [h.at] : town.stageIds;
      expect(places.some((x) => open.has(x)), `${h.id} ${places}`).toBe(true);
      const where = h.at ? { stage: h.at } : { town: h.town };
      const shown = (done) => housesAt(data, { ...where, done }).some((x) => x.id === h.id);
      expect(shown(rs.completedStages.filter((x) => x !== h.after)), h.id).toBe(false);
      expect(shown([h.after]), h.id).toBe(true);
      // While the button is there, no door of the story leads to the same building.
      for (const from of places) {
        const after = { ...rs, completedStages: rs.completedStages.slice(0, rs.completedStages.indexOf(h.after) + 1), stageId: from, currentFlyId: null };
        for (const save of [after, { ...rs, stageId: from, currentFlyId: null }]) expect(w.S.getStageGates(w.db, w.world, save, from).map((g) => g.labelKo), `${h.id} ${from}`).not.toContain(h.label);
      }
      // A person and what they say, in lines that fit; nothing under the button.
      expect(h.kind, h.id).toBe('talk');
      expect(h.sub, h.id).toBeUndefined();
      expect(h.who?.[1], h.id).toBeTruthy();
      for (const text of h.lines.flatMap((l) => l.pages)) expect(text.length, `${h.id}: ${text}`).toBeLessThanOrEqual(56);
    }
  });
}

test('신오는 집만 따로 적혀 있다: 백화점·시설 자료가 없는 지방인 그대로다', () => {
  const sinnoh = gameData('regions').find((r) => r.id === 'sinnoh');
  expect(sinnoh.features).toContain('townServices');
  expect(sinnoh.files?.facilities).toBeUndefined();
  expect(Object.keys(facilities('sinnoh')).filter((k) => !k.startsWith('_'))).toEqual(['houses']);
});

/* ------------------------------------------------------------------ on the screen */

const stand = (id, h) => h.at || gameData(`${id}_world`).towns.find((t) => t.id === h.town).stageIds[0];

for (const id of regions) {
  test(`화면 ${id}: 다시 열린 집마다 들어가 이야기를 듣고 나온다 (320px)`, async ({ page }) => {
    test.setTimeout(120000);
    await page.setViewportSize({ width: 320, height: 760 });
    const { errors, at } = await openJohto(page, { key: `dc-game:pokemon:reentry-${id}` });
    for (const [i, h] of reopened(id).entries()) {
      await at(stand(id, h), {}, id);
      if (!i) { await expect(page.locator(`[data-pk-facility="${h.id}"], [data-pk-hub-holds~="${h.id}"]`).first()).toBeVisible(); await shot(page, `${id}-street`); }
      await openPlace(page, h.id);
      const sheet = page.locator(`[data-pk-house="${h.id}"]`);
      await expect(sheet, h.id).toBeVisible();
      await expectNoOverflow(page);
      expect(await brokenImages(page), h.id).toEqual([]);
      if (!i) await shot(page, `${id}-house`);
      const next = page.locator('[data-pk-service="next"]');
      while (await next.count()) await next.first().click();
      await page.locator('[data-pk-close]').first().click();
      await expect(page.locator('.pk-modal-backdrop')).toHaveCount(0);
    }
    expect(errors).toEqual([]);
  });
}

const DOORS = [
  ['sinnoh', 'ch06_veilstone_gym', 'ch12_galactic_cyrus'], ['sinnoh', 'rt_sendoff_spring', 'pg_giratina'], ['sinnoh', 'ch09_canalave_gym', 'pg_cresselia'],
  ['sinnoh', 'ch09_canalave_gym', 'pg_darkrai'], ['sinnoh', 'bz_route_224', 'pg_shaymin'],
  ...['johto', 'kanto'].map((id) => { const to = PLACES[id].open[0]; return [id, Object.entries(gameData(`${id}_world`).gates).find(([, list]) => list.some((g) => g.to === to))[0], to]; }),
];
test('화면: 끝낸 던전에 다시 들어갔다가 나온다', async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 390, height: 844 });
  const { errors, at, region } = await openJohto(page, { key: 'dc-game:pokemon:reentry-doors' });
  for (const [id, from, to] of DOORS) {
    const bosses = gameData(`${id}_story`).stages.filter((x) => x.wildBoss);
    await at(from, { giftsClaimed: bosses.map((x) => `boss:${x.id}`), pokedexCaught: bosses.map((x) => x.wildBoss.key) }, id);
    const door = page.locator(`[data-pk-gate="${to}"]`).first();
    await expect(door, `${from} → ${to}`).toBeVisible();
    await door.click();
    await expect.poll(async () => (await region(id)).stageId, { message: to }).toBe(to);
    await expect(page.locator('.pk-stage').first()).toBeVisible();
    // Nobody waits there a second time: the one who lived there was caught.
    await expect(page.getByRole('button', { name: '전설의 포켓몬과 배틀' })).toHaveCount(0);
    await expectNoOverflow(page);
    expect(await brokenImages(page), to).toEqual([]);
    await shot(page, `${id}-${to}`);
    const out = page.locator('[data-pk-gate]:not([disabled])');
    expect(await out.count(), `${to}에서 나가는 길`).toBeGreaterThan(0);
  }
  expect(errors).toEqual([]);
});
