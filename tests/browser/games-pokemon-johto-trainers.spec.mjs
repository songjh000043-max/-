/** Johto, Wave 2: teams. The rematches as they are, and every trainer, boss and symbol of the story as soon as a stage has them. No page. */
import { test, expect } from '@playwright/test';
import { existsSync } from 'node:fs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { gameData } from './games-kit.mjs';

const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items', 'rules'].map((name) => [name, gameData(name)]));
const regions = gameData('regions');
const regionDb = (id) => ({ ...shared, region: regions.find((r) => r.id === id), rules: { ...shared.rules, ...gameData(`${id}_rules`) }, story: gameData(`${id}_story`), world: gameData(`${id}_world`) });
const johto = regionDb('johto');
const { moves, items, pokedex: { species } } = shared;
const rematches = gameData('johto_rematches');
const asset = (path) => existsSync(new URL(`../../public/v2/games/pokemon/assets/${path}`, import.meta.url));

/** What is wrong with a team, as lines. */
function teamFaults(db, name, { party, healItems = [] } = {}) {
  if (!Array.isArray(party) || !party.length || party.length > 6) return [`${name}: 파티 ${party?.length}`];
  const faults = healItems.filter((slug) => !items[slug]).map((slug) => `${name}: 도구 ${slug}`);
  for (const { key, level, heldItem, moves: own } of party) {
    const who = `${name} ${species[key]?.nameKo || key}`;
    if (!species[key]) { faults.push(`${who}: 없는 종`); continue; }
    if (!(Number.isInteger(level) && level >= 1 && level <= 100)) faults.push(`${who}: Lv.${level}`);
    if (heldItem && !items[heldItem]) faults.push(`${who}: 도구 ${heldItem}`);
    if (own && (!own.length || own.length > 4 || new Set(own).size !== own.length)) faults.push(`${who}: 기술 ${own}`);
    for (const slug of own || []) if (!moves[slug]) faults.push(`${who}: 없는 기술 ${slug}`);
    if (!createMon(db, key, level).moves.length) faults.push(`${who}: 기술이 없다`);
  }
  return faults;
}

function trainerFaults(db, at, t) {
  const name = `${at} ${t?.id}`;
  const faults = teamFaults(db, name, t);
  for (const f of ['id', 'nameKo', 'intro', 'outro']) if (!t?.[f]) faults.push(`${name}: ${f} 없음`);
  if (!asset(t?.sprite || '?')) faults.push(`${name}: 그림 ${t?.sprite}`);
  if (!(t?.prizeMult >= 0)) faults.push(`${name}: 상금 ${t?.prizeMult}`);
  return faults;
}

/** Every opponent of a story: stages without any are passed over, so a stage counts from the day it is filled. */
function storyFaults(db) {
  const faults = [];
  let checked = 0;
  for (const s of db.story.stages) {
    const rivals = Object.entries(s.starterRival || {});
    for (const t of [...(s.trainers || []), ...(s.boss ? [s.boss] : []), ...rivals.map(([, t]) => t)]) {
      checked += 1;
      faults.push(...trainerFaults(db, s.id, t));
    }
    const { wildBoss: w } = s;
    if (!w) continue;
    checked += 1;
    if (!species[w.key]) faults.push(`${s.id}: 없는 종 ${w.key}`);
    else if (!(w.level >= 1 && w.level <= 100)) faults.push(`${s.id} ${w.key}: Lv.${w.level}`);
    if (w.heldItem && !items[w.heldItem]) faults.push(`${s.id}: 도구 ${w.heldItem}`);
    for (const slug of w.moves || []) if (!moves[slug]) faults.push(`${s.id}: 없는 기술 ${slug}`);
  }
  return { faults, checked };
}

const levels = (t) => t.party.map((m) => `${species[m.key].nameKo} ${m.level}`).join(' · ');

test('관장 8명 재대결: 여섯 마리, 기술 넷, 회복약 셋', () => {
  expect(Object.keys(rematches.gym)).toEqual(['falkner', 'bugsy', 'whitney', 'morty', 'chuck', 'jasmine', 'pryce', 'clair'].map((n) => `leader_${n}`));
  for (const [id, t] of Object.entries(rematches.gym)) {
    expect(teamFaults(johto, id, t)).toEqual([]);
    expect([t.party.length, t.party.every((m) => m.moves.length === 4), t.healItems], id).toEqual([6, true, Array(3).fill('full-restore')]);
  }
  expect(levels(rematches.gym.leader_falkner)).toBe('찌르호크 50 · 야부엉 52 · 스왈로 52 · 돈크로우 54 · 패리퍼 48 · 피죤투 56');
  expect(levels(rematches.gym.leader_clair)).toBe('갸라도스 56 · 신뇽 52 · 프테라 52 · 킹드라 56 · 리자몽 52 · 망나뇽 60');
});

test('사천왕과 목호 강화팀, 석영고원의 실버 세 갈래', () => {
  expect(Object.keys(rematches.league)).toEqual(['elite_four_will', 'elite_four_koga', 'elite_four_bruno', 'elite_four_karen', 'champion_lance']);
  for (const [id, t] of Object.entries(rematches.league)) {
    expect(teamFaults(johto, id, t)).toEqual([]);
    expect([t.party.length, t.party.every((m) => m.moves.length === 4), t.healItems.length], id).toEqual([6, true, id === 'champion_lance' ? 4 : 2]);
  }
  expect(levels(rematches.league.champion_lance)).toBe('보만다 72 · 갸라도스 68 · 한카리아스 72 · 파비코리 73 · 리자몽 68 · 망나뇽 75');
  // The one that beats the player's own.
  expect(Object.entries(rematches.rival).map(([mine, t]) => [mine, t.party.length, t.party.at(-1).key, t.party.at(-1).level, t.healItems.length].join(' '))).toEqual([
    'chikorita 6 157 60 2', 'cyndaquil 6 160 60 2', 'totodile 6 154 60 2']);
  for (const [id, t] of Object.entries(rematches.rival)) expect(teamFaults(johto, `실버 ${id}`, t)).toEqual([]);
});

test('전화로 다시 겨루는 31명: 2·3·4단계 팀이 모두 있고 갈수록 강하다', () => {
  const all = Object.entries(rematches.trainers);
  expect(all).toHaveLength(31);
  const top = (t) => Math.max(...t.party.map((m) => m.level));
  for (const [id, teams] of all) {
    expect(teams, id).toHaveLength(3);
    teams.forEach((t, i) => expect(teamFaults(johto, `${id} ${i + 2}단계`, t)).toEqual([]));
    expect(top(teams[0]) < top(teams[2]), id).toBe(true);
  }
});

test('이야기의 상대: 채워진 스테이지부터 저절로 검사한다', () => {
  // The same check on a finished region shows that it looks at something, and that it finds what is broken.
  const sinnoh = storyFaults(regionDb('sinnoh'));
  expect(sinnoh.checked).toBeGreaterThan(150);
  expect(sinnoh.faults).toEqual([]);
  const broken = { id: 'x', nameKo: '가', titleKo: '나', intro: '다', outro: '라', sprite: 'trainers/lass.png', prizeMult: 1, party: [{ key: '9999', level: 5 }, { key: '16', level: 101, moves: ['no-such-move'], heldItem: 'no-such-item' }] };
  const stages = [{ id: 's', trainers: [broken], boss: null, wildBoss: { key: '0', level: 5 } }, { id: 'empty', trainers: [] }];
  expect(storyFaults({ ...johto, story: { stages } })).toMatchObject({ checked: 2, faults: { length: 5 } });

  const { faults } = storyFaults(johto);
  expect(faults).toEqual([]);
  // Legends that belong to other regions never stand in the way here.
  const away = ['144', '145', '146', '150', '151'];
  expect(johto.story.stages.filter((s) => away.includes(s.wildBoss?.key) || Number(s.wildBoss?.key) >= 377).map((s) => s.id)).toEqual([]);
});

test('재대결 명단은 이야기의 상대와 이어진다 (체육관과 리그가 모두 채워진 뒤)', () => {
  const { stages } = johto.story;
  const halls = stages.filter((s) => ['gym', 'league'].includes(s.type));
  expect(halls).toHaveLength(13);
  test.skip(!halls.every((s) => s.boss), 'W2-B가 관장과 사천왕을 채우기 전');
  const bosses = new Set(halls.map((s) => s.boss.id));
  expect([...Object.keys(rematches.gym), ...Object.keys(rematches.league)].filter((id) => !bosses.has(id))).toEqual([]);
  const everyone = new Set(stages.flatMap((s) => [...(s.trainers || []), ...(s.extraTrainers || [])]).map((t) => t.id));
  expect(Object.keys(rematches.trainers).filter((id) => !everyone.has(id))).toEqual([]);
});
