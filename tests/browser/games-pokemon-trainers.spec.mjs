/** Trainers met by choice, the Vs. Seeker and the League taken on again. `fixtures/pt_trainers.json`: everyone who stands in Platinum, id → team. */
import { test, expect } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import * as T from '../../public/v2/games/pokemon/engine/trainers.mjs';
import { createBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import { setClockHour } from '../../public/v2/games/pokemon/engine/clock.mjs';
import { journeyGuide } from '../../public/v2/games/pokemon/engine/guide.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { runSpeedMode } from '../../public/v2/games/pokemon/engine/speed.mjs';
import {
  createEmptyRegionState, createEmptySave, disableDevMode, enableDevMode, normalizeRegionState,
} from '../../public/v2/games/pokemon/engine/state.mjs';

const ROOT = new URL('../../public/v2/games/pokemon/', import.meta.url);
const json = (name) => JSON.parse(readFileSync(new URL(`data/${name}.json`, ROOT)));
const db = {
  pokedex: json('pokedex'), moves: json('moves'), abilities: json('abilities'), items: json('items'), rules: json('rules'),
  story: json('sinnoh_story'), world: json('sinnoh_world'), rematches: json('rematches'),
};
Object.setPrototypeOf(db.pokedex.species, db.pokedex.trainerSpecies);
const PT = JSON.parse(readFileSync(new URL('fixtures/pt_trainers.json', import.meta.url)));
const stage = (id) => story.getStage(db, id);
const places = [...db.story.stages, ...db.world.towns].filter((p) => p.extraTrainers);
const extras = places.flatMap((p) => p.extraTrainers.map((t) => ({ t, p })));
const extra = (id) => extras.find(({ t }) => t.id === id).t;
const teamOf = (t) => t.party.map((p) => `${p.key}@${p.level}`).join(' ');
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
    expect(battle.enemySide.team.map((m) => `${m.key}@${m.level}`).join(' '), at).toBe(teamOf(t));
  }
  expect(seen.size).toBe(237);
  expect(lines.filter((x) => !x)).toEqual([]);
  expect(lines.filter((x, i) => lines.indexOf(x) !== i)).toEqual([]);
  const told = new Set(db.story.stages.flatMap((s) => (s.trainers || []).flatMap((t) => [t.intro, t.outro, t.rematchLineKo])));
  expect(lines.filter((x) => told.has(x))).toEqual([]);
});

test('만나는 조건: 비전기술·시각·요일·차례·자리', () => {
  setClockHour(12);
  const at = (rs, id = rs.stageId) => ids(T.waitingTrainers(db, rs, { stage: stage(id) }, THURSDAY));
  const pass = save('ch02_route_203', { hms: [] });
  expect(at(pass)).toEqual(['camper_curtis']);
  pass.hms = ['rock-smash'];
  expect(at(pass)).toEqual(['camper_curtis']);
  pass.hms = ['rock-smash', 'strength'];
  expect(at(pass)).toEqual(['camper_curtis', 'veteran_grant']);
  // Joggers run in the morning, policemen walk at night.
  const road = save('ch06_route_209');
  expect(at(road)).not.toContain('jogger_raul');
  setClockHour(6);
  expect(at(road)).toContain('jogger_raul');
  setClockHour(10);
  expect(at(road)).not.toContain('jogger_raul');
  const mansion = save('rt_route_212');
  expect(at(mansion)).not.toContain('policeman_bobby');
  for (const hour of [18, 23, 0, 5]) { setClockHour(hour); expect(at(mansion), String(hour)).toContain('policeman_bobby'); }
  // The maids one after the other, their master last.
  const maids = ['maid_belinda', 'maid_sophie', 'maid_emily', 'maid_elena', 'maid_clare'];
  for (const id of maids) {
    expect(at(mansion).filter((x) => x.startsWith('maid_') || x === 'rich_boy_liam')).toEqual([id]);
    T.recordTrainerWin(mansion, extra(id));
  }
  expect(at(mansion)).toEqual(expect.arrayContaining(['rich_boy_liam', 'lady_celeste']));
  // Five tables a day, all nine pairs within two days.
  setClockHour(12);
  const lake = save('ch07_route_214_213');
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

test('이겨도 이야기는 그대로: id로 남고, 다시 겨룰 수 있고, 길을 지나는 조건·가이드·저장이 맞다', () => {
  setClockHour(12);
  const id = 'ch05_route_206_207';
  const rs = save(id, { completedStages: before(id), stageProgress: { dialogueIdx: 100, trainerIdx: 2, wildSteps: 0 }, metTrainers: { [id]: [0, 1] }, repelRemaining: 2 });
  const count = (state) => T.waitingTrainers(db, state, { stage: stage(id) }).length;
  const was = JSON.stringify([rs.stageProgress, rs.completedStages, rs.repelRemaining, rs.metTrainers]);
  const now = story.getStageProgressSummary(db, rs);
  expect(journeyGuide(db, rs, now)).toContain('트레이너 2/6');
  expect(journeyGuide(db, rs, now)).not.toContain('아직 만나지 않은');
  const [first] = T.waitingTrainers(db, rs, { stage: stage(id) });
  expect(count(rs)).toBe(9);
  const res = win(rs, T.meetOptions(db, rs, first.trainer, first.place));
  expect(res).toMatchObject({ ok: true, rematch: true, stageCompleted: false });
  expect(rs.trainerWins).toEqual({ [first.trainer.id]: 0 });
  expect(JSON.stringify([rs.stageProgress, rs.completedStages, rs.repelRemaining, rs.metTrainers])).toBe(was);
  expect(count(rs)).toBe(8);
  expect(ids(T.beatenTrainers(db, rs, { stage: stage(id) }))).toEqual([first.trainer.id]);

  const cleared = normalizeRegionState({ ...save(id), trainerWins: rs.trainerWins });
  expect(journeyGuide(db, cleared, story.getStageProgressSummary(db, cleared))).toContain('이 길에 아직 만나지 않은 트레이너가 8명 있어요');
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
  expect(T.seekerTextKo(rs(2))).toContain('지금 2단계 · 창기둥에서 갤럭시단을 막으면 3단계');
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
  const t = extra('cyclist_megan');
  const opts = T.meetOptions(db, rs, t, stage(id));
  const battle = createBattle(db, { ...opts, regionState: rs });
  battle.meet = opts.meet;
  let points = 1;
  for (let i = 0; i < 20 && rs.trainerWins.cyclist_megan == null; i += 1) {
    points = 1;
    await runSpeedMode(db, rs, { points: { balance: () => points, spend: (n) => { points -= n; return true; } } }, { budget: 1, world: db.world });
  }
  expect(rs.trainerWins).toEqual({ cyclist_megan: 0 });
  expect(rs.stageProgress.trainerIdx).toBe(2);
});

/* ---------------- on screen ---------------- */

async function mountGame(page, rs, { speed = false, hour = 12 } = {}) {
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async ([regionState, fast, at]) => {
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { setClockHour: stay } = await import('/v2/games/pokemon/engine/clock.mjs');
    stay(at);
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), { store: { key: 'dc-game:pokemon:trainers', set() {} }, points: { balance: () => 900, spend: () => true } });
    const { createEmptySave: empty } = await import('/v2/games/pokemon/engine/state.mjs');
    const s = empty();
    s.currentRegion = 'sinnoh';
    if (fast) s.speedMode = true;
    Object.assign(s.regions.sinnoh, regionState);
    await window.__pkDebug.setState(s);
  }, [rs, speed, hour]);
}
const state = (page) => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
const more = (page) => page.locator('[data-pk-action="more-trainers"]');
const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
/** Closes the result screen of a skipped battle. */
async function closeResult(page) {
  await expect(page.locator('[data-pk-modal]')).toBeVisible({ timeout: 20000 });
  await page.locator('[data-pk-modal] button:visible').last().click();
}

test('화면: 이야기 승부가 남은 길에서 더 만나고, 이기면 위쪽 줄에 나와 다시 겨룬다 (320폭)', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewportSize({ width: 320, height: 640 });
  const id = 'ch05_route_206_207';
  const rs = save(id, { completedStages: before(id), stageProgress: { dialogueIdx: 100, trainerIdx: 0, wildSteps: 0, wildNeed: 0 }, metTrainers: {} });
  await mountGame(page, rs, { speed: true });
  await expect(more(page)).toHaveText('트레이너 더 만나기 · 9명');
  const box = await more(page).boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(40);
  expect(box.x + box.width).toBeLessThanOrEqual(320);
  expect(await more(page).evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  expect(await wide(page)).toBeLessThanOrEqual(0);
  await more(page).click();
  await closeResult(page);
  await expect(more(page)).toHaveText('트레이너 더 만나기 · 8명');
  const won = await state(page);
  expect(won.trainerWins).toEqual({ cyclist_megan: 0 });
  expect(won.stageProgress.trainerIdx).toBe(0);
  await expect(page.locator('[data-pk-action="wild"]')).toContainText('트레이너 1/6');
  await page.locator('[data-pk-trainer-idx="cyclist_megan"]').click();
  await closeResult(page);
  await expect(more(page)).toHaveText('트레이너 더 만나기 · 8명');
  expect(errors).toEqual([]);
});

test('화면: 말을 하고 배틀이 시작되고, 새로고침해도 같은 상대와 이어진다', async ({ page }) => {
  await mountGame(page, save('ch03_route_204'));
  await more(page).click();
  await expect(page.locator('.game-host')).toContainText('꽃밭에서 하나, 둘!');
  await expect.poll(async () => (await state(page)).activeBattle?.meet).toEqual({ id: 'twins_liv_and_liz', tier: 0, first: true });
  const mid = await state(page);
  await mountGame(page, mid);
  await expect(page.locator('.pk-cmd-fight')).toBeVisible();
  const again = await state(page);
  expect(again.activeBattle.meet.id).toBe('twins_liv_and_liz');
  expect(again.trainerWins).toEqual({});
});

test('화면: 가방의 배틀서처가 다시 겨룰 사람을 보여 주고, 단계도 알려 준다', async ({ page }) => {
  await mountGame(page, save('ch03_route_204', { trainerWins: { twins_liv_and_liz: 0 } }), { speed: true });
  await page.evaluate(() => window.__pkDebug.openMenu('bag'));
  await page.locator('[data-pk-modal="bag"] [aria-label*="중요한 도구"]').first().click();
  await page.locator('[data-pk-modal="bag"]').getByText('배틀서처').first().click();
  await expect(page.locator('[data-pk-modal="bag"]')).toContainText('지금 1단계 · 봉신마을에 도착하면 2단계');
  await page.getByRole('button', { name: '사용한다' }).last().click();
  const list = page.locator('[data-pk-modal="arrival"]');
  await expect(list).toContainText('누구와 다시 겨룰까요?');
  await expect(list.locator('[data-pk-destination]')).toHaveCount(stage('ch03_route_204').trainers.length + 1);
  await list.getByText('쌍둥이 사라&사리').click();
  await closeResult(page);
  expect((await state(page)).stageId).toBe('ch03_route_204');
});

test('화면: 체육관 안과 끝난 체육관, 마을에서도 더 만난다', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const gym = 'ch07_pastoria_gym';
  await mountGame(page, save(gym, { completedStages: before(gym), stageProgress: { dialogueIdx: 100, trainerIdx: 0 }, metTrainers: {} }), { speed: true });
  await expect(more(page)).toHaveText('트레이너 더 만나기 · 4명');
  await more(page).click();
  await closeResult(page);
  await expect(more(page)).toHaveText('트레이너 더 만나기 · 3명');
  expect((await state(page)).stageProgress.trainerIdx).toBe(0);
  await mountGame(page, save(gym, { trainerWins: { tuber_jacky: 0 } }), { speed: true });
  await page.locator('button', { hasText: '재대결' }).first().click();
  const list = page.locator('[data-pk-modal="arrival"]');
  await expect(list).toContainText('트레이너 더 만나기 · 3명');
  await expect(list).toContainText('태섭');
  await list.getByText('트레이너 더 만나기').click();
  await closeResult(page);
  expect(Object.keys((await state(page)).trainerWins)).toEqual(['tuber_jacky', 'tuber_caitlyn']);
  await mountGame(page, save('ch02_jubilife', { bag: {} }), { speed: true });
  await expect(more(page)).toHaveText('트레이너 더 만나기 · 2명');
  expect(await wide(page)).toBeLessThanOrEqual(0);
});

test('화면: 포켓몬리그 다시 도전 — 다섯 방을 지나 전당등록, 새로고침해도 이어진다', async ({ page }) => {
  await mountGame(page, champion(LEAGUE, { hallOfFame: [{ date: 1, party: [] }] }), { speed: true });
  await page.locator('[data-pk-facility="league_again"]').click();
  await page.locator('[data-pk-destination="league"]').click();
  const go = page.locator('[data-pk-action="next"]');
  await expect(go).toContainText('충호와 승부');
  await expect(page.locator('[data-pk-gate], [data-pk-action="center"]')).toHaveCount(0);
  for (const [i, name] of ['충호', '들국화', '대엽', '오엽', '난천'].entries()) {
    await expect(go).toContainText(name);
    if (i === 2) {
      await mountGame(page, await state(page), { speed: true });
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
    await closeResult(page);
  }
  await expect(page.locator('[data-pk-modal="hall-of-fame"]')).toBeVisible();
  const end = await state(page);
  expect(end.hallOfFame).toHaveLength(2);
  expect(end.leagueRun).toBeNull();
  expect(end.stageId).toBe(LEAGUE);
});
