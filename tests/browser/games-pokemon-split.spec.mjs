/** 이름이 다른 장소는 저마다 제 자리다: 209번도로와 로스트타워처럼 한데 묶여 있던 곳을 나눈 뒤(rev 13)의 자리·저장·부적. */
import { test, expect } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import { STORY_REV, createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { createBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import { journeyGuide } from '../../public/v2/games/pokemon/engine/guide.mjs';
import * as P from '../../public/v2/games/pokemon/engine/people.mjs';

const json = (name) => JSON.parse(readFileSync(new URL(`../../public/v2/games/pokemon/data/${name}.json`, import.meta.url)));
const db = { pokedex: json('pokedex'), moves: json('moves'), abilities: json('abilities'), items: json('items'), rules: json('rules'), story: json('sinnoh_story') };
const w = db.world = json('sinnoh_world');
const stage = (id) => story.getStage(db, id);
const chain = [];
for (let s = db.story.stages[0]; s; s = stage(s.nextStageId)) chain.push(s.id);
const NEW = ['ch03_route_204_south', 'ch06_solaceon_ruins', 'ch07_route_214', 'ch11_route_216']; // the halves of rev 13 on the way of the story
const before = (id) => chain.slice(0, chain.indexOf(id));
const now = (rs) => story.getStageProgressSummary(db, rs);
const copy = (x) => JSON.parse(JSON.stringify(x));
const HUB = { dialogueIdx: 100, afterDialogueIdx: 100, trainerIdx: 100, bossDone: true, rivalDone: true, wildBossDone: true, rewardClaimed: true, wildWins: 9, wildSteps: 0 };

/** Every way of the story up to `next` behind it; stands in `id`. */
function save(next, id, extra = {}) {
  const done = before(next);
  const got = (key) => done.map((x) => stage(x)[key]).filter(Boolean);
  return Object.assign(createEmptyRegionState('sinnoh'), {
    started: true, starterSlug: 'turtwig', starterKey: '387', playerName: '빛나', party: [createMon(db, '387', 80)], completedStages: done, stageId: id,
    stageProgress: done.includes(id) ? { ...HUB } : { dialogueIdx: 0, trainerIdx: 0, afterDialogueIdx: 0, wildSteps: 0 }, hms: got('unlockHm'),
    badges: got('unlockBadge').map((n) => db.rules.badges[n - 1].id), visitedFlyIds: ['TWINLEAF_TOWN', ...got('unlockFly')], ...extra,
  });
}

/* ------------------------------------------------ ① 자리 */

/** 장소: [이야기 트레이너, 길에서 만나는 트레이너, 떨어진 도구 수, 숨은 도구 수, 걸어서 만나는 종] */
const PLACES = {
  ch02_route_203: ['youngster_michael youngster_dallas lass_kaitlin youngster_sebastian lass_madeline', '', 3, 0, '41 63 204 270 273 396 399 401 403'],
  rt_oreburgh_gate: ['', 'camper_curtis picnicker_diana veteran_grant', 5, 0, '41 42 54 74'],
  ch02_oreburgh_mine: ['worker_colin worker_mason', '', 3, 0, '41 74 95'],
  ch03_route_204_south: ['lass_samantha youngster_tyler lass_sarah', '', 3, 0, '10 13 41 204 265 270 273 396 399 401 403 406'],
  rt_ravaged_path: ['', '', 4, 0, '41 54'],
  ch03_route_204: ['bug_catcher_brandon aroma_lady_taylor', 'twins_liv_and_liz', 2, 0, '10 13 41 204 265 270 273 396 399 401 403 406'],
  rt_route_205: ['hiker_daniel aroma_lady_elizabeth picnicker_siena battle_girl_kelsey', 'camper_jacob hiker_nicholas picnicker_karina camper_zackary', 4, 1, '399 417 418 422'],
  rt_route_205_north: ['', 'fisherman_joseph fisherman_andrew fisherman_zachary', 1, 1, '163 265 266 267 268 269 270 399 401 406'],
  rt_fuego_ironworks: ['', 'worker_dillan worker_holden worker_conrad', 8, 4, '81 126 419 423'],
  rt_route_206: ['', 'hiker_theodore', 3, 2, '41 66 74 77 207 402 434'],
  ch05_route_206_207: ['hiker_kevin hiker_justin picnicker_lauren', 'camper_anthony youngster_austin battle_girl_helen', 5, 5, '41 66 74 77 401'],
  ch06_route_209: ['poke_kid_danielle breeder_albert breeder_jennifer', 'cowgirl_shelley jogger_richard jogger_raul twins_emma_and_lil young_couple_ty_and_sue', 6, 4, '37 41 113 280 315 355 397 400'],
  side_lost_tower: ['youngster_oliver pokefan_leonard roughneck_kirby pokefan_rebekah young_couple_mike_and_nat belle_and_pa_beth_and_bob', '', 2, 2, '41 42 92 355'],
  ch06_solaceon_ruins: ['ruin_maniac_karl', '', 3, 3, '201'],
  rt_route_210: ['', 'ninja_boy_fabian ninja_boy_brennan twins_teri_and_tia ninja_boy_bruce jogger_wyatt breeder_kahlil breeder_amber belle_and_pa_ava_and_matt rancher_marco collector_fernando collector_edwin waitress_kati', 4, 5, '74 77 113 123 163 164 204 273 274 315 397'],
  rt_route_210_north: ['', 'ace_trainer_ernest ace_trainer_alyssa ninja_boy_joel ninja_boy_nathan ninja_boy_davido dragon_tamer_patrick bird_keeper_brianna double_team_zac_and_jen veteran_brian black_belt_adam', 5, 2, '66 67 123 163 164 307 333 335 336 400'],
  ch06_route_210_215: ['black_belt_nathaniel ruin_maniac_calvin black_belt_gregory jogger_craig jogger_scott ace_trainer_dennis', 'black_belt_derek ace_trainer_maya', 5, 3, '63 64 108 123 183 397'],
  ch07_route_214: ['ruin_maniac_bryan collector_douglas psychic_mitchell ruin_maniac_ronald', 'pi_carlos collector_brady collector_jamal beauty_devon psychic_abigail', 5, 3, '37 41 74 75 111 228'],
  rt_maniac_tunnel: ['', '', 1, 0, '74 201 449'],
  rt_valor_lakefront: ['', 'artist_ismael rich_boy_roman gentleman_leonardo collector_eugene school_kid_esteban veteran_emanuel cameraman_darryl pi_kendrick scientist_emilio', 3, 4, '203 228 397 400 402'],
  ch07_route_214_213: ['fisherman_kenneth swimmer_sheltin', 'swimmer_evan swimmer_mary swimmer_haley tuber_jared tuber_chelsea beauty_cyndy sailor_paul', 7, 13, '278 418 422 441'],
  rt_pokemon_mansion: ['', 'maid_belinda maid_sophie maid_emily maid_elena maid_clare rich_boy_liam lady_celeste', 2, 1, '25 35 39 52 113 132 133 172 173 174 183 298 311 312 315 351 397 402 438 439 440'],
  ch11_route_216: ['skier_bradley skier_kaitlyn ace_trainer_blake', 'ace_trainer_laura black_belt_philip ace_trainer_garrett ace_trainer_maria skier_edward skier_andrea', 6, 1, '41 75 215 217 307 361 459'],
  ch11_route_216_217: ['skier_bjorn black_belt_luke ace_trainer_dalton', 'skier_shawn skier_lexie skier_madison ninja_boy_matthew ninja_boy_ethan ace_trainer_olivia', 4, 10, '215 217 220 361 459'],
  rt_acuity_lakefront: ['', '', 2, 0, '215 217 220 361 459'],
  rt_sendoff_spring: ['', '', 0, 0, '42 75 337 338 356 397 400 433'],
};

test('나눈 장소마다 제 트레이너·도구·야생이 있고, 나누면서 없어지거나 둘이 된 것이 없다', () => {
  const WATER = ['surf', 'old', 'good', 'super'];
  const ids = (list) => (list || []).map((t) => t.id);
  const words = (text) => text.split(' ').filter(Boolean);
  for (const [id, [mine, met, lying, hidden, wild]] of Object.entries(PLACES)) {
    const s = stage(id);
    // Who holds the way and who is met by choice may change; that they stand here and nowhere else may not.
    expect([...ids(s.trainers), ...ids(s.extraTrainers)].sort(), id).toEqual([...words(mine), ...words(met)].sort());
    expect([w.routeItems[id]?.field.length || 0, w.routeItems[id]?.hidden.length || 0], id).toEqual([lying, hidden]);
    expect([...new Set((s.encounters?.pool || []).filter((e) => !WATER.includes(e.spot)).map((e) => e.key))].sort((a, b) => a - b).join(' '), id).toBe(wild);
    expect(w.stageToMapId[id] && s.nameKo && s.locationKo, id).toBeTruthy();
  }
  // Two places never share a name on the signpost, and each has a way out that comes back in.
  const names = Object.keys(PLACES).map((id) => stage(id).locationKo);
  expect(new Set(names).size).toBe(names.length);
  for (const id of Object.keys(PLACES)) for (const g of w.gates[id].filter((x) => !x.after && !x.until)) {
    expect(w.gates[g.to].some((x) => x.to === id || w.sceneOf[x.to] === id), `${id} ↔ ${g.to}`).toBe(true);
  }
  // The whole of Sinnoh, counted before the split: the very same people with the very same teams, items, soils and gifts.
  const print = (list) => createHash('sha256').update([...list].sort().join('\n')).digest('hex').slice(0, 16);
  const all = [...db.story.stages, ...w.towns].flatMap((p) => [...(p.trainers || []), ...(p.extraTrainers || [])]);
  expect([all.length, print(all.map((t) => `${t.id} ${t.party.map((p) => `${p.key}@${p.level}`).join(',')}`))]).toEqual([461, 'ddaf49c2b7d3dee3']);
  const items = Object.values(w.routeItems).flatMap((r) => [...r.field, ...r.hidden]);
  expect([items.length, print(items.map((e) => `${e.id} ${e.item} ${e.qty}`))]).toEqual([559, '423e74f1cdaa1c13']);
  expect(new Set(items.map((e) => e.id)).size).toBe(559);
  expect(print(w.berryFields.flatMap((f) => f.soils.map((s) => s.join())))).toBe('cfaba14829617a90');
  expect([w.people.length, print(w.people.map((p) => p.id))]).toEqual([53, '0fec94514187a617']);
  expect(print(db.story.stages.flatMap((s) => [s.unlockHm && `hm ${s.unlockHm}`, s.unlockFly && `fly ${s.unlockFly}`, ...(s.rewardItems || []).map((i) => `${i.slug} ${i.qty}`)]).filter(Boolean))).toBe('c94cb89b7d35ed1d');
});

/* ------------------------------------------------ ② 로스트타워 */

const [ROAD, TOWER] = ['ch06_route_209', 'side_lost_tower'];
const GRANNIES = ['tower_spell', 'tower_cleanse'];
const seen = (rs, at) => P.peopleAt(db, rs, at).map((p) => p.id);

test('로스트타워: 여섯 명을 이기고 꼭대기까지 올라야 두 할머니를 만나고, 안개제거가 있어야 부적을 받는다', () => {
  const rs = save('ch06_solaceon_town', ROAD);
  expect(rs.hms).not.toContain('defog');
  for (const id of GRANNIES) expect(P.peopleAt(db, rs, ROAD).map((p) => p.id), id).not.toContain(id);
  expect(story.getStageGates(db, w, rs).find((g) => g.to === TOWER)).toMatchObject({ labelKo: '로스트타워', unlocked: true, isStoryNext: false });
  expect(story.travelThroughGate(db, w, rs, TOWER).ok).toBe(true);
  // Nobody has to climb: the way out is open on every floor, and what was won stays won.
  let fights = 0;
  for (let i = 0; i < 99 && !rs.completedStages.includes(TOWER); i += 1) {
    expect(seen(rs, TOWER), `${fights}명`).toEqual([]);
    expect(story.getStageGates(db, w, rs).find((g) => g.to === ROAD).unlocked).toBe(true);
    if (now(rs).phase === 'trainer') {
      fights += 1;
      if (fights === 4) {
        expect(story.travelThroughGate(db, w, rs, ROAD).ok).toBe(true);
        expect(seen(rs, ROAD).filter((id) => GRANNIES.includes(id))).toEqual([]);
        expect(story.travelThroughGate(db, w, rs, TOWER).ok).toBe(true);
        expect(now(rs)).toMatchObject({ phase: 'trainer', trainerIdx: 3 });
      }
    }
    expect(story.advanceStage(db, rs, now(rs).phase === 'wild' ? 'trainer' : null, { world: w }).ok).toBe(true);
  }
  expect(fights).toBeGreaterThanOrEqual(6);
  expect(rs.completedStages).toContain(TOWER);
  expect(seen(rs, TOWER)).toEqual(GRANNIES);
  // At the top without Defog they only wait; once it is there each charm is given once.
  for (const id of GRANNIES) {
    const granny = w.people.find((p) => p.id === id);
    expect(P.personState(rs, granny), id).toBe('wait');
    expect(P.meetGiver(rs, granny), id).toMatchObject({ ok: false, items: [], lineKo: granny.waitKo });
  }
  expect([rs.bag['spell-tag'], rs.bag['cleanse-tag']]).toEqual([undefined, undefined]);
  rs.hms.push('defog');
  for (const [id, slug] of [['tower_spell', 'spell-tag'], ['tower_cleanse', 'cleanse-tag']]) {
    const granny = w.people.find((p) => p.id === id);
    expect(P.meetGiver(rs, granny), id).toMatchObject({ ok: true, items: [{ slug, qty: 1 }] });
    expect(P.meetGiver(rs, granny).ok, id).toBe(false);
    expect(rs.bag[slug]).toBe(1);
  }
});

test('로스트타워의 옛 저장: 이긴 사람과는 다시 싸우지 않고, 받은 부적은 그대로다', () => {
  const people = stage(TOWER).trainers.map((t) => t.id);
  const old = (won, done, k = 100) => normalizeRegionState({ ...save('ch15_route_222', ROAD), storyRev: 12, completedStages: before('ch15_route_222').filter((id) => !NEW.includes(id) && (k > 5 || id !== ROAD)),
    stageProgress: { ...HUB, trainerIdx: k }, trainerWins: Object.fromEntries(won.map((id) => [id, 1])), people: { done } });
  // The two who stood in the story of Route 209 are beaten with it; the other four count by name.
  const fresh = old([], []);
  expect(fresh.completedStages).not.toContain(TOWER);
  expect(seen(fresh, TOWER)).toEqual([]);
  expect(fresh.trainerWins).toMatchObject({ [people[0]]: 0, [people[1]]: 0 });
  for (const won of [[], [people[3]], [people[2], people[5]], people.slice(2, 5)]) {
    const rs = old(won, []);
    expect(story.travelThroughGate(db, w, rs, TOWER).ok).toBe(true);
    const met = [];
    for (let i = 0; i < 99 && !rs.completedStages.includes(TOWER); i += 1) {
      expect(seen(rs, TOWER)).toEqual([]);
      if (now(rs).phase === 'trainer') met.push(people[rs.stageProgress.trainerIdx]);
      story.advanceStage(db, rs, now(rs).phase === 'wild' ? 'trainer' : null, { world: w });
    }
    expect([...new Set(met)], won.join()).toEqual(people.slice(2).filter((id) => !won.includes(id)));
    expect(seen(rs, TOWER)).toEqual(GRANNIES);
  }
  expect(old(people.slice(2), []).completedStages).toContain(TOWER); // all six beaten: the top was reached
  const given = old([], GRANNIES);
  expect(given.completedStages).toContain(TOWER);
  for (const id of GRANNIES) expect(P.meetGiver(given, w.people.find((p) => p.id === id)), id).toMatchObject({ ok: false, items: [] });
});

/* ------------------------------------------------ ③ 저장 옮기기 */

/** 나누기 전: [처음 말, 마지막 말, 이야기 트레이너 차례대로] */
const OLD = {
  ch02_route_203: [0, 1, 'youngster_michael youngster_dallas lass_kaitlin youngster_sebastian lass_madeline'],
  ch02_oreburgh_mine: [6, 4, 'worker_colin worker_mason picnicker_diana'],
  ch03_route_204: [4, 1, 'lass_samantha youngster_tyler lass_sarah bug_catcher_brandon aroma_lady_taylor'],
  rt_route_205: [3, 1, 'hiker_daniel aroma_lady_elizabeth picnicker_siena battle_girl_kelsey fisherman_joseph'],
  ch05_route_206_207: [1, 4, 'hiker_kevin hiker_justin picnicker_lauren'],
  ch06_route_209: [4, 2, 'poke_kid_danielle breeder_albert breeder_jennifer youngster_oliver pokefan_leonard'],
  ch06_solaceon_town: [10, 0, ''],
  ch06_route_210_215: [8, 5, 'black_belt_nathaniel ruin_maniac_calvin black_belt_gregory jogger_craig jogger_scott ace_trainer_dennis'],
  ch07_route_214_213: [4, 3, 'ruin_maniac_bryan collector_douglas psychic_mitchell ruin_maniac_ronald fisherman_kenneth swimmer_sheltin'],
  ch11_route_216_217: [5, 4, 'skier_bradley skier_kaitlyn ace_trainer_blake skier_bjorn black_belt_luke ace_trainer_dalton'],
};
const crew = (id) => OLD[id][2].split(' ').filter(Boolean);
/** A save of rev 12 standing in `id`, still whole. */
const whole = (id, progress, extra = {}) => ({ ...save(id, id), storyRev: 12, completedStages: before(id).filter((x) => !NEW.includes(x)),
  stageProgress: { dialogueIdx: 0, trainerIdx: 0, afterDialogueIdx: 0, wildSteps: 9, wildNeed: 0, wildWins: 0, rivalDone: Boolean(progress.trainerIdx || progress.afterDialogueIdx), bossDone: false, ...progress }, ...extra });
/** Is this trainer behind the player: by name, or by the count of the place they stand in? */
const beaten = (rs, id) => rs.trainerWins[id] != null || db.story.stages.some((s) => {
  const i = (s.trainers || []).findIndex((t) => t.id === id);
  const at = rs.stageId === s.id ? rs.stageProgress : rs.stageProgressMemo[s.id];
  return i >= 0 && (rs.completedStages.includes(s.id) || (at?.trainerIdx || 0) > i);
});
/** Plays on until `goal` is done; returns the story trainers fought on the way. */
function playOn(rs, goal, name) {
  const fought = [];
  for (let i = 0; i < 900 && !rs.completedStages.includes(goal); i += 1) {
    const s = now(rs);
    const through = rs.completedStages.includes(rs.stageId) || (story.isWayThrough(db, rs, s.stage) && s.phase !== 'dialogue');
    if (through) {
      const next = story.getStageGates(db, w, rs).find((g) => g.isStoryNext);
      expect(next?.unlocked, `${name}: ${rs.stageId} → ${next?.to} ${next?.lockReasonKo}`).toBe(true);
      expect(story.travelThroughGate(db, w, rs, next.to).ok, name).toBe(true);
    } else if (s.phase === 'visit') story.enterVisit(db, rs);
    else if (!story.answerStoryAsk(db, rs, '').ok) {
      if (s.phase === 'trainer') fought.push(s.stage.trainers[rs.stageProgress.trainerIdx].id);
      expect(story.advanceStage(db, rs, null, { world: w }).ok, `${name}: ${rs.stageId} ${s.phase}`).toBe(true);
    }
  }
  expect(rs.completedStages, name).toContain(goal);
  return fought;
}

test('옛 저장: 나눈 곳 어디까지 갔든 이긴 만큼 이어지고, 아무도 두 번 싸우지 않으며 갇히지 않는다', () => {
  test.setTimeout(180000);
  let count = 0;
  for (const [id, [D, A]] of Object.entries(OLD)) {
    const T = crew(id);
    const cases = [];
    for (let d = 0; d <= D; d += 1) cases.push({ dialogueIdx: d });
    for (let k = 1; k <= T.length; k += 1) cases.push({ dialogueIdx: 100, trainerIdx: k });
    for (let a = 1; a < A; a += 1) cases.push({ dialogueIdx: 100, trainerIdx: T.length, afterDialogueIdx: a });
    if (id === 'ch06_solaceon_town') for (let d = 3; d < D; d += 1) cases.push({ dialogueIdx: d, enteredAt: 3 });
    const goal = chain[chain.indexOf(id) + 2];
    for (const p of cases) for (const here of [true, false]) {
      const name = `${id} ${JSON.stringify(p)} ${here ? '서 있음' : '다른 곳에 있음'}`;
      const raw = whole(id, p);
      if (!here) Object.assign(raw, { stageId: 'ch01_sandgem_lab', stageProgressMemo: { [id]: raw.stageProgress }, stageProgress: { ...HUB }, visitedFlyIds: [...raw.visitedFlyIds, 'SANDGEM_TOWN'] });
      const rs = normalizeRegionState(copy(raw));
      count += 1;
      expect(rs.storyRev, name).toBe(STORY_REV);
      expect(copy(normalizeRegionState(copy(rs))), name).toEqual(copy(rs));
      expect(story.getStageGates(db, w, rs).some((g) => g.unlocked), name).toBe(true);
      const had = T.slice(0, p.trainerIdx || 0);
      expect(T.filter((t) => beaten(rs, t)), name).toEqual(had);
      expect(rs.party.length === 1 && rs.money === raw.money, name).toBe(true);
      const fought = playOn(rs, goal, name);
      expect(fought.filter((t) => had.includes(t)), name).toEqual([]);
      expect(new Set(fought).size, name).toBe(fought.length);
      expect(new Set(rs.hms).size, name).toBe(rs.hms.length);
      if (chain.indexOf(id) >= chain.indexOf('ch06_solaceon_town')) expect(rs.hms, name).toContain('defog');
    }
  }
  expect(count).toBeGreaterThan(150);
});

test('옛 저장: 지나온 묶음은 양쪽 다 지나온 곳이 되고, 어디에 서 있든 나갈 문이 있다', () => {
  // [지나온 옛 장소, 완료가 되는 곳, 가 본 곳이 되는 곳]
  for (const [id, done, been] of [['ch02_route_203', [], ['rt_oreburgh_gate']], ['ch03_route_204', ['ch03_route_204_south'], ['rt_ravaged_path']], ['ch05_route_206_207', [], ['rt_route_206']],
    ['ch06_solaceon_town', ['ch06_solaceon_ruins'], []], ['ch06_route_210_215', [], ['rt_route_210']], ['ch08_celestic_town', [], ['rt_route_210', 'rt_route_210_north']],
    ['ch07_route_214_213', ['ch07_route_214'], ['rt_valor_lakefront']], ['ch11_route_216_217', ['ch11_route_216'], ['rt_acuity_lakefront']]]) {
    const next = chain[chain.indexOf(id) + 1 + (NEW.includes(chain[chain.indexOf(id) + 1]) ? 1 : 0)];
    const rs = normalizeRegionState({ ...save(next, id), storyRev: 12, completedStages: before(next).filter((x) => !NEW.includes(x)) });
    expect(rs.completedStages, id).toEqual(expect.arrayContaining(done));
    for (const x of been) expect(story.isStageVisited(rs, x), `${id}: ${x}`).toBe(true);
    if (id === 'ch06_solaceon_town') expect(rs.hms.filter((x) => x === 'defog')).toHaveLength(1);
  }
  const over = 'pg_rowan_lab';
  for (const s of db.story.stages.filter((x) => !x.postgame && x.type !== 'league' && ![...NEW, ...Object.keys(PLACES).filter((id) => id.startsWith('rt_') && id !== 'rt_route_205')].includes(x.id))) {
    const rs = normalizeRegionState({ ...save(over, s.id, { championCleared: true, stageProgress: { ...HUB } }), storyRev: 12, completedStages: before(over).filter((x) => !NEW.includes(x)) });
    expect(rs.stageId, s.id).toBe(s.id);
    expect(story.getStageGates(db, w, rs).some((g) => g.unlocked), s.id).toBe(true);
    expect(rs.completedStages, s.id).toEqual(expect.arrayContaining(NEW));
  }
});

test('옛 저장: 하던 배틀은 같은 상대와 새 자리에서 이어지고, 이기면 그 사람이 이긴 사람이 된다', () => {
  for (const id of Object.keys(OLD)) crew(id).forEach((who, k) => {
    const trainer = [...db.story.stages].flatMap((s) => [...(s.trainers || []), ...(s.extraTrainers || [])]).find((t) => t.id === who);
    const raw = whole(id, { dialogueIdx: 100, trainerIdx: k, rivalDone: true });
    createBattle(db, { kind: 'trainer', regionState: raw, enemyTrainer: trainer, trainerIdx: k, stageId: id });
    const rs = normalizeRegionState(copy(raw));
    const b = rs.activeBattle;
    expect(b?.enemyTrainer.id, `${id} ${who}`).toBe(who);
    expect(b.stageId, who).toBe(rs.stageId);
    const s = stage(rs.stageId);
    if (b.meet) expect([b.meet.id, b.trainerIdx], who).toEqual([who, null]); // moved to another place: the battle on screen goes on by name
    else expect(s.trainers[b.trainerIdx].id, who).toBe(who);
    rs.activeBattle = null;
    if (!b.meet) rs.stageProgress.lastBattle = { kind: 'trainer', outcome: 'win', stageId: b.stageId, trainerIdx: b.trainerIdx };
    expect(story.settleBattleWin(db, rs, b, { world: w }).ok, who).toBe(true);
    expect(beaten(rs, who), who).toBe(true);
  });
});

/* ------------------------------------------------ 화면 */

for (const [width, height] of [[1280, 800], [390, 664]]) {
  test(`화면: 209번도로에서 로스트타워로 들어가고, 나눈 곳마다 이름과 나가는 단추가 제대로 보인다 (${width})`, async ({ page }) => {
    test.setTimeout(120000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.setViewportSize({ width, height });
    await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
    await page.addStyleTag({ url: '/v2/style.css' });
    await page.evaluate(async () => {
      window.__pkFastAnim = true;
      document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
      const { mount } = await import('/v2/games/pokemon/main.mjs');
      await mount(document.querySelector('.game-host'), { store: { key: 'dc-game:pokemon:split-test', set() {} }, points: { balance: () => 50, spend: () => true } });
    });
    const show = (rs) => page.evaluate(async (over) => {
      const state = window.__pkDebug.getState();
      state.currentRegion = 'sinnoh';
      Object.assign(state.regions.sinnoh, over);
      await window.__pkDebug.setState(state);
    }, rs);
    const region = () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
    const place = page.locator('.pk-town-name');
    const gate = (id) => page.locator(`[data-pk-gate="${id}"]`);
    const people = page.locator('[data-pk-facility="people"], [data-pk-hub-holds~="people"]');
    const shot = async (name) => { if (process.env.PK_SHOTS_DIR) { await page.waitForTimeout(300); await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/split-${name}-${width}.png` }); } };
    const read = Object.fromEntries(Object.keys(PLACES).map((id) => [id, { dialogueIdx: 100, trainerIdx: 0, wildSteps: 9 }]));

    await show(save('ch06_route_210_215', ROAD, { stageProgressMemo: { ...read, [ROAD]: undefined } }));
    await expect(place).toHaveText('209번도로');
    await expect(people).toHaveCount(0);
    await shot('209');
    await gate(TOWER).click();
    await expect.poll(async () => (await region()).stageId).toBe(TOWER);
    await expect(page.locator('.pk-header')).toContainText('로스트타워');
    await expect(people).toHaveCount(0);
    await expect(gate(ROAD)).toBeEnabled();
    await shot('tower');
    await show(save('ch06_route_210_215', TOWER, { completedStages: [...before('ch06_route_210_215'), TOWER], stageProgress: { ...HUB } }));
    await expect(people).toBeVisible();
    await people.first().click();
    for (const id of GRANNIES) await expect(page.locator(`[data-pk-destination="${id}"]`)).toBeVisible();
    await shot('tower-top');
    await page.keyboard.press('Escape');

    // The end of the story behind them, every place shows its own name and all its ways out inside the screen.
    for (const id of Object.keys(PLACES)) {
      await show(save('pg_rowan_lab', id, { championCleared: true, stageProgress: { ...HUB }, stageProgressMemo: { ...read, [id]: undefined } }));
      await expect(place, id).toHaveText(stage(id).locationKo);
      for (const g of w.gates[id].filter((x) => !x.hidden && !x.until && !x.after)) await expect(gate(g.to), `${id} → ${g.to}`).toBeVisible();
      const cut = await page.evaluate(() => [...document.querySelectorAll('.pk-controls-slot button')].filter((b) => {
        const r = b.getBoundingClientRect();
        return r.width && (r.left < 0 || r.right > innerWidth + 1 || b.scrollWidth > b.clientWidth + 1);
      }).map((b) => b.textContent));
      expect(cut, id).toEqual([]);
      await shot(`x-${id}`);
    }
    expect(errors).toEqual([]);
  });
}

test('새로 시작한 저장은 지금 판의 번호로 적힌다: regions.json의 storyRev가 옮기기와 같아야 다음에 열 때 다시 옮겨지지 않는다', () => {
  expect(json('regions').find((r) => r.id === 'sinnoh').storyRev).toBe(STORY_REV);
});

test('안내는 방향을 한 번만 말한다: `210번도로 남쪽`에서 동쪽은 `210번도로 동쪽 215번도로`', () => {
  for (const s of db.story.stages) {
    const rs = save('ch17_e4_aaron', s.id);
    const said = journeyGuide(db, rs, now(rs));
    expect(said, s.id).not.toMatch(/[동서남북]쪽 [동서남북]{1,2}쪽/);
  }
});
