/** Hoenn, Wave 2-B: ten legends on both sides of the story, none of another region, and the rumours that lead to them. */
import { test, expect } from '@playwright/test';
import { fitsWhen } from '../../public/v2/games/pokemon/engine/people.mjs';
import { mustCatch } from '../../public/v2/games/pokemon/engine/story.mjs';
import { gameData } from './games-kit.mjs';

const { stages } = gameData('hoenn_story');
const { species } = gameData('pokedex');
const world = gameData('hoenn_world');
const stage = (id) => stages.find((s) => s.id === id);
const TEN = Array.from({ length: 10 }, (_, i) => String(377 + i));
const on = (s, variant) => ({ ...s, ...(s.variants?.map[variant] || {}) });

/** `{ key: [[stage, level], …] }` of everything legendary that can be had on one side. */
function legendsOf(variant) {
  const found = {};
  const add = (key, at, level) => { if (species[key].isLegendary || species[key].isMythical || TEN.includes(key)) (found[key] ||= []).push([at, level]); };
  for (const s of stages.map((x) => on(x, variant))) if (s.wildBoss) add(s.wildBoss.key, s.id, s.wildBoss.level);
  for (const g of world.gifts) if (fitsWhen(g.when, { variant })) add(g.key, g.stageId, g.level);
  return found;
}

const SAME = {
  377: [['hn_desert_ruins', 40]], 378: [['hn_island_cave', 40]], 379: [['hn_ancient_tomb', 40]], 384: [['hn_de_rayquaza', 70]], 385: [['hn_pg_jirachi', 50]],
  386: [['hn_de_deoxys', 80], ['hn_pg_deoxys_return', 80]],
};
const SIDES = {
  ruby: { 380: [['hn_pg_eon_lati', 30]], 381: [['hn05_southern_island_battle', 30]], 382: [['hn_pg_mirror_primal', 70]], 383: [['hn08_primal_legend', 45]] },
  sapphire: { 380: [['hn05_southern_island_battle', 30]], 381: [['hn_pg_eon_lati', 30]], 382: [['hn08_primal_legend', 45]], 383: [['hn_pg_mirror_primal', 70]] },
};
for (const [variant, own] of Object.entries(SIDES)) {
  test(`${variant}: 전설과 환상 10종을 모두 만나고, 다른 지방의 전설은 없다`, () => {
    const found = legendsOf(variant);
    expect(Object.keys(found).sort()).toEqual(TEN);
    expect(found).toEqual({ ...SAME, ...own });
  });
}

test('놓쳐도 잃지 않는다: 잡아야 끝나거나, 같은 자리나 돌아올 자리가 있다', () => {
  for (const id of ['hn_desert_ruins', 'hn_island_cave', 'hn_ancient_tomb', 'hn_de_rayquaza', 'hn_pg_jirachi', 'hn_pg_deoxys_return', 'hn_pg_eon_lati', 'hn_pg_mirror_primal']) {
    for (const variant of ['ruby', 'sapphire']) expect(mustCatch(on(stage(id), variant), { variant }), id).toBe(true);
  }
  for (const variant of ['ruby', 'sapphire']) expect(on(stage('hn08_primal_legend'), variant).wildBoss).toMatchObject({ returns: true, primal: true });
  expect(world.leads.find((l) => l.stageId === 'hn_pg_deoxys_return')).toMatchObject({ uncaught: ['386'], need: { stages: ['hn_de_epilogue'], rule: 'hoennLeagueCleared' } });
});

test('소문 8개는 포켓몬의 이름을 말하지 않고, 여는 조건이 설계도와 같다', () => {
  expect(world.leads.map((l) => l.stageId)).toEqual(['hn_desert_ruins', 'hn_island_cave', 'hn_ancient_tomb', 'hn_soaring_sky', 'hn_pg_eon_lati', 'hn_pg_mirror_primal', 'hn_pg_jirachi', 'hn_pg_deoxys_return']);
  const names = TEN.map((key) => species[key].nameKo);
  for (const l of world.leads) for (const name of names) expect([l.titleKo, l.hintKo, l.lockReasonKo, l.placeKo].join(' '), l.stageId).not.toContain(name);
  for (const l of world.leads.slice(0, 3)) expect([l.early, l.need.stages], l.stageId).toEqual([true, ['hn_regi_seal']]);
  expect(world.leads.find((l) => l.stageId === 'hn_pg_jirachi').need).toEqual({ stages: ['hn_de_epilogue'], rule: 'hoennDexReady' });
});

test('118번도로에서 태워 주는 쪽과 함께 가는 쪽은 서로 다르다', () => {
  const guide = (v) => new Set(on(stage('hn05_lati_rt118'), v).dialogues.map((l) => l.nameKo).filter((n) => /^라티/.test(n)));
  expect([[...guide('ruby')], [...guide('sapphire')]]).toEqual([['라티아스'], ['라티오스']]);
});
