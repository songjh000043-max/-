/** 주민: 원작에서 도구를 주거나, 포켓몬을 바꾸거나, 매일 부탁을 하는 사람들. 자리·조건·보상과 창. */
import { test, expect } from '@playwright/test';
import { takeGift } from './games-kit.mjs';
import { existsSync, readFileSync } from 'node:fs';
import { createMon, grantExpToParty } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { machineCatalog } from '../../public/v2/games/pokemon/engine/machines.mjs';
import { itemSources } from '../../public/v2/games/pokemon/engine/item_sources.mjs';
import { ribbonsOf } from '../../public/v2/games/pokemon/engine/resort.mjs';
import { countFinds, lookAround } from '../../public/v2/games/pokemon/engine/finds.mjs';
import { habitatLines } from '../../public/v2/games/pokemon/ui/habitats.mjs';
import * as P from '../../public/v2/games/pokemon/engine/people.mjs';

const ROOT = new URL('../../public/v2/games/pokemon/', import.meta.url);
const json = (name) => JSON.parse(readFileSync(new URL(`data/${name}.json`, ROOT)));
const db = Object.fromEntries(['pokedex', 'moves', 'items', 'abilities', 'rules', 'world', 'story'].map((k) => [k, json({ world: 'sinnoh_world', story: 'sinnoh_story' }[k] || k)]));
const people = db.world.people;
const person = (id) => people.find((p) => p.id === id);
const save = (party = [], extra = {}) => Object.assign(createEmptyRegionState('sinnoh'), { party, bag: {}, ...extra });
const mon = (key, level = 20, extra = {}) => Object.assign(createMon(db, key, level), extra);

test('모든 주민은 있는 곳에 서 있고, 그림·도구·기술머신·포켓몬이 모두 있다', () => {
  const towns = new Set(db.world.towns.map((t) => t.id));
  const stages = new Map(db.story.stages.map((s) => [s.id, s]));
  expect(people.length).toBeGreaterThanOrEqual(40);
  expect(new Set(people.map((p) => p.id)).size).toBe(people.length);
  const tms = machineCatalog(db);
  const slugs = (p) => [...(p.items || []).map((i) => i.slug), ...(p.pool || []), ...(p.rewards || []), p.give?.heldItem].filter(Boolean);
  for (const p of people) {
    // A town's people are listed by town; everyone else stands on a road that can be walked back to.
    expect(towns.has(p.at) || (stages.has(p.at) && !Object.values(db.world.stageToTownId || {}).includes(p.at)), p.id).toBe(true);
    if (stages.has(p.at)) expect(db.world.towns.some((t) => t.stageIds.includes(p.at)), `${p.id}는 마을 이름으로`).toBe(false);
    expect(P.placeNameOf(db, p), p.id).toBeTruthy();
    expect(existsSync(new URL(`assets/${p.sprite}`, ROOT)), p.sprite).toBe(true);
    for (const slug of slugs(p)) expect(slug.startsWith('tm-') ? tms.has(slug.slice(3)) : Boolean(db.items[slug]), `${p.id} ${slug}`).toBe(true);
    if (p.kind === 'gift' || p.kind === 'daily') expect([p.lineKo, p.afterKo].every((t) => t?.length > 10), p.id).toBe(true);
    if (p.need) expect((p.waitKo || p.askKo)?.length, p.id).toBeGreaterThan(10);
  }
  for (const [slug, line] of P.peopleItemLines(db)) {
    expect(line, slug).not.toMatch(/undefined|null/);
    if (!slug.startsWith('tm-')) expect(itemSources(db, slug), slug).toContain(line);
  }
});

test('모든 지방에서 사람의 말은 56자, 지도의 소개는 48자를 넘지 않는다', () => {
  const long = [];
  const walk = (v, at, max) => {
    if (typeof v === 'string') { if (/[가-힣]/.test(v) && v.length > max(at)) long.push(`${at} ${v.length}: ${v}`); } else if (v && typeof v === 'object') for (const k of Object.keys(v)) walk(v[k], `${at}/${k}`, max);
  };
  for (const { id } of json('regions').filter((r) => r.startStageId)) {
    walk(json(`${id}_world`), id, () => 56);
    walk(json(`${id}_map_info`), `${id} 지도`, (at) => (at.endsWith('/summaryKo') ? 48 : Infinity));
  }
  expect(long).toEqual([]);
});

test('한 번 주는 사람은 한 번만, 조건이 있는 사람은 조건을 채워야 준다', () => {
  const rs = save([mon('387')]);
  const quick = person('jubilife_condo');
  expect(P.personState(rs, quick)).toBe('new');
  expect(P.meetGiver(rs, quick)).toMatchObject({ ok: true, items: [{ slug: 'quick-claw', qty: 1 }], lineKo: quick.lineKo });
  expect(P.meetGiver(rs, quick)).toMatchObject({ ok: false, lineKo: quick.afterKo });
  expect(rs.bag).toEqual({ 'quick-claw': 1 });
  expect(P.personState(normalizeRegionState(structuredClone(rs)), quick)).toBe('done');

  const heal = person('oreburgh_geodude');
  expect(P.meetGiver(rs, heal)).toMatchObject({ ok: false, lineKo: heal.waitKo });
  rs.party.push(mon('74'));
  expect(P.meetGiver(rs, heal).items).toEqual([{ slug: 'heal-ball', qty: 1 }]);

  const combee = person('pastoria_combee');
  rs.party.push(mon('415', 10, { gender: 'f' }), mon('415', 10, { gender: 'f' }));
  expect(P.needMet(rs, combee)).toBe(false);
  rs.party[2].gender = 'm';
  expect(P.meetGiver(rs, combee).items).toEqual([{ slug: 'macho-brace', qty: 1 }]);

  const tower = person('tower_spell');
  expect(P.needMet(rs, tower)).toBe(false);
  rs.hms = ['defog'];
  expect(P.needMet(rs, tower)).toBe(true);
  // 봉신마을의 안경 아저씨는 아침·낮·밤에 다른 안경을 준다.
  const glasses = [7, 13, 22].map((hour) => P.peopleAt(db, rs, 'celestic', { hour }).filter((p) => p.id !== 'celestic_trust').map((p) => p.items[0].slug));
  expect(glasses).toEqual([['choice-specs'], ['black-glasses'], ['wise-glasses']]);
  // 골풀무제철소의 아저씨는 205번도로가 아니라 제철소에 있다. 그곳은 파도타기로 건너간다.
  expect(P.peopleAt(db, rs, 'rt_route_205')).toEqual([]);
  expect(P.peopleAt(db, rs, 'rt_fuego_ironworks').map((p) => p.id)).toEqual(['fuego']);
  expect(db.world.gates.rt_route_205.find((g) => g.to === 'rt_fuego_ironworks').unlock).toMatchObject({ requireHm: 'surf' });
});

test('입지호수 근처: 213번도로에 떨어진 룸키를 찾아 돌려주면 하양비드로를 준다', () => {
  const road = 'ch07_route_214_213';
  const beauty = person('valor_flute');
  const rs = save([mon('387')], { hms: ['surf', 'rock-climb'], stageId: road, bag: { 'dowsing-machine': 1 } });
  expect(P.personState(rs, beauty)).toBe('wait');
  expect(P.meetGiver(rs, beauty)).toMatchObject({ ok: false, items: [], lineKo: beauty.waitKo });
  const found = [];
  for (let f; (f = lookAround(db, db.world, rs, road)); ) found.push(f);
  expect(found.filter((f) => f.slug === 'suite-key')).toMatchObject([{ nameKo: '룸키', labelKo: '213번도로', hidden: true }]);
  expect(P.personState(rs, beauty)).toBe('new');
  expect(P.meetGiver(rs, beauty)).toMatchObject({ ok: true, items: [{ slug: 'white-flute', qty: 1 }] });
  // The key went back to its owner; the list of finds still knows it was found.
  expect(rs.bag).not.toHaveProperty('suite-key');
  expect(rs.bag['white-flute']).toBe(1);
  expect(countFinds(db.world, rs, road, db).items.find((i) => i.slug === 'suite-key').collected).toBe(true);
  expect(P.meetGiver(rs, beauty)).toMatchObject({ ok: false, lineKo: beauty.afterKo });
  // A save that already had the flute has no key left to look for.
  const old = save([mon('387')], { people: { done: ['valor_flute'] } });
  expect(countFinds(db.world, old, road, db).items.some((i) => i.slug === 'suite-key')).toBe(false);
});

test('매일 주는 사람은 날마다 원작 열매 가운데 하나를 준다', () => {
  const rs = save([mon('387', 20, { happiness: 160 })]);
  const master = person('berry_master');
  expect(master.pool).toHaveLength(26);
  expect(P.meetGiver(rs, master, { stamp: '2026-12-24', rng: () => 0 }).items).toEqual([{ slug: 'cheri-berry', qty: 1 }]);
  expect(P.meetGiver(rs, master, { stamp: '2026-12-24' }).ok).toBe(false);
  expect(P.meetGiver(rs, master, { stamp: '2026-12-25', rng: () => 0.9999 }).items).toEqual([{ slug: 'tamato-berry', qty: 1 }]);
  expect(person('pastoria_berry').pool).toHaveLength(17);
  expect(P.meetGiver(rs, person('amity_man')).items[0].qty).toBe(5);
  expect(P.meetGiver(rs, person('celestic_trust')).items[0].slug).toBe('great-ball');
  rs.party[0].happiness = 149;
  expect(P.meetGiver(rs, person('celestic_trust'), { stamp: '2030-01-01' })).toMatchObject({ ok: false });
});

test('교환: 원작의 세 사람, 레벨은 그대로, 어버이가 달라 경험치를 1.5배로 받는다', () => {
  const trades = people.filter((p) => p.kind === 'trade');
  expect(trades.map((p) => [p.want, p.give.key])).toEqual([['66', '63'], ['418', '441'], ['308', '93']]);
  for (const p of trades) {
    const rs = save([mon('387'), mon(p.want, 33, { heldItem: 'oran-berry' })]);
    expect(P.checkTrade(db, rs, p, 0).ok).toBe(false);
    const res = P.tradeWith(db, rs, p, 1);
    expect(res.mon).toMatchObject({ key: p.give.key, level: 33, nickname: p.give.nickname, ivs: p.give.ivs, heldItem: p.give.heldItem, ot: p.give.ot, shiny: false });
    expect(rs.party[1]).toBe(res.mon);
    expect(rs.bag['oran-berry']).toBe(1);
    expect(rs.pokedexCaught).toContain(p.give.key);
    expect(P.tradeWith(db, rs, p, 1).ok).toBe(false);
    expect(normalizeRegionState(structuredClone(rs)).party[1].ot).toEqual(p.give.ot);
    expect(habitatLines(db, {}, p.give.key).some((l) => l.startsWith('교환 · '))).toBe(true);
    const own = save([mon(p.give.key, 33)]);
    const gain = (r) => { const from = r.party.at(-1).exp; grantExpToParty(db, r, { key: '399', level: 30 }, [r.party.at(-1).uid]); return r.party.at(-1).exp - from; };
    expect(gain(rs) / gain(own)).toBeCloseTo(1.5, 1);
  }
});

test('신문사·221번도로·복권·별의조각: 하루 한 번, 원작의 보상', () => {
  const rs = save([mon('387', 40)], { pokedexSeen: ['63', '387'] });
  const day = { stamp: '2026-12-24' };
  expect(P.meetPress(db, rs, { ...day, rng: () => 0 })).toMatchObject({ state: 'asked', key: '63' });
  expect(P.meetPress(db, rs, day)).toMatchObject({ state: 'wait', key: '63' });
  rs.party.push(mon('63', 12));
  expect(P.meetPress(db, rs, { ...day, rng: () => 0 })).toMatchObject({ state: 'paid', items: [{ slug: 'ultra-ball', qty: 3 }, { slug: 'heart-scale', qty: 1 }] });
  expect(P.meetPress(db, rs, day).state).toBe('done');
  expect(P.meetPress(db, rs, { stamp: '2026-12-25' }).state).toBe('asked');

  const man = person('level_man');
  const prizes = ['01', '02', '03', '04'].map((d, i) => {
    const stamp = `2027-01-${d}`;
    const rng = () => (38 + i) / 98;
    expect(P.meetLevelMan(rs, man, { stamp, rng })).toMatchObject({ state: i ? 'wait' : 'paid', level: 40 + i });
    if (i) { rs.party[0].level = 40 + i; return P.meetLevelMan(rs, man, { stamp }).items[0].slug; }
    expect(P.meetLevelMan(rs, man, { stamp }).state).toBe('done');
    return 'black-belt';
  });
  expect(prizes).toEqual(['black-belt', 'expert-belt', 'focus-sash', 'black-belt']);

  const no = P.trainerNo('광휘', 'male');
  expect(no).toMatch(/^\d{5}$/);
  const draw = (number, stamp, extra = {}) => P.drawLottery(Object.assign(save([mon('387')]), extra), '12345', { stamp, rng: () => (Number(number) + 0.5) / 65536 });
  expect(draw('54321', 'a')).toMatchObject({ state: 'lost', number: '54321', items: [] });
  expect(draw('60005', 'a')).toMatchObject({ state: 'won', digits: 1, items: [{ slug: 'ultra-ball' }] });
  expect(draw('12345', 'a').items[0].slug).toBe('master-ball');
  const traded = mon('63', 5, { ot: { name: '힐러리', no: '25643' } });
  const boxes = [[null, traded]];
  expect(draw('60643', 'a', { boxes })).toMatchObject({ digits: 3, inBox: true, items: [{ slug: 'exp-share' }] });

  const f = save([], { bag: { 'star-piece': 3 } });
  expect(P.tradeShards(f, 2).ok).toBe(true);
  expect(f.bag).toEqual({ 'star-piece': 1, 'red-shard': 2, 'blue-shard': 2, 'yellow-shard': 2, 'green-shard': 2 });
  expect(P.tradeShards(f, 2).ok).toBe(false);
});

test('골풀무제철소: 트레이너를 모두 이긴 뒤에만 조각을 바꿔 준다. 첫 답례는 그대로 준다', () => {
  const fuego = person('fuego');
  const crew = db.story.stages.find((s) => s.id === fuego.at).extraTrainers.map((t) => t.id);
  expect(crew).toHaveLength(3);
  const rs = save([mon('387')], { stageId: fuego.at, completedStages: [fuego.at], bag: { 'star-piece': 2 } }); // an older save may be past the place
  expect(P.personState(rs, fuego, '2026-12-24', db)).toBe('new');
  expect(P.meetGiver(rs, fuego).ok).toBe(true);
  for (const [i, id] of crew.entries()) {
    expect(P.guardsLeft(db, rs, fuego)).toBe(3 - i);
    expect(P.personState(rs, fuego, '2026-12-24', db)).toBe('wait');
    expect(P.tradeShards(rs, 1, { db, p: fuego })).toEqual({ ok: false, reason: fuego.waitKo });
    rs.trainerWins = { ...rs.trainerWins, [id]: 0 };
  }
  expect(rs.bag['star-piece']).toBe(3);
  expect(P.personState(rs, fuego, '2026-12-24', db)).toBe('new');
  expect(P.tradeShards(rs, 1, { db, p: fuego }).ok).toBe(true);
  expect(rs.bag).toMatchObject({ 'star-piece': 2, 'red-shard': 1 });
});

test('총어 크기는 바뀌지 않고, 기록을 넘을 때마다 네트볼을 준다', () => {
  const p = person('remoraid');
  const many = Array.from({ length: 400 }, () => mon('223')).sort((a, b) => P.sizeMm(6, a) - P.sizeMm(6, b));
  expect(P.sizeMm(6, many[0])).toBeGreaterThanOrEqual(174);
  expect(P.sizeMm(6, many.at(-1))).toBeLessThanOrEqual(1035);
  const middle = P.sizeMm(6, many[200]);
  expect(middle).toBeGreaterThan(520);
  expect(middle).toBeLessThan(690);
  const rs = save([many[0], many.at(-2), many.at(-1), mon('387')]);
  expect(P.measure(rs, p, 0).state).toBe('smaller');
  expect(P.measure(rs, p, 1).items).toEqual([{ slug: 'net-ball', qty: 1 }]);
  expect(P.measure(rs, p, 1).state).toBe('same');
  expect(P.measure(rs, p, 3).ok).toBe(false);
  expect(P.sizeRecord(normalizeRegionState(structuredClone(rs)))).toBe(P.sizeMm(6, many.at(-2)));
});

test('리본: 줄리아는 요일마다 다른 리본을, 발자국 박사는 가장 친한 포켓몬에게 준다', () => {
  const rs = save([mon('387', 20, { happiness: 255 }), mon('396', 20, { happiness: 100 })]);
  const julia = person('julia');
  const got = [];
  for (let d = 0; d < 7; d += 1) {
    const now = new Date(2026, 11, 20 + d, 12); // 2026-12-20 = Sunday
    const res = P.giveJuliaRibbon(rs, julia, 0, { now });
    got.push(res.ribbon.id);
    expect(P.giveJuliaRibbon(rs, julia, 1, { now }).ok).toBe(false);
  }
  expect(got).toEqual(['smile', 'alert', 'shock', 'downcast', 'careless', 'relax', 'snooze']);
  expect(P.giveJuliaRibbon(rs, julia, 0, { now: new Date(2026, 11, 27, 12) })).toMatchObject({ ok: false }); // 이미 단 리본
  expect(P.readFootstep(rs, 0)).toMatchObject({ bond: 4, ribbon: { id: 'footprint' } });
  expect(P.readFootstep(rs, 0).ribbon).toBeNull();
  expect(P.readFootstep(rs, 1)).toMatchObject({ bond: 1, ribbon: null });
  expect(ribbonsOf(rs, rs.party[0])).toHaveLength(8);
});

test('말만 걸어서는 아무것도 바뀌지 않는다: 도구를 주는 모든 사람은 보여 준 뒤에 따로 준다', () => {
  const look = { take: false, stamp: '2026-12-24', rng: () => 0 };
  const of = (kind) => people.filter((p) => p.kind === kind);
  for (const p of [...of('gift').filter((x) => !x.need), ...of('daily').filter((x) => !x.need), ...of('shards')]) {
    const rs = save([mon('387')]);
    const before = structuredClone(rs.bag);
    expect(P.meetGiver(rs, p, look), p.id).toEqual({ ok: true, items: [], lineKo: p.lineKo });
    expect(P.meetGiver(rs, p, look).ok, p.id).toBe(true);
    expect(rs.bag, p.id).toEqual(before);
    expect(P.meetGiver(rs, p, { ...look, take: true }).ok, p.id).toBe(true);
    expect(P.meetGiver(rs, p, look).ok, p.id).toBe(false);
  }
  const rs = save([mon('387', 2)]);
  rs.pokedexSeen = ['387'];
  P.meetPress(db, rs, look);
  const clown = of('hand')[0];
  const [man, fish] = [of('level')[0], of('size')[0]];
  const bag = structuredClone(rs.bag);
  expect(P.meetPress(db, rs, look)).toMatchObject({ ok: true, state: 'paid', items: [] });
  expect(P.meetLevelMan(rs, man, look)).toMatchObject({ ok: true, state: 'paid', items: [] });
  expect(P.guessHand(rs, clown, { take: false, rng: () => 0.9 })).toEqual({ ok: true, won: true, items: [] });
  expect(rs.bag).toEqual(bag);
  // A prize of the lottery waits for the whole day; a blank is a blank at once.
  const mine = String(P.normalizePeople(rs.people).day.lottery).padStart(5, '0');
  expect(P.drawLottery(rs, mine, look)).toMatchObject({ ok: true, state: 'won', digits: 5, items: [] });
  expect(P.drawLottery(rs, mine, { ...look, take: true }).items).toEqual([{ slug: 'master-ball', qty: 1 }]);
  expect(P.drawLottery(rs, mine, look).state).toBe('done');
  const lost = save([mon('387')]);
  expect([P.drawLottery(lost, '99999', look).state, P.drawLottery(lost, '99999', look).state]).toEqual(['lost', 'done']);
  // The record of the size contest moves only with the prize.
  const water = save([mon(fish.key)]);
  const all = Array.from({ length: 200 }, () => mon(fish.key));
  water.party = [all.sort((a, b) => P.sizeMm(fish.dm || 6, b) - P.sizeMm(fish.dm || 6, a))[0]];
  const record = P.sizeRecord(water, fish);
  expect(P.measure(water, fish, 0, { take: false })).toMatchObject({ state: 'bigger', items: [] });
  expect(P.sizeRecord(water, fish)).toBe(record);
  expect(P.measure(water, fish, 0).items).toEqual(fish.items);
});

/* ------------------------------------------------------------------ 화면 */

const HUB = { dialogueIdx: 100, afterDialogueIdx: 100, wildSteps: 100, wildWins: 100, trainerIdx: 100, bossDone: true, rivalDone: true };
async function open(page, stageId, party, extra = {}, viewport = { width: 1200, height: 900 }) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewportSize(viewport);
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async (o) => {
    window.__pkFastAnim = true;
    window.__points = 50;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), { store: { key: 'dc-game:pokemon:people', set() {} }, points: { balance: () => window.__points, spend: (n) => { if (window.__points < n) return false; window.__points -= n; return true; } } });
    const d = window.__pkDebug;
    const { createEmptySave } = await import('/v2/games/pokemon/engine/state.mjs');
    const { createMon: make } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const all = d.getDb().story.stages;
    const by = Object.fromEntries(all.map((s) => [s.id, s]));
    const done = [];
    for (let s = all[0]; s && s.id !== 'pg_fight_area'; s = by[s.nextStageId]) done.push(s.id);
    const next = createEmptySave();
    next.currentRegion = 'sinnoh';
    Object.assign(next.regions.sinnoh, {
      started: true, playerName: '빛나', playerGender: 'female', starterKey: '387', starterSlug: 'turtwig', completedStages: done, stageId: o.stageId, stageProgress: o.HUB, bag: {},
      hms: done.map((id) => by[id].unlockHm).filter(Boolean), party: o.party.map(([key, lv, x]) => Object.assign(make(d.getDb(), key, lv), x)),
    }, o.extra);
    await d.setState(next);
  }, { stageId, party, extra, HUB });
  return { errors, rs: () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh) };
}
const shot = async (page, name) => { if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/${name}.png` }); };
const fits = (page) => page.evaluate(() => {
  const box = document.querySelector('.pk-modal').getBoundingClientRect();
  const body = document.querySelector('.pk-modal .pk-modal-body') || document.querySelector('.pk-modal');
  return box.top >= 0 && box.bottom <= innerHeight + 1 && body.scrollWidth <= body.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth;
});

for (const [w, h] of [[1280, 800], [390, 800]]) {
  test(`마을에서 주민을 골라 선물을 받고 포켓몬을 교환한다 (${w})`, async ({ page }) => {
    const g = await open(page, 'ch02_oreburgh_gym', [['387', 30], ['66', 18]], {}, { width: w, height: h });
    const people_ = page.locator('[data-pk-facility="people"]');
    await expect(people_).toContainText('주민 만나기');
    await expect(people_).toContainText('새 이야기 4');
    await people_.click();
    expect(await page.locator('[data-pk-destination]').count()).toBe(5);
    expect(await fits(page)).toBe(true);
    // One line each: a face, the name, the place, and what is waiting there; nothing lies over anything else.
    await expect.poll(() => page.locator('[data-pk-destination] img').evaluateAll((list) => list.filter((n) => n.naturalWidth > 0).length)).toBe(5);
    const rows = await page.locator('[data-pk-destination]').evaluateAll((list) => list.map((n) => {
      const parts = [n.querySelector('img'), n.querySelector('strong').parentNode, n.querySelector('em')].filter(Boolean).map((x) => x.getBoundingClientRect());
      return { name: n.querySelector('strong').textContent, place: n.querySelector('small').textContent, tall: n.getBoundingClientRect().height, clear: parts.every((r, i) => !i || r.left >= parts[i - 1].right) };
    }));
    expect(rows.every((r) => r.name && r.place && r.tall >= 40 && r.clear), JSON.stringify(rows)).toBe(true);
    const who = await page.locator('[data-pk-destination="oreburgh_dusk"] strong').textContent();
    await page.locator('[data-pk-destination="oreburgh_dusk"]').click();
    await expect(page.locator('.pk-modal-title')).toHaveText(who); // the window is named after the person
    // Talking is free; what is handed over costs a point, once, however fast it is pressed.
    const take = page.locator('[data-pk-people="take"]');
    await expect(take).toHaveText('받는다 · 1 P');
    expect(await fits(page)).toBe(true);
    await shot(page, `people-offer-${w}`);
    expect([(await g.rs()).bag['dusk-ball'] || 0, (await g.rs()).pointsSpent || 0]).toEqual([0, 0]);
    await page.waitForTimeout(450);
    await take.dblclick();
    await expect(page.locator('[data-pk-people="items"]')).toHaveText(/다크볼을 받았다!/);
    await shot(page, `people-gift-${w}`);
    expect(await g.rs()).toMatchObject({ pointsSpent: 1, bag: { 'dusk-ball': 1 } });
    expect(await page.evaluate(() => window.__points)).toBe(49);
    await page.keyboard.press('Escape');

    await people_.click();
    await page.locator('[data-pk-destination="trade_abra"]').click();
    await expect(page.locator('[data-pk-fac-pick="0"]')).toBeDisabled();
    await page.locator('[data-pk-fac-pick="1"]').click();
    expect(await fits(page)).toBe(true);
    await page.locator('[data-pk-people="cancel"]').click();
    await page.locator('[data-pk-fac-pick="1"]').click();
    await page.locator('[data-pk-people="trade"]').click();
    await expect(page.locator('[data-pk-people="traded"]')).toContainText('카자');
    await shot(page, `people-trade-${w}`);
    expect((await g.rs()).party[1]).toMatchObject({ key: '63', level: 18, ot: { name: '힐러리' } });
    await page.keyboard.press('Escape');
    await expect(people_).toContainText('새 이야기 2');
    expect(g.errors).toEqual([]);
  });
}

test('포인트가 모자라면 아무것도 받지 않고 이유를 듣는다. 다시 와서 받을 수 있다', async ({ page }) => {
  const g = await open(page, 'ch02_oreburgh_gym', [['387', 30]], {}, { width: 390, height: 800 });
  const meet = async () => { await page.locator('[data-pk-facility="people"]').click(); await page.locator('[data-pk-destination="oreburgh_dusk"]').click(); };
  await page.evaluate(() => { window.__points = 0; });
  await meet();
  await takeGift(page);
  await expect(page.locator('.pk-modal')).toContainText('도구를 받으려면 학습 포인트 1 P가 있어야 해요.');
  await expect(page.locator('[data-pk-people="items"]')).toHaveCount(0);
  expect([(await g.rs()).bag['dusk-ball'] || 0, (await g.rs()).people?.done || []]).toEqual([0, []]);
  await shot(page, 'people-no-points');
  await page.keyboard.press('Escape');
  await page.evaluate(() => { window.__points = 1; });
  await meet();
  await takeGift(page);
  await expect(page.locator('[data-pk-people="items"]')).toHaveText(/다크볼을 받았다!/);
  await page.keyboard.press('Escape');
  await meet();
  await expect(page.locator('.pk-modal')).toBeVisible();
  await expect(page.locator('[data-pk-people="take"]')).toHaveCount(0); // once
  expect(await g.rs()).toMatchObject({ pointsSpent: 1, bag: { 'dusk-ball': 1 } });
  expect(g.errors).toEqual([]);
});

test('골풀무 아저씨의 창: 남은 트레이너를 알려 주고, 모두 이기면 바꿀 수 있다', async ({ page }) => {
  const at = 'rt_fuego_ironworks';
  const meet = async () => { await page.locator('[data-pk-facility="people"]').click(); await page.locator('[data-pk-destination="fuego"]').click(); };
  const swap = page.locator('[data-pk-people="shard"]');
  let g = await open(page, at, [['387', 30]], { bag: { 'star-piece': 2 }, people: { done: ['fuego'] }, trainerWins: { worker_dillan: 0 } }, { width: 390, height: 800 });
  await meet();
  await expect(page.locator('.pk-modal')).toContainText('남은 트레이너 2명');
  await expect(swap).toBeDisabled();
  await expect(page.locator('[data-pk-people="shard-all"]')).toHaveCount(0);
  expect(await fits(page)).toBe(true);
  await shot(page, 'people-fuego-wait');
  g = await open(page, at, [['387', 30]], { bag: { 'star-piece': 2 }, people: { done: ['fuego'] }, trainerWins: { worker_dillan: 0, worker_holden: 0, worker_conrad: 0 } }, { width: 390, height: 800 });
  await meet();
  await expect(page.locator('.pk-modal')).not.toContainText('남은 트레이너');
  await swap.click();
  await expect(page.locator('[data-pk-people="items"]')).toContainText('빨강조각');
  expect((await g.rs()).bag).toMatchObject({ 'star-piece': 1, 'red-shard': 1, 'green-shard': 1 });
  expect(g.errors).toEqual([]);
});

test('레벨 할아버지: 보여 주고 나서 1 P로 받는다. 그냥 닫으면 오늘 안에 다시 받을 수 있다', async ({ page }) => {
  const stamp = P.peopleStamp();
  const at = async (id, party, extra) => {
    const g = await open(page, person(id).at, party, extra, { width: 390, height: 800 });
    return { ...g, meet: async () => { await page.locator('[data-pk-facility="people"]').click(); await page.locator(`[data-pk-destination="${id}"]`).click(); } };
  };
  let g = await at('level_man', [['387', 30]], { people: { day: { stamp, level: 30, lottery: 1 } } });
  for (const _ of [1, 2]) {
    await g.meet();
    await expect(page.locator('[data-pk-people="take"]')).toBeVisible();
    await page.keyboard.press('Escape');
  }
  // Midnight passes behind the open window: another level is asked for now, so nothing is paid and the reason is told.
  await g.meet();
  await page.evaluate(() => {
    const real = [Date, Math.random];
    window.__back = () => { [window.Date, Math.random] = real; };
    window.Date = class extends real[0] { constructor(...a) { super(...(a.length ? a : [real[0].now() + 864e5])); } };
    Math.random = () => 0;
  });
  await takeGift(page);
  await expect(page.locator('.pk-modal')).toContainText('지금은 받을 수 없어요.');
  await page.evaluate(() => window.__back());
  expect((await g.rs()).pointsSpent || 0).toBe(0);
  await takeGift(page);
  await expect(page.locator('[data-pk-people="items"]')).toContainText('받았다!');
  await expect(page.locator('.pk-modal')).toContainText('Lv.30');
  expect(await g.rs()).toMatchObject({ pointsSpent: 1, people: { belts: 1, daily: { level_man: stamp } } });
  expect(g.errors).toEqual([]);
});

test('길에서도 사람을 골라 만나고, 발자국 박사가 리본을 달아 준다', async ({ page }) => {
  const g = await open(page, 'ch07_route_214_213', [['387', 30, { happiness: 255 }]], {}, { width: 390, height: 800 });
  const button = page.locator('[data-pk-facility="people"]');
  await expect(button).toContainText(/사람 만나기\s*새 이야기/);
  await button.click();
  await page.locator('[data-pk-destination="footstep"]').click();
  await page.locator('[data-pk-fac-pick="0"]').click();
  await expect(page.locator('[data-pk-ribbon="footprint"]')).toContainText('발자국리본');
  expect(await fits(page)).toBe(true);
  await shot(page, 'people-footstep');
  expect((await g.rs()).party[0].ribbons).toEqual(['footprint']);
  expect(g.errors).toEqual([]);
});

test('매일의 부탁과 복권은 창을 닫았다 열어도 그대로이고, 저장된다', async ({ page }) => {
  const g = await open(page, 'ch02_jubilife', [['387', 30]]);
  await page.locator('[data-pk-facility="people"]').click();
  await page.locator('[data-pk-destination="lottery"]').click();
  const number = await page.locator('[data-pk-people="lottery"]').textContent();
  expect(number).toMatch(/^\d{5}$/);
  await expect(page.locator('[data-pk-people="mine"]')).toHaveText(/^\d{5}$/); // what the winning number is held against
  await shot(page, 'people-lottery');
  await page.keyboard.press('Escape');
  await page.locator('[data-pk-facility="people"]').click();
  await page.locator('[data-pk-destination="lottery"]').click();
  await expect(page.locator('[data-pk-people="lottery"]')).toHaveText(number);
  // The number is what is kept: `daily.lottery` is written for a number that won nothing, while a winning one (one day in ten) still waits to be taken.
  expect((await g.rs()).people.day.lottery).toBe(Number(number));
  expect(g.errors).toEqual([]);
});

for (const [w, h] of [[1280, 800], [390, 800]]) {
  test(`길의 단추는 아무리 많아도 옆으로 숨지 않는다 (${w})`, async ({ page }) => {
    test.setTimeout(120000);
    const g = await open(page, 'ch07_route_214_213', [['387', 30]], {}, { width: w, height: h });
    const seen = await page.evaluate(async (HUB) => {
      const d = window.__pkDebug;
      const st = structuredClone(d.getState());
      const rs = st.regions.sinnoh;
      const { stages } = d.getDb().story;
      // Everything a road can have: berries, people, the radar, the Vs. Seeker, the underground, every HM.
      Object.assign(rs, { completedStages: stages.map((s) => s.id), hms: d.getDb().rules.hms.map((x) => x.id), nationalDex: true, bag: { 'poke-radar': 1, 'explorer-kit': 1, 'vs-seeker': 1 } });
      const out = [];
      for (const s of stages) {
        Object.assign(rs, { stageId: s.id, stageProgress: { ...HUB } });
        await d.setState(structuredClone(st));
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const board = document.querySelector('.pk-ctrl-road');
        if (!board) continue;
        const box = board.getBoundingClientRect();
        const buttons = [...board.querySelectorAll('button')].map((b) => [b.textContent, b.getBoundingClientRect()]);
        out.push({ id: s.id, n: buttons.length, hidden: buttons.filter(([, r]) => r.left < box.left - 1 || r.right > box.right + 1 || r.bottom > box.bottom + 1 || r.height < 40).map(([t]) => t), fits: document.documentElement.scrollHeight <= innerHeight });
      }
      return out;
    }, HUB);
    expect(seen.length).toBeGreaterThan(30);
    expect(Math.max(...seen.map((s) => s.n))).toBeGreaterThanOrEqual(7);
    expect(seen.filter((s) => s.hidden.length || !s.fits)).toEqual([]);
    expect(g.errors).toEqual([]);
  });
}
