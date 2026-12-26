/** Johto's Trainers: the 217 on the roads, the eight leaders with their badges, and Silver's six battles. */
import { existsSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { gameData } from './games-kit.mjs';

const { stages } = gameData('johto_story');
const byId = Object.fromEntries(stages.map((s) => [s.id, s]));
const { species } = gameData('pokedex');
const items = gameData('items');
const moves = gameData('moves');
const png = (path) => ['', 'assets/'].some((d) => existsSync(new URL(`../../public/v2/games/pokemon/${d}${path}`, import.meta.url)));
const size = (t) => [...t.replace(/\{\w+\}/g, '가가가')].length;
const met = stages.flatMap((s) => [...(s.trainers || []), ...(s.extraTrainers || [])].map((t) => ({ s, t })));
const bosses = stages.filter((s) => s.boss).map((s) => ({ s, t: s.boss }));
const rivals = stages.filter((s) => s.starterRival).flatMap((s) => Object.values(s.starterRival).map((t) => ({ s, t })));
const all = [...met, ...bosses, ...rivals];

test('일반 트레이너 217명: 이름이 있고 다시 만났을 때 할 말이 있다', () => {
  const common = met.filter(({ t }) => t.role === 'trainer' && !t.isSpecialTrainer);
  expect(common.length).toBe(217);
  expect(new Set(all.map(({ t }) => t.id)).size).toBe(all.length);
  for (const { s, t } of common) expect([t.nameKo, t.jobKo, t.rematchLineKo].every(Boolean), `${s.id} ${t.id}`).toBe(true);
});

test('모든 상대의 팀: 실제로 있는 종·기술·도구·그림이고 말은 56자 이내다', () => {
  for (const { s, t } of all) {
    const at = `${s.id} ${t.id}`;
    expect(png(t.sprite), `${at} ${t.sprite}`).toBe(true);
    for (const k of ['intro', 'outro', 'rematchLineKo']) expect([Boolean(t[k]), size(t[k]) <= 56], `${at} ${k} ${t[k]}`).toEqual([true, true]);
    // What the two of the Burned Tower say is ours.
    if (t.role !== 'rival') expect(t.source, at).toMatch(['firebreather_richard', 'firebreather_ned'].includes(t.id) ? /^authored_burned_tower$/ : /^ko:\d+/);
    expect(t.prizeMult, at).toBeGreaterThan(0);
    expect(t.party.length >= 1 && t.party.length <= 6, at).toBe(true);
    for (const p of t.party) {
      expect([Boolean(species[p.key]), p.level > 0 && p.level <= 100], `${at} ${p.key}`).toEqual([true, true]);
      expect((p.moves || []).filter((m) => !moves[m]), at).toEqual([]);
      if (p.heldItem) expect(items[p.heldItem], `${at} ${p.heldItem}`).toBeTruthy();
      if (p.ability) expect([...species[p.key].abilities, species[p.key].hiddenAbility], at).toContain(p.ability);
    }
    expect((t.healItems || []).filter((slug) => !items[slug]), at).toEqual([]);
    expect(['double', 'tag'].filter((k) => k in t), at).toEqual([]);
    if (t.bg) expect([t.bg, t.enemyGround, t.playerGround].filter((p) => !png(p)), at).toEqual([]);
    if (/water/.test(t.enemyGround || s.enemyGround)) expect(t.sprite, at).toMatch(/swimmer|tuber|sailor|fisher/);
  }
});

test('관장 여덟: 원작 팀 그대로이고 배지는 차례대로 하나씩 받는다', () => {
  const gyms = stages.filter((s) => s.type === 'gym');
  expect(gyms.map((s) => [s.boss.id, s.boss.party.map((p) => `${p.key}:${p.level}`).join(' ')])).toEqual([
    ['leader_falkner', '16:9 17:13'], ['leader_bugsy', '123:17 14:15 11:15'], ['leader_whitney', '35:17 241:19'], ['leader_morty', '92:21 93:21 94:25 93:23'],
    ['leader_chuck', '57:29 62:31'], ['leader_jasmine', '81:30 81:30 208:35'], ['leader_pryce', '86:30 87:32 221:34'], ['leader_clair', '130:38 148:38 148:38 230:41'],
  ]);
  for (const s of gyms) {
    expect([s.boss.role, s.boss.isSpecialTrainer, s.boss.titleKo.includes('체육관 관장')], s.id).toEqual(['leader', true, true]);
    expect(s.visits?.some((v) => v.gym), s.id).toBe(true);
  }
  expect(stages.filter((s) => s.unlockBadge).map((s) => [s.unlockBadge, s.badgeBefore])).toEqual([1, 2, 3, 4, 5, 6, 7, 8].map((n) => [n, n - 1]));
  expect(byId.jh09_blackthorn_gym.unlockBadge).toBeNull();
  expect(stages.filter((s) => s.unlockHm).map((s) => s.unlockHm).sort()).toEqual(['cut', 'fly', 'rock-climb', 'rock-smash', 'strength', 'surf', 'waterfall', 'whirlpool']);
});

test('실버 여섯 번: 고른 파트너마다 팀이 다르고, 브케인이면 지하통로 팀이 2레벨 낮다', () => {
  const places = ['jh01_cherrygrove_rival', 'jh03_azalea_rival', 'jh05_burned_tower', 'jh08_underground', 'jh11_victory_road', 'jpg_silver_league'];
  expect(stages.filter((s) => s.starterRival).map((s) => s.id)).toEqual(places);
  const LINE = { chikorita: ['155', '156', '157'], cyndaquil: ['158', '159', '160'], totodile: ['152', '153', '154'] };
  for (const id of places) {
    const { starterRival } = byId[id];
    expect(Object.keys(starterRival).sort(), id).toEqual(Object.keys(LINE).sort());
    for (const [mine, t] of Object.entries(starterRival)) {
      expect(LINE[mine], `${id} ${mine}`).toContain(t.party.at(-1).key);
      expect([t.role, t.isSpecialTrainer], id).toEqual(['rival', true]);
    }
  }
  const top = (k) => byId.jh08_underground.starterRival[k].party.map((p) => p.level);
  expect(top('cyndaquil')).toEqual(top('totodile').map((lv) => lv - 2));
  expect(top('chikorita')).toEqual(top('totodile'));
});

test('전투 앞 장면은 실제로 있는 상대에게 붙어 있다', () => {
  for (const s of stages) {
    for (const id of Object.keys(s.scenes || {})) {
      const there = id.startsWith('trainer:') ? s.trainers[Number(id.slice(8))] : { boss: s.boss, wildBoss: s.wildBoss, rival: s.starterRival, rivalWon: s.starterRival, rivalLost: s.starterRival }[id];
      expect(there, `${s.id} ${id}`).toBeTruthy();
    }
    if (s.partner) expect([s.partner.toTrainer < s.trainers.length, s.partner.lines.length], s.id).toEqual([true, s.partner.toTrainer - s.partner.fromTrainer + 1]);
  }
});
