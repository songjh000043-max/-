/** 저장은 서버에만 (사용자 2026-12-27): 최신 모험을 받아야 시작하고, 두 곳에서 하면 하나를 고르고, 저장되지 않는 동안은 늘 보인다. */
import { test, expect } from '@playwright/test';
import {
  createServerSave, hasProgress, packSave, playedElsewhere, readServer, startCandidates, unpackSave,
} from '../../public/v2/games/pokemon/engine/cloud.mjs';
import { guestKeyOf } from '../../public/v2/games/pokemon/engine/device_save.mjs';
import { createEmptySave, normalizeRegionState, normalizeSave, resetAllGameSave } from '../../public/v2/games/pokemon/engine/state.mjs';
import { installServer, onServer, openGame, patchState } from './games-kit.mjs';

const GAPS = { soon: 5, calm: 40, battle: 120, retry: [10, 20, 30] };
const nap = (ms) => new Promise((done) => { setTimeout(done, ms); });
const adventure = (money, extra = {}) => {
  const save = normalizeSave(createEmptySave());
  save.currentRegion = 'sinnoh';
  Object.assign(save.regions.sinnoh, { started: true, money, ...extra });
  return save;
};
const moneyOf = (save) => save.regions.sinnoh.money;

/** The server: `mode` = ok | down (nothing arrives) | mute (it arrives, the answer does not). */
function server() {
  const s = { doc: null, saves: 0, mode: 'ok' };
  s.api = {
    load: async () => { if (s.mode === 'down') throw new Error('offline'); return s.doc && { ...s.doc }; },
    save: async (data, base) => {
      if (s.mode === 'down') throw new Error('offline');
      if ((s.doc?.rev ?? null) !== base) return { ok: false, conflict: true };
      s.saves += 1;
      s.doc = { rev: (base ?? 0) + 1, savedAt: Date.now(), data };
      if (s.mode === 'mute') throw new Error('no answer');
      return { ok: true, rev: s.doc.rev };
    },
  };
  s.money = async () => (s.doc ? moneyOf((await unpackSave(s.doc.data)).save) : null);
  return s;
}
let windows = 0;
/** One window on the save. `open()` = the gate: it goes on from what the server has. */
function player(s, over = {}) {
  const p = { save: normalizeSave(createEmptySave()), seen: [], asked: [], id: `w${windows += 1}` };
  p.sync = createServerSave({
    cloud: s.api, session: { id: p.id, tab: `t-${p.id}` }, getSave: () => p.save, gaps: GAPS,
    onStatus: (now) => p.seen.push(now), onElsewhere: (remote) => p.asked.push(remote), ...over,
  });
  p.open = async () => {
    const remote = await readServer(s.api);
    if (remote) p.save = normalizeSave(remote.save);
    p.sync.begin({ rev: remote?.rev ?? null });
  };
  p.play = (money) => {
    p.save.currentRegion = 'sinnoh';
    Object.assign(p.save.regions.sinnoh, { started: true, money });
    p.sync.changed();
  };
  return p;
}

test('한 것은 저절로 서버에 올라가고, 다른 기기는 거기서 이어진다', async () => {
  const s = server();
  const a = player(s), b = player(s);
  await a.open();
  await nap(20);
  expect(s.doc).toBe(null); // nothing begun: nothing to keep
  a.play(100);
  await expect.poll(s.money).toBe(100);
  await a.sync.flush({ leaving: true });
  await b.open();
  expect(moneyOf(b.save)).toBe(100);
  b.play(250);
  await expect.poll(s.money).toBe(250);
  expect([a.asked.length, b.asked.length]).toEqual([0, 0]);
  // The save is packed, and says who wrote it.
  const body = JSON.parse(s.doc.data);
  expect([body.format, body.save, body.session.id]).toEqual([2, undefined, b.id]);
  expect(s.doc.data.length).toBeLessThan(JSON.stringify(b.save).length / 2);
});

test('쉬지 않고 해도 저장은 띄엄띄엄 하고, 마지막 것은 꼭 올라간다', async () => {
  const s = server();
  const a = player(s, { inBattle: () => true });
  await a.open();
  const from = Date.now();
  for (let i = 1; i <= 60; i += 1) { a.play(i); await nap(5); }
  const { saves } = s;
  expect(saves).toBeGreaterThan(1);
  // By the time it really took (a busy computer needs more than 300 ms), and twice per battle gap at most: a turn taken while a save is on its way may bring one more.
  expect(saves).toBeLessThanOrEqual(2 * Math.ceil((Date.now() - from) / GAPS.battle) + 1);
  expect(saves).toBeLessThan(30);
  await expect.poll(s.money).toBe(60);
  a.sync.close();
});

test('연결이 끊겨도 계속 하고, 다시 연결되면 그동안의 것이 모두 저장된다', async () => {
  const s = server();
  const a = player(s);
  await a.open();
  a.play(100);
  await expect.poll(s.money).toBe(100);
  s.mode = 'down';
  a.play(200);
  await expect.poll(() => a.sync.status()).toBe('offline');
  a.play(300);
  a.play(400);
  await nap(60);
  expect(await s.money().catch(() => 100)).toBe(100);
  s.mode = 'ok';
  await expect.poll(s.money).toBe(400);
  expect(a.sync.status()).toBe('saved');
  expect(a.seen.filter((x) => x === 'offline')).toHaveLength(1);
  // It arrived, only the answer was lost: neither taken for another window nor sent over something newer.
  s.mode = 'mute';
  a.play(500);
  await expect.poll(() => a.seen.filter((x) => x === 'offline').length).toBe(2);
  s.mode = 'ok';
  a.play(600);
  await expect.poll(s.money).toBe(600);
  expect(a.asked).toEqual([]);
});

test('나가는 인사가 못 갔어도, 돌아와서 한 것은 저절로 올라간다', async () => {
  const s = server();
  let at = 1e6;
  const a = player(s, { now: () => at });
  await a.open(); a.play(100); await a.sync.flush();
  // The phone sleeps: the goodbye fails, and what comes after it is long out of time.
  s.mode = 'down';
  expect(await a.sync.flush({ leaving: true })).toBe('offline');
  at += 10 * 60000;
  await expect.poll(() => a.sync.status()).toBe('saved'); // nothing was missing
  s.mode = 'ok';
  a.play(200);
  at += 60000;
  await expect.poll(s.money).toBe(200);
  expect(JSON.parse(s.doc.data).session.open).toBe(true); // it plays on
});

test('기기의 시계를 뒤로 돌려도 저장이 멈추지 않는다', async () => {
  const s = server();
  let at = 1e9;
  const a = player(s, { now: () => at });
  await a.open(); a.play(100); await a.sync.flush();
  at -= 3600000;
  a.play(200);
  await expect.poll(s.money, { timeout: 1000 }).toBe(200);
  a.sync.close();
});

test('포인트를 셋 쓰면 기다리지 않고 저장하고, 답이 늦으면 저장되지 않는다고 여긴다', async () => {
  const s = server();
  const spent = (save) => save.regions.sinnoh.pointsSpent || 0;
  const a = player(s, { spentOf: spent, gaps: { ...GAPS, calm: 60000, slow: 40 } });
  await a.open(); a.play(100); await a.sync.flush();
  for (const n of [1, 2]) { a.save.regions.sinnoh.pointsSpent = n; a.play(100 + n); }
  await nap(60);
  expect(await s.money()).toBe(100);
  a.save.regions.sinnoh.pointsSpent = 3;
  a.play(103);
  await expect.poll(s.money, { timeout: 1000 }).toBe(103);
  // A request that hangs: told before it fails, and all is well when it arrives after all.
  const { save } = s.api;
  let go;
  s.api.save = async (...x) => { await new Promise((ok) => { go = ok; }); return save(...x); };
  a.play(104);
  const sending = a.sync.flush();
  await expect.poll(() => a.sync.status()).toBe('offline');
  go();
  expect([await sending, a.sync.status(), await s.money()]).toEqual(['saved', 'saved', 104]);
  a.sync.close();
});

test('같은 페이지의 지난 게임이 보낸 것이 늦게 닿아도 다른 창으로 여기지 않는다', async () => {
  const s = server();
  const a = player(s);
  await a.open(); a.play(100); await a.sync.flush();
  const b = player(s, { ours: (other) => other?.id === a.id });
  await b.open();
  a.play(150);
  await a.sync.flush(); // lands after the new game has read the server
  b.play(160);
  expect(await b.sync.flush()).toBe('saved');
  expect([b.asked.length, await s.money()]).toEqual([0, 160]);
});

test('보내는 중에 더 한 것까지 올라가야 저장됐다고 한다. 멈췄던 저장은 다시 이어진다', async () => {
  const s = server();
  const a = player(s);
  await a.open(); a.play(100);
  const first = a.sync.flush();
  a.play(200);
  const second = a.sync.flush();
  expect([await first, await second]).toEqual(['saved', 'saved']);
  expect(await s.money()).toBe(200);
  // Closed without a connection; a game that wanted to go on with it never opened.
  s.mode = 'down';
  a.play(300);
  expect(await a.sync.close()).toBe('offline');
  await a.sync.halt();
  s.mode = 'ok';
  await nap(80);
  expect(await s.money()).toBe(200);
  a.sync.resume();
  await expect.poll(s.money).toBe(300);
});

test('보내는 중에 바뀐 것은 간격을 지켜 다음에 가고, 포인트를 셋 더 썼으면 바로 간다', async () => {
  const spent = (save) => save.regions.sinnoh.pointsSpent || 0;
  /** A game whose first save is on its way for longer than `soon`, with `more` done meanwhile. */
  const during = async (calm, more) => {
    const s = server();
    const { save } = s.api;
    s.api.save = async (...x) => { await nap(60); return save(...x); };
    const a = player(s, { spentOf: spent, gaps: { ...GAPS, calm, battle: calm } });
    await a.open(); a.play(100);
    const first = a.sync.flush();
    await nap(10);
    more(a);
    expect(await first).toBe('saved');
    expect([s.saves, await s.money(), a.sync.status()]).toEqual([1, 100, 'saving']);
    return { s, a };
  };
  const calm = await during(600, (a) => a.play(200));
  await nap(250); // far longer than one more save takes, and still inside the gap
  expect([calm.s.saves, calm.a.sync.status()]).toEqual([1, 'saving']);
  await expect.poll(calm.s.money, { timeout: 3000 }).toBe(200);
  await expect.poll(() => calm.a.sync.status()).toBe('saved');
  expect(calm.s.saves).toBe(2);
  const urgent = await during(60000, (a) => { a.save.regions.sinnoh.pointsSpent = 3; a.play(300); });
  await expect.poll(urgent.s.money, { timeout: 1000 }).toBe(300);
  await urgent.a.sync.flush();
  expect([urgent.s.saves, urgent.a.sync.status()]).toEqual([2, 'saved']);
  await Promise.all([calm.a.sync.close(), urgent.a.sync.close()]);
});

test('서버가 받지 않는 저장은 연결 탓으로 말하지 않고, 자꾸 다시 보내지 않는다', async () => {
  const s = server();
  const a = player(s);
  await a.open(); a.play(100); await a.sync.flush();
  let tries = 0;
  const { save } = s.api;
  s.api.save = async () => { tries += 1; throw Object.assign(new Error('quota'), { code: 'resource-exhausted' }); };
  a.play(200);
  expect(await a.sync.flush()).toBe('offline');
  await nap(120);
  expect([tries, a.sync.refused()]).toEqual([1, true]);
  s.api.save = save;
  expect(await a.sync.flush()).toBe('saved');
  expect([await s.money(), a.sync.refused()]).toEqual([200, false]);
  a.sync.close();
});

test('두 곳에서 하면 늦게 저장한 쪽이 멈추고 묻는다: 이 창으로도, 다른 곳으로도 이어진다', async () => {
  const s = server();
  const a = player(s), b = player(s);
  await a.open(); a.play(100); await a.sync.flush(); await b.open();
  b.play(200); await b.sync.flush();
  a.play(150);
  expect(await a.sync.flush()).toBe('elsewhere');
  expect([a.asked.length, a.sync.status(), await s.money()]).toEqual([1, 'elsewhere', 200]);
  a.play(160);
  await nap(60);
  expect([a.asked.length, await s.money()]).toEqual([1, 200]); // asked once, and nothing is written over
  expect(await a.sync.takeOver(a.asked[0].rev)).toBe('saved');
  expect(await s.money()).toBe(160);
  // Now b is the one that finds out, and takes the other adventure.
  b.play(210);
  expect(await b.sync.flush()).toBe('elsewhere');
  b.save = normalizeSave(b.asked[0].save);
  b.sync.begin({ rev: b.asked[0].rev, unsent: true });
  await expect.poll(async () => (await readServer(s.api)).session.id).toBe(b.id);
  expect(await s.money()).toBe(160);
  // Took over a version that is old by now: it asks again.
  a.play(170);
  b.play(300); await b.sync.flush();
  expect(await a.sync.takeOver(2)).toBe('elsewhere');
  expect(await s.money()).toBe(300);
});

test('세 창이 끊기고 이어지며 아무렇게나 해도, 저장됐다고 한 것은 하나도 사라지지 않는다 (60판)', async () => {
  let seed = 7;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
  let lost = 0, kept = 0, refused = 0;
  for (let game = 0; game < 60; game += 1) {
    const s = server();
    const ps = [player(s), player(s), player(s)];
    for (const p of ps) { await p.open(); p.mine = []; p.save.regions.sinnoh.badges = []; }
    const sure = new Set();
    for (let n = 0; n < 16; n += 1) {
      const p = ps[rnd(3)];
      s.mode = ['ok', 'ok', 'ok', 'down', 'mute'][rnd(5)];
      const id = `${n}`;
      p.save.regions.sinnoh.started = true;
      p.save.regions.sinnoh.badges.push(id);
      p.mine.push(id);
      p.sync.changed();
      const res = await p.sync.flush({ leaving: rnd(3) === 0 });
      if (res === 'saved') { p.mine.forEach((x) => sure.add(x)); p.mine = []; kept += 1; }
      if (res === 'elsewhere') {
        refused += 1;
        s.mode = 'ok';
        p.mine = [];
        await p.open();
        p.save.regions.sinnoh.badges ||= [];
      }
    }
    s.mode = 'ok';
    const { save } = await readServer(s.api);
    if ([...sure].some((id) => !save.regions.sinnoh.badges.includes(id))) lost += 1;
    for (const p of ps) await p.sync.halt();
  }
  expect(lost).toBe(0);
  expect(kept).toBeGreaterThan(150);
  expect(refused).toBeGreaterThan(40);
});

test('개발자 모드에서는 보내지 않고, 모두 처음부터는 서버에도 남는다', async () => {
  const s = server();
  let dev = false;
  const a = player(s, { blocked: () => dev });
  await a.open(); a.play(100); await a.sync.flush();
  dev = true;
  a.play(9e9);
  expect(await a.sync.flush()).toBe('idle');
  dev = false;
  expect(await s.money()).toBe(100);
  a.play(180);
  expect(await a.sync.flush()).toBe('saved');
  expect(await s.money()).toBe(180);
  resetAllGameSave(a.save);
  a.sync.changed();
  expect(await a.sync.flush()).toBe('saved');
  expect(hasProgress((await readServer(s.api)).save)).toBe(false);
});

test('읽지 못하는 저장은 새 게임으로 여기지 않고, 전 버전의 저장은 읽는다', async () => {
  const old = await unpackSave(JSON.stringify({ format: 1, save: adventure(77) }));
  expect([moneyOf(old.save), old.session]).toEqual([77, null]);
  await expect(unpackSave(JSON.stringify({ format: 99, z: '' }))).rejects.toMatchObject({ name: 'NewerSaveError' });
  for (const bad of ['', '{}', 'null', JSON.stringify({ format: 2, z: '!!' }), JSON.stringify({ format: 2 })]) await expect(unpackSave(bad), bad).rejects.toThrow();
  const save = adventure(5, { speedMode: true });
  Object.assign(save, { devMode: true, devBackup: { sinnoh: {} } });
  const back = (await unpackSave(await packSave(save, { id: 'x' }))).save;
  expect([back.devMode, back.devBackup, back.regions.sinnoh.speedMode]).toEqual([undefined, undefined, true]);
});

test('시작할 모험: 서버에 이미 있는 것은 묻지 않고, 더 나아간 것과 따로 한 것만 가린다', () => {
  const remote = { rev: 5, savedAt: 1, save: adventure(500) };
  const ids = (x) => startCandidates(x).map((c) => c.id);
  const own = (money, note) => ({ save: adventure(money), note });
  expect(ids({})).toEqual([]);
  expect(ids({ remote })).toEqual(['server']);
  expect(ids({ own: own(100, null) })).toEqual(['own']); // never sent: it moves to the server
  expect(ids({ own: own(100, { rev: 3, dirty: false }) })).toEqual(['own']); // the server has lost it
  expect(ids({ remote, own: own(400, { rev: 4, dirty: false }) })).toEqual(['server']); // an older copy
  expect(ids({ remote, own: own(600, { rev: 5, dirty: true }) })).toEqual(['own']); // further on
  expect(ids({ remote, own: own(600, { rev: 4, dirty: true }) })).toEqual(['server', 'own']); // both went on
  expect(ids({ remote, own: own(500, null) })).toEqual(['server']); // the same
  const begunAnew = (rev) => ({ save: normalizeSave(createEmptySave()), note: { rev, dirty: true } });
  expect([ids({ remote, own: begunAnew(5) }), ids({ remote, own: begunAnew(4) })]).toEqual([['own'], ['server']]);
  expect(ids({ remote, own: begunAnew(5), guest: own(50) })).toEqual(['guest']);
  expect(ids({ remote, guest: own(50) })).toEqual(['server', 'guest']);
  expect(ids({ guest: own(50) })).toEqual(['guest']);
  expect(ids({ remote: { ...remote, save: normalizeSave(createEmptySave()) }, guest: own(50) })).toEqual(['guest']);
  expect(ids({ remote, guest: { save: normalizeSave(createEmptySave()) } })).toEqual(['server']);
  expect(guestKeyOf('dc-game:pokemon:v2:account:abc')).toBe('dc-game:pokemon:v2:guest');
  expect([guestKeyOf('dc-game:pokemon:v2:guest'), guestKeyOf('dc-game:pokemon:kit')]).toEqual([null, null]);
  const now = 1e9, at = (ago, session, alone = null) => playedElsewhere({ savedAt: now - ago, session }, { id: 'me', tab: 'T', device: 'D' }, alone, now);
  expect([at(1000, { tab: 'U', open: true }), at(1000, { tab: 'U', open: false }), at(1000, { tab: 'T', open: true }), at(4 * 60000, { tab: 'U', open: true }), at(0, null)])
    .toEqual([true, false, false, false, false]);
  // This device's own last save: another window's only when one is still there (a tab that was copied has the same name).
  const mine = { tab: 'U', device: 'D', open: true };
  expect([at(1000, mine, true), at(1000, mine, false), at(1000, { ...mine, tab: 'T' }, false), at(1000, { ...mine, device: 'E' }, true)]).toEqual([false, true, true, true]);
});

test('대회 배틀이 끝난 채 정산 없이 남은 저장은 풀숲 조사로 이어진다', () => {
  const run = { leadUid: 'm1', npcs: Array.from({ length: 5 }, (_, id) => ({ id, score: 1, species: '10' })), balls: 9, phase: 'battle' };
  const phase = (activeBattle) => normalizeRegionState({ started: true, activeBattle, bugContest: { run } }, 'johto').bugContest.run.phase;
  expect([phase(null), phase({ kind: 'wild' })]).toEqual(['walk', 'battle']);
});

// --- On screen ---------------------------------------------------------------

const ACCOUNT = 'dc-game:pokemon:v2:account:me';
const GUEST = 'dc-game:pokemon:v2:guest';
const URL_ = `http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`;

/** A page with the site's place for a game. `login(key)` mounts it anew as that account, null = nobody. */
async function site(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(URL_);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(installServer);
  await page.evaluate(async () => {
    window.__pkFastAnim = true;
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    window.login = async (key, guest) => {
      window.game?.unmount();
      document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
      window.game = await mount(document.querySelector('.game-host'), {
        user: { email: key ? 'a@b.c' : '' }, toast() {},
        cloud: key ? window.__pkServer(key) : null, store: { key: key || guest, set() {} }, points: { balance: () => 50, spend: () => true },
      });
    };
    window.adventure = async (stageId, level) => {
      const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
      const { createEmptySave } = await import('/v2/games/pokemon/engine/state.mjs');
      const { loadRegion } = await import('/v2/games/pokemon/engine/region.mjs');
      const save = window.__pkDebug?.getState() || createEmptySave();
      save.currentRegion = 'sinnoh';
      Object.assign(save.regions.sinnoh, {
        started: true, stageId, completedStages: [stageId], pokedexCaught: ['399'], party: [createMon(await loadRegion('sinnoh'), '399', level)],
        stageProgress: { dialogueIdx: 100, afterDialogueIdx: 100, trainerIdx: 100, bossDone: true, rivalDone: true },
      });
      return save;
    };
    window.play = async (stageId, level) => { await window.__pkDebug.setState(await window.adventure(stageId, level)); };
    /** As versions before 2026-12-27 left it. */
    window.leave = async (key, save, note) => {
      const db = await new Promise((ok) => { const r = indexedDB.open('dc-game-pokemon', 1); r.onupgradeneeded = () => r.result.createObjectStore('saves'); r.onsuccess = () => ok(r.result); });
      const tx = db.transaction('saves', 'readwrite');
      tx.objectStore('saves').put({ ...save, savedBy: 'old', savedNo: 3 }, key);
      if (note) tx.objectStore('saves').put(note, `${key}:cloud`);
      await new Promise((ok) => { tx.oncomplete = ok; });
      db.close();
    };
    window.onDevice = async () => {
      if (!(await indexedDB.databases()).some((d) => d.name === 'dc-game-pokemon')) return [];
      const db = await new Promise((ok) => { const r = indexedDB.open('dc-game-pokemon'); r.onsuccess = () => ok(r.result); });
      const keys = await new Promise((ok) => { const r = db.transaction('saves').objectStore('saves').getAllKeys(); r.onsuccess = () => ok(r.result); });
      db.close();
      return keys;
    };
  });
  return errors;
}
const login = (page, key = ACCOUNT) => page.evaluate((k) => window.login(k), key);
const guest = (page) => page.evaluate((k) => window.login(null, k), GUEST);
const play = (page, stage, level) => page.evaluate(([s, l]) => window.play(s, l), [stage, level]);
const place = (page) => page.evaluate(() => window.__pkDebug?.getState().regions.sinnoh.stageId);
const served = async (page) => (await onServer(page, ACCOUNT))?.save.regions.sinnoh.stageId;
const pill = (page) => page.locator('.pk-unsaved-pill');
const gate = (page, name) => page.locator(`[data-pk-gate="${name}"]`);
const shot = async (page, name) => { if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/${name}.png` }); };
const choose = async (ask, id) => {
  await ask.locator(`[data-pk-save-pick="${id}"]`).click();
  await ask.page().waitForTimeout(400);
  await ask.locator(`[data-pk-save-sure="${id}"]`).click();
};
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

test('화면: 최신 모험을 다 받기 전에는 시작하지 않고, 기기에는 아무것도 남기지 않는다', async ({ page }) => {
  const errors = await site(page);
  await login(page);
  await play(page, 'ch02_oreburgh_gym', 14);
  await expect.poll(() => served(page)).toBe('ch02_oreburgh_gym');
  await expect(pill(page)).toBeHidden();
  // Opened again: the answer takes its time, and until then there is no game, only what it waits for.
  await page.evaluate((key) => {
    window.game.unmount();
    window.game = null;
    const make = window.__pkServer;
    window.__pkServer = (k) => { const c = make(k); return { ...c, load: async () => { await new Promise((ok) => { window.answer = ok; }); return c.load(); } }; };
    window.opening = window.login(key);
    window.__pkServer = make;
  }, ACCOUNT);
  await expect(gate(page, 'loading')).toContainText('모험을 불러오는 중');
  await page.waitForTimeout(400);
  await expect(page.locator('.pk-root')).toHaveCount(0);
  await shot(page, 'save-loading');
  await page.evaluate(async () => { window.answer(); await window.opening; });
  expect(await place(page)).toBe('ch02_oreburgh_gym');
  await expect(gate(page, 'loading')).toHaveCount(0);
  expect(await page.evaluate(async () => [await indexedDB.databases(), Object.keys(localStorage).filter((k) => !k.startsWith('server:'))])).toEqual([[], ['dc-game-pokemon-device']]); // a name for the device, no save
  expect(errors).toEqual([]);
});

test('화면: 서버에 닿지 못하면 시작하지 않고 기다리며, 연결되면 저절로 이어진다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = await site(page);
  await login(page);
  await play(page, 'ch02_oreburgh_gym', 14);
  await expect.poll(() => served(page)).toBe('ch02_oreburgh_gym');
  await page.evaluate(() => { window.game.unmount(); window.game = null; window.__pkNet.down = true; });
  await login(page);
  await expect(gate(page, 'failed')).toContainText('저장된 모험은 그대로 있어요');
  await expect(page.locator('.pk-root')).toHaveCount(0);
  await shot(page, 'save-failed-390');
  await page.locator('[data-pk-gate-retry]').click();
  await expect(gate(page, 'failed')).toBeVisible();
  await page.evaluate(() => { window.__pkNet.down = false; window.dispatchEvent(new Event('online')); });
  await expect.poll(() => place(page)).toBe('ch02_oreburgh_gym');
  // A save that cannot be read is never a new game.
  await page.evaluate((key) => { window.game.unmount(); localStorage.setItem(`server:${key}`, JSON.stringify({ rev: 9, savedAt: 1, data: '{"format":2,"z":"broken"}' })); }, ACCOUNT);
  await login(page);
  await expect(gate(page, 'failed')).toBeVisible();
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(`server:${key}`)).rev, ACCOUNT)).toBe(9);
  expect(errors).toEqual([]);
});

test('화면: 하는 중에 끊기면 저장 안 됨이 보이고, 계속 하다 연결되면 모두 저장된다', async ({ page }) => {
  const errors = await site(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  await play(page, 'ch02_oreburgh_gym', 14);
  await expect.poll(() => served(page)).toBe('ch02_oreburgh_gym');
  await page.evaluate(() => { window.__pkNet.down = true; });
  await play(page, 'ch04_eterna_gym', 22);
  await page.evaluate(() => window.__pkDebug.sendNow());
  await expect(pill(page)).toBeVisible({ timeout: 15000 });
  await expect(page.locator('.game-host')).toContainText('연결되면 그동안의 모험도 저장돼요');
  await shot(page, 'save-offline-390');
  await pill(page).click();
  await expect(page.locator('[data-pk-modal="save-info"]')).toContainText('연결되면 그동안의 모험도 함께 저장돼요');
  await shot(page, 'save-info-390');
  expect(await fits(page)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-pk-modal="save-info"]')).toHaveCount(0);
  expect(await page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })))).toBe(true);
  await page.evaluate(() => { window.__pkNet.down = false; window.dispatchEvent(new Event('online')); });
  await expect.poll(() => served(page)).toBe('ch04_eterna_gym');
  await expect(pill(page)).toBeHidden();
  await expect(page.locator('.game-host')).toContainText('그동안의 모험을 모두 저장했어요');
  expect(await page.evaluate(() => window.dispatchEvent(new Event('beforeunload', { cancelable: true })))).toBe(true);
  expect(errors).toEqual([]);
});

test('화면: 두 창에서 하면 어디서 할지 고르고, 나머지 창은 저장되지 않는다고 알린다', async ({ context }) => {
  let [a, b] = [await context.newPage(), await context.newPage()];
  const errors = [await site(a), await site(b)];
  await a.setViewportSize({ width: 1280, height: 800 });
  await b.setViewportSize({ width: 390, height: 844 });
  await login(a);
  await play(a, 'ch02_oreburgh_gym', 14);
  await expect.poll(() => served(a)).toBe('ch02_oreburgh_gym');
  // The same tab, loaded again, is not another window.
  await site(a);
  await login(a);
  expect(await place(a)).toBe('ch02_oreburgh_gym');
  await a.evaluate(() => window.__pkDebug.setState(window.__pkDebug.getState()));
  await expect.poll(async () => [(await onServer(a, ACCOUNT)).session.open, await a.evaluate(() => window.__pkDebug.saved().dirty)], { timeout: 20000 }).toEqual([true, false]);

  // Closed without a goodbye and opened again in a new tab: nobody is playing elsewhere.
  await a.evaluate(() => { window.__pkNet.down = true; });
  await a.close();
  a = await context.newPage();
  errors.push(await site(a));
  await a.setViewportSize({ width: 1280, height: 800 });
  await login(a);
  expect(await place(a)).toBe('ch02_oreburgh_gym');
  await a.evaluate(() => window.__pkDebug.setState(window.__pkDebug.getState()));
  await expect.poll(async () => [(await onServer(a, ACCOUNT)).session.open, await a.evaluate(() => window.__pkDebug.saved().dirty)], { timeout: 20000 }).toEqual([true, false]);
  await login(b);
  await expect(gate(b, 'elsewhere')).toContainText('다른 창이나 기기에서 모험하는 중이에요');
  await expect(b.locator('.pk-root')).toHaveCount(0);
  await shot(b, 'save-where-390');
  await b.locator('[data-pk-gate-there]').click();
  await expect(gate(b, 'stay')).toContainText('이 창은 저장되지 않아요');
  await expect(b.locator('[data-pk-gate-there]')).toHaveCount(0);
  await shot(b, 'save-stay-390');
  await b.locator('[data-pk-gate-here]').click();
  await expect.poll(() => place(b)).toBe('ch02_oreburgh_gym');
  await play(b, 'ch04_eterna_gym', 22);
  await expect.poll(() => served(b), { timeout: 20000 }).toBe('ch04_eterna_gym');

  // The first window finds out with the next thing it does. Nothing goes on there until one of the two is chosen.
  await play(a, 'ch03_floaroma_town', 17);
  const ask = a.locator('[data-pk-modal="save-choice"]');
  await expect(ask).toContainText('이 창은 저장되지 않고 있어요', { timeout: 20000 });
  await expect(ask.locator('[data-pk-save="here"]')).toContainText('꽃향기마을');
  await expect(ask.locator('[data-pk-save="there"]')).toContainText('영원시티');
  await shot(a, 'save-choice-1280');
  await a.setViewportSize({ width: 390, height: 844 });
  await shot(a, 'save-choice-390');
  expect(await fits(a)).toBe(true);
  await a.keyboard.press('Escape');
  await expect(ask).toBeVisible();
  expect(await served(a)).toBe('ch04_eterna_gym');
  // Asked once more, with what is lost; a hasty second press does nothing.
  await ask.locator('[data-pk-save-pick="there"]').click();
  await expect(ask).toContainText('이 창의 모험은 사라져요(꽃향기마을 · 배지 0개)');
  await ask.locator('[data-pk-save-sure]').evaluate((n) => n.click());
  await shot(a, 'save-sure-390');
  await ask.locator('[data-pk-save-back]').click();
  await expect(ask.locator('[data-pk-save]')).toHaveCount(2);
  await choose(ask, 'there');
  await expect(ask).toHaveCount(0);
  expect(await place(a)).toBe('ch04_eterna_gym');
  // Now the second one is behind, and keeps its own.
  await play(b, 'ch05_hearthome_gym', 30);
  const other = b.locator('[data-pk-modal="save-choice"]');
  await expect(other).toBeVisible({ timeout: 20000 });
  await choose(other, 'here');
  await expect(other).toHaveCount(0);
  await expect.poll(() => served(b)).toBe('ch05_hearthome_gym');
  expect(errors.flat()).toEqual([]);
});

test('화면: 새 기술을 묻는 중에 어느 모험으로 할지 고르게 되어도, 고른 뒤에 다시 묻는다', async ({ page }) => {
  const errors = await site(page);
  await login(page);
  await play(page, 'ch02_oreburgh_gym', 14);
  await page.evaluate(async () => {
    const save = window.__pkDebug.getState();
    const [mon] = save.regions.sinnoh.party;
    mon.moves = ['tackle', 'growl', 'bide', 'defense-curl'].map((slug) => ({ slug, pp: 10, maxPp: 10 }));
    save.regions.sinnoh.pendingAsk = [{ kind: 'move', uid: mon.uid, moveSlug: 'taunt' }];
    const { packSave } = await import('/v2/games/pokemon/engine/cloud.mjs');
    window.other = await packSave(save, { id: 'phone', device: 'phone', tab: 'phone', no: 1, open: false });
    await window.__pkDebug.sendNow();
    await window.game.unmount();
    window.game = null;
    const cloud = window.__pkServer('dc-game:pokemon:v2:account:me');
    await cloud.save(window.other, (await cloud.load()).rev);
  });
  await login(page);
  const move = page.locator('[data-pk-modal="move-learn"]');
  await expect(move).toContainText('도발');
  // Another device saves while the question is open, and this window hears of it.
  await page.evaluate(async () => {
    const cloud = window.__pkServer('dc-game:pokemon:v2:account:me');
    await cloud.save(window.other, (await cloud.load()).rev);
    window.__pkDebug.saveNow();
  });
  const ask = page.locator('[data-pk-modal="save-choice"]');
  await expect(ask).toBeVisible({ timeout: 20000 });
  await choose(ask, 'here');
  await expect(move).toContainText('도발');
  expect(errors).toEqual([]);
});

test('화면: 기기에 있던 모험은 서버로 옮겨 간 뒤에만 기기에서 지워진다', async ({ page }) => {
  const errors = await site(page);
  const leave = (key, stage, level, note) => page.evaluate(async ([k, s, l, n]) => window.leave(k, await window.adventure(s, l), n), [key, stage, level, note]);
  const onDevice = () => page.evaluate(() => window.onDevice());
  // Never shared: it goes up as it is. As long as that fails, the device keeps it.
  await leave(ACCOUNT, 'ch02_oreburgh_gym', 14, null);
  await page.evaluate(() => { const make = window.__pkServer; window.__pkServer = (k) => { const c = make(k); return { ...c, save: async (...x) => { if (window.noSave) throw new Error('offline'); return c.save(...x); } }; }; window.noSave = true; });
  await login(page);
  expect(await place(page)).toBe('ch02_oreburgh_gym');
  await expect(pill(page)).toBeVisible({ timeout: 15000 });
  expect(await onDevice()).toContain(ACCOUNT);
  await page.evaluate(() => { window.noSave = false; window.dispatchEvent(new Event('online')); });
  await expect.poll(() => served(page)).toBe('ch02_oreburgh_gym');
  await expect.poll(onDevice).toEqual([]);
  // An older copy the server already has goes away without a word.
  await leave(ACCOUNT, 'ch01_route_202', 5, { rev: 1, dirty: false });
  await login(page);
  expect(await place(page)).toBe('ch02_oreburgh_gym');
  await expect.poll(onDevice).toEqual([]);
  // Both went on: the player chooses, and only that one is left.
  await leave(ACCOUNT, 'ch04_eterna_gym', 22, { rev: 0, dirty: true });
  await login(page);
  const ask = page.locator('[data-pk-modal="save-choice"]');
  await expect(ask.locator('[data-pk-save="server"]')).toContainText('무쇠시티');
  await expect(ask.locator('[data-pk-save="own"]')).toContainText('영원시티');
  await expect(page.locator('.pk-root')).toHaveCount(0);
  expect(await ask.locator('.pk-win-bar').first().evaluate((n) => getComputedStyle(n).backgroundColor)).toBe('rgb(49, 82, 164)'); // dressed although no screen came before it
  await shot(page, 'save-moving');
  await choose(ask, 'own');
  await expect.poll(() => place(page)).toBe('ch04_eterna_gym');
  await expect.poll(() => served(page)).toBe('ch04_eterna_gym');
  await expect.poll(onDevice).toEqual([]);
  expect(errors).toEqual([]);
});

test('화면: 로그인하지 않으면 저장되지 않는다고 늘 보이고, 로그인하면 하던 모험이 서버로 간다', async ({ page }) => {
  const errors = await site(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(async (key) => window.leave(key, await window.adventure('ch02_oreburgh_gym', 14), null), GUEST);
  await guest(page);
  expect(await place(page)).toBe('ch02_oreburgh_gym'); // what an older version kept is where it starts
  await expect(pill(page)).toBeVisible();
  await play(page, 'ch04_eterna_gym', 22);
  await expect(pill(page)).toBeVisible();
  await shot(page, 'save-trial-390');
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 700 });
    expect(await fits(page)).toBe(true);
    await shot(page, `save-trial-${width}`);
  }
  await pill(page).click();
  await expect(page.locator('[data-pk-modal="save-info"]')).toContainText('Google 로그인');
  await login(page);
  expect(await place(page)).toBe('ch04_eterna_gym');
  await expect.poll(() => served(page)).toBe('ch04_eterna_gym');
  await expect.poll(() => page.evaluate(() => window.onDevice())).toEqual([]);
  await expect(pill(page)).toBeHidden();
  // Once moved it is gone from here: the next one without an account starts anew.
  await guest(page);
  expect(await page.evaluate(() => window.__pkDebug.getState().currentRegion)).toBe(null);
  expect(errors).toEqual([]);
});

test('화면: 닫은 게임의 마지막 부분도 이어서 올라가고, 바로 다시 열어도 잃지 않는다', async ({ page }) => {
  const errors = await site(page);
  await login(page);
  await play(page, 'ch02_oreburgh_gym', 14);
  await expect.poll(() => served(page)).toBe('ch02_oreburgh_gym');
  await play(page, 'ch03_floaroma_town', 17);
  await page.evaluate(() => { window.game.unmount(); window.game = null; });
  await expect.poll(() => served(page)).toBe('ch03_floaroma_town');
  expect((await onServer(page, ACCOUNT)).session.open).toBe(false);
  // Closed while nothing gets through: this page still has it when it is opened again.
  await login(page);
  await page.evaluate(() => { window.__pkNet.down = true; });
  await play(page, 'ch04_eterna_gym', 22);
  await page.evaluate(() => { window.game.unmount(); window.game = null; });
  await page.waitForTimeout(100);
  await page.evaluate(() => { window.__pkNet.down = false; });
  await login(page);
  expect(await place(page)).toBe('ch04_eterna_gym');
  await expect(page.locator('[data-pk-modal]')).toHaveCount(0);
  await expect.poll(() => served(page)).toBe('ch04_eterna_gym');
  expect(errors).toEqual([]);
});

test('화면: 아직 지방을 고르지 않은 저장이면 지방 선택 창이 열린다', async ({ page }) => {
  const errors = await site(page);
  await login(page);
  await expect(page.locator('[data-pk-modal="region-hub"]')).toBeVisible();
  expect(await onServer(page, ACCOUNT)).toBe(null);
  expect(errors).toEqual([]);
});

test('화면: 로그인하러 페이지를 떠났다 와도 하던 모험이 옮겨 가고, 탭을 닫으면 남지 않는다', async ({ page, context }) => {
  const errors = await site(page);
  await guest(page);
  await play(page, 'ch04_eterna_gym', 22);
  await site(page); // another page in the same tab, as a phone does it
  await login(page);
  expect(await place(page)).toBe('ch04_eterna_gym');
  await expect.poll(() => served(page)).toBe('ch04_eterna_gym');
  expect(await page.evaluate(() => Object.keys(sessionStorage))).toEqual(['dc-game-pokemon-tab']);
  // Another tab knows nothing of a trial that is played in this one.
  await guest(page);
  await play(page, 'ch02_oreburgh_gym', 14);
  const other = await context.newPage();
  await site(other);
  await guest(other);
  expect(await other.evaluate(() => window.__pkDebug.getState().currentRegion)).toBe(null);
  expect(errors).toEqual([]);
});

test('화면: 게임 파일을 받지 못하면 다시 시도할 수 있고, 아직 보내지 못한 모험도 그대로다', async ({ page }) => {
  await site(page);
  await login(page);
  await play(page, 'ch02_oreburgh_gym', 14);
  await expect.poll(() => served(page)).toBe('ch02_oreburgh_gym');
  await page.evaluate(() => { window.__pkNet.down = true; });
  await play(page, 'ch04_eterna_gym', 22);
  // The page of a closed game that could not send its last part asks before it goes.
  await page.evaluate(async () => { await window.game.unmount(); window.game = null; window.__pkNet.down = false; });
  const asks = () => page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })));
  expect(await asks()).toBe(true);
  // The game opens, but something in it breaks on the way: once.
  await page.evaluate(() => {
    const real = Object.getOwnPropertyDescriptor(Document.prototype, 'addEventListener') || Object.getOwnPropertyDescriptor(EventTarget.prototype, 'addEventListener');
    document.addEventListener = function (type, ...rest) {
      if (type === 'keydown') { delete document.addEventListener; throw new Error('a file did not come'); }
      return real.value.call(this, type, ...rest);
    };
  });
  await login(page);
  await expect(gate(page, 'failed')).toContainText('게임 파일을 받지 못했어요');
  await page.locator('[data-pk-gate-retry]').click();
  await expect.poll(() => place(page)).toBe('ch04_eterna_gym');
  await expect.poll(() => served(page)).toBe('ch04_eterna_gym');
  expect(await asks()).toBe(false);
});

test('화면: 옮기는 사이에 옛 창이 더 저장한 것은 지우지 않는다', async ({ page }) => {
  await site(page);
  const kept = await page.evaluate(async (key) => {
    const { dropDeviceSave, readDeviceSave } = await import('/v2/games/pokemon/engine/device_save.mjs');
    await window.leave(key, await window.adventure('ch02_oreburgh_gym', 14), null);
    const read = await readDeviceSave(key);
    await window.leave(key, { ...(await window.adventure('ch04_eterna_gym', 22)), updatedAt: read.save.updatedAt + 5 }, null);
    await dropDeviceSave(key, read.save);
    const now = await readDeviceSave(key);
    await dropDeviceSave(key, now.save);
    return [now.save.regions.sinnoh.stageId, await window.onDevice()];
  }, ACCOUNT);
  expect(kept).toEqual(['ch04_eterna_gym', []]);
});

test('화면: 기기의 옛 저장을 읽거나 옮기는 중에 다른 주소로 떠나면 놓아 주고, 돌아오면 다시 해서 빠뜨리지 않는다', async ({ page }) => {
  await site(page);
  const seen = await page.evaluate(async (key) => {
    const { dropDeviceSave, readDeviceSave } = await import('/v2/games/pokemon/engine/device_save.mjs');
    await window.leave(key, await window.adventure('ch02_oreburgh_gym', 14), null);
    const turn = (type) => window.dispatchEvent(new PageTransitionEvent(type, { persisted: true }));
    const real = IDBDatabase.prototype.transaction;
    /** Starts `work`, and leaves the page the moment its transaction is open. */
    const leftDuring = async (work) => {
      const ends = [];
      let going = null;
      const gone = new Promise((done) => {
        IDBDatabase.prototype.transaction = function (...args) {
          const tx = real.apply(this, args);
          for (const type of ['abort', 'complete']) tx.addEventListener(type, () => ends.push(type));
          if (!going) going = Promise.resolve().then(() => { turn('pagehide'); done(); });
          return tx;
        };
      });
      let over = false;
      const result = work().then((value) => { over = true; return value; });
      await gone;
      await new Promise((done) => { setTimeout(done, 200); });
      const away = [over, [...ends]];
      turn('pageshow');
      const value = await result;
      IDBDatabase.prototype.transaction = real;
      return { away, ends, value };
    };
    const read = await leftDuring(() => readDeviceSave(key));
    const drop = await leftDuring(() => dropDeviceSave(key, read.value.save));
    return { away: [read.away, drop.away], ends: [read.ends[0], drop.ends], stage: read.value.save.regions.sinnoh.stageId, left: await window.onDevice() };
  }, ACCOUNT);
  expect(seen).toEqual({ away: [[false, ['abort']], [false, ['abort']]], ends: ['abort', ['abort', 'complete']], stage: 'ch02_oreburgh_gym', left: [] });
});

for (const end of ['win', 'lose']) {
  test(`화면: 배틀이 끝나는 장면을 보다가 화면을 떠나도, 그 턴의 포인트와 결과(${end})는 바로 저장된다`, async ({ page }) => {
    const key = 'dc-game:pokemon:leave-end';
    await openGame(page, { key });
    await patchState(page, async (save, how) => {
      const { createEmptyRegionState } = await import('/v2/games/pokemon/engine/state.mjs');
      const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
      const { createBattle } = await import('/v2/games/pokemon/engine/battle.mjs');
      const db = window.__pkDebug.getDb();
      const rs = createEmptyRegionState('sinnoh');
      Object.assign(rs, { started: true, playerName: '빛나', stageId: 'ch01_route_202', visitedCenters: ['ch01_route_202'], party: [createMon(db, '399', 40, { moves: ['swift'] })] });
      const foe = createMon(db, '399', 40, { moves: ['swift'] });
      rs.activeBattle = createBattle(db, { kind: 'wild', wildMon: foe, regionState: rs, stageId: 'ch01_route_202' });
      const { playerSide, enemySide } = rs.activeBattle;
      const [falls, stands] = how === 'win' ? [enemySide.team[0], playerSide.team[0]] : [playerSide.team[0], enemySide.team[0]];
      falls.hp = 1;
      rs.party[0].hp = playerSide.team[0].hp;
      stands.stats.spe = 500;
      save.currentRegion = 'sinnoh';
      save.regions.sinnoh = rs;
    }, end);
    await expect(page.locator('.pk-cmd-fight')).toBeEnabled();
    const kept = await page.evaluate(async (at) => {
      const { heldSave } = await import('/v2/games/pokemon/engine/state.mjs');
      const nap = (ms) => new Promise((done) => { setTimeout(done, ms); });
      const look = () => { const rs = heldSave({ store: { key: at } }).regions.sinnoh; return [rs.pointsSpent || 0, Boolean(rs.activeBattle)]; };
      window.__pkFastAnim = false;
      document.querySelector('.pk-cmd-fight').click();
      document.querySelector('.pk-move-btn').click();
      await nap(150);
      const during = look();
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
      await nap(150);
      return { during, left: look() };
    }, key);
    expect(kept).toEqual({ during: [0, true], left: [1, false] });
    await expect.poll(async () => { const rs = (await onServer(page, key)).save.regions.sinnoh; return [rs.pointsSpent, Boolean(rs.activeBattle)]; }).toEqual([1, false]);
  });
}
