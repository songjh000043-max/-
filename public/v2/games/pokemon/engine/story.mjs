/**
 * Pure story progression of the region being played, encounters, repel, Poké Center, HMs,
 * Town Map Fly, Poké Mart, field items, and Hall of Fame helpers.
 * Zero DOM dependency.
 */

import { createBattle, trainerLabel } from './battle.mjs';
import { hasCharm, OVAL_CHARM } from './charms.mjs';
import { collectGuarded, collectTrainerFinds, dropDowsingElsewhere, pickUpPassed, rollHiddenFind } from './finds.mjs';
import { claimStageGifts, leaveDistortion, useGracidea } from './gifts.mjs';
import { withJosa } from './josa.mjs';
import { catchMon } from './looks.mjs';
import { contestRunning } from './bug_contest.mjs';
import { safariPlace, safariRunning } from './safari.mjs';
import {
  arceusLock,
  applyEvoItem,
  applyLevelUpStatsAndMoves,
  createMon,
  evTotal,
  expForLevel,
  getLevelUpEvolutionCandidates,
  getUsableEvoTargets,
  healParty,
  gainFriendship,
  giveWildItem,
  learnOrReplaceMove,
  nextAbility,
  raiseMaxPp,
  resetEvs,
  statNature,
  trainableStats,
} from './pokemon.mjs';
import {
  DEFAULT_RIVAL_NAME,
  getMonAt,
  markCaught,
  PARTY_CAPACITY,
  recordMetTrainer,
  REPEL_TRAINER_COUNTS,
  rivalNameOf as ownRivalName,
  storeMonInPC,
} from './state.mjs';
import { fitsWhen, savedAt } from './people.mjs';
import { bossFor, isBeaten, isLeagueStronger, leagueRooms, meetOptions, mustCount, passBeaten, recordDailyWin, recordTrainerWin, rematchTeam } from './trainers.mjs';
import { configOf, dexGoalOf, hasHM, hasHmBadge, hmBadgeLockKo, isVillainStage, ownOf, playerArt, professorKo, regionOf, regionRule, roamOf, textOf } from './region.mjs';
import { moveRoamers, roamerNews, roamersOf, rollRoamer, settleRoamerTurn, startRoamer } from './roam.mjs';
import { drawWild, wildPool, wildSpots } from './wild.mjs';

export { REPEL_TRAINER_COUNTS, hasHM, roamersOf, settleRoamerTurn };

/** First partners of the region: `{ key: slug }`. The slug names their rival team (`stage.starterRival`). */
export const starterSlugs = (db) => Object.fromEntries((regionOf(db).starterIds || []).map((key) => [key, getSpecies(db, key)?.slug]));
/** The first region's, for readers that do not hand over `db` yet (`starterSlugs`). */
export const STARTER_SLUGS = Object.freeze({
  387: 'turtwig',
  390: 'chimchar',
  393: 'piplup',
});

const MAX_SINGLE_EV = 252;
const MAX_TOTAL_EV = 510;
/** What one vitamin or feather adds. */
const evStep = (item) => item.numbers?.ev_delta ?? 10;
const EV_KO = Object.freeze({ hp: 'HP', atk: '공격', def: '방어', spa: '특수공격', spd: '특수방어', spe: '스피드' });

/* ------------------------------------------------------------------ */
/* Korean particles (조사)                                              */
/* ------------------------------------------------------------------ */

// `withJosa` lives in josa.mjs (battle.mjs uses it too, without importing the story engine).
export { withJosa };

function getSpecies(db, key) {
  const map = db?.pokedex?.species || db?.pokedex || {};
  return map[String(key)] || null;
}

function addBagItem(regionState, itemSlug, qty) {
  if (!regionState.bag) regionState.bag = {};
  regionState.bag[itemSlug] = (regionState.bag[itemSlug] || 0) + qty;
}

function consumeBagItem(regionState, itemSlug, qty = 1) {
  if (!regionState.bag || (regionState.bag[itemSlug] || 0) < qty) return false;
  regionState.bag[itemSlug] -= qty;
  if (regionState.bag[itemSlug] <= 0) delete regionState.bag[itemSlug];
  return true;
}

/* ------------------------------------------------------------------ */
/* Names in the texts                                                  */
/* ------------------------------------------------------------------ */

const rivalNameOf = (db, regionState) => ownRivalName({ rivalNameKo: DEFAULT_RIVAL_NAME, ...regionOf(db) }, regionState?.playerGender);
const namedTexts = new WeakMap();

/** Every `{ holder, key, text }` of `root` whose text names the rival or the professor's assistant (who waits for `formatStoryText` in a spoken line). */
function findNamedTexts(root) {
  const slots = [];
  const walk = (holder) => {
    for (const key of Object.keys(holder)) {
      const v = holder[key];
      if (typeof v === 'string') {
        if (v.includes('{rival}') || (v.includes('{assistant}') && !('text' in holder))) slots.push({ holder, key, text: v });
      } else if (v && typeof v === 'object') walk(v);
    }
  };
  walk(root);
  return slots;
}

/**
 * Writes the rival's name and the assistant's into the story, world and map texts (`{rival}`, `{assistant}` in the data files), so
 * every reader of `db` gets finished text. The assistant goes by the player's gender. The templates are kept aside: a new name,
 * another gender or another save is filled in again.
 */
export function syncRivalName(db, regionState) {
  const name = regionState?.rivalName || rivalNameOf(db, regionState);
  const names = { rival: name, assistant: assistantNameOf(db, regionState) };
  const now = `${names.rival}|${names.assistant}`;
  for (const root of [db?.story, db?.world, db?.mapInfo]) {
    if (!root) continue;
    let state = namedTexts.get(root);
    if (!state) {
      state = { names: null, slots: findNamedTexts(root) };
      namedTexts.set(root, state);
    }
    if (state.names === now) continue;
    state.names = now;
    for (const { holder, key, text } of state.slots) holder[key] = fillNames(text, names);
  }
  return name;
}

function freshStageProgress() {
  return {
    dialogueIdx: 0,
    afterDialogueIdx: 0,
    wildWins: 0,
    wildSteps: 0,
    trainerIdx: 0,
    bossDone: false,
    rivalDone: false,
    wildBossDone: false,
    rewardClaimed: false,
  };
}

/** Progress of a stage that was already cleared once: intro, battles and rewards all done (hub only). */
function clearedStageProgress(stage) {
  return {
    dialogueIdx: (stage?.dialogues || []).length,
    afterDialogueIdx: (stage?.afterDialogues || []).length,
    wildWins: stage?.encounters?.targetWins || 0,
    wildSteps: 0,
    trainerIdx: (stage?.trainers || []).length,
    bossDone: true,
    rivalDone: true,
    wildBossDone: true,
    rewardClaimed: true,
  };
}

function ensureStageProgress(regionState) {
  if (!regionState.stageProgress || typeof regionState.stageProgress !== 'object') {
    regionState.stageProgress = freshStageProgress();
  }
  return regionState.stageProgress;
}

const isCompleted = (rs, stageId) => Array.isArray(rs?.completedStages) && rs.completedStages.includes(stageId);

const isCaught = (rs, key) => Array.isArray(rs?.pokedexCaught) && rs.pokedexCaught.includes(String(key));

/**
 * `wildBoss.untilCaught`: the stage only clears with a catch, a knocked-out legendary can be challenged again.
 * A stage cleared without the catch (old saves) opens its legendary battle again.
 * `wildBoss.returns`: the story goes on without a catch, but after the Hall of Fame the one that got away stands there again.
 */
export const mustCatch = (stage, rs) => Boolean(stage?.wildBoss?.untilCaught
  || (stage?.wildBoss?.returns && rs?.championCleared && isCompleted(rs, stage.id)));
/**
 * The one of this stage was caught. One that is always in its other colour (`wildBoss.shiny`) is not any catch of its species:
 * it is written down by its place (`rs.giftsClaimed`, 'boss:<stage>').
 */
const isBossCaught = (stage, rs) => (stage.wildBoss.shiny === true ? Boolean(rs?.giftsClaimed?.includes(`boss:${stage.id}`)) : isCaught(rs, stage.wildBoss.key));
function noteBossCaught(stage, rs, last) {
  if (stage.wildBoss?.shiny !== true || last?.kind !== 'wildBoss' || last.outcome !== 'caught' || isBossCaught(stage, rs)) return;
  rs.giftsClaimed = [...(rs.giftsClaimed || []), `boss:${stage.id}`];
}
function isWildBossWaiting(stage, rs, prog) {
  const wb = stage?.wildBoss;
  if (!wb) return false;
  if (mustCatch(stage, rs) && isCompleted(rs, stage.id)) return !isBossCaught(stage, rs);
  return !prog.wildBossDone;
}

/** `wildBoss.repeat`: so many of them stand here, one after another. Beaten or caught, each counts (`stageProgress.wildBossCount`). */
const wildBossTimes = (stage) => Math.max(1, Math.floor(stage?.wildBoss?.repeat || 1));

/** The Pokémon of `stage.wildBoss`, ready for its battle. `wildBoss.shiny`: always in its other colour; `wildBoss.moves`: these instead of the last ones of its level. */
export function makeWildBoss(db, stage, rs = null) {
  const wb = stage.wildBoss;
  const mon = createMon(db, wb.key, wb.level, {
    originRegion: regionOf(db).id,
    metLocation: stage.locationKo || stage.nameKo,
    metLevel: wb.level,
    ...(wb.shiny === true ? { shiny: true } : {}),
    ...(wb.moves ? { moves: wb.moves } : {}),
  });
  if (wb.heldItem) mon.heldItem = wb.heldItem;
  if (wb.primal === true) mon.primal = true; // in its old form from the first moment, where the rules know such a thing
  return giveWildItem(db, mon, rs); // what its species carries, unless it has something already
}

/**
 * Roads (routes, caves, forests, Stark Mountain…): wild Pokémon step in between the trainers (`encounters.targetWins`).
 * Lakes and towns have wild Pokémon too, but they are only met by looking for them.
 */
export function isRoadStage(stage) {
  return wildPool(stage).length > 0 && Number.isFinite(stage.encounters.targetWins);
}

/**
 * Wild steps (wins, catches or escapes) needed between road trainer `k - 1` and trainer `k`.
 * The stage's `targetWins` is spread over its trainers, but never thinner than one each: a road full of trainers has wild Pokémon, too.
 */
export function wildStepsBeforeTrainer(stage, k) {
  const target = Math.max(0, Math.floor(stage?.encounters?.targetWins || 0));
  const total = (stage?.trainers || []).length;
  if (total === 0) return target;
  const upTo = (n) => Math.ceil((target * Math.min(n, total)) / total);
  return target > 0 && k < total ? Math.max(1, upTo(k + 1) - upTo(k)) : 0;
}

/**
 * Wild steps before road trainer `k`, rolled at random (0 … 2× the even spread, same average) so a trainer
 * can show up at any time — the player is never told a count. Stored as `stageProgress.wildNeed`.
 */
export function rollWildNeed(stage, k, rng = Math.random) {
  const base = wildStepsBeforeTrainer(stage, k);
  return Math.floor(rng() * (2 * base + 1));
}

/** Black / White Flute played on this road, Cleanse Tag / Pure Incense on the first Pokémon: fewer or more wild Pokémon. */
function wildNeedFor(db, rs, stage, k, rng) {
  const need = rollWildNeed(stage, k, rng);
  const lead = rs.party?.find((m) => m && !m.isEgg);
  const mult = (db?.items?.[lead?.heldItem]?.calmWild ? 2 / 3 : 1) * (FLUTE_MULT[rs.stageProgress?.flute] || 1);
  return mult === 1 ? need : Math.floor(need * mult + Math.random());
}

const FLUTE_MULT = Object.freeze({ calm: 0.5, lure: 1.5 });

/** Plays a flute on the road the player is on. It works until they leave; the other flute takes its place. */
export function playFlute(db, rs, itemSlug) {
  const item = db.items[itemSlug];
  const kind = item?.flute;
  const stage = getStage(db, rs?.stageId);
  if (!FLUTE_MULT[kind]) return { ok: false, msg: '비드로가 아니에요.' };
  if (!stage || getStageProgressSummary(db, rs).phase === 'town' || !(wildStepsBeforeTrainer(stage, rs.stageProgress?.trainerIdx || 0) > 0)) {
    return { ok: false, msg: '여기서는 불어도 달라지는 것이 없어요.' };
  }
  const prog = rs.stageProgress;
  const now = prog.flute || null;
  if (now === kind) return { ok: false, msg: `${item.nameKo} 소리가 아직 퍼지고 있어요.` };
  const done = prog.wildSteps || 0;
  const left = Math.max(0, (Number.isFinite(prog.wildNeed) ? prog.wildNeed : wildStepsBeforeTrainer(stage, prog.trainerIdx || 0)) - done);
  prog.wildNeed = done + Math.round((left * FLUTE_MULT[kind]) / (FLUTE_MULT[now] || 1));
  prog.flute = kind;
  return { ok: true, msg: `${withJosa(item.nameKo, '을', '를')} 불었다! 이곳의 야생 포켓몬이 ${kind === 'calm' ? '덜' : '더 자주'} 나온다!` };
}

/** Nothing wild comes here now (a wild block, a season without any): the steps of this stretch count as taken. A road counts `wildSteps`. */
export function passWild(db, rs) {
  const { stage, total } = getStageProgressSummary(db, rs);
  const prog = ensureStageProgress(rs);
  prog.wildWins = stage?.encounters?.targetWins || 0;
  prog.wildSteps = Math.max(prog.wildSteps || 0, total || 0);
}

/** Repel (non-dev) or the dev wild block: road exploring goes straight to the next unbeaten trainer. */
function isWildBypassed(rs) {
  if (rs?.devMode === true) return rs.devNoWild === true;
  return (rs?.repelRemaining || 0) > 0;
}

function resolveWorld(db, world) {
  return world || db?.world || null;
}

function findTown(world, townId) {
  const towns = world?.towns;
  if (!townId || !towns) return null;
  if (Array.isArray(towns)) return towns.find((t) => t?.id === townId) || null;
  return towns[townId] || null;
}

/** A Pokémon Center beside a road (`towns[].roadStageId`): the road stays a road, only the door is there. */
const roadCenterOf = (world, stageId) => (Array.isArray(world?.towns) ? world.towns : []).find((t) => t.roadStageId && t.roadStageId === placeOf(world, stageId)) || null;

/** Town of a stage (`world.stageToTownId`), or null for roads / dungeons / scenes. */
export function getTownForStage(world, stageId) {
  return findTown(world, world?.stageToTownId?.[placeOf(world, stageId)]);
}

/** A scene told at a place that has its own stage (`world.sceneOf`) shares that place's exits and town. */
export function placeOf(world, stageId) {
  return world?.sceneOf?.[stageId] || stageId;
}

/**
 * `stage.variants: { by, map }`: what differs by an earlier choice (`by` = its place in the save) lies over the stage, `map.default`
 * as long as nothing was chosen. Without `rs`, or without variants, the stage is the one of the data itself.
 */
export function getStage(db, stageId, rs = null) {
  const stages = db?.story?.stages || [];
  const stage = stages.find((s) => s.id === stageId) || null;
  if (!rs || !stage?.variants) return stage;
  const { by, map = {} } = stage.variants;
  return { ...stage, ...(map[savedAt(rs, by)] || map.default) };
}

/** `placeOf` in this save: a scene can be told at another place after another choice (`placeStageId`, or its way back `when` that was chosen). */
const placeIn = (db, w, rs, stageId) => getStage(db, stageId, rs)?.placeStageId
  || (w?.sceneOf?.[stageId] && w.gates?.[stageId]?.find((g) => g.when && fitsWhen(g.when, rs))?.to) || placeOf(w, stageId);

/** The line to read at `idx` or after it: lines meant for another choice (`when`) are passed over, their numbers stay. */
function nextLine(lines, idx, rs, stops = []) {
  let at = idx;
  while (at < lines.length && !stops.includes(at) && !fitsWhen(lines[at]?.when, rs)) at += 1;
  return at;
}

/** `[2, 5]`: the page of the line at `idx`, among the ones this save hears. */
export function pageOf(lines, idx, rs) {
  const heard = (list) => list.filter((line) => fitsWhen(line?.when, rs)).length;
  return [heard(lines.slice(0, idx)) + 1, heard(lines)];
}

/** Moves the bookmarks of a stage over the lines this save does not hear. */
function passLines(stage, prog, rs) {
  const talk = stage.dialogues || [];
  if (talk.some((l) => l?.when)) {
    const stops = (stage.visits || []).map((v) => v.at).filter((at) => at !== prog.enteredAt);
    prog.dialogueIdx = nextLine(talk, prog.dialogueIdx || 0, rs, stops);
  }
  const after = stage.afterDialogues || [];
  if (after.some((l) => l?.when)) prog.afterDialogueIdx = nextLine(after, prog.afterDialogueIdx || 0, rs);
}

/**
 * Writes down what the answer on screen decides (`choices[].set: { path, value }`), before the story goes on. Only what the region
 * allows, and only once: a second answer changes nothing. A wrong answer (`retry`) counts too when it has something to write. Returns true when something was written.
 */
export function settleChoice(db, rs, choice) {
  const { path, value } = choice?.set || {};
  if (!rs || choice.back) return false;
  return Boolean(path && ownOf(db).choices?.[path]?.(rs, value));
}

export function getTownStageForFly(db, flyId) {
  const stages = db?.story?.stages || [];
  const exact = stages.filter((s) => s.flyId === flyId || s.unlockFly === flyId);
  if (exact.length === 0) return null;
  return (
    exact.find((s) => s.type === 'town') ||
    exact.find((s) => s.type === 'gym') ||
    exact[0]
  );
}

export function enterVisit(db, rs) {
  if (rs.activeBattle && !rs.activeBattle.outcome) return false;
  const { visit } = getStageProgressSummary(db, rs);
  if (!visit) return false;
  rs.stageProgress.enteredAt = visit.at;
  delete rs.stageProgress.outsideGym;
  return true;
}

/** Resume a previously visited gym from Fly, preserving both the journey and gym progress. */
export function resumeGym(db, rs, id) {
  const gym = getStage(db, id);
  if (!rs.currentFlyId || gym?.type !== 'gym' || db.world.stageToMapId[id] !== rs.currentFlyId
      || (rs.activeBattle && !rs.activeBattle.outcome)) return false;
  if (id !== rs.stageId && !rs.stageProgressMemo?.[id]) return false;
  if (id === rs.stageId) delete rs.currentFlyId;
  else enterStage(db, db.world, rs, id);
  if (getStageProgressSummary(db, rs).visit?.gym) enterVisit(db, rs);
  return true;
}

/**
 * Lines told around a battle (`stage.scenes`), read with the same controls as `dialogues`:
 * `rival` / `boss` / `wildBoss` / `trainer:<idx>` come right before that battle, `rivalWon` / `rivalLost` right after
 * it (`stageProgress.afterScene`), and `names` asks a player who never told a name before the starter is picked.
 * `partner:<idx>` is the talk of a walking partner. How far each one was read is kept in `stageProgress.scenes`.
 */
function scenePhase(stage, prog, id, rs = null) {
  const lines = id.startsWith('partner:') ? partnerTalk(stage, id.slice(8)) : stage.scenes?.[id];
  const current = lines ? nextLine(lines, prog.scenes?.[id] || 0, rs) : 0;
  if (!lines || current >= lines.length) return null;
  return { phase: 'dialogue', scene: id, lines, labelKo: stage.nameKo, current, total: lines.length };
}

/**
 * Someone who walks part of a stage with the player: `partner: { nameKo, sprite, fromTrainer, toTrainer, lines }`.
 * They are there for the battles `fromTrainer`..`toTrainer`. `lines[k]` (one or more texts) is what they say on the way
 * to battle `fromTrainer + k`: every battle won is followed by the next talk (scene `partner:<idx>`), which heals the party.
 * `backKo` is said when the player left between two battles and comes back (scene `partner:back`). Whoever walks along to the last
 * battle stays for the trainers beside the story as well (`partner:more0` and `more1` in turn: words said after a battle before).
 */
function partnerTalk(stage, at) {
  const p = stage.partner;
  if (p && at === 'back') return [{ nameKo: p.nameKo, sprite: p.sprite, text: p.backKo }];
  if (p && String(at).startsWith(MORE)) return [{ nameKo: p.nameKo, sprite: p.sprite, text: [].concat(p.lines[1 + Number(at.slice(MORE.length))] || p.lines[1] || p.backKo)[0], healParty: true, healBy: p.nameKo }];
  const trainerIdx = Number(at);
  if (!p || trainerIdx < p.fromTrainer || trainerIdx > p.toTrainer) return null;
  const { nameKo, sprite } = p;
  return [].concat(p.lines[trainerIdx - p.fromTrainer] || []).map((text, i) => (
    i === 0 && trainerIdx > p.fromTrainer ? { nameKo, sprite, text, healParty: true, healBy: nameKo } : { nameKo, sprite, text }));
}

/** Who stands beside the player between two battles, with their last words (null = nobody). */
export function getWalkingPartner(stage, regionState) {
  if (!stage?.partner || isCompleted(regionState, stage.id)) return null;
  const idx = ensureStageProgress(regionState).trainerIdx || 0;
  const at = idx < stage.trainers.length ? idx : partnerMore(stage, regionState);
  return (at !== '' && partnerTalk(stage, at)?.at(-1)) || null;
}

const PARTNER_BACK = 'partner:back';
const MORE = 'more';

/** `more0` / `more1`: the partner is still there for the trainers after the story's own. '' = they said goodbye, or nobody is left. */
function partnerMore(stage, rs) {
  if (!stage.partner || stage.partner.toTrainer < stage.trainers.length - 1) return '';
  const { left } = mustCount(null, rs, stage);
  return left ? `${MORE}${left % 2}` : '';
}

/** Back beside the partner left between two battles: a word first, then on together. A talk still open goes on instead. */
function meetPartnerAgain(stage, rs) {
  const prog = ensureStageProgress(rs);
  if (!getWalkingPartner(stage, rs) || prog.afterScene || (prog.dialogueIdx || 0) < stage.dialogues.length) return;
  prog.afterScene = PARTNER_BACK;
}

/** Back from a flight, on the very place left behind. */
export function landHere(db, rs) {
  if (!rs.currentFlyId) return;
  delete rs.currentFlyId;
  meetPartnerAgain(getStage(db, rs.stageId), rs);
}

function setSceneLine(prog, id, idx) {
  prog.scenes = { ...prog.scenes, [id]: idx };
}

/** The scene that stands before the battle (or starter choice) `next`, if it was not read yet. */
function sceneBefore(stage, regionState, next) {
  const { phase } = next;
  if (isCompleted(regionState, stage.id)) return null;
  const id = phase === 'starter' ? (regionState.playerName && regionState.playerName !== '트레이너' ? null : 'names')
    : phase === 'boss' ? (next.rivalBattle ? 'rival' : 'boss')
      : phase === 'trainer' ? `trainer:${next.trainerIdx}` : phase === 'wildBoss' ? phase : null;
  return id && scenePhase(stage, ensureStageProgress(regionState), id, regionState);
}

/** `clearRule` of a stage: a rule of the region (region_<id>.mjs) that has to hold before the stage counts as done. */
const ruleOpen = (db, rs, stage) => Boolean(stage?.clearRule) && !isCompleted(rs, stage.id) && rs.devMode !== true && !regionRule(db, rs, stage.clearRule);

/** Finishes the stages whose `clearRule` has come true since their lines were read, wherever the player is now. What they hand out, or null. */
export function settleRuleStages(db, rs, world = null) {
  let unlocked = null;
  for (const stage of (db.story?.stages || []).filter((s) => s.clearRule && !isCompleted(rs, s.id) && !ruleOpen(db, rs, s))) {
    const prog = rs.stageId === stage.id ? rs.stageProgress : rs.stageProgressMemo?.[stage.id];
    if (!prog || (prog.dialogueIdx || 0) < (stage.dialogues || []).length) continue;
    ({ unlocked } = finalizeStage(db, rs, stage, { stay: true, world }));
    if (rs.stageId !== stage.id) delete rs.stageProgressMemo[stage.id];
  }
  return unlocked;
}

/**
 * `waiting`: the lines are read, but the `clearRule` of the stage does not hold yet. The place stays open like a town.
 * `must`: how many trainers have to be beaten here (`mustCount`). `pastTrainers`: as if they all were.
 */
export function getStageProgressSummary(db, regionState, { pastTrainers = false } = {}) {
  syncRivalName(db, regionState);
  const stage = getStage(db, regionState?.stageId, regionState);
  const repelRemaining = regionState?.repelRemaining || 0;
  const repelActiveType = repelRemaining > 0 ? regionState?.repelActiveType || null : null;
  if (!stage) {
    return {
      stage: null,
      chapter: 0,
      phase: 'complete',
      labelKo: '모험 완료',
      current: 0,
      total: 0,
      repelRemaining,
      repelActiveType,
      nextLabelKo: null,
      road: false,
      must: mustCount(db, regionState, null),
    };
  }
  const road = isRoadStage(stage);
  const must = mustCount(db, regionState, stage);
  const nextStage = stage.nextStageId ? getStage(db, stage.nextStageId) : null;
  const common = {
    stage,
    chapter: stage.chapter,
    repelRemaining,
    repelActiveType,
    nextLabelKo: nextStage?.nameKo ?? null,
    road,
    must,
  };
  const prog = ensureStageProgress(regionState);
  passLines(stage, prog, regionState);
  const after = prog.afterScene && scenePhase(stage, prog, prog.afterScene, regionState);
  if (after) return { ...common, ...after };
  let now = summarizePhase(stage, regionState, road, pastTrainers ? { ...must, left: 0, rest: [] } : must);
  if (now.phase === 'complete' && ruleOpen(db, regionState, stage)) now = { phase: 'town', labelKo: stage.nameKo, current: 0, total: 1, waiting: true };
  return { ...common, ...now, ...sceneBefore(stage, regionState, now) };
}

function rivalPhase(stage, regionState) {
  return { phase: 'boss', labelKo: getStageRival(stage, regionState)?.nameKo || '라이벌', current: 0, total: 1, rivalBattle: true };
}

/** The rival of this stage with the team that answers the player's starter. */
export function getStageRival(stage, regionState) {
  const teams = stage?.starterRival || stage?.rivalBranches;
  const team = teams ? teams[regionState?.starterSlug] || Object.values(teams)[0] : null;
  return team?.sprite?.includes('{') ? { ...team, sprite: resolveStorySprite(team.sprite, regionState) } : team;
}

/** The first battle of all: losing it costs nothing and the story goes on. */
function isFirstRivalBattle(stage) {
  return stage?.type === 'starter';
}

/** Where a trainer of this stage stands: their own spot (a sailor's islet on a water route) or the stage's scene. */
export const trainerScene = (stage, trainer) => {
  const { bg, enemyGround, playerGround } = trainer?.bg ? trainer : stage;
  return { bg, enemyGround, playerGround };
};

/** `trainer` with the names filled into what they say in and around their battle (`{player}`); the same one where there is none. */
export function withNamesSaid(db, regionState, trainer) {
  const said = ['intro', 'outro', 'rematchLineKo'].filter((key) => trainer?.[key]?.includes('{'));
  return said.length ? { ...trainer, ...Object.fromEntries(said.map((key) => [key, formatStoryText(trainer[key], regionState, db)])) } : trainer;
}

/** `createBattle` options of the rival / boss battle waiting on this stage. */
export function getBossBattle(regionState, summary) {
  const { stage, rivalBattle } = summary;
  const enemyTrainer = rivalBattle ? getStageRival(stage, regionState) : bossFor(stage.boss, regionState);
  if (!enemyTrainer) return null;
  return {
    kind: 'boss',
    enemyTrainer,
    bg: stage.bg,
    enemyGround: stage.enemyGround,
    playerGround: stage.playerGround,
    stageId: stage.id,
    ...(rivalBattle && isFirstRivalBattle(stage) ? { special: { kind: 'story', softLoss: true } } : {}),
  };
}

/** `trainer` steps up next: one of the stage's own (`trainerIdx`), or one of `extraTrainers` (null) of the `place`, the stage or its town. */
const trainerPhase = (must, trainer, trainerIdx = null) => ({
  phase: 'trainer', labelKo: trainerFullName(trainer), current: must.beaten, total: must.total, trainersLeft: must.left, trainerIdx, trainer,
});

/** `createBattle` options of the trainer whose turn it is (`phase: 'trainer'`). The ones beside the story carry a `meet`. */
export function getTrainerBattle(db, regionState, { stage, trainer, trainerIdx, place }) {
  if (trainerIdx == null) return meetOptions(db, regionState, trainer, place);
  return { kind: 'trainer', enemyTrainer: trainer, ...trainerScene(stage, trainer), stageId: stage.id };
}

function summarizePhase(stage, regionState, road, must) {
  const prog = ensureStageProgress(regionState);
  const dialogues = stage.dialogues || [];
  const trainers = stage.trainers || [];
  const wildTarget = stage.encounters?.targetWins || 0;
  const trainerIdx = prog.trainerIdx || 0;
  const wildSteps = prog.wildSteps || 0;

  // A city stop is a real choice. Skipping speech must never enter a building.
  const visit = stage.visits?.find(v => (v.at === (prog.dialogueIdx || 0) && prog.enteredAt !== v.at)
    || (v.gym && prog.outsideGym));
  if (visit && !isCompleted(regionState, stage.id) && !prog.bossDone) {
    return { phase: 'visit', visit, labelKo: visit.label, current: 0, total: 1 };
  }
  if ((prog.dialogueIdx || 0) < dialogues.length) {
    return { phase: 'dialogue', lines: dialogues, labelKo: stage.nameKo, current: prog.dialogueIdx || 0, total: dialogues.length };
  }
  if (stage.type === 'starter' && !regionState.starterKey) {
    return { phase: 'starter', labelKo: '파트너 선택', current: 0, total: 1 };
  }
  // `rivalFirst`: the rival stops the player right at the entrance, before the wild grass and the trainers.
  if ((stage.type === 'starter' || stage.rivalFirst) && stage.starterRival && !prog.rivalDone) return rivalPhase(stage, regionState);

  if (road && trainerIdx < trainers.length) {
    // `wildNeed` is the rolled count; saves without it (and fixed test states) use the even spread.
    const need = Number.isFinite(prog.wildNeed) ? prog.wildNeed : wildStepsBeforeTrainer(stage, trainerIdx);
    if (!isWildBypassed(regionState) && wildSteps < need) {
      return {
        phase: 'wild',
        labelKo: `${stage.locationKo || stage.nameKo} 야생`,
        current: wildSteps,
        total: need,
        trainersLeft: must.left,
      };
    }
    return { ...trainerPhase(must, trainers[trainerIdx], trainerIdx), repelSkip: wildSteps < need };
  }
  if (wildTarget > 0 && !must.total && wildSteps < wildTarget && !isWildBypassed(regionState)) {
    return { phase: 'wild', labelKo: `${stage.locationKo || stage.nameKo} 야생`, current: wildSteps, total: wildTarget, trainersLeft: must.left };
  }
  if (!road && trainerIdx < trainers.length) return trainerPhase(must, trainers[trainerIdx], trainerIdx);
  // Then everyone who stands beside the story's own. In a town they are met in the streets, while the town is open already.
  if (must.left && stage.type !== 'town') return { ...trainerPhase(must, must.rest[0].trainer), place: must.rest[0].place };

  if (stage.starterRival && !prog.rivalDone) return rivalPhase(stage, regionState);
  if (stage.boss && !prog.bossDone) {
    return { phase: 'boss', labelKo: stage.boss.nameKo, current: 0, total: 1 };
  }
  if (isWildBossWaiting(stage, regionState, prog)) {
    const times = wildBossTimes(stage);
    return { phase: 'wildBoss', labelKo: stage.wildBoss.nameKo, current: times > 1 ? prog.wildBossCount || 0 : 0, total: times };
  }

  const afterDialogues = Array.isArray(stage.afterDialogues) ? stage.afterDialogues : [];
  if ((prog.afterDialogueIdx || 0) < afterDialogues.length) {
    return { phase: 'afterDialogue', lines: afterDialogues, labelKo: stage.nameKo, current: prog.afterDialogueIdx || 0, total: afterDialogues.length };
  }

  if (stage.type === 'town' && !isCompleted(regionState, stage.id)) {
    return { phase: 'town', labelKo: stage.nameKo, current: 1, total: 1 };
  }

  if (road) {
    // Cleared road: the player stays here (wild battles, rematches, hidden items) until a gate is used.
    const cleared = isCompleted(regionState, stage.id);
    return {
      phase: 'complete',
      labelKo: `${stage.locationKo || stage.nameKo} 클리어`,
      current: 1,
      total: 1,
      roadHub: cleared,
      roadCleared: cleared,
      repelIdle: (regionState?.repelRemaining || 0) > 0,
    };
  }

  return { phase: 'complete', labelKo: `${stage.nameKo} 완료`, current: 1, total: 1 };
}

/** Where the first partner is chosen: the starter stage of the story. */
const starterPlace = (db) => (db?.story?.stages || []).find((s) => s.type === 'starter')?.locationKo || regionOf(db).nameKo;

export function pickStarter(db, regionState, starterKey, playerName, playerGender) {
  const key = String(starterKey);
  const slugs = starterSlugs(db);
  const slug = slugs[key];
  if (!slug) {
    return { ok: false, reason: `${(regionOf(db).starterIds || []).map((k) => getSpecies(db, k)?.nameKo).join(', ')} 가운데 한 마리를 골라 주세요.` };
  }

  regionState.playerName = String(playerName || regionState.playerName || '트레이너').trim() || '트레이너';
  regionState.playerGender = playerGender || regionState.playerGender || 'male';
  followRival(db, regionState);
  regionState.starterKey = key;
  regionState.starterSlug = slug;
  regionState.started = true;

  const starterMon = createMon(db, key, 5, {
    originRegion: regionOf(db).id,
    metLocation: starterPlace(db),
    metLevel: 5,
  });
  regionState.party = [starterMon];
  markCaught(regionState, key);

  const stage = getStage(db, regionState.stageId);
  const prog = ensureStageProgress(regionState);
  if (stage?.type === 'starter') {
    prog.dialogueIdx = (stage.dialogues || []).length;
    prog.rivalDone = false;
    if (stage.scenes?.names) setSceneLine(prog, 'names', stage.scenes.names.length);
  }

  const rival = stage?.starterRival?.[slug] || null;
  return {
    ok: true,
    mon: starterMon,
    starterKey: key,
    starterSlug: slug,
    rival,
    summary: getStageProgressSummary(db, regionState),
  };
}

/** `rewardClaimed` belongs to the stage that hands out, which need not be the one the player stands on (`settleRuleStages`). */
function claimStageRewards(regionState, stage) {
  const prog = regionState.stageId === stage.id ? ensureStageProgress(regionState) : regionState.stageProgressMemo?.[stage.id] || {};
  if (prog.rewardClaimed) return [];
  prog.rewardClaimed = true;
  const granted = [];
  for (const r of stage.rewardItems || []) {
    if (!r?.slug || !r?.qty) continue;
    addBagItem(regionState, r.slug, r.qty);
    granted.push({ slug: r.slug, qty: r.qty });
  }
  return granted;
}

function emptyUnlocked() {
  return { badge: null, hm: null, fly: null, martTier: null, rewards: [], hallOfFame: null };
}

function unlockFlyId(regionState, flyId) {
  if (!flyId) return null;
  if (!Array.isArray(regionState.visitedFlyIds)) regionState.visitedFlyIds = [];
  if (regionState.visitedFlyIds.includes(flyId)) return null;
  regionState.visitedFlyIds.push(flyId);
  return flyId;
}

/** The badge a stage gives (`unlockBadge` = its number or its id). */
const badgeOf = (db, stage) => (db?.rules?.badges || []).find((b) => b.index === stage.unlockBadge || b.id === stage.unlockBadge);

/** What a stage does when it is over the first time besides its rewards: `stage.onClear`, or `config.onClear[stage.id]`. */
const CLEAR_ACTIONS = Object.freeze({ leaveDistortion: (db, rs) => leaveDistortion(db, rs) });

/**
 * Grants a stage's clear unlocks (rewards, badge, HM, fly, mart tier, Hall of Fame) and marks it cleared.
 * Roads (`stay: true`) keep the player where they are; any other stage moves on to `nextStageId`.
 */
function finalizeStage(db, regionState, stage, { stay = false, world = null } = {}) {
  const unlocked = emptyUnlocked();
  const firstClear = !isCompleted(regionState, stage.id);

  unlocked.rewards = claimStageRewards(regionState, stage);

  if (stage.unlockBadge != null) {
    const badgeInfo = badgeOf(db, stage);
    const badgeId = badgeInfo?.id ?? String(stage.unlockBadge);
    if (!Array.isArray(regionState.badges)) regionState.badges = [];
    if (!regionState.badges.includes(badgeId)) {
      regionState.badges.push(badgeId);
      unlocked.badge = badgeInfo || { id: badgeId };
    }
  }

  if (stage.unlockHm) {
    const isNew = unlockHM(regionState, stage.unlockHm);
    if (isNew) {
      unlocked.hm = (db?.rules?.hms || []).find((h) => h.id === stage.unlockHm) || { id: stage.unlockHm };
    }
  }

  unlocked.fly = unlockFlyId(regionState, stage.unlockFly);

  if (stage.unlockMartTier != null) {
    if (stage.unlockMartTier > (regionState.martTier || 1)) {
      regionState.martTier = stage.unlockMartTier;
      unlocked.martTier = stage.unlockMartTier;
    }
  }

  if (firstClear) {
    for (const r of stage.clearRewards || []) {
      addBagItem(regionState, r.slug, r.qty);
      unlocked.rewards.push({ slug: r.slug, qty: r.qty });
    }
    for (const r of stage.consumeItems || []) consumeBagItem(regionState, r.slug, r.qty);
    for (const roamer of roamersOf(stage)) startRoamer(db, regionState, roamer);
    const clearAction = stage.onClear || configOf(db).onClear?.[stage.id];
    CLEAR_ACTIONS[clearAction]?.(db, regionState);
    const [action, argument] = String(clearAction || '').split(':');
    ownOf(db).onClear?.[action]?.(db, regionState, argument, stage);
  }

  // A revisited Hall of Fame stage must not record the team twice.
  if (stage.isHallOfFame && firstClear) {
    unlocked.hallOfFame = completeHallOfFame(db, regionState);
  }

  if (!Array.isArray(regionState.completedStages)) regionState.completedStages = [];
  if (!regionState.completedStages.includes(stage.id)) {
    regionState.completedStages.push(stage.id);
  }
  if (firstClear) unlocked.gifts = claimStageGifts(db, resolveWorld(db, world), regionState);

  // The regional Pokédex becomes the National Pokédex here.
  if (stage.id === regionOf(db).nationalDexStageId && !regionState.nationalDex) {
    regionState.nationalDex = true;
    unlocked.nationalDex = true;
  }

  // The player walks on through the local exits. Only the League and a scene that says so (`moveOn`) pass them along.
  if (stage.moveOn && firstClear) stay = false;
  else if (stage.type !== 'league' && exitsOf(resolveWorld(db, world), stage.id).length) stay = true;
  const ferry = ferryStoryOf(db);
  if (firstClear && stage.id === ferry?.at) regionState.libraryPending = true;
  if (stage.id === ferry?.to) delete regionState.libraryPending;
  let movedTo = null;
  if (!stay && stage.nextStageId) {
    movedTo = stage.nextStageId;
    enterStage(db, world, regionState, stage.nextStageId);
  }

  return { unlocked, movedTo };
}

/**
 * Puts the player on `targetId`. An unfinished stage being left is remembered as-is (dialogue index,
 * wild wins / steps, beaten trainers, boss flags) and restored on return, so going back to a town to heal
 * or shop never resets a road nor replays its intro. An already cleared target skips its intro and opens
 * straight on its town / road hub. `resumed` = the target's saved progress was restored.
 */
function enterStage(db, world, rs, targetId) {
  const target = getStage(db, targetId, rs);
  const fromId = rs.stageId;
  if (!rs.stageProgressMemo || typeof rs.stageProgressMemo !== 'object') rs.stageProgressMemo = {};
  if (fromId && fromId !== targetId && !isCompleted(rs, fromId) && rs.stageProgress) {
    const { lastBattle, ...memo } = rs.stageProgress;
    void lastBattle;
    rs.stageProgressMemo[fromId] = { ...memo };
  }
  rs.stageId = targetId;
  delete rs.currentFlyId;
  dropDowsingElsewhere(resolveWorld(db, world), rs);
  // The last town / city with a Pokémon Center the player stood in: whiteouts send the player back there.
  if (stageHasCenterIn(db, world, targetId)) rs.lastCenterStageId = placeOf(resolveWorld(db, world), targetId);
  const cleared = isCompleted(rs, targetId);
  let resumed = false;
  if (cleared) {
    rs.stageProgress = clearedStageProgress(target);
    delete rs.stageProgressMemo[targetId];
  } else if (rs.stageProgressMemo[targetId]) {
    rs.stageProgress = { ...freshStageProgress(), ...rs.stageProgressMemo[targetId] };
    delete rs.stageProgressMemo[targetId];
    resumed = true;
    meetPartnerAgain(target, rs);
  } else {
    rs.stageProgress = freshStageProgress();
  }
  const w = resolveWorld(db, world);
  const loc = w?.stageToMapId?.[target?.placeStageId || targetId] || target?.flyId || null;
  if (loc !== (w?.stageToMapId?.[placeIn(db, w, rs, fromId)] || null)) moveRoamers(db, rs);
  if (loc) {
    if (!Array.isArray(rs.visitedLocations)) rs.visitedLocations = [];
    if (!rs.visitedLocations.includes(loc)) rs.visitedLocations.push(loc);
  }
  let fly = null;
  if (target?.type === 'gym' && !cleared && !rs.stageProgress.bossDone
      && rs.stageProgress.dialogueIdx >= target.visits?.find(v => v.gym)?.at) rs.stageProgress.outsideGym = true;
  if ((cleared && target) || target?.type === 'gym') fly = unlockFlyId(rs, target.unlockFly);
  const introSeen = resumed && (rs.stageProgress.dialogueIdx || 0) >= (target?.dialogues || []).length;
  return { stage: target, cleared, skippedIntro: cleared || introSeen, resumed, fly };
}

/** Takes the battle result stamped by battle.mjs (`stageProgress.lastBattle`) if it belongs to this stage. */
function takeLastBattle(regionState, stageId) {
  const prog = regionState?.stageProgress;
  const last = prog?.lastBattle || null;
  if (prog) delete prog.lastBattle;
  return last && (last.stageId == null || last.stageId === stageId) ? last : null;
}

/** One road trainer beaten (not a rematch): repel tick. Returns `repelExpired` when it just ran out. */
function tickRepelAfterTrainer(db, regionState) {
  if (regionState?.devMode === true || !((regionState?.repelRemaining || 0) > 0)) return null;
  regionState.repelRemaining -= 1;
  if (regionState.repelRemaining > 0) return null;
  const slug = regionState.repelActiveType || 'repel';
  regionState.repelRemaining = 0;
  regionState.repelActiveType = null;
  return { slug, nameKo: db?.items?.[slug]?.nameKo || slug };
}

/**
 * Moves the story on by one step. A battle win (`lastBattle` stamped by battle.mjs, or `eventType`)
 * counts for the matching phase; rematches never progress anything. Road extras are returned when
 * they happen: `repelExpired`, `roadItems` (field items after a trainer), `hiddenItem` (after a wild win).
 * `opts.world` (or `db.world`) enables the road item helpers; `opts.rng` is for tests.
 */
export function advanceStage(db, regionState, eventType = null, opts = {}) {
  const stage = getStage(db, regionState?.stageId, regionState);
  if (!stage) {
    return { ok: false, reason: '더 이어질 이야기가 없어요.', summary: getStageProgressSummary(db, regionState) };
  }

  const world = resolveWorld(db, opts?.world);
  const rng = typeof opts?.rng === 'function' ? opts.rng : Math.random;
  const prog = ensureStageProgress(regionState);
  const last = takeLastBattle(regionState, stage.id);
  noteBossCaught(stage, regionState, last);
  let before = getStageProgressSummary(db, regionState);
  // So is one with the boss, from before everybody else had to be beaten first.
  const pastTrainers = before.phase === 'trainer' && !last?.rematch && ['boss', 'wildBoss'].includes(last?.kind);
  if (pastTrainers) before = getStageProgressSummary(db, regionState, { pastTrainers });
  // The battle is already fought (a save from before these scenes): what was left to say before it is dropped.
  if (last && !last.rematch && ['trainer', 'boss', 'wildBoss'].includes(last.kind) && before.scene) {
    setSceneLine(prog, before.scene, before.total);
    before = getStageProgressSummary(db, regionState, { pastTrainers });
  }
  const road = before.road;
  let action = eventType || before.phase;
  let earlyRewards = [];
  const extras = {};
  /** After a wild win on a road: what was passed without the HM for it, then maybe something hidden. */
  const lookForItems = () => {
    if (!road || !world || last?.outcome === 'caught') return;
    extras.roadItems = pickUpPassed(db, world, regionState, stage.id, prog.trainerIdx || 0);
    extras.hiddenItem = rollHiddenFind(db, world, regionState, stage.id, rng);
  };

  if (last?.rematch) {
    return {
      ok: true,
      action: 'rematch',
      rematch: true,
      trainerIdx: last.trainerIdx ?? null,
      stageCompleted: false,
      summary: before,
    };
  }

  if (mustCatch(stage, regionState) && last?.kind !== 'wild' && (before.phase === 'wildBoss' || last?.kind === 'wildBoss')) {
    const cleared = last?.kind === 'wildBoss' && (last.outcome === 'caught' || regionState.devMode === true);
    if (cleared) prog.wildBossDone = true;
    if (!cleared || isCompleted(regionState, stage.id)) {
      // Knocked out: it shows itself again right here. Already cleared stage: nothing else to settle.
      return {
        ok: true,
        action: 'wildBoss',
        wildBossRetry: !cleared,
        stageCompleted: false,
        summary: getStageProgressSummary(db, regionState),
      };
    }
  }

  const wildResult = last?.kind === 'wild' || (eventType === 'wild' && !last);
  if (wildResult && before.phase !== 'wild') {
    // A wild battle outside the wild phase (cleared road, repel walk…): it only counts as a step.
    prog.wildSteps = (prog.wildSteps || 0) + 1;
    lookForItems();
    return { ok: true, action: 'wild', stayed: true, stageCompleted: false, ...extras, summary: getStageProgressSummary(db, regionState) };
  }

  if (before.lines?.[before.current]?.ask) {
    return { ok: false, reason: '대답을 먼저 정해 주세요.', summary: before };
  }
  if (before.scene) {
    setSceneLine(prog, before.scene, before.current + 1);
    if (prog.afterScene === before.scene && before.current + 1 >= before.total) delete prog.afterScene;
    if (before.scene === PARTNER_BACK || before.scene.startsWith(`partner:${MORE}`)) delete prog.scenes[before.scene]; // one line, said every time
    action = 'dialogue';
  } else if (before.phase === 'dialogue') {
    prog.dialogueIdx = (prog.dialogueIdx || 0) + 1;
    passLines(stage, prog, regionState);
    action = 'dialogue';
    // Grant wildBoss support items (e.g., Master Ball for Giratina) right after dialogue
    if (prog.dialogueIdx >= (stage.dialogues || []).length && stage.wildBoss && (stage.rewardItems || []).length > 0) {
      earlyRewards = claimStageRewards(regionState, stage);
    }
  } else if (before.phase === 'starter') {
    return { ok: false, reason: '파트너 포켓몬을 먼저 골라 주세요.', summary: before };
  } else if (before.phase === 'wild') {
    prog.wildWins = (prog.wildWins || 0) + 1;
    prog.wildSteps = (prog.wildSteps || 0) + 1;
    if (road && !Number.isFinite(prog.wildNeed)) prog.wildNeed = wildNeedFor(db, regionState, stage, prog.trainerIdx || 0, rng);
    action = 'wild';
    lookForItems();
  } else if (before.phase === 'trainer' && before.trainerIdx == null) {
    Object.assign(extras, beatExtra(db, regionState, stage, before.trainer));
    action = 'trainer';
  } else if (before.phase === 'trainer') {
    const idx = prog.trainerIdx || 0;
    prog.trainerIdx = idx + 1;
    if (stage.trainersStay) {
      recordTrainerWin(regionState, stage.trainers[idx]);
    }
    // Whoever was beaten out of turn (a save from before this place had its own stage, the floor of a Gym) does not step up again.
    if (stage.trainersStay || stage.type === 'gym') passBeaten(stage, regionState);
    prog.wildSteps = 0;
    if (idx >= stage.partner?.fromTrainer && partnerTalk(stage, idx + 1)?.length) prog.afterScene = `partner:${idx + 1}`;
    else if (prog.trainerIdx >= stage.trainers.length) partnerGoesOn(stage, regionState);
    if (road) prog.wildNeed = wildNeedFor(db, regionState, stage, idx + 1, rng);
    recordMetTrainer(regionState, stage.id, idx);
    action = 'trainer';
    if (road) {
      const expired = tickRepelAfterTrainer(db, regionState);
      if (expired) extras.repelExpired = expired;
    }
    if (world) extras.roadItems = collectTrainerFinds(db, world, regionState, stage.id, prog.trainerIdx - 1);
  } else if (before.phase === 'boss') {
    if (before.rivalBattle || eventType === 'rival') {
      prog.rivalDone = true;
      if (stage.scenes?.rivalWon) prog.afterScene = 'rivalWon';
      action = 'rival';
    } else {
      prog.bossDone = true;
      action = 'boss';
    }
  } else if (before.phase === 'wildBoss') {
    if (before.total > 1) prog.wildBossCount = before.current + 1;
    prog.wildBossDone = before.current + 1 >= before.total;
    action = 'wildBoss';
  } else if (before.phase === 'afterDialogue') {
    prog.afterDialogueIdx = (prog.afterDialogueIdx || 0) + 1;
    action = 'afterDialogue';
  } else if (before.phase === 'visit') {
    return { ok: false, reason: '갈 곳을 골라 주세요.', summary: before };
  } else if (before.waiting) {
    return { ok: false, reason: `${stage.goalKo}.`, summary: before };
  } else if (before.phase === 'town' && before.must.left && !isCompleted(regionState, stage.id) && regionState.devMode !== true) {
    return { ok: false, reason: `${TRAINERS_LOCK_KO}.`, summary: before };
  } else if (before.phase === 'town' || before.phase === 'complete') {
    if (road && isCompleted(regionState, stage.id)) {
      // "Next" on a cleared road = walking through its story gate.
      if (world?.gates?.[stage.id]?.length) {
        const hop = nextStoryHop(db, world, regionState, stage.id);
        if (!hop?.gate.unlocked) return { ok: false, reason: '더 나아갈 곳이 없어요.', summary: before };
        const res = travelThroughGate(db, world, regionState, hop.gate.to);
        return { ...res, action: 'travel', movedTo: res.to, stageCompleted: false };
      }
      if (!stage.nextStageId) {
        return { ok: false, reason: '더 나아갈 곳이 없어요.', summary: before };
      }
      const entered = enterStage(db, world, regionState, stage.nextStageId);
      return {
        ok: true,
        action: 'travel',
        movedTo: stage.nextStageId,
        skippedIntro: entered.skippedIntro,
        resumed: entered.resumed,
        stageCompleted: false,
        unlocked: { ...emptyUnlocked(), fly: entered.fly },
        summary: getStageProgressSummary(db, regionState),
      };
    }
    const fin = finalizeStage(db, regionState, stage, { stay: road, world });
    return {
      ok: true,
      action: 'stageComplete',
      completedStageId: stage.id,
      movedTo: fin.movedTo,
      roadCleared: road,
      unlocked: fin.unlocked,
      summary: getStageProgressSummary(db, regionState),
    };
  }

  return settleStep(db, regionState, stage, { action, before, world, extras, earlyRewards });
}

/** One of `extraTrainers` who had to be beaten is: written down, the spray ticks, whoever walks along has a word. */
function beatExtra(db, regionState, stage, trainer, tier = 0) {
  recordTrainerWin(regionState, trainer, tier);
  partnerGoesOn(stage, regionState);
  const repelExpired = isRoadStage(stage) ? tickRepelAfterTrainer(db, regionState) : null;
  return repelExpired ? { repelExpired } : {};
}

function partnerGoesOn(stage, rs) {
  const more = partnerMore(stage, rs);
  if (more) rs.stageProgress.afterScene = `partner:${more}`;
}

/** After every step: what a town hands out on arrival, and the end of the stage once nothing is left to do on it. */
function settleStep(db, regionState, stage, { action, before, world, extras = {}, earlyRewards = [] }) {
  const { road } = before;
  const after = getStageProgressSummary(db, regionState);
  // On entering town hub after dialogues, grant town rewards/fly/martTier immediately while staying at Town Hub
  if (after.phase === 'town' && before.phase !== 'town') {
    const unlocked = emptyUnlocked();
    unlocked.rewards = claimStageRewards(regionState, stage);
    unlocked.fly = unlockFlyId(regionState, stage.unlockFly);
    if (stage.unlockMartTier != null && stage.unlockMartTier > (regionState.martTier || 1)) {
      regionState.martTier = stage.unlockMartTier;
      unlocked.martTier = stage.unlockMartTier;
    }
    return {
      ok: true,
      action,
      stageCompleted: false,
      enteredTown: true,
      unlocked,
      ...extras,
      summary: after,
    };
  }
  // Automatically finalize once all objectives of the stage are complete (roads stay put).
  if (after.phase === 'complete' && !isCompleted(regionState, stage.id)) {
    if (!road && world) (extras.roadItems ??= []).push(...collectTrainerFinds(db, world, regionState, stage.id, Infinity));
    const fin = finalizeStage(db, regionState, stage, { stay: road, world });
    if (earlyRewards.length > 0 && fin.unlocked.rewards.length === 0) {
      fin.unlocked.rewards = earlyRewards;
    }
    return {
      ok: true,
      action,
      stageCompleted: true,
      completedStageId: stage.id,
      movedTo: fin.movedTo,
      roadCleared: road,
      unlocked: fin.unlocked,
      ...extras,
      summary: getStageProgressSummary(db, regionState),
    };
  }

  return {
    ok: true,
    action,
    stageCompleted: false,
    earlyRewards,
    ...extras,
    summary: after,
  };
}

/** Puts the story on line `idx` of the lines now being read. */
function setTalkLine(regionState, summary, idx) {
  const prog = ensureStageProgress(regionState);
  if (summary.scene) setSceneLine(prog, summary.scene, idx);
  else prog[summary.phase === 'afterDialogue' ? 'afterDialogueIdx' : 'dialogueIdx'] = idx;
}

const NAME_MAX = 12;

/** A typed name as it is kept: one line, no braces (they mark names in the story texts), at most 12 letters. */
function cleanName(value) {
  return [...String(value ?? '').replace(/[{}]/g, '').replace(/\s+/g, ' ').trim()].slice(0, NAME_MAX).join('').trim();
}

/** Name offered in the field of an `ask` line. */
export function getAskDefault(regionState, ask, db = null) {
  if (ask === 'rivalName') return regionState?.rivalName || rivalNameOf(db, regionState);
  const own = regionState?.playerName;
  const { boy, girl } = heroNames(db);
  if (own && !['트레이너', boy, girl].includes(own)) return own;
  return isFemalePlayer(regionState) ? girl : boy;
}

/** The two heroes of the region. Whoever is not played is the professor's assistant. */
function heroNames(db) {
  const { m = '주인공', f = '주인공' } = regionOf(db).playerNames || {};
  return { boy: m, girl: f };
}

/** The rival is the hero who was not picked: another gender, another rival. A name the player gave stays. */
function followRival(db, regionState) {
  const own = Object.values(regionOf(db).rivalNamesKo || {});
  if (own.includes(regionState.rivalName)) regionState.rivalName = rivalNameOf(db, regionState);
}

/** Answers the question on screen (`ask`: `gender` | `playerName` | `rivalName`) and goes to the next line. */
export function answerStoryAsk(db, regionState, value) {
  const summary = getStageProgressSummary(db, regionState);
  const ask = summary.lines?.[summary.current]?.ask;
  if (!ask) return { ok: false, reason: '지금은 물어본 것이 없어요.', summary };
  if (ask === 'gender') {
    regionState.playerGender = value === 'female' ? 'female' : 'male';
    followRival(db, regionState);
  } else regionState[ask] = cleanName(value) || (ask === 'rivalName' ? rivalNameOf(db, regionState) : heroNames(db)[isFemalePlayer(regionState) ? 'girl' : 'boy']);
  setTalkLine(regionState, summary, summary.current + 1);
  return { ok: true, ask, summary: getStageProgressSummary(db, regionState) };
}

/** A choice with `back: n` returns to the question asked `n` lines ago. */
export function stepBackStory(db, regionState, n) {
  const summary = getStageProgressSummary(db, regionState);
  if (!summary.lines) return summary;
  setTalkLine(regionState, summary, Math.max(0, summary.current - n));
  return getStageProgressSummary(db, regionState);
}

/**
 * Skip the rest of the current dialogue block in one go. Stops right before the
 * next line that has `choices` or an `ask` (the player must answer it), otherwise runs to the
 * end of the block and settles town entry / stage finalize exactly like advanceStage.
 */
export function skipCurrentDialogues(db, regionState) {
  const before = getStageProgressSummary(db, regionState);
  const stage = before.stage;
  const list = before.lines;
  if (!list) {
    return { ok: false, reason: '건너뛸 대화가 없어요.', skippedCount: 0, healed: false, stoppedAtChoice: false, summary: before };
  }

  const start = before.current;
  const visit = before.phase === 'dialogue' && !before.scene && stage.visits?.find(v => v.at > start);
  const heard = (line) => fitsWhen(line?.when, regionState);
  let stop = visit ? visit.at : list.length;
  for (let i = start; i < stop; i += 1) {
    if (!heard(list[i])) continue;
    if (list[i]?.ask || (Array.isArray(list[i]?.choices) && list[i].choices.length > 0)) {
      stop = i;
      break;
    }
  }

  let healed = false;
  let healBy = '';
  for (let i = start; i < stop; i += 1) {
    if (list[i]?.healParty === true && heard(list[i])) {
      healed = true;
      healBy = list[i].healBy || healBy;
    }
  }
  healed = healed && Boolean(regionState.party?.length);
  if (healed) healParty(regionState);

  const skippedCount = stop - start;
  const stoppedAtChoice = Boolean(list[stop]?.ask || list[stop]?.choices?.length);

  if (stop < list.length) {
    setTalkLine(regionState, before, stop);
    return {
      ok: true,
      action: before.phase,
      skippedCount,
      healed,
      healBy,
      stoppedAtChoice,
      stageCompleted: false,
      unlocked: null,
      earlyRewards: [],
      summary: getStageProgressSummary(db, regionState),
    };
  }

  // Run to the end: leave one line for advanceStage so rewards / town entry /
  // finalize go through the very same path as a normal "next" press.
  setTalkLine(regionState, before, Math.max(start, list.findLastIndex(heard)));
  const res = advanceStage(db, regionState);
  return {
    ...res,
    skippedCount,
    healed,
    healBy,
    stoppedAtChoice: false,
    unlocked: res.unlocked || null,
    earlyRewards: res.earlyRewards || [],
  };
}

function isFemalePlayer(regionState) {
  const g = String(regionState?.playerGender || '').toLowerCase();
  return g === 'f' || g === 'female';
}

const assistantNameOf = (db, rs) => heroNames(db)[isFemalePlayer(rs) ? 'boy' : 'girl'];

/**
 * Fills in the names of a line. `values` = what only the caller knows: `{ species, species2, item, move, badge, place }` (key, slug or id,
 * or the name itself), `{ count, count2, size, money, name }`. One that is not given stays as it is written.
 */
export function formatStoryText(text, regionState, db, values = null) {
  if (text == null) return '';
  const str = String(text);
  if (!str.includes('{')) return str;
  const female = isFemalePlayer(regionState);
  const { boy, girl } = heroNames(db);
  const rawName = typeof regionState?.playerName === 'string' ? regionState.playerName.trim() : '';
  const player = rawName && rawName !== '트레이너' ? rawName : (female ? girl : boy);
  const assistant = assistantNameOf(db, regionState);
  const starterKey = regionState?.starterKey != null ? String(regionState.starterKey) : '';
  const starter = getSpecies(db, starterKey)?.nameKo || '파트너';
  const rivalStarter = getSpecies(db, regionOf(db).rivalStarter?.[starterKey])?.nameKo || '파트너';
  const rival = regionState?.rivalName || rivalNameOf(db, regionState);
  const names = { player, assistant, starter, rivalStarter, rival, assistantSprite: resolveStorySprite('{assistantSprite}', regionState) };
  return fillNames(str, values ? { ...names, ...toldValues(db, values) } : names);
}

const speciesKo = (db, v) => getSpecies(db, String(v))?.nameKo;
const TOLD = Object.freeze({
  species: speciesKo,
  species2: speciesKo,
  item: (db, v) => db?.items?.[v]?.nameKo,
  move: (db, v) => db?.moves?.[v]?.nameKo,
  badge: (db, v) => (db?.rules?.badges || []).find((b) => b.id === v || b.index === v)?.nameKo,
  place: (db, v) => (db?.story?.stages || []).find((s) => s.id === v)?.locationKo,
  money: (_, v) => (typeof v === 'number' ? v.toLocaleString('ko-KR') : null),
  count: null,
  count2: null,
  size: null,
  name: null,
});
function toldValues(db, values) {
  return Object.fromEntries(Object.keys(TOLD).filter((key) => values[key] != null).map((key) => [key, TOLD[key]?.(db, values[key]) ?? String(values[key])]));
}

/** Fills in the names. A particle written right after one (`{player}는`, `{rival}이가`) follows that name's 받침. */
function fillNames(text, values) {
  return text.replace(STORY_NAME_RE, (all, key, tail = '') => {
    if (values[key] == null) return all;
    const pair = STORY_NAME_JOSA[tail];
    if (!pair) return values[key] + tail;
    // `로` and `로부터` go by the ㄹ as well (서울로, 서울로부터), and a round number ends in 십, 백, 천 or 만 (10으로).
    if (pair[0].startsWith('으로')) return (/[1-9][\d,]*0$/.test(values[key]) ? values[key] + pair[0].slice(0, 2) : withJosa(values[key], '으로', '로')) + pair[0].slice(2);
    return withJosa(values[key], pair[0], pair[1]);
  });
}

const STORY_NAME_JOSA = Object.freeze({
  이: ['이', '가'], 가: ['이', '가'], 은: ['은', '는'], 는: ['은', '는'], 을: ['을', '를'], 를: ['을', '를'],
  과: ['과', '와'], 와: ['과', '와'], 이랑: ['이랑', '랑'], 랑: ['이랑', '랑'],
  잖아: ['이잖아', '잖아'], 구나: ['이구나', '구나'], 로군: ['이로군', '로군'],
  // `이` after a first name (용식이가 / 민호가), calls and quotes.
  이가: ['이가', '가'], 이는: ['이는', '는'], 이를: ['이를', '를'], 이도: ['이도', '도'], 이네: ['이네', '네'],
  아: ['아', '야'], 야: ['아', '야'], 과의: ['과의', '와의'], 와의: ['과의', '와의'],
  라고: ['이라고', '라고'], 이라고: ['이라고', '라고'], 이라는: ['이라는', '라는'], 라는: ['이라는', '라는'], 였지: ['이었지', '였지'],
  이냐: ['이냐', '냐'], 냐: ['이냐', '냐'], 이로구나: ['이로구나', '로구나'], 로구나: ['이로구나', '로구나'],
  이라면: ['이라면', '라면'], 라면: ['이라면', '라면'], 이군: ['이군', '군'], 군: ['이군', '군'], 이밖에: ['이밖에', '밖에'], 밖에: ['이밖에', '밖에'],
  로: ['으로', '로'], 으로: ['으로', '로'], 로부터: ['으로부터', '로부터'], 으로부터: ['으로부터', '로부터'],
  다: ['이다', '다'], 이다: ['이다', '다'], 인가: ['인가', '인가'], 야말로: ['이야말로', '야말로'], 이야말로: ['이야말로', '야말로'],
  이지만: ['이지만', '지만'], 지만: ['이지만', '지만'],
  이지요: ['이지요', '지요'], 지요: ['이지요', '지요'], 이지: ['이지', '지'], 이라니: ['이라니', '라니'], 라니: ['이라니', '라니'], 이였구나: ['이였구나', '였구나'], 였구나: ['이였구나', '였구나'],
});
const STORY_NAME_RE = new RegExp(`\\{(player|assistant|starter|rivalStarter|rival|assistantSprite|${Object.keys(TOLD).join('|')})\\}`
  + '((?:이?로구나|이?였구나|이?라면|이?밖에|이?지요|이?지만|이지|이?라니|으?로부터|으?로|이?야말로|이?다|인가|이?[냐군]|이라[고는]|이랑|이[가는를도네]|[과와]의|라[고는]|였지|[이가은는을를과와랑아야])(?![가-힣])|잖아|구나|로군)?', 'g');

export function resolveStorySprite(sprite, regionState) {
  if (sprite === '{playerSprite}') {
    return playerArt(null, isFemalePlayer(regionState) ? 'female' : 'male');
  }
  if (sprite === '{assistantSprite}') {
    return playerArt(null, isFemalePlayer(regionState) ? 'female' : 'male', 'partner');
  }
  return sprite;
}

/** True while a spray (or the dev wild block) keeps wild Pokémon away here. */
export function wildBlocked(regionState) {
  // Dev mode wild block: skips every wild encounter without touching repel counters or the bag.
  if (regionState?.devNoWild === true) return true;
  // The spray ticks per trainer (see advanceStage). While its switch is on nobody wild comes, on a road without trainers too.
  return regionState?.devMode !== true && (regionState?.repelRemaining || 0) > 0;
}

/**
 * Looks for a wild Pokémon at `stage`: `{ mon, spot }` or null. `spotId` = that spot only (`surf`), otherwise anywhere
 * on this road. Roaming legends pass by on foot and over the water, never on a hook.
 * `items`: it may be a thing instead of a Pokémon, `{ item, via, spot }` (`drawWild`).
 */
export function findWild(db, stage, regionState, { roamers = true, rng = Math.random, spotId = null, items = false } = {}) {
  if (!wildPool(stage).length) return null;
  if (wildBlocked(regionState)) {
    // Where roaming Pokémon have roads of their own, a strong lead still meets them behind a spray.
    const bold = roamers && roamOf(db) && regionState.devNoWild !== true && rollRoamer(db, regionState, rng, { stageId: stage.id, sprayed: true });
    const spot = bold && wildSpots(db, stage, regionState).find((s) => s.open && (spotId ? s.id === spotId : ['walk', 'surf'].includes(s.kind)));
    return spot ? { mon: bold, spot } : null;
  }
  // Nobody can tell what it is here (`disguise` of the region): `{ mon, spot, disguise: { as, holdKo } }`, and it stays out of the Pokédex.
  const veil = ownOf(db).disguise?.(db, regionState, stage);
  const found = drawWild(db, stage, regionState, { spotId, rng, unseen: Boolean(veil), items });
  if (found?.item) return found;
  if (found && veil) return { ...found, disguise: veil };
  const roamer = roamers && found && ['walk', 'surf'].includes(found.spot.kind) ? rollRoamer(db, regionState, rng, { stageId: stage.id }) : null;
  return roamer ? { mon: roamer, spot: found.spot } : found;
}

export const rollWildEncounter = (db, stage, regionState, opts) => findWild(db, stage, regionState, opts)?.mon || null;

/** Repels in the bag: `[{ slug, nameKo, trainers, qty }]`, the kind used last (`rs.lastRepel`) first, then weakest first. */
export function getOwnedRepels(db, regionState) {
  return Object.entries(REPEL_TRAINER_COUNTS)
    .map(([slug, trainers]) => ({
      slug,
      nameKo: db?.items?.[slug]?.nameKo || slug,
      trainers,
      qty: regionState?.bag?.[slug] || 0,
    }))
    .filter((r) => r.qty > 0)
    .sort((a, b) => (b.slug === regionState?.lastRepel) - (a.slug === regionState?.lastRepel));
}

/**
 * Repel = the next N road trainers come straight away, no wild Pokémon in between
 * (`repel` 1 · `super-repel` 2 · `max-repel` 3). Dev mode only switches the wild block on.
 */
export function applyRepel(db, regionState, itemSlug) {
  const trainers = REPEL_TRAINER_COUNTS[itemSlug];
  if (!trainers) {
    return { ok: false, msg: '스프레이가 아니에요.', remaining: regionState?.repelRemaining || 0 };
  }
  if (regionState?.devMode === true) {
    // Dev mode has no repel steps and uses nothing up: a spray only switches the wild block on.
    regionState.devNoWild = true;
    regionState.repelRemaining = 0;
    regionState.repelActiveType = null;
    return { ok: true, dev: true, msg: '야생 포켓몬 차단을 켰어요. 야생 포켓몬이 나타나지 않아요.', remaining: 0 };
  }
  const nameKo = db?.items?.[itemSlug]?.nameKo || itemSlug;
  // One that is switched off is still half full: it goes on again before a new can is opened.
  if (resumeRepel(regionState)) {
    const onKo = db?.items?.[regionState.repelActiveType]?.nameKo || '스프레이';
    return { ok: true, resumed: true, msg: `쓰던 ${withJosa(onKo, '을', '를')} 다시 켰다!`, remaining: regionState.repelRemaining };
  }
  if ((regionState?.repelRemaining || 0) > 0) {
    return { ok: false, msg: '아직 스프레이의 효과가 남아 있어요.', remaining: regionState.repelRemaining };
  }
  if (!consumeBagItem(regionState, itemSlug, 1)) {
    return { ok: false, msg: `${withJosa(nameKo, '이', '가')} 가방에 없어요.`, remaining: regionState?.repelRemaining || 0 };
  }
  regionState.repelRemaining = trainers;
  regionState.repelActiveType = itemSlug;
  regionState.lastRepel = itemSlug;
  return {
    ok: true,
    slug: itemSlug,
    nameKo,
    trainers,
    msg: `${withJosa(nameKo, '을', '를')} 사용했다! 다음 트레이너 ${trainers}명까지 야생 포켓몬을 피해요.`,
    remaining: trainers,
    remainingInBag: regionState.bag?.[itemSlug] || 0,
  };
}

/** Switches the working spray off; the trainers it still covers are kept (`rs.repelHeld`). */
export function pauseRepel(regionState) {
  if (!((regionState?.repelRemaining || 0) > 0)) return false;
  regionState.repelHeld = { slug: regionState.repelActiveType || 'repel', left: regionState.repelRemaining };
  regionState.repelRemaining = 0;
  regionState.repelActiveType = null;
  return true;
}

/** Switches a paused spray on again; nothing is taken from the bag. */
export function resumeRepel(regionState) {
  const held = regionState?.repelHeld;
  if (!(held?.left > 0) || (regionState.repelRemaining || 0) > 0) return false;
  regionState.repelRemaining = held.left;
  regionState.repelActiveType = held.slug;
  delete regionState.repelHeld;
  return true;
}

/**
 * Pokémon Centers exist only in towns/cities and at the Pokémon League (incl. the Fight Area).
 * Routes, caves, gyms and story scenes have none — whiteout recovery is the only exception.
 */
function stageHasCenter(stage) {
  if (!stage) return false;
  if (stage.type === 'town' || stage.type === 'league') return true;
  return /league|fight_area/i.test(String(stage.id || ''));
}

/**
 * `canUsePokemonCenter(db, rs, world)`: town data decides (`hasCenter: false` → Twinleaf uses Mom's house).
 * The old one-argument form `canUsePokemonCenter(stage)` still works for stage objects.
 */
export function canUsePokemonCenter(dbOrStage, regionState, world) {
  const legacy = regionState === undefined && !dbOrStage?.story;
  if (legacy) return stageHasCenter(dbOrStage);
  const db = dbOrStage;
  const w = resolveWorld(db, world);
  const flyId = regionState?.currentFlyId;
  if (regionState?.leagueRun) return false;
  if (flyId) {
    // Standing in a Fly destination rather than on the story stage.
    const stageId = Object.keys(w?.stageToMapId || {}).find((id) => w.stageToMapId[id] === flyId && getTownForStage(w, id));
    if (stageId) return getTownForStage(w, stageId).hasCenter !== false;
    if (flyId.startsWith('ROUTE_') || flyId === regionOf(db).startFlyId) return false;
  }
  const stage = getStage(db, regionState?.stageId);
  if (!stage) return false;
  const town = getTownForStage(w, stage.id) || roadCenterOf(w, stage.id);
  if (town) return town.hasCenter !== false;
  return stageHasCenter(stage);
}

/** Does `stageId` (a town / city / League stage) have a Pokémon Center? Twinleaf (Mom's house) does not. */
function stageHasCenterIn(db, world, stageId) {
  const w = resolveWorld(db, world);
  const town = getTownForStage(w, stageId) || roadCenterOf(w, stageId);
  if (town) return town.hasCenter !== false;
  return stageHasCenter(getStage(db, stageId));
}

/**
 * Pokémon Center the player is rushed to after a whiteout: the last town / city with a Center entered
 * (`rs.lastCenterStageId`), else (old saves) the latest one at or before the current stage in story order
 * among the current and cleared stages. null = none yet (e.g. the first rival battle near Twinleaf).
 */
export function findWhiteoutCenterStage(db, regionState, world = null) {
  const rs = regionState;
  if (!rs) return null;
  if (rs.lastCenterStageId && getStage(db, rs.lastCenterStageId) && stageHasCenterIn(db, world, rs.lastCenterStageId)) {
    return rs.lastCenterStageId;
  }
  const stages = db?.story?.stages || [];
  const cur = stages.findIndex((st) => st.id === rs.stageId);
  for (let i = cur; i >= 0; i--) {
    const st = stages[i];
    if ((i === cur || isCompleted(rs, st.id)) && stageHasCenterIn(db, world, st.id)) return st.id;
  }
  return null;
}

/**
 * Whiteout ("눈앞이 깜깜해졌다"): the party is fully healed for free (no study points) at the last visited
 * Pokémon Center and the player stands there. The unfinished stage left behind keeps its progress
 * (beaten trainers, wild steps, dialogue index) through `enterStage`'s memo, so going back resumes it —
 * a lost trainer / boss is fought again, beaten ones are not. Before the first Center it is Mom's house (`home`).
 */
export function whiteoutToCenter(db, regionState, world = null) {
  const rs = regionState;
  if (!rs) return { ok: false };
  rs.activeBattle = null;
  if (rs.stageProgress) delete rs.stageProgress.lastBattle;
  healParty(rs);
  const from = rs.stageId;
  const center = findWhiteoutCenterStage(db, rs, world);
  const home = center ? null : homeStage(db, world, rs);
  const target = center || home;
  let moved = false;
  if (target && target !== from) {
    enterStage(db, world, rs, target);
    moved = true;
  } else {
    delete rs.currentFlyId;
  }
  const w = resolveWorld(db, world);
  const here = rs.stageId;
  const town = getTownForStage(w, here);
  const stage = getStage(db, here);
  if (stage?.type === 'gym' && !isCompleted(rs, here)
      && (rs.stageProgress.dialogueIdx || 0) >= (stage.visits?.find(v => v.gym)?.at || 0)) rs.stageProgress.outsideGym = true;
  return {
    ok: true,
    from,
    to: here,
    moved,
    hasCenter: Boolean(center),
    home: Boolean(home),
    placeKo: town?.nameKo || stage?.locationKo || stage?.nameKo || '',
  };
}

/** The town where Mom lives, once its opening scene is over. */
function homeStage(db, world, rs) {
  const w = resolveWorld(db, world);
  const id = db?.story?.stages?.find((s) => getTownForStage(w, s.id)?.facilities?.includes('mom'))?.id;
  if (!id || !isStoryPast(db, rs, id)) return null;
  if (placeOf(w, rs.stageId) === id) return rs.stageId;
  if (!isCompleted(rs, id)) rs.completedStages.push(id);
  return id;
}

/** Money per level of the strongest Pokémon handed over after a loss, by number of badges. */
const LOSS_RATES = Object.freeze([8, 16, 24, 36, 48, 64, 80, 100, 120]);

/** Money a loss costs: trainers only. Wild Pokémon, facilities, the first rival battle and dev mode take nothing. */
export function getLossMoney(regionState, battle) {
  const rs = regionState;
  if (!rs || !battle?.enemyTrainer || battle.special || battle.noGain || battle.devMode || rs.devMode === true) return 0;
  const top = Math.max(0, ...(rs.party || []).filter((m) => m && !m.isEgg).map((m) => m.level || 1));
  const rate = LOSS_RATES[Math.min(LOSS_RATES.length - 1, rs.badges?.length || 0)];
  return Math.min(Math.max(0, rs.money || 0), top * rate);
}

/**
 * Settles a lost story battle: the first rival battle just goes on (`goesOn`), anything else pays the winner
 * (`paid`, `paidKo`) and ends in `whiteoutToCenter`.
 */
export function settleLoss(db, regionState, battle, world = null) {
  const rs = regionState;
  const stage = getStage(db, rs.stageId);
  if (battle?.special?.softLoss && isFirstRivalBattle(stage) && !rs.stageProgress.rivalDone) {
    rs.activeBattle = null;
    delete rs.stageProgress.lastBattle;
    rs.stageProgress.rivalDone = true;
    if (stage.scenes?.rival) setSceneLine(rs.stageProgress, 'rival', stage.scenes.rival.length);
    if (stage.scenes?.rivalLost) rs.stageProgress.afterScene = 'rivalLost';
    return { ok: true, goesOn: true, paid: 0, paidKo: '' };
  }
  const paid = getLossMoney(rs, battle);
  if (battle?.meet) rs.leagueRun = null;
  // Back on the road the rival challenges the player again, words and all.
  if (stage?.rivalFirst && battle?.kind === 'boss' && rs.stageProgress.scenes) delete rs.stageProgress.scenes.rival;
  if (paid) rs.money -= paid;
  const paidKo = paid ? `${trainerFullName(battle.enemyTrainer)}에게 ${paid.toLocaleString('ko-KR')}원을 건넸다…` : '';
  return { ...whiteoutToCenter(db, rs, world), goesOn: false, paid, paidKo };
}

/** What the Champion gives to whoever takes the League on again and wins. */
export const LEAGUE_PRIZE = 'ability-patch';

/**
 * Settles a won battle. A chosen trainer, a rematch or a League room taken on again (`battle.meet`) is written down and the
 * story stands still; the last League room is one more entry in the Hall of Fame. So is one met on the floor of a Gym (`battle.gymPuzzle`).
 * Everything else is `advanceStage`.
 */
export function settleBattleWin(db, regionState, battle, opts = {}) {
  const rs = regionState;
  const { meet, gymPuzzle } = battle || {};
  if (gymPuzzle) {
    // Met on the floor of a Gym: written down by name, and the player goes on from the same tile.
    recordTrainerWin(rs, battle.enemyTrainer, 0);
    if (rs.stageProgress) delete rs.stageProgress.lastBattle;
    if (rs.stageId === gymPuzzle.stageId) passBeaten(getStage(db, rs.stageId), rs);
    return { ok: true, action: 'trainer', trainerIdx: battle.trainerIdx ?? null, stageCompleted: false, summary: getStageProgressSummary(db, rs) };
  }
  if (!meet) return advanceStage(db, rs, null, opts);
  if (rs.stageProgress) delete rs.stageProgress.lastBattle;
  const res = { ok: true, action: 'rematch', rematch: true, trainerIdx: battle.trainerIdx ?? null, stageCompleted: false };
  if (Number.isInteger(meet.league)) {
    res.action = 'league';
    if (meet.league + 1 < leagueRooms(db).length) rs.leagueRun = { step: meet.league + 1 };
    else {
      rs.leagueRun = null;
      addBagItem(rs, LEAGUE_PRIZE, 1);
      const extra = ownOf(db).onLeagueWin?.(rs, { champion: battle.enemyTrainer.id, stronger: isLeagueStronger(rs, db) });
      const settled = settleRuleStages(db, rs, opts.world) || emptyUnlocked(); // a stage that waited for this win
      res.unlocked = { ...settled, hallOfFame: completeHallOfFame(db, rs), rewards: [{ slug: LEAGUE_PRIZE, qty: 1 }, ...(extra || []), ...settled.rewards] };
    }
  } else if (meet.daily) {
    recordDailyWin(rs, meet.daily, Math.min(Date.now(), meet.at || Infinity)); // begun before midnight = the win of that day
  } else {
    const before = getStageProgressSummary(db, rs);
    const { stage, must } = before;
    // One the stage itself was waiting for: the story goes on from here.
    if (meet.first && !rs.currentFlyId && before.phase === 'trainer' && must.rest.some((x) => x.extra && x.trainer.id === meet.id)) {
      const extras = beatExtra(db, rs, stage, battle.enemyTrainer, meet.tier);
      const world = resolveWorld(db, opts.world);
      extras.roadItems = collectGuarded(db, world, rs, stage.id);
      return settleStep(db, rs, stage, { action: 'trainer', before, world, extras });
    }
    if (meet.first && rs.repelRemaining > 0 && isRoadStage(getStage(db, rs.stageId))) res.repelExpired = tickRepelAfterTrainer(db, rs);
    recordTrainerWin(rs, battle.enemyTrainer, meet.tier);
    if (!rs.currentFlyId) res.roadItems = collectGuarded(db, resolveWorld(db, opts.world), rs, rs.stageId);
  }
  return { ...res, summary: getStageProgressSummary(db, rs) };
}

export async function usePokemonCenter(db, regionState, api, opts = {}) {
  const cost = db?.rules?.pointCosts?.pokemonCenter ?? 1;

  if (opts.devMode === true) {
    // Developer mode never touches the study point wallet.
    healParty(regionState);
    return { ok: true, free: true, dev: true, cost: 0, msg: '포켓몬이 모두 건강해졌어요!' };
  }

  let spendOk = false;
  if (api?.points?.spend && typeof api.points.spend === 'function') {
    try {
      const res = await Promise.resolve(api.points.spend(cost, '포켓몬센터 회복'));
      if (res === false || (res && typeof res === 'object' && res.ok === false)) {
        spendOk = false;
      } else {
        spendOk = true;
      }
    } catch {
      spendOk = false;
    }
  }

  if (!spendOk) {
    if (opts.whiteout) {
      healParty(regionState);
      return {
        ok: true,
        free: true,
        whiteoutSafety: true,
        cost: 0,
        msg: '포인트가 모자라서 이번에는 그냥 회복해 주었어요. 카드 학습으로 포인트를 모아 보세요.',
      };
    }
    return {
      ok: false,
      cost,
      msg: `포켓몬센터에서 쉬려면 학습 포인트 ${cost} P가 있어야 해요.`,
    };
  }

  healParty(regionState);
  regionState.pointsSpent = (regionState.pointsSpent || 0) + cost;
  return {
    ok: true,
    free: false,
    cost,
    msg: `포켓몬이 모두 건강해졌어요! ${cost} P를 썼어요.`,
  };
}

export function unlockHM(regionState, hmId) {
  if (!regionState || !hmId) return false;
  if (!Array.isArray(regionState.hms)) regionState.hms = [];
  if (!regionState.hms.includes(hmId)) {
    regionState.hms.push(hmId);
    return true;
  }
  return false;
}

// DEV uses the exact marker id. Some distinct markers share the same normal Fly destination.
export function getDevFlyLocation(mapInfo, id) {
  return mapInfo?.places?.find((entry) => entry.id === id)
    || mapInfo?.terrain?.find((entry) => entry.id === id);
}

/** Why nobody leaves by air or rumour now: an outing with a clock and balls of its own is still on. '' = free to go. */
const outingHoldKo = (db, rs) => (safariRunning(rs) ? `사파리 게임 중이에요. 먼저 ${safariPlace(db)}에서 퇴장해 주세요.`
  : contestRunning(rs) ? '곤충채집 대회 중이에요. 먼저 대회를 끝내거나 기권해 주세요.' : '');

export function flyTo(db, regionState, flyId, mapInfo) {
  const hold = outingHoldKo(db, regionState);
  if (hold) return { ok: false, reason: hold };
  if (regionState?.leagueRun) return { ok: false, reason: '포켓몬리그 도전 중에는 이동할 수 없어요.' };
  if (regionState?.devMode === true && mapInfo) {
    const entry = getDevFlyLocation(mapInfo, flyId);
    if (!entry) return { ok: false, reason: '지도에 없는 장소예요.' };
    return { ok: true, flyId, locationKo: entry.nameKo, stage: getTownStageForFly(db, flyId) };
  }
  if (!hasHM(regionState, 'fly', db)) {
    return { ok: false, reason: hmBadgeLockKo(db, regionState, 'fly') || textOf(db, 'flyLockKo') };
  }
  if (!regionState?.visitedFlyIds?.includes(flyId)) {
    return { ok: false, reason: '아직 가 보지 않은 곳이에요.' };
  }
  const stage = getTownStageForFly(db, flyId);
  const flyMeta = (db?.rules?.flyLocations || []).find((f) => f.id === flyId) || null;
  return {
    ok: true,
    flyId,
    stage,
    locationKo: flyMeta?.nameKo || stage?.locationKo || flyId,
  };
}

export function getMartStock(db, regionState) {
  const badgeCount = Array.isArray(regionState?.badges) ? regionState.badges.length : 0;
  const list = db?.rules?.martCommon || [];
  return list
    .filter((entry) => (entry.requiredBadges ?? 0) <= badgeCount)
    .map((entry) => {
      const item = db?.items?.[entry.slug] || {};
      return {
        ...entry,
        nameKo: item.nameKo || entry.slug,
        nameEn: item.nameEn || entry.slug,
        pocket: item.pocket || 'misc',
        category: item.category || '',
        effectKo: item.effectKo || '',
        icon: item.icon || null,
        buyPrice: entry.price ?? item.buyPrice ?? 0,
        sellPrice: item.sellPrice ?? Math.floor((entry.price ?? item.buyPrice ?? 0) / 2),
      };
    });
}

/** Mints of one town's shop (`towns[].mints`): each place sells only a couple of them. */
export function getTownMints(db, town) {
  return (town?.mints || []).filter((slug) => db?.items?.[slug]).map((slug) => ({ slug, price: db.items[slug].buyPrice }));
}

/** Some goods (`item.afterChampion`) are only sold to a Champion. */
export const onSale = (item, regionState) => !item?.afterChampion || regionState?.championCleared === true;

/** Friendly Shop bonus: one free `gives` for every `per` of `buys`. */
export const MART_BONUS = Object.freeze({ buys: 'poke-ball', per: 10, gives: 'premier-ball' });

/** The most of one thing that fits in the bag. */
const BAG_MAX = 999;
const FULL_KO = '더 이상 담을 수 없어요.';
const fitsInBag = (regionState, slug, count) => Number(regionState.bag?.[slug] || 0) + count <= BAG_MAX;

export function buyItem(db, regionState, itemSlug, qty = 1) {
  const count = Math.floor(qty);
  if (!Number.isFinite(count) || count <= 0) {
    return { ok: false, reason: '살 개수를 정해 주세요.' };
  }
  const badgeCount = Array.isArray(regionState?.badges) ? regionState.badges.length : 0;
  const stockEntry = (db?.rules?.martCommon || []).find((e) => e.slug === itemSlug);
  const item = db?.items?.[itemSlug];
  if (!item) {
    return { ok: false, reason: '없는 도구예요.' };
  }
  if (stockEntry && (stockEntry.requiredBadges ?? 0) > badgeCount) {
    return { ok: false, reason: `배지 ${stockEntry.requiredBadges}개를 모으면 살 수 있어요.` };
  }
  if (!onSale(item, regionState)) return { ok: false, reason: '챔피언이 되면 살 수 있어요.' };
  const unitPrice = stockEntry?.price ?? item.buyPrice ?? 0;
  if (unitPrice <= 0) {
    return { ok: false, reason: '상점에서 팔지 않는 도구예요.' };
  }
  if (!fitsInBag(regionState, itemSlug, count)) return { ok: false, reason: FULL_KO };
  const total = unitPrice * count;
  if ((regionState.money || 0) < total) {
    return { ok: false, reason: `돈이 모자라요. ${total.toLocaleString('ko-KR')}원이 있어야 해요.` };
  }

  regionState.money -= total;
  addBagItem(regionState, itemSlug, count);

  let bonusQty = 0;
  let bonusItem = null;
  if (itemSlug === MART_BONUS.buys && count >= MART_BONUS.per) {
    bonusQty = Math.floor(count / MART_BONUS.per);
    bonusItem = MART_BONUS.gives;
    addBagItem(regionState, bonusItem, bonusQty);
  }

  return {
    ok: true,
    itemSlug,
    qty: count,
    unitPrice,
    total,
    bonusItem,
    bonusQty,
    money: regionState.money,
  };
}

export function sellItem(db, regionState, itemSlug, qty = 1) {
  const count = Math.floor(qty);
  if (!Number.isFinite(count) || count <= 0) {
    return { ok: false, reason: '팔 개수를 정해 주세요.' };
  }
  const item = db?.items?.[itemSlug];
  if (!item) {
    return { ok: false, reason: '없는 도구예요.' };
  }
  if (item.pocket === 'key') {
    return { ok: false, reason: '중요한 도구는 팔 수 없어요.' };
  }
  const sellPrice = item.sellPrice ?? Math.floor((item.buyPrice || 0) / 2);
  if (sellPrice <= 0) {
    return { ok: false, reason: '팔 수 없는 도구예요.' };
  }
  if (!consumeBagItem(regionState, itemSlug, count)) {
    return { ok: false, reason: '가방에 그만큼 없어요.' };
  }
  const total = sellPrice * count;
  regionState.money = (regionState.money || 0) + total;
  return {
    ok: true,
    itemSlug,
    qty: count,
    unitPrice: sellPrice,
    total,
    money: regionState.money,
  };
}

/** `part`: the move (index) a PP Up is for, the stat a Bottle Cap is for. */
export function useFieldItem(db, regionState, itemSlug, targetMonIdx = 0, part = null) {
  const item = db?.items?.[itemSlug];
  if (!item) return { ok: false, msg: '없는 도구예요.' };
  if ((regionState?.bag?.[itemSlug] || 0) <= 0) {
    return { ok: false, msg: `${withJosa(item.nameKo || itemSlug, '이', '가')} 가방에 없어요.` };
  }

  // Repels
  if (REPEL_TRAINER_COUNTS[itemSlug]) {
    return applyRepel(db, regionState, itemSlug);
  }
  if (item.flute) return playFlute(db, regionState, itemSlug);
  // A battle works on its own copy of the party and writes it back every turn: the item would be spent for nothing.
  if (regionState.activeBattle && !regionState.activeBattle.outcome) return { ok: false, msg: '배틀이 끝난 뒤에 할 수 있어요.' };

  // Sacred Ash: the whole party at once, whoever fainted too.
  if (item.reviveAllPct) {
    const hurt = (regionState.party || []).filter((m) => m && !m.isEgg && (m.hp < m.maxHp || m.status));
    if (!hurt.length) return { ok: false, msg: '지금은 써도 효과가 없어요.' };
    for (const m of hurt) {
      m.hp = Math.max(m.hp, Math.max(1, Math.floor((m.maxHp * item.reviveAllPct) / 100)));
      Object.assign(m, { status: null, sleepTurns: 0, toxCounter: 0 });
    }
    consumeBagItem(regionState, itemSlug, 1);
    return { ok: true, msg: '포켓몬이 모두 건강해졌다!' };
  }

  const mon = regionState?.party?.[targetMonIdx];
  if (!mon) return { ok: false, msg: '그 포켓몬을 찾을 수 없어요.' };

  if (itemSlug === 'gracidea') return useGracidea(db, regionState, mon);

  // Evolution stones / items
  if (item.evoItem || getUsableEvoTargets(db, mon, itemSlug, regionState).length > 0) {
    const evoRes = applyEvoItem(db, mon, itemSlug, null, regionState);
    if (!evoRes.ok) return { ok: false, msg: evoRes.reason };
    consumeBagItem(regionState, itemSlug, 1);
    catchMon(db, regionState, mon);
    return {
      ok: true,
      msg: `${withJosa(evoRes.oldNameKo, '이', '가')} ${withJosa(evoRes.newNameKo, '으로', '로')} 진화했다!`,
      evolution: evoRes,
      pendingMoves: evoRes.pendingMoves,
    };
  }

  // Rare Candy
  if (item.rareCandy) {
    if (mon.isEgg) return { ok: false, msg: '알에게는 쓸 수 없어요.' };
    if (mon.level >= 100) {
      const evolutions = getLevelUpEvolutionCandidates(db, mon, regionState);
      if (!evolutions.length) return { ok: false, msg: '이미 레벨이 100이에요!' };
      consumeBagItem(regionState, itemSlug, 1);
      return { ok: true, msg: '진화 가능', evolutions, pendingMoves: [] };
    }
    const species = getSpecies(db, mon.key);
    const oldLevel = mon.level;
    mon.level += 1;
    mon.exp = expForLevel(species?.growthRate || 'medium', mon.level, db.rules);
    const up = applyLevelUpStatsAndMoves(db, mon, oldLevel, mon.level, regionState);
    consumeBagItem(regionState, itemSlug, 1);
    return {
      ok: true,
      msg: `${mon.nickname}의 레벨이 ${withJosa(String(mon.level), '으로', '로')} 올랐다!`,
      oldLevel,
      newLevel: mon.level,
      ...up,
    };
  }

  // Mints: the stats grow like another nature, the born nature stays on record.
  if (item.mint) {
    if (mon.isEgg) return { ok: false, msg: '알에게는 쓸 수 없어요.' };
    if (statNature(mon) === item.mint) return { ok: false, msg: '지금은 써도 효과가 없어요.' };
    if (item.mint === mon.nature) delete mon.mint;
    else mon.mint = item.mint;
    applyLevelUpStatsAndMoves(db, mon, mon.level, mon.level);
    consumeBagItem(regionState, itemSlug, 1);
    return { ok: true, msg: `${mon.nickname}의 능력이 ${item.nameKo}의 효과로 달라졌다!` };
  }

  // Bottle Caps: one stat of the player's choice, or all of them, grows as if its IV were perfect. At any level.
  if (item.bottleCap) {
    if (mon.isEgg) return { ok: false, msg: '알에게는 쓸 수 없어요.' };
    const open = trainableStats(mon);
    if (!open.length) return { ok: false, msg: `${mon.nickname}의 개체값은 이미 모두 최고예요.` };
    const stats = item.bottleCap === 'all' ? open : open.filter((s) => s === part);
    if (!stats.length) return { ok: false, msg: '어느 능력을 특훈할지 골라 주세요.' };
    mon.hyper = Object.keys(EV_KO).filter((s) => mon.hyper?.includes(s) || stats.includes(s));
    applyLevelUpStatsAndMoves(db, mon, mon.level, mon.level);
    consumeBagItem(regionState, itemSlug, 1);
    return { ok: true, msg: `대단한 특훈으로 ${mon.nickname}의 ${withJosa(item.bottleCap === 'all' ? '모든 능력' : EV_KO[part], '이', '가')} 최고로 자라게 되었다!` };
  }

  // Ability Capsule / Ability Patch
  if (item.ability) {
    if (mon.isEgg) return { ok: false, msg: '알에게는 쓸 수 없어요.' };
    const ability = nextAbility(db, mon, item.ability);
    if (!ability) return { ok: false, msg: '지금은 써도 효과가 없어요.' };
    mon.ability = ability;
    delete mon.hiddenSlot;
    consumeBagItem(regionState, itemSlug, 1);
    return { ok: true, msg: `${mon.nickname}의 특성이 ${withJosa(db.abilities?.[ability]?.nameKo || ability, '으로', '로')} 바뀌었다!` };
  }

  // Fresh-Start Mochi
  if (item.evReset) {
    if (mon.isEgg) return { ok: false, msg: '알에게는 쓸 수 없어요.' };
    if (!evTotal(mon)) return { ok: false, msg: `${mon.nickname}의 노력치는 이미 모두 0이에요.` };
    resetEvs(db, mon);
    consumeBagItem(regionState, itemSlug, 1);
    return { ok: true, msg: `${mon.nickname}의 노력치가 모두 0으로 돌아갔다!` };
  }

  // Vitamins (+10 EV, and a little friendlier) and feathers (+1, and nothing else)
  if (item.vitamin) {
    if (mon.isEgg) return { ok: false, msg: '알에게는 쓸 수 없어요.' };
    const stat = item.vitamin;
    if (!mon.evs) mon.evs = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
    const currentStatEv = mon.evs[stat] || 0;
    const totalEv = Object.values(mon.evs).reduce((a, b) => a + (b || 0), 0);
    if (currentStatEv >= MAX_SINGLE_EV || totalEv >= MAX_TOTAL_EV) {
      return { ok: false, msg: '더 이상 노력치를 올릴 수 없어요.' };
    }
    const add = Math.min(evStep(item), MAX_SINGLE_EV - currentStatEv, MAX_TOTAL_EV - totalEv);
    mon.evs[stat] = currentStatEv + add;
    const closer = item.numbers?.friendship_delta;
    const bond = mon.happiness ?? 70;
    if (closer) gainFriendship(mon, closer[bond < 100 ? '0_99' : bond < 200 ? '100_199' : '200_255'] || 0);
    const species = getSpecies(db, mon.key);
    const oldMaxHp = mon.maxHp;
    const dummyRes = applyLevelUpStatsAndMoves(db, mon, mon.level, mon.level);
    void dummyRes;
    if (mon.hp > 0 && mon.maxHp > oldMaxHp) {
      // hp diff already added in helper
    }
    void species;
    consumeBagItem(regionState, itemSlug, 1);
    return {
      ok: true,
      msg: `${mon.nickname}의 ${EV_KO[stat]} 노력치가 ${add} 올랐다!`,
    };
  }

  // PP Up / PP Max
  if (item.ppUp) {
    if (mon.isEgg) return { ok: false, msg: '알에게는 쓸 수 없어요.' };
    const slot = mon.moves?.[part];
    if (!slot) return { ok: false, msg: '어느 기술에 쓸지 골라 주세요.' };
    if (!raiseMaxPp(db, slot, item.ppUp)) return { ok: false, msg: '이 기술의 PP는 더 올릴 수 없어요.' };
    consumeBagItem(regionState, itemSlug, 1);
    return { ok: true, msg: `${mon.nickname}의 ${db.moves[slot.slug].nameKo} 최대 PP가 ${withJosa(String(slot.maxPp), '이', '가')} 되었다!` };
  }

  // Berries that lower EVs and make the Pokémon friendlier
  if (item.evLower) {
    if (mon.isEgg) return { ok: false, msg: '알에게는 쓸 수 없어요.' };
    const stat = item.evLower;
    const had = mon.evs?.[stat] || 0;
    const happy = mon.happiness ?? 70;
    if (!had && happy >= 255) return { ok: false, msg: '지금은 써도 효과가 없어요.' };
    if (had) mon.evs[stat] = Math.max(0, had - 10);
    gainFriendship(mon, happy < 100 ? 10 : happy < 200 ? 5 : 1);
    applyLevelUpStatsAndMoves(db, mon, mon.level, mon.level);
    consumeBagItem(regionState, itemSlug, 1);
    const lost = had ? `${EV_KO[stat]} 노력치가 ${had - mon.evs[stat]} 줄었다!` : '';
    return { ok: true, msg: `${withJosa(mon.nickname, '은', '는')} ${happy < 255 ? `더 친해졌다!${lost ? ` ${lost}` : ''}` : lost}` };
  }

  // Revive / Max Revive
  if (item.revivePct) {
    if (mon.hp > 0) return { ok: false, msg: '쓰러진 포켓몬에게만 쓸 수 있어요.' };
    mon.hp = Math.max(1, Math.floor((mon.maxHp * item.revivePct) / 100));
    mon.status = null;
    mon.sleepTurns = 0;
    mon.toxCounter = 0;
    consumeBagItem(regionState, itemSlug, 1);
    return { ok: true, msg: `${withJosa(mon.nickname, '이', '가')} 기운을 차렸다!` };
  }

  // Potions / Status cures / Berries
  if (item.healHp || item.healPct || item.cures) {
    if (mon.hp <= 0) return { ok: false, msg: '쓰러진 포켓몬에게는 기력의조각을 써 주세요.' };
    const needsHp = Boolean((item.healHp || item.healPct) && mon.hp < mon.maxHp);
    const needsCure = Boolean(
      item.cures && mon.status && (item.cures.includes('all') || item.cures.includes(mon.status))
    );
    if (!needsHp && !needsCure) return { ok: false, msg: '지금은 써도 효과가 없어요.' };
    let msg = '';
    if (needsHp) {
      const amt = item.healPct ? Math.floor((mon.maxHp * item.healPct) / 100) : item.healHp;
      const actual = Math.min(mon.maxHp - mon.hp, amt);
      mon.hp += actual;
      msg = `${mon.nickname}의 체력이 ${actual} 회복되었다!`;
    }
    if (needsCure) {
      mon.status = null;
      mon.sleepTurns = 0;
      mon.toxCounter = 0;
      msg = msg ? `${msg} 상태 이상도 나았다!` : `${mon.nickname}의 상태 이상이 나았다!`;
    }
    consumeBagItem(regionState, itemSlug, 1);
    return { ok: true, msg };
  }

  // Ether / Elixir
  if (item.ppRestore) {
    const targets = item.allMoves
      ? mon.moves
      : [mon.moves.find((m) => m.pp < m.maxPp)].filter(Boolean);
    if (targets.length === 0 || targets.every((m) => m.pp >= m.maxPp)) {
      return { ok: false, msg: 'PP가 이미 가득해요.' };
    }
    for (const slot of targets) {
      slot.pp = Math.min(slot.maxPp, slot.pp + item.ppRestore);
    }
    consumeBagItem(regionState, itemSlug, 1);
    return { ok: true, msg: `${mon.nickname}의 기술 PP가 회복되었다!` };
  }

  return { ok: false, msg: '지금은 쓸 수 없는 도구예요.' };
}

/** How many of an item one Pokémon can take in a row before the next one would be wasted. 1 = it is used one at a time. */
export function itemUsesFor(item, mon) {
  if (!item || !mon || mon.isEgg) return 1;
  const uses = (n, step) => Math.max(1, Math.ceil(n / step));
  if (item.rareCandy) return Math.max(1, 100 - mon.level);
  if (item.vitamin) return uses(Math.min(MAX_SINGLE_EV - (mon.evs?.[item.vitamin] || 0), MAX_TOTAL_EV - evTotal(mon)), evStep(item));
  if (item.evLower) return uses(mon.evs?.[item.evLower] || 0, 10);
  return 1;
}

/**
 * `qty` of an item on one Pokémon, the same as one after the other, but told and asked about once: `used` = how many went (never one
 * that would be wasted), `pendingMoves` = those of every level, `evolutions` = where it stands at the end.
 */
export function useFieldItems(db, regionState, itemSlug, targetMonIdx = 0, qty = 1) {
  const item = db?.items?.[itemSlug];
  const mon = regionState?.party?.[targetMonIdx];
  const had = { ...mon?.evs };
  const count = Math.min(Math.max(1, Math.floor(qty) || 1), itemUsesFor(item, mon));
  const first = useFieldItem(db, regionState, itemSlug, targetMonIdx);
  if (!first.ok) return { ...first, used: 0 };
  let last = first;
  let used = 1;
  const moves = new Set(first.pendingMoves);
  while (used < count) {
    const next = useFieldItem(db, regionState, itemSlug, targetMonIdx);
    if (!next.ok) break;
    last = next;
    used += 1;
    for (const slug of next.pendingMoves || []) moves.add(slug);
  }
  const out = { ...last, used };
  if (first.pendingMoves) Object.assign(out, { oldLevel: first.oldLevel, pendingMoves: [...moves] });
  const stat = item.vitamin || item.evLower;
  if (used > 1 && stat) {
    const change = Math.abs((mon.evs[stat] || 0) - (had[stat] || 0));
    out.msg = `${mon.nickname}의 ${EV_KO[stat]} 노력치가 ${change} ${item.vitamin ? '올랐다' : '줄었다'}!`;
  }
  return out;
}

/** What the quick heal takes, weakest first, as in the ninth generation: only these. The full ones, herbs and berries are left alone. */
const QUICK_HEALS = ['potion', 'fresh-water', 'soda-pop', 'super-potion', 'lemonade', 'moomoo-milk', 'hyper-potion'];

/**
 * Quick heal of the party slots `idxs`: the HP of those who are hurt, not the fainted and not a status. `steps` = `{ idx, slug }` one by one,
 * `uses` = `[{ slug, qty }]`, `short` = the bag does not fill everyone up. A weaker one that the last one makes needless stays in the bag.
 */
export function planQuickHeal(db, regionState, idxs) {
  const left = new Map(QUICK_HEALS.map((slug) => [slug, regionState?.bag?.[slug] || 0]));
  const steps = [];
  let hurt = 0;
  let short = false;
  for (const idx of idxs) {
    const mon = regionState?.party?.[idx];
    if (!mon || mon.isEgg || mon.hp <= 0 || mon.hp >= mon.maxHp) continue;
    hurt += 1;
    let need = mon.maxHp - mon.hp;
    let taken = [];
    for (const slug of QUICK_HEALS) {
      while (need > 0 && left.get(slug) > 0) {
        taken.push(slug);
        left.set(slug, left.get(slug) - 1);
        need -= db.items[slug].healHp;
      }
    }
    if (need > 0) short = true;
    for (const slug of [...taken].reverse()) {
      if (need + db.items[slug].healHp > 0) continue;
      need += db.items[slug].healHp;
      left.set(slug, left.get(slug) + 1);
      taken.splice(taken.indexOf(slug), 1);
    }
    steps.push(...taken.map((slug) => ({ idx, slug })));
  }
  const uses = QUICK_HEALS.map((slug) => ({ slug, qty: steps.filter((s) => s.slug === slug).length })).filter((u) => u.qty);
  return { hurt, steps, uses, short };
}

/** Does what `planQuickHeal` says. */
export function quickHeal(db, regionState, idxs) {
  const plan = planQuickHeal(db, regionState, idxs);
  if (!plan.steps.length) return { ok: false, msg: plan.hurt ? '쓸 수 있는 상처약이 없어요.' : '지금은 써도 효과가 없어요.' };
  for (const { idx, slug } of plan.steps) {
    const res = useFieldItem(db, regionState, slug, idx);
    if (!res.ok) return res;
  }
  return { ok: true, ...plan };
}

export function completeHallOfFame(db, regionState) {
  regionState.championCleared = true;
  if (!Array.isArray(regionState.hallOfFame)) regionState.hallOfFame = [];
  const snapshot = {
    date: Date.now(),
    playerName: regionState.playerName || '트레이너',
    badges: Array.isArray(regionState.badges) ? regionState.badges.length : 0,
    battlesWon: regionState.battlesWon || 0,
    party: (regionState.party || []).filter((m) => !m.isEgg).map((m) => ({ // an Egg fought in no battle and has no species to show yet
      uid: m.uid,
      key: m.key,
      nickname: m.nickname,
      level: m.level,
      shiny: Boolean(m.shiny),
      moves: (m.moves || []).map((x) => x.slug),
    })),
  };
  regionState.hallOfFame.push(snapshot);
  void db;
  return snapshot;
}

/* ------------------------------------------------------------------ */
/* World gates (`<region>_world.json` `gates`)                         */
/* ------------------------------------------------------------------ */

/** Cleared = in `completedStages`, or the player is on it and already reached its town / clear hub. */
export function isStageCleared(db, regionState, stageId) {
  if (isCompleted(regionState, stageId)) return true;
  if (regionState?.stageId !== stageId) return false;
  return isDoneHere(regionState, getStageProgressSummary(db, regionState));
}

/** The place the player stands on has nothing left to ask for: its story is told and its trainers are beaten. */
const isDoneHere = (rs, { phase, waiting, must }) => !waiting && (phase === 'complete' || (phase === 'town' && (!must.left || rs.devMode === true)));

/**
 * A scene told on the way back by ship (`config.ferryStory`): the first return from `at` leads to the scene `to`, which is
 * entered from the harbour `port` as well (`labelKo`). Later trips land at the pier.
 */
const ferryStoryOf = (db) => configOf(db).ferryStory || null;
const chains = new WeakMap();

/** Main story order: the first stage, then every `nextStageId`. `keys` = the parts the rest cannot do without (`isOwed`). */
function storyChain(db) {
  const { story } = db;
  if (!chains.has(story)) {
    const ids = [];
    const at = new Map();
    for (let st = story.stages[0]; st && !at.has(st.id); st = getStage(db, st.nextStageId)) {
      at.set(st.id, ids.length);
      ids.push(st.id);
    }
    const keys = ids.filter((id) => getStage(db, id).unlockBadge != null || getStage(db, id).mustPlay);
    chains.set(story, { ids, at, keys });
  }
  return chains.get(story);
}

/**
 * A part the story cannot go on without, still to be played: a Gym whose badge is missing, or a scene that gives what later
 * parts need (`mustPlay`). Jumping about in dev mode leaves such holes on purpose.
 */
function isOwed(db, rs, id) {
  if (rs?.devMode || isCompleted(rs, id)) return false;
  const stage = getStage(db, id);
  return stage.mustPlay === true || ![badgeOf(db, stage)?.id, String(stage.unlockBadge)].some((b) => rs?.badges?.includes(b));
}

/** Place of the last finished story in the chain (-1 = none). `assume`: a stage taken as finished. */
function storyPos(db, rs, assume = null) {
  const { ids, at, keys } = storyChain(db);
  // A road walked before its own part of the story (`storyAfter`) does not carry the story past what is still open.
  const early = (id) => {
    const need = getStage(db, id)?.storyAfter;
    return Boolean(need) && need !== assume && !isCompleted(rs, need);
  };
  const placesOf = (list) => list.filter((id) => id && at.has(id) && !early(id)).map((id) => at.get(id));
  let done = placesOf(rs?.completedStages || []);
  // Whoever walked past such a part goes on where they left the story. What was done out of turn stays done.
  const far = Math.max(-1, ...done);
  const owed = keys.find((id) => at.get(id) < far && id !== assume && isOwed(db, rs, id));
  if (assume) done.push(...placesOf([assume]));
  if (owed) done = done.filter((i) => i < at.get(owed));
  let pos = Math.max(-1, ...done);
  while (isCompleted(rs, ids[pos + 1])) pos += 1;
  // Older saves read that scene as the end of the island.
  const ferry = ferryStoryOf(db);
  if (ferry && ids[pos + 1] === ferry.to && assume !== ferry.at && !rs.libraryPending) pos += 1;
  return pos;
}

/** Has the story moved past `id`? Holes left by older saves count as passed. */
export function isStoryPast(db, rs, id) {
  return makePast(db, rs)(id);
}

function makePast(db, rs, assume = null) {
  const { at } = storyChain(db);
  const pos = storyPos(db, rs, assume);
  return (id) => id === assume || isCompleted(rs, id) || (at.has(id) && at.get(id) <= pos);
}

/**
 * A road that never holds the player now: a `passage`, or a story road before its part (`storyAfter`) opens or
 * after the story went on without it.
 */
export function isWayThrough(db, rs, stage) {
  if (!stage?.storyAfter) return Boolean(stage?.passage);
  const past = makePast(db, rs);
  return !past(stage.storyAfter) || past(stage.id);
}

/**
 * May the player take a way that needs a hidden move? `strict` ways (there is another way round) really need it. Else also yes for whoever has been over there already, or whose
 * story left the place that teaches it behind (older saves are never shut in). `assume` as in `makePast`.
 */
function canPassHm(db, rs, hm, to, past, assume, strict) {
  // `assume`: the badge won there counts already.
  const badge = hasHmBadge(rs, hm, db, assume && getStage(db, assume)?.unlockBadge != null ? 1 : 0);
  const ready = Boolean(rs?.hms?.includes(hm)) && badge;
  if (strict || ready) return ready;
  if (past(to) || isStageVisited(rs, to)) return true;
  const teacher = db.rules?.hms?.find((h) => h.id === hm)?.unlockStageId;
  return Boolean(teacher) && badge && (past(teacher) || teacher === assume || isStageCleared(db, rs, teacher));
}

/** Raw exits of a place (`world.gates`). */
function exitsOf(w, id, place = placeOf(w, id)) {
  const list = Array.isArray(w?.gates?.[place]) ? w.gates[place] : [];
  // A scene out on a road or in a dungeon has its way back to that very place first. In a town the streets are the scene's already.
  const back = place !== id && !w.stageToTownId?.[place] && Array.isArray(w?.gates?.[id]) ? w.gates[id].filter((g) => g.to === place) : [];
  return [...back, ...list];
}

/**
 * Ways that belong to a line of `world.ferries.lines` and to no gate: the cabin of a ship (`cabin`, from each of its ports) and the flight
 * from every town (`ride: 'sky'`, kind `sky`: its own screen opens it). Both lead back to where the player got on (`rs.boarded`).
 */
function rideExits(w, rs, id) {
  const out = [];
  for (const line of w?.ferries?.lines || []) {
    const sky = line.ride === 'sky';
    const deck = sky ? line.ports[0].at : line.cabin?.at;
    if (!deck) continue;
    const lands = sky
      ? w.towns.map((t) => ({ at: t.stageIds.find((x) => !w.sceneOf?.[x]), labelKo: t.nameKo })).filter((x) => x.at)
      : line.ports.map((p) => ({ at: p.at, labelKo: `${p.labelKo}에 내리기` }));
    const kind = sky ? 'sky' : 'ferry';
    if (id === deck) {
      const on = lands.find((x) => x.at === rs?.boarded?.[deck]);
      const down = on || !sky ? on : lands.find((x) => x.at === rs?.lastCenterStageId) || lands[0]; // never up there for good
      for (const { at, labelKo } of down ? [down] : lands) out.push({ to: at, labelKo, direction: 'back', kind, unlock: null });
    } else if (lands.some((x) => x.at === id)) {
      out.push({ to: deck, labelKo: sky ? line.ports[0].labelKo : `${line.nameKo} 선실`, direction: 'forward', kind, unlock: line.unlock, after: line.cabin?.after || line.unlock?.requireStageCleared });
    }
  }
  return out;
}

const TRAINERS_LOCK_KO = '트레이너를 모두 이기면 열려요';

/** Trainers of these places (a scene and the spot it is told at) who still stand in the way of somewhere new. A place off the way (`side`) holds nobody. */
const holdsBack = (db, rs, ids, assume) => ids.some((id) => {
  const stage = id === assume ? null : getStage(db, id, rs);
  return stage && !stage.side && mustCount(db, rs, stage).left > 0;
});

/** What opens a shut way though the story never asks for it: the scenes off its chain that would do it, by gate. Only where nothing else is missing. */
const errandsOf = new WeakMap();

/** `getStageGates` without the story mark. `assume`: a stage taken as finished (looking ahead). */
function listGates(db, w, regionState, stageId, dev, assume = null, past = makePast(db, regionState, assume)) {
  const id = placeIn(db, w, regionState, stageId);
  let list = [...exitsOf(w, stageId, id), ...rideExits(w, regionState, id)];
  const ferry = ferryStoryOf(db);
  const scene = ferry && (regionState?.libraryPending || (assume === ferry.at && !isCompleted(regionState, assume)));
  // The first return continues the story. Later trips land at the pier, including legacy saves.
  if (scene && id === ferry.at) {
    list = list.map((g) => (g.kind === 'ferry' ? { ...g, to: ferry.to } : g));
  }
  if (scene && id === ferry.port && isCompleted(regionState, ferry.at)) {
    list = [{ to: ferry.to, labelKo: ferry.labelKo }, ...list];
  }
  const cleared = (x) => x === assume || isStageCleared(db, regionState, x);
  // The story of the town the player stands in is over once it is told, not only when they walk out: its own doors (`after` itself) open there.
  const over = (x) => past(x) || (x === id && cleared(x));
  // `returns`: what got away there stands there again (`mustCatch`), so the way to it does as well.
  const waits = (g) => {
    const there = g.returns ? getStage(db, g.to, regionState) : null;
    return Boolean(there && mustCatch(there, regionState) && !isBossCaught(there, regionState));
  };
  const gone = (g) => [].concat(g.until || []).some(past) && !waits(g);
  list = list.filter((g) => fitsWhen(g.when, regionState) && (!g.after || over(g.after)) && !gone(g) && (!g.hidden || dev || isPlaceFound(regionState, g.to)));
  const stage = getStage(db, id);
  const badgeCount = (Array.isArray(regionState?.badges) ? regionState.badges.length : 0)
    + (assume && getStage(db, assume)?.unlockBadge != null ? 1 : 0);
  // Unknown or not one of this road's sides (developer jump…): nothing is held back, so it is never a dead end.
  const from = regionState?.stageId === id ? regionState.stageProgress?.enteredFrom : null;
  const cameFrom = list.some((g) => g.to === from) ? from : null;
  const doors = (held) => list.map((gate) => {
    const u = gate.unlock || {};
    const reasons = [];
    const errands = [];
    let own = 0;
    // The way back is always open: whoever stands here only holds up those who go somewhere new.
    const known = gate.to === id || past(gate.to) || isStageVisited(regionState, gate.to);
    if (held && !known) {
      own += 1;
      reasons.push(TRAINERS_LOCK_KO);
    } else if (u.requireCurrentCleared && !cleared(id) && !known) {
      own += 1;
      reasons.push(stage?.type === 'gym' ? '관장에게 이기면 열려요' : '이곳 이야기를 마치면 열려요');
    } else if (u.requireClearedUnlessFrom && cameFrom && cameFrom !== gate.to && !cleared(id) && !known) {
      own += 1;
      reasons.push('이곳 이야기를 마치면 열려요');
    }
    // Someone stands in the way here: hear them out before walking past. From afar the way counts as open.
    if (u.requireTalk && regionState?.stageId === id && id !== assume && !cleared(id) && !past(gate.to)
      && (regionState.stageProgress?.dialogueIdx || 0) < (stage?.dialogues?.length || 0)) {
      own += 1;
      reasons.push('이곳 이야기를 들으면 열려요');
    }
    const here = own; // what finishing this place settles on the way past
    const needs = [].concat(u.requireStageCleared || []);
    const missing = needs.findIndex((need) => !cleared(need) && !past(need));
    // What stands in the way speaks first, whatever else is still missing.
    const way = w.hmPaths?.[u.hmPath];
    const wall = u.requireHm && !canPassHm(db, regionState, u.requireHm, gate.to, past, assume, way?.strict) ? way : null;
    const wallKo = wall && (hmBadgeLockKo(db, regionState, u.requireHm) || wall.lockKo);
    if (wall) {
      if (stage?.unlockHm === u.requireHm) own += 1;
      reasons.push(wallKo);
      errands.push(db.rules?.hms?.find((h) => h.id === u.requireHm)?.unlockStageId);
    }
    for (const need of needs) {
      if (need && !cleared(need) && !past(need)) {
        if (need === id) own += 1;
        errands.push(need);
        reasons.push(`${getStage(db, need)?.locationKo || getStage(db, need)?.nameKo || need}에 다녀오면 열려요`);
      }
    }
    if (u.requireBadgeCount && badgeCount < u.requireBadgeCount) {
      reasons.push(`배지 ${u.requireBadgeCount}개를 모으면 열려요`);
    }
    let bare = false;
    // Looking ahead: what the place left behind gives is in the bag by then.
    const given = assume && u.requireItem && (getStage(db, assume)?.rewardItems || []).some((x) => x.slug === u.requireItem);
    if (u.requireItem && !given && !(regionState?.bag?.[u.requireItem] > 0) && !isCompleted(regionState, gate.to)) {
      // The place the single sentence speaks of is behind the player: the item is what is missing now.
      bare = needs.length > 0 && reasons.length === 0 && typeof u.lockReasonKo === 'string';
      reasons.push(`${withJosa(db?.items?.[u.requireItem]?.nameKo || u.requireItem, '이', '가')} 필요해요`);
    }
    if (u.requireCaught && !isCompleted(regionState, gate.to) && (regionState?.pokedexCaught?.length || 0) < u.requireCaught) {
      reasons.push(`포켓몬 ${u.requireCaught}종을 잡으면 열려요`);
    }
    if (u.requireRule && !isCompleted(regionState, gate.to) && !regionRule(db, regionState, u.requireRule)) {
      reasons.push(u.lockReasonKo || '아직 지나갈 수 없어요');
    }
    const unlocked = dev || reasons.length === 0;
    // That stage is behind the player already: what is left to do here speaks for itself.
    const told = (u.requireCurrentCleared && needs.length && missing < 0) || (bare && reasons.length === 1) || (reasons.length === 1 && reasons[0] === TRAINERS_LOCK_KO) ? null : u.lockReasonKo;
    const door = {
      to: gate.to,
      labelKo: gate.labelKo || getStage(db, gate.to, regionState)?.locationKo || gate.to,
      direction: gate.direction || 'forward',
      kind: gate.kind || 'route',
      unlocked,
      ownLock: !unlocked && own === reasons.length, // finishing this place opens it
      hmPath: u.hmPath || null,
      lockReasonKo: unlocked ? null : wallKo || (Array.isArray(told) ? told[Math.max(0, missing)] : told) || reasons.join(' · '),
      cleared: isCompleted(regionState, gate.to),
      visited: isStageVisited(regionState, gate.to),
      ...(gate.groupKo ? { groupKo: gate.groupKo } : null), // one button for all of them (`renderGateSection`)
    };
    const { at } = storyChain(db);
    if (!unlocked && errands.length && errands.length + here === reasons.length && errands.every((x) => x && !at.has(x) && !cleared(x))) errandsOf.set(door, errands);
    return door;
  });
  const held = holdsBack(db, regionState, id === stageId ? [id] : [id, stageId], assume);
  const gates = doors(held);
  if (!held || gates.some((g) => g.unlocked)) return gates;
  // Nobody walked in by one of these ways (an old save, a jump): the trainers do not shut the player in.
  const free = doors(false);
  return free.some((g) => g.unlocked) ? free : gates;
}

/** Quest scenes and side spots: the story is not told from here. */
function isOffStory(db, stage) {
  return !stage || Boolean(stage.side || stage.quest)
    || Boolean(stage.postgame && !stage.battleZone && !storyChain(db).at.has(stage.id));
}

/**
 * The way on: the shortest walk over the gates from `fromId` to the next story place, one neighbour at a time.
 * `{ gate, goal, steps }` (`gate` = the exit to take now, maybe still locked) or null when the story is over.
 */
export function nextStoryHop(db, world, regionState, fromId = regionState?.stageId, devMode = false) {
  const w = resolveWorld(db, world);
  const rs = regionState;
  if (!w?.gates || !rs) return null;
  const dev = devMode === true || rs.devMode === true;
  const { ids, at } = storyChain(db);
  // Standing in an unfinished scene: look past it.
  const assume = fromId === rs.stageId && !isCompleted(rs, fromId) ? fromId : null;
  const goalId = ids[storyPos(db, rs, assume) + 1];
  if (!goalId || goalId === fromId) return null;
  const past = makePast(db, rs, assume);
  const search = (goal, anyPlace, anySide = anyPlace, detour = null) => {
    // A scene can wait at a place whose own part of the story comes later.
    const goalPlace = placeIn(db, w, rs, goal);
    const seen = new Set([fromId]);
    const queue = [{ id: fromId, gate: null, steps: 0, errands: [] }];
    for (const { id, gate, steps, errands } of queue) {
      for (const g of listGates(db, w, rs, id, dev, assume, past)) {
        // `detour`: errands already on the way, none of them opens the road to itself.
        const extra = (detour && errandsOf.get(g)) || [];
        if (seen.has(g.to) || !(g.unlocked || g.ownLock || extra.length) || extra.some((x) => detour.includes(x))) continue;
        const first = gate || g;
        if (g.to === goal) {
          const now = assume ? listGates(db, w, rs, fromId, dev).find((x) => x.to === first.to) : first;
          return { gate: now || { ...first, unlocked: false }, goal: getStage(db, goal, rs), steps: steps + 1, ...(detour ? { errands: [...errands, ...extra] } : {}) };
        }
        seen.add(g.to);
        // Scenes further along the story are not a way through, nor are side spots.
        const spot = getStage(db, g.to);
        const wait = at.has(g.to) && !past(g.to) && g.to !== rs.stageId && !spot?.storyAfter && g.to !== goalPlace;
        if ((!anyPlace && wait) || (!anySide && spot?.side)) continue;
        queue.push({ id: g.to, gate: first, steps: steps + 1, errands: [...errands, ...extra] });
      }
    }
    return null;
  };
  /** The way to `goal` is shut by something off the story (a sleeper on the road, a move taught elsewhere): the way to that first. */
  const byErrand = (goal, before = []) => {
    const way = search(goal, false, true, before);
    if (!way) return null;
    const { errands, ...hop } = way;
    if (!errands.length) return hop;
    return errands[0] === fromId ? null : byErrand(errands[0], [...before, errands[0]]);
  };
  /** No way there at all without what the story leaves to the player (a bicycle): the next place it goes on at, up to the next part it cannot do without. */
  const roundabout = () => {
    const lacks = (g) => g.to === goalId && g.unlock?.requireItem && !(rs.bag?.[g.unlock.requireItem] > 0);
    if (!Object.values(w.gates).some((list) => list.some(lacks))) return null;
    const { keys } = storyChain(db);
    const from = at.get(goalId);
    const last = at.get(keys.find((id) => at.get(id) >= from)) ?? from;
    for (const id of ids.slice(from + 1, last + 1)) {
      const hop = id === fromId ? null : search(id, false) || byErrand(id);
      if (hop) return hop;
    }
    return null;
  };
  // Whoever was further along before (out of turn) has only such places between them and the one where the story goes on.
  const beyond = (rs.completedStages || []).some((id) => at.get(id) > at.get(goalId));
  return search(goalId, false) || search(goalId, false, true) || (beyond ? search(goalId, true) : null) || byErrand(goalId) || roundabout();
}

/**
 * Gates out of `stageId`: `[{ to, labelKo, direction, kind, unlocked, lockReasonKo, isStoryNext }]`.
 * A gate leads to a neighbouring place only; farther ones are reached by walking on (or by Fly).
 * `after` / `until`: the gate exists only once / only before that story has passed (a list of `until`: the first that has). `returns`: it stays for a Pokémon that got away there. `hidden`: only once the player has found the way in (`findPlace`).
 * `unlock` keys: `requireCurrentCleared` (not for a place the story already passed), `requireStageCleared`
 * (id or ids), `requireBadgeCount`, and `requireClearedUnlessFrom` (ring roads: the side the player came in
 * by stays open), `requireCaught` (so many species), `requireRule` (a rule of the region; `lockReasonKo` tells it), `requireTalk` (this place's opening lines are heard), `requireHm` (a hidden move; `hmPath` = the obstacle in `world.hmPaths`). A `lockReasonKo` list answers `requireStageCleared` one by one: the first one missing speaks.
 * Dev mode opens all. `isStoryNext` marks the exit toward the next story place.
 * Rumoured spots of the place come last (`lead: true`, see `leadGates`).
 */
export function getStageGates(db, world, regionState, stageId, devMode = false) {
  const w = resolveWorld(db, world);
  const id = stageId || regionState?.stageId;
  const dev = devMode === true || regionState?.devMode === true;
  const place = placeIn(db, w, regionState, id);
  const here = getStage(db, place);
  const gates = townExits(db, w, regionState, place, listGates(db, w, regionState, id, dev).filter((g) => g.to !== id), dev);
  // Off the streets of a town a scene is a spot of its own, one step beside its place.
  const from = place !== id && gates.some((g) => g.to === place) ? id : place;
  const next = isOffStory(db, from === id ? getStage(db, id) : here) ? null : nextStoryHop(db, w, regionState, from, dev)?.gate.to;
  // Something is left to do here: walking out to a place already known is a way back, not the way on.
  const busyHere = regionState?.stageId === id && !isStageCleared(db, regionState, id) && !isWayThrough(db, regionState, here);
  return [...gates.map((g) => ({ ...g, isStoryNext: g.to === next && !(busyHere && g.unlocked && g.visited) })),
    ...leadGates(db, w, regionState, id, dev).filter((l) => !gates.some((g) => g.labelKo === l.labelKo || g.to === l.to))];
}

/**
 * A scene in the streets of a town is over: its screen is the town's own, so the way back into the same town
 * gives way to the town's other exits.
 */
function townExits(db, w, rs, place, gates, dev) {
  const here = getStage(db, place);
  const inTown = (id) => w.stageToTownId[id] === w.stageToTownId[place];
  // Named after the town itself: `들판시티 체육관` is a place of its own.
  const back = rs && isVillainStage(here) && w?.stageToTownId?.[place] && isStageCleared(db, rs, place)
    ? gates.find((g) => inTown(g.to) && g.labelKo === here.locationKo) : null;
  if (!back) return gates;
  const own = listGates(db, w, rs, back.to, dev).filter((g) => !inTown(g.to) && !gates.some((x) => x.to === g.to));
  return [...gates.filter((g) => g !== back), ...own];
}

/**
 * Legendary / event scenes entered from this very place (`leads[].from`): open, or locked with what is missing.
 * Before the Champion only a real place (`place: true`) shows, locked. Once finished, such a place can be visited
 * again; a one-time scene is gone.
 */
function leadGates(db, w, rs, stageId, dev) {
  const id = placeIn(db, w, rs, stageId);
  const here = (w?.leads || []).filter((l) => (leadPlace(db, w, rs, l) || l.from) === id && l.stageId !== stageId);
  if (!rs || !here.length) return [];
  const states = getLegendLeads(db, w, rs, dev);
  const champion = rs.championCleared || dev;
  const held = !dev && holdsBack(db, rs, id === stageId ? [id] : [id, stageId]);
  return here.flatMap((lead) => {
    const now = states.find((l) => l.stageId === lead.stageId);
    const gate = { to: lead.stageId, labelKo: lead.placeKo, direction: 'forward', kind: lead.gateKind || 'dungeon',
      unlocked: true, ownLock: false, lockReasonKo: null, cleared: false, isStoryNext: false, lead: true };
    if (!champion) return lead.place ? [{ ...gate, unlocked: false, lockReasonKo: '챔피언이 되면 열려요' }] : [];
    if (now?.state === 'open' && lead.atPlace && !dev && !isStageCleared(db, rs, id)) {
      return [{ ...gate, unlocked: false, ownLock: true, lockReasonKo: w.gates?.[id]?.find((g) => g.to === lead.stageId)?.unlock?.lockReasonKo || '이곳 이야기를 마치면 열려요' }];
    }
    if (now?.state === 'open') {
      return [held && !isStageVisited(rs, lead.stageId) ? { ...gate, unlocked: false, ownLock: true, lockReasonKo: TRAINERS_LOCK_KO } : gate];
    }
    if (now?.quiet && !lead.place) return [];
    if (now?.state === 'locked') return [{ ...gate, unlocked: false, lockReasonKo: now.lockReasonKo }];
    return lead.place && isCompleted(rs, lead.stageId) ? [{ ...gate, lead: false, cleared: true }] : [];
  });
}

/**
 * The ways out of a story place the player may leave between two battles or lines, like off any road: what was won
 * and heard is kept for the way back. Gyms have a door of their own, the League lets nobody out.
 */
export function getWaysOut(db, world, regionState, devMode = false) {
  const stage = getStage(db, regionState?.stageId);
  const fights = isRoadStage(stage) || stage?.trainers?.length || stage?.boss || stage?.starterRival || stage?.wildBoss;
  if (!fights || ['gym', 'league', 'starter'].includes(stage.type)) return [];
  return getStageGates(db, world, regionState, stage.id, devMode).filter((g) => g.unlocked);
}

/** Stage whose exits lead out of the town the player flew to (`currentFlyId`); null = not flown. */
export function flyHubStage(db, world, regionState) {
  const rs = regionState;
  const w = resolveWorld(db, world);
  if (!rs?.currentFlyId || !w) return null;
  const town = (Array.isArray(w.towns) ? w.towns : Object.values(w.towns || {})).find((t) => t.mapId === rs.currentFlyId);
  if (!town) return flownRoadStage(db, w, rs.currentFlyId);
  const stages = db.story.stages.filter((s) => w.stageToTownId[s.id] === town.id && w.gates?.[s.id]?.length);
  const done = stages.filter((s) => isCompleted(rs, s.id));
  const streets = (list) => list.filter((s) => s.type === 'town' || s.type === 'gym').at(-1) || list[0];
  return streets(done) || streets(stages.filter((s) => isStageVisited(rs, s.id))) || stages[0] || flownRoadStage(db, w, rs.currentFlyId);
}

/** Developer flights also land on roads, lakes and caves: the stage of that spot (one stage may cover two roads). */
function flownRoadStage(db, w, mapId) {
  const road = mapId.match(/^ROUTE_(\d{3})$/)?.[1];
  const spots = db.story.stages.filter((s) => !s.quest && w.gates?.[s.id]?.length
    && (w.stageToMapId[s.id] === mapId || (road && String(s.locationKo).split(/\D+/).includes(road))));
  return spots.find((s) => w.stageToMapId[s.id] === mapId) || spots[0] || null;
}

/** A League challenge is finished or lost, never walked out of by way of Fly. */
export function inLeagueChallenge(db, regionState) {
  if (regionState?.leagueRun) return true;
  return getStage(db, regionState?.stageId)?.type === 'league' && !isCompleted(regionState, regionState.stageId);
}

/**
 * Walks through an unlocked gate of the current stage. A town / road that reached its hub is settled first
 * (badge, HM, fly…). An unfinished stage keeps its whole progress (dialogue index, wild wins / steps,
 * beaten trainers) for when the player comes back (`resumed: true`, no intro replay); `metTrainers`,
 * `completedStages` and collected road items are never reset. A cleared target skips its intro and opens on its hub.
 */
export function travelThroughGate(db, world, regionState, targetStageId, devMode = false) {
  const rs = regionState;
  if (!rs || !getStage(db, rs.stageId)) return { ok: false, reason: '현재 위치를 알 수 없어요.' };
  if (rs.activeBattle && !rs.activeBattle.outcome) return { ok: false, reason: '배틀 중에는 이동할 수 없어요.' };
  // Flown somewhere: the walk starts at that town, and the scene left behind keeps its progress.
  const hub = flyHubStage(db, world, rs);
  const flown = Boolean(hub) && hub.id !== rs.stageId;
  if ((rs.currentFlyId && inLeagueChallenge(db, rs)) || rs.leagueRun) return { ok: false, reason: '포켓몬리그 도전 중에는 이동할 수 없어요.' };
  const from = flown ? hub.id : rs.stageId;
  const gate = getStageGates(db, world, rs, from, devMode).find((g) => g.to === targetStageId);
  if (!gate) return { ok: false, reason: '여기서는 그곳으로 갈 수 없어요.' };
  if (!gate.unlocked) return { ok: false, reason: gate.lockReasonKo || '아직 지나갈 수 없어요.', gate };
  const target = getStage(db, targetStageId);
  if (!target) return { ok: false, reason: '없는 곳이에요.' };

  const stage = getStage(db, from);
  let unlocked = emptyUnlocked();
  let completedStageId = null;
  if (!flown && !isCompleted(rs, from) && isDoneHere(rs, getStageProgressSummary(db, rs))) {
    unlocked = finalizeStage(db, rs, stage, { stay: true, world }).unlocked;
    completedStageId = from;
  }
  const back = flown && rs.stageId === targetStageId; // walked back to the very place left by Fly
  if (back) landHere(db, rs);
  const entered = back ? { resumed: true, cleared: isCompleted(rs, targetStageId) } : enterStage(db, world, rs, targetStageId);
  if (entered.fly && !unlocked.fly) unlocked.fly = entered.fly;
  if (!entered.cleared && resolveWorld(db, world)?.gates?.[targetStageId]?.some((g) => g.unlock?.requireClearedUnlessFrom)) {
    rs.stageProgress.enteredFrom = from;
  }
  // On board of a ship, or up in the sky: this is where it goes back to.
  const w = resolveWorld(db, world);
  if (['ferry', 'sky'].includes(gate.kind) && gate.direction !== 'back' && rideExits(w, null, targetStageId).length) {
    const port = placeIn(db, w, rs, from);
    if (rideExits(w, null, port).some((g) => g.to === targetStageId)) rs.boarded = { ...rs.boarded, [targetStageId]: port };
  }
  // The obstacle on this way is cleared once, with the move that does it (a developer without it just walks by).
  let hmPass = null;
  let move = null; // the move this way is taken with: `{ hm, door, first }`
  const path = gate.hmPath && resolveWorld(db, world).hmPaths[gate.hmPath];
  if (path && hasHM(rs, path.hm, db)) {
    move = { hm: path.hm, door: path.door === true, first: !rs.hmPassed?.includes(gate.hmPath) };
    if (move.first) {
      rs.hmPassed = [...(rs.hmPassed || []), gate.hmPath];
      hmPass = { hm: path.hm, textKo: path.passKo };
    }
  } else if (!path) {
    // The way back over the same water, where only the way there names it.
    const { gates, hmPaths } = resolveWorld(db, world);
    const there = hmPaths?.[(gates?.[targetStageId] || []).find((g) => g.to === from && g.unlock?.hmPath)?.unlock.hmPath];
    if (there && hasHM(rs, there.hm, db)) move = { hm: there.hm, door: false, first: false };
  }
  return {
    ok: true,
    from,
    to: targetStageId,
    gate,
    hmPass,
    move,
    stage: target,
    cleared: entered.cleared,
    skippedIntro: entered.skippedIntro,
    resumed: entered.resumed,
    completedStageId,
    unlocked,
    visitedLocations: [...(rs.visitedLocations || [])],
    flyDestinations: [...(rs.visitedFlyIds || [])],
    summary: getStageProgressSummary(db, rs),
  };
}

/* ------------------------------------------------------------------ */
/* Legendary leads (`<region>_world.json` `leads`), roaming Pokémon    */
/* ------------------------------------------------------------------ */

/** What a lead with a `lock` still waits for ('' = open). */
const LEAD_LOCKS = Object.freeze({ arceus: arceusLock });

/** `atPlace`: the scene of this lead is told deep inside a place, which another choice may have put elsewhere (`placeIn`). Its mark stands there, and the place is walked first. */
const leadPlace = (db, w, rs, lead) => (lead?.atPlace ? placeIn(db, w, rs, lead.stageId) : null);

/** Why the place of a lead with a `lock` of its own cannot be used yet, '' = it can. */
export function leadLock(db, world, regionState, stageId) {
  const lead = (resolveWorld(db, world)?.leads || []).find((l) => l.stageId === stageId && l.lock);
  return LEAD_LOCKS[lead?.lock]?.(db, regionState) || '';
}

/**
 * Post-game leads of the town map, none before the Champion is beaten:
 * `[{ stageId, mapId, titleKo, kind, hintKo, state, lockReasonKo, quiet? }]`, `state` = `'open' | 'locked' | 'roaming'`.
 * The legends and what leads to them wait for `region.legendsAfterStageId`; those of the story itself (`early`) do not.
 * `quiet`: a legend before that. Nobody speaks of it yet, so no list shows it (a place the
 * player has been to already stays open). Finished leads are left out. Dev mode opens every lead.
 */
export function getLegendLeads(db, world, regionState, devMode = false) {
  const rs = regionState;
  const dev = devMode === true || rs?.devMode === true;
  if (!rs) return [];
  const w = resolveWorld(db, world);
  // Roaming Pokémon with a road of their own show where they are from the first sighting on.
  const running = roamerNews(db, w, rs);
  if (!rs.championCleared && !dev) return running;
  const seen = (key) => key.split('|').some((k) => rs.pokedexSeen?.includes(k));
  const out = [];
  for (const lead of w?.leads || []) {
    const stage = getStage(db, lead.stageId, rs);
    if (!stage || lead.uncaught?.some((key) => isCaught(rs, key))) continue;
    const base = { stageId: lead.stageId, mapId: w.stageToMapId?.[leadPlace(db, w, rs, lead)] || lead.mapId, titleKo: lead.titleKo, kind: lead.kind, hintKo: lead.hintKo, lockReasonKo: '' };
    const finished = lead.doneItem
      ? rs.bag?.[lead.doneItem] > 0 || isCompleted(rs, lead.doneStage)
      : isCompleted(rs, stage.id) && !(mustCatch(stage, rs) && !isBossCaught(stage, rs));
    if (finished) {
      if (!roamOf(db) && roamersOf(stage).some((r) => !isCaught(rs, r.key))) out.push({ ...base, state: 'roaming', hintKo: lead.roamKo });
      continue;
    }
    if (!lead.early && !dev && !isCompleted(rs, regionOf(db).legendsAfterStageId) && !isStageVisited(rs, stage.id)) {
      out.push({ ...base, state: 'locked', lockReasonKo: configOf(db).legendsLockKo || '', quiet: true });
      continue;
    }
    const lock = LEAD_LOCKS[lead.lock]?.(db, rs);
    if (lock) {
      out.push({ ...base, state: 'locked', lockReasonKo: lock });
      continue;
    }
    const need = lead.need || {};
    const ready = (need.stages || []).every((id) => isCompleted(rs, id))
      && (need.seen || []).every(seen)
      && (need.items || []).every((slug) => rs.bag?.[slug] > 0)
      && [].concat(need.hm || []).every((hm) => hasHM(rs, hm, db))
      && (rs.pokedexCaught?.length || 0) >= (need.caught || 0)
      && [].concat(need.rule || []).every((rule) => regionRule(db, rs, rule));
    if (ready || dev) out.push({ ...base, state: 'open' });
    // `hideLocked`: only shown once open.
    else if (!lead.hideLocked) out.push({ ...base, state: 'locked', lockReasonKo: lead.lockReasonKo });
  }
  return [...out, ...running];
}

/** Goes straight to an open lead from the town map (`atPlace`: to its place, until that is walked); the stage left behind keeps its progress. */
export function travelToLead(db, world, regionState, stageId, devMode = false) {
  const rs = regionState;
  if (!rs) return { ok: false, reason: '현재 위치를 알 수 없어요.' };
  if (rs.activeBattle && !rs.activeBattle.outcome) return { ok: false, reason: '배틀 중에는 이동할 수 없어요.' };
  const hold = outingHoldKo(db, rs);
  if (hold) return { ok: false, reason: hold };
  if (rs.leagueRun) return { ok: false, reason: '포켓몬리그 도전 중에는 이동할 수 없어요.' };
  if (!rs.championCleared && devMode !== true && rs.devMode !== true) return { ok: false, reason: '챔피언이 된 뒤에 갈 수 있어요.' };
  const lead = getLegendLeads(db, world, rs, devMode).find((l) => l.stageId === stageId);
  if (lead?.state !== 'open') return { ok: false, reason: lead?.lockReasonKo || '지금은 갈 수 없어요.' };
  // A place across the sea is reached by ship: the rumour leads to its port, never straight over the water.
  const raw = resolveWorld(db, world).leads.find((l) => l.stageId === stageId);
  // `firstVia`: the first trip starts at the place before it, where the story of the rumour is told.
  const port = raw.via || (raw.firstVia && ![stageId, raw.firstVia].some((id) => isStageVisited(rs, id)) ? raw.firstVia : null);
  if (port && rs.stageId !== stageId) stageId = port;
  const place = leadPlace(db, resolveWorld(db, world), rs, raw);
  if (place && rs.stageId !== stageId && devMode !== true && rs.devMode !== true && !isStageCleared(db, rs, place)) stageId = place;
  if (rs.stageId === stageId) {
    landHere(db, rs);
    return { ok: true, to: stageId, stage: getStage(db, stageId), resumed: true };
  }
  const entered = enterStage(db, world, rs, stageId);
  return { ok: true, to: stageId, stage: entered.stage, resumed: entered.resumed };
}

/** A place the player has already been to: cleared, left half-way, or the one they stand on. */
export function isStageVisited(regionState, stageId) {
  return isCompleted(regionState, stageId) || regionState?.stageId === stageId
    || Boolean(regionState?.stageProgressMemo?.[stageId]);
}

/** A place with a hidden way in (`gates[].hidden`): has the player found it? Having been there in the days when it was not hidden does not count. */
export const isPlaceFound = (regionState, stageId) => Boolean(regionState?.foundPlaces?.includes(stageId)) || regionState?.stageId === stageId;

/** The hidden place reached from `stageId`, found or not; null = none. */
export function hiddenPlaceFrom(db, world, stageId) {
  const gate = (resolveWorld(db, world)?.gates?.[stageId] || []).find((g) => g.hidden);
  return gate ? getStage(db, gate.to) : null;
}

/** The player finds the way in: from now on it is one of the ways out of the place it lies in. */
export function findPlace(regionState, stageId) {
  if (isPlaceFound(regionState, stageId)) return false;
  regionState.foundPlaces = [...(regionState.foundPlaces || []), stageId];
  return true;
}

/** Text about places (`habitatLines`, `itemSources`): one not found yet goes by `hiddenKo` instead of its name. */
export function veilHidden(db, regionState, lines) {
  const secret = db.story.stages.filter((s) => s.hiddenKo && regionState && !isPlaceFound(regionState, s.id));
  return secret.length ? lines.map((line) => secret.reduce((text, s) => text.replaceAll(s.locationKo, s.hiddenKo), line)) : lines;
}

/**
 * Goes back to a visited stage (honey tree list, a finished Safari Game). The stage left behind keeps its progress.
 * Not during a battle, a story line on screen, an unfinished League challenge or the Safari Game.
 */
export function travelToVisitedStage(db, world, regionState, stageId, devMode = false) {
  const rs = regionState;
  const target = getStage(db, stageId);
  if (!rs || !target) return { ok: false, reason: '없는 곳이에요.' };
  if (rs.activeBattle && !rs.activeBattle.outcome) return { ok: false, reason: '배틀 중에는 이동할 수 없어요.' };
  const hold = outingHoldKo(db, rs);
  if (hold) return { ok: false, reason: hold };
  if (devMode !== true && rs.devMode !== true && !isStageVisited(rs, stageId)) {
    return { ok: false, reason: '아직 가 보지 않은 곳이에요.' };
  }
  const { stage, phase } = getStageProgressSummary(db, rs);
  if (stage?.type === 'league' && !isCompleted(rs, stage.id)) {
    return { ok: false, reason: '포켓몬리그 도전 중에는 이동할 수 없어요.' };
  }
  // Flown somewhere else: the unfinished line waits at the place left behind, not on this screen.
  if (!rs.currentFlyId && ['dialogue', 'afterDialogue', 'starter'].includes(phase)) {
    return { ok: false, reason: '이야기를 마친 뒤에 이동할 수 있어요.' };
  }
  if (rs.stageId === stageId) {
    landHere(db, rs);
    return { ok: true, to: stageId, stage: target, resumed: true };
  }
  const entered = enterStage(db, world, rs, stageId);
  return { ok: true, to: stageId, stage: entered.stage, resumed: entered.resumed };
}

/* ------------------------------------------------------------------ */
/* Trainer rematches                                                   */
/* ------------------------------------------------------------------ */

/** Trainers of `stageId` that can be fought again: met and already beaten (`noRematch`: they ran away). */
export function getRematchableTrainers(db, regionState, stageId) {
  const stage = getStage(db, stageId);
  const met = regionState?.metTrainers?.[stageId] || [];
  const beatenUpTo = isCompleted(regionState, stageId)
    ? Infinity
    : regionState?.stageId === stageId ? (regionState.stageProgress?.trainerIdx || 0) : 0;
  return met
    .filter((idx) => idx < beatenUpTo && stage?.trainers?.[idx] && !stage.trainers[idx].noRematch
      && (!stage.trainersStay || isBeaten(regionState, stage.trainers[idx])))
    .map((idx) => ({ trainerIdx: idx, trainer: stage.trainers[idx], lineKo: stage.trainers[idx].rematchLineKo || '' }));
}

/**
 * Starts a rematch with a met & beaten trainer of the current stage: `{ ok, trainer, introLine, battle }`.
 * With the Vs. Seeker they bring the team of its level (`rematchTeam`).
 * EXP, EVs and prize money are paid as usual; the story does not move (advanceStage returns `rematch`).
 */
export function startTrainerRematch(db, regionState, stageId, trainerIdx) {
  const rs = regionState;
  if (!rs) return { ok: false, reason: '저장된 모험을 읽지 못했어요.' };
  if (rs.activeBattle && !rs.activeBattle.outcome) return { ok: false, reason: '이미 배틀 중이에요.' };
  if (rs.stageId !== stageId) return { ok: false, reason: '그 트레이너가 있는 곳에서만 재대결할 수 있어요.' };
  const stage = getStage(db, stageId);
  const idx = Math.floor(Number(trainerIdx));
  const trainer = stage?.trainers?.[idx];
  if (!trainer) return { ok: false, reason: '그런 트레이너는 없어요.' };
  if (!getRematchableTrainers(db, rs, stageId).some((t) => t.trainerIdx === idx)) {
    return { ok: false, reason: '아직 승부하지 않은 트레이너예요.' };
  }
  if (!(rs.party || []).some((m) => m && !m.isEgg && m.hp > 0)) {
    return { ok: false, reason: '싸울 수 있는 포켓몬이 없어요.' };
  }
  const { trainer: foe, tier } = rematchTeam(db, rs, trainer);
  const battle = createBattle(db, {
    kind: 'trainer',
    enemyTrainer: withNamesSaid(db, rs, foe),
    regionState: rs,
    ...trainerScene(stage, trainer),
    stageId,
    trainerIdx: idx,
    rematch: true,
    devMode: rs.devMode === true,
  });
  battle.meet = { id: trainer.id, tier };
  return { ok: true, trainer, trainerIdx: idx, introLine: trainer.rematchLineKo || trainer.intro || '', battle };
}

/* ------------------------------------------------------------------ */
/* Trainer names & next road action                                    */
/* ------------------------------------------------------------------ */

/** `'반바지꼬마 용태'`: job title + personal name (bosses: `'갤럭시단 간부 마스'`). */
const trainerFullName = (t, fallback = '트레이너') => trainerLabel(t, fallback);

/**
 * Met trainers of `stageId` (`regionState.metTrainers` keeps indices only), named from the current
 * story data: `[{ trainerIdx, id, nameKo, titleKo, fullNameKo, sprite, defeated, rematchable, lineKo }]`.
 */
export function getMetTrainers(db, regionState, stageId) {
  const stage = getStage(db, stageId);
  const met = Array.isArray(regionState?.metTrainers?.[stageId]) ? regionState.metTrainers[stageId] : [];
  const rematchable = new Set(getRematchableTrainers(db, regionState, stageId).map((t) => t.trainerIdx));
  const beatenUpTo = isCompleted(regionState, stageId)
    ? Infinity
    : regionState?.stageId === stageId ? (regionState.stageProgress?.trainerIdx || 0) : 0;
  return met
    .filter((idx) => stage?.trainers?.[idx])
    .map((idx) => {
      const t = stage.trainers[idx];
      return {
        trainerIdx: idx,
        id: t.id || null,
        nameKo: t.nameKo || '트레이너',
        titleKo: t.titleKo || '',
        fullNameKo: trainerFullName(t),
        sprite: t.sprite || '',
        defeated: idx < beatenUpTo && (!stage.trainersStay || isBeaten(regionState, t)),
        rematchable: rematchable.has(idx),
        lineKo: t.rematchLineKo || '',
      };
    });
}

/**
 * What the main road / stage action does right now, so the button label matches the battle it opens.
 * Returns `{ phase, action, opensBattle, buttonLabelKo, subLabelKo, messageKo, trainerIdx, trainer,
 * repelSkip, wildLeft, trainersLeft, road, cleared }` (a trainer waiting: `trainerNo` of `trainerTotal` who have to be beaten here):
 * - `action`: `'dialogue' | 'afterDialogue' | 'starter' | 'wild' | 'trainer' | 'rival' | 'boss' | 'wildBoss'
 *   | 'town' | 'roadHub' | 'complete'`
 * - `opensBattle`: `'wild' | 'trainer' | 'boss' | 'wildBoss' | null` — the battle the main button starts
 *   (`'trainer'` also when a spray / dev wild block skips the wild steps: `repelSkip: true`).
 * - `trainer`: `{ nameKo, titleKo, fullNameKo, sprite }` of the trainer / rival / boss waiting, else null.
 */
/** Where the wild Pokémon hide, by the stage's backdrop: cave, forest, water side, snow or grass. */
export function exploreHintKo(stage) {
  if (stage?.weather === 'hail') return '싸라기눈이 그치지 않아요. 배틀에서도 계속 내려요.';
  if (stage?.weather === 'sandstorm') return '모래바람이 그치지 않아요. 배틀에서도 계속 불어요.';
  const bg = String(stage?.bg || '');
  if (bg.includes('indoors')) return '안을 둘러보세요.';
  if (bg.includes('cave')) return '동굴 안을 탐험해 보세요.';
  if (bg.includes('forest')) return '숲속을 탐험해 보세요.';
  if (bg.includes('water')) return '물가와 풀숲을 탐험해 보세요.';
  if (bg.includes('snow')) return '눈 덮인 풀숲을 탐험해 보세요.';
  return '풀숲을 탐험해 보세요.';
}

export const isLegendSpecies = (sp) => Boolean(sp?.isLegendary || sp?.isMythical);

export function getStageNextAction(db, regionState) {
  const summary = getStageProgressSummary(db, regionState);
  const stage = summary.stage;
  const base = {
    phase: summary.phase,
    action: summary.phase,
    opensBattle: null,
    buttonLabelKo: '다음 ▶',
    subLabelKo: '',
    messageKo: '',
    trainerIdx: null,
    trainer: null,
    repelSkip: false,
    wildLeft: 0,
    trainersLeft: 0,
    road: Boolean(summary.road),
    cleared: Boolean(stage && isCompleted(regionState, stage.id)),
  };
  if (!stage) return { ...base, action: 'complete', buttonLabelKo: '모험 완료' };
  const place = stage.locationKo || stage.nameKo;
  const pack = (t) => (t
    ? {
      nameKo: t.nameKo || '',
      titleKo: t.titleKo || '',
      fullNameKo: trainerFullName(t, ''),
      sprite: t.sprite || '',
    }
    : null);

  switch (summary.phase) {
    case 'visit':
      return { ...base, buttonLabelKo: summary.visit.label, messageKo: summary.visit.hint };
    case 'dialogue':
    case 'afterDialogue':
      return { ...base, buttonLabelKo: '다음 ▶' };
    case 'starter':
      return { ...base, buttonLabelKo: '파트너 고르기' };
    case 'wild': {
      const wildLeft = Math.max(0, (summary.total || 0) - (summary.current || 0));
      return {
        ...base,
        opensBattle: 'wild',
        buttonLabelKo: '모험하기',
        subLabelKo: summary.trainersLeft ? `야생 · 트레이너 ${summary.trainersLeft}명 남음` : '야생',
        messageKo: `${exploreHintKo(stage)}${summary.trainersLeft ? ' 트레이너와 마주칠지도 몰라요.' : ''}`,
        wildLeft,
        trainersLeft: summary.trainersLeft || 0,
      };
    }
    case 'trainer': {
      const { trainerIdx, current, total } = summary;
      const t = pack(summary.trainer);
      const name = t?.fullNameKo || summary.labelKo || '트레이너';
      return {
        ...base,
        opensBattle: 'trainer',
        buttonLabelKo: '트레이너와 승부',
        subLabelKo: `${name} · ${current + 1}/${total}`,
        messageKo: `${withJosa(name, '이', '가')} 승부를 기다리고 있어요!`,
        trainerIdx,
        trainer: t,
        trainerNo: current + 1,
        trainerTotal: total,
        repelSkip: Boolean(summary.repelSkip),
        trainersLeft: summary.trainersLeft,
      };
    }
    case 'boss': {
      const rival = summary.rivalBattle ? getStageRival(stage, regionState) : null;
      const t = pack(rival || stage.boss);
      const name = t?.fullNameKo || summary.labelKo || '상대';
      return {
        ...base,
        action: summary.rivalBattle ? 'rival' : 'boss',
        opensBattle: 'boss',
        buttonLabelKo: summary.rivalBattle ? '라이벌과 승부' : '승부 시작!',
        subLabelKo: name,
        messageKo: `${withJosa(name, '이', '가')} 승부를 걸어 왔다!`,
        trainer: t,
      };
    }
    case 'wildBoss': {
      const name = stage.wildBoss?.nameKo || summary.labelKo || '전설의 포켓몬';
      return {
        ...base,
        opensBattle: 'wildBoss',
        buttonLabelKo: isLegendSpecies(getSpecies(db, stage.wildBoss?.key)) ? '전설 배틀 시작!' : '배틀 시작!',
        subLabelKo: name,
        messageKo: `${withJosa(name, '이', '가')} 모습을 드러냈다!`,
      };
    }
    case 'town':
      return { ...base, buttonLabelKo: '마을 둘러보기' };
    default:
      if (summary.road) {
        return {
          ...base,
          action: 'roadHub',
          opensBattle: 'wild',
          buttonLabelKo: '모험하기',
          subLabelKo: '이 길은 다 지나왔어요',
          messageKo: `${withJosa(place, '은', '는')} 다 지나왔어요. 포켓몬을 더 찾거나, 만났던 트레이너와 다시 겨뤄 봐요.`,
        };
      }
      return { ...base, action: 'complete', buttonLabelKo: '다음 장소로' };
  }
}

/**
 * Speaker for a cleared non-road, non-town stage shown again (gate / fly back to e.g. Lake Verity):
 * the stage's own `revisitNpc` when the data has one, otherwise nobody on stage (empty `sprite`) with
 * the place name — never a stand-in character. `{ sprite, nameKo, text, bg, enemyGround, playerGround }`.
 */
export function getStageRevisitSpeaker(db, regionState, stageId) {
  const stage = getStage(db, stageId || regionState?.stageId);
  if (!stage) return { sprite: '', nameKo: regionOf(db).nameKo, text: '모든 이야기를 마쳤어요!', bg: '', enemyGround: '', playerGround: '' };
  const npc = stage.revisitNpc || null;
  const place = stage.locationKo || stage.nameKo;
  return {
    sprite: npc?.sprite ? resolveStorySprite(npc.sprite, regionState) : '',
    nameKo: npc?.nameKo ? formatStoryText(npc.nameKo, regionState, db) : place,
    text: npc?.text
      ? formatStoryText(npc.text, regionState, db)
      : wildPool(stage).length ? exploreHintKo(stage) : '이미 지나온 곳이에요. 갈 곳을 골라 주세요.',
    bg: stage.bg || '',
    enemyGround: stage.enemyGround || '',
    playerGround: stage.playerGround || '',
  };
}

/* ------------------------------------------------------------------ */
/* Town facilities                                                     */
/* ------------------------------------------------------------------ */

export const NICKNAME_MAX = 10;
const MASSAGE_HAPPINESS = 10;
const FOSSIL_LEVEL = 20;
export const FOSSIL_SPECIES = Object.freeze({
  'skull-fossil': '408', 'armor-fossil': '410', 'helix-fossil': '138', 'dome-fossil': '140', 'old-amber': '142', 'root-fossil': '345', 'claw-fossil': '347',
  'cover-fossil': '564', 'plume-fossil': '566',
});

function todayStamp() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Puts a new Pokémon into the party, or the PC when the party is full. */
function receiveMon(rs, mon) {
  if (!Array.isArray(rs.party)) rs.party = [];
  if (rs.party.length < PARTY_CAPACITY) {
    rs.party.push(mon);
    return { destination: 'party', partyIdx: rs.party.length - 1 };
  }
  const placed = storeMonInPC(rs, mon);
  return { destination: 'box', boxIdx: placed.boxIdx, slotIdx: placed.slotIdx };
}

/** What Mom says at home: on arrival she already heals the party (`arrive`), later she just offers a rest. */
export function momLine(regionState, { arrive = false } = {}) {
  if (!regionState?.party?.length) return '조심해서 다녀오렴! 포켓몬이 없으니 풀숲에는 들어가면 안 된다?';
  if (arrive) return '어서 오렴! 많이 지쳤지? 포켓몬들은 엄마가 푹 쉬게 해 두었단다. 모두 건강해졌어!';
  return '집에 있는 동안은 언제든 쉬어도 된단다. 포켓몬들도 편안해 보이는구나.';
}

/** Coming home (on foot, by Fly, after a whiteout): Mom looks after the party. Returns her line, '' elsewhere. */
export function arriveHome(db, world, regionState, town) {
  const rs = regionState;
  if (!town?.facilities?.includes('mom')) return '';
  if (rs.party?.length) healParty(rs);
  return momLine(rs, { arrive: true });
}

/** Twinleaf Town: Mom heals the whole party for free (Twinleaf has no Pokémon Center). */
export function healAtMom(regionState) {
  if (!regionState?.party?.length) return { ok: false, msg: '회복할 포켓몬이 없어요.' };
  healParty(regionState);
  return { ok: true, free: true, cost: 0, msg: '엄마: 어머, 많이 지쳤구나. 푹 쉬고 가렴! (포켓몬이 모두 건강해졌다!)' };
}

/** Buys from a facility counter (herb shop, department store floors, flower shop). Price: override or `buyPrice`. */
export function buyFacilityItem(db, regionState, itemSlug, qty = 1, priceOverride = null) {
  const count = Math.floor(qty);
  if (!Number.isFinite(count) || count <= 0) return { ok: false, reason: '살 개수를 정해 주세요.' };
  const item = db?.items?.[itemSlug];
  if (!item) return { ok: false, reason: '없는 도구예요.' };
  if (!onSale(item, regionState)) return { ok: false, reason: '챔피언이 되면 살 수 있어요.' };
  const unitPrice = priceOverride != null ? Math.floor(Number(priceOverride)) : (item.buyPrice ?? 0);
  if (!(unitPrice > 0)) return { ok: false, reason: '팔지 않는 도구예요.' };
  if (!fitsInBag(regionState, itemSlug, count)) return { ok: false, reason: FULL_KO };
  const total = unitPrice * count;
  if ((regionState.money || 0) < total) return { ok: false, reason: `돈이 모자라요. ${total.toLocaleString('ko-KR')}원이 있어야 해요.` };
  regionState.money -= total;
  addBagItem(regionState, itemSlug, count);
  return { ok: true, itemSlug, nameKo: item.nameKo || itemSlug, qty: count, unitPrice, total, money: regionState.money };
}

/** Berries of the flower shop: the day's present and its shelf. */
export const FREE_BERRIES = Object.freeze(['cheri-berry', 'chesto-berry', 'pecha-berry', 'rawst-berry', 'aspear-berry', 'leppa-berry', 'oran-berry', 'lum-berry', 'sitrus-berry']);

/** Floaroma flower shop: one free random berry per day (`flowerClaimedStamp`). */
export function claimFlowerBerry(db, regionState, { stamp = todayStamp(), rng = Math.random } = {}) {
  if (!regionState) return { ok: false, reason: '저장된 모험을 읽지 못했어요.' };
  if (regionState.flowerClaimedStamp === stamp) {
    return { ok: false, reason: '오늘은 이미 열매를 받았어요. 내일 또 와 주세요!' };
  }
  const berries = FREE_BERRIES.filter((slug) => db?.items?.[slug]);
  if (!berries.length) return { ok: false, reason: '오늘은 나눠 줄 열매가 없어요.' };
  const slug = berries[Math.min(berries.length - 1, Math.floor(rng() * berries.length))];
  addBagItem(regionState, slug, 1);
  regionState.flowerClaimedStamp = stamp;
  const nameKo = db.items[slug].nameKo || slug;
  return { ok: true, slug, nameKo, qty: 1, msg: `꽃집 아가씨: 오늘의 선물이에요! ${withJosa(nameKo, '을', '를')} 받았다!` };
}

/** The level a fossil comes back at: the region's own (`config.fossilLevel`), else 20. */
export const fossilLevel = (db) => configOf(db).fossilLevel ?? FOSSIL_LEVEL;

/** The museum: revives a fossil (see `FOSSIL_SPECIES`) at `fossilLevel`. */
export function restoreFossil(db, regionState, fossilSlug, makeMon = null) {
  const rs = regionState;
  const key = FOSSIL_SPECIES[fossilSlug] || (db?.items?.[fossilSlug]?.fossilSpecies != null
    ? String(db.items[fossilSlug].fossilSpecies)
    : null);
  if (!key || !getSpecies(db, key)) return { ok: false, reason: '되살릴 수 없는 화석이에요.' };
  if (!((rs?.bag?.[fossilSlug] || 0) > 0)) return { ok: false, reason: '그 화석을 가지고 있지 않아요.' };
  const make = typeof makeMon === 'function' ? makeMon : (k, lv, o) => createMon(db, k, lv, o);
  const level = fossilLevel(db);
  const mon = make(key, level, {
    originRegion: regionOf(db).id,
    metLocation: Object.values(db.world?.towns || {}).find((t) => t.facilities?.includes('fossil'))?.nameKo || regionOf(db).nameKo,
    metLevel: level,
  });
  if (!mon) return { ok: false, reason: '화석을 되살리지 못했어요.' };
  consumeBagItem(rs, fossilSlug, 1);
  catchMon(db, rs, mon);
  const placed = receiveMon(rs, mon);
  const nameKo = getSpecies(db, key)?.nameKo || mon.nickname;
  return { ok: true, mon, ...placed, msg: `화석이 ${withJosa(nameKo, '으로', '로')} 되살아났다!` };
}

/** Level-up moves the Pokémon could have learned up to its level but does not know now (move reminder). */
export function getLearnablePastMoves(db, mon) {
  if (!mon || mon.isEgg) return [];
  const known = new Set((mon.moves || []).map((m) => m.slug));
  const seen = new Set();
  const out = [];
  for (const [lv, slug] of getSpecies(db, mon.key)?.levelUpMoves || []) {
    if (lv > (mon.level || 1) || known.has(slug) || seen.has(slug) || !db?.moves?.[slug]) continue;
    seen.add(slug);
    out.push({ slug, level: lv, nameKo: db.moves[slug].nameKo || slug });
  }
  return out;
}

/**
 * Move reminder: teaches a forgotten level-up move for one Heart Scale, from the Pokémon's own detail view.
 * `replaceIdx` is needed when the Pokémon knows four moves.
 */
export function remindMove(db, regionState, loc, moveSlug, replaceIdx = null) {
  const rs = regionState;
  const mon = getMonAt(rs, loc);
  if (!mon || mon.isEgg) return { ok: false, reason: '기술을 떠올릴 포켓몬을 골라 주세요.' };
  if (!getLearnablePastMoves(db, mon).some((m) => m.slug === moveSlug)) {
    return { ok: false, reason: '그 기술은 떠올릴 수 없어요.' };
  }
  if (rs.activeBattle && !rs.activeBattle.outcome) return { ok: false, reason: '배틀이 끝난 뒤에 할 수 있어요.' };
  if (!(rs.bag?.['heart-scale'] > 0)) return { ok: false, reason: '하트비늘이 없어요.' };
  const res = learnOrReplaceMove(db, mon, moveSlug, (mon.moves || []).length >= 4 ? replaceIdx : null);
  if (!res.ok) return res;
  consumeBagItem(rs, 'heart-scale', 1);
  const nameKo = db.moves[moveSlug]?.nameKo || moveSlug;
  return { ok: true, learned: moveSlug, replaced: res.replaced, msg: `${withJosa(mon.nickname, '은', '는')} ${withJosa(nameKo, '을', '를')} 떠올렸다!` };
}

/** What `nickname` would make of the name at `loc`: `{ ok, mon, nickname, same }` (at most 10 characters), or why not. */
export function checkNickname(regionState, loc, nickname) {
  const mon = getMonAt(regionState, loc);
  if (!mon || mon.isEgg) return { ok: false, reason: '별명을 바꿀 포켓몬을 골라 주세요.' };
  if (regionState.activeBattle && !regionState.activeBattle.outcome) return { ok: false, reason: '배틀이 끝난 뒤에 할 수 있어요.' };
  const clean = [...String(nickname ?? '').replace(/\s+/g, ' ').trim()].slice(0, NICKNAME_MAX).join('').trim();
  if (!clean) return { ok: false, reason: '새 별명을 입력해 주세요.' };
  return { ok: true, mon, nickname: clean, same: clean === mon.nickname };
}

/** A new nickname, from the Pokémon's own detail view. */
export function renameMon(regionState, loc, nickname) {
  const res = checkNickname(regionState, loc, nickname);
  if (!res.ok) return res;
  const oldName = res.mon.nickname;
  res.mon.nickname = res.nickname;
  return { ...res, oldName, msg: `이제 ${withJosa(res.nickname, '이라고', '라고')} 불러요.` };
}

/** Veilstone massage: friendship up, once per day. */
export function massageMon(regionState, partyIdx, { stamp = todayStamp() } = {}) {
  const mon = regionState?.party?.[partyIdx];
  if (!mon || mon.isEgg) return { ok: false, reason: '마사지할 포켓몬을 골라 주세요.' };
  if (regionState.massageStamp === stamp) return { ok: false, reason: '오늘은 이미 마사지를 받았어요. 내일 또 오세요!' };
  const before = mon.happiness ?? 70;
  gainFriendship(mon, MASSAGE_HAPPINESS);
  regionState.massageStamp = stamp;
  return { ok: true, mon, gained: mon.happiness - before, happiness: mon.happiness, msg: `${withJosa(mon.nickname, '은', '는')} 기분이 좋아 보인다!` };
}

/**
 * The professor's Pokédex evaluation (regional dex seen / caught): `config.dexRating`, highest first. A full one without the
 * Oval Charm is told where to show it (`config.dexCompleteKo`).
 */
export function evaluatePokedex(db, regionState) {
  const goal = new Set(dexGoalOf(db));
  const inDex = (k) => goal.size === 0 || goal.has(k);
  const count = (keys) => new Set((keys || []).map(String).filter(inDex)).size;
  const seen = count(regionState?.pokedexSeen);
  const caught = count(regionState?.pokedexCaught);
  const { dexRating = [], dexCompleteKo = '' } = configOf(db);
  const total = goal.size || dexRating[0]?.seen || 0;
  const complete = seen >= total;
  const commentKo = complete && dexCompleteKo && !hasCharm(regionState, OVAL_CHARM)
    ? dexCompleteKo : (dexRating.find((row) => seen >= row.seen) || dexRating.at(-1))?.textKo || '';
  return { ok: true, seen, caught, total, complete, speakerKo: professorKo(db), commentKo };
}
