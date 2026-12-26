import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createBattle, stepBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';

async function exerciseAbilities() {
  const { computeDamage, createBattle, stepBattle } = await import('/v2/games/pokemon/engine/battle.mjs');
  const db = {};
  for (const key of ['moves', 'rules', 'pokedex']) {
    db[key] = await (await fetch('/v2/games/pokemon/data/' + key + '.json')).json();
  }
  const mon = (ability, slug = 'tackle') => ({
    uid: ability, key: '396', level: 50, ability, hp: 400, maxHp: 400,
    stats: { atk: 100, def: 100, spa: 100, spd: 100, spe: 100 },
    moves: [{ slug, pp: 10, maxPp: 10 }],
  });
  const start = (player, wildMon) => {
    const regionState = { party: [player] };
    const battle = createBattle(db, { regionState, wildMon });
    return { battle, play: () => stepBattle(db, battle, { type: 'move', moveIdx: 0 }, regionState) };
  };
  const { battle } = start(mon('huge-power'), mon('pressure'));
  const damage = (ability, power, category = 'physical') => {
    battle.playerSide.team[0].ability = ability;
    return computeDamage(db, battle, 'player', { ...db.moves.tackle, power, category },
      { fixedRandom: 1, forceNeutralType: true }).damage;
  };
  const results = [
    damage('huge-power', 60), damage('pure-power', 60), damage('huge-power', 60, 'special'),
    damage('technician', 60), damage('technician', 61), damage('technician', 60, 'special'),
  ];
  for (const [ability, slug, stat] of [['lightning-rod', 'thunderbolt', 'spa'], ['motor-drive', 'thunderbolt', 'spe'], ['storm-drain', 'surf', 'spa']]) {
    const duel = start(mon('speed-boost', slug), mon(ability, 'splash'));
    duel.play();
    const { playerSide, enemySide } = duel.battle;
    results.push(enemySide.team[0].hp, enemySide.stages[stat], playerSide.stages.spe);
  }
  const rain = start({ ...mon('hydration', 'splash'), status: 'psn' }, mon('drizzle', 'splash'));
  rain.play();
  results.push(rain.battle.playerSide.team[0].status, rain.battle.playerSide.team[0].hp);
  const guard = start({ ...mon('magic-guard', 'splash'), status: 'psn' }, mon('sand-stream', 'splash'));
  guard.play();
  results.push(guard.battle.playerSide.team[0].hp);
  const berry = start({ ...mon('unburden', 'splash'), hp: 180, heldItem: 'sitrus-berry' }, mon('pressure'));
  berry.play();
  const user = berry.battle.playerSide.team[0];
  results.push(user.heldItem, user.unburden);
  const trace = start(mon('trace', 'splash'), mon('intimidate', 'splash'));
  results.push(trace.battle.playerSide.team[0].ability, trace.battle.enemySide.stages.atk);
  return results;
}

test('전투 특성 배율과 위력 60 경계, 흡수 특성, 턴 종료 효과', async ({ page }) => {
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/abilities.json`);
  const values = await page.evaluate(exerciseAbilities);
  expect(values).toEqual([54, 54, 28, 41, 28, 41, 400, 1, 1, 400, 1, 1, 400, 1, 1, null, 400, 400, null, true, 'intimidate', -1]);
});

// Engine only, no page.
const db = Object.fromEntries(['moves', 'rules', 'pokedex', 'items', 'abilities'].map((name) =>
  [name, JSON.parse(readFileSync(new URL(`../../public/v2/games/pokemon/data/${name}.json`, import.meta.url)))]));
const make = (moves, ability = null) => Object.assign(createMon(db, '133', 50, { moves, shiny: false }), { ability, heldItem: null, hp: 999, maxHp: 999 });
/** A trainer battle between two teams; ours moves last. */
function duel(party, foes, opts = {}) {
  const rs = { party, bag: {} };
  const battle = createBattle(db, { kind: 'trainer', enemyTrainer: { id: 't', nameKo: '용태', team: [] }, regionState: rs });
  battle.enemySide.team = foes;
  for (const m of battle.playerSide.team) m.stats.spe = 50;
  for (const m of foes) m.stats.spe = 200;
  return { battle, p: battle.playerSide, e: battle.enemySide, act: (action) => stepBattle(db, battle, action, rs, opts) };
}

test('쓰러진 자리에 나온 포켓몬은 첫 턴부터 가속이 오르고, 스스로 바꾸거나 퀵턴으로 나온 턴에는 오르지 않는다', () => {
  const move = { type: 'move', moveIdx: 0 };
  const speed = (d, side, n = 2) => Array.from({ length: n }, () => { d.act(move); return d[side].stages.spe; });
  const fell = duel([make(['splash']), make(['splash'], 'speed-boost')], [make(['tackle'])]);
  fell.p.team[0].hp = 1;
  fell.act(move);
  fell.act({ type: 'switch', partyIdx: 1 });
  expect([fell.p.stages.spe, ...speed(fell, 'p')]).toEqual([0, 1, 2]);
  // The trainer's next one, and ours sent out against it, after "교체하시겠습니까?".
  for (const answer of [{ type: 'stay' }, { type: 'switch', partyIdx: 1 }]) {
    const asked = duel([make(['tackle']), make(['splash'], 'speed-boost')], [make(['splash']), make(['splash'], 'speed-boost')], { askSwitch: true });
    asked.e.team[0].hp = 1;
    asked.act(move);
    expect(Boolean(asked.battle.askSwitch)).toBe(true);
    asked.act(answer);
    expect([asked.e.stages.spe, ...speed(asked, 'e', 1)], answer.type).toEqual([0, 1]);
    if (answer.type === 'switch') expect(asked.p.stages.spe).toBe(1);
  }
  const chosen = duel([make(['splash']), make(['splash'], 'speed-boost')], [make(['splash'])]);
  chosen.act({ type: 'switch', partyIdx: 1 });
  expect([chosen.p.stages.spe, ...speed(chosen, 'p', 1)]).toEqual([0, 1]);
  const pivot = duel([make(['flip-turn']), make(['splash'], 'speed-boost')], [make(['splash'])]);
  pivot.act(move);
  pivot.act({ type: 'switch', partyIdx: 1 });
  expect([pivot.p.stages.spe, ...speed(pivot, 'p', 1)]).toEqual([0, 1]);
});

test('위협은 대타출동 뒤에 있는 포켓몬에게 통하지 않는다', () => {
  const drop = (substituteHp) => {
    const d = duel([make(['splash']), make(['splash'], 'intimidate')], [make(['splash'])]);
    d.e.volatile.substituteHp = substituteHp;
    d.act({ type: 'switch', partyIdx: 1 });
    return d.e.stages.atk;
  };
  expect([drop(0), drop(50)]).toEqual([-1, 0]);
});
