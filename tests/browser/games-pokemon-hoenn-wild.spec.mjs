/** Hoenn, Wave 2-C: who lives where and what lies on the ground. Data against the engine that reads it; no page. */
import { test, expect } from '@playwright/test';
import { existsSync } from 'node:fs';
import { countFinds, lookAround } from '../../public/v2/games/pokemon/engine/finds.mjs';
import { createEmptyRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { drawWild, spotOf, spotsOf, wildSpots } from '../../public/v2/games/pokemon/engine/wild.mjs';
import { gameData } from './games-kit.mjs';

const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items', 'rules'].map((name) => [name, gameData(name)]));
const story = gameData('hoenn_story');
const world = gameData('hoenn_world');
const db = { ...shared, region: gameData('regions').find((r) => r.id === 'hoenn'), rules: { ...shared.rules, ...gameData('hoenn_rules') }, story, world };
const { species, looks } = shared.pokedex;
const wild = story.stages.filter((s) => s.encounters);
const stage = (id) => story.stages.find((s) => s.id === id);
const asset = (path) => existsSync(new URL(`../../public/v2/games/pokemon/assets/${path}`, import.meta.url));
const hmIds = db.rules.hms.map((h) => h.id);
const WATER = ['surf', 'old', 'good', 'super'];
const rows = (id, spot = 'main') => stage(id).encounters.pool.filter((e) => spotOf(e) === spot).map((e) => [species[e.key].nameKo, e.minLv, e.maxLv, e.rate].join(' '));

/* ------------------------------------------------------------------ encounters */

test('야생 66곳: 자리마다 몫의 합이 100이고 종·레벨·자리 이름·비전기술이 실제로 있다', () => {
  expect(wild).toHaveLength(66);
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
      if (!['main', ...WATER].includes(spot) && !spots.some((s) => s.id === spot && s.nameKo)) bad.push(`${id} ${spot}: 이름 없는 자리`);
    }
    for (const s of spots) {
      if (!pool.some((e) => e.spot === s.id)) bad.push(`${id} ${s.id}: 빈 자리`);
      if (s.hm && !hmIds.includes(s.hm)) bad.push(`${id} ${s.id}: ${s.hm}`);
      if (s.item && !shared.items[s.item]) bad.push(`${id} ${s.id}: ${s.item}`);
      for (const path of [s.bg, s.enemyGround, s.playerGround]) if (path && !asset(path)) bad.push(`${id} ${s.id}: ${path}`);
    }
    // Hoenn knows no outbreaks, radio, trees to run into or Poké Radar.
    for (const kind of ['swarms', 'radio', 'headbutt', 'radar']) if (kind in encounters) bad.push(`${id}: ${kind}`);
  }
  expect(bad).toEqual([]);
});

test('원작 구역은 한 번씩만 쓰인다', () => {
  const src = wild.flatMap((s) => s.encounters.src);
  expect(src.filter((m) => !/^pkhex:\d+$/.test(m))).toEqual(['plan:6.7']); // the open sky has no zone of its own
  expect(src.filter((m, i) => src.indexOf(m) !== i)).toEqual([]);
});

test('두 버전의 평균과 자리: 102번도로, 사막, 유성의 폭포, 사파리존 네 구역', () => {
  expect(rows('hn_rt102')).toEqual(['지그제구리 2 3 30', '개무소 2 3 30', '포챠나 2 3 20', '연꽃몬 2 3 7.5', '도토링 2 3 7.5', '랄토스 3 3 4', '비구술 3 3 1']);
  expect(stage('hn_rt111').encounters.spots.find((s) => s.id === 'desert')).toMatchObject({ nameKo: '사막', item: 'go-goggles' });
  const falls = stage('hn_meteor_falls').encounters;
  expect(falls.spots.filter((s) => s.hm === 'waterfall').map((s) => s.id)).toEqual(['inner', 'deep']);
  expect(falls.pool.filter((e) => e.key === '371').map(spotOf)).toEqual(['deep']); // Bagon, behind the waterfall
  expect(spotsOf(stage('hn_safari_zone')).filter((s) => s.kind === 'walk' && !s.callOnly)).toHaveLength(8);
});

test('야생 165종: 스타팅과 전설은 야생에 없다', () => {
  const met = new Set(wild.flatMap((s) => s.encounters.pool.map((e) => e.key)));
  expect(met.size).toBe(165);
  const starters = [1, 4, 7, 152, 155, 158, 252, 255, 258, 387, 390, 393, 495, 498, 501].flatMap((n) => [n, n + 1, n + 2].map(String));
  expect(starters.filter((k) => met.has(k))).toEqual([]);
  expect([...met].filter((k) => species[k].isLegendary || species[k].isMythical)).toEqual([]);
});

test('사막 고글과 비전기술이 있어야 열리는 자리', () => {
  const rs = (more) => ({ championCleared: false, bag: {}, badges: [1, 2, 3, 4, 5, 6, 7, 8], hms: [], pokedexSeen: [], pokedexCaught: [], ...more });
  const open = (id, more) => wildSpots(db, stage(id), rs(more)).filter((s) => s.open).map((s) => s.id);
  expect(open('hn_rt111')).not.toContain('desert');
  expect(open('hn_rt111', { bag: { 'go-goggles': 1 } })).toContain('desert');
  expect(open('hn_meteor_falls')).toEqual(['f1']);
  expect(open('hn_meteor_falls', { hms: ['surf', 'waterfall'] })).toEqual(expect.arrayContaining(['f1', 'inner', 'deep', 'surf']));
  // The DexNav's own finds are never met by just walking.
  const called = wild.filter((s) => wildSpots(db, s, rs({ devMode: true, championCleared: true, nationalDex: true })).some((x) => x.callOnly));
  expect(called.map((s) => s.id)).toEqual([]);
});

test('환상동굴: 안농 28글자가 모두 있다', () => {
  const unown = wild.flatMap((s) => s.encounters.pool.filter((e) => e.key === '201').map((e) => [s.id, e]));
  expect([...new Set(unown.map(([id]) => id))]).toEqual(['hn_mi_cave']);
  expect([...new Set(unown.flatMap(([, e]) => e.looks))].sort()).toEqual(['', ...Object.keys(looks['201'])].sort());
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

test('길의 도구 712개 = 놓인 477 + 숨은 235: 장소·도구·조건이 있고 id가 겹치지 않는다', () => {
  const towns = new Set(world.towns.map((t) => t.id));
  const places = Object.keys(world.routeItems);
  expect(places.filter((id) => !stage(id) && !towns.has(id))).toEqual([]);
  // The champion's room belongs to the League's town, and what lies there is handed over by it (`from`).
  expect(places.filter((id) => world.stageToTownId[id]), '마을 안의 것은 마을 이름으로').toEqual(['hn_lg_steven']);
  expect(['field', 'hidden'].map((kind) => lists.filter((e) => e.kind === kind).length)).toEqual([477, 235]);
  expect(new Set(lists.map((e) => e.id)).size).toBe(712);
  expect(lists.filter((e) => !(e.item.startsWith('tm-') ? shared.moves[e.item.slice(3)] : shared.items[e.item])).map((e) => `${e.id} ${e.item}`)).toEqual([]);
  expect(lists.filter((e) => !(e.qty >= 1) || !e.labelKo || (e.hm || []).some((h) => !hmIds.includes(h))).map((e) => e.id)).toEqual([]);
  // `afterTrainerIdx` one past the last trainer = after the boss of the place.
  expect(lists.filter((e) => e.afterTrainerIdx != null && !(e.afterTrainerIdx >= 0 && e.afterTrainerIdx <= (stage(e.place)?.trainers.length || -1))).map((e) => e.id)).toEqual([]);
  expect(lists.filter((e) => [e.after].flat().some((id) => id && !stage(id)) || (e.requireItem && !shared.items[e.requireItem])).map((e) => e.id)).toEqual([]);
});

test('필드 메가스톤 27개는 한 번씩, 자전거로 닿는 곳은 38군데', () => {
  const stones = lists.filter((e) => /ite(-[xy])?$/.test(e.item) && shared.items[e.item].category === shared.items['mewtwonite-y'].category);
  expect(stones).toHaveLength(27);
  expect(new Set(stones.map((e) => e.item)).size).toBe(27);
  const need = (bike, both) => lists.filter((e) => e.bike === bike && (e.requireItem === 'acro-bike') === both).length;
  expect([need('mach', false), need('acro', false), need('mach', true)], '마하 · 더트 · 둘 다').toEqual([22, 13, 3]);
  expect(lists.filter((e) => e.bike)).toHaveLength(38);
});

test('환상섬의 도구는 야생과 같은 자리에 놓인다', () => {
  const isles = lists.filter((e) => e.spot);
  expect(isles.filter((e) => !/^hn_mi_/.test(e.place) || !/^s[1-8]$/.test(e.spot)).map((e) => e.id)).toEqual([]);
  expect(isles.filter((e) => !stage(e.place).encounters.spots.some((s) => s.id === e.spot)).map((e) => e.id)).toEqual([]);
});

test('지나간 곳에 남은 도구: 남쪽의외딴섬과 포켓몬리그가 이어받는다', () => {
  const from = Object.entries(world.routeItems).filter(([, e]) => e.from).map(([id, e]) => [id, e.from]);
  expect(Object.fromEntries(from)).toEqual({ hn_southern_island: ['hn_pg_eon_lati'], pokemon_league: ['hn_lg_steven'] });
  const rs = { stageId: 'hn_southern_island', bag: { 'dowsing-machine': 1 }, badges: [1, 2, 3, 4, 5, 6, 7, 8], hms: hmIds, completedStages: [], collectedItems: [], collectedHiddenItems: [] };
  expect(countFinds(world, rs, 'hn_southern_island', db).missing.total).toBe(0);
  rs.completedStages.push('hn_pg_eon_lati');
  expect(countFinds(world, rs, 'hn_southern_island', db).missing.total).toBe(1);
  expect(lookAround(db, world, rs, 'hn_southern_island')).toMatchObject({ slug: 'soul-dew' });
});

test('바닥의 도구: 이야기가 먼저인 것, 자전거나 도구가 있어야 닿는 것은 그때까지 못 줍고 까닭을 말한다', () => {
  const at = (place, id, over = {}) => {
    const rs = Object.assign(createEmptyRegionState('hoenn'), { completedStages: [place], ...over });
    rs.stageId = place;
    // What lies in a town is listed by the town.
    const here = world.stageToTownId[place] || place;
    const lockKo = countFinds(world, rs, here, db).items.find((x) => x.id === id).lockKo;
    for (let i = 0; i < 60 && lookAround(db, world, rs, here); i += 1);
    return [rs.collectedItems.includes(id), lockKo];
  };
  const { bikeLockKo } = world.config.finds;
  expect(at('hn_tw_littleroot', 'hn_littleroottown_f3')).toEqual([false, '이야기가 더 나아가면 얻을 수 있어요']);
  expect(at('hn_tw_littleroot', 'hn_littleroottown_f3', { completedStages: ['hn_tw_littleroot', 'hn08_eon_flute'] })).toEqual([true, '']);
  expect(at('hn_granite_cave', 'hn_granitecave_f3')).toEqual([false, bikeLockKo]);
  expect(at('hn_granite_cave', 'hn_granitecave_f3', { bag: { 'acro-bike': 1 } })).toEqual([false, bikeLockKo]);
  expect(at('hn_granite_cave', 'hn_granitecave_f3', { bag: { 'mach-bike': 1 } })).toEqual([true, '']);
  expect(at('hn_rt111', 'hn_route111_f9')).toEqual([false, '고고고글이 있으면 닿을 수 있어요']);
  expect(at('hn_rt111', 'hn_route111_f9', { bag: { 'go-goggles': 1 } })).toEqual([true, '']);
});
