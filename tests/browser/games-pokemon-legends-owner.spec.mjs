/** Which region a legendary or mythical Pokémon lives in: five regions, 48 species, nobody twice. Sinnoh hands out its own fourteen only. */
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { gameData } from './games-kit.mjs';

const span = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const OWNER = { kanto: [144, 145, 146, 150, 151], johto: [243, 244, 245, 249, 250, 251], hoenn: span(377, 386), sinnoh: span(480, 493), unova: [494, ...span(638, 649)] };
const LEGENDS = Object.values(OWNER).flat();
const dex = gameData('pokedex');
const no = (key) => dex.species[key]?.dexId ?? (Number.parseInt(key, 10) || 0);

/** Every `key` of `o` with where it stands, but not what a trainer brings nor a slot a swarm takes away. */
function* keys(o, at = '') {
  if (!o || typeof o !== 'object') return;
  if (!Array.isArray(o) && o.key != null && !(o.rate < 0)) yield [no(String(o.key)), at];
  for (const [k, v] of Object.entries(o)) if (k !== 'party') yield* keys(v, `${at}/${k}`);
}
/** What a region hands out: [dex number, where]. */
function sources(region) {
  const world = gameData(`${region.id}_world`);
  const out = (region.starterIds || []).map((key) => [no(key), 'starterIds']);
  for (const s of gameData(`${region.id}_story`).stages) {
    out.push(...keys(s.encounters, `${s.id}/encounters`));
    for (const v of [s, ...Object.values(s.variants?.map || {})]) {
      if (v.wildBoss?.catchable) out.push([no(v.wildBoss.key), `${s.id}/wildBoss`]);
      for (const r of v.roamers || (v.roamer ? [v.roamer] : [])) out.push([no(String(r.key ?? r)), `${s.id}/roamer`]);
    }
  }
  for (const part of ['towns', 'gifts', 'people', 'config']) out.push(...keys(world[part], part));
  return out;
}

// 35 + 13 of the fifth generation (L-121): Victini, and Cobalion to Genesect.
test('다섯 지방의 전설·환상 48종은 주인이 하나씩이고, 도감의 전설 표시와 맞는다', () => {
  expect(LEGENDS).toHaveLength(48);
  expect(new Set(LEGENDS).size).toBe(48);
  expect(Object.fromEntries(Object.entries(OWNER).map(([id, list]) => [id, list.length]))).toEqual({ kanto: 5, johto: 6, hoenn: 10, sinnoh: 14, unova: 13 });
  const marked = new Set(Object.values(dex.species).filter((s) => s.isLegendary || s.isMythical).map((s) => s.dexId));
  expect([...marked].filter((n) => !LEGENDS.includes(n))).toEqual([]);
  expect(OWNER.sinnoh.filter((n) => !marked.has(n))).toEqual([]);
});

test('이야기가 있는 지방은 자기 전설을 모두 주고, 남의 전설은 하나도 주지 않는다', () => {
  const open = gameData('regions').filter((r) => r.startStageId);
  expect(open.map((r) => r.id)).toContain('sinnoh');
  for (const region of open) {
    const got = sources(region);
    expect(got.length, region.id).toBeGreaterThan(300);
    expect(got.filter(([n]) => LEGENDS.includes(n) && !OWNER[region.id].includes(n)), region.id).toEqual([]);
    const own = new Set(got.map(([n]) => n));
    // Phione only hatches from an egg of Manaphy.
    expect(OWNER[region.id].filter((n) => !own.has(n) && n !== 489), region.id).toEqual([]);
  }
});

test('시설이 주는 포켓몬에도 전설이 없다', () => {
  // Their tables are mostly private to the module, so the source itself is read.
  const found = ['honey', 'safari', 'resort', 'battlezone', 'game_corner', 'poffin', 'radar', 'wild', 'fishing', 'underground', 'berries', 'people']
    .flatMap((name) => [...readFileSync(new URL(`../../public/v2/games/pokemon/engine/${name}.mjs`, import.meta.url), 'utf8').matchAll(/['"](\d{3})['"]/g)]
      .filter(([, n]) => LEGENDS.includes(Number(n))).map(([, n]) => `${name} ${n}`));
  expect(found).toEqual([]);
});

test('예전 신오 저장: 이미 잡은 다른 지방 전설 여섯 종은 남고, 떠도는 것만 떠난다', () => {
  const db = { pokedex: dex, moves: gameData('moves'), abilities: gameData('abilities'), items: gameData('items'), rules: gameData('rules') };
  const others = ['144', '145', '146', '377', '378', '379'];
  const rs = createEmptyRegionState('sinnoh');
  rs.party = others.map((key) => createMon(db, key, 50));
  rs.boxes[0][0] = createMon(db, '144', 60);
  rs.pokedexCaught = [...others];
  rs.roamers = { 144: { key: '144' }, 481: { key: '481' } };
  const now = normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'sinnoh');
  expect(now.party.map((m) => m.key)).toEqual(others);
  expect(now.boxes[0][0]).toMatchObject({ key: '144', level: 60 });
  expect(now.pokedexCaught).toEqual(expect.arrayContaining(others));
  expect(Object.keys(now.roamers)).toEqual(['481']);
});

test('레지기가스는 유적의 조각 세 개로 열린다', () => {
  const world = gameData('sinnoh_world');
  const pieces = Object.values(world.questItems).map((q) => q.item).filter((slug) => /^regi-\w+-piece$/.test(slug));
  expect(new Set(pieces).size).toBe(3);
  const gate = Object.values(world.gates).flat().find((g) => g.to === 'pg_regigigas');
  const lead = world.leads.find((l) => l.stageId === 'pg_regigigas');
  for (const slug of pieces) expect(JSON.stringify([gate, lead])).toContain(slug);
  expect(readFileSync(new URL('../../public/v2/games/pokemon/data/sinnoh_story.json', import.meta.url), 'utf8')).not.toMatch(/"key":\s*"(?:377|378|379)"/);
});
