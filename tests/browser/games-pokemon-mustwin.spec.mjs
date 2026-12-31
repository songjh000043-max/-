/** Whoever always stands somewhere has to be beaten before the way on opens, everywhere and in every region. Mostly without a browser. */
import { test, expect } from '@playwright/test';
import { winBattle } from './games-kit.mjs';
import { readFileSync } from 'node:fs';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import * as T from '../../public/v2/games/pokemon/engine/trainers.mjs';
import { nextMeeting } from '../../public/v2/games/pokemon/engine/adventure.mjs';
import { createBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import { journeyGuide } from '../../public/v2/games/pokemon/engine/guide.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { runSpeedMode } from '../../public/v2/games/pokemon/engine/speed.mjs';
import { createEmptyRegionState, createEmptySave, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';

const ROOT = new URL('../../public/v2/games/pokemon/data/', import.meta.url);
const json = (name) => JSON.parse(readFileSync(new URL(`${name}.json`, ROOT)));
const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items'].map((name) => [name, json(name)]));
/** Every region with a story, also one that is checked before it opens. */
const regions = json('regions').filter((r) => r.startStageId);
/** The data of one region, as the game loads it. */
const load = (region) => ({
  region, ...shared, rules: { ...json('rules'), ...json(`${region.id}_rules`) }, story: json(`${region.id}_story`), world: json(`${region.id}_world`), mapInfo: json(`${region.id}_map_info`),
});
const all = regions.map(load);
const sinnoh = all.find((db) => db.region.id === 'sinnoh');
const LOCK = '트레이너를 모두 이기면 열려요';
const HERO = { started: true, playerName: '재효' };
const CONDITIONS = ['hm', 'hours', 'days', 'seatOf', 'seeker'];

const now = (db, rs) => story.getStageProgressSummary(db, rs);
const gatesOf = (db, rs, id = rs.stageId) => story.getStageGates(db, db.world, rs, id);
const gate = (db, rs, to) => gatesOf(db, rs).find((g) => g.to === to);
const guide = (db, rs) => journeyGuide(db, rs, now(db, rs));
/** `from`: a scene is told at that very spot. */
const known = (db, rs, id, from = '') => id === story.placeOf(db.world, from) || story.isStageVisited(rs, id) || story.isStoryPast(db, rs, id);
const fresh = () => ({ dialogueIdx: 100, afterDialogueIdx: 0, trainerIdx: 0, wildSteps: 100, wildWins: 100, bossDone: false, rivalDone: false, wildBossDone: false, rewardClaimed: false });

/** The story done up to `upTo`, the player on `id` with its lines read. */
function arrive(db, id, over = {}, upTo = id) {
  const { stages } = db.story;
  const chain = [];
  for (let s = stages[0]; s && !chain.includes(s.id); s = story.getStage(db, s.nextStageId)) chain.push(s.id);
  const at = chain.indexOf(upTo);
  const done = at < 0 ? chain.filter((x) => !story.getStage(db, x).postgame) : chain.slice(0, at);
  // Whoever stands behind a door that something beside the story holds shut has done that (the Snorlax before Cycling Road).
  if (db.region.id === 'kanto') {
    const doors = Object.values(db.world.gates).flat().filter((g) => g.to === id).flatMap((g) => g.unlock?.requireStageCleared || []);
    done.push(...new Set(doors.filter((x) => db.story.stages.some((s) => s.id === x) && !chain.includes(x) && x !== id)));
  }
  const told = done.map((x) => story.getStage(db, x));
  return Object.assign(createEmptyRegionState(db.region.id), HERO, {
    starterKey: db.region.starterIds[0], starterSlug: story.starterSlugs(db)[db.region.starterIds[0]], party: [createMon(db, '445', 100)],
    stageId: id, stageProgress: fresh(), completedStages: done, badges: told.filter((s) => s.unlockBadge != null).map((s) => String(s.unlockBadge)),
    hms: db.rules.hms.map((h) => h.id), championCleared: at < 0, ...over,
  });
}

/** Wins what waits on this screen, through the same door as a battle fought by hand. */
function winNow(db, rs) {
  const s = now(db, rs);
  const town = s.phase === 'town' && T.waitingTrainers(db, rs, { stage: s.stage, town: story.getTownForStage(db.world, s.stage.id) }).find((x) => x.must);
  const opts = s.phase === 'trainer' ? story.getTrainerBattle(db, rs, s) : town ? T.meetOptions(db, rs, town.trainer, town.place) : null;
  if (opts?.meet) return story.settleBattleWin(db, rs, { enemyTrainer: opts.enemyTrainer, meet: opts.meet }, { world: db.world });
  if (s.phase === 'wildBoss' && !rs.pokedexCaught.includes(s.stage.wildBoss.key)) rs.pokedexCaught.push(s.stage.wildBoss.key);
  rs.stageProgress.lastBattle = { kind: s.phase, outcome: s.phase === 'wildBoss' ? 'caught' : 'win', stageId: s.stage.id };
  return story.advanceStage(db, rs, null, { world: db.world });
}

/** Ways to somewhere new that stand open although somebody here still has to be beaten. */
const holes = (db, rs, id) => {
  const stage = story.getStage(db, id, rs);
  const { left } = T.mustCount(db, rs, stage);
  return left && !stage.side ? gatesOf(db, rs, id).filter((g) => g.unlocked && !known(db, rs, g.to, id)).map((g) => `${id} → ${g.to} (${left}명 남음)`) : [];
};

test('꼭 이겨야 하는 사람: 이야기 트레이너와 조건 없이 서 있는 사람 모두, 조건이 있는 사람은 아무것도 막지 않는다', () => {
  for (const db of all) {
    for (const place of [...db.story.stages, ...db.world.towns]) {
      const must = T.mustExtras(place);
      const free = (place.extraTrainers || []).filter((t) => !must.includes(t));
      for (const t of must) expect(CONDITIONS.filter((k) => t[k] != null), t.id).toEqual([]);
      // Left out: a condition of their own, or they only step up after somebody who has one.
      for (const t of free) expect(CONDITIONS.some((k) => t[k] != null) || free.some((x) => x.id === t.after), t.id).toBe(true);
    }
    const stages = db.story.stages.filter((s) => s.trainers?.length || s.extraTrainers?.length);
    for (const s of stages) expect(T.mustCount(db, { completedStages: [] }, s), s.id).toMatchObject({ beaten: 0, left: expect.any(Number) });
  }
  const place = { trainers: [{ id: 'a' }], extraTrainers: [{ id: 'd', after: 'c' }, { id: 'b', after: 'a' }, { id: 'c', after: 'b' }, { id: 'e', hours: [6, 10] }, { id: 'f', after: 'e' }] };
  expect(T.mustExtras(place).map((t) => t.id)).toEqual(['d', 'b', 'c']);
});

for (const db of all) {
  const { nameKo } = db.region;

  test(`${nameKo}: 처음부터 이야기 끝까지, 남은 트레이너를 두고 새 길로 나가는 곳이 없고 갇히는 곳도 없다`, () => {
    test.setTimeout(120000);
    const { world } = db;
    const rs = Object.assign(createEmptyRegionState(db.region.id), { stageId: db.region.startStageId || db.story.stages[0].id });
    const bad = new Set();
    const been = {};
    const check = () => {
      for (const s of db.story.stages) {
        if (s.id === rs.stageId || rs.stageProgressMemo?.[s.id]) for (const hole of holes(db, rs, s.id)) bad.add(hole);
      }
    };
    let end = '';
    for (let i = 0; i < 9000 && !end; i += 1) {
      const s = now(db, rs);
      const id = rs.stageId;
      const line = s.lines?.[s.current];
      if (line?.ask) story.answerStoryAsk(db, rs, '');
      else if (line) {
        const choice = line.choices?.find((c) => !c.back && !c.retry);
        if (choice) story.settleChoice(db, rs, choice);
        story.advanceStage(db, rs, null, { world });
      } else if (s.phase === 'visit') story.enterVisit(db, rs);
      else if (s.phase === 'starter') {
        story.pickStarter(db, rs, db.region.starterIds[0], '재효');
      } else if (['wild', 'trainer', 'boss', 'wildBoss'].includes(s.phase) || (s.phase === 'town' && s.must.left)) {
        check();
        const { left } = s.must;
        // The leader, the boss and what is told after them come last.
        if (['boss', 'wildBoss'].includes(s.phase) && !s.rivalBattle && left) bad.add(`${id}: ${left}명을 두고 ${s.phase}`);
        winNow(db, rs);
        if (left && T.mustCount(db, rs, story.getStage(db, id, rs)).left > left) bad.add(`${id}: 남은 사람이 늘었다`);
      } else if (!rs.completedStages.includes(id) && !s.waiting) {
        check();
        if (!story.advanceStage(db, rs, null, { world }).ok) end = `${id}: 끝나지 않는다`;
      } else {
        check();
        const gates = gatesOf(db, rs);
        const hop = gates.length ? story.nextStoryHop(db, world, rs) : null;
        if (gates.length && !gates.some((g) => g.unlocked)) end = `${id}: 나갈 문이 없다`;
        else if (!hop) end = gates.length || !s.stage.nextStageId ? 'over' : story.advanceStage(db, rs, null, { world }).ok ? '' : `${id}: 이어지지 않는다`;
        else {
          const key = `${id} ${rs.completedStages.length}`;
          been[key] = (been[key] || 0) + 1;
          // Something after the ending waits for a day or a rule of its own.
          if (been[key] > 3) end = 'over';
          else if (!story.travelThroughGate(db, world, rs, hop.gate.to).ok) end = `${id} → ${hop.gate.to}: ${hop.gate.lockReasonKo}`;
        }
      }
    }
    expect([...bad]).toEqual([]);
    expect(end).toBe('over');
    expect(rs.championCleared).toBe(true);
    // Every place left behind was left with nobody waiting.
    const late = rs.completedStages.map((id) => story.getStage(db, id)).flatMap((s) => T.mustExtras(s).filter((t) => !T.isBeaten(rs, t)).map((t) => `${s.id}: ${t.id}`));
    expect(late).toEqual([]);
  });

  test(`${nameKo}: 모든 문 · 얼마나 이겼든 새 길은 닫혀 있고, 돌아가는 문은 열려 있고, 다 이기면 나갈 수 있다`, () => {
    let checked = 0;
    for (const stage of db.story.stages) {
      const { total } = T.mustCount(db, { completedStages: [] }, stage);
      if (!total || !(db.world.gates[stage.id]?.length)) continue;
      const own = stage.trainers?.length || 0;
      const extras = T.mustExtras(stage);
      const steps = [[0, 0], [Math.floor(own / 2), 0], [own, 0], [own, Math.floor(extras.length / 2)], [own, extras.length - 1]].filter(([a, b]) => b >= 0 && a + b < own + extras.length);
      for (const [a, b] of steps) {
        const rs = arrive(db, stage.id);
        rs.stageProgress = { ...fresh(), trainerIdx: a };
        // Whatever way brought the player here, or none of them (an old save, a jump): there is a way out.
        const open = gatesOf(db, rs).filter((g) => g.unlocked);
        expect(open.length, `${stage.id} ${a}+${b}`).toBeGreaterThan(0);
        if (!open.some((g) => known(db, rs, g.to, stage.id))) rs.stageProgressMemo = { [open[0].to]: fresh() };
        for (const t of extras.slice(0, b)) T.recordTrainerWin(rs, t);
        const at = `${stage.id} ${a}+${b}`;
        expect(holes(db, rs, stage.id), at).toEqual([]);
        for (const g of gatesOf(db, rs)) {
          checked += 1;
          // Left again half-way and seen from its neighbours, the place keeps the same doors.
          if (!g.unlocked) expect(g.lockReasonKo, `${at} → ${g.to}`).toBeTruthy();
          const back = { ...rs, stageProgressMemo: { ...rs.stageProgressMemo, [g.to]: fresh() } };
          const again = gatesOf(db, back).find((x) => x.to === g.to);
          const alone = !g.unlocked && g.lockReasonKo === LOCK;
          if (alone) expect(again?.unlocked, `${at} ← ${g.to}`).toBe(true);
        }
        const dev = arrive(db, stage.id, { devMode: true });
        expect(gatesOf(db, dev).filter((g) => g.lockReasonKo === LOCK), at).toEqual([]);
      }
      // Over: never closed again, and there is a way out.
      const rs = arrive(db, stage.id);
      rs.completedStages.push(stage.id);
      expect(T.mustCount(db, rs, stage).left, stage.id).toBe(0);
      expect(gatesOf(db, rs).filter((g) => g.lockReasonKo === LOCK), stage.id).toEqual([]);
      expect(gatesOf(db, rs).some((g) => g.unlocked), stage.id).toBe(true);
    }
    expect(checked).toBeGreaterThan(100);
  });

  test(`${nameKo}: 체육관과 아지트는 안의 사람을 모두 이긴 뒤에야 관장·보스가 나온다`, () => {
    for (const stage of db.story.stages.filter((s) => s.boss && s.type !== 'league')) {
      const rs = arrive(db, stage.id);
      const { total } = T.mustCount(db, rs, stage);
      const met = [];
      for (let i = 0; i < 80; i += 1) {
        const s = now(db, rs);
        if (s.lines) { story.advanceStage(db, rs, null, { world: db.world }); continue; }
        if (s.phase === 'wild') { rs.stageProgress.wildSteps = 100; continue; }
        if (s.phase !== 'trainer' && !s.rivalBattle && s.phase !== 'visit') { expect([stage.id, s.phase, s.must.left]).toEqual([stage.id, s.phase === 'wildBoss' ? s.phase : 'boss', 0]); break; }
        if (s.phase === 'visit') { story.enterVisit(db, rs); continue; }
        if (s.phase === 'trainer') {
          // One number everywhere: the summary, the button and the guide.
          const na = story.getStageNextAction(db, rs);
          expect([s.current, s.total, na.trainersLeft, na.trainerNo, na.trainerTotal], stage.id).toEqual([met.length, total, total - met.length, met.length + 1, total]);
          if (stage.type === 'gym') expect(guide(db, rs)).toContain(`트레이너 ${total - met.length}명을 이기고`);
          met.push(s.trainer.id);
        }
        winNow(db, rs);
      }
      expect(met, stage.id).toEqual([...(stage.trainers || []), ...T.mustExtras(stage)].map((t) => t.id));
    }
  });
}

test('도로: 단추·다음 목표·가이드가 같은 사람 수를 말하고, 모두 이겨야 끝난다', () => {
  const db = sinnoh;
  const id = 'rt_route_211_east';
  const rs = arrive(db, id, { stageProgressMemo: { rt_mt_coronet_1f: fresh() } }, 'ch08_celestic_town');
  const { total } = T.mustCount(db, rs, story.getStage(db, id));
  expect(total).toBe(4);
  for (let k = 0; k < total; k += 1) {
    if (now(db, rs).lines) story.skipCurrentDialogues(db, rs);
    expect(story.getStageNextAction(db, rs).trainersLeft).toBe(total - k);
    expect(guide(db, rs)).toMatch(new RegExp(`트레이너를 모두 이기고 .*봉신마을.* 가세요 · 트레이너 ${k}/${total}$`));
    expect(gate(db, rs, 'ch08_celestic_town')).toMatchObject({ unlocked: false, lockReasonKo: LOCK, isStoryNext: true });
    expect(gatesOf(db, rs).filter((g) => g.unlocked).map((g) => g.to)).toEqual(['rt_mt_coronet_1f']);
    expect(story.travelThroughGate(db, db.world, rs, 'ch08_celestic_town')).toMatchObject({ ok: false, reason: LOCK });
    const battle = createBattle(db, { ...story.getTrainerBattle(db, rs, now(db, rs)), regionState: rs });
    expect(battle.enemyTrainer.id).toBe(now(db, rs).trainer.id);
    rs.activeBattle = null;
    rs.stageProgress.wildSteps = 100;
    winNow(db, rs);
    rs.stageProgress.wildSteps = 100;
  }
  expect(rs.completedStages).toContain(id);
  expect(gate(db, rs, 'ch08_celestic_town')).toMatchObject({ unlocked: true, isStoryNext: true });
});

test('모험하기: 이겨야 하는 사람과 야생이 반반쯤 나오고, 어느 길이든 트레이너 한 명에 야생이 평균 한 번은 있으며, 스프레이를 켜면 트레이너만 이어진다', () => {
  const roll = (opts) => {
    let seed = 7;
    const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const n = { story: 0, wild: 0, extra: 0 };
    for (let i = 0; i < 3000; i += 1) n[nextMeeting({ rng, ...opts }).kind] += 1;
    return n;
  };
  const beside = roll({ phase: 'trainer', beside: true });
  expect(beside.story / beside.wild).toBeGreaterThan(0.85);
  expect(beside.story / beside.wild).toBeLessThan(1.15);
  for (const db of all) {
    for (const stage of db.story.stages.filter((s) => story.isRoadStage(s) && s.encounters.targetWins > 0 && s.trainers?.length)) {
      const rolls = stage.trainers.flatMap((_, k) => Array.from({ length: 400 }, (_, i) => story.rollWildNeed(stage, k, () => (i + 0.5) / 400)));
      expect(rolls.reduce((a, b) => a + b) / rolls.length, stage.id).toBeGreaterThanOrEqual(0.99);
    }
  }
  expect(roll({ phase: 'trainer', beside: true, wildOff: true })).toMatchObject({ wild: 0, story: 3000 });
  // The story's own keep their rule: the first time for sure, then every other time.
  expect(roll({ phase: 'trainer' })).toMatchObject({ story: 3000 });
  expect(roll({ phase: 'trainer', faced: true }).wild).toBeGreaterThan(1300);
  // A road where nobody belongs to the story itself: they step up from the first look around, not after so many wild Pokémon.
  for (const db of all) {
    for (const stage of db.story.stages.filter((s) => !s.trainers?.length && s.type !== 'town' && !s.starterRival && T.mustExtras(s).length)) {
      const rs = arrive(db, stage.id, { stageProgress: { ...fresh(), wildSteps: 0, wildWins: 0 } });
      expect(now(db, rs), stage.id).toMatchObject({ phase: 'trainer', trainerIdx: null });
    }
  }
  // The spray counts everyone beaten, and nobody but trainers comes until it is used up.
  const db = sinnoh;
  const rs = arrive(db, 'rt_route_211_east', { repelRemaining: 3, repelActiveType: 'max-repel' });
  rs.stageProgress.wildSteps = 0;
  for (let left = 3; left > 0; left -= 1) {
    expect(now(db, rs).phase).toBe('trainer');
    expect(Boolean(winNow(db, rs).repelExpired)).toBe(left === 1);
    expect(rs.repelRemaining).toBe(left - 1);
  }
});

test('마을: 거리의 두 사람을 이겨야 203번도로가 열리고, 돌아갔다 와도 그대로다', () => {
  const db = sinnoh;
  const rs = arrive(db, 'ch02_jubilife', { hms: [], stageProgressMemo: {} });
  while (now(db, rs).lines) story.advanceStage(db, rs, null, { world: db.world });
  expect(now(db, rs)).toMatchObject({ phase: 'town', must: { left: 2, total: 2 } });
  expect(guide(db, rs)).toBe('축복시티의 트레이너를 모두 이기고 동쪽 203번도로로 가세요 · 트레이너 0/2');
  expect(gate(db, rs, 'ch02_route_203')).toMatchObject({ unlocked: false, lockReasonKo: LOCK });
  expect(story.advanceStage(db, rs, null, { world: db.world }).ok).toBe(false);
  expect(story.travelThroughGate(db, db.world, rs, 'ch01_route_202').ok).toBe(true);
  expect(rs.completedStages).not.toContain('ch02_jubilife');
  expect(story.travelThroughGate(db, db.world, rs, 'ch02_jubilife')).toMatchObject({ ok: true, resumed: true });
  winNow(db, rs);
  expect(gate(db, rs, 'ch02_route_203').unlocked).toBe(false);
  winNow(db, rs);
  expect(gate(db, rs, 'ch02_route_203').unlocked).toBe(true);
  expect(story.travelThroughGate(db, db.world, rs, 'ch02_route_203').ok).toBe(true);
  expect(rs.completedStages).toContain('ch02_jubilife');
});

test('옛 저장: 이긴 관장은 그대로 끝나고, 남은 사람만 더 나오며, 지나온 곳은 다시 잠기지 않는다', () => {
  const db = sinnoh;
  const gym = db.story.stages.find((s) => s.type === 'gym' && T.mustExtras(s).length);
  const own = gym.trainers.length;
  const first = T.mustExtras(gym)[0];
  // The leader was next.
  const before = arrive(db, gym.id);
  before.stageProgress.trainerIdx = own;
  expect(now(db, before)).toMatchObject({ phase: 'trainer', trainer: { id: first.id }, current: own });
  // Whoever was beaten by choice counts.
  T.recordTrainerWin(before, first);
  expect(now(db, before).must.beaten).toBe(own + 1);
  expect(now(db, before).trainer?.id).not.toBe(first.id);
  // The battle with the leader is on already.
  const during = arrive(db, gym.id);
  during.stageProgress.trainerIdx = own;
  during.stageProgress.lastBattle = { kind: 'boss', outcome: 'win', stageId: gym.id };
  story.advanceStage(db, during, null, { world: db.world });
  expect(during.stageProgress.bossDone).toBe(true);
  for (let i = 0; i < 40 && now(db, during).lines; i += 1) story.advanceStage(db, during, null, { world: db.world });
  expect(during.completedStages).toContain(gym.id);
  // Whoever is left there can still be fought, and closes nothing.
  expect(T.waitingTrainers(db, during, { stage: gym }).map((x) => x.trainer.id)).toContain(first.id);
  expect(T.waitingTrainers(db, during, { stage: gym }).some((x) => x.must)).toBe(false);
  const done = during.completedStages.length;
  const res = story.settleBattleWin(db, during, { enemyTrainer: first, meet: { id: first.id, tier: 0, first: true } }, { world: db.world });
  expect(res).toMatchObject({ ok: true, rematch: true, stageCompleted: false });
  expect(during.completedStages.length).toBe(done);
  // A road left half-way: its own trainers beaten, the rest still there, the way back open.
  const road = arrive(db, 'ch06_route_209');
  Object.assign(road.stageProgress, { rivalDone: true, trainerIdx: 100 });
  const back = normalizeRegionState(JSON.parse(JSON.stringify(road)), 'sinnoh');
  expect(now(db, back)).toMatchObject({ phase: 'trainer', trainerIdx: null });
  expect(gatesOf(db, back).some((g) => g.unlocked)).toBe(true);
});

test('지고 돌아와도, 저장했다 이어도 이긴 사람은 그대로이고 두 번 나오지 않는다', () => {
  const db = sinnoh;
  let rs = arrive(db, 'ch06_route_210_215', { lastCenterStageId: 'ch06_solaceon_town' });
  const met = [];
  const seen = new Set();
  for (let i = 0; i < 80 && !rs.completedStages.includes('ch06_route_210_215'); i += 1) {
    const s = now(db, rs);
    if (s.lines) { story.advanceStage(db, rs, null, { world: db.world }); continue; }
    if (s.phase === 'wild') { rs.stageProgress.wildSteps = 100; continue; }
    if (s.trainerIdx == null && !seen.has('lost')) {
      seen.add('lost');
      const { trainer } = s;
      const battle = createBattle(db, { ...story.getTrainerBattle(db, rs, s), regionState: rs });
      battle.meet = story.getTrainerBattle(db, rs, s).meet;
      expect(story.settleLoss(db, rs, battle, db.world)).toMatchObject({ goesOn: false });
      rs.activeBattle = null;
      rs = normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'sinnoh');
      expect(rs.stageId).not.toBe('ch06_route_210_215');
      story.travelToVisitedStage(db, db.world, rs, 'ch06_route_210_215');
      expect(now(db, rs).trainer.id).toBe(trainer.id);
      continue;
    }
    met.push(s.trainer.id);
    winNow(db, rs);
  }
  expect(seen.has('lost')).toBe(true);
  expect(new Set(met).size).toBe(met.length);
  expect(met).toHaveLength(T.mustCount(db, { completedStages: [] }, story.getStage(db, 'ch06_route_210_215')).total);
});

test('함께 걷는 사람은 마지막 트레이너까지 남아 이길 때마다 회복해 준다', () => {
  for (const db of all) {
    for (const stage of db.story.stages.filter((s) => s.partner && T.mustExtras(s).length)) {
      const rs = arrive(db, stage.id);
      rs.stageProgress.trainerIdx = stage.trainers.length;
      let healed = 0;
      for (let i = 0; i < 80; i += 1) {
        const s = now(db, rs);
        if (s.scene?.startsWith('partner:')) {
          expect(s.lines[s.current], stage.id).toMatchObject({ healParty: true, nameKo: stage.partner.nameKo });
          expect(s.lines[s.current].text.length).toBeGreaterThan(3);
          healed += 1;
          story.advanceStage(db, rs, null, { world: db.world });
        } else if (s.phase === 'trainer') {
          expect(story.getWalkingPartner(stage, rs)?.nameKo, stage.id).toBe(stage.partner.nameKo);
          winNow(db, rs);
        } else break;
      }
      expect(healed, stage.id).toBe(T.mustExtras(stage).length - 1);
      expect(story.getWalkingPartner(stage, rs)).toBeNull();
    }
  }
});

test('스피드 모드도 같은 사람을 모두 이긴 뒤에야 지나간다', async () => {
  test.setTimeout(90000);
  const db = sinnoh;
  const rs = arrive(db, 'rt_route_211_east', { party: ['445', '376', '248'].map((key) => createMon(db, key, 100)) });
  rs.stageProgress.wildSteps = 100;
  let points = 5000;
  const api = { points: { balance: () => points, spend: (n) => { points -= n; return true; } } };
  for (let i = 0; i < 12 && !rs.completedStages.includes('rt_route_211_east'); i += 1) await runSpeedMode(db, rs, api, { world: db.world, maxTurns: 60 });
  expect(rs.completedStages).toContain('rt_route_211_east');
  for (const t of T.mustExtras(story.getStage(db, 'rt_route_211_east'))) expect(T.isBeaten(rs, t), t.id).toBe(true);
  const town = arrive(db, 'ch02_jubilife', { party: rs.party, hms: [] });
  while (now(db, town).lines) story.advanceStage(db, town, null, { world: db.world });
  await runSpeedMode(db, town, api, { world: db.world, maxTurns: 8 });
  expect(T.mustCount(db, town, story.getStage(db, 'ch02_jubilife')).left).toBe(0);
});

/* ---------------- on screen ---------------- */

async function mountGame(page, rs) {
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async (over) => {
    window.__pkFastAnim = true;
    Math.random = () => 0.1; // the trainer whose turn it is steps up
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), { store: { key: 'dc-game:pokemon:mustwin', set() {} }, points: { balance: () => 900, spend: () => true } });
    const { createEmptySave: empty } = await import('/v2/games/pokemon/engine/state.mjs');
    const s = empty();
    Object.assign(s, { currentRegion: 'sinnoh' });
    Object.assign(s.regions.sinnoh, over);
    await window.__pkDebug.setState(s);
  }, rs);
}

for (const [name, size] of [['pc', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]]) {
  test(`화면(${name}): 봉신마을로 가는 두 길·체육관·마을에서 남은 사람 수가 한 가지로 보이고, 다 이겨야 열린다`, async ({ page }) => {
    test.setTimeout(150000);
    const db = sinnoh;
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewportSize(size);
    const TOWN = 'ch08_celestic_town';
    const host = page.locator('.game-host');
    const door = (id) => page.locator(`[data-pk-gate="${id}"]`);
    const shot = async (n) => {
      if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/mustwin-${n}-${name}.png` });
    };
    /** Wins the battle just opened and reads on until `there` can be seen (and pressed). */
    const ok = async (there) => {
      await winBattle(page);
      await expect(async () => {
        if (await page.locator('.pk-dialogue').isVisible() && !(await there.isEnabled({ timeout: 100 }).catch(() => false))) await page.locator('.pk-dialogue').click({ timeout: 1000 });
        await expect(there).toBeEnabled({ timeout: 300 });
      }).toPass({ timeout: 20000, intervals: [50] });
    };
    const party = ['445', '376', '248'].map((key) => createMon(db, key, 100));
    const bag = { 'secret-medicine': 1 };

    // The two ways to Celestic Town, its story still ahead.
    for (const { id: road } of db.story.stages.filter((s) => (db.world.gates[s.id] || []).some((g) => g.to === TOWN) && T.mustCount(db, null, s).total && !s.side)) {
      const rs = arrive(db, road, { party, bag }, TOWN);
      rs.completedStages = rs.completedStages.filter((id) => id !== road);
      rs.stageProgress.wildSteps = 0;
      // Walked in from the other side.
      for (const g of db.world.gates[road]) if (g.to !== TOWN) rs.stageProgressMemo[g.to] = fresh();
      const { total } = T.mustCount(db, rs, story.getStage(db, road));
      await mountGame(page, rs);
      await expect(door(TOWN)).toBeDisabled();
      await expect(door(TOWN)).toHaveAccessibleName(new RegExp(LOCK));
      const go = page.locator('[data-pk-action="wild"]');
      await expect(go).toHaveText(new RegExp(`^모험하기\\s*트레이너 ${total}명 남음$`));
      await expect(host).toContainText(`트레이너 0/${total}`);
      await shot(road);
      // Everyone but the last one of those beside the story.
      const last = T.mustCount(db, rs, story.getStage(db, road)).rest.at(-1).trainer;
      rs.stageProgress.trainerIdx = story.getStage(db, road).trainers.length;
      T.mustExtras(story.getStage(db, road)).forEach((t) => t !== last && T.recordTrainerWin(rs, t));
      await mountGame(page, rs);
      await expect(go).toContainText('트레이너 1명 남음');
      await expect(host).toContainText(`트레이너 ${total - 1}/${total}`);
      await expect(door(TOWN)).toBeDisabled();
      await go.click();
      await ok(door(TOWN));
      await expect(door(TOWN)).toBeEnabled();
      await expect(host).not.toContainText('명 남음');
    }

    // A gym: one button and one number for everybody, the leader after them all.
    const gym = db.story.stages.find((s) => s.type === 'gym' && T.mustExtras(s).length);
    const inside = arrive(db, gym.id, { party });
    inside.stageProgress.trainerIdx = gym.trainers.length;
    inside.gymPuzzle = { boards: {}, solved: [gym.id], skipped: [gym.id] }; // its floor was passed for points: they step up one by one
    const all = T.mustCount(db, inside, gym).total;
    await mountGame(page, inside);
    const next = page.locator('[data-pk-opens="trainer"], [data-pk-opens="boss"]');
    await expect(page.locator('[data-pk-action="more-trainers"], [data-pk-more]')).toHaveCount(0);
    await expect(host).toContainText(`트레이너 ${all - gym.trainers.length}명을 이기고 관장 ${gym.boss.nameKo}에게 도전하세요`);
    await shot('gym');
    for (let n = gym.trainers.length + 1; n <= all; n += 1) {
      await expect(next).toContainText(`${n}/${all}`);
      await next.click();
      await ok(next);
    }
    await expect(next).toHaveText('관장에게 도전');
    await shot('gym-leader');

    // A town: the two in the streets come before the way on.
    const town = arrive(db, 'ch02_jubilife', { party, hms: [] });
    town.stageProgress.afterDialogueIdx = 100;
    await mountGame(page, town);
    const street = page.locator('[data-pk-action="more-trainers"]');
    for (const left of [2, 1]) {
      await expect(street).toHaveText(new RegExp(`^승부하기\\s*${left}명 남음$`));
      await expect(door('ch02_route_203')).toBeDisabled();
      if (left === 2) await shot('town');
      await street.click();
      await ok(left === 2 ? street : door('ch02_route_203'));
    }
    await expect(door('ch02_route_203')).toBeEnabled();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });
}
