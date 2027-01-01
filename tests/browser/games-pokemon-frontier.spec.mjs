import { test, expect } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import * as B from '../../public/v2/games/pokemon/engine/battle.mjs';
import { ROTOM_FORMS } from '../../public/v2/games/pokemon/engine/gifts.mjs';
import * as F from '../../public/v2/games/pokemon/engine/frontier.mjs';

const GAME = new URL('../../public/v2/games/pokemon/', import.meta.url);
const json = (name) => JSON.parse(readFileSync(new URL(`data/${name}.json`, GAME)));
const db = { pokedex: json('pokedex'), moves: json('moves'), items: json('items'), abilities: json('abilities'), rules: json('rules'), story: json('sinnoh_story'), world: json('sinnoh_world') };
const data = json('frontier');
const EVENT_IDS = Object.keys(F.ROULETTE);

/** Seeded, so a run that passes keeps passing. */
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const withSeed = (seed, run) => {
  const real = Math.random;
  Math.random = seeded(seed);
  try { return run(); } finally { Math.random = real; }
};
const region = (extra = {}) => Object.assign(createEmptyRegionState('sinnoh'), {
  started: true, championCleared: true, stageId: 'pg_fight_area',
  party: [createMon(db, '445', 72, { heldItem: 'leftovers' }), createMon(db, '448', 40, { heldItem: 'life-orb' }), createMon(db, '395', 100, { heldItem: 'focus-sash' })],
  ...extra,
});
const run = (rs) => rs.frontier.run;
const enter = (rs, facility, opts = {}) => {
  const picks = facility === 'factory' ? [] : facility === 'hall' ? [0] : [0, 1, 2];
  const res = F.startRun(db, data, rs, { facility, picks, ...opts });
  expect(res.ok, res.reason).toBe(true);
  return run(rs);
};

/** Everything before the battle: rent, choose a type, stop the wheel. False = the battle was passed. */
function toBattle(rs) {
  F.prepareNext(db, data, rs);
  if (run(rs).phase === 'swap') { expect(F.swapRental(db, rs).ok).toBe(true); F.prepareNext(db, data, rs); }
  if (run(rs).phase === 'rent') {
    const list = run(rs).rentals;
    const picks = [];
    for (let i = 0; i < 6 && picks.length < 3; i += 1) if (!F.duplicateReason(db, [...picks, i].map((n) => list[n]))) picks.push(i);
    expect(F.rentTeam(db, rs, picks).ok).toBe(true);
    F.prepareNext(db, data, rs);
  }
  if (run(rs).phase === 'type') {
    const type = F.HALL_TYPES.find((t) => F.hallType(rs, t).next);
    expect(F.chooseHall(db, data, rs, type, F.hallType(rs, type).next).ok).toBe(true);
  }
  if (run(rs).phase === 'roulette') {
    const res = F.stopRoulette(rs);
    expect(res.ok).toBe(true);
    if (res.id === 'pass') { expect(F.passBattle(rs).ok).toBe(true); return false; }
  }
  return true;
}

/** Plays a battle to its end with the strongest usable move. `boost` keeps our side ahead. */
function autoBattle(rs, { boost = false } = {}) {
  const battle = F.beginBattle(db, rs);
  expect(battle, `${run(rs).facility} ${run(rs).phase}`).toBeTruthy();
  const arena = F.arenaOf(rs);
  if (boost) for (const m of battle.playerSide.team) { m.maxHp = 9999; m.hp = 9999; m.stats = { hp: 9999, atk: 900, def: 900, spa: 900, spd: 900, spe: 900 }; }
  for (let turn = 0; !battle.outcome && turn < 250; turn += 1) {
    const side = battle.playerSide;
    let action;
    if (battle.forcedSwitch) action = { type: 'switch', partyIdx: side.team.findIndex((m, i) => m.hp > 0 && i !== side.activeIdx) };
    else {
      let best = [-1, 0];
      side.team[side.activeIdx].moves.forEach((m, i) => {
        if (m.pp <= 0 || B.moveBlockReason(db, battle, 'player', m.slug) || (side.volatile.choiceLock && side.volatile.choiceLock !== m.slug)) return;
        const { damage } = B.estimateMoveDamage(db, battle, 'player', db.moves[m.slug]);
        if (damage > best[0]) best = [damage, i];
      });
      action = { type: 'move', moveIdx: best[1] };
    }
    B.stepBattle(db, battle, action, arena, { devMode: false });
  }
  if (!battle.outcome) battle.outcome = 'lose';
  if (boost) for (const m of battle.playerSide.team) { const own = run(rs).team.find((t) => t.uid === m.uid); m.hp = Math.min(own.maxHp, m.hp); }
  F.finishBattle(db, rs, battle.outcome);
  return battle;
}

test('자료: 상대 세트 90개 이상이 모두 배울 수 있는 기술·있는 특성·있는 도구만 쓴다', () => {
  const brains = [...Object.values(data.brains).flatMap((b) => Object.values(b)).flat(), ...Object.values(data.partners).flat()];
  expect(data.sets.length).toBeGreaterThanOrEqual(90);
  expect(new Set(data.sets.map((s) => s.tier))).toEqual(new Set([1, 2, 3, 4]));
  for (const set of [...data.sets, ...brains]) {
    const sp = db.pokedex.species[set.key];
    const at = `${set.key} ${sp?.nameKo}`;
    expect(sp, at).toBeTruthy();
    expect(set.moves.length === 4 && new Set(set.moves).size === 4, at).toBe(true);
    for (const m of set.moves) expect(Boolean(db.moves[m]) && (F.canLearn(db, data, set.key, m) || ROTOM_FORMS.some((r) => r.key === set.key && r.move === m)), `${at} ${m}`).toBe(true);
    if (set.item) expect(db.items[set.item], `${at} ${set.item}`).toBeTruthy();
    if (set.ability) expect([...(sp.abilities || []), sp.hiddenAbility].filter(Boolean), at).toContain(set.ability);
    const mon = F.buildSetMon(db, set, 50, 31);
    expect(mon.level === 50 && Object.values(mon.evs).reduce((a, b) => a + b, 0) <= 510 && mon.moves.length === 4, at).toBe(true);
    expect(existsSync(new URL(`assets/${sp.sprites.front}`, GAME)), at).toBe(true);
  }
  for (const id of ['tower', 'arcade', 'castle']) for (const n of [1, 2]) expect(F.duplicateReason(db, data.brains[id][n].map((s) => ({ ...s, heldItem: s.item })))).toBe('');
  // Every type of the Hall has opponents.
  for (const t of F.HALL_TYPES) expect(data.sets.some((s) => db.pokedex.species[s.key].types.includes(t)), t).toBe(true);
  for (const def of Object.values(F.FACILITIES)) {
    for (const path of [def.bg, def.enemyGround, def.playerGround, def.brain.sprite]) expect(existsSync(new URL(`assets/${path}`, GAME)), path).toBe(true);
  }
});

test('들어가기: 챔피언 뒤에만 열리고, 같은 종류·같은 도구를 이름과 함께 알려 준다', () => {
  const locked = region({ championCleared: false });
  expect(F.startRun(db, data, locked, { facility: 'tower', picks: [0, 1, 2] }).reason).toContain('챔피언');
  expect(F.startRun(db, data, locked, { facility: 'tower', picks: [0, 1, 2], devMode: true }).ok).toBe(true);
  const rs = region();
  rs.party.push(createMon(db, '445', 30), createMon(db, '143', 30, { heldItem: 'leftovers' }), { isEgg: true, uid: 'egg', speciesKey: '175' });
  expect(F.checkEntry(db, rs, 'tower', [0, 1, 3])).toMatchObject({ ok: false, reason: expect.stringMatching(/한카리아스.*한카리아스.*같은 종류/) });
  expect(F.checkEntry(db, rs, 'tower', [0, 1, 4])).toMatchObject({ ok: false, reason: expect.stringMatching(/한카리아스.*잠만보.*먹다남은음식/) });
  expect(F.checkEntry(db, rs, 'tower', [0, 1, 5]).reason).toContain('알');
  expect(F.checkEntry(db, rs, 'tower', [0, 1]).reason).toContain('2/3');
  expect(F.checkEntry(db, rs, 'hall', [1]).ok).toBe(true);
});

test('Lv.50 규칙: 넘는 포켓몬만 사본이 Lv.50이 되고 원래 파티·가방은 한 글자도 안 바뀐다', () => {
  const rs = region({ bag: { potion: 3 }, money: 1234 });
  rs.party[0].hp = 7;
  rs.party[0].moves[0].pp = 1;
  const before = JSON.stringify([rs.party, rs.bag, rs.money, rs.pokedexSeen]);
  const r = enter(rs, 'tower');
  expect(r.team.map((m) => m.level)).toEqual([50, 40, 50]);
  expect(r.team[0].hp).toBe(r.team[0].maxHp);
  expect(r.team[0].moves[0].pp).toBe(r.team[0].moves[0].maxPp);
  expect(r.team.some((m) => rs.party.some((p) => p.uid === m.uid))).toBe(false);
  withSeed(3, () => { toBattle(rs); const b = autoBattle(rs); expect(b.noGain).toBe(true); });
  expect(JSON.stringify([rs.party, rs.bag, rs.money, rs.pokedexSeen])).toBe(before);
  for (const id of F.FACILITY_IDS) {
    const each = region();
    const same = JSON.stringify(each.party);
    withSeed(5, () => { enter(each, id); if (toBattle(each)) autoBattle(each); });
    expect(JSON.stringify(each.party), id).toBe(same);
  }
});

test('다섯 시설 모두 자동 배틀로 라운드를 끝내고 BP를 받는다', () => {
  withSeed(11, () => {
    for (const id of F.FACILITY_IDS) {
      const rs = region();
      enter(rs, id);
      const names = new Set();
      while (run(rs).phase !== 'round') {
        if (toBattle(rs)) { names.add(run(rs).next.trainer.nameKo); expect(autoBattle(rs, { boost: true }).outcome, id).toBe('win'); }
        expect(run(rs).phase, id).not.toBe('over');
        if (id !== 'castle' && run(rs).phase === 'ready') expect(run(rs).team.every((m) => m.hp === m.maxHp && !m.status)).toBe(true);
      }
      expect(names.size).toBeGreaterThan(3);
      const def = F.FACILITIES[id];
      expect([run(rs).streak, run(rs).wins, rs.frontier.best[id]], id).toEqual([def.round, def.round, def.round]);
      expect(rs.frontier.bp, id).toBeGreaterThanOrEqual(3);
      expect(run(rs).reward.bp).toBe(3);
      expect(F.nextRound(rs)).toBe(true);
      F.prepareNext(db, data, rs);
      expect(run(rs).wins).toBe(0);
      expect(F.forfeitRun(rs)).toBe(true);
      expect([rs.frontier.streaks[run(rs).key], run(rs).phase, rs.frontier.best[id]]).toEqual([0, 'over', def.round]);
    }
    // Longer streaks pay more, up to 7.
    const rs = region();
    enter(rs, 'tower');
    Object.assign(run(rs), { streak: 62, wins: 6, next: null });
    F.prepareNext(db, data, rs);
    autoBattle(rs, { boost: true });
    expect(run(rs).reward.bp).toBe(7);
  });
});

test('꾸미지 않은 자동 배틀도 멈추지 않고 끝까지 간다', () => {
  withSeed(21, () => {
    for (const id of F.FACILITY_IDS) for (let i = 0; i < 6; i += 1) {
      const rs = region();
      enter(rs, id, { level: i % 2 ? 100 : 50 });
      for (let n = 0; n < 12 && !['round', 'over'].includes(run(rs).phase); n += 1) if (toBattle(rs)) autoBattle(rs);
      expect(['round', 'over'], id).toContain(run(rs).phase);
      if (run(rs).phase === 'over') expect(rs.frontier.streaks[run(rs).key]).toBe(0);
    }
  });
});

test('프런티어 브레인: 정해진 연승에서 나오고 은·금프린트와 20BP를 준다', () => {
  const names = { tower: '종수', factory: '다슬', arcade: '달리아', castle: '코크란', hall: '케이트' };
  withSeed(31, () => {
    for (const id of F.FACILITY_IDS) {
      const rs = region();
      enter(rs, id);
      for (const [i, print] of ['silver', 'gold'].entries()) {
        const res = F.jumpBeforeBrain(rs);
        const at = (id === 'hall' ? [50, 170] : [21, 49])[i];
        expect(res).toMatchObject({ ok: true, at });
        toBattle(rs);
        const { next } = run(rs);
        expect([next.brain, next.n, next.trainer.nameKo], id).toEqual([i + 1, at, names[id]]);
        const keys = next.team.map((m) => m.key);
        if (data.brains[id]) expect([...keys].sort()).toEqual(data.brains[id][i + 1].map((s) => s.key).sort());
        const bp = rs.frontier.bp;
        const b = autoBattle(rs, { boost: true });
        expect([b.kind, b.outcome, rs.frontier.prints[id]]).toEqual(['boss', 'win', print]);
        expect(run(rs).reward).toMatchObject({ brainBp: 20, print });
        expect(rs.frontier.bp - bp).toBe(20 + run(rs).reward.bp);
        expect(run(rs).phase).toBe('round');
        F.nextRound(rs);
        F.prepareNext(db, data, rs);
      }
      // A silver match won again never takes the gold print away.
      F.forfeitRun(rs);
      F.leaveRun(rs);
      enter(rs, id);
      F.jumpBeforeBrain(rs);
      toBattle(rs);
      autoBattle(rs, { boost: true });
      expect(rs.frontier.prints[id]).toBe('gold');
      expect(run(rs).reward.print).toBe('');
    }
  });
});

test('저장: 배틀 중·배틀 사이·라운드 사이 어디서 새로 열어도 그대로 이어진다', () => {
  withSeed(41, () => {
    for (const id of F.FACILITY_IDS) {
      let rs = region();
      enter(rs, id);
      const reload = () => {
        const text = JSON.stringify(rs);
        rs = normalizeRegionState(JSON.parse(text));
        expect(JSON.stringify(rs.frontier), id).toBe(JSON.stringify(JSON.parse(text).frontier));
        expect(F.prepareNext(db, data, rs)).toBe(false);
      };
      F.prepareNext(db, data, rs);
      reload();
      while (!toBattle(rs)) reload();
      reload();
      rs.activeBattle = F.beginBattle(db, rs);
      reload();
      expect(rs.activeBattle.special).toMatchObject({ kind: 'frontier', facility: id, noBag: true });
      expect(rs.activeBattle.playerSide.team.map((m) => m.uid)).toEqual(F.arenaOf(rs).party.map((m) => m.uid));
      rs.activeBattle = null;
      F.finishBattle(db, rs, 'win');
      F.prepareNext(db, data, rs);
      expect(run(rs).streak).toBeGreaterThan(0);
      reload();
      run(rs).phase = 'round';
      const streak = run(rs).streak;
      expect(F.leaveRun(rs)).toBe(true);
      reload();
      expect(enter(rs, id).streak).toBe(streak);
    }
  });
  for (const raw of [undefined, null, [], 'x', { bp: -5, prints: { tower: 'diamond' }, run: { facility: 'nope' } }, { run: { facility: 'tower', phase: 'battle', team: [{}] } }]) {
    expect(F.normalizeFrontier(raw)).toMatchObject({ bp: 0, run: null, prints: { tower: 'none' } });
  }
});

test('팩토리: 힌트를 먼저 보고 빌린 뒤, 이기면 상대 한 마리와 바꾸거나 그대로 둔다', () => {
  withSeed(51, () => {
    for (const level of [50, 100]) {
      const rs = region();
      const r = enter(rs, 'factory', { level });
      expect(r.rentals).toHaveLength(6);
      expect(new Set(r.rentals.map((m) => m.key)).size).toBe(6);
      expect(r.next.hint.length).toBeGreaterThan(8);
      expect(r.rentals.every((m) => m.level === level)).toBe(true);
      const foes = r.next.team.map((m) => m.uid);
      expect(F.rentTeam(db, rs, [0, 1]).ok).toBe(false);
      toBattle(rs);
      expect(r.next.team.map((m) => m.uid)).toEqual(foes);
      autoBattle(rs, { boost: true });
      expect(r.phase).toBe('swap');
      const [mine, theirs] = [r.team.map((m) => m.key), r.next.team.map((m) => m.key)];
      expect(F.swapRental(db, rs, 1, 2).ok).toBe(true);
      expect(r.team.map((m) => m.key)).toEqual([mine[0], theirs[2], mine[2]]);
      expect(r.team.every((m) => m.hp === m.maxHp)).toBe(true);
      toBattle(rs);
      autoBattle(rs, { boost: true });
      const kept = r.team.map((m) => m.uid);
      expect(F.swapRental(db, rs).ok).toBe(true);
      expect(r.team.map((m) => m.uid)).toEqual(kept);
    }
  });
});

test('아케이드: 룰렛 20가지가 모두 실제로 듣고, 멈추기 전에 정해진 결과가 새로고침에도 같다', () => {
  expect(EVENT_IDS.length).toBeGreaterThanOrEqual(12);
  withSeed(61, () => {
    for (const id of EVENT_IDS) {
      const ev = F.ROULETTE[id];
      const rs = region();
      const r = enter(rs, 'arcade');
      r.roulette = { cells: [id, ...EVENT_IDS.filter((x) => x !== id)].slice(0, 16), hit: 0, stopped: false, loans: ['life-orb', 'leftovers', 'quick-claw'] };
      r.next.team = ['143', '398', '445'].map((key) => createMon(db, key, 50, { ability: 'pressure' }));
      r.team = ['143', '398', '445'].map((key) => createMon(db, key, 50, { ability: 'pressure' }));
      const bp = rs.frontier.bp;
      expect(F.stopRoulette(rs)).toMatchObject({ ok: true, id });
      expect(F.stopRoulette(rs).ok).toBe(false);
      expect(rs.frontier.bp - bp, id).toBe(ev.bp || 0);
      if (ev.pass) {
        expect(F.beginBattle(db, rs)).toBeNull();
        expect(F.passBattle(rs).ok).toBe(true);
        expect(r.streak).toBe(1);
        continue;
      }
      const battle = F.beginBattle(db, rs);
      const [us, them] = [battle.playerSide.team, battle.enemySide.team];
      const hit = ev.who === 'ally' ? us : them;
      const other = ev.who === 'ally' ? them : us;
      const plain = r.team;
      if (ev.status) { expect(hit.map((m) => m.status), id).toEqual([ev.status, ev.status, ev.status]); expect(other.every((m) => !m.status)).toBe(true); }
      if (ev.weather) expect([battle.weather, battle.weatherTurns], id).toEqual([ev.weather, 5]);
      if (ev.hp) { hit.forEach((m) => expect(m.hp).toBe(Math.floor(m.maxHp * 0.8))); expect(other.every((m) => m.hp === m.maxHp)).toBe(true); }
      if (ev.level) hit.forEach((m) => expect(m.level).toBe(50 + ev.level));
      if (ev.speed) hit.forEach((m, i) => expect(m.stats.spe).toBe(Math.floor(plain[i].stats.spe * 1.5)));
      if (ev.loan) expect(hit.map((m) => m.heldItem)).toEqual(['life-orb', 'leftovers', 'quick-claw']);
      expect(ev.bp || ev.status || ev.weather || ev.hp || ev.level || ev.speed || ev.loan, id).toBeTruthy();
      // Only for this battle.
      expect(r.team.every((m) => m.level === 50 && !m.status && m.hp === m.maxHp && !m.heldItem), id).toBe(true);
    }
    const rs = region();
    const r = enter(rs, 'arcade');
    const { cells, hit } = r.roulette;
    const again = normalizeRegionState(JSON.parse(JSON.stringify(rs)));
    expect(F.stopRoulette(again).id).toBe(cells[hit]);
    expect(new Set(cells).size).toBe(16);
  });
});

test('캐슬: 회복 없이 이어지고, CP 서비스 9가지와 랭크가 모두 듣는다', () => {
  withSeed(71, () => {
    const rs = region();
    const r = enter(rs, 'castle');
    const castle = () => rs.frontier.castle;
    const buy = (id, opts) => { const cp = castle().cp; const res = F.castleService(db, rs, id, opts); if (res.ok) expect(cp - castle().cp).toBe(F.CASTLE_SERVICES[id].cp); return res; };
    expect(castle().cp).toBe(10);
    // Damage carries over, and a better finish pays more CP.
    F.beginBattle(db, rs);
    const [a, b] = F.arenaOf(rs).party;
    a.hp = 5; a.status = 'par'; a.moves[0].pp = 0; a.heldItem = null; b.hp = 0;
    F.finishBattle(db, rs, 'win');
    F.prepareNext(db, data, rs);
    expect([r.team[0].hp, r.team[0].status, r.team[0].moves[0].pp, r.team[0].heldItem, r.team[1].hp]).toEqual([5, 'par', 0, null, 0]);
    expect(castle().cp).toBe(10 + r.lastCp);
    expect(F.castleReward([{ hp: 10, maxHp: 10 }])).toBeGreaterThan(F.castleReward([{ hp: 1, maxHp: 10 }]));
    expect(F.castleReward([{ hp: 1, maxHp: 10 }])).toBeGreaterThan(F.castleReward([{ hp: 0, maxHp: 10 }]));
    // Rank 2 and 3 are closed at first, then opened with CP.
    for (const id of ['pp', 'all', 'item', 'strong', 'down', 'skip']) expect(F.castleBlock(db, rs, id), id).toMatch(/랭크/);
    castle().cp = 0;
    expect(F.castleService(db, rs, 'look').reason).toContain('CP');
    expect(F.castleRankUp(rs, 'heal').ok).toBe(false);
    castle().cp = 9999;
    for (const g of Object.keys(F.CASTLE_GROUPS)) { expect(F.castleRankUp(rs, g).ok).toBe(true); expect(F.castleRankUp(rs, g).ok).toBe(true); expect(F.castleRankUp(rs, g).ok).toBe(false); }
    castle().cp = 1000;
    expect(buy('hp', { monIdx: 0 }).ok).toBe(true);
    expect([r.team[0].hp, r.team[0].status]).toEqual([r.team[0].maxHp, null]);
    expect(buy('hp', { monIdx: 0 }).ok).toBe(false);
    expect(buy('pp', { monIdx: 0 }).ok).toBe(true);
    expect(r.team[0].moves[0].pp).toBe(r.team[0].moves[0].maxPp);
    r.team[2].hp = 1;
    expect(buy('all').ok).toBe(true);
    expect(r.team.every((m) => m.hp === m.maxHp)).toBe(true);
    expect(buy('berry', { monIdx: 0, item: 'sitrus-berry' }).ok).toBe(true);
    expect(buy('berry', { monIdx: 1, item: 'sitrus-berry' }).reason).toContain('다른 포켓몬');
    expect(buy('item', { monIdx: 0, item: 'choice-band' }).ok).toBe(false);
    expect(buy('item', { monIdx: 0, item: 'leftovers' }).ok).toBe(true);
    expect(buy('strong', { monIdx: 0, item: 'choice-band' }).ok).toBe(true);
    expect(r.team[0].heldItem).toBe('choice-band');
    expect(buy('look').ok).toBe(true);
    expect(r.next.seen).toBe(true);
    const lv = r.next.team[0].level;
    expect(buy('down').ok).toBe(true);
    expect(r.next.team.every((m) => m.level === lv - 5)).toBe(true);
    const streak = r.streak;
    expect(buy('skip').ok).toBe(true);
    expect(r.streak).toBe(streak + 1);
    // Losing resets the points and the ranks.
    F.prepareNext(db, data, rs);
    F.beginBattle(db, rs);
    F.finishBattle(db, rs, 'lose');
    expect(castle()).toEqual({ cp: 10, ranks: { heal: 1, item: 1, info: 1 } });
  });
});

test('스테이지: 17개 타입, 이기면 랭크가 오르고 같은 랭크는 한 연승에 한 번만', () => {
  withSeed(81, () => {
    expect(F.HALL_TYPES).toHaveLength(17);
    const rs = region();
    const r = enter(rs, 'hall');
    expect(r.team).toHaveLength(1);
    expect(r.phase).toBe('type');
    expect(F.chooseHall(db, data, rs, 'fire', 2).ok).toBe(false);
    const levels = [];
    for (let rank = 1; rank <= 9; rank += 1) {
      expect(F.chooseHall(db, data, rs, 'fire', rank).ok).toBe(true);
      expect(db.pokedex.species[r.next.team[0].key].types).toContain('fire');
      levels.push(r.next.team[0].level);
      autoBattle(rs, { boost: true });
      F.prepareNext(db, data, rs);
    }
    expect([...levels].sort((a, b) => a - b)).toEqual(levels);
    expect(levels[8]).toBeGreaterThan(levels[0]);
    expect(F.hallType(rs, 'fire')).toMatchObject({ cleared: 9, open: [10] });
    F.forfeitRun(rs);
    F.leaveRun(rs);
    enter(rs, 'hall');
    // The next streak may replay any cleared rank or skip to the newest one.
    expect(F.hallType(rs, 'fire').open).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(F.chooseHall(db, data, rs, 'fire', 10).ok).toBe(true);
  });
});

test('BP 교환소와 기술가르침: 값만큼 빠지고 배울 수 있는 기술만 가르친다', () => {
  const rs = region({ bag: {} });
  expect(F.buyWithBp(db, rs, 'power-weight').ok).toBe(false);
  rs.frontier.bp = 2000;
  let left = 2000;
  for (const [slug, price] of F.BP_SHOP) { expect(F.buyWithBp(db, rs, slug).ok, slug).toBe(true); left -= price; expect([rs.frontier.bp, rs.bag[slug]]).toEqual([left, 1]); }
  expect(F.BP_SHOP.map(([s]) => s)).toEqual(expect.arrayContaining(['power-anklet', 'toxic-orb', 'flame-orb', 'focus-sash', 'life-orb', 'choice-band', 'choice-specs', 'choice-scarf', 'leftovers', 'rare-candy']));
  expect(F.buyWithBp(db, rs, 'potion').ok).toBe(false);
  for (const [slug, t] of Object.entries(data.tutor)) expect(Boolean(db.moves[slug]) && t.bp >= 4 && t.bp <= 8, slug).toBe(true);
  expect(F.tutorMoves(db, data, rs.party[0]).map((m) => m.slug)).toContain('outrage');
  expect(F.teachTutor(db, data, rs, 0, 'ice-punch', 0).ok).toBe(false);
  const bp = rs.frontier.bp;
  expect(F.teachTutor(db, data, rs, 0, 'outrage', 0).ok).toBe(true);
  expect([rs.party[0].moves[0].slug, bp - rs.frontier.bp]).toEqual(['outrage', data.tutor.outrage.bp]);
  expect(F.tutorMoves(db, data, rs.party[0]).map((m) => m.slug)).not.toContain('outrage');
});

test('배틀 엔진: 구슬·파워시리즈·가방 금지', () => {
  withSeed(91, () => {
    const fight = (mine, special = null, noGain = false) => {
      const rs = region({ party: [mine], bag: { potion: 1 } });
      const foe = createMon(db, '143', 50);
      foe.moves = [{ slug: 'splash', pp: 40, maxPp: 40 }];
      const battle = B.createBattle(db, { kind: 'trainer', regionState: rs, enemyTrainer: { nameKo: '지우', titleKo: '트레이너', prizeMult: 0, party: [] }, enemyTeam: [foe], special, noGain });
      return { rs, battle, foe: battle.enemySide.team[0], me: battle.playerSide.team[0] };
    };
    const idle = (key, heldItem, extra = {}) => Object.assign(createMon(db, key, 50, { heldItem, ...extra }), { moves: [{ slug: 'splash', pp: 40, maxPp: 40 }] });
    const wait = ({ battle, rs }) => B.stepBattle(db, battle, { type: 'move', moveIdx: 0 }, rs, { devMode: false });
    const tox = fight(idle('143', 'toxic-orb', { ability: 'thick-fat' }));
    wait(tox);
    expect([tox.me.status, tox.me.hp]).toEqual(['tox', tox.me.maxHp]);
    wait(tox);
    expect(tox.me.maxHp - tox.me.hp).toBe(Math.floor(tox.me.maxHp / 16));
    const brn = fight(idle('143', 'flame-orb', { ability: 'thick-fat' }));
    wait(brn);
    expect(brn.me.status).toBe('brn');
    const fire = fight(idle('392', 'flame-orb'));
    wait(fire);
    expect(fire.me.status).toBeNull();

    for (const [slug, stat] of [['power-weight', 'hp'], ['power-bracer', 'atk'], ['power-belt', 'def'], ['power-lens', 'spa'], ['power-band', 'spd'], ['power-anklet', 'spe']]) {
      const gain = (item, evs = {}) => {
        const mon = createMon(db, '445', 50, { heldItem: item, evs });
        mon.moves = [{ slug: 'dragon-claw', pp: 15, maxPp: 15 }];
        const f = fight(mon);
        f.foe.hp = 1;
        for (let i = 0; i < 5 && !f.battle.outcome; i += 1) B.stepBattle(db, f.battle, { type: 'move', moveIdx: 0 }, f.rs, { devMode: false });
        expect(f.battle.outcome).toBe('win');
        return f.rs.party[0].evs[stat] || 0;
      };
      expect(gain(slug) - gain(null), slug).toBe(8);
      expect(gain(slug, { [stat]: 250 }), slug).toBe(252);
    }

    const bag = fight(createMon(db, '445', 50), { kind: 'frontier', noBag: true }, true);
    bag.me.hp = 1;
    const res = B.stepBattle(db, bag.battle, { type: 'item', itemSlug: 'potion', partyIdx: 0 }, bag.rs, { devMode: false });
    expect([bag.me.hp, bag.rs.bag.potion, bag.battle.outcome ?? null]).toEqual([1, 1, null]);
    expect(JSON.stringify(res)).toContain('가방을 쓸 수 없어요');
  });
});

/* ------------------------------------------------------------------ */
/* Partner Tower, ranks                                                */
/* ------------------------------------------------------------------ */

const duo = (rs, partner = 'cheryl', picks = [0, 1]) => {
  const res = F.startRun(db, data, rs, { facility: 'tower', picks, partner });
  expect(res.reason || 'ok').toBe('ok');
  return res.run;
};

test('파트너 타워: 내 2마리 + 파트너 2마리로 상대 4마리와 싸우고, 겹치는 종·도구는 파트너가 바꾼다', () => {
  withSeed(101, () => {
    expect(F.PARTNER_IDS).toEqual(['cheryl', 'mira', 'riley', 'marley', 'buck']);
    for (const id of F.PARTNER_IDS) {
      const sets = data.partners[id];
      expect([sets.length, F.PARTNERS[id].nameKo.length > 0, existsSync(new URL(`assets/${F.PARTNERS[id].sprite}`, GAME))], id).toEqual([3, true, true]);
      const plain = duo(region(), id);
      expect(plain.team.map((m) => m.partner || '')).toEqual(['', '', id, id]);
      expect(plain.team.slice(2).map((m) => m.key).every((k) => sets.some((s) => s.key === k)), id).toBe(true);
      expect(plain.team[2].nickname).toContain(`${F.PARTNERS[id].nameKo}의 `);
      expect(plain.team.slice(2).every((m) => m.level === 50 && m.moves.length === 4)).toBe(true);
      expect(plain.next.team).toHaveLength(4);
      // Every pair of the partner's own species and items in the player's hands still gives a legal team of four.
      for (const [a, b] of [[0, 1], [0, 2], [1, 2]]) for (const [x, y] of [[0, 1], [1, 0], [1, 2]]) {
        const rs = region({ party: [createMon(db, sets[a].key, 60, { heldItem: sets[x].item }), createMon(db, sets[b].key, 60, { heldItem: sets[y].item })] });
        const { team } = duo(rs, id);
        expect(team, `${id} ${a}${b}${x}${y}`).toHaveLength(4);
        expect(F.duplicateReason(db, team), `${id} ${a}${b}${x}${y}`).toBe('');
      }
    }
    // Only the player's own two are checked.
    const rs = region();
    rs.party.push(createMon(db, '445', 30));
    expect(F.checkEntry(db, rs, 'tower', [0, 3], false, 'mira').reason).toContain('같은 종류');
    expect(F.checkEntry(db, rs, 'tower', [0], false, 'mira').reason).toContain('1/2');
    expect(F.startRun(db, data, rs, { facility: 'arcade', picks: [0, 1], partner: 'mira' }).ok).toBe(false);
    expect(F.startRun(db, data, rs, { facility: 'tower', picks: [0, 1], partner: 'nobody' }).ok).toBe(false);
  });
});

test('파트너 타워: 연승은 따로, 7연승마다 BP, 종수는 BP 20만 주고 프린트는 그대로', () => {
  withSeed(111, () => {
    let rs = region();
    rs.frontier.streaks.tower = 5;
    rs.frontier.best.tower = 9;
    rs = normalizeRegionState(rs);
    const party = JSON.stringify(rs.party);
    duo(rs, 'riley');
    while (run(rs).phase !== 'round') {
      toBattle(rs);
      const b = autoBattle(rs, { boost: true });
      expect([b.playerSide.team.length, b.enemySide.team.length, b.outcome]).toEqual([4, 4, 'win']);
      if (run(rs).phase === 'ready') expect(run(rs).team.every((m) => m.hp === m.maxHp && !m.status && m.moves.every((v) => v.pp === v.maxPp))).toBe(true);
      const text = JSON.stringify(rs);
      rs = normalizeRegionState(JSON.parse(text));
      expect(JSON.stringify(rs.frontier)).toBe(JSON.stringify(JSON.parse(text).frontier));
    }
    expect(run(rs)).toMatchObject({ partner: 'riley', key: 'towerPartner', streak: 7, reward: { bp: 3 } });
    expect([rs.frontier.streaks.tower, rs.frontier.best.tower, rs.frontier.bp]).toEqual([5, 9, 3]);
    expect(rs.frontier.towerStats).toMatchObject({ partnerBest: 7, partnerWins: 7, singleBest: 9, singleWins: 9, partnerBy: { riley: 7, cheryl: 0 } });
    // My own two only.
    expect(rs.frontier.towerStats.used).toEqual({ 445: 7, 448: 7 });
    F.nextRound(rs);
    for (const at of [21, 49]) {
      F.prepareNext(db, data, rs);
      expect(F.jumpBeforeBrain(rs).at).toBe(at);
      toBattle(rs);
      expect([run(rs).next.trainer.nameKo, run(rs).next.team.length, new Set(run(rs).next.team.map((m) => m.key)).size]).toEqual(['종수', 4, 4]);
      const before = rs.frontier.bp;
      autoBattle(rs, { boost: true });
      expect(run(rs).reward).toMatchObject({ brainBp: 20, print: '' });
      expect([rs.frontier.prints.tower, rs.frontier.bp - before - run(rs).reward.bp]).toEqual(['none', 20]);
      F.nextRound(rs);
    }
    expect(rs.frontier.towerStats.brainWins).toBe(2);
    F.forfeitRun(rs);
    expect([rs.frontier.streaks.towerPartner, rs.frontier.streaks.tower]).toEqual([0, 5]);
    F.leaveRun(rs);
    // The singles streak goes on where it was.
    expect(enter(rs, 'tower')).toMatchObject({ streak: 5, key: 'tower' });
    expect(JSON.stringify(rs.party)).toBe(party);
  });
});

test('타워 랭크: 누적 승리와 최고 연승으로 1~10, 옛 저장은 최고 기록에서 계산한다', () => {
  expect(F.TOWER_RANKS).toHaveLength(10);
  F.TOWER_RANKS.slice(1).forEach((t, i) => expect(t.wins > F.TOWER_RANKS[i].wins && t.best > F.TOWER_RANKS[i].best).toBe(true));
  const old = (best, print = 'none') => F.normalizeFrontier({ bp: 3, best: { tower: best }, prints: { tower: print } });
  expect([0, 3, 21, 49].map((n) => F.towerRank(old(n)).rank)).toEqual([1, 2, 5, 6]);
  expect(old(21, 'silver').towerStats).toMatchObject({ singleBest: 21, singleWins: 21, brainWins: 1 });
  const f = old(0);
  expect(F.towerRank(f).next).toMatchObject({ rank: 2, winsLeft: 3, bestLeft: 3 });
  Object.assign(f.towerStats, { singleWins: 120, partnerWins: 80, partnerBest: 49 });
  expect(F.towerRank(f)).toMatchObject({ rank: 10, wins: 200, best: 49, next: null });
  f.towerStats.partnerWins = 79;
  expect(F.towerRank(f)).toMatchObject({ rank: 9, next: { rank: 10, winsLeft: 1, bestLeft: 0 } });
  // The list of used species never grows past its limit, and a new favourite can still get in.
  withSeed(121, () => {
    const rs = region();
    enter(rs, 'tower');
    rs.frontier.towerStats.used = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`x${i}`, i + 2]));
    for (let i = 0; i < 3; i += 1) { toBattle(rs); autoBattle(rs, { boost: true }); }
    expect(Object.keys(rs.frontier.towerStats.used)).toHaveLength(40);
    expect(rs.frontier.towerStats.used[448]).toBe(3);
    expect(F.mostUsed(rs.frontier)).toEqual({ key: 'x39', count: 41 });
  });
  for (const raw of [null, [], { towerStats: 'x' }, { towerStats: { used: [1], partnerBy: 4, singleWins: -3 } }]) {
    expect(F.normalizeFrontier(raw).towerStats).toEqual({ singleBest: 0, partnerBest: 0, singleWins: 0, partnerWins: 0, brainWins: 0, partnerBy: { cheryl: 0, mira: 0, riley: 0, marley: 0, buck: 0 }, used: {} });
  }
  expect(F.normalizeFrontier({ run: { facility: 'tower', phase: 'ready', partner: 'nobody', team: [{ uid: 'a', key: '445', moves: [] }] } }).run).toBeNull();
});

/* ---------------- 배틀서브웨이: the same engine, another file ---------------- */

const unova = { ...db, region: json('regions').find((r) => r.id === 'unova'), rules: { ...db.rules, ...json('unova_rules') }, story: json('unova_story'), world: json('unova_world') };
const trains = json('unova_frontier');
/** Somebody who may ride: the masters were met in the city. */
const rider = (extra = {}) => Object.assign(createEmptyRegionState('unova'), {
  started: true, stageId: 'un_gear_station', completedStages: [trains.opens.stage],
  party: [createMon(unova, '497', 60, { heldItem: 'leftovers' }), createMon(unova, '500', 72, { heldItem: 'life-orb' }), createMon(unova, '503', 40, { heldItem: 'focus-sash' }), createMon(unova, '643', 70)],
  ...extra,
});
/** Rides on until the streak is `goal` and its set is over. `after` = how the battle against the second master goes. */
function ride(rs, facility, goal, after) {
  const res = F.startRun(unova, trains, rs, { facility, picks: [0, 1, 2] });
  expect(res.ok, res.reason).toBe(true);
  const met = [];
  while (!(run(rs).phase === 'round' && run(rs).streak >= goal)) {
    expect(met.length, '끝나지 않는다').toBeLessThan(goal + 2);
    if (run(rs).phase === 'round') { F.nextRound(rs); continue; }
    rs.frontier = F.normalizeFrontier(JSON.parse(JSON.stringify(rs.frontier))); // a reload between two battles changes nothing
    F.prepareNext(unova, trains, rs);
    const { next } = run(rs);
    expect(new Set(next.team.map((m) => m.key)).size, next.trainer.nameKo).toBe(3);
    expect(next.team.every((m) => m.level === 50)).toBe(true);
    const battle = F.beginBattle(unova, rs);
    expect(battle).toBeTruthy();
    met.push({ nameKo: next.trainer.nameKo, extra: Boolean(next.extra), streak: run(rs).streak });
    rs.activeBattle = battle;
    F.finishBattle(unova, rs, next.extra ? after : 'win');
    rs.activeBattle = null;
  }
  return met;
}

test('서브웨이 자료: 세트·사람·칸이 모두 있는 포켓몬·기술·도구·그림을 가리킨다', () => {
  expect(F.frontierPlaces(trains).map((d) => d.id)).toEqual(['subway', 'subway_super']);
  for (const [key, , , item, ...moves] of trains.setRows) {
    const sp = unova.pokedex.species[key];
    expect(sp, key).toBeTruthy();
    expect(Boolean(unova.items[item]), `${sp.nameKo} ${item}`).toBe(true);
    expect(moves.length >= 1 && moves.every((m) => unova.moves[m]), `${sp.nameKo} ${moves}`).toBe(true);
  }
  for (const pool of trains.pools) expect(pool.length >= 3 && pool.every((i) => trains.setRows[i])).toBe(true);
  for (const [nameKo, , sprite, pool, intro, outro] of trains.people) {
    expect(nameKo && intro && outro && trains.pools[pool], nameKo).toBeTruthy();
    expect(existsSync(new URL(`assets/${sprite}`, GAME)), sprite).toBe(true);
  }
  for (const train of Object.values(trains.trains)) {
    for (const car of train.cars.flat()) expect(car[0] <= car[1] && trains.people[car[1]], String(car)).toBeTruthy();
    for (const who of [...Object.values(train.brains), ...Object.values(train.after)]) expect(who.team.length === 3 && who.team.every((i) => trains.setRows[i]), who.nameKo).toBe(true);
  }
  for (const [slug, bp] of F.bpShop(trains)) expect(bp > 0 && Boolean(slug.startsWith('tm-') ? unova.moves[slug.slice(3)] : unova.items[slug]), slug).toBe(true);
});

test('서브웨이 들어가기: 서브웨이마스터를 만난 뒤에 열리고, 전설과 마음의물방울은 못 타며, 슈퍼는 21연승 뒤다', () => {
  expect(F.lockReason({ completedStages: [] }, false, trains)).not.toBe('');
  const rs = rider();
  expect(F.lockReason(rs, false, trains)).toBe('');
  const start = (facility, picks) => F.startRun(unova, trains, rs, { facility, picks });
  expect(start('subway', [0, 1, 3]).ok).toBe(false); // 레시라무 and its kind stay on the platform
  rs.party[0].heldItem = 'soul-dew';
  expect(start('subway', [0, 1, 2]).ok).toBe(false);
  rs.party[0].heldItem = 'leftovers';
  expect(start('subway_super', [0, 1, 2]).ok).toBe(false);
  expect(start('subway', [0, 1, 2]).ok).toBe(true);
});

test('서브웨이: 노말은 21번째에 상행, 이기면 바로 하행. 하행에게 져도 연승과 BP는 그대로', () => withSeed(41, () => {
  const rs = rider();
  const before = JSON.stringify(rs.party);
  const met = ride(rs, 'subway', 21, 'lose');
  expect(met).toHaveLength(22);
  expect(met[20]).toMatchObject({ nameKo: '상행', extra: false });
  expect(met[21]).toEqual({ nameKo: '하행', extra: true, streak: 21 });
  expect(met.slice(0, 20).some((m) => /^[상하]행$/.test(m.nameKo))).toBe(false);
  expect(rs.frontier).toMatchObject({ bp: 9, best: { subway: 21 } });
  expect(run(rs)).toMatchObject({ streak: 21, encoreWon: '' });
  expect(JSON.stringify(rs.party)).toBe(before);
}));

test('서브웨이: 슈퍼는 49번째에 상행과 하행이 이어서 나온다', () => withSeed(42, () => {
  const rs = rider();
  rs.frontier.best.subway = 21;
  const met = ride(rs, 'subway_super', 49, 'win');
  expect(met).toHaveLength(50);
  expect(met.slice(-2).map((m) => m.nameKo)).toEqual(['상행', '하행']);
  expect(run(rs)).toMatchObject({ streak: 49, encoreWon: '하행' });
  expect(rs.frontier).toMatchObject({ bp: 5 + 6 + 7 + 8 + 9 + 10 + 10, best: { subway_super: 49 } });
}));

test('서브웨이가 생겨도 신오의 다섯 시설과 호연의 시설은 그대로다', () => {
  expect(F.frontierPlaces(data).map((d) => d.id)).toEqual(['tower', 'factory', 'arcade', 'castle', 'hall']);
  const ids = F.frontierPlaces(json('hoenn_frontier')).map((d) => d.id);
  expect(ids.length).toBeGreaterThan(0);
  for (const id of ids) expect(id).not.toMatch(/subway/);
  expect(F.lockReason({ championCleared: true }, false, data)).toBe('');
  expect(F.bpShop(data)).not.toEqual(F.bpShop(trains));
});

/* ------------------------------------------------------------------ */
/* Screens                                                             */
/* ------------------------------------------------------------------ */

const WIDTHS = [320, 360, 390, 420, 1280];

async function openGame(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !m.location().url.endsWith('/favicon.ico')) errors.push(`${m.text()} ${m.location().url}`); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  await page.setViewportSize({ width: 1280, height: 800 });
  const base = process.env.PK_PORT || '4173';
  const boot = async (saved = null) => {
    await page.goto(`http://127.0.0.1:${base}/v2/games/pokemon/data/regions.json`);
    await page.addStyleTag({ url: '/v2/style.css' });
    await page.evaluate(async (keep) => {
      window.__pkFastAnim = true;
      document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
      const { mount } = await import('/v2/games/pokemon/main.mjs');
      await mount(document.querySelector('.game-host'), {
        store: { key: 'dc-game:pokemon:frontier-test', set() {} }, points: { balance: () => 500, spend: () => true }, user: { isAdmin: true },
      });
      if (keep) await window.__pkDebug.setState(keep);
    }, saved);
  };
  await boot();
  const region = () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
  const change = (fn, arg) => page.evaluate(async ([source, value]) => {
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const save = window.__pkDebug.getState();
    // eslint-disable-next-line no-new-func
    new Function('rs', 'arg', 'mon', 'save', `return (${source})(rs, arg, mon, save)`)(save.regions.sinnoh, value, (k, lv, o) => createMon(window.__pkDebug.getDb(), k, lv, { shiny: false, ...o }), save);
    await window.__pkDebug.setState(save);
  }, [fn.toString(), arg]);
  await change((rs, _, mon, save) => {
    save.currentRegion = 'sinnoh';
    const all = window.__pkDebug.getDb().story.stages.filter((s) => !s.postgame && !s.side).map((s) => s.id);
    Object.assign(rs, {
      started: true, championCleared: true, stageId: 'pg_fight_area', activeBattle: null, bag: { potion: 5 }, playerName: '재효',
      completedStages: [...all, 'pg_fight_area'], stageProgress: { dialogueIdx: 100, afterDialogueIdx: 100, trainerIdx: 100, bossDone: true, rivalDone: true, wildBossDone: true },
      party: [mon('445', 72, { heldItem: 'leftovers' }), mon('448', 48, { heldItem: 'life-orb' }), mon('395', 60, { heldItem: 'focus-sash' }), mon('445', 20), mon('143', 55, { heldItem: 'leftovers' })],
    });
  });
  const shot = async (name) => { if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/${name}.png` }); };
  const fr = (key, value) => page.locator(value == null ? `[data-fr-${key}]` : `[data-fr-${key}="${value}"]`);
  const hub = async () => { await page.locator('[data-pk-facility="frontier"]').click(); await expect(fr('tab', 'run')).toBeVisible(); };
  return { errors, boot, region, change, shot, fr, hub, base };
}

/** Nothing sticks out sideways, buttons are at least 40px tall, text at least 11px, every picture loaded. */
async function checkLayout(page, name, widths = WIDTHS) {
  const size = page.viewportSize();
  for (const width of widths) {
    await page.setViewportSize({ width, height: width > 600 ? 800 : 780 });
    await page.waitForTimeout(40);
    const bad = await page.evaluate(() => {
      const out = [];
      const root = document.querySelector('.pk-fr') || document.querySelector('.game-host');
      if (document.documentElement.scrollWidth > innerWidth) out.push(`page ${document.documentElement.scrollWidth}`);
      const box = root.getBoundingClientRect();
      if (box.left < 0 || box.right > innerWidth + 0.5) out.push(`panel ${box.left}~${box.right}`);
      for (const n of root.querySelectorAll('*')) {
        const r = n.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        const label = `${n.tagName}.${n.className} "${(n.textContent || '').slice(0, 20)}"`;
        const scroller = n.closest('.pk-tabs');
        if (!scroller && (r.left < box.left - 0.5 || r.right > box.right + 0.5)) out.push(`out ${label}`);
        if (n.tagName === 'BUTTON' && r.height < 39.5) out.push(`${r.height.toFixed(1)}px ${label}`);
        if ([...n.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim()) && parseFloat(getComputedStyle(n).fontSize) < 11) out.push(`${getComputedStyle(n).fontSize} ${label}`);
        if (n.tagName === 'BUTTON' && n.scrollWidth > n.clientWidth + 1) out.push(`cut ${label}`);
        if (n.tagName === 'IMG' && n.complete && !n.naturalWidth) out.push(`image ${n.src}`);
      }
      return [...new Set(out)].slice(0, 12);
    });
    if (process.env.PK_SHOTS_DIR && width < 1280) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/w${width}-${name}.png` });
    expect(bad, `${name} ${width}`).toEqual([]);
  }
  if (process.env.PK_SHOTS_DIR) {
    await page.setViewportSize({ width: 390, height: 780 });
    await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/dark-${name}.png` });
    await page.evaluate(() => { delete document.documentElement.dataset.theme; });
    await page.waitForTimeout(250);
  }
  await page.setViewportSize(size);
}

/** One hit per foe ends the battle: no type is immune to Dark Pulse, and the foes only splash. */
async function winBattle(page, g) {
  const fightBtn = page.locator('.pk-cmd-fight');
  for (let i = 0; i < 60 && (await g.region()).activeBattle; i += 1) {
    await g.change((rs) => {
      const b = rs.activeBattle;
      if (!b) return;
      for (const m of b.enemySide.team) { m.hp = Math.min(m.hp, 1); m.stats.spe = 1; m.status = null; m.heldItem = null; m.ability = 'pressure'; m.moves = [{ slug: 'splash', pp: 40, maxPp: 40 }]; }
      for (const m of b.playerSide.team) { m.moves = [{ slug: 'dark-pulse', pp: 20, maxPp: 20 }]; m.stats.spe = 999; m.status = null; m.heldItem = null; }
    });
    await expect(fightBtn).toBeEnabled();
    await fightBtn.click();
    const move = page.locator('.pk-move-btn');
    await move.first().click();
    await expect.poll(async () => !(await g.region()).activeBattle || (await fightBtn.isEnabled().catch(() => false)), { timeout: 15000 }).toBe(true);
  }
  expect((await g.region()).activeBattle).toBeNull();
}

test('화면: 시설 고르기 → 배틀타워 → 새로고침 → 승리 → 기권, 원래 파티는 그대로', async ({ page }) => {
  const g = await openGame(page);
  const { fr, shot } = g;
  await shot('frontier-town');
  const party = JSON.stringify((await g.region()).party);
  await g.hub();
  await expect(fr('facility')).toHaveCount(5);
  await shot('frontier-hub-1280');
  await checkLayout(page, 'hub');
  await fr('facility', 'tower').click();
  await expect(fr('start')).toBeDisabled();
  for (const i of [0, 1, 3]) await fr('pick', i).click();
  await expect(fr('reason')).toContainText('같은 종류');
  await checkLayout(page, 'entry');
  await shot('frontier-entry-1280');
  await fr('pick', 3).click();
  await fr('pick', 4).click();
  await expect(fr('reason')).toContainText('먹다남은음식');
  await fr('pick', 4).click();
  await fr('pick', 2).click();
  await expect(fr('reason')).toHaveCount(0);
  await fr('start').click();
  await expect(fr('phase', 'ready')).toBeVisible();
  await expect(fr('foe', 'trainer')).toBeVisible();
  await shot('frontier-tower-ready-1280');
  await checkLayout(page, 'ready');
  await fr('mine', 1).click();
  await fr('go').click();
  await expect(page.locator('.pk-cmd-fight')).toBeEnabled();
  await shot('frontier-battle-1280');
  const battle = (await g.region()).activeBattle;
  expect([battle.special.facility, battle.noGain, battle.playerSide.team[0].key]).toEqual(['tower', true, '448']);
  await expect(page.locator('.pk-cmd-btn', { hasText: '가방' })).toBeDisabled();
  await expect(page.locator('.pk-cmd-btn', { hasText: '가방' })).toContainText('여기서는 쓸 수 없어요');
  await page.setViewportSize({ width: 390, height: 844 });
  await shot('frontier-battle-390');
  await page.setViewportSize({ width: 1280, height: 800 });
  // Reload in the middle: the same battle goes on.
  const saved = await page.evaluate(() => window.__pkDebug.getState());
  await g.boot(saved);
  await expect(page.locator('.pk-cmd-fight')).toBeEnabled();
  expect((await g.region()).activeBattle.enemySide.team.map((m) => m.uid)).toEqual(battle.enemySide.team.map((m) => m.uid));
  await winBattle(page, g);
  await expect(fr('phase', 'ready')).toContainText('1연승');
  expect((await g.region()).frontier.streaks.tower).toBe(1);
  await shot('frontier-tower-1win');
  // Closing keeps the run.
  await page.locator('.pk-close-btn').first().click();
  await g.hub();
  await expect(fr('phase', 'ready')).toContainText('1연승');
  await fr('go').click();
  await page.locator('.pk-cmd-btn', { hasText: '기권' }).click();
  await expect(fr('forfeit')).toBeVisible();
  await shot('frontier-forfeit');
  await fr('forfeit').click();
  await expect(fr('phase', 'over')).toContainText('1연승');
  await shot('frontier-over');
  await checkLayout(page, 'over', [320, 390]);
  const end = await g.region();
  expect([end.activeBattle, end.frontier.streaks.tower, end.frontier.best.tower]).toEqual([null, 0, 1]);
  expect(JSON.stringify(end.party)).toBe(party);
  expect(end.bag).toEqual({ potion: 5 });
  await fr('leave').click();
  await expect(fr('facility')).toHaveCount(5);
  expect(g.errors).toEqual([]);
});

test('화면: 팩토리 빌리기·교환, 아케이드 룰렛, 캐슬 CP, 스테이지 타입', async ({ page }) => {
  test.setTimeout(120000);
  const g = await openGame(page);
  const { fr, shot } = g;
  const leave = async () => {
    await fr('giveup').click();
    // The question is a line of its own; its two answers are short and stand side by side.
    await expect(page.locator('.pk-fr-acts')).toContainText('정말 기권할까요?');
    const [no, yes] = await Promise.all([fr('stay').boundingBox(), fr('giveup').boundingBox()]);
    expect([Math.abs(no.y - yes.y) < 1, Math.abs(no.height - yes.height) < 1, yes.height < 56]).toEqual([true, true, true]);
    await fr('giveup').click();
    await fr('leave').click();
  };
  await g.hub();
  await fr('facility', 'factory').click();
  await fr('level', 100).click();
  await fr('start').click();
  await expect(fr('rental')).toHaveCount(6);
  await expect(fr('hint')).toBeVisible();
  for (const i of [0, 1, 2]) await fr('rental', i).click();
  await shot('frontier-factory-rent-1280');
  await checkLayout(page, 'rent');
  await fr('rent').click();
  await fr('go').click();
  await expect(page.locator('.pk-cmd-fight')).toBeEnabled();
  await winBattle(page, g);
  await expect(fr('phase', 'swap')).toBeVisible();
  const before = (await g.region()).frontier.run;
  await fr('theirs', 1).click();
  await fr('give', 0).click();
  await shot('frontier-factory-swap-1280');
  await checkLayout(page, 'swap');
  await fr('swap').click();
  await expect(fr('phase', 'ready')).toBeVisible();
  expect((await g.region()).frontier.run.team[0].key).toBe(before.next.team[1].key);
  await leave();

  await fr('facility', 'arcade').click();
  for (const i of [0, 1, 2]) await fr('pick', i).click();
  await fr('start').click();
  await expect(fr('cell')).toHaveCount(16);
  const { cells, hit } = (await g.region()).frontier.run.roulette;
  await shot('frontier-arcade-1280');
  await checkLayout(page, 'roulette');
  await fr('stop').click();
  await expect(fr('event', cells[hit])).toBeVisible();
  await shot('frontier-arcade-event-1280');
  await checkLayout(page, 'event', [320, 1280]);
  await leave();

  await fr('facility', 'castle').click();
  for (const i of [0, 1, 2]) await fr('pick', i).click();
  await fr('start').click();
  await expect(fr('cp', 10)).toBeVisible();
  await g.change((rs) => { rs.frontier.castle.cp = 300; rs.frontier.run.team[0].hp = 9; rs.frontier.run.team[0].status = 'psn'; });
  await g.hub();
  // The HP bars of the team: red at 9 HP, green at full.
  const bars = await Promise.all([0, 1].map((i) => fr('mine', i).locator('.pk-hp-fill').evaluate((n) => [n.className, getComputedStyle(n).backgroundImage])));
  expect(bars[0][0]).toContain('is-low');
  expect(bars[0][1]).toContain('rgb(255, 74, 57)');
  expect(bars[1][0]).toContain('is-high');
  expect(bars[1][1]).toContain('rgb(24, 197, 32)');
  await fr('service', 'hp').click();
  await fr('target', 0).click();
  await expect(fr('cp', 290)).toBeVisible();
  // Too few CP: the button is off, the line still tells what the service does.
  await g.change((rs) => { rs.frontier.castle.cp = 0; });
  await g.hub();
  await expect(fr('service', 'hp')).toBeDisabled();
  await expect(page.locator('.pk-fr-row').filter({ has: page.locator('[data-fr-service="hp"]') })).toContainText('한 마리의 HP와 상태를 회복해요.');
  await g.change((rs) => { rs.frontier.castle.cp = 290; });
  await g.hub();
  await fr('rank', 'heal').click();
  await page.waitForTimeout(450); // the second tap of a double tap does nothing
  await fr('rank', 'heal').click();
  await expect(fr('rank')).toHaveCount(0);
  await expect(fr('cp', 140)).toBeVisible();
  await fr('group', 'info').click();
  await fr('service', 'look').click();
  await expect(fr('seen').locator('.pk-fr-card')).toHaveCount(3);
  await fr('group', 'item').click();
  await fr('service', 'berry').click();
  await fr('item', 'lum-berry').click();
  await shot('frontier-castle-1280');
  await checkLayout(page, 'castle');
  // Two types stay side by side on the smallest phone (the grid of the seventeen types of the Battle Hall is not theirs).
  const wide = page.viewportSize();
  await page.setViewportSize({ width: 320, height: 640 });
  await page.waitForTimeout(150);
  const typeRows = await page.locator('.pk-fr-mon-types').evaluateAll((all) => all.filter((n) => n.children.length === 2).map((n) => new Set([...n.children].map((t) => Math.round(t.getBoundingClientRect().top))).size));
  expect(typeRows.length).toBeGreaterThan(0);
  expect(typeRows.every((n) => n === 1), typeRows.join()).toBe(true);
  await page.setViewportSize(wide);
  await fr('target', 1).click();
  expect((await g.region()).frontier.run.team[1].heldItem).toBe('lum-berry');
  await leave();

  await fr('facility', 'hall').click();
  await fr('pick', 0).click();
  await fr('start').click();
  await expect(fr('type')).toHaveCount(17);
  await expect(fr('type').locator('.pk-pt-type')).toHaveCount(17);
  await fr('type', 'fire').click();
  await shot('frontier-hall-1280');
  await checkLayout(page, 'hall');
  await fr('go').click();
  await expect(page.locator('.pk-cmd-fight')).toBeEnabled();
  expect((await g.region()).activeBattle.enemySide.team).toHaveLength(1);
  await winBattle(page, g);
  await expect(fr('type', 'fire')).toContainText('랭크 2');
  expect(g.errors).toEqual([]);
});

test('화면: 브레인 등장 → 은프린트·BP → 트레이너 카드, 교환소와 기술가르침, 잠김', async ({ page }) => {
  test.setTimeout(120000);
  const g = await openGame(page);
  const { fr, shot } = g;
  // Before the champion the reason is shown and nothing can be entered.
  await g.change((rs) => { rs.championCleared = false; });
  await g.hub();
  await expect(fr('lock')).toContainText('챔피언');
  await expect(fr('facility', 'tower')).toBeDisabled();
  await shot('frontier-locked');
  await g.change((rs, _, mon, save) => { rs.championCleared = true; save.devMode = true; });
  await g.hub();
  await fr('facility', 'tower').click();
  for (const i of [0, 1, 2]) await fr('pick', i).click();
  await fr('start').click();
  await fr('jump').click();
  await expect(fr('foe', 'brain')).toContainText('타워타이쿤 종수');
  await shot('frontier-brain-1280');
  await fr('go').click();
  await expect(page.locator('.pk-cmd-fight')).toBeEnabled({ timeout: 15000 });
  await shot('frontier-brain-battle');
  await winBattle(page, g);
  await expect(fr('phase', 'round')).toContainText('21연승');
  await expect(page.locator('.pk-fr-big')).toContainText('은프린트');
  await shot('frontier-round');
  await checkLayout(page, 'round', [320, 1280]);
  expect((await g.region()).frontier).toMatchObject({ bp: 25, prints: { tower: 'silver' } });
  await fr('leave').click();
  // The developer bag holds 999 of everything, so buying is checked with it off.
  await g.change((rs, _, mon, save) => { save.devMode = false; rs.bag = {}; rs.championCleared = true; });
  await g.hub();

  await fr('tab', 'records').click();
  await expect(fr('record', 'tower')).toContainText('은프린트');
  await shot('frontier-records-1280');
  await checkLayout(page, 'records');
  await fr('tab', 'shop').click();
  await shot('frontier-shop-1280');
  await checkLayout(page, 'shop');
  await fr('item-row', 'toxic-orb').click(); // a row is chosen, then the one button of the window below
  await fr('buy', 'toxic-orb').click();
  await expect(fr('bp', 9)).toBeVisible();
  expect((await g.region()).bag['toxic-orb']).toBe(1);
  await fr('item-row', 'life-orb').click();
  await expect(fr('buy', 'life-orb')).toBeDisabled();
  await fr('tab', 'tutor').click();
  await page.locator('[data-pk-fac-pick]').first().click();
  await expect(fr('teach', 'outrage')).toBeVisible();
  await shot('frontier-tutor-1280');
  await checkLayout(page, 'tutor');
  await fr('teach', 'outrage').click();
  await shot('frontier-tutor-learn');
  await page.getByRole('button', { name: /잊/ }).first().click();
  await expect.poll(async () => (await g.region()).party[0].moves.some((m) => m.slug === 'outrage')).toBe(true);
  await expect(fr('bp', 1)).toBeVisible();
  await page.locator('.pk-close-btn').first().click();
  await page.evaluate(() => window.__pkDebug.openMenu('cards'));
  await expect(page.locator('[data-pk-print="tower:silver"]')).toBeVisible();
  await expect(page.locator('[data-pk-print]')).toHaveCount(5);
  await page.locator('[data-pk-print]').last().hover();
  await shot('frontier-card-1280');
  expect(g.errors).toEqual([]);
});

test('화면: 다시 도전하면 지난번 팀이 순서대로 골라져 있고, 바꿀 수 있으며, 파티를 떠난 포켓몬은 빠진다', async ({ page }) => {
  const g = await openGame(page);
  const { fr } = g;
  /** The keys of the chosen ones, in the order they go out. */
  const chosen = async () => {
    const list = await page.locator('[data-fr-pick][aria-pressed="true"]').evaluateAll((all) => all.map((n) => [parseInt(n.querySelector('.pk-fx-hint').textContent, 10), Number(n.dataset.frPick)]));
    const { party } = await g.region();
    return list.sort((a, b) => a[0] - b[0]).map(([, i]) => party[i].key);
  };
  const giveUp = async () => {
    await fr('giveup').click();
    await fr('giveup').click();
    await expect(fr('phase', 'over')).toBeVisible();
  };
  await g.hub();
  await fr('facility', 'tower').click();
  expect(await chosen()).toEqual([]);
  for (const i of [1, 0, 2]) await fr('pick', i).click();
  await fr('start').click();
  await giveUp();
  await fr('retry').click();
  expect(await chosen()).toEqual(['448', '445', '395']);
  await expect(fr('start')).toBeEnabled();
  // Another team, and that one is the last from now on.
  await fr('pick', 0).click();
  await expect(fr('start')).toBeDisabled();
  await fr('pick', 4).click();
  await fr('start').click();
  await expect(fr('phase', 'ready')).toBeVisible();
  expect((await g.region()).frontier.run.team.map((m) => m.key)).toEqual(['448', '395', '143']);
  await giveUp();
  await fr('leave').click();
  // Every facility has its own, and so has the tower with a partner.
  await fr('facility', 'castle').click();
  expect(await chosen()).toEqual([]);
  await fr('back').click();
  await fr('facility', 'tower').click();
  expect(await chosen()).toEqual(['448', '395', '143']);
  await fr('mode', 'partner').click();
  expect(await chosen()).toEqual([]);
  await fr('mode', 'single').click();
  expect(await chosen()).toEqual(['448', '395', '143']);
  // By who they are, not by their place.
  await g.change((rs) => { rs.party.splice(2, 1); rs.party.reverse(); });
  await g.hub();
  await fr('facility', 'tower').click();
  expect(await chosen()).toEqual(['448', '143']);
  await expect(fr('start')).toBeDisabled();
  expect(g.errors).toEqual([]);
});

test('화면: 데려온 포켓몬이 모자라면 고르라고 하지 않고 몇 마리가 있어야 하는지 말한다', async ({ page }) => {
  const g = await openGame(page);
  await g.change((rs) => { rs.party.length = 2; });
  await g.hub();
  await g.fr('facility', 'tower').click();
  await expect(g.fr('reason')).toHaveText('파티에 포켓몬이 3마리 있어야 도전할 수 있어요.');
  await expect(g.fr('start')).toBeDisabled();
  await g.fr('mode', 'partner').click();
  await expect(g.fr('reason')).toContainText('파트너'); // two are enough beside a partner
  await g.fr('back').click();
  await g.fr('facility', 'hall').click();
  await g.fr('pick', 0).click();
  await expect(g.fr('start')).toBeEnabled();
  expect(g.errors).toEqual([]);
});

test('화면: 대표 카드 → 파트너 타워 → 새로고침 → 7연승 → 명예의전당', async ({ page }) => {
  test.setTimeout(150000);
  const g = await openGame(page);
  const { fr, shot } = g;
  await g.change((rs) => { rs.frontier.best.tower = 24; Object.assign(rs.frontier.towerStats, { singleBest: 24, singleWins: 30, brainWins: 1, used: { 445: 12 } }); rs.frontier.streaks.tower = 3; rs.frontier.prints.tower = 'silver'; rs.frontier.bp = 41; });
  await g.hub();
  const main = page.locator('.pk-fr-card.is-main');
  await expect(main).toHaveAttribute('data-fr-facility', 'tower');
  await expect(main).toContainText('24연승');
  await expect(main).toContainText('은프린트');
  await expect(main).toContainText('41 BP');
  await expect(fr('tower-rank')).toContainText('랭크 5');
  const boxes = await fr('facility').evaluateAll((list) => list.map((n) => n.getBoundingClientRect()).map((b) => [b.top, b.width]));
  expect(boxes.slice(1).every(([top, w]) => top > boxes[0][0] && w < boxes[0][1])).toBe(true);
  await checkLayout(page, 'plaza');
  await shot('frontier-plaza-1280');
  await main.click();
  await fr('mode', 'partner').click();
  await expect(fr('partner')).toHaveCount(5);
  await expect(fr('reason')).toContainText('파트너');
  // Who walked with the player before greets them as a friend; the others say who they are.
  const walked = new Set((await g.region()).completedStages);
  await fr('partner', 'mira').click();
  await expect(fr('partner-say', 'mira')).toContainText(walked.has('ch05_wayward_cave') ? '길도 안 잃고' : '미루는 미루예요');
  await fr('partner', 'buck').click();
  await expect(fr('partner-say', 'buck')).toContainText(walked.has('pg_stark_mountain') ? '하드마운틴 때처럼' : '난 맥');
  await expect(fr('partner-say', 'buck')).not.toContainText('{');
  await fr('pick', 0).click();
  await fr('pick', 1).click();
  await expect(fr('reason')).toHaveCount(0);
  await shot('frontier-partner-1280');
  await checkLayout(page, 'partner');
  await fr('start').click();
  await expect(fr('phase', 'ready')).toContainText('파트너 맥');
  await expect(fr('mine')).toHaveCount(4);
  await expect(fr('mine', 2)).toContainText('맥의 대코파스');
  await shot('frontier-partner-ready-1280');
  await checkLayout(page, 'partner-ready');
  await fr('mine', 2).click();
  await fr('go').click();
  await expect(page.locator('.pk-cmd-fight')).toBeEnabled();
  const battle = (await g.region()).activeBattle;
  expect([battle.playerSide.team.length, battle.enemySide.team.length, battle.playerSide.team[0].partner]).toEqual([4, 4, 'buck']);
  await shot('frontier-partner-battle-1280');
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 780 });
    await shot(`w${width}-partner-battle`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  // The switch list says whose Pokémon each one is.
  await page.locator('.pk-cmd-btn', { hasText: '포켓몬' }).click();
  await expect(page.getByText('맥의 강철톤').first()).toBeVisible();
  await shot('w320-partner-switch');
  await page.setViewportSize({ width: 1280, height: 800 });
  const saved = await page.evaluate(() => window.__pkDebug.getState());
  await g.boot(saved);
  await expect(page.locator('.pk-cmd-fight')).toBeEnabled();
  await winBattle(page, g);
  await expect(fr('phase', 'ready')).toContainText('1연승');
  await g.change((rs) => { rs.frontier.run.streak = 6; rs.frontier.run.wins = 6; rs.frontier.run.next = null; });
  await g.hub();
  await fr('go').click();
  await expect(page.locator('.pk-cmd-fight')).toBeEnabled();
  await winBattle(page, g);
  await expect(fr('phase', 'round')).toContainText('7연승');
  const end = (await g.region()).frontier;
  expect([end.streaks.towerPartner, end.streaks.tower, end.best.tower, end.bp]).toEqual([7, 3, 24, 44]);
  await fr('leave').click();
  await expect(page.locator('.pk-fr-card.is-main')).toContainText('파트너 7연승 중');
  await fr('tab', 'records').click();
  await expect(fr('hall')).toBeVisible();
  await expect(fr('by', 'buck:2')).toBeVisible();
  await expect(fr('next-rank')).toContainText('남은 것');
  await shot('frontier-hall-of-fame-1280');
  await checkLayout(page, 'hall-of-fame');
  expect(g.errors).toEqual([]);
});
