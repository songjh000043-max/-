/** Wild Pokémon at every place of Platinum: looked for at any time, on foot, over the water and with the three rods. */
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import { drawWild, searchSpots, spotsOf, wildIntroKo, wildPool, wildSpots } from '../../public/v2/games/pokemon/engine/wild.mjs';
import { createEmptyRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { setClockHour } from '../../public/v2/games/pokemon/engine/clock.mjs';
import { habitatLines } from '../../public/v2/games/pokemon/ui/habitats.mjs';

/** Opens a place of the board: a button of its own, or an entry of the group that holds it (`마을 시설`, `야외 활동`). */
async function openPlace(page, id) {
  const button = page.locator(`[data-pk-facility="${id}"], [data-pk-hub-holds~="${id}"]`).first();
  await button.click();
  if (await button.getAttribute('data-pk-hub-group')) await page.locator(`.pk-hub-menu [data-pk-facility="${id}"]`).click();
}

const json = (name) => JSON.parse(readFileSync(new URL(`../../public/v2/games/pokemon/data/${name}.json`, import.meta.url)));
const db = { pokedex: json('pokedex'), moves: json('moves'), abilities: json('abilities'), items: json('items'), rules: json('rules'), story: json('sinnoh_story'), world: json('sinnoh_world') };
const stage = (id) => story.getStage(db, id);
const town = (id) => db.world.towns.find((t) => t.id === id);
const chain = [];
for (let s = db.story.stages[0]; s; s = stage(s.nextStageId)) chain.push(s.id);
const HUB = { dialogueIdx: 100, trainerIdx: 100, afterDialogueIdx: 100, wildSteps: 100, bossDone: true, rivalDone: true, wildBossDone: true, rewardClaimed: true };
const RODS = { 'old-rod': 1, 'good-rod': 1, 'super-rod': 1 };
const [ROAD, FOREST] = ['ch03_route_204', 'ch04_eterna_forest'];

/** Everything before `next` done; stands in `id`. */
function save(next, id = next, extra = {}) {
  const done = next === 'ALL' ? [...chain] : chain.slice(0, chain.indexOf(next));
  const got = (key) => done.map((x) => stage(x)[key]).filter(Boolean);
  return Object.assign(createEmptyRegionState('sinnoh'), {
    started: true, starterSlug: 'turtwig', starterKey: '387', party: [createMon(db, '387', 70)], playerName: '빛나', completedStages: done, stageId: id,
    stageProgress: done.includes(id) ? { ...HUB } : { dialogueIdx: 100, trainerIdx: 0, afterDialogueIdx: 0, wildSteps: 0, wildNeed: 0 },
    hms: got('unlockHm'), badges: got('unlockBadge').map((n) => db.rules.badges[n - 1].id), visitedFlyIds: ['TWINLEAF_TOWN', ...got('unlockFly')],
    championCleared: done.includes('ch17_champion_cynthia'), ...extra,
  });
}
const keysOf = (place, spot) => [...new Set(wildPool(place).filter((e) => (e.spot || 'main') === spot && !e.championOnly).map((e) => e.key))].sort();
/** Everything met there over the day: morning, noon and night. */
const met = (place, rs, spotId, n = 1500, hours = [8, 12, 22]) => {
  const out = new Set();
  for (const hour of hours) {
    setClockHour(hour);
    for (let i = 0; i < n; i += 1) out.add(drawWild(db, place, rs, { spotId }).mon.key);
  }
  return [...out].sort();
};

test.afterEach(() => setClockHour(null));

test('출현표: 모든 도로에 걸어서 만나는 야생이 있고, 줄마다 종·레벨·확률·장소가 맞다', () => {
  for (const s of db.story.stages.filter((x) => story.isRoadStage(x))) {
    const rs = save('ALL', s.id, { hms: db.rules.hms.map((h) => h.id) });
    expect(wildSpots(db, s, rs).some((x) => x.kind === 'walk' && x.open), s.id).toBe(true);
    expect(drawWild(db, s, rs), s.id).toBeTruthy();
  }
  for (const place of [...db.story.stages, ...db.world.towns].filter((p) => wildPool(p).length)) {
    const spots = spotsOf(place);
    for (const e of wildPool(place)) {
      expect(db.pokedex.species[e.key], `${place.id} ${e.key}`).toBeTruthy();
      expect(e.minLv > 0 && e.maxLv >= e.minLv && e.maxLv <= 100 && [e.rate].flat().every((x) => x >= 0) && [e.rate].flat().some((x) => x > 0), `${place.id} ${JSON.stringify(e)}`).toBe(true);
      expect(spots.map((s) => s.id)).toContain(e.spot || 'main');
    }
    for (const s of spots) {
      expect(s.nameKo, `${place.id} ${s.id}`).toBeTruthy();
      expect(s.bg && s.enemyGround && s.playerGround, `${place.id} ${s.id}`).toBeTruthy();
    }
  }
});

test('204번도로 두 쪽과 그 사이 험한 샛길, 영원의숲은 원작 표 그대로이고, 물·낚싯대까지 모두 만난다', () => {
  const [SOUTH, PATH] = ['ch03_route_204_south', 'rt_ravaged_path'];
  for (const id of [SOUTH, ROAD]) {
    expect(keysOf(stage(id), 'main'), id).toEqual(['10', '13', '204', '265', '270', '273', '396', '399', '401', '403', '406', '41']);
    expect(keysOf(stage(id), 'surf'), id).toEqual(['54', '55']);
    expect(keysOf(stage(id), 'super'), id).toEqual(['119', '130']);
  }
  expect(keysOf(stage(PATH), 'main')).toEqual(['41', '54']);
  expect(keysOf(stage(PATH), 'surf')).toEqual(['41', '42', '54', '55']);
  expect(keysOf(stage(PATH), 'super')).toEqual(['130', '340']);
  for (const key of ['406', '427', '399', '265', '401', '266', '268', '92', '163', '267', '269', '10', '11', '13', '14', '204', '273']) expect(keysOf(stage(FOREST), 'main')).toContain(key);
  for (const id of [SOUTH, PATH, ROAD]) {
    const rs = save(ROAD, id, { hms: ['surf'], bag: { ...RODS } });
    for (const spot of ['main', 'surf', 'old', 'good', 'super']) expect(met(stage(id), rs, spot), `${id} ${spot}`).toEqual(keysOf(stage(id), spot));
    // `모험하기`: anywhere on foot, never the water.
    expect(met(stage(id), rs), id).toEqual(keysOf(stage(id), 'main'));
  }
});

test('물은 파도타기와 가진 낚싯대만큼 열리고, 모험하기는 걸어서 가는 모든 곳을 찾는다', () => {
  const s = stage('rt_oreburgh_gate');
  const rs = save('rt_route_205', s.id, { hms: [] });
  const spots = () => wildSpots(db, s, rs).map((x) => `${x.id}${x.open ? '' : ' -'}`);
  expect(spots()).toEqual(['main', 'gate_b1 -', 'surf -']);
  rs.bag = { 'old-rod': 1 };
  expect(spots().at(-1)).toBe('old');
  rs.hms.push('surf');
  expect(spots()).toEqual(['main', 'gate_b1 -', 'surf', 'old']);
  rs.hms.push('rock-smash');
  expect(spots()).toEqual(['main', 'gate_b1', 'surf', 'old']);
  for (let i = 0; i < 30; i += 1) {
    const found = drawWild(db, s, rs, { spotId: 'old' });
    expect(found.mon.key).toBe('129');
    expect(wildIntroKo(found)).toBe('낚아 올린 야생 잉어킹이 나타났다!');
  }
  // An old save may still remember a spot once chosen: nobody asks for it any more.
  rs.stageProgress.spot = 'surf';
  expect(searchSpots(db, s, rs).map((x) => x.id)).toEqual(['main', 'gate_b1']);
  const seen = new Set(Array.from({ length: 200 }, () => story.findWild(db, s, rs, { roamers: false }).spot.id));
  expect([...seen].sort()).toEqual(['gate_b1', 'main']);
  expect(story.findWild(db, s, rs, { roamers: false, spotId: 'surf' }).spot.kind).toBe('surf');
  rs.hms = [];
  expect(story.findWild(db, s, rs, { roamers: false, spotId: 'surf' })).toBeNull();
  expect(searchSpots(db, s, rs).map((x) => x.id)).toEqual(['main']);
  // Places with names of their own no longer hang on the road beside them.
  for (const id of ['rt_route_205', 'rt_route_205_north', 'rt_route_206', 'ch05_route_206_207', 'ch06_route_209', 'side_lost_tower', 'ch07_route_214', 'ch07_route_214_213', 'ch11_route_216', 'ch11_route_216_217']) {
    expect(wildSpots(db, stage(id), save('ALL', id)).filter((x) => x.kind === 'walk').map((x) => x.id), id).toEqual(['main']);
  }
});

test('트레이너가 기다려도 야생을 찾을 수 있고, 스프레이를 뿌리면 쉬며, 이야기는 그대로다', () => {
  for (const id of [ROAD, FOREST]) {
    const rs = save(id);
    expect(story.getStageProgressSummary(db, rs).phase, id).toBe('trainer');
    const before = structuredClone(rs.stageProgress);
    for (let i = 0; i < 50; i += 1) expect(story.findWild(db, stage(id), rs)).toBeTruthy();
    expect(rs.stageProgress).toEqual(before);
    rs.repelRemaining = 2;
    expect(story.findWild(db, stage(id), rs)).toBeNull();
    // Nobody left to fight, or the road is over: while the spray is on, still nobody wild.
    rs.stageProgress.trainerIdx = (stage(id).trainers || []).length;
    expect(story.findWild(db, stage(id), rs), `${id}: 다 이긴 길`).toBeNull();
    rs.completedStages.push(id);
    expect(story.findWild(db, stage(id), rs), `${id}: 지나온 길`).toBeNull();
    rs.repelRemaining = 0;
    expect(story.findWild(db, stage(id), rs), `${id}: 스프레이가 없으면`).toBeTruthy();
  }
});

test('호수·골짜기발전소 앞·신수유적·마을 물가에도 야생이 산다', () => {
  for (const id of ['ch10_lake_verity', 'ch10_lake_valor', 'ch11_lake_acuity', 'ch03_windworks_gate']) {
    const rs = save('ALL', id);
    expect(drawWild(db, stage(id), rs), id).toBeTruthy();
    expect(keysOf(stage(id), 'surf').length, id).toBeGreaterThan(0);
  }
  const rs = save('ALL', 'ch06_solaceon_ruins');
  for (const spot of ['ruins', 'ruins_deep']) expect(met(stage('ch06_solaceon_ruins'), rs, spot, 200).every((k) => k.startsWith('201')), spot).toBe(true);
  expect(wildPool(town('solaceon'))).toEqual([]);
  for (const id of ['twinleaf', 'eterna', 'pastoria', 'celestic', 'canalave', 'sunyshore', 'league']) {
    expect(wildSpots(db, town(id), { bag: {}, hms: [] }).filter((s) => s.open), id).toEqual([]);
    expect(wildSpots(db, town(id), { bag: RODS, hms: ['surf'] }).map((s) => s.id), id).toEqual(['surf', 'old', 'good', 'super']);
  }
});

test('포켓몬저택 뒤뜰: 챔피언이 되면 날마다 다른 한 종이 더 나온다', () => {
  const s = stage('rt_trophy_garden');
  const garden = (rs) => wildSpots(db, s, rs).find((x) => x.id === 'main');
  expect(garden(save('ch12_galactic_hq', 'rt_trophy_garden')).todayKo).toBe('');
  const rs = save('ALL', 'rt_trophy_garden');
  const daily = s.encounters.pool.filter((e) => e.daily);
  const today = met(s, rs, 'main').filter((k) => daily.some((e) => e.key === k));
  expect(daily.length).toBeGreaterThan(7);
  expect(today).toHaveLength(1);
  expect(garden(rs).todayKo).toBe(`오늘은 ${db.pokedex.species[today[0]].nameKo}`);
});

test('도감 서식지: 같은 길은 한 줄로, 물은 방법마다 한 줄로 나온다', () => {
  const lines = (key) => habitatLines(db, {}, key);
  expect(lines('41')).toContain('야생 · 험한 샛길 (Lv.3~6)');
  expect(lines('129')).toContain('낡은낚싯대 · 할 수 있는 모든 곳 (Lv.3~15)');
  for (const key of Object.keys(db.pokedex.species)) {
    const places = lines(key).map((l) => l.replace(/ \(Lv.*$/, ''));
    expect(new Set(places).size, `${key} ${places.join(' / ')}`).toBe(places.length);
  }
});

/* ------------------------------------------------------------------ */

async function open(page, size) {
  await page.setViewportSize(size);
  page.setDefaultTimeout(10000);
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async () => {
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), { store: { key: 'dc-game:pokemon:wild-test', set() {} }, points: { balance: () => 5000, spend: () => true } });
  });
  const button = (name) => page.locator(`.pk-controls-slot [data-pk-facility="${name}"], .pk-controls-slot [data-pk-action="${name}"], .pk-controls-slot [data-pk-hub-holds~="${name}"]`).first();
  const region = () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
  return {
    button,
    region,
    show: (rs) => page.evaluate(async (over) => {
      const state = window.__pkDebug.getState();
      Object.assign(state, { currentRegion: 'sinnoh', speedMode: false });
      Object.assign(state.regions.sinnoh, { currentFlyId: null, stageProgressMemo: {}, activeBattle: null, repelRemaining: 0 }, over);
      await window.__pkDebug.setState(state);
    }, rs),
    /** The wild battle that is on: checked, then run from until the place is back. */
    async wild(check) {
      await expect.poll(async () => (await region()).activeBattle?.kind).toBe('wild');
      check((await region()).activeBattle);
      await expect(async () => {
        const run = page.locator('.pk-cmd-run:enabled');
        if (await run.count()) await run.click({ timeout: 1000 });
        expect((await region()).activeBattle).toBeFalsy();
      }).toPass({ timeout: 20000 });
    },
    async fits() {
      const over = await page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight]);
      expect(Math.max(...over), String(over)).toBeLessThanOrEqual(0);
    },
    shot: async (name) => {
      if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/${name}-${size.width}.png` });
    },
  };
}

for (const size of [{ width: 1280, height: 800 }, { width: 320, height: 640 }]) {
  test(`화면(${size.width}): 트레이너 앞에서 야생을 찾고, 물 위로 나가고, 마을 물가와 신수유적에도 간다`, { tag: '@clock' }, async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const ui = await open(page, size);
    await ui.show(save(ROAD, ROAD, { bag: { 'old-rod': 1 }, hms: ['surf'] }));
    await expect(ui.button('wild')).toContainText(/모험하기\s*트레이너 \d+명 남음/);
    await expect(ui.button('search')).toHaveCount(0);
    await ui.fits();
    await ui.shot('wild-trainer');
    const before = (await ui.region()).stageProgress;
    await page.evaluate(async () => {
      const s = window.__pkDebug.getState();
      const progress = s.regions.sinnoh.stageProgress;
      progress.faced = progress.trainerIdx || 0; // beaten by this trainer before: the road is a road again
      await window.__pkDebug.setState(s);
      Math.random = () => 0.9;
    });
    await ui.button('wild').click();
    await ui.wild((b) => expect(b.bg).toContain('bg/'));
    await expect(ui.button('wild')).toContainText(/모험하기\s*트레이너 \d+명 남음/);
    expect((await ui.region()).stageProgress).toMatchObject({ trainerIdx: before.trainerIdx });

    // The player is where they are: nothing to choose. The water has a button of its own, and the search stays on foot.
    await expect(page.locator('.pk-controls-slot')).not.toContainText('장소 고르기');
    await openPlace(page, 'wild_surf');
    await ui.wild((b) => {
      expect(b.stageId).toBe(ROAD);
      expect(['54', '55']).toContain(b.enemySide.team[0].key);
      expect(b.bg).toContain('water');
    });
    expect((await ui.region()).stageProgress).toMatchObject({ trainerIdx: before.trainerIdx });
    await expect(ui.button('wild')).toContainText(/모험하기\s*트레이너 \d+명 남음/);
    await expect(ui.button('wild_fish')).toBeVisible();
    await ui.button('wild_surf').click();
    await ui.shot('wild-outdoors');
    await page.keyboard.press('Escape');

    await ui.show(save(ROAD, ROAD, { repelRemaining: 2, hms: ['surf'] }));
    await expect(ui.button('wild')).toContainText(/트레이너 \d+명 남음/);
    await openPlace(page, 'wild_surf');
    await expect(page.locator('.pk-alert').filter({ hasText: '스프레이가 켜져 있어서' })).toBeVisible();
    expect((await ui.region()).activeBattle).toBeFalsy();
    await ui.show(save(ROAD, ROAD));
    await expect(ui.button('wild')).toBeVisible();
    await expect(ui.button('wild_surf')).toHaveCount(0); // not learned yet

    // Every trainer beaten: only wild Pokémon are left on the road.
    const trainerWins = Object.fromEntries((stage(ROAD).extraTrainers || []).map((t) => [t.id, 0]));
    await ui.show(save('ALL', ROAD, { trainerWins }));
    await expect(ui.button('wild')).toHaveText('모험하기');
    await page.evaluate(() => { Math.random = () => 0; }); // somebody beside the road would step up at this roll
    await ui.button('wild').click();
    await ui.wild((b) => expect(b.stageId).toBe(ROAD));
    await page.evaluate(() => { Math.random = () => 0.9; });

    // A lake after its story: the search is there, without a spray.
    await ui.show(save('ch11_route_216', 'ch10_lake_verity'));
    await expect(ui.button('wild')).toContainText('모험하기');
    await expect(ui.button('repel')).toHaveCount(0);
    await ui.button('wild').click();
    await ui.wild((b) => expect(['396', '399', '337', '338']).toContain(b.enemySide.team[0].key));

    // Towns: the battle ends where it began and the story does not move.
    const rs = save('ch10_lake_verity', 'ch10_lake_verity', { currentFlyId: 'CANALAVE_CITY', bag: { 'old-rod': 1 }, stageProgress: { dialogueIdx: 0 } });
    await ui.show(rs);
    await expect(ui.button('wild_fish')).toBeVisible();
    await openPlace(page, 'wild_surf');
    await ui.wild((b) => expect(b).toMatchObject({ stageId: null, special: { kind: 'wild' } }));
    await expect(ui.button('wild_surf')).toBeVisible();
    expect(await ui.region()).toMatchObject({ stageId: rs.stageId, currentFlyId: 'CANALAVE_CITY', completedStages: rs.completedStages });
    // The ruins beside Solaceon Town are a place of their own.
    await ui.show(save('ALL', 'ch06_solaceon_ruins'));
    await expect(page.locator('.pk-town-name')).toHaveText('신수유적');
    await ui.button('wild').click();
    await ui.wild((b) => expect(b.enemySide.team[0].key).toMatch(/^201/));
    await ui.fits();
    expect(errors).toEqual([]);
  });
}
