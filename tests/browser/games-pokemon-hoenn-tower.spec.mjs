/** The battle house of Hoenn on the rules every region shares: single and super single, the lady of the 20th and the 50th win, no legends, Mega Evolution, its shelf and its tutor. The facilities of the other regions stay as they are. */
import { test, expect } from '@playwright/test';
import * as F from '../../public/v2/games/pokemon/engine/frontier.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { registerRegions } from '../../public/v2/games/pokemon/engine/region.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { gameData } from './games-kit.mjs';

const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items', 'rules', 'regions'].map((name) => [name, gameData(name)]));
registerRegions(shared.regions);
const own = gameData('hoenn_frontier');
const db = {
  ...shared, region: shared.regions.find((r) => r.id === 'hoenn'), story: gameData('hoenn_story'), world: gameData('hoenn_world'), rules: { ...shared.rules, ...gameData('hoenn_rules') }, frontier: own,
};
const data = { ...gameData('frontier'), ...own }; // as `loadFrontier('hoenn')`
const { species, megaForms } = shared.pokedex;
const save = (over = {}) => normalizeRegionState({
  ...createEmptyRegionState('hoenn'), started: true, championCleared: true, bag: { 'mega-bracelet': 1 },
  party: [createMon(db, '254', 70, { heldItem: 'sceptilite' }), createMon(db, '350', 60), createMon(db, '306', 55, { heldItem: 'leftovers' }), createMon(db, '384', 80)], ...over,
}, 'hoenn');
const reopen = (rs) => normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'hoenn');
const dice = (seed) => { let n = seed; return () => { n = (n * 16807) % 2147483647; return n / 2147483647; }; };
/** Wins on until `upto` in a row; `seen(next, n)` looks at every opponent. The save is closed and opened again after each round. */
function win(start, upto, seen = () => {}) {
  let rs = start;
  const rng = dice(11);
  while (rs.frontier.run && rs.frontier.run.streak < upto) {
    F.prepareNext(db, data, rs, rng);
    seen(rs.frontier.run.next);
    F.beginBattle(db, rs);
    F.finishBattle(db, rs, 'win');
    if (rs.frontier.run.phase === 'round') F.nextRound(rs);
    rs = reopen(rs);
  }
  return rs;
}

test('자료: 두 시설과 트레이너, 세트의 포켓몬·도구·기술이 모두 있고 전설은 없다', () => {
  expect(F.frontierPlaces(data).map((f) => f.id)).toEqual(['maison', 'maison_super']);
  expect([F.placeKo(data), F.brainKo(data)]).toEqual(['배틀하우스', '배틀샤틀레느']);
  for (const set of [...own.moreSets, ...Object.values(own.brains).flatMap((b) => Object.values(b).flat())]) {
    const sp = species[set.key];
    expect([Boolean(sp), sp.isLegendary || sp.isMythical || false], set.key).toEqual([true, false]);
    expect(shared.items[set.item], `${set.key} ${set.item}`).toBeTruthy();
    for (const slug of set.moves) expect(shared.moves[slug], `${set.key} ${slug}`).toBeTruthy();
    if (set.mega) expect(Object.values(megaForms).some((m) => m.base === set.key && m.item === set.item), `${set.key} ${set.item}`).toBe(true);
  }
  expect(own.brains.maison_super[2].map((s) => s.key)).toEqual(['350', '373', '376']); // Milotic, Salamence, Metagross
});

test('들어가기: 전설은 나갈 수 없고, 슈퍼싱글은 싱글 20연승 뒤에 열린다. 배틀타워는 여기에 없다', () => {
  const rs = save();
  expect(F.checkEntry(db, rs, 'maison', [0, 1, 2]).ok).toBe(true);
  expect(F.checkEntry(db, rs, 'maison', [0, 1, 3])).toMatchObject({ ok: false });
  expect(F.facilityLock(rs, 'maison')).toBe('');
  expect(F.facilityLock(rs, 'maison_super')).toContain('20연승');
  for (const facility of ['maison_super', 'tower']) expect(F.startRun(db, data, rs, { facility, picks: [0, 1, 2] }, dice(3)).ok, facility).toBe(false);
  expect(rs.frontier.run ?? null).toBeNull();
});

test('싱글 20연승째와 슈퍼싱글 50연승째에 라뉴이를 만나 은·금 프린트를 받는다. 파티는 그대로다', () => {
  let rs = save();
  const before = JSON.stringify(rs.party);
  const met = { brains: [], megas: [] };
  const look = (next) => {
    if (next.brain) met.brains.push([next.n, next.team.map((m) => m.key).sort()]);
    const megas = next.team.filter((m) => m.megaPlan);
    expect(megas.length, `${next.n}번째`).toBeLessThanOrEqual(1);
    if (megas.length) met.megas.push(next.n);
    expect(next.team.some((m) => species[m.key].isLegendary || species[m.key].isMythical), `${next.n}번째`).toBe(false);
    expect(next.trainer.titleKo, `${next.n}번째`).toBeTruthy();
  };
  expect(F.startRun(db, data, rs, { facility: 'maison', picks: [0, 1, 2] }, dice(5)).ok).toBe(true);
  rs = win(rs, 20, look);
  expect(met.brains).toEqual([[20, ['326', '40', '432']]]);
  expect(met.megas).toEqual([]);
  expect([F.bestOf(rs.frontier, 'maison'), F.printOf(rs.frontier, 'maison')]).toEqual([20, 'silver']);
  F.forfeitRun(rs);
  F.leaveRun(rs);
  expect(F.facilityLock(rs, 'maison_super')).toBe('');
  met.brains = [];
  expect(F.startRun(db, data, rs, { facility: 'maison_super', picks: [0, 1, 2] }, dice(5)).ok).toBe(true);
  rs = win(rs, 50, look);
  expect(met.brains).toEqual([[50, ['350', '373', '376']]]);
  expect(F.printOf(rs.frontier, 'maison_super')).toBe('gold');
  expect(rs.frontier.bp).toBeGreaterThan(0);
  expect(JSON.stringify(rs.party)).toBe(before);
});

test('교환과 가르침: 이곳에만 있는 물건 열아홉, 기술 예순. BP가 모자라면 아무것도 주지 않는다', () => {
  const shelf = F.bpShop(data);
  expect(own.extraShop).toHaveLength(19);
  expect(new Set(shelf.map(([slug]) => slug)).size).toBe(shelf.length);
  for (const [slug, bp] of shelf) expect([Boolean(shared.items[slug]), bp > 0], slug).toEqual([true, true]);
  expect(Object.keys(own.tutor)).toHaveLength(60);
  for (const slug of Object.keys(own.tutor)) expect(shared.moves[slug], slug).toBeTruthy();
  const rs = save();
  rs.frontier = F.normalizeFrontier({ ...rs.frontier, bp: 31 });
  expect(F.buyWithBp(db, rs, 'protector', data).ok).toBe(false);
  expect([rs.frontier.bp, rs.bag.protector ?? 0]).toEqual([31, 0]);
  rs.frontier.bp = 32;
  expect(F.buyWithBp(db, rs, 'protector', data).ok).toBe(true);
  expect([rs.frontier.bp, rs.bag.protector]).toEqual([0, 1]);
});

test('다른 지방: 시설 다섯과 이름, 빈 저장의 모양이 그대로다', () => {
  for (const other of [gameData('frontier'), { ...gameData('frontier'), ...gameData('johto_frontier') }]) {
    expect(F.frontierPlaces(other).map((f) => f.id)).toEqual(F.FACILITY_IDS);
    expect([F.placeKo(other), F.brainKo(other)]).toEqual(['배틀프런티어', '프런티어 브레인']);
  }
  const empty = F.normalizeFrontier();
  expect(Object.keys(empty.best)).toEqual([...F.FACILITY_IDS]);
  expect(JSON.stringify(empty)).not.toContain('maison');
});
