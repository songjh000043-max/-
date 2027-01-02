/**
 * Unova before it opens: five regions in one save, old and broken saves, a page loaded again in the middle of a tournament, a tower, a list, a
 * voyage, and the names of the doors the story opens. Both sides of its story are played in `unova-play-black2` and `unova-play-white2`.
 */
import { test, expect } from '@playwright/test';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { regionRule, registerRegions, useRegion } from '../../public/v2/games/pokemon/engine/region.mjs';
import { normalizeUnova } from '../../public/v2/games/pokemon/engine/region_unova.mjs';
import { createEmptyRegionState, createEmptySave, normalizeRegionState, normalizeSave } from '../../public/v2/games/pokemon/engine/state.mjs';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import { brokenImages, expectNoOverflow, openGame, openPlace, othersOf, patchState, readState, sentSave, startedRegions, turnMap, winBattle } from './games-kit.mjs';
import { cardOf, chainOf, DB, db, HUB, IDS, nth, openAll, plain, REGIONS, shot, SIDES } from './games-unova-qa-kit.mjs';

registerRegions(REGIONS);
// The region the engine falls back on is shared by every spec of a worker: Sinnoh again when this one is over.
test.beforeAll(() => { useRegion(db); });
test.afterAll(() => { useRegion(DB.sinnoh); });

test('첫 장면: 다섯 지방 모두 성별과 두 이름을 한 번씩 묻고, 틀리면 다시 정할 수 있다', () => {
  for (const id of startedRegions()) {
    const asked = DB[id].story.stages.map((s) => (s.dialogues || []).flatMap((l) => l.ask || []));
    expect(asked.flat(), id).toEqual(['gender', 'playerName', 'rivalName']);
    expect(asked[0].slice(0, 2), id).toEqual(['gender', 'playerName']); // the rival of Johto is only named once the thief is asked for
  }
  const { dialogues } = db.story.stages[0];
  for (const [i, { ask }] of dialogues.entries()) if (ask && ask !== 'gender') expect([dialogues[i + 1].choices.map((c) => c.label), i + 1 - dialogues[i + 1].choices[1].back], ask).toEqual([['예', '아니오'], i]);
});

/* ------------------------------------------------------------------ one save, five regions */

/** Unova's own corner of a save, nothing in it as it is in a new one. */
const own = (variant) => ({
  variant, leagueStrongWins: 1, gymPuzzle: { boards: {}, solved: ['un_gym_castelia'], skipped: [] },
  unova: normalizeUnova({
    seasonOverride: 'winter', keys: { blackCity: variant === 'black2', whiteForest: variant === 'white2' }, medals: ['1', '2'], medalCounts: { steps: 7 }, joinAvenue: { nameKo: '봄날거리', rank: 3, visits: 9 },
    pwt: { firstDone: true, wins: { driftveil: 2 } }, tower: { black: 4, white: 1 }, abyssal: { read: true, floors: ['1'] }, tutors: ['grass-pledge'], fossil: '566',
  }),
});
/** One region of a save worth losing: nothing in it is the same as in another one. */
function rich(id, n, variant) {
  const d = DB[id];
  const make = (key, level) => createMon(d, key, level, { shiny: false });
  const done = chainOf(d).slice(0, 12 + n);
  const first = d.region.starterIds[0];
  const rs = {
    ...createEmptyRegionState(id), started: true, playerName: `주인공${n}`, starterKey: first, starterSlug: story.starterSlugs(d)[first], stageId: chainOf(d)[done.length], completedStages: done, stageProgress: { ...HUB },
    money: 1000 * n + n, bag: { potion: n, 'poke-ball': n * 10 }, badges: d.rules.badges.slice(0, n).map((b) => b.id), party: [make(first, 20 + n), make('16', 10 + n)],
    battlesWon: n * 7, pointsSpent: n * 3, coins: n * 11, pokedexCaught: ['16'], pokedexSeen: ['16', '19'],
  };
  rs.boxes[n][n] = make('19', 5 + n);
  if (id === 'unova') Object.assign(rs, own(variant), { frontier: { bp: 25, streaks: { subway_single: 5 }, best: { subway_single: 8 } } });
  else if (id === 'hoenn') Object.assign(rs, { variant: 'ruby', hoenn: { soot: 1234, megaSeen: ['254-mega'] }, frontier: { bp: 20, streaks: { maison: 4 }, best: { maison: 24 } } });
  else if (id === 'kanto') rs.kanto = { fossil: '138', dojo: '106', tutors: [], diaries: ['diary_1'] };
  else rs.frontier = { ...rs.frontier, streaks: { tower: n * 6 }, best: { tower: n * 6 }, bp: n * 5 };
  return normalizeRegionState(plain(rs), id);
}
const fiveRegions = (variant) => normalizeSave({ ...createEmptySave(), currentRegion: 'unova', regions: Object.fromEntries(IDS.map((id) => [id, rich(id, nth(id), variant)])) });
/** What must not leak from one region into another. */
const partsOf = (whole) => Object.fromEntries(Object.entries(whole.regions).map(([id, rs]) => [id, plain({
  money: rs.money, bag: rs.bag, boxes: rs.boxes, badges: rs.badges, party: rs.party, variant: rs.variant ?? null, season: rs.unova?.seasonOverride ?? null, frontier: rs.frontier ?? null, coins: rs.coins, done: rs.completedStages,
  at: rs.stageId, own: [rs.unova ?? null, rs.hoenn ?? null, rs.kanto ?? null, rs.gymPuzzle ?? null, rs.leagueStrongWins ?? null], spent: rs.pointsSpent, won: rs.battlesWon, name: rs.playerName,
})]));

for (const variant of Object.keys(SIDES)) {
  test(`격리(${variant}): 다섯 지방을 두 바퀴 돌며 저마다 벌고 사도 다른 지방의 돈·가방·PC·배지·갈래·계절은 그대로다`, () => {
    let whole = fiveRegions(variant);
    const first = partsOf(whole);
    expect(IDS.map((id) => [first[id].money, first[id].badges.length, first[id].variant, first[id].season])).toEqual(IDS.map((id, i) => [1001 * (i + 1), i + 1, { hoenn: 'ruby', unova: variant }[id] ?? null, id === 'unova' ? 'winter' : null]));
    expect(first.unova.own[0]).toEqual(plain(own(variant).unova));
    try {
      for (let lap = 1; lap <= 2; lap += 1) for (const id of IDS) {
        useRegion(DB[id]);
        whole.currentRegion = id;
        const rs = whole.regions[id];
        expect(story.getStageProgressSummary(DB[id], rs).stage.id).toBe(first[id].at);
        expect(story.buyItem(DB[id], rs, 'potion', 1).ok, `${lap}바퀴 ${id}`).toBe(true);
        rs.money = first[id].money;
        whole = normalizeSave(plain(whole)); // closed and opened
        const now = partsOf(whole);
        for (const other of IDS) expect(now[other], `${lap}바퀴 ${id} 뒤의 ${other}`).toEqual({ ...first[other], bag: { ...first[other].bag, potion: nth(other) + lap - (nth(other) > nth(id) ? 1 : 0) } });
        expect(whole.currentRegion).toBe(id);
      }
    } finally { useRegion(db); }
  });
}

/** What a device may still have, or a save torn on its way. */
function oddSaves() {
  const whole = fiveRegions('white2');
  const old = plain(whole.regions.unova);
  for (const k of ['variant', 'unova', 'leagueStrongWins', 'gymPuzzle', 'storyRev', 'people', 'frontier', 'seeker', 'trainerWins']) delete old[k];
  const all = plain(whole.regions.unova);
  return {
    whole,
    list: {
      old, corner: { ...all, unova: undefined }, torn: { ...all, unova: { broken: 1 } }, text: { ...all, unova: 'x' }, empty: {}, nothing: null,
      wild: {
        ...all, variant: 'grey', gymPuzzle: 7, leagueStrongWins: 'many', frontier: [], badges: 'all', completedStages: null, bag: 3, party: 'none', boxes: {}, stageProgress: null,
        unova: { seasonOverride: 'monsoon', keys: [], hiddenHollows: [1], joinAvenue: 'x', medals: { 1: true }, medalCounts: [], pwt: { wins: 'all', run: 'x', offer: 3 }, frigate: 1, tower: { black: -4, run: 5 }, abyssal: null, memoryLink: 0, fossil: '138', rotations: [], lost: 'phone' },
      },
    },
  };
}

test('저장: 하나의 칸이 없거나 깨진 저장이 바르게 고쳐져 열리고, 두 번 열어도 같으며, 다른 지방을 건드리지 않는다', () => {
  const { whole, list } = oddSaves();
  const { unova: __, ...others } = plain(whole.regions);
  const fresh = plain(normalizeUnova());
  for (const [name, raw] of Object.entries(list)) {
    const read = normalizeSave({ ...plain(whole), regions: { ...plain(whole.regions), unova: raw } });
    for (const id of othersOf('unova')) expect(plain(read.regions[id]), `${name} ${id}`).toEqual(others[id]);
    const rs = normalizeRegionState(plain(read.regions.unova), 'unova');
    expect([rs.badges, rs.completedStages, rs.party, rs.boxes].map(Array.isArray), name).toEqual([true, true, true, true]);
    expect(plain(normalizeRegionState(plain(rs), 'unova')), name).toEqual(plain(rs));
    expect(() => story.getStageProgressSummary(db, rs), name).not.toThrow();
    expect(plain(rs.unova), name).toEqual(fresh);
    expect(rs.variant ?? null, name).toBe(['corner', 'torn', 'text'].includes(name) ? 'white2' : null);
    for (const rule of ['pwtChampion', 'bengaBeaten', 'medalHalf', 'blackCityOpen', 'whiteForestOpen', 'unovaDexReady']) expect(regionRule(db, rs, rule), `${name} ${rule}`).toBe(false);
  }
  for (const name of ['old', 'corner', 'torn', 'text']) {
    const { unova } = normalizeSave({ ...plain(whole), regions: { ...plain(whole.regions), unova: list[name] } }).regions;
    expect(unova, name).toMatchObject({ money: 1001 * nth('unova'), badges: whole.regions.unova.badges, completedStages: whole.regions.unova.completedStages });
  }
  // A save that has never heard of Unova does not get one until the player goes there.
  const never = normalizeSave({ ...plain(whole), currentRegion: 'sinnoh', regions: others });
  expect([Object.keys(never.regions).sort(), never.currentRegion]).toEqual([othersOf('unova').sort(), 'sinnoh']);
});

test('화면: 신오 → 성도 → 관동 → 호연 → 하나를 두 바퀴 돌아도 돈·가방·PC·배지·갈래·계절이 그대로다', async ({ page }) => {
  test.setTimeout(120000);
  const key = 'dc-game:pokemon:unova-qa-trip';
  const errors = await openAll(page, key);
  await patchState(page, (now, next) => { Object.assign(now, next); }, fiveRegions('white2'));
  const parts = async () => partsOf(await readState(page));
  const first = await parts();
  expect(IDS.map((id) => [first[id].money, first[id].variant, first[id].season])).toEqual(IDS.map((id, i) => [1001 * (i + 1), { hoenn: 'ruby', unova: 'white2' }[id] ?? null, id === 'unova' ? 'winter' : null]));
  for (let lap = 1; lap <= 2; lap += 1) {
    for (const id of IDS) {
      await page.evaluate(() => window.__pkDebug.openMenu('regions'));
      await cardOf(page, id).getByRole('button', { name: '모험 계속하기' }).click();
      await expect.poll(async () => (await readState(page)).currentRegion).toBe(id);
      await expect(page.locator('[data-pk-modal="region-hub"]')).toHaveCount(0);
      expect(await page.evaluate(() => window.__pkDebug.getDb().region.id)).toBe(id);
      expect(await parts(), `${lap}바퀴 ${id}`).toEqual(first);
    }
    // The season is changed in Unova alone, and the second lap keeps it.
    await turnMap(page);
    const season = lap === 1 ? 'summer' : 'autumn';
    await page.locator(`.pk-season-row [data-pk-season="${season}"]`).click();
    await expect.poll(async () => (await parts()).unova.season).toBe(season);
    await page.keyboard.press('Escape');
    first.unova.season = season;
    first.unova.own[0].seasonOverride = season;
    expect(await parts(), `${lap}바퀴 계절`).toEqual(first);
  }
  await page.evaluate(() => window.__pkDebug.saveNow());
  await openGame(page, { key });
  expect(await parts()).toEqual(first);
  expect((await readState(page)).currentRegion).toBe('unova');
  expect(errors).toEqual([]);
});

test('화면: 하나의 칸이 없거나 깨진 저장으로 게임을 열어도 오류 없이 뜬다', async ({ page }) => {
  test.setTimeout(90000);
  const errors = await openAll(page, 'dc-game:pokemon:unova-qa-odd');
  const { whole, list } = oddSaves();
  for (const [name, raw] of Object.entries(list)) {
    const key = `dc-game:pokemon:unova-qa-odd-${name}`;
    // As the server would hand it over, not one word of it put right before.
    await page.evaluate(([at, value]) => localStorage.setItem(`server:${at}`, JSON.stringify({ rev: 1, savedAt: 1, data: JSON.stringify({ format: 1, save: value }) })), [key, { ...plain(whole), regions: { ...plain(whole.regions), unova: raw } }]);
    await openGame(page, { key });
    await expect.poll(() => page.evaluate(() => Boolean(window.__pkDebug)), name).toBe(true);
    const now = await readState(page);
    expect(othersOf('unova').map((id) => now.regions[id].money), name).toEqual(othersOf('unova').map((id) => 1001 * nth(id)));
    await expect(page.locator('.pk-root'), name).toBeVisible();
    if (name === 'torn') {
      await turnMap(page); // where the corner is read first
      await expect(page.locator('.pk-season-row [data-pk-season="calendar"]')).toHaveAttribute('aria-checked', 'true');
    }
    expect(await brokenImages(page), name).toEqual([]);
    expect(errors, name).toEqual([]);
  }
});

/* ------------------------------------------------------------------ the page loaded again in the middle of it */

/** Everything behind the player, who stands at `stage`. */
const stand = (stage) => normalizeSave({
  ...createEmptySave(), currentRegion: 'unova',
  regions: {
    unova: normalizeRegionState({
      ...createEmptyRegionState('unova'), started: true, variant: 'black2', playerName: '지수', starterKey: '495', starterSlug: 'snivy', money: 50000, stageId: stage, completedStages: db.story.stages.map((s) => s.id), stageProgress: HUB,
      badges: db.rules.badges.map((b) => b.id), hms: db.rules.hms.map((h) => h.id), championCleared: true, nationalDex: true, party: ['497', '571', '530'].map((k) => createMon(db, k, 100, { shiny: false })),
      unova: { keys: { blackCity: true, whiteForest: true } },
    }, 'unova'),
  },
});

const MIDDLE = [
  { name: 'PWT 대진 도중', stage: 'un_pwt', place: 'pwt', modal: 'pwt', corner: (u) => u.pwt.run,
    enter: async (page, win) => {
      await win.locator('[data-pwt-contest="unova"]').click();
      for (const i of [0, 1, 2]) await win.locator(`[data-pk-fac-pick="${i}"]`).click();
      await win.locator('[data-pwt-enter]').click();
      await win.locator('[data-pwt-fight]').click();
      await winBattle(page);
      await expect.poll(async () => (await readState(page)).regions.unova.unova.pwt.run?.round).toBe(1);
    },
    seen: (win) => win.locator('.pk-pwt-seat').allTextContents(), ready: '[data-pwt-fight]' },
  { name: '흑의 마천루 층 도중', stage: 'un_black_tower', place: 'infinityTower', modal: 'infinity-tower', corner: (u) => u.tower.run,
    enter: async (page, win) => {
      await win.locator('[data-tower-enter]').click();
      const go = win.locator('[data-tower-go]').first();
      await go.click();
      await expect(win.locator('.pk-tower-room.is-seen')).not.toHaveCount(1);
    },
    seen: (win) => win.locator('.pk-tower-room').evaluateAll((all) => all.map((n) => `${n.className} ${n.getAttribute('aria-label')}`)), ready: '[data-tower-map]' },
  { name: '스포츠 돔 명단 도중', stage: 'un_sports_dome', place: 'rotation:dome', modal: 'dome', corner: (u) => u.rotations.dome, enter: async (page, win) => beatOne(page, win, 'dome'),
    seen: (win) => win.locator('[data-bg-guest]').evaluateAll((all) => all.map((n) => `${n.dataset.bgGuest} ${n.classList.contains('is-done')}`)), ready: '[data-bg-guest].is-done' },
  { name: '로열하나호 항해 도중', stage: 'un_royal_unova', place: 'rotation:cruise', modal: 'cruise', corner: (u) => u.rotations.cruise, enter: async (page, win) => beatOne(page, win, 'cruise'),
    seen: (win) => win.locator('[data-bg-guest]').evaluateAll((all) => all.map((n) => `${n.dataset.bgGuest} ${n.classList.contains('is-done')}`)), ready: '[data-bg-guest].is-done' },
];
async function beatOne(page, win, id) {
  await win.locator('[data-bg-fight]').first().click();
  await winBattle(page);
  await expect.poll(async () => { const s = (await readState(page)).regions.unova; return !s.activeBattle && s.unova.rotations[id] ? JSON.stringify(s.unova.rotations[id]) : ''; }).toContain('"beaten":["');
}

for (const { name, stage, place, modal, corner, enter, seen, ready } of MIDDLE) {
  test(`새로고침: ${name}에 페이지를 다시 불러와도 진행과 명단이 그대로 이어진다`, async ({ page }) => {
    test.setTimeout(90000);
    const key = `dc-game:pokemon:unova-qa-${modal}`;
    const errors = await openAll(page, key);
    await patchState(page, (now, next) => { Object.assign(now, next); }, stand(stage));
    const win = page.locator(`[data-pk-modal="${modal}"]`).last();
    const open = async () => { if (!(await win.count())) await openPlace(page, place); await expect(win.locator(ready).first()).toBeVisible(); };
    await openPlace(page, place);
    await enter(page, win);
    // What is behind a battle won is pressed away as anybody would: the window is there again.
    await expect(async () => {
      const ok = page.locator('[data-pk-result-ok], .pk-controls-slot [data-pk-action="next"]').first();
      if (await ok.isVisible()) await ok.click({ timeout: 1000 });
      await open();
    }).toPass({ timeout: 20000 });
    const now = async () => plain(corner((await readState(page)).regions.unova.unova));
    const [was, looks] = [await now(), await seen(win)];
    expect(was).toBeTruthy();
    expect(looks.length).toBeGreaterThan(3);
    await shot(page, modal);
    // What a page that goes out of sight does; then it is torn away without another word to it.
    expect(plain(corner((await sentSave(page, key)).regions.unova.unova))).toEqual(was);
    await page.reload();
    await openGame(page, { key });
    expect(await now()).toEqual(was);
    await open();
    expect(await seen(win)).toEqual(looks);
    expect(await now()).toEqual(was);
    expect(await brokenImages(page)).toEqual([]);
    await expectNoOverflow(page);
    expect(errors).toEqual([]);
  });
}

/* ------------------------------------------------------------------ the doors the story opens */

test('길 단추: 이야기로 가는 단추 이름은 짧은 한국어 장소 이름이고, 같은 곳에 같은 이름이 둘 없으며, 앞일을 말하지 않는다', async ({ page }) => {
  const gates = Object.entries(db.world.gates).flatMap(([from, list]) => list.map((g) => ({ from, ...g })));
  const doors = gates.filter((g) => g.kind === 'story');
  expect(doors.length).toBeGreaterThan(80);
  const say = (list) => list.map((g) => `${g.from}: ${g.labelKo}`);
  expect(say(gates.filter((g) => [...g.labelKo].length > 16 || /[?!.·{}]|[A-Za-z]{4}|\s{2}|^\s|\s$/.test(g.labelKo)))).toEqual([]);
  // Who waits there, or what becomes of it, is for the story to tell.
  expect(say(doors.filter((g) => /배신|정체|부활|패배|죽|폭주|최종|결전|합체|되살아|흡수|버전|블랙 ?2|화이트 ?2|무료|이벤트|컷신|스토리/.test(g.labelKo)))).toEqual([]);
  // Two doors of one place may have the same name only if they are never there together.
  for (const [from, list] of Object.entries(db.world.gates)) {
    const names = list.filter((g) => !g.after && !g.until).map((g) => g.labelKo);
    expect(names.filter((n, i) => names.indexOf(n) !== i), from).toEqual([]);
    for (const g of list.filter((x) => x.after || x.until)) expect(names, `${from} ${g.labelKo}`).not.toContain(g.labelKo);
  }
  // On the narrowest phone each takes two lines at most.
  await page.setViewportSize({ width: 320, height: 640 });
  const errors = await openAll(page, 'dc-game:pokemon:unova-qa-doors');
  const wide = [...new Set(doors.map((g) => g.labelKo))].sort((a, b) => [...b].length - [...a].length);
  await patchState(page, (now, next) => { Object.assign(now, next); }, stand('un_tw_undella'));
  const button = page.locator('.pk-controls-slot [data-pk-gate] , .pk-controls-slot [data-pk-hub-holds]').first();
  await expect(button).toBeVisible();
  const lines = await button.evaluate((node, labels) => {
    const text = document.createTreeWalker(node, NodeFilter.SHOW_TEXT).nextNode();
    return labels.map((label) => {
      text.data = label;
      const range = document.createRange();
      range.selectNodeContents(text);
      return [label, new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size, node.scrollWidth - node.clientWidth];
    });
  }, wide);
  expect(lines.filter(([, n, over]) => n > 2 || over > 0)).toEqual([]);
  expect(errors).toEqual([]);
});
