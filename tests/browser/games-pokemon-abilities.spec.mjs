import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { computeDamage, createBattle, estimateMoveDamage, stepBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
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

/* ------------------------------------------------------------------ the nine abilities of the fifth generation */

const realRandom = Math.random;
const roll = (v) => { Math.random = typeof v === 'function' ? v : () => v; };
test.afterEach(() => { Math.random = realRandom; });
const MOVE = { type: 'move', moveIdx: 0 };
const of = (key, moves, ability, over = {}) => Object.assign(createMon(db, key, 50, { moves, shiny: false }), { ability, heldItem: null }, over);
/** Ours first. Returns the battle and `play(action)` → the text of the turn. */
function meet(party, foes, { kind = 'trainer', pace = true } = {}) {
  roll(0.5);
  const rs = { party, bag: {} };
  const b = createBattle(db, kind === 'wild' ? { kind, wildMon: foes[0], regionState: rs } : { kind, enemyTrainer: { id: 't', nameKo: '용태', team: [] }, enemyTeam: foes, regionState: rs });
  if (kind !== 'wild') b.enemySide.team = foes;
  if (pace) for (const side of ['playerSide', 'enemySide']) for (const m of b[side].team) m.stats.spe = side === 'playerSide' ? 200 : 50;
  const play = (action = MOVE) => {
    const res = stepBattle(db, b, action, rs);
    return Object.assign(res, { said: res.events.map((e) => e.text).filter(Boolean).join('\n') });
  };
  return { b, rs, play, me: () => b.playerSide.team[b.playerSide.activeIdx], foe: () => b.enemySide.team[b.enemySide.activeIdx],
    est: (slug, side = 'player') => estimateMoveDamage(db, b, side, db.moves[slug]).damage, // looks at the abilities in the way too
    dmg: (slug, side = 'player') => computeDamage(db, b, side, db.moves[slug], { fixedRandom: 1 }).damage };
}

const GEN5 = {
  defeatist() {
    const f = meet([of('567', ['splash'], 'defeatist', { hp: 51, maxHp: 100 })], [of('143', ['splash'], null)]);
    const [strong, special] = [f.dmg('tackle'), f.dmg('swift')];
    f.me().hp = 50;
    expect(strong / f.dmg('tackle')).toBeGreaterThan(1.7);
    expect(special / f.dmg('swift')).toBeGreaterThan(1.7);
    f.me().hp = 51;
    expect(f.dmg('tackle')).toBe(strong);
  },
  'victory-star'() {
    const hits = (ability, at, slug = 'zap-cannon') => {
      const f = meet([of('494', [slug], ability)], [of('143', ['splash'], null)]);
      const { maxHp } = f.foe();
      roll(at);
      f.play();
      return f.b.enemySide.team[0].hp < maxHp;
    };
    // Zap Cannon 50 → 55; Fire Blast 85 → 93.5.
    expect([hits('victory-star', 0.54), hits(null, 0.54), hits('victory-star', 0.56)]).toEqual([true, false, false]);
    expect([hits('victory-star', 0.93, 'fire-blast'), hits(null, 0.93, 'fire-blast'), hits('victory-star', 0.94, 'fire-blast')]).toEqual([true, false, false]);
    expect([hits('victory-star', 0.29, 'horn-drill'), hits('victory-star', 0.31, 'horn-drill')]).toEqual([true, false]); // one-hit knockouts stay at 30
  },
  'slush-rush'() {
    const first = (weather, foeAbility = null) => {
      const f = meet([of('614', ['tackle'], 'slush-rush')], [of('143', ['tackle'], foeAbility)]);
      f.me().stats.spe = 60; f.foe().stats.spe = 100;
      Object.assign(f.b, { weather, weatherTurns: 5 });
      return f.play().events.find((e) => e.type === 'move').side;
    };
    expect([first(null), first('snow'), first('hail'), first('rain'), first('snow', 'cloud-nine'), first('snow', 'air-lock')]).toEqual(['enemy', 'player', 'player', 'enemy', 'enemy', 'enemy']);
  },
  'iron-barbs'() {
    const hurt = (slug, item = null) => {
      const f = meet([of('143', [slug], null, { hp: 960, maxHp: 960 })], [of('598', ['splash'], 'iron-barbs', { heldItem: item })]);
      const { said } = f.play();
      return [960 - f.b.playerSide.team[0].hp, said.includes(`${db.abilities['iron-barbs'].nameKo}에 상처를 입었다!`)];
    };
    expect([hurt('tackle'), hurt('tackle', 'rocky-helmet'), hurt('swift')]).toEqual([[120, true], [280, true], [0, false]]); // 1/8, 1/8 + 1/6, no contact
  },
  mummy() {
    const spare = () => of('133', ['splash'], null);
    const f = meet([of('93', ['tackle', 'splash'], 'levitate'), spare()], [of('562', ['splash', 'earthquake'], 'mummy')]);
    // A Ghost takes its own Normal move nowhere near another Ghost: Shadow Claw touches.
    f.me().moves[0] = { slug: 'shadow-claw', pp: 15, maxPp: 15 };
    expect(f.est('earthquake', 'enemy')).toBe(0);
    expect(f.play().said).toContain('의 특성이 미라가 되어버렸다!');
    expect(f.me().ability).toBe('mummy');
    expect(f.est('earthquake', 'enemy')).toBeGreaterThan(0); // it no longer floats
    f.play({ type: 'switch', partyIdx: 1 });
    expect(f.b.playerSide.team[0].ability).toBe('levitate');
    const behind = meet([of('143', ['crunch'], 'thick-fat')], [of('562', ['splash'], 'mummy')]);
    behind.b.enemySide.volatile.substituteHp = 999;
    behind.play();
    expect(behind.me().ability).toBe('thick-fat');
    for (const ability of ['multitype', 'zen-mode']) {
      const g = meet([of('143', ['crunch'], ability)], [of('562', ['splash'], 'mummy')]);
      g.play();
      expect(g.me().ability).toBe(ability);
    }
  },
  turboblaze() { breaksMold('turboblaze', '643', '타오르는 오라를 내뿜고 있다!'); },
  teravolt() { breaksMold('teravolt', '644', '세차게 튀는 오라를 내뿜고 있다!'); },
  'zen-mode'() {
    const at = (hp) => { const f = meet([of('555', ['splash'], 'zen-mode')], [of('143', ['splash'], null)]); Object.assign(f.me(), { maxHp: 100, hp }); return [f, f.play()]; };
    const [no] = at(51);
    expect(no.me().preForm).toBe(undefined);
    const [f, res] = at(50);
    const own = { ...f.me().preForm.stats };
    expect(res.said).toContain('달마모드 발동!');
    expect([f.me().stats.spa > own.spa, f.me().stats.spe < own.spe]).toEqual([true, true]);
    f.me().hp = 51;
    expect(f.play().said).toContain('달마모드 해제!');
    expect([f.me().stats, f.me().preForm]).toEqual([own, undefined]);
    // However the battle ends, the party keeps its own numbers; a reload in the middle changes nothing.
    for (const end of ['win', 'lose', 'run', 'reload']) {
      const mine = of('555', ['splash', 'tackle'], 'zen-mode');
      const before = JSON.stringify({ stats: mine.stats, ability: mine.ability, key: mine.key });
      const g = meet([mine], [of('143', ['splash'], null)], { kind: 'wild', pace: false });
      Object.assign(g.me(), { hp: 1 });
      g.play();
      expect(g.me().preForm, end).toBeTruthy();
      if (end === 'reload') {
        const again = JSON.parse(JSON.stringify(g.b));
        again.enemySide.team[0].hp = 1;
        const rs = { party: JSON.parse(JSON.stringify(g.rs.party)), bag: {} };
        roll(0.5);
        stepBattle(db, again, { type: 'move', moveIdx: 1 }, rs);
        expect(again.outcome).toBe('win');
        expect(JSON.stringify(rs.party[0])).not.toContain('preForm');
        continue;
      }
      if (end === 'win') { g.foe().hp = 1; g.play({ type: 'move', moveIdx: 1 }); }
      if (end === 'lose') { g.foe().moves = [{ slug: 'tackle', pp: 9, maxPp: 9 }]; g.play(); }
      if (end === 'run') g.play({ type: 'run' });
      expect(g.b.outcome, end).toBeTruthy();
      const [kept] = g.rs.party;
      expect(JSON.stringify({ stats: kept.stats, ability: kept.ability, key: kept.key }), end).toBe(before);
      expect(JSON.stringify(kept)).not.toContain('preForm');
    }
  },
  illusion() {
    const fox = (moves = ['splash'], over = {}) => of('571', moves, 'illusion', over);
    // The last one that can still battle, and nobody when that is itself.
    const team = (...rest) => meet([fox(), of('25', ['splash'], null), ...rest], [of('143', ['tackle', 'psychic'], null)]);
    expect(team(of('6', ['splash'], null)).me().illusion).toMatchObject({ key: '6' });
    expect(team(of('6', ['splash'], null, { hp: 0 })).me().illusion).toMatchObject({ key: '25' });
    expect(meet([fox()], [of('143', ['splash'], null)]).me().illusion).toBe(undefined);
    // Struck: everyone sees it. Poison and a hit on the Substitute tell nobody, nor does a move that does nothing.
    const f = team();
    expect(f.play().said).toContain('조로아크의 일루전이 풀렸다!');
    expect(f.me().illusion).toBe(undefined);
    const sick = team();
    Object.assign(sick.me(), { status: 'psn' });
    sick.foe().moves = [{ slug: 'splash', pp: 9, maxPp: 9 }];
    sick.play();
    expect([sick.me().hp < sick.me().maxHp, sick.me().illusion?.key]).toEqual([true, '25']);
    const doll = team();
    doll.b.playerSide.volatile.substituteHp = 999;
    doll.play();
    expect(doll.me().illusion?.key).toBe('25');
    const dark = team();
    dark.foe().moves = [{ slug: 'psychic', pp: 9, maxPp: 9 }];
    expect(dark.play().said).toContain('효과가 없는 것 같다…');
    expect(dark.me().illusion?.key).toBe('25');
    // A reload keeps it, the win is its own, and no trace of it stays in the party.
    const won = team();
    won.b.playerSide.team[0].moves = [{ slug: 'crunch', pp: 9, maxPp: 9 }];
    Object.assign(won.b, JSON.parse(JSON.stringify(won.b)));
    expect(won.me().illusion?.key).toBe('25');
    won.foe().hp = 1;
    const exp = won.rs.party.map((m) => m.exp);
    won.play();
    expect(won.b.outcome).toBe('win');
    expect(won.rs.party[0].exp).toBeGreaterThan(exp[0]);
    expect(won.rs.party.some((m) => 'illusion' in m)).toBe(false);
  },
};

/** One that breaks the mold says so on coming in, reaches someone who floats and goes through Sturdy. */
function breaksMold(ability, key, line) {
  const wild = of(key, ['splash'], ability);
  const rs = { party: [of('143', ['splash'], null)], bag: {} };
  const b = createBattle(db, { kind: 'wild', wildMon: wild, regionState: rs });
  expect(JSON.stringify(b)).toContain(line);
  const f = meet([of(key, ['earthquake'], ability)], [of('93', ['splash'], 'levitate')]);
  expect(f.est('earthquake')).toBeGreaterThan(0);
  f.me().ability = null;
  expect(f.est('earthquake')).toBe(0);
  const sturdy = (mine) => { const g = meet([of(key, ['earthquake'], mine, { stats: { ...of(key, ['splash'], null).stats, atk: 9999 } })], [of('74', ['splash'], 'sturdy')]); g.play(); return g.b.enemySide.team[0].hp; };
  expect([sturdy(ability), sturdy(null)]).toEqual([0, 1]);
}

test('5세대 새 특성 9종: 하나도 빠짐없이 아래에서 실제로 쓴다', () => {
  expect(Object.keys(GEN5)).toHaveLength(9);
  for (const slug of Object.keys(GEN5)) expect([slug, db.abilities[slug]?.nameKo]).toEqual([slug, expect.stringMatching(/[가-힣]/)]);
});
for (const [slug, run] of Object.entries(GEN5)) test(`5세대 특성 ${db.abilities[slug].nameKo}`, run);
