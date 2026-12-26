/** Floaroma to Eterna in Platinum's order, walking out between two battles, the way past the forest, and rev 7 saves. */
import { test, expect } from '@playwright/test';
import { winBattle } from './games-kit.mjs';
import { readFileSync } from 'node:fs';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { journeyGuide } from '../../public/v2/games/pokemon/engine/guide.mjs';
import { gateCost } from '../../public/v2/games/pokemon/engine/points.mjs';
import { mustCount, recordTrainerWin } from '../../public/v2/games/pokemon/engine/trainers.mjs';

const json = (name) => JSON.parse(readFileSync(new URL(`../../public/v2/games/pokemon/data/${name}.json`, import.meta.url)));
const db = { pokedex: json('pokedex'), moves: json('moves'), abilities: json('abilities'), items: json('items'), rules: json('rules'), story: json('sinnoh_story') };
const w = db.world = json('sinnoh_world');
const stage = (id) => story.getStage(db, id);
const chain = [];
for (let s = db.story.stages[0]; s; s = stage(s.nextStageId)) chain.push(s.id);
const before = (id) => chain.slice(0, chain.indexOf(id));
const [TOWN, DOOR, MEADOW, WORKS, ROAD, FOREST, ETERNA] = ['ch03_floaroma_town', 'ch03_windworks_gate', 'side_floaroma_meadow',
  'ch03_valley_windworks', 'rt_route_205', 'ch04_eterna_forest', 'ch04_eterna_gym'];
const NORTH = 'rt_route_205_north'; // 영원의숲과 영원시티 사이의 205번도로. ROAD는 숲 남쪽이다
const MUST = mustCount(db, createEmptyRegionState('sinnoh'), stage(ROAD)).total;
const READ = { dialogueIdx: 100, trainerIdx: 0, afterDialogueIdx: 0, wildSteps: 100 };
const HUB = { ...READ, afterDialogueIdx: 100, trainerIdx: 100, bossDone: true, rivalDone: true, wildBossDone: true, rewardClaimed: true };

/** Stands in `id` with everything before `next` done. */
function save(next, id = next, extra = {}) {
  const done = before(next);
  const got = (key) => done.map((x) => stage(x)[key]).filter(Boolean);
  return Object.assign(createEmptyRegionState('sinnoh'), {
    started: true, starterSlug: 'turtwig', starterKey: '387', party: [createMon(db, '387', 70), createMon(db, '398', 70)], playerName: '빛나',
    completedStages: done, stageId: id, stageProgress: done.includes(id) ? { ...HUB } : { ...READ }, hms: got('unlockHm'),
    badges: got('unlockBadge').map((n) => db.rules.badges[n - 1].id), visitedFlyIds: ['TWINLEAF_TOWN', ...got('unlockFly')],
    championCleared: done.includes('ch17_champion_cynthia'), ...extra,
  });
}
const now = (rs) => story.getStageProgressSummary(db, rs);
const guide = (rs) => journeyGuide(db, rs, now(rs));
const gate = (rs, to) => story.getStageGates(db, w, rs).find((g) => g.to === to);
const go = (rs, to) => expect(story.travelThroughGate(db, w, rs, to), `${rs.stageId} → ${to}`).toMatchObject({ ok: true });
const step = (rs) => {
  if (now(rs).phase === 'visit') return story.enterVisit(db, rs);
  if (now(rs).phase === 'wildBoss') rs.stageProgress.lastBattle = { kind: 'wildBoss', outcome: 'caught', stageId: rs.stageId };
  return story.advanceStage(db, rs, null, { world: w });
};
const play = (rs) => {
  const id = rs.stageId;
  for (let i = 0; i < 200 && !rs.completedStages.includes(id) && now(rs).phase !== 'town'; i += 1) step(rs);
};
const until = (rs, ok) => { for (let i = 0; i < 200 && !ok(now(rs)); i += 1) step(rs); };

test('이야기 순서: 마을 → 발전소 앞 → 꽃밭 → 발전소 → 205번도로 → 영원의숲이고, 막힌 길은 무엇이 막는지 말한다', () => {
  expect(chain.slice(chain.indexOf(TOWN), chain.indexOf(ETERNA) + 1)).toEqual([TOWN, DOOR, MEADOW, WORKS, ROAD, FOREST, ETERNA]);
  expect(stage(TOWN)).toMatchObject({ type: 'town', trainers: [] });
  expect([DOOR, MEADOW, WORKS].map((id) => stage(id).trainers.map((t) => t.party.map((p) => `${p.key}@${p.level}`).join(' ')))).toEqual([
    ['431@13'], ['434@13', '41@11 41@11'], ['41@13', '431@11 434@11']]);

  const rs = save(TOWN, TOWN, { stageProgress: { dialogueIdx: 0 } });
  play(rs);
  expect(rs.visitedFlyIds).toContain('FLOAROMA_TOWN');
  expect(gate(rs, MEADOW)).toMatchObject({ unlocked: false, lockReasonKo: '꿀을 따는 동안 꽃밭이 닫혀 있어요. 골짜기발전소 앞에 다녀오면 열려요' });
  // The town and the Windworks are open to each other from the start; the bridge north is not.
  go(rs, ROAD);
  until(rs, (s) => !s.lines);
  expect(gate(rs, FOREST)).toMatchObject({ unlocked: false, lockReasonKo: '갤럭시단이 다리를 막고 있어요. 골짜기발전소의 갤럭시단을 쫓아내면 건널 수 있어요' });
  // Whoever stands on the road is beaten first; then the way on is the Windworks, not the bridge.
  expect(gate(rs, DOOR)).toMatchObject({ unlocked: false, lockReasonKo: '트레이너를 모두 이기면 열려요' });
  // A save already past them, from when they could be left standing: known places stay open.
  const early = structuredClone(rs);
  early.stageProgressMemo = { ...early.stageProgressMemo, [DOOR]: { dialogueIdx: 0 } };
  play(rs);
  expect(rs.completedStages).toContain(ROAD);
  expect(gate(rs, FOREST).unlocked).toBe(false);
  expect(guide(rs)).toMatch(/^205번도로( 남쪽)? 동쪽 골짜기발전소 앞으로 가서 문을 지키는 조무래기를 이기세요$/);
  for (const run of [rs, early]) {
    go(run, DOOR);
    expect(gate(run, ROAD)).toMatchObject({ unlocked: true, isStoryNext: false });
    play(run);
    expect(gate(run, WORKS)).toMatchObject({ unlocked: false, lockReasonKo: '문이 잠겨 있어요. 꽃향기의 꽃밭에서 발전소키를 얻으면 들어갈 수 있어요' });
    go(run, ROAD); go(run, TOWN); go(run, MEADOW);
    play(run);
    expect(run.bag).toMatchObject({ 'works-key': 1, honey: 10 });
    go(run, TOWN); go(run, ROAD); go(run, DOOR); go(run, WORKS);
    play(run);
    go(run, DOOR);
    expect(gate(run, 'ev_drifloon').unlocked).toBe(true);
    go(run, ROAD);
  }
  expect(gate(rs, FOREST)).toMatchObject({ unlocked: true, isStoryNext: true });
  expect(gate(early, FOREST)).toMatchObject({ unlocked: false, lockReasonKo: '길목에서 트레이너들이 기다리고 있어요. 모두 이기면 지나갈 수 있어요' });
  expect(guide(early)).toBe(`205번도로 남쪽의 트레이너를 모두 이기고 북쪽 영원의숲으로 가세요 · 트레이너 0/${MUST}`);
  play(early);
  for (const run of [rs, early]) {
    go(run, FOREST);
    play(run);
    go(run, NORTH);
    for (const { trainer } of mustCount(db, run, stage(NORTH)).rest) recordTrainerWin(run, trainer);
    play(run);
    go(run, ETERNA);
  }
});

test('영원의숲을 거치지 않는 길은 풀베기가 있어야 양쪽에서 열린다', () => {
  const lock = '나무가 길을 막고 있어요. 풀베기를 얻으면 영원의숲을 거치지 않고 지나갈 수 있어요';
  // Been to both ends, story far ahead, move missing: still shut (the forest is the way round).
  const without = save('ch05_hearthome_intro', ROAD, { hms: ['rock-smash'] });
  expect(gate(without, NORTH)).toMatchObject({ unlocked: false, lockReasonKo: lock });
  expect(gate(without, FOREST).unlocked).toBe(true);
  const back = save('ch05_hearthome_intro', ETERNA, { hms: ['rock-smash'] });
  go(back, NORTH);
  expect(gate(back, FOREST).unlocked).toBe(true);
  expect(gate(back, ROAD)).toMatchObject({ unlocked: false, lockReasonKo: lock });
  const rs = save('ch04_galactic_eterna', ETERNA);
  expect(story.travelThroughGate(db, w, rs, NORTH)).toMatchObject({ ok: true, hmPass: null });
  expect(story.travelThroughGate(db, w, rs, ROAD)).toMatchObject({ ok: true, hmPass: { hm: 'cut', textKo: '풀베기로 205번도로 남쪽과 북쪽 사이의 나무를 베었다!' } });
  expect(story.travelThroughGate(db, w, rs, NORTH)).toMatchObject({ ok: true, hmPass: null });
});

/** Every place of the main story outside gyms and the League where a battle waits (after the Champion there is no fixed next place). */
const FIGHTS = db.story.stages.filter((s) => chain.includes(s.id) && s.id.startsWith('ch') && !['gym', 'league', 'starter'].includes(s.type)
  && (s.trainers?.length || s.boss || s.starterRival || s.wildBoss));
const GALACTIC = FIGHTS.filter((s) => s.type === 'galactic').map((s) => s.id);

/** Whoever walks along says one thing when the player comes back; then the next battle waits as before. */
const hello = (rs, name) => {
  const { partner } = stage(rs.stageId);
  if (!partner) return;
  expect(now(rs), name).toMatchObject({ scene: 'partner:back', total: 1 });
  expect(now(rs).lines[0], name).toMatchObject({ nameKo: partner.nameKo, text: partner.backKo });
  step(rs);
};

/** Whoever stands on a road in between is beaten on the way. */
const beatPassage = (rs) => {
  const road = stage(rs.stageId);
  if (!road.passage) return;
  for (const { trainer, extra } of mustCount(db, rs, road).rest) {
    if (extra) recordTrainerWin(rs, trainer);
    else rs.stageProgress.trainerIdx = road.trainers.length;
  }
};

test('본편 배틀 사이 어디서든 걸어 나갔다가 돌아오면 다음 상대 앞에서 이어진다', () => {
  expect(GALACTIC).toHaveLength(15);
  for (const s of FIGHTS) {
    // The side the player came in by has been seen.
    const from = w.gates[s.id].map((g) => g.to).filter((id) => !chain.includes(id) || stage(id).storyAfter);
    const rs = save(s.id, s.id, { stageProgressMemo: Object.fromEntries(from.map((id) => [id, { ...READ }])) });
    const seen = [];
    until(rs, (m) => {
      if (rs.stageId !== s.id || rs.completedStages.includes(s.id)) return true;
      if (!['trainer', 'boss', 'wildBoss'].includes(m.phase)) return false;
      const name = `${s.id} ${m.phase} ${m.trainerIdx ?? ''}`;
      const at = JSON.stringify({ ...rs.stageProgress, lastBattle: undefined });
      const ways = story.getWaysOut(db, w, rs);
      expect(ways.length, name).toBeGreaterThan(0);
      const out = ways.find((g) => rs.completedStages.includes(g.to)) || ways[0];
      expect(out.isStoryNext, name).toBe(false);
      // On foot…
      go(rs, out.to);
      beatPassage(rs);
      // (A road with trainers of its own left speaks of those first.)
      if (rs.completedStages.includes(out.to)) expect(guide(rs), name).toMatch(s.id === 'ch09_iron_island' ? /강철섬행 배를 타세요$/ : /돌아가 .*요( · \d+\/\d+)?$/);
      for (let i = 0; i < 20 && rs.stageId !== s.id; i += 1) {
        // (From Oreburgh the slope up to Route 207 stays shut until the story has come down it: round by the Cycling Road.)
        const next = [gate(rs, s.id), story.getStageGates(db, w, rs).find((g) => g.isStoryNext)].find((g) => g?.unlocked);
        expect(next?.unlocked, `${name} 돌아가기 ${rs.stageId}`).toBe(true);
        go(rs, next.to);
        beatPassage(rs);
      }
      hello(rs, name);
      expect(rs.stageProgress, name).toMatchObject(JSON.parse(at));
      // …and by Fly.
      if (rs.hms.includes('fly')) {
        rs.currentFlyId = 'JUBILIFE_CITY';
        expect(guide(rs), name).toMatch(/돌아가 /);
        for (let i = 0; i < 20 && (rs.currentFlyId || rs.stageId !== s.id); i += 1) {
          // Someone in the way speaks first (Cyrus inside Mt. Coronet).
          if (!rs.currentFlyId && stage(rs.stageId).passage) until(rs, (now0) => now0.phase !== 'dialogue');
          const from = rs.currentFlyId ? story.flyHubStage(db, w, rs).id : rs.stageId;
          go(rs, story.getStageGates(db, w, rs, from).find((g) => g.isStoryNext).to);
          beatPassage(rs);
        }
        hello(rs, name);
        expect(now(rs), name).toMatchObject({ phase: m.phase });
      }
      seen.push(name);
      return false;
    });
    expect(seen.length, s.id).toBeGreaterThan(0);
  }
});

test('적 건물과 유적 안에는 포켓몬센터가 없고, 나가면 그 도시다', () => {
  for (const [id, city] of [['ch04_galactic_eterna', ETERNA], ['ch12_galactic_cyrus', 'ch06_veilstone_gym'], ['ch12_galactic_hq', 'ch06_veilstone_gym'], ['ch08_celestic_ruins', 'ch08_celestic_town']]) {
    const rs = save(id);
    expect(story.canUsePokemonCenter(db, rs, w), id).toBe(false);
    expect(story.getWaysOut(db, w, rs).map((g) => g.to), id).toEqual([city]);
    go(rs, city);
    expect(story.canUsePokemonCenter(db, rs, w), city).toBe(true);
    expect(gate(rs, id), id).toMatchObject({ unlocked: true, isStoryNext: true });
  }
  const rs = save('ch06_veilstone_galactic', 'ch06_veilstone_gym', { stageProgressMemo: { ch06_veilstone_galactic: { ...READ, trainerIdx: 1 } } });
  expect(guide(rs)).toBe('장막시티 북쪽 갤럭시단 창고로 돌아가 조무래기를 마저 이기세요 · 1/2');
  const flown = save('ch06_veilstone_galactic', undefined, { stageProgress: { ...READ, trainerIdx: 1 }, currentFlyId: 'JUBILIFE_CITY' });
  expect(guide(flown)).toBe('장막시티 갤럭시단 창고로 돌아가 조무래기를 마저 이기세요 · 1/2');
});

test('이동 문은 신오 지도의 방위를 가리키고, 양쪽 문은 서로 반대 방향이다', () => {
  const opposite = { north: 'south', east: 'west', northeast: 'southwest', northwest: 'southeast', forward: 'back' };
  for (const [a, b] of Object.entries(opposite)) opposite[b] = a;
  const STEP = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0], northeast: [1, -1], northwest: [-1, -1], southeast: [1, 1], southwest: [-1, 1] };
  const spots = Object.fromEntries([...json('sinnoh_map_info').places, ...json('sinnoh_map_info').terrain].map((p) => [p.id, p.rect]));
  // How far b's box lies off a's on the town map; 0 where they overlap.
  const gap = (a, b, i) => Math.max(0, b[i] - (a[i] + a[i + 2])) - Math.max(0, a[i] - (b[i] + b[i + 2]));
  // Route 208 is drawn below the mountain; its cave mouth is on the west end.
  const bent = ['MT_CORONET ROUTE_208'];
  let checked = 0;
  for (const [id, gates] of Object.entries(w.gates)) {
    for (const g of gates) {
      const name = `${id} → ${g.to} ${g.direction}`;
      const back = (w.gates[g.to] || []).filter((x) => x.to === id);
      for (const x of back) expect(opposite[g.direction], `${name} / ${x.direction}`).toBe(x.direction);
      const [from, to] = [w.stageToMapId[id], w.stageToMapId[g.to]];
      if (from === to || !spots[from] || !spots[to]) continue;
      // A neighbour on the map has a compass direction; only doors back out of a cave or off a boat do without.
      if (back.length) expect(Object.keys(STEP), name).toContain(g.direction);
      if (!STEP[g.direction] || bent.includes([from, to].sort().join(' '))) continue;
      const [dx, dy] = [gap(spots[from], spots[to], 0), gap(spots[from], spots[to], 1)];
      const [sx, sy] = STEP[g.direction];
      expect(sx * dx + sy * dy, `${name} (${dx}, ${dy})`).toBeGreaterThanOrEqual(0);
      checked += 1;
    }
  }
  expect(checked).toBeGreaterThan(80);
});

/** A rev 7 save: the two new steps did not exist. */
const old = (id, stageProgress, extra = {}) => normalizeRegionState({
  ...save(id), storyRev: 7, stageProgress, completedStages: before(id).filter((x) => ![DOOR, MEADOW, ROAD].includes(x)), ...extra,
});
/** The story can be played on to Eterna City. */
const goesOn = (rs, name) => {
  for (let i = 0; i < 40 && rs.stageId !== ETERNA; i += 1) {
    play(rs);
    const next = story.getStageGates(db, w, rs).find((g) => g.isStoryNext);
    expect(next?.unlocked, `${name}: ${rs.stageId} → ${next?.to} ${next?.lockReasonKo}`).toBe(true);
    go(rs, next.to);
  }
  expect(rs.stageId, name).toBe(ETERNA);
};

test('예전 저장: 상자·배틀·지나온 곳의 기록이 깨져 있어도 읽힌다', () => {
  for (const storyRev of [1, 7, 12]) for (const bad of ['x', 7, true, {}, [], [null], null]) for (const stageId of [TOWN, ROAD, WORKS, 'ch02_jubilife', 'ch09_iron_island']) {
    const memo = Object.fromEntries(chain.map((id) => [id, bad]));
    const raw = { ...save('ch09_canalave_gym', stageId), storyRev, boxes: bad, activeBattle: bad, stageProgressMemo: memo };
    const rs = normalizeRegionState(raw, 'sinnoh');
    expect(rs.boxes.flat().filter(Boolean), `${storyRev} ${JSON.stringify(bad)}`).toEqual([]);
    expect(Object.values(rs.stageProgressMemo).every((p) => p && typeof p === 'object' && !Array.isArray(p))).toBe(true);
    expect(normalizeRegionState({ ...raw, stageProgressMemo: bad }, 'sinnoh').party).toHaveLength(2);
  }
});

test('예전 저장(rev 7): 꽃향기마을의 어느 줄에 있든 겪은 일은 다시 하지 않고 이어진다', () => {
  const trainer = (stageId, trainerIdx) => ({ kind: 'trainer', stageId, trainerIdx, outcome: null });
  const at = (p, extra) => old(TOWN, p, extra);
  // Not at the meadow yet: the town, up to the girl.
  expect(at({ dialogueIdx: 1 })).toMatchObject({ stageId: TOWN, stageProgress: { dialogueIdx: 1 } });
  expect(at({ dialogueIdx: 3 })).toMatchObject({ stageId: TOWN, stageProgress: { dialogueIdx: 2 } });
  // Among the grunts: line, trainer and battle go to the meadow.
  const inside = { dialogueIdx: 3, enteredAt: 3 };
  expect(at({ ...inside, scenes: { 'trainer:0': 1 } })).toMatchObject({ stageId: MEADOW, stageProgress: { trainerIdx: 0, scenes: { 'trainer:0': 1 } } });
  const fight = at({ ...inside, trainerIdx: 1 }, { activeBattle: trainer(TOWN, 1), metTrainers: { [TOWN]: [0] } });
  expect(fight).toMatchObject({ stageId: MEADOW, stageProgress: { trainerIdx: 1 }, activeBattle: { stageId: MEADOW, trainerIdx: 1 }, metTrainers: { [MEADOW]: [0] } });
  expect(fight.metTrainers[TOWN]).toBeUndefined();
  expect(fight.completedStages).toEqual(expect.arrayContaining([TOWN, DOOR]));
  expect(fight.visitedFlyIds).toContain('FLOAROMA_TOWN');
  expect(at({ ...inside, trainerIdx: 2, afterDialogueIdx: 1 })).toMatchObject({ stageId: MEADOW, stageProgress: { trainerIdx: 2, afterDialogueIdx: 1 } });
  // The girl was already talking: the key is in the bag, the town is done.
  const girl = at({ ...inside, trainerIdx: 2, afterDialogueIdx: 4 });
  expect(girl).toMatchObject({ stageId: TOWN, bag: { 'works-key': 1, honey: 10 } });
  expect(guide(girl)).toBe('꽃향기마을 동쪽 205번도로를 지나 골짜기발전소로 가세요');
  // Left for another place half-way.
  const away = at({ ...HUB }, { stageId: 'ch02_jubilife', stageProgressMemo: { [TOWN]: { ...inside, trainerIdx: 1 } } });
  expect(away.stageProgressMemo).toMatchObject({ [MEADOW]: { trainerIdx: 1 } });
  expect(away.stageProgressMemo[TOWN]).toBeUndefined();
  for (const [name, p] of Object.entries({ line: { dialogueIdx: 1 }, door: { dialogueIdx: 3 }, scene: { ...inside, scenes: { 'trainer:0': 1 } },
    second: { ...inside, trainerIdx: 1 }, uncle: { ...inside, trainerIdx: 2, afterDialogueIdx: 1 }, girl: { ...inside, trainerIdx: 2, afterDialogueIdx: 5 } })) {
    const rs = at(p);
    expect(normalizeRegionState(JSON.parse(JSON.stringify(rs))), name).toMatchObject({ stageId: rs.stageId, stageProgress: rs.stageProgress, completedStages: rs.completedStages });
    goesOn(rs, name);
  }
});

test('예전 저장(rev 7): 발전소·205번도로·숲·그 너머 어디서도 갇히거나 되돌아가지 않는다', () => {
  const works = (p, extra) => old(WORKS, p, extra);
  const guard = works({ dialogueIdx: 2 }, { activeBattle: { kind: 'trainer', stageId: WORKS, trainerIdx: 0, outcome: null } });
  expect(guard).toMatchObject({ stageId: WORKS, activeBattle: null, stageProgress: { trainerIdx: 0 } });
  expect(works({ dialogueIdx: 2, trainerIdx: 2 }, { metTrainers: { [WORKS]: [0, 1] } }))
    .toMatchObject({ stageProgress: { trainerIdx: 1 }, metTrainers: { [DOOR]: [0], [WORKS]: [0] } });
  const mars = works({ dialogueIdx: 2, trainerIdx: 3 }, { activeBattle: { kind: 'boss', stageId: WORKS, outcome: null } });
  expect(mars).toMatchObject({ activeBattle: { kind: 'boss' }, stageProgress: { trainerIdx: 2 } });
  expect(now({ ...mars, activeBattle: null })).toMatchObject({ phase: expect.stringMatching(/dialogue|boss/) });
  goesOn(guard, 'guard');
  goesOn(works({ dialogueIdx: 2, trainerIdx: 3, bossDone: true, afterDialogueIdx: 4 }), 'pluto');

  // On Route 205: before the Windworks it is a way through, after them a road with its own trainers, never the grunts again.
  goesOn(old(WORKS, { dialogueIdx: 1, trainerIdx: 2 }, { stageId: ROAD }), 'road before');
  const after = old(WORKS, { dialogueIdx: 1, trainerIdx: 2 }, { stageId: ROAD, completedStages: [...before(WORKS).filter((x) => x !== DOOR && x !== MEADOW), WORKS] });
  expect(now(after).lines).toBeUndefined();
  expect(guide(after)).toBe(`205번도로 남쪽의 트레이너를 모두 이기고 북쪽 영원의숲으로 가세요 · 트레이너 2/${MUST}`);
  goesOn(after, 'road after');
  const straight = old(WORKS, { ...HUB }, { completedStages: [...before(WORKS).filter((x) => x !== DOOR && x !== MEADOW), WORKS] });
  expect(straight.stageProgressMemo[ROAD]).toMatchObject({ dialogueIdx: 100 });

  // In the forest without a finished Route 205, and further on.
  const forest = old(FOREST, { dialogueIdx: 8, trainerIdx: 2 }, { stageProgressMemo: { [ROAD]: { dialogueIdx: 1, trainerIdx: 3 } } });
  expect(forest).toMatchObject({ stageId: FOREST, stageProgress: { trainerIdx: 2 } });
  expect(forest.completedStages).toContain(ROAD);
  expect(gate(forest, ROAD).unlocked).toBe(true);
  goesOn(forest, 'forest');
  const far = old('ch06_route_209', { ...HUB }, { stageId: 'ch02_jubilife', stageProgressMemo: { [ROAD]: { dialogueIdx: 1, trainerIdx: 3 } }, lastCenterStageId: 'ch04_galactic_eterna' });
  expect(far.lastCenterStageId).toBe(ETERNA);
  // The two trainers nobody fought are still there, and hold nobody.
  expect(far.stageProgressMemo[ROAD]).toMatchObject({ trainerIdx: 3 });
  const road = Object.assign(far, { stageId: ROAD, stageProgress: far.stageProgressMemo[ROAD] });
  expect(story.getStageGates(db, w, road).filter((g) => !g.unlocked).map((g) => g.to)).toEqual(['rt_fuego_ironworks']); // across the water, no Surf yet
  expect(guide(road)).not.toContain('트레이너');

  // Already in the meadow as it was: a finished place, nothing to fight.
  const meadow = old(WORKS, { dialogueIdx: 1 }, { stageId: MEADOW });
  expect(now(meadow)).toMatchObject({ phase: 'complete', roadHub: true });
  expect(meadow.bag['works-key']).toBe(1);
  const gone = old('ch09_route_218_canalave', { ...HUB }, { stageId: 'ch08_celestic_ruins', lastCenterStageId: 'ch08_celestic_ruins' });
  expect(gone.lastCenterStageId).toBe('ch08_celestic_town');
  expect(gate(gone, 'ch08_celestic_town').unlocked).toBe(true);
});

/* ------------------------------------------------------------------ */

async function open(page, size) {
  await page.setViewportSize(size);
  page.setDefaultTimeout(10000);
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async () => {
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), { store: { key: 'dc-game:pokemon:leave-test', set() {} }, points: { balance: () => 5000, spend: () => true } });
  });
  const ui = {
    region: () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh),
    show: (rs) => page.evaluate(async (over) => {
      const state = window.__pkDebug.getState();
      Object.assign(state, { currentRegion: 'sinnoh' });
      Object.assign(state.regions.sinnoh, { currentFlyId: null, stageProgressMemo: {}, activeBattle: null, guideOn: true }, over);
      await window.__pkDebug.setState(state);
    }, rs),
    /** The whole party rested, so a long walk never ends in a whiteout. */
    rest: async () => ui.show({ ...(({ party, ...rs }) => rs)(await ui.region()), party: save(ROAD).party }),
    gate: (id) => page.locator(`[data-pk-gate="${id}"]`),
    place: page.locator('.pk-header-place, .pk-location, .pk-town-name').first(),
    shot: async (name) => {
      if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/${name}-${page.viewportSize().width}.png` });
    },
    async travel(id) {
      await ui.gate(id).click();
      await expect.poll(async () => (await ui.region()).stageId, { message: id }).toBe(id);
      if (size.width < 1000) {
        const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(wide, id).toBeLessThanOrEqual(0);
      }
    },
    /** Presses whatever comes next (a line, a battle) until `done(region)`. */
    async press(done, shots = null) {
      const seen = new Set();
      let still = 0;
      for (let i = 0; i < 900; i += 1) {
        const rs = await ui.region();
        if (rs.activeBattle && !rs.activeBattle.outcome) { await winBattle(page); continue; }
        const skip = page.locator('.pk-modal-backdrop button', { hasText: /^(확인|배우지 않는다|그만둔다|그만두다|닫기|아니오)$/ });
        if (await skip.count()) { await skip.first().click({ timeout: 2000 }).catch(() => {}); continue; }
        const learn = page.locator('[data-pk-modal="move-learn"] .pk-modal-foot button');
        if (await learn.count()) { await learn.first().click({ timeout: 2000 }).catch(() => {}); continue; }
        // Done only once no window is on its way any more.
        if (done(rs)) {
          if ((still += 1) > 4) return;
          await page.waitForTimeout(60);
          continue;
        }
        const answer = page.locator('.pk-ctrl-choices .pk-btn-choice');
        if (await answer.count()) { await answer.first().click({ timeout: 2000 }).catch(() => {}); continue; }
        const fight = page.locator('.pk-controls-slot [data-pk-action="wild"]:enabled, .pk-controls-slot [data-pk-action="next"]:enabled');
        const phase = `${rs.stageId}-${rs.stageProgress.trainerIdx}-${await fight.count() ? 'fight' : 'talk'}`;
        if (shots && !seen.has(phase)) { seen.add(phase); await page.waitForTimeout(250); await ui.shot(`${shots}-${phase}`); }
        if (await fight.count()) await fight.first().click({ timeout: 2000 }).catch(() => {});
        else await page.locator('.pk-dialogue').click({ timeout: 2000 }).catch(() => {});
        await page.waitForTimeout(30);
      }
      throw new Error(`막힘: ${JSON.stringify((await ui.region()).stageProgress)}`);
    },
  };
  return ui;
}
const did = (id) => (rs) => rs.completedStages.includes(id);

for (const size of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`화면(${size.width}): 축복시티 북쪽부터 영원시티까지 버튼으로 걸어갔다가 풀베기 길로 돌아온다`, async ({ page }) => {
    test.setTimeout(240000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const ui = await open(page, size);
    const header = (text) => expect(page.locator('.game-host')).toContainText(text);
    const shot = async (n) => { await page.waitForTimeout(350); await ui.shot(n); };
    await ui.show(save('ch03_jubilife_galactic', undefined, { hms: ['rock-smash'] }));
    await expect(ui.gate('ch02_jubilife')).toHaveAccessibleName(/돌아가기/);
    await expect(page.locator('[data-pk-action="repel"]')).toHaveCount(0);
    await shot('a1-jubilife-north');
    // Out to heal after the first grunt, and back to the second.
    await ui.press((rs) => rs.stageProgress.trainerIdx === 1);
    await expect(ui.gate('ch02_jubilife')).toBeVisible();
    await ui.travel('ch02_jubilife');
    await header('축복시티 북쪽으로 돌아가 조무래기를 마저 이기세요 · 1/2');
    await expect(page.locator('[data-pk-facility="center"]')).toBeVisible();
    await shot('a2-jubilife-out');
    await ui.travel('ch03_jubilife_galactic');
    expect((await ui.region()).stageProgress.trainerIdx).toBe(1);
    await ui.press(did('ch03_jubilife_galactic'));
    await ui.travel('ch03_route_204_south');
    await ui.press(did('ch03_route_204_south'));
    await shot('b0-204-south');
    await ui.travel('rt_ravaged_path');
    await ui.press((rs) => rs.stageProgress.dialogueIdx >= stage('rt_ravaged_path').dialogues.length);
    await shot('b0-path');
    await ui.travel('ch03_route_204');
    await ui.press(did('ch03_route_204'));
    await shot('b1-204');
    await ui.travel(TOWN);
    await shot('b2-town-line');
    await ui.press((rs) => rs.stageProgress.dialogueIdx >= 5);
    await expect(ui.gate(ROAD)).toHaveAccessibleName(/다음 목적지/);
    await expect(ui.gate(MEADOW)).toBeDisabled();
    await expect(page.locator('[data-pk-facility="center"]')).toBeVisible();
    await expect(page.locator('[data-pk-facility="flower"], [data-pk-hub-holds~="flower"]')).toBeVisible();
    await expect(page.locator('[data-pk-facility="honey_trees"], [data-pk-hub-holds~="honey_trees"]')).toHaveCount(0);
    await shot('b3-town');
    await ui.travel(ROAD);
    await ui.press((rs) => rs.stageProgress.dialogueIdx >= 3, 'c1');
    await expect(ui.gate(DOOR)).toBeDisabled();
    await ui.press(did(ROAD));
    await ui.rest();
    await expect(ui.gate(FOREST)).toBeDisabled();
    await expect(ui.gate(NORTH)).toBeDisabled();
    await expect(ui.gate('rt_fuego_ironworks')).toBeDisabled();
    await expect(page.locator('[data-pk-facility="center"], [data-pk-facility="flower"]')).toHaveCount(0);
    await shot('c2-205');
    await ui.travel(DOOR);
    await ui.press(did(DOOR), 'd1');
    await expect(ui.gate(WORKS)).toBeDisabled();
    await shot('d2-door');
    await ui.travel(ROAD);
    await ui.travel(TOWN);
    await shot('d3-town');
    await ui.travel(MEADOW);
    await ui.press((rs) => rs.stageProgress.trainerIdx === 1, 'e1');
    await expect(page.locator('[data-pk-facility="honey_shop"], [data-pk-hub-holds~="honey_shop"]')).toHaveCount(0);
    await ui.travel(TOWN);
    await ui.travel(MEADOW);
    await ui.press(did(MEADOW), 'e2');
    await ui.rest();
    await expect(page.locator('[data-pk-facility="honey_shop"], [data-pk-hub-holds~="honey_shop"]')).toBeVisible();
    await expect(page.locator('[data-pk-facility="honey_trees"], [data-pk-hub-holds~="honey_trees"]')).toBeVisible();
    // The grunts ran away: nobody to fight again.
    await expect(page.locator('.pk-road-trainers button:visible')).toHaveCount(0);
    await shot('e3-meadow');
    await ui.travel(TOWN);
    await ui.travel(ROAD);
    await ui.travel(DOOR);
    await shot('f0-door-open');
    await ui.travel(WORKS);
    await ui.press((rs) => rs.stageProgress.trainerIdx === 2 && (rs.stageProgress.scenes?.boss || 0) >= 8, 'f1');
    await shot('f2-mars');
    // Before the commander, too.
    await ui.travel(DOOR);
    await header('마스');
    await shot('f3-door-back');
    await ui.travel(WORKS);
    await expect(page.locator('[data-pk-opens="boss"]')).toBeVisible();
    await ui.press(did(WORKS));
    await ui.rest();
    await shot('f4-works-done');
    await ui.travel(DOOR);
    await shot('f5-door-done');
    await ui.travel(ROAD);
    await shot('g1-205');
    await ui.travel(FOREST);
    await ui.press(did(FOREST));
    await shot('h1-forest');
    await ui.travel(NORTH);
    await expect(ui.gate(ROAD)).toBeDisabled();
    await shot('h2-205-north');
    await ui.press(did(NORTH));
    await ui.rest();
    await ui.travel(ETERNA);
    await ui.press((rs) => rs.stageProgress.dialogueIdx >= stage(ETERNA).visits[0].at);
    await expect(ui.gate(NORTH)).toBeEnabled();
    await shot('i1-eterna');
    await ui.show(save('ch04_galactic_eterna', NORTH, { stageProgressMemo: { [ROAD]: { ...HUB } } }));
    await shot('i2-205-cut');
    await ui.travel(ROAD);
    await expect(page.locator('body')).toContainText('풀베기로 205번도로 남쪽과 북쪽 사이의 나무를 베었다!');
    await shot('i3-205-back');
    await ui.travel(TOWN);
    await shot('i4-town-back');
    expect(errors).toEqual([]);
  });
}

test('화면: 받은 도구는 한 줄로 말하고, 자리를 떠나면 남은 알림은 나오지 않는다', async ({ page }) => {
  const ui = await open(page, { width: 390, height: 844 });
  const line = page.locator('.pk-evt-line');
  const lastWord = async () => {
    await ui.show(save(MEADOW, MEADOW, { stageProgress: { ...READ, trainerIdx: 2, afterDialogueIdx: 3, scenes: { 'trainer:0': 99 } } }));
    await page.evaluate(() => { window.__pkFastAnim = false; });
    // The first tap finishes the line, the second one goes on.
    await expect(async () => {
      if (!await line.isVisible()) await page.locator('.pk-dialogue').click();
      await expect(line).toBeVisible({ timeout: 400 });
    }).toPass();
  };
  await lastWord();
  await expect(line).toContainText('발전소키와 달콤한꿀 10개를 손에 넣었다!');
  await ui.shot('n1-items');
  // While a line waits, `다음 ▶` lies over the buttons: it goes on first, then the way out opens.
  await expect(page.locator('.pk-next-cover')).toBeVisible();
  await expect(async () => {
    if (await page.locator('.pk-next-cover').isVisible()) await page.locator('.pk-next-plate').first().click({ timeout: 400 });
    await expect(page.locator('.pk-next-cover')).toBeHidden({ timeout: 400 });
  }).toPass();
  await ui.travel(TOWN);
  await expect(page.locator('.pk-location, .pk-header-place').first()).toContainText('꽃향기마을');
  await page.waitForTimeout(500);
  await expect(line).toBeHidden();
  await ui.shot('n2-left');
  for (const id of [ROAD, DOOR, WORKS]) {
    // The name card of a new place takes the first press.
    await expect(async () => {
      if ((await ui.region()).stageId !== id) await ui.gate(id).click({ timeout: 500 });
      expect((await ui.region()).stageId).toBe(id);
    }).toPass();
    await page.waitForTimeout(400);
    await expect(line).toBeHidden();
  }
  // Lines waiting behind another one are gone as well, by Fly too.
  await ui.show(save('ch05_hearthome_intro', ETERNA, { hms: ['cut', 'fly'], bag: {}, visitedFlyIds: ['JUBILIFE_CITY', 'ETERNA_CITY'] }));
  await lastWord();
  await page.evaluate(async () => {
    const state = window.__pkDebug.getState();
    state.regions.sinnoh.currentFlyId = 'JUBILIFE_CITY';
    await window.__pkDebug.setState(state);
  });
  await expect(line).toBeHidden();
  // What an arrival brings is still said there.
  await ui.show(save('ch04_galactic_eterna', NORTH));
  await ui.travel(ROAD);
  await expect(line).toContainText('나무를 베었다!');
});

test('화면: 화살표는 다녀온 뒤에도 뒤집히지 않는다', async ({ page }) => {
  const ui = await open(page, { width: 390, height: 844 });
  const turn = (id) => ui.gate(id).locator('.pk-gate-arrow').evaluate((n) => n.style.rotate);
  await ui.show(save('ch10_lake_verity', 'ch01_starter_pick'));
  await expect(ui.gate('ch01_sandgem_lab')).toHaveClass(/is-return/);
  expect(await turn('ch01_sandgem_lab')).toBe('0deg');
  await ui.shot('n3-201');
  await ui.show(save('ch05_hearthome_intro', ETERNA));
  expect(await turn('ch04_galactic_eterna')).toBe('0deg');
  await ui.travel('ch04_galactic_eterna');
  expect(await turn(ETERNA)).toBe('180deg');
});

test('화면: 갤럭시단 장소마다 나가는 버튼이 하나의 모양으로 있고, 다녀오면 이어진다', async ({ page }) => {
  test.setTimeout(240000);
  const sizes = [{ width: 320, height: 640 }, { width: 420, height: 800 }];
  const ui = await open(page, sizes[0]);
  for (const [i, id] of [...GALACTIC, 'ch14_distortion_giratina', 'ch09_route_218_canalave'].entries()) {
    await page.setViewportSize(sizes[i % 2]);
    const s = stage(id);
    const n = s.trainers?.length || 0;
    const scenes = Object.fromEntries(Object.keys(s.scenes || {}).map((k) => [k, 99]));
    for (const trainerIdx of new Set([0, Math.max(0, n - 1), n])) {
      if (trainerIdx === n && !s.boss && !s.starterRival && !s.wildBoss) continue;
      await ui.show(save(id, id, { stageProgress: { ...READ, dialogueIdx: 100, enteredAt: s.visits?.at(-1)?.at, trainerIdx, scenes },
        stageProgressMemo: Object.fromEntries([ROAD, ...db.story.stages.filter((x) => x.passage).map((x) => x.id)].map((x) => [x, { ...READ }])) })); // walked through on the way here
      const back = page.locator('.pk-gate-btn.is-return').first();
      const name = `${id} ${trainerIdx}/${n}`;
      await expect(back, name).toBeEnabled();
      const cost = gateCost(db, db.world, id, await back.getAttribute('data-pk-gate'));
      await expect(back, name).toHaveAccessibleName(cost ? /돌아가기, 1 P$/ : /돌아가기$/);
      await expect(page.locator('.pk-gate-btn.is-story-next'), name).toHaveCount(0);
      await expect(page.locator('[data-pk-action="repel"]'), name).toHaveCount(story.isRoadStage(s) && trainerIdx < n ? 1 : 0);
      // In town the Center stays at hand; an enemy building, a lake or a ruin has none.
      const inTown = ['ch03_jubilife_galactic', 'ch06_veilstone_galactic', 'ch07_pastoria_galactic', 'ch07_pastoria_rival', 'ch08_celestic_town'].includes(id);
      await expect(page.locator('.pk-controls-slot button', { hasText: '포켓몬센터' }), name).toHaveCount(inTown ? 1 : 0);
      expect(await page.evaluate(() => [...document.querySelectorAll('.pk-controls-slot button')].filter((b) => {
        const box = b.getBoundingClientRect();
        return box.left < 0 || box.right > innerWidth || box.height < 40 || b.scrollWidth > b.clientWidth;
      }).map((b) => b.textContent)), name).toEqual([]);
      if (trainerIdx) await page.waitForTimeout(250);
      await ui.shot(`x-${id}-${trainerIdx}`);
      const to = await back.getAttribute('data-pk-gate');
      await ui.travel(to);
      if (trainerIdx) await ui.shot(`y-${id}-${trainerIdx}`);
      expect((await ui.region()).stageProgressMemo[id], name).toMatchObject({ trainerIdx });
    }
  }
});
