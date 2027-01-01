/** 지닌 도구와 열매: 배틀 효과, 야생이 지닌 도구, 픽업, PP 업·비드로·노력치 열매, 알 유전, 조각 기술가르침, 윌마. */
import { test, expect } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon, giveWildItem, healParty, learnOrReplaceMove } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { createBattle, pickBlockReason, rollPickup, stepBattle, usableMoves } from '../../public/v2/games/pokemon/engine/battle.mjs';
import * as B from '../../public/v2/games/pokemon/engine/battleground.mjs';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import { chooseSmartPlayerAction } from '../../public/v2/games/pokemon/engine/speed.mjs';
import { machineCatalog } from '../../public/v2/games/pokemon/engine/machines.mjs';
import { collectDaycareEgg, getDaycareStatus, tickDaycareProgress } from '../../public/v2/games/pokemon/engine/daycare.mjs';
import { itemSources } from '../../public/v2/games/pokemon/engine/item_sources.mjs';
import { readCensus } from './games-kit.mjs';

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
const ROAD = 'ch02_route_203';
const mon = (key, level, more = {}) => Object.assign(createMon(db, key, level, { shiny: false, nature: 'hardy', ability: 'pressure' }), more);
const region = (party, extra = {}) => Object.assign(createEmptyRegionState('sinnoh'), { started: true, stageId: ROAD, money: 1000, party, ...extra });
const move = (slug, pp = 40) => ({ slug, pp, maxPp: pp });

/** Every roll gives `value`: 0.5 = no crit, no side effect, the middle damage. */
function dice(value, run) {
  const real = Math.random;
  Math.random = () => value;
  try { return run(); } finally { Math.random = real; }
}
/** One turn, ours first. `me` / `foe` are laid over plain Lv.50 snorlaxes. */
function turn({ me = {}, foe = {}, use = 'splash', reply = 'splash', roll = 0.5, before = null, kind = 'wild' }) {
  return dice(roll, () => {
    const mine = mon(me.key || '143', me.level || 50, { moves: [move(use)], ...me });
    const theirs = mon(foe.key || '143', foe.level || 50, { moves: [move(reply)], ...foe });
    const rs = region([mine]);
    const battle = createBattle(db, kind === 'wild'
      ? { kind: 'wild', wildMon: theirs, catchable: true, canRun: true, stageId: ROAD, regionState: rs }
      : { kind: 'trainer', enemyTrainer: { titleKo: '반바지꼬마', nameKo: '용태', prizeMult: 1, party: [{ key: '143', level: 50 }] }, stageId: ROAD, regionState: rs });
    const [a, b] = [battle.playerSide.team[0], battle.enemySide.team[0]];
    if (kind !== 'wild') Object.assign(b, { ability: 'pressure', moves: [move(reply)], heldItem: null, ...foe });
    if (!me.stats) a.stats.spe = 500;
    before?.(battle, a, b);
    const res = stepBattle(db, battle, { type: 'move', moveIdx: 0 }, rs);
    return { rs, battle, a, b, lost: b.maxHp - b.hp, hurt: a.maxHp - a.hp, text: res.events.map((e) => e.text || '').join('\n'), events: res.events };
  });
}

/* ---------------------------- data ---------------------------- */

test('도구 자료: 그림·이름·설명이 있고, 지닌 도구와 기술 이름이 모두 실제로 있다', () => {
  expect(Object.keys(db.items)).toHaveLength(readCensus().items);
  for (const [slug, item] of Object.entries(db.items)) {
    expect(Boolean(item.nameKo && item.effectKo && item.pocket && item.category), slug).toBe(true);
    if (item.icon) expect(existsSync(new URL(`assets/${item.icon}`, GAME)), slug).toBe(true);
  }
  let holders = 0;
  for (const sp of Object.values(db.pokedex.species)) {
    if (!sp.heldItems) continue;
    holders += 1;
    for (const slug of Object.values(sp.heldItems)) expect(Boolean(db.items[slug]), `${sp.nameKo} ${slug}`).toBe(true);
  }
  expect(holders).toBe(readCensus().wildHeldItems);
  for (const slug of [...db.rules.pickup.common, ...db.rules.pickup.rare]) {
    expect(Boolean(db.items[slug] || (slug.startsWith('tm-') && machineCatalog(db).has(slug.slice(3)))), slug).toBe(true);
  }
});

/* ---------------------------- wild ---------------------------- */

test('야생이 지닌 도구: 절반은 흔한 것, 스무 번에 한 번은 귀한 것, 복안이 앞에 서면 60과 20', () => {
  const odds = (key, party = []) => {
    const n = {};
    for (let i = 0; i < 100; i += 1) {
      const m = giveWildItem(db, mon(key, 20), { party }, () => i / 100);
      n[m.heldItem || 'none'] = (n[m.heldItem || 'none'] || 0) + 1;
    }
    return n;
  };
  const both = Object.values(db.pokedex.species).find((s) => s.heldItems?.common && s.heldItems.rare && s.heldItems.common !== s.heldItems.rare);
  const { common, rare } = both.heldItems;
  expect(odds(both.key)).toEqual({ none: 45, [common]: 50, [rare]: 5 });
  const eyes = mon('193', 30, { ability: 'compound-eyes' });
  expect(odds(both.key, [eyes])).toEqual({ none: 20, [common]: 60, [rare]: 20 });
  expect(odds(both.key, [{ isEgg: true }, eyes])).toEqual({ none: 20, [common]: 60, [rare]: 20 });
  expect(odds('446')).toEqual({ leftovers: 100 });
  expect(odds('403')).toEqual({ none: 100 });
  expect(giveWildItem(db, mon('446', 20, { heldItem: 'oran-berry' }), {}, () => 0).heldItem).toBe('oran-berry');
});

test('야생이 지닌 도구는 잡으면 그대로 따라오고, 도둑질로 얻으면 남는다', () => {
  dice(0, () => {
    const rs = region([mon('143', 50)], { bag: { 'master-ball': 1 } });
    const battle = createBattle(db, { kind: 'wild', wildMon: mon('446', 10, { heldItem: 'leftovers' }), catchable: true, stageId: ROAD, regionState: rs });
    stepBattle(db, battle, { type: 'ball', itemSlug: 'master-ball' }, rs);
    expect(battle.outcome).toBe('caught');
    expect(rs.party[1]).toMatchObject({ key: '446', heldItem: 'leftovers' });
  });
  const stolen = turn({ use: 'thief', foe: { heldItem: 'leftovers', hp: 1 } });
  expect(stolen.battle.outcome).toBe('win');
  expect(stolen.rs.party[0].heldItem).toBe('leftovers');
  // Already holding something: Thief takes nothing.
  const full = turn({ use: 'thief', me: { heldItem: 'black-belt' }, foe: { heldItem: 'leftovers', hp: 1 } });
  expect([full.rs.party[0].heldItem, full.rs.bag.leftovers]).toEqual(['black-belt', undefined]);
  // A trainer's item goes back when the battle is over.
  const fair = turn({ kind: 'trainer', use: 'thief', foe: { heldItem: 'leftovers', hp: 1 } });
  expect(fair.battle.outcome).toBe('win');
  expect(fair.rs.party[0].heldItem || null).toBeNull();
});

test('배틀 중에는 메뉴의 가방으로 쓰는 도구가 사라지지 않는다: 배틀이 끝난 뒤에 쓴다', () => {
  const rs = region([mon('143', 50, { hp: 20 }), mon('446', 20)], { bag: { potion: 2, 'rare-candy': 1, 'sacred-ash': 1, repel: 1 } });
  const battle = createBattle(db, { kind: 'wild', wildMon: mon('143', 50), catchable: true, stageId: ROAD, regionState: rs });
  rs.activeBattle = battle;
  for (const slug of ['potion', 'rare-candy', 'sacred-ash']) expect(story.useFieldItem(db, rs, slug, 0), slug).toEqual({ ok: false, msg: '배틀이 끝난 뒤에 할 수 있어요.' });
  expect([rs.bag, rs.party[0].hp, rs.party[0].level]).toEqual([{ potion: 2, 'rare-candy': 1, 'sacred-ash': 1, repel: 1 }, 20, 50]);
  battle.outcome = 'run';
  expect(story.useFieldItem(db, rs, 'potion', 0).ok).toBe(true);
  expect([rs.bag.potion, rs.party[0].hp]).toEqual([1, 40]);
});

/* ---------------------------- battle ---------------------------- */

test('위력을 올리는 도구: 힘의머리띠·박식안경·전용 도구·메트로놈', () => {
  const base = (use, item, me = {}, foe = {}) => turn({ use, me: { ...me, heldItem: item }, foe: { ...foe, maxHp: 9999, hp: 9999 } }).lost;
  const ratio = (use, item, me, foe) => base(use, item, me, foe) / base(use, null, me, foe);
  expect(ratio('body-slam', 'muscle-band')).toBeCloseTo(1.1, 1);
  expect(ratio('body-slam', 'wise-glasses')).toBe(1);
  expect(ratio('surf', 'wise-glasses')).toBeCloseTo(1.1, 1);
  expect(ratio('thunderbolt', 'light-ball', { key: '25', level: 100 })).toBeCloseTo(2, 1);
  expect(ratio('thunderbolt', 'light-ball', { key: '26' })).toBe(1);
  expect(ratio('earthquake', 'thick-club', { key: '105' })).toBeCloseTo(2, 1);
  const beat = turn({ use: 'body-slam', me: { heldItem: 'metronome' }, foe: { maxHp: 9999, hp: 9999 } });
  const first = beat.lost;
  dice(0.5, () => stepBattle(db, beat.battle, { type: 'move', moveIdx: 0 }, beat.rs));
  expect((beat.b.maxHp - beat.b.hp - first) / first).toBeCloseTo(1.2, 1);
});

test('타입 반감 열매는 그 타입의 효과가 굉장한 공격을 한 번 반으로 줄이고 없어진다', () => {
  const hit = (heldItem) => turn({ use: 'close-combat', foe: { heldItem, maxHp: 9999, hp: 9999 } });
  const plain = hit(null);
  const eaten = hit('chople-berry');
  expect(eaten.lost / plain.lost).toBeCloseTo(0.5, 1);
  expect(eaten.b.heldItem || null).toBeNull();
  expect(hit('occa-berry').lost).toBe(plain.lost);
  expect(hit('occa-berry').b.heldItem).toBe('occa-berry');
  // Not super effective: only Chilan (normal) works anyway.
  const slam = (heldItem) => turn({ use: 'body-slam', foe: { heldItem, maxHp: 9999, hp: 9999 } }).lost;
  expect(slam('chilan-berry') / slam(null)).toBeCloseTo(0.5, 1);
});

test('위기 때 먹는 열매: 1/4에서 능력이 오르고, 먹보는 절반에서 먹는다', () => {
  const at = (heldItem, share, ability = 'pressure') => {
    const t = turn({ me: { heldItem, ability }, before: (_, a) => { a.hp = Math.floor(a.maxHp * share); } });
    return { up: t.battle.playerSide.stages, left: t.a.heldItem || null, hp: t.a.hp / t.a.maxHp };
  };
  for (const [slug, stat] of [['liechi-berry', 'atk'], ['ganlon-berry', 'def'], ['salac-berry', 'spe'], ['petaya-berry', 'spa'], ['apicot-berry', 'spd']]) {
    expect(at(slug, 0.24), slug).toMatchObject({ up: { [stat]: 1 }, left: null });
    expect(at(slug, 0.4), slug).toMatchObject({ up: { [stat]: 0 }, left: slug });
    expect(at(slug, 0.4, 'gluttony'), slug).toMatchObject({ up: { [stat]: 1 }, left: null });
  }
  // A third of the HP back.
  expect(at('figy-berry', 0.24).hp).toBeCloseTo(0.24 + 1 / 3, 1);
});

test('싫어하는 맛의 열매를 먹으면 혼란에 빠진다', () => {
  const eat = (nature) => turn({ me: { heldItem: 'figy-berry', nature }, before: (_, a) => { a.hp = Math.floor(a.maxHp / 5); } });
  expect(eat('modest').text).toContain('싫어하는 맛');
  expect(eat('modest').battle.playerSide.volatile.confusion).toBeGreaterThan(0);
  expect(eat('adamant').text).not.toContain('싫어하는 맛');
});

test('허브·머리띠·끈: 떨어진 능력, 도발, 헤롱헤롱, 버티기, 도망', () => {
  const herb = turn({ me: { heldItem: 'white-herb' }, reply: 'growl' });
  expect([herb.battle.playerSide.stages.atk, herb.a.heldItem || null]).toEqual([0, null]);
  const mind = turn({ me: { heldItem: 'mental-herb' }, use: 'tackle', reply: 'taunt' });
  expect([mind.battle.playerSide.volatile.taunt || 0, mind.a.heldItem || null]).toEqual([0, null]);
  const knot = turn({ me: { heldItem: 'destiny-knot', gender: 'M' }, foe: { gender: 'F' }, reply: 'attract' });
  expect([Boolean(knot.battle.playerSide.volatile.attract), Boolean(knot.battle.enemySide.volatile.attract)]).toEqual([true, true]);
  const power = turn({ me: { heldItem: 'power-herb' }, use: 'solar-beam', foe: { maxHp: 9999, hp: 9999 } });
  expect(power.lost).toBeGreaterThan(0);
  expect(power.a.heldItem || null).toBeNull();
  const band = (roll) => turn({ me: { heldItem: 'focus-band', hp: 20 }, reply: 'close-combat', foe: { level: 100 }, roll }).a.hp;
  expect(band(0.05)).toBe(1);
  expect(band(0.5)).toBe(0);
  dice(0.99, () => {
    const rs = region([mon('143', 5, { heldItem: 'smoke-ball' })]);
    const battle = createBattle(db, { kind: 'wild', wildMon: mon('445', 90), catchable: true, canRun: true, stageId: ROAD, regionState: rs });
    battle.playerSide.team[0].stats.spe = 1;
    stepBattle(db, battle, { type: 'run' }, rs);
    expect(battle.outcome).toBe('ran');
  });
});

test('날씨 바위는 8턴, 빛의점토도 8턴, 큰뿌리는 1.3배로 빨아들인다', () => {
  // The turn it is set in already counts once.
  const sky = (heldItem) => turn({ use: 'rain-dance', me: { heldItem } }).battle.weatherTurns;
  expect(sky('damp-rock') - sky(null)).toBe(3);
  expect(sky('heat-rock')).toBe(sky(null));
  const wall = (heldItem) => turn({ use: 'reflect', me: { heldItem } }).battle.playerSide.screens.reflect;
  expect(wall('light-clay') - wall(null)).toBe(3);
  const drink = (heldItem) => turn({ use: 'giga-drain', me: { heldItem }, foe: { maxHp: 9999, hp: 9999 }, before: (_, a) => { a.hp = 1; } }).a.hp - 1;
  expect(drink('big-root') / drink(null)).toBeCloseTo(1.3, 1);
});

test('검은진흙·끈적끈적바늘·검은철구', () => {
  const end = (heldItem, key = '143') => { const t = turn({ me: { heldItem, key }, before: (_, a) => { a.hp = Math.floor(a.maxHp / 2); } }); return (t.a.hp - Math.floor(t.a.maxHp / 2)) / t.a.maxHp; };
  expect(end('black-sludge')).toBeCloseTo(-1 / 8, 1);
  expect(end('black-sludge', '89')).toBeCloseTo(1 / 16, 1);
  expect(end('sticky-barb')).toBeCloseTo(-1 / 8, 1);
  const ground = (heldItem) => turn({ use: 'earthquake', foe: { key: '227', heldItem, maxHp: 9999, hp: 9999 } }).lost;
  expect(ground(null)).toBe(0);
  expect(ground('iron-ball')).toBeGreaterThan(0);
});

test('내던지기의 위력은 던진 도구를 따른다', () => {
  const fling = (heldItem) => turn({ use: 'fling', me: { heldItem }, foe: { maxHp: 9999, hp: 9999 } });
  expect(db.items['iron-ball'].numbers.fling_power).toBe(130);
  expect(fling('iron-ball').lost / fling('leftovers').lost).toBeGreaterThan(9);
  expect(fling('flame-orb').b.status).toBe('brn');
  expect(fling('kings-rock').a.heldItem || null).toBeNull();
});

test('스킬스왑은 특성을 서로 바꾼다', () => {
  const t = turn({ use: 'skill-swap', me: { ability: 'levitate' }, foe: { ability: 'intimidate' } });
  expect([t.a.ability, t.b.ability]).toEqual(['intimidate', 'levitate']);
});

/* ---------------------------- after the battle ---------------------------- */

test('픽업: 10레벨마다 한 칸씩 좋아지는 표에서 열 번에 한 번, 빈손일 때만 줍는다', () => {
  const table = db.rules.pickup;
  const all = (lv) => Array.from({ length: 100 }, (_, i) => rollPickup(table, lv, i));
  const count = (lv, slug) => all(lv).filter((s) => s === slug).length;
  expect(count(1, 'potion')).toBe(30);
  expect(count(1, 'antidote')).toBe(10);
  expect(all(100)).not.toContain('potion');
  for (const lv of [1, 10, 11, 55, 100]) expect(all(lv).every((s) => typeof s === 'string'), lv).toBe(true);
  const win = (me, roll) => turn({ use: 'thunderbolt', me: { ability: 'pickup', ...me }, foe: { hp: 1, level: 3 }, roll });
  const found = win({}, 0.05);
  expect(found.battle.outcome).toBe('win');
  expect(found.rs.party[0].heldItem).toBe(rollPickup(table, 50, 5));
  expect(win({}, 0.5).rs.party[0].heldItem || null).toBeNull();
  expect(win({ heldItem: 'black-belt' }, 0.05).rs.party[0].heldItem).toBe('black-belt');
  expect(win({ ability: 'pressure' }, 0.05).rs.party[0].heldItem || null).toBeNull();
});

/* ---------------------------- bag ---------------------------- */

test('PP 업·PP 맥스: 기술마다 세 번까지, 저장·배틀·회복 뒤에도 남는다', () => {
  const m = mon('143', 50, { moves: [move('body-slam', 15), move('rest', 5)] });
  const rs = region([m], { bag: { 'pp-up': 5, 'pp-max': 2 } });
  for (const max of [18, 21, 24]) {
    expect(story.useFieldItem(db, rs, 'pp-up', 0, 0).ok).toBe(true);
    expect(m.moves[0].maxPp).toBe(max);
  }
  expect(story.useFieldItem(db, rs, 'pp-up', 0, 0).ok).toBe(false);
  expect(story.useFieldItem(db, rs, 'pp-up', 0).ok).toBe(false);
  expect(rs.bag['pp-up']).toBe(2);
  expect(story.useFieldItem(db, rs, 'pp-max', 0, 1).ok).toBe(true);
  expect(m.moves[1]).toMatchObject({ pp: 8, maxPp: 8, ppUps: 3 });
  const kept = normalizeRegionState(JSON.parse(JSON.stringify(rs))).party[0];
  expect(kept.moves[0]).toMatchObject({ maxPp: 24, ppUps: 3 });
  dice(0.5, () => {
    const battle = createBattle(db, { kind: 'wild', wildMon: mon('143', 50, { moves: [move('splash')] }), catchable: true, stageId: ROAD, regionState: rs });
    stepBattle(db, battle, { type: 'move', moveIdx: 0 }, rs);
  });
  expect(rs.party[0].moves[0]).toMatchObject({ maxPp: 24, ppUps: 3 });
  expect(rs.party[0].moves[0].pp).toBeLessThan(24);
  healParty(rs);
  expect(rs.party[0].moves[0].pp).toBe(24);
  // A new move starts from its own PP.
  learnOrReplaceMove(db, rs.party[0], 'surf', 0);
  expect(rs.party[0].moves[0]).toMatchObject({ slug: 'surf', maxPp: db.moves.surf.pp });
  expect(rs.party[0].moves[0].ppUps || 0).toBe(0);
});

test('노력치를 낮추는 열매: 10 줄고 더 친해진다', () => {
  for (const [slug, stat] of [['pomeg-berry', 'hp'], ['kelpsy-berry', 'atk'], ['qualot-berry', 'def'], ['hondew-berry', 'spa'], ['grepa-berry', 'spd'], ['tamato-berry', 'spe']]) {
    const m = mon('143', 50, { happiness: 70 });
    m.evs[stat] = 14;
    const rs = region([m], { bag: { [slug]: 4 } });
    story.useFieldItem(db, rs, slug, 0);
    expect([m.evs[stat], m.happiness], slug).toEqual([4, 80]);
    story.useFieldItem(db, rs, slug, 0);
    expect([m.evs[stat], m.happiness], slug).toEqual([0, 90]);
    m.happiness = 255;
    expect(story.useFieldItem(db, rs, slug, 0).ok, slug).toBe(false);
    expect(rs.bag[slug]).toBe(2);
  }
});

test('비드로: 그 길에서 만날 야생의 수가 줄거나 늘고, 없어지지 않는다', () => {
  const rs = region([mon('143', 50)], { bag: { 'white-flute': 1, 'black-flute': 1 }, stageProgress: { dialogueIdx: 99, trainerIdx: 0, wildSteps: 0, wildNeed: 4 } });
  expect(story.useFieldItem(db, rs, 'black-flute')).toMatchObject({ ok: true });
  expect(rs.stageProgress.wildNeed).toBe(2);
  expect(story.useFieldItem(db, rs, 'black-flute').ok).toBe(false);
  expect(story.useFieldItem(db, rs, 'white-flute').ok).toBe(true);
  expect(rs.stageProgress.wildNeed).toBe(6);
  expect(rs.bag).toMatchObject({ 'white-flute': 1, 'black-flute': 1 });
});

/* ---------------------------- eggs ---------------------------- */

test('알 유전: 변함없는돌은 성격을 늘, 빨간실은 개체값 다섯, 파워류는 그 능력을 물려준다', () => {
  const parent = (key, gender, heldItem, nature, iv) => mon(key, 40, { gender, heldItem, nature, ivs: { hp: iv, atk: iv, def: iv, spa: iv, spd: iv, spe: iv } });
  const eggs = (a, b, baby = '399') => Array.from({ length: 40 }, () => {
    const rs = region([mon('143', 50)]);
    rs.daycare = { slots: [{ mon: a, startLevel: 40 }, { mon: b, startLevel: 40 }], egg: { speciesKey: baby } };
    return collectDaycareEgg(db, rs).egg;
  });
  const pair = (x, y) => eggs(parent('399', 'F', x, 'adamant', 31), parent('399', 'M', y, 'timid', 31));
  expect(pair('everstone', null).every((e) => e.nature === 'adamant')).toBe(true);
  const nature = new Set(pair('everstone', 'everstone').map((e) => e.nature));
  expect([...nature].sort()).toEqual(['adamant', 'timid']);
  const passed = (e) => Object.values(e.ivs).filter((n) => n === 31).length;
  expect(Math.min(...pair('destiny-knot', null).map(passed))).toBeGreaterThanOrEqual(5);
  expect(Math.min(...pair(null, null).map(passed))).toBeGreaterThanOrEqual(3);
  const power = eggs(parent('399', 'F', 'power-anklet', 'hardy', 31), parent('399', 'M', null, 'hardy', 0));
  expect(power.every((e) => e.ivs.spe === 31)).toBe(true);
  const volt = eggs(parent('25', 'F', 'light-ball', 'hardy', 1), parent('25', 'M', null, 'hardy', 1), '172');
  expect(volt.every((e) => e.eggMoves.includes('volt-tackle'))).toBe(true);
});

test('유전기술: 부모 한쪽이 아는 알 기술과 둘 다 아는 레벨업 기술을 새끼가 알고 태어나고, 키우미집이 미리 알려 준다', () => {
  const know = (key, gender, moves) => ({ ...createMon(db, key, 50, {}), gender, moves: moves.map((slug) => ({ slug, pp: 5, maxPp: 5 })) });
  // 한카리아스(엄마)와 보만다(아빠): 역린은 아빠가, 메탈클로는 엄마가 안다. 깨물어부수기는 새끼의 알 기술이 아니다.
  const rs = { ...createEmptyRegionState('sinnoh'), party: [] };
  const lay = (a, b) => {
    rs.daycare = { slots: [{ mon: a, depositedLevel: 50 }, { mon: b, depositedLevel: 50 }], egg: null, stepCounter: 0 };
    const { compatibility, handedOn } = getDaycareStatus(db, rs);
    rs.daycare.egg = { speciesKey: compatibility.eggSpeciesKey };
    rs.party = [];
    const { egg } = collectDaycareEgg(db, rs);
    egg.eggStepsLeft = 1;
    rs.daycare.slots = [null, null];
    const [baby] = tickDaycareProgress(db, rs, null, 1).hatched;
    return { handedOn, baby, moves: baby.moves.map((m) => m.slug) };
  };
  const first = lay(know('445', 'f', ['metal-claw', 'slash', 'dig', 'surf']), know('373', 'm', ['outrage', 'crunch', 'slash', 'fly']));
  expect(first.baby.key).toBe('443');
  expect(first.handedOn.sort()).toEqual(['metal-claw', 'outrage', 'slash']);
  expect(first.moves).toEqual(expect.arrayContaining(['metal-claw', 'outrage', 'slash']));
  expect(first.moves.length).toBeLessThanOrEqual(4);
  expect(first.baby.moves.every((m) => m.pp > 0 && m.maxPp === db.moves[m.slug].pp)).toBe(true);
  // 메타몽과 있어도 이어진다. 아는 것이 없으면 아무것도 안 이어진다.
  expect(lay(know('445', 'm', ['outrage']), know('132', null, ['transform'])).moves).toContain('outrage');
  expect(lay(know('445', 'f', ['surf']), know('445', 'm', ['fly'])).handedOn).toEqual([]);
  // 적힌 기술은 모두 이 게임에 있는 기술이다.
  const lists = Object.values(db.pokedex.species).filter((s) => s.eggMoves);
  expect(lists.length).toBeGreaterThan(170);
  for (const s of lists) for (const slug of s.eggMoves) expect(db.moves[slug], `${s.nameKo} ${slug}`).toBeTruthy();
});

/* ---------------------------- tutors ---------------------------- */

test('조각 기술가르침: 세 곳의 목록과 값, 배우면 조각이 줄어든다', () => {
  const places = ['route_212', 'survival_area', 'snowpoint_city'];
  expect(places.map((p) => Object.keys(data.shardTutors[p]).length)).toEqual([12, 16, 8]);
  for (const p of places) {
    for (const [slug, price] of Object.entries(data.shardTutors[p])) {
      expect(Boolean(db.moves[slug]), slug).toBe(true);
      expect(Object.values(price).reduce((a, b) => a + b, 0), slug).toBe(8);
      expect(Object.values(db.pokedex.species).some((s) => s.ptTutor?.includes(slug)), slug).toBe(true);
    }
  }
  expect(data.shardTutors.route_212['icy-wind']).toEqual({ blue: 6, green: 2 });
  expect(B.shardTable(db, data, 'route_212').tutor['icy-wind']).toBeTruthy();
  // The café tutor's own moves can be paid in shards too, and keep their three other prices.
  const cafe = B.shardTable(db, data, 'survival_area').tutor;
  for (const [slug, offer] of Object.entries(data.tutor)) {
    expect(Boolean(cafe[slug]), slug).toBe(true);
    expect(offer).toMatchObject({ bp: expect.any(Number), scales: expect.any(Number), sphere: expect.any(Array) });
  }
});

test('윌마: 최고로 친한 드래곤타입만 용성군을 배운다', () => {
  const dragon = mon('445', 60, { happiness: 255, moves: [move('splash')] });
  expect(B.checkWilma(db, dragon).ok).toBe(true);
  expect(B.checkWilma(db, mon('445', 60, { happiness: 254 })).label).toContain('덜 친해요');
  expect(B.checkWilma(db, mon('143', 60, { happiness: 255 })).label).toBe('드래곤만 배워요');
  expect(B.teachWilma(db, dragon).ok).toBe(true);
  expect(dragon.moves.some((m) => m.slug === 'draco-meteor')).toBe(true);
  expect(B.checkWilma(db, dragon).ok).toBe(false);
  const meteor = turn({ use: 'draco-meteor', me: { key: '445' }, foe: { maxHp: 9999, hp: 9999 } });
  expect(meteor.battle.playerSide.stages.spa).toBe(-2);
});

test('더한 기술머신은 사고 가르칠 수 있다', () => {
  const cat = machineCatalog(db);
  for (const slug of ['focus-punch', 'focus-blast', 'poison-jab', 'dragon-pulse', 'stone-edge', 'calm-mind', 'skill-swap', 'recycle', 'gyro-ball', 'dark-pulse', 'overheat', 'trick-room', 'explosion', 'rock-polish', 'snowscape', 'dragon-claw']) {
    expect(cat.has(slug), slug).toBe(true);
    expect(Object.values(db.pokedex.species).some((s) => s.tmMoves?.includes(slug)), slug).toBe(true);
  }
});

test('도구 도감: 야생이 지닌 도구와 픽업이 얻는 곳에 나온다', () => {
  const lines = (slug) => itemSources(db, slug).join('\n');
  expect(lines('tiny-mushroom')).toContain('야생 파라스가 자주 지니고 있어요');
  expect(lines('light-ball')).toContain('야생 피카츄가 가끔 지니고 있어요');
  expect(lines('white-herb')).toContain('픽업');
  expect(lines('figy-berry')).toContain('B1F');
});

/* ---------------------------- screens ---------------------------- */

async function boot(page) {
  page.setDefaultTimeout(8000);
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
      store: { key: 'dc-game:pokemon:helditems-test', set() {} },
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

test('구애 도구: 묶인 기술을 못 쓰게 되면 갇히지 않고 발버둥이 나가고, 도구를 잃으면 풀린다', () => {
  const shut = {
    disable: (b) => Object.assign(b.playerSide.volatile, { disable: 4, disableMove: 'tackle' }),
    taunt: (b) => { b.playerSide.volatile.taunt = 3; },
    torment: (b) => Object.assign(b.playerSide.volatile, { torment: true, lastMove: 'tackle' }),
    pp0: (b) => { b.playerSide.team[0].moves[0].pp = 0; },
  };
  for (const heldItem of ['choice-band', 'choice-specs', 'choice-scarf']) {
    for (const [why, shutOut] of Object.entries(shut)) {
      const first = why === 'taunt' ? 'splash' : 'tackle';
      const { rs, battle } = turn({ me: { heldItem, moves: [move(first), move('earthquake')] }, foe: { level: 100 } });
      expect(battle.playerSide.volatile.choiceLock, why).toBe(first);
      expect(usableMoves(db, battle, 'player').map((m) => m.slug), why).toEqual([first]);
      expect(pickBlockReason(db, battle, 'player', 'earthquake')).toContain('구애');
      // Another move is refused, and costs nothing.
      expect(stepBattle(db, battle, { type: 'move', moveIdx: 1 }, rs)).toMatchObject({ turnCost: 0, events: [{ invalid: true }] });
      shutOut(battle);
      expect(usableMoves(db, battle, 'player'), `${heldItem} ${why}`).toEqual([]);
      expect(chooseSmartPlayerAction(db, battle, rs).type).toBe('move');
      const res = dice(0.5, () => stepBattle(db, battle, { type: 'move', moveIdx: 1 }, rs));
      expect(res.turnCost, `${heldItem} ${why}`).toBe(1);
      expect(res.events.map((e) => e.text || '').join('\n'), `${heldItem} ${why}`).toContain('발버둥');
      expect(battle.playerSide.volatile.choiceLock, 'Struggle holds nobody').toBe(first);
    }
  }
  const lost = turn({ me: { heldItem: 'choice-band', moves: [move('tackle'), move('earthquake')] }, reply: 'knock-off' });
  expect([lost.a.heldItem, lost.battle.playerSide.volatile.choiceLock]).toEqual([null, null]);
  expect(usableMoves(db, lost.battle, 'player')).toHaveLength(2);
});

test('이야기의 야생 포켓몬도 그 종이 지닌 도구를 들고 나오고, 스테이지가 정한 도구가 먼저다', () => {
  const met = (wildBoss) => story.makeWildBoss(db, { locationKo: '어딘가', wildBoss: { level: 70, ...wildBoss } }).heldItem;
  expect(met({ key: '250' })).toBe('sacred-ash');
  expect(met({ key: '250', heldItem: 'leftovers' })).toBe('leftovers');
  expect(dice(0.99, () => met({ key: '143' }))).toBe('leftovers');
});

test('화면: PP 업은 기술을 골라 쓰고, 다 올린 기술은 고를 수 없다', async ({ page }) => {
  const { errors, visit, region: now, fits } = await boot(page);
  await visit(ROAD, { bag: { 'pp-up': 4, 'pomeg-berry': 3, 'cheri-berry': 2, 'white-flute': 1, 'razz-berry': 1 } }, [['445', 60], ['143', 40]]);
  await page.evaluate(() => window.__pkDebug.openMenu('bag'));
  const bag = page.locator('.pk-modal');
  const pick = async (tab, slug) => {
    await bag.locator(`[data-pk-bag-tab="${tab}"]`).click();
    await bag.locator(`[data-pk-bag-peek="item:${slug}"]`).click();
  };
  await bag.locator('[data-pk-bag-tab="medicine"]').click();
  await fits('bag-ppup');
  await pick('medicine', 'pp-up');
  await bag.locator('[data-pk-bag-act="use"]').click();
  // A menu is placed for the size it opens in: open it again at every width.
  for (const width of [420, 390, 320, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await bag.locator('.pk-ptc').first().click();
    const rows = bag.locator('[data-pk-pp-up]');
    await expect(rows).toHaveCount(5);
    for (const row of await rows.all()) {
      const box = await row.boundingBox();
      expect(box.x >= 0 && box.x + box.width <= width && box.y >= 0 && box.y + box.height <= 800 && box.height >= 39.5, `${width} ${JSON.stringify(box)}`).toBe(true);
    }
    if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/bag-ppup-moves-${width}.png` });
    if (width !== 1280) await bag.locator('[data-pk-pp-up="cancel"]').click();
  }
  const before = (await now()).party[0].moves[0].maxPp;
  await bag.locator('[data-pk-pp-up="0"]').click();
  await expect.poll(async () => (await now()).party[0].moves[0].ppUps).toBe(1);
  expect((await now()).party[0].moves[0].maxPp).toBeGreaterThan(before);
  // Every use draws the bag anew with the same choice open; wait for the new one, or the click lands on a board that is about to go.
  const left = (n) => expect(bag.locator('[data-pk-bag-peek="item:pp-up"] .pk-bagx-count')).toHaveText(`×${n}`);
  await left(3);
  for (const n of [2, 3]) {
    await bag.locator('.pk-ptc').first().click();
    await bag.locator('[data-pk-pp-up="0"]').click();
    await expect.poll(async () => (await now()).party[0].moves[0].ppUps).toBe(n);
    await left(4 - n);
  }
  await bag.locator('.pk-ptc').first().click();
  await expect(bag.locator('[data-pk-pp-up="0"]')).toBeDisabled();
  await expect(bag.locator('[data-pk-pp-up="1"]')).toBeEnabled();
  expect((await now()).bag['pp-up']).toBe(1);
  expect(errors).toEqual([]);
});

test('화면: 노력치 열매와 재료 열매, 비드로는 가방에서 쓸 수 있는 만큼만 보인다', async ({ page }) => {
  const { errors, visit, region: now, fits } = await boot(page);
  await visit(ROAD, { bag: { 'pomeg-berry': 3, 'razz-berry': 1, 'occa-berry': 2, 'white-flute': 1 }, stageProgress: { dialogueIdx: 99, trainerIdx: 0, wildSteps: 0, wildNeed: 4 } }, [['445', 60], ['143', 40]]);
  await page.evaluate(() => window.__pkDebug.openMenu('bag'));
  const bag = page.locator('.pk-modal');
  await bag.locator('[data-pk-bag-tab="berries"]').click();
  await fits('bag-berries');
  await bag.locator('[data-pk-bag-peek="item:razz-berry"]').click();
  await expect(bag.locator('[data-pk-bag-act="give"]')).toBeVisible();
  await expect(bag.locator('[data-pk-bag-act="use"]')).toHaveCount(0);
  await bag.locator('[data-pk-bag-act="cancel"]').click();
  await bag.locator('[data-pk-bag-peek="item:pomeg-berry"]').click();
  await bag.locator('[data-pk-bag-act="use"]').click();
  await fits('bag-pomeg');
  await bag.locator('.pk-ptc').first().click();
  await expect.poll(async () => (await now()).bag['pomeg-berry']).toBe(2);
  expect(errors).toEqual([]);
});

test('화면: 212번도로 남쪽·선단시티 기술가르침 집과 윌마의 집', async ({ page }) => {
  const { errors, visit, region: now, fits } = await boot(page);
  const shards = { 'red-shard': 9, 'blue-shard': 9, 'yellow-shard': 9, 'green-shard': 9 };
  await visit('rt_route_212', { bag: shards }, [['448', 50], ['445', 60]]);
  await openPlace(page, 'shard_tutor_212');
  const modal = page.locator('.pk-modal');
  await expect(modal.locator('[data-bg-have="shard"]')).toContainText('빨강 9');
  await fits('tutor-212');
  await modal.locator('.pk-ptc').first().click();
  await expect(modal).toContainText('냉동펀치');
  await fits('tutor-212-moves');
  await visit('ch11_snowpoint_gym', { bag: shards }, [['448', 50], ['445', 60]]);
  await openPlace(page, 'shard_tutor_snowpoint');
  await expect(modal).toContainText('선단시티');
  await modal.locator('.pk-ptc').first().click();
  await fits('tutor-snowpoint');
  await visit('pg_survival_rival', { bag: shards, championCleared: true, currentFlyId: 'SURVIVAL_AREA' }, [['448', 50], ['445', 60]]);
  await openPlace(page, 'survival_tutor');
  await modal.locator('[data-bg-coin="shard"]').click();
  await modal.locator('.pk-ptc').first().click();
  await expect(modal.locator('[data-bg-have="shard"]')).toContainText('초록 9');
  await fits('tutor-survival');
  await visit('rt_route_210_north', { bag: {}, currentFlyId: null }, [['445', 60], ['143', 60]]);
  await page.evaluate(async () => {
    const save = window.__pkDebug.getState();
    save.regions.sinnoh.party[0].happiness = 255;
    await window.__pkDebug.setState(save);
  });
  await openPlace(page, 'wilma');
  await expect(modal).toContainText('윌마의 집');
  await expect(modal).toContainText('드래곤만 배워요');
  await fits('wilma');
  await modal.locator('.pk-ptc').first().click();
  await page.locator('[data-pk-modal]').last().getByRole('button').filter({ hasText: '물기' }).first().click();
  await expect.poll(async () => (await now()).party[0].moves.some((m) => m.slug === 'draco-meteor')).toBe(true);
  expect(errors).toEqual([]);
});

test('화면: 도감의 그 종과 도구 도감에 야생이 지닌 도구가 나온다', async ({ page }) => {
  const { errors, visit, fits } = await boot(page);
  await visit('ch02_jubilife', { pokedexSeen: ['25', '446'], pokedexCaught: ['25'] });
  await page.evaluate(() => window.__pkDebug.openMenu('pokedex'));
  const search = page.locator('.pk-dexx-win input[type="search"]');
  await search.fill('피카츄');
  await page.locator('[data-pk-dex-key="25"]').click();
  await expect(page.locator('[data-pk-dex-hold="oran-berry"]')).toContainText('자주 지니고 있어요');
  await expect(page.locator('[data-pk-dex-hold="light-ball"]')).toContainText('가끔 지니고 있어요');
  await fits('dex-hold', '[data-pk-dex-hold="light-ball"]');
  // Not caught yet: nothing told.
  await search.fill('먹고자');
  await page.locator('[data-pk-dex-key="446"]').click();
  await expect(page.locator('[data-pk-dex-hold]')).toHaveCount(0);
  await page.locator('[data-pk-dex-kind="item"]').click();
  await page.getByLabel('도구 검색').fill('전기구슬');
  await page.locator('[data-pk-dex-item="light-ball"]').click();
  await expect(page.locator('[data-pk-item-sources]')).toContainText('야생 피카츄');
  await fits('itemdex-hold');
  expect(errors).toEqual([]);
});

test('화면: 백화점 지하 1층에서 맛 열매를 판다', async ({ page }) => {
  const { errors, visit, region: now, fits } = await boot(page);
  await visit(db.story.stages.find((st) => db.world.towns.find((t) => t.facilities.includes('dept_store')).stageIds.includes(st.id)).id, { money: 10000 });
  await openPlace(page, 'dept_store');
  await page.locator('[data-pk-floor="B1F"]').click();
  await page.locator('[data-pk-fac-item="figy-berry"]').click();
  await fits('dept-b1f', '[data-pk-fac-buy="figy-berry"]');
  await page.locator('.pk-shopx-detail:visible [data-pk-fac-buy]').click();
  await expect.poll(async () => (await now()).bag['figy-berry']).toBe(1);
  expect(errors).toEqual([]);
});

/* ------------------------------------------------------------------ what the fifth generation holds: 17 gems, 7 things and 4 drives */

/** Two teams on a trainer's ground, ours first. `play(action)` → the turn with its text (`said`). */
function teams(party, foes) {
  const rs = region(party);
  const battle = createBattle(db, { kind: 'trainer', enemyTrainer: { titleKo: '반바지꼬마', nameKo: '용태', prizeMult: 1, party: [{ key: '143', level: 50 }] }, stageId: ROAD, regionState: rs, enemyTeam: foes });
  const [p, e] = [battle.playerSide, battle.enemySide];
  for (const m of p.team) m.stats.spe = 500;
  const play = (action = { type: 'move', moveIdx: 0 }, roll = 0.5) => dice(roll, () => {
    const res = stepBattle(db, battle, action, rs);
    return Object.assign(res, { said: res.events.map((x) => x.text || '').join('\n') });
  });
  return { rs, battle, p, e, play, intro: (battle.introEvents || []).map((x) => x.text || '').join('\n') };
}
const big = (slugs, more = {}) => mon('143', 50, { moves: [].concat(slugs).map((slug) => move(slug)), maxHp: 9999, hp: 9999, ...more });
const lostWith = (heldItem, use, more = {}) => turn({ me: { heldItem, ...more.me }, foe: { maxHp: 9999, hp: 9999, ...more.foe }, use, reply: more.reply || 'splash', roll: more.roll, before: more.before });

/** An attack of each type that nothing about Snorlax gets in the way of. */
const ATTACK = {
  fire: 'ember', water: 'water-gun', electric: 'thunder-shock', grass: 'vine-whip', ice: 'powder-snow', fighting: 'karate-chop', poison: 'poison-sting', ground: 'mud-shot', flying: 'gust', psychic: 'confusion',
  bug: 'bug-bite', rock: 'rock-throw', ghost: 'shadow-claw', dragon: 'dragon-breath', dark: 'bite', steel: 'metal-claw', normal: 'tackle',
};
const GEMS = Object.values(db.items).filter((i) => i.numbers?.gem_type);

test('주얼 17종: 그 타입의 첫 공격만 1.3배로 하고 없어지며, 배틀이 끝나도 돌아오지 않는다', () => {
  expect(GEMS.map((i) => i.numbers.gem_type).sort()).toEqual(Object.keys(ATTACK).sort());
  for (const { slug, nameKo, numbers } of GEMS) {
    const use = ATTACK[numbers.gem_type];
    expect(db.moves[use].type, slug).toBe(numbers.gem_type);
    const foe = numbers.gem_type === 'ghost' ? { key: '150' } : {}; // a Normal type lets no Ghost move through
    const [plain, gem] = [null, slug].map((held) => lostWith(held, use, { me: { level: 100 }, foe }));
    expect(gem.lost / plain.lost, slug).toBeGreaterThan(1.18);
    expect(gem.lost / plain.lost, slug).toBeLessThan(1.42);
    expect(gem.text, slug).toMatch(new RegExp(`${nameKo}[이가] ${db.moves[use].nameKo}의 위력을 강하게 했다!`));
    expect([gem.a.heldItem, 'gem' in gem.battle.playerSide.volatile], slug).toEqual([null, false]);
    const other = lostWith(slug, numbers.gem_type === 'normal' ? 'ember' : 'tackle');
    expect([other.a.heldItem, other.text.includes('위력을 강하게 했다')], slug).toEqual([slug, false]);
  }
  const won = teams([big('tackle', { heldItem: 'normal-gem' })], [big('splash', { hp: 1 })]);
  won.play();
  expect([won.battle.outcome, won.rs.party[0].heldItem]).toEqual(['win', null]);
});

test('주얼이 남는 때: 변화기, 빗나감, 막힘, 효과 없음, 정해진 피해, 일격필살, 매직룸', () => {
  const kept = (use, more = {}) => lostWith('normal-gem', use, more).a.heldItem;
  expect(kept('growl')).toBe('normal-gem');
  expect(kept('tackle', { foe: { ability: 'pressure' }, before: (b) => { b.enemySide.stages.eva = 6; }, roll: 0.9 })).toBe('normal-gem');
  expect(kept('tackle', { before: (b) => { b.playerSide.team[0].stats.spe = 1; }, reply: 'protect' })).toBe('normal-gem');
  expect(kept('tackle', { foe: { key: '92' } })).toBe('normal-gem');
  expect(kept('sonic-boom')).toBe('normal-gem');
  expect(kept('horn-drill', { roll: 0.01 })).toBe('normal-gem');
  const room = lostWith('normal-gem', 'tackle', { before: (b, a) => { b.magicRoomTurns = 3; a.magicRoom = true; } });
  expect([room.a.heldItem, room.lost]).toEqual(['normal-gem', lostWith(null, 'tackle').lost]);
  // Several hits share one gem, a Substitute uses it up, an empty hand makes Acrobatics strong in the same move, and Recycle finds it again.
  const twice = ['normal-gem', null].map((held) => lostWith(held, 'double-hit').lost);
  expect(twice[0] / twice[1]).toBeGreaterThan(1.2);
  expect(lostWith('normal-gem', 'tackle', { before: (b) => { b.enemySide.volatile.substituteHp = 500; } }).a.heldItem).toBe(null);
  const fly = [null, 'flying-gem', 'nugget'].map((held) => lostWith(held, 'acrobatics').lost);
  expect(fly[1] / fly[0]).toBeGreaterThan(1.25);
  expect(fly[1] / fly[2]).toBeGreaterThan(2.4);
  const again = teams([big(['tackle', 'recycle'], { heldItem: 'normal-gem' })], [big('splash')]);
  again.play();
  again.play({ type: 'move', moveIdx: 1 });
  expect(again.p.team[0].heldItem).toBe('normal-gem');
});

test('주얼을 내던지면 먼저 쓰이지 않고 그대로 던져진다', () => {
  const gem = lostWith('dark-gem', 'fling');
  expect(db.moves.fling.type).toBe('dark');
  expect(gem.lost).toBeGreaterThan(0);
  expect(gem.text).not.toContain('위력을 강하게 했다');
  expect([gem.a.heldItem, 'gem' in gem.battle.playerSide.volatile]).toEqual([null, false]);
  // Thrown, it is worth what any gem is: no 1.3 on top.
  expect(gem.lost).toBe(lostWith('normal-gem', 'fling').lost);
  expect(lostWith('dark-gem', 'bite').text).toContain('위력을 강하게 했다');
});

const HELD = {
  'air-balloon'() {
    const f = teams([big(['earthquake', 'tackle', 'sand-attack'])], [big('splash', { heldItem: 'air-balloon' })]);
    expect(JSON.stringify(f.battle)).toContain('풍선 때문에 떠 있다!');
    f.play();
    expect([f.e.team[0].hp, f.e.team[0].heldItem]).toEqual([9999, 'air-balloon']);
    expect(f.play({ type: 'move', moveIdx: 1 }).said).toContain('의 풍선이 터졌다!');
    const hp = f.e.team[0].hp;
    f.play();
    expect([f.e.team[0].hp < hp, f.e.team[0].heldItem]).toEqual([true, null]);
  },
  'red-card'() {
    const f = teams([big('tackle'), big('splash')], [big('splash', { heldItem: 'red-card' })]);
    const res = f.play();
    expect(res.said).toContain('레드카드를 잠만보에게 꺼내 들었다!');
    expect([f.p.activeIdx, f.e.team[0].heldItem, Boolean(f.battle.forcedSwitch)]).toEqual([1, null, false]); // dragged out, nobody is asked
    for (const over of [{ ability: 'suction-cups' }, { alone: true }]) {
      const g = teams([big('tackle', over.alone ? {} : over), ...(over.alone ? [] : [big('splash')])], [big('splash', { heldItem: 'red-card' })]);
      g.play();
      expect([g.p.activeIdx, g.e.team[0].heldItem]).toEqual([0, 'red-card']);
    }
  },
  'ring-target'() {
    const hit = (heldItem, use, key, ability = 'pressure') => lostWith(null, use, { foe: { key, heldItem, ability } }).lost;
    expect([hit(null, 'tackle', '92'), hit(null, 'earthquake', '18')]).toEqual([0, 0]);
    expect(hit('ring-target', 'tackle', '92')).toBeGreaterThan(0);
    expect(hit('ring-target', 'earthquake', '18')).toBeGreaterThan(0);
    expect(hit('ring-target', 'earthquake', '143', 'levitate')).toBe(0); // an ability is no type
  },
  'binding-band'() {
    const squeeze = (heldItem) => { const r = lostWith(heldItem, 'wrap', { foe: { maxHp: 960, hp: 960 } }); return r.events.filter((e) => e.type === 'damage' && e.side === 'enemy').at(-1).value; };
    expect([squeeze(null), squeeze('binding-band')]).toEqual([120, 160]);
  },
  'absorb-bulb'() { answers('absorb-bulb', 'water-gun', 'spa'); },
  'cell-battery'() { answers('cell-battery', 'thunder-shock', 'atk'); },
  'eject-button'() {
    const f = teams([big('splash', { heldItem: 'eject-button' }), big('splash')], [big('tackle')]);
    const res = f.play();
    expect(res.said).toContain('탈출버튼 때문에 돌아간다!');
    expect([Boolean(f.battle.forcedSwitch), f.p.team[0].heldItem, f.battle.turn]).toEqual([true, null, 1]);
    Object.assign(f.battle, JSON.parse(JSON.stringify(f.battle))); // a reload while the next one is being picked
    f.play({ type: 'switch', partyIdx: 1 });
    expect([f.battle.playerSide.activeIdx, f.battle.forcedSwitch, f.battle.turn]).toEqual([1, false, 2]);
    const foe = teams([big('tackle')], [big('splash', { heldItem: 'eject-button' }), big('splash')]);
    foe.play();
    expect([foe.e.activeIdx, foe.e.team[0].heldItem]).toEqual([1, null]);
    const alone = teams([big('tackle')], [big('splash', { heldItem: 'eject-button' })]);
    alone.play();
    expect(alone.e.team[0].heldItem).toBe('eject-button');
  },
};
function answers(slug, struckBy, stat) {
  const f = teams([big(['tackle', struckBy])], [big('splash', { heldItem: slug })]);
  f.play();
  expect([f.e.team[0].heldItem, f.e.stages[stat]]).toEqual([slug, 0]);
  expect(f.play({ type: 'move', moveIdx: 1 }).said).toMatch(new RegExp(`${db.items[slug].nameKo}[을를] 사용했다!`));
  expect([f.e.team[0].heldItem, f.e.stages[stat]]).toEqual([null, 1]);
  const top = teams([big(struckBy)], [big('splash', { heldItem: slug })]);
  top.e.stages[stat] = 6;
  top.play();
  expect(top.e.team[0].heldItem).toBe(slug);
}
for (const [slug, run] of Object.entries(HELD)) test(`5세대 지닌 도구 ${db.items[slug].nameKo}`, run);

test('카세트 4종: 테크노버스터의 타입을 바꾸고, 게노세크트가 아니면 모습은 그대로다. 새 배틀 도구가 하나도 빠지지 않았다', () => {
  const drives = Object.values(db.items).filter((i) => i.numbers?.techno_blast_type);
  expect(drives.map((i) => i.slug).sort()).toEqual(['burn-drive', 'chill-drive', 'douse-drive', 'shock-drive']);
  const weakTo = { water: '4', electric: '7', fire: '1', ice: '147' };
  for (const { slug, numbers } of drives) {
    const key = weakTo[numbers.techno_blast_type];
    const [plain, strong] = [null, slug].map((held) => lostWith(held, 'techno-blast', { me: { key: '649' }, foe: { key } }));
    expect([plain.text.includes('효과가 굉장했다'), strong.text.includes('효과가 굉장했다'), strong.a.heldItem], slug).toEqual([false, true, slug]);
  }
  // Whatever a battle looks at among the new things has had its turn above.
  const battle = Object.values(db.items).filter((i) => i.regionKo === '하나지방' && i.category.startsWith('지닌 물건') && i.slug !== 'pretty-wing').map((i) => i.slug);
  expect(battle.filter((slug) => !(slug in HELD) && !GEMS.some((g) => g.slug === slug) && !drives.some((d) => d.slug === slug))).toEqual([]);
});
