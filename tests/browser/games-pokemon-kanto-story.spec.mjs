import { test, expect } from '@playwright/test';
import { gameData } from './games-kit.mjs';

const story = gameData('kanto_story');
const world = gameData('kanto_world');
const { stages } = story;
const stage = (id) => stages.find((s) => s.id === id);
const lines = (s) => [...s.dialogues, ...Object.values(s.scenes || {}).flat(), ...s.afterDialogues];
const size = (t) => t.replace(/\{\w+\}/g, '가나다').length;

test('144스테이지의 대사는 한 줄 56자 안이고 채우지 못한 빈칸이 없다', () => {
  expect(stages).toHaveLength(144);
  const known = ['player', 'rival', 'starter', 'rivalStarter', 'assistant'];
  const bad = stages.flatMap((s) => lines(s).filter((l) => !l.text.trim() || size(l.text) > 56 || [...l.text.matchAll(/\{([^}]*)\}/g)].some((m) => !known.includes(m[1]))).map((l) => `${s.id}: ${l.text}`));
  expect(bad).toEqual([]);
  expect(JSON.stringify([story, world])).not.toContain('{term:');
});

test('라이벌의 이름은 글에 박혀 있지 않고, 장소 이름에 방면을 쓰지 않는다', () => {
  // RG-06 lets the player name him, so every text has to follow (the Earth Badge is called 그린배지).
  const fixed = [];
  const walk = (v, at) => {
    if (typeof v === 'string') { if (/그린(?!배지)|방면/.test(v)) fixed.push(`${at}: ${v}`); } else if (v && typeof v === 'object') for (const k of Object.keys(v)) walk(v[k], `${at}.${k}`);
  };
  walk(story, 'story');
  walk(world, 'world');
  expect(fixed).toEqual([]);
  expect(['kt04_cerulean_rival', 'kt13_route_22_rival', 'kt14_champion_green', 'krt_route_22_rival'].map((id) => stage(id).nameKo)).toEqual(['블루시티 · 다리 앞의 {rival}', '22번도로 · 다시 만난 {rival}', '챔피언 {rival}', '22번도로 · {rival}']);
});

test('이야기에 꼭 필요한 스테이지는 비어 있지 않다', () => {
  const empty = stages.filter((s) => !lines(s).length && !s.boss && !s.wildBoss && !s.starterRival).map((s) => s.id);
  expect(empty).toEqual(['kt06_route_10_south', 'krt_route_21', 'kpg_outcast_island']);
});

test('배경이나 발판이 바뀌는 줄에는 장면 전환이 있다', () => {
  const bad = [];
  for (const s of stages) {
    for (const list of [s.dialogues, ...Object.values(s.scenes || {}), s.afterDialogues]) {
      let look = '';
      for (const l of list) {
        const now = [l.bg, l.enemyGround, l.playerGround].join();
        if (now !== look && now !== ',,' && !l.sceneCut) bad.push(`${s.id}: ${l.text}`);
        look = now;
      }
    }
  }
  expect(bad).toEqual([]);
});

test('그린 스타팅 갈래는 여덟 번의 대결과 강화 리그에서 모두 셋씩, 27팀이다', () => {
  const teams = stages.flatMap((s) => Object.entries(s.starterRival || s.rivalBranches || {}).map(([slug, r]) => [slug, r.party]));
  const champion = Object.entries(stage('kt14_champion_green').boss.partyByStarter);
  const all = [...teams, ...champion];
  expect(all).toHaveLength(27);
  for (const slug of ['bulbasaur', 'charmander', 'squirtle']) expect(all.filter(([k]) => k === slug)).toHaveLength(9);
});

test('주민과 선물의 도구와 말이 빠짐없고 받은 화석만 되살린다', () => {
  const ids = [...world.people, ...world.gifts].map((p) => p.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const p of world.people) for (const k of ['lineKo', 'afterKo', 'waitKo']) if (p[k]) expect(size(p[k]), `${p.id} ${k}`).toBeLessThanOrEqual(56);
  const fossil = Object.fromEntries(world.gifts.filter((g) => g.facility === 'fossil_lab').map((g) => [g.key, g.need.item]));
  expect(fossil).toEqual({ 138: 'helix-fossil', 140: 'dome-fossil', 142: 'old-amber' });
  const rest = world.gifts.filter((g) => g.stageId === 'kpg_national_dex');
  expect(rest.map((g) => [g.key, g.when.not])).toEqual([['1', 'bulbasaur'], ['4', 'charmander'], ['7', 'squirtle']]);
});

test('더듬는 말에는 쉼표가 있다', () => {
  // `그 그건`: one syllable said twice. A pause apart from a word that only begins alike (`이 이름`, `잘 자란`).
  const all = JSON.stringify(story);
  expect(all.match(/(?<![가-힣])(그 그(건|런|렇)|으 으|우 우|자 자네|나 나[는를]|너 너는|이 이(상한|제|건 |쪽을|기면)|제 제길|크 크|뭐 뭐|누 누나)/g) || []).toEqual([]);
});
