/** Hoenn, Wave 2-C: the trainers of its roads, seas and halls, their stronger teams and the stronger League. Data against the engine that reads it; no page. */
import { test, expect } from '@playwright/test';
import { existsSync } from 'node:fs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { getRematchableTrainers, trainerScene } from '../../public/v2/games/pokemon/engine/story.mjs';
import { mustCount, mustExtras, rematchTeam } from '../../public/v2/games/pokemon/engine/trainers.mjs';
import { gameData } from './games-kit.mjs';

const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items', 'rules'].map((name) => [name, gameData(name)]));
const story = gameData('hoenn_story');
const rematches = gameData('hoenn_rematches');
const db = { ...shared, region: gameData('regions').find((r) => r.id === 'hoenn'), rules: { ...shared.rules, ...gameData('hoenn_rules') }, story, world: gameData('hoenn_world'), rematches };
const stage = (id) => story.stages.find((s) => s.id === id);
/** Tate stands before his sister Liza and belongs to the gym's story. */
const all = story.stages.flatMap((s) => [...s.trainers, ...(s.extraTrainers || [])].map((t) => ({ ...t, at: s }))).filter((t) => t.id !== 'leader_tate');
const byId = new Map(all.map((t) => [t.id, t]));
const extras = story.stages.flatMap((s) => (s.extraTrainers || []).map((t) => [s.id, t.id, t.hm]));
const hmIds = db.rules.hms.map((h) => h.id);
const asset = (path) => existsSync(new URL(`../../public/v2/games/pokemon/assets/${path}`, import.meta.url));

/** Those with several teams who never ask for a rematch in the original (12): the later teams are their stronger ones here. */
const LATER = ['aroma_lady_carnation', 'bug_maniac_felix', 'dragon_tamer_nicolas', 'fairy_tale_girl_josephine', 'free_diver_arzu', 'interviewers_gabby_ty_111',
  'interviewers_gabby_ty_118', 'interviewers_gabby_ty_120', 'old_couple_john_jay', 'poke_maniac_kelvin', 'rich_boy_antoin', 'secret_base_expert_aarune'];

/** What is wrong with a team: species, level, moves, held item, ability. */
function teamFaults(name, party) {
  const bad = [];
  if (!(party.length >= 1 && party.length <= 6)) bad.push(`${name}: ${party.length}마리`);
  party.forEach((m, i) => {
    const at = `${name} ${i + 1}`;
    if (!shared.pokedex.species[m.key]) bad.push(`${at}: 없는 종 ${m.key}`);
    if (!(m.level >= 1 && m.level <= 100)) bad.push(`${at}: 레벨 ${m.level}`);
    if (m.moves && !(m.moves.length >= 1 && m.moves.length <= 4 && m.moves.every((x) => shared.moves[x]))) bad.push(`${at}: 기술 ${m.moves}`);
    if (m.heldItem && !shared.items[m.heldItem]) bad.push(`${at}: 도구 ${m.heldItem}`);
    if (m.ability && !shared.abilities[m.ability]) bad.push(`${at}: 특성 ${m.ability}`);
  });
  return bad;
}

test('일반 트레이너 355명: 이름·직업·그림·팀이 온전하고 한 번씩만 나온다', () => {
  expect([all.length, byId.size]).toEqual([355, 355]);
  const bad = all.flatMap((t) => [
    ...(t.nameKo && t.jobKo && t.role === 'trainer' && t.prizeMult >= 1 ? [] : [`${t.id}: 빈칸`]),
    ...(asset(t.sprite) ? [] : [`${t.id}: ${t.sprite}`]),
    ...((t.healItems || []).filter((x) => !shared.items[x]).map((x) => `${t.id}: ${x}`)),
    ...teamFaults(t.id, t.party),
  ]);
  expect(bad).toEqual([]);
  for (const t of all) for (const m of t.party) expect(createMon(db, m.key, m.level, { moves: m.moves }).moves.length, t.id).toBeGreaterThan(0);
});

test('대사 세 줄: 비지 않고 56자 이하, 괄호 조사와 남은 표시가 없다', () => {
  const bad = [];
  for (const t of all) for (const key of ['intro', 'outro', 'rematchLineKo']) {
    const text = (t[key] || '').replace(/\{(player|rival)\}/g, '○○○');
    if (!text.trim() || text.length > 56 || /[{}]|\((이|가|을|를|은|는|과|와)\)/.test(text)) bad.push(`${t.id} ${key}: ${text}`);
  }
  expect(bad).toEqual([]);
});

test('여럿이 서는 팀은 이어지는 1:1: 더블 표시가 없다', () => {
  expect(all.filter((t) => 'double' in t || 'tag' in t || t.withIds).map((t) => t.id)).toEqual([]);
  expect(all.filter((t) => t.nameKo.includes('&') && t.party.length < 2).map((t) => t.id)).toEqual([]);
});

test('물 위에는 헤엄치거나 낚시하거나 잠수하는 사람만 선다', () => {
  const bad = all.filter((t) => /water/.test(trainerScene(t.at, t).enemyGround) && !/swimmer|tuber|sailor|fisher|diver|sis_?and_?bro/.test(t.sprite));
  expect(bad.map((t) => `${t.id} ${t.sprite}`)).toEqual([]);
  expect(all.filter((t) => t.bg && ![t.bg, t.enemyGround, t.playerGround].every((x) => x && asset(x))).map((t) => t.id)).toEqual([]);
});

test('물·폭포·바닷속의 43명은 조건이 붙어 길을 막지 않는다', () => {
  expect(extras.filter(([, , hm]) => !hmIds.includes(hm))).toEqual([]);
  // Surf was 15: the four on the far bank of Route 103 (Daisy, Amy and Liv, Miguel, Andrew) are only met over the water (L-121).
  expect(['surf', 'waterfall', 'dive'].map((hm) => extras.filter((e) => e[2] === hm).length)).toEqual([19, 4, 20]);
  expect(story.stages.flatMap((s) => s.trainers).filter((t) => t.hm).map((t) => t.id), '`trainers`의 hm은 읽히지 않는다').toEqual([]);
  // In a town and at the Battle Resort nobody stands in the way: who waits there is met by choice.
  for (const id of ['hn_tw_fortree', 'hn_pg_battle_resort']) {
    expect(stage(id).extraTrainers.length, id).toBeGreaterThan(0);
    expect(mustExtras(stage(id)), id).toEqual([]);
    const rs = { stageId: id, stageProgress: { trainerIdx: 0 }, completedStages: [], trainerWins: {}, hms: [], bag: {} };
    expect(mustCount(db, rs, stage(id)).total, id).toBe(0);
  }
});

test('이끼시티체육관: 풍은 마지막에 서고 그 앞의 말도 함께 있다', () => {
  const { trainers, scenes } = stage('hn_gym_mossdeep');
  expect([trainers.length, trainers.at(-1).id]).toEqual([7, 'leader_tate']);
  expect(Object.keys(scenes).filter((k) => k.startsWith('trainer:'))).toEqual(['trainer:6']);
  expect(story.stages.flatMap((s) => s.trainers.filter((t) => t.id === s.boss?.id).map((t) => t.id)), '보스가 길에 또 서지 않는다').toEqual([]);
});

test('재대결 60명 217팀과 뒤에 더 센 팀이 있는 12명 36팀: 단계가 오를수록 약해지지 않는다', () => {
  const teams = Object.entries(rematches.trainers);
  const count = (list) => [list.length, list.flatMap(([, v]) => v).filter(Boolean).length];
  expect(teams.filter(([id]) => !byId.has(id) || byId.get(id).noRematch).map(([id]) => id), '응하지 않는 사람').toEqual([]);
  expect(count(teams.filter(([id]) => !LATER.includes(id)))).toEqual([60, 217]);
  expect(count(teams.filter(([id]) => LATER.includes(id)))).toEqual([12, 36]);
  const bad = [];
  for (const [id, tiers] of teams) {
    if (tiers.length > 5 || !tiers.at(-1)) bad.push(`${id}: 단계 ${tiers.length}`);
    let top = Math.max(...byId.get(id).party.map((m) => m.level));
    tiers.forEach((team, i) => {
      if (!team) return;
      bad.push(...teamFaults(`${id} ${i + 1}단계`, team.party));
      const now = Math.max(...team.party.map((m) => m.level));
      if (now < top) bad.push(`${id} ${i + 1}단계: Lv.${top} → ${now}`);
      top = now;
    });
  }
  expect(bad).toEqual([]);
});

test('엔진: 이긴 사람만 다시 겨루고, 빈 단계에서는 바로 아래 팀이 나온다', () => {
  const road = stage('hn_rt102');
  const rs = { stageId: road.id, stageProgress: { trainerIdx: 0 }, completedStages: [road.id], metTrainers: { [road.id]: road.trainers.map((_, i) => i) }, trainerWins: {}, bag: {}, hms: [] };
  expect(getRematchableTrainers(db, rs, road.id).map((t) => (t.trainer || t).id)).toContain('youngster_calvin');
  const twins = byId.get('twins_amy_liv');
  const steps = (n) => ({ ...db, world: { ...db.world, config: { ...db.world.config, seekerSteps: Array.from({ length: n }, () => ({ whenKo: '', item: 'vs-seeker' })) } } });
  const at = (level, won) => rematchTeam(steps(level), { bag: { 'vs-seeker': 1 }, trainerWins: { twins_amy_liv: won }, completedStages: [] }, twins);
  expect(at(5, 1).trainer.party.map((m) => [m.key, m.level])).toEqual([['311', 26], ['312', 26]]);
});

test('강화 리그: 사천왕 넷과 성호, 기술 넷씩', () => {
  const four = Object.entries(rematches.league);
  expect(four.map(([id]) => id)).toEqual(['elite_four_sidney', 'elite_four_phoebe', 'elite_four_glacia', 'elite_four_drake', 'champion_steven']);
  expect(four.flatMap(([id, t]) => teamFaults(id, t.party))).toEqual([]);
  expect(four.flatMap(([id, t]) => t.party.filter((m) => m.moves?.length !== 4).map((m) => `${id} ${m.key}`))).toEqual([]);
  const { wally_resort: again } = rematches.again;
  expect(again.id).toBe('wally_resort_again');
  expect(teamFaults(again.id, again.party)).toEqual([]);
  expect(again.party.filter((m) => m.moves.length !== 4)).toEqual([]);
});
