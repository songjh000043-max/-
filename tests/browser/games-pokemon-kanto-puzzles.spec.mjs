/** Kanto: the six puzzles in the way of the story — solved by hand for nothing, skipped for 3 P, kept over a reload, and readable without eyes. */
import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import {
  actPuzzle, brailleLetter, brailleOf, cansBeside, DIRS, dotsKo, isPuzzleSolved, normalizeKantoPuzzle, practiceOf, puzzleOf, PUZZLES, resetPuzzle, roomPads,
  skipPuzzle, spinSpot, towerView, UNDO_MAX,
} from '../../public/v2/games/pokemon/engine/kanto_puzzle.mjs';
import { payThenDo } from '../../public/v2/games/pokemon/engine/points.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { PUZZLE_CSS } from '../../public/v2/games/pokemon/ui/dungeon_puzzle_style.mjs';
import { expectNoOverflow, gameData, openGame, patchState, readState } from './games-kit.mjs';

const { puzzles } = gameData('kanto_facilities');
const db = {
  region: gameData('regions').find((r) => r.id === 'kanto'), rules: { ...gameData('rules'), ...gameData('kanto_rules') }, items: gameData('items'),
  story: gameData('kanto_story'), world: gameData('kanto_world'), facilities: gameData('kanto_facilities'),
};
const save = (over = {}) => Object.assign(createEmptyRegionState('kanto'), { started: true, badges: db.rules.badges.map((b) => b.id), hms: ['cut', 'strength'] }, over);
const reopen = (rs) => normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'kanto');
const seq = (...values) => { let i = 0; return () => values[Math.min(i++, values.length - 1)]; };
const boardOf = (rs, id) => rs.kantoPuzzle.boards[id];
/** Plays `moves` one after another on `rs`; every one of them has to do something. The save is closed and opened again after each. */
function play(id, moves, start = save()) {
  let rs = start;
  let last = null;
  moves.forEach((move, i) => {
    last = actPuzzle(db, rs, id, typeof move === 'function' ? move(rs) : move);
    expect(last.ok, `${id} ${i + 1}번째 ${JSON.stringify(move)}: ${last.textKo}`).toBe(true);
    rs = reopen(rs);
  });
  return { rs, last };
}
const LETTER = { U: 'up', D: 'down', L: 'left', R: 'right' };
const SPIN = 'DDDDLLLULLULLUU'; // the way down the first floor, without a single arrow
/** Steps and pushes of the player that bring all seven boulders home, as they were found by a search. */
const ROCKS = 'ULLUUUURRDDLURURRDDDDLLLLUUUDRRRUDLLLDDRRRRUUULLUUUUUUDLLDDRDRUUDLLUURURRDLLLRRRRDDLDLUUDLLUURRRRDDLDLDDLUURULDDDRRUULUR';

/** The shortest way through the arrows, one step at a time. */
function walkSpin() {
  const keyOf = (rs) => JSON.stringify(spinSpot(puzzles.hideout_spin, boardOf(rs, 'hideout_spin')).at.concat(boardOf(rs, 'hideout_spin').floor));
  const start = save();
  puzzleOf(start, 'hideout_spin');
  const seen = new Set([keyOf(start)]);
  const queue = [[start, []]];
  for (const [rs, way] of queue) {
    for (const dir of Object.keys(DIRS)) {
      const next = { ...rs, kantoPuzzle: normalizeKantoPuzzle(rs.kantoPuzzle) };
      const res = actPuzzle(db, next, 'hideout_spin', { dir, one: true });
      if (res.solved) return [...way, dir];
      if (!res.ok || seen.has(keyOf(next))) continue;
      seen.add(keyOf(next));
      queue.push([next, [...way, dir]]);
    }
  }
  return null;
}

test('자료: 여섯 퍼즐의 스테이지·마을·열쇠가 실제로 있고, 건너뛰기는 3 P, 글은 56자 안이다', () => {
  const stages = new Set(db.story.stages.map((s) => s.id));
  expect(Object.keys(puzzles).filter((k) => k !== 'skipCost')).toEqual([...PUZZLES]);
  expect(puzzles.skipCost).toBe(3);
  for (const id of PUZZLES) {
    const p = puzzles[id];
    expect(p.stages.filter((s) => !stages.has(s)), id).toEqual([]);
    expect(p.town === null || db.world.towns.some((t) => t.id === p.town), id).toBe(true);
    expect(db.facilities.gates[p.gate], id).toBeTruthy();
    for (const text of Object.values(p.lines).flat()) expect(text.length, text).toBeLessThanOrEqual(56);
  }
  expect(puzzles.hideout_spin.floors.map((f) => [f.id, f.rows[0].length, f.rows.length])).toEqual([['B2F', 32, 22], ['B3F', 22, 27]]);
  expect(puzzles.silph_warp.warps).toHaveLength(17);
  expect(Object.values(puzzles.silph_warp.doors).flat()).toHaveLength(20);
  expect(puzzles.saffron_warp.pads).toHaveLength(15);
});

test('쓰레기통: 둘째 스위치는 언제나 옆 통이고, 틀리면 둘 다 새로 숨는다. 뽑은 자리는 새로고침해도 같다', () => {
  for (let first = 0; first < 15; first += 1) {
    for (const r of [0, 0.4, 0.999]) {
      const rs = save();
      const b = puzzleOf(rs, 'vermilion_trash', seq((first + 0.5) / 15, r));
      expect(b.first).toBe(first);
      expect(cansBeside(first)).toContain(b.second);
      expect(puzzleOf(reopen(rs), 'vermilion_trash')).toEqual(b);
    }
  }
  expect(cansBeside(4).sort((a, b) => a - b)).toEqual([3, 9]); // the end of a row is not beside the start of the next one
  const rs = save();
  puzzleOf(rs, 'vermilion_trash', seq(0, 0));
  expect(actPuzzle(db, rs, 'vermilion_trash', { can: 9 })).toMatchObject({ ok: true, solved: false, textKo: puzzles.vermilion_trash.lines.miss });
  expect(actPuzzle(db, rs, 'vermilion_trash', { can: 0 }).state.firstOpen).toBe(true);
  expect(actPuzzle(db, rs, 'vermilion_trash', { can: 14 }, seq(0.5, 0)).textKo).toBe(puzzles.vermilion_trash.lines.relock);
  expect(boardOf(rs, 'vermilion_trash')).toEqual({ first: 7, second: 2, firstOpen: false });
  const end = play('vermilion_trash', [{ can: 7 }, { can: 2 }], rs);
  expect([end.last.solved, isPuzzleSolved(end.rs, 'vermilion_trash'), end.rs.kantoPuzzle.boards]).toEqual([true, true, {}]);
});

test('화살표 바닥: 첫 층은 화살표 없이 15걸음, 두 층은 모두 74걸음이 가장 짧다. 성큼 걷기는 길이 갈리는 데서 멈춘다', () => {
  const walk = play('hideout_spin', [...SPIN].map((c) => ({ dir: LETTER[c], one: true })));
  expect(boardOf(walk.rs, 'hideout_spin')).toEqual({ floor: 1, at: null });
  const way = walkSpin();
  expect(way).toHaveLength(74);
  expect(play('hideout_spin', way.map((dir) => ({ dir, one: true }))).last).toMatchObject({ solved: true, textKo: puzzles.hideout_spin.lines.done });
  const rs = save();
  expect(actPuzzle(db, rs, 'hideout_spin', { dir: 'right' })).toMatchObject({ ok: false, textKo: puzzles.hideout_spin.lines.wall });
  expect(actPuzzle(db, rs, 'hideout_spin', { dir: 'down' }).ok).toBe(true);
  expect(boardOf(rs, 'hideout_spin').at).toEqual([28, 4]); // two steps at once, up to where the way opens
});

test('실프주식회사: 카드키가 없으면 문이 열리지 않고, 사장실은 패널로만 닿는다', () => {
  const cfg = puzzles.silph_warp;
  const id = 'silph_warp';
  const warp = (floor, x, y) => (rs) => ({ warp: towerView(cfg, rs, boardOf(rs, id)).warps.find((w) => w.floor === floor && w.x === x && w.y === y)?.id });
  const rs = save();
  expect(actPuzzle(db, rs, id, { lift: '3F' }).ok).toBe(true);
  expect(actPuzzle(db, rs, id, { door: 1 })).toMatchObject({ ok: false, textKo: cfg.lines.locked });
  expect(towerView(cfg, rs, boardOf(rs, id)).warps.some((w) => w.x === 13)).toBe(false);
  const end = play(id, [{ lift: '5F' }, { take: true }, { lift: '3F' }, { door: 1 }, warp('3F', 13, 14), warp('7F', 5, 8)], rs);
  expect(end.last).toMatchObject({ solved: true, textKo: cfg.lines.done });
  const top = save({ bag: { 'card-key': 1 } });
  actPuzzle(db, top, id, { lift: '11F' });
  expect(towerView(cfg, top, boardOf(top, id))).toMatchObject({ hasKey: true, keyHere: false, zones: [1] });
  expect(isPuzzleSolved(top, id)).toBe(false);
});

test('실프주식회사: 패널 번호는 층마다 1부터 하나씩이고, 문을 열어 목록이 늘어도 바뀌지 않는다', () => {
  const cfg = puzzles.silph_warp;
  for (const floor of cfg.floors) {
    const ends = cfg.warps.flatMap(([fa, , , , fb], i) => [[fa, i * 2], [fb, i * 2 + 1]]).filter(([f]) => f === floor).map(([, id]) => id);
    const every = (cfg.doors[floor] || []).map((_, i) => `${floor}:${i}`);
    const listed = every.map((_, n) => every.slice(0, n)).concat([every]).flatMap((open) => [1, 2, 3, 4, 5, 6].flatMap((zone) => towerView(cfg, save(), { floor, zone, key: true, open, seen: [] }).warps));
    for (const w of listed) expect(w.no, `${floor} ${w.id}`).toBe(ends.indexOf(w.id) + 1);
    expect(new Set(listed.map((w) => w.id)).size, floor).toBe(ends.length);
  }
});

test('노랑시티 체육관: 패널 30개는 서로 오가고, 방 여덟에서 네 번이면 가운데 방이다', () => {
  const cfg = puzzles.saffron_warp;
  const pads = roomPads(cfg);
  expect(pads).toHaveLength(30);
  for (const p of pads) expect(pads.find((q) => q.id === (p.id ^ 1))).toMatchObject({ room: p.to, to: p.room });
  const to = (room) => (rs) => ({ pad: pads.find((p) => p.room === (boardOf(rs, 'saffron_warp')?.room ?? cfg.start) && p.to === room).id });
  const start = save();
  puzzleOf(start, 'saffron_warp');
  const { last } = play('saffron_warp', [9, 3, 1, 5].map(to), start);
  expect(last).toMatchObject({ solved: true });
  expect(last.state.trail).toEqual([8, 9, 3, 1]);
});

test('점자의 구멍: 풀베기를 고르고 위·왼쪽·오른쪽·아래로. 틀린 구멍은 1F로 돌아온다', () => {
  const id = 'dotted_hole';
  expect(actPuzzle(db, save({ hms: [] }), id, { word: 'cut' })).toMatchObject({ ok: false, textKo: expect.stringContaining('풀베기') });
  expect(actPuzzle(db, save({ badges: [] }), id, { word: 'cut' }).textKo).toContain('배지');
  expect(actPuzzle(db, save(), id, { word: 'surf' })).toMatchObject({ ok: false, textKo: puzzles[id].lines.wrong });
  const lost = play(id, [{ word: 'cut' }, { hole: 'center' }, { hole: 'up' }, { hole: 'down' }]);
  expect(boardOf(lost.rs, id)).toEqual({ depth: 1 });
  expect(play(id, ['center', 'up', 'left', 'right', 'down'].map((hole) => ({ hole })), lost.rs).last.solved).toBe(true);
});

test('점자: 표와 벽의 글이 같은 점을 쓰고, 읽어 주는 말에는 점 번호가 있다', () => {
  expect(dotsKo([4, 6])).toBe('점 4와 6');
  expect(brailleOf('위')).toEqual([[1, 3, 4], [1, 2, 3, 5]]);
  expect(brailleOf('풀베기').map(dotsKo)).toEqual(['점 1과 4와 5', '점 1과 3과 4', '점 2', '점 4와 5', '점 1과 3과 4와 5', '점 4', '점 1과 3과 5']);
  expect(brailleOf('두 개').filter((c) => !c.length)).toHaveLength(1);
  const cfg = puzzles.dotted_hole;
  const part = { 초성: 'first', 모음: 'vowel', 받침: 'last' };
  for (const [title, letters] of cfg.table) for (const ko of letters) expect(brailleLetter(part[title], ko).length, `${title} ${ko}`).toBeGreaterThan(0);
  for (const line of [cfg.sign, ...cfg.signs, ...cfg.passages.flatMap((p) => p.lines)]) expect(brailleOf(line).flat().every((n) => n >= 1 && n <= 6), line).toBe(true);
  expect(cfg.passages.map((p) => p.lines.length)).toEqual([8, 14]);
});

test('바위 일곱 개: 실제로 풀리고, 되돌리기는 30수까지 바위와 사람을 함께 되돌린다', () => {
  const id = 'tanoby_key';
  expect(actPuzzle(db, save({ hms: [] }), id, { dir: 'up' })).toMatchObject({ ok: false, textKo: expect.stringContaining('괴력이 필요해요') });
  const { last } = play(id, [...ROCKS].map((c) => ({ dir: LETTER[c] })));
  expect(last).toMatchObject({ solved: true, textKo: puzzles[id].lines.done });
  expect(last.state.past.length).toBe(UNDO_MAX);
  const rs = save();
  puzzleOf(rs, id);
  expect(actPuzzle(db, rs, id, { rock: 0, dir: 'left' })).toMatchObject({ ok: false }); // another boulder stands in the way
  expect(actPuzzle(db, rs, id, { rock: 3, dir: 'left' }).ok).toBe(true);
  expect(boardOf(rs, id).at).toEqual([6, 10]);
  expect(actPuzzle(db, rs, id, { undo: true }).ok).toBe(true);
  expect(boardOf(rs, id)).toEqual({ at: puzzles[id].start, rocks: puzzles[id].rocks, past: [] });
  expect(actPuzzle(db, rs, id, { undo: true }).ok).toBe(false);
});

test('건너뛰기: 3 P 한 번, 두 번은 0 P로 거절. 풀든 건너뛰든 같고, 연습은 저장에 남지 않는다', async () => {
  const wallet = (left) => ({ points: { balance: () => left, spend: (n) => { if (n > left) return false; left -= n; return true; } } });
  const deed = (id) => ({ cost: puzzles.skipCost, reasonKo: '퍼즐', whatKo: '퍼즐을 건너뛰려면', run: (r) => skipPuzzle(r, id) });
  for (const id of PUZZLES) {
    const rs = save();
    puzzleOf(rs, id);
    const poor = wallet(2);
    expect(await payThenDo(rs, poor, deed(id)), id).toMatchObject({ ok: false, unpaid: true });
    expect([isPuzzleSolved(rs, id), poor.points.balance()], id).toEqual([false, 2]);
    const api = wallet(10);
    expect((await payThenDo(rs, api, deed(id))).ok, id).toBe(true);
    expect((await payThenDo(rs, api, deed(id))).ok, id).toBe(false);
    expect(api.points.balance(), id).toBe(7);
    expect(reopen(rs).kantoPuzzle, id).toEqual({ boards: {}, solved: [id], skipped: [id] });
    expect(actPuzzle(db, rs, id, {}).ok, id).toBe(false);
    const practice = practiceOf(rs);
    puzzleOf(practice, id);
    expect([isPuzzleSolved(practice, id), rs.kantoPuzzle.boards], id).toEqual([false, {}]);
  }
});

test('저장: 깨진 값은 버리고 두 번 돌려도 같다. 처음부터는 그 퍼즐만 되돌린다', () => {
  const raw = {
    boards: { vermilion_trash: { first: 0, second: 14 }, hideout_spin: { floor: 99, at: ['x'] }, saffron_warp: { room: 3, trail: [8, 77], seen: [1] }, tanoby_key: { at: [1, 2], rocks: 'x' }, nope: {} },
    solved: ['dotted_hole', 'nope', 'dotted_hole'], skipped: ['silph_warp', 'dotted_hole'],
  };
  const once = normalizeKantoPuzzle(raw);
  expect(once).toEqual({
    boards: { hideout_spin: { floor: 0, at: null }, saffron_warp: { room: 3, trail: [8], seen: [1] }, tanoby_key: { at: null, rocks: null, past: [] } },
    solved: ['dotted_hole'], skipped: ['dotted_hole'],
  });
  expect(normalizeKantoPuzzle(once)).toEqual(once);
  for (const bad of [null, 7, [], 'x']) expect(normalizeKantoPuzzle(bad)).toEqual({ boards: {}, solved: [], skipped: [] });
  const rs = save({ kantoPuzzle: raw });
  resetPuzzle(rs, 'saffron_warp');
  expect(boardOf(rs, 'saffron_warp').room).toBeNull();
  expect(boardOf(rs, 'hideout_spin')).toEqual({ floor: 0, at: null });
  expect(resetPuzzle(rs, 'dotted_hole')).toBeNull();
});

/* ------------------------------------------------------------------ the window */

const wired = readFileSync(new URL('../../public/v2/games/pokemon/main.mjs', import.meta.url), 'utf8').includes("'dungeonPuzzle'");

test.describe('퍼즐 창', () => {
  test.skip(!wired, '퍼즐 창은 main.mjs의 FEATURES에 등록된 뒤에 열린다');

  const KEY = 'dc-game:pokemon:kanto-puzzles';
  async function open(page, { points = 10 } = {}) {
    await page.route(/\/data\/regions\.json$/, (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(gameData('regions').map((r) => (r.id === 'kanto' ? { ...r, playable: true } : r))) }));
    await openGame(page, { points, key: KEY });
  }
  const at = (page, stageId, more = {}) => patchState(page, async (whole, [stage, ids, badges, over]) => {
    const { createEmptyRegionState } = await import('/v2/games/pokemon/engine/state.mjs');
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    whole.currentRegion = 'kanto';
    whole.regions.kanto = {
      ...createEmptyRegionState('kanto'), started: true, playerName: '레드', starterKey: '1', starterSlug: 'bulbasaur', stageId: stage, badges, hms: ['cut', 'strength'],
      completedStages: ids, championCleared: true, party: [createMon(window.__pkDebug.getDb(), '1', 70, { shiny: false })], ...over,
    };
  }, [stageId, db.story.stages.map((s) => s.id).filter((id) => id !== stageId), db.rules.badges.map((b) => b.id), more]);
  const state = async (page) => (await readState(page)).regions.kanto.kantoPuzzle;
  const show = async (page) => { await page.locator('.pk-puzzle-open').click(); await expect(page.locator('.pk-dp')).toBeVisible(); };
  const STAGE = { vermilion_trash: 'kt05_vermilion_gym', hideout_spin: 'kt07_rocket_hideout', silph_warp: 'kt09_silph_co', saffron_warp: 'kt09_saffron_gym', dotted_hole: 'kpg_dotted_hole', tanoby_key: 'kpg_tanoby_key' };

  test('여섯 창 모두 무대 단추로 열리고, 320·420px에서 넘치지 않으며, Escape와 ×로 닫힌다', async ({ page }) => {
    test.setTimeout(120000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await open(page);
    for (const width of [420, 320]) {
      await page.setViewportSize({ width, height: 800 });
      for (const id of PUZZLES) {
        await at(page, STAGE[id]);
        await show(page);
        await expect(page.locator(`[data-pk-puzzle="${id}"]`)).toBeVisible();
        await expectNoOverflow(page);
        expect(await page.locator('.pk-dp .pk-modal-body').evaluate((n) => n.scrollWidth - n.clientWidth), `${id} ${width}`).toBeLessThanOrEqual(0);
        if (width === 320) await page.keyboard.press('Escape');
        else await page.locator('[data-pk-close]').click();
        await expect(page.locator('.pk-dp')).toHaveCount(0);
      }
    }
    expect(errors).toEqual([]);
  });

  test('워프: 실프 패널은 좌표 없이 번호로, 체육관은 지금 방을 말하고 패널을 누르는 자리가 이웃과 겹치지 않는다', async ({ page }) => {
    await open(page);
    await page.setViewportSize({ width: 320, height: 800 });
    await at(page, STAGE.silph_warp);
    await show(page);
    await page.locator('[data-pk-lift="5F"]').click();
    await expect(page.locator('[data-pk-lift="5F"]')).toHaveAttribute('aria-current', 'true'); // 1F has no panel
    const names = await page.locator('[data-pk-warp] strong').allTextContents();
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) expect(name).toMatch(/^워프 패널 \d+$/);
    await page.keyboard.press('Escape');
    await at(page, STAGE.saffron_warp);
    await show(page);
    await expect(page.locator('.pk-dp-info').first()).toHaveText('지금 8번 방');
    const read = () => page.locator('.pk-dp-rooms').evaluate((root) => {
      const hit = [...root.querySelectorAll('.is-here > button')].map((b) => {
        b.scrollIntoView({ block: 'center' }); // the last rooms lie below the edge of a small screen
        const r = b.getBoundingClientRect();
        const on = (x, y) => document.elementFromPoint(x, y) === b;
        return { square: Math.abs(r.width - r.height) < 1, wide: [[r.left - 1, r.top + 9], [r.right + 1, r.top + 9], [r.left + 9, r.top - 1], [r.left + 9, r.bottom + 1]].every(([x, y]) => on(x, y)) };
      });
      const plates = [...root.querySelectorAll('.pk-dp-room > b')].map((b) => [b.textContent, getComputedStyle(b).backgroundColor === getComputedStyle(b.parentElement).backgroundColor]);
      return { hit, plates };
    });
    const rooms = ['1', '2', '3', '4', '관장', '6', '7', '8', '9'];
    const first = await read();
    expect(first.hit).toEqual([{ square: true, wide: true }]); // the way in has one panel
    expect(first.plates).toEqual(rooms.filter((text) => text !== '8').map((text) => [text, true]));
    // The next room has several, side by side: each takes a press beyond its border, and none takes its neighbour's.
    await page.locator('.is-here > button').first().click();
    await expect(page.locator('.pk-dp-info').first()).toHaveText(/^지금 \d번 방\s· 지나온 길 8 → \d$/);
    const now = (await page.locator('.pk-dp-info').first().textContent()).match(/\d/)[0];
    const next = await read();
    expect(next.hit.length).toBeGreaterThan(1);
    expect(next.hit.every((b) => b.square && b.wide), JSON.stringify(next.hit)).toBe(true);
    expect(next.plates).toEqual(rooms.filter((text) => text !== now).map((text) => [text, true]));
    if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/kanto-warp-rooms-320.png` });
  });

  test('쓰레기통을 눌러 풀면 0 P, 새로고침해도 풀린 채이고, 다시 풀어 보기는 연습이다', async ({ page }) => {
    await open(page);
    await at(page, STAGE.vermilion_trash);
    await show(page);
    const { first, second } = (await state(page)).boards.vermilion_trash;
    await expect(page.locator('[data-pk-can="7"]')).toHaveAttribute('aria-label', /^2행 3열 쓰레기통/);
    await page.locator(`[data-pk-can="${first}"]`).click();
    await expect(page.locator(`[data-pk-can="${second}"]`)).toHaveAttribute('aria-label', /첫 번째 스위치 옆/);
    await page.locator(`[data-pk-can="${second}"]`).click();
    await expect(page.locator('[data-pk-puzzle-say]')).toContainText('완전히 열렸다');
    expect(await state(page)).toEqual({ boards: {}, solved: ['vermilion_trash'], skipped: [] });
    await page.locator('button[data-pk-puzzle="again"]').click();
    await page.locator('[data-pk-can="0"]').click();
    expect((await state(page)).boards).toEqual({});
    await page.evaluate(() => window.__pkDebug.saveNow());
    await open(page);
    expect((await state(page)).solved).toEqual(['vermilion_trash']);
    await expect(page.locator('.pk-puzzle-open')).toHaveCount(0);
  });

  test('바위는 조금 빗나가게 눌러도 가장 가까운 것이 골라지고, 먼 바닥은 아무것도 고르지 않는다', async ({ page }) => {
    await open(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await at(page, STAGE.tanoby_key);
    await show(page);
    const board = page.locator('.pk-dp-rocks');
    await board.scrollIntoViewIfNeeded();
    // Each boulder is one tile, not as high as the buttons of the site.
    expect(await board.locator('[data-pk-rock]').evaluateAll((all) => all.filter((n) => n.offsetWidth !== n.offsetHeight).length)).toBe(0);
    // A spot of the floor beside a boulder, and one that is far from all of them.
    const spots = await board.evaluate((root) => {
      const rocks = [...root.querySelectorAll('[data-pk-rock]')].map((n) => { const r = n.getBoundingClientRect(); return { no: n.dataset.pkRock, x: r.left + r.width / 2, y: r.top + r.height / 2, half: r.width / 2 }; });
      const far = (p) => Math.min(...rocks.map((r) => Math.hypot(r.x - p.x, r.y - p.y)));
      const floor = (p) => document.elementFromPoint(p.x, p.y)?.matches('.pk-dp-tile:not(.is-rock)');
      const beside = rocks.flatMap((r) => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => ({ no: r.no, x: r.x + dx * (r.half + 3), y: r.y + dy * (r.half + 3) }))).find(floor);
      const away = [...root.querySelectorAll('.pk-dp-tile:not(.is-rock)')].map((n) => { const r = n.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }).find((p) => far(p) > 30 && floor(p));
      return { beside, away };
    });
    const picked = page.locator('[data-pk-rock][aria-pressed="true"]');
    await page.mouse.click(spots.away.x, spots.away.y);
    await expect(picked).toHaveCount(0);
    await page.mouse.click(spots.beside.x, spots.beside.y);
    await expect(picked).toHaveAttribute('data-pk-rock', spots.beside.no);
    // Beside the chosen one again: it stays chosen. On the boulder itself: it is let go.
    await page.mouse.click(spots.beside.x, spots.beside.y);
    await expect(picked).toHaveAttribute('data-pk-rock', spots.beside.no);
    await picked.click();
    await expect(picked).toHaveCount(0);
  });

  test('낮고 넓은 창(1180×600): 바위 방 옆에 방향 단추가 서서, 풀기 전에도 푼 뒤에도 모두 한 화면에 있다', async ({ page }) => {
    await open(page);
    await page.setViewportSize({ width: 1180, height: 600 });
    // One push before the last boulder is home.
    const { rs } = play('tanoby_key', [...ROCKS].slice(0, -1).map((c) => ({ dir: LETTER[c] })));
    await at(page, STAGE.tanoby_key, { kantoPuzzle: rs.kantoPuzzle });
    await show(page);
    const board = page.locator('.pk-dp-rocks');
    const whole = async (label) => {
      expect(await board.evaluate((n) => {
        const r = n.getBoundingClientRect();
        const body = n.closest('.pk-modal-body').getBoundingClientRect();
        const square = [...n.querySelectorAll('.pk-dp-tile')].every((t) => t.offsetWidth === t.offsetHeight && t.offsetWidth >= 24);
        return { square, inside: r.top >= body.top - 0.5 && r.bottom <= body.bottom + 0.5 && r.left >= body.left - 0.5 && r.right <= body.right + 0.5, cut: n.scrollWidth - n.clientWidth };
      }), label).toEqual({ square: true, inside: true, cut: 0 });
    };
    await whole('풀기 전');
    const pad = page.locator('.pk-dp-pad > button');
    await expect(pad).toHaveCount(4);
    for (const node of [...await pad.all(), page.locator('.pk-dp-info'), page.locator('[data-pk-undo]'), page.locator('button[data-pk-puzzle="reset"]')]) await expect(node).toBeInViewport({ ratio: 1 });
    const [room, up] = [await board.boundingBox(), await page.locator('[data-pk-dir="up"]').boundingBox()];
    expect(up.x).toBeGreaterThanOrEqual(room.x + room.width);
    expect(Math.min(up.width, up.height)).toBeGreaterThanOrEqual(48);
    if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/kanto-rocks-1180x600.png` });
    await page.locator(`[data-pk-dir="${LETTER[ROCKS.at(-1)]}"]`).click();
    await expect(page.locator('button[data-pk-puzzle="again"]')).toBeInViewport({ ratio: 1 });
    await expect(pad).toHaveCount(0);
    await whole('푼 뒤');
    await expect(page.locator('.pk-dp-info')).toHaveText('들어맞은 바위 7/7'); // nothing is left to choose or to walk
  });

  test('화살표 바닥: 넓은 창에서는 두 층 모두 층 전체와 나, 방향 단추, 아래 단추가 스크롤 없이 한 화면에 있다', async ({ page }) => {
    await open(page);
    for (const [width, height] of [[1180, 600], [1180, 790], [620, 600]]) {
      await page.setViewportSize({ width, height });
      for (const floor of [0, 1]) {
        const label = `${puzzles.hideout_spin.floors[floor].id} ${width}×${height}`;
        await at(page, STAGE.hideout_spin, { kantoPuzzle: { boards: { hideout_spin: { floor, at: null } } } });
        await show(page);
        await expect(page.locator('.pk-dp-info'), label).toContainText(puzzles.hideout_spin.floors[floor].id);
        const board = page.locator('.pk-dp-floor');
        const seen = await board.evaluate((n) => {
          const body = n.closest('.pk-modal-body');
          const [cols, rows] = ['--cols', '--rows'].map((name) => Number(n.style.getPropertyValue(name)));
          return { cell: [n.clientWidth / cols, n.clientHeight / rows], dots: [n.width / cols, n.height / rows], ratio: devicePixelRatio, more: body.scrollHeight - body.clientHeight, cut: body.scrollWidth - body.clientWidth };
        });
        expect(seen.cell[0], label).toBe(seen.cell[1]);
        expect(Number.isInteger(seen.cell[0]) && seen.cell[0] >= 11, `${label} ${seen.cell[0]}`).toBe(true);
        expect(seen.dots, `${label}: drawn dot for dot`).toEqual(seen.cell.map((v) => v * seen.ratio));
        expect([seen.more, seen.cut], label).toEqual([0, 0]);
        const pad = page.locator('.pk-dp-pad > button');
        await expect(pad).toHaveCount(4);
        for (const node of [board, ...await pad.all(), page.locator('[data-pk-stride]'), ...await page.locator('.pk-dp-acts > button').all()]) await expect(node, label).toBeInViewport({ ratio: 1 });
        const [room, left] = [await board.boundingBox(), await page.locator('[data-pk-dir="left"]').boundingBox()];
        expect(left.x, label).toBeGreaterThanOrEqual(room.x + room.width);
        if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/kanto-spin${floor}-${width}x${height}.png` });
        await page.keyboard.press('Escape');
        await expect(page.locator('.pk-dp')).toHaveCount(0);
      }
    }
  });

  test('바위의 숫자와 ✓는 밝은 쪽에서도 어두운 쪽에서도 읽힌다 (4.5:1 이상)', () => {
    const light = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
    const ink = PUZZLE_CSS.match(/\.pk-dp-tile > b \{[^}]*color: (#\w{6})/)[1];
    const sides = [...PUZZLE_CSS.matchAll(/is-rock::before \{[^}]*linear-gradient\(135deg, (#\w{6}) 40%, (#\w{6}) 40%\)/g)].flatMap((m) => [m[1], m[2]]);
    expect(sides).toHaveLength(4);
    for (const side of sides) expect((light(side) + 0.05) / (light(ink) + 0.05), side).toBeGreaterThanOrEqual(4.5);
  });

  test('건너뛰기는 묻고 나서 3 P. 모자라면 단추가 꺼지고 이유를 말한다', async ({ page }) => {
    await open(page, { points: 4 });
    await at(page, STAGE.hideout_spin);
    await show(page);
    await page.keyboard.press('ArrowDown');
    await expect.poll(async () => (await state(page)).boards.hideout_spin.at).not.toBeNull();
    await page.locator('button[data-pk-puzzle="skip"]').click();
    await page.locator('[data-pk-puzzle-skip="yes"]').click();
    await expect.poll(async () => (await state(page)).skipped).toEqual(['hideout_spin']);
    await at(page, STAGE.tanoby_key);
    await show(page);
    await expect(page.locator('button[data-pk-puzzle="skip"]')).toBeDisabled();
    await expect(page.locator('button[data-pk-puzzle="skip"]')).toContainText('모자라요');
  });

  test('점자 창: 벽의 점자는 점 번호만, 표는 글자와 점 번호를 읽어 준다', async ({ page }) => {
    await open(page);
    await at(page, STAGE.dotted_hole);
    await show(page);
    const sign = page.locator('.pk-dp-sign').first().locator('[role="img"]');
    expect(await sign.evaluateAll((list) => list.map((n) => n.getAttribute('aria-label')))).toEqual(brailleOf('풀베기').map(dotsKo));
    await expect(page.locator('.pk-dp-letters [aria-label="점자 ㅈ, 점 4와 6"]').first()).toBeVisible();
    await page.locator('.pk-dp-table > summary').first().click();
    await expect(page.locator('.pk-dp-letters').first()).toBeHidden();
    await page.locator('[data-pk-word="cut"]').click();
    await page.locator('[data-pk-hole="center"]').click();
    for (const hole of ['up', 'left', 'right', 'down']) await page.locator(`[data-pk-hole="${hole}"]`).click();
    await expect(page.locator('[data-pk-puzzle-say]')).toContainText('사파이어');
  });
});
