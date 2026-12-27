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
      blocked: () => d.dev, settled: () => !d.settling, fresh: async () => !d.behind, idle: () => true, apply: async (next, swapped) => { d.save = next; if (d.applying) { swapped?.(); await d.applying(); } }, prepare: async () => d.preparing?.(), now: () => d.time,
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

test('다른 창보다 뒤처진 창은 올리지도 받지도 않고, 다시 읽고 시작하면 이어진다', async () => {
  const { s, api } = server();
  const a = device(api);
  await a.reopen();
  a.play(100);
  await a.sync.flush();
  a.play(120);
  a.behind = true;
  a.time += 1e6;
  expect(await a.sync.flush()).toBe('idle');
  expect(await a.sync.refresh()).toBe('idle');
  expect([s.saves, a.money(), a.meta]).toEqual([1, 120, { rev: 'r1', dirty: true }]);
  // Read again, while a look at the server for the old save is still under way: its answer is not taken for the new one.
  a.behind = false;
  s.doc = { ...s.doc, rev: 'other' };
  let answer;
  const { load } = api;
  api.load = async () => { const doc = await load(); await new Promise((ok) => { answer = ok; }); return doc; };
  const old = a.sync.refresh();
  a.time += 1e6;
  await expect.poll(() => typeof answer).toBe('function');
  api.load = load;
  a.save = normalizeSave({ ...a.save, regions: { sinnoh: { ...a.save.regions.sinnoh, money: 500 } } });
  a.meta = { rev: 'other', dirty: true };
  const again = a.sync.start();
  answer();
  expect(await old).toBe('idle');
  expect(await again).toBe('saved');
  expect([a.asked, JSON.parse(s.doc.data).save.regions.sinnoh.money]).toEqual([0, 500]);
});

test('받은 진행을 저장하는 동안 한 일도 새 진행이고, 받을 준비를 하는 동안 한 일은 묻는다', async () => {
  const { s, api } = server();
  const a = device(api, () => 'local'), b = device(api);
  await a.reopen(); a.play(100); await a.sync.flush(); await b.reopen();
  // The same region: money earned while the shared progress is being written on this device.
  b.applying = async () => { b.play(150); };
  a.play(120); await a.sync.flush();
  b.time += 1e6;
  expect(await b.sync.refresh()).toBe('loaded');
  expect([b.money(), b.meta.dirty]).toEqual([150, true]);
  expect(await b.sync.flush()).toBe('saved');
  expect(JSON.parse(s.doc.data).save.regions.sinnoh.money).toBe(150);
  // Nothing done meanwhile: nothing to send.
  b.applying = async () => {};
  a.time += 1e6;
  expect(await a.sync.refresh()).toBe('loaded');
  a.play(200); await a.sync.flush();
  b.time += 1e6;
  expect(await b.sync.refresh()).toBe('loaded');
  expect(b.meta.dirty).toBe(false);
  expect(await b.sync.flush()).toBe('idle');
  // Another region's files are read before anything is decided, so what is done meanwhile is seen.
  b.play(300); await b.sync.flush();
  a.preparing = async () => { a.play(222); };
  a.time += 1e6;
  expect(await a.sync.refresh()).toBe('saved');
  expect([a.asked, a.backups, a.money()]).toEqual([1, [['remote', 300]], 222]);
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

/**
 * A small `indexedDB` over a Map: transactions run one after the other, and each is through once, when none of its requests is left.
 * `fail` = the step that goes wrong: open | throw | get | put (request error) | commit (abort at the end).
 */
function fakeIndexedDB(disk = new Map()) {
  const idb = { disk, fail: '', opened: 0, closed: 0 };
  let last = Promise.resolve();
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
    const writes = new Map();
    const turn = last;
    let waiting = 0;
    let over = false;
    let through;
    last = new Promise((resolve) => { through = resolve; });
    const end = (error, aborted = Boolean(error)) => {
      if (over) return;
      over = true;
      tx.error = error;
      if (!aborted) for (const [key, value] of writes) disk.set(key, value);
      queueMicrotask(() => { (aborted ? tx.onabort : tx.oncomplete)?.(); through(); });
    };
    const run = (step, work) => {
      if (over) throw new Error('TransactionInactiveError');
      const r = { error: null };
      waiting += 1;
      turn.then(() => {
        if (over) return;
        if (idb.fail === step) {
          r.error = new Error(step);
          r.onerror?.();
          tx.onerror?.({ target: r });
          end(r.error);
          return;
        }
        r.result = work();
        r.onsuccess?.();
        waiting -= 1;
        if (!waiting) end(writes.size && idb.fail === 'commit' ? new Error('QuotaExceededError') : null);
      });
      return r;
    };
    tx.abort = () => end(null, true);
    tx.objectStore = () => ({
      get: (key) => run('get', () => structuredClone(writes.get(key) ?? disk.get(key))),
      put: (value, key) => { const copy = structuredClone(value); return run('put', () => { writes.set(key, copy); return key; }); },
    });
    return tx;
  }
  return idb;
}

/** Runs `body(idb)` with a fake `indexedDB` in place of whatever is there. */
async function withFakeDisk(body) {
  const had = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
  const idb = fakeIndexedDB();
  Object.defineProperty(globalThis, 'indexedDB', { value: idb, configurable: true, writable: true });
  try {
    await body(idb);
  } finally {
    if (had) Object.defineProperty(globalThis, 'indexedDB', had);
    else delete globalThis.indexedDB;
  }
}

/** A window of the browser: the modules of the game once more, for its own. */
const tab = (name) => import(`../../public/v2/games/pokemon/engine/state.mjs?${name}`);

test('여러 창: 다른 창이 저장한 모험은 옛 창이 덮지 못하고, 다시 읽은 뒤에는 저장된다', async () => {
  await withFakeDisk(async (idb) => {
    const api = { store: { key: 'tabs' } };
    const [A, B] = await Promise.all([tab('A'), tab('B')]);
    const money = () => idb.disk.get('tabs').regions.sinnoh.money;
    const earn = (page, save, value) => { save.regions.sinnoh.money = value; return page.saveState(api, save); };
    const a = await A.loadSave(api);
    await earn(A, a, 100);
    // B reads A's save; A goes on. That B has seen a save of A before must not let it write over the later ones.
    let b = await B.loadSave(api);
    expect(await B.isSaveStale(api)).toBe(false);
    await earn(A, a, 200);
    await A.writeSyncNote(api, { rev: 5, dirty: false });
    expect(await B.isSaveStale(api)).toBe(true);
    await expect(earn(B, b, 1)).rejects.toMatchObject({ name: 'StaleSaveError' });
    await expect(B.writeSyncNote(api, { rev: 1, dirty: false })).rejects.toMatchObject({ name: 'StaleSaveError' });
    expect(money()).toBe(200);
    expect(await B.readSaveNote(api, 'cloud')).toEqual({ rev: 5, dirty: false });
    // Two saves of one window under way at once are no conflict.
    await Promise.all([earn(A, a, 300), earn(A, a, 400)]);
    expect(money()).toBe(400);
    // The game closed and opened again on the same page, while a save of the first one is still under way.
    const late = earn(A, a, 500);
    await A.loadSave(api);
    await late;
    expect(money()).toBe(500);
    // Read again, B goes on, and now A is behind.
    b = await B.loadSave(api);
    expect(b.regions.sinnoh.money).toBe(500);
    await earn(B, b, 600);
    await expect(earn(A, a, 2)).rejects.toMatchObject({ name: 'StaleSaveError' });
    expect(money()).toBe(600);
    // A window of a version without marks, and a save that is gone.
    const { savedBy, savedNo, ...old } = idb.disk.get('tabs');
    expect([typeof savedBy, typeof savedNo]).toEqual(['string', 'number']);
    idb.disk.set('tabs', { ...old, updatedAt: old.updatedAt + 1 });
    await expect(earn(B, b, 3)).rejects.toMatchObject({ name: 'StaleSaveError' });
    idb.disk.delete('tabs');
    await earn(B, b, 700);
    expect(money()).toBe(700);
    // The marks stay on the disk of this device.
    expect(Object.keys(await B.loadSave(api))).not.toContain('savedBy');
  });
});

test('여러 창: 세 창이 아무렇게나 읽고 저장해도 저장된 진행은 하나도 사라지지 않는다 (120판)', async () => {
  const pages = await Promise.all(['A', 'B', 'C'].map(tab));
  let seed = 7;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
  let lost = 0, kept = 0, refused = 0;
  for (let game = 0; game < 120; game += 1) {
    // eslint-disable-next-line no-await-in-loop
    await withFakeDisk(async (idb) => {
      const api = { store: { key: `race-${game}` } };
      const saves = await Promise.all(pages.map((page) => page.loadSave(api)));
      const written = [];
      const step = async (i, id) => {
        if (rnd(4) === 0) { saves[i] = await pages[i].loadSave(api); return; }
        const save = saves[i];
        save.regions.sinnoh.badges.push(id);
        try {
          await pages[i].saveState(api, save);
          written.push(id);
        } catch (err) {
          expect(err.name).toBe('StaleSaveError');
          refused += 1;
          saves[i] = await pages[i].loadSave(api);
        }
      };
      // Now and then two or three windows at the same moment.
      for (let n = 0; n < 14; n += 1) {
        const first = rnd(3);
        await Promise.all(Array.from({ length: 1 + rnd(3) }, (_, k) => step((first + k) % 3, `${n}-${k}`)));
      }
      const { badges } = idb.disk.get(api.store.key).regions.sinnoh;
      kept += written.length;
      if (written.some((id) => !badges.includes(id))) lost += 1;
    });
  }
  expect(lost).toBe(0);
  expect(kept).toBeGreaterThan(500);
  expect(refused).toBeGreaterThan(100); // the windows really were in each other's way
});

test('저장소를 열거나 읽지 못하면 새 게임으로 여기지 않고, 쓰지 못하면 성공이라고 하지 않는다', async () => {
  const api = { store: { key: 'cloud-disk', sets: 0, set() { this.sets += 1; } } };
  await withFakeDisk(async (idb) => {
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
  });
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

test('화면: 다른 창에서 이어 한 모험을 옛 창이 덮지 않고, 불러오기 하나로 그 모험을 이어 간다', async ({ context }) => {
  const errors = [];
  const openWindow = async () => {
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
    await page.addStyleTag({ url: '/v2/style.css' });
    await page.evaluate(async () => {
      window.__pkFastAnim = true;
      document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
      const { mount } = await import('/v2/games/pokemon/main.mjs');
      window.game = await mount(document.querySelector('.game-host'), { store: { key: 'dc-game:pokemon:windows', set() {} }, points: { balance: () => 50, spend: () => true } });
    });
    return page;
  };
  const earn = (page, money, badges) => page.evaluate(async ([money, badges]) => {
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const debug = window.__pkDebug, save = debug.getState(), rs = save.regions.sinnoh;
    save.currentRegion = 'sinnoh';
    if (!rs.party.length) rs.party = [createMon(debug.getDb(), '399', 12)];
    Object.assign(rs, { started: true, stageId: 'ch02_oreburgh_gym', money, badges });
    await debug.setState(save);
  }, [money, badges]);
  const here = (page) => page.evaluate(() => { const rs = window.__pkDebug.getState().regions.sinnoh; return [rs.money, rs.badges]; });
  const disk = (page) => page.evaluate(async () => {
    const db = await new Promise((ok) => { const r = indexedDB.open('dc-game-pokemon'); r.onsuccess = () => ok(r.result); });
    const save = await new Promise((ok) => { const r = db.transaction('saves').objectStore('saves').get('dc-game:pokemon:windows'); r.onsuccess = () => ok(r.result); });
    db.close();
    return [save.regions.sinnoh.money, save.regions.sinnoh.badges];
  });

  const one = await openWindow();
  await earn(one, 1000, []);
  const two = await openWindow();
  expect(await here(two)).toEqual([1000, []]);
  await earn(one, 5000, ['coal']);

  // The switch of the header saves the whole game: in the older window it would have taken the badge back.
  await two.locator('input[data-pk-switch="speed"]').evaluate((n) => n.click());
  const modal = two.locator('[data-pk-modal="save-elsewhere"]');
  await expect(modal).toContainText('다른 창에서 모험을 이어 했어요. 그 모험을 불러올게요.');
  expect(await disk(two)).toEqual([5000, ['coal']]);
  await two.keyboard.press('Escape');
  await two.evaluate(() => window.__pkDebug.openMenu('bag'));
  await expect(modal).toBeVisible();
  await expect(two.locator('[data-pk-modal]')).toHaveCount(1);
  if (process.env.PK_SHOTS_DIR) await two.screenshot({ path: `${process.env.PK_SHOTS_DIR}/save-elsewhere-390.png` });
  await modal.getByRole('button', { name: '불러오기' }).click();
  await expect(two.locator('[data-pk-modal]')).toHaveCount(0);
  expect(await here(two)).toEqual([5000, ['coal']]);
  await earn(two, 6000, ['coal']);
  expect(await disk(one)).toEqual([6000, ['coal']]);

  // Coming back to a window that has nothing going on: no question at all.
  await one.evaluate(() => { window.game.pause(); window.game.resume(); });
  await expect.poll(() => here(one)).toEqual([6000, ['coal']]);
  await expect(one.locator('[data-pk-modal]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('화면: 다른 창보다 뒤처진 창의 스피드 모드는 포인트를 쓰지 않고, 불러온 뒤에 이어서 돈다', async ({ context }) => {
  const errors = [];
  const openWindow = async () => {
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
    await page.addStyleTag({ url: '/v2/style.css' });
    await page.evaluate(async () => {
      window.__pkFastAnim = true;
      window.left = 0;
      document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
      const { mount } = await import('/v2/games/pokemon/main.mjs');
      window.game = await mount(document.querySelector('.game-host'), { store: { key: 'dc-game:pokemon:windows-speed', set() {} }, points: {
        balance: () => window.left, spend: (n) => (window.left >= n ? ((window.left -= n), true) : false),
        onChange: (f) => { window.earn = (n) => { window.left += n; f(window.left); }; return () => {}; },
      } });
    });
    return page;
  };
  const play = (page, money) => page.evaluate(async (money) => {
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const debug = window.__pkDebug, save = debug.getState(), db = debug.getDb(), rs = save.regions.sinnoh;
    const ids = db.story.stages.map((s) => s.id);
    save.currentRegion = 'sinnoh';
    save.speedMode = true;
    if (!rs.party.length) rs.party = [createMon(db, '387', 40, { moves: ['tackle', 'razor-leaf'] })];
    Object.assign(rs, { started: true, money, stageId: 'ch03_route_204', completedStages: ids.slice(0, ids.indexOf('ch03_route_204')), stageProgress: { dialogueIdx: 100, trainerIdx: 0 } });
    await debug.setState(save);
  }, money);
  const left = (page) => page.evaluate(() => window.left);
  const disk = (page) => page.evaluate(async () => {
    const db = await new Promise((ok) => { const r = indexedDB.open('dc-game-pokemon'); r.onsuccess = () => ok(r.result); });
    const save = await new Promise((ok) => { const r = db.transaction('saves').objectStore('saves').get('dc-game:pokemon:windows-speed'); r.onsuccess = () => ok(r.result); });
    db.close();
    return { money: save.regions.sinnoh.money, exp: save.regions.sinnoh.party[0].exp };
  });

  const one = await openWindow();
  await play(one, 1000);
  const two = await openWindow();
  await play(one, 5000);
  const before = await disk(one);

  await two.evaluate(() => window.earn(20));
  const modal = two.locator('[data-pk-modal="save-elsewhere"]');
  await expect(modal).toBeVisible();
  expect(await left(two)).toBe(20); // turns that could not be saved are not paid for
  expect(await disk(two)).toEqual(before);

  await modal.getByRole('button', { name: '불러오기' }).click();
  await expect.poll(() => left(two)).toBeLessThan(20); // the points kept waiting go on in the adventure read just now
  await expect.poll(async () => (await disk(two)).exp).toBeGreaterThan(before.exp);
  expect((await disk(two)).money).toBeGreaterThan(1000); // of the 5000 of the other window, less a few supplies
  await expect(modal).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('화면: 받은 진행이 지방을 고르기 전이면 지방 선택 창이 열린다', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async () => {
    window.__pkFastAnim = true;
    window.later = 0;
    const now = Date.now;
    Date.now = () => now() + window.later;
    window.server = { doc: null };
    let n = 0;
    const cloud = {
      load: async () => window.server.doc && { ...window.server.doc },
      save: async (data, base) => {
        if ((window.server.doc?.rev ?? null) !== base) return { ok: false, conflict: true };
        n += 1;
        window.server.doc = { rev: n, savedAt: Date.now(), data };
        return { ok: true, rev: n };
      },
    };
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    window.game = await mount(document.querySelector('.game-host'), { cloud, store: { key: 'dc-game:pokemon:cloud-nowhere', set() {} }, points: { balance: () => 50, spend: () => true } });
    const debug = window.__pkDebug, save = debug.getState();
    save.currentRegion = 'sinnoh';
    Object.assign(save.regions.sinnoh, { started: true, stageId: 'ch02_oreburgh_gym', party: [createMon(debug.getDb(), '399', 14)] });
    await debug.setState(save);
    window.game.pause(); // shares it at once
  });
  await expect.poll(() => page.evaluate(() => Boolean(window.server.doc))).toBe(true);
  await expect(page.locator('[data-pk-modal]')).toHaveCount(0);
  await page.evaluate(() => {
    const doc = JSON.parse(window.server.doc.data);
    doc.save.currentRegion = null;
    window.server.doc = { rev: 'other', savedAt: Date.now(), data: JSON.stringify(doc) };
    window.later = 120000; // the shared progress is looked at once a minute
    window.game.resume();
  });
  await expect(page.locator('[data-pk-modal="region-hub"]')).toBeVisible();
  expect(await page.evaluate(() => window.__pkDebug.getState().currentRegion)).toBe(null);
  expect(errors).toEqual([]);
});
