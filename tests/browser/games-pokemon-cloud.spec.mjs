import { test, expect } from '@playwright/test';
import { createCloudSync } from '../../public/v2/games/pokemon/engine/cloud.mjs';
import { createEmptySave, normalizeSave } from '../../public/v2/games/pokemon/engine/state.mjs';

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
      blocked: () => d.dev, idle: () => true, apply: async (next) => { d.save = next; }, now: () => d.time,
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
