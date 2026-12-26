/** Johto, Wave 2: who lives where, what lies on the ground, the 24 apricorn trees. Data against the engine that reads it; no page. */
import { test, expect } from '@playwright/test';
import { existsSync } from 'node:fs';
import { countFinds, lookAround } from '../../public/v2/games/pokemon/engine/finds.mjs';
import { machineCatalog } from '../../public/v2/games/pokemon/engine/machines.mjs';
import { drawWild, spotOf, spotsOf, swarmToday, wildSpots } from '../../public/v2/games/pokemon/engine/wild.mjs';
import { gameData } from './games-kit.mjs';

const names = ['pokedex', 'moves', 'abilities', 'items', 'rules'];
const shared = Object.fromEntries(names.map((name) => [name, gameData(name)]));
const story = gameData('johto_story');
const world = gameData('johto_world');
const db = { ...shared, region: gameData('regions').find((r) => r.id === 'johto'), rules: { ...shared.rules, ...gameData('johto_rules') }, story, world };
const { species } = shared.pokedex;
const wild = story.stages.filter((s) => s.encounters);
const stage = (id) => story.stages.find((s) => s.id === id);
const span = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => String(a + i));
const at = (rate, part) => (Array.isArray(rate) ? rate[part] : rate);
const asset = (path) => existsSync(new URL(`../../public/v2/games/pokemon/assets/${path}`, import.meta.url));
/** Rate of every species in a spot at one time of day. */
const shares = (rows, part) => rows.reduce((m, e) => m.set(e.key, (m.get(e.key) || 0) + at(e.rate, part)), new Map());
const sum = (m) => [...m.values()].reduce((n, r) => n + r, 0);
const hmIds = db.rules.hms.map((h) => h.id);

/* ------------------------------------------------------------------ encounters */

test('야생 54곳: 자리마다 아침·낮·밤 몫의 합이 100이고 종·레벨·배경이 실제로 있다', () => {
  expect(wild).toHaveLength(54);
  const bad = [];
  for (const { id, encounters: { pool, spots = [] } } of wild) {
    const seen = new Set();
    for (const e of pool) {
      const name = `${id} ${spotOf(e)} ${e.key}`;
      if (!species[e.key]) bad.push(`${name}: 없는 종`);
      if (!(e.minLv >= 2 && e.maxLv >= e.minLv && e.maxLv <= 70)) bad.push(`${name}: 레벨 ${e.minLv}-${e.maxLv}`);
      if (seen.has(name)) bad.push(`${name}: 두 번 적힘`);
      seen.add(name);
    }
    for (const spot of new Set(pool.map(spotOf))) for (const part of [0, 1, 2]) {
      const total = sum(shares(pool.filter((e) => spotOf(e) === spot), part));
      if (Math.abs(total - 100) > 0.01) bad.push(`${id} ${spot} ${part}: ${total}`);
      if (!['main', 'surf', 'old', 'good', 'super'].includes(spot) && !spots.some((s) => s.id === spot)) bad.push(`${id} ${spot}: 이름 없는 자리`);
    }
    for (const s of spots) {
      if (!pool.some((e) => e.spot === s.id)) bad.push(`${id} ${s.id}: 빈 자리`);
      if (s.hm && !hmIds.includes(s.hm)) bad.push(`${id} ${s.id}: ${s.hm}`);
      for (const path of [s.bg, s.enemyGround, s.playerGround]) if (path && !asset(path)) bad.push(`${id} ${s.id}: ${path}`);
    }
  }
  expect(bad).toEqual([]);
});

test('원작 표본: 29번도로, 밤의 모다피의 탑, 평균을 낸 연결동굴의 물', () => {
  const rows = (id, spot) => stage(id).encounters.pool.filter((e) => spotOf(e) === spot).map((e) => [species[e.key].nameKo, e.minLv, e.maxLv, String(e.rate)].join(' '));
  expect(rows('jh01_route_29', 'main')).toEqual(['구구 2 4 55,55,0', '부우부 2 4 0,0,85', '꼬리선 2 4 40,40,0', '꼬렛 2 4 5,5,15']);
  expect(spotsOf(stage('jh02_sprout_tower')).map((s) => s.nameKo)).toEqual(['모다피의 탑 2층', '모다피의 탑 3층']);
  expect(stage('jh02_sprout_tower').encounters.pool.filter((e) => e.key === '92').every((e) => e.rate[0] === 0 && e.rate[2] > 0)).toBe(true);
  expect(stage('jh03_union_cave').encounters.pool.filter((e) => e.spot === 'surf').length).toBeGreaterThan(2);
  // Every map of the original once.
  const src = wild.flatMap((s) => s.encounters.src);
  expect([src.length, new Set(src).size]).toEqual([src.length, src.length]);
});

test('관동 스타팅 1~9와 관동·신오의 전설은 야생에 없다', () => {
  const met = new Set(wild.flatMap(({ encounters: e }) => [...e.pool, ...(e.swarms || []).flatMap((s) => [...s.pool, ...Object.values(s.spots || {}).flat()]),
    ...Object.values(e.radio || {}).flatMap((r) => Object.values(r).flat())]).map((e) => e.key));
  expect([...span(1, 9), ...span(144, 146), ...span(150, 160), ...span(243, 251).filter((k) => !['246', '247', '248'].includes(k)), ...span(377, 386), ...span(480, 493)].filter((k) => met.has(k))).toEqual([]);
});

/** Where the families start that no grass, water or tree holds (blueprint 6.13). */
const OUTSIDE = {
  스타팅: ['152', '155', '158'], '레드 승리 뒤 선물': ['1', '4', '7'], 사파리존: ['25', '35', '39', '88', '100', '104', '113', '115', '122', '125', '131', '198', '228'], '곤충채집 대회': ['123', '127'],
  '선물과 알': ['175', '218', '133', '236'], 경품: ['137'], '화석 복원': ['138', '140', '142'], '고정 심볼': ['143', '185', '243', '244', '245', '249', '250', '251'],
};

test('성도도감 자급: 야생 120종, 진화와 알로 176종, 야생 밖의 시작점까지 251종 전부', () => {
  const dex = shared.pokedex.dexes.johto;
  const met = new Set(wild.flatMap((s) => s.encounters.pool).filter((e) => !e.championOnly).map((e) => e.key));
  const next = new Map();
  const link = (a, b) => next.set(a, [...(next.get(a) || []), b]);
  for (const [key, sp] of Object.entries(species)) for (const { toKey } of sp.evolutions) { link(key, toKey); link(toKey, key); } // an egg goes back
  const reach = (from) => {
    const all = new Set(from);
    for (const key of all) for (const to of next.get(key) || []) all.add(to);
    return dex.filter((k) => all.has(k));
  };
  const outside = Object.values(OUTSIDE).flat();
  expect([dex.filter((k) => met.has(k)).length, reach(met).length]).toEqual([120, 176]);
  expect(outside.filter((k) => reach(met).includes(k)), '야생으로 이미 닿는다').toEqual([]);
  expect(dex.filter((k) => !reach([...met, ...outside]).includes(k)).sort()).toEqual(['144', '145', '146', '150', '151']);
  // Three from the Hall of Fame on, none of them in the regional Pokédex.
  expect([...new Set(wild.flatMap((s) => s.encounters.pool).filter((e) => e.championOnly).map((e) => e.key))].sort()).toEqual(['276', '412', '420']);
});

test('대량발생 11곳과 라디오 사운드: 밀려난 몫만큼만 들어온다', () => {
  const swarms = wild.flatMap((s) => (s.encounters.swarms || []).map((w) => [s, w]));
  expect(swarms.map(([, w]) => w.key).sort((a, b) => a - b)).toEqual(['132', '183', '193', '206', '209', '211', '223', '280', '333', '340', '370']);
  const bad = [];
  const swap = (name, pool, rows, part) => {
    const now = shares(pool, part);
    // A row that is not there at this hour has nothing to lose.
    for (const e of rows) if (at(e.rate, part) > 0 || now.get(e.key)) now.set(e.key, Math.max(-1e9, (now.get(e.key) || 0) + at(e.rate, part)));
    if (Math.abs(sum(now) - 100) > 0.01 || [...now.values()].some((r) => r < -0.01)) bad.push(`${name} ${part}: ${JSON.stringify([...now])}`);
    for (const e of rows) if (!species[e.key] || (at(e.rate, part) > 0 && !(e.minLv <= e.maxLv))) bad.push(`${name} ${e.key}`);
  };
  for (const [s, w] of swarms) for (const [spot, rows] of Object.entries(w.spots || { [w.spot]: w.pool })) for (const part of [0, 1, 2]) {
    swap(`${s.id} ${spot}`, s.encounters.pool.filter((e) => spotOf(e) === spot), rows, part);
  }
  const loud = wild.filter((s) => s.encounters.radio);
  expect(loud).toHaveLength(41);
  for (const s of loud) for (const [sound, places] of Object.entries(s.encounters.radio)) for (const [spot, rows] of Object.entries(places)) for (const part of [0, 1, 2]) {
    swap(`${s.id} ${sound} ${spot}`, s.encounters.pool.filter((e) => spotOf(e) === spot), rows, part);
    if (rows.reduce((n, e) => n + Math.max(0, at(e.rate, part)), 0) !== 40) bad.push(`${s.id} ${sound} ${spot}: 40이 아님`);
  }
  expect(bad).toEqual([]);
});

test('엔진: 열린 자리마다 야생이 나오고, 대량발생하는 날에도 끊기지 않는다', () => {
  const rs = { devMode: true, championCleared: true, nationalDex: true, bag: {}, hms: hmIds, pokedexSeen: [], pokedexCaught: [] };
  for (const s of wild) for (const spot of wildSpots(db, s, rs)) {
    const { mon, spot: where } = drawWild(db, s, rs, { spotId: spot.id });
    expect(where.id, s.id).toBe(spot.id);
    expect(mon.moves.length, `${s.id} ${mon.key}`).toBeGreaterThan(0);
  }
  const days = Array.from({ length: 11 }, (_, i) => swarmToday(db, rs, Date.UTC(2026, 0, 5, 12) + i * 864e5));
  expect(days.every((d) => d?.key && d.placeKo)).toBe(true);
});

/* ------------------------------------------------------------------ things on the ground */

const lists = Object.entries(world.routeItems).flatMap(([place, e]) => ['field', 'hidden'].flatMap((kind) => e[kind].map((x) => ({ ...x, place, kind }))));

test('도로 도구 338개: 도구·기술머신·장소·비전기술이 실제로 있고 id가 겹치지 않는다', () => {
  const towns = new Set(Object.values(world.stageToTownId));
  const places = Object.keys(world.routeItems);
  expect(places.filter((id) => !stage(id) && !towns.has(id))).toEqual([]);
  expect(places.flatMap((id) => world.routeItems[id].from || []).filter((id) => !stage(id))).toEqual([]);
  // 155 → 156: [보강] slowpoke-tail 하나를 야돈우물에 숨겼다. 성도 도구인데 성도에 얻는 곳이 없었다(L-94, L-121).
  expect([lists.filter((e) => e.kind === 'field').length, lists.filter((e) => e.kind === 'hidden').length]).toEqual([182, 156]);
  expect(new Set(lists.map((e) => e.id)).size).toBe(lists.length);
  const machines = new Set(machineCatalog(db));
  expect(lists.filter((e) => (e.item.startsWith('tm-') ? !shared.moves[e.item.slice(3)] || !machines.has(e.item.slice(3)) : !shared.items[e.item])).map((e) => e.item)).toEqual([]);
  expect(lists.filter((e) => !(e.qty >= 1) || !e.labelKo || (e.hm || []).some((h) => !hmIds.includes(h)) || (e.afterTrainerIdx ?? 0) < 0).map((e) => e.id)).toEqual([]);
  // Two maps show the same buried thing at their seam; it is dug up once.
  expect(lists.filter((e) => ['route_29_h1', 'route_30_h2', 'route_46_h1', 'route_39_h4'].includes(e.id))).toEqual([]);
});

test('도로 도구를 줍는다: 떨어진 것 먼저, 숨은 것은 다우징머신으로', () => {
  const rs = { stageId: 'jh03_union_cave', bag: { 'dowsing-machine': 1 }, hms: hmIds, completedStages: ['jh03_union_cave'], collectedItems: [], collectedHiddenItems: [], dowsing: 'jh03_union_cave' };
  const { fieldTotal, hiddenTotal } = countFinds(world, rs, 'jh03_union_cave', db);
  const got = [];
  for (let e; (e = lookAround(db, world, rs, 'jh03_union_cave')); ) got.push(e);
  expect(got).toHaveLength(fieldTotal + hiddenTotal);
  expect(got.slice(0, fieldTotal).some((e) => e.hidden)).toBe(false);
  expect(countFinds(world, rs, 'jh03_union_cave', db).allDone).toBe(true);
  expect(got.map((e) => e.nameKo)).toContain('기술머신 「암석봉인」');
});

test('규토리나무 24그루: 색별 수와 자리', () => {
  const trees = Object.entries(world.apricornTrees).flatMap(([place, list]) => list.map((t) => ({ ...t, place })));
  expect(trees).toHaveLength(24);
  expect(new Set(trees.map((t) => t.id)).size).toBe(24);
  const towns = new Set(Object.values(world.stageToTownId));
  for (const t of trees) {
    expect(stage(t.place) || towns.has(t.place), t.id).toBeTruthy();
    expect(shared.items[t.color]?.nameKo, t.id).toMatch(/규토리$/);
    expect(t.id).toBe(`${t.place}:${t.color.replace('-apricorn', '')}`);
    expect(t.placeKo && (t.hm || []).every((h) => hmIds.includes(h)), t.id).toBe(true);
  }
  const count = Object.fromEntries(['red', 'yellow', 'blue', 'green', 'pink', 'white', 'black'].map((c) => [c, trees.filter((t) => t.color === `${c}-apricorn`).length]));
  expect(count).toEqual({ red: 2, yellow: 3, blue: 3, green: 7, pink: 3, white: 2, black: 4 });
});

test('모습이 여럿인 종의 안내는 실제 종에 붙는다', () => {
  for (const [key, line] of Object.entries(world.config.lookPlaces)) {
    expect(shared.pokedex.looks?.[key] || species[key], key).toBeTruthy();
    expect(line, key).toMatch(/요\.$/);
  }
});
