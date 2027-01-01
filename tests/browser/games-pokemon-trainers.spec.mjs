/** Trainers met by choice, the Vs. Seeker and the League taken on again. `PT` at the end: everyone who stands in Platinum, id → team. */
import { test, expect } from '@playwright/test';
import { winBattle } from './games-kit.mjs';
import { existsSync, readFileSync } from 'node:fs';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import * as T from '../../public/v2/games/pokemon/engine/trainers.mjs';
import { nextMeeting } from '../../public/v2/games/pokemon/engine/adventure.mjs';
import { createBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import { setClockHour } from '../../public/v2/games/pokemon/engine/clock.mjs';
import { journeyGuide } from '../../public/v2/games/pokemon/engine/guide.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { runSpeedMode } from '../../public/v2/games/pokemon/engine/speed.mjs';
import {
  createEmptyRegionState, createEmptySave, disableDevMode, enableDevMode, normalizeRegionState,
} from '../../public/v2/games/pokemon/engine/state.mjs';

/** Opens a place of the board: a button of its own, or an entry of the group that holds it (`마을 시설`, `야외 활동`). */
async function openPlace(page, id) {
  const button = page.locator(`[data-pk-facility="${id}"], [data-pk-hub-holds~="${id}"]`).first();
  await button.click();
  if (await button.getAttribute('data-pk-hub-group')) await page.locator(`.pk-hub-menu [data-pk-facility="${id}"]`).click();
}

const ROOT = new URL('../../public/v2/games/pokemon/', import.meta.url);
const json = (name) => JSON.parse(readFileSync(new URL(`data/${name}.json`, ROOT)));
const db = {
  pokedex: json('pokedex'), moves: json('moves'), abilities: json('abilities'), items: json('items'), rules: json('rules'),
  story: json('sinnoh_story'), world: json('sinnoh_world'), rematches: json('sinnoh_rematches'),
};
Object.setPrototypeOf(db.pokedex.species, db.pokedex.trainerSpecies);
const PT = Object.fromEntries(ptTrainers().map((line) => line.split(': ')));
const stage = (id) => story.getStage(db, id);
const places = [...db.story.stages, ...db.world.towns].filter((p) => p.extraTrainers);
const extras = places.flatMap((p) => p.extraTrainers.map((t) => ({ t, p })));
const extra = (id) => extras.find(({ t }) => t.id === id).t;
const teamOf = (t) => t.party.map((p) => `${p.key.replace(/^413-.+/, '413')}@${p.level}`).join(' '); // 도롱마담의 도롱이는 looks 검사가 본다
const HUB = { dialogueIdx: 100, trainerIdx: 100, afterDialogueIdx: 100, wildSteps: 100, bossDone: true, rivalDone: true, wildBossDone: true, rewardClaimed: true };
const chain = [];
for (let s = db.story.stages[0]; s; s = stage(s.nextStageId)) chain.push(s.id);
const before = (id) => chain.slice(0, chain.indexOf(id));
const LEAGUE = T.LEAGUE_ROOMS.at(-1);
const THURSDAY = new Date(2026, 11, 24, 12).getTime();
const DAY = 86400000;

/** Stands in the cleared place `id`, its own trainers beaten. */
function save(id, extraState = {}) {
  return normalizeRegionState({
    ...createEmptyRegionState('sinnoh'), started: true, starterSlug: 'turtwig', starterKey: '387', playerName: '빛나',
    party: [createMon(db, '389', 100), createMon(db, '448', 100), createMon(db, '395', 100)], completedStages: [...new Set([...before(id), id])], stageId: id, stageProgress: { ...HUB },
    hms: db.rules.hms.map((h) => h.id), badges: db.rules.badges.map((b) => b.id), bag: { 'vs-seeker': 1 },
    metTrainers: { [id]: (stage(id).trainers || []).map((_, i) => i) }, ...extraState,
  });
}
const champion = (id = LEAGUE, over = {}) => save(id, { championCleared: true, completedStages: [...chain.filter((x) => !stage(x).postgame), id], ...over });
const ids = (list) => list.map(({ trainer }) => trainer.id);
/** How many have to be beaten at `id`. */
const mustOf = (id) => T.mustCount(db, null, stage(id)).total;
/** The battle of `opts`, won. */
function win(rs, opts) {
  const battle = createBattle(db, { ...opts, regionState: rs });
  battle.meet = opts.meet;
  rs.activeBattle = null;
  return story.settleBattleWin(db, rs, battle, { world: db.world });
}

test.afterEach(() => setClockHour(null));

/** People of the original who are not opponents here, and why. */
const NOT_HERE = {
  cheryl_eterna_forest: '함께 걷는 사람', mira_wayward_cave: '함께 걷는 사람', riley_iron_island: '함께 걷는 사람', buck_stark_mountain: '함께 걷는 사람', marley_victory_road: '함께 걷는 사람',
  camper_drew: 'DP판 연고체육관에만 있음', picnicker_cheyenne: 'DP판 연고체육관에만 있음',
  black_belt_willie: '우리 태권왕 고수(black_belt_kosu)와 같은 사람', psychic_desiree: '우리 초능력자 하미(psychic_hami)와 같은 사람',
};

test('트레이너의 포켓몬은 배우는 공격 기술이 있으면 하나는 알고 있다', () => {
  const attacks = (slug) => db.moves[slug].category !== 'status' && db.moves[slug].power > 0;
  const team = (party) => createBattle(db, { kind: 'trainer', enemyTrainer: { id: 'x', nameKo: '누군가', party }, regionState: { party: [createMon(db, '387', 20)] } }).enemySide.team;
  const [roserade, vileplume, abra] = team([{ key: '407', level: 54 }, { key: '45', level: 53 }, { key: '63', level: 10 }]);
  for (const mon of [roserade, vileplume]) expect([mon.moves.length, mon.moves.filter((m) => attacks(m.slug)).length]).toEqual([4, 1]);
  expect(abra.moves.some((m) => attacks(m.slug))).toBe(false);
  // What the source game wrote down stays.
  expect(team([{ key: '407', level: 54, moves: ['toxic', 'synthesis'] }])[0].moves.map((m) => m.slug)).toEqual(['toxic', 'synthesis']);
});

test('원작 전수 대조: 빠진 사람이 없고, 팀이 원작과 같다', () => {
  const here = {};
  const walk = (o) => {
    if (!o || typeof o !== 'object') return;
    if (typeof o.id === 'string' && Array.isArray(o.party)) here[o.id] = o;
    for (const v of Object.values(o)) walk(v);
  };
  walk(db.story);
  walk(db.world);
  const pairs = new Map(extras.flatMap(({ t }) => (t.withIds || []).map((id) => [id, t])));
  expect(Object.keys(PT).length).toBe(486);
  expect(Object.keys(PT).filter((id) => !here[id] && !pairs.has(id)).sort()).toEqual(Object.keys(NOT_HERE).sort());
  const wrong = [];
  for (const [id, team] of Object.entries(PT)) {
    const t = here[id];
    if (t && !t.withIds && teamOf(t) !== team) wrong.push(id);
  }
  expect(wrong).toEqual([]);
  // A pair brings both teams.
  for (const { t } of extras.filter((x) => x.t.withIds)) {
    expect(teamOf(t).split(' ').sort(), t.id).toEqual([t.id, ...t.withIds].flatMap((id) => PT[id].split(' ')).sort());
  }
});

test('선택 승부 상대: 배틀을 시작할 수 있고, 도구·기술·그림·대사가 모두 제것이다', () => {
  const lines = [];
  const seen = new Map();
  const own = new Set(db.story.stages.flatMap((s) => [...(s.trainers || []), ...(s.boss ? [s.boss] : [])].map((t) => t.id)));
  for (const { t, p } of extras) {
    const at = `${p.id} ${t.id}`;
    expect(own.has(t.id), at).toBe(false);
    if (seen.has(t.id)) {
      // Only those of the Pokémon Centers go from town to town.
      expect(t.days?.length > 0 && seen.get(t.id).days.every((d) => !t.days.includes(d)), at).toBe(true);
      continue;
    }
    seen.set(t.id, t);
    lines.push(t.intro, t.outro, t.rematchLineKo);
    expect(Boolean(t.nameKo) && t.prizeMult > 0 && t.role === 'trainer', at).toBe(true);
    for (const art of [t.sprite, t.bg, t.enemyGround, t.playerGround]) if (art) expect(existsSync(new URL(`assets/${art}`, ROOT)), `${at} ${art}`).toBe(true);
    for (const slug of [...(t.healItems || []), ...t.party.map((m) => m.heldItem).filter(Boolean)]) expect(db.items[slug], `${at} ${slug}`).toBeTruthy();
    for (const m of t.party.flatMap((x) => x.moves || [])) expect(db.moves[m], `${at} ${m}`).toBeTruthy();
    const battle = createBattle(db, { kind: 'trainer', regionState: { party: [createMon(db, '387', 50)] }, enemyTrainer: t });
    expect(teamOf({ party: battle.enemySide.team }), at).toBe(teamOf(t));
  }
  expect(seen.size).toBe(229); // 232, five of the Lost Tower and the ruins now the story's own, two of the roads met by choice (rev 13)
  expect(lines.filter((x) => !x)).toEqual([]);
  expect(lines.filter((x, i) => lines.indexOf(x) !== i)).toEqual([]);
  const told = new Set(db.story.stages.flatMap((s) => (s.trainers || []).flatMap((t) => [t.intro, t.outro, t.rematchLineKo])));
  expect(lines.filter((x) => told.has(x))).toEqual([]);
});

test('만나는 조건: 비전기술·시각·요일·차례·자리', () => {
  setClockHour(12);
  const at = (rs, id = rs.stageId) => ids(T.waitingTrainers(db, rs, { stage: stage(id) }, THURSDAY));
  const pass = save('rt_oreburgh_gate', { hms: [] });
  expect(at(pass)).toEqual(['camper_curtis', 'picnicker_diana']);
  pass.hms = ['rock-smash'];
  expect(at(pass)).toEqual(['camper_curtis', 'picnicker_diana']);
  pass.hms = ['rock-smash', 'strength'];
  expect(at(pass)).toEqual(['camper_curtis', 'picnicker_diana', 'veteran_grant']);
  expect(at(save('ch02_route_203'))).toEqual([]); // nobody of the cave stands on the road before it
  // Joggers run in the morning, policemen walk at night.
  const road = save('ch06_route_209');
  expect(at(road)).not.toContain('jogger_raul');
  setClockHour(6);
  expect(at(road)).toContain('jogger_raul');
  setClockHour(10);
  expect(at(road)).not.toContain('jogger_raul');
  const night = save('rt_route_212_north');
  expect(at(night)).not.toContain('policeman_bobby');
  for (const hour of [18, 23, 0, 5]) { setClockHour(hour); expect(at(night), String(hour)).toContain('policeman_bobby'); }
  const mansion = save('rt_pokemon_mansion');
  expect(at(night).filter((x) => at(mansion).includes(x))).toEqual([]);
  // The maids one after the other, their master last.
  const maids = ['maid_belinda', 'maid_sophie', 'maid_emily', 'maid_elena', 'maid_clare'];
  for (const id of maids) {
    expect(at(mansion).filter((x) => x.startsWith('maid_') || x === 'rich_boy_liam')).toEqual([id]);
    T.recordTrainerWin(mansion, extra(id));
  }
  expect(at(mansion)).toEqual(expect.arrayContaining(['rich_boy_liam', 'lady_celeste']));
  // Five tables a day, all nine pairs within two days.
  setClockHour(12);
  const lake = save('rt_restaurant');
  const guests = (now) => ids(T.waitingTrainers(db, lake, { stage: stage(lake.stageId) }, now)).filter((id) => extra(id).seatOf);
  expect(guests(THURSDAY)).toHaveLength(5);
  expect(new Set([...guests(THURSDAY), ...guests(THURSDAY + DAY)]).size).toBe(9);
  setClockHour(8);
  expect(guests(THURSDAY)).toEqual([]);
  // The visitors of the Pokémon Centers come once the Vs. Seeker is there.
  const town = db.world.towns.find((t) => t.id === 'jubilife');
  const inTown = (rs, now) => ids(T.waitingTrainers(db, rs, { town }, now));
  expect(inTown(save('ch02_jubilife', { bag: {} }), THURSDAY)).toEqual(['school_kid_harrison', 'school_kid_christine']);
  expect(inTown(save('ch02_jubilife'), THURSDAY)).toEqual(['school_kid_harrison', 'school_kid_christine', 'reporter_kinsey', 'cameraman_tevin']);
  expect(inTown(save('ch02_jubilife'), THURSDAY + DAY)).toEqual(['school_kid_harrison', 'school_kid_christine']);
  // Whoever was left in a building nobody goes back into is met in its town.
  const eterna = db.world.towns.find((t) => t.id === 'eterna');
  const left = (done) => ids(T.waitingTrainers(db, save('ch04_eterna_gym', { completedStages: done }), { town: eterna }, THURSDAY));
  expect(left(['ch04_galactic_eterna'])).toContain('scientist_travon');
  expect(left([])).not.toContain('scientist_travon');
});

test('길에서 골라 이겨도 id로 남고, 다시 겨룰 수 있고, 길을 지나는 조건·가이드·저장이 맞다', () => {
  setClockHour(12);
  const id = 'ch05_route_206_207';
  const rs = save(id, { completedStages: before(id), stageProgress: { dialogueIdx: 100, trainerIdx: 2, wildSteps: 0 }, metTrainers: { [id]: [0, 1] }, repelRemaining: 2 });
  const count = (state) => T.waitingTrainers(db, state, { stage: stage(id) }).length;
  const was = JSON.stringify([rs.stageProgress, rs.completedStages, rs.metTrainers]);
  const now = story.getStageProgressSummary(db, rs);
  expect(journeyGuide(db, rs, now)).toContain(`트레이너 2/${mustOf(id)}`); // the three of the story and the four beside it
  const [first] = T.waitingTrainers(db, rs, { stage: stage(id) });
  expect(count(rs)).toBe(3);
  const res = win(rs, T.meetOptions(db, rs, first.trainer, first.place));
  expect(res).toMatchObject({ ok: true, stageCompleted: false });
  expect(rs.trainerWins).toEqual({ [first.trainer.id]: 0 });
  expect(JSON.stringify([rs.stageProgress, rs.completedStages, rs.metTrainers])).toBe(was);
  expect(rs.repelRemaining).toBe(1); // the spray lasts for so many trainers, whoever they are
  expect(count(rs)).toBe(2);
  expect(journeyGuide(db, rs, story.getStageProgressSummary(db, rs))).toContain(`트레이너 3/${mustOf(id)}`);
  expect(ids(T.beatenTrainers(db, rs, { stage: stage(id) }))).toEqual([first.trainer.id]);

  const cleared = normalizeRegionState({ ...save(id), trainerWins: rs.trainerWins });
  for (const { t } of extras) T.recordTrainerWin(cleared, t);
  expect(journeyGuide(db, cleared, story.getStageProgressSummary(db, cleared))).not.toContain('만나지 않은');
  // A pair is two people of the original.
  expect(cleared.trainerWins).toMatchObject({ artist_ismael: 0, beauty_harley: 0 });

  // Saves from before open with nothing beaten; broken values are dropped.
  const { trainerWins, leagueRun, ...old } = save(id);
  expect([trainerWins, leagueRun]).toEqual([{}, null]);
  expect(normalizeRegionState(old)).toMatchObject({ trainerWins: {}, leagueRun: null, stageId: id });
  expect(normalizeRegionState({ ...old, trainerWins: { a: 2, b: -1, c: 'x', d: 9 }, leagueRun: { step: 9 } })).toMatchObject({ trainerWins: { a: 2 }, leagueRun: null });
  expect(normalizeRegionState({ ...old, leagueRun: { step: 3 } }).leagueRun).toEqual({ step: 3 });
  expect(normalizeRegionState(null)).toMatchObject({ trainerWins: {}, leagueRun: null });
});

test('개발자 모드를 끄면 이긴 기록과 리그 도전이 켜기 전으로 돌아온다', () => {
  const s = createEmptySave();
  s.currentRegion = 'sinnoh';
  s.regions.sinnoh = champion(LEAGUE, { trainerWins: { camper_curtis: 0 }, leagueRun: { step: 2 } });
  const kept = structuredClone(s.regions.sinnoh);
  enableDevMode(db, s, 'sinnoh', (key, level, opts) => createMon(db, key, level, opts));
  s.regions.sinnoh.trainerWins = { veteran_grant: 3 };
  s.regions.sinnoh.leagueRun = null;
  disableDevMode(s);
  expect(s.regions.sinnoh.trainerWins).toEqual(kept.trainerWins);
  expect(s.regions.sinnoh.leagueRun).toEqual(kept.leagueRun);
});

test('배틀서처: 원작 다섯 단계와 조건, 단계에 맞는 팀', () => {
  const steps = [[], ['ch08_celestic_town'], ['ch08_celestic_town', 'ch13_spear_pillar']];
  const rs = (n, over = {}) => save('ch03_route_204', { completedStages: ['ch03_route_204', ...(steps[Math.min(n, 3) - 1] || []), ...(n > 4 ? ['pg_stark_mountain'] : [])], championCleared: n > 3, bag: n ? { 'vs-seeker': 1 } : {}, ...over });
  for (let n = 0; n <= 5; n += 1) expect(T.seekerLevel(rs(n)), String(n)).toBe(n);
  expect(T.seekerTextKo(rs(2))).toContain('지금 2단계 · 창기둥을 지나면 3단계');
  expect(T.seekerTextKo(rs(5))).toMatch(/지금 5단계$/);

  const lady = db.story.stages.flatMap((s) => [...(s.trainers || []), ...(s.extraTrainers || [])]).find((t) => t.id === 'aroma_lady_elizabeth');
  const teams = db.rematches.trainers.aroma_lady_elizabeth;
  expect(teams.map(Boolean)).toEqual([true, true, false, true]);
  const tier = (n, won) => T.rematchTeam(db, rs(n, { trainerWins: won == null ? {} : { [lady.id]: won } }), lady).tier;
  expect(tier(0)).toBe(0);
  expect([tier(1), tier(5)]).toEqual([1, 1]); // the first team not beaten yet
  expect([tier(1, 1), tier(2, 1), tier(3, 2), tier(4, 2), tier(5, 4)]).toEqual([1, 2, 2, 4, 4]); // closed level: the one before
  const met = T.rematchTeam(db, rs(4, { trainerWins: { [lady.id]: 2 } }), lady).trainer;
  expect(met).toMatchObject({ id: lady.id, nameKo: lady.nameKo, party: teams[3].party });

  // Someone without teams of their own always brings the first one.
  const plain = extra('camper_curtis');
  expect(T.rematchTeam(db, rs(5), plain)).toEqual({ trainer: plain, tier: 0 });
  // Every team can be fought, and a trainer only gets stronger.
  const known = new Set([...db.story.stages.flatMap((s) => [...(s.trainers || []), ...(s.extraTrainers || [])]), ...extras.map((x) => x.t)].map((t) => t.id));
  for (const [id, list] of Object.entries(db.rematches.trainers)) {
    expect(known.has(id), id).toBe(true);
    let top = 0;
    for (const team of list.filter(Boolean)) {
      const best = Math.max(...team.party.map((p) => p.level));
      expect(best, id).toBeGreaterThanOrEqual(top);
      top = best;
      for (const p of team.party) expect(db.pokedex.species[p.key], `${id} ${p.key}`).toBeTruthy();
      for (const slug of [...(team.healItems || []), ...team.party.map((p) => p.heldItem).filter(Boolean)]) expect(db.items[slug], `${id} ${slug}`).toBeTruthy();
    }
  }
});

test('배틀서처: 이긴 사람이 절반 확률로 다시 겨루려 하고, 이기거나 그곳을 떠나면 가라앉는다', () => {
  const id = 'ch07_route_214';
  const people = stage(id).trainers;
  const rs = save(id);
  expect([rs.seeker, T.seekerReady(rs)]).toEqual([null, []]);
  const rolls = [0.1, 0.5, 0.49, 0.9];
  expect(T.useSeeker(rs, people.slice(0, 4), () => rolls.shift())).toEqual(people.slice(0, 4).filter((_, i) => i % 2 === 0).map((t) => t.id));
  let hits = 0;
  for (let i = 0; i < 2000; i += 1) hits += T.useSeeker(rs, [people[0]]).length;
  expect(hits / 2000).toBeGreaterThan(0.44);
  expect(hits / 2000).toBeLessThan(0.56);

  // Asked again: only the new answers count. Whoever is beaten has had enough.
  T.useSeeker(rs, people.slice(0, 2), () => 0);
  const { battle } = story.startTrainerRematch(db, rs, id, 0);
  rs.activeBattle = null;
  story.settleBattleWin(db, rs, battle, { world: db.world });
  expect(T.seekerReady(rs)).toEqual([people[1].id]);

  // Kept in the save; gone once another place is on screen.
  const loaded = normalizeRegionState(structuredClone(rs));
  T.dropSeekerElsewhere(loaded);
  expect(T.seekerReady(loaded)).toEqual([people[1].id]);
  loaded.stageId = 'rt_maniac_tunnel'; // even the cave right beside it
  expect(T.seekerReady(loaded)).toEqual([]);
  T.dropSeekerElsewhere(loaded);
  expect(loaded.seeker).toBeNull();
  for (const bad of [undefined, 3, {}, { place: id }, { place: 1, ready: [] }]) expect(normalizeRegionState({ ...rs, seeker: bad }).seeker).toBeNull();
  expect(normalizeRegionState({ ...rs, seeker: { place: id, ready: [1, 'a', ''] } }).seeker).toEqual({ place: id, ready: ['a'] });
});

test('이야기 트레이너와의 재대결도 배틀서처 팀으로 겨루고, 이긴 단계가 남는다', () => {
  const at = db.story.stages.find((s) => s.trainers?.some((t) => db.rematches.trainers[t.id]?.[0]));
  const idx = at.trainers.findIndex((t) => db.rematches.trainers[t.id]?.[0]);
  const trainer = at.trainers[idx];
  const plain = save(at.id, { bag: {} });
  expect(story.startTrainerRematch(db, plain, at.id, idx).battle.enemyTrainer.party).toEqual(trainer.party);
  const rs = save(at.id);
  const { battle } = story.startTrainerRematch(db, rs, at.id, idx);
  expect(battle.enemyTrainer.party).toEqual(db.rematches.trainers[trainer.id][0].party);
  expect(battle).toMatchObject({ rematch: true, trainerIdx: idx, meet: { id: trainer.id, tier: 1 } });
  rs.activeBattle = null;
  expect(story.settleBattleWin(db, rs, battle, { world: db.world }).stageCompleted).toBe(false);
  expect(rs.trainerWins[trainer.id]).toBe(1);
});

test('포켓몬리그 다시 도전: 다섯 번 연속, 하드마운틴 뒤에는 더 강한 팀, 전당등록이 하나 는다', () => {
  expect(T.canStartLeague(save('ch16_victory_road'))).toBe(false);
  const rs = champion(LEAGUE, { hallOfFame: [{ date: 1 }] });
  expect(T.canStartLeague(rs)).toBe(true);
  expect(T.leagueRoom(db, rs)).toBeNull();
  rs.leagueRun = { step: 0 };
  const was = JSON.stringify([rs.stageId, rs.stageProgress, rs.completedStages]);
  expect(story.canUsePokemonCenter(db, rs, db.world)).toBe(false);
  expect(story.flyTo(db, rs, rs.visitedFlyIds[0]).ok).toBe(false);
  expect(story.travelThroughGate(db, db.world, rs, 'ch16_victory_road').ok).toBe(false);
  const names = [];
  for (let step = 0; step < 5; step += 1) {
    const room = T.leagueRoom(db, rs);
    names.push(room.trainer.nameKo);
    expect(room.trainer.party).toEqual(room.stage.boss.party);
    const res = win(rs, T.leagueOptions(room));
    expect(Boolean(res.unlocked?.hallOfFame), String(step)).toBe(step === 4);
    expect(rs.leagueRun).toEqual(step === 4 ? null : { step: step + 1 });
  }
  expect(names).toEqual(['충호', '들국화', '대엽', '오엽', '난천']);
  expect(rs.hallOfFame).toHaveLength(2);
  expect(rs.championCleared).toBe(true);
  expect(JSON.stringify([rs.stageId, rs.stageProgress, rs.completedStages])).toBe(was);
  expect(rs.trainerWins).toEqual({});

  const strong = champion(LEAGUE, { leagueRun: { step: 0 }, completedStages: [...rs.completedStages, 'pg_stark_mountain'] });
  const levels = T.LEAGUE_ROOMS.map((_, step) => { strong.leagueRun = { step }; return Math.max(...T.leagueRoom(db, strong).trainer.party.map((p) => p.level)); });
  expect(levels).toEqual([69, 71, 73, 75, 78]);

  // Lost: from the first room again, back at a Pokémon Center.
  strong.leagueRun = { step: 3 };
  const opts = T.leagueOptions(T.leagueRoom(db, strong));
  const battle = createBattle(db, { ...opts, regionState: strong });
  battle.meet = opts.meet;
  const lost = story.settleLoss(db, strong, battle, db.world);
  expect(lost).toMatchObject({ goesOn: false, hasCenter: true });
  expect(strong.leagueRun).toBeNull();
  expect(strong.hallOfFame).toHaveLength(0);
});

test('스피드 모드: 선택 승부를 이어 싸워도 이야기 순번은 그대로다', async () => {
  const id = 'ch05_route_206_207';
  const rs = save(id, { completedStages: before(id), stageProgress: { dialogueIdx: 100, trainerIdx: 2, wildSteps: 0, wildNeed: 3 }, metTrainers: { [id]: [0, 1] } });
  const t = extra('camper_anthony');
  const opts = T.meetOptions(db, rs, t, stage(id));
  const battle = createBattle(db, { ...opts, regionState: rs });
  battle.meet = opts.meet;
  let points = 1;
  for (let i = 0; i < 20 && rs.trainerWins.camper_anthony == null; i += 1) {
    points = 1;
    await runSpeedMode(db, rs, { points: { balance: () => points, spend: (n) => { points -= n; return true; } } }, { budget: 1, world: db.world });
  }
  expect(rs.trainerWins).toEqual({ camper_anthony: 0 });
  expect(rs.stageProgress.trainerIdx).toBe(2);
});

/* ---------------- on screen ---------------- */

async function mountGame(page, rs, { hour = 12, fastAnim = true } = {}) {
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async ([regionState, at, skip]) => {
    window.__pkFastAnim = skip;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { setClockHour: stay } = await import('/v2/games/pokemon/engine/clock.mjs');
    stay(at);
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), { store: { key: 'dc-game:pokemon:trainers', set() {} }, points: { balance: () => 900, spend: () => true } });
    const { createEmptySave: empty } = await import('/v2/games/pokemon/engine/state.mjs');
    const s = empty();
    s.currentRegion = 'sinnoh';
    Object.assign(s.regions.sinnoh, regionState);
    await window.__pkDebug.setState(s);
  }, [rs, hour, fastAnim]);
}
const state = (page) => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
const more = (page) => page.locator('[data-pk-action="more-trainers"]');
const adventure = (page) => page.locator('[data-pk-action="wild"]');
/** What the dice of the road say, one after the other; the last one stays. */
const dice = (page, ...n) => page.evaluate((list) => { Math.random = () => (list.length > 1 ? list.shift() : list[0]); }, n);
/** The Vs. Seeker's button, or the group that holds it. */
const seekButton = (page) => page.locator('[data-pk-facility="vs-seeker"], [data-pk-hub-holds~="vs-seeker"]').first();
const seekWindow = (page) => page.locator('[data-pk-modal="seeker"]');
/** What the Vs. Seeker's dice say from now on. */
const roll = (page, n) => page.evaluate((v) => { Math.random = () => v; }, n);
const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
/** Wins the battle just opened and reads whatever is said after it. */
async function winAndRead(page) {
  await winBattle(page);
  const line = page.locator('.pk-evt-line');
  await expect(async () => {
    if (await line.isVisible()) await line.click({ timeout: 1000 });
    expect(await line.isVisible()).toBe(false);
    expect((await state(page)).activeBattle).toBeFalsy();
  }).toPass({ timeout: 20000, intervals: [80] });
}

test('모험하기: 차례인 트레이너는 처음엔 꼭, 진 뒤에는 절반만, 다 이긴 뒤에 나머지가 나오고, 스프레이를 켜면 트레이너만 나온다', () => {
  const rolls = (...n) => () => n.shift() ?? 0.99;
  const extras = [{ trainer: { id: 'a' } }, { trainer: { id: 'b' } }];
  const meet = (over) => nextMeeting({ phase: 'wild', extras, rng: rolls(0.99), ...over });
  expect(meet({}).kind).toBe('wild');
  // Those beside the story wait until its own trainers are beaten: one number counts down at a time.
  for (const phase of ['wild', 'trainer']) for (const faced of [false, true]) for (const wildOff of [false, true]) {
    for (const r of [0, 0.1, 0.5, 0.99]) expect(meet({ phase, faced, wildOff, rng: () => r }).kind).not.toBe('extra');
  }
  expect(meet({ phase: 'complete', rng: rolls(0.1) })).toEqual({ kind: 'extra', extra: extras[0] });
  expect(meet({ phase: 'complete' }).kind).toBe('wild');
  expect(meet({ phase: 'trainer' }).kind).toBe('story');
  expect(meet({ phase: 'trainer', faced: true }).kind).toBe('wild');
  expect(meet({ phase: 'trainer', faced: true, rng: rolls(0.1) }).kind).toBe('story');
  // With a spray on nobody but trainers: the story's own first, then those beside it, then nobody.
  expect(meet({ wildOff: true }).kind).toBe('story');
  expect(meet({ phase: 'trainer', faced: true, wildOff: true }).kind).toBe('story');
  expect(meet({ phase: 'trainer', faced: true, wildOff: true, extras: [] }).kind).toBe('story');
  expect(meet({ phase: 'complete', wildOff: true }).kind).toBe('extra');
  expect(meet({ phase: 'complete', wildOff: true, extras: [] }).kind).toBe('none');
  // The Cycling Road has no wild Pokémon at all.
  expect(meet({ phase: 'trainer', hasWild: false, extras: [] }).kind).toBe('story');
});

test('화면: 이야기 승부가 남은 길에서 더 만나고, 이기면 배틀서처로 다시 겨룬다 (320폭)', { tag: '@clock' }, async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewportSize({ width: 320, height: 640 });
  const id = 'ch05_route_206_207';
  const rs = save(id, { completedStages: before(id), stageProgress: { dialogueIdx: 100, trainerIdx: 0, wildSteps: 0, wildNeed: 0 }, metTrainers: {} });
  await mountGame(page, rs);
  await expect(more(page)).toHaveCount(0); // one button for everybody on the road
  await expect(adventure(page)).toHaveText(new RegExp(`^모험하기\\s*트레이너 ${mustOf(id)}명 남음$`)); // the same number as in the goal line
  await expect(page.locator('.game-host')).toContainText(`트레이너 0/${mustOf(id)}`);
  const box = await adventure(page).boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(40);
  expect(box.x + box.width).toBeLessThanOrEqual(320);
  expect(await adventure(page).evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  expect(await wide(page)).toBeLessThanOrEqual(0);
  // A road finished before the others had to be beaten: they are still there.
  await page.evaluate(async (id) => {
    const s = window.__pkDebug.getState();
    const rs = s.regions.sinnoh;
    Object.assign(rs, { completedStages: [...rs.completedStages, id], metTrainers: { [id]: [0, 1, 2] } });
    Object.assign(rs.stageProgress, { trainerIdx: 3, afterDialogueIdx: 100, rewardClaimed: true });
    await window.__pkDebug.setState(s);
  }, id);
  await expect(adventure(page)).toHaveText(/^모험하기\s*트레이너 3명 남음$/);
  await dice(page, 0.1, 0.5);
  await adventure(page).click();
  await winAndRead(page);
  await expect(adventure(page)).toContainText('트레이너 2명 남음');
  const won = await state(page);
  expect(won.trainerWins).toEqual({ camper_anthony: 0 });
  expect(won.stageProgress.trainerIdx).toBe(3);
  // Nobody asks for another battle by themselves.
  await expect(page.locator('.pk-road-trainers button:visible')).toHaveCount(0);
  await roll(page, 0.2);
  await openPlace(page, 'vs-seeker');
  await expect(seekWindow(page).locator('[data-pk-mark="ready"]')).toHaveCount(4); // the three of the story and the one just beaten
  await expect(seekWindow(page).locator('[data-pk-mark="new"]:enabled')).toHaveCount(2);
  await expect(seekWindow(page).locator('[data-pk-mark="new"]:disabled')).toHaveCount(0);
  await seekWindow(page).locator('[data-pk-close], .pk-modal-close').first().click();
  await page.locator('[data-pk-trainer-idx="camper_anthony"]').click();
  await winAndRead(page);
  await expect(page.locator('.pk-road-trainers button:visible')).toHaveCount(3);
  expect((await state(page)).seeker.ready).toHaveLength(3);
  await expect(adventure(page)).toContainText('트레이너 2명 남음');
  expect(errors).toEqual([]);
});

test('화면: 말을 하고 배틀이 시작되고, 새로고침해도 같은 상대와 이어진다', { tag: '@clock' }, async ({ page }) => {
  await mountGame(page, save('ch03_route_204'));
  await dice(page, 0.1, 0.5);
  await page.evaluate(() => { window.__pkFastAnim = false; });
  await adventure(page).click();
  await expect(page.locator('.game-host')).toContainText('꽃밭에서 하나, 둘!');
  await expect.poll(async () => (await state(page)).activeBattle?.meet).toEqual({ id: 'twins_liv_and_liz', tier: 0, first: true });
  const mid = await state(page);
  await mountGame(page, mid);
  await expect(page.locator('.pk-cmd-fight')).toBeVisible();
  const again = await state(page);
  expect(again.activeBattle.meet.id).toBe('twins_liv_and_liz');
  expect(again.trainerWins).toEqual({});
});

test('화면: 가방의 배틀서처로 다시 겨룰 사람을 찾고, 단계도 알려 준다', { tag: '@clock' }, async ({ page }) => {
  await mountGame(page, save('ch03_route_204', { trainerWins: { twins_liv_and_liz: 0 } }));
  await page.evaluate(() => window.__pkDebug.openMenu('bag'));
  await page.locator('[data-pk-modal="bag"] [aria-label*="중요한 도구"]').first().click();
  await page.locator('[data-pk-modal="bag"]').getByText('배틀서처').first().click();
  await expect(page.locator('[data-pk-modal="bag"]')).toContainText('지금 1단계 · 봉신마을에 가면 2단계');
  await roll(page, 0.2);
  await page.getByRole('button', { name: '사용한다' }).last().click();
  await expect(seekWindow(page).locator('[data-pk-mark="ready"]')).toHaveCount(stage('ch03_route_204').trainers.length + 1);
  await seekWindow(page).getByText('사라&사리').click();
  await winAndRead(page);
  expect((await state(page)).stageId).toBe('ch03_route_204');
  expect((await state(page)).seeker.ready).not.toContain('twins_liv_and_liz');
});

test('화면: 배틀서처를 들면 표시가 하나씩 뜨고, 충전이 끝나야 다시 쓴다', { tag: '@clock' }, async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await mountGame(page, save('ch03_route_204'), { fastAnim: false });
  await roll(page, 0.9);
  await openPlace(page, 'vs-seeker');
  const box = seekWindow(page);
  const again = box.locator('[data-pk-seeker="again"]');
  await expect(box).toContainText('신호가 퍼져 나간다');
  await expect(box.locator('.is-waiting').first()).toBeVisible();
  await expect(again).toBeDisabled();
  await expect(box.locator('.is-waiting')).toHaveCount(0, { timeout: 8000 });
  await expect(box.locator('[data-pk-mark="calm"]:disabled')).toHaveCount(stage('ch03_route_204').trainers.length);
  await expect(box.locator('[data-pk-mark="new"]:enabled')).not.toHaveCount(0);
  await expect(box).toContainText('아직 겨루지 않은 트레이너가 반응했다!');
  await roll(page, 0.1);
  await expect(again).toBeEnabled({ timeout: 10000 });
  await expect(again).toHaveText('배틀서처를 쓴다');
  await again.click();
  await expect(box.locator('.pk-seek-row.is-ready .pk-seek-mark').first()).toBeVisible({ timeout: 8000 });
  await expect(box).toContainText('다시 겨루고 싶어 한다!');
  // Closed and opened: the same answers, without another signal.
  await box.locator('[data-pk-close], .pk-modal-close').first().click();
  await expect(seekButton(page)).toContainText(`${stage('ch03_route_204').trainers.length}명 !!`);
  await roll(page, 0.9);
  await openPlace(page, 'vs-seeker');
  await expect(box.locator('[data-pk-mark="ready"]')).toHaveCount(stage('ch03_route_204').trainers.length);
  await expect(again).toBeDisabled();
  expect(errors).toEqual([]);
});

test('화면: 아무도 마음이 없거나 겨룰 사람이 없으면 알려 주고, 체육관에서는 못 쓴다', { tag: '@clock' }, async ({ page }) => {
  const everyone = Object.fromEntries(extras.flatMap(({ t }) => [t.id, ...(t.withIds || [])]).map((id) => [id, 0]));
  const useFromBag = async () => {
    await page.evaluate(() => window.__pkDebug.openMenu('bag'));
    await page.locator('[data-pk-modal="bag"] [aria-label*="중요한 도구"]').first().click();
    await page.locator('[data-pk-modal="bag"]').getByText('배틀서처').first().click();
    await page.getByRole('button', { name: '사용한다' }).last().click();
  };
  await mountGame(page, save('ch03_route_204', { trainerWins: everyone }));
  await roll(page, 0.9);
  await openPlace(page, 'vs-seeker');
  await expect(seekWindow(page)).toContainText('지금은 아무도 싸울 마음이 없는 것 같다');
  await expect(seekWindow(page).locator('.pk-seek-row:enabled')).toHaveCount(0);

  // A town without trainers: no button, and the bag says to try elsewhere without using the battery up.
  await mountGame(page, save('ch01_sandgem_lab'));
  await expect(page.locator('.pk-ctrl-town')).toBeVisible();
  await expect(seekButton(page)).toHaveCount(0);
  await useFromBag();
  await expect(seekWindow(page)).toContainText('다른 곳에서 써 보자');
  await expect(seekWindow(page).locator('[data-pk-seeker="again"]')).toBeEnabled();

  const gym = 'ch07_pastoria_gym';
  await mountGame(page, save(gym, { completedStages: before(gym), stageProgress: { dialogueIdx: 100, trainerIdx: 0 }, metTrainers: {} }));
  await expect(seekButton(page)).toHaveCount(0);
  await useFromBag();
  await expect(page.locator('.game-host')).toContainText('여기에서는 배틀서처를 쓸 수 없어요');
  await expect(seekWindow(page)).toHaveCount(0);
});

for (const [width, height] of [[1280, 800], [420, 800], [390, 844], [320, 640]]) {
  test(`화면: 배틀서처 창과 길의 단추가 폭에 맞는다 (${width})`, { tag: '@clock' }, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const id = 'ch05_route_206_207';
    await mountGame(page, save(id, { trainerWins: { camper_anthony: 0 } }));
    const shot = (name) => (process.env.PK_SHOTS_DIR ? page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/seeker-${name}-${width}.png` }) : null);
    let n = 0;
    await page.evaluate(() => { let i = 0; Math.random = () => ((i += 1) % 2 ? 0.2 : 0.8); });
    await openPlace(page, 'vs-seeker');
    const rows = seekWindow(page).locator('.pk-seek-row');
    await expect(rows.first()).toBeVisible();
    n = await seekWindow(page).locator('[data-pk-mark="ready"]').count();
    expect(n).toBeGreaterThan(0);
    for (const row of await rows.all()) {
      const over = await row.evaluate((el) => [el.scrollWidth - el.clientWidth, el.getBoundingClientRect().height]);
      expect(over[0]).toBeLessThanOrEqual(0);
      expect(over[1]).toBeGreaterThanOrEqual(40);
    }
    expect(await wide(page)).toBeLessThanOrEqual(0);
    await shot('window');
    await seekWindow(page).locator('[data-pk-close], .pk-modal-close').first().click();
    await expect(page.locator('.pk-road-trainers button:visible')).toHaveCount(n);
    const button = await seekButton(page).boundingBox();
    expect(button.height).toBeGreaterThanOrEqual(40);
    expect(button.x + button.width).toBeLessThanOrEqual(width);
    expect(await wide(page)).toBeLessThanOrEqual(0);
    await shot('road');
  });
}

test('화면: 체육관 안과 끝난 체육관, 마을에서도 더 만난다', { tag: '@clock' }, async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const gym = 'ch07_pastoria_gym';
  await mountGame(page, save(gym, { completedStages: before(gym), stageProgress: { dialogueIdx: 100, trainerIdx: 0 }, metTrainers: {}, gymPuzzle: { solved: [gym], skipped: [gym] } })); // its floor was passed for points
  // One button for everybody inside, and one number.
  const all = mustOf(gym);
  const next = page.locator('[data-pk-opens="trainer"], [data-pk-opens="boss"]');
  await expect(more(page)).toHaveCount(0);
  for (let n = 1; n <= all; n += 1) {
    await expect(next).toContainText(`${n}/${all}`);
    await next.click();
    await winAndRead(page);
  }
  // Only then the leader.
  await expect(page.locator('.game-host')).toContainText('커다란 복면을 쓴 남자');
  expect(Object.keys((await state(page)).trainerWins)).toHaveLength(4);
  await mountGame(page, save(gym, { trainerWins: { tuber_jacky: 0 } }));
  await page.locator('[data-pk-facility="gym"]').click();
  const list = page.locator('[data-pk-modal="arrival"]');
  await expect(list).toContainText('아직 겨루지 않은 트레이너 · 3명');
  await expect(list).toContainText('태섭');
  await list.getByText('아직 겨루지 않은 트레이너').click();
  await winAndRead(page);
  expect(Object.keys((await state(page)).trainerWins)).toEqual(['tuber_jacky', 'tuber_caitlyn']);
  await mountGame(page, save('ch02_jubilife', { bag: {} }));
  await expect(page.locator('[data-pk-more], [data-pk-hub-holds~="more-trainers"]')).toBeVisible();
  expect(await wide(page)).toBeLessThanOrEqual(0);
});

test('화면: 포켓몬리그 다시 도전 — 다섯 방을 지나 전당등록, 새로고침해도 이어진다', { tag: '@clock' }, async ({ page }) => {
  await mountGame(page, champion(LEAGUE, { hallOfFame: [{ date: 1, party: [] }] }));
  await page.locator('[data-pk-facility="league_again"]').click();
  await page.locator('[data-pk-destination="league"]').click();
  const go = page.locator('[data-pk-action="next"]');
  await expect(go).toContainText('충호와 승부');
  await expect(page.locator('[data-pk-gate], [data-pk-action="center"]')).toHaveCount(0);
  for (const [i, name] of ['충호', '들국화', '대엽', '오엽', '난천'].entries()) {
    await expect(go).toContainText(name);
    if (i === 2) {
      await mountGame(page, await state(page));
      await expect(go).toContainText('포켓몬리그 3/5');
    }
    const now = await state(page);
    if (now.party.some((m) => m.hp < 1)) {
      await page.evaluate(async () => {
        const s = window.__pkDebug.getState();
        for (const m of s.regions.sinnoh.party) { m.hp = m.stats?.hp ?? m.maxHp; m.status = null; }
        await window.__pkDebug.setState(s);
      });
    }
    await go.click();
    await winAndRead(page);
  }
  await expect(page.locator('[data-pk-modal="hall-of-fame"]')).toBeVisible();
  const end = await state(page);
  expect(end.hallOfFame).toHaveLength(2);
  expect(end.leagueRun).toBeNull();
  expect(end.stageId).toBe(LEAGUE);
});

/** Platinum’s own list: `id: species@level …`. */
function ptTrainers() {
  return `
collector_fernando: 214@25
collector_edwin: 446@25
waitress_kati: 35@25
black_belt_david: 208@35 208@37
worker_jackson: 81@34 81@34 81@34
worker_gary: 81@37
black_belt_ricky: 208@38
ace_trainer_cesar: 212@40
worker_gerardo: 81@35 81@35
ace_trainer_breanna: 436@35 436@36 436@38
leader_byron: 82@37 208@38 411@41
galactic_grunt_celestic_town: 228@32 42@30
galactic_boss_cyrus_celestic_town_ruins: 215@34 42@34 198@36
galactic_boss_cyrus_distortion_world: 229@45 430@47 169@46 130@46 461@48
leader_gardenia: 387@20 421@20 407@22
aroma_lady_jenna: 406@15 406@16 406@17
aroma_lady_angela: 315@19
lass_caroline: 420@17 315@17
beauty_lindsay: 315@19
bug_catcher_jack: 265@11 266@13 267@15
bug_catcher_phillip: 265@11 268@13 269@15
psychic_kody: 307@17
psychic_lindsey: 63@17
lass_briana: 417@16
bug_catcher_donald: 412@14 412@14
psychic_elijah: 63@17
psychic_rachael: 54@17
cheryl_eterna_forest: 113@20
leader_volkner_fight_area: 405@56 135@56 466@58
elite_four_flint_fight_area: 229@56 136@56 467@58
galactic_grunt_floaroma_meadow_1: 434@13
galactic_grunt_floaroma_meadow_2: 41@11 41@11
worker_dillan: 66@33 67@33
worker_holden: 81@32 81@32 81@32
worker_conrad: 126@35
galactic_grunt_galactic_hq_1f: 431@41
scientist_fredrick: 281@40 64@40
galactic_grunt_galactic_hq_2f_1: 431@37 198@38 453@39
galactic_grunt_galactic_hq_2f_2: 42@40 42@38
galactic_grunt_galactic_hq_2f_3: 42@39 228@39
scientist_darrius: 233@42
galactic_grunt_galactic_hq_3f_2: 198@39 434@39
galactic_grunt_galactic_hq_3f_3: 434@38 453@40
galactic_grunt_galactic_hq_3f_4: 453@38 434@38 431@38
galactic_grunt_galactic_hq_3f_1: 434@41
galactic_boss_cyrus_galactic_hq: 215@44 169@44 430@46
galactic_grunt_galactic_hq_b2f_1: 42@41
galactic_grunt_galactic_hq_b2f_2: 228@38 198@40
commander_saturn_galactic_hq: 42@42 436@42 454@44
leader_fantina: 355@24 93@24 429@26
camper_drew: 92@27 92@27 92@27
ace_trainer_allen: 92@21 92@22 93@24
ace_trainer_catherine: 93@23 200@24
lass_molly: 200@23
picnicker_cheyenne: 425@28 200@28
school_kid_chance: 92@23
school_kid_mackenzie: 425@21 425@21
youngster_donny: 92@20 425@22
camper_lawrence: 190@34 419@36
picnicker_summer: 26@37
hiker_damon: 299@35 95@33 208@34
hiker_maurice: 75@35 111@35
black_belt_kendal: 454@38
battle_girl_tyler: 308@38
worker_brendon: 74@33 74@33 67@36
worker_quentin: 81@34 66@34 75@34
ace_trainer_jonah: 195@35 398@36 449@38
ace_trainer_brenda: 428@38 281@36 308@35
riley_iron_island: 448@41
galactic_grunt_iron_island_1: 41@34 228@34 42@34
galactic_grunt_iron_island_2: 431@34 434@34 453@34
worker_noel: 81@34 81@36
worker_braden: 208@37
galactic_grunt_jubilife_city_1: 434@11
galactic_grunt_jubilife_city_2: 431@11
galactic_grunt_lake_valor_1: 42@37
galactic_grunt_lake_valor_3: 431@35 198@35
galactic_grunt_lake_valor_2: 453@33 431@33 434@33 228@33
galactic_grunt_lake_verity_1: 453@37
galactic_grunt_lake_verity_3: 434@35 228@35
galactic_grunt_lake_verity_2: 431@33 42@33 198@36
galactic_grunt_lake_verity_4: 228@34 431@36
commander_mars_lake_verity: 42@38 436@38 432@40
galactic_grunt_mt_coronet_tunnel_room_1: 453@38 434@40 453@42
galactic_grunt_mt_coronet_tunnel_room_2: 42@43
galactic_grunt_mt_coronet_tunnel_room_3: 198@39 431@42 198@39
galactic_grunt_mt_coronet_3f_2: 434@43
galactic_grunt_mt_coronet_3f_1: 198@43
galactic_grunt_mt_coronet_4f_2: 434@42 42@40
galactic_grunt_mt_coronet_4f_1: 228@40 42@40 228@40
galactic_grunt_mt_coronet_5f_2: 228@40 431@42
galactic_grunt_mt_coronet_5f_1: 431@41 42@41
galactic_grunt_mt_coronet_6f: 42@39 453@40 198@41
youngster_jonathon: 74@11
youngster_darius: 74@9 95@9
leader_roark: 74@12 95@12 408@14
picnicker_diana: 399@9
camper_curtis: 396@7 403@7
veteran_grant: 447@34 398@34 75@34
worker_colin: 74@6 66@8
worker_mason: 74@9
tuber_jacky: 400@32
sailor_damian: 278@31 279@31
tuber_caitlyn: 298@27 183@29 184@31
sailor_samson: 278@29 422@30 55@31
fisherman_erick: 118@28 119@31 130@31
fisherman_walter: 340@33
leader_wake: 130@33 195@34 419@37
elite_four_aaron: 469@49 212@49 416@50 214@51 452@53
elite_four_bertha: 340@50 472@53 450@52 76@52 464@55
champion_cynthia: 442@58 407@58 468@60 448@60 350@58 445@62
elite_four_flint: 229@52 136@55 78@53 392@55 467@57
elite_four_lucian: 122@53 196@55 437@54 65@56 475@59
rich_boy_liam: 242@35
lady_celeste: 242@35
maid_belinda: 35@25
maid_sophie: 35@27
maid_emily: 35@29
maid_elena: 35@31
maid_clare: 35@33
artist_ismael: 402@28
beauty_harley: 54@26
rich_boy_roman: 108@26
lady_kylie: 173@24 35@26
gentleman_leonardo: 441@27
socialite_rebecca: 432@27
collector_eugene: 349@28
aroma_lady_alison: 315@28
school_kid_esteban: 195@26
pokefan_meredith: 172@26 417@26
veteran_emanuel: 67@28 436@28
lass_blythe: 433@25 427@25
cameraman_darryl: 81@26 122@26
reporter_valerie: 281@26
pi_kendrick: 111@31
beauty_gabriella: 456@26
scientist_emilio: 64@27
breeder_kaylee: 190@26 183@26 333@26
youngster_tristan: 396@5
lass_natalie: 399@5
youngster_logan: 412@5
youngster_sebastian: 66@8
youngster_michael: 401@7 41@6
lass_kaitlin: 399@4 406@4 396@4 63@4
youngster_dallas: 403@8
lass_madeline: 54@8
bug_catcher_brandon: 265@10 401@11
aroma_lady_taylor: 406@9 420@11
twins_liv_and_liz: 417@11 417@11
lass_sarah: 403@7
lass_samantha: 406@7
youngster_tyler: 129@8
fisherman_andrew: 129@8 129@10 129@12 129@12 129@14 129@16
fisherman_joseph: 118@17
fisherman_zachary: 129@14 118@16 129@14
hiker_daniel: 74@10 74@11 74@12
aroma_lady_elizabeth: 315@14
camper_jacob: 77@14
picnicker_siena: 399@12 417@12
hiker_nicholas: 95@14
battle_girl_kelsey: 66@15
picnicker_karina: 393@14
camper_zackary: 190@14
cyclist_axel: 25@21
cyclist_megan: 397@21
cyclist_james: 77@21
cyclist_nicole: 396@17 396@18 396@19
cyclist_john: 396@18 397@20
cyclist_kayla: 25@21
cyclist_ryan: 403@21
cyclist_rachel: 77@20 403@18
hiker_theodore: 95@18 95@20
camper_anthony: 390@22
picnicker_lauren: 417@22
youngster_austin: 418@18 404@18 207@21
hiker_justin: 74@20 299@20
hiker_kevin: 74@17 74@17 95@19 74@19
battle_girl_helen: 66@21 307@21
hiker_robert: 299@22
hiker_alexander: 75@38 476@40
hiker_jonathan: 95@22
black_belt_kyle: 66@23
fisherman_cody: 339@33 130@33
aroma_lady_hannah: 315@18 415@22
artist_william: 439@20 438@20
breeder_albert: 406@20 438@20 172@20 133@20
breeder_jennifer: 406@20 439@20 173@20 133@20
cowgirl_shelley: 77@23
jogger_richard: 404@23
jogger_raul: 397@23
poke_kid_danielle: 172@22
twins_emma_and_lil: 438@22 439@22
young_couple_ty_and_sue: 427@23 418@23
youngster_oliver: 414@20 339@19 441@21
pokefan_leonard: 172@19 172@19 25@22
roughneck_kirby: 173@23
pokefan_rebekah: 438@23
young_couple_mike_and_nat: 198@23 200@23
belle_and_pa_beth_and_bob: 77@23 77@23
ace_trainer_ernest: 123@32 476@31 404@34
ace_trainer_alyssa: 190@32 203@32 388@33
ninja_boy_joel: 41@29 451@29 434@29 42@29
ninja_boy_nathan: 434@31 42@31
ninja_boy_davido: 414@33
dragon_tamer_patrick: 443@34
bird_keeper_brianna: 163@31 164@33
double_team_zac_and_jen: 130@36 26@36
veteran_brian: 114@32 77@32 418@32
black_belt_adam: 67@34
ninja_boy_fabian: 453@31 453@31
ninja_boy_brennan: 41@30 451@32
twins_teri_and_tia: 25@23 35@23
ninja_boy_bruce: 434@33
jogger_wyatt: 25@24
breeder_kahlil: 239@23 440@23
breeder_amber: 240@23 175@23
belle_and_pa_ava_and_matt: 77@24 78@24
rancher_marco: 77@24
bird_keeper_katherine: 164@34
ninja_boy_nick: 451@32 453@30
black_belt_sean: 453@31 307@31 67@31
ruin_maniac_harry: 436@28 436@30 436@32
bird_keeper_alexandra: 396@17 163@17
hiker_louis: 74@14 95@18
ninja_boy_zach: 41@14 41@14 41@14
rich_boy_jason: 394@27
lady_melissa: 420@27
gentleman_jeremy: 441@27
socialite_reina: 315@27
policeman_bobby: 163@24 66@26
policeman_alex: 163@25 66@25
policeman_dylan: 163@26 66@24
policeman_caleb: 163@23 66@27
fisherman_juan: 130@29
fisherman_josh: 118@27 118@27
fisherman_travis: 339@24 339@25 130@26 339@25
ranger_taylor: 455@28 404@30
ranger_allison: 183@29 470@29
ranger_jeffrey: 391@31
policeman_danny: 163@26 66@28
scientist_stefano: 64@30
collector_dean: 197@27 196@27
scientist_shaun: 81@30 64@26
parasol_lady_alexa: 118@27 400@27
parasol_lady_sabrina: 194@26 195@28
swimmer_sheltin: 130@32 130@32 130@32
swimmer_evan: 55@32 55@34
swimmer_mary: 456@33 279@33
swimmer_haley: 54@31 184@35
tuber_jared: 422@25 422@25 422@26
tuber_chelsea: 183@28
beauty_cyndy: 431@29
fisherman_kenneth: 223@25 223@25 130@28
sailor_paul: 72@31 279@31 67@34
pi_carlos: 118@30
collector_douglas: 135@24 134@24 136@24
collector_brady: 451@21 114@21 193@21 455@21 453@21 357@21
ruin_maniac_bryan: 436@24 408@26
ruin_maniac_ronald: 410@27
collector_jamal: 137@27
beauty_devon: 413@24 413@24 413@24
psychic_mitchell: 355@26 64@26
psychic_abigail: 433@23 425@25 281@27
black_belt_derek: 453@26
black_belt_gregory: 66@23 66@23 66@23
black_belt_nathaniel: 453@21 307@24 66@24
jogger_scott: 397@25
ruin_maniac_calvin: 436@23 410@23
ace_trainer_dennis: 207@24 418@24 426@25
ace_trainer_maya: 315@24 280@24 108@25
jogger_craig: 404@22 404@24
ace_trainer_blake: 424@39 233@40
ace_trainer_laura: 357@42
black_belt_philip: 67@40
skier_bradley: 361@36 220@36 459@36
ace_trainer_garrett: 122@37 356@39 123@39
ace_trainer_maria: 55@38 78@39 185@38
skier_kaitlyn: 220@36 459@38
skier_edward: 215@39
skier_andrea: 459@39
skier_shawn: 459@35 459@36 459@37
skier_lexie: 221@37 471@37
skier_bjorn: 220@36 215@38
skier_madison: 361@39
ninja_boy_matthew: 42@39
ninja_boy_ethan: 451@37 42@37
black_belt_luke: 453@37 447@37 67@37
ace_trainer_dalton: 125@40 126@40
ace_trainer_olivia: 281@38 119@39 427@38
guitarist_tony: 402@33 81@33
sailor_skyler: 458@32 67@34
fisherman_miguel: 130@33 130@33
fisherman_luc: 223@29 223@29 223@30 130@31 223@31
tuber_trenton: 422@31 422@33
tuber_mariel: 183@31 183@33
swimmer_erik: 73@35
swimmer_vincent: 279@33 423@33
swimmer_jessica: 118@30 118@30 118@31 119@33
swimmer_erica: 456@35
swimmer_adrian: 223@32 72@30 224@34
swimmer_katelyn: 418@32 308@32 119@32
swimmer_claire: 419@35
swimmer_dillon: 223@33 419@33
swimmer_vanessa: 55@35
fisherman_cory: 456@30 456@32 456@34
collector_ivan: 176@35
ace_trainer_jake: 398@35 203@36
ace_trainer_shannon: 421@34 184@34 428@35
fisherman_brett: 129@43 456@42 349@42
fisherman_alec: 129@42 130@45
fisherman_george: 129@41 456@41 223@41 130@42
fisherman_cole: 130@43 223@40 130@43
beauty_nicola: 428@45
tuber_conner: 223@44
rich_boy_trey: 405@45
sailor_luther: 278@41 67@42 423@43
policeman_thomas: 164@43 67@43
tuber_holly: 223@44
sailor_marc: 458@45
poke_kid_janet: 25@42 25@42
swimmer_wesley: 419@43 73@43
swimmer_ricardo: 73@45
swimmer_francisco: 72@41 55@45
swimmer_colton: 278@40 224@44 279@44
swimmer_troy: 130@45
swimmer_oscar: 458@41 223@42 226@43
swimmer_miranda: 457@45
swimmer_aubree: 400@43 184@43
swimmer_paige: 183@41 278@42 55@43
swimmer_crystal: 278@42 119@44
swimmer_cassandra: 457@44 279@42
swimmer_gabrielle: 55@45
sailor_zachariah: 279@40 67@42 423@44
ace_trainer_ruben: 274@56 130@57
psychic_maxwell: 200@58 93@54
black_belt_carl: 236@55 106@59
veteran_armando: 89@53 262@53 108@56
psychic_brittney: 96@55 65@57
ace_trainer_jamie: 376@60
ruin_maniac_larry: 142@57
dragon_tamer_hayden: 334@56 117@56
ace_trainer_rodolfo: 121@55 329@56
ranger_ashlee: 264@55 24@55
bird_keeper_audrey: 276@51 83@53 18@55
psychic_daisy: 79@52 80@56
dragon_tamer_geoffrey: 444@53 334@55
ace_trainer_deanna: 180@55 357@56
ranger_dwayne: 227@54 55@54 232@54
ace_trainer_quinn: 127@55 171@56
swimmer_lydia: 183@54 363@54 320@54
ace_trainer_graham: 236@55 107@59
bird_keeper_geneva: 22@55 178@57
dragon_tamer_stanley: 147@55 334@57
swimmer_wade: 318@53 318@53 319@56
ace_trainer_saul: 128@61
ranger_felicia: 188@59 428@59
black_belt_griffin: 286@58 308@58
ace_trainer_mikayla: 336@56 53@56 359@56
ace_trainer_jose: 55@56 28@56 310@57
ace_trainer_moira: 28@56 423@56 344@57
ranger_kyler: 102@55 335@55 395@58
ranger_krista: 305@57 105@57
dragon_tamer_keegan: 328@55 329@57
psychic_corbin: 178@56 475@56
ace_trainer_meagan: 301@57 460@58
black_belt_davon: 236@54 296@54 68@57
ranger_deshawn: 327@54 352@54 210@54
ace_trainer_felix: 356@55 373@56
ace_trainer_dana: 262@55 281@56
ace_trainer_sandra: 51@55 26@54 38@54
swimmer_glenn: 224@53 61@53
swimmer_joanna: 370@52 131@54
swimmer_kurt: 98@51 341@51 99@54
swimmer_sophia: 225@53 226@53
swimmer_sam: 364@53 423@53
swimmer_mallory: 283@52 271@54
ace_trainer_anton: 362@44
ace_trainer_savannah: 361@39 361@40 362@42
ace_trainer_alicia: 215@40 215@43
ace_trainer_isaiah: 221@44
ace_trainer_brenna: 215@40 361@40 459@41
ace_trainer_sergio: 459@41 215@42
leader_candice: 215@40 221@40 460@42 478@44
ruin_maniac_karl: 74@19 74@21 436@23
galactic_grunt_spear_pillar_1: 453@39 453@43
galactic_grunt_spear_pillar_2: 434@41 431@41
commander_mars_spear_pillar: 436@44 42@44 432@46
commander_jupiter_spear_pillar: 436@44 42@44 435@46
dragon_tamer_darien: 149@60
commander_mars_stark_mountain: 437@58 42@58 432@60
commander_jupiter_stark_mountain: 437@58 42@58 435@60
ace_trainer_keenan: 57@58 125@58 354@59
ace_trainer_kassandra: 189@58 95@58 181@59
ace_trainer_skylar: 294@58 409@59 279@58
ace_trainer_natasha: 40@58 282@59 308@58
psychic_chelsey: 337@57 282@59
psychic_sterling: 338@57 475@59
bird_keeper_krystal: 397@55 22@57 164@59
black_belt_ray: 286@58 454@58
ace_trainer_stefan: 247@58 389@61
ace_trainer_jasmin: 452@61
dragon_tamer_drake: 443@57 444@57 148@57
black_belt_jarrett: 68@60
ace_trainer_abel: 362@59 169@60
ace_trainer_monique: 405@58 217@59 472@58
veteran_harlan: 20@57 426@58 275@59
dragon_tamer_kenny: 371@57 372@57 329@57
buck_stark_mountain: 344@63
school_kid_tiera: 417@47
school_kid_forrest: 82@47
guitarist_jerry: 81@44 404@44 404@44
poke_kid_meghan: 25@42 25@42 25@42 25@42
ace_trainer_destiny: 125@47 26@48
guitarist_preston: 404@45 404@45
guitarist_lonnie: 26@47
ace_trainer_zachery: 125@47 82@48
leader_volkner: 135@46 26@46 405@48 466@50
galactic_grunt_team_galactic_eterna_building_1f_1: 41@17 434@17
galactic_grunt_team_galactic_eterna_building_1f_2: 41@16 431@18
galactic_grunt_team_galactic_eterna_building_2f_2: 431@19
galactic_grunt_team_galactic_eterna_building_2f_1: 453@19
galactic_grunt_team_galactic_eterna_building_3f: 434@16 453@16 431@16
scientist_travon: 64@20
commander_jupiter_team_galactic_eterna_building: 41@21 435@23
school_kid_harrison: 396@6
school_kid_christine: 399@6
galactic_grunt_valley_windworks_2: 41@13
galactic_grunt_valley_windworks_3: 431@11 434@11
commander_mars_valley_windworks: 41@15 432@17
galactic_grunt_valley_windworks_1: 431@13
commander_saturn_valor_cavern: 42@38 436@38 454@40
galactic_grunt_valor_lakefront: 453@31
galactic_grunt_veilstone_city_1: 41@24 434@26
galactic_grunt_veilstone_city_2: 41@24 453@26
black_belt_colby: 67@23 67@25 67@27
black_belt_darren: 66@25 307@25 67@25
black_belt_jeffery: 214@28
black_belt_rafael: 453@26 67@26
leader_maylene: 307@28 67@29 448@32
psychic_bryce: 93@43 282@46 94@46
black_belt_miles: 68@48
bird_keeper_hana: 164@45 176@47
ace_trainer_mariah: 242@45 362@46 462@48
veteran_edgar: 474@46 465@46 395@46
dragon_tamer_clinton: 443@43 333@45 444@47
ace_trainer_micah: 375@55 272@56
ace_trainer_brandi: 105@54 115@57
psychic_desiree: 122@54 429@54
psychic_landon: 353@53 65@55
black_belt_eddie: 56@51 67@53 392@55
veteran_terrell: 47@53 112@54 126@55
ace_trainer_arthur: 423@54 15@54 101@55
ace_trainer_clarice: 317@53 38@54 462@56
psychic_deandre: 477@56
psychic_kendra: 358@52 93@52 94@55
bird_keeper_autumn: 198@54 178@54
dragon_tamer_joe: 147@52 444@56
black_belt_willie: 214@54 68@54
veteran_brenden: 205@54 130@54 450@54
marley_victory_road: 59@59
ace_trainer_omar: 473@45 414@46 409@48
ace_trainer_sydney: 36@47 389@48
veteran_clayton: 398@47 463@47
double_team_al_and_kay: 398@50 424@50
double_team_jo_and_pat: 457@50 78@50
dragon_tamer_ondrej: 334@45 444@47
psychic_valencia: 358@44 359@45 477@46
ace_trainer_henry: 112@47 455@48
camper_diego: 190@22
picnicker_tori: 54@22
lass_cassidy: 427@22
youngster_wayne: 397@17 422@20 77@20
hiker_reginald: 74@20 74@20
collector_terry: 443@22
picnicker_ana: 163@22
camper_parker: 418@20 403@20
ruin_maniac_gerald: 74@19 436@21
hiker_lorenzo: 95@22
mira_wayward_cave: 64@26
idol_grace: 35@21 35@21
reporter_kinsey: 403@22 425@22
cameraman_tevin: 439@20 66@22
clown_lee: 439@23
interviewers_roxy_and_oli: 81@23 280@23
poke_kid_ariel: 172@19 25@19 25@19
guitarist_arturo: 402@23
`.trim().split('\n');
}
