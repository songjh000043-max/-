/**
 * The one place where the numbers of the whole game are counted: `games-census.json` against the data, to the exact number (L-121).
 * Another spec that needs one of them asks `readCensus()`. Data only, no page.
 */
import { test, expect } from '@playwright/test';
import { megaFormsActive } from '../../public/v2/games/pokemon/engine/mega.mjs';
import { closedRegions, gameData, openRegions, othersOf, readCensus, readRegions, startedRegions } from './games-kit.mjs';

const census = readCensus();
const [pokedex, items, moves, abilities, regions] = ['pokedex', 'items', 'moves', 'abilities', 'regions'].map(gameData);
const { arceusExempt, megaForms, otherRegionKo, species } = pokedex;
const all = Object.values(species);
const size = (o) => Object.keys(o).length;
const tally = (list) => list.reduce((n, x) => ({ ...n, [x]: (n[x] || 0) + 1 }), {});
const twice = (list) => list.filter((x, i) => list.indexOf(x) !== i);

const STATS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
/** The effort a species would give by its base stats alone: the highest one(s), 1 to 3 by their total (as in `species`). */
const guess = ({ baseStats }) => {
  const total = STATS.reduce((n, k) => n + baseStats[k], 0);
  const top = Math.max(...STATS.map((k) => baseStats[k]));
  return Object.fromEntries(STATS.filter((k) => baseStats[k] === top).map((k) => [k, total >= 530 ? 3 : total >= 450 ? 2 : 1]));
};

/** Every field of the census, counted from the data. */
const COUNTED = {
  species: () => size(species),
  baseSpecies: () => Object.entries(species).filter(([key, sp]) => key === String(sp.dexId)).length,
  items: () => size(items),
  moves: () => size(moves),
  abilities: () => size(abilities),
  hiddenAbilities: () => all.filter((sp) => sp.hiddenAbility).length,
  wildHeldItems: () => all.filter((sp) => sp.heldItems).length,
  evExceptions: () => all.filter((sp) => { const by = guess(sp); return STATS.some((k) => (sp.evYield[k] || 0) !== (by[k] || 0)); }).length,
  evTotals: () => Object.fromEntries(STATS.map((k) => [k, all.reduce((n, sp) => n + (sp.evYield[k] || 0), 0)])),
  otherRegionKoTotal: () => size(otherRegionKo),
  otherRegionKoByRegion: () => tally(Object.values(otherRegionKo)),
  arceusExempt: () => arceusExempt.length,
  megaFormsTotal: () => size(megaForms),
  megaFormsActive: () => megaFormsActive({ pokedex }).length,
  openRegions: () => regions.filter((r) => r.playable === true).map((r) => r.id),
  startedRegions: () => regions.filter((r) => r.startStageId).map((r) => r.id),
};

test('센서스의 칸은 모두 여기서 세고, 칸마다 까닭이 적혀 있다', () => {
  const { _notes, ...fields } = census;
  expect(Object.keys(fields).sort()).toEqual(Object.keys(COUNTED).sort());
  for (const field of ['_', ...Object.keys(COUNTED)]) expect(_notes[field], field).toMatch(/[가-힣]/);
  expect(Object.keys(_notes).filter((k) => k !== '_' && !(k in COUNTED))).toEqual([]);
});

for (const [field, count] of Object.entries(COUNTED)) {
  test(`센서스 ${field}: 자료와 정확히 같다`, () => {
    expect(census[field], `${field}: 자료가 까닭 있게 바뀌었으면 games-census.json의 수와 _notes를 함께 고친다(L-121)`).toEqual(count());
  });
}

test('종: 다른 모습은 모두 기본 종에 딸려 있고, 전국번호가 겹치는 기본 종이 없다', () => {
  expect(Object.entries(species).filter(([key, sp]) => sp.key !== key).map(([key]) => key)).toEqual([]);
  const base = all.filter((sp) => sp.key === String(sp.dexId)).map((sp) => sp.dexId);
  expect(twice(base)).toEqual([]);
  expect(all.filter((sp) => !base.includes(sp.dexId)).map((sp) => sp.key)).toEqual([]);
});

test('메가진화: 원종이 있어도 미뤄 둔(pending) 모습은 세지 않고, 그림이 아직 없는 둘뿐이다', () => {
  const pending = Object.keys(megaForms).filter((key) => megaForms[key].pending);
  expect(pending).toEqual(['531-mega', '719-mega']);
  expect(megaFormsActive({ pokedex }).map(([key]) => key)).toEqual(Object.keys(megaForms).filter((key) => !pending.includes(key)));
});

test('다른 지방의 종: 모두 있는 종이고, 적힌 곳이 regions.json의 지방 이름이며, 지방마다의 수를 더하면 전체다', () => {
  const names = regions.map((r) => r.nameKo);
  expect(Object.entries(otherRegionKo).filter(([key, ko]) => !species[key] || !names.includes(ko))).toEqual([]);
  expect(Object.values(census.otherRegionKoByRegion).reduce((a, b) => a + b, 0)).toBe(census.otherRegionKoTotal);
});

test('시작의 방에서 빼는 종: 겹치지 않고 모두 있는 종이다', () => {
  expect(twice(arceusExempt)).toEqual([]);
  expect(arceusExempt.filter((key) => !species[key])).toEqual([]);
});

test('지방: 열린 지방은 모두 이야기가 있고, 헬퍼가 같은 목록을 준다', () => {
  expect(readRegions()).toEqual(regions);
  expect([openRegions(), startedRegions()]).toEqual([census.openRegions, census.startedRegions]);
  expect(census.openRegions.filter((id) => !census.startedRegions.includes(id))).toEqual([]);
  expect([...openRegions(), ...closedRegions()].sort()).toEqual(regions.map((r) => r.id).sort());
  for (const id of census.startedRegions) expect([...othersOf(id), id].sort(), id).toEqual([...census.startedRegions].sort());
  // Every region that has begun has a regional Pokédex of its own, and no other has.
  expect(Object.keys(pokedex.dexes).sort()).toEqual(regions.filter((r) => r.startStageId).map((r) => r.dexId).sort());
});
