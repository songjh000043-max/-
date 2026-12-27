/** Johto, Wave 2-A: two roaming beasts, the hideout's traps, stages that differ by a choice, and what else the engine learned for them. */
import { test, expect } from '@playwright/test';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { createBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import { moveRoamers, rollRoamer, roamerNews, settleRoamerTurn, startRoamer } from '../../public/v2/games/pokemon/engine/roam.mjs';
import { cameraGuards, springTrap, TRAPS, trapsHere } from '../../public/v2/games/pokemon/engine/rocket_trap.mjs';
import { otherHomeKo, regionRule, roamOf } from '../../public/v2/games/pokemon/engine/region.mjs';
import { isLeagueStronger } from '../../public/v2/games/pokemon/engine/trainers.mjs';
import { habitatLines } from '../../public/v2/games/pokemon/ui/habitats.mjs';
import { gameData } from './games-kit.mjs';

const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items'].map((name) => [name, gameData(name)]));
const dbOf = (id) => ({
  ...shared, region: gameData('regions').find((r) => r.id === id), rules: { ...gameData('rules'), ...gameData(`${id}_rules`) },
  story: gameData(`${id}_story`), world: gameData(`${id}_world`), mapInfo: gameData(`${id}_map_info`),
});
const db = dbOf('johto');
const AFTER = db.region.roamAfterStageId;
const save = (over = {}) => normalizeRegionState({
  ...createEmptyRegionState('johto'), started: true, playerName: '심향', starterKey: '152', starterSlug: 'chikorita',
  party: [createMon(db, '152', 50)], stageId: 'jh01_route_29', ...over,
}, 'johto');
/** The data with stage `id` changed: the story itself is written in the next wave. */
const withStage = (id, over) => ({ ...db, story: { ...db.story, stages: db.story.stages.map((s) => (s.id === id ? { ...s, dialogues: [], afterDialogues: [], scenes: null, trainers: [], boss: null, wildBoss: null, starterRival: null, encounters: null, ...over } : s)) } });
const ROADS = Object.keys(roamOf(db).roamMaps).map(Number);
const grass = { encounters: { pool: [{ key: '16', minLv: 5, maxLv: 5, rate: 100 }] } };
const freed = (over = {}) => {
  const rs = save({ completedStages: [AFTER], ...over });
  for (const key of ['243', '244']) startRoamer(db, rs, { key, level: 40 });
  return rs;
};

/* ------------------------------------------------------------------ roaming */

test('떠돌이 두 마리: 불탄탑 뒤 풀려나 서로 다른 길을 이웃 도로로만(드물게 아무 도로로) 옮겨 다닌다', () => {
  const land = withStage(AFTER, { roamers: [{ key: '243', level: 40 }, { key: '244', level: 40 }] });
  const rs = save({ stageId: AFTER, completedStages: ['jh05_ecruteak_city'] });
  for (let i = 0; i < 5 && !rs.completedStages.includes(AFTER); i += 1) story.advanceStage(land, rs, null, { world: db.world });
  expect(Object.keys(rs.roamers)).toEqual(['243', '244']);
  expect(rs.pokedexSeen).toEqual(expect.arrayContaining(['243', '244']));
  for (const mon of Object.values(rs.roamers)) expect([mon.level, ROADS.includes(mon.at), mon.originRegion]).toEqual([40, true, 'johto']);

  const { roamMaps, jumpRate } = roamOf(db);
  for (const [road, list] of Object.entries(roamMaps)) for (const n of list) expect(ROADS.includes(n) && n !== Number(road), `${road}-${n}`).toBe(true);
  let jumps = 0;
  let apart = 0;
  for (let i = 0; i < 4000; i += 1) {
    const was = { ...rs.roamers };
    const from = Object.fromEntries(Object.keys(was).map((k) => [k, was[k].at]));
    moveRoamers(db, rs);
    for (const k of ['243', '244']) if (!roamMaps[from[k]].includes(rs.roamers[k].at) && rs.roamers[k].at !== from[k]) jumps += 1;
    if (rs.roamers[243].at !== rs.roamers[244].at) apart += 1;
  }
  expect(jumps / 8000).toBeGreaterThan(jumpRate * 0.5);
  expect(jumps / 8000).toBeLessThan(jumpRate * 1.3);
  expect(apart).toBeGreaterThan(3000);
  // Walking to another place moves them, staying does not.
  rs.stageId = 'jh01_route_29';
  rs.completedStages.push('jh01_route_29');
  const at = () => [rs.roamers[243].at, rs.roamers[244].at].join();
  const seen = new Set();
  for (let i = 0; i < 12; i += 1) {
    expect(story.travelThroughGate(db, db.world, rs, i % 2 ? 'jh01_route_29' : 'jh01_cherrygrove').ok).toBe(true);
    seen.add(at());
  }
  expect(seen.size).toBeGreaterThan(3);
});

test('떠돌이는 같은 도로에서만 절반의 확률로 나온다: 한 번에 하나, 스프레이는 선두 레벨이 이긴다', () => {
  const land = withStage('jh05_route_37', { ...grass, trainers: [{ nameKo: '가' }] });
  const rs = freed({ stageId: 'jh05_route_37' });
  const met = (at, over = {}) => {
    const n = { 243: 0, 244: 0, wild: 0, null: 0 };
    rs.roamers[243].at = at[0];
    rs.roamers[244].at = at[1];
    Object.assign(rs, over);
    for (let i = 0; i < 1000; i += 1) {
      const mon = story.findWild(land, story.getStage(land, 'jh05_route_37'), rs)?.mon;
      n[!mon ? 'null' : ['243', '244'].includes(mon.key) ? mon.key : 'wild'] += 1;
    }
    return n;
  };
  expect(met([36, 38])).toMatchObject({ 243: 0, 244: 0, wild: 1000 });
  const one = met([37, 38]);
  expect([one[243] > 400 && one[243] < 600, one[244]]).toEqual([true, 0]);
  const both = met([37, 37]);
  expect([both[243] > 170, both[244] > 170, both.wild > 400]).toEqual([true, true, true]);
  const spray = { repelRemaining: 100, repelActiveType: 'max-repel' };
  const strong = met([37, 38], spray);
  expect([strong[243] > 400, strong.wild]).toEqual([true, 0]);
  rs.party[0].level = 39;
  expect(met([37, 38], spray)).toMatchObject({ 243: 0, wild: 0 });
  // Not before the tower, not in a cave, and never for whatever plays by itself.
  Object.assign(rs, { repelRemaining: 0, repelActiveType: null, completedStages: [] });
  expect(met([37, 37])).toMatchObject({ 243: 0, 244: 0 });
  rs.completedStages = [AFTER];
  expect(rollRoamer(db, rs, () => 0, { stageId: 'jh03_union_cave' })).toBeNull();
  expect(story.findWild(land, story.getStage(land, 'jh05_route_37'), rs, { roamers: false }).mon.key).toBe('16');
});

test('떠돌이와의 배틀: 체력·상태가 남고 35%로 달아나며, 쓰러지면 되살아나고, 잡으면 사라진다. 저장해도 같다', () => {
  let rs = freed({ stageId: 'jh05_route_37' });
  rs.roamers[243].at = 37;
  rs.roamers[244].at = 42;
  const meet = () => {
    const mon = rollRoamer(db, rs, () => 0);
    expect('at' in mon).toBe(false);
    return createBattle(db, { regionState: rs, kind: 'wild', wildMon: mon, catchable: true, stageId: rs.stageId });
  };
  const foeOf = (b) => b.enemySide.team[0];
  let battle = meet();
  Object.assign(foeOf(battle), { hp: 40, status: 'par' });
  expect(settleRoamerTurn(rs, battle, { rng: () => 0.36 })).toBeNull();
  expect(settleRoamerTurn(rs, battle, { rng: () => 0.34 })).toEqual({ type: 'ran', text: '라이코는 도망쳐 버렸다!' });
  expect([battle.outcome, rs.roamers[243].hp, rs.roamers[243].status]).toEqual(['ran', 40, 'par']);
  rs = normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'johto');
  expect([rs.roamers[243].at, rs.roamers[243].hp, rs.roamers[244].at]).toEqual([37, 40, 42]);
  battle = meet();
  Object.assign(foeOf(battle), { hp: 30, status: 'slp' });
  foeOf(battle).sleepTurns = 3;
  expect(settleRoamerTurn(rs, battle, { rng: () => 0 })).toBeNull();
  expect(foeOf(meet())).toMatchObject({ status: 'slp', sleepTurns: 3 }); // still as fast asleep the next time
  Object.assign(foeOf(battle), { hp: 0 });
  foeOf(battle).moves[0].pp = 0;
  battle.outcome = 'win';
  settleRoamerTurn(rs, battle);
  expect(rs.roamers[243]).toMatchObject({ hp: rs.roamers[243].maxHp, status: null, sleepTurns: 0, at: 37 });
  expect(rs.roamers[243].moves.every((m) => m.pp === m.maxPp)).toBe(true);
  battle = meet();
  battle.outcome = 'caught';
  settleRoamerTurn(rs, battle);
  expect(Object.keys(rs.roamers)).toEqual(['244']);
  rs.pokedexCaught = ['243'];
  startRoamer(db, rs, { key: '243', level: 40 });
  expect(Object.keys(rs.roamers)).toEqual(['244']);
});

test('떠돌이 지도: 만난 뒤에는 챔피언 전에도 지금 있는 도로를 알려 주고, 도감 서식지도 안다', () => {
  const rs = freed();
  rs.roamers[243].at = 38;
  const news = story.getLegendLeads(db, db.world, rs);
  expect(news.find((l) => l.roamKey === '243')).toMatchObject({ mapId: 'ROUTE_38', stageId: 'jh06_route_38', state: 'roaming', titleKo: '라이코', hintKo: '라이코가 38번도로 근처를 달리고 있어요.' });
  expect(news.length).toBe(2);
  for (const n of ROADS) {
    rs.roamers[243].at = n;
    expect(roamerNews(db, db.world, rs).length, `${n}`).toBe(2);
    expect(db.mapInfo.terrain.some((t) => t.id === `ROUTE_${n}`), `${n}`).toBe(true);
  }
  expect(story.getLegendLeads(db, db.world, save())).toEqual([]);
  const land = withStage(AFTER, { roamers: [{ key: '243', level: 40 }] });
  expect(habitatLines(land, rs, '243').join()).toContain('야생에서 출현 중');
  expect(habitatLines(land, save(), '243').join()).toContain('이벤트 후');
});

test('신오의 떠돌이는 그대로다: 어디서나 8%, 도로 없음, 날아가는 말', () => {
  const sinnoh = dbOf('sinnoh');
  const rs = { ...createEmptyRegionState('sinnoh'), championCleared: true, roamers: {}, pokedexCaught: [], pokedexSeen: [], party: [createMon(sinnoh, '387', 50)] };
  expect(roamOf(sinnoh)).toBeNull();
  startRoamer(sinnoh, rs, { key: '481', level: 50 });
  expect('at' in rs.roamers[481]).toBe(false);
  expect([rollRoamer(sinnoh, rs, () => 0.081), rollRoamer(sinnoh, rs, () => 0.079)]).toEqual([null, rs.roamers[481]]);
  expect(rollRoamer(sinnoh, rs, () => 0, { sprayed: true })).toBeNull();
  const was = JSON.stringify(rs.roamers);
  moveRoamers(sinnoh, rs);
  expect(JSON.stringify(rs.roamers)).toBe(was);
  expect(roamerNews(sinnoh, sinnoh.world, rs)).toEqual([]);
  const battle = createBattle(sinnoh, { regionState: rs, kind: 'wild', wildMon: rs.roamers[481], catchable: true });
  expect(settleRoamerTurn(rs, battle, { rng: () => 0.34 }).text).toBe('엠라이트는 어디론가 날아가 버렸다!');
});

/* ------------------------------------------------------------------ rocket trap */

test('로켓단아지트의 함정: 다섯 개, 한 번씩만 울리고 저장되며, 이야기를 막지 않고 소탕하면 꺼진다', () => {
  const HIDEOUT = 'jh07_rocket_hideout';
  let rs = save({ stageId: HIDEOUT });
  expect(TRAPS.length).toBe(5);
  expect(trapsHere(db, save({ stageId: 'jh08_radio_tower' }))).toEqual([]);
  expect(trapsHere(db, rs).filter((t) => t.done)).toEqual([]);
  const got = [];
  for (let i = 0; i < 5; i += 1) {
    const { ok, trap, opts } = springTrap(db, rs);
    expect(ok).toBe(true);
    const battle = createBattle(db, { regionState: rs, ...opts });
    got.push([battle.enemySide.team[0].key, battle.enemySide.team[0].level, battle.special.kind]);
    expect(trapsHere(db, rs).find((t) => t.id === trap.id).done).toBe(true);
    expect(springTrap(db, rs, trap.id).ok).toBe(false);
    // Beaten, caught or run from: over either way.
    battle.outcome = ['win', 'caught', 'ran'][i % 3];
    rs.activeBattle = null;
    rs = normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'johto');
  }
  expect(got).toEqual([['109', 21, 'rocket_trap'], ['100', 23, 'rocket_trap'], ['74', 21, 'rocket_trap'], ['109', 21, 'rocket_trap'], ['100', 23, 'rocket_trap']]);
  expect(springTrap(db, rs)).toMatchObject({ ok: false });
  const guarded = withStage(HIDEOUT, { trainers: [{ nameKo: '가' }, { nameKo: '나', camera: true }, { nameKo: '다', camera: true }] });
  // Gone half-way and come back: the memo of the stage keeps them.
  const again = save({ stageId: HIDEOUT });
  springTrap(db, again, 'b2f_3');
  expect(story.travelThroughGate(guarded, db.world, again, 'jh07_mahogany_town', true).ok).toBe(true);
  expect(story.travelThroughGate(guarded, db.world, again, HIDEOUT, true).ok).toBe(true);
  expect(trapsHere(db, again).filter((t) => t.done).map((t) => t.id)).toEqual(['b2f_3']);
  again.party[0].hp = 0;
  expect(springTrap(db, again)).toMatchObject({ ok: false, reason: '싸울 수 있는 포켓몬이 없어요.' });
  expect(trapsHere(db, save({ stageId: HIDEOUT, completedStages: [HIDEOUT] }))).toEqual([]);
  expect(cameraGuards(guarded, save({ stageId: HIDEOUT })).map((g) => g.trainerIdx)).toEqual([1, 2]);
  expect(cameraGuards(guarded, save({ stageId: HIDEOUT, stageProgress: { trainerIdx: 2 } })).map((g) => g.trainerIdx)).toEqual([2]);
});

/* ------------------------------------------------------------------ choices */

const feather = (value) => ({ labelKo: value, set: { path: 'johto.cover', value } });
test('깃털 고르기: 한 번만 적히고, 그 뒤의 장면·야생 보스·장소가 고른 쪽으로 바뀐다', () => {
  const rs = save();
  expect(rs.johto).toEqual({ cover: null, gear: { map: false, radio: false }, suicuneSeen: [] });
  expect(story.settleChoice(db, rs, feather('151'))).toBe(false);
  expect(story.settleChoice(db, rs, { set: { path: 'championCleared', value: true } })).toBe(false);
  expect([story.settleChoice(db, rs, feather('249')), story.settleChoice(db, rs, feather('250')), rs.johto.cover]).toEqual([true, false, '249']);
  expect(rs.championCleared).not.toBe(true);
  expect(normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'johto').johto.cover).toBe('249');
  expect(normalizeRegionState({ ...rs, johto: { cover: '999' } }, 'johto').johto.cover).toBeNull();

  const land = withStage('jh10_cover_legend', {
    nameKo: '방울탑', wildBoss: { key: '250', level: 45, nameKo: '칠색조' },
    variants: { by: 'johto.cover', map: { 249: { nameKo: '소용돌이섬', wildBoss: { key: '249', level: 45, nameKo: '루기아' }, placeStageId: 'jrt_whirl_islands' }, default: {} } },
  });
  const of = (state) => { const s = story.getStage(land, 'jh10_cover_legend', state); return [s.nameKo, s.wildBoss.key, story.makeWildBoss(land, s).key]; };
  expect([of(null), of(save()), of(rs)]).toEqual([['방울탑', '250', '250'], ['방울탑', '250', '250'], ['소용돌이섬', '249', '249']]);
  Object.assign(rs, { stageId: 'jh10_cover_legend' });
  expect(story.getStageProgressSummary(land, rs)).toMatchObject({ phase: 'wildBoss', labelKo: '루기아' });
});

test('when이 붙은 대사는 고른 쪽만 들리고, 대사 넘기기도 같은 줄만 지난다', () => {
  const line = (textKo, when) => ({ speaker: '', textKo, ...(when ? { when: { path: 'johto.cover', ...when } } : {}) });
  const land = withStage('jh08_radio_tower_top', { dialogues: [line('무지개', { equals: '250' }), line('은빛', { equals: '249' }), line('모두'), line('무지개 끝', { not: '249' })] });
  const heard = (cover) => {
    const rs = save({ stageId: 'jh08_radio_tower_top', johto: { cover } });
    const out = [];
    for (let i = 0; i < 10; i += 1) {
      const s = story.getStageProgressSummary(land, rs);
      if (s.phase !== 'dialogue') break;
      out.push(land.story.stages.find((x) => x.id === rs.stageId).dialogues[rs.stageProgress.dialogueIdx].textKo);
      if (!story.advanceStage(land, rs, null, { world: db.world }).ok || rs.stageId !== 'jh08_radio_tower_top') break;
    }
    return out;
  };
  expect(heard('250')).toEqual(['무지개', '모두', '무지개 끝']);
  expect(heard('249')).toEqual(['은빛', '모두']);
  const rs = save({ stageId: 'jh08_radio_tower_top', johto: { cover: '249' } });
  expect(story.skipCurrentDialogues(land, rs).ok).toBe(true);
  expect(rs.completedStages).toContain('jh08_radio_tower_top');
});

test('wildBoss.repeat와 shiny: 정한 수만큼 이어서 나오고, 붉은 갸라도스는 언제나 색이 다르다', () => {
  const land = withStage('jh07_rocket_hideout', { wildBoss: { key: '101', level: 23, nameKo: '붐볼', repeat: 3 } });
  const rs = save({ stageId: 'jh07_rocket_hideout' });
  const seen = [];
  for (let i = 0; i < 6 && !rs.completedStages.includes('jh07_rocket_hideout'); i += 1) {
    const s = story.getStageProgressSummary(land, rs);
    if (s.phase !== 'wildBoss') break;
    seen.push([s.current, s.total]);
    rs.stageProgress.lastBattle = { kind: 'wildBoss', outcome: 'win', stageId: rs.stageId };
    story.advanceStage(land, rs, 'wildBossWin', { world: db.world });
  }
  expect(seen).toEqual([[0, 3], [1, 3], [2, 3]]);
  const red = story.makeWildBoss(db, { locationKo: '분노의 호수', wildBoss: { key: '130', level: 30, shiny: true } });
  expect([red.key, red.level, Boolean(red.shiny ?? red.isShiny), red.originRegion]).toEqual(['130', 30, true, 'johto']);
});

/* ------------------------------------------------------------------ handover */

test('다른 지방 안내는 지금 지방의 종을 빼고, 신오 화면의 안내는 그대로다', () => {
  const sinnoh = dbOf('sinnoh');
  const homes = shared.pokedex.otherRegionKo;
  const johto = Object.keys(homes).filter((k) => homes[k] === '성도지방');
  expect(johto.length).toBeGreaterThan(0);
  for (const key of Object.keys(homes)) {
    expect(otherHomeKo(sinnoh, key), key).toBe(homes[key]);
    expect(otherHomeKo(db, key), key).toBe(homes[key] === '성도지방' ? '' : homes[key]);
  }
  for (const key of johto) expect(habitatLines(db, save(), key).join(), key).not.toContain('성도지방에서 만날 수 있다');
  expect(habitatLines(sinnoh, createEmptyRegionState('sinnoh'), johto[0]).join()).toContain('성도지방에서 만날 수 있다');
});

test('관장 여덟 명을 다시 이기면 리그가 강해지고 카드 규칙이 켜진다. 포켓슬론은 자료가 없으면 꺼져 있다', () => {
  const land = { ...db, world: { ...db.world, config: { ...db.world.config, leagueStrongerAfter: 'johtoLeadersCleared' } } };
  const wins = Object.fromEntries(db.rules.badges.map((b) => [b.leaderId, 1]));
  const { [db.rules.badges[7].leaderId]: last, ...seven } = wins;
  expect(last).toBe(1);
  const with_ = (w) => ({ ...save(), rematch: { stamps: {}, wins: w, phones: [] } });
  expect([save(), with_(seven), with_(wins)].map((rs) => [isLeagueStronger(rs, land), regionRule(land, rs, 'rematchAll')])).toEqual([[false, false], [false, false], [true, true]]);
  expect(regionRule(land, with_(wins), 'athlonRecords')).toBe(false);
  const games = { ...land, pokeathlon: { events: [{ id: 'hurdle', base: 100, trophy: 60 }, { id: 'soccer', base: 5, trophy: 10 }] } };
  const records = (hurdle, soccer) => regionRule(games, { pokeathlon: { records: { hurdle: [hurdle], soccer: [soccer] } } }, 'athlonRecords');
  expect([records(90, 6), records(100, 6), records(90, 5)]).toEqual([true, false, false]);
  // Another region knows none of these rules.
  expect(regionRule(dbOf('sinnoh'), with_(wins), 'johtoLeadersCleared')).toBe(false);
});

test('이름 뒤 조사 7쌍이 받침에 맞고, 신오의 이름 뒤 말은 그대로다', () => {
  const say = (name, text) => story.formatStoryText(text, { playerName: name, playerGender: 'male' }, db);
  for (const [after, plain] of [['이냐', '냐'], ['이로구나', '로구나'], ['이라면', '라면'], ['이군', '군'], ['이밖에', '밖에'], ['이지요', '지요'], ['이였구나', '였구나']]) {
    for (const written of [after, plain]) {
      expect([say('심향', `{player}${written}.`), say('두리', `{player}${written}.`)], written).toEqual([`심향${after}.`, `두리${plain}.`]);
    }
  }
  expect([say('심향', '{player}는 갔다'), say('두리', '{player}은 갔다'), say('심향', '{player}야!')]).toEqual(['심향은 갔다', '두리는 갔다', '심향아!']);
});
