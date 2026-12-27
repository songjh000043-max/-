import { test, expect } from '@playwright/test';
import { createCloudSync } from '../../public/v2/games/pokemon/engine/cloud.mjs';
import { createEmptySave, loadSave, normalizeRegionState, normalizeSave, readSaveNote, readSavedRegion, resetAllGameSave, saveState, writeSaveNote } from '../../public/v2/games/pokemon/engine/state.mjs';

function server() {
  const s = { doc: null, saves: 0, online: true };
  const api = {
    load: async () => { if (!s.online) throw new Error('offline'); return s.doc && { ...s.doc }; },
    save: async (data, baseRev) => {
      if (!s.online) throw new Error('offline');
      if ((s.doc?.rev ?? null) !== baseRev) return { ok: false, conflict: true };
      s.saves += 1;
      s.doc = { rev: `r${s.saves}`, savedAt: 1, data };
      return { ok: true, rev: s.doc.rev };
    },
  };
  return { s, api };
}
/** One device: reopen() is a fresh page over the same local storage. */
function device(api, pick = () => { throw new Error('묻지 않아야 함'); }) {
  const d = { save: normalizeSave(createEmptySave()), meta: null, backups: [], dev: false, time: 0, asked: 0 };
  d.reopen = async () => {
    d.save = normalizeSave(d.save);
    d.sync = createCloudSync({
      cloud: api, getSave: () => d.save, normalize: normalizeSave, readMeta: async () => d.meta, writeMeta: async (m) => { d.meta = { ...m }; },
      blocked: () => d.dev, settled: () => !d.settling, idle: () => true, apply: async (next) => { d.save = next; }, now: () => d.time,
      choose: async () => { d.asked += 1; return pick(); }, backup: async (which, save) => { d.backups.push([which, save.regions.sinnoh.money]); },
    });
    return d.sync.start();
  };
  d.play = (money) => {
    Object.assign(d.save.regions.sinnoh, { started: true, money });
    d.save.currentRegion = 'sinnoh';
    d.sync.changed();
  };
  d.money = () => d.save.regions.sinnoh.money;
  return d;
}

test('두 기기를 번갈아 하면 묻지 않고 이어진다', async () => {
  const { s, api } = server();
  const a = device(api), b = device(api);
  await a.reopen();
  expect(s.doc).toBeNull();
  a.play(100);
  expect(await a.sync.flush()).toBe('saved');
  expect(await a.sync.flush()).toBe('idle');
  expect(await b.reopen()).toBe('loaded');
  expect(b.money()).toBe(100);
  b.play(250);
  await b.sync.flush();
  a.time += 1e6;
  expect(await a.sync.refresh()).toBe('loaded');
  expect(a.money()).toBe(250);
  // Reopening without playing never writes, so two open devices cannot bounce saves back and forth.
  const saves = s.saves;
  for (let i = 0; i < 3; i += 1) { await a.reopen(); await b.reopen(); await a.sync.flush(); await b.sync.flush(); }
  expect(s.saves).toBe(saves);
  // The speed switch stays on its own device and is not progress.
  a.save.regions.sinnoh.speedMode = true;
  a.sync.changed();
  expect(await a.sync.flush()).toBe('idle');
});

test('오프라인에서 한 진행은 나중에 올라가고, 둘 다 했을 때만 고른다', async () => {
  const { s, api } = server();
  let answer = 'remote';
  const a = device(api), b = device(api, () => answer);
  await a.reopen(); a.play(100); await a.sync.flush(); await b.reopen();
  s.online = false;
  expect(await a.reopen()).toBe('offline');
  a.play(300);
  expect(await a.sync.flush()).toBe('offline');
  s.online = true;
  expect(await a.reopen()).toBe('saved');

  b.play(999);
  expect(await b.sync.flush()).toBe('loaded');
  expect([b.asked, b.money(), b.backups]).toEqual([1, 300, [['local', 999]]]);

  a.play(400); await a.sync.flush();
  answer = 'local';
  b.play(777);
  expect(await b.sync.flush()).toBe('saved');
  expect(b.backups[1]).toEqual(['remote', 400]);
  expect(await a.reopen()).toBe('loaded');
  expect(a.money()).toBe(777);

  a.play(800); await a.sync.flush();
  answer = null;
  b.play(888);
  expect(await b.sync.flush()).toBe('later');
  expect(await b.sync.flush()).toBe('idle');
  expect(JSON.parse(s.doc.data).save.regions.sinnoh.money).toBe(800);
  expect(b.asked).toBe(3);
});

test('개발자 모드·더 새 버전의 기록은 건드리지 않고, 공유 기능이 없으면 아무 일도 없다', async () => {
  const { s, api } = server();
  const a = device(api);
  await a.reopen(); a.play(100); await a.sync.flush();
  a.dev = true;
  a.play(9e9);
  expect(await a.sync.flush()).toBe('idle');
  expect(JSON.parse(s.doc.data).save.regions.sinnoh.money).toBe(100);
  s.doc = { rev: 'future', savedAt: 1, data: JSON.stringify({ format: 99 }) };
  const b = device(api);
  expect(await b.reopen()).toBe('newer');
  b.play(5);
  expect(await b.sync.flush()).toBe('idle');
  expect(s.doc.rev).toBe('future');
  const guest = device(null);
  expect(await guest.reopen()).toBe('off');
  guest.play(5);
  expect(await guest.sync.flush()).toBe('off');
});

test('모든 모험을 처음으로 되돌린 뒤에도 새 진행이 올라간다', async () => {
  const { s, api } = server();
  const a = device(api);
  // The same rule as main.mjs: developer mode, or a copy kept by it, holds the shared progress back.
  Object.defineProperty(a, 'dev', { get: () => a.save.devMode === true || Boolean(a.save.devBackup) });
  await a.reopen();
  a.play(100);
  expect(await a.sync.flush()).toBe('saved');
  resetAllGameSave(a.save);
  a.sync.changed();
  expect(await a.sync.flush()).toBe('idle'); // nothing begun yet: the shared progress is not emptied
  a.play(777);
  expect(await a.sync.flush()).toBe('saved');
  expect(s.saves).toBe(2);
  expect(JSON.parse(s.doc.data).save.regions.sinnoh.money).toBe(777);
});

test('배틀이 끝나고 정산되기 전에는 올리지 않고, 정산되면 올린다', async () => {
  const { s, api } = server();
  const a = device(api);
  await a.reopen();
  a.play(100);
  await a.sync.flush();
  a.settling = true;
  a.play(180); // the prize is in, the trainer still waits on the road
  expect(await a.sync.flush()).toBe('idle');
  expect(JSON.parse(s.doc.data).save.regions.sinnoh.money).toBe(100);
  a.settling = false;
  expect(await a.sync.flush()).toBe('saved');
  expect(JSON.parse(s.doc.data).save.regions.sinnoh.money).toBe(180);
});

test('대회 배틀이 끝난 채 정산 없이 남은 저장은 풀숲 조사로 이어진다', () => {
  const run = { leadUid: 'm1', npcs: Array.from({ length: 5 }, (_, id) => ({ id, score: 1, species: '10' })), balls: 9, phase: 'battle' };
  const phase = (activeBattle) => normalizeRegionState({ started: true, activeBattle, bugContest: { run } }, 'johto').bugContest.run.phase;
  expect([phase(null), phase({ kind: 'wild' })]).toEqual(['walk', 'battle']);
});

test('화면: 다른 기기의 진행으로 열리고, 따로 진행했으면 고르는 창이 뜬다', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async () => {
    window.__pkFastAnim = true;
    let n = 0;
    window.server = { doc: null };
    const cloud = {
      load: async () => window.server.doc && { ...window.server.doc },
      save: async (data, base) => {
        if ((window.server.doc?.rev ?? null) !== base) return { ok: false, conflict: true };
        n += 1;
        window.server.doc = { rev: n, savedAt: Date.now(), data };
        return { ok: true, rev: n };
      },
    };
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    window.open_ = async (name) => {
      await window.game?.unmount();
      document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
      window.game = await mount(document.querySelector('.game-host'), {
        cloud, store: { key: `dc-game:pokemon:cloud-${name}`, set() {} }, points: { balance: () => 50, spend: () => true },
      });
    };
    window.play = async (stageId, level) => {
      const debug = window.__pkDebug, save = debug.getState();
      save.currentRegion = 'sinnoh';
      Object.assign(save.regions.sinnoh, {
        started: true, stageId, completedStages: [...save.regions.sinnoh.completedStages, stageId], pokedexCaught: ['399'],
        stageProgress: { dialogueIdx: 100, afterDialogueIdx: 100, trainerIdx: 100, bossDone: true, rivalDone: true },
        party: [createMon(debug.getDb(), '399', level)],
      });
      await debug.setState(save);
    };
  });
  const shared = () => page.evaluate(() => JSON.parse(window.server.doc?.data || '{}').save?.regions.sinnoh.stageId);
  const place = () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh.stageId);

  await page.evaluate(() => window.open_('pc'));
  await page.evaluate(() => window.play('ch02_oreburgh_gym', 14));
  await expect.poll(shared).toBe('ch02_oreburgh_gym'); // a cleared stage goes up by itself
  await page.evaluate(() => window.open_('phone'));
  expect(await place()).toBe('ch02_oreburgh_gym');
  await expect(page.locator('.pk-modal-backdrop, [data-pk-modal]')).toHaveCount(0);
  await page.evaluate(() => window.play('ch04_eterna_gym', 22));
  await expect.poll(shared).toBe('ch04_eterna_gym');

  // The PC moved on without having seen the phone's progress.
  await page.evaluate(async () => {
    const key = 'dc-game:pokemon:cloud-pc:cloud';
    const db = await new Promise((ok) => { const r = indexedDB.open('dc-game-pokemon'); r.onsuccess = () => ok(r.result); });
    await new Promise((ok) => { const tx = db.transaction('saves', 'readwrite'); tx.objectStore('saves').put({ rev: 1, dirty: true }, key); tx.oncomplete = ok; });
    db.close();
  });
  await page.evaluate(() => window.open_('pc'));
  const modal = page.locator('[data-pk-modal="save-choice"]');
  await expect(modal).toBeVisible();
  await expect(modal.locator('[data-pk-save="local"]')).toContainText('무쇠시티');
  await expect(modal.locator('[data-pk-save="remote"]')).toContainText('영원시티');
  if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/cloud-choice.png` });
  await page.setViewportSize({ width: 390, height: 844 });
  if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/cloud-choice-390.png` });
  await modal.locator('[data-pk-save-pick="remote"]').click();
  await expect.poll(place).toBe('ch04_eterna_gym');
  await expect(modal).toHaveCount(0);
  expect(errors).toEqual([]);
});

/** A small `indexedDB` over a Map. `fail` = the step that goes wrong: open | throw | get | put (request error) | commit (abort at the end). */
function fakeIndexedDB(disk = new Map()) {
  const idb = { disk, fail: '', opened: 0, closed: 0 };
  idb.open = () => {
    if (idb.fail === 'throw') throw new Error('SecurityError');
    idb.opened += 1;
    const req = {};
    queueMicrotask(() => {
      if (idb.fail === 'open') { req.error = new Error('open'); req.onerror?.(); return; }
      req.result = { objectStoreNames: { contains: () => true }, close: () => { idb.closed += 1; }, transaction };
      req.onsuccess?.();
    });
    return req;
  };
  function transaction() {
    const tx = { error: null };
    const run = (step, work) => {
      const r = { error: null };
      queueMicrotask(() => {
        if (idb.fail === step) {
          r.error = new Error(step);
          r.onerror?.();
          tx.onerror?.();
          tx.error = r.error;
          tx.onabort?.();
          return;
        }
        r.result = work();
        r.onsuccess?.();
        queueMicrotask(() => {
          if (step === 'put' && idb.fail === 'commit') { tx.error = new Error('QuotaExceededError'); tx.onabort?.(); return; }
          r.commit?.();
          tx.oncomplete?.();
        });
      });
      return r;
    };
    tx.objectStore = () => ({
      get: (key) => run('get', () => structuredClone(disk.get(key))),
      put: (value, key) => { const r = run('put', () => key); r.commit = () => disk.set(key, structuredClone(value)); return r; },
    });
    return tx;
  }
  return idb;
}

test('저장소를 열거나 읽지 못하면 새 게임으로 여기지 않고, 쓰지 못하면 성공이라고 하지 않는다', async () => {
  const api = { store: { key: 'cloud-disk', sets: 0, set() { this.sets += 1; } } };
  const had = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
  const idb = fakeIndexedDB();
  Object.defineProperty(globalThis, 'indexedDB', { value: idb, configurable: true, writable: true });
  try {
    const save = await loadSave(api); // nothing stored yet: a new game
    expect(save.regions.sinnoh.money).toBe(3000);
    Object.assign(save, { currentRegion: 'sinnoh' });
    Object.assign(save.regions.sinnoh, { started: true, money: 12345, badges: ['coal', 'forest', 'cobble'] });
    await saveState(api, save);
    await writeSaveNote(api, 'cloud', { rev: 3, dirty: false });
    const onDisk = () => idb.disk.get('cloud-disk').regions.sinnoh.money;

    for (const fail of ['open', 'throw', 'get']) {
      idb.fail = fail;
      await expect(loadSave(api), fail).rejects.toThrow();
      await expect(readSavedRegion(api), fail).rejects.toThrow();
      await expect(readSaveNote(api, 'cloud'), fail).rejects.toThrow();
    }
    const { sets } = api.store;
    save.regions.sinnoh.money = 1;
    for (const fail of ['open', 'throw', 'put', 'commit']) {
      idb.fail = fail;
      await expect(saveState(api, save), fail).rejects.toThrow();
      await expect(writeSaveNote(api, 'cloud', { rev: 4 }), fail).rejects.toThrow();
      expect(onDisk(), fail).toBe(12345);
    }
    expect(api.store.sets).toBe(sets); // the summary follows the disk

    idb.fail = '';
    expect((await loadSave(api)).regions.sinnoh).toMatchObject({ money: 12345, badges: ['coal', 'forest', 'cobble'] });
    expect(await readSaveNote(api, 'cloud')).toEqual({ rev: 3, dirty: false });
    // The copy is taken when the save is asked for, not when it is written.
    const writing = saveState(api, save);
    save.regions.sinnoh.money = 2;
    await writing;
    expect(onDisk()).toBe(1);
    expect(idb.closed).toBe(idb.opened - 5); // every database that did open was closed again
  } finally {
    if (had) Object.defineProperty(globalThis, 'indexedDB', had);
    else delete globalThis.indexedDB;
  }
  // Without `indexedDB` the game keeps its save in memory.
  const save = await loadSave(api);
  save.regions.sinnoh.money = 77;
  await saveState(api, save);
  expect((await loadSave(api)).regions.sinnoh.money).toBe(77);
});

test('화면: 저장을 읽지 못하면 한 번 더 읽고, 그래도 안 되면 열지 않는다. 저장하지 못하면 한 번만 알리고 이어진다', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async () => {
    window.__pkFastAnim = true;
    const real = IDBFactory.prototype.open;
    window.broken = 0; // how many of the next openings fail
    IDBFactory.prototype.open = function open(...args) {
      if (window.broken <= 0) return real.apply(this, args);
      window.broken -= 1;
      throw new DOMException('broken', 'UnknownError');
    };
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    window.open_ = async (broken = 0) => {
      await window.game?.unmount();
      window.game = null;
      document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
      window.broken = broken;
      try {
        window.game = await mount(document.querySelector('.game-host'), {
          store: { key: 'dc-game:pokemon:cloud-broken', set() {} }, points: { balance: () => 50, spend: () => true },
        });
        return 'open';
      } catch {
        return 'failed';
      } finally {
        window.broken = 0;
      }
    };
  });
  const open = (broken) => page.evaluate((n) => window.open_(n), broken);
  const money = () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh.money);
  const saveWith = (value) => page.evaluate(async (n) => {
    const save = window.__pkDebug.getState();
    save.currentRegion = 'sinnoh';
    Object.assign(save.regions.sinnoh, { started: true, money: n });
    await window.__pkDebug.setState(save);
  }, value);
  expect(await open(0)).toBe('open');
  await saveWith(12345);
  // The look ahead for the region, the save, and the save once more.
  expect(await open(2)).toBe('open');
  expect(await money()).toBe(12345);
  expect(await open(3)).toBe('failed');
  expect(await open(0)).toBe('open');
  expect(await money()).toBe(12345);

  const alert = page.locator('.pk-alert');
  await page.evaluate(() => { window.broken = 1; });
  await saveWith(500);
  await expect(alert).toContainText('저장하지 못했어요');
  expect(await money()).toBe(500);
  await page.evaluate(() => { document.querySelector('.pk-alert').textContent = ''; window.broken = 1; });
  await saveWith(600);
  await expect(alert).toHaveText('');
  await saveWith(700);
  expect(await open(0)).toBe('open');
  expect(await money()).toBe(700);
  expect(errors).toEqual([]);
});

test('화면: 백업을 쓰지 못하면 어느 쪽을 골라도 이 기기·디스크·서버의 진행이 모두 그대로다', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async () => {
    window.__pkFastAnim = true;
    window.server = { doc: null, saves: 0, online: true };
    const cloud = {
      load: async () => window.server.doc && { ...window.server.doc },
      save: async (data, base) => {
        if (!window.server.online) throw new Error('offline');
        if ((window.server.doc?.rev ?? null) !== base) return { ok: false, conflict: true };
        window.server.saves += 1;
        window.server.doc = { rev: window.server.saves, savedAt: Date.now(), data };
        return { ok: true, rev: window.server.saves };
      },
    };
    const KEY = 'dc-game:pokemon:cloud-backup';
    const put = IDBObjectStore.prototype.put;
    window.brokenNote = ''; // the note that cannot be written
    window.refused = 0;
    IDBObjectStore.prototype.put = function broken(value, key) {
      if (window.brokenNote && key === `${KEY}:${window.brokenNote}`) {
        window.refused += 1;
        throw new DOMException('full', 'QuotaExceededError');
      }
      return put.call(this, value, key);
    };
    window.disk = async (note) => {
      const db = await new Promise((ok) => { const r = indexedDB.open('dc-game-pokemon'); r.onsuccess = () => ok(r.result); });
      const value = await new Promise((ok) => { const r = db.transaction('saves').objectStore('saves').get(note ? `${KEY}:${note}` : KEY); r.onsuccess = () => ok(r.result); });
      db.close();
      return value;
    };
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    window.open_ = async () => {
      await window.game?.unmount();
      document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
      window.game = await mount(document.querySelector('.game-host'), {
        cloud, store: { key: KEY, set() {} }, points: { balance: () => 50, spend: () => true },
      });
    };
    window.earn = async (money, cleared = []) => {
      const save = window.__pkDebug.getState();
      save.currentRegion = 'sinnoh';
      Object.assign(save.regions.sinnoh, { started: true, money, completedStages: cleared });
      await window.__pkDebug.setState(save);
    };
  });
  const open = () => page.evaluate(() => window.open_());
  const note = () => page.evaluate(() => window.disk('cloud'));
  const everywhere = () => page.evaluate(async () => ({
    here: window.__pkDebug.getState().regions.sinnoh.money,
    disk: (await window.disk()).regions.sinnoh.money,
    server: JSON.parse(window.server.doc.data).save.regions.sinnoh.money,
    rev: window.server.doc.rev,
  }));

  await open();
  await page.evaluate(() => window.earn(100, ['ch01_rowan_intro']));
  await expect.poll(note).toEqual({ rev: 1, dirty: false });
  // Offline, and only the note fails: it is written with the next save. Lost, the other device's progress would be replaced unasked.
  await page.evaluate(async () => { window.server.online = false; window.brokenNote = 'cloud'; await window.earn(200, ['ch01_rowan_intro']); });
  await expect.poll(() => page.evaluate(() => window.refused)).toBeGreaterThan(0);
  expect(await note()).toEqual({ rev: 1, dirty: false });
  await page.evaluate(async () => { window.brokenNote = ''; await window.earn(300, ['ch01_rowan_intro']); });
  await expect.poll(note).toEqual({ rev: 1, dirty: true });

  await page.evaluate(() => {
    const doc = JSON.parse(window.server.doc.data);
    doc.save.regions.sinnoh.money = 900;
    window.server.doc = { rev: 'other', savedAt: Date.now(), data: JSON.stringify(doc) };
    window.server.online = true;
    window.brokenNote = 'backup';
  });
  const modal = page.locator('[data-pk-modal="save-choice"]');
  const untouched = { here: 300, disk: 300, server: 900, rev: 'other' };
  for (const pick of ['remote', 'local']) {
    await open();
    await modal.locator(`[data-pk-save-pick="${pick}"]`).click();
    await expect(page.locator('.pk-alert'), pick).toContainText('저장하지 못했어요');
    await expect(modal).toHaveCount(0);
    expect(await everywhere(), pick).toEqual(untouched);
    expect(await note(), pick).toEqual({ rev: 1, dirty: true });
    if (process.env.PK_SHOTS_DIR) {
      const width = pick === 'remote' ? 320 : 390;
      await page.setViewportSize({ width, height: 700 });
      await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/save-failed-${width}.png` });
    }
  }
  // With room again the same question ends as chosen, and the other progress is kept.
  await page.evaluate(() => { window.brokenNote = ''; });
  await open();
  await modal.locator('[data-pk-save-pick="remote"]').click();
  await expect.poll(everywhere).toEqual({ here: 900, disk: 900, server: 900, rev: 'other' });
  expect(await page.evaluate(async () => { const b = await window.disk('backup'); return [b.which, b.save.regions.sinnoh.money]; })).toEqual(['local', 300]);
  expect(errors).toEqual([]);
});
