/** The Safari Zone of Hoenn is a road like any other: free to enter, ordinary battles with the balls of the bag, four areas to choose from. Nothing of the Safari Game of the other regions is switched on. */
import { test, expect } from '@playwright/test';
import { createBattle, stepBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { gateCost } from '../../public/v2/games/pokemon/engine/points.mjs';
import { hasFeature, registerRegions } from '../../public/v2/games/pokemon/engine/region.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { getStage, getStageGates } from '../../public/v2/games/pokemon/engine/story.mjs';
import { drawWild, wildBattleOpts, wildSpots } from '../../public/v2/games/pokemon/engine/wild.mjs';
import { gameData } from './games-kit.mjs';

const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items', 'rules', 'regions'].map((name) => [name, gameData(name)]));
registerRegions(shared.regions);
const db = { ...shared, region: shared.regions.find((r) => r.id === 'hoenn'), story: gameData('hoenn_story'), world: gameData('hoenn_world'), rules: { ...shared.rules, ...gameData('hoenn_rules') } };
const PLACE = 'hn_safari_zone';
const AREAS = ['nw', 'nw-tall', 'ne', 'ne-tall', 'sw', 'sw-tall', 'se', 'se-tall'];
const stage = getStage(db, PLACE);
const save = (over = {}) => normalizeRegionState(Object.assign(createEmptyRegionState('hoenn'), {
  started: true, stageId: PLACE, badges: db.rules.badges.map((b) => b.id), hms: db.rules.hms.map((h) => h.id), party: [createMon(db, '254', 60)], bag: { 'master-ball': 1 }, money: 0,
}, over), 'hoenn');

test('사파리볼도 걸음 수도 입장료도 없다: 121번도로에서 보통 길처럼 들어간다', () => {
  expect(hasFeature(db, 'safari')).toBe(false);
  const towns = db.world.towns.flatMap((t) => t.facilities || []);
  expect(towns).not.toContain('safari');
  expect(stage.dialogues.map((d) => d.text).join(' ')).toContain('입장료는 무료!');
  expect(JSON.stringify(stage)).not.toMatch(/사파리볼|걸음/);
  const rs = save({ stageId: 'hn_rt121' });
  const way = getStageGates(db, db.world, rs, 'hn_rt121').find((g) => g.to === PLACE);
  expect(way?.unlocked).toBe(true);
  expect(gateCost(db, db.world, 'hn_rt121', PLACE)).toBe(shared.rules.pointCosts.gate); // the walk, as anywhere else
});

test('네 구역의 풀숲과 키 큰 풀숲 여덟 곳에서 저마다 그곳의 포켓몬을 만난다', () => {
  const rs = save();
  const open = wildSpots(db, stage, rs).filter((s) => s.open).map((s) => s.id);
  expect(open).toEqual(expect.arrayContaining(AREAS));
  expect(open).not.toContain('dexnav'); // only by a call at the point exchange
  const lone = AREAS.map((id) => {
    const pool = stage.encounters.pool.filter((e) => e.spot === id);
    expect(pool.reduce((n, e) => n + e.rate, 0), id).toBe(100);
    for (let i = 0; i < 12; i += 1) expect(pool.map((e) => String(e.key)), id).toContain(String(drawWild(db, stage, rs, { spotId: id }).mon.key));
    return pool.map((e) => e.key).find((key) => !['44', '84', '54'].includes(key));
  });
  expect(new Set(lone).size).toBe(8); // each area has somebody of its own
});

test('만나면 보통 배틀이다: 가방의 볼로 잡고, 도망칠 때까지 기다리지 않는다', () => {
  const rs = save();
  const opts = wildBattleOpts(drawWild(db, stage, rs, { spotId: 'se-tall' }), PLACE);
  expect([opts.kind, opts.catchable, opts.special ?? null]).toEqual(['wild', true, null]);
  const battle = createBattle(db, { ...opts, regionState: rs });
  expect(stepBattle(db, battle, { type: 'ball', itemSlug: 'master-ball' }, rs).outcome).toBe('caught');
  expect(rs.bag['master-ball'] || 0).toBe(0);
});
