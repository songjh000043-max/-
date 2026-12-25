/** 장막게임코너: 찌리리공 뒤집기(하트골드·소울실버의 규칙), 코인케이스, 경품 교환과 창. */
import { test, expect } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import * as G from '../../public/v2/games/pokemon/engine/game_corner.mjs';
import { itemSources } from '../../public/v2/games/pokemon/engine/item_sources.mjs';
import * as P from '../../public/v2/games/pokemon/engine/people.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';

/** Opens a place of the board: a button of its own, or an entry of the group that holds it (`마을 시설`, `야외 활동`). */
async function openPlace(page, id) {
  const button = page.locator(`[data-pk-facility="${id}"], [data-pk-hub-holds~="${id}"]`).first();
  await button.click();
  if (await button.getAttribute('data-pk-hub-group')) await page.locator(`.pk-hub-menu [data-pk-facility="${id}"]`).click();
}

const ROOT = new URL('../../public/v2/games/pokemon/', import.meta.url);
const json = (name) => JSON.parse(readFileSync(new URL(`data/${name}.json`, ROOT)));
const db = Object.fromEntries(['pokedex', 'moves', 'items', 'abilities', 'rules', 'world', 'story'].map((k) => [k, json({ world: 'sinnoh_world', story: 'sinnoh_story' }[k] || k)]));
const { NONE, QUIT, WON, LOST } = G.OUTCOME;
const save = (corner = {}, bag = { 'coin-case': 1 }) => Object.assign(createEmptyRegionState('sinnoh'), { bag, gameCorner: G.normalizeGameCorner(corner) });
const count = (cards, v) => [...cards].filter((c) => Number(c) === v).length;
/** Board 0: six Voltorbs, three 2s, one 3. */
const CARDS = '0231102111011011110110211';
const BOARD0 = { board: 0, cards: CARDS, flipped: 0, memo: '0'.repeat(25), quit: false };
const flipAll = (rs, want) => [...rs.gameCorner.round.cards].map((c, i) => (want(Number(c)) ? G.flipCard(rs, i) : null)).filter(Boolean);

// voltorb_flip_game.c sBoardConfigs, a string a level: Voltorbs, 2s, 3s, free a line, free in all.
const CONFIGS = [
  '63133 60322 65034 62233 64134 63133 60322 65034 62233 64134', '71323 76034 73223 70423 75134 71322 76033 73222 70422 75133',
  '82323 87034 84234 81423 86143 82322 87033 84233 81422 86133', '83343 80523 a8045 a5234 a2434 83333 80522 a8044 a5233 a2433',
  'a7145 a4334 a1534 a9045 a6245 a7144 a4333 a1533 a9044 a6244', 'a3434 a0634 a8145 a5345 a2534 a3433 a0633 a8144 a5344 a2533',
  'a7245 a4445 d1634 d9156 a6345 a7244 a4444 d1633 d9155 a6344', 'a0734 a8256 a5445 a2645 a7356 a0733 a8255 a5444 a2644 a7355',
];

test('판 80가지가 원작 표와 같고, 만든 판마다 장수·줄 합·찌리리공 수·공짜 배수 제한이 맞다', () => {
  expect(G.BOARDS.map((b) => b.map((n) => n.toString(16)).join(''))).toEqual(CONFIGS.flatMap((l) => l.split(' ')));
  for (let board = 0; board < 80; board += 1) {
    const [voltorbs, twos, threes, perLine, inAll] = G.BOARDS[board];
    for (let n = 0; n < 60; n += 1) {
      const cards = G.makeBoard(board);
      expect(cards).toMatch(/^[0-3]{25}$/);
      expect([count(cards, 0), count(cards, 2), count(cards, 3)], `${board}`).toEqual([voltorbs, twos, threes]);
      const grid = Array.from({ length: 5 }, (_, r) => [...cards.slice(r * 5, r * 5 + 5)].map(Number));
      const turned = grid.map((_, c) => grid.map((row) => row[c]));
      const { rows, cols } = G.lineCounts(cards);
      for (const [lines, got] of [[grid, rows], [turned, cols]]) {
        expect(got).toEqual(lines.map((l) => [l.reduce((a, b) => a + b), l.filter((v) => !v).length]));
      }
      // Free = a 2 or 3 whose row or column holds no Voltorb.
      const free = grid.map((row, r) => row.map((v, c) => (v > 1 && (!rows[r][1] || !cols[c][1]) ? 1 : 0)));
      const sums = [...free, ...free.map((_, c) => free.map((row) => row[c]))].map((l) => l.reduce((a, b) => a + b));
      expect(Math.max(...sums), `${board} ${cards}`).toBeLessThan(perLine);
      expect(free.flat().reduce((a, b) => a + b), `${board} ${cards}`).toBeLessThan(inAll);
    }
  }
});

test('공짜 배수가 많은 판은 버리고, 천 번 만에도 안 되면 마지막 판을 쓴다', () => {
  // Three 2s in a row without a Voltorb: board 0 allows two of them a line at most.
  expect(G.tooFree(0, '2221100111001110011111113')).toBe(true);
  expect(G.tooFree(0, CARDS)).toBe(false);
  let calls = 0;
  const cards = G.makeBoard(0, () => { calls += 1; return ((calls * 7919) % 25) / 25; });
  expect(cards).toHaveLength(25);
  expect(calls).toBeLessThan(1000 * 500);
});

test('첫 카드는 그 수만큼, 다음부터 곱하고, 찌리리공이면 0개다', () => {
  const rs = save({ coins: 100, round: BOARD0 });
  expect(G.readRound(rs)).toMatchObject({ level: 1, payout: 0, flips: 0, outcome: NONE });
  expect(G.flipCard(rs, 3)).toMatchObject({ ok: true, value: 1, payout: 1 });
  expect(G.flipCard(rs, 2)).toMatchObject({ value: 3, payout: 3 });
  expect(G.flipCard(rs, 2)).toEqual({ ok: false }); // already up
  expect(G.flipCard(rs, 1)).toMatchObject({ value: 2, payout: 6, outcome: NONE });
  expect(G.coinsOf(rs)).toBe(100);
  expect(G.flipCard(rs, 0)).toMatchObject({ value: 0, payout: 0, outcome: LOST, got: 0, keepsake: false });
  expect(G.readRound(rs)).toMatchObject({ payout: 0, flips: 3, outcome: LOST });
  expect(rs.gameCorner.history).toEqual([[0, 3, LOST]]); // the Voltorb is no card flipped
  expect(G.coinsOf(rs)).toBe(100);
  expect([G.flipCard(rs, 4), G.quitRound(rs), G.toggleMemo(rs, 4, 1)]).toEqual([{ ok: false }, { ok: false }, false]);
});

test('2와 3을 다 찾으면 클리어, 그만두면 모은 만큼, 한 장도 안 뒤집으면 그냥 끝난다', () => {
  const won = save({ round: BOARD0 });
  const res = flipAll(won, (v) => v > 1);
  expect(res.at(-1)).toMatchObject({ outcome: WON, payout: 24, got: 24 });
  expect(res.slice(0, -1).every((r) => r.outcome === NONE)).toBe(true);
  expect(won.gameCorner).toMatchObject({ coins: 24, history: [[0, 4, WON]], tm64: 0 });
  expect(G.dealRound(won)).toMatchObject({ ok: true, level: 2, gained: 1 });
  expect(G.dealRound(won)).toMatchObject({ ok: false }); // a round is on the table

  const left = save({ coins: 5, round: BOARD0 });
  G.flipCard(left, 1);
  G.flipCard(left, 2);
  expect(G.quitRound(left)).toMatchObject({ ok: true, outcome: QUIT, payout: 6, got: 6 });
  expect(left.gameCorner).toMatchObject({ coins: 11, history: [[0, 2, QUIT]] });
  const none = save({ coins: 5, round: BOARD0 });
  expect(G.quitRound(none)).toMatchObject({ ok: true, outcome: QUIT, payout: 0 });
  expect(none.gameCorner).toMatchObject({ coins: 5, history: [[0, 0, QUIT]] });
});

test('코인은 50,000개까지: 넘치면 잘리고, 가득 차면 새 판을 받지 않는다', () => {
  const rs = save({ coins: 49990, round: BOARD0 });
  expect(flipAll(rs, (v) => v > 1).at(-1)).toMatchObject({ outcome: WON, payout: 24, got: 10 });
  expect(G.coinsOf(rs)).toBe(50000);
  expect(G.dealRound(rs)).toMatchObject({ ok: false });
  expect(G.dealRound(save({}, {}))).toMatchObject({ ok: false }); // no Coin Case
  // The dearest board, all found: 7 twos and 3 threes.
  let dear = save({ history: [[70, 1, WON]] });
  G.dealRound(dear, () => 0.999); // board 79, laid from the last card on
  dear = save({ round: { ...BOARD0, board: 79, cards: '2222222333000000000011111' } });
  expect(flipAll(dear, (v) => v > 1).at(-1)).toMatchObject({ payout: 3456, outcome: WON });
});

test('레벨: 원작 CalcNextLevel을 손으로 따라간 예와 같다', () => {
  const at = (level, flips, how) => [(level - 1) * 10 + 3, flips, how];
  const cases = [
    [[], 1],
    [[at(1, 4, WON)], 2],
    [[at(1, 19, QUIT)], 1],
    [[at(3, 2, LOST)], 2],
    [[at(3, 3, LOST)], 3],
    [[at(3, 1, LOST)], 1],
    [[at(4, 5, WON)], 5],
    [[at(5, 4, QUIT)], 4],
    [[at(5, 9, QUIT)], 5],
    [[at(6, 6, WON)], 7],
    [[at(7, 7, LOST)], 7],
    [[at(7, 6, QUIT)], 6],
    [[at(7, 8, WON)], 7], // a clear at Lv.7 alone does not open Lv.8
    [[at(8, 0, QUIT)], 1],
    [[at(8, 9, LOST)], 7],
    [[at(8, 9, WON)], 8],
    [Array(5).fill(at(5, 8, QUIT)), 8], // five in a row with eight cards or more, none lost
    [[at(5, 7, QUIT), ...Array(4).fill(at(5, 8, QUIT))], 5],
    [[at(5, 9, LOST), ...Array(4).fill(at(5, 8, WON))], 6],
    [[...Array(4).fill(at(7, 9, WON)), at(4, 9, WON)], 5], // and Lv.5 or higher now
    [Array(4).fill(at(7, 9, WON)), 7],
    [[at(1, 0, LOST), ...Array(5).fill(at(6, 8, WON))], 8],
  ];
  for (const [history, level] of cases) expect(G.nextLevel(history), JSON.stringify(history)).toBe(level);
  for (const rng of [() => 0, () => 0.55, () => 0.9999]) {
    const rs = save({ history: [at(4, 5, WON)] });
    expect(G.dealRound(rs, () => rng())).toMatchObject({ level: 5, gained: 1 });
    expect(G.levelOf(rs.gameCorner.round.board)).toBe(5);
  }
  const down = save({ history: [at(5, 1, LOST)] });
  expect(G.dealRound(down)).toMatchObject({ level: 1, gained: -4 });
});

test('메모: 카드마다 네 표시를 함께 적고, 뒤집으면 지워진다', () => {
  const rs = save({ round: BOARD0 });
  for (const m of [0, 1, 2, 3]) expect(G.toggleMemo(rs, 1, m)).toBe(true);
  expect(G.readRound(rs).cards[1].memo).toBe(15);
  G.toggleMemo(rs, 1, 2);
  expect(rs.gameCorner.round.memo[1]).toBe('b');
  expect(G.toggleMemo(rs, 1, 4)).toBe(false);
  expect(G.readRound(normalizeRegionState(structuredClone(rs))).cards[1].memo).toBe(11);
  G.flipCard(rs, 1);
  expect(G.readRound(rs).cards[1]).toEqual({ value: 2, up: true, memo: 0 });
  expect(G.toggleMemo(rs, 1, 0)).toBe(false);
});

test('저장: 옛 저장과 깨진 값도 열리고, 언제나 새 객체다', () => {
  const empty = { coins: 0, history: [], round: null, tm64: 0 };
  for (const raw of [undefined, null, 3, [], 'x', { coins: 'a', history: 5, round: [], tm64: 9 }]) expect(G.normalizeGameCorner(raw)).toEqual(empty);
  const old = createEmptyRegionState('sinnoh');
  delete old.gameCorner;
  expect(normalizeRegionState(old).gameCorner).toEqual(empty);
  expect(G.normalizeGameCorner({ coins: 70000.5 }).coins).toBe(50000);
  expect(G.normalizeGameCorner({ coins: -3 }).coins).toBe(0);
  expect(G.normalizeGameCorner({ history: [[0, 1, 9], [80, 1, 1], [3, 4], null, ...Array(6).fill([1, 2, 3])] }).history).toEqual(Array(5).fill([1, 2, 3]));
  for (const bad of [{ board: 80 }, { board: 1 }, { cards: 'x' }, { cards: CARDS.replace(/[23]/g, '1') }, { cards: `${CARDS}1` }, { flipped: 2 ** 25 }, { flipped: 1.5 }]) {
    expect(G.normalizeGameCorner({ round: { ...BOARD0, ...bad } }).round, JSON.stringify(bad)).toBeNull();
  }
  expect(G.normalizeGameCorner({ round: { ...BOARD0, memo: 'zz' } }).round.memo).toBe('0'.repeat(25));
  const raw = { coins: 7, history: [[1, 2, 3]], round: { ...BOARD0, flipped: 6 }, tm64: 2 };
  const out = G.normalizeGameCorner(raw);
  expect(out).toEqual(raw);
  out.history[0][0] = 9;
  out.round.flipped = 0;
  expect([raw.history[0][0], raw.round.flipped]).toEqual([1, 6]);
});

// scrcmd_game_corner_prize.c, the TM numbers of Platinum by the move each one teaches.
const PRIZES = `silk-scarf 1000,wide-lens 1000,zoom-lens 1000,metronome 1000,tm-substitute 2000,tm-endure 2000,tm-swords-dance 4000,tm-double-team 4000,
tm-rest 6000,tm-u-turn 6000,tm-hidden-power 6000,tm-return 8000,tm-frustration 8000,tm-flamethrower 10000,tm-thunderbolt 10000,tm-ice-beam 10000,tm-psychic 10000,
tm-gyro-ball 15000,tm-giga-impact 20000`.replace(/\n/g, '').split(',').map((l) => l.split(' ')).map(([slug, n]) => [slug, Number(n)]);

test('경품: 원작의 열아홉 가지와 값이고, 코인과 가방이 되는 만큼만 바꾼다', () => {
  expect(G.PRIZES).toEqual(PRIZES);
  for (const [slug, price] of PRIZES) {
    expect(Boolean(slug.startsWith('tm-') ? db.moves[slug.slice(3)] : db.items[slug]), slug).toBe(true);
    expect(itemSources(db, slug), slug).toContain(`게임코너 경품 · ${price.toLocaleString('ko-KR')}코인`);
  }
  const rs = save({ coins: 12000 });
  expect(G.buyPrize(rs, 'tm-ice-beam')).toMatchObject({ ok: true, total: 10000 });
  expect(G.buyPrize(rs, 'wide-lens', 2)).toMatchObject({ ok: true, total: 2000 });
  expect(rs.bag).toEqual({ 'coin-case': 1, 'tm-ice-beam': 1, 'wide-lens': 2 });
  expect(G.coinsOf(rs)).toBe(0);
  expect(G.buyPrize(rs, 'wide-lens')).toMatchObject({ ok: false, reason: '코인이 모자라요.' });
  for (const [slug, qty] of [['potion', 1], ['wide-lens', 0], ['wide-lens', 1.5], ['wide-lens', -1]]) expect(G.buyPrize(save({ coins: 50000 }), slug, qty).ok).toBe(false);
  const full = save({ coins: 50000 }, { 'coin-case': 1, metronome: 998 });
  expect(G.prizeMax(full, 'metronome', 1000)).toBe(1);
  expect(G.buyPrize(full, 'metronome', 2)).toMatchObject({ ok: false, reason: '더 이상 담을 수 없어요.' });
  expect(rs.money).toBe(createEmptyRegionState('sinnoh').money); // coins never touch the money
});

test('기술머신 「대폭발」: Lv.5 이상에서 처음 클리어하면 한 번, 가방이 가득하면 맡아 둔다', () => {
  const lv = (board, cards, bag) => save({ round: { ...BOARD0, board, cards } }, { 'coin-case': 1, ...bag });
  const low = lv(33, '2222233000000000011111111', {});
  expect(flipAll(low, (v) => v > 1).at(-1)).toMatchObject({ outcome: WON, keepsake: false });
  const high = lv(40, '2222222300000000001111111', {});
  expect(flipAll(high, (v) => v > 1).at(-1)).toMatchObject({ outcome: WON, payout: 384, keepsake: true });
  expect(high.bag['tm-explosion']).toBe(1);
  high.gameCorner.round = { ...BOARD0, board: 40, cards: '2222222300000000001111111' };
  expect(flipAll(high, (v) => v > 1).at(-1)).toMatchObject({ outcome: WON, keepsake: false });
  expect(high.bag['tm-explosion']).toBe(1);
  const full = lv(40, '2222222300000000001111111', { 'tm-explosion': 999 });
  expect(flipAll(full, (v) => v > 1).at(-1)).toMatchObject({ outcome: WON, keepsake: false });
  expect(full.gameCorner.tm64).toBe(1);
  full.bag['tm-explosion'] = 3;
  expect([G.claimKeepsake(full), G.claimKeepsake(full), full.bag['tm-explosion']]).toEqual([true, false, 4]);
  expect(itemSources(db, 'tm-explosion').join()).toContain('찌리리공 뒤집기를 Lv.5 이상에서 클리어');
});

test('코인케이스는 광대에게서, 코인은 게임코너의 두 사람에게서 한 번씩 받는다', () => {
  const person = (id) => db.world.people.find((p) => p.id === id);
  const [clown, lucky, happy] = ['veilstone_clown', 'corner_lucky_man', 'corner_happy_man'].map(person);
  expect(db.items['coin-case']).toMatchObject({ pocket: 'key', nameKo: '코인케이스' });
  expect(existsSync(new URL(`assets/${db.items['coin-case'].icon}`, ROOT))).toBe(true);
  expect(itemSources(db, 'coin-case')).toEqual(['장막시티 남동쪽 집의 광대가 동전을 쥔 손을 맞히면 줘요']);
  expect(db.world.towns.filter((t) => t.facilities.includes('game_corner')).map((t) => t.id)).toEqual(['veilstone']);

  const rs = save({}, {});
  expect([clown, lucky, happy].map((p) => P.personState(rs, p))).toEqual(['new', 'done', 'done']);
  expect(P.takeCoins(rs, lucky)).toEqual({ ok: false, lineKo: lucky.waitKo });
  expect(P.guessHand(rs, clown, { rng: () => 0.49 })).toEqual({ ok: true, won: false, items: [] });
  expect(P.personState(rs, clown)).toBe('new'); // as often as it takes
  expect(P.guessHand(rs, clown, { rng: () => 0.5 })).toMatchObject({ won: true, items: [{ slug: 'coin-case', qty: 1 }] });
  expect(P.guessHand(rs, clown, { rng: () => 0.5 }).ok).toBe(false);
  expect(rs.bag).toEqual({ 'coin-case': 1 });
  expect([clown, lucky, happy].map((p) => P.personState(rs, p))).toEqual(['done', 'new', 'new']);
  expect([P.takeCoins(rs, lucky).ok, P.takeCoins(rs, happy).ok, P.takeCoins(rs, happy).ok]).toEqual([true, true, false]);
  expect(G.coinsOf(rs)).toBe(70);
  const full = save({ coins: 49981 });
  expect(P.takeCoins(full, lucky)).toEqual({ ok: false, lineKo: lucky.afterKo });
  expect([G.coinsOf(full), P.personState(full, lucky)]).toEqual([49981, 'done']);
});

/* ------------------------------------------------------------------ 화면 */

const HUB = { dialogueIdx: 100, afterDialogueIdx: 100, wildSteps: 100, wildWins: 100, trainerIdx: 100, bossDone: true, rivalDone: true };
async function open(page, extra = {}, viewport = { width: 1280, height: 800 }, { fast = true } = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewportSize(viewport);
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async (o) => {
    window.__pkFastAnim = o.fast;
    window.__spent = 0;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), { store: { key: 'dc-game:pokemon:voltorb', set() {} }, points: { balance: () => 50, spend: () => { window.__spent += 1; return true; } } });
    const d = window.__pkDebug;
    const { createEmptySave: empty } = await import('/v2/games/pokemon/engine/state.mjs');
    const { createMon: make } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const all = d.getDb().story.stages;
    const byId = Object.fromEntries(all.map((s) => [s.id, s]));
    const done = [];
    for (let s = all[0]; s && s.id !== 'ch06_veilstone_galactic'; s = byId[s.nextStageId]) done.push(s.id);
    const next = empty();
    next.currentRegion = 'sinnoh';
    Object.assign(next.regions.sinnoh, {
      started: true, playerName: '빛나', playerGender: 'female', starterKey: '387', starterSlug: 'turtwig', completedStages: [...done, 'ch06_veilstone_galactic'], stageId: 'ch06_veilstone_galactic',
      stageProgress: o.HUB, bag: { 'coin-case': 1 }, money: 5000, party: [make(d.getDb(), '387', 30)],
    }, o.extra);
    await d.setState(next);
  }, { extra, HUB, fast });
  return { errors, rs: () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh), spent: () => page.evaluate(() => window.__spent) };
}
const shot = async (page, name) => { if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/${name}.png` }); };
const facility = (page) => page.locator('[data-pk-facility="game_corner"], [data-pk-hub-holds~="game_corner"]').first();
const card = (page, i) => page.locator(`[data-pk-card="${i}"]`);
const vf = (page, id) => page.locator(`[data-pk-vf="${id}"]`);
/** The whole window stands on screen: nothing scrolls (but the shop's list), nothing is cut, every button can be hit. */
const flaws = (page) => page.evaluate(() => {
  const modal = document.querySelector('.pk-modal');
  const box = modal.getBoundingClientRect();
  const out = [];
  if (box.top < 0 || box.bottom > innerHeight + 1) out.push('window off screen');
  if (document.documentElement.scrollWidth > innerWidth) out.push('page wider than the screen');
  for (const node of [modal, ...modal.querySelectorAll('*')]) {
    if (node.matches('.pk-shopx-list')) continue;
    if (/auto|scroll/.test(getComputedStyle(node).overflowY) && node.scrollHeight > node.clientHeight + 1) out.push(`scrolls: ${node.className} ${node.scrollHeight}/${node.clientHeight}`);
  }
  for (const b of modal.querySelectorAll('button')) {
    if (!b.getClientRects().length || b.closest('.pk-shopx-list')) continue;
    const r = b.getBoundingClientRect();
    if (r.width < 39.9 || r.height < 39.9) out.push(`small: ${b.textContent || b.getAttribute('aria-label')} ${r.width}x${r.height}`);
    if (b.scrollWidth > b.clientWidth + 1 || r.left < box.left || r.right > box.right || r.bottom > box.bottom) out.push(`cut: ${b.textContent}`);
  }
  for (const t of modal.querySelectorAll('.pk-vf-info > div, .pk-vf-info dt, .pk-vf-info dd, .pk-vf-say, .pk-vf-line')) if (t.scrollWidth > t.clientWidth + 1) out.push(`text cut: ${t.className} ${t.textContent}`);
  return out;
});

for (const [width, height] of [[1280, 800], [390, 844], [320, 640]]) {
  test(`판이 한 화면에 서고, 메모하고 뒤집고 끝난 뒤 한 판 더 한다 (${width})`, async ({ page }) => {
    const g = await open(page, { gameCorner: { coins: 12345, history: [], round: BOARD0, tm64: 0 } }, { width, height });
    await expect(facility(page)).toBeVisible();
    await shot(page, `town-${width}`);
    await openPlace(page, 'game_corner');
    await expect(page.locator('[data-pk-card]')).toHaveCount(25);
    await expect(page.locator('[data-pk-up="down"]')).toHaveCount(25);
    expect(await page.locator('[data-pk-vf-line]').evaluateAll((ns) => ns.map((n) => n.dataset.pkVfLine))).toEqual([
      ...G.lineCounts(CARDS).rows.map(([sum, n], r) => `r${r}:${sum}/${n}`), ...G.lineCounts(CARDS).cols.map(([sum, n], c) => `c${c}:${sum}/${n}`)]);
    await expect(vf(page, 'level')).toHaveText('Lv.1');
    await expect(vf(page, 'coins')).toHaveText('12,345');
    expect(await flaws(page)).toEqual([]);

    await page.locator('[data-pk-vf-mark="0"]').click(); // the mark turns the memo on by itself
    await expect(vf(page, 'memo')).toHaveAttribute('aria-pressed', 'true');
    await card(page, 0).click();
    await page.locator('[data-pk-vf-mark="2"]').click();
    for (const i of [0, 1, 6]) await card(page, i).click();
    await expect(card(page, 0)).toHaveAttribute('aria-label', '첫째 줄 첫째 칸, 뒷면, 메모 찌리리공 2');
    await expect(page.locator('[data-pk-up="down"]')).toHaveCount(25);
    expect((await g.rs()).gameCorner.round.memo.slice(0, 7)).toBe('5400004');
    expect(await flaws(page)).toEqual([]);
    await shot(page, `memo-${width}`);
    await vf(page, 'memo').click();

    await card(page, 3).click();
    await card(page, 2).click();
    await card(page, 1).click();
    await expect(vf(page, 'pot')).toHaveText('6');
    await expect(vf(page, 'say')).toContainText('×2! 이번 판 코인이 6개');
    await shot(page, `play-${width}`);
    await card(page, 0).click();
    await expect(vf(page, 'say')).toContainText('찌리리공이다!');
    await expect(page.locator('[data-pk-up="rest"]')).toHaveCount(21);
    await expect(vf(page, 'pot')).toHaveText('0');
    await expect(vf(page, 'again')).toBeEnabled();
    expect(await flaws(page)).toEqual([]);
    await shot(page, `lost-${width}`);
    await vf(page, 'again').click();
    await expect(page.locator('[data-pk-up="down"]')).toHaveCount(25);

    await vf(page, 'quit').click();
    await expect(vf(page, 'say')).toContainText('아직 찾은 코인이 없어요');
    expect(await flaws(page)).toEqual([]);
    await page.keyboard.press('Escape'); // steps back from the question first
    await expect(vf(page, 'leave')).toHaveCount(0);
    await expect(page.locator('.pk-modal')).toBeVisible();

    await page.locator('[data-pk-corner-tab="how"]').click();
    expect(await flaws(page)).toEqual([]);
    await shot(page, `how-${width}`);
    await page.locator('[data-pk-corner-tab="prizes"]').click();
    await expect(page.locator('[data-pk-prize]')).toHaveCount(19);
    await page.locator('[data-pk-prize="tm-ice-beam"]').click();
    expect(await flaws(page)).toEqual([]);
    await shot(page, `prizes-${width}`);
    await page.locator('[data-pk-prize-buy="tm-ice-beam"]').click();
    await expect(page.locator('[data-pk-corner="coins"]')).toHaveText('2,345코인');
    await page.locator('[data-pk-prize="wide-lens"]').click();
    await page.locator('[data-pk-qty="more"]').click();
    await expect(page.locator('.pk-shopx-sum')).toHaveText('합계 2,000코인');
    await page.locator('[data-pk-prize-buy="wide-lens"]').click();
    await expect(page.locator('[data-pk-prize-buy="wide-lens"]')).toBeDisabled();
    expect((await g.rs()).bag).toMatchObject({ 'tm-ice-beam': 1, 'wide-lens': 2 });
    expect((await g.rs()).money).toBe(5000);
    expect(await g.spent()).toBe(0);
    await page.locator('[data-pk-corner-tab="flip"]').click();
    await expect(vf(page, 'coins')).toHaveText('345');
    expect(g.errors).toEqual([]);
  });
}

test('뒤집는 즉시 저장되어, 움직이는 중에 닫아도 새로고침해도 같은 판이다', async ({ page }) => {
  const g = await open(page, { gameCorner: { coins: 0, history: [], round: BOARD0, tm64: 0 } }, { width: 390, height: 844 }, { fast: false });
  await openPlace(page, 'game_corner');
  await card(page, 2).click();
  await card(page, 7).click();
  expect((await g.rs()).gameCorner.round.flipped).toBe(2 ** 2 + 2 ** 7);
  await page.keyboard.press('Escape');
  await expect(page.locator('.pk-modal')).toHaveCount(0);
  await openPlace(page, 'game_corner');
  await expect(page.locator('[data-pk-up="up"]')).toHaveCount(2);
  await expect(vf(page, 'say')).toContainText('하던 판을 이어서');
  await expect(vf(page, 'pot')).toHaveText(String(3 * Number(CARDS[7])));

  // A Voltorb: the window is closed while the card still turns, and the round stays lost.
  await card(page, 0).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.pk-modal')).toHaveCount(0);
  expect((await g.rs()).gameCorner).toMatchObject({ coins: 0, history: [[0, 2, LOST]] });
  await openPlace(page, 'game_corner');
  await expect(page.locator('[data-pk-up="down"]')).toHaveCount(25);
  const dealt = (await g.rs()).gameCorner.round;
  await page.evaluate(() => window.__pkDebug.setState(window.__pkDebug.getState()));
  await openPlace(page, 'game_corner');
  expect((await g.rs()).gameCorner.round).toEqual(dealt);
  expect(g.errors).toEqual([]);
});

test('움직임이 켜져 있으면 터지고 남은 카드를 보여 주며, 스피드 모드는 바로 끝난다', async ({ page }) => {
  const g = await open(page, { gameCorner: { coins: 0, history: [], round: BOARD0, tm64: 0 } }, { width: 390, height: 844 }, { fast: false });
  await openPlace(page, 'game_corner');
  await card(page, 0).click();
  await expect(page.locator('.pk-vf-blast')).toHaveCount(1);
  await shot(page, 'blast');
  await expect(vf(page, 'again')).toBeEnabled();
  await expect(page.locator('.pk-vf-blast')).toHaveCount(0);
  await expect(page.locator('[data-pk-up="rest"]')).toHaveCount(24);
  await page.evaluate(async (round) => {
    const s = window.__pkDebug.getState();
    s.speedMode = true;
    s.regions.sinnoh.gameCorner = { coins: 0, history: [], round, tm64: 0 };
    await window.__pkDebug.setState(s);
  }, BOARD0);
  await openPlace(page, 'game_corner');
  const ms = await card(page, 0).evaluate(async (node) => {
    const t = performance.now();
    node.click();
    while (document.querySelector('[data-pk-vf="again"]')?.disabled !== false) await new Promise((r) => { setTimeout(r, 1); });
    return performance.now() - t;
  });
  expect(ms).toBeLessThan(150);
  expect(g.errors).toEqual([]);
});

test('키보드만으로 옮겨 다니며 메모하고, 뒤집고, 클리어한다', async ({ page }) => {
  // Board 40 is Lv.5: the clear also brings the keepsake.
  const g = await open(page, { gameCorner: { coins: 0, history: [], round: { ...BOARD0, board: 40, cards: '2222222300000000001111111' }, tm64: 0 } });
  await facility(page).focus();
  await page.keyboard.press('Enter');
  const inGroup = page.locator('.pk-hub-menu [data-pk-facility="game_corner"]');
  if (await inGroup.count()) {
    await inGroup.focus();
    await page.keyboard.press('Enter');
  }
  await expect(card(page, 0)).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await expect(card(page, 6)).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowUp');
  await expect(card(page, 0)).toBeFocused();
  await vf(page, 'memo').focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  expect(Number.parseInt((await g.rs()).gameCorner.round.memo, 16)).toBeGreaterThan(0);
  await vf(page, 'memo').focus();
  await page.keyboard.press('Enter');
  await card(page, 0).focus();
  for (let i = 0; i < 5; i += 1) { await page.keyboard.press('Enter'); await page.keyboard.press('ArrowRight'); }
  await card(page, 7).focus();
  for (let i = 0; i < 3; i += 1) { if (i) await page.keyboard.press('ArrowLeft'); await page.keyboard.press('Enter'); }
  await expect(vf(page, 'say')).toContainText('게임 클리어! 코인 384개를 받았어요! 기념품으로 기술머신 「대폭발」도 받았어요!');
  await expect(vf(page, 'coins')).toHaveText('384');
  await shot(page, 'clear-1280');
  expect((await g.rs()).bag['tm-explosion']).toBe(1);
  await expect(vf(page, 'again')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(vf(page, 'level')).toHaveText('Lv.6');
  await expect(vf(page, 'say')).toContainText('Lv.6으로 올랐어요!');
  await vf(page, 'quit').click();
  await vf(page, 'leave').click();
  await expect(vf(page, 'say')).toContainText('판을 그만뒀어요.');
  await vf(page, 'quit').click();
  await expect(page.locator('.pk-modal')).toHaveCount(0);
  expect(g.errors).toEqual([]);
});

test('코인케이스가 없으면 어디서 받는지 알려 주고, 광대에게 받은 뒤 코인을 얻어 논다', async ({ page }) => {
  const g = await open(page, { bag: {} }, { width: 390, height: 844 });
  await openPlace(page, 'game_corner');
  await expect(page.locator('.pk-modal')).toContainText('남동쪽 집의 광대가 코인케이스를');
  await shot(page, 'no-case');
  await page.keyboard.press('Escape');
  const meet = async (id) => { await page.locator('[data-pk-facility="people"]').click(); await page.locator(`[data-pk-destination="${id}"]`).click(); };
  await meet('corner_lucky_man');
  await expect(page.locator('.pk-modal')).toContainText('코인케이스가 있어야');
  await page.keyboard.press('Escape');
  await meet('veilstone_clown');
  await page.evaluate(() => { window.__random = Math.random; Math.random = () => 0.1; });
  await page.locator('[data-pk-people="right"]').click();
  await expect(page.locator('.pk-modal')).toContainText('동전은 왼손에 있었지');
  await shot(page, 'clown');
  await page.evaluate(() => { Math.random = () => 0.9; });
  await page.locator('[data-pk-people="left"]').click();
  await expect(page.locator('[data-pk-people="items"]')).toContainText('코인케이스를 받았다!');
  await page.evaluate(() => { Math.random = window.__random; });
  await page.keyboard.press('Escape');
  await meet('corner_happy_man');
  await expect(page.locator('[data-pk-people="coins"]')).toHaveText('코인 50개를 받았다!');
  await expect(page.locator('.pk-modal')).toContainText('가진 코인 50개');
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.__pkDebug.openMenu('bag'));
  await page.locator('[data-pk-bag-tab="key"]').click();
  await page.locator('[data-pk-bag-peek="item:coin-case"]').click();
  await expect(page.locator('.pk-bagx-detail')).toContainText('코인 50개');
  await shot(page, 'bag');
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.__pkDebug.openMenu('cards'));
  await expect(page.locator('[data-pk-coins]')).toHaveText('게임코너 코인50개');
  await page.keyboard.press('Escape');
  await openPlace(page, 'game_corner');
  await expect(vf(page, 'coins')).toHaveText('50');
  expect(g.errors).toEqual([]);
});
