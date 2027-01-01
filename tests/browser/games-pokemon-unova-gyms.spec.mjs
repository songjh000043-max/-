/** Unova, Wave 2-B: eight leaders, their badges, their teams and what they say. The floors of the Gyms are Wave 3-B. */
import { test, expect } from '@playwright/test';
import { existsSync } from 'node:fs';
import { gameData } from './games-kit.mjs';

const { stages } = gameData('unova_story');
const { badges } = gameData('unova_rules');
const { species } = gameData('pokedex');
const moves = gameData('moves');
const abilities = gameData('abilities');
const items = gameData('items');
const size = (t) => t.replace(/\{\w+\}/g, '가나다').length;
const has = (p) => existsSync(new URL(`../../public/v2/games/pokemon/assets/${p}`, import.meta.url));

// [stage, leader, name, badge, [species, level]…, TM]
const LEADERS = [
  ['un_gym_aspertia', 'leader_cheren', '체렌', '베이직배지', [['504', 11], ['506', 13]], 'tm-work-up'],
  ['un_gym_virbank', 'leader_roxie', '보미카', '톡식배지', [['109', 16], ['544', 18]], 'tm-venoshock'],
  ['un_gym_castelia', 'leader_burgh', '아티', '비틀배지', [['541', 22], ['557', 22], ['542', 24]], 'tm-struggle-bug'],
  ['un_gym_nimbasa', 'leader_elesa', '카밀레', '볼트배지', [['587', 28], ['180', 28], ['523', 30]], 'tm-volt-switch'],
  ['un_gym_driftveil', 'leader_clay', '야콘', '퀘이크배지', [['552', 31], ['28', 31], ['530', 33]], 'tm-bulldoze'],
  ['un_gym_mistralton', 'leader_skyla', '풍란', '제트배지', [['528', 37], ['227', 37], ['581', 39]], 'tm-acrobatics'],
  ['un_gym_opelucid', 'leader_drayden', '사간', '레전드배지', [['621', 46], ['330', 46], ['612', 48]], 'tm-dragon-tail'],
  ['un_gym_humilau', 'leader_marlon', '시즈', '웨이브배지', [['565', 49], ['321', 49], ['593', 51]], 'tm-scald'],
];
const gyms = stages.filter((s) => s.type === 'gym');

test('체육관 여덟 곳이 이야기의 차례대로 서고, 배지를 하나씩 준다', () => {
  expect(gyms.map((s) => s.id)).toEqual(LEADERS.map(([id]) => id));
  expect(gyms.map((s) => s.unlockBadge)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  expect(gyms.map((s) => badges.find((b) => b.index === s.unlockBadge)).map((b) => [b.leaderId, b.leaderNameKo, b.nameKo])).toEqual(LEADERS.map(([, id, name, badge]) => [id, name, badge]));
  expect(badges.filter((b) => !has(b.icon)).map((b) => b.id)).toEqual([]);
});

for (const [id, leader, name, badge, team, tm] of LEADERS) {
  test(`${badge}: ${name}의 팀과 레벨과 말`, () => {
    const s = stages.find((x) => x.id === id);
    expect(s.boss).toMatchObject({ id: leader, nameKo: name, role: 'leader', prizeMult: 30 });
    expect(s.boss.party.map((m) => [m.key, m.level])).toEqual(team);
    expect(Object.keys(s.boss)).not.toContain('byHand');
    for (const k of ['intro', 'outro', 'rematchLineKo']) {
      expect(s.boss[k]?.trim(), k).toBeTruthy();
      expect(size(s.boss[k]), k).toBeLessThanOrEqual(56);
    }
    expect(s.rewardItems.map((r) => r.slug)).toContain(tm);
    expect(moves[tm.slice(3)], tm).toBeTruthy();
    // Whoever gives the badge has something to say before the battle and after it.
    expect([s.dialogues.length + (s.scenes?.boss?.length || 0) > 0, s.afterDialogues.some((l) => l.nameKo === name)]).toEqual([true, true]);
  });
}

test('관장과 체육관 트레이너의 그림·종·기술·특성·도구가 모두 정말 있다', () => {
  for (const s of gyms) {
    expect(s.trainers.length, s.id).toBeGreaterThan(0);
    for (const foe of [...s.trainers, s.boss]) {
      expect(has(foe.sprite), `${foe.id} ${foe.sprite}`).toBe(true);
      for (const k of ['intro', 'outro', 'rematchLineKo']) expect(foe[k]?.trim(), `${foe.id} ${k}`).toBeTruthy();
      for (const m of foe.party) {
        expect(species[m.key], `${foe.id} ${m.key}`).toBeTruthy();
        // Without a list of its own a Pokémon knows what its level teaches it.
        if (foe === s.boss) expect(m.moves.length, `${foe.id} ${m.key}`).toBeGreaterThan(0);
        expect((m.moves || []).filter((x) => !moves[x.slug ?? x]), `${foe.id} ${m.key}`).toEqual([]);
        if (m.ability) expect(abilities[m.ability], `${foe.id} ${m.ability}`).toBeTruthy();
        if (m.heldItem) expect(items[m.heldItem], `${foe.id} ${m.heldItem}`).toBeTruthy();
      }
    }
    const top = Math.max(...s.boss.party.map((m) => m.level));
    expect(s.trainers.flatMap((t) => t.party).filter((m) => m.level > top).length, s.id).toBe(0);
  }
  const ids = gyms.flatMap((s) => [...s.trainers, s.boss]).map((f) => f.id);
  expect(new Set(ids).size).toBe(ids.length);
});
