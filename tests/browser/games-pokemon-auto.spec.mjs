/** Speed mode (one point earned = the next turn, by itself), the guide switch and free walking: nothing is marked unless it is on. */
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import { createBattle, stepBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import { chooseSmartPlayerAction, runSpeedMode } from '../../public/v2/games/pokemon/engine/speed.mjs';
import { registerRegions, useRegion } from '../../public/v2/games/pokemon/engine/region.mjs';
import {
  createEmptyRegionState, createEmptySave, disableDevMode, enableDevMode, loadSave, normalizeRegionState, normalizeSave, repairHatchlings, saveState,
} from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { installServer } from './games-kit.mjs';

const json = (name) => JSON.parse(readFileSync(new URL(`../../public/v2/games/pokemon/data/${name}.json`, import.meta.url)));
const shared = { pokedex: json('pokedex'), moves: json('moves'), abilities: json('abilities'), items: json('items') };
const list = json('regions');
const regions = list.regions || list;
registerRegions(regions);
const regionDb = (id) => {
  const own = json(`${id}_rules`);
  return { ...shared, region: regions.find((r) => r.id === id), story: json(`${id}_story`), world: json(`${id}_world`),
    rules: { ...json('rules'), ...own }, regionRules: own, rematches: json(`${id}_rematches`), mapInfo: json(`${id}_map_info`) };
};
const sinnoh = regionDb('sinnoh');
const chainOf = (db) => {
  const out = [];
  for (let s = db.story.stages[0]; s; s = story.getStage(db, s.nextStageId)) out.push(s.id);
  return out;
};
const chain = chainOf(sinnoh);
const now = (rs, db = sinnoh) => story.getStageProgressSummary(db, rs);
const purse = (n) => {
  const w = { left: n };
  w.points = { balance: () => w.left, spend: (c) => { if (c > w.left) return false; w.left -= c; return true; } };
  return w;
};
const TEAM = ['392', '445', '398', '130', '149', '448'];
const at = (stageId, over = {}, level = 100) => normalizeRegionState({
  ...createEmptyRegionState('sinnoh'), started: true, playerName: '재효', starterKey: '390', starterSlug: 'chimchar', stageId,
  badges: sinnoh.rules.badges.map((b) => b.id), hms: sinnoh.rules.hms.map((h) => h.id),
  completedStages: chain.slice(0, chain.indexOf(stageId)), party: TEAM.map((k) => createMon(sinnoh, k, level)), ...over,
});
/** The same dice every time. */
async function withDice(seed, play) {
  const real = Math.random;
  let x = Math.imul(seed, 2654435761) >>> 0 || 1;
  Math.random = () => {
    x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0;
    return x / 4294967296;
  };
  try { return await play(); } finally { Math.random = real; }
}

test('포인트 1점 = 배틀 1턴: 대사·이동은 저절로 지나가고, 언제나 다음 턴을 기다리는 배틀에서 멈춘다', async () => {
  await withDice(7, async () => {
    const rs = at('ch04_eterna_forest');
    let [talks, places] = [0, new Set()];
    for (let i = 0; i < 120; i += 1) {
      const w = purse(1);
      const before = rs.stageId;
      const run = await runSpeedMode(sinnoh, rs, w, { budget: 1, world: sinnoh.world });
      expect(run.reason, rs.stageId).toBe('budget');
      expect([run.pointsSpent, w.left, run.turns + run.heals]).toEqual([1, 0, 1]);
      if (rs.stageId !== before) places.add(rs.stageId);
      if (run.wins) talks += 1;
      // The next point has something to do at once: a turn, or a rest.
      const waits = rs.activeBattle && !rs.activeBattle.outcome;
      expect(Boolean(waits) || rs.party.some((m) => m.hp < m.maxHp * 0.5), `${i} ${rs.stageId}`).toBe(true);
    }
    expect(talks).toBeGreaterThan(20);
    expect(places.size).toBeGreaterThan(3);
  });
});

test('마지막 포켓몬을 쓰러뜨리는 한 점으로 이야기를 지나 다음 배틀 앞까지 간다', async () => {
  await withDice(3, async () => {
    const rs = at('ch04_eterna_forest');
    const go = () => runSpeedMode(sinnoh, rs, purse(1), { budget: 1, world: sinnoh.world });
    await go();
    for (let i = 0; i < 200; i += 1) {
      const foe = rs.activeBattle;
      const last = foe?.enemyTrainer && foe.enemySide.team.filter((m) => m.hp > 0).length === 1;
      const run = await go();
      if (!last || !run.wins) continue;
      expect(foe.outcome).toBe('win');
      expect(rs.activeBattle && rs.activeBattle !== foe && rs.activeBattle.turn).toBe(1);
      expect(run.pointsSpent).toBe(1);
      return;
    }
    throw new Error('no trainer was beaten');
  });
});

test('반이 쓰러지면 1P로 포켓몬센터에 들르고, 그 1P가 없으면 기다린다', async () => {
  const rs = at('ch04_eterna_forest', { stageProgress: { dialogueIdx: 100, scenes: {} } });
  for (const m of rs.party.slice(0, 3)) m.hp = 0;
  const broke = await runSpeedMode(sinnoh, structuredClone(rs), purse(0), { world: sinnoh.world });
  expect([broke.reason, broke.heals]).toEqual(['budget', 0]);
  const w = purse(1);
  const run = await runSpeedMode(sinnoh, rs, w, { budget: 1, world: sinnoh.world });
  expect([run.heals, run.turns, w.left]).toEqual([1, 0, 0]);
  expect(rs.party.every((m) => m.hp === m.maxHp)).toBe(true);
});

test('나가거나 스위치를 끄면 거기서 멈추고, 남은 포인트는 쓰지 않는다', async () => {
  const rs = at('ch02_route_203', { stageProgress: { dialogueIdx: 100, scenes: {} } }, 10);
  const w = purse(50);
  let on = true;
  const run = await runSpeedMode(sinnoh, rs, w, { budget: 50, world: sinnoh.world, goesOn: () => on, onTurn: async () => { on = false; } });
  expect([run.reason, run.pointsSpent, run.turns, w.left]).toEqual(['stopped', 1, 1, 49]);
});

test('두 번 연달아 지면 풀숲에서 단련한 뒤 다시 도전하고, 이기면 그친다', async () => {
  await withDice(11, async () => {
    const rs = at('ch06_veilstone_gym', {}, 12);
    const seen = [];
    for (let i = 0; i < 400 && seen.length < 3; i += 1) {
      const run = await runSpeedMode(sinnoh, rs, purse(1), { budget: 1, world: sinnoh.world });
      if (run.losses) seen.push(rs.speedTrain);
      if (rs.speedTrain?.left && rs.activeBattle && !rs.activeBattle.outcome) {
        expect(rs.activeBattle.kind).toBe('wild');
        expect(run.trainKo || rs.speedTrain.losses).toBeTruthy();
        return;
      }
    }
    throw new Error('never trained');
  });
});

test('선두가 Lv.100이면 학습장치로 키울 동료가 있을 때만 야생 단련에 들어간다', async () => {
  const base = () => at('ch06_veilstone_gym', {
    party: [createMon(sinnoh, '392', 100), createMon(sinnoh, '129', 10)],
    bag: {},
    speedTrain: { who: 'test', losses: 2, left: 5 },
  });
  // `at()` runs migrate_sinnoh, which grants exp-share once ch01_sandgem_lab is completed; remove it explicitly.
  const noShare = base();
  delete noShare.bag['exp-share'];
  await runSpeedMode(sinnoh, noShare, purse(1), { budget: 1, world: sinnoh.world });
  expect(noShare.activeBattle?.kind).not.toBe('wild');
  expect(noShare.speedTrain.left).toBe(5);

  const shareOff = base();
  shareOff.bag = { 'exp-share': 1 };
  shareOff.expShareOff = true;
  await runSpeedMode(sinnoh, shareOff, purse(1), { budget: 1, world: sinnoh.world });
  expect(shareOff.activeBattle?.kind).not.toBe('wild');
  expect(shareOff.speedTrain.left).toBe(5);

  const allMax = base();
  allMax.bag = { 'exp-share': 1 };
  allMax.party[1] = createMon(sinnoh, '445', 100);
  await runSpeedMode(sinnoh, allMax, purse(1), { budget: 1, world: sinnoh.world });
  expect(allMax.activeBattle?.kind).not.toBe('wild');
  expect(allMax.speedTrain.left).toBe(5);

  const withShare = base();
  withShare.bag = { 'exp-share': 1 };
  await runSpeedMode(sinnoh, withShare, purse(1), { budget: 1, world: sinnoh.world });
  expect(withShare.activeBattle?.kind).toBe('wild');
  expect(withShare.speedTrain.left).toBeLessThan(5);
});

test('진 배틀에서 오른 레벨의 기술과 진화도 남는다', async () => {
  await withDice(3, async () => {
    const rs = at('ch02_route_203', { party: [createMon(sinnoh, '179', 16, { moves: ['earthquake', 'growl', 'splash', 'harden'], shiny: false })], bag: {} });
    const battle = createBattle(sinnoh, { kind: 'trainer', stageId: rs.stageId, enemyTrainer: { id: 'strong', nameKo: '용태', team: [] }, regionState: rs });
    battle.enemySide.team = [createMon(sinnoh, '143', 50), createMon(sinnoh, '92', 100, { moves: ['shadow-ball'] })];
    battle.enemySide.team[0].hp = 1;
    battle.enemySide.team[1].ability = 'levitate';
    battle.playerSide.team[0].stats.spe = 900;
    const run = await runSpeedMode(sinnoh, rs, purse(6), { budget: 6, world: sinnoh.world });
    expect(run.losses).toBe(1);
    const [mon] = rs.party;
    expect(mon.level).toBeGreaterThanOrEqual(18);
    expect([mon.key, run.evolved.map((e) => e.toKey)]).toEqual(['180', ['180']]);
    expect(run.learned.map((x) => x.slug)).toContain('take-down'); // its four places were full
    expect(mon.moves.map((m) => m.slug)).toContain('take-down');
  });
});

test('금제에 걸리면 상처약을 고르지 않고 싸운다', () => {
  const rs = at('ch04_eterna_forest', { bag: { potion: 3 } }, 50);
  const battle = createBattle(sinnoh, { kind: 'wild', wildMon: createMon(sinnoh, '143', 50), regionState: rs });
  const [active] = battle.playerSide.team;
  active.hp = 1;
  expect(chooseSmartPlayerAction(sinnoh, battle, rs)).toMatchObject({ type: 'item', itemSlug: 'potion' });
  active.embargo = 4;
  expect(chooseSmartPlayerAction(sinnoh, battle, rs).type).not.toBe('item');
});

const EVEN = { shiny: false, nature: 'hardy', ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 } }; // the same numbers every time
/** A wild battle fought by `party` ([key, moves, more]); `pick()` is the move (or the switch) the speed mode chooses. */
function choosing(party, foe, foeMore = {}) {
  const rs = at('ch04_eterna_forest', { bag: {}, party: party.map(([key, moves, more]) => Object.assign(createMon(sinnoh, key, 50, { moves, ...EVEN }), { ability: null, heldItem: null }, more)) });
  const battle = createBattle(sinnoh, { kind: 'wild', wildMon: Object.assign(createMon(sinnoh, foe, 50, { moves: ['splash'], ...EVEN }), { ability: null, heldItem: null }, foeMore), regionState: rs });
  const pick = () => {
    const action = chooseSmartPlayerAction(sinnoh, battle, rs);
    return action.type === 'move' ? battle.playerSide.team[battle.playerSide.activeIdx].moves[action.moveIdx].slug : `${action.type} ${action.partyIdx}`;
  };
  return { battle, pick, rs, foe: battle.enemySide.team[0] };
}

test('두 턴이 드는 기술은 반값으로 친다: 쓰러뜨릴 때도 같고, 맑은 날의 솔라빔과 파워풀허브는 제값이다', () => {
  const leaf = (more) => choosing([['3', ['solar-beam', 'energy-ball'], more]], '143');
  expect(leaf().pick()).toBe('energy-ball');
  const last = leaf();
  last.foe.hp = 1;
  expect(last.pick()).toBe('energy-ball');
  const sunny = leaf();
  Object.assign(sunny.battle, { weather: 'sun', weatherTurns: 5 });
  expect(sunny.pick()).toBe('solar-beam');
  expect(leaf({ heldItem: 'power-herb' }).pick()).toBe('solar-beam');
  expect(choosing([['398', ['fly', 'wing-attack']]], '143').pick()).toBe('wing-attack');
  expect(choosing([['398', ['fly', 'growl']]], '143').pick()).toBe('fly'); // nothing better
});

test('자폭 계열은 다른 공격이 없을 때만 쓴다', () => {
  for (const hp of [1, 999]) {
    const f = choosing([['75', ['self-destruct', 'explosion', 'rock-throw']]], '143');
    f.foe.hp = Math.min(f.foe.maxHp, hp);
    expect(f.pick(), String(hp)).toBe('rock-throw');
  }
  expect(choosing([['75', ['self-destruct', 'growl']]], '143').pick()).toBe('self-destruct');
});

test('지금 쓰면 반드시 실패하는 공격은 고르지 않는다', () => {
  const next = (strong, prepare, key = '133') => {
    const f = choosing([[key, [strong, 'tackle']]], '143');
    prepare(f);
    return f.pick();
  };
  const mine = (f) => f.battle.playerSide;
  expect(next('false-swipe', (f) => { f.foe.hp = 1; })).toBe('tackle');
  expect(choosing([['133', ['false-swipe', 'growl']]], '143', { hp: 1 }).pick()).toBe('growl');
  const fake = (movedCount) => { const f = choosing([['133', ['first-impression', 'tackle']]], '143'); mine(f).volatile.movedCount = movedCount; return f.pick(); };
  expect([fake(0), fake(1)]).toEqual(['first-impression', 'tackle']);
  expect([next('dream-eater', () => {}, '196'), next('dream-eater', (f) => { f.foe.status = 'slp'; f.foe.sleepTurns = 3; }, '196')]).toEqual(['tackle', 'dream-eater']);
  expect(next('fling', () => {})).toBe('tackle');
  expect([next('future-sight', () => {}, '196'), next('future-sight', (f) => { f.battle.enemySide.future = { turns: 2, damage: 9 }; }, '196')]).toEqual(['future-sight', 'tackle']);
});

test('때릴 수 없는 상대 앞에서는 때릴 수 있는 동료로 바꾸고, 그런 동료가 없거나 묶여 있으면 남는다', () => {
  const guard = [['395', ['surf', 'growl']], ['398', ['wing-attack']]];
  expect(choosing(guard, '292', { ability: 'wonder-guard' }).pick()).toBe('switch 1');
  expect(choosing([['405', ['thunderbolt', 'growl']], ['398', ['wing-attack']]], '143', { ability: 'volt-absorb' }).pick()).toBe('switch 1');
  // Into a bad matchup as well: the Gengar that comes in is weak to the one it meets.
  expect(choosing([['143', ['body-slam', 'growl']], ['94', ['shadow-ball']]], '94').pick()).toBe('switch 1');
  expect(choosing([['395', ['surf', 'growl']], ['393', ['surf']]], '292', { ability: 'wonder-guard' }).pick()).toBe('growl');
  expect(choosing([['395', ['surf', 'growl']], ['398', ['wing-attack'], { hp: 0 }]], '292', { ability: 'wonder-guard' }).pick()).toBe('growl');
  const bound = choosing(guard, '292', { ability: 'wonder-guard' });
  bound.battle.playerSide.volatile.cantEscape = true;
  expect(bound.pick()).toBe('growl');
});

test('때릴 수 없는 동료로는 바꾸지 않아, 두 포켓몬이 끝없이 번갈아 나오지 않는다', () => {
  // By type Poltergeist and Horn Drill look fine against the Victreebel; it holds nothing and the Drill never counts: both do 0.
  const f = choosing([['111', ['aqua-tail', 'double-slap']], ['30', ['poltergeist', 'horn-drill']]], '71', { moves: createMon(sinnoh, '71', 50, { moves: ['tackle'], ...EVEN }).moves });
  expect(f.pick()).not.toMatch(/^switch/);
  // The other one, already out, goes back once and the Rhyhorn stays and wins.
  let switches = 0;
  f.battle.playerSide.activeIdx = 1;
  expect(f.pick()).toBe('switch 0');
  for (let n = 0; n < 60 && !f.battle.outcome; n += 1) {
    const action = chooseSmartPlayerAction(sinnoh, f.battle, f.rs);
    if (action.type === 'switch' && !f.battle.forcedSwitch) switches += 1;
    stepBattle(sinnoh, f.battle, action, f.rs);
  }
  expect(f.battle.outcome).toBeTruthy();
  expect(switches).toBe(1);
});

test('기술에 묶인 턴에는 교체를 고르지 않아 멈추지 않는다', () => {
  // Outrage has locked it in, and now a Fairy stands there: nothing hurts, and nobody can come in either.
  const f = choosing([['149', ['outrage', 'growl']], ['398', ['wing-attack']]], '35');
  f.battle.playerSide.volatile.lockedMove = 'outrage';
  f.battle.playerSide.volatile.lockedTurns = 2;
  const [mon] = f.battle.playerSide.team;
  const action = chooseSmartPlayerAction(sinnoh, f.battle, f.rs);
  expect(action.type).toBe('move');
  expect(stepBattle(sinnoh, f.battle, action, f.rs).turnCost).toBe(1);
  expect(mon.hp).toBeGreaterThan(0);
});

test('야생 포켓몬을 잡지 않는다: 자리가 비고 볼이 있어도 싸워서 이기고, 볼은 쓰지도 사지도 않는다', async () => {
  const balls = { 'poke-ball': 5, 'ultra-ball': 5, 'quick-ball': 5 };
  for (const bag of [balls, {}]) {
    for (const [key, level] of [['396', 3], ['143', 30]]) { // one that falls in one hit, one that takes a few
      const rs = at('ch04_eterna_forest', { stageProgress: { dialogueIdx: 100, scenes: {} }, party: [createMon(sinnoh, '392', 40, EVEN)], bag: { ...bag }, money: 50000 });
      rs.activeBattle = createBattle(sinnoh, { kind: 'wild', stageId: rs.stageId, wildMon: createMon(sinnoh, key, level, { moves: ['splash'], ...EVEN }), regionState: rs });
      const seen = [];
      const run = await runSpeedMode(sinnoh, rs, purse(30), { budget: 30, world: sinnoh.world, onTurn: async (battle, res) => { seen.push(...res.events.map((e) => e.type), res.outcome); } });
      expect(run.wins, key).toBeGreaterThan(0);
      expect([rs.party.length, seen.filter((t) => ['ball', 'catch', 'caught'].includes(t))]).toEqual([1, []]);
      // The balls of the shops only: somebody on the way hands over a Net Ball.
      for (const slug of ['poke-ball', 'great-ball', 'ultra-ball', 'quick-ball']) expect(rs.bag[slug] || 0, slug).toBe(bag[slug] || 0);
    }
  }
});

test('공격 기술의 PP가 바닥나면 발버둥치지 않고 포켓몬센터에 들른다', async () => {
  const visit = async (share) => {
    const rs = at('ch04_eterna_forest', { stageProgress: { dialogueIdx: 100, scenes: {} }, party: [createMon(sinnoh, '392', 60, { moves: ['flare-blitz', 'close-combat', 'growl'] })] });
    for (const slot of rs.party[0].moves) if (slot.slug !== 'growl') slot.pp = Math.floor(slot.maxPp * share);
    const run = await runSpeedMode(sinnoh, rs, purse(1), { budget: 1, world: sinnoh.world });
    return [run.heals, run.turns];
  };
  expect([await visit(0), await visit(0.2), await visit(0.5)]).toEqual([[1, 0], [1, 0], [0, 1]]);
});

test('플레이어가 정할 일 앞에서는 포인트를 쓰지 않고 멈춘다: 이름, 파트너, 되돌릴 수 없는 선택, 이로치', async () => {
  const fresh = createEmptyRegionState('sinnoh');
  fresh.started = true;
  const w = purse(50);
  const go = (rs, db = sinnoh) => runSpeedMode(db, rs, w, { world: db.world });
  expect((await go(fresh)).reason).toBe('need_answer');
  expect(now(fresh).lines[now(fresh).current].ask).toBe('gender');
  for (let i = 0; i < 6 && now(fresh).phase !== 'starter'; i += 1) {
    story.answerStoryAsk(sinnoh, fresh, '');
    await go(fresh);
  }
  expect(now(fresh).phase).toBe('starter');
  expect((await go(fresh)).reason).toBe('need_starter');
  expect(w.left).toBe(50);
  // The one answer that decides which legend comes: every other choice of both stories is passed by itself.
  const deciding = [];
  for (const db of [sinnoh, regionDb('johto')]) {
    for (const s of db.story.stages) {
      for (const line of [...(s.dialogues || []), ...(s.afterDialogues || []), ...Object.values(s.scenes || {}).flat()]) {
        if (!line.choices) continue;
        const on = line.choices.filter((c) => typeof c === 'string' || !(c.retry || c.back));
        expect(on.length, s.id).toBeGreaterThan(0);
        if (on.some((c) => c.set)) deciding.push(s.id);
      }
    }
  }
  expect([...new Set(deciding)]).toEqual(['jh08_radio_tower_top']);
  const shiny = at('ch04_eterna_forest');
  await runSpeedMode(sinnoh, shiny, purse(1), { budget: 1, world: sinnoh.world });
  if (shiny.activeBattle.enemyTrainer) shiny.activeBattle.enemyTrainer = null;
  shiny.activeBattle.kind = 'wild';
  shiny.activeBattle.enemySide.team[0].shiny = true;
  const run = await go(shiny);
  expect([run.reason, run.pointsSpent]).toEqual(['by_hand', 0]);
  expect(run.holdKo).toContain('이로치');
});

// Johto twice: Cyndaquil pays far more than Totodile when the trainers get better at it.
for (const [id, starter] of [['sinnoh', '390'], ['johto', '158'], ['johto', '155'], ['kanto', '1']]) {
  test(`처음부터 전당까지 카드 점수만으로 이어진다: ${id} ${starter}`, async () => {
    test.setTimeout(60000);
    const db = regionDb(id);
    useRegion(db);
    try {
      await withDice(2, async () => {
        const rs = createEmptyRegionState(id);
        rs.started = true;
        let spent = 0;
        let still = 0;
        for (;;) {
          const run = await runSpeedMode(db, rs, purse(5), { budget: 5, world: db.world });
          spent += run.pointsSpent;
          still = run.pointsSpent ? 0 : still + 1;
          expect(still, `${run.reason} ${rs.stageId}`).toBeLessThan(12);
          // Only a stop for a run that never ends (`still` finds one that is stuck). The dice decide the length: 40 seeds of each took
          // at most 5,966 (Sinnoh), 11,049 (Johto) and 21,821 (Kanto).
          expect(spent, rs.stageId).toBeLessThan({ sinnoh: 20000, johto: 20000, kanto: 30000 }[id]);
          if (run.hallOfFame) break;
          const { lines, current } = now(rs, db);
          if (run.reason === 'need_answer') story.answerStoryAsk(db, rs, '');
          else if (run.reason === 'need_starter') story.pickStarter(db, rs, starter);
          else if (run.reason === 'need_choice') {
            story.settleChoice(db, rs, lines[current].choices[0]);
            story.advanceStage(db, rs, null, { world: db.world });
          } else if (run.reason === 'by_hand' && !rs.activeBattle) {
            // The Champion of Kanto asks for the player before the battle begins (`boss.byHand`): fought by hand, and won.
            const s = now(rs, db);
            expect([s.phase, s.stage.isHallOfFame, s.stage.boss.byHand], rs.stageId).toEqual(['boss', true, true]);
            rs.stageProgress.lastBattle = { kind: 'boss', outcome: 'win', stageId: rs.stageId };
            expect(story.settleBattleWin(db, rs, { kind: 'boss', outcome: 'win', stageId: rs.stageId }, { world: db.world }).ok).toBe(true);
            if (rs.championCleared) break;
          } else if (run.reason === 'by_hand') rs.activeBattle.enemySide.team[0].shiny = false; // met by the player
          else expect(['budget', 'evolution'], `${run.reason} ${rs.stageId}`).toContain(run.reason);
        }
        expect(rs.badges.length).toBe(8);
        expect(rs.championCleared).toBe(true);
      });
    } finally {
      useRegion(sinnoh);
    }
  });
}

/* ---------------- on screen ---------------- */

async function open(page, rs, { size = { width: 1280, height: 800 }, points = 500, speed = false, fast = true } = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize(size);
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async ([over, bal, on, quick]) => {
    window.__pkFastAnim = quick;
    document.body.innerHTML = '<div class="game-host"></div>';
    window.__left = bal;
    const subs = [];
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), { store: { key: 'dc-game:pokemon:auto', set() {} }, points: {
      balance: () => window.__left,
      spend: (n) => { if (n > window.__left) return false; window.__left -= n; subs.forEach((f) => f(window.__left)); return true; },
      onChange: (f) => { subs.push(f); return () => {}; },
    }, ...(window.__pkServer ? { cloud: window.__pkServer('auto') } : {}) });
    window.__earn = (n) => { window.__left += n; subs.forEach((f) => f(window.__left)); };
    const save = window.__pkDebug.getState();
    save.currentRegion = 'sinnoh';
    save.speedMode = on;
    save.regions.sinnoh = over;
    await window.__pkDebug.setState(save);
  }, [rs, points, speed, fast]);
  const region = () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
  const left = () => page.evaluate(() => window.__left);
  const shot = async (name) => { if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/auto-${name}-${size.width}.png` }); };
  return { errors, region, left, shot, earn: (n) => page.evaluate((x) => window.__earn(x), n) };
}
const BLUE = 'rgb(40, 108, 132)';
const SIZES = [{ width: 1280, height: 800 }, { width: 402, height: 706 }];

for (const size of SIZES) {
  test(`가이드 스위치 ${size.width}: 꺼져 있으면 모든 단추가 같은 색이고, 켜면 다음 단추만 파랗다`, async ({ page }) => {
    const HUB = { dialogueIdx: 100, afterDialogueIdx: 100, rivalDone: true, rewardClaimed: true, scenes: {} };
    const rs = at('ch03_jubilife_galactic', { stageId: 'ch02_jubilife', completedStages: chain.slice(0, chain.indexOf('ch03_jubilife_galactic')), stageProgress: HUB });
    const { errors, shot, region } = await open(page, rs, { size });
    const guide = page.getByRole('switch', { name: '가이드' });
    const plates = page.locator('.pk-controls-slot .pk-btn:not([aria-disabled="true"]):not(:disabled)');
    const colours = () => plates.evaluateAll((all) => [...new Set(all.map((n) => getComputedStyle(n).backgroundColor))]);
    await expect(guide).not.toBeChecked();
    await expect(page.locator('.pk-journey-goal')).toBeHidden();
    expect(await plates.count()).toBeGreaterThan(3);
    expect(await colours()).toHaveLength(1);
    expect(await colours()).not.toContain(BLUE);
    await expect(page.locator('.pk-gate-btn.is-story-next')).toHaveCount(0);
    expect(await page.locator('[data-pk-gate]').evaluateAll((all) => all.map((n) => n.getAttribute('aria-label')).join())).not.toContain('목적지');
    await shot('guide-off');
    await guide.click();
    await expect(guide).toBeChecked();
    await expect(page.locator('.pk-journey-goal')).toBeVisible();
    await expect(page.locator('.pk-gate-btn.is-story-next')).toHaveCount(1);
    expect(await page.locator('.pk-gate-btn.is-story-next').evaluate((n) => getComputedStyle(n).backgroundColor)).toBe(BLUE);
    expect((await region()).guideOn).toBe(true);
    await shot('guide-on');
    await guide.click();
    expect(await colours()).toHaveLength(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(errors).toEqual([]);
  });

  test(`스피드 모드 ${size.width}: 켜도 모아 둔 포인트는 그대로고, 얻은 1점만 바로 한 턴이 된다`, async ({ page }) => {
    const { errors, region, left, earn, shot } = await open(page, at('ch04_eterna_forest'), { size });
    // Speed mode leaves a shiny Pokémon to the player: none may turn up here.
    await page.evaluate(() => { const roll = Math.random; Math.random = () => Math.max(roll(), 0.002); });
    await page.locator('[data-pk-switch="speed"]').click({ force: true });
    await expect(page.locator('.pk-alert')).toContainText('저절로');
    await expect(page.locator('[data-pk-modal]')).toHaveCount(0);
    await page.waitForTimeout(500);
    expect(await left()).toBe(500);
    expect((await region()).activeBattle).toBeFalsy();
    await earn(1);
    await expect.poll(left).toBe(500);
    await expect.poll(async () => (await region()).activeBattle?.turn > 0).toBe(true);
    await expect(page.locator('.pk-cmd-fight')).toBeEnabled();
    await shot('speed-battle');
    // Many cards at once: every one of them is a turn, none of the savings is touched.
    for (let i = 0; i < 12; i += 1) await earn(1);
    await expect.poll(left).toBe(500);
    expect((await region()).pointsSpent).toBe(13);
    // By hand a battle is played turn by turn, as ever.
    const turn = (await region()).activeBattle?.turn;
    if (turn) {
      await page.locator('.pk-cmd-fight').click();
      await page.locator('.pk-move-btn:enabled').first().click();
      await expect.poll(left).toBe(499);
    }
    await expect(page.locator('[data-pk-modal="battle-result"]')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

const plain = (v) => JSON.parse(JSON.stringify(v));
const makeMon = (key, level, opts) => createMon(sinnoh, key, level, opts);
/** What a speed mode battle left of a newborn before release 461: the values of its egg. */
const breakHatchling = (mon) => Object.assign(mon, { hatched: true, moves: [], stats: { hp: 1, atk: 1, def: 1, spa: 1, spd: 1, spe: 1 }, hp: 1, maxHp: 1 });

test('배틀 중에 태어나 망가진 포켓몬은 어디에 있든 고치고, 멀쩡한 포켓몬과 알은 그대로 둔다', async () => {
  const save = normalizeSave({ ...createEmptySave(), currentRegion: 'sinnoh' });
  const whole = () => createMon(sinnoh, '447', 1, { nature: 'adamant', ivs: { hp: 31, atk: 20, def: 10, spa: 5, spd: 0, spe: 15 }, metLocation: '키우미집에서 부화' });
  const broken = [];
  const hurt = (over = {}) => { const good = whole(); broken.push([good, breakHatchling(Object.assign(plain(good), over))]); return broken.at(-1)[1]; };
  const fine = () => Object.assign(createMon(sinnoh, '445', 50), { hp: 3, status: 'brn' });
  const egg = { uid: 'egg', isEgg: true, speciesKey: '447', eggStepsLeft: 9, level: 1, hp: 1, maxHp: 1, stats: { hp: 1 }, moves: [] };
  const rs = save.regions.sinnoh;
  Object.assign(rs, { started: true, party: [fine(), hurt(), egg], pcOverflow: [hurt(), fine()] });
  rs.boxes[0][0] = hurt();
  rs.boxes[17][29] = hurt();
  rs.boxes[3][3] = fine();
  rs.boxes[3][4] = { ...egg, uid: 'egg2' };
  rs.daycare.slots = [{ mon: hurt() }, { mon: fine() }];
  rs.activeBattle = { playerSide: { team: [plain(rs.party[1])] }, enemySide: { team: [] } }; // would write the empty moves back
  save.regions.kanto = { ...createEmptyRegionState('kanto'), daycareSolo: { mon: hurt() } };
  save.crossRegionBank = [hurt(), fine()];
  const lost = { uid: 'x', key: 'no-such-species', level: 5, moves: [] };
  save.crossRegionBank.push(lost);

  const was = plain(save);
  expect(repairHatchlings(save, makeMon)).toBe(7);
  for (const [good, mon] of broken) {
    expect([mon.stats, mon.hp, mon.maxHp, mon.moves]).toEqual([good.stats, good.maxHp, good.maxHp, good.moves]);
    expect(mon).toMatchObject({ uid: good.uid, nature: good.nature, ivs: good.ivs, level: 1, shiny: good.shiny, ability: good.ability, hatched: true });
  }
  expect(rs.activeBattle.playerSide.team[0].moves).toEqual(broken[0][0].moves);
  // Everything else is what it was, to the letter.
  for (const [, mon] of broken) for (const k of ['stats', 'hp', 'maxHp', 'moves']) delete mon[k];
  const rest = (v) => JSON.stringify(v, (k, x) => (x?.hatched ? Object.fromEntries(Object.entries(x).filter(([f]) => !['stats', 'hp', 'maxHp', 'moves'].includes(f))) : x));
  expect(rest(save)).toBe(rest(was));

  // Bottle Caps, a mint and training count; the second look finds nothing left to do.
  const grown = hurt({ level: 30, hyper: ['spe'], mint: 'jolly', evs: { hp: 0, atk: 252, def: 0, spa: 0, spd: 0, spe: 4 } });
  const again = { regions: { sinnoh: { party: [grown] } } };
  expect(repairHatchlings(again, makeMon)).toBe(1);
  expect(grown.stats).toEqual(createMon(sinnoh, '447', 30, { nature: 'jolly', ivs: { ...whole().ivs, spe: 31 }, evs: grown.evs }).stats);
  expect([grown.ivs.spe, grown.nature, grown.moves.length > 1]).toEqual([15, 'adamant', true]);
  const once = plain(again);
  expect(repairHatchlings(again, makeMon)).toBe(0);
  expect(plain(again)).toEqual(once);
});

test('화면: 다시 열면 망가진 포켓몬이 고쳐져 있고, 고친 것이 저장된다', async ({ page }) => {
  const good = createMon(sinnoh, '447', 1);
  const { errors, region } = await open(page, at('ch04_eterna_forest', { party: [createMon(sinnoh, '392', 100), breakHatchling(plain(good))] }));
  expect((await region()).party[1].moves).toEqual([]);
  await page.evaluate(async () => {
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    document.body.innerHTML = '<div class="game-host"></div>';
    await mount(document.querySelector('.game-host'), { store: { key: 'dc-game:pokemon:auto', set() {} }, points: { balance: () => 5, spend: () => true } });
  });
  expect((await region()).party[1]).toMatchObject({ uid: good.uid, stats: good.stats, hp: good.maxHp, maxHp: good.maxHp, moves: good.moves });
  const onDisk = await page.evaluate(async () => {
    const { loadSave } = await import('/v2/games/pokemon/engine/state.mjs');
    return (await loadSave({ store: { key: 'dc-game:pokemon:auto' } })).regions.sinnoh.party[1].moves;
  });
  expect(onDisk).toEqual(good.moves);
  expect(errors).toEqual([]);
});

test('개발자 모드를 켠 사이 이야기 자리가 바뀌었으면, 끌 때 옛 모험을 지금 자리로 옮겨 되돌린다', async () => {
  const api = { store: { key: 'auto-dev-rev' } };
  const state = normalizeSave({ ...createEmptySave(), currentRegion: 'sinnoh' });
  Object.assign(state.regions.sinnoh, { started: true, stageId: 'ch03_route_204', completedStages: chain.slice(0, chain.indexOf('ch03_route_204')), party: [createMon(sinnoh, '390', 12)] });
  state.regions.sinnoh.stageProgress.trainerIdx = 3;
  expect(enableDevMode(sinnoh, state, 'sinnoh', makeMon).ok).toBe(true);
  // Same layout: byte for byte what it was.
  const same = plain(state);
  const text = JSON.stringify(same.devBackup.sinnoh);
  disableDevMode(same);
  expect(JSON.stringify(same.regions.sinnoh)).toBe(text);

  state.devBackup.sinnoh.storyRev = 12;
  const want = normalizeRegionState(plain(state.devBackup.sinnoh), 'sinnoh');
  expect(disableDevMode(state)).toEqual({ ok: true, restored: ['sinnoh'] });
  const rs = state.regions.sinnoh;
  expect(rs.storyRev).toBe(sinnoh.region.storyRev);
  expect(plain(rs)).toEqual(plain(want));
  expect(rs.stageProgress.trainerIdx).toBe(0); // three of the old road's trainers = its southern half is done
  const read = [];
  for (let i = 0; i < 2; i += 1) {
    await saveState(api, state);
    read.push(plain((await loadSave(api)).regions.sinnoh));
  }
  expect(read[0]).toEqual(plain(rs));
  expect(read[1]).toEqual(read[0]);
});

test('스피드 모드의 한 턴은 옆에서 보이게 움직이고, 다음 카드가 오면 바로 넘어간다', async ({ page }) => {
  const rs = at('ch04_eterna_forest', {}, 26);
  await withDice(5, () => runSpeedMode(sinnoh, rs, purse(1), { budget: 1, world: sinnoh.world }));
  const { region, left, earn, errors } = await open(page, rs, { speed: true, fast: false });
  await expect(page.locator('.pk-cmd-fight')).toBeEnabled();
  await earn(1);
  await expect(page.locator('.pk-dialogue-text')).toContainText(/의 |!/);
  await expect(page.locator('.pk-next-cover')).toBeVisible();
  for (let i = 0; i < 6; i += 1) await earn(1);
  // The turn on screen makes way for the next card. The last three (`SPEED_WATCH_MAX`) play in full: up to 15 seconds with switches, abilities and EXP.
  await expect.poll(async () => await left() <= 503, { timeout: 5000 }).toBe(true);
  await expect.poll(left, { timeout: 25000 }).toBe(500);
  await expect.poll(async () => (await region()).pointsSpent, { timeout: 4000 }).toBe((rs.pointsSpent || 0) + 7);
  expect(errors).toEqual([]);
});

test('스피드 모드: 화면을 떠난 뒤의 턴은 장면을 기다리지 않아, 이긴 결과가 포인트와 함께 저장된다', async ({ page }) => {
  await page.addInitScript(installServer);
  const rs = at('ch04_eterna_forest', {}, 26);
  rs.party = [createMon(sinnoh, '398', 60, { moves: ['aerial-ace'], shiny: false })]; // it never misses
  rs.activeBattle = createBattle(sinnoh, { kind: 'trainer', regionState: rs, stageId: 'ch04_eterna_forest',
    enemyTrainer: { nameKo: '민수', titleKo: '반바지 꼬마', prizeMult: 4, party: Array.from({ length: 3 }, () => ({ key: '401', level: 5, moves: ['growl'] })) } });
  const { left, earn, errors } = await open(page, rs, { points: 0, speed: true, fast: false });
  await expect(page.locator('.pk-cmd-fight')).toBeEnabled();
  await earn(3);
  await expect.poll(left).toBe(2);
  const late = await page.evaluate(async () => {
    const { unpackSave } = await import('/v2/games/pokemon/engine/cloud.mjs');
    // Won: the trainer is behind the player (the run may have met somebody wild since).
    const won = async () => (await unpackSave(JSON.parse(localStorage.getItem('server:auto')).data)).save.regions.sinnoh.activeBattle?.kind !== 'trainer';
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
    const nap = () => new Promise((done) => { setTimeout(done, 20); });
    const until = performance.now() + 30000;
    while (window.__left > 0 && performance.now() < until) await nap();
    const since = performance.now();
    while (!(await won()) && performance.now() < until) await nap();
    return performance.now() - since;
  });
  expect(late).toBeLessThan(1500); // with its scenes: ten seconds
  expect(errors).toEqual([]);
});

test('스피드 모드로 가는 동안 다른 창의 모험이 저장되면, 그 턴에서 멈추고 남은 포인트는 쓰지 않는다', async ({ page }) => {
  await page.addInitScript(installServer);
  const rs = at('ch04_eterna_forest', {}, 26);
  const foe = createMon(sinnoh, '143', 26, { moves: ['splash'], shiny: false });
  foe.hp = foe.maxHp = 9999;
  rs.activeBattle = createBattle(sinnoh, { kind: 'wild', wildMon: foe, regionState: rs, stageId: 'ch04_eterna_forest' });
  const { left, earn, errors } = await open(page, rs, { points: 0, speed: true, fast: false });
  await expect(page.locator('.pk-cmd-fight')).toBeEnabled();
  await page.evaluate(() => window.__pkDebug.sendNow());
  await earn(3);
  await expect.poll(left).toBe(2);
  await page.evaluate(async () => {
    const { packSave } = await import('/v2/games/pokemon/engine/cloud.mjs');
    const other = window.__pkDebug.getState();
    other.regions.sinnoh.money = 1;
    const at = 'server:auto';
    const { rev } = JSON.parse(localStorage.getItem(at));
    localStorage.setItem(at, JSON.stringify({ rev: rev + 1, savedAt: Date.now(), data: await packSave(other, { id: 'phone', open: true, device: 'x', tab: 'y', no: 1 }) }));
    await window.__pkDebug.sendNow();
  });
  await expect(page.locator('[data-pk-modal="save-choice"]')).toBeVisible({ timeout: 15000 });
  expect(await left()).toBe(2);
  expect(errors).toEqual([]);
});

test('공중날기 뒤에는 그 마을의 길로 떠난다: 원래 위치로 단추가 없고, 이야기가 기다리는 마을이면 그 자리에 내린다', async ({ page }) => {
  const rs = at('ch08_celestic_town', { visitedFlyIds: ['JUBILIFE_CITY', 'CELESTIC_TOWN'], currentFlyId: 'JUBILIFE_CITY' });
  const { errors, region, shot } = await open(page, rs);
  await expect(page.locator('.pk-header')).toContainText('축복시티');
  await expect(page.getByText('원래 위치로')).toHaveCount(0);
  await expect(page.locator('[data-pk-action="next"]')).toHaveCount(0);
  await shot('flown');
  await page.locator('.pk-quick-menu button', { hasText: '타운맵' }).click();
  await page.locator('[data-pk-map-zone="CELESTIC_TOWN"] .pk-tmap-piece').first().click();
  await expect(page.locator('.pk-header')).toContainText('봉신마을');
  await expect.poll(async () => (await region()).currentFlyId || '').toBe('');
  expect((await region()).stageId).toBe('ch08_celestic_town');
  await expect(page.locator('.pk-ctrl-dialogue')).toBeVisible(); // the talk that waits there
  expect(errors).toEqual([]);
});

test('포켓몬리그 도전 중에 날아왔을 때만 리그로 돌아가는 단추가 있다', async ({ page }) => {
  const { errors, region } = await open(page, at('ch17_e4_bertha', { currentFlyId: 'JUBILIFE_CITY', visitedFlyIds: ['JUBILIFE_CITY'] }));
  const back = page.locator('[data-pk-action="next"]');
  await expect(back).toHaveText(/포켓몬리그.*돌아가기/);
  await back.click();
  await expect.poll(async () => (await region()).currentFlyId || '').toBe('');
  expect(errors).toEqual([]);
});
