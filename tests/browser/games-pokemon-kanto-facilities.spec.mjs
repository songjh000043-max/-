/** Kanto: the houses with their beds, books and shelves, the eighteen move tutors, the nine trades, and a town screen that needs no underground passage. */
import { test, expect } from '@playwright/test';
import {
  buyAt, cornerPrizes, dollsOf, facilitiesOf, feesHeld, floorStock, gateOpen, houseBooks, houseLines, housesAt, learnFromTutor, readBook, remindFees, remindForFee, restAt, shopItems,
  taughtMoves, tutorBlock, tutorsAt,
} from '../../public/v2/games/pokemon/engine/town_services.mjs';
import { itemSources } from '../../public/v2/games/pokemon/engine/item_sources.mjs';
import { tradeOptions } from '../../public/v2/games/pokemon/engine/people.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { getLearnablePastMoves } from '../../public/v2/games/pokemon/engine/story.mjs';
import { expectNoOverflow, gameData, openGame, openPlace, patchState, readState } from './games-kit.mjs';

const data = gameData('kanto_facilities');
const pokedex = gameData('pokedex');
const db = {
  pokedex, ...Object.fromEntries(['moves', 'abilities', 'items'].map((name) => [name, gameData(name)])),
  region: gameData('regions').find((r) => r.id === 'kanto'), rules: { ...gameData('rules'), ...gameData('kanto_rules') },
  story: gameData('kanto_story'), world: gameData('kanto_world'), facilities: data,
};
const stages = db.story.stages.map((s) => s.id);
const towns = new Set(db.world.towns.map((t) => t.id));
const save = (over = {}) => Object.assign(createEmptyRegionState('kanto'), {
  started: true, playerName: '레드', completedStages: stages, money: 50000, party: [createMon(db, '35', 40), createMon(db, '129', 5)],
}, over);
const reopen = (rs) => normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'kanto');
const house = (id) => data.houses.find((h) => h.id === id);
const tutor = (id) => data.tutors.find((t) => t.id === id);
const without = (mon, slug, keep = 3) => Object.assign(mon, { moves: mon.moves.filter((m) => m.slug !== slug).slice(0, keep) });

/* ------------------------------------------------------------------ data */

test('자료: 열쇠는 실제 스테이지, 집은 실제 마을, 도구·기술·포켓몬·글이 모두 맞다. 지하통로 칸은 없다', () => {
  expect(data.undergroundPath).toBeUndefined();
  expect(Object.keys(data.gates)).toHaveLength(18);
  for (const [key, gate] of Object.entries(data.gates)) {
    expect(stages, key).toContain(gate.stage || gate);
    for (const slug of [gate.item || []].flat()) expect(db.items[slug], slug).toBeTruthy();
  }
  const used = [];
  const pages = [];
  const walk = (o) => {
    if (!o || typeof o !== 'object') return;
    if (typeof o.gate === 'string') used.push(o.gate);
    if (Array.isArray(o.pages)) pages.push(...o.pages);
    Object.values(o).forEach(walk);
  };
  walk({ houses: data.houses, tutors: data.tutors, puzzles: data.puzzles });
  expect(used.filter((k) => !data.gates[k])).toEqual([]);
  const said = [...pages, ...data.tutors.flatMap((t) => Object.values(t.say || {}).flat())];
  for (const text of said) {
    expect(text.replaceAll('{player}', '가나다').length, text).toBeLessThanOrEqual(56);
    expect(text, text).not.toMatch(/\{term:|\((이|을|는|와)\)/);
  }
  expect(new Set(data.houses.map((h) => h.id)).size).toBe(data.houses.length);
  expect(data.houses.some((h) => h.id === 'berry_scholar')).toBe(false);
  for (const h of data.houses) {
    expect(towns.has(h.town), h.id).toBe(true);
    if (h.at) expect(stages, h.id).toContain(h.at);
    for (const slug of [...(h.stages || []).flatMap((s) => s.items), ...(h.fee || []).map((f) => f.slug)]) expect(db.items[slug]?.buyPrice, slug).toBeGreaterThan(0);
    for (const key of h.dolls?.keys || []) expect(pokedex.species[key], key).toBeTruthy();
  }
});

test('시설 자료가 비어 있어도 조건·경품·집·가르침이 깨지지 않는다', () => {
  const rs = save();
  expect(facilitiesOf(db)).toBe(data);
  for (const bare of [{}, { houses: [] }, { gates: {}, gameCorner: {} }]) {
    expect(gateOpen(bare, rs, null)).toBe(true);
    expect(gateOpen(bare, rs, 'celadon')).toBe(false);
    expect(cornerPrizes(bare, rs)).toEqual([]);
    expect(housesAt(bare, { town: 'pallet' })).toEqual([]);
    expect(tutorsAt(bare, rs, ['pewter'])).toEqual([]);
  }
});

test('조건 열쇠: 받은 도구까지 보는 두 열쇠는 스테이지와 도구가 모두 있어야 켜진다', () => {
  expect(gateOpen(data, save(), 'tea')).toBe(false);
  expect(gateOpen(data, save({ bag: { tea: 1 } }), 'tea')).toBe(true);
  expect(gateOpen(data, save({ bag: { tea: 1 }, completedStages: [] }), 'tea')).toBe(false);
  expect(gateOpen(data, save({ bag: { bicycle: 1 } }), 'fanClub')).toBe(true); // the voucher was given away for it
  expect(gateOpen(data, save(), 'celadon')).toBe(true);
});

/* ------------------------------------------------------------------ houses */

test('집: 마을과 길에 나뉘어 서고, 쉬면 모두 회복한다. 저택 책장은 일지 자료가 있을 때만 보인다', () => {
  expect(housesAt(data, { town: 'pallet', stage: 'kt01_pallet_town' }).map((h) => h.id)).toEqual(['rival_house']);
  expect(housesAt(data, { town: 'one', stage: 'kt12_one_island' }).map((h) => h.id)).toEqual(['network_center']);
  expect(housesAt(data, { stage: 'krt_ember_spa' }).map((h) => h.id)).toEqual(['ember_spa']);
  for (const id of ['rival_house', 'ember_spa', 'chansey_house']) {
    const rs = save();
    Object.assign(rs.party[0], { hp: 1, status: 'brn' });
    expect(restAt(rs, house(id)), id).toBe(true);
    expect([rs.party[0].hp, rs.party[0].status], id).toEqual([rs.party[0].maxHp, null]);
  }
  expect(restAt(save(), house('museum'))).toBe(false);
  const { mansion: _, ...plain } = data;
  expect(housesAt(plain, { stage: 'kt11_pokemon_mansion' })).toEqual([]);
  const full = { ...plain, mansion: { books: [1, 2, 3, 4].map((n) => ({ id: `diary_${n}`, floorKo: '2F', pages: ['일기'] })) } };
  expect(housesAt(full, { stage: 'kt11_pokemon_mansion' }).map((h) => h.id)).toEqual(['mansion_journal']);
  const rs = save();
  const books = houseBooks(full, house('mansion_journal'));
  expect(books.map((b) => readBook(db, rs, b))).toEqual([true, true, true, true]);
  expect(readBook(db, rs, books[0])).toBe(false);
  expect(reopen(rs).kanto.diaries).toEqual(['diary_1', 'diary_2', 'diary_3', 'diary_4']);
  expect(readBook(db, rs, house('trainer_school').books[0])).toBe(false);
});

test('칸나의 인형은 전당등록 한 번에 하나씩, 여덟이 끝이다', () => {
  const home = house('lorelei_house');
  expect(dollsOf(save({ hallOfFame: [] }), home)).toEqual([]);
  expect(dollsOf(save({ hallOfFame: [{}, {}] }), home)).toEqual(['52', '113']);
  expect(dollsOf(save({ hallOfFame: Array(30).fill({}) }), home)).toEqual(['52', '113', '29', '39', '32', '22', '18', '131']);
  expect(houseLines({ gates: {} }, save({ hallOfFame: [{}] }), { lines: [{ wins: 2, pages: ['둘'] }, { wins: 1, pages: ['하나'] }, { pages: ['없음'] }] })).toEqual(['하나']);
});

test('기쁨의 가게: 진열이 네 번 바뀌고, 마지막에는 슈퍼볼이 빠진다', () => {
  const shop = house('joyful_shop');
  const until = (key) => save({ completedStages: stages.slice(0, stages.indexOf(data.gates[key]) + 1) });
  expect(shopItems(data, until('triPass'), shop)).toEqual(['great-ball', 'fresh-water']);
  expect(shopItems(data, until('lostelle'), shop)).toEqual(['great-ball', 'ultra-ball', 'fresh-water', 'soda-pop']);
  expect(shopItems(data, until('league'), shop)).toHaveLength(6);
  const last = shopItems(data, until('network'), shop);
  expect(last).toEqual(['ultra-ball', 'repeat-ball', 'timer-ball', 'fresh-water', 'soda-pop', 'lemonade', 'moomoo-milk', 'lava-cookie']);
  const rs = save();
  expect(buyAt(db, rs, 'lava-cookie', 2).ok).toBe(true);
  expect([rs.bag['lava-cookie'], rs.money]).toEqual([2, 50000 - 2 * db.items['lava-cookie'].buyPrice]);
});

test('기술마니아: 작은버섯 둘이나 큰버섯 하나. 배우지 못하면 버섯이 남고, 값이 없는 집은 하트비늘이다', () => {
  const home = house('move_maniac');
  const rs = save({ bag: { 'tiny-mushroom': 3, 'big-mushroom': 1 } });
  expect(feesHeld(rs, home).map((f) => f.slug)).toEqual(['tiny-mushroom', 'big-mushroom']);
  expect(remindFees({})).toEqual([{ slug: 'heart-scale', qty: 1 }]);
  const mon = rs.party[0];
  const past = () => getLearnablePastMoves(db, mon);
  const [tiny, big] = home.fee;
  expect(mon.moves).toHaveLength(4);
  expect(remindForFee(db, rs, 0, past()[0].slug, null, tiny, past()).ok).toBe(false); // four moves, none given up
  expect(rs.bag['tiny-mushroom']).toBe(3);
  mon.moves = mon.moves.slice(0, 2);
  expect(remindForFee(db, rs, 0, past()[0].slug, null, tiny, past()).ok).toBe(true);
  expect(rs.bag['tiny-mushroom']).toBe(1);
  expect(remindForFee(db, rs, 0, past()[0].slug, null, tiny, past()).ok).toBe(false);
  expect(remindForFee(db, rs, 0, past()[0].slug, null, big, past()).ok).toBe(true);
  expect([rs.bag['tiny-mushroom'], rs.bag['big-mushroom'], mon.moves.length]).toEqual([1, undefined, 4]);
});

/* ------------------------------------------------------------------ tutors and trades */

test('기술가르침 18종: 자리·기술·배우는 포켓몬이 실제로 있고, 무료로 몇 번이든 배운다', () => {
  expect(data.tutors).toHaveLength(18);
  expect(new Set(data.tutors.map((t) => t.move)).size).toBe(18);
  for (const t of data.tutors) {
    expect(towns.has(t.at) || stages.includes(t.at), t.id).toBe(true);
    expect(db.moves[t.move], t.move).toBeTruthy();
    expect(t.who.filter((key) => !pokedex.species[key]), t.id).toEqual([]);
    const rs = save({ bag: { 'poke-doll': 2, tea: 1 }, party: [t.who[0], t.who.at(-1)].map((key) => without(createMon(db, key, 50, { happiness: 255 }), t.move)) });
    rs.party.forEach((m) => { m.happiness = 255; });
    expect(tutorsAt(data, rs, [t.at]).map((x) => x.id), t.id).toContain(t.id);
    const { money } = rs;
    for (const i of t.need?.lead ? [0] : [0, 1]) expect(learnFromTutor(db, data, rs, t.id, i), t.id).toMatchObject({ ok: true, learned: t.move });
    expect([rs.money, taughtMoves(db, reopen(rs))], t.id).toEqual([money, [t.move]]);
  }
});

test('가르침 조건: 열쇠·종·이미 아는 기술·삐삐인형·선두 친밀도 255', () => {
  const early = save({ completedStages: [] });
  expect(tutorsAt(data, early, ['kt03_route_4_east'])).toEqual([]);
  expect(learnFromTutor(db, data, early, 'tutor_mega_punch', 0).ok).toBe(false);
  const rs = save({ bag: { tea: 1 } });
  const mimic = tutor('tutor_mimic');
  without(rs.party[0], 'mimic');
  expect(learnFromTutor(db, data, rs, mimic.id, 0)).toMatchObject({ ok: false, reason: expect.stringContaining('삐삐인형이 모자라요') });
  rs.bag['poke-doll'] = 1;
  while (rs.party[0].moves.length < 4) rs.party[0].moves.push({ slug: `x${rs.party[0].moves.length}`, pp: 1, maxPp: 1 });
  expect(learnFromTutor(db, data, rs, mimic.id, 0).ok).toBe(false); // four moves, none given up
  expect(rs.bag['poke-doll']).toBe(1);
  expect(learnFromTutor(db, data, rs, mimic.id, 0, 3).ok).toBe(true);
  expect(rs.bag['poke-doll']).toBeUndefined();
  expect(tutorBlock(db, rs, mimic, rs.party[0])).toBe('이미 알아요');
  expect(tutorBlock(db, rs, tutor('tutor_softboiled'), rs.party[1])).toBe('배울 수 없어요');
  expect(tutorBlock(db, rs, mimic, { isEgg: true })).toBe('알이에요');
  const plant = tutor('tutor_frenzy_plant');
  const [bush, other] = [createMon(db, '3', 60), createMon(db, '129', 5)];
  Object.assign(without(bush, plant.move), { happiness: 254 });
  const master = save({ party: [other, bush] });
  expect(tutorBlock(db, master, plant, bush)).toBe('맨 앞에 있어야 해요');
  master.party.reverse();
  expect(tutorBlock(db, master, plant, bush)).toBe('친밀도 254/255');
  bush.happiness = 255;
  expect(tutorBlock(db, master, plant, bush)).toBe('');
});

test('주민 교환 아홉 건: 자리와 포켓몬이 실제로 있고, 세 사람은 둘 가운데 하나를 고른다', () => {
  const trades = db.world.people.filter((p) => p.kind === 'trade');
  expect(trades.map((p) => p.id)).toEqual(['trade_mr_mime', 'trade_jynx', 'trade_nidoran_f', 'trade_farfetchd', 'trade_nidorina', 'trade_lickitung', 'trade_electrode', 'trade_tangela', 'trade_seel']);
  for (const p of trades) {
    expect(towns.has(p.at) || stages.includes(p.at), p.id).toBe(true);
    for (const o of tradeOptions(p)) expect([Boolean(pokedex.species[o.want]), Boolean(pokedex.species[o.give?.key ?? o.give])], p.id).toEqual([true, true]);
  }
  expect(trades.filter((p) => tradeOptions(p).length === 2)).toHaveLength(3);
});

test('연결의끈: 무지개백화점 4F에서 배지 조건 없이 8,000원', () => {
  const floor = data.departmentStore.floors.find((f) => f.id === '4F');
  expect([floor.labelKo, floor.items.at(-1), db.items['linking-cord'].buyPrice]).toEqual(['선물', 'linking-cord', 8000]);
  expect(floorStock(data, save({ badges: [], completedStages: [] }), floor).items).toContain('linking-cord');
  expect(itemSources(db, 'linking-cord')[0]).toBe('무지개백화점 4F · 8,000원');
});

test('날짜와 무관: 어느 날이든 같은 집과 가르침이 열린다', () => {
  const real = Date.now;
  const seen = [];
  try {
    for (const day of ['2026-01-01T03:00:00', '2026-07-15T12:00:00', '2027-12-31T22:00:00']) {
      Date.now = () => new Date(day).getTime();
      const rs = save({ bag: { tea: 1 } });
      seen.push(JSON.stringify([...towns].map((town) => [housesAt(data, { town }).map((h) => [h.id, houseLines(data, rs, h)]), tutorsAt(data, rs, [town]).map((t) => t.id)])));
    }
  } finally {
    Date.now = real;
  }
  expect(new Set(seen).size).toBe(1);
});

/* ------------------------------------------------------------------ on the screen */

async function openKanto(page, stageId, more = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route(/\/data\/regions\.json$/, (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(gameData('regions').map((r) => (r.id === 'kanto' ? { ...r, playable: true } : r))) }));
  await openGame(page, { key: 'dc-game:pokemon:kanto-facilities' });
  const at = (stage, over = {}) => patchState(page, async (whole, [stageNow, ids, badges, { party = [['35', 40], ['129', 5]], ...rest }]) => {
    const { createEmptyRegionState: empty } = await import('/v2/games/pokemon/engine/state.mjs');
    const { createMon: make } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    whole.currentRegion = 'kanto';
    whole.regions.kanto = {
      ...empty('kanto'), started: true, playerName: '레드', starterKey: '1', starterSlug: 'bulbasaur', money: 50000, stageId: stageNow, completedStages: ids, badges,
      hms: ['cut', 'strength'], championCleared: true, stageProgress: { dialogueIdx: 999, afterDialogueIdx: 999, trainerIdx: 999, bossDone: true, rivalDone: true, wildBossDone: true },
      party: party.map(([key, level]) => make(window.__pkDebug.getDb(), key, level, { shiny: false })), ...rest,
    };
  }, [stage, stages, db.rules.badges.map((b) => b.id), over]);
  await at(stageId, more);
  return { errors, at, now: async () => (await readState(page)).regions.kanto };
}
const hearOut = async (page) => {
  const next = page.locator('[data-pk-service="next"]');
  while (await next.count()) await next.first().click();
};

test('화면: 지하통로 칸이 없어도 마을이 열리고, 모든 집이 320px에서 넘치지 않는다', async ({ page }) => {
  test.setTimeout(180000);
  await page.setViewportSize({ width: 320, height: 800 });
  const { errors, at } = await openKanto(page, 'kt01_pallet_town');
  await expect(page.locator('[data-pk-facility="underground_path"], [data-pk-hub-holds~="underground_path"]')).toHaveCount(0);
  for (const h of data.houses.filter((x) => !x.booksFrom)) {
    await at(h.at || db.world.towns.find((t) => t.id === h.town).stageIds[0]);
    await openPlace(page, h.id);
    await expect(page.locator(`[data-pk-house="${h.id}"]`), h.id).toBeVisible();
    await hearOut(page);
    await expectNoOverflow(page);
    await page.locator('[data-pk-close]').click();
    await expect(page.locator('.pk-modal-backdrop')).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test('화면: 온천에서 쉬면 회복하고, 책을 읽은 뒤에는 할 일로 돌아온다', async ({ page }) => {
  const { at, now } = await openKanto(page, 'krt_ember_spa');
  await patchState(page, (save) => { save.regions.kanto.party[0].hp = 1; });
  await openPlace(page, 'ember_spa');
  await hearOut(page);
  await page.locator('[data-pk-service="heal"]').click();
  await expect.poll(async () => { const [mon] = (await now()).party; return mon.hp === mon.maxHp; }).toBe(true);
  await at('kt01_viridian_city');
  await openPlace(page, 'trainer_school');
  await hearOut(page);
  await page.locator('[data-pk-service="book"]').first().click();
  await hearOut(page);
  await expect(page.locator('[data-pk-service="book"]')).toHaveCount(6);
});

test('화면: 흉내내기는 삐삐인형을 건네고 배우고, 끝자락곶은 선두와 친밀도를 본다', async ({ page }) => {
  const { at, now } = await openKanto(page, 'kt09_saffron_city', { bag: { tea: 1, 'poke-doll': 1 } });
  await patchState(page, (save) => { const [mon] = save.regions.kanto.party; mon.moves = mon.moves.filter((m) => m.slug !== 'mimic').slice(0, 2); });
  await openPlace(page, 'tutor_mimic');
  await hearOut(page);
  await page.locator('[data-pk-tutor="yes"]').click();
  await expect(page.locator('[data-pk-fac-pick="1"]')).toBeDisabled();
  await page.locator('[data-pk-fac-pick="0"]').click();
  await expect.poll(async () => (await now()).party[0].moves.some((m) => m.slug === 'mimic')).toBe(true);
  expect([(await now()).bag['poke-doll'], (await now()).kanto.tutors]).toEqual([undefined, ['mimic']]);
  await at('krt_cape_brink', { party: [['3', 60]] });
  await openPlace(page, 'cape_brink');
  await hearOut(page);
  await expect(page.locator('[data-pk-tutor-of="cape_brink"]')).toContainText('친밀도');
  await expect(page.locator('[data-pk-tutor="yes"]')).toHaveCount(0);
});
