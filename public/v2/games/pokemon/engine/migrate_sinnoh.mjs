/**
 * Sinnoh's saves: its revision, and every rule that brings an older one to it. Nothing here runs for another region.
 * `region` / `config` repeat what the engine needs before `regions.json` and `sinnoh_world.json` are read, or without them.
 */
import { createEmptyStageProgress } from './progress.mjs';

const isObject = (v) => Boolean(v) && typeof v === 'object';

/**
 * Story layout revision of a save. 2 = Oreburgh City is its own stop before the mine.
 * 3 = roads 205, 208, 211, 212 and Mt. Coronet 1F are places of their own; Oak waits in Rowan's lab.
 * 4 = Team Galactic's scenes in Jubilife, Veilstone, Pastoria and Celestic Town are stages of their own, the
 * rival waits in the Survival Area, more grunts fight, and Gym Leaders hand out their TM.
 * 5 = Rowan asks for the names in the opening, Mom's two scenes are stages at home, and what a leader, a
 * commander or the rival says before a battle moved from `dialogues` to `stage.scenes`.
 * 6 = Giratina leaves the Griseous Orb behind.
 * 7 = Floaroma and Solaceon are towns of their own (they were the far end of Routes 204 and 209), and ways that
 * need a hidden move remember their first crossing (`hmPassed`).
 * 8 = Floaroma is a town without battles: its two grunts fight in the meadow, the first grunt of the Valley Windworks
 * in front of its door, and Route 205 is a road of the story. No Pokémon Center inside enemy buildings and ruins.
 * 9 = People are introduced before they matter: many talks grew (`GROWN_TALKS`), and five places joined the story
 * (Wayward Cave, two homecomings, the inner Victory Road, what is left of Team Galactic).
 * 10 = The Cycling Road is a place of its own with all eight cyclists; Routes 206 and 207 are the ground below it.
 * 11 = Wayward Cave is hidden under the Cycling Road and left to the player (`foundPlaces`); the story goes on without it.
 * 12 = Whoever walked through it while it was part of the story looks for it as well; only a save standing inside knows the way in.
 * 13 = Places with a name of their own are stages of their own: 17 of them left the road or town they were part of (the Lost Tower, the
 * Solaceon Ruins, Oreburgh Gate, the lakefronts, both halves of Routes 204, 205 and 210…). The old id stays with the far end.
 * 14 = Route 212 is cut in two as well (`rt_route_212` stays the rainy south), and three more places with a name of their own have a stage
 * of their own: the garden behind the Pokémon Mansion, the restaurant near Lake Valor and the café on Route 210.
 */
const STORY_REV = 14;

const region = {
  id: 'sinnoh',
  nameKo: '신오지방',
  gen: 4,
  playable: true,
  status: '플레이 가능',
  subtitle: '시간과 공간의 신화',
  starterIds: ['387', '390', '393'],
  totalBadges: 8,
  accentColor: '#4f6d9a',
  rivalStarter: { 387: '390', 390: '393', 393: '387' },
  startStageId: 'ch01_rowan_intro',
  startFlyId: 'TWINLEAF_TOWN',
  dexId: 'sinnoh',
  dexNameKo: '신오도감',
  playerNames: { m: '광휘', f: '빛나' },
  rivalNameKo: '용식',
  professor: { nameKo: '마박사', sprite: 'trainers/rowan.png' },
  championTitleKo: '신오지방 챔피언',
  nationalDexStageId: 'pg_rowan_lab',
  postgameFromStageId: 'pg_fight_area',
  leagueStageIds: ['ch17_e4_aaron', 'ch17_e4_bertha', 'ch17_e4_flint', 'ch17_e4_lucian', 'ch17_champion_cynthia'],
  legendsAfterStageId: 'pg_cynthia_rematch',
  roamAfterStageId: 'ch17_champion_cynthia',
  storyRev: STORY_REV,
  features: ['trainers', 'wild', 'radar', 'safari', 'honey', 'underground', 'frontier', 'battlezone', 'battleground', 'resort', 'amity', 'berries', 'finds', 'people', 'gameCorner', 'poffin', 'daycare'],
  mechanics: [],
};

const config = {
  seekerSteps: [
    { whenKo: '배틀서처를 받으면', item: 'vs-seeker' },
    { whenKo: '봉신마을에 가면', reached: 'ch08_celestic_town' },
    { whenKo: '창기둥을 지나면', cleared: 'ch13_spear_pillar' },
    { whenKo: '챔피언을 이기면', champion: true },
    { whenKo: '하드마운틴을 지키면', cleared: 'pg_stark_mountain' },
  ],
  leagueStrongerAfter: 'pg_stark_mountain',
  dexLock: { except: ['493'], textKo: '신오에 원래 살던 포켓몬을 모두 잡으면 열려요' },
};

/**
 * Rev 2: Oreburgh City (`ch02_oreburgh_city`) opens before the mine, and the mine intro lost the three
 * city lines it used to start with. A save standing on those lines moves to the city; later saves count it as visited.
 */
function migrateStoryLayout(merged, raw) {
  const rev = Number(raw.storyRev) || 1;
  if (rev >= STORY_REV) return;
  merged.storyRev = STORY_REV;
  if (merged.stageId == null) return;
  const cave = 'ch05_wayward_cave';
  if (merged.stageId === cave && !merged.foundPlaces.includes(cave)) merged.foundPlaces.push(cave);
  if (rev < 11) reachRev11(merged, rev);
  if (rev < 13) splitPlaces(merged);
  if (rev < 14) splitRoute212(merged);
}

/** Everything up to rev 11, counted in the layout of that time; `splitPlaces` takes it from there. */
function reachRev11(merged, rev) {
  if (rev < 2) splitOreburgh(merged);
  if (rev < 3) {
    splitOakScene(merged);
    // Roads this save already travelled, back when they were skipped: known places from the start.
    for (const [road, after] of Object.entries({
      rt_route_205: 'ch03_valley_windworks', rt_mt_coronet_1f: 'ch05_route_206_207', rt_route_208: 'ch05_hearthome_intro',
      rt_route_212: 'ch07_pastoria_gym', rt_route_211_east: 'ch08_celestic_ruins',
    })) {
      if (merged.completedStages.includes(after)) merged.stageProgressMemo[road] ??= createEmptyStageProgress();
    }
  }
  if (rev < 4) splitGalacticScenes(merged);
  if (rev < 5) moveTalkToBattles(merged);
  if (rev < 7) {
    splitTowns(merged);
    markPassedWays(merged);
  }
  if (rev < 8) {
    splitFloaroma(merged);
    leaveIndoorCenters(merged);
  }
  if (rev < 9) fillStoryGaps(merged);
  if (rev < 10) splitCyclingRoad(merged);
  // Jubilife's talk grew by the fisherman: a save already walking around the city stays there.
  const city = merged.stageId === 'ch02_jubilife' ? merged.stageProgress : merged.stageProgressMemo.ch02_jubilife;
  if (city?.rewardClaimed) city.dialogueIdx = 100;
  const holdsOrb = [...(merged.party || []), ...(Array.isArray(merged.boxes) ? merged.boxes : []).flat()].some((mon) => mon?.heldItem === 'griseous-orb');
  if (merged.completedStages.includes('ch14_distortion_giratina') && !holdsOrb && !(Number(merged.bag['griseous-orb']) > 0)) merged.bag['griseous-orb'] = 1;
}

/** Lines left in `dialogues` where the rest is now told right before the battle (rev 5). */
const SHORTER_INTROS = {
  ch02_route_203: 0, ch03_route_204: 4, ch03_valley_windworks: 2, ch04_galactic_eterna: 6, ch05_hearthome_gym: 2, ch06_route_209: 4,
  ch06_veilstone_gym: 2, ch07_pastoria_gym: 2, ch09_route_218_canalave: 2, ch09_canalave_gym: 2, ch09_iron_island: 6, ch10_lake_valor: 5,
  ch10_lake_verity: 5, ch11_snowpoint_gym: 2, ch12_galactic_cyrus: 19, ch12_galactic_hq: 1, ch15_sunyshore_gym: 13, pg_stark_mountain: 5,
};

/** Lines that left the front of `afterDialogues` (rev 5). */
const SHORTER_ENDINGS = { ch02_route_203: 3, ch06_route_209: 3, pg_stark_mountain: 12 };

function moveTalkToBattles(merged) {
  const num = (v) => Math.max(0, Math.floor(Number(v) || 0));
  const done = (id) => merged.completedStages.includes(id);
  const progressOf = (id) => (merged.stageId === id ? merged.stageProgress : merged.stageProgressMemo[id]);
  for (const [id, len] of Object.entries(SHORTER_INTROS)) {
    const prog = progressOf(id);
    if (prog) prog.dialogueIdx = Math.min(num(prog.dialogueIdx), len);
  }
  for (const [id, gone] of Object.entries(SHORTER_ENDINGS)) {
    const prog = progressOf(id);
    if (prog) prog.afterDialogueIdx = Math.max(0, num(prog.afterDialogueIdx) - gone);
  }
  // The names Rowan asks for come after line 5; a save past them is asked before the starter instead.
  for (const [id, at, added] of [['ch01_rowan_intro', 5, 5], ['ch01_sandgem_lab', 9, 2]]) {
    const prog = progressOf(id);
    if (prog && num(prog.dialogueIdx) >= at) prog.dialogueIdx += added;
  }

  // Mom's lines after the first battle and after the lab are told at home, on a stage of their own.
  for (const [from, home, line] of [['ch01_starter_pick', 'ch01_home_rest', 7], ['ch01_sandgem_lab', 'ch01_home_farewell', 4]]) {
    const prog = progressOf(from);
    if (done(from)) {
      if (!done(home)) merged.completedStages.push(home);
    } else if (prog && num(prog.afterDialogueIdx) >= line) {
      merged.completedStages.push(from);
      if (from === 'ch01_sandgem_lab' && !prog.rewardClaimed) {
        for (const [slug, qty] of [['poke-ball', 10], ['potion', 5]]) merged.bag[slug] = num(merged.bag[slug]) + qty;
        if (!merged.visitedFlyIds.includes('SANDGEM_TOWN')) merged.visitedFlyIds.push('SANDGEM_TOWN');
      }
      const heard = num(prog.afterDialogueIdx) - line;
      if (merged.stageId === from) {
        // All of Mom's lines heard: only the walk out was left.
        if (heard >= 5) merged.completedStages.push(home);
        else merged.stageId = home;
        merged.stageProgress = heard >= 5
          ? { ...prog, dialogueIdx: 100, afterDialogueIdx: 100, rewardClaimed: true }
          : { ...createEmptyStageProgress(), dialogueIdx: heard };
      } else {
        delete merged.stageProgressMemo[from];
        if (heard >= 5) merged.completedStages.push(home);
        else merged.stageProgressMemo[home] = { dialogueIdx: heard };
      }
    }
  }
}

/**
 * Rev 9: talks that grew. `[lines before, [at, added]…]` per list: a save past line `at` moves on by `added`, one that had
 * heard everything stays done.
 */
const GROWN_TALKS = {
  dialogueIdx: {
    ch04_eterna_forest: [5], ch04_eterna_gym: [16, [0, 3], [10, 1]], ch05_hearthome_intro: [7, [1, 4], [2, 3]], ch06_solaceon_town: [8],
    ch07_route_214_213: [3, [2, 1]], ch07_pastoria_rival: [9, [8, 1]], ch07_pastoria_galactic: [15, [14, 3]], ch08_celestic_town: [8, [4, 2]],
    ch09_iron_island: [6], pg_rowan_lab: [5, [3, 2]], pg_fight_area: [3, [0, 6]], pg_survival_rival: [2, [0, 3]], pg_shaymin: [6, [1, 3]],
    bz_route_227: [4], rt_mt_coronet_1f: [1],
  },
  afterDialogueIdx: {
    ch04_eterna_forest: [5, [3, 2]], ch04_galactic_eterna: [11, [7, 5]], ch05_route_206_207: [3], ch05_hearthome_intro: [2],
    ch06_veilstone_galactic: [14, [8, 1]], ch07_pastoria_galactic: [11, [9, -1]], ch09_canalave_gym: [10, [6, 2]], ch09_iron_island: [4],
    ch11_lake_acuity: [9, [3, 1]], ch14_distortion_giratina: [22], ch15_sunyshore_gym: [19, [8, 1]], pg_fight_area: [13, [0, 3], [4, 1]],
    pg_shaymin: [2],
  },
};
/** Places that joined the story: `[place, the next one]`. A save that has been to the next one is past it. */
const JOINED_PLACES = [['ch14_home_lab', 'ch15_route_222'], ['pg_home', 'pg_rowan_lab'],
  ['pg_victory_road_marley', 'bz_route_224']];

function fillStoryGaps(merged) {
  const num = (v) => Math.max(0, Math.floor(Number(v) || 0));
  const progressOf = (id) => (merged.stageId === id ? merged.stageProgress : merged.stageProgressMemo[id]);
  const moved = (idx, [total, ...grown], entered = false) => (idx >= total ? 100
    : idx + grown.reduce((sum, [at, added]) => sum + (at < idx || (entered && at === idx) ? added : 0), 0));
  for (const [key, talks] of Object.entries(GROWN_TALKS)) {
    for (const [id, talk] of Object.entries(talks)) {
      const prog = progressOf(id);
      if (!prog) continue;
      // The building already entered (`visits[].at`) is the line it stands before.
      const inside = key === 'dialogueIdx' && prog.enteredAt > 0;
      prog[key] = moved(num(prog[key]), talk, inside);
      if (inside) prog.enteredAt = moved(num(prog.enteredAt), talk, true);
    }
  }
  const heat = progressOf('pg_stark_mountain')?.scenes;
  if (heat?.wildBoss) heat.wildBoss = moved(num(heat.wildBoss), [14, [0, 8]]);
  for (const [place, next] of JOINED_PLACES) {
    const been = merged.completedStages.includes(next) || progressOf(next);
    if (been && !merged.completedStages.includes(place)) merged.completedStages.push(place);
  }
}

/** Rev 7: the end of Route 204 is Floaroma Town, the end of Route 209 is Solaceon Town. */
function splitTowns(merged) {
  const num = (v) => Math.max(0, Math.floor(Number(v) || 0));
  const memo = merged.stageProgressMemo;
  const done = (id) => merged.completedStages.includes(id);
  const finish = (id) => { if (!done(id)) merged.completedStages.push(id); };
  const progressOf = (id) => (merged.stageId === id ? merged.stageProgress : memo[id]);
  /** The road is behind the save; what is left of it is told in the town. */
  const moveOn = (road, town, prog) => {
    finish(road);
    if (merged.stageId === road) {
      merged.stageId = town;
      merged.stageProgress = { ...createEmptyStageProgress(), ...prog };
    } else {
      delete memo[road];
      memo[town] = prog;
    }
  };

  const [r204, floaroma] = ['ch03_route_204', 'ch03_floaroma_town'];
  const met = merged.metTrainers[r204];
  if (met?.some((i) => i >= 5)) {
    merged.metTrainers[floaroma] = met.filter((i) => i >= 5).map((i) => i - 5);
    merged.metTrainers[r204] = met.filter((i) => i < 5);
  }
  const p204 = progressOf(r204);
  if (done(r204)) finish(floaroma);
  else if (p204 && num(p204.trainerIdx) >= 5) {
    const scene = num(p204.scenes?.['trainer:5']);
    const battle = merged.stageId === r204 && merged.activeBattle?.kind === 'trainer' && !merged.activeBattle.rematch;
    if (battle || scene || num(p204.trainerIdx) > 5) {
      if (battle) merged.activeBattle = null;
      moveOn(r204, floaroma, { dialogueIdx: 3, enteredAt: 3, trainerIdx: num(p204.trainerIdx) - 5, scenes: { 'trainer:0': scene },
        afterDialogueIdx: num(p204.afterDialogueIdx) });
    } else p204.afterDialogueIdx = 0; // the last road trainer is beaten, the grunts were not met yet
  }

  const [r209, solaceon] = ['ch06_route_209', 'ch06_solaceon_town'];
  const p209 = progressOf(r209);
  const line = num(p209?.afterDialogueIdx); // four lines in the ruins, the way back, the fisherman
  if (done(r209)) finish(solaceon);
  else if (line >= 5) {
    p209.afterDialogueIdx = line - 5;
    finish(solaceon);
    if (!merged.hms.includes('defog')) merged.hms.push('defog');
    if (!merged.visitedFlyIds.includes('SOLACEON_TOWN')) merged.visitedFlyIds.push('SOLACEON_TOWN');
  } else if (line > 0) moveOn(r209, solaceon, { dialogueIdx: 3 + line, enteredAt: 3 });

  if (merged.lastCenterStageId === r204 || merged.lastCenterStageId === 'ch03_valley_windworks') merged.lastCenterStageId = floaroma;
  if (merged.lastCenterStageId === r209) merged.lastCenterStageId = solaceon;
}

/**
 * Rev 8: Floaroma (3 lines, 2 grunts, 6 lines) → the town, the meadow and the talk with the girl; the Windworks lost
 * its first grunt to the new stage before the door; Route 205 stands between the Windworks and Eterna Forest.
 * Whatever a save went through counts as done, also where the new order puts something before it.
 */
function splitFloaroma(merged) {
  const [town, door, meadow, works, road, forest] = ['ch03_floaroma_town', 'ch03_windworks_gate', 'side_floaroma_meadow',
    'ch03_valley_windworks', 'rt_route_205', 'ch04_eterna_forest'];
  const DONE = { dialogueIdx: 100, afterDialogueIdx: 100, trainerIdx: 100, rewardClaimed: true };
  const num = (v) => Math.max(0, Math.floor(Number(v) || 0));
  const memo = merged.stageProgressMemo;
  const live = (id) => merged.stageId === id;
  const done = (id) => merged.completedStages.includes(id);
  const progressOf = (id) => (live(id) ? merged.stageProgress : memo[id]);
  const been = (id) => done(id) || Boolean(progressOf(id));
  const finish = (...ids) => {
    for (const id of ids) {
      if (!done(id)) merged.completedStages.push(id);
      if (live(id)) merged.stageProgress = { ...createEmptyStageProgress(), ...DONE };
      else delete memo[id];
    }
  };
  const fight = merged.activeBattle && !merged.activeBattle.outcome && !merged.activeBattle.rematch ? merged.activeBattle : null;

  const metGrunts = merged.metTrainers[town];
  delete merged.metTrainers[town];
  if (metGrunts) merged.metTrainers[meadow] = metGrunts;
  const metWorks = merged.metTrainers[works] || [];
  if (metWorks.includes(0)) merged.metTrainers[door] = [0];
  if (metWorks.length) merged.metTrainers[works] = metWorks.filter((i) => i > 0).map((i) => i - 1);

  // 1. Floaroma Town: the old stage ends with the key in hand.
  const p = progressOf(town);
  if (done(town) || been(works) || done(forest)) {
    finish(town, door, meadow);
  } else if (p) {
    const said = num(p.afterDialogueIdx);
    const inMeadow = p.enteredAt != null || num(p.trainerIdx) > 0;
    if (!inMeadow) p.dialogueIdx = Math.min(num(p.dialogueIdx), 2); // the girl's lines are new
    else if (said >= 3) {
      finish(town, door, meadow); // the honey was given; the girl was talking
      merged.bag.honey = num(merged.bag.honey) + 10;
    } else {
      // Among the grunts: the same line, trainer or battle, in the meadow.
      const here = { dialogueIdx: 100, trainerIdx: num(p.trainerIdx), scenes: { ...p.scenes }, afterDialogueIdx: said };
      const wasLive = live(town);
      if (wasLive) {
        merged.stageId = meadow;
        merged.stageProgress = { ...createEmptyStageProgress(), ...here };
        if (fight?.stageId === town) fight.stageId = meadow;
      } else memo[meadow] = here;
      finish(town, door);
    }
  }
  if (done(town) && !merged.visitedFlyIds.includes('FLOAROMA_TOWN')) merged.visitedFlyIds.push('FLOAROMA_TOWN');

  // 2. The Windworks: the grunt at the door was the first of three.
  const pw = !done(works) && progressOf(works);
  if (pw) {
    if (live(works) && fight?.kind === 'trainer' && !num(pw.trainerIdx)) merged.activeBattle = null;
    pw.trainerIdx = Math.max(0, num(pw.trainerIdx) - 1);
  }

  // 3. Route 205: never a wall for whoever is in the forest or past it; the trainers stay where they are.
  const pr = progressOf(road);
  if (!done(road) && !done(forest) && been(forest)) finish(road);
  else if (pr && (num(pr.dialogueIdx) > 0 || done(works))) pr.dialogueIdx = 100;
  else if (!pr && !done(road) && done(works)) memo[road] = { dialogueIdx: 100 }; // the bridge is free: nobody to talk about it
}

/** The cyclists in the order they are met riding down, and the first three trainers Routes 206 and 207 used to have. */
const CYCLISTS = ['cyclist_axel', 'cyclist_megan', 'cyclist_james', 'cyclist_nicole', 'cyclist_john', 'cyclist_ryan', 'cyclist_rachel', 'cyclist_kayla'];
const OLD_206 = ['cyclist_john', 'cyclist_axel', 'cyclist_ryan'];

/**
 * Rev 10: three cyclists of `ch05_route_206_207` and the five met there by choice stand on `ch05_cycling_road`. Who had all three behind
 * them (or was in the cave below) is past the road, and whoever is left on it can still be met by choice; anybody else rides on
 * from the first cyclist not beaten yet. Beaten ones are remembered by id (`trainersStay`), so nobody pays twice.
 */
function splitCyclingRoad(merged) {
  const [road, ground, cave] = ['ch05_cycling_road', 'ch05_route_206_207', 'ch05_wayward_cave'];
  const num = (v) => Math.max(0, Math.floor(Number(v) || 0));
  const memo = merged.stageProgressMemo;
  const done = (id) => merged.completedStages.includes(id);
  const live = merged.stageId === ground;
  const prog = live ? merged.stageProgress : memo[ground];
  const beaten = done(ground) ? OLD_206.length : num(prog?.trainerIdx);
  const past = beaten >= OLD_206.length || (!prog && (done(cave) || merged.stageId === cave || Boolean(memo[cave])));

  for (const id of OLD_206.slice(0, beaten)) merged.trainerWins[id] ??= 0;
  const met = merged.metTrainers[ground] || [];
  delete merged.metTrainers[ground];
  const below = met.filter((i) => i >= OLD_206.length).map((i) => i - OLD_206.length);
  if (below.length) merged.metTrainers[ground] = below;
  const onRoad = CYCLISTS.flatMap((id, i) => (merged.trainerWins[id] != null || met.some((k) => OLD_206[k] === id) ? [i] : []));
  if (onRoad.length) merged.metTrainers[road] = onRoad;

  const next = CYCLISTS.findIndex((id) => merged.trainerWins[id] == null);
  if (past) {
    if (!done(road)) merged.completedStages.push(road);
    if (prog) Object.assign(prog, { dialogueIdx: 100, trainerIdx: Math.max(0, beaten - OLD_206.length, num(prog.trainerIdx) - OLD_206.length) });
  } else if (prog) {
    const here = { dialogueIdx: num(prog.dialogueIdx), trainerIdx: next };
    if (live) {
      merged.stageId = road;
      merged.stageProgress = { ...createEmptyStageProgress(), ...here };
    } else {
      delete memo[ground];
      memo[road] = here;
    }
  }

  // A battle going on there: against the same person, counted in the same way.
  const fight = live && !merged.activeBattle?.outcome && (merged.activeBattle?.stageId ?? ground) === ground ? merged.activeBattle : null;
  if (!fight) return;
  if (!past) fight.stageId = road;
  if (fight.kind !== 'trainer') return;
  const who = CYCLISTS.indexOf(fight.meet?.id || fight.enemyTrainer?.id || OLD_206[fight.trainerIdx]);
  if (who < 0) {
    if (Number.isInteger(fight.trainerIdx)) fight.trainerIdx = Math.max(0, fight.trainerIdx - OLD_206.length);
    return;
  }
  if (!merged.metTrainers[road]?.includes(who)) merged.metTrainers[road] = [...(merged.metTrainers[road] || []), who].sort((a, b) => a - b);
  if (past) {
    fight.trainerIdx = null;
    return;
  }
  fight.trainerIdx = who;
  if (merged.trainerWins[CYCLISTS[who]] != null) return; // a rematch stays one
  if (who === next) {
    delete fight.meet;
    delete fight.rematch;
  } else Object.assign(fight, { rematch: true, meet: { id: CYCLISTS[who], tier: 0, first: true } });
}

/** Rev 13: who counted for the road and stands somewhere else now, `[old stage, index there, id]`. Everybody else who moved was met by choice. */
const MOVED_TRAINERS = [
  ['ch02_oreburgh_mine', 2, 'picnicker_diana'], ['rt_route_205', 4, 'fisherman_joseph'],
  ['ch06_route_209', 3, 'youngster_oliver'], ['ch06_route_209', 4, 'pokefan_leonard'],
];
/** The Lost Tower from the second floor up. */
const TOWER_CLIMB = ['youngster_oliver', 'pokefan_leonard', 'roughneck_kirby', 'pokefan_rebekah', 'young_couple_mike_and_nat', 'belle_and_pa_beth_and_bob'];

/**
 * Story roads cut in two: the first `count` trainers of `old` stand at `front`, `way` lies between or behind them, `next` is the story
 * place after both. `lines` = which of the old opening lines are told where, `[first, how many]`.
 */
const CUT_ROADS = [
  { old: 'ch03_route_204', front: 'ch03_route_204_south', count: 3, way: 'rt_ravaged_path', next: 'ch03_floaroma_town', lines: { ch03_route_204: [0, 4] } },
  { old: 'ch07_route_214_213', front: 'ch07_route_214', count: 4, way: 'rt_valor_lakefront', next: 'ch07_pastoria_rival',
    lines: { rt_valor_lakefront: [0, 3], ch07_route_214_213: [3, 1] } },
  { old: 'ch11_route_216_217', front: 'ch11_route_216', count: 3, way: 'rt_acuity_lakefront', next: 'ch11_snowpoint_gym',
    lines: { ch11_route_216: [0, 3], ch11_route_216_217: [4, 1] } },
];
/** Every place that lost a part of itself. */
const SPLIT_PLACES = ['ch02_route_203', 'ch02_oreburgh_mine', 'ch03_route_204', 'rt_route_205', 'ch05_route_206_207', 'ch06_route_209', 'ch06_solaceon_town',
  'solaceon', 'ch06_route_210_215', 'ch07_route_214_213', 'rt_route_212', 'ch11_route_216_217', 'pg_giratina'];

/** Everything said and done: more than any place has. */
const ALL = 100;

/** A save's places, as the last two rules ask for them and write them down. */
function placesIn(merged) {
  const num = (v) => Math.max(0, Math.floor(Number(v) || 0));
  const memo = merged.stageProgressMemo;
  const done = (id) => merged.completedStages.includes(id);
  const progressOf = (id) => (merged.stageId === id ? merged.stageProgress : memo[id]);
  const been = (id) => done(id) || Boolean(progressOf(id));
  const put = (id, prog) => {
    const full = { ...createEmptyStageProgress(), ...prog };
    if (merged.stageId === id) merged.stageProgress = full;
    else memo[id] = full;
  };
  const finish = (id) => {
    if (!done(id)) merged.completedStages.push(id);
    if (merged.stageId === id) put(id, { dialogueIdx: ALL, afterDialogueIdx: ALL, trainerIdx: ALL, bossDone: true, rivalDone: true, rewardClaimed: true });
    else delete memo[id];
  };
  /** A way behind the save: known, and what is said there was heard. */
  const know = (id) => { if (!been(id)) put(id, { dialogueIdx: ALL }); };
  /** The unfinished rest of `old` goes on at `id`. */
  const goOn = (old, id, prog) => {
    if (merged.stageId === old) merged.stageId = id;
    else delete memo[old];
    put(id, prog);
    if (merged.stageId === id) delete memo[id];
  };
  /** Steps in the grass towards the next trainer. */
  const steps = ({ wildWins, wildSteps, wildNeed }) => ({ wildWins: num(wildWins), wildSteps: num(wildSteps), ...(Number.isFinite(wildNeed) ? { wildNeed } : {}) });
  return { num, memo, done, progressOf, been, put, finish, know, goOn, steps };
}

/**
 * Rev 13. What a save went through counts as done (a new story road) or known (a new way, nothing told there again); one that stands in
 * the middle goes on at the same trainer or line, in the part where that is now. The Lost Tower is a choice and stays to be climbed,
 * from the first trainer not beaten yet. Items, presents and beaten trainers are remembered by id and need nothing.
 */
function splitPlaces(merged) {
  const { num, memo, done, progressOf, been, put, finish, know, goOn, steps } = placesIn(merged);
  const from = merged.stageId;
  const beaten = (id) => merged.trainerWins[id] != null;
  const heard = (line, [first, count]) => (line - first >= count ? ALL : Math.max(0, line - first));

  // A won battle the story has not counted yet, and one still going on.
  const { lastBattle: last } = merged.stageProgress;
  delete merged.stageProgress.lastBattle;
  const fight = !merged.activeBattle?.outcome && (merged.activeBattle?.stageId ?? from) === from ? merged.activeBattle : null;
  const movedOne = (battle) => {
    if (battle?.kind !== 'trainer') return null;
    const foe = battle.meet?.id || battle.enemyTrainer?.id;
    return MOVED_TRAINERS.find(([old, at, id]) => old === from && (foe ? foe === id : battle.trainerIdx === at))?.[2] || null;
  };
  const wonMoved = last?.rematch ? null : movedOne(last);
  if (wonMoved) merged.trainerWins[wonMoved] ??= 0;

  // 1. People: the four who left the story of their road, and the numbers of everybody met.
  const met = (id, list) => {
    if (list.length) merged.metTrainers[id] = list;
    else delete merged.metTrainers[id];
  };
  for (const [old, at, id] of MOVED_TRAINERS) {
    if (done(old) || num(progressOf(old)?.trainerIdx) > at) merged.trainerWins[id] ??= 0;
    met(old, (merged.metTrainers[old] || []).filter((i) => i !== at));
  }
  for (const { old, front, count } of CUT_ROADS) {
    const list = merged.metTrainers[old] || [];
    met(front, list.filter((i) => i < count));
    met(old, list.filter((i) => i >= count).map((i) => i - count));
  }
  met('side_lost_tower', TOWER_CLIMB.flatMap((id, i) => (beaten(id) ? [i] : [])));
  met('ch06_solaceon_ruins', beaten('ruin_maniac_karl') ? [0] : []);

  // 2. Ways and side places next to a road that keeps its story.
  if (done('ch02_route_203') || been('ch02_oreburgh_city')) know('rt_oreburgh_gate');
  if (been('ch04_eterna_gym')) know('rt_route_205_north');
  if (been('pg_giratina')) know('rt_sendoff_spring');
  const mine = !done('ch02_oreburgh_mine') && progressOf('ch02_oreburgh_mine');
  if (mine) {
    // Three lines of the leader are told after the two workers now: as many as were heard before them stay heard.
    const talk = num(mine.dialogueIdx);
    Object.assign(mine, {
      dialogueIdx: Math.min(talk, 2), trainerIdx: Math.min(num(mine.trainerIdx), 2), afterDialogueIdx: Math.min(3, Math.max(0, talk - 2)) + num(mine.afterDialogueIdx),
    });
  }
  const r205 = !done('rt_route_205') && progressOf('rt_route_205');
  if (r205) r205.trainerIdx = Math.min(num(r205.trainerIdx), 4);
  const r209 = !done('ch06_route_209') && progressOf('ch06_route_209');
  if (r209) Object.assign(r209, { trainerIdx: Math.min(num(r209.trainerIdx), 3), dialogueIdx: Math.min(num(r209.dialogueIdx), 2) });
  if (TOWER_CLIMB.every(beaten) || ['tower_spell', 'tower_cleanse'].every((id) => merged.people?.done?.includes(id))) finish('side_lost_tower');
  else if (TOWER_CLIMB.some(beaten)) put('side_lost_tower', { trainerIdx: TOWER_CLIMB.findIndex((id) => !beaten(id)) });

  // 3. Solaceon Town ends with the old man's words; Defog waits at the end of the ruins.
  const [town, ruins] = ['ch06_solaceon_town', 'ch06_solaceon_ruins'];
  const inTown = progressOf(town);
  const line = num(inTown?.dialogueIdx);
  if (done(town) || been('ch06_route_210_215')) {
    finish(ruins);
    if (!merged.hms.includes('defog')) merged.hms.push('defog');
  } else if (line >= 3) {
    if (line > 3 || inTown.enteredAt === 3) goOn(town, ruins, { dialogueIdx: ALL, trainerIdx: 1, wildWins: 1, afterDialogueIdx: Math.min(line - 3, 4) });
    finish(town);
    if (!merged.visitedFlyIds.includes('SOLACEON_TOWN')) merged.visitedFlyIds.push('SOLACEON_TOWN');
  }

  // 4. Routes 206 and 207, Routes 210 and 215: nobody of the story stands in the first part.
  for (const [old, way, next, intro] of [['ch05_route_206_207', 'rt_route_206', 'ch05_hearthome_intro', 1], ['ch06_route_210_215', 'rt_route_210', 'ch06_veilstone_gym', 5]]) {
    const prog = progressOf(old);
    const talk = num(prog?.dialogueIdx);
    if (prog && !done(old) && !been(next) && talk < intro && !num(prog.trainerIdx) && !num(prog.afterDialogueIdx)) {
      goOn(old, way, { dialogueIdx: talk });
      continue;
    }
    if (prog || been(next) || done(old)) know(way);
    if (prog && !done(old)) prog.dialogueIdx = Math.max(0, talk - intro);
  }
  if (been('ch08_celestic_town')) know('rt_route_210_north');

  // 5. The roads cut in two.
  let gone = 0;
  for (const { old, front, count, way, next, lines } of CUT_ROADS) {
    const prog = done(old) ? null : progressOf(old);
    const idx = num(prog?.trainerIdx);
    const talk = num(prog?.dialogueIdx);
    if (prog && idx < count && !been(next)) {
      goOn(old, front, { ...steps(prog), trainerIdx: idx, dialogueIdx: lines[front] ? heard(talk, lines[front]) : talk && ALL });
      for (const [id, part] of Object.entries(lines)) if (id !== front && heard(talk, part)) put(id, { dialogueIdx: heard(talk, part) });
      continue;
    }
    if (!prog && !done(old) && !been(next)) continue;
    finish(front);
    know(way);
    if (from === old) gone = count;
    if (!prog) continue;
    const { [`trainer:${count}`]: scene, ...scenes } = prog.scenes || {};
    Object.assign(prog, { trainerIdx: Math.max(0, idx - count), dialogueIdx: heard(talk, lines[old]), ...(prog.scenes ? { scenes: { ...scenes, ...(scene ? { 'trainer:0': scene } : {}) } } : {}) });
  }
  // The rival at Lake Acuity's cliff spoke at the end of Route 217: whoever hears him stands there.
  const [snow, cliff] = ['ch11_route_216_217', 'rt_acuity_lakefront'];
  const said = done(snow) ? 0 : num(progressOf(snow)?.afterDialogueIdx);
  if (said) {
    goOn(snow, cliff, { dialogueIdx: said });
    finish(snow);
  }

  // 6. Where the player stands: a finished place is finished in every count, and nothing points at what is not here any more.
  if (SPLIT_PLACES.includes(from) && done(merged.stageId)) finish(merged.stageId);
  if (SPLIT_PLACES.includes(from) || SPLIT_PLACES.includes(merged.stageProgress.enteredFrom)) delete merged.stageProgress.enteredFrom;
  const indexNow = (idx) => (Number.isInteger(idx) && idx >= gone ? idx - gone : null);
  if (last && !wonMoved) merged.stageProgress.lastBattle = last.stageId === from ? { ...last, stageId: merged.stageId, trainerIdx: indexNow(last.trainerIdx) } : last;
  if (fight) {
    fight.stageId = merged.stageId;
    const who = movedOne(fight);
    if (fight.kind === 'trainer') fight.trainerIdx = who ? null : indexNow(fight.trainerIdx);
    if (who && !beaten(who)) Object.assign(fight, { rematch: true, meet: { id: who, tier: 0, first: true } });
  }
  if (SPLIT_PLACES.includes(merged.dowsing)) {
    const here = merged.dowsing === from || (from === town && merged.dowsing === 'solaceon');
    if (!here) merged.dowsing = null;
    else if (merged.stageId !== from) merged.dowsing = merged.stageId;
  }
  if (SPLIT_PLACES.includes(merged.radar?.stageId) && !(merged.radar.spot === 'main' && ['ch02_route_203', 'ch06_route_209'].includes(merged.radar.stageId))
    && !(merged.radar.stageId === 'rt_route_212' && merged.radar.spot !== 'garden')) delete merged.radar;
  if (SPLIT_PLACES.includes(merged.seeker?.place)) merged.seeker = { ...merged.seeker, ready: [] };
}

/** Rev 14: who stands on the dry half of Route 212, its two story trainers first, and what lives only there. */
const NORTH_212 = ['gentleman_jeremy', 'policeman_caleb', 'rich_boy_jason', 'lady_melissa', 'socialite_reina', 'policeman_bobby', 'policeman_alex', 'policeman_dylan'];
const WILD_NORTH_212 = ['315', '183', '397', '280', '281', '235'];
/** Rooms that opened from a place and counted as that place: `[room, place, who is there]`. */
const ROOMS = [
  ['rt_trophy_garden', 'rt_pokemon_mansion', []],
  ['rt_restaurant', 'rt_valor_lakefront', ['artist_ismael', 'rich_boy_roman', 'gentleman_leonardo', 'collector_eugene', 'school_kid_esteban', 'veteran_emanuel',
    'cameraman_darryl', 'pi_kendrick', 'scientist_emilio']],
  ['rt_cafe_cabin', 'rt_route_210', ['collector_fernando', 'collector_edwin', 'waitress_kati']],
];

/**
 * Rev 14. Both halves of Route 212 are ways, open at both ends. A save on it stands where the battle, the radar or the next trainer is;
 * a finished one stays in the south. Whoever has been in a place knows the rooms that open from it, and a battle there goes on inside.
 */
function splitRoute212(merged) {
  const { num, done, progressOf, been, put, finish, know, steps } = placesIn(merged);
  const [south, north] = ['rt_route_212', 'rt_route_212_north'];
  const from = merged.stageId;
  const fight = !merged.activeBattle?.outcome && (merged.activeBattle?.stageId ?? from) === from ? merged.activeBattle : null;
  const foe = fight && (fight.meet?.id || fight.enemyTrainer?.id || fight.enemySide?.team?.[0]?.key);
  const { radar } = merged;
  const list = merged.metTrainers[south] || [];
  const met = (id, idxs) => {
    if (idxs.length) merged.metTrainers[id] = idxs;
    else delete merged.metTrainers[id];
  };

  if (been(south)) {
    const prog = progressOf(south);
    const idx = done(south) ? ALL : num(prog.trainerIdx);
    if (from === south) {
      const { lastBattle: last } = prog;
      const won = last?.stageId === south && !last.rematch && Number.isInteger(last.trainerIdx) ? last.trainerIdx : null;
      const up = foe ? NORTH_212.includes(foe) || WILD_NORTH_212.includes(foe)
        : won !== null ? won < 2
          : radar?.stageId === south ? radar.spot === 'north' : idx < 2;
      const indexNow = (i) => (Number.isInteger(i) && (i < 2) === up ? i - (up ? 0 : 2) : null);
      if (up) merged.stageId = north;
      if (last?.stageId === south) prog.lastBattle = { ...last, stageId: merged.stageId, trainerIdx: indexNow(last.trainerIdx) };
      if (fight) {
        fight.stageId = merged.stageId;
        if (fight.kind === 'trainer') fight.trainerIdx = indexNow(fight.trainerIdx);
      }
    }
    // The first two trainers hold the north, the other two the south; the steps taken lead to the next one.
    const { lastBattle } = prog || {};
    const said = { dialogueIdx: num(prog?.dialogueIdx) && ALL };
    if (done(south)) {
      if (merged.stageId === north) finish(south);
      finish(north);
    } else {
      put(south, { ...said, ...(idx >= 2 ? steps(prog) : {}), trainerIdx: Math.max(0, idx - 2) });
      if (idx >= 2) finish(north);
      else put(north, { ...said, ...steps(prog), trainerIdx: idx });
    }
    if (from === south && lastBattle) merged.stageProgress.lastBattle = lastBattle;
  }
  met(north, list.filter((i) => i < 2));
  met(south, list.filter((i) => i >= 2).map((i) => i - 2));
  if (radar?.stageId === south) {
    if (from === south && (radar.spot === 'north') === (merged.stageId === north)) merged.radar = { ...radar, stageId: merged.stageId, spot: 'main' };
    else delete merged.radar;
  }
  if (merged.dowsing === south) merged.dowsing = from === south ? merged.stageId : null;
  if (merged.seeker?.place === south) {
    const up = merged.stageId === north;
    merged.seeker = { place: merged.stageId, ready: from === south ? merged.seeker.ready.filter((id) => NORTH_212.includes(id) === up) : [] };
  }

  for (const [room, place, people] of ROOMS) {
    const inside = from === place && (people.length ? people.includes(foe) : fight?.kind === 'wild' || radar?.stageId === place);
    if (inside) {
      const left = merged.stageProgress;
      merged.stageId = room;
      if (!done(place)) put(place, left);
      merged.stageProgress = { ...createEmptyStageProgress(), dialogueIdx: ALL };
      if (fight) fight.stageId = room;
      if (merged.dowsing === place) merged.dowsing = null;
      if (merged.seeker?.place === place) merged.seeker = { place: room, ready: merged.seeker.ready.filter((id) => people.includes(id)) };
    } else if (been(place)) know(room);
    if (radar?.stageId === place && radar.spot === 'garden') {
      if (inside) merged.radar = { ...radar, stageId: room, spot: 'main' };
      else delete merged.radar;
    }
    if (from === place && !inside && merged.seeker?.place === place) merged.seeker = { ...merged.seeker, ready: merged.seeker.ready.filter((id) => !people.includes(id)) };
  }
}

/** Places that left Sinnoh with the legends of Kanto and Hoenn, and where a save standing there wakes up. */
const GONE_PLACES = {
  pg_oak_eterna: 'ch04_eterna_gym', pg_regirock: 'pg_snowpoint_temple', pg_regice: 'pg_snowpoint_temple', pg_registeel: 'pg_snowpoint_temple',
};
const OTHER_REGION_LEGENDS = ['144', '145', '146', '377', '378', '379'];

/**
 * The legendary birds and the three Regis live in other regions now. Runs on every load, whatever the `storyRev`: a device with
 * the older game may still write these places into a shared save. Caught ones and the Pokédex stay as they are.
 */
function leaveOtherRegions(merged) {
  if (isObject(merged.roamers)) {
    merged.roamers = Object.fromEntries(Object.entries(merged.roamers).filter(([key]) => !OTHER_REGION_LEGENDS.includes(key)));
  }
  const fight = merged.activeBattle;
  const foe = fight?.enemySide?.team?.[fight.enemySide.activeIdx || 0];
  if (['wild', 'wildBoss'].includes(fight?.kind) && OTHER_REGION_LEGENDS.includes(String(foe?.key))) merged.activeBattle = null;
  else if (GONE_PLACES[fight?.stageId]) fight.stageId = GONE_PLACES[fight.stageId];

  merged.completedStages = merged.completedStages.filter((id) => !GONE_PLACES[id]);
  for (const id of Object.keys(GONE_PLACES)) {
    delete merged.stageProgressMemo[id];
    delete merged.metTrainers[id];
  }
  if (GONE_PLACES[merged.dowsing]) merged.dowsing = null;
  if (GONE_PLACES[merged.lastCenterStageId]) merged.lastCenterStageId = GONE_PLACES[merged.lastCenterStageId];
  const home = GONE_PLACES[merged.stageId];
  if (!home) return;
  merged.stageId = home;
  merged.stageProgress = { ...createEmptyStageProgress(), ...(merged.completedStages.includes(home)
    ? { dialogueIdx: 100, afterDialogueIdx: 100, trainerIdx: 100, bossDone: true, rivalDone: true, wildBossDone: true, rewardClaimed: true }
    : merged.stageProgressMemo[home]) };
  delete merged.stageProgressMemo[home];
}

/** Rev 8: these places have no Pokémon Center any more; the town around them has. */
function leaveIndoorCenters(merged) {
  const town = {
    ch04_galactic_eterna: 'ch04_eterna_gym', ch08_celestic_ruins: 'ch08_celestic_town', ch12_galactic_hq: 'ch06_veilstone_gym',
  }[merged.lastCenterStageId];
  if (town) merged.lastCenterStageId = town;
}

/** Ways that need a hidden move (`world.hmPaths`) and the places that prove a save went through. */
const HM_WAYS = {
  ravaged_path: ['ch03_route_204'], eterna_building: ['ch04_galactic_eterna'], old_chateau: ['ev_rotom'],
  route_210_fog: ['ch08_celestic_town'], route_218_sea: ['ch09_route_218_canalave'],
  coronet_west: ['rt_route_211', 'rt_mt_coronet_1f'], coronet_east: ['rt_route_211_east', 'rt_mt_coronet_1f'],
  coronet_north: ['ch11_route_216_217'], lake_acuity_cliff: ['ch11_lake_acuity'], coronet_climb: ['ch13_mt_coronet_climb'],
  route_223_sea: ['ch16_route_223'], league_waterfall: ['ch16_victory_road'], victory_road: ['ch17_e4_aaron'],
  route_226_sea: ['bz_route_226'], route_230_sea: ['bz_route_230'], stark_mountain: ['pg_stark_mountain'],
};

function markPassedWays(merged) {
  const been = (id) => merged.completedStages.includes(id) || merged.stageId === id || Boolean(merged.stageProgressMemo[id]);
  for (const [way, places] of Object.entries(HM_WAYS)) {
    if (places.every(been) && !merged.hmPassed.includes(way)) merged.hmPassed.push(way);
  }
}

/** Key items a stage hands out (its `rewardItems`). A save that cleared the stage before they were there gets them too. */
const KEY_GIFTS = {
  'exp-share': 'ch01_sandgem_lab', 'town-map': 'ch02_jubilife', 'old-rod': 'ch02_jubilife', bicycle: 'ch04_galactic_eterna',
  'works-key': 'side_floaroma_meadow', 'vs-seeker': 'ch05_route_206_207', 'good-rod': 'ch06_route_209', 'super-rod': 'pg_fight_area',
  'poke-radar': 'pg_rowan_lab', 'dowsing-machine': 'ch05_route_206_207',
};

function giveKeyItems(merged) {
  for (const [slug, id] of Object.entries(KEY_GIFTS)) {
    const given = merged.completedStages.includes(id) || merged.stageProgressMemo[id]?.rewardClaimed === true
      || (merged.stageId === id && merged.stageProgress.rewardClaimed === true);
    if (given && !(Number(merged.bag[slug]) > 0)) merged.bag[slug] = 1;
  }
}

/** Trainers that joined a stage in rev 4: `[count before, count now, how many of them stand in front]`. */
const JOINED_TRAINERS = {
  ch03_route_204: [5, 7, 0], ch03_valley_windworks: [2, 3, 1], ch09_iron_island: [5, 6, 0], ch10_lake_valor: [1, 3, 0],
  ch10_lake_verity: [1, 4, 0], ch12_galactic_cyrus: [0, 3, 3], ch12_galactic_hq: [0, 2, 2], ch13_spear_pillar: [1, 3, 2],
  pg_stark_mountain: [6, 7, 0],
};

/** The TM each Gym Leader hands out (rev 4). */
const GYM_TMS = {
  ch02_oreburgh_gym: 'stealth-rock', ch04_eterna_gym: 'grass-knot', ch05_hearthome_gym: 'shadow-claw', ch06_veilstone_gym: 'drain-punch',
  ch07_pastoria_gym: 'brine', ch09_canalave_gym: 'flash-cannon', ch11_snowpoint_gym: 'avalanche', ch15_sunyshore_gym: 'charge-beam',
};

/** Rev 4. A scene the save already went through never comes back; one it stands in goes on from the same line. */
function splitGalacticScenes(merged) {
  const memo = merged.stageProgressMemo;
  const done = (id) => merged.completedStages.includes(id);
  const finish = (id) => { if (!done(id)) merged.completedStages.push(id); };
  const num = (v) => Math.max(0, Math.floor(Number(v) || 0));
  const progressOf = (id) => (merged.stageId === id ? merged.stageProgress : memo[id]);
  const fight = merged.activeBattle && !merged.activeBattle.outcome && !merged.activeBattle.rematch
    && (merged.activeBattle.stageId ?? merged.stageId) === merged.stageId ? merged.activeBattle.kind : null;
  const fighting = (id, ...kinds) => merged.stageId === id && kinds.includes(fight);

  // Jubilife: the first visit ends with the quiz; the grunts come back once the Coal Badge is won.
  const [city, north] = ['ch02_jubilife', 'ch03_jubilife_galactic'];
  const walkedOn = merged.stageId === 'ch03_route_204' || memo.ch03_route_204 || done('ch03_route_204');
  if (walkedOn) finish(north);
  const first = progressOf(city);
  if (first && !done(city) && num(first.dialogueIdx) > 16) {
    if (fighting(city, 'trainer')) merged.activeBattle = null;
    Object.assign(first, { dialogueIdx: 16, trainerIdx: 0, afterDialogueIdx: 0 });
  }
  const met = merged.metTrainers[city];
  delete merged.metTrainers[city];
  if (met && done(north)) merged.metTrainers[north] = [0];

  // Veilstone and Pastoria: the second half of the gym's ending.
  for (const [gym, next, gymLines, introLines, skipped, trainers] of [
    ['ch06_veilstone_gym', 'ch06_veilstone_galactic', 5, 7, 1, 2],
    ['ch07_pastoria_gym', 'ch07_pastoria_galactic', 4, 15, 0, 1],
  ]) {
    if (done(gym)) { finish(next); continue; }
    const prog = progressOf(gym);
    const line = num(prog?.afterDialogueIdx) - gymLines;
    if (line < 0 || !prog) continue;
    // The leader's last line is read once more: that is what hands out the badge.
    prog.afterDialogueIdx = gymLines - 1;
    if (line > 0) {
      memo[next] = line < introLines + skipped ? { dialogueIdx: Math.min(line, introLines) }
        : { dialogueIdx: introLines, trainerIdx: trainers, afterDialogueIdx: line - introLines - skipped };
    }
  }

  // Celestic Town: the grunt at the ruins comes before the ruins themselves.
  const [ruins, town] = ['ch08_celestic_ruins', 'ch08_celestic_town'];
  const ruinsProg = progressOf(ruins);
  if (done(ruins)) finish(town);
  else if (ruinsProg) {
    const line = num(ruinsProg.dialogueIdx);
    if (line >= 10) {
      finish(town);
      if (fighting(ruins, 'trainer')) merged.activeBattle = null;
      Object.assign(ruinsProg, { dialogueIdx: line - 10, trainerIdx: 0 });
      if (ruinsProg.enteredAt === 11) ruinsProg.enteredAt = 1;
    } else {
      const moved = { ...createEmptyStageProgress(), dialogueIdx: Math.min(line, 8) };
      if (ruinsProg.enteredAt === 6) moved.enteredAt = 6;
      if (merged.stageId === ruins) {
        merged.stageId = town;
        merged.stageProgress = moved;
      } else {
        memo[town] = moved;
        delete memo[ruins];
      }
    }
  }
  delete merged.metTrainers[ruins];

  // Fight Area: Volkner and Flint first, Palmer afterwards; the rival's own battle is in the Survival Area.
  const area = 'pg_fight_area';
  delete merged.metTrainers[area];
  const areaProg = progressOf(area);
  if (areaProg && !done(area)) {
    const line = num(areaProg.afterDialogueIdx);
    if (areaProg.rivalDone || line > 0) Object.assign(areaProg, { trainerIdx: 2, afterDialogueIdx: 7 + Math.max(0, line - 2) });
    else areaProg.trainerIdx = fighting(area, 'trainer', 'rival', 'boss') ? 1 : 0;
    areaProg.dialogueIdx = Math.min(num(areaProg.dialogueIdx), 3);
    areaProg.rivalDone = false;
  }
  if (done('pg_cynthia_rematch')) finish('pg_survival_rival');

  for (const [id, [before, now, front]] of Object.entries(JOINED_TRAINERS)) {
    if (merged.metTrainers[id]) merged.metTrainers[id] = merged.metTrainers[id].map((idx) => idx + front);
    const prog = progressOf(id);
    if (!prog) continue;
    const idx = num(prog.trainerIdx);
    const beaten = before > 0 && idx >= before;
    if (beaten || done(id) || prog.bossDone || num(prog.afterDialogueIdx) > 0 || fighting(id, 'boss', 'wildBoss')) prog.trainerIdx = Math.max(now, idx);
    else if (idx > 0 || fighting(id, 'trainer')) prog.trainerIdx = idx + front;
  }

  for (const [gym, move] of Object.entries(GYM_TMS)) {
    if (done(gym)) merged.bag[`tm-${move}`] = num(merged.bag[`tm-${move}`]) + 1;
  }
}

/** Oak's five lines left the Fight Area for the lab in Sandgem. */
function splitOakScene(merged) {
  const [lab, area] = ['pg_rowan_lab', 'pg_fight_area'];
  const done = (id) => merged.completedStages.includes(id);
  const live = merged.stageId === area;
  if (done(area)) {
    if (!done(lab)) merged.completedStages.push(lab);
    return;
  }
  const prog = live ? merged.stageProgress : merged.stageProgressMemo[area];
  if (!prog) return;
  const idx = Math.max(0, Math.floor(Number(prog.dialogueIdx) || 0));
  if (idx >= 5) {
    prog.dialogueIdx = idx - 5;
    if (!done(lab)) merged.completedStages.push(lab);
    return;
  }
  if (live) {
    merged.stageId = lab;
    merged.stageProgress = { ...createEmptyStageProgress(), dialogueIdx: idx };
  } else {
    merged.stageProgressMemo[lab] = { dialogueIdx: idx };
    delete merged.stageProgressMemo[area];
  }
}

function splitOreburgh(merged) {
  const city = 'ch02_oreburgh_city';
  const mine = 'ch02_oreburgh_mine';
  const done = (id) => merged.completedStages.includes(id);
  const live = merged.stageId === mine;
  const prog = live ? merged.stageProgress : merged.stageProgressMemo[mine];
  if (prog && !done(mine)) {
    const idx = Math.max(0, Math.floor(Number(prog.dialogueIdx) || 0));
    if (idx < 3 && !done(city)) {
      // Still listening to the rival in front of the gym: that scene now belongs to the city.
      if (live) merged.stageId = city;
      else merged.stageProgressMemo[city] = { dialogueIdx: idx };
      if (live) merged.stageProgress = { ...createEmptyStageProgress(), dialogueIdx: idx };
      else delete merged.stageProgressMemo[mine];
      return;
    }
    prog.dialogueIdx = Math.max(0, idx - 3);
  }
  const past = live || done(mine) || done('ch02_oreburgh_gym') || merged.stageId === 'ch02_oreburgh_gym'
    || Boolean(merged.stageProgressMemo[mine] || merged.stageProgressMemo.ch02_oreburgh_gym) || merged.badges.length > 0;
  if (past && !done(city)) merged.completedStages.push(city);
}

/** Everything `merged` (a region save in its current shape) still needs from the older game. `raw` = the save as it was read. */
function migrate(merged, raw) {
  // Before the ferry, the library occupied lines 4 onward of Iron Island's ending.
  const island = 'ch09_iron_island';
  const oldProgress = merged.stageId === island ? merged.stageProgress : merged.stageProgressMemo[island];
  // (Since rev 9 that ending has six lines of its own; `fillStoryGaps` marks the older four as heard.)
  if ((Number(raw.storyRev) || 1) < 9 && !merged.completedStages.includes(island) && oldProgress?.afterDialogueIdx >= 4) {
    merged.stageProgressMemo.ch09_canalave_library = { dialogueIdx: oldProgress.afterDialogueIdx - 4 };
  }
  migrateStoryLayout(merged, raw);
  leaveOtherRegions(merged);
  giveKeyItems(merged);
}

/** From before `afterDialogueIdx`: lines are counted again with the story at hand. */
const needsStory = (raw) => Boolean(raw?.stageProgress) && raw.stageProgress.afterDialogueIdx == null;

function migrateWithStory(rs, story) {
  const prog = rs.stageProgress;
  // The old HQ contained both Cyrus (trainer) and Saturn (boss). Keep a live
  // Cyrus battle on his new stage, or preserve his previously earned reward.
  if (rs.stageId === 'ch12_galactic_hq' && !rs.completedStages.includes('ch12_galactic_cyrus')) {
    const cyrus = story.stages.find((s) => s.id === 'ch12_galactic_cyrus');
    if (cyrus && !prog.trainerIdx && !prog.bossDone && rs.activeBattle?.kind !== 'boss') {
      rs.stageId = cyrus.id;
      if (rs.activeBattle) rs.activeBattle.stageId = cyrus.id;
    } else if (cyrus) {
      rs.completedStages.push(cyrus.id);
      if (!prog.rewardClaimed) {
        for (const { slug, qty } of cyrus.rewardItems) rs.bag[slug] = (rs.bag[slug] || 0) + qty;
      }
    }
  }
  // An expanded intro must not turn a saved battle win into a dialogue step.
  const stage = story.stages.find((s) => s.id === rs.stageId);
  if (stage && (rs.activeBattle || prog.wildWins || prog.trainerIdx || prog.bossDone ||
      prog.rivalDone || prog.wildBossDone || prog.rewardClaimed || (stage.type === 'starter' && rs.starterKey))) {
    prog.dialogueIdx = stage.dialogues.length;
    if (stage.type === 'town' && prog.rewardClaimed) prog.afterDialogueIdx = stage.afterDialogues.length;
  }
}

export default Object.freeze({ region, config, migrate, needsStory, migrateWithStory });
