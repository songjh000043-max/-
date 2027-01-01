/** Unova, Wave 2-A: 97 pairs of doors and six ways over the sea, the sky and the rails, the chain walked on both sides of the story, and four seasons. */
import { test, expect } from '@playwright/test';
import { setSeason, SEASONS } from '../../public/v2/games/pokemon/engine/clock.mjs';
import { countFinds, inReach, pickUpPassed } from '../../public/v2/games/pokemon/engine/finds.mjs';
import { hollowNow, hollowsAt, searchHollow, takeHollow } from '../../public/v2/games/pokemon/engine/hollow.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { seasonNow } from '../../public/v2/games/pokemon/engine/region.mjs';
import unovaRules from '../../public/v2/games/pokemon/engine/region_unova.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import { drawWild, wildIntroKo } from '../../public/v2/games/pokemon/engine/wild.mjs';
import { createSeasonsFeature } from '../../public/v2/games/pokemon/ui/seasons.mjs';
import { gameData, othersOf } from './games-kit.mjs';

const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items'].map((name) => [name, gameData(name)]));
const dbOf = (id) => ({
  ...shared, region: gameData('regions').find((r) => r.id === id), rules: { ...gameData('rules'), ...gameData(`${id}_rules`) },
  story: gameData(`${id}_story`), world: gameData(`${id}_world`),
});
const db = dbOf('unova');
const { world } = db;
const map = gameData('unova_map_info');
const LEAGUE = db.region.leagueStageIds;
const stage = (id) => story.getStage(db, id);
// The very first room leads straight on; the story (Wave 2-B) says so once its lines are in.
db.story.stages[0].moveOn = true;
const chain = [];
for (let s = db.story.stages[0]; s; s = stage(s.nextStageId)) chain.push(s.id);
const HUB = { dialogueIdx: 999, afterDialogueIdx: 999, trainerIdx: 999, bossDone: true, rivalDone: true, wildBossDone: true };
const sync = (rs) => Object.assign(rs, {
  hms: rs.completedStages.map((x) => stage(x).unlockHm).filter(Boolean),
  badges: rs.completedStages.map((x) => db.rules.badges.find((b) => b.index === stage(x).unlockBadge)?.id).filter(Boolean),
  championCleared: rs.completedStages.includes(LEAGUE.at(-1)),
});
const save = (done, over = {}) => Object.assign(sync(normalizeRegionState({
  ...createEmptyRegionState('unova'), started: true, starterKey: '495', starterSlug: 'snivy', party: [createMon(db, '495', 60)],
  completedStages: [...done], stageId: done.at(-1), stageProgress: { ...HUB }, variant: over.variant || null,
}, 'unova')), over);
const rows = Object.entries(world.gates).flatMap(([from, list]) => list.map((g) => ({ from, ...g })));
const places = Object.keys(world.gates).filter((id) => !world.sceneOf[id]);

test.afterEach(() => setSeason(null));

/* ------------------------------------------------------------------ doors */

test('하나: 93곳이 게이트 97쌍으로 이어지고, 어느 문이나 돌아오는 문이 있다', () => {
  const ids = new Set(db.story.stages.map((s) => s.id));
  const roads = rows.filter((g) => !['story', 'ferry'].includes(g.kind));
  const pairs = new Set(roads.map((g) => [g.from, g.to].sort().join(' ')));
  expect([places.length, Object.keys(world.sceneOf).length, db.story.stages.length, chain.length, roads.length, pairs.size]).toEqual([93, 94, 187, 105, 194, 97]);
  for (const g of rows) {
    const at = `${g.from}→${g.to}`;
    const { requireStageCleared, requireItem, hmPath, requireHm, requireRule, lockReasonKo } = g.unlock || {};
    for (const id of [g.from, g.to, g.after, g.until, requireStageCleared].flat().filter(Boolean)) expect(ids.has(id), `${at}: ${id}`).toBe(true);
    expect(requireItem, at).toBe(undefined);
    if (hmPath || requireHm) expect(world.hmPaths[hmPath]?.hm, at).toBe(requireHm);
    if (requireStageCleared || requireRule) expect(lockReasonKo, at).toBeTruthy();
  }
  const seen = new Set([chain[0]]);
  for (const id of seen) for (const g of [...(world.gates[id] || []), { to: LEAGUE.includes(id) || stage(id).moveOn ? stage(id).nextStageId : null }]) if (g.to) seen.add(g.to);
  expect([...ids].filter((id) => !seen.has(id))).toEqual([]);
  const mapIds = new Set([...map.places, ...map.terrain].map((e) => e.id));
  expect(db.story.stages.filter((s) => !mapIds.has(world.stageToMapId[s.id])).map((s) => s.id)).toEqual([]);
});

test('하나: 배·열차·화물기 여섯 편은 두 쪽에서 다 타고, 열리기 전에는 까닭을 말한다', () => {
  const { lines } = world.ferries;
  expect(lines.map((l) => `${l.ride} ${l.links.join()}`)).toHaveLength(6);
  for (const line of lines) {
    const ports = line.ports.map((p) => p.at);
    for (const [a, b] of line.links) {
      expect(ports, line.id).toEqual(expect.arrayContaining([a, b]));
      for (const [from, to] of [[a, b], [b, a]]) {
        expect(rows.filter((g) => g.kind === 'ferry' && g.from === from && g.to === to), `${from}→${to}`).toHaveLength(1);
        const need = line.unlock?.requireStageCleared;
        const door = (done) => story.getStageGates(db, world, save(done), from).find((g) => g.to === to);
        if (need) expect(door(chain.slice(0, 1)), `${from}→${to}`).toMatchObject({ unlocked: false, lockReasonKo: line.unlock.lockReasonKo });
        expect(door(db.story.stages.map((s) => s.id))?.unlocked, `${from}→${to}`).toBe(true);
      }
    }
  }
});

for (const variant of [null, 'black2', 'white2']) {
  test(`하나(${variant ?? '묻기 전'}): 안내만 따라가면 첫 장면에서 마지막 장면까지 막히지 않는다`, () => {
    const rs = save(chain.slice(0, 1), { variant });
    let steps = 0;
    for (; steps < 900 && !rs.completedStages.includes(chain.at(-1)); steps += 1) {
      const here = stage(rs.stageId);
      let to = here.nextStageId;
      if (!(here.moveOn || (LEAGUE.includes(here.id) && here.id !== LEAGUE.at(-1)))) {
        const hop = story.nextStoryHop(db, world, rs);
        to = hop?.gate.to;
        expect(story.getStageGates(db, world, rs).find((g) => g.to === to)?.unlocked, `${rs.stageId} → ${to} (${hop?.goal.id})`).toBe(true);
        expect(story.travelThroughGate(db, world, rs, to).ok, `${rs.stageId} → ${to}`).toBe(true);
      }
      Object.assign(rs, { stageId: to, stageProgress: { ...HUB } });
      if (!rs.completedStages.includes(to)) { rs.completedStages.push(to); sync(rs); }
    }
    expect(chain.filter((id) => !rs.completedStages.includes(id))).toEqual([]);
    expect(steps).toBeLessThan(600);
  });
}

test('하나: 두 도시는 그 갈래의 열쇠를 받기 전에는 닫혀 있다', () => {
  const all = db.story.stages.map((s) => s.id);
  const door = (to, keys) => story.getStageGates(db, world, save(all, { unova: { ...createEmptyRegionState('unova').unova, keys } }), 'un_rt014').find((g) => g.to === to)?.unlocked;
  const [black, white] = ['un_tw_black_city', 'un_tw_white_forest'];
  // Somebody who has been there is never shut out again, so the city itself must not have been visited.
  const fresh = (to, keys) => {
    const rs = save(all.filter((id) => id !== to && world.sceneOf[id] !== to), { unova: { ...createEmptyRegionState('unova').unova, keys } });
    return story.getStageGates(db, world, rs, 'un_rt014').find((g) => g.to === to)?.unlocked;
  };
  expect([fresh(black, { blackCity: false, whiteForest: true }), fresh(black, { blackCity: true }), fresh(white, { blackCity: true, whiteForest: false }), fresh(white, { whiteForest: true })])
    .toEqual([false, true, false, true]);
  expect(door(black, { blackCity: true })).toBe(true);
});

/* ------------------------------------------------------------------ seasons */

test('하나의 계절: 어느 달에도 계절이 있고, 타운맵에서 고른 계절이 달력보다 먼저다. 다른 지방에는 없다', () => {
  const rs = save(chain.slice(0, 1));
  expect(SEASONS).toContain(seasonNow(db, rs));
  for (const season of SEASONS) {
    setSeason(season);
    expect(seasonNow(db, rs)).toBe(season);
  }
  setSeason(null);
  for (const picked of SEASONS) expect(seasonNow(db, { ...rs, unova: { ...rs.unova, seasonOverride: picked } })).toBe(picked);
  setSeason('winter');
  expect(seasonNow(db, { ...rs, unova: { ...rs.unova, seasonOverride: 'summer' } })).toBe('winter'); // the clock of a test beats the pick
  for (const id of othersOf('unova')) expect(seasonNow(dbOf(id), { unova: { seasonOverride: 'summer' } }), id).toBe(null);
  setSeason(null);
  expect(normalizeRegionState({ ...rs, unova: { ...rs.unova, seasonOverride: 'fall' } }, 'unova').unova.seasonOverride).toBe(null);
});

/* ------------------------------------------------------------------ what the seasons and the two sides change */

const unova = (rs, more) => ({ ...rs, unova: { ...rs.unova, ...more } });
const pool = (rows) => ({ id: 'un_rt005', nameKo: '5번도로', encounters: { pool: rows } });
const metOf = (place, rs, opts = {}) => [...new Set(Array.from({ length: 60 }, (_, i) => drawWild(db, place, rs, { rng: () => (i + 0.5) / 60, ...opts }).mon?.key))].sort();

test('하나의 야생: 계절 · 갈래 줄은 제철과 제 갈래에만 나오고, 줄이 없으면 그대로다', () => {
  const place = pool([
    { key: '504', rate: 40, minLv: 20, maxLv: 22 }, { key: '585', rate: 20, minLv: 20, maxLv: 22, season: ['autumn', 'winter'] },
    { key: '574', rate: 20, minLv: 20, maxLv: 22, variant: 'black2' }, { key: '577', rate: 20, minLv: 20, maxLv: 22, variant: 'white2' },
  ]);
  const at = (season, variant) => { setSeason(season); return metOf(place, save(chain.slice(0, 40), { variant })); };
  expect([at('spring', 'black2'), at('winter', 'black2'), at('autumn', 'white2'), at('summer', 'white2')])
    .toEqual([['504', '574'], ['504', '574', '585'], ['504', '577', '585'], ['504', '577']]);
  // The Deerling that is met wears the coat of that season.
  for (const season of ['autumn', 'winter']) {
    setSeason(season);
    const rs = save(chain.slice(0, 40), { variant: 'black2' });
    const deer = drawWild(db, pool([{ key: '585', rate: 1, minLv: 20, maxLv: 20 }]), rs, { rng: () => 0.5 }).mon;
    expect(deer.look, season).toBe(season);
  }
});

test('흔들리는 풀숲 · 먼지구름 · 그림자 · 물결: 무엇이 나타났는지 먼저 말하고, 도구가 나올 때도 있다', () => {
  const rs = save(chain.slice(0, 40));
  const only = (rustle) => ({ ...pool([{ key: '531', rate: 1, minLv: 20, maxLv: 20, via: 'rustle' }]), encounters: { ...(rustle ? { rustle } : {}), pool: [{ key: '531', rate: 1, minLv: 20, maxLv: 20, via: 'rustle' }] } });
  const said = (rustle) => wildIntroKo(drawWild(db, only(rustle), rs, { rng: () => 0.9 }));
  expect([said(), said('dust'), said('shadow')]).toEqual(['풀숲이 크게 흔들려요! 야생 다부니가 나타났다!', '먼지구름이 일어요! 야생 다부니가 나타났다!', '커다란 그림자가 지나가요! 야생 다부니가 나타났다!']);
  const thing = (rustle, roll) => drawWild(db, only(rustle), rs, { rng: () => roll, items: true });
  expect(thing('dust', 0.1)).toMatchObject({ item: 'water-gem', via: 'dust' });
  expect(thing('shards', 0.1)).toMatchObject({ item: 'red-shard', via: 'shards' });
  expect(thing('shadow', 0.1)).toMatchObject({ item: 'health-wing', via: 'shadow' });
  expect([thing('dust', 0.9).item, thing(undefined, 0.1).item]).toEqual([undefined, undefined]);
  // Without `items` a cloud of dust is always somebody, and where nothing stirs the line stays the usual one.
  expect(drawWild(db, only('dust'), rs, { rng: () => 0.1 }).mon.key).toBe('531');
  expect(wildIntroKo(drawWild(db, pool([{ key: '504', rate: 1, minLv: 5, maxLv: 5 }]), rs, { rng: () => 0.5 }))).toBe('');
});

test('하나의 길 도구: 계절 줄은 제철에만 줍고 언제 갈 수 있는지 말하며, 갈래 줄은 제 갈래에서만 센다', () => {
  const lies = { ...world, routeItems: { un_rt005: { hidden: [], field: [
    { id: 't:1', item: 'rare-candy', when: { season: ['winter'] } }, { id: 't:2', item: 'pp-up', when: { variant: 'black2' } }, { id: 't:3', item: 'max-repel', when: { variant: 'white2' } },
  ] } } };
  const rs = (variant) => save(chain.slice(0, 40), { variant });
  const ids = (variant) => inReach(lies, rs(variant), 'un_rt005', 99, db).lying.map((e) => e.id);
  setSeason('summer');
  expect([ids('black2'), ids('white2')]).toEqual([['t:2'], ['t:3']]);
  expect(countFinds(lies, rs('black2'), 'un_rt005', db)).toMatchObject({ fieldDone: 0, fieldTotal: 2 });
  expect(countFinds(lies, rs('black2'), 'un_rt005', db).items[0].lockKo).toBe('겨울에 갈 수 있는 곳이에요');
  setSeason('winter');
  expect(ids('black2')).toEqual(['t:1', 't:2']);
  const mine = rs('black2');
  expect(pickUpPassed(db, lies, mine, 'un_rt005', 99).map((e) => e.slug)).toEqual(['rare-candy']);
  expect(mine.bag['rare-candy']).toBe(1);
});

/* ------------------------------------------------------------------ hidden hollows */

test('은혈: 첫 번은 그냥 들여다보고 언제나 무언가 있으며, 씨앗이 같으면 같은 것이다. 비운 뒤에는 1P', () => {
  const hollows = { ...db, facilities: { hiddenHollows: { afterStage: 'un04_bianca_fly', places: [{
    id: 'rt005', placeId: 'un_rt005', minLv: 20, maxLv: 25, female: [30, 30, 30], stones: ['sun-stone'],
    pokemon: [['572'], [{ key: '574', variant: 'black2' }, { key: '577', variant: 'white2' }], ['506']],
  }] } } };
  const all = db.story.stages.map((s) => s.id);
  expect([hollowsAt(hollows, 'un_rt005').length, hollowsAt(hollows, 'un_rt006').length, hollowsAt(db, 'un_rt005').length, hollowNow(db, save(all), 'rt005')]).toEqual([1, 0, 0, null]);
  const early = save(chain.slice(0, 3));
  expect(searchHollow(hollows, early, 'rt005', 1)).toMatchObject({ ok: false, msg: '이야기가 더 나아가면 들어갈 수 있어요.' });
  const count = { mon: 0, item: 0 };
  const sides = { 574: 0, 577: 0 };
  for (let seed = 1; seed <= 4000; seed += 1) {
    const rs = save([], { completedStages: all, variant: 'black2' });
    const { ok, found } = searchHollow(hollows, rs, 'rt005', seed * 7919);
    expect(ok && Boolean(found.nameKo)).toBe(true);
    count[found.kind] += 1;
    if (found.key in sides) sides[found.key] += 1;
  }
  // A Pokémon 20 times in a hundred, and three out of four of this side of the story.
  expect(count.mon / 4000).toBeGreaterThan(0.17);
  expect(count.mon / 4000).toBeLessThan(0.23);
  expect(sides[574]).toBeGreaterThan(sides[577] * 1.8);
  const seedOf = (kind) => { for (let seed = 1; ; seed += 1) { const rs = save([], { completedStages: all }); if (searchHollow(hollows, rs, 'rt005', seed).found.kind === kind) return seed; } };
  const rs = save([], { completedStages: all });
  expect(hollowNow(hollows, rs, 'rt005')).toMatchObject({ open: true, cost: 0, found: null });
  searchHollow(hollows, rs, 'rt005', seedOf('mon'));
  expect(searchHollow(hollows, rs, 'rt005', 5)).toMatchObject({ ok: false, msg: '아직 안에 무언가가 있어요.' });
  const again = normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'unova');
  expect(hollowNow(hollows, again, 'rt005').found).toEqual(hollowNow(hollows, rs, 'rt005').found);
  const { ok, mon } = takeHollow(hollows, rs, 'rt005');
  const species = db.pokedex.species[mon.key];
  expect([ok, mon.ability]).toEqual([true, species.hiddenAbility || mon.ability]);
  expect(mon.level).toBeGreaterThanOrEqual(20);
  expect(mon.level).toBeLessThanOrEqual(25);
  expect(takeHollow(hollows, rs, 'rt005').ok).toBe(false);
  expect(hollowNow(hollows, rs, 'rt005').cost).toBe(1);
  const thing = searchHollow(hollows, rs, 'rt005', seedOf('item')).found;
  rs.bag = { [thing.key]: 999 };
  expect(takeHollow(hollows, rs, 'rt005')).toMatchObject({ ok: false, msg: expect.stringContaining('가득해서 주울 수 없어요') });
  rs.bag = {};
  expect([takeHollow(hollows, rs, 'rt005').slug, rs.bag[thing.key]]).toEqual([thing.key, 1]);
});

/* ------------------------------------------------------------------ a new save, before it is read again */

test('새로 시작한 저장: 새로고침 없이도 하나 칸이 다 있어, 계절 창 · 은혈 · 만남의 거리 · 열쇠 도시가 바로 된다', () => {
  const fresh = createEmptyRegionState('unova');
  expect(fresh.unova).toBeTruthy();
  expect(fresh.unova).toEqual(normalizeRegionState(JSON.parse(JSON.stringify(fresh)), 'unova').unova);
  expect(createEmptyRegionState('unova').unova).not.toBe(fresh.unova);
  for (const id of othersOf('unova')) expect('unova' in createEmptyRegionState(id), id).toBe(false);
  // L-121: the seasons had a window of their own (`open()`); now they are a row on the Town Map (`strip()`). It looks for a battle only once it
  // has found the corner, and in one it stops before it draws. A region without the corner never gets that far.
  const asked = (unova) => {
    let times = 0;
    const rs = { unova, get activeBattle() { times += 1; return { outcome: null }; } };
    expect(createSeasonsFeature({ db, rs: () => rs }).strip()).toBeNull();
    return times;
  };
  expect([asked(fresh.unova) > 0, asked(undefined)]).toEqual([true, 0]);
  const hollows = { ...db, facilities: { hiddenHollows: { places: [{ id: 'rt005', placeId: 'un_rt005', minLv: 20, maxLv: 25, female: [30, 30, 30], stones: ['sun-stone'], pokemon: [['572'], ['574'], ['506']] }] } } };
  fresh.completedStages = db.story.stages.map((s) => s.id);
  expect(searchHollow(hollows, fresh, 'rt005', 1).ok).toBe(true);
  unovaRules.onClear.joinAvenueOpen(db, fresh);
  unovaRules.onClear.openCity(db, fresh, 'both');
  expect([fresh.unova.joinAvenue.rank, fresh.unova.keys, Object.keys(fresh.unova.hiddenHollows)]).toEqual([1, { blackCity: true, whiteForest: true }, ['rt005']]);
});
