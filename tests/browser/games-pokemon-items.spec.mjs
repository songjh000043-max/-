/** 도구·상점·도감·학습장치: 개수 입력, 학습장치 경험치, 순백떡, 못 만난 종 찾기, 도구 도감, 상호교류광장. */
import { test, expect } from '@playwright/test';
import { gameData, openFromMenu, openRegions, readCensus } from './games-kit.mjs';
import { existsSync, readFileSync } from 'node:fs';
import {
  createEmptyRegionState, createEmptySave, depositToCrossRegionBank, depositToPC, normalizeRegionState, normalizeSave, withdrawFromCrossRegionBank,
} from '../../public/v2/games/pokemon/engine/state.mjs';
import { applyLevelUpStatsAndMoves, createMon, evTotal, expShareOn, gainFriendship, grantExpToParty } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { createBattle, stepBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import { collectDaycareEgg, tickDaycareProgress } from '../../public/v2/games/pokemon/engine/daycare.mjs';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import { buyMachine, machineCatalog, teachMachine } from '../../public/v2/games/pokemon/engine/machines.mjs';
import { allDexItems, deptStock, itemSources } from '../../public/v2/games/pokemon/engine/item_sources.mjs';
import { itemEffectKo } from '../../public/v2/games/pokemon/engine/region.mjs';
import { getTargetHint, isTargetedItem, isUsableItem } from '../../public/v2/games/pokemon/ui/menu_kit.mjs';
import { amityBlock, amitySpots, walkAmity } from '../../public/v2/games/pokemon/engine/amity.mjs';

/** Opens a place of the board: a button of its own, or an entry of the group that holds it (`마을 시설`, `야외 활동`). */
async function openPlace(page, id) {
  const button = page.locator(`[data-pk-facility="${id}"], [data-pk-hub-holds~="${id}"]`).first();
  await button.click();
  if (await button.getAttribute('data-pk-hub-group')) await page.locator(`.pk-hub-menu [data-pk-facility="${id}"]`).click();
}

const json = (name) => JSON.parse(readFileSync(new URL('../../public/v2/games/pokemon/data/' + name + '.json', import.meta.url)));
const db = { pokedex: json('pokedex'), moves: json('moves'), items: json('items'), abilities: json('abilities'), rules: json('rules'), story: json('sinnoh_story'), world: json('sinnoh_world') };
/** Another region with every file its sources are read from. */
const regionDb = (id) => {
  const region = json('regions').find((r) => r.id === id);
  return {
    ...db, region, story: json(`${id}_story`), world: json(`${id}_world`), rules: { ...json('rules'), ...json(`${id}_rules`) }, regionRules: json(`${id}_rules`),
    rematches: json(`${id}_rematches`), mapInfo: json(`${id}_map_info`), ...Object.fromEntries(region.files.map((f) => [f, json(`${id}_${f}`)])),
    safari: json(`${id}_safari`), frontier: undefined,
  };
};
const start = (extra = {}) => Object.assign(createEmptyRegionState('sinnoh'), { started: true, party: [createMon(db, '399', 20)], ...extra });
const PRIZES = [['west_hut', 'tm-attract'], ['ruins', 'spooky-plate'], ['east_hut', 'tm-secret-power'], ['steps', 'amulet-coin']];

/* ---------------------------- engine ---------------------------- */

test('학습장치: 켬·끔·받기 전의 경험치', () => {
  // Two healthy party members that are not due to evolve; only the first one fought.
  const gain = (extra) => {
    const party = [createMon(db, '391', 24), createMon(db, '400', 24)];
    const rs = start({ party, ...extra });
    const before = party.map((m) => m.exp);
    grantExpToParty(db, rs, createMon(db, '403', 30), [party[0].uid]);
    return party.map((m, i) => m.exp - before[i]);
  };
  const [full, half] = gain({ bag: { 'exp-share': 1 } });
  expect(full).toBeGreaterThan(10);
  expect(Math.abs(half - full / 2)).toBeLessThan(2);
  const off = gain({ bag: { 'exp-share': 1 }, expShareOff: true });
  expect(off).toEqual([full, 0]);
  expect(gain({ bag: {} })).toEqual(off);
});

test('학습장치: 연구소를 지난 옛 저장에는 켜진 채로 들어가고, 끈 설정은 남는다', () => {
  const old = normalizeRegionState({ started: true, completedStages: ['ch01_sandgem_lab'], party: [createMon(db, '391', 10)], bag: {} });
  expect(old.bag['exp-share']).toBe(1);
  expect(expShareOn(old)).toBe(true);
  const fresh = normalizeRegionState({ started: true, completedStages: [], party: [createMon(db, '391', 5)], bag: {} });
  expect(fresh.bag['exp-share']).toBeUndefined();
  expect(expShareOn(fresh)).toBe(false);
  const off = normalizeRegionState(normalizeRegionState({ ...old, expShareOff: true }));
  expect(off.expShareOff).toBe(true);
  expect(off.bag['exp-share']).toBe(1);
  expect(expShareOn(off)).toBe(false);
  expect(normalizeRegionState({ ...old, expShareOff: 'x' }).expShareOff).toBeUndefined();
});

test('학습장치: 어느 지방이나 박사가 초반에 주고, 그곳을 지난 옛 저장에도 들어간다. 다른 데서는 나오지 않는다', () => {
  for (const id of openRegions()) {
    const { stages } = gameData(`${id}_story`);
    const givers = stages.filter((s) => JSON.stringify([s.rewardItems, s.variants]).includes('"exp-share"'));
    expect(givers.map((s) => s.id), id).toHaveLength(1);
    expect(stages.indexOf(givers[0]), id).toBeLessThan(12);
    expect(JSON.stringify(gameData(`${id}_world`)), id).not.toContain('"exp-share"');
    const at = givers[0].id;
    const read = (own) => normalizeRegionState({ started: true, party: [createMon(db, '391', 10)], bag: {}, ...own }, id).bag['exp-share'];
    expect([read({ completedStages: [at] }), read({ stageId: at, stageProgress: { rewardClaimed: true } }), read({ completedStages: [at], bag: { 'exp-share': 1 } }), read({ completedStages: [] })], id)
      .toEqual([1, 1, 1, undefined]);
  }
});

test('순백떡: 노력치를 모두 되돌리고, 이미 0이면 쓰지 않는다', () => {
  const item = db.items['fresh-start-mochi'];
  expect(item).toMatchObject({ nameKo: '순백떡', pocket: 'medicine', buyPrice: 300 });
  expect(deptStock(db, '4F')).toContain('fresh-start-mochi');
  const mon = createMon(db, '445', 60);
  const rs = start({ party: [mon], bag: { 'fresh-start-mochi': 2 } });
  const plain = { ...mon.stats };
  mon.evs = { hp: 252, atk: 252, def: 0, spa: 0, spd: 4, spe: 0 };
  Object.assign(rs, normalizeRegionState(rs));
  const m = rs.party[0];
  expect(evTotal(m)).toBe(508);
  const res = story.useFieldItem(db, rs, 'fresh-start-mochi', 0);
  expect(res.ok).toBe(true);
  expect(evTotal(m)).toBe(0);
  expect(m.stats).toEqual(plain);
  expect(m.hp).toBeGreaterThan(0);
  expect(m.hp).toBeLessThanOrEqual(m.maxHp);
  expect(rs.bag['fresh-start-mochi']).toBe(1);
  expect(story.useFieldItem(db, rs, 'fresh-start-mochi', 0).ok).toBe(false);
  expect(rs.bag['fresh-start-mochi']).toBe(1);
});

test('영양제: 노력치와 함께 친밀도가 5·3·2 오르고, 못 쓰면 그대로다', () => {
  const give = (slug, happiness, extra = {}) => {
    const mon = Object.assign(createMon(db, '399', 20), { happiness }, extra);
    const rs = start({ party: [mon], bag: { [slug]: 1 } });
    const { ok } = story.useFieldItem(db, rs, slug, 0);
    return { ok, up: mon.happiness - happiness, left: rs.bag[slug] || 0, evs: evTotal(mon) };
  };
  // The feathers of Unova are vitamins as well (`numbers.ev_delta` 1); they have a test of their own below.
  const vitamins = Object.values(db.items).filter((it) => it.vitamin && it.numbers.ev_delta === 10).map((it) => it.slug);
  expect(vitamins.sort()).toEqual(['calcium', 'carbos', 'hp-up', 'iron', 'protein', 'zinc']);
  for (const slug of vitamins) {
    expect([0, 70, 99, 100, 199, 200, 253, 254, 255].map((n) => give(slug, n).up), slug).toEqual([5, 5, 5, 3, 3, 2, 2, 1, 0]);
    expect(give(slug, 70), slug).toEqual({ ok: true, up: 5, left: 0, evs: 10 });
  }
  // The Soothe Bell adds half again, as it does everywhere else.
  expect([70, 150, 220].map((n) => give('protein', n, { heldItem: 'soothe-bell' }).up)).toEqual([7, 4, 3]);
  // Full EVs: refused, nothing spent and no closer.
  const full = { evs: { hp: 0, atk: 252, def: 0, spa: 0, spd: 0, spe: 0 } };
  expect(give('protein', 70, full)).toEqual({ ok: false, up: 0, left: 1, evs: 252 });
  // An Egg takes none, like every other item for a Pokémon.
  for (const slug of vitamins) expect(give(slug, 70, { isEgg: true }), slug).toEqual({ ok: false, up: 0, left: 1, evs: 0 });
});

test('깃털 여섯: 노력치가 1씩만 오르고 친밀도는 그대로이며, 252와 510에서 멈추고 알에는 쓰지 못한다', () => {
  // L-121: exact numbers. "It went up" also passes when a feather gives the 10 of a vitamin.
  const WINGS = { 'health-wing': 'hp', 'muscle-wing': 'atk', 'resist-wing': 'def', 'genius-wing': 'spa', 'clever-wing': 'spd', 'swift-wing': 'spe' };
  expect(Object.fromEntries(Object.values(db.items).filter((it) => it.vitamin && it.numbers.ev_delta === 1).map((it) => [it.slug, it.vitamin]))).toEqual(WINGS);
  const NONE = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
  for (const [slug, stat] of Object.entries(WINGS)) {
    const other = stat === 'def' ? 'atk' : 'def';
    const third = ['hp', 'spe', 'spa'].find((k) => k !== stat);
    const give = (evs, qty, extra = {}) => {
      const mon = Object.assign(createMon(db, '399', 20), { happiness: 70, evs: { ...NONE, ...evs } }, extra);
      const rs = start({ party: [mon], bag: { [slug]: 300 } });
      const { ok, label } = getTargetHint(db, mon, db.items[slug], rs, qty);
      const res = story.useFieldItems(db, rs, slug, 0, qty);
      expect(res.ok, slug).toBe(ok);
      return [res.used, mon.evs[stat], mon.happiness, 300 - (rs.bag[slug] || 0), label];
    };
    expect(give({}, 1), slug).toEqual([1, 1, 70, 1, '노력치 0 → 1']);
    expect(give({ [stat]: 3 }, 7), slug).toEqual([7, 10, 70, 7, '노력치 3 → 10']);
    expect(give({ [stat]: 250 }, 9), slug).toEqual([2, 252, 70, 2, expect.stringMatching(/^노력치 250 → /)]);
    expect(give({ [stat]: 252 }, 1), slug).toEqual([0, 252, 70, 0, '노력치가 이미 252예요']);
    expect(give({ [other]: 252, [third]: 252, [stat]: 3 }, 9), slug).toEqual([3, 6, 70, 3, expect.stringMatching(/^노력치 3 → /)]);
    expect(give({ [other]: 252, [third]: 252, [stat]: 6 }, 1), slug).toEqual([0, 6, 70, 0, '노력치 합이 이미 510이에요']);
    expect(give({}, 1, { isEgg: true }).slice(0, 4), slug).toEqual([0, 0, 70, 0]);
  }
});

test('여러 개 쓰기: 하나씩 쓴 것과 똑같고, 헛되이 쓰지 않으며, 안내한 값 그대로다', () => {
  const NONE = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
  const cases = [
    ['protein', { evs: { ...NONE, atk: 3 }, happiness: 60 }], ['protein', { evs: { ...NONE, hp: 252, def: 200 } }], ['hp-up', { heldItem: 'soothe-bell' }],
    ['rare-candy', {}], ['rare-candy', { level: 95 }], ['pomeg-berry', { evs: { ...NONE, hp: 95 }, happiness: 90 }], ['potion', { hp: 1 }],
    ['muscle-wing', { evs: { ...NONE, atk: 3 }, happiness: 60 }], ['swift-wing', { evs: { ...NONE, hp: 252, def: 252 } }], ['health-wing', { evs: { ...NONE, hp: 247 } }],
  ];
  for (const [slug, over] of cases) {
    for (const qty of [1, 2, 7, 99]) {
      const { level = 20, ...rest } = structuredClone(over);
      const born = Object.assign(createMon(db, '396', level, { shiny: false }), rest);
      const item = db.items[slug];
      const run = () => start({ party: [structuredClone(born)], bag: { [slug]: 99 } });
      const [many, single] = [run(), run()];
      const uses = Math.min(qty, story.itemUsesFor(item, born));
      const told = getTargetHint(db, born, item, many, uses).label;
      const res = story.useFieldItems(db, many, slug, 0, qty);
      const moves = [];
      for (let i = 0; i < uses; i += 1) moves.push(...(story.useFieldItem(db, single, slug, 0).pendingMoves || []));
      const at = `${slug} ×${qty} ${JSON.stringify(over)}`;
      expect(res, at).toMatchObject({ ok: true, used: uses });
      expect(many.party, at).toEqual(single.party);
      expect(many.bag, at).toEqual(single.bag);
      if (item.rareCandy) expect(res.pendingMoves, at).toEqual([...new Set(moves)]);
      const now = many.party[0];
      if (item.vitamin || item.evLower) expect(told, at).toContain(`→ ${now.evs[item.vitamin || item.evLower]}`);
      if (item.rareCandy) expect(told, at).toContain(`→ Lv.${now.level}`);
    }
  }
  // Refused: nothing is spent. At Lv.100 one candy asks about the evolution, not a second one.
  const full = start({ party: [Object.assign(createMon(db, '399', 20), { evs: { ...NONE, atk: 252 } })], bag: { protein: 5 } });
  expect(story.useFieldItems(db, full, 'protein', 0, 5)).toMatchObject({ ok: false, used: 0 });
  expect(full.bag.protein).toBe(5);
  const late = start({ party: [createMon(db, '396', 100)], bag: { 'rare-candy': 5 } });
  expect(story.useFieldItems(db, late, 'rare-candy', 0, 5)).toMatchObject({ ok: true, used: 1 });
  expect(late.bag['rare-candy']).toBe(4);
});

test('스프레이: 마지막에 쓴 종류가 맨 앞에 오고, 저장을 다시 읽어도 그대로다', () => {
  const rs = start({ bag: { repel: 2, 'super-repel': 2, 'max-repel': 2 } });
  const order = (r) => story.getOwnedRepels(db, r).map((x) => x.slug);
  expect(order(rs)).toEqual(['repel', 'super-repel', 'max-repel']);
  expect(story.applyRepel(db, rs, 'max-repel').ok).toBe(true);
  expect(order(rs)).toEqual(['max-repel', 'repel', 'super-repel']);
  const again = normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'sinnoh');
  expect(order(again)).toEqual(['max-repel', 'repel', 'super-repel']);
  delete again.bag['max-repel'];
  expect(order(again)).toEqual(['repel', 'super-repel']);
});

test('가방의 안내는 엔진과 같다: 쓸 수 있다고 한 도구는 정말 듣고, 영양제는 바뀔 값과 못 쓰는 까닭을 말한다', () => {
  const hint = (slug, extra = {}) => getTargetHint(db, Object.assign(createMon(db, '399', 20), extra), db.items[slug], start());
  const evs = (over) => ({ evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0, ...over } });
  expect(hint('protein', evs({ atk: 120 }))).toEqual({ ok: true, label: '노력치 120 → 130' });
  expect(hint('protein', evs({ atk: 248 }))).toEqual({ ok: true, label: '노력치 248 → 252' });
  expect(hint('protein', evs({ hp: 252, def: 252 }))).toEqual({ ok: true, label: '노력치 0 → 6' });
  expect(hint('protein', evs({ atk: 252 }))).toEqual({ ok: false, label: '노력치가 이미 252예요' });
  expect(hint('protein', evs({ hp: 252, def: 252, spe: 6 }))).toEqual({ ok: false, label: '노력치 합이 이미 510이에요' });
  // What the card says is what happens.
  const states = [{}, { hp: 5 }, { hp: 0 }, { status: 'psn' }, { status: 'brn' }, evs({ atk: 248 }), evs({ hp: 252, def: 252 }), evs({ hp: 252, atk: 252, spe: 6 }), { isEgg: true }];
  for (const item of Object.values(db.items).filter((it) => isTargetedItem(db, it) && !it.evoItem)) {
    for (const state of states) {
      const mon = Object.assign(createMon(db, '399', 20, { shiny: false, ivs: { hp: 3 } }), structuredClone(state)) /* a Bottle Cap has something to do */;
      const told = getTargetHint(db, mon, item, start());
      const was = mon.evs?.[item.vitamin] || 0;
      const did = story.useFieldItem(db, start({ party: [mon], bag: { [item.slug]: 1 } }), item.slug, 0, item.ppUp ? 0 : 'hp').ok;
      const at = `${item.slug} ${JSON.stringify(state)}`;
      if (told.ok) expect(did, at).toBe(true);
      if (item.vitamin) expect(told.ok, at).toBe(did);
      if (item.vitamin && did) expect(told.label, at).toBe(`노력치 ${was} → ${mon.evs[item.vitamin]}`);
    }
  }
});

test('동굴탈출로프는 쓸 데가 없으니 사용한다고 하지 않는다', () => {
  expect(isUsableItem(db, db.items['escape-rope'])).toBe(false);
  expect(story.useFieldItem(db, start({ bag: { 'escape-rope': 1 } }), 'escape-rope', 0).ok).toBe(false);
  for (const slug of ['repel', 'explorer-kit', 'town-map', 'potion']) expect(isUsableItem(db, db.items[slug]), slug).toBe(true);
});

test('럭셔리볼: 친밀도가 오를 때마다 1이 더해지고, 평온의방울의 1.5배는 그다음이다', () => {
  const up = (n, extra, from = 70) => gainFriendship(Object.assign(createMon(db, '399', 20), { happiness: from }, extra), n);
  const bell = { heldItem: 'soothe-bell' };
  const luxury = { ball: 'luxury-ball' };
  for (const [n, ...want] of [[1, 1, 1, 2, 3], [2, 2, 3, 3, 4], [3, 3, 4, 4, 6], [5, 5, 7, 6, 9], [10, 10, 15, 11, 16]]) {
    expect([up(n, {}), up(n, bell), up(n, luxury), up(n, { ...luxury, ...bell })], `+${n}`).toEqual(want);
    expect(up(n, { ball: 'ultra-ball' })).toBe(n);
  }
  expect([up(5, luxury, 254), up(5, luxury, 255), up(0, luxury), up(0, { ...luxury, ...bell })]).toEqual([1, 0, 0, 0]);
  // Three levels at once are three times closer, not once.
  const levels = (extra) => {
    const mon = Object.assign(createMon(db, '399', 20), { happiness: 70 }, extra);
    applyLevelUpStatsAndMoves(db, mon, 20, 23);
    return mon.happiness - 70;
  };
  expect([levels({}), levels(bell), levels(luxury), levels({ ...luxury, ...bell })]).toEqual([6, 9, 9, 12]);
  // Through an item of the bag: a vitamin gives 5.
  const rs = start({ party: [Object.assign(createMon(db, '399', 20), { happiness: 70 }, luxury)], bag: { protein: 1 } });
  story.useFieldItem(db, rs, 'protein', 0);
  expect(rs.party[0].happiness).toBe(76);
});

/** Throws `slug` at a wild Pokémon until it is caught. */
function catchWith(slug, key = '403') {
  const rs = start({ bag: { [slug]: 200 } });
  for (let i = 0; i < 200; i += 1) {
    const battle = createBattle(db, { wildMon: createMon(db, key, 3), regionState: rs });
    const res = stepBattle(db, battle, { type: 'ball', itemSlug: slug }, rs);
    if (res.outcome === 'caught') return { rs, mon: rs.party.at(-1) };
    rs.party.forEach((m) => { m.hp = m.maxHp; });
  }
  throw new Error(`못 잡음: ${slug}`);
}

test('잡은 볼: 던진 볼이 포켓몬에 남고, 럭셔리볼이라고 잡자마자 더 친하지는 않다', () => {
  const base = db.pokedex.species['403'].baseHappiness;
  for (const [slug, happiness] of [['poke-ball', base], ['luxury-ball', base], ['master-ball', base], ['friend-ball', 150]]) {
    const { rs, mon } = catchWith(slug);
    expect([rs.party.length, mon.ball, mon.happiness], slug).toEqual([2, slug, happiness]);
    expect('ball' in rs.party[0]).toBe(false); // the one that fought
  }
});

test('잡은 볼의 저장: 모르면 칸을 만들지 않고, PC와 전국 PC를 오가도 남는다', () => {
  const wrap = (rs) => Object.assign(createEmptySave(), { regions: { sinnoh: rs } });
  const mons = ['399', '403', '396', '401'].map((key) => createMon(db, key, 10));
  const [old, luxury, broken, number] = mons;
  luxury.ball = 'luxury-ball';
  broken.ball = '<b>';
  number.ball = 7;
  const again = (save) => normalizeSave(JSON.parse(JSON.stringify(save)));
  const save = again(wrap(start({ party: mons })));
  const { party } = save.regions.sinnoh;
  expect(party.map((m) => m.uid)).toEqual(mons.map((m) => m.uid));
  expect(party.map((m) => ('ball' in m ? m.ball : null))).toEqual([null, 'luxury-ball', null, null]);
  // A save from before the field reads the same as ever: nothing new for the cloud to find.
  expect('ball' in old).toBe(false);
  expect(again(save).regions.sinnoh.party).toEqual(party);
  // Box, bank, and back.
  expect(depositToPC(save.regions.sinnoh, 1).ok).toBe(true);
  expect(again(save).regions.sinnoh.boxes.flat().find(Boolean).ball).toBe('luxury-ball');
  const bank = again(wrap(start({ party: [createMon(db, '399', 20), { ...luxury }], championCleared: true })));
  expect(depositToCrossRegionBank(bank, 'sinnoh', 'party', 0, 1).ok).toBe(true);
  const kept = again(bank);
  expect(kept.crossRegionBank.map((m) => m.ball)).toEqual(['luxury-ball']);
  expect(withdrawFromCrossRegionBank(kept, 'sinnoh', 0).ok).toBe(true);
  expect(kept.regions.sinnoh.party.at(-1).ball).toBe('luxury-ball');
});

test('알의 볼: 종을 정하는 부모의 볼을 물려받고, 마스터볼은 물려주지 않는다', () => {
  const hatch = (mother, father) => {
    const parent = (key, gender, ball) => ({ mon: Object.assign(createMon(db, key, 20), { gender }, ball && { ball }), depositLevel: 20 });
    const rs = start();
    rs.daycare = { ...rs.daycare, slots: [parent('399', 'f', mother), parent('400', 'm', father)], egg: { speciesKey: '399' } };
    const { egg } = collectDaycareEgg(db, rs);
    egg.eggStepsLeft = 1;
    tickDaycareProgress(db, rs, null, 1);
    const child = rs.party.find((m) => m.uid === egg.uid);
    expect(child.isEgg).toBeFalsy();
    return ['ball' in egg ? egg.ball : null, 'ball' in child ? child.ball : null];
  };
  expect(hatch('luxury-ball', 'net-ball')).toEqual(['luxury-ball', 'luxury-ball']);
  expect(hatch('master-ball', 'net-ball')).toEqual([null, null]);
  expect(hatch(undefined, 'net-ball')).toEqual([null, null]);
});

test('기술머신은 하나만 사고, 비밀의힘을 가르칠 수 있다', () => {
  const mon = createMon(db, '133', 20);
  const rs = start({ party: [mon], money: 20000 });
  expect(machineCatalog(db).has('secret-power')).toBe(true);
  expect(buyMachine(db, rs, 'dig').ok).toBe(true);
  expect(rs.bag['tm-dig']).toBe(1);
  expect(rs.money).toBe(18000);
  expect(buyMachine(db, rs, 'dig').ok).toBe(false);
  expect(rs.money).toBe(18000);
  rs.bag['tm-secret-power'] = 1;
  mon.moves = mon.moves.slice(0, 1);
  expect(teachMachine(db, rs, mon, 'secret-power').ok).toBe(true);
  expect(mon.moves.at(-1).slug).toBe('secret-power');
});

test('도구 도감: 미발견인 도구가 하나도 없고, 표본은 실제 데이터와 같다', () => {
  const all = allDexItems(db);
  expect(new Set(all.map((i) => i.slug)).size).toBe(all.length);
  // An event gift of the original that nobody hands out here (`distributionOnly`) is known to the rules only.
  for (const [slug, { distributionOnly }] of Object.entries(db.items)) expect(all.some((i) => i.slug === slug), slug).toBe(!distributionOnly);
  for (const slug of machineCatalog(db).keys()) expect(all.some((i) => i.slug === `tm-${slug}`), slug).toBe(true);
  const none = [];
  for (const item of all) {
    const lines = itemSources(db, item.slug);
    if (!lines.length) none.push(item.nameKo);
    expect(new Set(lines).size, item.slug).toBe(lines.length);
    for (const line of lines) expect(line, item.slug).not.toMatch(/undefined|null|NaN|\[object|_/);
  }
  expect(none).toEqual([]);

  for (const id of ['johto', 'kanto']) {
    const land = regionDb(id);
    const lost = allDexItems(land).filter((i) => !itemSources(land, i.slug).length).map((i) => i.slug);
    expect(lost, id).toEqual([]);
  }

  const has = (slug, text) => expect(itemSources(db, slug).join('\n'), slug).toContain(text);
  has('fresh-start-mochi', '4F');
  has('amulet-coin', '상호교류광장');
  has('spooky-plate', '상호교류광장');
  has('tm-attract', '상호교류광장');
  has('tm-secret-power', '상호교류광장');
  has('tm-dig', '3F');
  has('honey', '꿀');
  has('premier-ball', '10개');
  // A lying item, a hidden one and a story reward, straight from the data.
  const roads = Object.values(db.world.routeItems);
  const lying = roads.find((r) => r.field.length).field[0];
  has(lying.item, `${lying.labelKo}에 떨어져 있어요`);
  const secret = roads.find((r) => r.hidden.length).hidden[0];
  has(secret.item, `${secret.labelKo}의 숨은 도구`);
  has('tm-stealth-rock', '무쇠시티');
  has('poke-ball', '프렌들리숍');
  for (const [slug, place] of [['bicycle', '영원시티'], ['town-map', '축복시티'], ['vs-seeker', '207번도로'], ['dowsing-machine', '207번도로'], ['old-rod', '축복시티'],
    ['good-rod', '209번도로'], ['super-rod', '파이트에리어'], ['griseous-orb', '깨어진세계'], ['nest-ball', '배지 2개부터'],
    ['nugget', '신수유적'], ['lucky-egg', '럭키'], ['rocky-helmet', '배틀프런티어']]) has(slug, place);
});

/** Stage → what it hands out, the line that tells it, and who says it. */
const GIFTS = [
  ['ch02_jubilife', 'town-map', '타운맵', '{rival}'], ['ch02_jubilife', 'old-rod', '낡은낚싯대', '낚시꾼'],
  ['ch04_galactic_eterna', 'bicycle', '자전거', '자전거가게 주인'], ['ch05_route_206_207', 'vs-seeker', '배틀서처', '{assistant}'],
  ['ch05_route_206_207', 'dowsing-machine', '다우징머신', '{assistant}'],
  ['ch06_route_209', 'good-rod', '좋은낚싯대', '낚시꾼'], ['pg_fight_area', 'super-rod', '대단한낚싯대', '낚시꾼'],
  ['ch14_distortion_giratina', 'griseous-orb', '백금옥', ''],
];

test('도구 그림: 도구마다 제 그림이 있고, 다른 도구의 그림을 빌려 쓰지 않는다', () => {
  const art = (path) => new URL('../../public/v2/games/pokemon/assets/' + path, import.meta.url);
  const isPng = (path) => existsSync(art(path)) && readFileSync(art(path)).subarray(0, 8).equals(Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'));
  const owner = {};
  const wrong = [];
  expect(Object.keys(db.items)).toHaveLength(readCensus().items);
  for (const [slug, { icon }] of Object.entries(db.items)) {
    if (!icon) { wrong.push(`${slug}: icon 비어 있음`); continue; }
    if (!isPng(icon)) wrong.push(`${slug}: ${icon} 없음`);
    if (owner[icon]) wrong.push(`${slug} = ${owner[icon]}`);
    owner[icon] = slug;
  }
  expect(wrong).toEqual([]);
});

test('파는 값: 민트·은색병뚜껑·특성캡슐·특성패치는 사는 값의 절반이 아니라 9세대 값이다', () => {
  const mints = Object.keys(db.items).filter((slug) => slug.endsWith('-mint'));
  expect(mints).toHaveLength(21);
  for (const slug of [...mints, 'bottle-cap']) expect(db.items[slug].sellPrice, slug).toBe(5000);
  for (const slug of ['ability-capsule', 'ability-patch']) expect(db.items[slug].sellPrice, slug).toBe(25000);
  const rs = start({ money: 0, bag: { 'ability-patch': 2 } });
  expect(story.sellItem(db, rs, 'ability-patch', 2)).toMatchObject({ ok: true, unitPrice: 25000, total: 50000 });
  expect(rs.money).toBe(50000);
});

test('이야기에서 받는 도구: 주는 대사가 먼저 나오고, 끝까지 가면 하나씩 들어온다', () => {
  for (const [id, slug, name, who] of GIFTS) {
    const rs = start({ stageId: id, starterSlug: 'chimchar', playerName: '빛나', party: [createMon(db, '392', 60)], bag: {} });
    let told = false;
    for (let i = 0; i < 200 && !rs.completedStages.includes(id); i += 1) {
      const now = story.getStageProgressSummary(db, rs);
      const line = now.lines?.[now.current];
      if (line?.text?.includes(`「${name}」`) && story.formatStoryText(line.nameKo, rs, db) === story.formatStoryText(who, rs, db)) told = true;
      if (!told) expect(rs.bag[slug], `${slug}: 대사보다 먼저 들어왔다`).toBeUndefined();
      story.advanceStage(db, rs, null, { world: db.world });
    }
    expect(told, `${slug} 대사`).toBe(true);
    expect(rs.bag[slug], slug).toBe(1);
    expect(normalizeRegionState(rs).bag[slug], slug).toBe(1);
  }
});

test('이미 그 장면을 지난 저장에도 한 번만 들어가고, 아직이면 들어가지 않는다', () => {
  const save = (over) => normalizeRegionState({ started: true, storyRev: 10, stageId: 'pg_stark_mountain', party: [createMon(db, '392', 60)], bag: {}, ...over });
  const old = save({ completedStages: GIFTS.map(([id]) => id) });
  for (const [, slug] of GIFTS) expect(old.bag[slug], slug).toBe(1);
  for (const slug of ['nest-ball', 'nugget', 'lucky-egg', 'rocky-helmet']) expect(old.bag[slug], slug).toBeUndefined();
  const again = normalizeRegionState(old);
  for (const [, slug] of GIFTS) expect(again.bag[slug], slug).toBe(1);
  // The orb given to a Pokémon is not handed out a second time.
  delete again.bag['griseous-orb'];
  again.party[0].heldItem = 'griseous-orb';
  expect(normalizeRegionState(again).bag['griseous-orb']).toBeUndefined();
  // In the middle of Jubilife with its presents already in the bag: stays in the city, the two new tools join.
  const city = save({ stageId: 'ch02_jubilife', completedStages: ['ch01_sandgem_lab'], stageProgress: { dialogueIdx: 15, rewardClaimed: true } });
  expect([city.bag['town-map'], city.bag['old-rod']]).toEqual([1, 1]);
  expect(story.getStageProgressSummary(db, city).phase).not.toBe('dialogue');
  const early = save({ stageId: 'ch02_jubilife', completedStages: ['ch01_sandgem_lab'] });
  for (const [, slug] of GIFTS) expect(early.bag[slug], slug).toBeUndefined();
});

test('상호교류광장: 정해진 포켓몬만 들어가고, 물건은 한 번씩만 줍는다', () => {
  const pikachu = createMon(db, '25', 20);
  const garchomp = createMon(db, '445', 60);
  const rs = start({ party: [pikachu, garchomp], bag: {} });
  expect(amityBlock(db, pikachu)).toBe('');
  expect(amityBlock(db, garchomp)).toContain('들어갈 수 없');
  expect(walkAmity(db, rs, garchomp, 'steps').ok).toBe(false);
  expect(rs.bag).toEqual({});
  expect(amityBlock(db, { ...pikachu, isEgg: true })).toContain('알');
  for (const key of ['387', '388', '389', '390', '391', '392', '393', '394', '395']) expect(amityBlock(db, createMon(db, key, 20)), key).toBe('');
  for (const [spot, slug] of PRIZES) {
    expect(walkAmity(db, rs, pikachu, spot).found).toEqual({ slug, qty: 1 });
    expect(walkAmity(db, rs, pikachu, spot).found).toBeNull();
    expect(rs.bag[slug]).toBe(1);
  }
  expect(walkAmity(db, rs, pikachu, 'flowers')).toMatchObject({ ok: true, found: null });
  const saved = normalizeRegionState(JSON.parse(JSON.stringify(rs)));
  expect(amitySpots(db, saved).some((s) => s.left)).toBe(false);
});

test('부적금화: 배틀에 나온 포켓몬이 지니면 상금이 두 배', () => {
  const win = (held) => {
    const mon = createMon(db, '445', 90);
    if (held) mon.heldItem = 'amulet-coin';
    const rs = start({ party: [mon], money: 0 });
    const trainer = { name: '재성', prizeMult: 4, party: [{ key: '399', level: 5 }] };
    const battle = createBattle(db, { kind: 'trainer', regionState: rs, enemyTrainer: trainer });
    battle.playerSide.team[0].moves = [{ slug: 'swift', pp: 20, maxPp: 20 }];
    for (let i = 0; i < 20 && !battle.outcome; i += 1) stepBattle(db, battle, { type: 'move', moveIdx: 0 }, rs);
    expect(battle.outcome).toBe('win');
    return rs.money;
  };
  expect(win(false)).toBeGreaterThan(0);
  expect(win(true)).toBe(win(false) * 2);
});

/* ---------------------------- screens ---------------------------- */

async function boot(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !m.location().url.endsWith('favicon.ico')) errors.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400 && !r.url().endsWith('favicon.ico')) errors.push(`${r.status()} ${r.url()}`); });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${test.info().project.use.baseURL || `http://127.0.0.1:${process.env.PK_PORT || '4173'}`}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async () => {
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host" data-game="pokemon"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), {
      user: { isAdmin: false },
      store: { key: 'dc-game:pokemon:items-test', set() {} },
      points: { balance: () => 50, spend: () => true, onChange: () => () => {} },
    });
  });
  const visit = (stageId, extra = {}, party = [['391', 24]]) => page.evaluate(async ([id, more, mons]) => {
    const { createMon: make } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const debug = window.__pkDebug;
    const save = debug.getState();
    save.currentRegion = 'sinnoh';
    Object.assign(save.regions.sinnoh, {
      started: true, stageId: id, activeBattle: null, bag: {}, money: 5000, giftsClaimed: ['togepi_egg', 'riolu_egg'],
      completedStages: debug.getDb().story.stages.filter((s) => !s.postgame && s.type !== 'league').map((s) => s.id),
      stageProgress: { dialogueIdx: 100, afterDialogueIdx: 100, trainerIdx: 100, bossDone: true, rivalDone: true, wildBossDone: true },
      party: mons.map(([key, level]) => make(debug.getDb(), key, level, { shiny: false })), ...more,
    });
    await debug.setState(save);
  }, [stageId, extra, party]);
  const region = () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
  /** The four sizes: nothing sideways, nothing cut, 40 px targets; pictures when PK_SHOTS_DIR is set. */
  const fits = async (name, keep = null, area = '.pk-modal') => {
    for (const [width, height] of [[1280, 800], [420, 800], [390, 844], [320, 640]]) {
      await page.setViewportSize({ width, height });
      if (keep) await page.locator(keep).first().scrollIntoViewIfNeeded();
      await page.waitForTimeout(80);
      const bad = await page.evaluate((sel) => {
        const out = [];
        const over = document.documentElement.scrollWidth - innerWidth;
        if (over > 0) out.push(`page +${over}`);
        for (const n of document.querySelector(sel).querySelectorAll('*')) {
          const r = n.getBoundingClientRect();
          if (!r.width || n.closest('[aria-hidden="true"]')) continue;
          if (r.right > innerWidth + 0.5 || r.left < -0.5) out.push(`${n.className} ${r.left}~${r.right}`);
          const target = n.matches('[type="checkbox"]') ? n.closest('label').getBoundingClientRect() : r;
          if (n.matches('button, select, input') && !n.matches('.pk-close-btn') && target.height < 39.5) out.push(`${n.textContent || n.className} h${r.height}`);
          if (n.matches('button:not(:has(.pk-dexx-cursor))') && n.scrollWidth > n.clientWidth + 1) out.push(`${n.textContent} clipped`);
        }
        return out;
      }, area);
      expect(bad, `${name} ${width}`).toEqual([]);
      if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/${name}-${width}.png` });
    }
    if (process.env.PK_SHOTS_DIR) {
      await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(450);
      await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/${name}-dark.png` });
      await page.evaluate(() => { delete document.documentElement.dataset.theme; });
    }
    await page.setViewportSize({ width: 1280, height: 800 });
  };
  return { errors, visit, region, fits };
}
const qty = (row, id) => row.locator(`[data-pk-qty="${id}"]`);

test('화면: 상점의 개수 입력 — 사기·팔기·경계값', async ({ page }) => {
  const { errors, visit, region, fits } = await boot(page);
  await visit('ch02_jubilife', { money: 5000, bag: { potion: 30 } });
  await page.evaluate(() => window.__pkDebug.openMenu('shop'));
  const row = page.locator('[data-pk-shop-item="poke-ball"]').first();
  await row.click(); // a row is chosen first; its amount and the one buy button are in the window below the list
  const box = page.locator('.pk-shopx-detail:visible');
  const input = qty(box, 'input');
  const buy = box.locator('[data-pk-shop-buy]');
  const sum = box.locator('.pk-shopx-sum');
  const price = db.rules.martCommon.find((e) => e.slug === 'poke-ball').price;
  const total = (n) => new RegExp((n * price).toLocaleString('en-US'));
  await expect(input).toHaveValue('1');
  await expect(input).toHaveAttribute('inputmode', 'numeric');
  await expect(qty(box, 'less')).toBeDisabled();
  // Typed one key at a time: the caret stays in the same box and the total follows.
  await input.click();
  await page.keyboard.type('12');
  await expect(input).toHaveValue('12');
  await expect(input).toBeFocused();
  await expect(sum).toContainText(total(12));
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  await expect(input).toHaveValue('');
  await input.blur();
  await expect(input).toHaveValue('1');
  const most = Math.floor(5000 / price);
  for (const [typed, shown] of [['0', '1'], ['abc', '1'], ['1a2', '12'], ['999', String(most)], ['123456', String(most)]]) {
    await input.fill(typed);
    await input.blur();
    await expect(input, typed).toHaveValue(shown);
    await expect(sum).toContainText(total(Number(shown)));
  }
  await expect(qty(box, 'more')).toBeDisabled();
  await input.fill('1');
  await input.blur();
  // From the untouched 1 the tens are round, and the last press stops at what can be paid.
  for (const n of [10, 20, most]) {
    await qty(box, 'ten').click();
    await expect(input).toHaveValue(String(n));
  }
  await expect(qty(box, 'ten')).toBeDisabled();
  await input.fill('3');
  await qty(box, 'ten').click();
  await expect(input).toHaveValue('13');
  await input.fill('1');
  await input.blur();
  await qty(box, 'ten').click();
  await expect(input).toHaveValue('10');
  await fits('shop-buy');
  await buy.click();
  await expect.poll(async () => (await region()).bag['poke-ball']).toBe(10);
  expect((await region()).bag['premier-ball']).toBe(1);
  expect((await region()).money).toBe(5000 - 10 * price);
  await expect(input).toHaveValue('1');
  await qty(box, 'all').click();
  await expect(input).toHaveValue(String(most - 10));

  await page.getByRole('tab', { name: /팔기|판매/ }).or(page.getByRole('button', { name: /^(팔기|판매)/ })).first().click();
  const sell = page.locator('[data-pk-shop-item="potion"]').first();
  await sell.click();
  const sellBox = page.locator('.pk-shopx-detail:visible');
  await expect(qty(sellBox, 'all')).toHaveText('전부');
  await qty(sellBox, 'input').fill('5');
  await sellBox.locator('[data-pk-shop-sell]').click();
  await expect.poll(async () => (await region()).bag.potion).toBe(25);
  await qty(sellBox, 'input').fill('999');
  await expect(qty(sellBox, 'input')).toHaveValue('25');
  await fits('shop-sell');
  await qty(sellBox, 'input').fill('3');
  await qty(sellBox, 'all').click();
  await sellBox.locator('[data-pk-shop-sell]').click();
  await expect.poll(async () => (await region()).bag.potion || 0).toBe(0);
  await expect(sell).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('화면: 장막백화점에서 순백떡은 여러 개, 기술머신은 하나만 산다', async ({ page }) => {
  const { errors, visit, region, fits } = await boot(page);
  await visit(db.story.stages.find((s) => db.world.towns.find((t) => t.facilities.includes('dept_store')).stageIds.includes(s.id)).id, { money: 10000 });
  await openPlace(page, 'dept_store');
  await page.locator('[data-pk-floor="4F"]').click();
  await page.locator('[data-pk-fac-item="fresh-start-mochi"]').click();
  const row = page.locator('.pk-shopx-detail:visible');
  await qty(row, 'input').fill('7');
  await fits('dept-mochi', '[data-pk-fac-buy="fresh-start-mochi"]');
  await row.locator('[data-pk-fac-buy]').click();
  await expect.poll(async () => (await region()).bag['fresh-start-mochi']).toBe(7);
  expect((await region()).money).toBe(7900);
  await page.locator('[data-pk-floor="3F"]').click();
  await page.getByRole('tab', { name: '기술머신', exact: true }).click();
  await page.locator('[data-pk-tm="dig"]').click();
  const box = page.locator('.pk-shopx-detail:visible');
  await expect(qty(box, 'input')).toHaveCount(0);
  await fits('dept-tm', '[data-pk-buy-tm]');
  await page.locator('[data-pk-buy-tm="dig"]').click();
  await expect.poll(async () => (await region()).bag['tm-dig']).toBe(1);
  expect((await region()).money).toBe(5900);
  await expect(box.locator('.pk-shopx-sum')).toHaveText('이미 가지고 있는 기술머신이에요');
  await expect(page.locator('[data-pk-buy-tm="dig"]')).toBeDisabled();
  await expect(page.locator('[data-pk-tm="dig"] .pk-shopx-count')).toHaveText('있음');
  expect(errors).toEqual([]);
});

test('화면: 특성패치는 누가 어떤 특성이 되는지 보여 주고, 상세 보기에 숨겨진 특성으로 나온다', async ({ page }) => {
  const { errors, visit, region, fits } = await boot(page);
  await visit('ch02_jubilife', { bag: { 'ability-patch': 1, 'ability-capsule': 1 } }, [['25', 24], ['92', 24], ['399', 24]]);
  await page.evaluate(() => window.__pkDebug.openMenu('bag'));
  const bag = page.locator('[data-pk-modal="bag"]');
  const pick = async (slug) => {
    await bag.locator(`[data-pk-bag-peek="item:${slug}"]`).click();
    await bag.getByRole('button', { name: '사용한다' }).click();
  };
  const cards = bag.locator('.pk-target-card');
  await pick('ability-capsule');
  await expect(cards.nth(0)).toContainText('바꿀 특성이 없어요');
  await expect(cards.nth(2)).toContainText(/단순 → 천진|천진 → 단순/);
  await fits('ability-capsule');
  await page.keyboard.press('Escape');
  if (!(await bag.isVisible())) await page.evaluate(() => window.__pkDebug.openMenu('bag'));
  await pick('ability-patch');
  await expect(cards.nth(0)).toContainText('정전기 → 피뢰침');
  await expect(cards.nth(1)).toContainText('바꿀 특성이 없어요');
  await fits('ability-patch');
  await cards.nth(0).click();
  await expect.poll(async () => (await region()).party[0].ability).toBe('lightning-rod');
  await page.setViewportSize({ width: 1280, height: 800 });
  for (let i = 0; i < 3 && await page.locator('.pk-modal').first().isVisible(); i += 1) await page.keyboard.press('Escape');
  await openFromMenu(page, 'party');
  await page.locator('[data-pk-modal="party"] .pk-party-card').first().click();
  await page.locator('[data-pk-party-detail]').click();
  await expect(page.locator('.pk-pkd-layer [data-pk-detail="ability"]')).toContainText('숨겨진 특성피뢰침');
  await fits('ability-detail', null, '.pk-pkd-layer');
  expect(errors).toEqual([]);
});

test('화면: 영양제는 누구의 노력치가 얼마가 되는지 보여 주고, 다 찬 포켓몬은 못 고른다. 동굴탈출로프에는 사용한다가 없다', async ({ page }) => {
  const { errors, visit, region, fits } = await boot(page);
  await visit('ch02_jubilife', { bag: { protein: 2, 'escape-rope': 1 } }, [['445', 60], ['398', 50], ['399', 24]]);
  await page.evaluate(async () => {
    const save = window.__pkDebug.getState();
    const none = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
    const [a, b, c] = save.regions.sinnoh.party;
    a.evs = { ...none, atk: 120 };
    b.evs = { ...none, atk: 252 };
    c.evs = { ...none, hp: 252, def: 252, spe: 6 };
    await window.__pkDebug.setState(save);
    window.__pkDebug.openMenu('bag');
  });
  const bag = page.locator('[data-pk-modal="bag"]');
  await bag.locator('[data-pk-bag-peek="item:escape-rope"]').click();
  await expect(bag.locator('[data-pk-bag-act="give"]')).toBeVisible();
  await expect(bag.locator('[data-pk-bag-act="use"]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await bag.locator('[data-pk-bag-peek="item:protein"]').click();
  await bag.locator('[data-pk-bag-act="use"]').click();
  const cards = bag.locator('.pk-target-card');
  await expect(cards.nth(0)).toContainText('노력치 120 → 130');
  await expect(cards.nth(1)).toContainText('노력치가 이미 252예요');
  await expect(cards.nth(1)).toBeDisabled();
  await expect(cards.nth(2)).toContainText('노력치 합이 이미 510이에요');
  await expect(cards.nth(2)).toBeDisabled();
  await fits('bag-vitamin');
  await cards.nth(0).click();
  await expect(cards.nth(0)).toContainText('노력치 130 → 140');
  expect((await region()).party[0].evs.atk).toBe(130);
  expect(errors).toEqual([]);
});

test('화면: 영양제와 사탕은 개수를 정해 한 번에 쓰고, 한 개는 전처럼 카드만 누른다', async ({ page }) => {
  const { errors, visit, region, fits } = await boot(page);
  await visit('ch02_jubilife', { bag: { protein: 40, 'rare-candy': 12, potion: 9 } }, [['445', 60], ['398', 50], ['396', 12]]);
  await page.evaluate(async () => {
    const save = window.__pkDebug.getState();
    const none = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
    save.regions.sinnoh.party.forEach((mon, i) => { mon.evs = { ...none, atk: [0, 200, 252][i] }; mon.hp = 1; });
    save.regions.sinnoh.party[2].moves.length = 1; // room for what it learns: only the evolution is left to ask about
    await window.__pkDebug.setState(save);
    window.__pkDebug.openMenu('bag');
  });
  const bag = page.locator('[data-pk-modal="bag"]');
  const cards = bag.locator('.pk-target-card');
  const choose = async (slug) => {
    await bag.locator(`[data-pk-bag-peek="item:${slug}"]`).click();
    await bag.locator('[data-pk-bag-act="use"]').click();
  };
  // One at a time for what is of no more use in numbers.
  await choose('potion');
  await expect(qty(bag, 'input')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await choose('protein');
  await expect(qty(bag, 'input')).toHaveValue('1');
  await expect(cards.nth(0)).toContainText('노력치 0 → 10');
  await qty(bag, 'ten').click();
  await expect(cards.nth(0)).toContainText('노력치 0 → 100');
  await expect(cards.nth(1)).toContainText('200 → 252 · 6개');
  await expect(cards.nth(2)).toBeDisabled();
  await fits('bag-many');
  await qty(bag, 'all').click();
  await expect(qty(bag, 'input')).toHaveValue('26'); // no more than the neediest can take
  await cards.nth(0).click();
  await expect(cards.nth(0)).toContainText('노력치가 이미 252예요');
  await expect(qty(bag, 'input')).toHaveValue('1'); // the next one starts from one again
  let rs = await region();
  expect([rs.party[0].evs.atk, rs.bag.protein]).toEqual([252, 14]);
  await page.waitForTimeout(400); // the guard against a double tap
  await cards.nth(1).click();
  await expect(cards.nth(1)).toContainText('노력치 210 → 220');
  await page.keyboard.press('Escape');
  // Twelve levels at once: past the evolution, asked about once.
  await choose('rare-candy');
  await qty(bag, 'input').fill('5');
  await expect(cards.nth(2)).toContainText('Lv.12 → Lv.17');
  await fits('bag-candy');
  await cards.nth(2).click();
  await expect(page.locator('[data-pk-modal="evolution"]').or(page.locator('[data-pk-evo="confirm"]')).first()).toBeVisible();
  rs = await region();
  expect([rs.party[2].level, rs.bag['rare-candy']]).toEqual([17, 7]);
  expect(errors).toEqual([]);
});

test('화면: 못 만난 포켓몬을 이름으로 찾고, 도구 도감에서 구하는 곳을 본다', async ({ page }) => {
  const { errors, visit, fits } = await boot(page);
  await visit('ch02_jubilife', { pokedexSeen: ['399'], pokedexCaught: [] });
  await page.evaluate(() => window.__pkDebug.openMenu('pokedex'));
  await page.locator('.pk-dexx-win input[type="search"]').fill('럭시오');
  const row = page.locator('[data-pk-dex-key="404"]');
  await expect(row).toContainText('럭시오');
  await row.click();
  const entry = page.locator('.pk-dexx-entry');
  await expect(entry).toContainText('럭시오');
  await expect(entry).toContainText('미발견');
  await expect(page.locator('.pk-dexx-big')).toHaveClass(/is-shadow/);
  await expect(page.locator('.pk-dexx-habitat li').first()).toContainText(/야생|진화/);
  await fits('dex-unseen');
  await page.locator('.pk-dexx-win input[type="search"]').fill('');
  // The row that was looked at says the same name as its entry and stays in view; the others keep their secret.
  await expect(row).toContainText('럭시오');
  await expect(row).toBeInViewport();
  await expect(page.locator('[data-pk-dex-key="405"]')).toContainText('???');

  await page.locator('[data-pk-dex-kind="item"]').click();
  await expect(page.locator('.pk-modal-title')).toHaveText('도구 도감');
  const list = page.locator('[data-pk-item-list]');
  await expect(list.locator('[data-pk-dex-item]')).toHaveCount(allDexItems(db).length);
  const search = page.getByLabel('도구 검색');
  await search.fill('순백의 떡');
  await expect(list.locator('[data-pk-dex-item]')).toHaveCount(1);
  await search.fill('부적');
  await list.locator('[data-pk-dex-item="amulet-coin"]').click();
  const sources = page.locator('[data-pk-item-sources]');
  await expect(sources).toContainText('상호교류광장');
  await fits('dex-item');
  await search.fill('자전거');
  await list.locator('[data-pk-dex-item]').first().click();
  await expect(sources).toContainText('영원시티');
  await search.fill('');
  await page.getByLabel('주머니').selectOption('tms');
  await expect(list.locator('[data-pk-dex-item]')).toHaveCount(machineCatalog(db).size);
  await list.locator('[data-pk-dex-item="tm-secret-power"]').click();
  await expect(sources).toContainText('상호교류광장');
  await fits('dex-tm');
  await page.locator('[data-pk-dex-kind="mon"]').click();
  await expect(page.locator('.pk-modal-title')).toContainText('신오');
  expect(errors).toEqual([]);
});

test('화면: 상호교류광장에서 네 가지를 한 번씩 줍는다', async ({ page }) => {
  const { errors, visit, region, fits } = await boot(page);
  const town = db.world.towns.find((t) => t.facilities.includes('amity_square'));
  await visit(town.stageIds[0], {}, [['445', 60], ['25', 20]]);
  await openPlace(page, 'amity_square');
  const box = page.locator('[data-pk-modal="amity"]');
  await expect(box.locator('[data-pk-fac-pick="0"]')).toBeDisabled();
  await expect(box.locator('[data-pk-fac-pick="0"]')).toContainText('못 들어가요'); // short enough for the slot at 320
  await fits('amity-pick');
  await box.locator('[data-pk-fac-pick="1"]').click();
  for (const [spot, slug] of PRIZES) {
    await box.locator(`[data-pk-amity-spot="${spot}"]`).click();
    await expect.poll(async () => (await region()).bag[slug]).toBe(1);
    await expect(box.locator('.pk-fx-top')).toBeHidden(); // the guide stays at the gate
    await expect.poll(() => box.locator('.pk-amity-mon, .pk-amity-found').evaluateAll((list) => { // over the one that found it, once it is there
      const [mon, held] = list.map((n) => { const r = n.getBoundingClientRect(); return r.left + r.width / 2; });
      return Math.abs(mon - held);
    }), { message: spot }).toBeLessThan(40);
    if (spot === 'ruins') await fits('amity-walk');
  }
  await box.locator('[data-pk-amity-spot="steps"]').click();
  await expect(box).not.toContainText('무언가 떨어져 있다');
  expect((await region()).bag['amulet-coin']).toBe(1);
  await box.locator('[data-pk-amity="back"]').click();
  await expect(box.locator('[data-pk-fac-pick="1"]')).toBeEnabled();
  expect(errors).toEqual([]);
});

test('화면: 가방의 모험 도구 설명을 읽고, 타운맵을 바로 연다', async ({ page }) => {
  const { errors, visit } = await boot(page);
  const tools = ['bicycle', 'vs-seeker', 'dowsing-machine', 'old-rod', 'good-rod', 'super-rod', 'town-map'];
  await visit('ch02_jubilife', { bag: Object.fromEntries(tools.map((slug) => [slug, 1])) });
  await page.evaluate(() => window.__pkDebug.openMenu('bag'));
  await page.locator('[data-pk-bag-tab="key"]').click();
  for (const slug of tools) {
    await page.locator('[data-pk-modal="bag"]').getByRole('button', { name: new RegExp(`^${db.items[slug].nameKo}`) }).first().click();
    await expect(page.locator('.pk-bagx-detail-text')).toHaveText(slug === 'vs-seeker' ? '이긴 트레이너 중에 다시 겨루고 싶어 하는 사람을 찾아요. 지금 3단계 · 챔피언을 이기면 4단계' : itemEffectKo(db, db.items[slug]));
    await expect(page.locator('[data-pk-bag-act="use"]')).toHaveCount(['town-map', 'vs-seeker'].includes(slug) ? 1 : 0);
  }
  const map = page.locator('[data-pk-modal="bag"]').getByRole('button', { name: /^타운맵/ });
  for (const [width, height] of [[1280, 800], [420, 800], [390, 844], [320, 640]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => window.__pkDebug.openMenu('bag'));
    await page.locator('[data-pk-bag-tab="key"]').click();
    await map.click();
    const box = await page.getByRole('button', { name: '타운맵을 본다' }).boundingBox();
    expect(box.x >= 0 && box.x + box.width <= width && box.height >= 39.5, `${width} ${JSON.stringify(box)}`).toBe(true);
    if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/bag-tools-${width}.png` });
  }
  await page.getByRole('button', { name: '타운맵을 본다' }).click();
  await expect(page.locator('.pk-map-layer .pk-tmap')).toBeVisible();
  await expect(page.locator('.pk-modal')).toHaveCount(0);
  expect(errors).toEqual([]);
});
