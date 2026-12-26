/**
 * A walking bot for the story, without a page: it sees the buttons `main.mjs` would draw (`screenOf`) and presses them.
 * Every battle is won. `openWalk(region, root)` reads the game under `root` (default: this checkout, or `PK_ROOT` =
 * the `public/v2/games/pokemon` folder of another one), so the same walk runs against any version of the data and the engine.
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const GAME_ROOT = process.env.PK_ROOT ? resolve(process.env.PK_ROOT) : fileURLToPath(new URL('../../public/v2/games/pokemon', import.meta.url));

/** The same numbers for the same seed. */
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Thrown when the walk cannot go on; `at` says where. */
export class Stuck extends Error {}

export async function openWalk(regionId = 'sinnoh', root = GAME_ROOT) {
  const engine = async (name) => (existsSync(`${root}/engine/${name}.mjs`) ? import(pathToFileURL(`${root}/engine/${name}.mjs`).href) : {});
  const data = (name) => (existsSync(`${root}/data/${name}.json`) ? JSON.parse(readFileSync(`${root}/data/${name}.json`, 'utf8')) : null);
  const [S, state, mon, guide, regionM, trainers] = await Promise.all(['story', 'state', 'pokemon', 'guide', 'region', 'trainers'].map(engine));
  const regions = data('regions');
  regionM.registerRegions?.(regions);
  const world = data(`${regionId}_world`);
  const db = {
    ...Object.fromEntries(['pokedex', 'moves', 'abilities', 'items'].map((n) => [n, data(n)])), regions,
    region: [].concat(regions?.regions || regions || []).find((r) => r.id === regionId), rules: { ...data('rules'), ...data(`${regionId}_rules`) },
    story: data(`${regionId}_story`), world, rematches: data(`${regionId}_rematches`) || data('rematches'), mapInfo: null,
  };
  regionM.useRegion?.(db);
  const stages = db.story.stages;
  const stage = (id, rs = null) => S.getStage(db, id, rs);
  const chain = [];
  for (let s = stages[0]; s && !chain.includes(s.id); s = stage(s.nextStageId)) chain.push(s.id);
  const at = new Map(chain.map((id, i) => [id, i]));
  const isLeague = (id) => stage(id)?.type === 'league';
  const starters = db.region?.starterIds || ['387', '390', '393'];

  const summary = (rs) => S.getStageProgressSummary(db, rs);
  const guideOf = (rs) => guide.journeyGuide?.(db, rs, summary(rs)) || '';
  /** The guide on foot: without the quicker way by Fly, whose sentence names another town first (and takes long to find). */
  const guideOnFoot = (rs) => guideOf({ ...rs, hms: rs.hms.filter((id) => id !== 'fly') });
  const past = (rs, id) => (S.isStoryPast ? S.isStoryPast(db, rs, id) : rs.completedStages.includes(id));
  const wayThrough = (rs) => Boolean(S.isWayThrough?.(db, rs, stage(rs.stageId, rs)));
  const onRoad = (s) => S.isRoadStage(s) || s?.trainersStay === true;
  const townOf = (id) => S.getTownForStage?.(world, id) || null;
  const leagueNow = (rs) => (S.inLeagueChallenge ? S.inLeagueChallenge(db, rs) : isLeague(rs.stageId) && !rs.completedStages.includes(rs.stageId));

  /** A save read back from the disk. */
  const reload = (rs) => state.normalizeRegionState(JSON.parse(JSON.stringify(rs)), regionId);
  function newGame({ gender = 'male' } = {}) {
    const rs = state.createEmptyRegionState(regionId);
    rs.playerGender = gender;
    return rs;
  }

  /* ---------------- battles: always won, as battle.mjs stamps them ---------------- */
  function win(rs, kind, { outcome = kind === 'wildBoss' ? 'caught' : 'win', key = null, opts = null } = {}) {
    if (key && outcome === 'caught') state.markCaught(rs, key);
    rs.battlesWon = (rs.battlesWon || 0) + 1;
    if (!opts?.meet) rs.stageProgress.lastBattle = { kind, outcome, stageId: rs.stageId, trainerIdx: null, rematch: false };
    const battle = { kind, outcome, stageId: rs.stageId, ...opts };
    return S.settleBattleWin ? S.settleBattleWin(db, rs, battle, { world }) : S.advanceStage(db, rs, null, { world });
  }
  /** Knocked out: the party wakes up at the last Pokémon Center. */
  function lose(rs, kind, enemyTrainer = null, special = null) {
    const battle = { kind, outcome: 'loss', stageId: rs.stageId, enemyTrainer, special };
    if (S.settleLoss) S.settleLoss(db, rs, battle, world);
    else S.whiteoutToCenter?.(db, rs, world);
  }

  /**
   * What stands on the screen now, as `renderCurrentView` and `battle_controls.mjs` decide it: `{ screen, acts }`.
   * An act is `{ id, story, run }`: `story` = the story moves on by it (a line, an answer, a place to enter, its battle),
   * `gate` = a way out (with `next` when it is marked), else a detour. `quick`: without the ways out of a scene.
   */
  function screenOf(rs, { quick = false } = {}) {
    const acts = [];
    const add = (id, run, more = {}) => acts.push({ id, run, story: false, ...more });
    const advance = () => S.advanceStage(db, rs, null, { world });
    const gateActs = (list, skip = () => false) => {
      for (const g of list) {
        if (skip(g)) continue;
        add(`gate:${g.to}`, () => S.travelThroughGate(db, world, rs, g.to), { gate: g, to: g.to, next: g.isStoryNext === true, locked: !g.unlocked });
      }
    };
    const gatesOf = (id = rs.stageId) => (world ? S.getStageGates(db, world, rs, id) : []);
    const waysOut = () => (S.getWaysOut && !quick ? S.getWaysOut(db, world, rs) : []);

    const leagueRoom = trainers.leagueRoom?.(db, rs);
    if (leagueRoom) {
      add('league', () => S.settleBattleWin(db, rs, { ...trainers.leagueOptions(leagueRoom), outcome: 'win' }, { world }), { story: true });
      return { screen: 'league', acts };
    }

    /** The buttons of a town for its gym and the place of the story (`townVisits`). */
    const visitActs = (town, gates, visit) => {
      if (visit && !visit.gym) add(`visit:${visit.label}`, () => (S.enterVisit(db, rs) ? { ok: true } : { ok: false, reason: '들어갈 수 없음' }), { story: true });
      const gym = town && stages.find((s) => s.type === 'gym' && world.stageToTownId[s.id] === town.id);
      if (!gym) return visit && !visit.gym ? 1 : 0;
      if (rs.completedStages.includes(gym.id)) return 1;
      const gate = gates.find((g) => g.to === gym.id && g.unlocked);
      const enter = () => {
        if (summary(rs).visit?.gym) S.enterVisit(db, rs);
        return { ok: true };
      };
      if (visit?.gym) add(`gym:${gym.id}`, enter, { story: true });
      else if (rs.currentFlyId && (rs.stageId === gym.id || rs.stageProgressMemo?.[gym.id]) && S.resumeGym) {
        add(`gym:${gym.id}`, () => (S.resumeGym(db, rs, gym.id) ? { ok: true } : { ok: false, reason: '체육관에 다시 못 들어감' }), { to: gym.id, next: true });
      } else if (gate) {
        add(`gym:${gym.id}`, () => {
          const res = S.travelThroughGate(db, world, rs, gym.id);
          return res.ok ? enter() : res;
        }, { gate, to: gym.id, next: gate.isStoryNext === true });
      }
      return 1;
    };
    /** Whoever has to be beaten in the streets of a town (`mustCount`, since the rule of 2026-12-26). */
    const streetActs = (town) => {
      if (!town || !summary(rs).must?.left) return;
      const next = trainers.waitingTrainers(db, rs, { stage: stage(rs.stageId, rs), town }).find((x) => x.must);
      if (next) add(`street:${next.trainer.id}`, () => win(rs, 'trainer', { opts: trainers.meetOptions(db, rs, next.trainer, next.place) }), { story: true });
    };
    /** `showTown` / the hub of a place: its gym, its ways out, and `다음 스토리` only where neither is there. */
    const hub = (town, visit = null, gates = gatesOf()) => {
      streetActs(town);
      const visits = visitActs(town, gates, visit);
      gateActs(gates, (g) => !g.cleared && stage(g.to)?.type === 'gym' && town && world.stageToTownId[g.to] === town.id);
      if (!visits && !gates.length) add('next', advance, { story: true });
    };

    if (rs.currentFlyId) {
      const town = Object.entries(world.stageToMapId).filter(([, m]) => m === rs.currentFlyId).map(([id]) => townOf(id)).find(Boolean);
      const land = () => {
        if (S.landHere) S.landHere(db, rs);
        else delete rs.currentFlyId;
        return { ok: true };
      };
      if (town) {
        const from = !leagueNow(rs) && S.flyHubStage?.(db, world, rs);
        const gates = from ? S.getStageGates(db, world, rs, from.id) : [];
        visitActs(town, gates, null);
        gateActs(gates, (g) => !g.cleared && stage(g.to)?.type === 'gym' && world.stageToTownId[g.to] === town.id);
      }
      add('land', land);
      return { screen: 'fly', acts };
    }

    const now = summary(rs);
    const s = now.stage;
    if (!s) return { screen: 'end', acts, now };
    const done = (screen) => ({ screen, acts, now });
    const { phase } = now;

    if (phase === 'dialogue' || phase === 'afterDialogue') {
      const list = now.lines || (phase === 'dialogue' ? s.dialogues : s.afterDialogues);
      const line = list[now.current];
      if (!line) throw new Stuck(`${s.id}: ${phase} ${now.current}번째 줄이 없음 (${list.length}줄)`);
      if (line.ask) add('answer', () => S.answerStoryAsk(db, rs, line.ask === 'gender' ? rs.playerGender : ''), { story: true });
      else if (line.choices?.length) {
        line.choices.forEach((c, i) => {
          const again = c?.back || c?.retry === true;
          add(`choice:${i}`, () => {
            if (c?.back) return S.stepBackStory(db, rs, c.back) && { ok: true };
            S.settleChoice?.(db, rs, c);
            return again ? { ok: true } : advance();
          }, { story: !again });
        });
      } else {
        add('talk', advance, { story: true });
        add('skip', () => S.skipCurrentDialogues(db, rs), { story: true });
      }
      if (!line.choices?.length) gateActs(waysOut()); // a question waits for its answer
      return done('dialogue');
    }
    if (phase === 'starter') {
      for (const key of starters) add(`starter:${key}`, () => S.pickStarter(db, rs, key, rs.playerName, rs.playerGender), { story: true });
      return done('starter');
    }
    const town = townOf(s.id);
    const fight = () => win(rs, phase, { opts: phase === 'trainer' && S.getTrainerBattle ? S.getTrainerBattle(db, rs, now) : null });
    if (phase === 'visit') {
      hub(town, now.visit, town ? gatesOf() : waysOut());
      return done('visit');
    }
    if (town && (phase === 'town' || (phase === 'complete' && !now.road))) {
      hub(town);
      return done('town');
    }
    if (onRoad(s) && ['wild', 'trainer', 'complete'].includes(phase)) {
      if (phase !== 'complete') add(phase, fight, { story: true });
      const gates = quick && phase !== 'complete' ? [] : gatesOf();
      gateActs(gates);
      if (phase === 'complete' && !gates.length) add('next', advance, { story: true });
      return done('road');
    }
    if (phase === 'town') { // no town around it: `다음 스토리` alone
      add('next', advance, { story: true });
      return done('town');
    }
    if (phase === 'wild' || phase === 'trainer') {
      add(phase, fight, { story: true });
      gateActs(waysOut());
      return done('fight');
    }
    if (phase === 'boss') {
      const opts = S.getBossBattle ? S.getBossBattle(rs, now) : { enemyTrainer: s.boss || Object.values(s.starterRival || {})[0] };
      if (opts?.enemyTrainer) add(now.rivalBattle ? 'rival' : 'boss', () => win(rs, 'boss'), { story: true, foe: opts });
      gateActs(waysOut());
      return done('boss');
    }
    if (phase === 'wildBoss') {
      if (S.leadLock?.(db, world, rs, s.id)) {
        gateActs(gatesOf());
        return done('locked');
      }
      add('wildBoss', () => win(rs, 'wildBoss', { key: s.wildBoss.key }), { story: true });
      gateActs((S.mustCatch ? S.mustCatch(s, rs) : s.wildBoss.untilCaught) ? gatesOf() : waysOut());
      return done('wildBoss');
    }
    const gates = gatesOf();
    gateActs(gates);
    if (!gates.length) add('next', advance, { story: true });
    return done('done');
  }

  /* ---------------- walking by the guide ---------------- */
  const progressKey = (rs) => JSON.stringify([rs.stageId, rs.currentFlyId || '', rs.stageProgress, rs.completedStages.length, Object.keys(rs.trainerWins || {}).length, rs.leagueRun || null]);

  const storyOver = (rs) => !chain.some((id) => !past(rs, id)) && rs.completedStages.includes(chain.at(-1));

  /** Everything a `clearRule` stage waits for, done elsewhere (the dojo, the League taken on again). */
  function runErrand(rs) {
    const leaders = db.rules.badges.map((b) => b.leaderId).filter(Boolean);
    const { clearRule } = stage(rs.stageId);
    if (clearRule === 'johtoLeadersCleared') {
      for (const id of leaders) trainers.recordDailyWin(rs, id);
      S.settleRuleStages(db, rs, world);
    } else if (clearRule === 'johtoLeagueCleared') {
      rs.leagueRun = { step: 0 };
      for (let i = 0; rs.leagueRun && i < 9; i += 1) screenOf(rs).acts[0].run();
    } else return false;
    return true;
  }

  const placeKo = (s) => String(s.locationKo || s.nameKo).split(' · ').at(-1);
  /** `ⓐ·ⓑ번도로` is called by its first road, a gate by its label: any of these names stands for the place. */
  const namesOf = (id, labelKo = '') => {
    const s = stage(id);
    const own = [placeKo(s), String(s.locationKo).split(' · ')[0], s.nameKo, labelKo];
    return [...own, ...own.map((n) => n.replace(/^(\d+)·\d+번/, '$1번')), ...own.map((n) => n.replace(/ 타기$|로 돌아가기$/, ''))].filter(Boolean);
  };

  /**
   * One press the way the guide says. Returns the act, or null when the story is over. `note(kind, text)` hears about whatever
   * does not fit: a goal with nothing to do at it, a guide that names another place than the marked door.
   */
  function guidedStep(rs, { rng = null, note = () => {}, view = null } = {}) {
    const FIGHTS = ['wild', 'trainer', 'boss'];
    const first = !rs.currentFlyId && !rs.leagueRun && summary(rs);
    // A road that never holds the player: its trainers are a choice, its lines are read like any other.
    const passing = first && FIGHTS.includes(first.phase) && wayThrough(rs);
    const { screen, acts, now } = view || screenOf(rs, { quick: !passing });
    const open = acts.filter((a) => !a.locked);
    const press = (act) => {
      const res = act.run();
      if (res?.ok === false) throw new Stuck(`${rs.stageId}: ${act.id} 단추를 눌러도 안 됨 — ${res.reason || ''}`);
      return act;
    };
    if (screen === 'end') return null;
    if (now?.waiting) {
      if (runErrand(rs)) return { id: 'errand' };
      throw new Stuck(`${rs.stageId}: 기다리는 일(${now.stage.clearRule})을 할 줄 모름`);
    }
    const story = open.filter((a) => a.story);
    if (story.length && !passing) {
      const picks = rng ? story : story.filter((a) => a.id !== 'skip');
      return press(picks[rng ? Math.floor(rng() * picks.length) : 0]);
    }
    if (storyOver(rs) && !rs.currentFlyId) return null;
    const said = guideOnFoot(rs);
    const land = open.find((a) => a.id === 'land');
    if (land && /돌아가/.test(said)) return press(land); // something is still going on where the flight began
    const way = S.nextStoryHop && !rs.currentFlyId && S.nextStoryHop(db, world, rs)?.gate;
    const door = open.find((a) => a.next) || (way && (open.find((a) => a.to && a.to === way.to) || open.find((a) => a.gate && a.gate.labelKo === way.labelKo)));
    if (door) {
      const hop = !rs.currentFlyId && S.nextStoryHop?.(db, world, rs);
      const names = [...namesOf(door.to, door.gate?.labelKo), ...(hop ? namesOf(hop.goal.id) : [])];
      if (said && !isLeague(rs.stageId) && !names.some((n) => said.includes(n))) note('안내와 문', `${rs.stageId}: 「${said}」 ↔ 문 ${door.gate?.labelKo || door.to}`);
      return press(door);
    }
    if (land) return press(land);
    // Nothing marked: whatever is left here is the story's own, or the walk is over.
    if (story.length) return press(story[0]);
    const goal = S.nextStoryHop?.(db, world, rs);
    throw new Stuck(`${rs.stageId} (${screen}/${now?.phase}): 다음 문이 없음, 안내 「${guideOf(rs)}」${goal ? ` · 목표 ${goal.goal.id}, 첫 문 ${goal.gate?.to} ${goal.gate?.lockReasonKo || ''}` : ''}`);
  }

  /** Presses on by the guide until `until` is done (or the story is over). Notes come back, being stuck throws. */
  function follow(rs, { until = null, rng = null, note = () => {}, onStep = null, limit = 12000 } = {}) {
    const seen = new Map();
    let looked = '';
    for (let i = 0; i < limit; i += 1) {
      if (until && rs.completedStages.includes(until)) return rs;
      // One look at every new screen: lines of the same talk stand on one.
      const { phase, scene } = rs.currentFlyId ? { phase: 'fly' } : summary(rs);
      const look = [rs.stageId, rs.currentFlyId, phase, scene, rs.completedStages.length, phase === 'dialogue' ? '' : rs.stageProgress.trainerIdx].join();
      const view = look !== looked ? checkScreen(rs, note) : null;
      looked = look;
      onStep?.(rs, i);
      const act = guidedStep(rs, { rng, note, view });
      if (!act) return rs;
      const key = `${progressKey(rs)}|${act.id}`;
      const times = (seen.get(key) || 0) + 1;
      seen.set(key, times);
      if (times > 6) throw new Stuck(`${rs.stageId}: 같은 자리를 맴돎 (${act.id}), 안내 「${guideOf(rs)}」`);
    }
    throw new Stuck(`${rs.stageId}: ${limit}걸음 안에 끝나지 않음, 안내 「${guideOf(rs)}」`);
  }

  /** The goal line says something is to be done right here: there has to be a button for it. Returns what is on the screen. */
  function checkScreen(rs, note) {
    const view = screenOf(rs);
    const { screen, acts, now } = view;
    if (screen === 'end') return view;
    if (!acts.some((a) => !a.locked)) note('나갈 문도 할 일도 없음', `${rs.stageId} (${screen}/${now?.phase})`);
    if (!now) return view; // flown somewhere, or in a League room
    if (now.waiting || storyOver(rs)) return view;
    const story = acts.some((a) => a.story && !a.locked);
    const said = guideOnFoot(rs);
    const at = `${rs.stageId} (${screen}/${now.phase}): 「${said}」`;
    if (!said) note('안내가 빔', at);
    if (now.phase !== 'complete' && now.phase !== 'town' && !story) note('할 일의 단추가 없음', at);
    if (/나가는 길을 골라/.test(said)) note('안내가 갈 곳을 모름', at);
    else if (now.phase === 'complete' && !acts.some((a) => a.next || a.story)) {
      // Side places mark no door, but the one the guide speaks of has to be there and open.
      const way = S.nextStoryHop?.(db, world, rs)?.gate;
      if (!acts.some((a) => !a.locked && a.gate && (a.to === way?.to || a.gate.labelKo === way?.labelKo))) note('안내하는 문이 없음', at);
    }
    return view;
  }

  /* ---------------- wandering ---------------- */
  /** Story places entered while something before them was still open: `place → [what was open]`. */
  function earlyAt(rs) {
    const i = at.get(rs.stageId);
    if (i == null || rs.completedStages.includes(rs.stageId) || stage(rs.stageId).storyAfter) return null;
    const open = chain.slice(0, i).filter((id) => !past(rs, id) && !stage(id).storyAfter);
    return open.length ? open : null;
  }

  /**
   * Story places that can be walked into from here before their turn: `[{ id, open, way }]` (`open` = what is still to be done).
   * Every open door is tried; places beside the story are played through on the way, story places ahead are only seen.
   * `note` hears of every place on the way where the guide does not know how to go on.
   */
  function aheadOf(rs, note = () => {}) {
    const on = chain.find((id) => !past(rs, id));
    const ways = new Map([[rs.stageId, []]]);
    const queue = [rs];
    const out = [];
    for (let here = queue.shift(); here; here = queue.shift()) {
      const open = here !== rs && earlyAt(here);
      if (open) {
        out.push({ id: here.stageId, open, way: ways.get(here.stageId) });
        continue;
      }
      const ahead = at.has(here.stageId) && !past(here, here.stageId) && !stage(here.stageId).storyAfter;
      if (here !== rs && ahead) continue;
      for (let i = 0; here.stageId !== on && i < 300 && !['complete', 'town'].includes(summary(here).phase); i += 1) {
        const act = screenOf(here, { quick: true }).acts.find((a) => a.story && !a.locked);
        if (!act) break;
        act.run();
      }
      if (here !== rs && summary(here).phase === 'complete' && /나가는 길을 골라/.test(guideOnFoot(here))) note('안내가 갈 곳을 모름', `${here.stageId} (이야기는 ${on})`);
      for (const { to, gate, locked } of screenOf(here).acts) {
        if (!gate || locked || ways.has(to)) continue;
        const there = JSON.parse(JSON.stringify(here));
        if (!S.travelThroughGate(db, world, there, to).ok || ways.has(there.stageId)) continue;
        ways.set(there.stageId, [...ways.get(here.stageId), there.stageId]);
        queue.push(there);
      }
    }
    return out;
  }

  /** One press on anything the screen has, a flight, a rumour, a lost battle or the save read back. Returns `[rs, what]`. */
  function wander(rs, rng) {
    const pick = (list) => list[Math.floor(rng() * list.length)];
    const { acts, now } = screenOf(rs);
    const roll = rng();
    if (roll < 0.04) return [reload(rs), 'reload'];
    if (rs.leagueRun || now?.waiting) {
      const out = acts.filter((a) => !a.locked);
      const act = out.length && pick(out);
      act?.run();
      return [rs, act?.id || 'wait'];
    }
    const talking = ['dialogue', 'afterDialogue', 'starter'].includes(now?.phase);
    if (roll < 0.12 && rs.visitedFlyIds?.length && rs.party?.length) {
      const id = pick(rs.visitedFlyIds);
      const res = S.flyTo(db, rs, id);
      if (res.ok) {
        const town = Object.entries(world.stageToMapId).some(([st, m]) => m === id && townOf(st));
        const road = !town && S.flyHubStage?.(db, world, { ...rs, currentFlyId: id });
        if (!road) rs.currentFlyId = id;
        else if (S.travelToVisitedStage) S.travelToVisitedStage(db, world, rs, road.id);
        return [rs, `fly:${id}`];
      }
    }
    if (roll < 0.17 && rs.championCleared) {
      const lead = pick(S.getLegendLeads(db, world, rs).filter((l) => l.state === 'open'));
      if (lead && S.travelToLead(db, world, rs, lead.stageId).ok) return [rs, `lead:${lead.stageId}`];
    }
    if (roll < 0.21 && !talking && !rs.currentFlyId) { // the honey list
      const id = pick([...rs.completedStages, ...Object.keys(rs.stageProgressMemo || {})]);
      if (id && !world.sceneOf?.[id] && S.isRoadStage(stage(id)) && S.travelToVisitedStage?.(db, world, rs, id).ok) return [rs, `visit:${id}`];
    }
    if (roll < 0.25 && ['trainer', 'boss', 'wild'].includes(now?.phase) && !rs.currentFlyId) {
      const s = now.stage;
      const boss = now.phase === 'boss' && S.getBossBattle?.(rs, now);
      lose(rs, now.phase, boss ? boss.enemyTrainer : now.phase === 'trainer' ? now.trainer || s.trainers[rs.stageProgress.trainerIdx || 0] : null, boss?.special);
      return [rs, `lose:${s.id}`];
    }
    if (roll < 0.28 && now?.stage?.type === 'gym' && ['dialogue', 'trainer', 'boss'].includes(now.phase) && !rs.stageProgress.bossDone && !rs.currentFlyId
      && (rs.stageProgress.dialogueIdx || 0) >= (now.stage.visits?.find((v) => v.gym)?.at || 0)) {
      rs.stageProgress.outsideGym = true;
      return [rs, 'leave-gym'];
    }
    const open = acts.filter((a) => !a.locked);
    if (!open.length) throw new Stuck(`${rs.stageId} (${now?.phase}): 누를 단추가 하나도 없음`);
    const gates = open.filter((a) => a.gate);
    const act = pick(gates.length && rng() < 0.45 ? gates : open);
    const res = act.run();
    if (res?.ok === false) throw new Stuck(`${rs.stageId}: ${act.id} 단추를 눌러도 안 됨 — ${res.reason || ''}`);
    return [rs, act.id];
  }

  /**
   * After the story: every rumour of the town map, one after another, each played to its end. Whatever a rumour asks to be seen or
   * caught first is. Returns the rumours that never opened.
   */
  function followRumours(rs, { note = () => {}, limit = 400 } = {}) {
    for (const key of (world.leads || []).flatMap((l) => l.need?.seen || [])) state.markSeen(rs, key.split('|')[0]);
    let tried = '';
    for (let round = 0; round < 60; round += 1) {
      const leads = S.getLegendLeads(db, world, rs);
      const lead = leads.find((l) => l.state === 'open' && !tried.includes(`${l.stageId};`));
      if (!lead) {
        const locked = leads.filter((l) => l.state === 'locked');
        // The last one waits for a full Pokédex.
        const lock = locked.find((l) => /종\)$/.test(l.lockReasonKo) && !tried.includes(`${l.stageId};`));
        if (!lock) return locked.map((l) => `${l.stageId} ${l.lockReasonKo}`);
        for (const key of Object.keys(db.pokedex.species)) if (key !== '493') state.markCaught(rs, key);
        continue;
      }
      const said = guideOf(rs);
      if (rs.currentFlyId == null && summary(rs).phase === 'complete' && !/타운맵|배를 타|도감을 보여/.test(said)
        && !screenOf(rs).acts.some((a) => a.to === lead.stageId && said.includes(a.gate.labelKo))) note('소문 안내', `${rs.stageId}: 「${said}」 (열린 소문 ${lead.stageId})`);
      const went = S.travelToLead(db, world, rs, lead.stageId);
      if (!went.ok) throw new Stuck(`${lead.stageId}: 소문을 눌러도 못 감 — ${went.reason}`);
      let i = 0;
      const raw = world.leads.find((l) => l.stageId === lead.stageId);
      const over = () => (raw.doneItem ? rs.bag[raw.doneItem] > 0 : rs.completedStages.includes(lead.stageId));
      while (!over() && i < limit) {
        checkScreen(rs, note);
        const { screen, acts, now } = screenOf(rs);
        const open = acts.filter((a) => !a.locked);
        const wild = raw.doneItem && rs.stageId === lead.stageId && now.phase === 'complete' && { run: () => win(rs, 'wild') };
        if (now?.phase === 'complete' && /타운맵의 \? 표시/.test(guideOf(rs))) note('도착했는데 또 오라고 함', `${rs.stageId}: 「${guideOf(rs)}」`);
        const act = open.find((a) => a.story && a.id !== 'skip') || wild || open.find((a) => a.to === lead.stageId) || open.find((a) => a.next);
        if (!act) throw new Stuck(`${lead.stageId}: 소문을 따라왔는데 ${rs.stageId} (${screen}/${now?.phase})에 할 일이 없음, 안내 「${guideOf(rs)}」`);
        const res = act.run();
        if (res?.ok === false) throw new Stuck(`${rs.stageId}: ${act.id} 단추를 눌러도 안 됨 — ${res.reason || ''}`);
        i += 1;
      }
      if (i >= limit) throw new Stuck(`${lead.stageId}: 소문이 끝나지 않음 (${rs.stageId})`);
      tried += `${lead.stageId};`;
    }
    return ['소문이 끝없이 이어짐'];
  }

  /**
   * What a finished story leaves behind and `rs` does not have (or has twice): places, badges, hidden moves, rewards. Empty = all there.
   * `had`: places an older version had behind it already: they may lack what was added to them later.
   */
  function missing(rs, { had = [] } = {}) {
    const out = chain.filter((id) => !rs.completedStages.includes(id) && !had.includes(id)).map((id) => `이야기 ${id}`);
    const rules = chain.map((id) => stage(id, rs));
    const badges = new Set(rules.filter((s) => s.unlockBadge != null).map((s) => db.rules.badges.find((b) => b.index === s.unlockBadge || b.id === s.unlockBadge)?.id));
    for (const id of badges) if (!rs.badges.includes(id)) out.push(`배지 ${id}`);
    for (const s of rules) if (s.unlockHm && !rs.hms.includes(s.unlockHm)) out.push(`비전머신 ${s.unlockHm}`);
    const sum = {};
    for (const s of rules) if (!had.includes(s.id)) for (const r of [...(s.rewardItems || []), ...(s.clearRewards || [])]) sum[r.slug] = (sum[r.slug] || 0) + r.qty;
    for (const s of rules) for (const r of s.consumeItems || []) if (sum[r.slug]) sum[r.slug] -= r.qty;
    for (const [slug, qty] of Object.entries(sum)) if ((rs.bag[slug] || 0) < qty) out.push(`도구 ${slug} ${rs.bag[slug] || 0}/${qty}`);
    for (const [slug, qty] of Object.entries(rs.bag)) if (db.items[slug]?.pocket === 'key' && qty > 1) out.push(`도구가 두 번 ${slug} ×${qty}`);
    if (new Set(rs.completedStages).size !== rs.completedStages.length) out.push('끝낸 곳이 두 번 적힘');
    return out;
  }

  return {
    S, state, trainers, db, world, stages, stage, chain, at, summary, guideOf, past, wayThrough, screenOf, guidedStep, follow, wander, earlyAt, aheadOf, checkScreen, reload, newGame, win, lose, missing,
    storyOver, runErrand, followRumours, mon, regionId, root,
  };
}
