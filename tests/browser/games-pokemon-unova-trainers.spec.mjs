/** Unova, Wave 2-C: who stands on its roads, in its towns and halls, the 59 teams that were no single battles in the original, and the stronger ones. Data against the engine that reads it; no page. */
import { test, expect } from '@playwright/test';
import { existsSync } from 'node:fs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { createEmptyRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { getRematchableTrainers, getStage, getStageProgressSummary } from '../../public/v2/games/pokemon/engine/story.mjs';
import { mustExtras, rematchTeam, waitingTrainers } from '../../public/v2/games/pokemon/engine/trainers.mjs';
import { gameData } from './games-kit.mjs';

const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items', 'rules'].map((name) => [name, gameData(name)]));
const story = gameData('unova_story');
const rematches = gameData('unova_rematches');
const world = gameData('unova_world');
const db = { ...shared, region: gameData('regions').find((r) => r.id === 'unova'), rules: { ...shared.rules, ...gameData('unova_rules') }, story, world, rematches };
const stage = (id) => story.stages.find((s) => s.id === id);
const all = story.stages.flatMap((s) => [...s.trainers, ...(s.extraTrainers || [])].map((t) => ({ ...t, at: s.id })));
const byId = new Map(all.map((t) => [t.id, t]));
const bosses = story.stages.flatMap((s) => [s, ...Object.values(s.variants?.map || {})].filter((x) => x.boss).map((x) => ({ ...x.boss, at: s.id })));
/** The halls: teams that are met by choice, in rounds (Wave 3 opens their doors). */
const halls = [...rematches.dome.flatMap((d) => d.teams), ...rematches.cruise.teams, ...rematches.lost.teams];
const challenge = ['gym', 'league', 'leagueSecond'].flatMap((kind) => Object.entries(rematches[kind]).map(([id, t]) => ({ id, kind, ...t })));
const asset = (path) => existsSync(new URL(`../../public/v2/games/pokemon/assets/${path}`, import.meta.url));
const levels = (party) => party.map((m) => m.level);
const short = (party) => party.map((m) => `${m.key}:${m.level}`).join(' ');

/** Every team a trainer may bring: the one of the data, or one for each first partner. */
const partiesOf = (t) => [t.party, ...Object.values(t.partyByStarter || {})].filter(Boolean);

/** What is wrong with a team: species, level, moves, held item, ability. */
function teamFaults(name, party) {
  const bad = [];
  if (!(party.length >= 1 && party.length <= 6)) bad.push(`${name}: ${party.length}마리`);
  party.forEach((m, i) => {
    const at = `${name} ${i + 1}`;
    if (!shared.pokedex.species[m.key]) bad.push(`${at}: 없는 종 ${m.key}`);
    if (!(m.level >= 1 && m.level <= 100)) bad.push(`${at}: 레벨 ${m.level}`);
    if (m.moves && !(m.moves.length >= 1 && m.moves.length <= 4 && m.moves.every((x) => shared.moves[x]))) bad.push(`${at}: 기술 ${m.moves}`);
    if (m.heldItem && !shared.items[m.heldItem]) bad.push(`${at}: 도구 ${m.heldItem}`);
    if (m.ability && !shared.abilities[m.ability]) bad.push(`${at}: 특성 ${m.ability}`);
  });
  return bad;
}

/** A save that has come as far as `id`, with every badge and machine when the story is over. */
function saveAt(id, { over = false, done = [] } = {}) {
  const at = story.stages.findIndex((s) => s.id === id);
  const rs = Object.assign(createEmptyRegionState('unova'), {
    started: true, starterKey: '495', starterSlug: 'snivy', stageId: id, stageProgress: { dialogueIdx: 999, trainerIdx: 0 },
    completedStages: [...new Set([...story.stages.filter((s, i) => (over ? !s.postgame && s.id !== id : i < at)).map((s) => s.id), ...done])],
  });
  if (over) Object.assign(rs, { badges: db.rules.badges.map((b) => b.id), hms: db.rules.hms.map((h) => h.id) });
  return rs;
}

/* ------------------------------------------------------------------ everybody */

test('사람 451명: 한 번씩만 나오고 이름·직업·그림·팀이 온전하며, 기술이 없는 포켓몬이 없다', () => {
  expect([all.length, byId.size]).toEqual([451, 451]);
  const bad = all.flatMap((t) => [
    // Somebody of the story has a title instead of a job.
    ...(t.nameKo && (t.role === 'trainer' ? t.jobKo : t.titleKo) && t.prizeMult >= 1 ? [] : [`${t.id}: 빈칸`]),
    ...((t.healItems || []).filter((x) => !shared.items[x]).map((x) => `${t.id}: ${x}`)),
    ...partiesOf(t).flatMap((party) => teamFaults(t.id, party)),
  ]);
  expect(bad).toEqual([]);
  for (const t of all) for (const m of t.party) expect(createMon(db, m.key, m.level, { moves: m.moves }).moves.length, t.id).toBeGreaterThan(0);
});

test('사람 그림과 배경: 길·보스·스포츠 돔·로열하나호·분실물까지 없는 파일이 0건이다', () => {
  const faces = [...all, ...bosses, ...halls];
  expect(faces.filter((t) => !t.sprite || !asset(t.sprite)).map((t) => `${t.id}: ${t.sprite}`)).toEqual([]);
  const grounds = faces.flatMap((t) => [t.bg, t.enemyGround, t.playerGround].filter(Boolean).filter((x) => !asset(x)).map((x) => `${t.id}: ${x}`));
  expect(grounds).toEqual([]);
});

test('대사: 비지 않고 56자 이하, 괄호 조사와 남은 표시가 없다', () => {
  const bad = [];
  const look = (t, key) => {
    const text = t[key].replace(/\{(player|rival)\}/g, '○○○');
    if (!text.trim() || text.length > 56 || /[{}]|\((이|가|을|를|은|는|과|와)\)/.test(text)) bad.push(`${t.id} ${key}: ${text}`);
  };
  for (const t of [...all, ...halls, ...bosses]) for (const key of ['intro', 'outro', 'rematchLineKo', 'giftLineKo']) if (t[key] !== undefined) look(t, key);
  for (const t of all) for (const key of ['intro', 'outro']) if (!t[key]) bad.push(`${t.id}: ${key} 없음`);
  expect(bad).toEqual([]);
  // Those who ask for their lost things say a word only once they have them back.
  expect(halls.filter((t) => !t.intro).map((t) => t.id)).toEqual(rematches.lost.teams.map((t) => t.id));
});

/* ------------------------------------------------------------------ whose turn it is */

test('첫 대결 차례: 20번도로는 원작의 첫 네 사람이 앞에 서고, 관장 앞의 제자도 들어선 차례다', () => {
  const order = (id) => stage(id).trainers.map((t) => t.id);
  expect(order('un_rt020')).toEqual(['youngster_terrell', 'lass_isabel', 'youngster_petey', 'preschooler_albert', 'preschooler_lin', 'twins_lia_lily', 'nursery_aide_kimya', 'hiker_jerome']);
  expect(Object.fromEntries(story.stages.filter((s) => s.type === 'gym').map((s) => [s.boss.id, order(s.id)]))).toEqual({
    leader_cheren: ['youngster_pedro', 'lass_serena'],
    leader_roxie: ['roughneck_nicky', 'guitarist_billy_jo'],
    leader_burgh: ['harlequin_clarence', 'harlequin_jack', 'harlequin_gary', 'harlequin_anders'],
    leader_elesa: ['beauty_nikola', 'beauty_fleming', 'beauty_amp_re'],
    leader_clay: ['worker_maynard', 'worker_pasqual', 'worker_tibor', 'worker_niel', 'worker_tavarius', 'worker_noel', 'worker_friedrich'],
    leader_skyla: ['pilot_flynn', 'pilot_winslow', 'pilot_ewing', 'pilot_chase', 'pilot_elron'],
    leader_drayden: ['veteran_lucius', 'veteran_jerry', 'veteran_rhona', 'veteran_ron', 'veteran_denae'],
    leader_marlon: ['ace_trainer_doyle', 'ace_trainer_melina', 'ace_trainer_enzio', 'ace_trainer_jeanne', 'ace_trainer_santino', 'ace_trainer_sable'],
  });
  const first = new Set(story.stages.flatMap((s) => s.trainers.map((t) => t.id)));
  expect(story.stages.filter((s) => first.has(s.boss?.id)).map((s) => s.id), '보스가 길에 또 서지 않는다').toEqual([]);
});

test('골라 만나는 사람: 조건은 늘 `extraTrainers`에만 있고, 요일도 시각도 없다', () => {
  expect(story.stages.flatMap((s) => s.trainers).filter((t) => t.hm || t.seeker).map((t) => t.id), '`trainers`의 조건은 읽히지 않는다').toEqual([]);
  const extras = story.stages.flatMap((s) => (s.extraTrainers || []).map((t) => ({ ...t, at: s })));
  const hmIds = db.rules.hms.map((h) => h.id);
  const bad = extras.filter((t) => t.hours || t.days || t.seatOf || !([...[t.hm ?? []]].flat().every((h) => hmIds.includes(h)) && (t.hm !== undefined || t.seeker > 0)));
  expect(bad.map((t) => t.id)).toEqual([]);
  for (const s of story.stages) expect(mustExtras(s), s.id).toEqual([]);
});

test('마을의 사람은 이야기를 막지 않고, 이야기가 끝난 뒤에도 거리에서 만난다', () => {
  const towns = story.stages.filter((s) => s.type === 'town' && s.extraTrainers?.length);
  expect(story.stages.filter((s) => s.type === 'town' && s.trainers.length).map((s) => s.id)).toEqual([]);
  expect(towns.map((s) => s.id).sort()).toEqual(Object.values(world.config.leftInTown).flat().sort());
  for (const [townId, ids] of Object.entries(world.config.leftInTown)) {
    const town = world.towns.find((t) => t.id === townId);
    const rs = saveAt('un_pg_homecoming', { over: true, done: ids });
    const met = () => waitingTrainers(db, rs, { stage: getStage(db, rs.stageId), town }).map((x) => x.trainer.id);
    const folk = ids.flatMap((id) => stage(id).extraTrainers);
    // Somebody with a second team (`after`) brings it once the first is beaten.
    expect(met().sort(), townId).toEqual(folk.filter((t) => !t.after).map((t) => t.id).sort());
    for (const t of folk.filter((x) => x.after)) {
      rs.trainerWins = { [t.after]: 1 };
      expect(met(), t.id).toContain(t.id);
    }
    for (const id of ids) expect(['wild', 'trainer'], id).not.toContain(getStageProgressSummary(db, saveAt(id)).phase);
  }
});

/* ------------------------------------------------------------------ 59 teams that were double, triple or rotation battles */

const DOUBLE = {
  twins_lia_lily: '191:9 191:9', hooligans_rob_sal: '546:21 548:21', twins_tara_val: '546:20 548:20', backers_ava_aya: '572:24 572:24', backers_stu_art: '559:24 559:24',
  twins_sola_ana: '335:33 336:33', backers_cleo_rio: '315:40 315:40', hooligans_jim_cas: '553:42 452:42', twins_rae_ula: '333:38 333:38', twins_ally_amy: '311:60 312:60',
  backers_may_mal: '417:62 587:62',
};
const DOME = {
  backers_hawk_dar: '554:31 554:31', backers_joe_ross: '523:31 523:31', backers_masa_yas: '545:31 545:31', backers_kay_ali: '580:31 580:31', backers_ami_eira: '515:31 513:31',
  backers_hawk_dar_2: '555:45 555:45', backers_hawk_dar_3: '555:61 555:61', backers_joe_ross_2: '523:45 523:45', backers_joe_ross_3: '593:61 523:61',
  backers_masa_yas_2: '545:45 525:45', backers_masa_yas_3: '545:61 526:61', backers_les_web: '510:61 510:61', backers_alf_fred: '512:61 625:61',
  backers_kay_ali_2: '581:45 581:45', backers_kay_ali_3: '581:61 581:61', backers_ami_eira_2: '516:45 514:45', backers_ami_eira_3: '516:61 514:61',
  backers_cam_abby: '539:61 538:61', backers_ai_ciel: '547:61 549:61', backers_kat_phae: '508:61 626:61',
};
const TRIPLE = {
  lass_flo: '580:33 521:33 580:33', ace_trainer_junko: '550:39 549:39 207:39', pkmn_ranger_dianne: '636:39 136:39 329:39', motorcyclist_charles_3: '564:26 561:26 566:26',
  veteran_ron: '611:44 621:44 610:44', school_kid_edgar: '177:61 178:61 22:61', veteran_gina: '230:68 227:68 232:68', battle_girl_chan: '447:37 533:37 447:37',
  veteran_carter: '565:64 169:64 128:64', ace_trainer_corky: '28:33 521:33 599:33', parasol_lady_tyra: '351:60 135:60 272:60', team_plasma_shadow_6: '625:65 617:67 625:65',
  hoopster_derrick: '239:42 125:42 239:42', hoopster_nicolas: '240:42 126:42 240:42',
};
const ROTATION = {
  youngster_cody: '508:33 585:33 585:33', ace_trainer_kipp: '523:39 227:39 114:39', pkmn_ranger_daryl: '135:39 596:39 299:39', motorcyclist_charles: '561:26 564:26 566:26',
  veteran_denae: '621:44 611:44 610:44', school_kid_marsha: '188:61 189:61 182:61', veteran_chester: '398:68 369:68 553:68', black_belt_corey: '533:37 559:37 559:37',
  veteran_chloris: '130:64 567:64 115:64', ace_trainer_vicki: '508:33 552:33 597:33', parasol_lady_ingrid: '351:60 351:60 351:60', team_plasma_shadow_7: '354:67 625:65 625:65',
};
/** The two bikers' second teams are what they bring to a rematch: `_2` and `_4` of the original. */
const AGAIN = { motorcyclist_charles: '564:26 561:26 566:26', motorcyclist_charles_3: '561:26 564:26 566:26' };

test('비싱글 59팀 146마리: 더블 31·트리플 15·로테이션 13이 같은 포켓몬, 같은 레벨, 같은 차례로 한 마리씩 나온다', () => {
  const met = new Map([...bosses, ...all, ...halls].map((t) => [t.id, t]));
  const singles = { ...DOUBLE, ...DOME, ...TRIPLE, ...ROTATION };
  expect(Object.fromEntries(Object.keys(singles).map((id) => [id, met.get(id) && short(met.get(id).party)]))).toEqual(singles);
  expect(Object.fromEntries(Object.keys(AGAIN).map((id) => [id, short(rematches.trainers[id][0].party)]))).toEqual(AGAIN);
  const teams = [...Object.values(singles), ...Object.values(AGAIN)];
  expect([teams.length, teams.flatMap((t) => t.split(' ')).length]).toEqual([59, 146]);
  expect([DOUBLE, DOME, TRIPLE, ROTATION].map((x) => Object.keys(x).length)).toEqual([11, 20, 14, 12]);
  for (const id of Object.keys(DOME)) expect(byId.has(id), `${id}: 길에는 없다`).toBe(false);
});

test('모든 배틀은 1:1: 둘이 서는 표시가 어디에도 없고, 낱말을 고친 사람은 고쳤다고 적혀 있다', () => {
  const found = [];
  const walk = (x, path) => {
    if (!x || typeof x !== 'object') return;
    for (const [key, value] of Object.entries(x)) {
      if (['double', 'triple', 'rotation', 'tag', 'partnerParty', 'withIds'].includes(key)) found.push(`${path}.${key}`);
      walk(value, `${path}.${key}`);
    }
  };
  walk(story.stages, 'story');
  walk(rematches, 'rematches');
  expect(found).toEqual([]);
  // `트리플배틀`, `로테이션배틀` were named in what these three say.
  for (const id of ['ace_trainer_junko', 'ace_trainer_kipp', 'veteran_chloris']) expect(byId.get(id).adapted, id).toBe(true);
  const said = [...all, ...bosses, ...halls].filter((t) => /(더블|트리플|로테이션)\s*배틀/.test([t.intro, t.outro, t.rematchLineKo].join(' ')));
  expect(said.map((t) => t.id)).toEqual([]);
  expect([...all, ...halls].filter((t) => t.nameKo.includes('&') && t.party.length < 2).map((t) => t.id)).toEqual([]);
});

/* ------------------------------------------------------------------ teams met again */

test('재대결: 더 센 팀이 적힌 둘은 그 팀으로, 나머지는 첫 팀 그대로 다시 겨룬다', () => {
  expect(Object.keys(rematches.trainers)).toEqual(Object.keys(AGAIN));
  expect(rematches.again).toEqual({});
  const road = stage('un_rt020');
  const rs = { ...saveAt('un_rt020', { over: true, done: ['un_rt020'] }), metTrainers: { un_rt020: road.trainers.map((_, i) => i) } };
  expect(getRematchableTrainers(db, rs, road.id).map((t) => (t.trainer || t).id)).toContain('youngster_terrell');
  const meet = (id) => rematchTeam(db, { ...rs, bag: { 'vs-seeker': 1 }, trainerWins: { [id]: 1 } }, byId.get(id)).trainer.party;
  expect(short(meet('youngster_terrell'))).toBe(short(byId.get('youngster_terrell').party));
  const bad = Object.entries(rematches.trainers).flatMap(([id, tiers]) => tiers.flatMap((t) => teamFaults(id, t.party)));
  expect(bad).toEqual([]);
});

test('스포츠 돔 132팀과 로열하나호 20팀, 분실물 8팀: 이야기가 나아갈수록 세지고 한 번씩만 적힌다', () => {
  expect(rematches.dome.map((d) => [d.after, d.teams.length])).toEqual([['un_gym_nimbasa', 15], ['un_gym_driftveil', 20], ['un_gym_opelucid', 20], ['un_pg_homecoming', 77]]);
  expect([rematches.cruise.after, rematches.cruise.teams.length, rematches.lost.after, rematches.lost.teams.length]).toEqual(['un_gym_castelia', 20, 'un_gym_nimbasa', 8]);
  for (const id of [...rematches.dome.map((d) => d.after), rematches.cruise.after, rematches.lost.after]) expect(stage(id), id).toBeTruthy();
  const top = rematches.dome.map((d) => d.teams.map((t) => Math.max(...levels(t.party))));
  expect(top.map((t) => [Math.min(...t), Math.max(...t)])).toEqual([[24, 26], [31, 34], [45, 48], [57, 64]]);
  expect(new Set(halls.map((t) => t.id)).size).toBe(160);
  expect(halls.filter((t) => byId.has(t.id)).map((t) => t.id), '길에도 선 사람').toEqual([]);
  expect(halls.flatMap((t) => teamFaults(t.id, t.party))).toEqual([]);
});

test('챌린지 18팀: 관장 여덟, 리그 다섯, 두 번째 리그 다섯의 차례와 레벨', () => {
  const four = ['elite_four_shauntal', 'elite_four_grimsley', 'elite_four_caitlin', 'elite_four_marshal', 'champion_iris'];
  expect(challenge).toHaveLength(18);
  expect(Object.keys(rematches.gym)).toEqual(story.stages.filter((s) => s.type === 'gym').map((s) => s.boss.id));
  expect([Object.keys(rematches.league), Object.keys(rematches.leagueSecond)]).toEqual([four, four]);
  expect(Object.values(rematches.gym).map((t) => levels(t.party))).toEqual([
    [11, 11, 13], [16, 16, 18], [22, 22, 22, 24], [28, 28, 28, 30], [31, 31, 31, 33], [37, 37, 37, 39], [46, 46, 46, 48], [49, 49, 49, 51],
  ]);
  const strong = (low, high, n) => [...Array(n - 1).fill(low), high];
  expect(four.map((id) => levels(rematches.league[id].party))).toEqual([...Array(4).fill(strong(73, 75, 6)), strong(77, 79, 6)]);
  expect(four.map((id) => levels(rematches.leagueSecond[id].party))).toEqual([...Array(4).fill(strong(56, 58, 5)), strong(57, 59, 6)]);
  expect(challenge.flatMap((t) => teamFaults(`${t.kind} ${t.id}`, t.party))).toEqual([]);
  // Cheren's first gym is the only one whose Pokémon know three moves.
  expect(challenge.filter((t) => t.party.some((m) => m.moves?.length !== 4)).map((t) => `${t.kind} ${t.id}`)).toEqual(['gym leader_cheren']);
  expect(challenge.flatMap((t) => (t.healItems || []).filter((x) => !shared.items[x]))).toEqual([]);
});

/* ------------------------------------------------------------------ the two sides */

test('갈래 18곳: 세 갈래가 같은 칸을 덮고, 고르지 않은 세이브에는 기본 갈래가 놓인다', () => {
  const forked = story.stages.filter((s) => s.variants);
  expect(forked.map((s) => s.id).sort()).toEqual(['un01_bianca_starter', 'un03_colress_meet', 'un07_lacunosa_tale', 'un07_reversal_bianca', 'un08_kyurem_story', 'un08_opelucid_frozen',
    'un09_n_waterfall', 'un_black_tower', 'un_pg_city_key', 'un_pg_dragonspiral', 'un_pg_mirror_dragon', 'un_pg_ns_castle', 'un_reversal_mountain', 'un_rt004', 'un_tw_black_city',
    'un_tw_opelucid', 'un_tw_white_forest', 'un_white_treehollow']);
  for (const s of forked) {
    const { by, map } = s.variants;
    expect([by, Object.keys(map).sort()], s.id).toEqual(['variant', ['black2', 'default', 'white2']]);
    const fields = (side) => Object.keys(map[side]).sort();
    expect([fields('white2'), fields('default')], s.id).toEqual([fields('black2'), fields('black2')]);
    for (const side of ['black2', 'white2', null]) {
      const now = getStage(db, s.id, { ...saveAt(s.id), variant: side });
      for (const field of fields('default')) expect(now[field], `${s.id} ${side} ${field}`).toEqual(map[side || 'default'][field]);
      // The people of the road are the same on both sides.
      expect(now.trainers, s.id).toEqual(s.trainers);
    }
  }
  const sides = bosses.filter((b) => b.at === 'un_pg_ns_castle');
  expect(sides.flatMap((b) => partiesOf(b).flatMap((p) => teamFaults(b.id, p)))).toEqual([]);
});
