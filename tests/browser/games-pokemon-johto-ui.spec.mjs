/** Johto in the shared windows: the same frames as Sinnoh, nothing that depends on the day of the week, and progress that survives a reload. */
import { test, expect } from '@playwright/test';
import { readdirSync } from 'node:fs';
import { itemSources } from '../../public/v2/games/pokemon/engine/item_sources.mjs';
import { peopleAt } from '../../public/v2/games/pokemon/engine/people.mjs';
import { shopRows } from '../../public/v2/games/pokemon/engine/pokeathlon.mjs';
import { createEmptyRegionState, depositToPC, moveOrSwapSlot, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { drawWild, wildSpots } from '../../public/v2/games/pokemon/engine/wild.mjs';
import { flyTo, travelToLead } from '../../public/v2/games/pokemon/engine/story.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { brokenImages, expectNoOverflow, gameData, mapOnStage, openGame, openJohto, openPlace, patchState } from './games-kit.mjs';

const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items', 'rules', 'regions'].map((n) => [n, gameData(n)]));
const region = shared.regions.find((r) => r.id === 'johto');
const db = {
  ...shared, region, rules: { ...shared.rules, ...gameData('johto_rules') }, story: gameData('johto_story'), world: gameData('johto_world'),
  ...Object.fromEntries(region.files.map((kind) => [kind, gameData(`johto_${kind}`)])),
};
const GOLDENROD = 'jh04_goldenrod_city';
const RUINS = 'jrt_ruins_of_alph';

/* ------------------------------------------------------------------ shared windows */

const MENUS = [['pc', 'pc-box'], ['party', 'party'], ['bag', 'bag'], ['pokedex', 'pokedex'], ['cards', 'trainer-card'], ['map', 'town-map']];

/** The bones of a window: its name and the class names of the first levels, without what a state only switches on. */
const bones = (page, selector) => page.locator(selector).first().evaluate((panel) => {
  const names = (n) => [...n.classList].filter((c) => c.startsWith('pk-')).sort().join('.');
  const walk = (n, depth) => (depth ? [...new Set([...n.children].filter((c) => names(c)).map((c) => `${names(c)}(${walk(c, depth - 1)})`))].sort().join(' ') : '');
  return `${panel.dataset.pkModal || ''} ${names(panel)} ${walk(panel, 3)}`;
});

test('공용 창: PC·파티·가방·도감·상세·카드·타운맵·배틀이 신오와 같은 틀이고, 오류와 깨진 그림이 없다', async ({ page }) => {
  test.setTimeout(90000);
  const { errors, at } = await openJohto(page);
  const seen = {};
  for (const [id, stageId] of [['sinnoh', 'ch02_jubilife'], ['johto', GOLDENROD]]) {
    const bag = { potion: 3, 'poke-ball': 5, 'town-map': 1 };
    await at(stageId, { bag, pokedexSeen: ['157', '149', '133'], pokedexCaught: ['157', '149', '133'] }, id);
    const got = seen[id] = {};
    for (const [menu, name] of MENUS) {
      await page.evaluate((m) => window.__pkDebug.openMenu(m), menu);
      const panel = `[data-pk-modal="${name}"]`;
      await expect(page.locator(panel), `${id} ${menu}`).toBeVisible();
      expect(await brokenImages(page), `${id} ${menu}`).toEqual([]);
      got[menu] = await bones(page, panel);
      await expectNoOverflow(page);
      if (menu === 'party') {
        await page.locator(`${panel} .pk-party-card`).first().click();
        await page.locator('[data-pk-party-detail]').click();
        await expect(page.locator('.pk-pkd-layer')).toBeVisible();
        got.detail = await bones(page, '.pk-pkd-layer');
        expect(await brokenImages(page), `${id} detail`).toEqual([]);
        await page.locator('.pk-pkd-layer [aria-label="닫기"]').click();
      }
      await page.locator(`${panel} [data-pk-close]`).click();
      await expect(page.locator('[data-pk-modal]')).toHaveCount(0);
    }
    await patchState(page, async (whole, [rid, stage]) => {
      const { createBattle } = await import('/v2/games/pokemon/engine/battle.mjs');
      const { createMon: make } = await import('/v2/games/pokemon/engine/pokemon.mjs');
      const kit = window.__pkDebug.getDb();
      const place = kit.story.stages.find((s) => s.id === stage);
      const rs = whole.regions[rid];
      rs.stageId = stage;
      createBattle(kit, { kind: 'wild', regionState: rs, stageId: stage, wildMon: make(kit, '19', 5, { shiny: false }), catchable: true, bg: place.bg, enemyGround: place.enemyGround, playerGround: place.playerGround });
    }, [id, id === 'johto' ? 'jh01_route_29' : 'ch02_route_203']);
    await expect(page.locator('.pk-cmd-fight')).toBeEnabled({ timeout: 15000 });
    expect(await brokenImages(page), `${id} battle`).toEqual([]);
    got.battle = await bones(page, '.pk-ctrl-battle');
    await page.locator('.pk-cmd-fight').click();
    got.moves = await bones(page, '.pk-ctrl-battle');
    await page.locator('.pk-ctrl-battle').getByRole('button', { name: '뒤로' }).click();
  }
  expect(Object.keys(seen.johto)).toEqual([...MENUS.flatMap(([m]) => (m === 'party' ? ['party', 'detail'] : [m])), 'battle', 'moves']);
  expect(seen.johto).toEqual(seen.sinnoh);
  expect(errors).toEqual([]);
});

test('자료: 성도 파일은 성도에 들어갈 때 하나씩만 읽고, 신오에서는 하나도 읽지 않는다', async ({ page }) => {
  const { errors, asked, at } = await openJohto(page);
  expect(asked.filter((n) => n.startsWith('johto'))).toEqual([]);
  await openGame(page, { key: 'dc-game:pokemon:johto-kit' });
  expect(asked.filter((n) => n.startsWith('johto'))).toEqual([]);
  asked.length = 0;
  const own = readdirSync(new URL('../../public/v2/games/pokemon/data/', import.meta.url)).filter((f) => f.startsWith('johto_')).map((f) => f.replace('.json', '')).sort();
  // `at` itself reads the story and the rules once; the Safari Zone's own file is read by its screen, once.
  await at('jpg_battle_frontier');
  await openPlace(page, 'bp_exchange');
  await expect(page.locator('[data-pk-modal="frontier"] .pk-shopx-row').first()).toBeVisible();
  const count = Object.fromEntries(own.map((n) => [n, asked.filter((a) => a === n).length]));
  expect(count).toEqual(Object.fromEntries(own.map((n) => [n, /story|rules/.test(n) ? 2 : 1])));
  expect(errors).toEqual([]);
});

test('주인공: 성도에서는 심향·금선, 소꿉친구는 고르지 않은 쪽이고 신오의 그림은 그대로다', async ({ page }) => {
  const { errors, at } = await openJohto(page);
  const hero = async (gender, id) => {
    await at(id === 'johto' ? GOLDENROD : 'ch02_jubilife', { playerGender: gender }, id);
    await mapOnStage(page);
    const head = await page.locator('.pk-town-player-head').getAttribute('src');
    await page.evaluate(() => window.__pkDebug.openMenu('cards'));
    const card = await page.locator('.pk-tcx-hero').getAttribute('src');
    const partner = await page.evaluate(async (g) => (await import('/v2/games/pokemon/engine/story.mjs')).resolveStorySprite('{assistantSprite}', { playerGender: g }), gender);
    expect(await brokenImages(page)).toEqual([]);
    await page.locator('[data-pk-close]').click();
    return [head, card, partner].map((x) => x.split('/assets/').at(-1).split('?')[0]);
  };
  expect(await hero('female', 'johto')).toEqual(['ui/johto/head_female.png', 'trainers/johto/player_female_front.png', 'trainers/johto/player_male_front.png']);
  expect(await hero('male', 'johto')).toEqual(['ui/johto/head_male.png', 'trainers/johto/player_male_front.png', 'trainers/johto/player_female_front.png']);
  expect(await hero('female', 'sinnoh')).toEqual(['ui/map/head_female.png', 'ui/trainer_card/dawn.png', 'trainers/lucas_pt.png']);
  expect(await hero('male', 'sinnoh')).toEqual(['ui/map/head_male.png', 'ui/trainer_card/lucas.png', 'trainers/dawn_pt.png']);
  expect(errors).toEqual([]);
});

/* ------------------------------------------------------------------ any day */

const WEEK = Array.from({ length: 7 }, (_, i) => new Date(2026, 11, 21 + i, 12).getTime());

test('요일: 일주일 내내 같은 사람·풀숲·진열이고, 성도 자료에 요일 조건이 없다', () => {
  const rs = Object.assign(createEmptyRegionState('johto'), { started: true, completedStages: db.story.stages.map((s) => s.id), championCleared: true, party: [createMon(db, '157', 50)] });
  const real = Date.now;
  const days = WEEK.map((now) => {
    Date.now = () => now;
    try {
      return JSON.stringify([
        db.story.stages.map((s) => [s.id, peopleAt(db, { ...rs, stageId: s.id }, s.id).map((p) => p.id), wildSpots(db, s, rs).map((x) => [x.id, x.open])]),
        shopRows(db.pokeathlon, rs).map((r) => [r.slug, r.left, r.lockKo]),
      ]);
    } finally { Date.now = real; }
  });
  expect(new Set(days).size).toBe(1);
  expect(JSON.stringify([db.story, db.world.people, db.facilities.houses]).match(/"(weekday|weekdays|openDays)"/)).toBeNull();
});

test('화면의 요일: 월·수·토·일요일에 금빛시티와 자연공원의 버튼이 같다', { tag: '@clock' }, async ({ page }) => {
  const { errors, at } = await openJohto(page);
  const boards = [];
  for (const i of [0, 2, 5, 6]) {
    await page.clock.setFixedTime(new Date(WEEK[i]));
    const board = [];
    for (const stage of [GOLDENROD, 'jh05_national_park', RUINS]) {
      await at(stage, { bag: { 'coin-case': 1, 'apricorn-box': 1 }, fieldMoves: ['headbutt'] });
      await expect(page.locator('[data-pk-facility]').first()).toBeVisible();
      board.push(await page.locator('.pk-controls-slot button').evaluateAll((list) => list.map((b) => `${b.dataset.pkFacility || ''}|${b.dataset.pkHubHolds || ''}|${b.disabled}|${b.textContent}`)));
    }
    boards.push(board);
  }
  for (const board of boards) expect(board).toEqual(boards[0]);
  expect(errors).toEqual([]);
});

/* ------------------------------------------------------------------ reload */

test('새로고침: 규토리·석판·대회·포켓슬론·도장·사파리·함정 진행이 그대로 돌아온다', async ({ page }) => {
  const { errors, at, region: state, reopen } = await openJohto(page);
  await at(RUINS, { bag: { 'apricorn-box': 1 }, party: [['157', 50], ['133', 20]] });
  await openPlace(page, 'alph_ruins');
  await page.locator('[data-pk-chamber="kabuto"]').click();
  await expect(page.locator('[data-pk-tile]')).toHaveCount(16);
  await patchState(page, async (whole) => {
    const { joinContest } = await import('/v2/games/pokemon/engine/bug_contest.mjs');
    const kit = window.__pkDebug.getDb();
    const rs = whole.regions.johto;
    rs.apricorn = { box: { red: 7 }, trees: {}, blender: { colors: ['red', 'blue'], turnsLeft: 2, extraTurns: 0, servings: 0 }, made: 3 };
    rs.pokeathlon = { ap: 1234, wins: { speed: 2 } };
    rs.rematch = { phones: ['zephyr'], wins: { [kit.rules.badges[0].leaderId]: 2 }, stamps: {} };
    rs.safari = { ...rs.safari, quest: 2, packs: 3, caughtEver: ['74'] };
    rs.stageProgress.traps = [1, 3];
    rs.party[0].aprijuice = [1, 1, 0, 0, 0];
    joinContest(kit, kit.facilities.bugContest, rs);
    rs.bugContest.run.balls = 7;
  });
  const pick = (rs) => ({
    alph: rs.alphRuins, apricorn: rs.apricorn, pokeathlon: rs.pokeathlon, rematch: rs.rematch, contest: rs.bugContest, safari: rs.safari, traps: rs.stageProgress.traps, juice: rs.party[0].aprijuice,
  });
  await reopen(); // the first save fills in what the lines above left out
  const before = pick(await state());
  expect([before.alph.boards.kabuto.cells.length, before.apricorn.box.red, before.pokeathlon.ap, before.contest.run.balls, before.traps, before.juice]).toEqual([36, 7, 1234, 7, [1, 3], [1, 1, 0, 0, 0]]);
  await reopen();
  expect(pick(await state())).toEqual(before);
  await expect(page.locator('[data-pk-contest-balls="7"]')).toBeVisible();
  // Out here the map cannot fly away from the contest; what is on stays on.
  await page.evaluate(() => window.__pkDebug.openMenu('map'));
  await expect(page.locator('[data-pk-modal="town-map"]')).toBeVisible();
  const holds = await page.evaluate(async () => {
    const { flyTo: fly } = await import('/v2/games/pokemon/engine/story.mjs');
    return fly(window.__pkDebug.getDb(), window.__pkDebug.getState().regions.johto, 'GOLDENROD_CITY');
  });
  expect(holds).toEqual({ ok: false, reason: '곤충채집 대회 중이에요. 먼저 대회를 끝내거나 기권해 주세요.' });
  expect(errors).toEqual([]);
});

/* ------------------------------------------------------------------ what this wave settled */

test('규토리케이스: 가방에서 쓰면 케이스가 열리고, 돔의 규드링크숍에서 셰이커를 받아 바로 연다', async ({ page }) => {
  const { errors, at, region: state } = await openJohto(page);
  await at(GOLDENROD, { bag: { 'apricorn-box': 1 } });
  await page.evaluate(() => window.__pkDebug.openMenu('bag'));
  await page.locator('[data-pk-bag-tab="key"]').click();
  await page.locator('[data-pk-bag-peek="item:apricorn-box"]').click();
  await page.locator('[data-pk-bag-act="use"]').click();
  await expect(page.locator('[data-pk-modal="apricorn_box"], .pk-apr-box').first()).toBeVisible();
  await at('jrt_pokeathlon', { bag: { 'apricorn-box': 1 } });
  await openPlace(page, 'pokeathlon');
  await page.locator('[data-pk-athlon="suit"]').click();
  await page.locator('.pk-ath .pk-pt-tab').filter({ hasText: '규드링크' }).click();
  await expect(page.locator('.pk-ath')).toContainText('규셰이커를 줄게');
  await page.locator('[data-pk-juice="speed"]').click();
  await page.locator('[data-pk-fac-pick="0"]').click();
  await expect.poll(async () => (await state()).party[0].aprijuice).toEqual([1, 1, 0, 0, 0]);
  await page.locator('[data-pk-athlon-shaker]').click();
  await expect(page.locator('[data-pk-juice="empty"]')).toBeVisible();
  expect((await state()).apricorn.blender.colors).toEqual([]);
  expect(errors).toEqual([]);
});

test('규드링크 효과: PC에 맡기면 사라지고, 저장된 값은 다섯 칸일 때만 남는다', () => {
  const make = () => Object.assign(createMon(db, '152', 10), { aprijuice: [2, 0, 0, 0, 0] });
  const rs = Object.assign(createEmptyRegionState('johto'), { party: [make(), make(), make()] });
  const { mon } = depositToPC(rs, 2);
  expect(mon.aprijuice).toBeUndefined();
  rs.boxes[0][5] = createMon(db, '10', 5);
  moveOrSwapSlot(rs, { area: 'party', idx: 1 }, { area: 'box', boxIdx: 0, slotIdx: 5 });
  expect([rs.boxes[0][5].key, rs.boxes[0][5].aprijuice, rs.party[0].aprijuice]).toEqual(['152', undefined, [2, 0, 0, 0, 0]]);
  rs.party[1].aprijuice = [1, 2];
  const again = normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'johto');
  expect(again.party.map((m) => m.aprijuice)).toEqual([[2, 0, 0, 0, 0], undefined]);
  for (const key of ['apricorn', 'bugContest', 'alphRuins', 'pokeathlon']) expect(key in again, key).toBe(false);
});

test('석실의 안농: 석판을 맞춘 뒤에 열리고 깨어난 글자만 나온다', () => {
  const place = db.story.stages.find((s) => s.id === RUINS);
  const rs = Object.assign(createEmptyRegionState('johto'), { completedStages: [RUINS] });
  const chamber = () => wildSpots(db, place, rs).find((s) => s.id === 'chamber');
  expect(chamber()).toMatchObject({ open: false });
  expect(drawWild(db, place, rs, { spotId: 'chamber' })).toBeNull();
  const room = db.facilities.alphRuins.rooms.find((r) => r.id === 'kabuto');
  rs.alphRuins = { solved: ['kabuto'] };
  expect(chamber().open).toBe(true);
  const looks = new Set(Array.from({ length: 200 }, () => drawWild(db, place, rs, { spotId: 'chamber' }).mon.look || ''));
  expect(looks.size).toBe(room.letters.length);
  expect([...looks].filter((l) => !room.letters.includes(l))).toEqual([]);
});

test('이동 막기와 28번도로 잠만보, 도구 출처', () => {
  const rs = Object.assign(createEmptyRegionState('johto'), { completedStages: db.story.stages.map((s) => s.id), championCleared: true, bugContest: { day: 2, run: { leadUid: 'a', partyBak: ['a'], npcs: Array.from({ length: 5 }, () => ({ id: 1, score: 300, species: '10' })), balls: 5, phase: 'walk' } } });
  expect([flyTo(db, rs, 'GOLDENROD_CITY').ok, travelToLead(db, db.world, rs, 'jpg_celebi').reason]).toEqual([false, '곤충채집 대회 중이에요. 먼저 대회를 끝내거나 기권해 주세요.']);
  expect(db.story.stages.find((s) => s.id === 'jpg_route_28').wildBoss).toMatchObject({ key: '143', level: 50, catchable: true, returns: true });
  const has = (slug, part) => expect(itemSources(db, slug).join('\n'), slug).toContain(part);
  has('tm-psychic', '금빛 백화점 5F · 챔피언이 된 뒤부터');
  has('energy-powder', '금빛지하통로 한방약 상점');
  has('nugget', '할인도구점 · 하루에 하나 · 9,000원');
  has('fire-stone', '슬론숍 · 2,500포인트');
  has('tm-earthquake', '교환소 · 80 BP');
  has('up-grade', '게임코너 경품 · 챔피언이 된 뒤부터 · 9,999코인');
  has('level-ball', '강집');
  expect(itemSources(db, 'tm-return').join('\n')).not.toContain('게임코너');
});
