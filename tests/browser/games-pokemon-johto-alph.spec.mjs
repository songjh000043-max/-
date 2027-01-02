/** Johto: the Ruins of Alph — tablets, letters, hidden rooms, notebook, fossils, and the window played by hand. */
import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import {
  alphOf, boardOf, drawLetter, homeCell, isSolved, labNews, makeBoard, marksAwake, meetUnown, movePiece, normalizeAlphRuins, normalizeBoard, noteLetters,
  openLetters, openSecret, roomLock, skipPuzzle, smashRock, solveRoom, takeNews, takeSecretItem, turnPiece,
} from '../../public/v2/games/pokemon/engine/alph_ruins.mjs';
import { FOSSIL_SPECIES, restoreFossil } from '../../public/v2/games/pokemon/engine/story.mjs';
import { gateOpen } from '../../public/v2/games/pokemon/engine/town_services.mjs';
import { expectNoOverflow, gameData, openGame, patchState, readState } from './games-kit.mjs';

const pokedex = gameData('pokedex');
Object.setPrototypeOf(pokedex.species, pokedex.trainerSpecies || Object.prototype);
const data = gameData('johto_facilities');
const db = {
  pokedex, ...Object.fromEntries(['moves', 'abilities', 'items'].map((name) => [name, gameData(name)])),
  region: gameData('regions').find((r) => r.id === 'johto'), rules: { ...gameData('rules'), ...gameData('johto_rules') },
  story: gameData('johto_story'), world: gameData('johto_world'), facilities: data,
};
const done = (until) => { const ids = db.story.stages.map((s) => s.id); return ids.slice(0, ids.indexOf(until) + 1); };
/** A save standing at `stageId`, everything up to `until` behind it. */
function saveAt(stageId, { until = stageId.startsWith('jrt_') ? 'jh04_goldenrod_city' : stageId, party = [['157', 40]], ...more } = {}) {
  const rs = createEmptyRegionState('johto');
  return Object.assign(rs, {
    started: true, playerName: '금선', playerGender: 'female', stageId, completedStages: [...new Set([...done(until), stageId])], money: 50000,
    party: party.map(([key, level, opts]) => createMon(db, key, level, opts)),
    badges: ['zephyr', 'hive', 'plain'], stageProgress: { dialogueIdx: 99, afterDialogueIdx: 99, wildWins: 99, trainerIdx: 99, bossDone: true },
  }, more);
}
const seq = (...values) => { let i = 0; return () => values[Math.min(i++, values.length - 1)]; };

/** Opens the game in Johto on the save `rs`, which is not open for everybody yet: an app that is opened again would go back to the first region. */
async function openJohto(page, rs, { points = 500, key = 'dc-game:pokemon:johto-facilities' } = {}) {
  await page.route(/\/data\/regions\.json$/, (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(gameData('regions').map((r) => (r.id === 'johto' ? { ...r, playable: true } : r))) }));
  await openGame(page, { points, key });
  await patchState(page, (save, region) => { save.currentRegion = 'johto'; save.regions.johto = region; }, rs);
}
/** A place of the board: a button of its own, or an entry of the group that holds it (`마을 시설`, `근처 시설`). */
const place = (page, id) => page.locator(`[data-pk-facility="${id}"], [data-pk-hub-holds~="${id}"]`);
async function openPlace(page, id) {
  await place(page, id).first().click();
  const entry = page.locator(`.pk-hub-menu [data-pk-facility="${id}"]`);
  if (await entry.count()) await entry.click();
}
const region = async (page) => (await readState(page)).regions.johto;

const cfg = data.alphRuins;
const RUINS = 'jrt_ruins_of_alph';
const room = (id) => cfg.rooms.find((r) => r.id === id);
/** Puts every piece where it belongs, by the moves a player has. */
function solveByHand(board) {
  const spare = () => board.cells.findIndex((c, i) => c == null && ![...Array(16).keys()].some((n) => homeCell(n) === i));
  for (let n = 0; n < 16; n += 1) {
    if (board.fixed.includes(n)) continue;
    const home = homeCell(n);
    if (board.cells[home] !== n) {
      if (board.cells[home] != null) movePiece(board, home, spare());
      movePiece(board, board.cells.indexOf(n), home);
    }
    while (board.turns[n]) turnPiece(board, n);
  }
}

/** `make` with every roll of `Math.random` at `value`. */
function rolled(value, make) {
  const real = Math.random;
  Math.random = () => value;
  try { return make(); } finally { Math.random = real; }
}
test('빛나는부적: 안농과 바위에서 나온 포켓몬도 세 배 잘 빛난다', () => {
  const at = (bag) => { const rs = saveAt(RUINS); rs.bag = bag; rs.hms = db.rules.hms.map((h) => h.id); rs.alphRuins = { ...alphOf(rs), solved: cfg.rooms.map((r) => r.id) }; return rs; };
  const stage = db.story.stages.find((s) => s.id === RUINS) || db.world.towns?.find((t) => t.id === RUINS);
  const makes = {
    unown: (rs) => meetUnown(db, cfg, rs, { rng: () => 0 }).wildMon,
    rock: (rs) => smashRock(db, cfg, rs, stage, () => 0).mon,
  };
  for (const [kind, make] of Object.entries(makes)) {
    const shiny = (bag, n) => rolled(n / 4096, () => make(at(bag))).shiny;
    expect([shiny({}, 0.9), shiny({}, 1), shiny({ 'shiny-charm': 1 }, 2.9), shiny({ 'shiny-charm': 1 }, 3)], kind).toEqual([true, false, true, false]);
  }
});

/* ------------------------------------------------------------------ tablet */

test('석판: 16조각이 6×6판에 한 번씩, 넷은 제자리에 붙고, 어떤 판도 손으로 풀린다', () => {
  for (let i = 0; i < 200; i += 1) {
    const b = makeBoard();
    expect(b.cells.filter((c) => c != null).sort((x, y) => x - y)).toEqual([...Array(16).keys()]);
    expect(b.fixed.every((n) => b.cells[homeCell(n)] === n && b.turns[n] === 0)).toBe(true);
    expect([b.fixed.length, isSolved(b), Boolean(normalizeBoard(b))]).toEqual([4, false, true]);
    solveByHand(b);
    expect(isSolved(b)).toBe(true);
  }
  const b = makeBoard();
  const [fixed] = b.fixed;
  const loose = b.cells.findIndex((c) => c != null && !b.fixed.includes(c));
  const empty = b.cells.indexOf(null);
  expect([movePiece(b, homeCell(fixed), empty), turnPiece(b, fixed), movePiece(b, loose, homeCell(fixed)), b.moves]).toEqual([false, false, false, 0]);
  const piece = b.cells[loose];
  const turn = b.turns[piece];
  expect([movePiece(b, loose, empty), turnPiece(b, piece), b.cells[empty], b.turns[piece], b.moves]).toEqual([true, true, piece, (turn + 1) % 4, 2]);
});

test('저장: 풀던 판과 기록이 남고, 깨진 판은 새로 나눈다', () => {
  const rs = saveAt(RUINS);
  const b = boardOf(rs, 'kabuto');
  const loose = b.cells.findIndex((c) => c != null && !b.fixed.includes(c));
  movePiece(b, loose, b.cells.indexOf(null));
  const back = normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'johto');
  expect(boardOf(back, 'kabuto')).toEqual(b);
  expect(normalizeAlphRuins({ boards: { kabuto: { cells: [1], turns: [], fixed: [] } }, solved: ['x', 3, 'x'], skipped: ['y'], pages: 99 }))
    .toEqual({ boards: {}, solved: ['x'], skipped: [], rooms: [], letters: [], pages: 9, taken: [] });
});

/* ------------------------------------------------------------------ letters and rooms */

test('네 석실: 글자 26개를 나눠 갖고, 가는 길은 비전기술, 비밀방 도구는 열여섯 개', () => {
  expect(cfg.rooms.map((r) => [r.id, r.key, r.letters.length, r.hm])).toEqual([['kabuto', '140', 10, []], ['aerodactyl', '142', 5, ['surf']], ['omanyte', '138', 7, ['surf', 'strength']], ['hooh', '250', 4, ['surf']]]);
  expect(cfg.rooms.flatMap((r) => r.letters).sort()).toEqual(cfg.letters.slice(0, 26).map((l) => l.look).sort());
  expect(cfg.letters.slice(26).map((l) => l.look)).toEqual(['exc', 'que']);
  expect(cfg.letters.map((l) => l.look).sort()).toEqual(['', ...Object.keys(pokedex.looks['201'])].sort());
  for (const r of cfg.rooms) for (const slug of r.items) expect(db.items[slug], slug).toBeTruthy();
  const rs = saveAt(RUINS, { hms: [] });
  expect(cfg.rooms.map((r) => Boolean(roomLock(db, rs, r)))).toEqual([false, true, true, true]);
  Object.assign(rs, { hms: ['surf', 'strength'], badges: Array(8).fill('x') });
  expect(cfg.rooms.map((r) => Boolean(roomLock(db, rs, r)))).toEqual([false, false, false, false]);
});

test('안농: 푼 방의 글자만, 반은 못 잡은 글자, !와 ?는 모두 끝낸 뒤 입구에서만', () => {
  const rs = saveAt(RUINS);
  expect(meetUnown(db, cfg, rs)).toBe(null);
  boardOf(rs, 'kabuto');
  expect(solveRoom(rs, 'kabuto')).toBe(false);
  solveByHand(boardOf(rs, 'kabuto'));
  expect([solveRoom(rs, 'kabuto'), solveRoom(rs, 'kabuto')]).toEqual([true, false]);
  expect(openLetters(cfg, rs).join('')).toBe('bcdefghij');
  rs.alphRuins.letters = room('kabuto').letters.slice(0, 9);
  expect(drawLetter(cfg, rs, { rng: seq(0.49, 0.1) })).toBe('j');
  expect(drawLetter(cfg, rs, { rng: seq(0.5, 0) })).toBe('');
  const opts = meetUnown(db, cfg, rs, { rng: seq(0, 0) });
  expect([opts.wildMon.key, opts.wildMon.level, opts.wildMon.look, opts.stageId, opts.special.kind]).toEqual(['201', 5, 'j', null, 'alphRuins']);
  expect(skipPuzzle(rs, 'kabuto').ok).toBe(false);
  for (const id of ['aerodactyl', 'omanyte', 'hooh']) expect(skipPuzzle(rs, id).ok).toBe(true);
  expect([isSolved(rs.alphRuins.boards.hooh), rs.alphRuins.skipped]).toEqual([true, ['aerodactyl', 'omanyte', 'hooh']]);
  expect(openLetters(cfg, rs).length).toBe(26);
  rs.alphRuins.letters = cfg.letters.slice(0, 26).map((l) => l.look);
  rs.alphRuins.rooms = cfg.rooms.map((r) => r.id);
  rs.alphRuins.pages = 7;
  expect([marksAwake(cfg, rs), drawLetter(cfg, rs, { entrance: true })]).toEqual([false, null]);
  rs.alphRuins.pages = 8;
  expect(['exc', 'que']).toContain(drawLetter(cfg, rs, { entrance: true }));
});

test('비밀방: 로프는 쓰고, 물의돌은 남고, 플래시는 디스크도 되고, 칠색조는 리그 뒤에 파티에 있어야 한다', () => {
  const rs = saveAt(RUINS, { bag: { 'escape-rope': 1, 'water-stone': 1 } });
  const gate = (key) => gateOpen(data, rs, key);
  expect(openSecret(rs, room('kabuto'), gate).ok).toBe(false);
  for (const r of cfg.rooms) skipPuzzle(rs, r.id);
  expect(openSecret(rs, room('kabuto'), gate).ok).toBe(true);
  expect(openSecret(rs, room('omanyte'), gate).ok).toBe(true);
  expect(rs.bag).toEqual({ 'water-stone': 1 });
  expect(openSecret(rs, room('aerodactyl'), gate)).toMatchObject({ ok: false, reason: '아무 일도 일어나지 않았다...' });
  rs.bag['tm-flash'] = 1;
  expect(openSecret(rs, room('aerodactyl'), gate).ok).toBe(true);
  rs.party.push(createMon(db, '250', 45));
  expect(openSecret(rs, room('hooh'), gate).ok).toBe(false);
  rs.completedStages = done('jh12_champion_lance');
  expect(openSecret(rs, room('hooh'), gate).ok).toBe(true);
  expect([takeSecretItem(rs, room('hooh'), 'life-orb').ok, takeSecretItem(rs, room('hooh'), 'life-orb').ok, takeSecretItem(rs, room('hooh'), 'nugget').ok]).toEqual([true, false, false]);
  expect([rs.bag['life-orb'], rs.alphRuins.taken]).toEqual([1, ['hooh:life-orb']]);
});

test('안농노트: 첫 석판 뒤에 받고, 쪽마다 조건과 보상이 한 번씩', () => {
  const rs = saveAt(RUINS);
  expect(labNews(cfg, rs)).toBe(null);
  skipPuzzle(rs, 'kabuto');
  expect(takeNews(cfg, rs)).toMatchObject({ ok: true, kind: 'note' });
  expect([rs.bag['unown-report'], rs.alphRuins.pages, takeNews(cfg, rs).ok]).toEqual([1, 3, false]);
  const mons = cfg.letters.map(({ look }) => Object.assign(createMon(db, '201', 5), look ? { look } : {}));
  const own = (n) => { rs.boxes = [mons.slice(0, n)]; noteLetters(cfg, rs); };
  const got = [];
  for (const n of [2, 3, 10, 17]) {
    own(n);
    const res = takeNews(cfg, rs);
    got.push(res.ok ? [res.page.page, res.reward?.slug, res.reward?.qty] : null);
  }
  expect(got).toEqual([null, [4, 'rare-candy', 1], [5, 'heart-scale', 2], [6, 'pp-up', 1]]);
  own(28);
  expect(takeNews(cfg, rs).ok).toBe(false);
  rs.alphRuins.rooms = cfg.rooms.map((r) => r.id);
  expect([takeNews(cfg, rs), takeNews(cfg, rs), takeNews(cfg, rs)].map((r) => [r.page.page, r.reward?.slug])).toEqual([[7, 'nugget'], [8, undefined], [9, 'pp-max']]);
  expect(takeNews(cfg, rs).ok).toBe(false);
  // Letters stay written after the Pokémon was let go.
  rs.boxes = [];
  noteLetters(cfg, rs);
  expect(alphOf(rs).letters.length).toBe(28);
  expect(cfg.pages.find((p) => p.page === 8).texts[1]).toBe('DONGNYODEUREUN\nURIREUL SEOMGIGO\nCHUKBOKHARIRA');
});

test('화석: 바위에서 셋이 5%씩 나오고, 연구소에서 Lv.20으로 되살아나 미획득 다섯 종이 채워진다', () => {
  const stage = db.story.stages.find((s) => s.id === RUINS);
  const rs = saveAt(RUINS, { hms: [] });
  expect(smashRock(db, cfg, rs, stage).ok).toBe(false);
  rs.hms = ['rock-smash'];
  expect(smashRock(db, cfg, rs, stage, seq(0.1, 0, 0)).mon.key).toBe('74');
  expect([0.01, 0.06, 0.11, 0.16].map((r) => smashRock(db, cfg, rs, stage, seq(0.99, r)).item)).toEqual(['helix-fossil', 'dome-fossil', 'old-amber', undefined]);
  const keys = cfg.fossils.map(({ item }) => {
    const res = restoreFossil(db, rs, item);
    expect([res.ok, res.mon.level, rs.bag[item]]).toEqual([true, 20, undefined]);
    return res.mon.key;
  });
  expect(keys).toEqual(['138', '140', '142']);
  expect(keys).toEqual(cfg.fossils.map(({ item }) => FOSSIL_SPECIES[item]));
  // 139 and 141 grow out of them.
  expect(['138', '140'].map((k) => JSON.stringify(pokedex.species[k].evolutions || pokedex.species[k].evolvesTo).match(/"(139|141)"/)?.[1])).toEqual(['139', '141']);
});

/* ------------------------------------------------------------------ in the game */

for (const width of [1200, 390]) {
  test(`석판을 손으로 맞추고, 새로고침해도 판이 남고, 지하와 연구소로 이어진다 (${width}px)`, async ({ page }) => {
    test.setTimeout(120000);
    await page.setViewportSize({ width, height: 844 });
    const rs = saveAt(RUINS, { bag: { 'escape-rope': 1 }, hms: [] });
    await openJohto(page, rs);
    await openPlace(page, 'alph_ruins');
    const win = page.locator('[data-pk-modal="alph"]');
    await expect(win.locator('[data-pk-chamber]')).toHaveCount(4);
    await expect(win.locator('[data-pk-chamber="hooh"]')).toBeDisabled();
    await win.locator('[data-pk-chamber="kabuto"]').click();
    await expect(win.locator('[data-pk-tile]')).toHaveCount(16);
    await expect(win.locator('[data-pk-tile-cell]')).toHaveCount(36);
    await expectNoOverflow(page);
    // The tools are buttons of the kit: high enough, on one line, and readable while they are off.
    const tools = await win.locator('.pk-alph-tools > button').evaluateAll((list) => list.map((b) => {
      const css = getComputedStyle(b);
      return { id: b.dataset.pkAlph, kit: b.classList.contains('pk-pt-btn'), low: b.offsetHeight < 44, cut: b.scrollWidth > b.clientWidth, off: b.disabled, faint: css.opacity !== '1' };
    }));
    expect(tools).toEqual(['turn', 'undo', 'reset'].map((id) => ({ id, kit: true, low: false, cut: false, off: true, faint: false })));
    // A drag, then undo.
    const board = async () => (await region(page)).alphRuins.boards.kabuto;
    let b = await board();
    const n = b.cells.find((c) => c != null && !b.fixed.includes(c));
    const empty = b.cells.indexOf(null);
    await win.locator(`[data-pk-tile="${n}"]`).dragTo(win.locator(`[data-pk-tile-cell="${empty}"]`));
    expect((await board()).cells[empty]).toBe(n);
    await expect(win.locator(`[data-pk-tile="${n}"]`)).toBeFocused();
    await win.locator('[data-pk-alph="undo"]').click();
    expect((await board()).cells).toEqual(b.cells);
    // By taps: every piece but one, then the page is closed and opened again.
    const at = async (piece) => {
      b = await board();
      const tile = win.locator(`[data-pk-tile="${piece}"]`);
      const home = homeCell(piece);
      const other = b.cells[home];
      if (other != null && other !== piece) {
        const spare = b.cells.findIndex((c, i) => c == null && ![...Array(16).keys()].some((x) => homeCell(x) === i));
        await win.locator(`[data-pk-tile="${other}"]`).click();
        await win.locator(`[data-pk-tile-cell="${spare}"] button`).click();
      }
      if (await tile.getAttribute('aria-pressed') !== 'true') await tile.click();
      if (other !== piece) await win.locator(`[data-pk-tile-cell="${home}"] button`).click();
      for (let i = b.turns[piece]; i > 0 && i < 4; i += 1) await tile.click();
    };
    // The last one still has to be turned: a piece dealt right where it belongs would finish the tablet too early.
    const loose = [...Array(16).keys()].filter((x) => !b.fixed.includes(x)).sort((x, y) => (b.turns[x] > 0) - (b.turns[y] > 0));
    for (const piece of loose.slice(0, -1)) await at(piece);
    const before = await board();
    await page.evaluate(() => window.__pkDebug.saveNow());
    await openGame(page, { key: 'dc-game:pokemon:johto-facilities' });
    await openPlace(page, 'alph_ruins');
    await win.locator('[data-pk-chamber="kabuto"]').click();
    expect(await board()).toEqual(before);
    await at(loose.at(-1));
    await expect(win.locator('.pk-fx-got')).toBeVisible();
    expect((await region(page)).alphRuins.solved).toEqual(['kabuto']);
    expect((await region(page)).pointsSpent || 0).toBe(0);
    while (await win.locator('[data-pk-alph="next"]').count()) await win.locator('[data-pk-alph="next"]').click();
    // The hidden room.
    await win.locator('[data-pk-alph="wall"]').click();
    await win.locator('[data-pk-alph-take="oran-berry"]').click();
    expect((await region(page)).bag).toEqual({ 'oran-berry': 1, 'exp-share': 1 });
    await win.locator('[data-pk-close]').click();
    await win.locator('[data-pk-close]').click();
    // The laboratory hands over the notebook.
    await openPlace(page, 'alph_lab');
    await win.locator('[data-pk-alph="news"]').click();
    while (await win.locator('[data-pk-alph="next"]').count()) await win.locator('[data-pk-alph="next"]').click();
    await win.locator('[data-pk-alph="note"]').click();
    await expect(win.locator('[data-pk-unown-page="1"] [data-pk-unown]')).toHaveCount(10);
    await expectNoOverflow(page);
  });
}

test('건너뛰기는 석판 하나에 3 P, 모자라면 아무것도 바뀌지 않는다', async ({ page }) => {
  await openJohto(page, saveAt(RUINS), { points: 5 });
  const win = page.locator('[data-pk-modal="alph"]');
  await openPlace(page, 'alph_ruins');
  await win.locator('[data-pk-chamber="kabuto"]').click();
  await win.locator('[data-pk-alph="skip"]').click();
  expect((await region(page)).alphRuins.solved).toEqual([]);
  await win.locator('[data-pk-alph="skip-yes"]').click();
  await expect(win.locator('.pk-fx-got')).toBeVisible();
  expect(await region(page)).toMatchObject({ pointsSpent: 3, alphRuins: { solved: ['kabuto'], skipped: ['kabuto'] } });
  await page.evaluate(() => window.__pkDebug.saveNow());
  // The same save with a wallet that refuses.
  await page.evaluate(async () => {
    document.querySelector('.game-host').replaceWith(Object.assign(document.createElement('div'), { className: 'game-host' }));
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), {
      user: {}, toast() {}, store: { key: 'dc-game:pokemon:johto-facilities', set() {} }, points: { balance: () => 2, spend: () => false, onChange: () => () => {} },
    });
  });
  await patchState(page, (save) => { save.regions.johto.hms = ['surf']; save.regions.johto.badges = Array(8).fill('x'); });
  await openPlace(page, 'alph_ruins');
  await win.locator('[data-pk-chamber="aerodactyl"]').click();
  await win.locator('[data-pk-alph="skip"]').click();
  await win.locator('[data-pk-alph="skip-yes"]').click();
  await expect(win.locator('[data-pk-tile]')).toHaveCount(16);
  expect(await region(page)).toMatchObject({ pointsSpent: 3, alphRuins: { solved: ['kabuto'] } });
});

test('지하에서 안농을 잡으면 노트의 글자로 남고, 화석은 연구소에서 되살아난다', async ({ page }) => {
  test.setTimeout(90000);
  const rs = saveAt(RUINS, { bag: { 'master-ball': 1, 'old-amber': 1 } });
  skipPuzzle(rs, 'kabuto');
  await openJohto(page, rs);
  const win = page.locator('[data-pk-modal="alph"]');
  await openPlace(page, 'alph_ruins');
  await win.locator('[data-pk-chamber="kabuto"]').click();
  await win.locator('[data-pk-alph="meet"]').click();
  await page.locator('.pk-cmd-bag:enabled').click({ timeout: 20000 });
  const { look } = (await region(page)).activeBattle.enemySide.team[0];
  await page.getByRole('button', { name: /마스터볼/ }).first().click();
  const use = page.getByRole('button', { name: /^(던진다|사용한다|쓴다)/ });
  if (await use.count()) await use.first().click();
  await expect.poll(async () => (await region(page)).alphRuins.letters, { timeout: 20000 }).toEqual([look || '']);
  await openPlace(page, 'alph_lab');
  await win.locator('[data-pk-fossil-restore="old-amber"]').click();
  await expect(win.locator('[data-pk-fossil-done="142"]')).toBeVisible();
  expect((await region(page)).party.at(-1)).toMatchObject({ key: '142', level: 20, metLocation: '알프의 유적 연구소' });
});

test('석판 그림: 고른 조각처럼 보이는 새빨간 테두리가 없다', () => {
  for (const room of data.alphRuins.rooms) {
    const png = readFileSync(new URL(`../../public/v2/games/pokemon/assets/${room.image}`, import.meta.url));
    const at = png.indexOf('PLTE');
    expect(at, room.id).toBeGreaterThan(0);
    const colours = Array.from({ length: png.readUInt32BE(at - 4) / 3 }, (_, i) => png.toString('hex', at + 4 + i * 3, at + 7 + i * 3));
    expect(colours, room.id).not.toContain('ff0000');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)], room.id).toEqual([32, 512]);
  }
});
