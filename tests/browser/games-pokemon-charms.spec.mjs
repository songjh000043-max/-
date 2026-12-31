/** 포켓러스, 병뚜껑(대단한 특훈), 둥근부적·빛나는부적과 호텔그랜드레이크의 게임 디렉터. */
import { test, expect } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { createBattle, stepBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import { dexSeen, shinyRolls } from '../../public/v2/games/pokemon/engine/charms.mjs';
import { DAYCARE_EGG_INTERVAL, getDaycareCompatibility, tickDaycareProgress } from '../../public/v2/games/pokemon/engine/daycare.mjs';
import { giftOffer } from '../../public/v2/games/pokemon/engine/gifts.mjs';
import { journeyGuide } from '../../public/v2/games/pokemon/engine/guide.mjs';
import { takeHoneyMon } from '../../public/v2/games/pokemon/engine/honey.mjs';
import { deptStock, itemSources } from '../../public/v2/games/pokemon/engine/item_sources.mjs';
import { peopleStamp, personState, showDex } from '../../public/v2/games/pokemon/engine/people.mjs';
import { calcStats, createMon, evolveMon, statNature, trainableStats } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import * as V from '../../public/v2/games/pokemon/engine/pokerus.mjs';
import { itemEffectKo } from '../../public/v2/games/pokemon/engine/region.mjs';
import { castLine } from '../../public/v2/games/pokemon/engine/resort.mjs';
import { createEmptyRegionState, normalizeRegionState, STAT_KEYS } from '../../public/v2/games/pokemon/engine/state.mjs';
import { advanceStage, buyFacilityItem, buyItem, evaluatePokedex, getStageProgressSummary, useFieldItem } from '../../public/v2/games/pokemon/engine/story.mjs';
import { drawWild } from '../../public/v2/games/pokemon/engine/wild.mjs';
import { expectNoOverflow, openJohto, takeGift } from './games-kit.mjs';

/** Opens a place of the board: a button of its own, or an entry of the group that holds it (`마을 시설`, `야외 활동`). */
async function openPlace(page, id) {
  const button = page.locator(`[data-pk-facility="${id}"], [data-pk-hub-holds~="${id}"]`).first();
  await button.click();
  if (await button.getAttribute('data-pk-hub-group')) await page.locator(`.pk-hub-menu [data-pk-facility="${id}"]`).click();
}

const ROOT = new URL('../../public/v2/games/pokemon/', import.meta.url);
const json = (name) => JSON.parse(readFileSync(new URL(`data/${name}.json`, ROOT)));
const db = Object.fromEntries(['pokedex', 'moves', 'items', 'abilities', 'rules', 'world', 'story'].map((k) => [k, json({ world: 'sinnoh_world', story: 'sinnoh_story' }[k] || k)]));
const species = db.pokedex.species;
const start = (extra = {}) => Object.assign(createEmptyRegionState('sinnoh'), { started: true, ...extra });
const mon = (key = '399', level = 30, extra = {}) => Object.assign(createMon(db, key, level, { shiny: false }), extra);
const DAY = 86400000;
/** Every chance of `fn` fixed at `roll`. */
const at = (roll, fn) => {
  const real = Math.random;
  Math.random = () => roll;
  try { return fn(); } finally { Math.random = real; }
};
/** An rng that hands out these numbers, then stays at the last. */
const rolls = (...list) => () => (list.length > 1 ? list.shift() : list[0]);
const director = db.world.people.find((p) => p.id === 'game_director');
const NATIONAL = Object.values(species).filter((sp) => sp.key === String(sp.dexId) && !sp.isMythical && !db.pokedex.otherRegionKo[sp.key]).map((sp) => sp.key);
const SINNOH = db.pokedex.sinnohOrder.map(String);

/* ------------------------------------------------------------------ 포켓러스 */

test('포켓러스: 배틀 뒤 256번에 한 번, 며칠 가는지는 병의 종류가 정한다', () => {
  expect(V.POKERUS_ODDS).toBe(1 / 256);
  const rs = start({ party: [mon(), mon('387')] });
  expect(V.catchPokerus(rs, () => 1 / 256)).toBe(null);
  expect(V.catchPokerus(rs, rolls(0.9 / 256, 0.9, 0.5, 0.5))).toBe(rs.party[1]);
  expect([V.hasPokerus(rs.party[0]), V.isContagious(rs.party[1])]).toEqual([false, true]);
  // Had it once: never again, nor an egg.
  const had = rs.party[1].pokerus;
  expect(V.catchPokerus(rs, rolls(0, 0.9, 0.1, 0.1))).toBe(null);
  expect(rs.party[1].pokerus).toBe(had);
  expect(V.catchPokerus(start({ party: [mon('399', 5, { isEgg: true })] }), () => 0)).toBe(null);
  // Every byte the original can make: a strain of 1 to 15 with (strain mod 4) + 1 days.
  const made = new Set();
  for (let low = 0; low < 7; low += 1) for (let high = 0; high < 32; high += 1) {
    const one = start({ party: [mon()] });
    V.catchPokerus(one, rolls(0, 0, low / 7 + 0.01, high / 32 + 0.001));
    made.add(one.party[0].pokerus);
  }
  for (const byte of made) expect((byte & 15) - 1, String(byte)).toBe((byte >> 4) % 4);
  expect(Math.max(...[...made].map((b) => b & 15))).toBe(4);
  expect(Math.min(...[...made].map((b) => b >> 4))).toBeGreaterThan(0);
});

test('포켓러스: 바로 옆 포켓몬에게 옮고, 자정마다 하루씩 줄고, 나은 뒤에는 다시 걸리지 않는다', () => {
  const sick = 0x43; // strain 4, three days left
  const rs = start({ party: [mon(), mon('387', 5, { pokerus: sick }), mon('390'), mon('393'), mon('396', 5, { pokerus: 0x10 })] });
  expect(V.spreadPokerus(rs, () => 0.5)).toEqual([]);
  expect(V.spreadPokerus(rs, () => 0)).toHaveLength(2);
  expect(rs.party.map((m) => m.pokerus || 0)).toEqual([sick, sick, sick, 0, 0x10]);
  V.spreadPokerus(rs, () => 0);
  expect(rs.party.map((m) => m.pokerus || 0)).toEqual([sick, sick, sick, sick, 0x10]);

  const noon = new Date(2026, 11, 25, 12).getTime();
  const boxed = mon('403', 5, { pokerus: sick });
  rs.boxes[0][0] = boxed;
  V.passPokerusDays(rs, noon); // the first look only starts the count
  V.passPokerusDays(rs, noon + DAY / 4);
  expect(rs.party[0].pokerus).toBe(sick);
  V.passPokerusDays(rs, noon + DAY);
  expect(rs.party[0].pokerus).toBe(0x42);
  V.passPokerusDays(rs, noon + 10 * DAY);
  expect(rs.party.map((m) => [m.pokerus, V.isContagious(m), V.isOverPokerus(m)])).toEqual([0x40, 0x40, 0x40, 0x40, 0x10].map((b) => [b, false, true]));
  expect(boxed.pokerus).toBe(sick); // in the PC the days stand still
  V.passPokerusDays(rs, noon + 10 * DAY);
  expect('pokerusDay' in rs).toBe(false);
  expect(V.spreadPokerus(rs, () => 0)).toEqual([]);

  const kept = normalizeRegionState(structuredClone(start({ party: [mon('399', 5, { pokerus: 0x42 }), mon('399', 5, { pokerus: 'x', hyper: ['atk', 'nope'] })] })));
  expect(kept.party.map((m) => [m.pokerus, m.hyper])).toEqual([[0x42, undefined], [undefined, ['atk']]]);
});

/** One wild battle won in a single blow; returns the EVs the first Pokémon got. */
function win(rs, { roll = 0.5, foe = '403', ...extra } = {}) {
  const battle = createBattle(db, { regionState: rs, wildMon: mon(foe, 2), ...extra });
  battle.enemySide.team[0].hp = 1;
  const before = { ...rs.party[0].evs };
  const res = at(roll, () => stepBattle(db, battle, { type: 'move', moveIdx: 0 }, rs));
  expect(res.outcome).toBe('win');
  return Object.fromEntries(STAT_KEYS.map((k) => [k, rs.party[0].evs[k] - (before[k] || 0)]).filter(([, n]) => n));
}
const fighter = (extra = {}) => mon('399', 60, { moves: [{ slug: 'swift', pp: 20, maxPp: 20 }], ...extra });

test('포켓러스: 걸린 동안에도 나은 뒤에도 배틀의 노력치가 두 배이고, 도구의 덤까지 두 배다', () => {
  const plain = win(start({ party: [fighter()] }));
  const [stat] = Object.keys(plain);
  const got = (extra) => win(start({ party: [fighter(extra)] }));
  const twice = Object.fromEntries(Object.entries(plain).map(([k, n]) => [k, n * 2]));
  expect(got({ pokerus: 0x43 })).toEqual(twice);
  expect(got({ pokerus: 0x40 })).toEqual(twice);
  expect(got({ heldItem: 'macho-brace' })[stat]).toBe(plain[stat] * 2);
  expect(got({ heldItem: 'macho-brace', pokerus: 0x40 })[stat]).toBe(plain[stat] * 4);
  const power = db.items['power-weight'].numbers;
  const hp = got({ heldItem: 'power-weight' })[power.ev_stat];
  expect(got({ heldItem: 'power-weight', pokerus: 0x40 })[power.ev_stat]).toBe(hp * 2);
  // Vitamins do not know of it.
  const rs = start({ party: [fighter({ pokerus: 0x40 })], bag: { protein: 1 } });
  useFieldItem(db, rs, 'protein', 0);
  expect(rs.party[0].evs.atk).toBe(10);
});

test('포켓러스: 배틀이 끝날 때 걸리고 옮는다. 시설 승부와 개발자 모드에서는 아니다. 알도 옮고, 진화해도 남는다', () => {
  const rs = start({ party: [fighter(), mon('387')] });
  win(rs, { roll: 0 });
  expect(rs.party.every(V.hasPokerus)).toBe(true);
  // Its days are counted from the first look at the clock after that.
  V.passPokerusDays(rs);
  expect(Number.isInteger(rs.pokerusDay)).toBe(true);
  for (const extra of [{ noGain: true }, { devMode: true }]) {
    const other = start({ party: [fighter()], devMode: Boolean(extra.devMode) });
    const battle = createBattle(db, { regionState: other, wildMon: mon('403', 2), ...extra });
    Object.assign(battle, extra);
    battle.enemySide.team[0].hp = 1;
    expect(at(0, () => stepBattle(db, battle, { type: 'move', moveIdx: 0 }, other)).outcome).toBe('win');
    expect(V.hasPokerus(other.party[0]), JSON.stringify(extra)).toBe(false);
  }
  const egg = { isEgg: true, uid: 'e', speciesKey: '399', eggStepsLeft: 1, ivs: {}, nature: 'hardy' };
  const nest = start({ party: [mon('387', 5, { pokerus: 0x32 }), egg] });
  V.spreadPokerus(nest, () => 0);
  tickDaycareProgress(db, nest, null, 1);
  expect([nest.party[1].isEgg, nest.party[1].pokerus]).toEqual([undefined, 0x32]);
  const grown = mon('396', 14, { pokerus: 0x32 });
  evolveMon(db, grown, '397');
  expect(grown.pokerus).toBe(0x32);
});

test('포켓러스: 간호순은 처음 한 번만 말한다', () => {
  const rs = start({ party: [mon()] });
  expect(V.nurseFindsPokerus(rs)).toBe(false);
  rs.party.push(mon('387', 5, { pokerus: 0x40 }));
  expect([V.nurseFindsPokerus(rs), V.nurseFindsPokerus(normalizeRegionState(structuredClone(rs)))]).toEqual([true, false]);
});

/* ------------------------------------------------------------------ 병뚜껑 */

test('병뚜껑: 챔피언이 된 뒤 장막 백화점에서 팔고, 어느 레벨에서나 쓴다', () => {
  const shelf = (rs) => deptStock(db, '4F', rs).filter((slug) => db.items[slug].bottleCap);
  expect(shelf(start())).toEqual([]);
  expect(shelf(start({ championCleared: true }))).toEqual(['bottle-cap', 'gold-bottle-cap']);
  expect([db.items['bottle-cap'].nameKo, db.items['bottle-cap'].buyPrice, db.items['gold-bottle-cap'].nameKo, db.items['gold-bottle-cap'].buyPrice]).toEqual(['은색병뚜껑', 20000, '금색병뚜껑', 60000]);
  const rich = start({ money: 100000 });
  for (const buy of [buyItem, buyFacilityItem]) expect(buy(db, rich, 'bottle-cap')).toEqual({ ok: false, reason: '챔피언이 되면 살 수 있어요.' });
  rich.championCleared = true;
  expect([buyFacilityItem(db, rich, 'gold-bottle-cap').ok, buyFacilityItem(db, rich, 'bottle-cap').ok, rich.money]).toEqual([true, true, 20000]);
  for (const slug of ['bottle-cap', 'gold-bottle-cap']) expect(itemSources(db, slug)).toEqual([`장막 백화점 4F · 챔피언이 된 뒤부터 · ${db.items[slug].buyPrice.toLocaleString('ko-KR')}원`, expect.stringMatching(/^포인트 상점에 가끔 나와요/)]);

  const born = { hp: 3, atk: 10, def: 31, spa: 0, spd: 5, spe: 7 };
  const small = createMon(db, '387', 5, { ivs: born, nature: 'adamant' });
  const rs = start({ party: [small], bag: { ...rich.bag } });
  const want = (ivs) => calcStats(species['387'], small.level, { ...born, ...ivs }, small.evs, statNature(small), db.rules);
  expect(useFieldItem(db, rs, 'bottle-cap', 0)).toMatchObject({ ok: false });
  expect(useFieldItem(db, rs, 'bottle-cap', 0, 'def')).toMatchObject({ ok: false }); // already perfect
  expect(rs.bag['bottle-cap']).toBe(1);
  expect(useFieldItem(db, rs, 'bottle-cap', 0, 'atk')).toEqual({ ok: true, msg: '대단한 특훈으로 모부기의 공격이 최고로 자라게 되었다!' });
  expect([small.hyper, small.ivs, small.stats, rs.bag['bottle-cap']]).toEqual([['atk'], born, want({ atk: 31 }), undefined]);
  expect(trainableStats(small)).toEqual(['hp', 'spa', 'spd', 'spe']);
  small.level = 60;
  expect(useFieldItem(db, rs, 'gold-bottle-cap', 0).ok).toBe(true);
  const all = Object.fromEntries(STAT_KEYS.map((k) => [k, 31]));
  expect([small.ivs, small.stats, small.maxHp]).toEqual([born, want(all), want(all).hp]);
  rs.bag['gold-bottle-cap'] = 1;
  expect(useFieldItem(db, rs, 'gold-bottle-cap', 0)).toMatchObject({ ok: false, msg: '모부기의 개체값은 이미 모두 최고예요.' });

  // It stays through a level, an evolution and a save; a baby only gets what its parent was born with.
  evolveMon(db, small, '388');
  expect(small.stats).toEqual(calcStats(species['388'], 60, all, small.evs, 'adamant', db.rules));
  expect(normalizeRegionState(structuredClone(rs)).party[0].hyper).toEqual(small.hyper);
  const nest = start({ party: [mon()] });
  const pair = [small, createMon(db, '132', 50, { ivs: born })];
  nest.daycare = { slots: pair.map((m) => ({ mon: m, depositedLevel: 60, depositedExp: 0, depositedAt: 0 })), egg: null, stepCounter: 0 };
  tickDaycareProgress(db, nest, null, DAYCARE_EGG_INTERVAL, { rng: () => 0.1 });
  for (const stat of nest.daycare.egg.inheritedIvs) expect(nest.daycare.egg.ivs[stat]).toBe(born[stat]);
});

/* ------------------------------------------------------------------ 부적 */

test('빛나는부적: 야생과 알에서 세 배, 선물·고정 만남과 부적이 없는 지방은 그대로', () => {
  const place = db.story.stages.find((s) => s.id === 'ch02_route_203') || db.story.stages.find((s) => s.encounters?.pool?.length && s.type === 'route');
  const kinds = {
    wild: (rs) => drawWild(db, place, rs).mon,
    pond: (rs) => castLine(db, rs),
    honey: (rs) => {
      const tree = db.world.honeyTrees[0].id;
      rs.honeyTrees = { trees: { [tree]: { status: 'shaking', appliedAt: 1, turnsLeft: 0, pendingSpecies: '415', pendingLevel: 10 } } };
      return takeHoneyMon(db, rs, tree, { now: 2 });
    },
    egg: (rs) => {
      rs.party.push({ isEgg: true, uid: 'e', speciesKey: '399', eggStepsLeft: 1, ivs: {}, nature: 'hardy' });
      return tickDaycareProgress(db, rs, null, 1).hatched[0];
    },
  };
  for (const [kind, make] of Object.entries(kinds)) {
    const shiny = (bag, n) => at(n / 4096, () => make(start({ party: [mon()], bag }))).shiny;
    expect([shiny({}, 0.9), shiny({}, 1), shiny({ 'shiny-charm': 1 }, 2.9), shiny({ 'shiny-charm': 1 }, 3)], kind).toEqual([true, false, true, false]);
  }
  expect(at(1 / 4096, () => createMon(db, '483', 70)).shiny).toBe(false);
  // Each region has a bag of its own.
  const save = { sinnoh: start({ bag: { 'shiny-charm': 1, 'oval-charm': 1 } }), johto: createEmptyRegionState('johto') };
  expect([shinyRolls(save.sinnoh), shinyRolls(save.johto)]).toEqual([3, 1]);
  for (const slug of ['shiny-charm', 'oval-charm']) {
    expect(db.items[slug]).toMatchObject({ pocket: 'key', buyPrice: 0 });
    expect(itemEffectKo(db, db.items[slug])).toContain('신오지방');
    expect(itemEffectKo(db, db.items[slug])).toContain('다른 지방에서는 효과가 없다');
  }
  for (const slug of ['shiny-charm', 'oval-charm', 'bottle-cap', 'gold-bottle-cap']) expect(existsSync(new URL(`assets/items/${slug}.png`, ROOT)), slug).toBe(true);
});

test('둥근부적: 키우미집에서 알이 발견될 확률이 20→40, 50→80, 70→88%', () => {
  const pair = (a, b, bag = {}) => {
    const rs = start({ bag });
    rs.daycare = { slots: [a, b].map((m) => ({ mon: m, depositedLevel: 5, depositedExp: 0, depositedAt: 0 })), egg: null, stepCounter: 0 };
    return getDaycareCompatibility(db, rs).chance;
  };
  const f = () => mon('399', 5, { gender: 'f' });
  const rows = [[f(), mon('403', 5, { gender: 'm' })], [f(), mon('399', 5, { gender: 'm' })], [f(), mon('399', 5, { gender: 'm', otId: 'other' })]];
  expect(rows.map(([a, b]) => [pair(a, b), pair(a, b, { 'oval-charm': 1 })])).toEqual([[0.2, 0.4], [0.5, 0.8], [0.7, 0.88]]);
  expect(pair(f(), f(), { 'oval-charm': 1 })).toBe(0);
});

test('게임 디렉터: 신오도감을 다 만나면 둥근부적, 전국도감을 다 만나면 빛나는부적', () => {
  expect([SINNOH.length, NATIONAL.length]).toEqual([210, 434]); // without the six legends of Kanto and Hoenn: nobody meets them in Sinnoh
  const state = (rs) => personState(rs, director, peopleStamp(), db);
  const rs = start({ party: [mon()], pokedexSeen: SINNOH.slice(1), pokedexCaught: [] });
  expect(state(rs)).toBe('wait');
  expect(showDex(db, rs, director)).toMatchObject({ items: [], lineKo: director.steps[0].waitKo, step: { dex: 'sinnoh', seen: 209, total: 210 } });
  // Rowan sends whoever has it full to the hotel, until the charm is there.
  rs.pokedexSeen.push(SINNOH[0]);
  expect(evaluatePokedex(db, rs)).toMatchObject({ complete: true });
  expect(evaluatePokedex(db, rs).commentKo).toContain('호텔그랜드레이크');
  expect(state(rs)).toBe('new');
  expect(showDex(db, rs, director)).toMatchObject({ items: [{ slug: 'oval-charm', qty: 1 }], lineKo: director.steps[0].lineKo, step: { dex: 'national', total: 434 } });
  expect(evaluatePokedex(db, rs).commentKo).not.toContain('호텔');
  expect([state(rs), rs.bag]).toEqual(['wait', { 'oval-charm': 1 }]);
  expect(showDex(db, rs, director).items).toEqual([]);
  rs.pokedexSeen = [...new Set([...SINNOH, ...NATIONAL])];
  expect(dexSeen(db, rs, 'national')).toEqual({ seen: 434, total: 434, full: true });
  expect(dexSeen(db, { pokedexSeen: [...rs.pokedexSeen.slice(1), '144', '377'] }, 'national')).toEqual({ seen: 433, total: 434, full: false }); // they do not stand in for another
  expect(showDex(db, rs, director)).toMatchObject({ items: [{ slug: 'shiny-charm', qty: 1 }], step: null });
  expect([state(rs), showDex(db, rs, director).lineKo]).toEqual(['done', director.afterKo]);
  // Both at once for whoever comes late.
  const late = start({ party: [mon()], pokedexSeen: [...rs.pokedexSeen] });
  expect(showDex(db, late, director).items.map((i) => i.slug)).toEqual(['oval-charm', 'shiny-charm']);
  expect(itemSources(db, 'oval-charm')).toEqual(['213번도로 호텔그랜드레이크의 게임 디렉터에게 신오도감의 포켓몬을 만난 도감을 보여 주면 줘요']);
  expect(itemSources(db, 'shiny-charm').join()).toContain('환상의 포켓몬을 뺀');
});

test('도감 자료가 없는 지방의 빈 도감은 완성이 아니다', () => {
  const bare = { ...db, region: { id: 'hoenn', nameKo: '호연지방', dexId: 'hoenn' }, pokedex: { ...db.pokedex, species: {}, dexes: {} } };
  for (const which of ['region', 'national']) expect(dexSeen(bare, start(), which), which).toEqual({ seen: 0, total: 0, full: false });
  expect(dexSeen(db, start({ pokedexSeen: SINNOH }), 'region').full).toBe(true);
});

test('공용 코드에 한 지방의 장소와 파일 이름이 박혀 있지 않다: 레드 뒤의 선물, 포켓슬론 자료', () => {
  const code = (name) => readFileSync(new URL(name, ROOT), 'utf8');
  expect(code('engine/gifts.mjs')).not.toMatch(/은빛산|레드를/);
  expect(code('ui/pokeathlon.mjs')).not.toMatch(/johto_|성도/);
  // The one who hands over a Pokémon for each win says what to do for the next; without words of its own nothing is said.
  const gifts = json('johto_world').gifts.filter((g) => g.redWins === 'each');
  expect(gifts.map((g) => g.waitKo)).toEqual(Array(3).fill('은빛산 정상의 레드를 한 번 더 이기면 또 한 마리를 받을 수 있어요.'));
  const johto = { ...db, region: { id: 'johto', nameKo: '성도지방' } };
  const rs = start({ completedStages: ['jpg_red'], giftsClaimed: [gifts[0].id] });
  expect(giftOffer(johto, { gifts }, rs, 'oak_starter')).toMatchObject({ open: [], waitKo: gifts[1].waitKo });
  expect(giftOffer(johto, { gifts: gifts.map(({ waitKo, ...g }) => g) }, rs, 'oak_starter')).toMatchObject({ open: [], waitKo: '' });
});

test('오박사가 도감을 바꿔 주며 호텔 이야기를 하고, 다 채우면 가이드가 그리로 보낸다', () => {
  const { stages } = db.story;
  const lab = stages.find((s) => s.id === 'pg_rowan_lab');
  expect(lab.dialogues.at(-1)).toMatchObject({ speaker: 'oak' });
  expect(lab.dialogues.at(-1).text).toContain('213번도로 호텔그랜드레이크');
  const done = [];
  for (let s = stages[0]; s; s = stages.find((x) => x.id === s.nextStageId)) done.push(s.id);
  const rs = start({ party: [mon()], completedStages: done, championCleared: true, stageId: 'pg_fight_area', stageProgress: { dialogueIdx: 100, afterDialogueIdx: 100, wildSteps: 100, wildWins: 100, trainerIdx: 100, bossDone: true, rivalDone: true } });
  const line = () => journeyGuide(db, rs, getStageProgressSummary(db, rs));
  expect(line()).not.toContain('호텔');
  rs.pokedexSeen = [...SINNOH];
  expect(line()).toContain('213번도로 호텔그랜드레이크로 가서 게임 디렉터에게 도감을 보여 주세요');
  // A save still standing in the scene it had heard to its end gets the new line, and nothing a second time.
  const old = start({ party: [mon()], completedStages: done.filter((id) => id !== 'pg_fight_area'), championCleared: true, stageId: 'pg_rowan_lab', stageProgress: { dialogueIdx: lab.dialogues.length - 1, rewardClaimed: true }, bag: { 'poke-radar': 1 } });
  old.party.push(mon('387'));
  expect(getStageProgressSummary(db, old)).toMatchObject({ phase: 'dialogue', current: lab.dialogues.length - 1 });
  advanceStage(db, old, null, { world: db.world });
  if (old.stageId === 'pg_rowan_lab') advanceStage(db, old, null, { world: db.world });
  expect([old.bag, old.party.length, old.completedStages.filter((id) => id === 'pg_rowan_lab').length]).toEqual([{ 'poke-radar': 1 }, 2, 1]);
  expect(getStageProgressSummary(db, old).phase).not.toBe('dialogue');
});

/* ------------------------------------------------------------------ 화면 */

const HUB = { dialogueIdx: 100, afterDialogueIdx: 100, wildSteps: 100, wildWins: 100, trainerIdx: 100, bossDone: true, rivalDone: true };
async function open(page, [width, height]) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewportSize({ width, height });
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async () => {
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), { store: { key: 'dc-game:pokemon:charms', set() {} }, points: { balance: () => 50, spend: () => true } });
  });
  /** Everything up to the Battle Zone behind the player, standing at `stageId` with this party. */
  const visit = (stageId, party, extra = {}) => page.evaluate(async (o) => {
    const d = window.__pkDebug;
    const { createEmptySave } = await import('/v2/games/pokemon/engine/state.mjs');
    const { createMon: make, calcStats: stats } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const all = d.getDb().story.stages;
    const by = Object.fromEntries(all.map((s) => [s.id, s]));
    const done = [];
    for (let s = all[0]; s && s.id !== 'pg_fight_area'; s = by[s.nextStageId]) done.push(s.id);
    const next = createEmptySave();
    next.currentRegion = 'sinnoh';
    Object.assign(next.regions.sinnoh, {
      started: true, playerName: '빛나', playerGender: 'female', starterKey: '387', starterSlug: 'turtwig', championCleared: true, completedStages: done, stageId: o.stageId, stageProgress: o.HUB, bag: {},
      hms: done.map((id) => by[id].unlockHm).filter(Boolean),
      party: o.party.map(([key, lv, x = {}]) => {
        const m = Object.assign(make(d.getDb(), key, lv, { shiny: false, nature: 'hardy', ...(x.ivs && { ivs: x.ivs }) }), x);
        return x.hp ? m : Object.assign(m, { stats: stats(d.getDb().pokedex.species[key], lv, m.ivs, m.evs, 'hardy', d.getDb().rules) });
      }),
    }, o.extra);
    await d.setState(next);
  }, { stageId, party, extra, HUB });
  /** Nothing cut off, nothing past the sides of the window at the front. */
  const fits = async (name) => {
    expect(await page.evaluate(() => {
      const root = [...document.querySelectorAll('.pk-pkd-layer, .pk-modal')].filter((n) => n.getBoundingClientRect().width).at(-1);
      const box = root.getBoundingClientRect();
      const bad = document.documentElement.scrollWidth > innerWidth || box.top < 0 || box.bottom > innerHeight + 1 ? ['page'] : [];
      for (const n of root.querySelectorAll('*:not(.pk-px)')) { // a sprite's own see-through margin may hang over
        const r = n.getBoundingClientRect();
        if (r.width && (r.right > box.right + 1 || r.left < box.left - 1)) bad.push(`${n.className} "${n.textContent.trim().slice(0, 14)}"`);
      }
      return bad;
    }), name).toEqual([]);
    if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/charms-${name}-${width}.png` });
  };
  return { errors, visit, fits, rs: () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh) };
}
/** The bag's words about an item are all in sight. */
const whole = (page) => page.locator('.pk-bagx-detail-body').evaluate((n) => n.scrollHeight <= n.clientHeight + 1);
async function detail(page, idx) {
  for (let i = 0; i < 4 && await page.locator('.pk-modal').first().isVisible(); i += 1) await page.keyboard.press('Escape');
  await page.evaluate(() => window.__pkDebug.openMenu('party'));
  await page.locator('[data-pk-modal="party"] .pk-party-card').nth(idx).click();
  await page.locator('[data-pk-party-detail]').click();
  await expect(page.locator('.pk-pkd-layer')).toBeVisible();
  return page.locator('.pk-pkd-layer');
}

for (const size of [[1280, 800], [390, 800]]) {
  test(`화면: 호텔의 게임 디렉터가 도감을 보고 부적을 준다 (${size[0]})`, async ({ page }) => {
    const g = await open(page, size);
    const meet = async () => {
      await page.locator('[data-pk-facility="people"]').click();
      await page.locator('[data-pk-destination="game_director"]').click();
    };
    await g.visit('ch07_route_214_213', [['387', 30]], { pokedexSeen: SINNOH.slice(3), pokedexCaught: [] });
    await meet();
    await expect(page.locator('[data-pk-people="dex-sinnoh"]')).toContainText('207 / 210');
    await g.fits('director-wait');
    await page.keyboard.press('Escape');

    await g.visit('ch07_route_214_213', [['387', 30]], { pokedexSeen: SINNOH, pokedexCaught: [] });
    await page.locator('[data-pk-facility="people"]').click();
    await g.fits('people-list');
    await page.locator('[data-pk-destination="game_director"]').click();
    await takeGift(page);
    await expect(page.locator('[data-pk-people="items"]')).toContainText('둥근부적');
    await expect(page.locator('[data-pk-people="dex-national"]')).toContainText('/ 434');
    await g.fits('director-oval');
    expect((await g.rs()).bag['oval-charm']).toBe(1);
    await page.keyboard.press('Escape');

    await g.visit('ch07_route_214_213', [['387', 30]], { pokedexSeen: [...new Set([...SINNOH, ...NATIONAL])], pokedexCaught: [], bag: { 'oval-charm': 1 } });
    await meet();
    await takeGift(page);
    await expect(page.locator('[data-pk-people="items"]')).toContainText('빛나는부적');
    await g.fits('director-shiny');
    expect((await g.rs()).bag).toMatchObject({ 'oval-charm': 1, 'shiny-charm': 1 });
    await page.keyboard.press('Escape');
    await page.evaluate(() => window.__pkDebug.openMenu('bag'));
    await page.locator('[data-pk-bag-tab="key"]').click();
    await page.locator('[data-pk-bag-peek="item:shiny-charm"]').click();
    await g.fits('bag-charm');
    expect(await whole(page)).toBe(true);
    expect(g.errors).toEqual([]);
  });

  test(`화면: 백화점의 병뚜껑으로 능력 하나를, 또 모두를 특훈한다 (${size[0]})`, async ({ page }) => {
    const g = await open(page, size);
    const ivs = { hp: 3, atk: 10, def: 31, spa: 0, spd: 5, spe: 7 };
    const shelf = async () => {
      await openPlace(page, 'dept_store');
      await page.locator('[data-pk-floor="4F"]').click();
    };
    await g.visit('ch06_veilstone_gym', [['387', 12, { ivs }]], { championCleared: false, money: 90000 });
    await shelf();
    await expect(page.locator('[data-pk-fac-item="fresh-start-mochi"]')).toBeVisible();
    await expect(page.locator('[data-pk-fac-item="bottle-cap"]')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await g.visit('ch06_veilstone_gym', [['387', 12, { ivs }]], { money: 90000 });
    await shelf();
    for (const slug of ['bottle-cap', 'gold-bottle-cap']) {
      await page.locator(`[data-pk-fac-item="${slug}"]`).click();
      await g.fits(`dept-${slug}`);
      await page.locator(`[data-pk-fac-buy="${slug}"]`).click();
      await expect.poll(async () => (await g.rs()).bag[slug]).toBe(1);
    }
    expect((await g.rs()).money).toBe(10000);
    await page.keyboard.press('Escape');

    const bag = page.locator('[data-pk-modal="bag"]');
    const use = async (slug) => {
      await page.evaluate(() => window.__pkDebug.openMenu('bag'));
      await bag.locator(`[data-pk-bag-peek="item:${slug}"]`).click();
      await bag.getByRole('button', { name: '사용한다' }).click();
    };
    await page.evaluate(() => window.__pkDebug.openMenu('bag'));
    await bag.locator('[data-pk-bag-peek="item:gold-bottle-cap"]').click();
    expect(await whole(page)).toBe(true);
    await page.keyboard.press('Escape');
    await use('bottle-cap');
    await g.fits('bag-target');
    await bag.locator('.pk-target-card').first().click();
    await expect(bag.locator('[data-pk-cap="def"]')).toBeDisabled();
    await g.fits('bag-stats');
    await bag.locator('[data-pk-cap="spe"]').click();
    await expect.poll(async () => (await g.rs()).party[0].hyper).toEqual(['spe']);
    let layer = await detail(page, 0);
    await expect(layer.locator('[data-pk-hyper]')).toHaveCount(1);
    await expect(layer.locator('[data-pk-iv="spe"]')).toHaveText('31');
    await expect(layer.locator('[data-pk-iv="atk"]')).toHaveText('10');
    await g.fits('detail-one');
    for (let i = 0; i < 4 && await page.locator('.pk-modal').first().isVisible(); i += 1) await page.keyboard.press('Escape');
    await use('gold-bottle-cap');
    await bag.locator('.pk-target-card').first().click();
    await expect.poll(async () => (await g.rs()).party[0].hyper).toEqual(['hp', 'atk', 'spa', 'spd', 'spe']);
    layer = await detail(page, 0);
    await expect(layer.locator('[data-pk-hyper]')).toHaveCount(5);
    await layer.locator('[data-pk-hyper="spe"]').scrollIntoViewIfNeeded();
    await g.fits('detail-all');
    expect(g.errors).toEqual([]);
  });

  test(`화면: 포켓러스를 간호순이 알아보고, 상세 보기에 나온다 (${size[0]})`, async ({ page }) => {
    const g = await open(page, size);
    await g.visit('ch02_jubilife', [['387', 20, { hp: 5, pokerus: 0x43 }], ['399', 20, { pokerus: 0x40 }], ['403', 20, { hp: 3 }]]);
    const center = page.locator('[data-pk-facility="center"]');
    await center.click();
    await page.locator('[data-pk-action="center-heal"]').click();
    await expect(page.locator('.pk-center-line')).toContainText('포켓러스에 걸린 포켓몬이 있네요');
    await g.fits('nurse');
    let layer = await detail(page, 0);
    await expect(layer.locator('[data-pk-status="pkrs"]')).toHaveText('포켓러스');
    await g.fits('detail-sick');
    layer = await detail(page, 1);
    await expect(layer.locator('.is-pokerus')).toBeVisible();
    await expect(layer.locator('[data-pk-status="pkrs"]')).toHaveCount(0);
    await g.fits('detail-over');
    layer = await detail(page, 2);
    await expect(layer.locator('.is-pokerus, [data-pk-status="pkrs"]')).toHaveCount(0);
    expect(g.errors).toEqual([]);
  });
}

for (const [id, stageId] of [['johto', 'jh04_goldenrod_city'], ['kanto', 'kt07_celadon_city']]) {
  test(`빛나는부적의 얻는 방법(${id}): 다른 지방 포켓몬까지 필요하다고 말하고, 390·320px에서 넘치지 않는다`, async ({ page }) => {
    const { errors, at: stand } = await openJohto(page, { key: 'dc-game:pokemon:charm-text' });
    await stand(stageId, {}, id);
    await page.evaluate(() => window.__pkDebug.openMenu('pokedex'));
    await page.locator('[data-pk-dex-kind="item"]').click();
    await page.getByLabel('도구 검색').fill('빛나는부적');
    await page.locator('[data-pk-dex-item="shiny-charm"]').click();
    const sources = page.locator('[data-pk-item-sources="shiny-charm"]');
    await expect(sources).toContainText('환상의 포켓몬을 뺀, 전국도감의 포켓몬 모두를 만난 도감을 보여 주면 줘요 · 전국 PC로 다른 지방 포켓몬도 데려와야 해요');
    for (const [width, height] of [[390, 844], [320, 640]]) {
      await page.setViewportSize({ width, height });
      await sources.scrollIntoViewIfNeeded();
      await expectNoOverflow(page);
      const wide = await sources.evaluate((n) => [n, ...n.querySelectorAll('*')].filter((x) => x.scrollWidth > x.clientWidth + 1 || x.getBoundingClientRect().right > innerWidth + 0.5).length);
      expect(wide, String(width)).toBe(0);
      if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/shiny-charm-${id}-${width}.png` });
    }
    expect(errors).toEqual([]);
  });
}

test('빛나는부적의 얻는 방법: 첫 지방의 글은 그 지방 이름 그대로다', () => {
  expect(itemSources(db, 'shiny-charm').join()).toContain('환상의 포켓몬을 뺀, 신오에서 만날 수 있는 모두를 만난 도감을 보여 주면 줘요');
  expect(itemSources(db, 'shiny-charm').join()).not.toContain('전국 PC');
});
