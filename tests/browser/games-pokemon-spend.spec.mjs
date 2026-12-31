/** 학습 포인트를 쓰는 곳: 다른 곳으로 이동·공중날기·낚시·소중한 도구·필드 행동·포켓몬센터가 1 P씩, 안 되는 일은 0 P. */
import { test, expect } from '@playwright/test';
import { shakeTree, treeKind } from '../../public/v2/games/pokemon/engine/headbutt.mjs';
import { applyHoney } from '../../public/v2/games/pokemon/engine/honey.mjs';
import { teachMachine } from '../../public/v2/games/pokemon/engine/machines.mjs';
import { canPay, costTag, gateCost, itemUseCost, payThenDo } from '../../public/v2/games/pokemon/engine/points.mjs';
import { trainerNo } from '../../public/v2/games/pokemon/engine/people.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { runSpeedMode } from '../../public/v2/games/pokemon/engine/speed.mjs';
import { createEmptyRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import { gameData, openGame, openJohto, openPlace, patchState } from './games-kit.mjs';

const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items', 'rules'].map((name) => [name, gameData(name)]));
const load = (id) => ({ ...shared, region: gameData('regions').find((r) => r.id === id), rules: { ...shared.rules, ...gameData(`${id}_rules`) }, story: gameData(`${id}_story`), world: gameData(`${id}_world`) });
/** Every region with a story to play. */
const REGIONS = gameData('regions').filter((r) => r.startStageId).map((r) => [r.shortKo || r.nameKo, load(r.id)])
  .filter(([, db]) => db.story.stages.length > 2); // 뼈대만 있는 지방(호연 Wave 1)은 이야기가 들어오면 저절로 들어온다
const [sinnoh, johto] = ['sinnoh', 'johto'].map((id) => REGIONS.find(([, db]) => db.region.id === id)[1]);

/** A purse of `left` points that remembers what was paid. */
const purse = (left) => {
  const paid = [];
  return { paid, points: { balance: () => left, spend: async (n, why) => { if (left < n) return false; left -= n; paid.push([n, why]); return true; } } };
};

/** Everything of the story done, standing in `stageId`. */
const stand = (db, id, stageId, extra = {}) => Object.assign(createEmptyRegionState(id), {
  started: true, championCleared: true, completedStages: db.story.stages.map((s) => s.id), hms: db.rules.hms.map((h) => h.id), badges: db.rules.badges.map((b) => b.id),
  visitedFlyIds: db.story.stages.map((s) => s.unlockFly).filter(Boolean), stageId, stageProgress: { dialogueIdx: 999, afterDialogueIdx: 999, trainerIdx: 999, bossDone: true, rivalDone: true, wildBossDone: true, rewardClaimed: true }, party: [createMon(db, '143', 30)], ...extra,
});

test('규칙: 값은 한 번에 1 P이고, 센터도 1 P, 원래 있던 값은 그대로다', () => {
  for (const [name, db] of REGIONS) {
    expect(db.rules.pointCosts, name).toMatchObject({ battleTurn: 1, pokemonCenter: 1, gate: 1, fly: 1, fish: 1, item: 1, field: 1, gift: 1, look: 1, rename: 3 });
  }
  expect([costTag(1), costTag(0)]).toEqual([' · 1 P', '']);
  expect([canPay(purse(1), 1), canPay(purse(0), 1), canPay(purse(0), 0)]).toEqual([true, false, true]);
});

test('규칙: 다른 곳으로 가는 길은 어느 쪽이든 1 P, 같은 마을과 지도의 같은 곳 안은 0 P', () => {
  const cost = (db, a, b) => [gateCost(db, db.world, a, b), gateCost(db, db.world, b, a)];
  for (const [a, b, want] of [
    ['ch01_route_202', 'ch02_jubilife', 1], ['ch02_jubilife', 'ch02_route_203', 1], ['ch09_canalave_gym', 'ch09_iron_island', 1],
    ['rt_route_206', 'ch05_wayward_cave', 0], ['ch01_sandgem_lab', 'pg_rowan_lab', 0],
  ]) expect(cost(sinnoh, a, b), `${a} ↔ ${b}`).toEqual([want, want]);
  for (const [a, b, want] of [
    ['jh01_home_intro', 'jh01_route_29', 1], ['jh01_route_29', 'jh01_cherrygrove', 1], ['jh01_home_intro', 'jh01_elm_lab', 0], ['jh01_cherrygrove', 'jh01_cherrygrove_rival', 0],
  ]) expect(cost(johto, a, b), `${a} ↔ ${b}`).toEqual([want, want]);
  // Every exit of every region: never more than a point, and free exactly where the map does not change.
  for (const [name, db] of REGIONS) {
    const { gates, stageToMapId: map, stageToTownId: town } = db.world;
    const seen = { 0: 0, 1: 0 };
    for (const [from, list] of Object.entries(gates)) {
      for (const { to } of list) {
        const c = gateCost(db, db.world, from, to);
        const inside = (map[from] && map[from] === map[to]) || (town[from] && town[from] === town[to]);
        expect(c, `${name} ${from} → ${to}`).toBe(inside ? 0 : 1);
        seen[c] += 1;
      }
    }
    expect(Math.min(seen[0], seen[1]), `${name} ${JSON.stringify(seen)}`).toBeGreaterThan(50);
  }
});

test('규칙: 포켓몬을 바꾸는 도구만 1 P이고, 회복약·스프레이·비드로·노력치 도구·지닌 도구는 0 P', () => {
  const PAID = ['rare-candy', 'fire-stone', 'metal-coat', 'linking-cord', 'ability-capsule', 'ability-patch', 'bottle-cap', 'gold-bottle-cap', 'pp-up', 'pp-max', 'heart-scale', 'adamant-mint', 'tm-earthquake', 'tm-dig'];
  const FREE = ['potion', 'full-restore', 'revive', 'ether', 'repel', 'max-repel', 'black-flute', 'white-flute', 'pomeg-berry', 'protein', 'oran-berry', 'leftovers', 'poke-ball', 'escape-rope', 'honey', 'tm-none', 'no-such-item'];
  for (const [name, db] of REGIONS) {
    expect(PAID.filter((slug) => !slug.startsWith('tm-') && !db.items[slug]), name).toEqual([]);
    for (const slug of PAID) expect(itemUseCost(db, slug), `${name} ${slug}`).toBe(1);
    for (const slug of FREE) expect(itemUseCost(db, slug), `${name} ${slug}`).toBe(0);
    // Whatever makes a Pokémon of the region evolve when used is one of them.
    const evo = new Set(Object.values(db.pokedex.species).flatMap((sp) => sp.evolutions || []).map((e) => e.item).filter(Boolean));
    expect(evo.size).toBeGreaterThan(10);
    for (const slug of evo) expect(itemUseCost(db, slug), `${name} ${slug}`).toBe(1);
  }
});

const NOW = Date.UTC(2026, 0, 5, 3);
const TREES = 'jh02_route_31';
/** Each deed as the game runs it: `[name, db, save, cost, run]`. */
const deeds = () => {
  const mon = createMon(johto, '152', 12);
  const old = createMon(sinnoh, '143', 40, { moves: ['tackle'] });
  const still = [0, 1, 2, 3, 4].find((n) => treeKind(trainerNo('금선', 'female'), TREES, n) === 'none'); // remembered once shaken
  const lesson = shared.pokedex.species['143'].levelUpMoves.find(([lv, m]) => lv <= 40 && m !== 'tackle')[1];
  return [
    ['신오 이동', sinnoh, stand(sinnoh, 'sinnoh', 'ch01_route_202'), (r) => gateCost(sinnoh, sinnoh.world, r.from, r.to), (rs) => story.travelThroughGate(sinnoh, sinnoh.world, rs, 'ch02_jubilife')],
    ['성도 이동', johto, stand(johto, 'johto', 'jh01_route_29'), (r) => gateCost(johto, johto.world, r.from, r.to), (rs) => story.travelThroughGate(johto, johto.world, rs, 'jh01_cherrygrove')],
    ['공중날기', sinnoh, stand(sinnoh, 'sinnoh', 'ch01_route_202'), 1, (rs) => { const to = story.flyTo(sinnoh, rs, 'JUBILIFE_CITY'); if (to.ok) rs.currentFlyId = to.flyId; return to; }],
    ['이상한사탕', sinnoh, stand(sinnoh, 'sinnoh', 'ch02_jubilife', { bag: { 'rare-candy': 1 } }), itemUseCost(sinnoh, 'rare-candy'), (rs) => story.useFieldItem(sinnoh, rs, 'rare-candy', 0)],
    ['불꽃의돌', johto, stand(johto, 'johto', 'jh01_cherrygrove', { bag: { 'fire-stone': 1 }, party: [createMon(johto, '133', 20)] }), itemUseCost(johto, 'fire-stone'), (rs) => story.useFieldItem(johto, rs, 'fire-stone', 0)],
    ['기술머신', sinnoh, stand(sinnoh, 'sinnoh', 'ch02_jubilife', { bag: { 'tm-earthquake': 1 }, party: [createMon(sinnoh, '143', 30, { moves: ['tackle'] })] }), itemUseCost(sinnoh, 'tm-earthquake'), (rs) => teachMachine(sinnoh, rs, rs.party[0], 'earthquake', null)],
    ['하트비늘', sinnoh, stand(sinnoh, 'sinnoh', 'ch02_jubilife', { bag: { 'heart-scale': 1 }, party: [old] }), itemUseCost(sinnoh, 'heart-scale'), (rs) => story.remindMove(sinnoh, rs, { area: 'party', idx: 0 }, lesson)],
    ['화석', sinnoh, stand(sinnoh, 'sinnoh', 'ch02_oreburgh_gym', { bag: { 'skull-fossil': 1 } }), 1, (rs) => story.restoreFossil(sinnoh, rs, 'skull-fossil')],
    ['꿀', sinnoh, stand(sinnoh, 'sinnoh', 'ch06_route_209', { bag: { honey: 1 } }), 1, (rs) => applyHoney(sinnoh, rs, 'honey_209', { now: NOW })],
    ['박치기', johto, stand(johto, 'johto', TREES, { playerName: '금선', playerGender: 'female', fieldMoves: ['headbutt'], party: [mon] }), 1, (rs) => shakeTree(johto, johto.story.stages.find((s) => s.id === TREES), rs, still)],
  ];
};

test('규칙: 포인트가 모자라면 저장이 그대로이고 까닭을 말하며, 있으면 꼭 1 P만 내고 한 번 한다', async () => {
  for (const [name, , rs, cost, run] of deeds()) {
    const was = structuredClone(rs);
    const words = { cost, run, reasonKo: `포켓몬 ${name}`, whatKo: `${name}, 하려면` };
    const poor = purse(0);
    expect(await payThenDo(rs, poor, words), name).toMatchObject({ ok: false, unpaid: true, msg: `${name}, 하려면 학습 포인트 1 P가 있어야 해요.` });
    expect(rs, name).toEqual(was);
    expect(poor.paid, name).toEqual([]);

    const rich = purse(5);
    expect(await payThenDo(rs, rich, words), name).toMatchObject({ ok: true });
    expect(rich.paid, name).toEqual([[1, `포켓몬 ${name}`]]);
    expect(rs.pointsSpent, name).toBe(1);
    expect({ ...rs, pointsSpent: was.pointsSpent }, name).not.toEqual(was);
  }
});

test('규칙: 안 되는 일은 0 P이고 저장도 그대로, 개발자 모드는 지갑을 열지 않는다', async () => {
  const locked = stand(sinnoh, 'sinnoh', 'ch01_route_202', { completedStages: [], stageProgress: { dialogueIdx: 100, trainerIdx: 0 } });
  const empty = stand(sinnoh, 'sinnoh', 'ch02_jubilife', { bag: {}, visitedFlyIds: [] });
  const tackle = stand(sinnoh, 'sinnoh', 'ch02_jubilife', { bag: { 'tm-earthquake': 1 }, party: [createMon(sinnoh, '129', 10)] });
  for (const [name, rs, run] of [
    ['닫힌 길', locked, (r) => story.travelThroughGate(sinnoh, sinnoh.world, r, 'ch02_jubilife')],
    ['가 본 적 없는 곳', empty, (r) => story.flyTo(sinnoh, r, 'SNOWPOINT_CITY')],
    ['없는 도구', empty, (r) => story.useFieldItem(sinnoh, r, 'rare-candy', 0)],
    ['못 배우는 기술', tackle, (r) => teachMachine(sinnoh, r, r.party[0], 'earthquake', null)],
    ['없는 화석', empty, (r) => story.restoreFossil(sinnoh, r, 'skull-fossil')],
    ['꿀이 없다', empty, (r) => applyHoney(sinnoh, r, 'honey_209', { now: NOW })],
  ]) {
    const was = structuredClone(rs);
    const { paid, points } = purse(5);
    const res = await payThenDo(rs, { points }, { cost: 1, run, reasonKo: name, whatKo: name });
    expect(res.ok, name).toBe(false);
    expect(res.unpaid, name).toBeUndefined();
    expect(paid, name).toEqual([]);
    expect(rs, name).toEqual(was);
  }
  for (const [name, , rs, cost, run] of deeds()) {
    const never = { points: { balance: () => 0, spend: () => { throw new Error(name); } } };
    expect(await payThenDo(rs, never, { cost, run, reasonKo: name, whatKo: name, devMode: true }), name).toMatchObject({ ok: true });
    expect(rs.pointsSpent || 0, name).toBe(0);
  }
});

test('규칙: 센터는 1 P로 모두 회복하고, 없으면 회복하지 않는다', async () => {
  for (const [name, db] of REGIONS) {
    const { id } = db.region;
    const town = db.world.towns.find((t) => t.hasCenter && t.stageIds?.length).stageIds[0];
    const rs = stand(db, id, town);
    rs.party[0].hp = 1;
    const poor = purse(0);
    expect((await story.usePokemonCenter(db, rs, poor)).ok, name).toBe(false);
    expect([rs.party[0].hp, poor.paid.length], name).toEqual([1, 0]);
    const rich = purse(5);
    expect((await story.usePokemonCenter(db, rs, rich)).ok, name).toBe(true);
    expect([rs.party[0].hp, rich.paid.map(([n]) => n)], name).toEqual([rs.party[0].maxHp, [1]]);
  }
});

/** The rival of Route 203, one hit from losing. */
const lastTurn = async (more = {}) => {
  const ids = sinnoh.story.stages.map((s) => s.id);
  const rs = Object.assign(createEmptyRegionState('sinnoh'), {
    started: true, stageId: 'ch02_route_203', completedStages: ids.slice(0, ids.indexOf('ch02_route_203')), money: 3000,
    stageProgress: { dialogueIdx: 100, wildWins: 2, wildSteps: 2, trainerIdx: 0 }, party: [createMon(sinnoh, '143', 60, { moves: ['surf'], ability: 'thick-fat' })], ...more,
  });
  await runSpeedMode(sinnoh, rs, purse(0), { world: sinnoh.world }); // reads on to the battle and has no point for its first turn
  const foe = rs.activeBattle.enemySide;
  foe.team.length = 1;
  Object.assign(foe.team[0], { hp: 1, ability: null, heldItem: null });
  return rs;
};
const BROKEN = { false: () => false, throw: () => { throw new Error('wallet'); } };

test('규칙: 스피드 모드의 마지막 턴은 지갑이 거절하거나 던져도 정산을 마치고 멈춘다', async () => {
  const start = await lastTurn();
  expect(start.activeBattle.kind).toBe('boss');
  const real = Math.random;
  Math.random = () => 0.5;
  try {
    const play = async (spend, from = start) => {
      const rs = structuredClone(from);
      const turns = [];
      const run = await runSpeedMode(sinnoh, rs, { points: { balance: () => 5, spend } }, { budget: 1, world: sinnoh.world, onTurn: (battle, res) => { turns.push(res.outcome); } });
      return { rs, run, turns };
    };
    const paid = await play(() => true);
    expect(paid.rs.money).toBeGreaterThan(start.money);
    expect([paid.rs.stageProgress.rivalDone, paid.run.pointsSpent, paid.rs.playTurns, paid.rs.pointsSpent]).toEqual([true, 1, 1, 1]);
    for (const [name, spend] of Object.entries(BROKEN)) {
      const { rs, run, turns } = await play(spend);
      expect(run, name).toMatchObject({ reason: 'budget', wins: 1, turns: 1, pointsSpent: 0 });
      expect(turns, name).toEqual(['win']); // the screen hears of it before anything is settled
      expect([rs.money, rs.party[0].exp, rs.stageProgress.rivalDone], name).toEqual([paid.rs.money, paid.rs.party[0].exp, true]);
      expect([rs.playTurns || 0, rs.pointsSpent || 0, rs.activeBattle || null], name).toEqual([0, 0, null]);
    }
    // A battle that goes on stops where it is, as before.
    const long = structuredClone(start);
    Object.assign(long.activeBattle.enemySide.team[0], { hp: 9999, maxHp: 9999 });
    const { rs, run, turns } = await play(BROKEN.false, long);
    expect(run).toMatchObject({ reason: 'budget', wins: 0, pointsSpent: 0 });
    expect([turns, rs.activeBattle.outcome || null, rs.money]).toEqual([[], null, start.money]);
    await expect(play(BROKEN.throw, long)).rejects.toThrow('wallet');
  } finally {
    Math.random = real;
  }
});

/* ------------------------------------------------------------------ */

/** The game in Sinnoh with `points` to spend. The site answers a moment later here, so a second tap can come in between. */
async function open(page, state, points, admin = false) {
  await openGame(page, { isAdmin: admin, key: 'dc-game:pokemon:spend' });
  await page.evaluate(async ([left, isAdmin]) => {
    window.__left = left;
    window.__paid = [];
    document.querySelector('.game-host').replaceWith(Object.assign(document.createElement('div'), { className: 'game-host' }));
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), { user: { isAdmin }, toast() {}, store: { key: 'dc-game:pokemon:spend', set() {} }, points: {
      balance: () => window.__left,
      // `__spend`: a battle turn asks without waiting, and a test may have the wallet fail there.
      spend: (n, why) => (window.__spend && why === '포켓몬 배틀 턴' ? window.__spend(() => true) : (async () => {
        await new Promise((done) => { setTimeout(done, 60); });
        if (window.__left < n) return false;
        window.__left -= n;
        window.__paid.push([n, why]);
        return true;
      })()),
      onChange: () => () => {},
    } });
  }, [points, admin]);
  await patchState(page, (save, [rs, dev]) => {
    save.currentRegion = 'sinnoh';
    if (dev) save.devMode = true;
    save.regions.sinnoh = rs;
  }, [state, admin]);
}
const region = (page) => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
const purseOf = (page) => page.evaluate(() => [window.__left, window.__paid.map(([n]) => n)]);
const head = (page) => page.locator('.pk-header');
const gate = (page, id) => page.locator(`[data-pk-gate="${id}"]`);
/** A line about the new place waits for a tap, and the next press would only close it. */
const quiet = async (page) => {
  for (let i = 0; i < 8 && await page.locator('.pk-evt-line').isVisible(); i += 1) {
    await page.locator('.pk-evt-line').click({ timeout: 1000 }).catch(() => {});
    await page.waitForTimeout(100);
  }
};
const tapTwice = (locator) => locator.evaluate((n) => { n.click(); n.click(); });
/** What a refused deed must leave alone. */
const kept = async (page) => { const { stageId, currentFlyId, bag, party, money, pointsSpent, activeBattle } = await region(page); return { stageId, currentFlyId, bag, party, money, pointsSpent, activeBattle }; };
const player = { playerName: '빛나', playerGender: 'female', starterKey: '387', starterSlug: 'turtwig', money: 3000 };

test('화면: 게이트는 다른 곳으로 갈 때만 1 P이고, 두 번 눌러도 한 번, 모자라면 까닭을 말하고 제자리', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, stand(sinnoh, 'sinnoh', 'ch01_route_202', player), 2);
  await expect(head(page)).toContainText('2 P');
  await expect(gate(page, 'ch02_jubilife')).toHaveAccessibleName(/, 1 P$/);
  await tapTwice(gate(page, 'ch02_jubilife'));
  await expect.poll(async () => (await region(page)).stageId).toBe('ch02_jubilife');
  await expect(head(page)).toContainText('1 P');
  expect(await purseOf(page)).toEqual([1, [1]]);
  // Going back costs the same.
  await quiet(page);
  await gate(page, 'ch01_route_202').click();
  await expect.poll(async () => (await region(page)).stageId).toBe('ch01_route_202');
  expect(await purseOf(page)).toEqual([0, [1, 1]]);
  await quiet(page);
  const was = await kept(page);
  await gate(page, 'ch02_jubilife').click();
  await expect(page.locator('body')).toContainText('다른 곳으로 가려면 학습 포인트 1 P가 있어야 해요');
  expect(await kept(page)).toEqual(was);
  expect(await purseOf(page)).toEqual([0, [1, 1]]);

  // Inside one place of the map the way is free, even with nothing left.
  await patchState(page, (save, rs) => { save.regions.sinnoh = rs; }, stand(sinnoh, 'sinnoh', 'ch05_wayward_cave', player));
  await quiet(page);
  await expect(gate(page, 'rt_route_206')).toHaveAccessibleName(/(이동|돌아가기)$/);
  await gate(page, 'rt_route_206').click();
  await expect.poll(async () => (await region(page)).stageId).toBe('rt_route_206');
  expect(await purseOf(page)).toEqual([0, [1, 1]]);
});

test('화면: 낚시는 던질 때마다 1 P이고, 모자라면 던지지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, stand(sinnoh, 'sinnoh', 'ch03_route_204', { ...player, bag: { 'old-rod': 1 } }), 1);
  // One rod: the button throws the line, so the price stands on it.
  const outdoors = page.locator('[data-pk-hub-group][data-pk-hub-holds~="wild_fish"]');
  const throwIt = page.locator('.pk-hub-menu [data-pk-facility="wild_fish"]');
  await outdoors.click();
  await expect(throwIt).toContainText('1 P');
  await page.evaluate(() => { window.__real = Math.random; Math.random = () => 0.99; }); // nothing bites
  await tapTwice(throwIt);
  await expect(page.locator('.pk-fish')).toHaveAttribute('data-pk-fish', 'none');
  await page.evaluate(() => { Math.random = window.__real; });
  expect(await purseOf(page)).toEqual([0, [1]]);
  await expect(head(page)).toContainText('0 P');
  await page.waitForTimeout(450); // a tap meant for the `!` is held back that long
  const was = await kept(page);
  const again = page.locator('[data-pk-fish-act="again"]');
  await expect(again).toHaveText('다시 던진다 · 1 P');
  await again.click();
  await expect(page.locator('.pk-fish .pk-ptp-say')).toContainText('학습 포인트 1 P가 있어야 해요');
  await expect(page.locator('.pk-fish')).toHaveAttribute('data-pk-fish', 'none');
  expect(await kept(page)).toEqual(was);
  // Opened with nothing left: told why, and the rod waits to be chosen.
  await page.locator('.pk-close-btn').click();
  await outdoors.click();
  await throwIt.click();
  await expect(page.locator('.pk-fish .pk-ptp-say')).toContainText('학습 포인트 1 P가 있어야 해요');
  await expect(page.locator('.pk-fish')).toHaveAttribute('data-pk-fish', 'ask');
  await expect(page.locator('[data-pk-fish-rod="old"]')).toContainText('1 P');
  expect(await kept(page)).toEqual(was);
  expect(await purseOf(page)).toEqual([0, [1]]);
});

test('화면: 이상한사탕 여러 개는 쓴 만큼만 포인트가 들고, 가진 포인트까지만 고를 수 있다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const rs = stand(sinnoh, 'sinnoh', 'ch02_jubilife', { ...player, bag: { 'rare-candy': 30 } });
  rs.party = [createMon(sinnoh, '143', 97, { moves: ['tackle'] }), createMon(sinnoh, '143', 30, { moves: ['tackle'] })];
  await open(page, rs, 8);
  const bag = page.locator('[data-pk-modal="bag"]');
  await page.evaluate(() => window.__pkDebug.openMenu('bag'));
  await bag.locator('[data-pk-bag-peek="item:rare-candy"]').click();
  await bag.locator('[data-pk-bag-act="use"]').click();
  await expect(bag.locator('.pk-bagx-detail .pk-ptp-say')).toContainText('1개에 1 P');
  await bag.locator('[data-pk-qty="all"]').click();
  await expect(bag.locator('[data-pk-qty="input"]')).toHaveValue('8');
  const cards = bag.locator('.pk-target-card');
  await expect(cards.nth(0)).toContainText('Lv.97 → Lv.100 · 3개');
  await expect(cards.nth(1)).toContainText('Lv.30 → Lv.38');
  await tapTwice(cards.nth(0));
  await expect.poll(async () => (await region(page)).party[0].level).toBe(100);
  await page.waitForTimeout(150);
  expect((await region(page)).bag['rare-candy']).toBe(27);
  expect(await purseOf(page)).toEqual([5, [3]]);
});

test('화면: 이상한사탕은 1 P, 상처약은 0 P, 모자라면 사탕이 그대로 남는다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const rs = stand(sinnoh, 'sinnoh', 'ch02_jubilife', { ...player, bag: { 'rare-candy': 2, potion: 1 } });
  rs.party = [createMon(sinnoh, '143', 30, { moves: ['tackle'] })];
  rs.party[0].hp = 1;
  await open(page, rs, 1);
  const bag = page.locator('[data-pk-modal="bag"]');
  const use = async (slug, price) => {
    await page.evaluate(() => window.__pkDebug.openMenu('bag'));
    await bag.locator(`[data-pk-bag-peek="item:${slug}"]`).click();
    await expect(bag.locator('[data-pk-bag-act="use"]')).toHaveText(price ? '사용한다1 P' : '사용한다');
    await bag.locator('[data-pk-bag-act="use"]').click();
    await tapTwice(bag.locator('.pk-target-card').first());
  };
  await use('potion', false);
  await expect.poll(async () => (await region(page)).bag.potion || 0).toBe(0);
  expect(await purseOf(page)).toEqual([1, []]);
  await use('rare-candy', true);
  await expect.poll(async () => (await region(page)).party[0].level).toBe(31);
  await page.waitForTimeout(150); // a second payment would have come by now
  expect((await region(page)).bag['rare-candy']).toBe(1);
  expect(await purseOf(page)).toEqual([0, [1]]);
  await expect(head(page)).toContainText('0 P');
  const was = await kept(page);
  await use('rare-candy', true);
  await expect(page.locator('body')).toContainText('이 도구를 쓰려면 학습 포인트 1 P가 있어야 해요');
  expect(await kept(page)).toEqual(was);
  expect(await purseOf(page)).toEqual([0, [1]]);
});

test('화면: 센터 회복은 1 P', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const rs = stand(sinnoh, 'sinnoh', 'ch02_jubilife', player);
  rs.party[0].hp = 1;
  await open(page, rs, 3);
  await openPlace(page, 'center');
  const heal = page.getByRole('button', { name: '포켓몬을 쉬게 한다 · 1 P' });
  await tapTwice(heal);
  await expect.poll(async () => { const [mon] = (await region(page)).party; return mon.hp === mon.maxHp; }).toBe(true);
  await page.waitForTimeout(150);
  expect(await purseOf(page)).toEqual([2, [1]]);
});

test('화면: 개발자 모드에서는 값이 보이지 않고 한 점도 나가지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, stand(sinnoh, 'sinnoh', 'ch01_route_202', player), 3, true);
  await expect(gate(page, 'ch02_jubilife')).toHaveAccessibleName(/(이동|돌아가기|다음 목적지)$/);
  await gate(page, 'ch02_jubilife').click();
  await expect.poll(async () => (await region(page)).stageId).toBe('ch02_jubilife');
  await openPlace(page, 'center');
  await expect(page.locator('[data-pk-modal="center"]')).not.toContainText('1 P');
  expect(await purseOf(page)).toEqual([3, []]);
});

test('화면: 성도도 같은 값으로 걷는다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const g = await openJohto(page, { key: 'dc-game:pokemon:spend-johto' });
  await g.at('jh01_route_29');
  await expect(gate(page, 'jh01_cherrygrove')).toHaveAccessibleName(/, 1 P$/);
  await gate(page, 'jh01_cherrygrove').click();
  await expect.poll(async () => (await g.region()).stageId).toBe('jh01_cherrygrove');
  expect((await g.region()).pointsSpent).toBe(1);
  expect(g.errors).toEqual([]);
});

for (const how of ['false', 'throw', 'scene']) {
  const name = { false: '지갑이 거절해도', throw: '지갑이 던져도', scene: '장면이 끊겨도' }[how];
  test(`화면: 배틀이 끝난 턴은 ${name} 상금·이야기·저장이 함께 맞고 다음 화면으로 넘어간다`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const rs = await lastTurn(player);
    await open(page, rs, 5);
    await page.evaluate((kind) => {
      window.__broke = 0;
      window.__spend = (real) => {
        if (kind === 'scene') return real();
        window.__broke += 1;
        if (kind === 'throw') throw new Error('wallet');
        return false;
      };
      if (kind !== 'scene') return;
      // The lines of the turn ask for the time: the first of them to do so breaks off.
      const now = performance.now.bind(performance);
      performance.now = () => {
        if (window.__broke || !/emitText|playBattleEvents/.test(new Error().stack)) return now();
        window.__broke += 1;
        throw new Error('scene');
      };
    }, how);
    await page.locator('.pk-cmd-fight').click();
    await page.locator('.pk-move-btn').first().click();
    await expect.poll(async () => (await region(page)).stageProgress.rivalDone).toBe(true);
    expect(await page.evaluate(() => window.__broke)).toBe(1);
    await expect.poll(async () => (await region(page)).activeBattle || null).toBe(null);
    const now = await region(page);
    expect(now.money).toBeGreaterThan(rs.money);
    expect([now.playTurns || 0, now.pointsSpent || 0]).toEqual(how === 'scene' ? [1, 1] : [0, 0]);

    // What is on the disk is the same whole step.
    const saved = () => page.evaluate(async () => {
      const { loadSave } = await import('/v2/games/pokemon/engine/state.mjs');
      const { money, stageProgress, activeBattle, playTurns, pointsSpent } = (await loadSave({ store: { key: 'dc-game:pokemon:spend' } })).regions.sinnoh;
      return [money, Boolean(stageProgress.rivalDone), activeBattle || null, playTurns || 0, pointsSpent || 0];
    });
    await expect.poll(saved).toEqual([now.money, true, null, now.playTurns || 0, now.pointsSpent || 0]);

    // The battle is off the screen and the story goes on: its next line can be read.
    await expect(page.locator('.pk-cmd-fight, .pk-move-btn')).toHaveCount(0);
    const line = async () => { const { stageProgress: at } = await region(page); return JSON.stringify(at); };
    const was = await line();
    await expect(async () => {
      await page.locator('.pk-dialogue').click({ timeout: 1000 });
      expect(await line()).not.toBe(was);
    }).toPass({ timeout: 10000 });
  });
}
