import { test, expect } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { createBattle, stepBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import * as F from '../../public/v2/games/pokemon/engine/frontier.mjs';
import * as U from '../../public/v2/games/pokemon/engine/underground.mjs';
import * as G from '../../public/v2/games/pokemon/engine/battleground.mjs';

/** Opens a place of the board: a button of its own, or an entry of the group that holds it (`마을 시설`, `야외 활동`). */
async function openPlace(page, id) {
  const button = page.locator(`[data-pk-facility="${id}"], [data-pk-hub-holds~="${id}"]`).first();
  await button.click();
  if (await button.getAttribute('data-pk-hub-group')) await page.locator(`.pk-hub-menu [data-pk-facility="${id}"]`).click();
}

const GAME = new URL('../../public/v2/games/pokemon/', import.meta.url);
const json = (name) => JSON.parse(readFileSync(new URL(`data/${name}.json`, GAME)));
const db = { pokedex: json('pokedex'), moves: json('moves'), items: json('items'), abilities: json('abilities'), rules: json('rules'), story: json('sinnoh_story'), world: json('sinnoh_world') };
const data = json('battleground');
const plaza = json('frontier');
const NOON = new Date(2026, 11, 23, 12).getTime();
const DAY = 86400000;
const region = (extra = {}) => Object.assign(createEmptyRegionState('sinnoh'), {
  started: true, championCleared: true, stageId: 'pg_fight_area', party: [createMon(db, '445', 90, { heldItem: 'leftovers' })], ...extra,
});
/** One earthquake per foe; the foes only splash. */
function play(rs, id, { win = true } = {}) {
  const battle = createBattle(db, { ...G.battleOptions(db, data, rs, id), regionState: rs });
  const { playerSide, enemySide } = battle;
  for (const m of enemySide.team) Object.assign(m, { hp: 1, heldItem: null, ability: 'pressure', moves: [{ slug: win ? 'splash' : 'swift', pp: 40, maxPp: 40 }] });
  let res;
  for (let i = 0; i < 60 && !battle.outcome; i += 1) {
    const me = playerSide.team[0];
    me.hp = win ? me.maxHp : 1;
    me.moves = [{ slug: win ? 'dark-pulse' : 'splash', pp: 40, maxPp: 40 }];
    me.stats.spe = win ? 999 : 1;
    res = stepBattle(db, battle, { type: 'move', moveIdx: 0 }, rs, { devMode: false });
  }
  return { battle, res };
}

test('손님 13명: 실존 종 5마리·배울 수 있는 기술 4개·에이스가 최고 레벨, 상금 10,000~13,000원', () => {
  expect(G.TRAINER_IDS).toHaveLength(13);
  expect(Object.keys(data.teams).sort()).toEqual([...G.TRAINER_IDS].sort());
  for (const t of G.TRAINERS) {
    const team = data.teams[t.id];
    expect(team, t.nameKo).toHaveLength(5);
    const levels = team.map((s) => s.level);
    expect(levels.every((lv) => lv >= 61 && lv <= 65) && levels[4] === Math.max(...levels) && levels.filter((lv) => lv === levels[4]).length === 1, t.nameKo).toBe(true);
    expect(new Set(team.map((s) => s.key)).size).toBe(5);
    expect(new Set(team.map((s) => s.item)).size).toBe(5);
    for (const s of team) {
      const sp = db.pokedex.species[s.key];
      const at = `${t.nameKo} ${sp?.nameKo}`;
      expect(Boolean(sp && db.items[s.item]) && new Set(s.moves).size === 4, at).toBe(true);
      for (const m of s.moves) expect(Boolean(db.moves[m]) && (F.canLearn(db, plaza, s.key, m) || F.canLearn(db, data, s.key, m)), `${at} ${m}`).toBe(true);
      expect(existsSync(new URL(`assets/${sp.sprites.front}`, GAME)), at).toBe(true);
    }
    for (const line of [t.hello, t.intro, t.win, t.lose]) expect(line.length > 5 && line.length <= 56, line).toBe(true);
    expect(existsSync(new URL(`assets/${t.sprite}`, GAME)), t.sprite).toBe(true);
    expect(G.prizeOf(data, t.id)).toBeGreaterThanOrEqual(10000);
    expect(G.prizeOf(data, t.id)).toBeLessThanOrEqual(13000);
  }
  for (const path of Object.values(G.PLACE)) expect(existsSync(new URL(`assets/${path}`, GAME)), path).toBe(true);
});

test('오늘 손님: 날짜로 정해지는 4명, 다음 날 바뀌고 13명이 모두 온다', () => {
  const rs = region();
  expect(G.syncDay(rs, NOON)).toBe(true);
  const { lineupIds, dailySeed } = rs.battleground;
  expect([dailySeed, new Set(lineupIds).size]).toEqual(['2026-12-23', 4]);
  expect(G.syncDay(rs, NOON + 3600000)).toBe(false);
  const again = region();
  G.syncDay(again, NOON);
  expect(again.battleground).toEqual(rs.battleground);
  rs.battleground.clearedTodayIds = [lineupIds[0]];
  expect(G.challengeBlock(rs, lineupIds[0])).toContain('이미');
  expect(G.challengeBlock(rs, lineupIds[1])).toBe('');
  expect(G.challengeBlock(rs, G.TRAINER_IDS.find((id) => !lineupIds.includes(id)))).toContain('오지 않은');
  expect(G.syncDay(rs, NOON + DAY)).toBe(true);
  expect(rs.battleground.clearedTodayIds).toEqual([]);
  const seen = new Set();
  for (let i = 0; i < 40; i += 1) { G.syncDay(rs, NOON + i * DAY); rs.battleground.lineupIds.forEach((id) => seen.add(id)); }
  expect(seen.size).toBe(13);
  const before = [...rs.battleground.lineupIds].sort();
  G.rerollGuests(rs, { now: NOON + 39 * DAY });
  expect([...rs.battleground.lineupIds].sort()).not.toEqual(before);
  expect(rs.battleground.clearedTodayIds).toEqual([]);
  expect(G.lockReason(region({ championCleared: false }))).toContain('챔피언');
  expect(G.lockReason(region({ championCleared: false }), true)).toBe('');
});

test('승부: 진짜 파티로 싸워 상금·경험치를 받고 도장을 찍는다. 지면 돈은 그대로, 파티는 쓰러진 채', () => {
  for (const id of G.TRAINER_IDS) {
    const rs = region({ money: 500 });
    G.syncDay(rs, NOON);
    rs.battleground.lineupIds = [id, ...G.TRAINER_IDS.filter((x) => x !== id).slice(0, 3)];
    const exp = rs.party[0].exp;
    const { battle, res } = play(rs, id);
    expect([battle.kind, res.outcome, battle.noGain, battle.stageId], id).toEqual(['boss', 'win', undefined, null]);
    expect(rs.money - 500, id).toBe(G.prizeOf(data, id));
    expect(rs.party[0].exp, id).toBeGreaterThan(exp);
    expect(Object.values(rs.party[0].evs).reduce((a, b) => a + b, 0), id).toBeGreaterThan(0);
    expect(rs.pokedexSeen).toEqual(expect.arrayContaining(data.teams[id].map((s) => s.key)));
    expect(G.finishBattle(rs, battle, 'win', NOON)).toEqual({ first: true, trophy: false });
    expect(rs.battleground).toMatchObject({ clearedTodayIds: [id], defeatedIds: [id], wins: 1 });
    expect(rs.stageProgress.lastBattle).toBeUndefined();
  }
  const rs = region({ money: 500 });
  G.syncDay(rs, NOON);
  const [id] = rs.battleground.lineupIds;
  const { battle, res } = play(rs, id, { win: false });
  expect(res.outcome).toBe('lose');
  expect(res.events.at(-1).text).toContain('승부에서 졌다');
  expect(G.finishBattle(rs, battle, 'lose', NOON)).toEqual({ first: false, trophy: false });
  // The café lets a beaten team rest, so nobody walks out onto the road with only fainted Pokémon.
  expect([rs.money, rs.party[0].hp, rs.battleground.wins, rs.battleground.clearedTodayIds]).toEqual([500, rs.party[0].maxHp, 0, []]);
  expect(G.challengeBlock(rs, id)).toBe('');
  rs.party.forEach((m) => { m.hp = 0; });
  expect(G.challengeBlock(rs, id)).toContain('포켓몬센터');
  // Past midnight: the stamp counts, today's guest list stays open.
  const late = region();
  G.syncDay(late, NOON);
  const run = play(late, late.battleground.lineupIds[0]);
  G.finishBattle(late, run.battle, 'win', NOON + DAY);
  expect(late.battleground).toMatchObject({ dailySeed: '2026-12-24', clearedTodayIds: [], wins: 1 });
  // The thirteenth stamp brings the trophy.
  const last = region();
  G.syncDay(last, NOON);
  const [guest] = last.battleground.lineupIds;
  last.battleground.defeatedIds = G.TRAINER_IDS.filter((x) => x !== guest);
  expect(G.finishBattle(last, play(last, guest).battle, 'win', NOON)).toEqual({ first: true, trophy: true });
  expect(G.allDefeated(last)).toBe(true);
});

test('저장: 깨진 값은 기본값으로, 정상 값은 글자 하나 안 바뀐다', () => {
  const empty = { dailySeed: '', lineupIds: [], clearedTodayIds: [], defeatedIds: [], wins: 0 };
  for (const raw of [undefined, null, [], 'x', {}, { lineupIds: ['roark'], dailySeed: 5 }, { defeatedIds: { a: 1 }, wins: -4 }]) expect(G.normalizeBattleground(raw)).toEqual(empty);
  expect(createEmptyRegionState('sinnoh').battleground).toEqual(empty);
  const rs = region();
  G.syncDay(rs, NOON);
  const [id] = rs.battleground.lineupIds;
  G.finishBattle(rs, play(rs, id).battle, 'win', NOON);
  const text = JSON.stringify(rs.battleground);
  const back = normalizeRegionState(JSON.parse(JSON.stringify(rs)));
  expect(JSON.stringify(back.battleground)).toBe(text);
  back.battleground.defeatedIds.push('buck');
  expect(JSON.stringify(rs.battleground)).toBe(text);
  expect(G.normalizeBattleground({ defeatedIds: ['roark', 'roark', 'nobody', 'buck'], wins: 1 })).toMatchObject({ defeatedIds: ['roark', 'buck'], wins: 2 });
});

test('고급 기술가르침: 광장과 겹치지 않는 기술을 BP·구슬·하트비늘 중 하나로 배운다', () => {
  const slugs = Object.keys(data.tutor);
  expect(slugs.length).toBeGreaterThanOrEqual(12);
  for (const [slug, t] of Object.entries(data.tutor)) {
    expect(Boolean(db.moves[slug]) && !plaza.tutor[slug] && t.bp > 0 && t.scales > 0 && U.SPHERE_COLORS.includes(t.sphere[0]) && t.sphere[1] <= U.SPHERE_MAX, slug).toBe(true);
    expect(t.also.length > 0 && t.also.every((k) => db.pokedex.species[k]), slug).toBe(true);
  }
  const rs = region({ bag: { 'heart-scale': 4 } });
  const learn = (slug, coin) => F.teachTutor(db, data, rs, 0, slug, 0, G.COINS[coin]);
  const offers = F.tutorMoves(db, data, rs.party[0]);
  const offer = (slug) => offers.find((o) => o.slug === slug);
  expect(offers.map((o) => o.slug)).toEqual(expect.arrayContaining(['iron-tail', 'dual-chop', 'stealth-rock']));
  expect(learn('iron-tail', 'bp').reason).toContain('BP');
  rs.frontier.bp = 30;
  expect(learn('iron-tail', 'bp').ok).toBe(true);
  expect([rs.party[0].moves[0].slug, rs.frontier.bp]).toEqual(['iron-tail', 30 - offer('iron-tail').bp]);
  expect(learn('iron-tail', 'bp').ok).toBe(false);
  expect(learn('dual-chop', 'scale').ok).toBe(true);
  expect(rs.bag['heart-scale']).toBe(4 - offer('dual-chop').scales);
  const [color, need] = offer('stealth-rock').sphere;
  expect(learn('stealth-rock', 'sphere').reason).toContain('구슬');
  U.addSphere(rs, color, need - 5);
  U.addSphere(rs, color, 5);
  U.addSphere(rs, color, 60);
  expect(learn('stealth-rock', 'sphere').ok).toBe(true);
  expect(rs.underground.spheres[color]).toEqual([60]);
  expect(learn('foul-play', 'bp').ok).toBe(false);
});

/* ------------------------------------------------------------------ */
/* Screens                                                             */
/* ------------------------------------------------------------------ */

async function openGame(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !m.location().url.endsWith('/favicon.ico')) errors.push(`${m.text()} ${m.location().url}`); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  await page.setViewportSize({ width: 1280, height: 800 });
  const boot = async (saved = null, fast = true) => {
    await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
    await page.addStyleTag({ url: '/v2/style.css' });
    await page.evaluate(async ([keep, quick]) => {
      window.__pkFastAnim = quick;
      document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
      const { mount } = await import('/v2/games/pokemon/main.mjs');
      await mount(document.querySelector('.game-host'), {
        store: { key: 'dc-game:pokemon:battleground-test', set() {} }, points: { balance: () => 500, spend: () => true }, user: { isAdmin: true },
      });
      if (keep) await window.__pkDebug.setState(keep);
    }, [saved, fast]);
  };
  await boot();
  const state = () => page.evaluate(() => window.__pkDebug.getState());
  const change = (fn, arg) => page.evaluate(async ([source, value]) => {
    const { createMon: make } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const save = window.__pkDebug.getState();
    // eslint-disable-next-line no-new-func
    new Function('rs', 'arg', 'mon', 'save', `return (${source})(rs, arg, mon, save)`)(save.regions.sinnoh, value, (k, lv, o) => make(window.__pkDebug.getDb(), k, lv, { shiny: false, ...o }), save);
    await window.__pkDebug.setState(save);
  }, [fn.toString(), arg]);
  await change((rs, _, mon, save) => {
    save.currentRegion = 'sinnoh';
    const { stages } = window.__pkDebug.getDb().story;
    Object.assign(rs, {
      started: true, championCleared: true, stageId: 'bz_survival_area', activeBattle: null, bag: { potion: 5, 'heart-scale': 2 }, playerName: '재효', money: 1000,
      completedStages: [...stages.filter((s) => !s.postgame && !s.side).map((s) => s.id), ...stages.filter((s) => s.id === 'pg_fight_area' || s.id.startsWith('bz_')).map((s) => s.id)],
      stageProgress: { dialogueIdx: 100, afterDialogueIdx: 100, trainerIdx: 100, bossDone: true, rivalDone: true, wildBossDone: true },
      party: [mon('445', 72, { heldItem: 'leftovers' }), mon('448', 60), mon('143', 55)],
    });
  });
  const shot = async (name) => { if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/${name}.png` }); };
  const bg = (key, value) => page.locator(value == null ? `[data-bg-${key}]` : `[data-bg-${key}="${value}"]`);
  const open = async (id) => { await openPlace(page, id); await expect(page.locator(`[data-pk-modal="${id}"]`)).toBeVisible(); };
  return { errors, boot, state, change, shot, bg, open, region: async () => (await state()).regions.sinnoh };
}

async function checkLayout(page, name) {
  for (const width of [320, 360, 390, 420, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.waitForTimeout(40);
    const bad = await page.evaluate(() => {
      const out = [];
      const root = document.querySelector('.pk-bgw');
      if (document.documentElement.scrollWidth > innerWidth) out.push(`page ${document.documentElement.scrollWidth}`);
      const box = root.getBoundingClientRect();
      if (box.left < 0 || box.right > innerWidth + 0.5) out.push('panel');
      for (const n of root.querySelectorAll('*')) {
        const r = n.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        const label = `${n.tagName}.${n.className} "${(n.textContent || '').slice(0, 20)}"`;
        if (r.left < box.left - 0.5 || r.right > box.right + 0.5) out.push(`out ${label}`);
        if (n.tagName === 'BUTTON' && r.height < 39.5) out.push(`${r.height.toFixed(1)}px ${label}`);
        if ([...n.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim()) && parseFloat(getComputedStyle(n).fontSize) < 11) out.push(`${getComputedStyle(n).fontSize} ${label}`);
        if (n.scrollWidth > n.clientWidth + 1 && n.clientWidth && getComputedStyle(n).overflowX !== 'visible') out.push(`cut ${label}`);
        if (n.tagName === 'IMG' && n.complete && !n.naturalWidth) out.push(`image ${n.src}`);
      }
      return [...new Set(out)].slice(0, 12);
    });
    if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/w${width}-${name}.png` });
    expect(bad, `${name} ${width}`).toEqual([]);
  }
  if (process.env.PK_SHOTS_DIR) {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/dark-${name}.png` });
    await page.evaluate(() => { delete document.documentElement.dataset.theme; });
    await page.waitForTimeout(250);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
}

/** Ends the battle on screen: `win` = one hit per foe, otherwise the whole party goes down. */
async function finish(page, g, win) {
  const fightBtn = page.locator('.pk-cmd-fight');
  for (let i = 0; i < 20 && (await g.region()).activeBattle; i += 1) {
    await g.change((rs, w) => {
      const b = rs.activeBattle;
      if (!b) return;
      for (const m of b.enemySide.team) Object.assign(m, { hp: Math.min(m.hp, w ? 1 : 999), status: null, heldItem: null, ability: 'pressure', moves: [{ slug: w ? 'splash' : 'swift', pp: 40, maxPp: 40 }], stats: { ...m.stats, spe: w ? 1 : 999 } });
      b.playerSide.team.forEach((m, n) => {
        Object.assign(m, { hp: w ? m.maxHp : n === b.playerSide.activeIdx ? 1 : 0, status: null, heldItem: null, moves: [{ slug: w ? 'dark-pulse' : 'splash', pp: 20, maxPp: 20 }], stats: { ...m.stats, spe: w ? 999 : 1 } });
      });
    }, win);
    await expect(fightBtn).toBeEnabled();
    await fightBtn.click();
    await page.locator('.pk-move-btn').first().click();
    await expect.poll(async () => !(await g.region()).activeBattle || (await fightBtn.isEnabled().catch(() => false)), { timeout: 15000 }).toBe(true);
  }
  expect((await g.region()).activeBattle).toBeNull();
}

test('화면: 서바이벌에리어 → 승부처 → 새로고침 → 승리 → 오늘 완료, 지면 카페로 돌아온다', async ({ page }) => {
  test.setTimeout(120000);
  const g = await openGame(page);
  const { bg, shot } = g;
  await shot('bg-town');
  await g.open('battleground');
  await expect(bg('guest')).toHaveCount(4);
  await shot('bg-today-1280');
  // The window is as tall as what is in it (its class once was that of the stage picture, which fills everything).
  expect(await page.evaluate(() => document.querySelector('.pk-bgw').getBoundingClientRect().bottom - document.querySelector('.pk-bg-body').getBoundingClientRect().bottom)).toBeLessThan(24);
  await checkLayout(page, 'bg-today');
  const [first, second] = (await g.region()).battleground.lineupIds;
  await bg('fight', first).click();
  await expect(page.locator('.pk-cmd-fight')).toBeEnabled();
  const battle = (await g.region()).activeBattle;
  expect([battle.kind, battle.special.kind, battle.special.trainerId, battle.enemySide.team.length, battle.noGain]).toEqual(['boss', 'battleground', first, 5, undefined]);
  await expect(page.locator('.pk-cmd-btn', { hasText: '가방' })).toBeEnabled();
  await shot('bg-battle-1280');
  await g.boot(await g.state());
  await expect(page.locator('.pk-cmd-fight')).toBeEnabled();
  expect((await g.region()).activeBattle.enemySide.team.map((m) => m.uid)).toEqual(battle.enemySide.team.map((m) => m.uid));
  await finish(page, g, true);
  // EXP may bring move questions first.
  for (let i = 0; i < 12 && !(await bg('talk').isVisible()); i += 1) {
    const skip = page.locator('[data-pk-learn-skip="yes"], [data-pk-modal="move-learn"] .pk-modal-foot button').last();
    if (await skip.isVisible()) await skip.click();
    await page.waitForTimeout(100);
  }
  await expect(bg('talk', 'win')).toContainText('도장');
  await expect(bg('fight', first)).toBeDisabled();
  await expect(bg('fight', first)).toHaveText('오늘은 이겼어요');
  await shot('bg-won-1280');
  await checkLayout(page, 'bg-won');
  let rs = await g.region();
  expect(rs.battleground).toMatchObject({ clearedTodayIds: [first], defeatedIds: [first], wins: 1 });
  expect(rs.money - 1000).toBe(G.prizeOf(data, first));
  expect(rs.stageId).toBe('bz_survival_area');
  await bg('fight', second).click();
  await expect(page.locator('.pk-cmd-fight')).toBeEnabled();
  await finish(page, g, false);
  await expect(bg('talk', 'lose')).toBeVisible();
  await expect(bg('talk', 'lose')).toContainText('건강해졌어요');
  await expect(bg('tired')).toHaveCount(0);
  await expect(bg('fight', second)).toBeEnabled();
  await shot('bg-lost-1280');
  const after = await g.region();
  expect([after.money, after.stageId, after.party.every((m) => m.hp === m.maxHp)]).toEqual([rs.money, 'bz_survival_area', true]);
  expect(g.errors).toEqual([]);
});

test('화면: VS 컷인, 도장판·트로피, 트레이너 카드, 잠김, 개발자 새로고침과 되돌리기', async ({ page }) => {
  test.setTimeout(120000);
  const g = await openGame(page);
  const { bg, shot } = g;
  const tab = async () => { await g.open('battleground'); await bg('tab', 'stamps').click(); };
  await g.change((rs, ids) => { rs.battleground.defeatedIds = ids; rs.battleground.wins = 9; }, G.TRAINER_IDS.slice(0, 5));
  await tab();
  await expect(bg('stamp')).toHaveCount(13);
  await expect(bg('trophy', '0')).toContainText('8명');
  await shot('bg-stamps-1280');
  await checkLayout(page, 'bg-stamps');
  await g.change((rs, ids) => { rs.battleground.defeatedIds = ids; rs.battleground.wins = 13; }, G.TRAINER_IDS);
  await tab();
  await expect(bg('trophy', '1')).toContainText('올클리어 트로피');
  await shot('bg-trophy-1280');
  await page.locator('.pk-close-btn').first().click();
  await page.evaluate(() => window.__pkDebug.openMenu('cards'));
  const line = page.locator('[data-pk-zone="battleground:13/13"]');
  await expect(line).toContainText('올클리어 트로피');
  await expect(page.locator('[data-pk-print]')).toHaveCount(5);
  await line.hover();
  await shot('bg-card-1280');
  await page.setViewportSize({ width: 320, height: 780 });
  await line.hover();
  await shot('w320-bg-card');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.setViewportSize({ width: 1280, height: 800 });

  await g.change((rs) => { rs.championCleared = false; });
  await g.open('battleground');
  await expect(bg('lock')).toContainText('챔피언');
  await expect(bg('guest')).toHaveCount(0);
  await page.locator('.pk-close-btn').first().click();

  // Developer mode: open at once, other guests on demand, and switching it off gives the save back byte for byte.
  await g.change((rs) => { rs.battleground.defeatedIds = ['mira']; rs.battleground.wins = 2; });
  const keep = JSON.stringify((await g.region()).battleground);
  const frontier = JSON.stringify((await g.region()).frontier);
  const flip = async (want) => {
    await page.evaluate(() => window.__pkDebug.openMenu('dev'));
    await page.locator('.pk-modal').getByRole('switch').first().click();
    await expect.poll(async () => Boolean((await g.state()).devMode)).toBe(want);
    await page.locator('.pk-close-btn').first().click();
  };
  await flip(true);
  await g.change((rs) => { rs.stageId = 'bz_survival_area'; delete rs.currentFlyId; });
  await g.open('battleground');
  const before = (await g.region()).battleground.lineupIds.join();
  await bg('reroll').click();
  await expect.poll(async () => (await g.region()).battleground.lineupIds.join()).not.toBe(before);
  await shot('bg-dev-1280');
  await page.locator('.pk-close-btn').first().click();
  await flip(false);
  expect(JSON.stringify((await g.region()).battleground)).toBe(keep);
  expect(JSON.stringify((await g.region()).frontier)).toBe(frontier);

  // The cut-in with real motion.
  await g.change((rs) => { rs.championCleared = true; });
  await page.evaluate(() => { window.__pkFastAnim = false; });
  await g.open('battleground');
  const [id] = (await g.region()).battleground.lineupIds;
  await bg('fight', id).click();
  await expect(page.locator('.pk-vs-active')).toBeVisible();
  await expect(page.locator('.pk-vs-active')).toContainText(G.trainerOf(id).nameKo);
  await page.waitForTimeout(700);
  await shot('bg-vs-1280');
  await page.locator('.pk-vs-active').click();
  await expect(page.locator('.pk-cmd-fight')).toBeEnabled({ timeout: 20000 });
  expect(g.errors).toEqual([]);
});

test('화면: 기술가르침 집 — 내는 것을 골라 배우고, 모자라면 얼마나 모자란지 보인다', async ({ page }) => {
  const g = await openGame(page);
  const { bg, shot } = g;
  const teach = (slug) => page.locator(`[data-fr-teach="${slug}"]`);
  await g.change((rs) => { rs.frontier.bp = 7; rs.underground.spheres.red = [30, 20]; });
  await g.open('survival_tutor');
  await page.locator('[data-pk-fac-pick="0"]').click();
  await expect(teach('iron-tail')).toBeDisabled();
  await expect(page.locator('.pk-fr-row', { has: teach('iron-tail') })).toContainText('3 BP 모자라요');
  await expect(teach('stealth-rock')).toBeEnabled();
  await shot('bg-tutor-1280');
  await checkLayout(page, 'bg-tutor-bp');
  await bg('coin', 'sphere').click();
  await expect(bg('have', 'sphere')).toContainText('빨강구슬 50');
  await expect(teach('dual-chop')).toBeEnabled();
  await checkLayout(page, 'bg-tutor-sphere');
  await teach('dual-chop').click();
  await page.getByRole('button', { name: /잊/ }).first().click();
  await expect.poll(async () => (await g.region()).party[0].moves.some((m) => m.slug === 'dual-chop')).toBe(true);
  expect((await g.region()).underground.spheres.red).toEqual([]);
  await expect(bg('have', 'sphere')).toContainText('빨강구슬 0');
  await bg('coin', 'scale').click();
  await teach('stealth-rock').click();
  await page.getByRole('button', { name: /잊/ }).nth(1).click();
  await expect(bg('have', 'scale')).toContainText('0개');
  const end = await g.region();
  expect([end.bag['heart-scale'], end.frontier.bp]).toEqual([undefined, 7]);
  expect(g.errors).toEqual([]);
});
