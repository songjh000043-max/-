/** The Battle Frontier of Johto: its own partners, 51 tutor moves and a longer BP shelf, on the rules every region shares. */
import { test, expect } from '@playwright/test';
import { existsSync } from 'node:fs';
import * as F from '../../public/v2/games/pokemon/engine/frontier.mjs';
import { machineCatalog } from '../../public/v2/games/pokemon/engine/machines.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { expectNoOverflow, gameData, openGame, patchState, readState } from './games-kit.mjs';

const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items'].map((name) => [name, gameData(name)]));
const db = { ...shared, region: gameData('regions').find((r) => r.id === 'johto'), rules: { ...gameData('rules'), ...gameData('johto_rules') }, story: gameData('johto_story'), world: gameData('johto_world') };
const own = gameData('johto_frontier');
const data = { ...gameData('frontier'), ...own }; // as `loadFrontier('johto')`
const PARTNERS = ['whitney', 'morty', 'lance', 'eusine', 'jasmine'];
const save = (over = {}) => normalizeRegionState({
  ...createEmptyRegionState('johto'), started: true, playerName: '금선', starterKey: '152', championCleared: true, stageId: 'jpg_battle_frontier',
  party: [createMon(db, '445', 70, { heldItem: 'leftovers' }), createMon(db, '448', 60), createMon(db, '143', 55)], ...over,
}, 'johto');

test('데이터: 파트너 다섯의 세트는 배울 수 있는 기술뿐, 기술가르침 51개, 이름은 공통 그대로', () => {
  expect(Object.keys(F.partnersOf(data))).toEqual(PARTNERS);
  expect(own.names).toBeUndefined();
  for (const [id, who] of Object.entries(own.partnerPeople)) {
    expect([who.nameKo.length > 1, who.helloKo.length > 5, who.againKo.includes('{player}'), db.story.stages.some((s) => s.id === who.metStage)], id).toEqual([true, true, true, true]);
    expect(existsSync(new URL(`../../public/v2/games/pokemon/assets/${who.sprite}`, import.meta.url)), id).toBe(true);
    expect(data.partners[id]).toHaveLength(3);
    for (const s of data.partners[id]) {
      const at = `${who.nameKo} ${db.pokedex.species[s.key]?.nameKo}`;
      expect([new Set(s.moves).size, Boolean(db.items[s.item])], at).toEqual([4, true]);
      for (const m of s.moves) expect(Boolean(db.moves[m]) && (F.canLearn(db, data, s.key, m) || F.canLearn(db, gameData('frontier'), s.key, m)), `${at} ${m}`).toBe(true);
    }
  }
  const tutor = Object.entries(own.tutor);
  expect(tutor).toHaveLength(51);
  for (const [slug, t] of tutor) expect([Boolean(db.moves[slug]), t.bp > 0, t.also.length > 0], slug).toEqual([true, true, true]);
  // The first region has none of this.
  expect([F.partnersOf(gameData('frontier')), F.bpShop(gameData('frontier')).length]).toEqual([F.PARTNERS, F.BP_SHOP.length]);
});

test('파트너 타워: 성도 파트너와 나가고, 새로고침해도 그대로, 기록에 남고 파티는 그대로다', () => {
  for (const id of PARTNERS) {
    let rs = save();
    const party = JSON.stringify(rs.party);
    const res = F.startRun(db, data, rs, { facility: 'tower', picks: [0, 1], partner: id });
    expect(res.reason || 'ok', id).toBe('ok');
    expect(res.run.team.map((m) => m.partner || '')).toEqual(['', '', id, id]);
    expect(res.run.team[2].nickname).toContain(`${own.partnerPeople[id].nameKo}의 `);
    expect(F.duplicateReason(db, res.run.team)).toBe('');
    const text = JSON.stringify(rs.frontier);
    rs = normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'johto');
    expect(JSON.stringify(rs.frontier)).toBe(text);
    rs.frontier.run.arena = { party: rs.frontier.run.team.map((m) => ({ ...m })) };
    rs.frontier.run.phase = 'battle';
    F.finishBattle(db, rs, 'win');
    expect(rs.frontier.towerStats.partnerBy[id]).toBe(1);
    expect(normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'johto').frontier.towerStats.partnerBy[id]).toBe(1);
    expect(JSON.stringify(rs.party)).toBe(party);
  }
  // Somebody of another region does not come along, and a run with a made-up partner is dropped.
  expect(F.startRun(db, data, save(), { facility: 'tower', picks: [0, 1], partner: 'cheryl' }).ok).toBe(false);
  const rs = save();
  F.startRun(db, data, rs, { facility: 'tower', picks: [0, 1], partner: 'lance' });
  rs.frontier.run.partner = 'nobody';
  expect(normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'johto').frontier.run).toBe(null);
});

test('BP 교환소: 영양제 1 BP와 기술머신이 더해지고, BP가 모자라면 아무것도 주지 않는다', () => {
  expect(own.extraShop).toHaveLength(21);
  const catalog = machineCatalog(db);
  for (const [slug, bp] of own.extraShop) {
    expect(bp > 0 && (slug.startsWith('tm-') ? catalog.has(slug.slice(3)) : Boolean(db.items[slug])), slug).toBe(true);
    const rs = save();
    rs.frontier.bp = bp;
    expect(F.buyWithBp(db, rs, slug, data)).toMatchObject({ ok: true, price: bp });
    expect([rs.frontier.bp, rs.bag[slug], F.buyWithBp(db, rs, slug, data).ok, rs.bag[slug]], slug).toEqual([0, 1, false, 1]);
  }
  const rs = save();
  rs.frontier.bp = 999;
  expect(F.buyWithBp(db, rs, 'tm-earthquake').ok).toBe(false);
  expect(new Set(F.bpShop(data).map(([s]) => s)).size).toBe(F.bpShop(data).length);
});

/* ------------------------------------------------------------------ on screen */

const region = async (page) => (await readState(page)).regions.johto;
const shot = async (page, name) => { if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/${name}.png` }); };
async function enter(page, over = {}) {
  await page.route('**/data/regions.json', (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(gameData('regions').map((r) => ({ ...r, playable: true }))) }));
  await openGame(page, { isAdmin: true, key: 'dc-game:pokemon:jfrontier' });
  await patchState(page, async (whole, value) => {
    const { createEmptyRegionState: empty } = await import('/v2/games/pokemon/engine/state.mjs');
    const { createMon: make } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const kit = window.__pkDebug.getDb();
    const { stages } = await (await fetch('/v2/games/pokemon/data/johto_story.json')).json();
    whole.currentRegion = 'johto';
    whole.regions.johto = {
      ...empty('johto'), started: true, playerName: '금선', starterKey: '152', starterSlug: 'chikorita', championCleared: true, stageId: 'jpg_battle_frontier',
      completedStages: stages.map((s) => s.id), stageProgress: { dialogueIdx: 999, afterDialogueIdx: 999, trainerIdx: 999, bossDone: true, rivalDone: true, wildBossDone: true },
      party: [make(kit, '445', 70), make(kit, '448', 60), make(kit, '143', 55)], ...value,
    };
    whole.regions.johto.frontier = { ...whole.regions.johto.frontier, bp: 300 };
  }, over);
}
async function open(page, id) {
  const button = page.locator(`[data-pk-facility="${id}"], [data-pk-hub-holds~="${id}"]`).first();
  await button.click();
  if (await button.getAttribute('data-pk-hub-group')) await page.locator(`.pk-hub-menu [data-pk-facility="${id}"]`).click();
  await expect(page.locator('[data-pk-modal="frontier"]')).toBeVisible();
}
const close = (page) => page.locator('[data-pk-modal="frontier"]').getByRole('button', { name: '닫기' }).click();

test('화면: 교환소와 기술가르침 단추, 파트너 고르기, 도전 중 새로고침', async ({ page }) => {
  test.setTimeout(120000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await enter(page);
  await open(page, 'bp_exchange');
  await expect(page.locator('[data-fr-item-row="protein"]')).toContainText('1 BP');
  await expect(page.locator('[data-fr-item-row="tm-earthquake"]')).toContainText('지진');
  for (const [w, h] of [[320, 640], [1180, 600]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.locator('[data-fr-item-row="tm-earthquake"]').click();
    await shot(page, `jfrontier-shop-${w}`);
    await expectNoOverflow(page);
  }
  await page.locator('[data-fr-buy="tm-earthquake"]').click();
  await expect.poll(async () => { const rs = await region(page); return [rs.bag['tm-earthquake'], rs.frontier.bp]; }).toEqual([1, 220]);
  await close(page);
  await open(page, 'move_tutor');
  await expect(page.locator('[data-fr-tab="tutor"]')).toHaveAttribute('aria-selected', 'true');
  await shot(page, 'jfrontier-tutor');
  await page.locator('[data-fr-tab="records"]').click();
  await expect(page.locator('[data-fr-by]')).toHaveCount(5);
  await expect(page.locator('[data-fr-by="lance:0"]')).toBeVisible();
  await page.locator('[data-fr-tab="run"]').click();
  await page.locator('[data-fr-facility="tower"]').click();
  await page.locator('[data-fr-mode="partner"]').click();
  await expect(page.locator('[data-fr-partner]')).toHaveCount(5);
  await page.locator('[data-fr-partner="lance"]').click();
  await expect(page.locator('[data-fr-partner-say="lance"]')).toContainText('금선');
  await page.locator('[data-fr-pick="0"]').click();
  await page.locator('[data-fr-pick="1"]').click();
  await shot(page, 'jfrontier-partner');
  await page.locator('[data-fr-start]').click();
  await expect(page.locator('[data-fr-phase="ready"]')).toContainText(own.partnerPeople.lance.nameKo);
  const mine = async () => (await region(page)).party.slice(0, 3).map(({ uid, key, level, exp, hp, status, heldItem, moves }) => ({ uid, key, level, exp, hp, status, heldItem, moves }));
  const before = await mine();
  // Written by the start itself. The write goes on behind the screen, so the reload waits for it and for nothing else.
  await expect.poll(() => page.evaluate(() => new Promise((ok) => {
    const open = indexedDB.open('dc-game-pokemon');
    open.onsuccess = () => {
      const get = open.result.transaction('saves').objectStore('saves').get('dc-game:pokemon:jfrontier');
      get.onsuccess = () => { open.result.close(); ok(get.result.regions.johto.frontier.run?.phase); };
    };
  }))).toBe('ready');
  await openGame(page, { isAdmin: true, key: 'dc-game:pokemon:jfrontier' });
  await open(page, 'frontier');
  await expect(page.locator('[data-fr-phase="ready"]')).toContainText(own.partnerPeople.lance.nameKo);
  await page.locator('[data-fr-go]').click();
  await expect(page.locator('.pk-cmd-fight')).toBeEnabled({ timeout: 15000 });
  await shot(page, 'jfrontier-battle');
  // Closing the app in the middle of the battle: the party of the journey is as it was.
  await openGame(page, { isAdmin: true, key: 'dc-game:pokemon:jfrontier' });
  expect(await mine()).toEqual(before);
  expect(errors).toEqual([]);
});

test('화면: 검은먹시티의 기술가르침은 프런티어가 열지 않는다', async ({ page }) => {
  await enter(page, { stageId: 'jh09_blackthorn_city' });
  const res = await page.evaluate(async () => {
    const { createFrontierFeature } = await import('/v2/games/pokemon/ui/frontier.mjs');
    const make = (facilities) => createFrontierFeature({ db: window.__pkDebug.getDb(), rs: () => ({}), townHere: () => ({ facilities }) });
    return [['center', 'move_tutor'], ['center', 'frontier', 'bp_exchange'], []].map((f) => { const x = make(f); return [x.opens('move_tutor'), x.opens('mart'), x.quick({}).map((q) => q.id)]; });
  });
  expect(res).toEqual([[false, false, []], [true, false, ['bp_exchange', 'move_tutor']], [false, false, []]]);
});
