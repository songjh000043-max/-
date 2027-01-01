import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import * as S from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon, evolveMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { createBattle, stepBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import { habitatLines } from '../../public/v2/games/pokemon/ui/habitats.mjs';
import * as R from '../../public/v2/games/pokemon/engine/resort.mjs';

/** Opens a place of the board: a button of its own, or an entry of the group that holds it (`마을 시설`, `야외 활동`). */
async function openPlace(page, id) {
  const button = page.locator(`[data-pk-facility="${id}"], [data-pk-hub-holds~="${id}"]`).first();
  await button.click();
  if (await button.getAttribute('data-pk-hub-group')) await page.locator(`.pk-hub-menu [data-pk-facility="${id}"]`).click();
}

const json = (name) => JSON.parse(readFileSync(new URL('../../public/v2/games/pokemon/data/' + name + '.json', import.meta.url)));
const db = { pokedex: json('pokedex'), moves: json('moves'), items: json('items'), abilities: json('abilities'), rules: json('rules'), story: json('sinnoh_story'), world: json('sinnoh_world') };
const fresh = (extra = {}) => Object.assign(S.createEmptyRegionState('sinnoh'), {
  started: true, championCleared: true, money: 2000000, party: [createMon(db, '399', 20)], ...extra,
});
const DAY = new Date('2026-12-23T12:00:00').getTime();
const NEXT = DAY + 86400000;
/** Seeded numbers, so a failure repeats. */
const seeded = (seed) => () => {
  seed = (seed * 48271) % 2147483647;
  return seed / 2147483647;
};
const reload = (rs) => S.normalizeRegionState(JSON.parse(JSON.stringify(rs)));

test('저장: 옛 저장과 깨진 값도 안전하고, 항상 새 객체이며, 리본은 중복 없이 남는다', () => {
  for (const raw of [undefined, null, 3, 'x', [], {}, { furnitureOwned: 'sofa', furniturePlaced: 7, hooked: 'a', spaBattles: 'b', guestThanked: {} }]) {
    expect(R.normalizeResort(raw)).toEqual(R.normalizeResort());
  }
  const raw = { villaOwned: true, furnitureOwned: ['sofa', 'sofa', 'ghost', 'tv'], furniturePlaced: ['tv', 'bed', 'tv'], spaBattles: 99 };
  const out = R.normalizeResort(raw);
  expect(out).toMatchObject({ villaOwned: true, furnitureOwned: ['sofa', 'tv'], furniturePlaced: ['tv'], spaBattles: 5, hooked: null });
  expect(out.furnitureOwned).not.toBe(raw.furnitureOwned);
  expect(R.normalizeResort(out)).toEqual(out);

  const old = fresh();
  delete old.resort;
  delete old.party[0].ribbons;
  expect(reload(old).resort).toEqual(R.normalizeResort());
  expect(reload(old).party[0].ribbons).toEqual([]);
  old.party[0].ribbons = ['royal', 'royal', 5, null, 'gorgeous'];
  expect(reload(old).party[0].ribbons).toEqual(['royal', 'gorgeous']);

  const save = S.createEmptySave();
  save.regions.sinnoh = fresh();
  const rs = save.regions.sinnoh;
  rs.party.push(createMon(db, '129', 30, { ribbons: [] }));
  const mon = rs.party[1];
  mon.ribbons = ['gorgeous'];
  expect(evolveMon(db, mon, '130').ok).toBe(true);
  expect(S.depositToPC(rs, 1).ok).toBe(true);
  save.regions.sinnoh = reload(rs);
  const box = save.regions.sinnoh.boxes[0].findIndex(Boolean);
  expect(S.depositToCrossRegionBank(save, 'sinnoh', 'box', 0, box).ok).toBe(true);
  expect(S.withdrawFromCrossRegionBank(S.normalizeSave(JSON.parse(JSON.stringify(save))), 'sinnoh', 0).mon.ribbons).toEqual(['gorgeous']);
  const daycare = fresh();
  daycare.daycare.slots[0] = { mon };
  expect(reload(daycare).daycare.slots[0].mon.ribbons).toEqual(['gorgeous']);
});

test('별장: 가구 20종을 5,000~250,000원에 사고, 산 가구는 바로 놓이며 넣고 뺄 수 있다', () => {
  expect(R.FURNITURE).toHaveLength(20);
  expect(new Set(R.FURNITURE.map((f) => f.nameKo)).size).toBe(20);
  const prices = R.FURNITURE.map((f) => f.price);
  expect(prices).toEqual([...prices].sort((a, b) => a - b));
  expect([prices[0], prices[19]]).toEqual([5000, 250000]);
  const rs = fresh({ money: 12999 });
  expect(R.claimVilla(rs)).toBe(true);
  expect(R.claimVilla(rs)).toBe(false);
  expect(R.toggleFurniture(rs, 'vase').ok).toBe(false);
  expect(R.buyFurniture(rs, 'vase').ok).toBe(true);
  expect(R.buyFurniture(rs, 'vase').ok).toBe(false);
  expect(R.buyFurniture(rs, 'clock')).toMatchObject({ ok: false, reason: '돈이 모자라요.' });
  expect(rs.money).toBe(7999);
  expect(rs.resort.furniturePlaced).toEqual(['vase']);
  expect(R.toggleFurniture(rs, 'vase').placed).toBe(false);
  expect(R.toggleFurniture(rs, 'vase').placed).toBe(true);
  expect(R.buyFurniture(rs, 'piano', { dev: true }).ok).toBe(true);
  expect(rs.money).toBe(7999);
});

test('손님: 가구 수대로 1~3명이 날짜마다 바뀌고, 선물은 손님마다 하루 한 번이다', () => {
  expect(R.GUESTS).toHaveLength(12);
  expect(new Set(R.GUESTS.map((g) => g.fav[0])).size).toBe(12);
  for (const g of R.GUESTS) {
    expect(g.lines.length).toBeGreaterThanOrEqual(2);
    for (const line of [...g.lines, g.fav[1]]) expect(Array.from(line).length, line).toBeLessThanOrEqual(56);
    expect(R.FURNITURE.some((f) => f.id === g.fav[0])).toBe(true);
    if (Array.isArray(g.gift)) expect(db.items[g.gift[0]], g.gift[0]).toBeTruthy();
    expect(() => readFileSync(new URL(`../../public/v2/games/pokemon/assets/${g.sprite}`, import.meta.url))).not.toThrow();
  }
  const rs = fresh();
  expect(R.todaysGuests(rs, DAY)).toEqual([]);
  const seenCounts = [];
  let before = [];
  for (const f of R.FURNITURE) {
    R.buyFurniture(rs, f.id);
    const ids = R.todaysGuests(rs, DAY).map((g) => g.id);
    expect(ids.slice(0, before.length)).toEqual(before); // 먼저 온 손님은 그대로
    before = ids;
    seenCounts.push(ids.length);
  }
  expect(seenCounts).toEqual([1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3, 3]);
  expect(R.todaysGuests(reload(rs), DAY).map((g) => g.id)).toEqual(before);
  const met = new Set();
  for (let d = 0; d < 60; d += 1) for (const g of R.todaysGuests(rs, DAY + d * 86400000)) met.add(g.id);
  expect(met.size).toBe(12);

  for (const g of R.GUESTS) {
    const one = fresh({ money: 0 });
    one.resort.furnitureOwned = ['sofa'];
    one.resort.furniturePlaced = ['sofa'];
    let now = DAY;
    while (R.todaysGuests(one, now)[0].id !== g.id) now += 86400000;
    const mon = one.party[0];
    const was = mon.happiness;
    expect(R.thankGuest(db, one, g.id, { now }).ok).toBe(true);
    expect(Number(mon.happiness > was) + Number(one.money > 0) + Object.keys(one.bag).length, g.id).toBe(1);
    expect(R.thankGuest(db, reload(one), g.id, { now })).toMatchObject({ ok: false });
    expect(R.todaysGuests(one, now)[0].thanked).toBe(true);
    // 가구를 뺐다 놓아도 다시 받을 수 없다.
    R.toggleFurniture(one, 'sofa');
    R.toggleFurniture(one, 'sofa');
    expect(R.thankGuest(db, one, g.id, { now }).ok).toBe(false);
  }
  const full = fresh({ money: 0 });
  full.party[0].happiness = 255;
  Object.assign(full.resort, { furnitureOwned: ['sofa'], furniturePlaced: ['sofa'] });
  let day = DAY;
  while (R.todaysGuests(full, day)[0].gift !== 'friend') day += 86400000;
  R.thankGuest(db, full, R.todaysGuests(full, day)[0].id, { now: day });
  expect(full.money).toBe(1000);

  expect(R.guestInfo({ playerGender: 'm' }, 'partner').nameKo).toBe('빛나');
  expect(R.guestInfo({ playerGender: 'male' }, 'partner').nameKo).toBe('빛나');
  expect(R.guestInfo({ playerGender: 'female' }, 'partner')).toMatchObject({ nameKo: '광휘', sprite: 'trainers/lucas_pt.png' });
  const ids = R.todaysGuests(rs, DAY).map((g) => g.id).join();
  R.rerollGuests(rs, { now: DAY, rng: seeded(5) });
  expect(R.todaysGuests(rs, DAY).map((g) => g.id).join()).not.toBe(ids);
});

test('리본: 챔피언·노력·기념프린트는 계산하고, 리본 숍은 조건·값·중복을 지킨다', () => {
  expect(R.RIBBON_SHOP.map((r) => [r.nameKo, r.price])).toEqual([['고저스리본', 10000], ['로열리본', 100000], ['고저스로열리본', 999999]]);
  const rs = fresh({ money: 110000 });
  const [mon] = rs.party;
  expect(R.syndicateEntry(rs)).toMatchObject({ ok: false, count: 0 });
  expect(R.buyRibbon(rs, 0, 'gorgeous').ok).toBe(false);
  expect(R.syndicateEntry(rs, true).ok).toBe(true);
  rs.frontier.prints.tower = 'silver';
  expect(R.syndicateEntry(rs)).toMatchObject({ ok: true, count: 1, prints: 1 });
  rs.frontier.prints.tower = 'none';
  rs.hallOfFame = [{ party: [{ uid: mon.uid }] }];
  expect(R.ribbonsOf(rs, mon).map((r) => r.id)).toEqual(['champion']);
  mon.evs = { hp: 252, atk: 252, def: 6, spa: 0, spd: 0, spe: 0 };
  expect(R.ribbonsOf(rs, mon).map((r) => r.id)).toEqual(['champion', 'effort']);
  expect(R.syndicateEntry({ ...rs, championCleared: false }).ok).toBe(false);
  expect(R.syndicateEntry({ ...rs, championCleared: false }).reason).toContain('챔피언');

  expect(R.buyRibbon(rs, 0, 'royal').ok).toBe(true);
  expect(R.buyRibbon(rs, 0, 'royal')).toMatchObject({ ok: false, reason: '이미 달고 있는 리본이에요.' });
  expect(rs.money).toBe(10000);
  expect(R.buyRibbon(rs, 0, 'gorgeous-royal').reason).toContain('돈이 모자라');
  expect(R.buyRibbon(rs, 0, 'gorgeous').ok).toBe(true);
  expect(rs.money).toBe(0);
  expect(R.buyRibbon(rs, 0, 'champion').ok).toBe(false);
  expect(mon.ribbons).toEqual(['royal', 'gorgeous']); // 계산되는 리본은 저장하지 않는다
  expect(R.resortSummary(rs)).toMatchObject({ villa: false, ribbons: 4 });
  // 배틀 사본에 리본이 있어도 배틀이 그대로 돌고, 원래 포켓몬의 리본도 남는다.
  const foe = createMon(db, '129', 2);
  mon.moves = [{ slug: 'swift', pp: 20, maxPp: 20 }];
  const battle = createBattle(db, { kind: 'wild', wildMon: foe, special: { kind: 'resort' }, stageId: null, regionState: rs });
  for (let i = 0; i < 20 && !battle.outcome; i += 1) stepBattle(db, battle, { type: 'move', moveIdx: 0 }, rs);
  expect(battle.outcome).toBe('win');
  expect(reload(rs).party[0].ribbons).toEqual(['royal', 'gorgeous']);
});

test('스파: 친밀도 +30(최대 255), 하루 한 번 또는 배틀 5번 뒤에 다시', () => {
  const rs = fresh();
  const [mon] = rs.party;
  rs.hallOfFame = [{ party: [{ uid: mon.uid }] }];
  mon.happiness = 200;
  expect(R.useSpa(rs, 0, { now: DAY })).toMatchObject({ ok: true, gained: 30 });
  expect(R.useSpa(rs, 0, { now: DAY }).ok).toBe(false);
  R.countSpaBattles(rs, 4);
  expect(R.spaState(reload(rs), { now: DAY })).toEqual({ ready: false, left: 1 });
  R.countSpaBattles(rs);
  expect(R.useSpa(rs, 0, { now: DAY })).toMatchObject({ ok: true, gained: 25 });
  expect(mon.happiness).toBe(255);
  expect(R.spaState(rs, { now: DAY }).left).toBe(5);
  expect(R.useSpa(rs, 0, { now: NEXT })).toMatchObject({ ok: false }); // 더 오를 친밀도가 없으면 기회를 쓰지 않는다
  expect(R.spaState(rs, { now: NEXT }).ready).toBe(true);
  expect(R.spaState(rs, { now: DAY, dev: true }).ready).toBe(true);
});

test('연못: 확률표가 명세와 같고, 걸린 포켓몬은 다시 뽑히지 않는다', () => {
  const rng = seeded(20261223);
  const N = 200000;
  const seen = {};
  const range = {};
  for (let i = 0; i < N; i += 1) {
    const r = R.rollPond(rng);
    seen[r.id] = (seen[r.id] || 0) + 1;
    range[r.id] = [Math.min(range[r.id]?.[0] ?? 999, r.level), Math.max(range[r.id]?.[1] ?? 0, r.level)];
  }
  const pct = (id) => (seen[id] / N) * 100;
  expect(pct('normal') + pct('high') + pct('legend')).toBeCloseTo(85, 0);
  expect(Math.abs(pct('high') - 8)).toBeLessThan(0.3);
  expect(Math.abs(pct('legend') - 1)).toBeLessThan(0.12);
  expect(Math.abs(pct('gyarados') - 10)).toBeLessThan(0.3);
  expect(Math.abs(pct('golduck') - 5)).toBeLessThan(0.3);
  expect(range).toEqual({ normal: [1, 79], high: [80, 99], legend: [100, 100], gyarados: [40, 60], golduck: [40, 55] });

  let rs = fresh();
  const mon = R.castLine(db, rs, { rng: seeded(3) });
  expect(mon.metLocation).toBe('리조트에리어');
  rs = reload(rs);
  expect(rs.resort.hooked).toEqual(mon);
  expect(R.castLine(db, rs, { rng: seeded(77) }).uid).toBe(mon.uid);
  expect(R.isLegendKarp(R.castLine(db, rs, { legend: true }))).toBe(true);
  R.landFish(rs);
  expect(rs.resort.hooked).toBeNull();
  for (const row of R.POND_TABLE) for (const level of [row.minLv, row.maxLv]) expect(createMon(db, row.key, level).moves.length).toBeGreaterThan(0);

  expect(habitatLines(db, rs, '129')).toContain('연못 낚시 · 리조트에리어 (Lv.1~100)');
  expect(habitatLines(db, rs, '130')).toContain('연못 낚시 · 리조트에리어 (Lv.40~60)');
  expect(habitatLines(db, rs, '55')).toContain('연못 낚시 · 리조트에리어 (Lv.40~55)');
  expect(db.world.towns.find((t) => t.id === 'resort_area')).toMatchObject({ hasCenter: true, facilities: ['center', 'villa', 'ribbon_syndicate', 'resort_pond'] });
});

/* ------------------------------------------------------------------ */
/* Screens                                                             */
/* ------------------------------------------------------------------ */

async function open(page, { width = 1280, height = 800, fast = true } = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !m.location().url.endsWith('/favicon.ico')) errors.push(`${m.text()} ${m.location().url}`); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  await page.clock.setFixedTime(new Date(DAY));
  await page.setViewportSize({ width, height });
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async (isFast) => {
    window.__pkFastAnim = isFast;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    window.__spent = 0;
    await mount(document.querySelector('.game-host'), {
      store: { key: 'dc-game:pokemon:resort-test', set() {} }, user: { isAdmin: true }, points: { balance: () => 500, spend: (n) => { window.__spent += n; return true; } },
    });
  }, fast);
  /** Stands in the Resort Area. */
  const change = (patch = {}) => page.evaluate(async (p) => {
    const { createMon: make } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const debug = window.__pkDebug;
    const data = debug.getDb();
    const save = debug.getState();
    const done = data.story.stages.filter((s) => !s.side).map((s) => s.id);
    const home = 'bz_resort_area';
    save.currentRegion = 'sinnoh';
    save.devMode = p.dev === true;
    const rs = save.regions.sinnoh;
    if (!rs.started) {
      const party = [['448', 60], ['130', 55], ['395', 62], ['445', 58], ['407', 57], ['129', 12]].map(([k, lv]) => make(data, k, lv, { shiny: false, gender: 'm', happiness: 120 }));
      Object.assign(rs, {
        started: true, stageId: home, completedStages: done, championCleared: true, money: 1500000, bag: { 'ultra-ball': 20 }, giftsClaimed: ['togepi_egg', 'riolu_egg'],
        stageProgress: { dialogueIdx: 100, afterDialogueIdx: 100, trainerIdx: 100, bossDone: true, rivalDone: true, wildBossDone: true, rewardClaimed: true },
        party, hallOfFame: [{ date: Date.now(), party: party.slice(0, 2).map((m) => ({ uid: m.uid, key: m.key, nickname: m.nickname, level: m.level })) }],
      });
    }
    Object.assign(rs, p.rs || {});
    if (p.resort) Object.assign(rs.resort, p.resort);
    await debug.setState(save);
  }, patch);
  const region = () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
  const shot = async (name) => {
    if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/resort-${name}.png` });
  };
  const facility = async (id) => {
    await openPlace(page, id);
    await expect(page.locator('.pk-rs, .pk-rs-pond')).toBeVisible();
  };
  return { errors, change, region, shot, facility, spent: () => page.evaluate(() => window.__spent) };
}
const ALL = R.FURNITURE.map((f) => f.id);
/** Layout faults of the open modal. */
const faults = (page) => page.evaluate(() => {
  const out = [];
  if (document.documentElement.scrollWidth > innerWidth) out.push(`page ${document.documentElement.scrollWidth}`);
  const modal = document.querySelector('.pk-modal');
  for (const n of modal.querySelectorAll('*')) {
    const box = n.getBoundingClientRect();
    if (!box.width) continue;
    const name = `${n.tagName}.${n.className} ${n.textContent.slice(0, 16)}`;
    if (box.right > modal.getBoundingClientRect().right + 0.5) out.push(`out ${name}`);
    if (n.tagName === 'BUTTON' && box.height < 39.5) out.push(`low ${box.height} ${name}`);
    if (n.tagName === 'BUTTON' && n.scrollWidth > n.clientWidth + 1) out.push(`cut ${name}`);
    if ([...n.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim()) && parseFloat(getComputedStyle(n).fontSize) < 11) out.push(`small ${name}`);
  }
  return out;
});
/** Colour total of a rectangle of the room, to see that a piece really came or went. */
const area = (page, x, y, w, h) => page.locator('.pk-rs-room canvas').evaluate((c, [a, b, d, e]) => c.getContext('2d').getImageData(a, b, d, e).data.reduce((s, v) => s + v, 0), [x, y, w, h]);

test('화면: 챔피언이 되기 전에는 세 곳 모두 이유를 알려 준다', { tag: '@clock' }, async ({ page }) => {
  const g = await open(page);
  await g.change({ rs: { championCleared: false } });
  for (const id of ['villa', 'ribbon_syndicate', 'resort_pond']) {
    await g.facility(id);
    await expect(page.locator('[data-pk-resort="lock"]')).toContainText('챔피언');
    await expect(page.locator('.pk-rs canvas')).toHaveCount(0);
    await page.locator('.pk-close-btn').click();
    await expect(page.locator('.pk-rs')).toHaveCount(0);
  }
  expect((await g.region()).resort.villaOwned).toBe(false);
  expect(g.errors).toEqual([]);
});

test('화면: 별장을 받고 가구를 사서 놓고 빼면 방이 바로 바뀌고, 손님이 선물을 준다', { tag: '@clock' }, async ({ page }) => {
  const g = await open(page);
  await g.change({ rs: { money: 60000 } });
  await g.shot('hub-1280');
  await page.setViewportSize({ width: 390, height: 844 });
  await g.shot('hub-390');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.setViewportSize({ width: 1280, height: 800 });
  await g.facility('villa');
  await expect(page.locator('.pk-notice.is-on')).toContainText('별장을 선물로');
  await expect(page.locator('.pk-rs-room canvas')).toHaveAttribute('data-ready', '1');
  await expect(page.locator('[data-pk-resort="no-guest"]')).toBeVisible();
  await g.shot('villa-empty-1280');
  await expect(page.locator('[data-pk-furniture]')).toHaveCount(20);
  await expect(page.locator('[data-pk-furniture-buy="piano"]')).toBeDisabled();
  await expect(page.locator('[data-pk-furniture-buy="piano"]')).toHaveText('돈이 모자라요');
  const bare = await area(page, 8, 190, 62, 42);
  await page.locator('[data-pk-furniture-buy="sofa"]').click();
  await expect(page.locator('[data-pk-furniture="sofa"]')).toHaveAttribute('data-pk-state', 'placed');
  await expect.poll(() => area(page, 8, 190, 62, 42)).not.toBe(bare);
  await expect(page.locator('.pk-rs-money')).toContainText('20,000');
  await page.waitForTimeout(450); // the second tap of a double tap does nothing
  await page.locator('[data-pk-furniture-toggle="sofa"]').click();
  await expect.poll(() => area(page, 8, 190, 62, 42)).toBe(bare);
  expect((await g.region()).resort).toMatchObject({ villaOwned: true, furnitureOwned: ['sofa'], furniturePlaced: [] });
  await page.waitForTimeout(450); // the second tap of a double tap does nothing
  await page.locator('[data-pk-furniture-toggle="sofa"]').click();

  const guest = page.locator('[data-pk-resort-guest]');
  await expect(guest).toHaveCount(1);
  const first = await guest.innerText();
  const before = await g.region();
  await guest.click();
  await expect(page.locator('.pk-notice.is-on')).toContainText(/받았어요|친해졌어요/);
  await expect.poll(async () => (await g.region()).resort.guestThanked.length).toBe(1);
  expect(await guest.innerText()).not.toBe(first);
  const after = await g.region();
  await guest.click();
  const again = await g.region();
  expect([again.money, again.bag, again.party[0].happiness]).toEqual([after.money, after.bag, after.party[0].happiness]);
  expect([before.money, before.bag, before.party[0].happiness]).not.toEqual([after.money, after.bag, after.party[0].happiness]);
  // 닫았다 열어도 그대로
  await page.locator('.pk-close-btn').click();
  await g.facility('villa');
  await expect(page.locator('[data-pk-furniture="sofa"]')).toHaveAttribute('data-pk-state', 'placed');
  expect(g.errors).toEqual([]);
});

test('화면: 리본을 달면 상세 보기와 트레이너 카드에 보이고, 스파는 배틀 5번 뒤에 다시 열린다', { tag: '@clock' }, async ({ page }) => {
  const g = await open(page);
  await g.change({ rs: { hallOfFame: [] }, resort: { villaOwned: true, furnitureOwned: ALL, furniturePlaced: ALL.slice(0, 7) } });
  await g.facility('ribbon_syndicate');
  await expect(page.locator('[data-pk-resort="lock"]')).toContainText('0개');
  await expect(page.locator('[data-pk-resort="lock"] li')).toHaveCount(3);
  await g.shot('syndicate-lock-1280');
  await page.locator('.pk-close-btn').click();
  const uid = (await g.region()).party[0].uid;
  await g.change({ rs: { hallOfFame: [{ date: DAY, party: [{ uid, key: '448', nickname: '루카리오', level: 60 }] }] } });
  await g.facility('ribbon_syndicate');
  await page.locator('[data-pk-ribbon-buy="gorgeous"]').click();
  await expect(page.locator('[data-pk-ribbon-buy="gorgeous"]')).toHaveText('달았어요');
  await page.locator('[data-pk-ribbon-buy="gorgeous-royal"]').click();
  await expect(page.locator('[data-pk-ribbon="royal"]')).toContainText('100,000원');
  await page.locator('[data-pk-fac-pick="1"]').click();
  await expect(page.locator('[data-pk-ribbon-buy="gorgeous"]')).toHaveText('산다');
  await expect(page.locator('[data-pk-ribbon-buy="gorgeous-royal"]')).toHaveText('돈이 모자라요');
  await g.shot('ribbons-1280');
  expect((await g.region()).party[0].ribbons).toEqual(['gorgeous', 'gorgeous-royal']);

  await page.locator('[data-pk-floor="spa"]').click();
  await page.locator('[data-pk-fac-pick="0"]').click();
  await expect(page.locator('.pk-notice.is-on')).toContainText('30');
  await expect(page.locator('[data-pk-resort="spa-state"]')).toContainText('배틀 5번');
  await expect(page.locator('[data-pk-fac-pick="1"]')).toBeDisabled();
  await g.shot('spa-1280');
  expect((await g.region()).party[0].happiness).toBe(150);
  await page.locator('.pk-close-btn').click();

  await page.evaluate(() => window.__pkDebug.openMenu('party'));
  await page.locator('.pk-ptx-card').first().click();
  const detail = page.locator('.pk-pkd-layer');
  if (!await detail.count()) await page.getByRole('button', { name: '능력치를 본다' }).click();
  await expect(detail.locator('[data-pk-ribbon-badge]')).toHaveText(['챔피언 리본', '고저스리본', '고저스로열리본']);
  await g.shot('detail-1280');
  await page.evaluate(() => window.__pkDebug.openMenu('cards'));
  await expect(page.locator('[data-pk-zone="villa:7/20"]')).toContainText('별장 가구');
  await expect(page.locator('[data-pk-zone="ribbons:3개"]')).toContainText('포켓몬 리본');
  await page.locator('.pk-modal-body').evaluate((n) => { n.scrollTop = n.scrollHeight; });
  await g.shot('card-1280');
  expect(g.errors).toEqual([]);
});

test('화면: 연못에서 낚아 배틀하고, 새로고침해도 걸린 포켓몬은 같으며, 끝나면 연못으로 돌아온다', { tag: '@clock' }, async ({ page }) => {
  const g = await open(page);
  await g.change({ dev: true });
  await g.facility('resort_pond');
  await expect(page.locator('.pk-rs-pond canvas')).toHaveAttribute('data-ready', '1');
  await g.shot('pond-1280');
  await page.locator('[data-pk-resort="cast-100"]').click();
  await expect.poll(async () => (await g.region()).activeBattle?.enemySide.team[0].level).toBe(100);
  let rs = await g.region();
  expect(rs.resort.hooked).toBeNull();
  expect(rs.activeBattle).toMatchObject({ special: { kind: 'resort' }, stageId: null, kind: 'wild' });
  await expect(page.locator('.pk-stage, .game-host').first()).toContainText('잉어킹');
  await g.shot('battle-1280');

  // 진짜 파티로 이기면 경험치를 받고, 스파용 배틀 횟수가 오르며, 연못으로 돌아온다.
  const stageId = rs.stageId;
  const steps = rs.completedStages.length;
  await g.change({ dev: false, resort: { spaDay: '2026-12-23', spaBattles: 0 } });
  await page.evaluate(async () => {
    const save = window.__pkDebug.getState();
    const b = save.regions.sinnoh.activeBattle;
    delete b.devMode;
    b.enemySide.team[0].hp = 1;
    b.playerSide.team[0].moves = [{ slug: 'swift', pp: 20, maxPp: 20 }];
    b.playerSide.team[0].stats.spe = 999;
    await window.__pkDebug.setState(save);
  });
  const exp = (await g.region()).party[0].exp;
  await expect(async () => {
    const move = page.locator('.pk-move-btn').first();
    if (await move.count()) await move.click({ timeout: 1000 });
    else await page.locator('.pk-cmd-fight').click({ timeout: 1000 });
    expect((await g.region()).activeBattle).toBeNull();
  }).toPass({ timeout: 25000 });
  await expect(async () => {
    const skip = page.locator('[data-pk-learn-skip="yes"], [data-pk-modal="move-learn"] .pk-modal-foot button');
    if (await skip.count()) await skip.last().click({ timeout: 1000 });
    await expect(page.locator('.pk-rs-pond .pk-ptp-say')).toContainText('한 번 더', { timeout: 1000 });
  }).toPass({ timeout: 15000 });
  rs = await g.region();
  expect(rs.party[0].exp).toBeGreaterThan(exp);
  expect(rs).toMatchObject({ stageId, resort: { spaBattles: 1 } });
  expect(rs.completedStages).toHaveLength(steps);

  // 걸린 채로 새로 불러와도 같은 포켓몬
  await page.evaluate(async () => {
    const { castLine } = await import('/v2/games/pokemon/engine/resort.mjs');
    const save = window.__pkDebug.getState();
    window.__hook = castLine(window.__pkDebug.getDb(), save.regions.sinnoh).uid;
    await window.__pkDebug.setState(save);
  });
  await g.facility('resort_pond');
  await expect(page.locator('[data-pk-fish-rod]')).toHaveCount(0);
  await expect(page.locator('[data-pk-resort="cast-100"]')).toHaveCount(0);
  await page.locator('[data-pk-fish-act="land"]').click();
  await expect.poll(async () => Boolean((await g.region()).activeBattle)).toBe(true);
  rs = await g.region();
  expect(rs.activeBattle.enemySide.team[0].uid).toBe(await page.evaluate(() => window.__hook));
  expect(g.errors).toEqual([]);
});

test('화면: 움직임이 켜져 있어도 낚시와 스파가 끝까지 이어지고, 낚는 중에 닫으면 걸린 채로 남는다', { tag: '@clock' }, async ({ page }) => {
  const g = await open(page, { fast: false });
  await g.change();
  await g.facility('ribbon_syndicate');
  await page.locator('[data-pk-floor="spa"]').click();
  await page.locator('[data-pk-fac-pick="0"]').click();
  await expect(page.locator('.pk-fac-line')).toContainText('느긋하게');
  await page.waitForTimeout(700); // 연출 중간 장면
  await g.shot('spa-moving');
  await expect(page.locator('.pk-fac-line')).toContainText('보송보송');
  await page.locator('.pk-close-btn').click();
  await g.facility('resort_pond');
  await expect(page.locator('.pk-rs-pond canvas')).toHaveAttribute('data-ready', '1');
  // Without a rod of one's own the 대단한낚싯대 is lent.
  await expect(page.locator('.pk-fish-pick')).toHaveText(['대단한낚싯대빌려 쓰기 · 1 P']);
  const cast = () => page.evaluate(async () => {
    const real = Math.random;
    Math.random = () => 0;
    document.querySelector('[data-pk-fish-rod="super"]').click();
    await new Promise((done) => { setTimeout(done, 0); }); // the point is paid before the line is thrown
    Math.random = real;
  });
  /** Answers the `!` the moment it is there: half a second is short for a slow machine. */
  const answer = () => page.evaluate(() => new Promise((resolve) => {
    const root = document.querySelector('.pk-fish');
    new MutationObserver(() => {
      if (root.dataset.pkFish !== 'bite') return;
      document.querySelector('.pk-fish-pull').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
      resolve();
    }).observe(root, { attributes: true });
  }));
  const answered = answer();
  await cast();
  await answered;
  await expect.poll(async () => (await g.region()).resort.hooked?.uid).toBeTruthy();
  const uid = (await g.region()).resort.hooked.uid;
  await page.locator('.pk-close-btn').click();
  await expect(page.locator('.pk-fish')).toHaveCount(0);
  expect((await g.region()).activeBattle).toBeFalsy();
  await g.facility('resort_pond');
  await expect(page.locator('.pk-rs-pond .pk-ptp-say')).toContainText('걸려 있어요');
  expect((await g.region()).resort.hooked.uid).toBe(uid);
  await page.locator('[data-pk-fish-act="land"]').click();
  await expect.poll(async () => (await g.region()).activeBattle?.enemySide.team[0].uid).toBe(uid);
  await expect(page.locator('.pk-fish')).toHaveCount(0);
  await expect(page.locator('.pk-cmd-fight')).toBeEnabled({ timeout: 15000 });
  await g.change({ rs: { activeBattle: null } });
  await g.facility('resort_pond');
  await expect(page.locator('.pk-rs-pond canvas')).toHaveAttribute('data-ready', '1');
  const again = answer();
  await cast();
  await page.waitForTimeout(1300);
  await g.shot('pond-waiting');
  await again;
  await expect.poll(async () => Boolean((await g.region()).activeBattle)).toBe(true);
  expect(g.errors).toEqual([]);
});

test('화면: 개발자 모드에서 손님 새로고침, 끄면 원래 저장으로 돌아간다', { tag: '@clock' }, async ({ page }) => {
  const g = await open(page);
  await g.change({ dev: true, resort: { villaOwned: true, furnitureOwned: ALL, furniturePlaced: ALL } });
  await g.facility('villa');
  const names = () => page.locator('[data-pk-resort-guest]').evaluateAll((l) => l.map((n) => n.dataset.pkResortGuest).join());
  const before = await names();
  expect(before.split(',')).toHaveLength(3);
  await page.locator('[data-pk-resort="reroll"]').click();
  await expect.poll(names).not.toBe(before);
  const same = await page.evaluate(async () => {
    const S2 = await import('/v2/games/pokemon/engine/story.mjs');
    const St = await import('/v2/games/pokemon/engine/state.mjs');
    const Re = await import('/v2/games/pokemon/engine/resort.mjs');
    const P = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const mod = { ...S2, ...St };
    const db2 = window.__pkDebug.getDb();
    const save = window.__pkDebug.getState();
    save.devMode = false;
    delete save.devBackup;
    save.regions.sinnoh = St.normalizeRegionState(save.regions.sinnoh);
    const raw = JSON.stringify(save.regions.sinnoh);
    mod.enableDevMode(db2, save, 'sinnoh', (k, lv, o) => P.createMon(db2, k, lv, o));
    const rs = save.regions.sinnoh;
    Re.claimVilla(rs);
    Re.buyFurniture(rs, 'piano', { dev: true });
    Re.buyRibbon(rs, 0, 'royal', { dev: true });
    Re.useSpa(rs, 0, { dev: true });
    Re.castLine(db2, rs, { legend: true });
    const saved = St.normalizeSave(JSON.parse(JSON.stringify(save)));
    mod.disableDevMode(saved);
    return JSON.stringify(saved.regions.sinnoh) === raw;
  });
  expect(same).toBe(true);
  expect(g.errors).toEqual([]);
});

for (const [width, height, dark] of [[1280, 800], [420, 860], [390, 844], [360, 780], [320, 640], [390, 844, true], [1280, 800, true]]) {
  const name = `${width}${dark ? '-dark' : ''}`;
  test(`화면 폭 ${name}: 넘치거나 잘리지 않는다`, { tag: '@clock' }, async ({ page }) => {
    const g = await open(page, { width, height });
    await g.change({ dev: true, resort: { villaOwned: true, furnitureOwned: ALL, furniturePlaced: ALL } });
    await page.evaluate((on) => { document.documentElement.dataset.theme = on ? 'dark' : 'light'; }, dark);
    await g.facility('villa');
    await expect(page.locator('.pk-rs-room canvas')).toHaveAttribute('data-ready', '1');
    expect(await faults(page), `villa ${name}`).toEqual([]);
    await g.shot(`villa-${name}`);
    if (width < 700) {
      await page.locator('.pk-rs .pk-modal-body').evaluate((n) => { n.scrollTop = 700; });
      await expect(page.locator('.pk-rs-room canvas')).toBeInViewport({ ratio: 0.9 }); // 목록을 내려도 방이 보인다
      await g.shot(`villa-list-${name}`);
    }
    await page.locator('.pk-close-btn').click();
    await g.facility('ribbon_syndicate');
    expect(await faults(page), `ribbons ${name}`).toEqual([]);
    await g.shot(`ribbon-${name}`);
    await page.locator('[data-pk-floor="spa"]').click();
    await page.locator('[data-pk-fac-pick="0"]').click();
    await expect(page.locator('.pk-fac-line')).toContainText('보송보송');
    expect(await faults(page), `spa ${name}`).toEqual([]);
    await g.shot(`spa-${name}`);
    await page.locator('.pk-close-btn').click();
    await g.facility('resort_pond');
    await expect(page.locator('.pk-rs-pond canvas')).toHaveAttribute('data-ready', '1');
    expect(await faults(page), `pond ${name}`).toEqual([]);
    await g.shot(`pond-${name}`);
    expect(g.errors).toEqual([]);
  });
}
