/** 포핀: 굽기 계산·냄비·케이스·먹이기·밀로틱, 연고시티 애호가 클럽과 포핀하우스, 장막 백화점 지하 1층. 콘테스트는 이 게임에 없다. */
import { test, expect } from '@playwright/test';
import { takeGift } from './games-kit.mjs';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import * as F from '../../public/v2/games/pokemon/engine/poffin.mjs';
import * as P from '../../public/v2/games/pokemon/engine/people.mjs';
import { deptStock, itemSources } from '../../public/v2/games/pokemon/engine/item_sources.mjs';
import { createMon, evolveMon, getLevelUpEvolutionCandidates } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';

/** Opens a place of the board: a button of its own, or an entry of the group that holds it (`마을 시설`, `야외 활동`). */
async function openPlace(page, id) {
  const button = page.locator(`[data-pk-facility="${id}"], [data-pk-hub-holds~="${id}"]`).first();
  await button.click();
  if (await button.getAttribute('data-pk-hub-group')) await page.locator(`.pk-hub-menu [data-pk-facility="${id}"]`).click();
}

const ROOT = new URL('../../public/v2/games/pokemon/', import.meta.url);
const json = (name) => JSON.parse(readFileSync(new URL(`data/${name}.json`, ROOT)));
const db = Object.fromEntries(['pokedex', 'moves', 'items', 'abilities', 'rules', 'world', 'story'].map((k) => [k, json({ world: 'sinnoh_world', story: 'sinnoh_story' }[k] || k)]));
// 성도 Wave 1: 규토리 7종은 도구 도감의 분류만 `berries`다. 맛이 없고, 가방이 아니라 규토리케이스에만 들어간다.
const BERRIES = Object.values(db.items).filter((i) => i.pocket === 'berries' && !i.slug.endsWith('-apricorn'));
const save = (party = [], extra = {}) => Object.assign(createEmptyRegionState('sinnoh'), { party, bag: { 'poffin-case': 1 }, ...extra });
const mon = (key, level = 20, extra = {}) => Object.assign(createMon(db, key, level), extra);
const berry = (flavors, smoothness = 25) => ({ numbers: { flavors: Object.fromEntries(F.FLAVORS.map((k, i) => [k, flavors[i]])), smoothness } });
const chairman = db.world.people.find((p) => p.id === 'fan_chairman');

test('굽기는 원작 식 그대로다: 옆 맛에 약해지고, 빠를수록 세지고, 탄 만큼 약해진다', () => {
  const cook = (slug, run) => F.cookPoffin(db.items[slug], run);
  // 매운맛 10: 10-0, 신맛 0-10이 하나 내려가 모두 1씩 준다. 매끄러움은 열매 - 1.
  expect(cook('cheri-berry')).toEqual({ type: 0, f: [9, 0, 0, 0, 0], smooth: 24 });
  expect(cook('chesto-berry', { time: 900 })).toEqual({ type: 6, f: [0, 18, 0, 0, 0], smooth: 24 });
  expect(cook('chesto-berry', { time: 960 }).f).toEqual([0, 17, 0, 0, 0]); // 1.88배 = 16.92, 반올림
  expect(cook('chesto-berry', { time: 900, burned: 3, spilled: 2 }).f).toEqual([0, 13, 0, 0, 0]);
  // 라즈열매(맵고 떫음)는 떫은맛만 남는다.
  expect(cook('razz-berry')).toEqual({ type: 6, f: [0, 9, 0, 0, 0], smooth: 19 });
  expect(F.poffinNameKo(cook('spelon-berry'))).toBe('맵고 떫은 포핀');
  expect(F.poffinLevel(cook('spelon-berry'))).toBe(19);
  // 맛 하나가 50을 넘으면 순한 맛, 셋이면 진한 맛, 넷이면 느끼한 포핀.
  expect(F.poffinNameKo(cook('enigma-berry', { time: 960 }))).toBe('순한 맛 포핀');
  expect(F.poffinNameKo(F.makePoffin([5, 5, 5, 0, 0], 20))).toBe('진한 맛 포핀');
  expect(F.poffinNameKo(F.makePoffin([5, 5, 5, 5, 0], 20))).toBe('느끼한 포핀');
  expect(F.poffinNameKo(F.makePoffin([0, 0, 7, 0, 9], 20))).toBe('새콤달콤 포핀');
  // 남은 맛이 없으면 아무 맛 셋이 2씩인 맛없는 포핀.
  const bad = cook('cheri-berry', { burned: 20 });
  expect(F.poffinNameKo(bad)).toBe('맛없는 포핀');
  expect([...bad.f].sort()).toEqual([0, 0, 2, 2, 2]);
  expect(F.cookPoffin(berry([10, 0, 0, 0, 0], 10)).smooth).toBe(15); // 매끄러움은 15 아래로 내려가지 않는다
  expect(F.POFFIN_KO).toHaveLength(29);
  expect(new Set(F.POFFIN_KO).size).toBe(29);
  for (const item of BERRIES) {
    expect(Object.keys(item.numbers.flavors), item.slug).toEqual([...F.FLAVORS]);
    expect(item.numbers.smoothness, item.slug).toBeGreaterThan(0);
  }
});

test('냄비는 10~30초에 끝나고, 가만두면 타고 너무 빠르면 넘친다', () => {
  let seed = 7;
  const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const play = (hand) => {
    const pot = F.createPot({ rng });
    const dirs = new Set();
    while (F.stirPot(pot, hand(pot), rng) !== 'done') dirs.add(pot.dir);
    return { ...pot, sec: pot.time / 60, dirs: dirs.size };
  };
  const to = (pot) => (pot.dir ? -1 : 1);
  const idle = play(() => 0);
  expect(idle).toMatchObject({ sec: 30, spilled: 0 });
  expect(idle.burned).toBeGreaterThan(5);
  const wild = play((pot) => to(pot) * 0.05);
  expect(wild.spilled).toBeGreaterThan(4);
  expect(wild.burned).toBe(0);
  const good = play((pot) => (pot.step < 2 && pot.speed * to(pot) > 3000 ? 0 : to(pot) * 0.043));
  expect(good).toMatchObject({ burned: 0, spilled: 0 });
  expect(good.sec).toBeGreaterThan(10);
  expect(good.sec).toBeLessThan(28);
  expect(F.poffinLevel(F.cookPoffin(db.items['chesto-berry'], good))).toBeGreaterThan(F.poffinLevel(F.cookPoffin(db.items['chesto-berry'])));
});

test('케이스는 100개까지이고, 케이스·열매·자리가 있어야 굽는다', () => {
  const rs = save([], { bag: { 'chesto-berry': 1 } });
  expect(F.cookBlock(db, rs)).toBe('case');
  expect(F.bake(db, rs, 'chesto-berry')).toEqual({ ok: false });
  expect(rs.bag).toEqual({ 'chesto-berry': 1 });
  rs.bag['poffin-case'] = 1;
  expect(F.bake(db, rs, 'chesto-berry')).toMatchObject({ ok: true, poffin: { type: 6 } });
  expect(rs.bag).toEqual({ 'poffin-case': 1 });
  expect(F.cookBlock(db, rs)).toBe('berry');
  rs.bag['oran-berry'] = 200;
  while (F.addPoffin(rs, F.STORE_POFFINS[0]));
  expect(rs.poffins).toHaveLength(100);
  expect(F.cookBlock(db, rs)).toBe('full');
  expect(F.bake(db, rs, 'oran-berry')).toEqual({ ok: false });
  expect(F.caseRows(rs).map((r) => r.count)).toEqual([1, 99]);
  expect(F.dropPoffin(rs, rs.poffins[50])).toBe(true);
  expect(F.caseRoom(rs)).toBe(1);
  // 포핀은 가방의 도구가 아니다.
  expect(Object.values(db.items).filter((i) => /포핀/.test(i.nameKo)).map((i) => i.slug)).toEqual(['poffin-case']);
});

test('저장은 깨진 값에도 안전하고, 예전 저장도 그대로 열린다', () => {
  const old = save([mon('349')], { bag: {} });
  delete old.poffins;
  const opened = normalizeRegionState(structuredClone(old));
  expect(opened.poffins).toEqual([]);
  expect(opened.party[0]).not.toHaveProperty('beauty');
  const rs = save([mon('349', 20, { sheen: 40.7, beauty: 900 }), mon('387', 5, { sheen: 'x', beauty: -3 })], { poffins: [{ type: 6, f: [0, 9, 0, 0, 0], smooth: 24, junk: 1 }, { type: 99, f: [1, 1, 1, 1, 1] }, null, { type: 3, f: [1] }] });
  const back = normalizeRegionState(structuredClone(rs));
  expect(back.poffins).toEqual([{ type: 6, f: [0, 9, 0, 0, 0], smooth: 24 }]);
  expect(back.party[0]).toMatchObject({ sheen: 40, beauty: 255 });
  expect(back.party[1]).not.toHaveProperty('sheen');
  expect(back.party[1]).not.toHaveProperty('beauty');
  expect(normalizeRegionState(structuredClone(back)).poffins).toEqual(back.poffins);
});

test('성격이 좋아하는 맛은 더, 싫어하는 맛은 덜 오르고, 무엇을 먹어도 친밀도가 1 오른다', () => {
  // 조심(특공↑ 공격↓): 떫은맛을 좋아하고 매운맛을 싫어한다. 고집은 그 반대, 노력은 아무거나.
  const dry = { type: 6, f: [0, 30, 0, 0, 0], smooth: 20 };
  const eat = (nature, poffin = dry, extra = {}) => {
    const rs = save([mon('349', 20, { nature, happiness: 100, ...extra })], { poffins: [poffin] });
    return { res: F.feed(db, rs, 0, poffin), m: rs.party[0], rs };
  };
  expect(eat('modest').res.preference).toBe('like');
  expect(eat('modest').m).toMatchObject({ beauty: 33, sheen: 20, happiness: 101 });
  expect(eat('adamant').res.preference).toBe('dislike');
  expect(eat('adamant').m).toMatchObject({ beauty: 27, sheen: 20, happiness: 101 });
  expect(eat('hardy').res.preference).toBe('plain');
  expect(eat('hardy').m.beauty).toBe(30);
  expect(eat('modest', { type: 1, f: [32, 32, 0, 0, 0], smooth: 20 }).res.preference).toBe('plain');
  expect(eat('adamant', dry, { mint: 'modest' }).res.preference).toBe('dislike'); // 민트는 입맛을 바꾸지 않는다
  const likes = db.rules.natures.filter((n) => F.tasteOf(db, { nature: n.slug }));
  expect(likes).toHaveLength(20);

  const last = eat('hardy', dry, { sheen: 240 });
  expect(last.m.sheen).toBe(255);
  expect(F.canEat(last.m).ok).toBe(false);
  last.rs.poffins.push(dry);
  expect(F.feed(db, last.rs, 0, dry)).toEqual({ ok: false });
  expect(last.rs.poffins).toHaveLength(1);
  expect(last.m.beauty).toBe(30);
  expect(F.canEat({ isEgg: true }).ok).toBe(false);
  expect(eat('hardy', dry, { happiness: 255 }).res.closer).toBe(false);
});

test('빈티나는 떫은 포핀으로 아름다움이 170이 되면 레벨이 오를 때 밀로틱이 된다', () => {
  const dry = F.STORE_POFFINS.find((p) => F.poffinNameKo(p) === '떫고 단 포핀');
  const rs = save([mon('349', 20, { nature: 'hardy' })], { poffins: Array(6).fill(dry).map((p) => structuredClone(p)) });
  const ready = () => getLevelUpEvolutionCandidates(db, rs.party[0], rs).map((c) => c.toKey);
  const steps = [];
  for (let i = 0; i < 6; i += 1) {
    expect(ready()).toEqual([]);
    F.feed(db, rs, 0, dry);
    steps.push(F.beautyStep(rs.party[0]));
  }
  expect(steps).toEqual([0, 1, 1, 2, 2, 3]);
  expect(rs.party[0]).toMatchObject({ beauty: 192, sheen: 120 });
  expect(ready()).toEqual(['350']);
  const kept = normalizeRegionState(structuredClone(rs));
  expect(getLevelUpEvolutionCandidates(db, kept.party[0], kept).map((c) => c.toKey)).toEqual(['350']);
  expect(evolveMon(db, rs.party[0], '350').ok).toBe(true);
  expect(rs.party[0]).toMatchObject({ key: '350', beauty: 192 });
  // 고운비늘로도 여전히 진화한다.
  expect(db.pokedex.species['349'].evolutions.some((e) => e.item === 'prism-scale')).toBe(true);
});

test('백화점은 두 가지 맛 10종을 6,400원에 팔고 케이스에 바로 담는다', () => {
  expect(F.STORE_POFFINS.map(F.poffinNameKo)).toEqual(['맵고 떫은 포핀', '매콤달콤 포핀', '맵고 쓴 포핀', '매콤새콤 포핀', '떫고 단 포핀', '떫고 쓴 포핀', '떫고 신 포핀', '달고 쓴 포핀', '달콤새콤 포핀', '쓰고 신 포핀']);
  for (const p of F.STORE_POFFINS) expect([F.poffinLevel(p), p.smooth, p.f.filter((v) => v === 32).length]).toEqual([32, 20, 2]);
  const rs = save([], { bag: {}, money: 20000 });
  expect(F.buyPoffin(rs, F.STORE_POFFINS[4]).ok).toBe(false);
  rs.bag['poffin-case'] = 1;
  expect(F.buyPoffin(rs, F.STORE_POFFINS[4], 3).ok).toBe(true);
  expect([rs.money, rs.poffins.length]).toEqual([800, 3]);
  expect(F.buyPoffin(rs, F.STORE_POFFINS[4]).ok).toBe(false);
  // 원작 지하 1층의 나머지: 용암전병과 다섯 열매.
  expect(deptStock(db, 'B1F')).toEqual(expect.arrayContaining(['lava-cookie', 'figy-berry', 'wiki-berry', 'mago-berry', 'aguav-berry', 'iapapa-berry']));
});

test('회장은 이야기에서 포핀케이스를 주고, 예전 저장은 클럽에 가면 받는다', () => {
  const stage = db.story.stages.find((s) => s.id === 'ch05_hearthome_intro');
  expect([stage.dialogues.length, stage.afterDialogues.length, stage.visits[0].at, stage.visits[0].label]).toEqual([14, 4, 9, '포켓몬 애호가 클럽']);
  expect(stage.dialogues[13]).toMatchObject({ nameKo: '애호가 클럽 회장', bg: 'bg/indoors_1_day.png' });
  const rs = save([mon('387')], { bag: {}, stageId: stage.id, stageProgress: { dialogueIdx: 14, trainerIdx: 0, wildSteps: 0, wildWins: 0 } });
  expect(P.peopleAt(db, rs, 'hearthome').some((p) => p.id.startsWith('fan_'))).toBe(false); // 이야기에서 처음 만난다
  for (let i = 0; i < 12 && !rs.completedStages.includes(stage.id); i += 1) story.advanceStage(db, rs);
  expect(rs.completedStages).toContain(stage.id);
  expect(rs.bag['poffin-case']).toBe(1);
  expect(P.personState(rs, chairman)).toBe('done');
  expect(P.meetGiver(rs, chairman).ok).toBe(false);

  const old = normalizeRegionState(save([mon('387')], { bag: {}, completedStages: [stage.id] }));
  expect(old.bag['poffin-case']).toBeUndefined();
  expect(P.peopleAt(db, old, 'hearthome').map((p) => p.id)).toEqual(expect.arrayContaining(['fan_chairman', 'fan_beauty']));
  expect(P.personState(old, chairman)).toBe('new');
  expect(P.meetGiver(old, chairman)).toMatchObject({ ok: true, items: [{ slug: 'poffin-case', qty: 1 }] });
  expect(old.bag['poffin-case']).toBe(1);
  expect(itemSources(db, 'poffin-case').join()).toContain('연고시티 포켓몬 애호가 클럽');
  expect([0, 1, 49, 50, 99, 100, 150, 200, 254, 255].map((happiness) => F.bondStep({ happiness }))).toEqual([0, 1, 1, 2, 2, 3, 4, 5, 5, 6]);
});

test('게임 어디에도 콘테스트가 없다', () => {
  const files = ['data', 'engine', 'ui'].flatMap((dir) => readdirSync(new URL(`${dir}/`, ROOT)).map((f) => `${dir}/${f}`)).concat('main.mjs', 'style.css');
  for (const f of files) expect(/콘테스트|심사위원/.test(readFileSync(new URL(f, ROOT), 'utf8')), f).toBe(false);
  for (const f of ['ui/poffin/table.png', 'ui/poffin/pot.png', 'ui/poffin/flames.png', 'ui/poffin/batter.png', 'ui/poffin/arrow.png', 'ui/poffin/poffins.png', db.items['poffin-case'].icon]) expect(existsSync(new URL(`assets/${f}`, ROOT)), f).toBe(true);
  const said = db.story.stages.flatMap((s) => [...s.dialogues, ...s.afterDialogues]).filter((l) => /애호가|클럽|포핀/.test(l.text || ''));
  expect(said.length).toBeGreaterThan(3);
  for (const l of said) expect(l.text.length, l.text).toBeLessThanOrEqual(56);
});

/* ------------------------------------------------------------------ on screen */

const HUB = { dialogueIdx: 100, afterDialogueIdx: 100, wildSteps: 100, wildWins: 100, trainerIdx: 100, bossDone: true, rivalDone: true };

async function open(page, stageId, party, extra = {}, { width = 1280, height = 800, fast = true } = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !m.location().url.endsWith('/favicon.ico')) errors.push(m.text()); });
  page.setDefaultTimeout(8000);
  await page.setViewportSize({ width, height });
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async (o) => {
    window.__pkFastAnim = o.fast;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), { store: { key: 'dc-game:pokemon:poffin', set() {} }, points: { balance: () => 50, spend: () => true } });
    const d = window.__pkDebug;
    const { createEmptySave } = await import('/v2/games/pokemon/engine/state.mjs');
    const { createMon: make } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const by = Object.fromEntries(d.getDb().story.stages.map((s) => [s.id, s]));
    const done = [];
    for (let s = d.getDb().story.stages[0]; s && s.id !== 'ch07_pastoria_gym'; s = by[s.nextStageId]) done.push(s.id);
    const next = createEmptySave();
    next.currentRegion = 'sinnoh';
    Object.assign(next.regions.sinnoh, {
      started: true, playerName: '빛나', playerGender: 'female', starterKey: '387', starterSlug: 'turtwig', completedStages: done, stageId: o.stageId, stageProgress: o.HUB, bag: {}, money: 50000,
      hms: done.map((id) => by[id].unlockHm).filter(Boolean), party: o.party.map(([key, lv, x]) => Object.assign(make(d.getDb(), key, lv), x)),
    }, o.extra);
    await d.setState(next);
  }, { stageId, party, extra, HUB, fast });
  return { errors, rs: () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh) };
}
const shot = async (page, name) => { if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/${name}.png` }); };
/** One screen: nothing scrolls but the lists, nothing is cut, everything to press is 40px high. */
async function fits(page) {
  const bad = await page.evaluate(() => {
    const panel = document.querySelector('.pk-modal');
    const box = panel.getBoundingClientRect();
    const body = panel.querySelector('.pk-modal-body');
    const out = [];
    if (box.top < 0 || box.bottom > innerHeight + 1) out.push(`window ${box.top}-${box.bottom}`);
    if (body.scrollWidth > body.clientWidth + 1 || body.scrollHeight > body.clientHeight + 1) out.push(`body ${body.scrollWidth}/${body.clientWidth} ${body.scrollHeight}/${body.clientHeight}`);
    for (const b of panel.querySelectorAll('button')) if (b.getBoundingClientRect().height < 39.5) out.push(`${b.textContent} ${b.getBoundingClientRect().height}`);
    if (document.documentElement.scrollWidth > innerWidth) out.push('page');
    if (/콘테스트/.test(document.body.innerText)) out.push('콘테스트');
    return out;
  });
  expect(bad).toEqual([]);
}

const berries = Object.fromEntries(BERRIES.map((i) => [i.slug, 3]));

for (const [width, height] of [[1280, 800], [390, 844], [320, 640]]) {
  test(`클럽에서 케이스를 받아 포핀을 굽고 빈티나에게 먹인다 (${width})`, async ({ page }) => {
    const g = await open(page, 'ch05_hearthome_gym', [['349', 20, { nature: 'modest', happiness: 120, beauty: 160 }], ['387', 30, { sheen: 255 }]], { bag: berries }, { width, height });
    await shot(page, `town-${width}`);
    await openPlace(page, 'poffin_house');
    await expect(page.locator('[data-pk-fac-say]')).toContainText('애호가 클럽');
    await fits(page);
    await shot(page, `house-nocase-${width}`);
    await page.locator('[data-pk-pof="leave"]').click();

    await page.locator('[data-pk-facility="people"]').click();
    await page.locator('[data-pk-destination="fan_chairman"]').click();
    await takeGift(page);
    await expect(page.locator('[data-pk-people="items"]')).toHaveText(/포핀케이스를 받았다!/);
    await fits(page);
    await shot(page, `club-${width}`);
    await page.keyboard.press('Escape');
    await page.locator('[data-pk-facility="people"]').click();
    await page.locator('[data-pk-destination="fan_beauty"]').click();
    await expect(page.locator('[data-pk-people="fond-3"]')).toBeVisible();
    await fits(page);
    await shot(page, `fond-${width}`);
    await page.keyboard.press('Escape');

    await openPlace(page, 'poffin_house');
    await page.locator('[data-pk-pof-berry="chesto-berry"]').click();
    await shot(page, `house-${width}`);
    await fits(page);
    await page.locator('[data-pk-pof="clerk"]').click();
    await expect(page.locator('[data-pk-pof="done"]')).toContainText('떫은 포핀 Lv.9');
    await fits(page);
    await page.locator('[data-pk-pof="again"]').click();
    await expect(page.locator('[data-pk-pof-berry="chesto-berry"]')).toHaveClass(/is-peek/);
    await page.locator('[data-pk-pof="cook"]').click(); // 빠른 연출에서는 바로 구워진다
    await expect(page.locator('[data-pk-pof="done"]')).toBeVisible();
    expect(await g.rs()).toMatchObject({ bag: { 'chesto-berry': 1 }, poffins: [{ type: 6 }, { type: 6 }] });

    await page.locator('[data-pk-pof="case"]').click();
    await expect(page.locator('[data-pk-modal="poffin_case"]')).toBeVisible();
    await fits(page);
    await shot(page, `case-${width}`);
    await page.locator('[data-pk-pof="feed"]').click();
    await expect(page.locator('[data-pk-fac-pick="1"]')).toBeDisabled(); // 윤기가 가득 찼다
    await expect(page.locator('[data-pk-fac-pick="0"]')).toContainText('좋아하는 맛');
    await fits(page);
    await shot(page, `feed-${width}`);
    await page.locator('[data-pk-fac-pick="0"]').click();
    await expect(page.locator('[data-pk-fac-say]')).toContainText('지느러미가 반짝반짝');
    await page.locator('[data-pk-fac-pick="0"]').click();
    await expect(page.locator('[data-pk-fac-say]')).toContainText('눈부시게 예쁘다');
    await fits(page);
    await shot(page, `fed-${width}`);
    const rs = await g.rs();
    expect(rs.poffins).toEqual([]);
    expect(rs.party[0]).toMatchObject({ beauty: 178, sheen: 48, happiness: 122 });
    expect(await page.locator('.pk-modal').innerText()).not.toMatch(/아름다움|근사함|귀여움|슬기로움|강인함|윤기/);
    expect(g.errors).toEqual([]);
  });

  test(`냄비를 저어 굽는다 (${width})`, async ({ page }) => {
    const g = await open(page, 'ch05_hearthome_gym', [['349', 20]], { bag: { 'poffin-case': 1, 'chesto-berry': 2 } }, { width, height, fast: false });
    await openPlace(page, 'poffin_house');
    await page.locator('[data-pk-pof="cook"]').click();
    const pot = page.locator('[data-pk-pof="pot"]');
    await expect(pot).toBeFocused();
    await fits(page);
    const box = await pot.boundingBox();
    const [cx, cy, r] = [box.x + box.width / 2, box.y + box.height / 2, box.height * 0.33];
    const angle = () => pot.evaluate((n) => n.querySelector('.pk-pot-dough').style.transform);
    const before = await angle();
    await page.mouse.move(cx + r, cy);
    await page.mouse.down();
    for (let i = 1; i <= 60; i += 1) {
      const dir = (await pot.getAttribute('data-pk-dir')) === '1' ? -1 : 1;
      await page.mouse.move(cx + r * Math.cos((dir * i * Math.PI) / 8), cy + r * Math.sin((dir * i * Math.PI) / 8));
      if (i === 30) await shot(page, `pot-${width}`);
    }
    await page.mouse.up();
    expect(await angle()).not.toBe(before);
    // 방향키로 끝까지: 화살표 쪽으로 누르고 있으면 끝난다.
    if (width === 1280) {
      let key = '';
      await expect.poll(async () => {
        const dir = await pot.getAttribute('data-pk-dir', { timeout: 200 }).catch(() => null);
        if (dir == null) return true;
        const next = dir === '1' ? 'ArrowLeft' : 'ArrowRight';
        if (next !== key) {
          if (key) await page.keyboard.up(key);
          await page.keyboard.down(next);
          key = next;
        }
        return false;
      }, { timeout: 40000, intervals: [100] }).toBe(true);
      await page.keyboard.up(key);
      await expect(page.locator('[data-pk-pof="done"]')).toContainText('걸린 시간');
      await fits(page);
      await shot(page, `done-${width}`);
      expect((await g.rs()).poffins).toHaveLength(1);
    } else {
      // 도중에 닫으면 열매는 그대로 남는다.
      await page.keyboard.press('Escape');
      await expect(page.locator('.pk-modal')).toHaveCount(0);
      expect((await g.rs()).bag['chesto-berry']).toBe(2);
    }
    expect(g.errors).toEqual([]);
  });

  test(`백화점 지하 1층의 포핀과 가방의 포핀케이스 (${width})`, async ({ page }) => {
    const g = await open(page, 'ch06_veilstone_gym', [['387', 30]], {}, { width, height });
    const shop = async () => {
      await openPlace(page, 'dept_store');
      await page.locator('[data-pk-floor="B1F"]').click();
      await page.locator('[data-pk-dept-part="poffin"]').click();
      await expect(page.locator('[data-pk-poffin]')).toHaveCount(10);
    };
    await shop();
    await expect(page.locator('[data-pk-fac-say]')).toContainText('회장이 줘요');
    await expect(page.locator('[data-pk-poffin-buy]')).toBeDisabled();
    await shot(page, `store-nocase-${width}`);
    await fits(page);
    await page.keyboard.press('Escape');
    await page.evaluate(async () => {
      const st = window.__pkDebug.getState();
      st.regions.sinnoh.bag = { 'poffin-case': 1 };
      await window.__pkDebug.setState(st);
    });
    await shop();
    await page.locator('[data-pk-poffin="7"]').click();
    await page.locator('[data-pk-poffin-buy]').click();
    await expect.poll(async () => (await g.rs()).poffins.length).toBe(1);
    expect((await g.rs()).money).toBe(43600);
    await fits(page);
    await shot(page, `store-${width}`);
    await page.keyboard.press('Escape');

    await page.evaluate(() => window.__pkDebug.openMenu('bag'));
    await page.locator('[data-pk-bag-tab="key"]').click();
    await page.locator('[data-pk-bag-peek="item:poffin-case"]').click();
    await shot(page, `bag-${width}`);
    await page.getByRole('button', { name: '열어 본다' }).click();
    await expect(page.locator('[data-pk-modal="poffin_case"]')).toContainText('떫고 단 포핀');
    await page.locator('[data-pk-pof="trash"]').click();
    await page.locator('[data-pk-pof="trash-one"]').click();
    await expect(page.locator('[data-pk-fac-say]')).toContainText('버렸다');
    expect((await g.rs()).poffins).toEqual([]);
    expect(g.errors).toEqual([]);
  });
}

for (const [width, height] of [[1280, 800], [320, 640]]) {
  test(`이야기의 애호가 클럽 장면과 배틀 중의 케이스 (${width})`, async ({ page }) => {
    const g = await open(page, 'ch05_hearthome_intro', [['387', 30]], { stageProgress: { dialogueIdx: 9, trainerIdx: 0, wildSteps: 0, wildWins: 0 } }, { width, height });
    const seen = [];
    for (let i = 0; i < 30; i += 1) {
      const text = await page.locator('.game-host').innerText();
      seen.push(text);
      if (/포핀케이스를 받아 주게/.test(text)) break;
      await page.keyboard.press('Enter');
      await page.waitForTimeout(150);
    }
    expect(seen.at(-1)).toMatch(/포핀케이스를 받아 주게/);
    expect(seen.join()).not.toContain('콘테스트');
    await shot(page, `story-${width}`);

    // 배틀이 끝나면 배틀 속 포켓몬이 파티에 덮이므로 그동안은 먹이지 못한다.
    await page.evaluate(async () => {
      const st = window.__pkDebug.getState();
      const rs = st.regions.sinnoh;
      const { createBattle } = await import('/v2/games/pokemon/engine/battle.mjs');
      const { createMon: make } = await import('/v2/games/pokemon/engine/pokemon.mjs');
      const db = window.__pkDebug.getDb();
      rs.bag = { 'poffin-case': 1 };
      rs.activeBattle = createBattle(db, { kind: 'wild', wildMon: make(db, '396', 5), stageId: rs.stageId, regionState: rs });
      await window.__pkDebug.setState(st);
      window.__pkDebug.openMenu('bag');
    });
    await page.locator('[data-pk-bag-tab="key"]').click();
    await page.locator('[data-pk-bag-peek="item:poffin-case"]').click();
    await page.getByRole('button', { name: '열어 본다' }).click();
    await expect(page.locator('.pk-alert, .pk-notice').first()).toContainText('배틀이 끝난 뒤에');
    await expect(page.locator('[data-pk-modal="poffin_case"]')).toHaveCount(0);
    expect(g.errors).toEqual([]);
  });
}
