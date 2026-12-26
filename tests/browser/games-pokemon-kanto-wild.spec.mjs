/** Kanto, Wave 2-C: who lives where and what lies on the ground. Data against the engine that reads it; no page. */
import { test, expect } from '@playwright/test';
import { existsSync } from 'node:fs';
import { countFinds, lookAround } from '../../public/v2/games/pokemon/engine/finds.mjs';
import { drawWild, spotOf, spotsOf, wildSpots } from '../../public/v2/games/pokemon/engine/wild.mjs';
import { gameData } from './games-kit.mjs';

const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items', 'rules'].map((name) => [name, gameData(name)]));
const story = gameData('kanto_story');
const world = gameData('kanto_world');
const db = { ...shared, region: gameData('regions').find((r) => r.id === 'kanto'), rules: { ...shared.rules, ...gameData('kanto_rules') }, story, world };
const { species, looks } = shared.pokedex;
const wild = story.stages.filter((s) => s.encounters);
const stage = (id) => story.stages.find((s) => s.id === id);
const span = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => String(a + i));
const asset = (path) => existsSync(new URL(`../../public/v2/games/pokemon/assets/${path}`, import.meta.url));
const hmIds = db.rules.hms.map((h) => h.id);
const WATER = ['surf', 'old', 'good', 'super'];
const rows = (id, spot = 'main') => stage(id).encounters.pool.filter((e) => spotOf(e) === spot).map((e) => [species[e.key].nameKo, e.minLv, e.maxLv, e.rate].join(' '));

/* ------------------------------------------------------------------ encounters */

test('야생 78곳: 자리마다 몫의 합이 100이고 하루 내내 같으며 종·레벨·배경이 실제로 있다', () => {
  expect(wild).toHaveLength(78);
  const bad = [];
  for (const { id, encounters } of wild) {
    const { pool, spots = [] } = encounters;
    const seen = new Set();
    for (const e of pool) {
      const name = `${id} ${spotOf(e)} ${e.key} ${e.looks || ''}`;
      if (typeof e.rate !== 'number' || !(e.rate > 0)) bad.push(`${name}: 몫 ${e.rate}`);
      if (!species[e.key]) bad.push(`${name}: 없는 종`);
      if (!(e.minLv >= 2 && e.maxLv >= e.minLv && e.maxLv <= 70)) bad.push(`${name}: 레벨 ${e.minLv}-${e.maxLv}`);
      if (seen.has(name)) bad.push(`${name}: 두 번 적힘`);
      seen.add(name);
    }
    for (const spot of new Set(pool.map(spotOf))) {
      const total = pool.filter((e) => spotOf(e) === spot).reduce((n, e) => n + e.rate, 0);
      if (Math.abs(total - 100) > 0.001) bad.push(`${id} ${spot}: ${total}`);
      if (!['main', ...WATER].includes(spot) && !spots.some((s) => s.id === spot)) bad.push(`${id} ${spot}: 이름 없는 자리`);
    }
    for (const s of spots) {
      if (!pool.some((e) => e.spot === s.id)) bad.push(`${id} ${s.id}: 빈 자리`);
      if (s.hm && !hmIds.includes(s.hm)) bad.push(`${id} ${s.id}: ${s.hm}`);
      for (const path of [s.bg, s.enemyGround, s.playerGround]) if (path && !asset(path)) bad.push(`${id} ${s.id}: ${path}`);
    }
    // Neither game knows outbreaks, the radio, trees to run into or the Poké Radar.
    for (const kind of ['swarms', 'radio', 'headbutt', 'radar']) if (kind in encounters) bad.push(`${id}: ${kind}`);
  }
  expect(bad).toEqual([]);
});

test('원작 맵 120곳이 한 번씩: 동굴이 가르는 4번도로와 10번도로만 앞뒤가 같은 표', () => {
  const src = wild.flatMap((s) => s.encounters.src);
  expect(new Set(src).size).toBe(120);
  expect(src.filter((m, i) => src.indexOf(m) !== i).sort()).toEqual(['Route10', 'Route4']);
  expect(stage('kt03_route_4_east').encounters.pool).toEqual(stage('kt03_route_4_west').encounters.pool);
  expect(stage('kt06_route_10_south').encounters.pool).toEqual(stage('kt06_route_10_north').encounters.pool);
  expect(src.filter((m) => m.startsWith('SafariZone'))).toEqual([]);
});

test('두 버전의 평균: 1번도로, 4번도로, 달맞이산, 층마다 다른 쌍둥이섬의 물', () => {
  expect(rows('kt01_route_1')).toEqual(['구구 2 5 50', '꼬렛 2 4 50']);
  expect(rows('kt03_route_4_west').filter((r) => /아보|모래두지/.test(r)).map((r) => r.split(' ').at(-1))).toEqual(['12.5', '12.5']);
  expect(rows('kt03_mt_moon')).toEqual(['주뱃 7 10 69', '꼬마돌 7 9 25', '파라스 8 8 5', '삐삐 8 8 1']);
  expect(rows('kt03_mt_moon', 'b1f')).toEqual(['파라스 5 10 100']);
  expect(spotsOf(stage('kt03_mt_moon')).map((s) => s.nameKo)).toEqual(['달맞이산 1층', '달맞이산 지하 1층', '달맞이산 지하 2층']);
  expect(spotsOf(stage('kt11_seafoam_islands')).filter((s) => s.kind === 'surf')).toHaveLength(1);
  expect(rows('kpg_altering_cave').map((r) => r.replace(/\d+ \d+ /, ''))).toEqual(['주뱃 100']);
});

test('종 122 가운데 사파리존을 뺀 112종: 스타팅과 전설은 야생에 없다', () => {
  const met = new Set(wild.flatMap((s) => s.encounters.pool.map((e) => e.key)));
  expect(met.size).toBe(112);
  const never = [...span(1, 9), ...span(144, 146), '150', '151', ...span(152, 160), ...span(252, 260), ...span(387, 395)];
  expect(never.filter((k) => met.has(k))).toEqual([]);
  expect([...met].filter((k) => species[k].isLegendary || species[k].isMythical)).toEqual([]);
});

test('전당 등록 전에는 관동의 종만: 루비길은 챔피언이 된 뒤에 열린다', () => {
  const early = wild.filter((s) => !s.id.startsWith('kpg_')).flatMap((s) => s.encounters.pool.filter((e) => !e.championOnly).map((e) => [s.id, e.key]));
  const others = [...new Set(early.filter(([, k]) => Number(k) > 151).map(([id]) => id))];
  expect(others.filter((id) => !/^(kt12|krt_(treasure|kindle|mt_ember|cape|three))/.test(id))).toEqual([]); // the islands have a few of their own
  const ember = stage('krt_mt_ember');
  const rs = (championCleared) => ({ championCleared, bag: {}, badges: 8, hms: hmIds, pokedexSeen: [], pokedexCaught: [] });
  const open = (won) => wildSpots(db, ember, rs(won)).map((s) => s.id);
  expect(open(false).filter((id) => id.startsWith('ruby'))).toEqual([]);
  expect(open(true).filter((id) => id.startsWith('ruby'))).toEqual(['ruby-1f', 'ruby-rock', 'ruby-b1f', 'ruby-b2f', 'ruby-b3f', 'ruby-b3f-rock']);
});

test('아스카나 석실 7곳: 안농 28글자가 한 번씩, 그림이 모두 있다', () => {
  const rooms = wild.filter((s) => s.encounters.pool.some((e) => e.key === '201'));
  expect(rooms).toHaveLength(7);
  const letters = rooms.flatMap((s) => s.encounters.pool.flatMap((e) => e.looks));
  expect(letters.slice().sort()).toEqual(['', ...Object.keys(looks['201'])].sort());
  expect(rooms.flatMap((s) => s.encounters.pool).every((e) => e.key === '201' && e.looks.length === 1 && e.minLv === 25 && e.maxLv === 25)).toBe(true);
  expect(stage('kpg_liptoo_chamber').encounters.pool.map((e) => [e.looks[0], e.rate])).toEqual([['c', 50], ['d', 30], ['h', 14], ['u', 5], ['o', 1]]);
});

test('엔진: 자리마다 야생이 나온다', () => {
  const rs = { devMode: true, championCleared: true, nationalDex: true, bag: {}, hms: hmIds, pokedexSeen: [], pokedexCaught: [] };
  for (const s of wild) for (const spot of wildSpots(db, s, rs)) {
    const { mon, spot: where } = drawWild(db, s, rs, { spotId: spot.id });
    expect(where.id, s.id).toBe(spot.id);
    expect(mon.moves.length, `${s.id} ${mon.key}`).toBeGreaterThan(0);
  }
});

/* ------------------------------------------------------------------ things on the ground */

const lists = Object.entries(world.routeItems).flatMap(([place, e]) => ['field', 'hidden'].flatMap((kind) => e[kind].map((x) => ({ ...x, place, kind }))));

test('도로 도구 352개 = 놓인 170 + 숨은 182: 장소·도구·비전기술이 있고 id가 겹치지 않는다', () => {
  const towns = new Set(world.towns.map((t) => t.id));
  const places = Object.keys(world.routeItems);
  expect(places.filter((id) => !stage(id) && !towns.has(id))).toEqual([]);
  expect(places.filter((id) => world.stageToTownId[id]), '마을 안의 것은 마을 이름으로').toEqual([]);
  expect(['field', 'hidden'].map((kind) => lists.filter((e) => e.kind === kind).length)).toEqual([170, 182]);
  expect(new Set(lists.map((e) => e.id)).size).toBe(352);
  const unknown = lists.filter((e) => !(e.item.startsWith('tm-') ? shared.moves[e.item.slice(3)] : shared.items[e.item]));
  // Coins on the floor of the Game Corner go into the Coin Case, not into the bag.
  expect(unknown.filter((e) => !(e.item === 'coins' && e.kind === 'hidden' && e.place === 'celadon')).map((e) => e.item)).toEqual([]);
  expect(unknown.reduce((n, e) => n + e.qty, 0)).toBe(260);
  expect(lists.filter((e) => !(e.qty >= 1) || !e.labelKo || (e.hm || []).some((h) => !hmIds.includes(h))).map((e) => e.id)).toEqual([]);
  // `afterTrainerIdx` one past the last trainer = after the boss of the place.
  expect(lists.filter((e) => e.afterTrainerIdx != null && !(e.afterTrainerIdx >= 0 && e.afterTrainerIdx <= (stage(e.place)?.trainers.length || -1))).map((e) => e.id)).toEqual([]);
});

test('길을 여는 도구와 달의돌 4개', () => {
  const at = (item) => lists.filter((e) => e.item === item).map((e) => e.place);
  expect(at('moon-stone').sort()).toEqual(['kt03_mt_moon', 'kt03_mt_moon', 'kt07_rocket_hideout', 'kt11_pokemon_mansion']);
  expect(['card-key', 'lift-key', 'silph-scope', 'secret-key', 'gold-teeth'].map((k) => at(k).join())).toEqual(
    ['kt09_silph_co', 'kt07_rocket_hideout', 'kt07_rocket_hideout', 'kt11_pokemon_mansion', 'kt10_safari_zone']);
  // Picked up on the way, without looking around: nobody comes to the locked door without them.
  for (const key of ['card-key', 'secret-key']) {
    const e = lists.find((x) => x.item === key);
    expect(e.afterTrainerIdx, key).toBeLessThan(stage(e.place).trainers.length);
    expect(e.hm, key).toBeUndefined();
  }
});

test('상트앙느호가 떠난 뒤 남은 도구는 갈색시티에서 줍는다', () => {
  expect(world.routeItems.vermilion.from).toEqual(['kt05_ss_anne']);
  const ship = [...world.routeItems.kt05_ss_anne.field, ...world.routeItems.kt05_ss_anne.hidden];
  expect(ship).toHaveLength(12);
  const rs = { stageId: 'kt05_vermilion_city', bag: { 'dowsing-machine': 1 }, badges: 8, hms: hmIds, completedStages: ['kt05_vermilion_city'], collectedItems: [], collectedHiddenItems: [], dowsing: 'vermilion' };
  expect(countFinds(world, rs, 'vermilion', db).missing.total).toBe(1);
  rs.completedStages.push('kt05_ss_anne');
  expect(countFinds(world, rs, 'vermilion', db).missing.total).toBe(13);
  const got = [];
  for (let e; (e = lookAround(db, world, rs, 'vermilion')); ) got.push(e.id);
  expect(got.slice().sort()).toEqual([...ship.map((e) => e.id), 'vermilion_city_h1'].sort());
});
