import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createMon, getLevelUpEvolutionCandidates, getUsableEvoTargets } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { useFieldItem } from '../../public/v2/games/pokemon/engine/story.mjs';
import { settleExpGains } from '../../public/v2/games/pokemon/engine/speed.mjs';
import { normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { installServer, readCensus } from './games-kit.mjs';

const db = Object.fromEntries(['pokedex', 'moves', 'items', 'rules'].map((name) => [
  name, JSON.parse(readFileSync(new URL('../../public/v2/games/pokemon/data/' + name + '.json', import.meta.url))),
]));
const targets = (mon, context) => getLevelUpEvolutionCandidates(db, mon, context).map((x) => x.toKey);

test('모든 레벨업 진화에 조건과 도착 종이 있고 조건 충족 시 진화 가능', () => {
  const species = Object.values(db.pokedex.species);
  expect(species).toHaveLength(readCensus().species);
  for (const sp of species) {
    for (const rule of sp.evolutions) {
      expect(db.pokedex.species[rule.toKey]).toBeDefined();
      if (rule.trigger !== 'level-up') continue;
      expect(rule.minLevel || rule.happiness || rule.knownMove || rule.heldItem || rule.stageId || rule.partyKey || rule.minBeauty).toBeTruthy();
      if (rule.knownMove) expect(db.moves[rule.knownMove]).toBeDefined();
      const mon = {
        key: sp.key, level: rule.minLevel || 10, happiness: rule.happiness, beauty: rule.minBeauty,
        gender: rule.gender?.[0], heldItem: rule.heldItem, moves: [{ slug: rule.knownMove }],
        stats: { atk: { '>': 2, '<': 0 }[rule.atkDef] ?? 1, def: 1 },
      };
      const ctx = { stageId: rule.stageId, party: [{ key: rule.partyKey }], hour: rule.timeOfDay === 'night' ? 18 : 6 };
      expect(targets(mon, ctx)).toContain(rule.toKey);
      expect(targets({ key: sp.key, level: 1 }, { hour: 12 })).not.toContain(rule.toKey);
    }
  }
});

test('친밀도, 현지 시각 경계, 장소, 알 제외 동료, 성별 및 도구 시간', () => {
  const eevee = { key: '133', happiness: 160 };
  expect([5, 6, 17, 18].map((hour) => targets(eevee, { hour }))).toEqual([['197'], ['196'], ['196'], ['197']]);
  expect(targets({ ...eevee, happiness: 159 }, { hour: 6 })).toEqual([]);
  expect(targets(eevee, { hour: 6, stageId: 'ch04_eterna_forest' })).toEqual(['196', '470']);
  expect(targets({ key: '133' }, { stageId: 'ch11_route_216_217' })).toEqual(['471']); // the ice rock of Route 217
  expect(targets({ key: '133' }, { stageId: 'ch11_route_216' })).toEqual([]);
  expect(targets({ key: '82' }, { stageId: 'ch13_mt_coronet_climb' })).toEqual(['462']);
  expect(targets({ key: '458' }, { party: [{ key: '223', isEgg: true }] })).toEqual([]);
  expect(getUsableEvoTargets(db, { key: '281', gender: 'f' }, 'dawn-stone')).toEqual([]);
  expect(getUsableEvoTargets(db, { key: '207' }, 'razor-fang', { hour: 17 })).toEqual([]);
});

test('친밀도 진화는 모두 160부터다: 피츄와 랑딸랑도 220을 기다리지 않는다', () => {
  const rules = Object.values(db.pokedex.species).flatMap((sp) => sp.evolutions.filter((e) => e.happiness).map((e) => [sp.key, e.happiness]));
  expect(rules).toHaveLength(16); // 14 + 하나 Wave 1의 둘(두르쿤·또르박쥐, L-121)
  expect(rules.filter(([, n]) => n !== 160)).toEqual([]);
  for (const [key, to, hour] of [['172', '25', 12], ['433', '358', 22]]) {
    expect(targets({ key, level: 10, happiness: 160 }, { hour }), key).toEqual([to]);
    expect(targets({ key, level: 10, happiness: 159 }, { hour }), key).toEqual([]);
  }
  expect(targets({ key: '433', level: 10, happiness: 160 }, { hour: 12 })).toEqual([]); // Chingling: at night only
});

test('사탕과 스피드 진화, 도구 소비 및 중복 경험치 처리', () => {
  const mon = createMon(db, '207', 100, { heldItem: 'razor-fang' });
  const rs = { party: [mon], hour: 12, bag: { 'rare-candy': 1 } };
  expect(useFieldItem(db, rs, 'rare-candy').ok).toBe(false);
  rs.hour = 22;
  expect(useFieldItem(db, rs, 'rare-candy').evolutions[0].toKey).toBe('472');
  expect(mon.heldItem).toBe('razor-fang');
  const gain = { uid: mon.uid, leveledUp: true };
  const out = { learned: [], evolved: [] };
  settleExpGains(db, rs, [gain, gain], out);
  expect(mon.heldItem).toBeNull();
  expect(rs.pokedexCaught).toEqual(['472']);
  expect(rs.pokedexSeen).toEqual(['472']);
  expect(out.evolved).toHaveLength(1);
  rs.party = [createMon(db, '265', 7)];
  settleExpGains(db, rs, [{ uid: rs.party[0].uid, leveledUp: true }], out);
  expect(rs.party[0].key).toBe('265');
  expect(out.evolutionChoices[0].uid).toBe(rs.party[0].uid);
  rs.party = [createMon(db, '95', 10)];
  rs.bag['metal-coat'] = 1;
  expect(useFieldItem(db, rs, 'metal-coat').ok).toBe(true);
  expect(rs.pokedexCaught).toContain('208');
});

test('레벨업 직후 기술 조건 재판정과 진화 기술 교체 대기', () => {
  const mon = createMon(db, '190', 31, { moves: ['growl'] });
  const rs = { party: [mon], bag: { 'rare-candy': 1, 'metal-coat': 1 } };
  expect(targets(mon)).toEqual([]);
  expect(useFieldItem(db, rs, 'rare-candy').evolutions[0].toKey).toBe('424');
  mon.moves = [];
  settleExpGains(db, rs, [{ uid: mon.uid, leveledUp: true, pendingMoves: ['double-hit'] }], { learned: [], evolved: [] });
  expect(mon.key).toBe('424');
  rs.party = [createMon(db, '123', 30, { moves: ['quick-attack', 'leer', 'focus-energy', 'pursuit'] })];
  expect(useFieldItem(db, rs, 'metal-coat').pendingMoves).toContain('bullet-punch');
  expect(rs.bag['metal-coat'] || 0).toBe(0);
});

test('복수 진화 모달에서 두 번째 후보 선택 또는 취소', async ({ page }) => {
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  const result = await page.evaluate(async () => {
    const { renderEvolutionChoice } = await import('/v2/games/pokemon/ui/menus.mjs');
    const db = { pokedex: await (await fetch('pokedex.json')).json() };
    const choices = [];
    for (const idx of [1, 2]) {
      const modal = renderEvolutionChoice(db, { key: '265' }, [{ toKey: '266', nameKo: '266' }, { toKey: '268', nameKo: '268' }],
        (key) => choices.push(key), () => choices.push('cancel'));
      document.body.append(modal);
      modal.querySelectorAll('.pk-target-card, .pk-pt-round')[idx].click();
      modal.remove();
    }
    return choices;
  });
  expect(result).toEqual(['268', 'cancel']);
});

test('이브이 사탕 사용부터 진화 선택과 도감 저장까지', { tag: '@clock' }, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async () => {
    window.__pkFastAnim = true;
    document.body.replaceChildren();
    const host = document.createElement('div');
    host.className = 'game-host';
    document.body.append(host);
    const { mount } = await import('../main.mjs');
    const { createMon } = await import('../engine/pokemon.mjs');
    const api = { store: { key: 'dc-game:pokemon:evo-test', set() {} }, points: { balance: () => 50, spend: () => true } };
    await mount(host, api);
    const debug = window.__pkDebug, save = debug.getState();
    save.currentRegion = 'sinnoh';
    const rs = save.regions.sinnoh;
    Object.assign(rs, { started: true, stageId: 'ch04_eterna_forest', bag: { 'rare-candy': 2 },
      party: [createMon(debug.getDb(), '133', 14, { moves: ['growl'], happiness: 180 })] });
    await debug.setState(save);
    debug.openMenu('bag');
  });
  const choose = async () => {
    await page.locator('[data-pk-modal="bag"] .pk-target-card').first().click();
    await expect(page.locator('[data-pk-modal="evolution-choice"]')).toBeVisible();
  };
  await page.locator('[data-pk-bag-peek="item:rare-candy"]').click();
  await page.locator('[data-pk-bag-act="use"]').click();
  await choose();
  await page.getByRole('button', { name: '진화 취소' }).click();
  await expect(page.locator('.pk-bagx-picker')).toBeVisible(); // a candy is left: the same choice again
  expect(await page.evaluate(() => window.__pkDebug.getState().regions.sinnoh.party[0].key)).toBe('133');
  await choose();
  if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: process.env.PK_SHOTS_DIR + '/evolution-choice.png' });
  await page.getByRole('button', { name: '리피아', exact: true }).click();
  await page.locator('[data-pk-evo="confirm"]').click();
  await expect(page.locator('[data-pk-modal="bag"]')).toBeVisible();
  await expect(page.locator('.pk-bagx-picker')).toBeHidden(); // none left
  const saved = await page.evaluate(async () => {
    const { loadSave } = await import('../engine/state.mjs');
    return (await loadSave({ store: { key: 'dc-game:pokemon:evo-test' } })).regions.sinnoh;
  });
  expect(saved.party[0].key).toBe('470');
  expect(saved.pokedexCaught).toContain('470');
  expect(saved.bag['rare-candy'] || 0).toBe(0);
});

/** The game alone on a page with an account. Called again it is a refresh: only what the game kept by itself is there. */
async function bootAlone(page, key, fast = true) {
  await page.evaluate(() => window.__pkDebug?.sendNow()).catch(() => {});
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(installServer);
  await page.evaluate(async ([key, fast]) => {
    window.__pkFastAnim = fast;
    document.body.replaceChildren();
    const host = document.createElement('div');
    host.className = 'game-host';
    document.body.append(host);
    const { mount } = await import('../main.mjs');
    await mount(host, { store: { key: `dc-game:pokemon:${key}`, set() {} }, cloud: window.__pkServer(key), points: { balance: () => 50, spend: () => true } });
  }, [key, fast]);
}
const seedStone = (page) => page.evaluate(async () => {
  const { createMon } = await import('../engine/pokemon.mjs');
  const debug = window.__pkDebug, save = debug.getState(), db = debug.getDb();
  save.currentRegion = 'sinnoh';
  // Scyther + Metal Coat: four moves, so the evolution asks about a new one.
  Object.assign(save.regions.sinnoh, { started: true, stageId: 'ch04_eterna_forest', bag: { 'metal-coat': 2, 'fire-stone': 2 }, party: [
    createMon(db, '123', 30, { moves: ['quick-attack', 'leer', 'focus-energy', 'pursuit'] }), createMon(db, '133', 20, { moves: ['growl'] })] });
  await debug.setState(save);
  debug.openMenu('bag');
});
const useStone = async (page, slug, idx) => {
  await page.locator(`[data-pk-bag-peek="item:${slug}"]`).click();
  await page.locator('[data-pk-bag-act="use"]').click();
  // Two taps in one frame: the second must find nothing to press. What the scene opened with is read the moment it is put up
  // (the point is paid first), for on a slow machine the short scene may be over before the next look.
  return page.locator('.pk-target-card').nth(idx).evaluate(async (n) => {
    const find = () => document.querySelector('[data-pk-modal="evolution"]');
    const opened = new Promise((resolve) => {
      new MutationObserver((_, seen) => { if (find()) { seen.disconnect(); resolve(find()); } }).observe(document.body, { childList: true, subtree: true });
      setTimeout(resolve, 5000);
    });
    n.click(); n.click();
    const scene = await opened;
    return { text: scene?.textContent, buttons: [...scene?.querySelectorAll('button') || []].filter((b) => getComputedStyle(b).visibility !== 'hidden').length };
  });
};
const savedRegion = (page, key) => page.evaluate(async (key) => {
  const { loadSave } = await import('../engine/state.mjs');
  return (await loadSave({ store: { key: `dc-game:pokemon:${key}` } })).regions.sinnoh;
}, key);

test('도구 진화도 같은 장면을 거친다: 취소 없음, 도구 하나만, 진화 뒤 기술 물음까지', async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 706 });
  await bootAlone(page, 'evo-item');
  await seedStone(page);
  const opened = await useStone(page, 'metal-coat', 0);
  expect(opened.text).toContain('스라크의 상태가');
  expect(opened.buttons).toBe(0); // nothing to cancel with
  const scene = page.locator('[data-pk-modal="evolution"]');
  await page.keyboard.press('Escape');
  await expect(scene).toContainText('핫삼으로 진화했다!');
  await scene.locator('[data-pk-evo="confirm"]').click();
  await expect(page.locator('[data-pk-modal="move-learn"]')).toBeVisible();
  const rs = await savedRegion(page, 'evo-item');
  expect(rs.party[0].key).toBe('212');
  expect(rs.bag['metal-coat']).toBe(1);
  expect(rs.pokedexCaught).toContain('212');
});

test('도구로 진화한 뒤 그 도구가 남아 있고 쓸 포켓몬이 있으면 같은 판이 다시 열린다', async ({ page }) => {
  await bootAlone(page, 'evo-again');
  await page.evaluate(async () => {
    const { createMon } = await import('../engine/pokemon.mjs');
    const debug = window.__pkDebug, save = debug.getState(), db = debug.getDb();
    save.currentRegion = 'sinnoh';
    Object.assign(save.regions.sinnoh, { started: true, stageId: 'ch04_eterna_forest', bag: { 'fire-stone': 3 },
      party: [0, 1].map(() => createMon(db, '133', 20, { moves: ['growl'] })) });
    await debug.setState(save);
    debug.openMenu('bag');
  });
  const scene = page.locator('[data-pk-modal="evolution"]');
  const picker = page.locator('[data-pk-modal="bag"] .pk-bagx-picker');
  await useStone(page, 'fire-stone', 0);
  await scene.locator('[data-pk-evo="confirm"]').click();
  await expect(picker).toBeVisible();
  await expect(picker.locator('.pk-target-card').nth(0)).toBeDisabled();
  await picker.locator('.pk-target-card').nth(1).click();
  await scene.locator('[data-pk-evo="confirm"]').click();
  // One stone is left, but nobody can use it.
  await expect(page.locator('[data-pk-bag-peek="item:fire-stone"] .pk-bagx-count')).toHaveText('×1');
  await expect(picker).toBeHidden();
});

for (const [width, height] of [[1280, 800], [390, 844]]) {
  test(`진화 물음 뒤에 가방이 다시 열리면 고른 줄이 보이는 곳에 있다 (${width})`, { tag: '@clock' }, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await bootAlone(page, 'evo-row');
    await page.evaluate(async () => {
      const { createMon } = await import('../engine/pokemon.mjs');
      const debug = window.__pkDebug, save = debug.getState(), db = debug.getDb();
      save.currentRegion = 'sinnoh';
      // The newest come first, so what was got first is the last line of a long list.
      const more = Object.values(db.items).filter((item) => item.pocket === 'held').slice(0, 40).map((item) => [item.slug, 1]);
      Object.assign(save.regions.sinnoh, { started: true, stageId: 'ch04_eterna_forest', bag: { 'rare-candy': 2, ...Object.fromEntries(more) },
        party: [createMon(db, '133', 14, { moves: ['growl'], happiness: 180 })] });
      await debug.setState(save);
      debug.openMenu('bag');
    });
    const bag = page.locator('[data-pk-modal="bag"]');
    const row = bag.locator('[data-pk-bag-peek="item:rare-candy"]');
    const top = () => bag.locator('.pk-bagx-list').evaluate((n) => n.scrollTop);
    expect(await top()).toBe(0); // nothing was pressed yet: the first line
    await expect(row).not.toBeInViewport();
    await row.click();
    await bag.locator('[data-pk-bag-act="use"]').click();
    await bag.locator('.pk-target-card').first().click();
    await page.getByRole('button', { name: '진화 취소' }).click();
    await expect(bag.locator('.pk-bagx-picker')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(bag.locator('.pk-bagx-picker')).toBeHidden();
    await expect(row).toHaveClass(/is-peek/);
    await expect(row).toBeInViewport({ ratio: 1 });
    expect(await top()).toBeGreaterThan(0);
  });
}

test('도구 진화 장면 도중 새로고침해도 진화와 도구가 맞는다', async ({ page }) => {
  await bootAlone(page, 'evo-reload', false);
  await seedStone(page);
  await useStone(page, 'fire-stone', 1);
  await expect(page.locator('[data-pk-modal="evolution"] .pk-evo-stage')).toHaveAttribute('data-phase', /glow|morph/);
  await expect.poll(async () => (await savedRegion(page, 'evo-reload')).party.map((m) => m.key)).toEqual(['123', '136']);
  await bootAlone(page, 'evo-reload');
  const rs = await page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
  expect(rs.party.map((m) => m.key)).toEqual(['123', '136']);
  expect(rs.bag['fire-stone']).toBe(1);
  await expect(page.locator('[data-pk-modal]')).toHaveCount(0);
});

test('스피드 모드로 지나간 진화도 끝난 뒤 같은 장면을 보여 주고 저절로 닫힌다', async ({ page }) => {
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async () => {
    window.__pkFastAnim = true;
    document.body.replaceChildren();
    const host = document.createElement('div');
    host.className = 'game-host';
    document.body.append(host);
    const { mount } = await import('../main.mjs');
    let left = 0;
    await mount(host, { store: { key: 'dc-game:pokemon:evo-speed', set() {} }, points: {
      balance: () => left, spend: (n) => (left >= n ? ((left -= n), true) : false), onChange: (f) => { window.__earn = (n) => { left += n; f(left); }; return () => {}; },
    } });
    const { createMon, expForLevel } = await import('../engine/pokemon.mjs');
    const debug = window.__pkDebug, save = debug.getState(), db = debug.getDb();
    save.currentRegion = 'sinnoh';
    save.speedMode = true;
    const mon = createMon(db, '387', 17, { moves: ['tackle', 'razor-leaf'] }); // one point short of 18 = Grotle
    mon.exp = expForLevel(db.pokedex.species['387'].growthRate, 18, db.rules) - 1;
    const ids = db.story.stages.map((s) => s.id);
    Object.assign(save.regions.sinnoh, { started: true, stageId: 'ch03_route_204', completedStages: ids.slice(0, ids.indexOf('ch03_route_204')),
      stageProgress: { dialogueIdx: 100, trainerIdx: 0 }, party: [mon] });
    await debug.setState(save);
    window.__earn(12);
  });
  const scene = page.locator('[data-pk-modal="evolution"]');
  await expect(scene).toContainText('수풀부기로 진화했다!');
  await expect(scene).toHaveCount(0); // nobody taps
  expect(await page.evaluate(() => window.__pkDebug.getState().regions.sinnoh.party[0].key)).toBe('388');
});

test('저장된 물음은 제 모양인 것만 남는다: 없으면 자리도 없다', () => {
  const asks = (pendingAsk) => normalizeRegionState({ started: true, pendingAsk }, 'sinnoh').pendingAsk;
  const kept = [{ kind: 'move', uid: 'a', moveSlug: 'bite' }, { kind: 'evo', uid: 'a', toKey: '388', context: { stageId: 'ch01_route_202', hour: 21 } }, { kind: 'evo', uid: 'b' }];
  expect(asks(kept)).toEqual(kept);
  expect(asks([null, 7, { kind: 'evolved', uid: 'a' }, { kind: 'move', uid: 'a' }, { kind: 'evo' }, { ...kept[0], mon: {} }, { kind: 'evo', uid: 'c', toKey: 3, context: { stageId: 4, hour: 99, party: [] } }]))
    .toEqual([kept[0], { kind: 'evo', uid: 'c', context: { stageId: null } }]);
  for (const none of [undefined, null, {}, [], 'x', [{}]]) expect('pendingAsk' in normalizeRegionState({ started: true, pendingAsk: none }, 'sinnoh')).toBe(false);
});

/** The name of the window on screen, if any. */
const windowOf = (page) => page.evaluate(() => document.querySelector('[data-pk-modal]')?.dataset.pkModal ?? null);
const asksOf = async (page, key) => (await savedRegion(page, key)).pendingAsk?.map((ask) => [ask.kind, ask.moveSlug || '']) ?? [];
const refuseMove = async (page) => {
  await page.locator('[data-pk-modal="move-learn"]').getByRole('button', { name: '배우지 않기' }).click();
  await page.locator('[data-pk-learn-skip="yes"]').click();
};

test('기술·진화 물음은 답하기 전에 새로고침해도 다시 묻고, 답한 뒤에는 다시 묻지 않는다', async ({ page }) => {
  await bootAlone(page, 'evo-ask');
  // Turtwig at 20 and a candy: 물기 at a full set of four, then Grotle (from 18 on).
  await page.evaluate(async () => {
    const { createMon } = await import('../engine/pokemon.mjs');
    const debug = window.__pkDebug, save = debug.getState(), db = debug.getDb();
    save.currentRegion = 'sinnoh';
    Object.assign(save.regions.sinnoh, { started: true, stageId: 'ch04_eterna_forest', bag: { 'rare-candy': 1 },
      party: [createMon(db, '387', 20, { moves: ['tackle', 'withdraw', 'leer', 'growl'] })] });
    await debug.setState(save);
    debug.openMenu('bag');
  });
  await page.locator('[data-pk-bag-peek="item:rare-candy"]').click();
  await page.locator('[data-pk-bag-act="use"]').click();
  await page.locator('.pk-target-card').first().click();
  await expect.poll(() => windowOf(page)).toBe('move-learn');
  await expect.poll(async () => (await asksOf(page, 'evo-ask')).map(([kind]) => kind)).toEqual(['move', 'evo']);
  const move = 'bite';

  await bootAlone(page, 'evo-ask');
  await expect.poll(() => windowOf(page)).toBe('move-learn');
  expect((await asksOf(page, 'evo-ask'))[0]).toEqual(['move', move]);
  await refuseMove(page);
  await expect.poll(() => windowOf(page)).toBe('evolution');
  await expect.poll(async () => (await asksOf(page, 'evo-ask')).map(([kind]) => kind)).toEqual(['evo']); // the refusal is kept

  await bootAlone(page, 'evo-ask');
  await expect.poll(() => windowOf(page)).toBe('evolution');
  await page.locator('[data-pk-evo="confirm"]').click();
  await expect.poll(async () => (await savedRegion(page, 'evo-ask')).party[0].key).toBe('388');
  for (let i = 0; i < 4 && await windowOf(page) === 'move-learn'; i += 1) {
    await refuseMove(page);
    await page.waitForTimeout(100);
  }
  await expect.poll(() => windowOf(page)).toBe(null);
  expect(await asksOf(page, 'evo-ask')).toEqual([]);
  expect((await savedRegion(page, 'evo-ask')).party[0].moves.map((m) => m.slug)).not.toContain(move);

  await bootAlone(page, 'evo-ask');
  await page.waitForTimeout(300);
  expect(await windowOf(page)).toBe(null);
});

test('파티에 동료가 있어야 하는 진화 물음도 새로고침한 뒤 다시 묻는다 (타만타와 총어)', async ({ page }) => {
  await bootAlone(page, 'evo-party');
  await page.evaluate(async () => {
    const { createMon } = await import('../engine/pokemon.mjs');
    const debug = window.__pkDebug, save = debug.getState(), db = debug.getDb();
    save.currentRegion = 'sinnoh';
    Object.assign(save.regions.sinnoh, { started: true, stageId: 'ch04_eterna_forest', bag: { 'rare-candy': 1 },
      party: [createMon(db, '458', 17, { moves: ['tackle'] }), createMon(db, '223', 10)] });
    await debug.setState(save);
    debug.openMenu('bag');
  });
  await page.locator('[data-pk-bag-peek="item:rare-candy"]').click();
  await page.locator('[data-pk-bag-act="use"]').click();
  await page.locator('.pk-target-card').first().click();
  await expect.poll(() => windowOf(page)).toBe('evolution');
  await expect.poll(async () => (await asksOf(page, 'evo-party')).map(([kind]) => kind)).toEqual(['evo']);

  for (let i = 0; i < 2; i += 1) { // asking again must not lose it either
    await bootAlone(page, 'evo-party');
    await expect.poll(() => windowOf(page)).toBe('evolution');
  }
  await page.locator('[data-pk-evo="confirm"]').click();
  await expect.poll(async () => (await savedRegion(page, 'evo-party')).party[0].key).toBe('226');
  await expect.poll(() => asksOf(page, 'evo-party')).toEqual([]);
});
