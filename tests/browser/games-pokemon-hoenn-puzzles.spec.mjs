/** Hoenn: the six rooms of the maze of a house, solved by hand for nothing or skipped for 3 P, and the braille of the seal and the three ruins. */
import { test, expect } from '@playwright/test';
import { brailleLetter, brailleOf } from '../../public/v2/games/pokemon/engine/kanto_puzzle.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { payThenDo } from '../../public/v2/games/pokemon/engine/points.mjs';
import { ownOf, regionRule, registerRegions } from '../../public/v2/games/pokemon/engine/region.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import * as T from '../../public/v2/games/pokemon/engine/trick_rooms.mjs';
import { expectNoOverflow, gameData } from './games-kit.mjs';

const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items', 'rules', 'regions'].map((name) => [name, gameData(name)]));
registerRegions(shared.regions);
const db = {
  ...shared, region: shared.regions.find((r) => r.id === 'hoenn'), story: gameData('hoenn_story'), world: gameData('hoenn_world'), rules: { ...shared.rules, ...gameData('hoenn_rules') }, facilities: gameData('hoenn_facilities'),
};
const { regiSeal, trickHouse, puzzles } = db.facilities;
const badges = db.rules.badges.map((b) => b.id);
const save = (over = {}) => normalizeRegionState(Object.assign(createEmptyRegionState('hoenn'), { started: true, badges, hms: db.rules.hms.map((h) => h.id), party: [createMon(db, '252', 40)], bag: {} }, over), 'hoenn');
const reopen = (rs) => normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'hoenn');
const LETTER = { u: 'up', d: 'down', l: 'left', r: 'right' };
/** One way through every room, found by a search: letters are steps, `#` the number of the door, `0`–`2` an answer. */
const WAYS = {
  room_1: 'uullluuuuuullrrdddrruuurrrrr',
  room_2: 'uuurrrlllllddllruuuuulluuurrrddrruurrrrr#',
  room_3: 'luuuudddldddlluudrruurrrrddllruuruuruur',
  room_4: 'llurrrrrrurrldddddddlurulllllll',
  room_5: 'rrrr0rrrddllll2lllddrr1rrrrrd',
  room_6: 'rrrrllllddrrrllldllllrrrrrlullrlrrdd',
};
function walk(rs, id) {
  const room = T.roomDef(db, id);
  const board = T.newRoom(room);
  let res = null;
  [...WAYS[id]].forEach((c, i) => {
    res = T.actRoom(db, rs, room, board, LETTER[c] ? { dir: LETTER[c] } : c === '#' ? { code: T.codeOf(room) } : { answer: Number(c) });
    expect(res.ok, `${id} ${i + 1}번째 ${c}: ${res.textKo}`).toBe(true);
  });
  return { board, res };
}

/* ------------------------------------------------------------------ the house */

test('자료: 방 여섯은 네모반듯하고, 상품은 실제 도구이며, 열리는 배지는 1·3·4·5·6·7개다', () => {
  expect(trickHouse.rooms.map((r) => r.id)).toEqual(Object.keys(WAYS));
  for (const room of trickHouse.rooms) {
    expect(new Set(room.rows.map((r) => r.length)).size, room.id).toBe(1);
    expect(room.password, room.id).toBeTruthy();
    for (const [slug, n] of room.prizes) expect([Boolean(shared.items[slug] || shared.moves[slug.replace(/^tm-/, '')]), n > 0], slug).toEqual([true, true]);
  }
  const opens = trickHouse.rooms.map((room) => badges.findIndex((_, i) => !T.roomLock(db, save({ badges: badges.slice(0, i + 1) }), room.id)) + 1);
  expect(opens).toEqual([1, 3, 4, 5, 6, 7]);
  expect(puzzles.skipCost).toBe(3);
});

test('여섯 방 모두 손으로 풀면 0 P로 열리고, 상품은 한 번만 준다', () => {
  let rs = save();
  for (const room of trickHouse.rooms) {
    const { board, res } = walk(rs, room.id);
    expect(res.done, room.id).toBe(true);
    const got = T.solveRoom(db, rs, room.id, board);
    expect([got.ok, got.prizes], room.id).toEqual([true, room.prizes]);
    rs = reopen(rs);
    const bag = JSON.stringify(rs.bag);
    expect(T.solveRoom(db, rs, room.id, board).ok, room.id).toBe(false);
    expect(JSON.stringify(rs.bag)).toBe(bag);
  }
  expect(rs.hoenn.trick).toEqual(Object.keys(WAYS));
  expect([T.nextRoom(db, rs), regionRule(db, rs, 'trickSolved')]).toEqual([null, true]);
});

test('건너뛰기: 3 P 한 번에 상품이 하나씩이고, 포인트가 모자라거나 잠긴 방이면 아무것도 바뀌지 않는다', async () => {
  const api = (have) => { const log = []; return { log, points: { balance: () => have, spend: (n) => { if (n > have) return false; log.push(n); return true; } } }; };
  const skip = (rs, id, have) => { const a = api(have); return payThenDo(rs, a, { cost: puzzles.skipCost, run: (r) => T.skipRoom(db, r, id), reasonKo: '', whatKo: '퍼즐을 건너뛰려면' }).then((res) => [Boolean(res.ok), a.log]); };
  const rs = save();
  expect(await skip(rs, 'room_1', 2)).toEqual([false, []]);
  expect(rs.hoenn.trick).toEqual([]);
  expect(await skip(rs, 'room_1', 10)).toEqual([true, [3]]);
  expect(T.prizesOf(T.roomDef(db, 'room_1')).map(([slug, n]) => rs.bag[slug] === n)).not.toContain(false);
  expect(await skip(rs, 'room_1', 10)).toEqual([false, []]);
  expect(await skip(save({ badges: badges.slice(0, 2) }), 'room_2', 10)).toEqual([false, []]);
});

/* ------------------------------------------------------------------ the seal */

test('점자: 판마다 글자표에 있는 점으로만 쓰였고, 빈칸 말고는 모두 읽을 수 있다', () => {
  const part = { 첫소리: 'first', 홀소리: 'vowel', 받침: 'last' };
  for (const [title, letters] of regiSeal.seal.table) for (const ko of letters) expect(brailleLetter(part[title], ko).length, `${title} ${ko}`).toBeGreaterThan(0);
  for (const text of [...regiSeal.seal.outer, regiSeal.seal.wall, regiSeal.seal.plate, ...regiSeal.ruins.map((r) => r.sign)]) {
    expect(brailleOf(text).filter((cell) => !cell.length).length, text).toBe(text.split(' ').length - 1);
  }
});

test('봉인: 시라칸과 고래왕이 파티에 있고 다이빙을 쓸 수 있어야 풀리며, 한 번 풀리면 그대로다', () => {
  const { seal } = ownOf(db);
  const pair = [createMon(db, '369', 40), createMon(db, '321', 42)];
  const need = (over) => seal.needs(db, save(over));
  expect(need({})).toEqual({ relicanth: false, wailord: false, dive: true });
  expect(need({ party: pair, badges: badges.slice(0, 6) })).toEqual({ relicanth: true, wailord: true, dive: false });
  let rs = save({ party: [pair[0]] });
  expect([seal.open(db, rs), seal.broken(rs), regionRule(db, rs, 'sealBroken')]).toEqual([false, false, false]);
  rs = save({ party: [{ ...pair[1], hp: 0 }, pair[0]] }); // the order does not matter, nor does fainting
  expect(seal.open(db, rs)).toBe(true);
  rs = reopen({ ...rs, party: [pair[0]] });
  expect([seal.broken(rs), regionRule(db, rs, 'sealBroken')]).toEqual([true, true]);
});

/* ------------------------------------------------------------------ windows: the modules on their own, with a small stand-in for the game around them */

/** Opens `make` of `file` on a save made of `over`. `window.__w` = `{ rs, feature, log, mon }`. */
async function bench(page, file, make, over) {
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/style.css`);
  await page.setContent('<!doctype html><div class="game-host" data-game="pokemon"><div class="pk-stage"></div></div>');
  await page.addStyleTag({ url: '/v2/games/pokemon/style.css' });
  await page.evaluate(async (o) => {
    const at = '/v2/games/pokemon/';
    const [regions, state, story, pokemon, points, module] = await Promise.all(['engine/region.mjs', 'engine/state.mjs', 'engine/story.mjs', 'engine/pokemon.mjs', 'engine/points.mjs', o.file].map((f) => import(at + f)));
    const db = await regions.loadRegion('hoenn');
    db.facilities ??= await (await fetch(`${at}data/hoenn_facilities.json`)).json();
    regions.useRegion(db);
    const host = document.querySelector('.game-host');
    const mon = (key, level = 40) => pokemon.createMon(db, key, level);
    const rs = state.normalizeRegionState(Object.assign(state.createEmptyRegionState('hoenn'), {
      started: true, variant: 'ruby', badges: db.rules.badges.map((b) => b.id), hms: db.rules.hms.map((h) => h.id), party: [mon('252')],
    }, o.over), 'hoenn');
    const log = { paid: 0, saved: 0, drawn: 0 };
    const api = { points: { balance: () => 50, spend: (n) => { log.paid += n; return true; } } };
    const closeModal = () => host.querySelector('.pk-modal-backdrop')?.remove();
    const ctx = {
      db, api, world: () => db.world, rs: () => rs, devOn: () => false, isBusy: () => false, screenTaken: () => false, persist: async () => { log.saved += 1; }, toast() {}, announce() {}, closeModal,
      openModal: (node) => { closeModal(); host.append(node); }, updateHeader() {}, renderCurrentView: () => { log.drawn += 1; }, stageUI: { stageEl: host.querySelector('.pk-stage') },
      priceOf: (key) => db.rules.pointCosts[key] ?? 0, payFor: (deed) => points.payThenDo(rs, api, deed), townHere: () => story.getTownForStage(db.world, rs.stageId),
    };
    const feature = module[o.make](ctx);
    window.__w = { rs, feature, log, mon };
  }, { file, make, over });
}
const press = async (page, ...ids) => { for (const id of ids) await page.locator(`[data-pk-seal="${id}"]`).click(); };

test('화면: 없는 포켓몬을 알려 주고, 둘을 데려오면 봉인이 풀려 바로 저장된다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await bench(page, 'ui/regi_seal.mjs', 'createRegiSealFeature', { stageId: 'hn_regi_seal' });
  await page.evaluate(() => { const { rs, feature, mon } = window.__w; rs.boxes[0][0] = mon('369'); feature.onView(rs); });
  await page.locator('.pk-puzzle-open').click();
  await expect(page.locator('.pk-dp-letters')).toHaveCount(3);
  await press(page, 'next', 'next', 'next', 'next', 'next');
  await expect(page.locator('[data-pk-seal="next"]')).toHaveCount(0);
  await press(page, 'inner', 'dig');
  await expect(page.locator('[data-pk-seal="touch"]')).toBeDisabled();
  await expect(page.locator('[data-pk-seal-slot="369"]')).toContainText('PC에서 데려올 수 있어요');
  await page.locator('[data-pk-seal-find="321"]').click();
  await expect(page.locator('[data-pk-seal-slot="321"]')).toContainText('고래왕자');
  await expectNoOverflow(page);
  await page.locator('[data-pk-close]').click();
  await page.evaluate(() => { const { rs, feature, mon } = window.__w; rs.party.push(mon('369'), mon('321', 42)); feature.open(); });
  await press(page, 'inner', 'dig', 'touch');
  await expect(page.locator('[data-pk-seal-say]')).toContainText('어딘가 멀리 있는 문이 열리는 듯한 소리다');
  expect(await page.evaluate(() => [window.__w.rs.hoenn.regiSeal, window.__w.log.saved, window.__w.log.paid])).toEqual([true, 1, 0]);
  await press(page, 'close');
  await page.evaluate(() => window.__w.feature.onView(window.__w.rs));
  await expect(page.locator('.pk-puzzle-open')).toHaveCount(0);
});

for (const [stage, wrong, right] of [
  ['hn_desert_ruins', ['dir-down', 'do'], ['dir-right', 'dir-right', 'dir-down', 'dir-down', 'do']],
  ['hn_island_cave', ['touch'], ['wait']],
  ['hn_ancient_tomb', ['n', 'do'], ['center', 'do']],
]) {
  test(`화면: ${stage} — 틀려도 잃는 것이 없고, 맞히면 벽이 열린다`, async ({ page }) => {
    await bench(page, 'ui/regi_seal.mjs', 'createRegiSealFeature', { stageId: stage, hoenn: { regiSeal: true } });
    await page.evaluate(() => window.__w.feature.open());
    await press(page, ...wrong);
    await expect(page.locator('[data-pk-seal-say]')).toContainText('아무 일도 일어나지 않았다');
    await press(page, ...right);
    await expect(page.locator('[data-pk-seal-say]')).toContainText('벽이 천천히 열렸다!');
    expect(await page.evaluate(() => window.__w.log.paid)).toBe(0);
  });
}

test('화면: 대저택은 방 여섯을 보여 주고, 첫 방을 걸어서 풀면 상품을 받는다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await bench(page, 'ui/dungeon_puzzle.mjs', 'createDungeonPuzzleFeature', { stageId: 'hn_trick_house' });
  await page.evaluate(() => window.__w.feature.open('trick_house'));
  await expect(page.locator('[data-pk-room-open]')).toHaveCount(6);
  await expectNoOverflow(page);
  await page.locator('[data-pk-room-open="room_1"]').click();
  await expectNoOverflow(page);
  for (const c of WAYS.room_1) await page.locator(`[data-pk-dir="${LETTER[c]}"]`).click();
  await expect(page.locator('[data-pk-room-prize="room_1"]')).toHaveCount(1);
  expect(await page.evaluate(() => [window.__w.rs.hoenn.trick, window.__w.log.saved, window.__w.log.paid])).toEqual([['room_1'], 1, 0]);
});
