/** Ways closed until a hidden move is known, the towns split off Routes 204 and 209, their old saves, and the guide line. */
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import { mustCount, recordTrainerWin } from '../../public/v2/games/pokemon/engine/trainers.mjs';
import { STORY_REV, createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { createBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import { journeyGuide } from '../../public/v2/games/pokemon/engine/guide.mjs';
import { withJosa } from '../../public/v2/games/pokemon/engine/josa.mjs';
import { startedRegions } from './games-kit.mjs';

const json = (name) => JSON.parse(readFileSync(new URL(`../../public/v2/games/pokemon/data/${name}.json`, import.meta.url)));
const db = { pokedex: json('pokedex'), moves: json('moves'), abilities: json('abilities'), items: json('items'), rules: json('rules'), story: json('sinnoh_story') };
const w = db.world = json('sinnoh_world');
const stage = (id) => story.getStage(db, id);
const chain = [];
for (let s = db.story.stages[0]; s; s = stage(s.nextStageId)) chain.push(s.id);
const before = (id) => chain.slice(0, chain.indexOf(id));
const HUB = { dialogueIdx: 999, afterDialogueIdx: 999, trainerIdx: 999, bossDone: true, rivalDone: true, wildBossDone: true };
/** Stands in `id` with the story before `next` done and the moves those stages teach. */
function save(next, id = chain[chain.indexOf(next) - 1], extra = {}) {
  const done = before(next);
  const got = (key) => done.map((x) => stage(x)[key]).filter(Boolean);
  return normalizeRegionState({
    ...createEmptyRegionState('sinnoh'), started: true, starterSlug: 'turtwig', starterKey: '387', party: [createMon(db, '387', 60)],
    completedStages: done, stageId: id, stageProgress: done.includes(id) ? { ...HUB } : { dialogueIdx: 0 }, hms: got('unlockHm'),
    badges: got('unlockBadge').map((n) => db.rules.badges[n - 1].id), visitedFlyIds: ['TWINLEAF_TOWN', ...got('unlockFly')],
    championCleared: done.includes('ch17_champion_cynthia'), ...extra,
  });
}
const SPLIT = ['ch03_route_204_south', 'ch06_solaceon_ruins', 'ch07_route_214', 'ch11_route_216']; // the four halves of rev 13: no older save knows them
const rev6 = (over) => {
  const raw = { ...save('ch03_route_204'), storyRev: 6, hmPassed: undefined, ...over };
  return normalizeRegionState({ ...raw, completedStages: raw.completedStages.filter((id) => !SPLIT.includes(id)) });
};
const gate = (rs, to, from) => story.getStageGates(db, w, rs, from).find((g) => g.to === to);
const now = (rs) => story.getStageProgressSummary(db, rs);
const guide = (rs) => journeyGuide(db, rs, now(rs));
/** Plays the current stage to its end, winning every battle. */
function play(rs) {
  const id = rs.stageId;
  for (let i = 0; i < 300 && !rs.completedStages.includes(id); i += 1) {
    const s = now(rs);
    if (s.phase === 'visit') story.enterVisit(db, rs);
    else if (s.phase === 'starter') story.pickStarter(db, rs, '387');
    else if (!story.answerStoryAsk(db, rs, '').ok) {
      if (s.phase === 'wildBoss') rs.stageProgress.lastBattle = { kind: 'wildBoss', outcome: 'caught', stageId: id };
      if (s.phase === 'town') s.must.rest.forEach(({ trainer }) => recordTrainerWin(rs, trainer));
      if (!story.advanceStage(db, rs, null, { world: w }).ok) return;
    }
  }
}

// Platinum: which way needs which move (obstacles on the maps; see the table in the work report).
const NEEDS = {
  ravaged_path: 'rock-smash', route_205_trees: 'cut', eterna_building: 'cut', old_chateau: 'cut', route_210_fog: 'defog', route_218_sea: 'surf', coronet_west: 'strength',
  coronet_east: 'strength', coronet_north: 'strength', lake_acuity_cliff: 'rock-climb', coronet_climb: 'rock-climb', route_223_sea: 'surf',
  league_waterfall: 'waterfall', victory_road: 'strength', route_226_sea: 'surf', route_230_sea: 'surf', stark_mountain: 'strength', route_219_sea: 'surf', fuego_water: 'surf',
};

test('비전기술 길: 모든 길에 막는 것·필요한 기술·지나는 말이 있고, 기술이 없으면 막히고 얻으면 열린다', () => {
  expect(Object.fromEntries(Object.entries(w.hmPaths).map(([id, p]) => [id, p.hm]))).toEqual(NEEDS);
  const used = new Set();
  for (const [from, gates] of Object.entries(w.gates)) {
    for (const g of gates.filter((x) => x.unlock?.requireHm || x.unlock?.hmPath)) {
      const path = w.hmPaths[g.unlock.hmPath];
      const name = `${from} → ${g.to}`;
      expect(path.hm, name).toBe(g.unlock.requireHm);
      used.add(g.unlock.hmPath);
      const hm = db.rules.hms.find((h) => h.id === path.hm);
      expect(path.lockKo, name).toMatch(new RegExp(`있어요\\. ${withJosa(hm.nameKo, '을', '를')} 얻으면 .+ 수 있어요$`));
      expect(path.passKo, name).toMatch(new RegExp(`^${hm.nameKo}`));
      // Right before the move is taught the way is shut and says why; with it the reason is gone.
      const rs = save(hm.unlockStageId, from, { stageProgress: { ...HUB } });
      const shut = story.getStageGates(db, w, rs, from).find((x) => x.to === g.to && x.hmPath);
      if (shut && !shut.cleared && from !== hm.unlockStageId) expect(shut, name).toMatchObject({ unlocked: false, lockReasonKo: path.lockKo });
      const open = save('ch17_champion_cynthia', from, { completedStages: [...before('ch17_champion_cynthia'), 'ch17_champion_cynthia', from], championCleared: true, stageProgress: { ...HUB } });
      expect(story.getStageGates(db, w, open, from).find((x) => x.to === g.to)?.unlocked ?? true, name).toBe(true);
    }
  }
  expect([...used].sort()).toEqual(Object.keys(NEEDS).sort());
});

test('축복시티 북쪽 204번도로는 처음부터 걸을 수 있지만, 험한 샛길의 바위는 무쇠시티에서 바위깨기를 얻어야 지나간다', () => {
  const [SOUTH, PATH, NORTH] = ['ch03_route_204_south', 'rt_ravaged_path', 'ch03_route_204'];
  const rs = save('ch02_route_203', 'ch02_jubilife');
  const lock = '바위가 길을 막고 있어요. 바위깨기를 얻으면 지나갈 수 있어요';
  expect(gate(rs, SOUTH)).toMatchObject({ labelKo: '204번도로', unlocked: true, isStoryNext: false });
  expect(story.travelThroughGate(db, w, rs, SOUTH).ok).toBe(true);
  expect(gate(rs, PATH)).toMatchObject({ unlocked: false, lockReasonKo: '트레이너를 모두 이기면 열려요' });
  play(rs);
  expect(story.travelThroughGate(db, w, rs, PATH).ok).toBe(true);
  expect(gate(rs, NORTH)).toMatchObject({ labelKo: '204번도로 북쪽', unlocked: false, lockReasonKo: lock });
  expect(story.travelThroughGate(db, w, rs, NORTH)).toMatchObject({ ok: false, reason: lock });
  for (const id of [SOUTH, 'ch02_jubilife']) expect(story.travelThroughGate(db, w, rs, id).ok, id).toBe(true); // and back out again
  const gym = save('ch02_oreburgh_gym', 'ch02_oreburgh_gym', { stageProgress: { ...HUB, bossDone: false, afterDialogueIdx: 0 } });
  expect(guide(gym)).toBe('무쇠시티 체육관의 강석을 이겨 204번도로 바위를 부술 바위깨기를 얻으세요');
  play(gym);
  expect(gym.hms).toContain('rock-smash');
  const free = save(NORTH);
  expect(story.travelThroughGate(db, w, free, PATH)).toMatchObject({ ok: true, hmPass: null });
  const res = story.travelThroughGate(db, w, free, NORTH);
  expect(res).toMatchObject({ ok: true, hmPass: { hm: 'rock-smash', textKo: '바위깨기로 길을 막은 바위를 부쉈다!' } });
  // Told once, also after a reload.
  const again = normalizeRegionState(JSON.parse(JSON.stringify(free)));
  again.stageProgress = { ...HUB };
  again.completedStages.push(NORTH);
  expect(story.travelThroughGate(db, w, again, PATH).ok).toBe(true);
  expect(story.travelThroughGate(db, w, again, NORTH)).toMatchObject({ ok: true, hmPass: null });
  // Someone who went through before the line existed does not hear it either.
  const old = rev6({ stageId: 'ch04_eterna_forest', completedStages: before('ch04_eterna_forest').filter((x) => x !== 'ch03_floaroma_town'), stageProgress: { dialogueIdx: 0 } });
  expect(old.hmPassed).toEqual(['ravaged_path']);
});

test('예전 저장: 어느 장면에 있든 그때 가진 비전기술로 다음 이야기까지 갈 수 있다', () => {
  for (const id of chain.slice(chain.indexOf('ch02_jubilife'), chain.indexOf('pg_fight_area')).filter((x) => !SPLIT.includes(x))) {
    for (const hms of [undefined, []]) { // the moves of the time, and a save that lost them
      const rs = rev6({ ...save(id, id), ...(hms ? { hms } : {}) });
      expect(rs.storyRev).toBe(STORY_REV);
      play(rs);
      expect(rs.completedStages, id).toContain(id);
      if (stage(rs.stageId).type === 'league') continue;
      for (let i = 0; i < 25 && rs.completedStages.includes(rs.stageId); i += 1) {
        const next = story.getStageGates(db, w, rs).find((g) => g.isStoryNext);
        expect(next?.unlocked, `${id}: ${rs.stageId} → ${next?.to} ${next?.lockReasonKo}`).toBe(true);
        expect(story.travelThroughGate(db, w, rs, next.to).ok).toBe(true);
      }
      expect(rs.stageId, id).not.toBe(id);
    }
  }
});

test('꽃향기마을·신수마을은 도로와 다른 마을이고, 시설·공중날기·이야기를 가진다', () => {
  for (const [road, town, next, map, fly, fac] of [
    ['ch03_route_204', 'ch03_floaroma_town', 'ch03_windworks_gate', 'FLOAROMA_TOWN', 'FLOAROMA_TOWN', 'flower'],
    ['ch06_route_209', 'ch06_solaceon_town', 'ch06_solaceon_ruins', 'SOLACEON_TOWN', 'SOLACEON_TOWN', 'daycare']]) {
    expect([stage(road).nextStageId, stage(town).nextStageId, w.stageToMapId[town], stage(town).unlockFly]).toEqual([town, next, map, fly]);
    expect(stage(road).nameKo).not.toMatch(/마을|~/);
    expect(stage(road).unlockFly).toBeFalsy();
    expect(stage(town).encounters?.pool).toBeFalsy();
    const ids = story.getTownForStage(w, town).facilities.map((f) => f.id || f.kind || f);
    expect(ids, town).toEqual(expect.arrayContaining(['center']));
    expect(JSON.stringify(ids)).toContain(fac);
    const rs = save(road, road);
    play(rs);
    expect(rs.completedStages).toContain(road);
    expect(story.travelThroughGate(db, w, rs, town).ok).toBe(true);
    for (let i = 0; i < 9 && now(rs).phase === 'dialogue'; i += 1) story.advanceStage(db, rs);
    if (town === 'ch03_floaroma_town') {
      expect(now(rs).phase).toBe('town');
      expect(story.travelThroughGate(db, w, rs, 'rt_route_205').ok).toBe(true);
    } else expect(now(rs).phase).toBe('complete'); // the ruins are a place of their own
    if (rs.stageId === town) play(rs);
    expect(rs.completedStages).toContain(town);
    expect(rs.visitedFlyIds).toContain(fly);
  }
  const names = db.story.stages.filter((s) => s.encounters?.pool).flatMap((s) => (/마을|시티/.test(s.nameKo) ? [s.id] : []));
  expect(names).toEqual([]);
});

test('예전 저장(204번도로): 도로에 있으면 이긴 만큼 남쪽이나 북쪽, 갤럭시단부터는 꽃밭에서 이어진다', () => {
  const on = (stageProgress, extra) => rev6({ stageId: 'ch03_route_204', stageProgress, ...extra });
  expect(on({ dialogueIdx: 9, trainerIdx: 2 })).toMatchObject({ stageId: 'ch03_route_204_south', stageProgress: { trainerIdx: 2 } });
  const past = on({ dialogueIdx: 9, trainerIdx: 3 });
  expect(past).toMatchObject({ stageId: 'ch03_route_204', stageProgress: { trainerIdx: 0 } });
  expect(past.completedStages).toContain('ch03_route_204_south');
  expect(on({ dialogueIdx: 9, trainerIdx: 5 })).toMatchObject({ stageId: 'ch03_route_204', stageProgress: { trainerIdx: 2, afterDialogueIdx: 0 } });
  const second = on({ dialogueIdx: 9, trainerIdx: 6 }, { metTrainers: { ch03_route_204: [0, 4, 5] } });
  expect(second).toMatchObject({ stageId: 'side_floaroma_meadow', stageProgress: { trainerIdx: 1 }, metTrainers: { ch03_route_204_south: [0], ch03_route_204: [1], side_floaroma_meadow: [0] } });
  expect(second.completedStages).toEqual(expect.arrayContaining(['ch03_route_204_south', 'ch03_route_204']));
  expect(now(second).phase).toBe('trainer');
  const scene = on({ dialogueIdx: 9, trainerIdx: 5, scenes: { 'trainer:5': 1 } });
  expect(scene).toMatchObject({ stageId: 'side_floaroma_meadow', stageProgress: { trainerIdx: 0, scenes: { 'trainer:0': 1 } } });
  const fight = on({ dialogueIdx: 9, trainerIdx: 5 }, { activeBattle: { kind: 'trainer', stageId: 'ch03_route_204' } });
  expect(fight).toMatchObject({ stageId: 'side_floaroma_meadow', activeBattle: null });
  const after = on({ dialogueIdx: 9, trainerIdx: 7, afterDialogueIdx: 2 });
  expect(after).toMatchObject({ stageId: 'side_floaroma_meadow', stageProgress: { trainerIdx: 2, afterDialogueIdx: 2 } });
  for (const rs of [second, scene, fight, after]) {
    play(rs);
    expect(rs.completedStages).toContain('ch03_floaroma_town');
    expect(rs.completedStages).toContain('side_floaroma_meadow');
    expect(gate(rs, 'rt_route_205', 'ch03_floaroma_town').unlocked).toBe(true);
    expect(normalizeRegionState(JSON.parse(JSON.stringify(rs)))).toMatchObject({ stageId: rs.stageId, stageProgress: rs.stageProgress });
  }
  // Left half-way by a visit elsewhere, and long past it.
  const memo = rev6({ stageId: 'ch02_jubilife', stageProgress: { ...HUB }, stageProgressMemo: { ch03_route_204: { dialogueIdx: 9, trainerIdx: 6 } } });
  expect(memo.stageProgressMemo).toMatchObject({ side_floaroma_meadow: { trainerIdx: 1 } });
  expect(memo.stageProgressMemo.ch03_route_204).toBeUndefined();
  const far = rev6({ stageId: 'ch03_route_204', completedStages: before('ch06_route_209').filter((x) => x !== 'ch03_floaroma_town'), stageProgress: { ...HUB }, lastCenterStageId: 'ch03_valley_windworks' });
  expect(far).toMatchObject({ stageId: 'ch03_route_204', lastCenterStageId: 'ch03_floaroma_town' });
  expect(far.completedStages).toContain('ch03_floaroma_town');
});

test('예전 저장(209번도로): 신수유적 앞·안·뒤 어디서든 이어지고 안개제거와 낚싯대를 잃지 않는다', () => {
  const kept = before('ch06_route_209');
  const on = (afterDialogueIdx, extra) => rev6({ stageId: 'ch06_route_209', completedStages: kept.filter((x) => x !== 'ch03_floaroma_town'), hms: ['rock-smash', 'cut'],
    stageProgress: { dialogueIdx: 99, trainerIdx: 5, rivalDone: true, bossDone: true, afterDialogueIdx }, ...extra });
  expect(on(0)).toMatchObject({ stageId: 'ch06_route_209' });
  expect(on(2)).toMatchObject({ stageId: 'ch06_solaceon_ruins', stageProgress: { dialogueIdx: 100, afterDialogueIdx: 2 } }); // two of the lines in the deepest room heard
  expect(on(5)).toMatchObject({ stageId: 'ch06_route_209', stageProgress: { afterDialogueIdx: 0 } });
  for (const line of [0, 1, 3, 4, 5, 6]) {
    const rs = on(line);
    play(rs);
    for (let i = 0; i < 9 && rs.stageId !== 'ch06_route_210_215'; i += 1) {
      const next = story.getStageGates(db, w, rs).find((g) => g.isStoryNext);
      expect(story.travelThroughGate(db, w, rs, next.to).ok, `${line} ${rs.stageId}`).toBe(true);
      if (rs.stageId !== 'ch06_route_210_215') play(rs);
    }
    expect(rs.hms, String(line)).toContain('defog');
    expect(rs.visitedFlyIds).toContain('SOLACEON_TOWN');
    expect(normalizeRegionState(JSON.parse(JSON.stringify(rs))).bag['good-rod'], String(line)).toBe(1);
    expect(rs.completedStages).toEqual(expect.arrayContaining(['ch06_route_209', 'ch06_solaceon_town', 'ch06_solaceon_ruins']));
  }
});

/** Every sentence the guide can say, in every stage and phase: `[stage, phase, text]`. */
function allGuides(rivalName) {
  const rows = [];
  const side = { rt_mt_coronet_1f: 'ch05_route_206_207', rt_route_208: 'ch05_route_206_207', rt_route_211: 'ch04_galactic_eterna',
    rt_route_211_east: 'ch08_celestic_ruins', rt_route_212: 'ch07_pastoria_gym', rt_route_212_north: 'ch07_pastoria_gym', side_great_marsh: 'ch07_pastoria_gym',
    rt_oreburgh_gate: 'ch02_route_203', rt_ravaged_path: 'ch03_route_204_south', rt_fuego_ironworks: 'ch08_celestic_ruins', rt_route_205_north: 'ch04_eterna_forest', rt_route_206: 'ch05_cycling_road',
    side_lost_tower: 'ch06_route_209', rt_route_210: 'ch06_solaceon_ruins', rt_route_210_north: 'ch07_pastoria_galactic', rt_valor_lakefront: 'ch07_route_214', rt_maniac_tunnel: 'ch07_route_214', rt_pokemon_mansion: 'ch07_pastoria_gym', rt_trophy_garden: 'ch07_pastoria_gym', rt_restaurant: 'ch07_route_214', rt_cafe_cabin: 'ch06_solaceon_ruins',
    rt_acuity_lakefront: 'ch11_route_216_217', rt_sendoff_spring: 'ch14_distortion_giratina',
    rt_route_219: 'ch08_celestic_ruins', rt_route_220: 'ch08_celestic_ruins', rt_route_221: 'ch08_celestic_ruins',
    ev_drifloon: 'ch03_valley_windworks', ev_rotom: 'ch04_eterna_forest', ev_spiritomb: 'ch06_route_209' };
  for (const s of db.story.stages) {
    const next = chain.includes(s.id) ? s.id : stage(side[s.id])?.nextStageId || 'pg_cynthia_rematch';
    const rs = save(next, s.id, { rivalName, ...(chain.indexOf(s.id) >= 0 && chain.indexOf(s.id) < 3 ? { starterKey: null, party: [] } : {}) });
    for (let i = 0; i < 300; i += 1) {
      const m = now(rs);
      const say = (name) => rows.push([s.id, name, journeyGuide(db, rs, now(rs))]);
      const fight = (name, opts) => {
        rs.activeBattle = { ...createBattle(db, { bg: s.bg, stageId: s.id, regionState: rs, ...opts }), outcome: null };
        say(name);
        rs.activeBattle = null;
      };
      say(m.scene || m.phase);
      if (m.phase === 'wild') fight('fight:wild', { kind: 'wild', wildMon: createMon(db, '396', 5) });
      if (m.phase === 'trainer') fight('fight:trainer', story.getTrainerBattle(db, rs, m));
      if (m.phase === 'boss') fight('fight:boss', story.getBossBattle(rs, m));
      if (m.phase === 'wildBoss') {
        fight('fight:legend', { kind: 'wildBoss', wildMon: createMon(db, s.wildBoss.key, 50) });
        rs.stageProgress.lastBattle = { kind: 'wildBoss', outcome: 'caught', stageId: s.id };
      }
      if (m.phase === 'complete' || m.phase === 'town' || (s.passage && m.phase !== 'dialogue')) break;
      if (m.phase === 'visit') story.enterVisit(db, rs);
      else if (m.phase === 'starter') story.pickStarter(db, rs, '387');
      else if (!story.answerStoryAsk(db, rs, m.lines?.[m.current]?.ask === 'rivalName' ? rivalName : '').ok) story.advanceStage(db, rs, null, { world: w });
      if (rs.stageId !== s.id) break;
    }
  }
  return rows;
}

test('안내 문장: 모든 스테이지와 단계에서 한 문장으로 말하고, 빈 이름·방면·조사 오류가 없다', () => {
  for (const rival of ['용식', '민호']) {
    const rows = allGuides(rival);
    expect(new Set(rows.map((r) => r[0])).size).toBe(db.story.stages.length);
    // Checked by hand and reported together: thousands of sentences.
    const bad = [];
    const wrongs = new Map(db.story.stages.map((s) => [s.id, [rival, ...(w.gates[w.sceneOf[s.id] || s.id] || []).map((g) => g.labelKo), String(s.locationKo).split(' · ').at(-1),
      s.boss?.nameKo, s.wildBoss?.nameKo].filter(Boolean).flatMap((name) => [['을', '를'], ['과', '와'], ['으로', '로']]
      .map(([a, b]) => `${name}${withJosa(name, a, b) === name + a ? b : a} `))]));
    for (const [id, phase, said] of rows) {
      const text = said;
      const fail = !text ? 'empty' : /경유|방면|undefined|null|NaN|[{}~]|하기$|하기 ·| {2}|·\s*$|^\s|에서 에서|[을를이가은는] [을를은는] /.test(text) ? 'word'
        : !text.split(' · ').some((part) => /요$/.test(part)) ? 'ending' : text.length > 60 ? 'length'
          : wrongs.get(id).find((x) => text.includes(x)); // particles after the names the sentence is built from
      if (fail) bad.push(`${id} ${phase} (${fail}): ${text}`);
    }
    expect(bad).toEqual([]);
    expect(rows.filter(([, , t]) => /용식/.test(t)).length > 0).toBe(rival === '용식');
  }
});

test('이름 자리: 조수와 라이벌 이름이 모든 지방의 이야기·세계·지도 글에 채워지고, 주인공이 바뀌면 다시 채운다', () => {
  /** Spoken lines (`text`) keep the assistant's for `formatStoryText`; everything else is shown as it is. */
  const holes = (holder, at = '') => Object.entries(holder).flatMap(([k, v]) => (typeof v === 'string'
    ? (/\{rival\}/.test(v) || (/\{assistant\}/.test(v) && !('text' in holder)) ? [`${at}.${k}: ${v}`] : [])
    : v && typeof v === 'object' ? holes(v, `${at}.${k}`) : []));
  for (const id of startedRegions()) {
    const land = { ...db, region: json('regions').find((r) => r.id === id), story: json(`${id}_story`), world: json(`${id}_world`), mapInfo: json(`${id}_map_info`) };
    const texts = () => JSON.stringify([land.story, land.world, land.mapInfo]);
    story.syncRivalName(land, { playerGender: 'male' });
    expect([...holes(land.story), ...holes(land.world), ...holes(land.mapInfo)], id).toEqual([]);
    const first = texts();
    story.syncRivalName(land, { playerGender: 'female' });
    if (id === 'johto') expect(texts()).not.toBe(first);
    story.syncRivalName(land, { playerGender: 'male' });
    expect(texts(), id).toBe(first);
  }
});

test('안내 문장: 어디에서 무엇을 해서 어디로 가는지 말한다', () => {
  const must = (id) => mustCount(db, null, stage(id)).total;
  const road = save('ch03_route_204', 'ch03_route_204', { stageProgress: { dialogueIdx: 99, trainerIdx: 1 } });
  expect(guide(road)).toBe(`204번도로 북쪽의 트레이너를 모두 이기고 북쪽 꽃향기마을로 가세요 · 트레이너 1/${must('ch03_route_204')}`);
  expect(guide(save('ch03_route_204_south'))).toBe('축복시티 북쪽 204번도로로 가서 트레이너를 이기고 험한 샛길로 가세요');
  expect(guide(save('ch04_eterna_gym', 'ch04_eterna_gym', { stageProgress: { dialogueIdx: 99, enteredAt: 6 } }))).toBe(`영원시티 체육관의 트레이너 ${must('ch04_eterna_gym')}명을 이기고 관장 유채에게 도전하세요`);
  expect(guide(save('ch09_iron_island'))).toBe('운하시티에서 강철섬행 배를 타세요');
  expect(guide(save('ch08_celestic_town'))).toBe('타운맵에서 신수마을로 날아간 뒤 210번도로를 지나 봉신마을로 가세요');
  const away = save('ch03_route_204', 'ch03_route_204', { stageProgress: { dialogueIdx: 99, trainerIdx: 1 }, currentFlyId: 'TWINLEAF_TOWN', visitedFlyIds: ['TWINLEAF_TOWN'] });
  expect(guide(away)).toBe(`204번도로 북쪽으로 돌아가 트레이너를 마저 이기세요 · 1/${must('ch03_route_204')}`);
});

test('화면: 막힌 험한 샛길은 이유를 말하고, 처음 지날 때 한 번만 바위를 부순다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async () => {
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), { store: { key: 'dc-game:pokemon:ways-test', set() {} }, points: { balance: () => 50, spend: () => true } });
  });
  const show = (rs) => page.evaluate(async (over) => {
    const state = window.__pkDebug.getState();
    state.currentRegion = 'sinnoh';
    Object.assign(state.regions.sinnoh, over);
    await window.__pkDebug.setState(state);
  }, rs);
  const region = () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
  const north = page.locator('[data-pk-gate="ch03_route_204"]');
  await show(save('ch02_route_203', 'rt_ravaged_path', { stageProgress: { dialogueIdx: 99 } }));
  await expect(north).toBeDisabled();
  await expect(north).toHaveAccessibleName(/바위깨기를 얻으면 지나갈 수 있어요/);
  await show(save('ch03_route_204', 'rt_ravaged_path', { stageProgress: { dialogueIdx: 99 } }));
  await north.click();
  await expect(page.locator('body')).toContainText('바위깨기로 길을 막은 바위를 부쉈다!');
  await expect.poll(async () => (await region()).stageId).toBe('ch03_route_204');
  expect((await region()).hmPassed).toEqual(['ravaged_path']);
});

test('공용 화면의 글: 화석 복원소와 재도전 단추에 한 지방의 마을 이름이 박혀 있지 않다', () => {
  for (const name of ['menus', 'battle_controls']) {
    const code = readFileSync(new URL(`../../public/v2/games/pokemon/ui/${name}.mjs`, import.meta.url), 'utf8');
    expect(code.match(/무쇠시티|탄갱박물관|파이트에리어/g), name).toBeNull();
  }
});
