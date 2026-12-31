/** 길 연결: 모든 이동은 원작 지도에서 맞닿은 곳으로만, 이야기는 한 동네씩 걸어서 이어진다. */
import { test, expect } from '@playwright/test';
import { openFromMenu } from './games-kit.mjs';
import { readFileSync } from 'node:fs';
import { createEmptyRegionState, hasNationalDex, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { journeyGuide } from '../../public/v2/games/pokemon/engine/guide.mjs';
import { runSpeedMode } from '../../public/v2/games/pokemon/engine/speed.mjs';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import { mustCount, recordTrainerWin } from '../../public/v2/games/pokemon/engine/trainers.mjs';

const json = (name) => JSON.parse(readFileSync(new URL(`../../public/v2/games/pokemon/data/${name}.json`, import.meta.url)));
const db = { pokedex: json('pokedex'), moves: json('moves'), items: json('items'), abilities: json('abilities'), rules: json('rules'), story: json('sinnoh_story'), world: json('sinnoh_world') };
const w = db.world;
const chain = [];
for (let s = db.story.stages[0]; s; s = story.getStage(db, s.nextStageId)) chain.push(s.id);
const upTo = (id) => chain.slice(0, chain.indexOf(id) + 1);
const HUB = { dialogueIdx: 100, afterDialogueIdx: 100, wildSteps: 100, wildWins: 100, trainerIdx: 100, bossDone: true, rivalDone: true, wildBossDone: true };

/** A save that has just finished everything up to `lastDone` and stands on `stageId`. */
function save(lastDone, stageId = lastDone, extra = {}) {
  const done = upTo(lastDone);
  const stages = done.map((id) => story.getStage(db, id));
  return Object.assign(createEmptyRegionState('sinnoh'), {
    started: true, starterSlug: 'turtwig', starterKey: '387', party: [createMon(db, '445', 90)],
    completedStages: done, stageId, stageProgress: done.includes(stageId) ? { ...HUB } : { dialogueIdx: 0 },
    badges: stages.filter((s) => s.unlockBadge != null).map((s) => String(s.unlockBadge)),
    hms: stages.map((s) => s.unlockHm).filter(Boolean),
    visitedFlyIds: [...new Set(['TWINLEAF_TOWN', ...stages.map((s) => s.unlockFly).filter(Boolean)])],
    championCleared: done.includes('ch17_champion_cynthia'),
    ...(lastDone === 'ch09_iron_island' ? { libraryPending: true } : {}),
    ...extra,
  });
}
const at = (rs) => (rs.currentFlyId ? story.flyHubStage(db, w, rs).id : rs.stageId);

/** Everybody who has to be beaten where the player stands is. */
function beat(rs) {
  const st = story.getStage(db, rs.stageId);
  for (const { trainer, extra } of mustCount(db, rs, st).rest) {
    if (extra) recordTrainerWin(rs, trainer);
    else rs.stageProgress.trainerIdx = st.trainers.length;
  }
}

/** Follows the marked exit until `goal`; returns the button labels pressed. */
function walk(rs, goal) {
  const path = [];
  while (rs.stageId !== goal || rs.currentFlyId) {
    // A road in between (Mt. Coronet 1F, the lakefronts, Route 210): the way on opens once the words said there are heard.
    if (story.getStage(db, at(rs)).passage && !rs.currentFlyId) while (story.getStageProgressSummary(db, rs).phase === 'dialogue') story.advanceStage(db, rs, null, { world: w });
    if (!rs.currentFlyId) beat(rs);
    const gate = story.getStageGates(db, w, rs, at(rs)).find((g) => g.isStoryNext);
    const ok = gate?.unlocked && path.length < 40 && story.travelThroughGate(db, w, rs, gate.to).ok;
    if (!ok) throw new Error(`${goal}에 못 감: ${path.join(' → ')} 다음 (${at(rs)}) ${gate?.lockReasonKo || ''}`);
    path.push(gate.labelKo);
  }
  return path;
}

// Platinum's map: which places touch. Every place with its own name is its own stage; 204, 205, 210 and 212 are cut in half on the map itself.
const AREAS = {
  ch01_rowan_intro: ['떡잎'], ch01_home_rest: ['떡잎'], ch01_home_farewell: ['떡잎'], ch01_lake_verity: ['진실호수'], ch01_starter_pick: ['201'], ch01_sandgem_lab: ['잔모래'], ch01_route_202: ['202'],
  ch02_jubilife: ['축복'], ch02_route_203: ['203'], rt_oreburgh_gate: ['무쇠게이트'], ch02_oreburgh_city: ['무쇠'], ch02_oreburgh_mine: ['탄갱'], ch02_oreburgh_gym: ['무쇠'], ch03_jubilife_galactic: ['축복'],
  ch03_route_204_south: ['204남'], rt_ravaged_path: ['샛길'], ch03_route_204: ['204북'], ch03_floaroma_town: ['꽃향기'], ch03_windworks_gate: ['발전소'], ch03_valley_windworks: ['발전소'], side_floaroma_meadow: ['꽃밭'], ev_drifloon: ['발전소'], rt_route_205: ['205남'], rt_fuego_ironworks: ['제철소'], rt_route_205_north: ['205북'],
  ch04_eterna_forest: ['영원의숲'], ev_rotom: ['양옥집'], ch04_eterna_gym: ['영원'], ch04_galactic_eterna: ['영원'], ch05_cycling_road: ['사이클링로드'], rt_route_206: ['206'], ch05_route_206_207: ['207'],
  rt_mt_coronet_1f: ['천관산1층'], rt_route_208: ['208'], rt_route_211: ['211서'], rt_route_211_east: ['211동'], rt_route_212_north: ['212북'], rt_route_212: ['212남'],
  rt_route_219: ['219'], rt_route_220: ['220'], rt_route_221: ['221'],
  ch05_hearthome_intro: ['연고'], ch05_hearthome_gym: ['연고'], ch06_route_209: ['209'], side_lost_tower: ['로스트타워'], ch06_solaceon_town: ['신수'], ch06_solaceon_ruins: ['신수유적'], ev_spiritomb: ['209'],
  rt_route_210: ['210남'], rt_route_210_north: ['210북'], ch06_route_210_215: ['215'],
  ch06_veilstone_gym: ['장막'], ch06_veilstone_galactic: ['장막'], ch12_galactic_cyrus: ['본부', '장막'], ch12_galactic_hq: ['본부', '장막'], ch07_route_214: ['214'], rt_maniac_tunnel: ['매니아터널'], rt_valor_lakefront: ['입지호수근처'], ch07_route_214_213: ['213'],
  rt_pokemon_mansion: ['저택'], rt_trophy_garden: ['저택뒤뜰'], rt_restaurant: ['레스토랑'], rt_cafe_cabin: ['카페산장'], rt_sendoff_spring: ['송별의샘'],
  ch07_pastoria_rival: ['들판'], ch07_pastoria_gym: ['들판'], ch07_pastoria_galactic: ['들판'], ch08_celestic_town: ['봉신'], side_great_marsh: ['대습초원'], ch08_celestic_ruins: ['봉신'], ch09_route_218_canalave: ['218'],
  ch09_canalave_gym: ['운하'], ch09_canalave_library: ['운하'], ch09_iron_island: ['강철섬'], ch10_lake_valor: ['입지호수'], ch10_lake_verity: ['진실호수'],
  ch11_route_216: ['216'], ch11_route_216_217: ['217'], rt_acuity_lakefront: ['예지호수근처'], ch11_snowpoint_gym: ['선단'], ch11_lake_acuity: ['예지호수'], ch13_mt_coronet_climb: ['천관산'], ch13_spear_pillar: ['창기둥'],
  ch14_distortion_cyrus: ['깨어진세계'], ch14_distortion_giratina: ['깨어진세계'], ch15_route_222: ['222'], ch15_sunyshore_gym: ['물가'], ch16_route_223: ['223'],
  ch16_victory_road: ['챔피언로드'], ch17_e4_aaron: ['리그'], ch17_e4_bertha: ['리그'], ch17_e4_flint: ['리그'], ch17_e4_lucian: ['리그'], ch17_champion_cynthia: ['리그'],
  pg_cynthia_rematch: ['리그'], pg_rowan_lab: ['잔모래'], pg_fight_area: ['파이트'], pg_stark_mountain: ['하드마운틴'], pg_survival_rival: ['서바이벌'], bz_route_224: ['224'], bz_route_225: ['225'],
  ch05_wayward_cave: ['미혹의동굴'], ch14_home_lab: ['잔모래'], pg_home: ['떡잎'], pg_galactic_saturn: ['장막'], pg_victory_road_marley: ['챔피언로드'],
  bz_survival_area: ['서바이벌'], bz_route_226: ['226'], bz_route_227: ['227'], bz_route_228: ['228'], bz_route_229: ['229'], bz_resort_area: ['리조트'], bz_route_230: ['230'],
  pg_uxie: ['선단'], pg_mesprit: ['진실호수'], pg_azelf: ['입지호수'], pg_celestic_elder: ['봉신'], pg_dialga: ['창기둥'], pg_palkia: ['창기둥'], pg_arceus: ['창기둥'],
  pg_snowpoint_temple: ['선단'], pg_regigigas: ['선단'], pg_canalave_sailor: ['운하'], pg_cresselia: ['운하'], pg_canalave_dream: ['운하'], pg_darkrai: ['운하'],
  pg_oak_letter: ['잔모래'], pg_phione: ['220'], pg_shaymin: ['224'], pg_manaphy: ['230'], pg_azure_flute: ['봉신'], pg_giratina: ['귀혼동굴'],
};
const TOUCH = `떡잎-201 201-진실호수 떡잎-진실호수 201-잔모래 잔모래-202 202-축복 축복-203 203-무쇠게이트 무쇠게이트-무쇠 무쇠-탄갱 무쇠-207 사이클링로드-206 206-207 206-미혹의동굴 사이클링로드-영원 축복-204남 204남-샛길 샛길-204북 204북-꽃향기
  꽃향기-꽃밭 꽃향기-205남 205남-발전소 205남-영원의숲 205남-205북 205남-제철소 영원의숲-205북 205북-영원 영원의숲-양옥집 영원-211서 211서-천관산1층 천관산1층-211동 211동-봉신 207-천관산1층 천관산1층-208
  208-연고 천관산1층-216 천관산1층-천관산 천관산-창기둥 창기둥-깨어진세계 연고-209 연고-212북 212북-212남 212북-저택 저택-저택뒤뜰 212남-들판 209-로스트타워 209-신수 신수-신수유적 신수-210남 210남-215 210남-210북 210남-카페산장 210북-봉신 215-장막 장막-214 장막-본부
  214-매니아터널 214-입지호수근처 입지호수근처-213 213-들판 들판-대습초원 입지호수근처-입지호수 입지호수근처-레스토랑 입지호수근처-222 214-송별의샘 송별의샘-귀혼동굴 송별의샘-깨어진세계 222-물가 물가-223 223-챔피언로드 챔피언로드-리그 챔피언로드-224 리그-224 축복-218
  218-운하 운하-강철섬 216-217 217-예지호수근처 예지호수근처-선단 예지호수근처-예지호수 선단-파이트 파이트-225 파이트-230 225-서바이벌 서바이벌-226 226-227 226-228 227-하드마운틴 228-229 229-리조트 리조트-230 잔모래-219 219-220 220-221`
  .split(/\s+/).map((p) => p.split('-'));
const touches = (a, b) => a.some((x) => b.some((y) => x === y || TOUCH.some(([p, q]) => (p === x && q === y) || (p === y && q === x))));

test('모든 이동 게이트는 원작 지도에서 맞닿은 곳으로만 이어지고, 이름이 도착지와 같다', () => {
  for (const [from, gates] of Object.entries(w.gates)) {
    expect(AREAS[from], from).toBeTruthy();
    expect(new Set(gates.map((g) => [g.labelKo, g.after, g.until].join('|'))).size, from).toBe(gates.length);
    for (const g of gates) {
      expect(touches(AREAS[from], AREAS[g.to]), `${from} → ${g.to}`).toBe(true);
      const to = story.getStage(db, g.to);
      const names = [to.nameKo, to.locationKo, story.getTownForStage(w, g.to)?.nameKo].join(' ');
      const key = g.labelKo.replace(/행 배 타기$|로 돌아가기$| 체육관$|^갤럭시단 | 안쪽$| 심층부$/g, '');
      const road = key.match(/^(\d{3})번(도로|수로)$/)?.[1];
      expect(names.includes(road || key), `${from} → ${g.to}: ${g.labelKo} / ${names}`).toBe(true);
    }
  }
  // A scene at a place has that place's exits; it never carries its own list.
  for (const [scene, place] of Object.entries(w.sceneOf)) {
    expect(w.gates[scene], scene).toBeUndefined();
    expect(w.gates[place].length, scene).toBeGreaterThan(0);
    expect(w.stageToMapId[scene], scene).toBe(w.stageToMapId[place]);
  }
  // Every road in the ring can be walked back.
  for (const st of db.story.stages.filter((s) => s.passage)) {
    expect(w.gates[st.id].every((g) => !g.unlock?.requireCurrentCleared)).toBe(true);
    for (const g of w.gates[st.id]) expect(w.gates[g.to].some((b) => b.to === st.id || AREAS[b.to].some((a) => AREAS[st.id].includes(a))), `${st.id} ↔ ${g.to}`).toBe(true);
  }
});

/**
 * Every place walked to from `start` through open gates, its trainers beaten. Unfinished story scenes are not a way through.
 * `ways` keeps the open gates of each place: they hang on `done` alone, not on where the walk began.
 */
function reach(done, start, ways = new Map()) {
  const openFrom = (id) => {
    if (!ways.has(id)) {
      const rs = save(done.at(-1), done.includes(id) ? id : done.at(-1), done.includes(id) ? {} : { stageProgressMemo: { [id]: { ...HUB } } });
      ways.set(id, story.getStageGates(db, w, rs, id).filter((g) => g.unlocked).map((g) => g.to));
    }
    return ways.get(id);
  };
  const seen = new Set([start]);
  for (const id of seen) {
    const st = story.getStage(db, id);
    if (id === 'ch09_canalave_library') seen.add('ch09_canalave_gym'); // a scene of the same harbour
    if (id !== start && !done.includes(id) && !st.passage && !st.storyAfter && !st.side && !st.battleZone && !st.quest) continue;
    for (const to of openFrom(id)) seen.add(to);
  }
  return seen;
}
const spots = (ids) => new Set([...ids].map((id) => w.stageToMapId[id]));

test('이야기 어느 때든 지나온 모든 곳은 걸어서 오갈 수 있고, 잠긴 길은 이유를 말한다', () => {
  const bad = []; // all at once: tens of thousands of checks
  let walks = 0;
  for (const last of chain.slice(chain.indexOf('ch01_starter_pick'))) {
    const done = upTo(last);
    if (story.getStage(db, last).type === 'league' && !['ch17_e4_aaron', 'ch17_champion_cynthia'].includes(last)) continue; // 리그 도전 중
    const ways = new Map();
    const near = spots(reach(done, last, ways));
    walks += done.length;
    for (const id of done) {
      if (!near.has(w.stageToMapId[id])) bad.push(`${last} 뒤 ${id}에 못 감`);
      if (!spots(reach(done, id, ways)).has(w.stageToMapId[last])) bad.push(`${last} 뒤 ${id}에서 못 돌아옴`);
      const gates = story.getStageGates(db, w, save(last, id), id);
      if (!gates.some((g) => g.unlocked)) bad.push(`${last} 뒤 ${id}에 열린 길이 없음`);
      if (new Set(gates.map((g) => g.labelKo)).size !== gates.length) bad.push(`${last} 뒤 ${id}에 같은 이름의 길`);
      for (const g of gates) if (!g.unlocked && !/있어요$|열려요( \(\d+\/\d+종\))?$/.test(g.lockReasonKo)) bad.push(`${last} 뒤 ${id} → ${g.to}: ${g.lockReasonKo}`);
    }
  }
  expect(bad).toEqual([]);
  expect(walks).toBeGreaterThan(1000);
});

test('예지호수는 217번도로·선단시티 사이의 예지호수 근처로 이어지고, 이야기 전에는 잠겨 있다', () => {
  const find = (rs, to, id) => story.getStageGates(db, w, rs, id).find((g) => g.to === to);
  const shore = 'rt_acuity_lakefront';
  expect(find(save('ch11_route_216_217'), 'ch11_lake_acuity', shore)).toMatchObject({ unlocked: false, lockReasonKo: '가파른 절벽이 길을 막고 있어요. 록클라임을 얻으면 지나갈 수 있어요' });
  const rs = save('ch11_lake_acuity');
  expect(story.getStageGates(db, w, rs).map((g) => g.labelKo)).toEqual(['예지호수 근처']);
  expect(story.travelThroughGate(db, w, rs, shore).ok).toBe(true);
  expect(story.getStageGates(db, w, rs).map((g) => g.labelKo)).toEqual(['선단시티', '예지호수', '217번도로']);
  expect(story.travelThroughGate(db, w, rs, 'ch11_route_216_217').ok).toBe(true);
  expect(story.travelThroughGate(db, w, rs, shore).ok).toBe(true);
  expect(story.travelThroughGate(db, w, rs, 'ch11_lake_acuity').ok).toBe(true);
  // Roads the story has not opened yet are drawn, locked.
  const south = story.getStageGates(db, w, save('ch07_route_214_213'), 'rt_valor_lakefront').map((g) => [g.labelKo, g.lockReasonKo]);
  expect(south).toEqual(expect.arrayContaining([['입지호수', '운하시티 도서관에 다녀오면 열려요'], ['222번도로', '물가시티의 정전이 풀리면 열려요']]));
  const ship = (last) => find(save(last, 'ch11_snowpoint_gym'), 'pg_fight_area');
  expect(ship('ch11_snowpoint_gym').lockReasonKo).toBe('챔피언이 되면 배를 탈 수 있어요');
  expect(ship('ch17_champion_cynthia').lockReasonKo).toBe('마박사 연구소에 다녀오면 배를 탈 수 있어요');
  expect(ship('pg_rowan_lab').unlocked).toBe(true);
});

test('전설 장면은 그 장소의 버튼으로 들어가고, 장면에서도 원래 출구가 모두 보인다', () => {
  const open = { pokedexSeen: ['480', '481', '482', '483', '484', '487-origin'],
    bag: { 'lunar-wing': 1, 'member-card': 1, 'azure-flute': 1, 'regi-ice-piece': 1, 'regi-steel-piece': 1, 'regi-rock-piece': 1 },
    pokedexCaught: Object.keys(db.pokedex.species).filter((k) => !['493', '487', '487-origin'].includes(k) && !(+k >= 480 && +k <= 492)) };
  const past = [...upTo('pg_rowan_lab'), 'pg_celestic_elder', 'pg_snowpoint_temple', 'pg_canalave_sailor', 'pg_cresselia', 'pg_stark_mountain', 'pg_regigigas', 'pg_cynthia_rematch'];
  for (const lead of w.leads.filter((l) => l.from)) {
    const done = past.filter((id) => id !== lead.stageId);
    if (lead.stageId === 'pg_arceus') open.pokedexCaught = Object.keys(db.pokedex.species).filter((k) => k !== '493');
    const rs = save('pg_rowan_lab', lead.from, { ...structuredClone(open), completedStages: done, stageProgress: { ...HUB } });
    if (['pg_giratina', 'pg_arceus'].includes(lead.stageId)) rs.pokedexCaught = open.pokedexCaught.filter((k) => lead.stageId === 'pg_arceus' || !k.startsWith('487'));
    const gate = story.getStageGates(db, w, rs).find((g) => g.to === lead.stageId);
    expect(gate, lead.stageId).toMatchObject({ unlocked: true, lead: true, labelKo: lead.placeKo });
    const before = story.getStageGates(db, w, rs).filter((g) => !g.lead).map((g) => g.to);
    expect(story.travelThroughGate(db, w, rs, lead.stageId).ok, lead.stageId).toBe(true);
    const exits = story.getStageGates(db, w, rs).filter((g) => g.unlocked);
    expect(exits.length, lead.stageId).toBeGreaterThan(0);
    if (w.sceneOf[lead.stageId]) expect(exits.filter((g) => !g.lead).map((g) => g.to), lead.stageId).toEqual(before);
    expect(story.travelThroughGate(db, w, rs, exits[0].to).ok, lead.stageId).toBe(true);
  }
  // Before the Champion the temple is seen, closed; afterwards it can be entered again and again.
  const temple = (rs) => story.getStageGates(db, w, rs).find((g) => g.to === 'pg_snowpoint_temple');
  expect(temple(save('ch11_snowpoint_gym'))).toMatchObject({ unlocked: false, lockReasonKo: '챔피언이 되면 열려요' });
  expect(temple(save('pg_rowan_lab', 'ch11_snowpoint_gym'))).toMatchObject({ unlocked: false, lockReasonKo: '난천과 다시 겨뤄 이기면 열려요' });
  const again = save('pg_rowan_lab', 'ch11_snowpoint_gym', { completedStages: past, stageProgress: { ...HUB } });
  expect(temple(again)).toMatchObject({ unlocked: true, cleared: true, lead: false });
  // Fight Area is across the sea: its rumour leads to the harbour, never straight over the water.
  const sea = save('pg_rowan_lab', 'ch02_jubilife', { stageProgress: { ...HUB } });
  expect(story.travelToLead(db, w, sea, 'pg_fight_area')).toMatchObject({ ok: true, to: 'ch11_snowpoint_gym' });
});

test('무쇠시티 관장을 이기면 무쇠게이트와 203번도로로 돌아가 축복시티 북쪽의 갤럭시단을 먼저 만난다', () => {
  const rs = save('ch02_oreburgh_gym');
  expect(story.getStageGates(db, w, rs).map((g) => g.labelKo)).toEqual(['무쇠게이트', '무쇠탄갱', '207번도로']);
  expect(story.getStageGates(db, w, rs).at(-1)).toMatchObject({ unlocked: false });
  expect(journeyGuide(db, rs, story.getStageProgressSummary(db, rs))).toBe('무쇠시티 서쪽 무쇠게이트를 지나 축복시티로 가세요');
  expect(story.travelThroughGate(db, w, rs, 'ch03_route_204_south').ok).toBe(false);
  expect(walk(rs, 'ch03_jubilife_galactic')).toEqual(['무쇠게이트', '203번도로', '축복시티', '축복시티 북쪽']);
  expect(walk(save('ch03_jubilife_galactic'), 'ch03_route_204_south')).toEqual(['204번도로']);
  expect(walk(save('ch03_route_204_south'), 'ch03_route_204')).toEqual(['험한 샛길', '204번도로 북쪽']);
});

test('이야기 끝까지: 어디서 끝났든, 어느 마을로 날아갔든 표시된 게이트만 따라가면 다음 장소에 닿는다', () => {
  const paths = {};
  chain.slice(0, chain.indexOf('pg_fight_area')).forEach((id, i) => {
    const next = chain[i + 1];
    if (story.getStage(db, id).type !== 'league') paths[next] = walk(save(id), next);
    if (story.getStage(db, id).type === 'league' && id !== 'ch17_champion_cynthia') return;
    for (const fly of save(id).visitedFlyIds) {
      const flown = save(id);
      flown.currentFlyId = fly;
      if (story.flyHubStage(db, w, flown).id !== next) walk(flown, next); // else: flown right to its door
      if (story.getStage(db, next).type === 'league') continue;
      // Left half-way by Fly: the way back leads to it, with its progress kept.
      const half = save(id, next, { stageProgress: { ...HUB, bossDone: false, dialogueIdx: 1 } });
      half.currentFlyId = fly;
      if (story.flyHubStage(db, w, half).id === next) continue;
      walk(half, next);
      expect(half.stageProgress.dialogueIdx, next).toBe(1);
    }
  });
  expect(paths.ch03_windworks_gate).toEqual(['205번도로', '골짜기발전소 앞']);
  expect(paths.side_floaroma_meadow).toEqual(['205번도로', '꽃향기마을', '꽃향기의 꽃밭']);
  expect(paths.ch03_valley_windworks).toEqual(['꽃향기마을', '205번도로', '골짜기발전소 앞', '골짜기발전소']);
  expect(paths.ch05_hearthome_intro).toEqual(['천관산 1층', '208번도로', '연고시티']);
  expect(paths.ch08_celestic_town).toEqual(['213번도로', '입지호수 근처', '214번도로', '장막시티', '215번도로', '210번도로', '210번도로 북쪽', '봉신마을']);
  expect(paths.ch08_celestic_ruins).toEqual(['봉신마을 유적']);
  expect(paths.ch11_route_216.slice(-2)).toEqual(['천관산 1층', '216번도로']);
  expect(paths.ch11_snowpoint_gym).toEqual(['예지호수 근처', '선단시티']);
  // Out of the Distortion World at the Sendoff Spring, home to the lab in Sandgem first, then back east.
  expect(paths.ch14_home_lab.slice(0, 2)).toEqual(['송별의 샘', '214번도로']);
  expect(paths.ch14_home_lab.at(-1)).toBe('마박사 연구소');
  expect(paths.ch15_route_222.slice(-3)).toEqual(['213번도로', '입지호수 근처', '222번도로']);
  expect(paths.pg_fight_area.slice(-2)).toEqual(['선단시티', '파이트에리어행 배 타기']);
});

test('새 도로: 앞으로 가려면 트레이너를 모두 이겨야 하고, 떠났다 와도 이긴 기록이 남는다', () => {
  const roads = db.story.stages.filter((s) => s.passage);
  expect(roads.map((s) => s.nameKo)).toEqual(['천관산 1층', '208번도로', '211번도로 서쪽', '211번도로 동쪽', '212번도로 북쪽', '212번도로 남쪽', '219번도로', '220번수로', '221번도로',
    '무쇠게이트', '험한 샛길', '골풀무제철소', '205번도로 북쪽', '206번도로', '210번도로 남쪽', '카페 산장', '210번도로 북쪽', '입지호수 근처', '레스토랑', '매니아 터널', '포켓몬저택', '포켓몬저택 뒤뜰', '예지호수 근처', '송별의 샘']);
  const names = db.story.stages.flatMap((s) => (s.trainers || []).map((t) => t.id));
  expect(new Set(names).size).toBe(names.length);
  const rs = save('ch03_floaroma_town');
  story.travelThroughGate(db, w, rs, 'rt_route_205');
  for (let i = 0; i < 3; i += 1) story.advanceStage(db, rs);
  const summary = story.getStageProgressSummary(db, rs);
  expect(summary).toMatchObject({ phase: 'wild', road: true });
  expect(journeyGuide(db, rs, summary)).toMatch(new RegExp(`^205번도로( 남쪽)?의 트레이너를 모두 이기고 동쪽 골짜기발전소 앞으로 가세요 · 트레이너 0/${summary.must.total}$`));
  expect(story.getStageGates(db, w, rs).filter((g) => g.unlocked).map((g) => g.to)).toEqual(['ch03_floaroma_town']);
  rs.stageProgress.trainerIdx = 2;
  story.travelThroughGate(db, w, rs, 'ch03_floaroma_town');
  story.travelThroughGate(db, w, rs, 'rt_route_205');
  expect(rs.stageProgress).toMatchObject({ trainerIdx: 2, dialogueIdx: 3 });
  beat(rs);
  for (let i = 0; i < 20 && !rs.completedStages.includes('rt_route_205'); i += 1) story.advanceStage(db, rs);
  expect(journeyGuide(db, rs, story.getStageProgressSummary(db, rs))).toBe('205번도로 동쪽 골짜기발전소 앞으로 가서 문을 지키는 조무래기를 이기세요');
  expect(story.getStageGates(db, w, rs).filter((g) => g.unlocked).map((g) => g.to)).toEqual(['ch03_windworks_gate', 'ch03_floaroma_town']);
});

test('멀리 가야 할 때만 공중날기를 권하고, 리그 도전 중에는 날아가서 빠져나갈 수 없다', () => {
  const rs = save('ch08_celestic_ruins');
  expect(journeyGuide(db, rs, story.getStageProgressSummary(db, rs))).toBe('타운맵에서 축복시티로 날아간 뒤 서쪽 218번도로로 가세요');
  rs.hms = [];
  expect(journeyGuide(db, rs, story.getStageProgressSummary(db, rs))).toBe('봉신마을을 지나 218번도로로 가서 바다를 건너 운하시티로 가세요');
  expect(story.travelThroughGate(db, w, rs, 'ch08_celestic_town').ok).toBe(true);
  expect(journeyGuide(db, rs, story.getStageProgressSummary(db, rs))).toBe('봉신마을 동남쪽 210번도로를 지나 218번도로로 가세요');
  const e4 = save('ch17_e4_aaron', 'ch17_e4_bertha');
  e4.currentFlyId = 'JUBILIFE_CITY';
  expect(story.travelThroughGate(db, w, e4, 'ch02_route_203').ok).toBe(false);
  expect(e4.stageId).toBe('ch17_e4_bertha');
});

test('예전 저장: 오박사 장면은 연구소로, 지나온 길은 가 본 곳으로 한 번만 옮겨진다', () => {
  const old = (stageId, dialogueIdx, completed) => normalizeRegionState({
    ...save('ch17_champion_cynthia'), storyRev: 2, stageId, stageProgress: { dialogueIdx }, completedStages: completed || upTo('ch17_champion_cynthia'),
  });
  expect(old('pg_fight_area', 3)).toMatchObject({ stageId: 'pg_rowan_lab', stageProgress: { dialogueIdx: 3 } });
  const later = old('pg_fight_area', 7);
  expect(later).toMatchObject({ stageId: 'pg_fight_area', stageProgress: { dialogueIdx: 8 } }); // the third old line, behind the six at the harbour (rev 9)
  expect(later.completedStages).toContain('pg_rowan_lab');
  const done = old('pg_fight_area', 99, [...upTo('ch17_champion_cynthia'), 'pg_fight_area']);
  expect(done.completedStages).toContain('pg_rowan_lab');
  expect(hasNationalDex(done)).toBe(true);
  expect(normalizeRegionState(done)).toMatchObject({ completedStages: done.completedStages, stageProgress: { dialogueIdx: 100 } });
  expect(story.isStageVisited(done, 'rt_route_208')).toBe(true);
  // Standing at the old Oreburgh → 204 shortcut's far end with everything behind it: nothing is closed.
  const mid = normalizeRegionState({ ...save('ch02_oreburgh_gym', 'ch03_route_204'), storyRev: 2 });
  expect(mid.stageId).toBe('ch03_route_204_south');
  expect(story.getStageGates(db, w, mid).find((g) => g.labelKo === '축복시티').unlocked).toBe(true);
});

test('스피드 모드도 한 동네씩 걸어서 다음 이야기로 간다', async () => {
  const rs = save('ch02_oreburgh_gym', 'ch02_oreburgh_gym', { stageProgressMemo: { rt_oreburgh_gate: { ...HUB } } }); // the way in went through the gate
  const res = await runSpeedMode(db, rs, { points: { balance: () => 0, spend: () => false } }, { devMode: false, world: w });
  expect(res).toMatchObject({ reason: 'budget', pointsSpent: 0, turns: 0 }); // the way is free, and the next battle waits at its end
  expect(rs.activeBattle).toBeTruthy();
  expect(rs.visitedLocations).toEqual(expect.arrayContaining(['ROUTE_203', 'JUBILIFE_CITY']));
  expect(rs.stageId).toBe('ch03_jubilife_galactic');
});

for (const [label, size] of [['pc', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]]) {
  test(`화면(${label}): 무쇠시티에서 무쇠게이트와 축복시티를 거쳐 204번도로까지 걸어가고, 날아간 마을에서도 길을 떠난다`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
    await page.addStyleTag({ url: '/v2/style.css' });
    const show = (rs) => page.evaluate(async (over) => {
      const debug = window.__pkDebug;
      const state = debug.getState();
      state.currentRegion = 'sinnoh';
      Object.assign(state.regions.sinnoh, { guideOn: true }, over);
      await debug.setState(state);
    }, rs);
    await page.evaluate(async () => {
      window.__pkFastAnim = true;
      document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
      const { mount } = await import('/v2/games/pokemon/main.mjs');
      await mount(document.querySelector('.game-host'), {
        store: { key: 'dc-game:pokemon:roads-test', set() {} }, points: { balance: () => 50, spend: () => true },
      });
    });
    const shot = async (name) => {
      if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/${name}-${label}.png` });
    };
    const gate = (id) => page.locator(`[data-pk-gate="${id}"]`);
    const place = page.locator('.pk-town-name');
    await show(save('ch02_oreburgh_gym', 'ch02_oreburgh_gym', { stageProgressMemo: { rt_oreburgh_gate: { ...HUB } } }));
    await expect(gate('ch02_route_203')).toHaveCount(0);
    await expect(gate('rt_oreburgh_gate')).toHaveAccessibleName(/다음 목적지/);
    await expect(gate('ch05_route_206_207')).toBeDisabled();
    await shot('roads-oreburgh');
    await gate('rt_oreburgh_gate').click();
    await expect(place).toHaveText('무쇠게이트');
    await gate('ch02_route_203').click();
    await expect(place).toHaveText('203번도로');
    await gate('ch02_jubilife').click();
    await expect(place).toHaveText('축복시티');
    await expect(gate('ch03_route_204_south')).toHaveCount(0);
    await expect(gate('ch03_jubilife_galactic')).toHaveAccessibleName(/다음 목적지/);
    await shot('roads-jubilife');
    await gate('ch03_jubilife_galactic').click();
    await expect.poll(() => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh.stageId)).toBe('ch03_jubilife_galactic');
    await show(save('ch03_jubilife_galactic'));
    await gate('ch03_route_204_south').click();
    await expect.poll(() => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh.stageId)).toBe('ch03_route_204_south');

    // Mt. Coronet 1F: the crossroads of four roads.
    await show(save('ch05_route_206_207', 'rt_mt_coronet_1f', { stageProgress: { dialogueIdx: 7 } }));
    await expect(place).toHaveText('천관산 1층');
    await expect(gate('rt_route_208')).toHaveAccessibleName(/다음 목적지/);
    await expect(gate('rt_route_211_east')).toBeDisabled();
    await shot('roads-coronet');
    await gate('rt_route_208').click();
    await shot('roads-208-intro');

    // Flown to a town: its own roads lead on, and the place left behind stays reachable.
    await show(save('ch08_celestic_ruins', 'ch08_celestic_ruins', { currentFlyId: 'JUBILIFE_CITY' }));
    await expect(place).toHaveText('축복시티');
    await expect(page.locator('[data-pk-action="next"]')).toHaveCount(0);
    await expect(gate('ch09_route_218_canalave')).toHaveAccessibleName(/다음 목적지/);
    await shot('roads-flown');
    await gate('ch09_route_218_canalave').click();
    await expect.poll(() => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh.stageId)).toBe('ch09_route_218_canalave');

    // After the Champion: the lab, then the ship at Snowpoint.
    await show(save('pg_rowan_lab', 'ch11_snowpoint_gym', { completedStages: [...upTo('pg_rowan_lab'), 'pg_cynthia_rematch'], stageProgressMemo: { rt_acuity_lakefront: { ...HUB } } }));
    await expect(gate('pg_fight_area')).toBeEnabled();
    for (const id of ['rt_acuity_lakefront', 'pg_snowpoint_temple']) await expect(gate(id)).toBeEnabled();
    await expect(page.locator('.pk-dialogue, .pk-town-scene').first()).toContainText('「선단신전」');
    await shot('roads-snowpoint');
    // Lake Acuity: by the lakefront, into its cave, and back down to Route 217.
    await gate('rt_acuity_lakefront').click();
    await expect(place).toHaveText('예지호수 근처');
    await shot('roads-acuity-front');
    await gate('ch11_lake_acuity').click();
    await expect(gate('pg_uxie')).toContainText('호수 동굴');
    await shot('roads-acuity');
    await gate('rt_acuity_lakefront').click();
    await expect(gate('ch11_lake_acuity')).toBeEnabled();
    await gate('ch11_route_216_217').click();
    await expect.poll(() => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh.stageId)).toBe('ch11_route_216_217');
    await expect(gate('rt_acuity_lakefront')).toBeEnabled();

    // A town with a rumour can still be flown to from the map; its exits are all there.
    const openMap = () => openFromMenu(page, 'map');
    const zone = page.locator('[data-pk-modal="town-map"] [data-pk-map-zone="SNOWPOINT_CITY"]');
    await show(save('pg_rowan_lab', 'ch02_jubilife', { completedStages: [...upTo('pg_rowan_lab'), 'pg_cynthia_rematch'], stageProgress: { ...HUB }, visitedFlyIds: ['JUBILIFE_CITY', 'SNOWPOINT_CITY'] }));
    await openMap();
    await zone.locator('.pk-tmap-mark').click();
    await expect(page.locator('[data-pk-destination="pg_snowpoint_temple"]')).toBeVisible();
    await expect(page.locator('[data-pk-destination="stay"]')).toHaveText('선단시티로 공중날기');
    await shot('roads-rumour-choice');
    await page.locator('[data-pk-destination="stay"]').click();
    await expect(place).toHaveText('선단시티');
    for (const id of ['rt_acuity_lakefront', 'pg_snowpoint_temple', 'pg_fight_area']) await expect(gate(id)).toBeEnabled();
    await expect(page.locator('[data-pk-modal]')).toHaveCount(0);
    await gate('rt_acuity_lakefront').click();
    await expect.poll(() => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh.stageId)).toBe('rt_acuity_lakefront');
    await show(save('pg_rowan_lab', 'ch11_snowpoint_gym', { completedStages: [...upTo('pg_rowan_lab'), 'pg_cynthia_rematch'] }));
    await gate('pg_fight_area').click();
    await expect.poll(() => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh.stageId)).toBe('pg_fight_area');
  });
}
