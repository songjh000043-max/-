/** The Pokéathlon Dome: data, a course, what it pays, the exchange, the drinks and the museum; then played by button with a reload in the middle. */
import { test, expect } from '@playwright/test';
import { existsSync } from 'node:fs';
import * as A from '../../public/v2/games/pokemon/engine/pokeathlon.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { athlonRecords } from '../../public/v2/games/pokemon/engine/region_johto.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { expectNoOverflow, gameData, openGame, patchState, readState } from './games-kit.mjs';

const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items'].map((name) => [name, gameData(name)]));
const db = { ...shared, region: gameData('regions').find((r) => r.id === 'johto'), rules: { ...gameData('rules'), ...gameData('johto_rules') }, story: gameData('johto_story'), world: gameData('johto_world') };
const data = gameData('johto_pokeathlon');
const TEAM = ['25', '68', '134'];
const NOON = new Date(2026, 11, 26, 12).getTime();
const DAY = 86400000;
const seeded = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const save = (over = {}) => normalizeRegionState({
  ...createEmptyRegionState('johto'), started: true, playerName: '금선', starterKey: '152', stageId: 'jrt_pokeathlon', money: 9000,
  party: TEAM.map((key) => createMon(db, key, 40)), ...over,
}, 'johto');
/** Plays a whole course; whoever is expected to bring most goes first. */
function playCourse(rs, course, rng, opts = {}) {
  const res = A.startCourse(db, data, rs, { course, team: A.suggestTeam(db, data, rs, course), now: NOON, ...opts }, { rng });
  expect(res.reason || 'ok').toBe('ok');
  while (res.run.phase !== 'over') {
    if (res.run.phase === 'round') { A.nextRound(rs); continue; }
    const best = [0, 1, 2].flatMap((mon) => ['steady', 'normal'].map((tactic) => ({ mon, tactic, ...A.preview(db, data, res.run, mon, tactic) }))).filter((p) => !p.why).sort((x, y) => y.expect - x.expect)[0];
    expect(A.playTurn(db, data, rs, best, { rng, now: NOON }).ok).toBe(true);
  }
  return res.run;
}

test('데이터: 코스 5·종목 10·기량 493종·라이벌 50팀·데이터카드 25장, 상품과 그림이 모두 있다', () => {
  expect([data.courses.length, data.events.length, Object.keys(data.stars).length, data.teams.length, data.cards.length, data.rooms.length]).toEqual([5, 10, 493, 50, 25, 4]);
  expect(data.courses.map((c) => c.id)).toEqual([...A.COURSE_IDS]);
  expect(data.events.map((e) => e.id).sort()).toEqual([...A.EVENT_IDS].sort());
  for (const c of data.courses) {
    expect(c.events, c.id).toHaveLength(3);
    expect(data.teams.filter((t) => t.course === c.id && !t.cup).length, c.id).toBeGreaterThanOrEqual(3);
    expect(data.teams.filter((t) => t.course === c.id && t.cup).length, c.id).toBeGreaterThanOrEqual(3);
  }
  for (const digits of Object.values(data.stars)) {
    expect(digits).toMatch(/^\d{10}$/);
    for (let i = 0; i < 10; i += 2) expect(Number(digits[i])).toBeLessThanOrEqual(Number(digits[i + 1]));
  }
  for (const e of data.events) expect(e.weights.reduce((x, y) => x + y, 0), e.id).toBe(100);
  for (const r of [...data.shop, ...data.vending, ...data.gifts]) expect(db.items[r.slug]?.nameKo, r.slug).toBeTruthy();
  expect(existsSync(new URL(`../../public/v2/games/pokemon/assets/${data.suit.sprite}`, import.meta.url))).toBe(true);
  // The room of solidarity writes a total 1.4 times over.
  expect([data.rooms[0].scale, A.courseRecord(data, 300)]).toEqual([1.4, 420]);
});

test('코스: 지시 9번으로 끝나고, 이기면 메달·상금, 파티의 HP와 PP는 그대로다', () => {
  const rs = save();
  const party = JSON.stringify(rs.party);
  const rng = seeded(7);
  let run;
  let courses = 0;
  do {
    run = playCourse(rs, 'speed', rng);
    courses += 1;
    const { result } = run;
    expect([run.log.length, run.scores.length, result.teams.length]).toEqual([9, 3, 4]);
    const [me] = result.teams;
    expect(me.total).toBe(me.scores.reduce((x, y) => x + y, 0) + Object.values(me.bonus).reduce((x, y) => x + y, 0));
    expect(result.place).toBe(1 + result.teams.slice(1).filter((t) => t.total > me.total).length);
    expect(result.ap).toBe(me.total + (result.place === 1 ? 100 : 0));
    A.leaveCourse(rs);
  } while (run.result.place !== 1 && courses < 60);
  const a = rs.pokeathlon;
  expect([run.result.place, a.wins.speed, a.stats.touches, A.medalCount(a)]).toEqual([1, 1, courses * 9, 3]);
  expect(JSON.stringify(rs.party)).toBe(party);
  for (const id of A.courseOf(data, 'speed').events) expect(a.records[id].length).toBeGreaterThan(0);
  // A harder class after each win.
  expect(A.rankOf(a, 'speed')).toBe(1);
});

test('저장: 코스 중간에 새로 불러와도 같은 상태이고, 같은 난수면 같은 결과다', () => {
  let rs = save();
  A.startCourse(db, data, rs, { course: 'power', team: rs.party.map((m) => m.uid), now: NOON }, { rng: seeded(3) });
  for (const mon of [0, 1, 2, 0, 1]) {
    if (rs.pokeathlon.run.phase === 'round') A.nextRound(rs);
    A.playTurn(db, data, rs, { mon, tactic: 'normal' }, { rng: seeded(mon + 1), now: NOON });
  }
  const text = JSON.stringify(rs.pokeathlon);
  rs = normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'johto');
  expect(JSON.stringify(A.athlonOf(rs))).toBe(text);
  const left = structuredClone(rs);
  for (const one of [rs, left]) A.playTurn(db, data, one, { mon: 2, tactic: 'bold' }, { rng: seeded(9), now: NOON });
  expect(JSON.stringify(A.athlonOf(left).run)).toBe(JSON.stringify(A.athlonOf(rs).run));
  // Broken values never break the save.
  for (const bad of [null, 5, 'x', [], { ap: -3, run: { phase: 'step' }, wins: { speed: 'a' }, cards: [0, 'q'], records: { run: 4 } }]) {
    const n = A.normalizePokeathlon(bad);
    expect([n.ap, n.run, n.wins.speed, n.cards]).toEqual([0, null, 0, []]);
    expect(A.normalizePokeathlon(n)).toEqual(n);
  }
});

test('기권하면 포인트가 없고, 지친 포켓몬과 알은 나갈 수 없다', () => {
  const rs = save();
  rs.party.push(Object.assign(createMon(db, '175', 5), { isEgg: true }));
  const uids = rs.party.map((m) => m.uid);
  expect(A.startCourse(db, data, rs, { course: 'jump', team: [uids[0], uids[1], uids[3]] }).reason).toContain('2/3');
  expect(A.startCourse(db, data, rs, { course: 'jump', team: uids.slice(0, 3), cup: true }).reason).toContain('우정의 방');
  const { run } = A.startCourse(db, data, rs, { course: 'jump', team: uids.slice(0, 3) }, { rng: seeded(1) });
  run.energy[0] = 0;
  expect(A.playTurn(db, data, rs, { mon: 0, tactic: 'steady' }).reason).toContain('지쳐서');
  expect(run.log).toHaveLength(0);
  A.leaveCourse(rs);
  expect([rs.pokeathlon.run, rs.pokeathlon.ap]).toEqual([null, 0]);
});

test('슬론숍: 요일 없이 매일 모두 진열되고, 하루 수가 있고, 시계를 되돌려도 다시 채워지지 않는다', () => {
  const rs = save();
  rs.pokeathlon = { ap: 99999 };
  const row = data.shop.find((r) => r.daily === 1 && !r.national) || data.shop.find((r) => r.daily > 0 && !r.national);
  const buy = (now) => A.buyWithAp(data, rs, row.slug, { now });
  for (let i = 0; i < row.daily; i += 1) expect(buy(NOON).ok).toBe(true);
  const held = A.heldCount(rs, row.slug);
  expect(buy(NOON).ok).toBe(false);
  expect(buy(NOON - 3 * DAY).ok).toBe(false);
  expect([A.heldCount(rs, row.slug), held]).toEqual([row.daily, row.daily]);
  expect(buy(NOON + DAY).ok).toBe(true);
  for (let d = 0; d < 7; d += 1) {
    A.syncShop(rs, NOON + (2 + d) * DAY);
    expect(A.shopRows(data, rs)).toHaveLength(data.shop.length);
  }
  const national = data.shop.find((r) => r.national);
  expect(A.buyWithAp(data, rs, national.slug).reason).toContain('전국도감');
  rs.nationalDex = true;
  expect(A.buyWithAp(data, rs, national.slug).ok).toBe(true);
  // Nothing is given for points that are not there.
  rs.pokeathlon.ap = 0;
  const bag = JSON.stringify(rs.bag);
  expect([A.buyWithAp(data, rs, data.vending[0].slug).ok, JSON.stringify(rs.bag)]).toEqual([false, bag]);
});

test('뮤지엄·데이터카드·규드링크: 방은 차례로 열리고, 기록 열 개를 넘으면 별 조건이 참이 된다', () => {
  const rs = save();
  const open = () => A.museum(data, rs).filter((r) => r.open).map((r) => r.id);
  expect(open()).toEqual(['solidarity']);
  const a = A.athlonOf(rs);
  a.best.speed = 300;
  expect(A.museum(data, rs)[0].trophies.filter((t) => t.done)).toHaveLength(1);
  a.best.speed = 322;
  expect(A.museum(data, rs)[0].trophies.filter((t) => t.done)).toHaveLength(2);
  for (const id of A.COURSE_IDS) a.wins[id] = 1;
  expect(open()).toEqual(['solidarity', 'trust']);
  a.medals['25'] = 31;
  expect(open()).toEqual(['solidarity', 'trust', 'potential']);
  const shown = { ...db, pokeathlon: data };
  expect(athlonRecords(shown, rs)).toBe(false);
  for (const e of data.events) a.records[e.id] = [A.recordOf(e, 85)];
  expect([athlonRecords(shown, rs), open().length]).toEqual([true, 4]);
  expect(A.museum(data, rs)[2].trophies.every((t) => t.done)).toBe(true);
  a.ap = 99999;
  for (let n = data.cards.length; n > 0; n -= 1) expect(A.buyCard(data, rs, A.cardStock(data, rs)[0].no).ok).toBe(true);
  expect(A.cardStock(data, rs)).toEqual([]);
  for (const c of data.cards) expect(A.cardValue(rs, c), c.nameKo).not.toMatch(/undefined|NaN/);
  const [juice] = data.juices;
  expect(A.buyJuice(data, rs, juice.id, rs.party[0]).ok).toBe(true);
  expect([rs.money, rs.party[0].aprijuice]).toEqual([9000 - juice.price, juice.stars]);
});

/* ------------------------------------------------------------------ on screen */

async function register(page) {
  // The region is open for everybody here, so a reload comes back to it.
  await page.route('**/data/regions.json', (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(gameData('regions').map((r) => ({ ...r, playable: true }))) }));
}
async function enter(page, over = {}) {
  await register(page);
  await openGame(page, { isAdmin: true, key: 'dc-game:pokemon:athlon' });
  await patchState(page, async (whole, value) => {
    const { createEmptyRegionState: empty } = await import('/v2/games/pokemon/engine/state.mjs');
    const { createMon: make } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const kit = window.__pkDebug.getDb();
    whole.currentRegion = 'johto';
    whole.regions.johto = {
      ...empty('johto'), started: true, playerName: '금선', starterKey: '152', starterSlug: 'chikorita', stageId: 'jrt_pokeathlon', money: 9000,
      stageProgress: { dialogueIdx: 999, afterDialogueIdx: 999, trainerIdx: 999, bossDone: true, rivalDone: true, wildBossDone: true },
      completedStages: ['jrt_pokeathlon'], party: ['25', '68', '134'].map((k) => make(kit, k, 40, { shiny: false })), ...value,
    };
  }, over);
}
const openDome = async (page) => {
  const button = page.locator('[data-pk-facility="pokeathlon"]').first();
  if (!await button.isVisible()) await page.locator('[data-pk-hub-holds~="pokeathlon"]').first().click();
  await button.click();
  await expect(page.locator('[data-pk-modal="pokeathlon"]')).toBeVisible();
};
const athlon = async (page) => (await readState(page)).regions.johto.pokeathlon;
const act = (page, id) => page.locator(`[data-pk-athlon="${id}"]`);
const shot = async (page, name) => { if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/${name}.png` }); };
/** How far the window scrolls, and what sticks out of it or cannot be read. */
const faults = (page) => page.evaluate(() => {
  const panel = document.querySelector('.pk-ath');
  const body = panel.querySelector('.pk-modal-body');
  const box = panel.getBoundingClientRect();
  const out = [];
  for (const n of panel.querySelectorAll('*')) {
    const r = n.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const label = `${n.tagName}.${n.className} ${(n.textContent || '').slice(0, 16)}`;
    if (!n.closest('.pk-fx-npc') && (r.left < box.left - 1 || r.right > box.right + 1)) out.push(`out ${label}`);
    if (n.tagName === 'BUTTON' && r.height < 39.5) out.push(`${r.height.toFixed(1)}px ${label}`);
    if (n.tagName === 'IMG' && n.complete && !n.naturalWidth) out.push(`img ${n.src}`);
  }
  return { scroll: Math.max(0, body.scrollHeight - body.clientHeight), out: out.slice(0, 8) };
});

test('화면: 운동복 → 추천 팀 → 지시 → 새로고침 → 시상식 → 접수대, 창 크기마다 넘치지 않는다', async ({ page }) => {
  test.setTimeout(120000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await enter(page);
  await openDome(page);
  await expect(page.locator('.pk-ath')).toContainText('꼭두');
  await shot(page, 'athlon-suit');
  await act(page, 'suit').click();
  await expect(act(page, 'enter')).toBeDisabled();
  await page.locator('[data-pk-course="speed"]').click();
  await act(page, 'suggest').click();
  await shot(page, 'athlon-join-1200');
  for (const [w, h] of [[320, 640], [390, 800], [1180, 600]]) {
    await page.setViewportSize({ width: w, height: h });
    await shot(page, `athlon-join-${w}`);
    expect((await faults(page)).out, `join ${w}`).toEqual([]);
    await expectNoOverflow(page);
  }
  await act(page, 'enter').click();
  await expect(page.locator('[data-pk-athlon-phase="step"]')).toBeVisible();
  await expect(page.locator('[data-pk-tactic]')).toHaveCount(3);
  await expect(page.locator('[data-pk-tactic="normal"]')).toContainText('성공 90%');
  await expect(page.locator('[data-pk-athlon-score]')).toHaveCount(4);
  for (const [w, h] of [[320, 640], [390, 800], [1180, 600]]) {
    await page.setViewportSize({ width: w, height: h });
    await shot(page, `athlon-step-${w}`);
    expect(await faults(page), `step ${w}`).toEqual({ scroll: 0, out: [] });
    await expectNoOverflow(page);
  }
  const order = async (tactic) => {
    const n = (await athlon(page)).run.log.length;
    await page.locator('[data-pk-athlon-mon]:enabled').first().click();
    await page.locator(`[data-pk-tactic="${tactic}"]`).click();
    await expect.poll(async () => (await athlon(page)).run.log.length).toBe(n + 1);
  };
  await order('normal');
  await expect(page.locator('[data-pk-athlon-line]')).toContainText('점을 얻었다!');
  await order('steady');
  const before = JSON.stringify((await athlon(page)).run);
  // Closing the app in the middle keeps the course as it stands.
  // The write goes on behind the screen: the reload waits for it and for nothing else.
  await expect.poll(() => page.evaluate(() => new Promise((ok) => {
    const open = indexedDB.open('dc-game-pokemon');
    open.onsuccess = () => {
      const get = open.result.transaction('saves').objectStore('saves').get('dc-game:pokemon:athlon');
      get.onsuccess = () => { open.result.close(); ok(JSON.stringify(get.result.regions.johto.pokeathlon.run)); };
    };
  }))).toBe(before);
  await openGame(page, { isAdmin: true, key: 'dc-game:pokemon:athlon' });
  expect(JSON.stringify((await athlon(page)).run)).toBe(before);
  await openDome(page);
  await expect(page.locator('[data-pk-athlon-phase="step"]')).toBeVisible();
  await act(page, 'quit').click();
  await expect(page.locator('.pk-modal')).toContainText('기권하면 이 코스의 점수와 포인트를 받지 못해요.');
  await page.locator('[data-pk-athlon-quit="no"]').click();
  expect(JSON.stringify((await athlon(page)).run)).toBe(before);
  for (let i = 0; i < 20 && (await athlon(page)).run.phase !== 'over'; i += 1) {
    if ((await athlon(page)).run.phase === 'round') {
      await shot(page, `athlon-round-${i}`);
      await act(page, 'next').click();
    } else await order('steady');
  }
  await expect(page.locator('[data-pk-athlon-phase="over"]')).toBeVisible();
  await expect(page.locator('.pk-ath-table')).toContainText('총점');
  await shot(page, 'athlon-over');
  await page.setViewportSize({ width: 320, height: 640 });
  await shot(page, 'athlon-over-320');
  expect((await faults(page)).out).toEqual([]);
  const { run, ap } = await athlon(page);
  expect(ap).toBe(run.result.ap);
  await act(page, 'done').click();
  await expect(page.locator(`[data-pk-ap="${ap}"]`)).toBeVisible();
  expect(errors).toEqual([]);
});

test('화면: 지시 한 번에 1P, 포인트가 없으면 그대로다', async ({ page }) => {
  await enter(page, { pokeathlon: { suit: true } });
  // A wallet that refuses, like the one of the site (the one of the kit never does).
  await page.evaluate(async () => {
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    let left = 1;
    await mount(document.querySelector('.game-host'), {
      user: { isAdmin: false }, toast() {}, store: { key: 'dc-game:pokemon:athlon', set() {} },
      points: { balance: () => left, spend: (n) => { if (left < n) return false; left -= n; return true; }, onChange: () => () => {} },
    });
  });
  await openDome(page);
  expect(await page.locator('.pk-ath .pk-fx-coin').first().evaluate((n) => getComputedStyle(n).textShadow)).toBe('none');
  await act(page, 'suggest').click();
  await act(page, 'enter').click();
  await page.locator('[data-pk-tactic="steady"]').click();
  await expect.poll(async () => (await athlon(page)).run.log.length).toBe(1);
  await page.locator('[data-pk-tactic="steady"]').click();
  await expect(page.locator('.pk-ath')).toContainText('학습 포인트 1 P가 있어야 해요');
  expect((await athlon(page)).run.log).toHaveLength(1);
});

test('화면: 슬론숍·규드링크·뮤지엄·데이터카드', async ({ page }) => {
  await enter(page, { pokeathlon: { suit: true, ap: 30000 } });
  await openDome(page);
  const tab = (id) => page.locator('.pk-ath .pk-pt-tab').nth(['join', 'shop', 'juice', 'rooms', 'cards'].indexOf(id));
  for (const [w, h] of [[320, 640], [1180, 600]]) {
    await page.setViewportSize({ width: w, height: h });
    for (const id of ['shop', 'juice', 'rooms', 'cards']) {
      await tab(id).click();
      await page.waitForTimeout(60);
      await shot(page, `athlon-${id}-${w}`);
      expect((await faults(page)).out, `${id} ${w}`).toEqual([]);
      await expectNoOverflow(page);
    }
  }
  await tab('shop').click();
  const row = page.locator('[data-pk-ap-item]').first();
  const slug = await row.getAttribute('data-pk-ap-item');
  await row.click();
  await page.locator(`[data-pk-ap-buy="${slug}"]`).click();
  await expect.poll(async () => (await athlon(page)).ap).toBeLessThan(30000);
  await tab('juice').click();
  await page.locator('[data-pk-juice]').first().click();
  await page.locator('[data-pk-fac-pick="0"]').click();
  await expect.poll(async () => (await readState(page)).regions.johto.party[0].aprijuice?.length).toBe(5);
  await tab('rooms').click();
  await expect(page.locator('[data-pk-room]')).toHaveCount(4);
  await tab('cards').click();
  await page.locator('[data-pk-card-buy]').first().click();
  await expect.poll(async () => (await athlon(page)).cards.length).toBe(1);
});
