/** Johto, Wave 2-A: the world graph (gates, towns, scenes), the walk along the whole story, and the town map with its inner places and heads. */
import { test, expect } from '@playwright/test';
import { canUsePokemonCenter, getStage, getStageGates, getTownForStage, nextStoryHop, placeOf, travelThroughGate } from '../../public/v2/games/pokemon/engine/story.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { mustCount, recordTrainerWin } from '../../public/v2/games/pokemon/engine/trainers.mjs';
import { gameData, installMapSeat } from './games-kit.mjs';

const world = gameData('johto_world');
const map = gameData('johto_map_info');
const data = gameData('johto_story');
const db = {
  ...Object.fromEntries(['pokedex', 'moves', 'abilities', 'items'].map((name) => [name, gameData(name)])),
  region: gameData('regions').find((r) => r.id === 'johto'), rules: { ...gameData('rules'), ...gameData('johto_rules') },
  story: { ...data, stages: data.stages.map((s) => (s.id === 'jh02_route_30' ? { storyAfter: 'jh01_catch_lesson', ...s } : s)) }, world, mapInfo: map,
};
const ids = data.stages.map((s) => s.id);
const edges = Object.entries(world.gates).flatMap(([from, list]) => list.map((g) => ({ from, ...g })));
const BASE = `http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/`;

/* ------------------------------------------------------------------ graph */

test('게이트: 143개와 이야기 자리 86개, 모두 있는 곳으로 이어지고 돌아오는 길이 있으며 고아가 없다', () => {
  expect(ids.length).toBe(108);
  expect(Object.keys(world.stageToMapId).sort()).toEqual([...ids].sort());
  const known = new Set(ids);
  expect(edges.filter((g) => !known.has(g.from) || !known.has(g.to) || g.from === g.to)).toEqual([]);
  expect(new Set(edges.map((g) => `${g.from}>${g.to}`)).size).toBe(edges.length);
  expect([edges.filter((g) => g.kind !== 'story').length, edges.filter((g) => g.kind === 'story').length]).toEqual([143, 86]);
  // Down the ledges of Route 45 only (a scene ends in the place it is told in).
  const oneWay = edges.filter((g) => !world.gates[g.to]?.some((back) => back.to === g.from) && world.sceneOf[g.to] !== g.from);
  expect(oneWay.map((g) => [g.from, g.to, g.oneWay])).toEqual([['jrt_route_45', 'jrt_route_46', true]]);
  const reached = new Set([ids[0]]);
  for (const id of reached) {
    for (const g of world.gates[id] || []) reached.add(g.to);
    const next = data.stages.find((s) => s.id === id).nextStageId;
    if (next) reached.add(next);
  }
  expect(ids.filter((id) => !reached.has(id))).toEqual([]);
  for (const g of edges) {
    expect(g.labelKo, `${g.from}>${g.to}`).toMatch(/[가-힣]/);
    for (const id of [g.unlock?.requireStageCleared, g.after, g.until].flat().filter(Boolean)) expect(known.has(id), `${g.from}>${g.to} ${id}`).toBe(true);
    if (g.unlock?.hmPath) expect(world.hmPaths[g.unlock.hmPath], `${g.from}>${g.to}`).toBeTruthy();
  }
});

test('이웃만 잇는다: 지도에서 맞닿은 곳끼리이고, 관동으로 나가는 길은 없다', () => {
  const rects = new Map([...map.places, ...map.terrain].map((e) => [e.id, e.rects || [e.rect]]));
  const gap = (a, b) => Math.min(...rects.get(a).flatMap((p) => rects.get(b).map((q) => Math.max(q[0] - p[0] - p[2], p[0] - q[0] - q[2], q[1] - p[1] - p[3], p[1] - q[1] - q[3], 0))));
  const far = edges.filter((g) => g.kind !== 'story' && gap(world.stageToMapId[g.from], world.stageToMapId[g.to]) > 8).map((g) => `${g.from}>${g.to}`);
  // The water under Union Cave comes out at the ruins.
  expect(far.sort()).toEqual(['jh03_union_cave>jrt_ruins_of_alph', 'jrt_ruins_of_alph>jh03_union_cave']);
  // HGSS: Kanto starts with Route 22 behind the Reception Gate, and across the sea from Olivine.
  expect(edges.filter((g) => /관동|석영시티|태초|상록|22번|배를 타고/.test(g.labelKo))).toEqual([]);
  expect(world.gates.jh11_reception_gate.map((g) => g.to).sort()).toEqual(['jh11_route_26', 'jh11_victory_road', 'jpg_route_28']);
});

test('마을 15곳과 이야기 자리 43곳: 마을·센터·장면이 서로 맞고 32번도로는 도로로 남는다', () => {
  expect([world.towns.length, new Set(world.towns.map((t) => t.id)).size, Object.keys(world.sceneOf).length]).toEqual([15, 15, 43]);
  for (const [scene, place] of Object.entries(world.sceneOf)) {
    expect(ids, scene).toContain(place);
    expect(world.sceneOf[place], `${scene}: 장면이 장면을 가리키지 않는다`).toBeUndefined();
  }
  const townIds = new Set(world.towns.map((t) => t.id));
  for (const [id, town] of Object.entries(world.stageToTownId)) expect([ids.includes(id), townIds.has(town)], id).toEqual([true, true]);
  for (const t of world.towns) {
    for (const id of t.stageIds) expect(ids, t.id).toContain(id);
    expect([...map.places, ...map.terrain].some((e) => e.id === t.mapId), t.id).toBe(true);
  }
  const at = (id) => ({ ...createEmptyRegionState('johto'), started: true, stageId: id });
  expect(getTownForStage(world, 'jh03_route_32')).toBeNull();
  expect(canUsePokemonCenter(db, at('jh03_route_32'), world)).toBe(true);
  expect(canUsePokemonCenter(db, at('jh03_route_33'), world)).toBe(false);
  expect(canUsePokemonCenter(db, at('jh01_home_intro'), world)).toBe(false);
  expect(canUsePokemonCenter(db, at('jh04_goldenrod_city'), world)).toBe(true);
});

/* ------------------------------------------------------------------ the walk */

const chain = [];
for (let s = db.story.stages[0]; s; s = getStage(db, s.nextStageId)) chain.push(s.id);
const HUB = { dialogueIdx: 999, afterDialogueIdx: 999, trainerIdx: 999, bossDone: true, rivalDone: true, wildBossDone: true };
/** Badges in the order they are won: seven gyms, then the Dragon's Den. */
const badgeStages = [...chain.filter((id) => id.endsWith('_gym')).slice(0, 7), 'jh09_dragons_den'];
/** Stands in the last stage of the first `n` of the story, with what they give. */
function afterStages(n, cover) {
  const done = chain.slice(0, n);
  return normalizeRegionState({
    ...createEmptyRegionState('johto'), started: true, starterSlug: 'chikorita', starterKey: '152', party: [createMon(db, '152', 60)],
    completedStages: done, stageId: done.at(-1), stageProgress: { ...HUB }, johto: { cover: done.includes('jh08_radio_tower_top') ? cover : null },
    hms: db.rules.hms.filter((h) => done.includes(h.unlockStageId)).map((h) => h.id),
    badges: badgeStages.flatMap((id, i) => (done.includes(id) ? [db.rules.badges[i].id] : [])),
    bag: done.includes('jh04_flower_shop') ? { 'squirt-bottle': 1 } : {}, championCleared: done.includes('jh12_champion_lance'),
  }, 'johto');
}

/** Wins against everyone who stands in the way on: a place on the way is walked through, not past. */
function beatAll(rs) {
  for (const { trainer, extra } of mustCount(db, rs, getStage(db, rs.stageId, rs)).rest) {
    if (extra) recordTrainerWin(rs, trainer);
    else rs.stageProgress.trainerIdx = (rs.stageProgress.trainerIdx || 0) + 1;
  }
}

for (const cover of ['250', '249']) {
  test(`이야기 79칸을 안내(다음 문)만 따라 끝까지 걸을 수 있다: 고른 깃털 ${cover}`, () => {
    expect(chain.length).toBe(79);
    const stuck = [];
    for (let i = 0; i < chain.length - 1; i += 1) {
      const next = chain[i + 1];
      // From room to room the League leads on by itself.
      if (getStage(db, chain[i]).type === 'league' && getStage(db, next).type === 'league') continue;
      const rs = afterStages(i + 1, cover);
      const path = [rs.stageId];
      while (rs.stageId !== next && path.length < 30) {
        beatAll(rs);
        const hop = nextStoryHop(db, world, rs);
        // The legend waits at the top of a tower or deep below the islands: the way there has to be walked.
        if (hop?.gate.ownLock && getStage(db, rs.stageId).passage) rs.completedStages.push(rs.stageId);
        else if (!hop || !travelThroughGate(db, world, rs, hop.gate.to).ok) break;
        path.push(rs.stageId);
      }
      if (rs.stageId !== next) stuck.push(`${next}: ${path.join(' > ')}`);
    }
    expect(stuck).toEqual([]);
  });
}

test('이야기 자리의 문은 제때만 있고, 고른 깃털에 따라 방울탑이나 소용돌이섬에서 열린다', () => {
  const to = (rs, from) => getStageGates(db, world, rs, from).map((g) => g.to);
  const until = chain.indexOf('jh10_cover_legend');
  for (const [cover, here, other] of [['250', 'jrt_bell_tower', 'jrt_whirl_islands'], ['249', 'jrt_whirl_islands', 'jrt_bell_tower']]) {
    const rs = afterStages(until, cover);
    expect(to(rs, here), cover).toContain('jh10_cover_legend');
    // Locked at the entrance, open once the place is walked.
    const top = () => getStageGates(db, world, rs, here).find((g) => g.to === 'jh10_cover_legend');
    expect([top().unlocked, top().lockReasonKo], cover).toEqual([false, expect.stringMatching(/가면 열려요$/)]);
    rs.completedStages.push(here);
    expect(top().unlocked, cover).toBe(true);
    expect(to(rs, other), cover).not.toContain('jh10_cover_legend');
    // Back out of the scene: to the very place it is told at.
    expect(to(rs, 'jh10_cover_legend')[0], cover).toBe(here);
    expect(to(rs, 'jh10_cover_legend'), cover).not.toContain(other);
    Object.assign(rs, { stageId: 'jh10_cover_legend', stageProgress: { dialogueIdx: 0 } });
    expect(to(rs, 'jh10_cover_legend'), cover).toEqual([here, ...world.gates[here].filter((g) => g.kind !== 'story').map((g) => g.to)]);
  }
  const early = afterStages(3, null);
  expect(to(early, 'jh01_route_29')).not.toContain('jh01_catch_lesson');
  expect(placeOf(world, 'jh01_catch_lesson')).toBe('jh01_route_29');
  const locked = getStageGates(db, world, early, 'jh01_route_29').find((g) => g.to === 'jrt_route_46');
  expect([locked.unlocked, locked.lockReasonKo]).toEqual([false, '포켓몬 잡는 법을 배우면 열려요']);
});

/* ------------------------------------------------------------------ town map */

async function mountMap(page, region, opts, width = 390) {
  await page.setViewportSize({ width, height: 844 });
  const failed = [];
  page.on('response', (r) => { if (r.status() >= 400) failed.push(r.url()); });
  page.on('pageerror', (e) => failed.push(e.message));
  await page.goto(`${BASE}style.css`);
  await page.setContent('<!doctype html><div class="game-host" data-game="pokemon"><div class="pk-modal pk-win"></div></div>');
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.addStyleTag({ url: `${BASE}style.css` });
  await page.evaluate(installMapSeat);
  await page.evaluate(async ([base, id, given]) => {
    const { loadTownMap, createTownMapView } = await import(`${base}ui/town_map.mjs`);
    (await import(`${base}ui/menu_kit.mjs`)).ensureMenuStyles(); // the window's own styles: what stands around the map
    const json = (name) => fetch(`${base}data/${name}.json`).then((r) => r.json());
    const db = { region: (await json('regions')).find((r) => r.id === id), world: await json(`${id}_world`) };
    await loadTownMap(db);
    window.__did = [];
    window.__seatMap((onWords) => createTownMapView({
      db, ...given, onWords, visited: new Set(given.visited), onFly: (to) => window.__did.push(['fly', to]),
      onLead: (to, fly) => window.__did.push(['lead', to, Boolean(fly)]),
    }), document.querySelector('.pk-modal'));
  }, [BASE, region, opts]);
  return failed;
}

for (const width of [1200, 390]) {
  test(`타운맵(${width}): 마을 안의 곳은 이름을 눌러 보고, 돌아오며, 성도 머리 그림이 선다`, async ({ page }) => {
    const failed = await mountMap(page, 'johto', { visited: ['VIOLET_CITY', 'GOLDENROD_CITY', 'ECRUTEAK_CITY'], currentMapId: 'ROUTE_31', playerGender: 'female', flyUnlocked: true }, width);
    await expect(page.locator('.pk-tmap-player-head')).toHaveAttribute('src', /ui\/johto\/head_female\.png$/);
    await page.locator('[data-pk-map-zone="VIOLET_CITY"]').focus();
    await expect(page.locator('.pk-map-name')).toHaveText('도라지시티');
    const inner = page.locator('[data-pk-map-inner="SPROUT_TOWER"]');
    await expect(inner).toHaveText('모다피의 탑');
    await expect(page.locator('.pk-tmap-tag')).toHaveCount(1);
    // The names to press are 28px high and take a press 5px beyond their border.
    expect(await page.locator('button.pk-tmap-tag').evaluateAll((list) => list.flatMap((b) => {
      b.scrollIntoView({ block: 'center' });
      const r = b.getBoundingClientRect();
      return [r.top - 5, r.bottom + 5].map((y) => document.elementFromPoint(r.left + r.width / 2, y) === b);
    }))).not.toContain(false);
    await inner.click();
    await expect(page.locator('.pk-map-name')).toHaveText('모다피의 탑');
    await page.locator('[data-pk-map-inner="VIOLET_CITY"]').click();
    await expect(page.locator('.pk-map-name')).toHaveText('도라지시티');
    // Every place that lies under a town can be reached from it.
    const hidden = map.terrain.filter((t) => map.places.some((p) => t.rect[0] >= p.rect[0] && t.rect[1] >= p.rect[1] && t.rect[0] + t.rect[2] <= p.rect[0] + p.rect[2] && t.rect[1] + t.rect[3] <= p.rect[1] + p.rect[3]));
    expect(hidden.length).toBe(12);
    const found = [];
    for (const p of map.places) {
      await page.locator(`[data-pk-map-zone="${p.id}"]`).focus();
      found.push(...await page.locator('[data-pk-map-inner]').evaluateAll((list) => list.map((n) => n.dataset.pkMapInner)));
    }
    expect(found.sort()).toEqual(hidden.map((t) => t.id).sort());
    if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/johto-inner-${width}.png` });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    expect(failed).toEqual([]);
  });
}

test('타운맵: 마을에 덮인 소문의 ?도 눌리고, 떠도는 두 마리가 있는 도로에 그려진다', async ({ page }) => {
  const roam = (key, mapId) => ({ stageId: 'x', mapId, roamKey: key, titleKo: key, state: 'roaming', hintKo: `${key} 근처` });
  const failed = await mountMap(page, 'johto', {
    visited: ['ECRUTEAK_CITY'], currentMapId: 'ROUTE_29', flyUnlocked: true,
    leads: [{ stageId: 'jrt_bell_tower', mapId: 'BELL_TOWER', titleKo: '방울탑', state: 'open', hintKo: '방울 소리' }, roam('243', 'ROUTE_38'), roam('244', 'ROUTE_38')],
  });
  await page.locator('[data-pk-map-zone="BELL_TOWER"] .pk-tmap-mark').click();
  expect(await page.evaluate(() => window.__did)).toEqual([['lead', 'BELL_TOWER', true]]);
  // The other corner of the city is still the city.
  const city = await page.locator('[data-pk-map-zone="ECRUTEAK_CITY"]').boundingBox();
  await page.mouse.click(city.x + 4, city.y + city.height - 4);
  await expect(page.locator('.pk-map-name')).toHaveText('인주시티');
  await page.locator('.pk-map-fly').click();
  expect(await page.evaluate(() => window.__did.at(-1))).toEqual(['fly', 'ECRUTEAK_CITY']);
  const heads = page.locator('[data-pk-map-roam]');
  await expect(heads).toHaveCount(2);
  await expect(heads.first()).toHaveAttribute('src', /roam_raikou\.png$/);
  await expect.poll(() => heads.evaluateAll((list) => list.every((n) => n.naturalWidth > 0))).toBe(true);
  const [a, b] = await heads.evaluateAll((list) => list.map((n) => n.getBoundingClientRect().x));
  expect(b).toBeGreaterThan(a);
  expect(failed).toEqual([]);
});

test('신오 타운맵은 그대로다: 머리 그림, 건물 이름은 글자뿐', async ({ page }) => {
  const failed = await mountMap(page, 'sinnoh', { visited: ['JUBILIFE_CITY'], currentMapId: 'JUBILIFE_CITY', flyUnlocked: true });
  await expect(page.locator('.pk-tmap-player-head')).toHaveAttribute('src', /ui\/map\/head_male\.png$/);
  for (const p of gameData('sinnoh_map_info').places) {
    await page.locator(`[data-pk-map-zone="${p.id}"]`).focus();
    await expect(page.locator('[data-pk-map-inner]'), p.id).toHaveCount(0);
  }
  expect(failed).toEqual([]);
});

test('타운맵의 바다: 지도 바깥의 여백은 그 지방 지도 그림의 가장자리 색이다', async ({ page }) => {
  const sea = async (region) => {
    await mountMap(page, region, { visited: [], flyUnlocked: true });
    await expect(page.locator('.pk-tmap-img')).toHaveAttribute('src', /./);
    return page.locator('.pk-tmap').evaluate((n) => getComputedStyle(n).backgroundColor);
  };
  expect([await sea('kanto'), await sea('sinnoh'), await sea('johto'), await sea('hoenn'), await sea('unova')])
    .toEqual(['rgb(160, 197, 255)', 'rgb(24, 164, 189)', 'rgb(74, 169, 196)', 'rgb(160, 197, 255)', 'rgb(35, 66, 47)']);
});
