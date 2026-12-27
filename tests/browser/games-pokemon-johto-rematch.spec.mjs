/** The dojo of Goldenrod (eight Gym Leaders once more) and what else waits after the Hall of Fame: Red by hand, the two that got away, the Elder's Dratini, Pokérus. */
import { test, expect } from '@playwright/test';
import { existsSync } from 'node:fs';
import * as G from '../../public/v2/games/pokemon/engine/battleground.mjs';
import { createBattle, stepBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import { claimStageGifts } from '../../public/v2/games/pokemon/engine/gifts.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { POKERUS_ODDS } from '../../public/v2/games/pokemon/engine/pokerus.mjs';
import { johtoLeadersCleared, normalizeJohto } from '../../public/v2/games/pokemon/engine/region_johto.mjs';
import { runSpeedMode, speedHoldReason } from '../../public/v2/games/pokemon/engine/speed.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import { dailyBoss, dailyBossOptions } from '../../public/v2/games/pokemon/engine/trainers.mjs';
import { expectNoOverflow, gameData, openGame, patchState, readState } from './games-kit.mjs';

const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items'].map((name) => [name, gameData(name)]));
const db = {
  ...shared, region: gameData('regions').find((r) => r.id === 'johto'), rules: { ...gameData('rules'), ...gameData('johto_rules') },
  story: gameData('johto_story'), world: gameData('johto_world'), rematches: gameData('johto_rematches'),
};
const NOON = new Date(2026, 11, 26, 12).getTime();
const DAY = 86400000;
const LEADERS = db.rules.badges.map((b) => b.leaderId);
const PHONES = db.rules.badges.map((b) => b.id);
const save = (over = {}) => normalizeRegionState({
  ...createEmptyRegionState('johto'), started: true, playerName: '금선', starterKey: '152', championCleared: true, stageId: 'jh04_goldenrod_city', money: 5000,
  party: [createMon(db, '149', 90), createMon(db, '143', 80)], rematch: { stamps: {}, wins: {}, phones: PHONES }, ...over,
}, 'johto');
/** One strong blow per foe, or the whole party goes down. */
function play(rs, opts, { win = true } = {}) {
  const battle = createBattle(db, { ...opts, regionState: rs });
  battle.enemyHealItems = [];
  for (const m of battle.enemySide.team) Object.assign(m, { hp: 1, heldItem: null, ability: 'pressure', moves: [{ slug: win ? 'splash' : 'swift', pp: 40, maxPp: 40 }] });
  for (let i = 0; i < 80 && !battle.outcome; i += 1) {
    const side = battle.playerSide;
    if (battle.forcedSwitch) { stepBattle(db, battle, { type: 'switch', partyIdx: side.team.findIndex((m) => m.hp > 0) }, rs, {}); continue; }
    const me = side.team[side.activeIdx];
    Object.assign(me, { hp: win ? me.maxHp : 1, moves: [{ slug: win ? 'earthquake' : 'splash', pp: 40, maxPp: 40 }, { slug: win ? 'dark-pulse' : 'splash', pp: 40, maxPp: 40 }] });
    me.stats.spe = win ? 999 : 1;
    stepBattle(db, battle, { type: 'move', moveIdx: 1 }, rs, { devMode: false });
  }
  return battle;
}

test('도장: 관장 8명이 배지 순서로, 6마리·풀회복약 3개, 그림과 대사가 모두 있다', () => {
  const list = G.dojoLeaders(db, save(), NOON);
  expect(list.map((l) => l.id)).toEqual(LEADERS);
  for (const { id, trainer, levels, prize } of list) {
    expect([trainer.party.length, trainer.healItems, trainer.party.every((m) => m.moves.every((s) => db.moves[s]) && db.pokedex.species[m.key])], id).toEqual([6, Array(3).fill('full-restore'), true]);
    expect(existsSync(new URL(`../../public/v2/games/pokemon/assets/${trainer.sprite}`, import.meta.url)), id).toBe(true);
    expect([trainer.intro.length > 5, trainer.outro.length > 3, prize], id).toEqual([true, true, trainer.prizeMult * 4 * Math.max(...levels)]);
  }
});

test('도장: 챔피언·전화번호가 있어야 하고, 이기면 그날은 끝, 다음 날 다시 열린다', () => {
  const [first, second] = LEADERS;
  const block = (rs, id, now = NOON) => G.dojoBlock(db, rs, id, { now });
  expect(block(save({ championCleared: false }), first)).toContain('챔피언');
  expect(block(save({ rematch: { phones: [PHONES[1]] } }), first)).toContain('전화번호');
  expect(block(save(), 'roark')).not.toBe('');
  const rs = save();
  expect([block(rs, first), block(rs, second)]).toEqual(['', '']);
  const opts = G.dojoOptions(db, rs, first, NOON);
  expect([opts.stageId, opts.kind, opts.special]).toEqual([null, 'boss', { kind: 'battleground', dojo: true, trainerId: first, softLoss: true, at: NOON }]);
  const before = rs.money;
  const battle = play(rs, opts);
  expect(battle.outcome).toBe('win');
  expect(rs.money - before).toBe(G.dojoLeaders(db, rs, NOON)[0].prize);
  expect(G.finishDojo(db, rs, battle, 'win', NOON)).toEqual({ first: true, all: false });
  expect(rs.rematch).toMatchObject({ wins: { [first]: 1 }, phones: PHONES });
  expect([block(rs, first), block(rs, second), block(rs, first, NOON + DAY)]).toEqual(['오늘은 이미 이겼어요', '', '']);
  // Clock set back: still beaten today; the day after that opens again.
  expect(block(rs, first, NOON - 5 * DAY)).toBe('오늘은 이미 이겼어요');
  expect([G.syncDojo(rs, NOON - 5 * DAY), G.syncDojo(rs, NOON - 5 * DAY), block(rs, first, NOON - 4 * DAY)]).toEqual([true, false, '']);
  // The same after a reload.
  const again = normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'johto');
  expect(again.rematch).toEqual(rs.rematch);
});

test('하루 한 번 재대결: 자정 전에 시작해 자정을 넘겨 이기면 전날의 승리다', () => {
  const [first] = LEADERS;
  const rs = save();
  const late = NOON + DAY / 2 - 120000; // 23:58
  const battle = play(rs, G.dojoOptions(db, rs, first, late));
  G.finishDojo(db, rs, battle, 'win', late + 300000);
  expect([late, late + 300000].map((now) => G.dojoBlock(db, rs, first, { now }))).toEqual(['오늘은 이미 이겼어요', '']);

  const red = db.story.stages.find((s) => s.boss?.again === 'daily');
  const boss = save({ stageId: red.id, completedStages: [...rs.completedStages, red.id] });
  const yesterday = Date.now() - DAY;
  const meet = (at) => story.settleBattleWin(db, boss, { ...dailyBossOptions({ stage: red, trainer: red.boss }, at), outcome: 'win' }, { world: db.world });
  meet(yesterday);
  expect([dailyBoss(db, boss, yesterday).ready, dailyBoss(db, boss).ready]).toEqual([false, true]);
  meet(Date.now());
  expect(dailyBoss(db, boss).ready).toBe(false);
});

test('도장: 져도 돈이 줄지 않고 모두 회복하며, 여덟 명을 이기면 조건이 참이 된다', () => {
  const rs = save();
  const lost = play(rs, G.dojoOptions(db, rs, LEADERS[2]), { win: false });
  expect(lost.outcome).toBe('lose');
  expect(G.finishDojo(db, rs, lost, 'lose', NOON)).toEqual({ first: false, all: false });
  expect([rs.money, rs.rematch.wins, rs.party.every((m) => m.hp === m.maxHp)]).toEqual([5000, {}, true]);
  LEADERS.forEach((id, i) => {
    expect(johtoLeadersCleared(db, rs)).toBe(false);
    expect(G.finishDojo(db, rs, { special: { trainerId: id } }, 'win', NOON)).toEqual({ first: true, all: i === 7 });
  });
  expect(johtoLeadersCleared(db, rs)).toBe(true);
  expect(G.finishDojo(db, rs, { special: { trainerId: LEADERS[0] } }, 'win', NOON + DAY)).toEqual({ first: false, all: false });
  expect(rs.rematch.wins[LEADERS[0]]).toBe(2);
});

test('도장: 다른 곳에 있을 때 여덟째 관장을 이겨도, 그곳에 남은 보상은 그대로 받는다', () => {
  const rs = save({ stageId: 'jrt_dark_cave_east', stageProgress: { dialogueIdx: 0 }, stageProgressMemo: { jpg_dojo: { dialogueIdx: 999 } } });
  LEADERS.forEach((id) => G.finishDojo(db, rs, { special: { trainerId: id } }, 'win', NOON));
  expect(story.settleRuleStages(db, rs, db.world)).not.toBeNull();
  expect([rs.completedStages.includes('jpg_dojo'), rs.stageId, rs.stageProgress.rewardClaimed === true]).toEqual([true, 'jrt_dark_cave_east', false]);
});

/* ------------------------------------------------------------------ left from the story */

const DONE = { dialogueIdx: 999, afterDialogueIdx: 999, trainerIdx: 999, bossDone: true, rivalDone: true, wildBossDone: true };

test('스피드 모드는 레드를 대신 싸우지 않는다: 첫 승부도 날마다의 승부도', async () => {
  const red = story.getStage(db, 'jpg_red');
  const rs = save({ stageId: 'jpg_red', stageProgress: { ...DONE, bossDone: false, afterDialogueIdx: 0 } });
  const api = { points: { balance: () => 500, spend: () => true } };
  const res = await runSpeedMode(db, rs, api, { budget: 50 });
  expect([res.reason, res.turns, res.ok, rs.stageProgress.bossDone]).toEqual(['by_hand', 0, true, false]);
  expect(res.holdKo).toContain('직접 싸워 주세요');
  const first = createBattle(db, { ...story.getBossBattle(rs, story.getStageProgressSummary(db, rs)), regionState: rs });
  expect(speedHoldReason(db, rs, first)).toContain('직접');
  expect((await runSpeedMode(db, rs, api, { budget: 50 })).turns).toBe(0);
  expect(speedHoldReason(db, rs, createBattle(db, { ...dailyBossOptions({ stage: red, trainer: red.boss }), regionState: rs }))).toContain('직접');
  // Everybody else may still be skipped.
  const gym = story.getStage(db, 'jh02_violet_gym');
  const other = save({ stageId: gym.id, stageProgress: { ...DONE, bossDone: false } });
  expect(speedHoldReason(db, other, createBattle(db, { ...story.getBossBattle(other, story.getStageProgressSummary(db, other)), regionState: other }))).toBe('');
});

for (const [id, key, shiny] of [['jh05_route_36', '185', false], ['jh07_lake_of_rage', '130', true]]) {
  test(`놓친 포켓몬: ${shiny ? '빨간 갸라도스' : '꼬지모'}는 전당등록 뒤에 다시 기다린다`, () => {
    // An ordinary one of the species in the Pokédex: that is no red Gyarados, but it is a Sudowoodo.
    const at = (over) => save({ stageId: id, completedStages: [id], stageProgress: { ...DONE }, ...over });
    const phase = (rs) => story.getStageProgressSummary(db, rs).phase;
    expect([phase(at({ championCleared: false })), phase(at())]).toEqual(['complete', 'wildBoss']);
    expect(phase(at({ pokedexCaught: [key] }))).toBe(shiny ? 'wildBoss' : 'complete');
    const rs = at();
    const mon = story.makeWildBoss(db, story.getStage(db, id));
    expect([mon.key, mon.shiny === true]).toEqual([key, shiny]);
    const settle = (outcome) => {
      if (outcome === 'caught') rs.pokedexCaught = [...(rs.pokedexCaught || []), key];
      rs.stageProgress.lastBattle = { stageId: id, kind: 'wildBoss', outcome };
      return story.advanceStage(db, rs);
    };
    expect([settle('win').wildBossRetry, phase(rs)]).toEqual([true, 'wildBoss']);
    settle('caught');
    expect(phase(rs)).toBe('complete');
    expect(phase(normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'johto'))).toBe('complete');
  });
}

test('빨간 갸라도스를 이야기에서 잡았으면 다시 나오지 않는다', () => {
  const id = 'jh07_lake_of_rage';
  const rs = save({ championCleared: false, stageId: id, stageProgress: { ...DONE, wildBossDone: false, afterDialogueIdx: 0 } });
  // The lines before it are still waiting: a battle already fought goes past them.
  rs.stageProgress.lastBattle = { stageId: id, kind: 'wildBoss', outcome: 'caught' };
  story.advanceStage(db, rs);
  expect(rs.stageProgress.wildBossDone).toBe(true);
  Object.assign(rs, { championCleared: true, completedStages: [id], stageProgress: { ...DONE } });
  expect(story.getStageProgressSummary(db, rs).phase).toBe('complete');
});

test('장로의 미뇽: 다섯 문제를 모두 맞히면 신속, 하나라도 틀리면 보통 기술', () => {
  const den = story.getStage(db, 'jh09_dragons_den');
  const questions = den.afterDialogues.filter((l) => l.choices);
  expect(questions).toHaveLength(5);
  const gift = (answers) => {
    const rs = save({ stageId: den.id, completedStages: [den.id], party: [createMon(db, '152', 50)] });
    for (const [q, pick] of answers) story.settleChoice(db, rs, q.choices.find((c) => Boolean(c.retry) === pick));
    const back = normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'johto');
    const got = claimStageGifts(db, db.world, back).find((g) => g.mon.key === '147').mon;
    return { moves: got.moves.map((m) => m.slug), level: got.level, johto: normalizeJohto(back.johto) };
  };
  const right = gift(questions.map((q) => [q, false]));
  expect([right.level, right.moves.includes('extreme-speed'), right.moves.length <= 4, 'elderMiss' in right.johto]).toEqual([15, true, true, false]);
  for (const wrong of questions) {
    const res = gift([[wrong, true], ...questions.map((q) => [q, false])]);
    expect([res.moves.includes('extreme-speed'), res.johto.elderMiss], wrong.text).toEqual([false, true]);
  }
});

test('포켓러스는 배틀 256번에 한 번', () => { expect(POKERUS_ODDS).toBe(1 / 256); });

/* ------------------------------------------------------------------ on screen */

async function enter(page, over = {}) {
  await page.route('**/data/regions.json', (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(gameData('regions').map((r) => ({ ...r, playable: true }))) }));
  await openGame(page, { isAdmin: true, key: 'dc-game:pokemon:dojo' });
  await patchState(page, async (whole, value) => {
    const { createEmptyRegionState: empty } = await import('/v2/games/pokemon/engine/state.mjs');
    const { createMon: make } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const kit = window.__pkDebug.getDb();
    const { stages } = whole.currentRegion === 'johto' ? kit.story : await (await fetch('/v2/games/pokemon/data/johto_story.json')).json();
    whole.currentRegion = 'johto';
    whole.regions.johto = {
      ...empty('johto'), started: true, playerName: '금선', starterKey: '152', starterSlug: 'chikorita', championCleared: true, money: 5000, stageId: 'jpg_dojo',
      completedStages: stages.filter((s) => s.id !== 'jpg_league_rematch').map((s) => s.id), stageProgress: { dialogueIdx: 999, afterDialogueIdx: 999, trainerIdx: 999, bossDone: true, rivalDone: true, wildBossDone: true },
      party: [make(kit, '149', 90), make(kit, '143', 80)], ...value,
    };
  }, { rematch: { stamps: {}, wins: {}, phones: PHONES.slice(0, 7) }, ...over });
}
const region = async (page) => (await readState(page)).regions.johto;
const shot = async (page, name) => { if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/${name}.png` }); };
async function openDojo(page) {
  const button = page.locator('[data-pk-facility="dojo"], [data-pk-hub-holds~="dojo"]').first();
  await button.click();
  if (await button.getAttribute('data-pk-hub-group')) await page.locator('.pk-hub-menu [data-pk-facility="dojo"]').click();
  await expect(page.locator('[data-pk-modal="dojo"]')).toBeVisible();
}
/** Ends the battle on screen the way of `win`. */
async function finish(page, win) {
  const fight = page.locator('.pk-cmd-fight');
  for (let i = 0; i < 20 && (await region(page)).activeBattle; i += 1) {
    await patchState(page, (whole, w) => {
      const b = whole.regions.johto.activeBattle;
      if (!b) return;
      b.enemyHealItems = [];
      for (const m of b.enemySide.team) Object.assign(m, { hp: Math.min(m.hp, w ? 1 : 999), status: null, heldItem: null, ability: 'pressure', moves: [{ slug: w ? 'splash' : 'swift', pp: 40, maxPp: 40 }], stats: { ...m.stats, spe: w ? 1 : 999 } });
      b.playerSide.team.forEach((m, n) => Object.assign(m, { hp: w ? m.maxHp : n === b.playerSide.activeIdx ? 1 : 0, status: null, heldItem: null, moves: [{ slug: w ? 'dark-pulse' : 'splash', pp: 20, maxPp: 20 }], stats: { ...m.stats, spe: w ? 999 : 1 } }));
    }, win);
    await expect(fight).toBeEnabled();
    await fight.click();
    await page.locator('.pk-move-btn').first().click();
    await expect.poll(async () => !(await region(page)).activeBattle || (await fight.isEnabled().catch(() => false)), { timeout: 15000 }).toBe(true);
  }
  expect((await region(page)).activeBattle).toBeNull();
}
/** Whatever is asked after a battle, then back in the dojo. */
async function backInDojo(page) {
  const dojo = page.locator('[data-pk-modal="dojo"]');
  for (let i = 0; i < 40 && !await dojo.isVisible(); i += 1) {
    const ok = page.locator('[data-pk-result-ok], .pk-modal-backdrop button:text-matches("^(확인|배우지 않는다|그만둔다|그만두다|아니오)$")').first();
    const learn = page.locator('[data-pk-modal="move-learn"] .pk-modal-foot button');
    if (await ok.isVisible()) await ok.click().catch(() => {});
    else if (await learn.isVisible()) await learn.click().catch(() => {});
    else await page.waitForTimeout(100);
  }
  await expect(dojo).toBeVisible();
}

test('화면: 금빛시티 도장 → 승부 → 새로고침 → 승리 → 오늘은 끝, 지면 도장에서 회복한다', async ({ page }) => {
  test.setTimeout(120000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await enter(page);
  await openDojo(page);
  await expect(page.locator('[data-bg-guest]')).toHaveCount(8);
  await expect(page.locator('[data-bg-dojo]')).toHaveAttribute('data-bg-dojo', '0/8');
  await expect(page.locator(`[data-bg-fight="${LEADERS[7]}"]`)).toBeDisabled();
  for (const [w, h] of [[320, 640], [1180, 600]]) {
    await page.setViewportSize({ width: w, height: h });
    await shot(page, `dojo-${w}`);
    await expectNoOverflow(page);
    expect(await page.locator('.pk-bgw').evaluate((n) => [...n.querySelectorAll('.pk-bg-guest *')].filter((x) => x.getBoundingClientRect().right > n.getBoundingClientRect().right + 1).length)).toBe(0);
  }
  await page.locator(`[data-bg-fight="${LEADERS[0]}"]`).click();
  await expect(page.locator('.pk-cmd-fight')).toBeEnabled({ timeout: 15000 });
  expect((await region(page)).activeBattle).toMatchObject({ stageId: null, special: { kind: 'battleground', dojo: true, trainerId: LEADERS[0] } });
  await shot(page, 'dojo-battle');
  // The save is written behind the scene: wait until the battle is on the disk, or the reload may open an older save.
  await expect.poll(() => page.evaluate(async () => {
    const { loadSave } = await import('/v2/games/pokemon/engine/state.mjs');
    return (await loadSave({ store: { key: 'dc-game:pokemon:dojo' } })).regions.johto.activeBattle?.special?.trainerId;
  })).toBe(LEADERS[0]);
  await openGame(page, { isAdmin: true, key: 'dc-game:pokemon:dojo' });
  await expect(page.locator('.pk-cmd-fight')).toBeEnabled({ timeout: 15000 });
  await finish(page, true);
  await backInDojo(page);
  await expect(page.locator('[data-bg-talk="win"]')).toContainText('처음 이겼어요');
  await expect(page.locator(`[data-bg-fight="${LEADERS[0]}"]`)).toBeDisabled();
  await expect(page.locator('[data-bg-dojo]')).toHaveAttribute('data-bg-dojo', '1/8');
  const won = await region(page);
  expect([won.stageId, won.rematch.wins[LEADERS[0]], won.party.slice(0, 2).map((m) => m.key)]).toEqual(['jpg_dojo', 1, ['149', '143']]);
  await page.locator(`[data-bg-fight="${LEADERS[1]}"]`).click();
  await expect(page.locator('.pk-cmd-fight')).toBeEnabled({ timeout: 15000 });
  await finish(page, false);
  await backInDojo(page);
  await expect(page.locator('[data-bg-talk="lose"]')).toBeVisible();
  const lost = await region(page);
  expect([lost.money, lost.stageId, lost.party.every((m) => m.hp === m.maxHp), lost.rematch.wins[LEADERS[1]]]).toEqual([won.money, 'jpg_dojo', true, undefined]);
  expect(errors).toEqual([]);
});
