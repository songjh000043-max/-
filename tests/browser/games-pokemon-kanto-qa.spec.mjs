/**
 * Kanto before it opens: every region in one save never touch one another, old and broken saves open, and what goes wrong only at the edge:
 * an Egg in the Hall of Fame, the ship that has left, speed mode in front of what is the player's own, the road to Mew.
 */
import { test, expect } from '@playwright/test';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import { createBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import { createServerSave, readServer } from '../../public/v2/games/pokemon/engine/cloud.mjs';
import { makeGiftEgg } from '../../public/v2/games/pokemon/engine/daycare.mjs';
import { countFinds, lookAround } from '../../public/v2/games/pokemon/engine/finds.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { registerRegions, useRegion } from '../../public/v2/games/pokemon/engine/region.mjs';
import { runSpeedMode, speedHoldReason, storyHoldReason } from '../../public/v2/games/pokemon/engine/speed.mjs';
import {
  createEmptyRegionState, createEmptySave, depositToCrossRegionBank, disableDevMode, enableDevMode, normalizeRegionState, normalizeSave, withdrawFromCrossRegionBank,
} from '../../public/v2/games/pokemon/engine/state.mjs';
import { mustCount } from '../../public/v2/games/pokemon/engine/trainers.mjs';
import { beginTowerBattle, startTower } from '../../public/v2/games/pokemon/engine/trainer_tower.mjs';
import { brokenImages, expectNoOverflow, gameData, openGame, othersOf, patchState, playUntil, readState, startedRegions } from './games-kit.mjs';

const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items'].map((name) => [name, gameData(name)]));
const REGIONS = gameData('regions');
/** A file of the region that `files` of `regions.json` names; one that is not written yet is left out. */
const filed = (id, name) => (REGIONS.find((r) => r.id === id).files?.includes(name) ? { [name]: gameData(`${id}_${name}`) } : {});
const load = (id) => ({
  ...shared, region: REGIONS.find((r) => r.id === id), rules: { ...gameData('rules'), ...gameData(`${id}_rules`) }, story: gameData(`${id}_story`), world: gameData(`${id}_world`),
  rematches: gameData(`${id}_rematches`), mapInfo: gameData(`${id}_map_info`), ...filed(id, 'facilities'),
});
const IDS = startedRegions();
/** Which one it is, from 1: `rich` makes every number of a region from it. */
const nth = (id) => IDS.indexOf(id) + 1;
const DB = Object.fromEntries(IDS.map((id) => [id, load(id)]));
const db = DB.kanto;
const { world } = db;
registerRegions(REGIONS);
// The region the engine falls back on is shared by every spec of a worker: Sinnoh again when this one is over.
test.beforeAll(() => { useRegion(db); });
test.afterAll(() => { useRegion(DB.sinnoh); });
const chainOf = (d) => { const out = []; for (let s = d.story.stages[0]; s; s = story.getStage(d, s.nextStageId)) out.push(s.id); return out; };
const chain = chainOf(db);
const before = (id) => chain.slice(0, chain.indexOf(id));
const HUB = { dialogueIdx: 999, afterDialogueIdx: 999, trainerIdx: 999, bossDone: true, rivalDone: true, wildBossDone: true };
const FRESH = { dialogueIdx: 999, afterDialogueIdx: 0, trainerIdx: 0, wildSteps: 99, wildWins: 99 };
const plain = (x) => JSON.parse(JSON.stringify(x));
const save = (over = {}) => normalizeRegionState({
  ...createEmptyRegionState('kanto'), started: true, playerName: '레드', starterKey: '1', starterSlug: 'bulbasaur', party: [createMon(db, '3', 60, { shiny: false })], stageId: 'kt03_route_3', ...over,
}, 'kanto');
const purse = (n) => { const w = { left: n }; w.points = { balance: () => w.left, spend: (c) => { if (c > w.left) return false; w.left -= c; return true; } }; return w; };

/** One region of a save worth losing: nothing in it is the same as in another one. */
function rich(id, n) {
  const d = DB[id];
  const mon = (key, level) => createMon(d, key, level, { shiny: false });
  const rs = {
    ...createEmptyRegionState(id), started: true, playerName: `주인공${n}`, starterKey: d.region.starterIds[0], starterSlug: story.starterSlugs(d)[d.region.starterIds[0]], stageId: chainOf(d)[12 + n],
    completedStages: chainOf(d).slice(0, 12 + n), stageProgress: { ...HUB }, money: 1000 * n + n, bag: { potion: n, 'poke-ball': n * 10 }, badges: d.rules.badges.slice(0, n).map((b) => b.id),
    party: [mon(d.region.starterIds[0], 20 + n), mon('16', 10 + n)], battlesWon: n * 7, pointsSpent: n * 3, coins: n * 11, pokedexCaught: ['16'], pokedexSeen: ['16', '19'],
  };
  rs.boxes[n][n] = mon('19', 5 + n);
  if (id !== 'kanto') rs.frontier = { ...rs.frontier, streaks: { [`tower:${n}`]: n }, bp: n * 5 };
  else Object.assign(rs, {
    kanto: { fossil: '138', dojo: '106', tutors: ['dynamic-punch'], diaries: ['diary_1'] }, daycareSolo: { mon: mon('21', 9), depositedLevel: 8, depositedExp: 1, depositedAt: 1 },
    kantoPuzzle: { boards: {}, solved: ['silph_warp'], skipped: ['hideout_spin'] }, trainerTower: { run: null, best: { single: 31, knockout: null }, clears: { single: 2, knockout: 0 }, prizes: [] },
  });
  return normalizeRegionState(plain(rs), id);
}
const allRegions = () => normalizeSave({ ...createEmptySave(), currentRegion: 'kanto', regions: Object.fromEntries(IDS.map((id) => [id, rich(id, nth(id))])) });

/* ------------------------------------------------------------------ one save, every region */

test('클라우드: 두 기기의 관동 진행이 이어지고, 다른 지방은 그대로다. 관동을 모르는 옛 앱도 지우지 않는다', async () => {
  let doc = null;
  let revs = 0;
  const cloud = {
    load: async () => doc && { ...doc },
    save: async (data, base) => {
      if ((doc?.rev ?? null) !== base) return { ok: false, conflict: true };
      doc = { rev: `r${revs += 1}`, savedAt: 1, data: plain(data) };
      return { ok: true, rev: doc.rev };
    },
  };
  const windowOf = (id, save) => {
    const d = { save, sync: createServerSave({ cloud, session: { id, tab: id }, getSave: () => d.save, onElsewhere: () => { throw new Error('묻지 않아야 함'); }, now: () => 1 }) };
    return d;
  };
  const a = windowOf('a', allRegions());
  const { kanto: _, ...others } = plain(a.save.regions);
  a.sync.begin({ rev: null });
  a.sync.changed();
  expect(await a.sync.flush()).toBe('saved');
  const first = await readServer(cloud);
  const b = windowOf('b', normalizeSave(first.save));
  expect(plain(b.save.regions)).toEqual(plain(a.save.regions));
  b.sync.begin({ rev: first.rev });
  b.save.regions.kanto.money = 77;
  b.sync.changed();
  expect(await b.sync.flush()).toBe('saved');
  a.save = normalizeSave((await readServer(cloud)).save);
  expect(plain(a.save.regions)).toMatchObject({ ...others, kanto: { money: 77, daycareSolo: { mon: { key: '21' } }, trainerTower: { clears: { single: 2 } } } });
  // An app whose list of regions ends before Kanto keeps what it does not know: its save has a region of that name and no rules for it.
  const strange = normalizeSave({ ...plain(a.save), regions: { ...plain(a.save.regions), atlantis: { ...plain(a.save.regions.kanto), money: 5 } } });
  expect(strange.regions.atlantis).toMatchObject({ started: true, money: 5, badges: a.save.regions.kanto.badges, party: [{ key: '1' }, { key: '16' }] });
});

test('저장: 옛·빈·깨진 관동 저장이 열리고, 두 번 열어도 같으며, 다른 지방을 건드리지 않는다', () => {
  const whole = allRegions();
  const { kanto: _, ...others } = plain(whole.regions);
  const old = plain(whole.regions.kanto);
  for (const k of ['kanto', 'kantoPuzzle', 'trainerTower', 'daycareSolo', 'storyRev', 'people', 'seeker', 'safari', 'frontier']) delete old[k];
  const broken = { ...plain(whole.regions.kanto), kanto: 'x', kantoPuzzle: [], trainerTower: 7, daycareSolo: 'egg', daycare: null, badges: 'all', completedStages: null, bag: 3, party: 'none', boxes: {}, stageProgress: null };
  for (const [name, raw] of Object.entries({ old, empty: {}, nothing: null, text: 'kanto', broken })) {
    const read = normalizeSave({ ...plain(whole), regions: { ...plain(whole.regions), kanto: raw } });
    for (const id of othersOf('kanto')) expect(plain(read.regions[id]), `${name} ${id}`).toEqual(others[id]);
    const rs = normalizeRegionState(plain(read.regions.kanto), 'kanto');
    expect([rs.started, rs.money, rs.badges, rs.completedStages, rs.party.length], name).toEqual([read.regions.kanto.started, read.regions.kanto.money, read.regions.kanto.badges, read.regions.kanto.completedStages, read.regions.kanto.party.length]);
    expect([Array.isArray(rs.badges), Array.isArray(rs.completedStages), Array.isArray(rs.party), Array.isArray(rs.boxes)], name).toEqual([true, true, true, true]);
    expect(plain(normalizeRegionState(plain(rs), 'kanto')), name).toEqual(plain(rs));
    expect(() => story.getStageProgressSummary(db, rs), name).not.toThrow();
  }
  expect(normalizeSave({ ...plain(whole), regions: { ...plain(whole.regions), kanto: old } }).regions.kanto).toMatchObject({ money: 1001 * nth('kanto'), badges: whole.regions.kanto.badges, completedStages: whole.regions.kanto.completedStages });
});

test('개발자 모드: 관동에서 켰다 끄면 모든 지방이 처음 그대로다', () => {
  const whole = allRegions();
  const was = plain(whole.regions);
  expect(enableDevMode(db, whole, 'kanto', (key, level, opts) => createMon(db, key, level, opts)).ok).toBe(true);
  expect(whole.regions.kanto.party.map((m) => m.key)).toEqual(['493']);
  whole.regions.kanto.completedStages.push('kpg_mew');
  const again = normalizeSave(plain(whole)); // closed and opened in the middle
  expect(disableDevMode(again)).toEqual({ ok: true, restored: ['kanto'] });
  expect(plain(again.regions)).toEqual(was);
});

test('전국 PC: 챔피언이 되기 전에는 잠겨 있고, 된 뒤에는 다른 지방에서 꺼낸다', () => {
  const whole = allRegions();
  Object.assign(whole.regions.sinnoh, { championCleared: true });
  expect(depositToCrossRegionBank(whole, 'kanto', 'party', 1).ok).toBe(false);
  expect(depositToCrossRegionBank(whole, 'sinnoh', 'party', 1).ok).toBe(true);
  expect(withdrawFromCrossRegionBank(whole, 'kanto', 0).ok).toBe(false);
  expect(whole.crossRegionBank).toHaveLength(1);
  whole.regions.kanto.championCleared = true;
  expect(withdrawFromCrossRegionBank(whole, 'kanto', 0).ok).toBe(true);
  expect([whole.crossRegionBank.length, whole.regions.kanto.party.length, whole.regions.sinnoh.party.length]).toEqual([0, 3, 1]);
});

/* ------------------------------------------------------------------ the edges of the story */

test('상트앙느호: 트레이너를 모두 이겨야 선장에게 가고, 떠난 뒤 남은 도구는 갈색시티에 모여 있다', () => {
  const ship = 'kt05_ss_anne';
  const rs = save({ stageId: ship, completedStages: before(ship), stageProgress: { ...FRESH }, bag: { 's-s-ticket': 1, 'dowsing-machine': 1 }, badges: ['boulder', 'cascade'] });
  const to = (s, id) => story.getStageGates(db, world, s, s.stageId).find((g) => g.to === id);
  const total = mustCount(db, rs, story.getStage(db, ship)).left;
  expect(total).toBe(16);
  for (const trainerIdx of [0, 15]) {
    const now = { ...plain(rs), stageProgress: { ...FRESH, trainerIdx } };
    expect(mustCount(db, now, story.getStage(db, ship)).left).toBe(16 - trainerIdx);
    expect(story.getStageProgressSummary(db, now).phase).toBe('trainer');
    expect(to(now, 'kt05_ss_anne_captain')?.unlocked).not.toBe(true);
  }
  // Nobody is left behind: the ship only sails after its captain, and he only after the last of them.
  const gone = save({ stageId: 'kt05_vermilion_city', completedStages: [...before('kt05_ss_anne_captain'), 'kt05_ss_anne_captain'], hms: ['cut'], bag: { 'dowsing-machine': 1 }, badges: ['boulder', 'cascade'] });
  expect(to(gone, ship)).toBeUndefined();
  expect(mustCount(db, gone, story.getStage(db, ship)).left).toBe(0);
  const lost = [...world.routeItems[ship].field, ...world.routeItems[ship].hidden];
  expect(countFinds(world, gone, 'vermilion', db).missing.total).toBe(lost.length + 1);
  // What lay outside the hull asks for Surf; by then nothing is out of reach.
  Object.assign(gone, { hms: db.rules.hms.map((h) => h.id), badges: db.rules.badges.map((b) => b.id) });
  const got = [];
  for (let e = lookAround(db, world, gone, 'vermilion'); e; e = lookAround(db, world, gone, 'vermilion')) got.push(e.id);
  expect(got).toEqual(expect.arrayContaining(lost.map((e) => e.id)));
});

test('스피드 모드: 이름·파트너·화석과 도장의 선택, 전설, 그린, 유령, 시설 앞에서 멈추고 모아 둔 포인트를 쓰지 않는다', async () => {
  const w = purse(50);
  const go = (rs) => runSpeedMode(db, rs, w, { world });
  const fresh = Object.assign(createEmptyRegionState('kanto'), { started: true });
  const asked = [];
  for (let i = 0; i < 12; i += 1) {
    const { reason } = await go(fresh);
    asked.push(reason);
    if (reason !== 'need_answer') break;
    story.answerStoryAsk(db, fresh, '');
  }
  expect(asked[0]).toBe('need_answer');
  expect(asked.at(-1)).toBe('need_starter');
  expect(w.left).toBe(50);
  // Every answer that decides something for good.
  const deciding = db.story.stages.filter((s) => [...(s.dialogues || []), ...(s.afterDialogues || []), ...Object.values(s.scenes || {}).flat()].some((l) => l.choices?.some((c) => c.set))).map((s) => s.id);
  expect(deciding.length).toBeGreaterThan(1);
  for (const id of deciding) {
    const s = story.getStage(db, id);
    const at = (list) => (list || []).findIndex((l) => l.choices?.some((c) => c.set));
    const [first, after] = [at(s.dialogues), at(s.afterDialogues)];
    if (first < 0 && after < 0) continue;
    const rs = save({ stageId: id, completedStages: before(id), stageProgress: first >= 0 ? { ...FRESH, dialogueIdx: first } : { ...HUB, afterDialogueIdx: after } });
    expect(storyHoldReason(db, rs), id).toBe('need_choice');
    expect((await go(rs)).reason, id).toBe('need_choice');
  }
  const hold = (stageId, kind, opts, more = {}) => {
    const rs = save({ stageId, completedStages: before(chain.includes(stageId) ? stageId : chain.at(-1)), stageProgress: { ...FRESH }, championCleared: !chain.includes(stageId), ...more });
    return speedHoldReason(db, rs, createBattle(db, { kind, stageId, regionState: rs, ...opts }));
  };
  const legends = db.story.stages.filter((s) => s.wildBoss && s.type === 'legendary');
  expect(legends.map((s) => s.wildBoss.key).sort()).toEqual(expect.arrayContaining(['144', '145', '146', '150', '151']));
  for (const s of legends) expect(hold(s.id, 'wildBoss', { wildMon: createMon(db, s.wildBoss.key, s.wildBoss.level), catchable: true }), s.id).toBeTruthy();
  const green = story.getStage(db, 'kt14_champion_green').boss;
  expect(hold('kt14_champion_green', 'boss', { enemyTrainer: green })).toBe('이 승부는 직접 싸워 주세요');
  expect(hold('kt06_pokemon_tower', 'wild', { wildMon: createMon(db, '92', 18), catchable: true })).toBe('');
  // A floor of the Trainer Tower is fought by hand.
  const rs = save({ stageId: 'kpg_trainer_tower', completedStages: chain, championCleared: true });
  expect(startTower(rs, 'single')).toMatchObject({ ok: true });
  rs.activeBattle = beginTowerBattle(db, db.facilities.trainerTower, rs);
  expect(speedHoldReason(db, rs, rs.activeBattle)).toBe('이 승부는 직접 싸워 주세요');
  const held = await go(rs);
  expect([held.reason, held.pointsSpent, w.left]).toEqual(['by_hand', 0, 50]);
});

test('저택의 일지: 네 권을 읽어야 Lv.30 뮤가 안뜰에 나타난다', () => {
  const rs = save({
    stageId: 'kt11_pokemon_mansion', completedStages: [...chain], stageProgress: { ...HUB }, championCleared: true, leagueStrongWins: 1, badges: db.rules.badges.map((b) => b.id),
    hms: db.rules.hms.map((h) => h.id), pokedexCaught: shared.pokedex.dexes.kanto.map(String).filter((k) => k !== '151'),
  });
  const lead = (id) => story.getLegendLeads(db, world, rs).find((l) => l.stageId === id);
  expect([lead('kpg_mansion_journal').state, lead('kpg_mew').state]).toEqual(['open', 'locked']);
  expect(story.travelToLead(db, world, rs, 'kpg_mansion_journal').ok).toBe(true);
  for (let i = 0; i < 80 && !rs.completedStages.includes('kpg_mansion_journal'); i += 1) story.advanceStage(db, rs, null, { world });
  expect(rs.kanto.diaries).toEqual(['diary_1', 'diary_2', 'diary_3', 'diary_4']);
  expect(lead('kpg_mew').state).toBe('open');
  expect(story.travelToLead(db, world, rs, 'kpg_mew').ok).toBe(true);
  expect(story.getStage(db, rs.stageId, rs).wildBoss).toMatchObject({ key: '151', level: 30, catchable: true, untilCaught: true });
});

/* ------------------------------------------------------------------ on the screen */

async function openAll(page, { key, isAdmin = false } = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !m.location().url.endsWith('favicon.ico')) errors.push(`${m.text()} ${m.location().url}`); });
  await page.route(/\/data\/regions\.json$/, (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(REGIONS.map((r) => (r.id === 'kanto' ? { ...r, playable: true } : r))) }));
  await openGame(page, { key: `dc-game:pokemon:${key}`, isAdmin });
  return errors;
}

test('화면: 신오 ↔ 성도 ↔ 관동을 열 번 오가도 돈·가방·PC·배지·연승이 그대로다', async ({ page }) => {
  test.setTimeout(120000);
  const errors = await openAll(page, { key: 'kanto-qa-trip' });
  await patchState(page, (whole, next) => { Object.assign(whole, next); }, allRegions());
  const parts = async () => Object.fromEntries(Object.entries((await readState(page)).regions).map(([id, rs]) => [id, plain({
    money: rs.money, bag: rs.bag, boxes: rs.boxes, badges: rs.badges, party: rs.party, streaks: rs.frontier?.streaks, bp: rs.frontier?.bp, coins: rs.coins, done: rs.completedStages, at: rs.stageId,
    own: [rs.kanto, rs.kantoPuzzle, rs.trainerTower, rs.daycareSolo], spent: rs.pointsSpent, won: rs.battlesWon,
  })]));
  const first = await parts();
  expect(IDS.map((id) => first[id].money)).toEqual(IDS.map((id) => 1001 * nth(id)));
  const hub = page.locator('[data-pk-modal="region-hub"]');
  for (let i = 0; i < 10; i += 1) {
    for (const [id, name] of [['sinnoh', '신오지방'], ['johto', '성도지방'], ['kanto', '관동지방']]) {
      await page.evaluate(() => window.__pkDebug.openMenu('regions'));
      await hub.locator('.pk-region-card', { hasText: name }).getByRole('button', { name: '모험 계속하기' }).click();
      await expect.poll(async () => (await readState(page)).currentRegion).toBe(id);
      await expect(hub).toHaveCount(0);
      if (i === 4) expect(await page.evaluate(() => window.__pkDebug.getDb().region.id)).toBe(id);
    }
    expect(await parts(), `${i + 1}번째`).toEqual(first);
  }
  await page.evaluate(() => window.__pkDebug.saveNow());
  await openGame(page, { key: 'dc-game:pokemon:kanto-qa-trip' });
  expect(await parts()).toEqual(first);
  expect((await readState(page)).currentRegion).toBe('kanto');
  expect(errors).toEqual([]);
});

test('화면: 전국 PC는 관동 챔피언이 되기 전에 잠기고, 된 뒤에 열린다', async ({ page }) => {
  const errors = await openAll(page, { key: 'kanto-qa-bank' });
  for (const champion of [false, true]) {
    const whole = allRegions();
    whole.regions.kanto.championCleared = champion;
    await patchState(page, (now, next) => { Object.assign(now, next); }, whole);
    await page.evaluate(() => window.__pkDebug.openMenu('pc'));
    await page.locator('[data-pk-pc-mode="bank"]').click();
    const pc = page.locator('.pk-modal').last();
    if (champion) await expect(pc).toContainText('전국 PC가 비어 있어요');
    else {
      await expect(pc).toContainText('전국 PC는 아직 잠겨 있어요');
      await expect(pc).toContainText('챔피언 그린을 이기면 열려요');
    }
    await page.keyboard.press('Escape');
  }
  expect(errors).toEqual([]);
});

for (const [starter, slug, last] of [['1', 'bulbasaur', '6'], ['4', 'charmander', '9'], ['7', 'squirtle', '3']]) {
  test(`화면: 알을 든 채 그린(${slug})을 이기고 전당에 올라도 깨진 그림이 없다`, async ({ page }) => {
    test.setTimeout(90000);
    await page.setViewportSize({ width: 390, height: 844 });
    const errors = await openAll(page, { key: `kanto-qa-hall-${slug}` });
    const CHAMPION = 'kt14_champion_green';
    const rs = save({
      starterKey: starter, starterSlug: slug, stageId: CHAMPION, completedStages: before(CHAMPION), badges: db.rules.badges.map((b) => b.id), hms: db.rules.hms.map((h) => h.id), stageProgress: { dialogueIdx: 0 },
      party: [['149', 100], ['143', 90], ['131', 90]].map(([k, l]) => createMon(db, k, l, { shiny: false })),
    });
    rs.party.push(makeGiftEgg(db, '175', '물의 미로'));
    expect(rs.party.at(-1).isEgg).toBe(true);
    await patchState(page, (whole, mine) => { whole.currentRegion = 'kanto'; whole.regions.kanto = mine; }, plain(rs));
    // On to the battle, then down to one blow from the end.
    await playUntil(page, (now) => now.activeBattle?.enemyTrainer?.role === 'champion');
    const foe = (await readState(page)).regions.kanto.activeBattle.enemySide.team;
    expect([foe.length, foe.at(-1).key]).toEqual([6, last]);
    await patchState(page, (whole) => {
      const b = whole.regions.kanto.activeBattle;
      b.enemyHealItems = [];
      b.enemySide.team.forEach((m, i) => { m.hp = i === b.enemySide.activeIdx ? 1 : 0; });
      Object.assign(b.enemySide.team[b.enemySide.activeIdx], { ability: null, heldItem: null });
      b.playerSide.team[0].moves[0] = { slug: 'surf', pp: 15, maxPp: 15 };
    });
    const hall = page.locator('[data-pk-modal="hall-of-fame"]');
    await expect(async () => {
      if (await hall.isVisible()) return;
      const next = page.locator('[data-pk-result-ok], .pk-modal-backdrop button:text-matches("^(확인|배우지 않는다|그만둔다|그만두다|아니오)$"), .pk-move-btn:enabled, .pk-cmd-fight:enabled, .pk-controls-slot [data-pk-action="next"]:enabled, .pk-ctrl-choices .pk-btn-choice');
      await (await next.count() ? next.first() : page.locator('.pk-dialogue')).click({ timeout: 800 }).catch(() => {});
      await expect(hall).toBeVisible({ timeout: 80 });
    }).toPass({ timeout: 45000, intervals: [40] });
    expect(await brokenImages(page)).toEqual([]);
    await expect(hall).toContainText('관동지방');
    await expectNoOverflow(page);
    if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/kanto-qa-hall-${slug}.png` });
    const now = (await readState(page)).regions.kanto;
    expect(now.championCleared).toBe(true);
    expect(now.party.some((m) => m.isEgg)).toBe(true);
    expect(now.hallOfFame.at(-1).party.map((m) => m.key)).toEqual(['149', '143', '131']);
    expect(errors).toEqual([]);
  });
}
