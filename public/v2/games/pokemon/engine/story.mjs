/**
 * Pure Sinnoh story progression, encounters, repel, Poké Center, HMs,
 * Town Map Fly, Poké Mart, field items, and Hall of Fame helpers.
 * Zero DOM dependency.
 */

import {
  applyEvoItem,
  applyLevelUpStatsAndMoves,
  createMon,
  expForLevel,
  getUsableEvoTargets,
  healParty,
} from './pokemon.mjs';
import { markCaught, markSeen, NATIONAL_DEX_STAGE_ID } from './state.mjs';

export const STARTER_SLUGS = Object.freeze({
  387: 'turtwig',
  390: 'chimchar',
  393: 'piplup',
});

const MAX_SINGLE_EV = 252;
const MAX_TOTAL_EV = 510;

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

function ensureStageProgress(regionState) {
  if (!regionState.stageProgress || typeof regionState.stageProgress !== 'object') {
    regionState.stageProgress = {
      dialogueIdx: 0,
      afterDialogueIdx: 0,
      wildWins: 0,
      trainerIdx: 0,
      bossDone: false,
      rivalDone: false,
      wildBossDone: false,
      rewardClaimed: false,
    };
  }
  return regionState.stageProgress;
}

export function getStage(db, stageId) {
  const stages = db?.story?.stages || [];
  return stages.find((s) => s.id === stageId) || null;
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

export function getStageProgressSummary(db, regionState) {
  const stage = getStage(db, regionState?.stageId);
  const repelRemaining = regionState?.repelRemaining || 0;
  if (!stage) {
    return {
      stage: null,
      chapter: 0,
      phase: 'complete',
      labelKo: '모험 완료',
      current: 0,
      total: 0,
      repelRemaining,
      nextLabelKo: null,
    };
  }

  const prog = ensureStageProgress(regionState);
  const nextStage = stage.nextStageId ? getStage(db, stage.nextStageId) : null;
  const nextLabelKo = nextStage?.nameKo ?? null;
  const dialogues = stage.dialogues || [];
  const trainers = stage.trainers || [];
  const wildTarget = stage.encounters?.targetWins || 0;

  if ((prog.dialogueIdx || 0) < dialogues.length) {
    return {
      stage,
      chapter: stage.chapter,
      phase: 'dialogue',
      labelKo: stage.nameKo,
      current: prog.dialogueIdx || 0,
      total: dialogues.length,
      repelRemaining,
      nextLabelKo,
    };
  }

  if (stage.type === 'starter' && !regionState.starterKey) {
    return {
      stage,
      chapter: stage.chapter,
      phase: 'starter',
      labelKo: '파트너 선택',
      current: 0,
      total: 1,
      repelRemaining,
      nextLabelKo,
    };
  }

  if (stage.type === 'starter' && stage.starterRival && !prog.rivalDone) {
    return {
      stage,
      chapter: stage.chapter,
      phase: 'boss',
      labelKo: '라이벌 용식',
      current: 0,
      total: 1,
      rivalBattle: true,
      repelRemaining,
      nextLabelKo,
    };
  }

  if (wildTarget > 0 && (prog.wildWins || 0) < wildTarget) {
    return {
      stage,
      chapter: stage.chapter,
      phase: 'wild',
      labelKo: `${stage.locationKo || stage.nameKo} 야생`,
      current: prog.wildWins || 0,
      total: wildTarget,
      repelRemaining,
      nextLabelKo,
    };
  }

  if ((prog.trainerIdx || 0) < trainers.length) {
    const nextTrainer = trainers[prog.trainerIdx || 0];
    return {
      stage,
      chapter: stage.chapter,
      phase: 'trainer',
      labelKo: nextTrainer?.nameKo || '트레이너',
      current: prog.trainerIdx || 0,
      total: trainers.length,
      repelRemaining,
      nextLabelKo,
    };
  }

  if (stage.starterRival && !prog.rivalDone) {
    const slug = regionState.starterSlug || 'turtwig';
    const rival = stage.starterRival[slug] || Object.values(stage.starterRival)[0];
    return {
      stage,
      chapter: stage.chapter,
      phase: 'boss',
      labelKo: rival?.nameKo || '라이벌',
      current: 0,
      total: 1,
      rivalBattle: true,
      repelRemaining,
      nextLabelKo,
    };
  }

  if (stage.boss && !prog.bossDone) {
    return {
      stage,
      chapter: stage.chapter,
      phase: 'boss',
      labelKo: stage.boss.nameKo,
      current: 0,
      total: 1,
      repelRemaining,
      nextLabelKo,
    };
  }

  if (stage.wildBoss && !prog.wildBossDone) {
    return {
      stage,
      chapter: stage.chapter,
      phase: 'wildBoss',
      labelKo: stage.wildBoss.nameKo,
      current: 0,
      total: 1,
      repelRemaining,
      nextLabelKo,
    };
  }

  const afterDialogues = Array.isArray(stage.afterDialogues) ? stage.afterDialogues : [];
  if ((prog.afterDialogueIdx || 0) < afterDialogues.length) {
    return {
      stage,
      chapter: stage.chapter,
      phase: 'afterDialogue',
      labelKo: stage.nameKo,
      current: prog.afterDialogueIdx || 0,
      total: afterDialogues.length,
      repelRemaining,
      nextLabelKo,
    };
  }

  if (stage.type === 'town' && !regionState.completedStages?.includes(stage.id)) {
    return {
      stage,
      chapter: stage.chapter,
      phase: 'town',
      labelKo: stage.nameKo,
      current: 1,
      total: 1,
      repelRemaining,
      nextLabelKo,
    };
  }

  return {
    stage,
    chapter: stage.chapter,
    phase: 'complete',
    labelKo: `${stage.nameKo} 완료`,
    current: 1,
    total: 1,
    repelRemaining,
    nextLabelKo,
  };
}

export function pickStarter(db, regionState, starterKey, playerName, playerGender) {
  const key = String(starterKey);
  const slug = STARTER_SLUGS[key];
  if (!slug) {
    return { ok: false, reason: '올바른 파트너 포켓몬(모부기/불꽃숭이/팽도리)을 선택하세요.' };
  }

  regionState.playerName = String(playerName || regionState.playerName || '트레이너').trim() || '트레이너';
  regionState.playerGender = playerGender || regionState.playerGender || 'male';
  regionState.starterKey = key;
  regionState.starterSlug = slug;
  regionState.started = true;

  const starterMon = createMon(db, key, 5, {
    originRegion: 'sinnoh',
    metLocation: '201번도로',
    metLevel: 5,
  });
  regionState.party = [starterMon];
  markCaught(regionState, key);

  const stage = getStage(db, regionState.stageId);
  const prog = ensureStageProgress(regionState);
  if (stage?.type === 'starter') {
    prog.dialogueIdx = (stage.dialogues || []).length;
    prog.rivalDone = false;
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

function claimStageRewards(regionState, stage) {
  const prog = ensureStageProgress(regionState);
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

function finalizeStage(db, regionState, stage) {
  const unlocked = {
    badge: null,
    hm: null,
    fly: null,
    martTier: null,
    rewards: [],
    hallOfFame: null,
  };

  unlocked.rewards = claimStageRewards(regionState, stage);

  if (stage.unlockBadge != null) {
    const badgeInfo = (db?.rules?.badges || []).find(
      (b) => b.index === stage.unlockBadge || b.id === stage.unlockBadge
    );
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

  if (stage.unlockFly) {
    if (!Array.isArray(regionState.visitedFlyIds)) regionState.visitedFlyIds = [];
    if (!regionState.visitedFlyIds.includes(stage.unlockFly)) {
      regionState.visitedFlyIds.push(stage.unlockFly);
      unlocked.fly = stage.unlockFly;
    }
  }

  if (stage.unlockMartTier != null) {
    if (stage.unlockMartTier > (regionState.martTier || 1)) {
      regionState.martTier = stage.unlockMartTier;
      unlocked.martTier = stage.unlockMartTier;
    }
  }

  if (stage.isHallOfFame) {
    unlocked.hallOfFame = completeHallOfFame(db, regionState);
  }

  // Clear route repel when completing a route stage (including max-repel = 99)
  if (stage.encounters) {
    regionState.repelRemaining = 0;
    regionState.repelActiveType = null;
  }

  if (!Array.isArray(regionState.completedStages)) regionState.completedStages = [];
  if (!regionState.completedStages.includes(stage.id)) {
    regionState.completedStages.push(stage.id);
  }

  // Professor Oak upgrades the Sinnoh Pokédex to the National Pokédex in this post-game stage.
  if (stage.id === NATIONAL_DEX_STAGE_ID && !regionState.nationalDex) {
    regionState.nationalDex = true;
    unlocked.nationalDex = true;
  }

  let movedTo = null;
  if (stage.nextStageId) {
    movedTo = stage.nextStageId;
    regionState.stageId = stage.nextStageId;
    regionState.stageProgress = {
      dialogueIdx: 0,
      afterDialogueIdx: 0,
      wildWins: 0,
      trainerIdx: 0,
      bossDone: false,
      rivalDone: false,
      wildBossDone: false,
      rewardClaimed: false,
    };
  }

  return { unlocked, movedTo };
}

export function advanceStage(db, regionState, eventType = null) {
  const stage = getStage(db, regionState?.stageId);
  if (!stage) {
    return { ok: false, reason: '진행할 스테이지가 없습니다.', summary: getStageProgressSummary(db, regionState) };
  }

  const prog = ensureStageProgress(regionState);
  const before = getStageProgressSummary(db, regionState);
  let action = eventType || before.phase;
  let earlyRewards = [];

  if (before.phase === 'dialogue') {
    prog.dialogueIdx = (prog.dialogueIdx || 0) + 1;
    action = 'dialogue';
    // Grant wildBoss support items (e.g., Master Ball for Giratina) right after dialogue
    if (prog.dialogueIdx >= (stage.dialogues || []).length && stage.wildBoss && (stage.rewardItems || []).length > 0) {
      earlyRewards = claimStageRewards(regionState, stage);
    }
  } else if (before.phase === 'starter') {
    return { ok: false, reason: '파트너 포켓몬을 먼저 선택하세요.', summary: before };
  } else if (before.phase === 'wild') {
    prog.wildWins = (prog.wildWins || 0) + 1;
    action = 'wild';
  } else if (before.phase === 'trainer') {
    prog.trainerIdx = (prog.trainerIdx || 0) + 1;
    action = 'trainer';
  } else if (before.phase === 'boss') {
    if (before.rivalBattle || eventType === 'rival') {
      prog.rivalDone = true;
      action = 'rival';
    } else {
      prog.bossDone = true;
      action = 'boss';
    }
  } else if (before.phase === 'wildBoss') {
    prog.wildBossDone = true;
    action = 'wildBoss';
  } else if (before.phase === 'afterDialogue') {
    prog.afterDialogueIdx = (prog.afterDialogueIdx || 0) + 1;
    action = 'afterDialogue';
  } else if (before.phase === 'town' || before.phase === 'complete') {
    const fin = finalizeStage(db, regionState, stage);
    return {
      ok: true,
      action: 'stageComplete',
      completedStageId: stage.id,
      movedTo: fin.movedTo,
      unlocked: fin.unlocked,
      summary: getStageProgressSummary(db, regionState),
    };
  }

  const after = getStageProgressSummary(db, regionState);
  // On entering town hub after dialogues, grant town rewards/fly/martTier immediately while staying at Town Hub
  if (after.phase === 'town' && before.phase !== 'town') {
    const unlocked = { badge: null, hm: null, fly: null, martTier: null, rewards: [], hallOfFame: null };
    unlocked.rewards = claimStageRewards(regionState, stage);
    if (stage.unlockFly) {
      if (!Array.isArray(regionState.visitedFlyIds)) regionState.visitedFlyIds = [];
      if (!regionState.visitedFlyIds.includes(stage.unlockFly)) {
        regionState.visitedFlyIds.push(stage.unlockFly);
        unlocked.fly = stage.unlockFly;
      }
    }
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
      summary: after,
    };
  }
  // Automatically finalize once all objectives of the stage are complete
  if (after.phase === 'complete') {
    const fin = finalizeStage(db, regionState, stage);
    if (earlyRewards.length > 0 && fin.unlocked.rewards.length === 0) {
      fin.unlocked.rewards = earlyRewards;
    }
    return {
      ok: true,
      action,
      stageCompleted: true,
      completedStageId: stage.id,
      movedTo: fin.movedTo,
      unlocked: fin.unlocked,
      summary: getStageProgressSummary(db, regionState),
    };
  }

  return {
    ok: true,
    action,
    stageCompleted: false,
    earlyRewards,
    summary: after,
  };
}

function getDialogueBlock(stage, phase) {
  if (phase === 'dialogue') return { list: stage?.dialogues || [], key: 'dialogueIdx' };
  if (phase === 'afterDialogue') return { list: stage?.afterDialogues || [], key: 'afterDialogueIdx' };
  return null;
}

/**
 * Skip the rest of the current dialogue block in one go. Stops right before the
 * next line that has `choices` (the player must answer it), otherwise runs to the
 * end of the block and settles town entry / stage finalize exactly like advanceStage.
 */
export function skipCurrentDialogues(db, regionState) {
  const before = getStageProgressSummary(db, regionState);
  const stage = before.stage;
  const block = stage ? getDialogueBlock(stage, before.phase) : null;
  if (!block) {
    return { ok: false, reason: '건너뛸 대화가 없어요.', skippedCount: 0, healed: false, stoppedAtChoice: false, summary: before };
  }

  const prog = ensureStageProgress(regionState);
  const { list, key } = block;
  const start = Math.min(prog[key] || 0, list.length);
  let stop = list.length;
  for (let i = start; i < list.length; i += 1) {
    if (Array.isArray(list[i]?.choices) && list[i].choices.length > 0) {
      stop = i;
      break;
    }
  }

  let healed = false;
  for (let i = start; i < stop; i += 1) {
    if (list[i]?.healParty === true) healed = true;
  }
  healed = healed && Boolean(regionState.party?.length);
  if (healed) healParty(regionState);

  const skippedCount = stop - start;
  const stoppedAtChoice = stop < list.length;

  if (stoppedAtChoice) {
    prog[key] = stop;
    return {
      ok: true,
      action: before.phase,
      skippedCount,
      healed,
      stoppedAtChoice: true,
      stageCompleted: false,
      unlocked: null,
      earlyRewards: [],
      summary: getStageProgressSummary(db, regionState),
    };
  }

  // Run to the end: leave one line for advanceStage so rewards / town entry /
  // finalize go through the very same path as a normal "next" press.
  prog[key] = Math.max(start, list.length - 1);
  const res = advanceStage(db, regionState);
  return {
    ...res,
    skippedCount,
    healed,
    stoppedAtChoice: false,
    unlocked: res.unlocked || null,
    earlyRewards: res.earlyRewards || [],
  };
}

function isFemalePlayer(regionState) {
  const g = String(regionState?.playerGender || '').toLowerCase();
  return g === 'f' || g === 'female';
}

const RIVAL_STARTER_KEY = Object.freeze({ 387: '390', 390: '393', 393: '387' });

export function formatStoryText(text, regionState, db) {
  if (text == null) return '';
  const str = String(text);
  if (!str.includes('{')) return str;
  const female = isFemalePlayer(regionState);
  const rawName = typeof regionState?.playerName === 'string' ? regionState.playerName.trim() : '';
  const player = rawName && rawName !== '트레이너' ? rawName : (female ? '빛나' : '광휘');
  const assistant = female ? '광휘' : '빛나';
  const starterKey = regionState?.starterKey != null ? String(regionState.starterKey) : '';
  const starter = getSpecies(db, starterKey)?.nameKo || '파트너';
  const rivalStarter = getSpecies(db, RIVAL_STARTER_KEY[starterKey])?.nameKo || '파트너';
  const values = { player, assistant, starter, rivalStarter, assistantSprite: resolveStorySprite('{assistantSprite}', regionState) };
  return str.replace(/\{(player|assistant|starter|rivalStarter|assistantSprite)\}/g, (_, key) => values[key]);
}

export function resolveStorySprite(sprite, regionState) {
  if (sprite === '{assistantSprite}') {
    return isFemalePlayer(regionState) ? 'trainers/lucas_pt.png' : 'trainers/dawn_pt.png';
  }
  return sprite;
}

export function rollWildEncounter(db, stage, regionState) {
  const pool = stage?.encounters?.pool;
  if (!Array.isArray(pool) || pool.length === 0) return null;

  // Dev mode wild block: skips every wild encounter without touching repel counters or the bag.
  if (regionState?.devNoWild === true) return null;

  if (regionState && regionState.devMode !== true && (regionState.repelRemaining || 0) > 0) {
    if (regionState.repelRemaining < 99) {
      regionState.repelRemaining -= 1;
      if (regionState.repelRemaining <= 0) {
        regionState.repelRemaining = 0;
        regionState.repelActiveType = null;
      }
    }
    return null;
  }

  const totalRate = pool.reduce((sum, e) => sum + (e.rate || 1), 0);
  let roll = Math.random() * totalRate;
  let picked = pool[pool.length - 1];
  for (const entry of pool) {
    roll -= entry.rate || 1;
    if (roll <= 0) {
      picked = entry;
      break;
    }
  }

  const minLv = picked.minLv ?? 2;
  const maxLv = picked.maxLv ?? minLv;
  const lv = minLv + Math.floor(Math.random() * (maxLv - minLv + 1));
  const mon = createMon(db, picked.key, lv, {
    originRegion: 'sinnoh',
    metLocation: stage.locationKo || stage.nameKo || '야생',
    metLevel: lv,
  });
  if (regionState) markSeen(regionState, mon.key);
  return mon;
}

export function applyRepel(db, regionState, itemSlug) {
  const skips = db?.rules?.repelSkips?.[itemSlug] ?? db?.items?.[itemSlug]?.repelSkips;
  if (!skips) {
    return { ok: false, msg: '벌레회피스프레이 도구가 아니에요.', remaining: regionState?.repelRemaining || 0 };
  }
  if (regionState?.devMode === true) {
    // Dev mode has no repel steps and uses nothing up: a spray only switches the wild block on.
    regionState.devNoWild = true;
    regionState.repelRemaining = 0;
    regionState.repelActiveType = null;
    return { ok: true, dev: true, msg: '야생 차단 ON — 야생 포켓몬이 나타나지 않아요. (DEV)', remaining: 0 };
  }
  if (!consumeBagItem(regionState, itemSlug, 1)) {
    const nameKo = db?.items?.[itemSlug]?.nameKo || itemSlug;
    return { ok: false, msg: `${nameKo}이(가) 가방에 없어요.`, remaining: regionState?.repelRemaining || 0 };
  }
  regionState.repelRemaining = skips;
  regionState.repelActiveType = itemSlug;
  const nameKo = db?.items?.[itemSlug]?.nameKo || itemSlug;
  return {
    ok: true,
    msg: skips >= 99
      ? `${nameKo}을(를) 사용했다! 이 도로의 야생 포켓몬을 모두 피합니다.`
      : `${nameKo}을(를) 사용했다! 다음 야생 조우 ${skips}회를 피합니다.`,
    remaining: skips,
  };
}

/**
 * Pokémon Centers exist only in towns/cities and at the Pokémon League (incl. the Fight Area hub).
 * Routes, caves, gyms and story scenes have none — whiteout recovery is the only exception.
 */
export function canUsePokemonCenter(stage) {
  if (!stage) return false;
  if (stage.type === 'town' || stage.type === 'league') return true;
  if (stage.hub === true && stage.flyId) return true;
  return /league|fight_area/i.test(String(stage.id || ''));
}

export async function usePokemonCenter(db, regionState, api, opts = {}) {
  const cost = db?.rules?.pointCosts?.pokemonCenter ?? 5;

  if (opts.devMode === true) {
    // Developer mode never touches the study point wallet.
    healParty(regionState);
    return { ok: true, free: true, dev: true, cost: 0, msg: '포켓몬이 모두 건강해졌어요! (DEV · 0 P)' };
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
        msg: '포인트가 부족해 응급 무료 회복을 받았어요! 다음 학습으로 포인트를 모아보세요.',
      };
    }
    return {
      ok: false,
      cost,
      msg: `포켓몬센터 이용에는 학습 포인트 ${cost}P가 필요해요.`,
    };
  }

  healParty(regionState);
  regionState.pointsSpent = (regionState.pointsSpent || 0) + cost;
  return {
    ok: true,
    free: false,
    cost,
    msg: `포켓몬이 모두 건강해졌어요! (${cost}P 사용)`,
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

export function hasHM(regionState, hmId) {
  return Boolean(Array.isArray(regionState?.hms) && regionState.hms.includes(hmId));
}

export function canTravelTo(regionState, flyId) {
  return (
    hasHM(regionState, 'fly') &&
    Boolean(Array.isArray(regionState?.visitedFlyIds) && regionState.visitedFlyIds.includes(flyId))
  );
}

export function flyTo(db, regionState, flyId) {
  if (!hasHM(regionState, 'fly')) {
    return { ok: false, reason: '비전 스킬 「공중날기」가 필요해요. (장막체육관 클리어)' };
  }
  if (!regionState?.visitedFlyIds?.includes(flyId)) {
    return { ok: false, reason: '아직 방문하지 않은 지역이에요.' };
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

export function buyItem(db, regionState, itemSlug, qty = 1) {
  const count = Math.floor(qty);
  if (!Number.isFinite(count) || count <= 0) {
    return { ok: false, reason: '구매 수량은 1개 이상이어야 해요.' };
  }
  const badgeCount = Array.isArray(regionState?.badges) ? regionState.badges.length : 0;
  const stockEntry = (db?.rules?.martCommon || []).find((e) => e.slug === itemSlug);
  const item = db?.items?.[itemSlug];
  if (!item) {
    return { ok: false, reason: '존재하지 않는 도구예요.' };
  }
  if (stockEntry && (stockEntry.requiredBadges ?? 0) > badgeCount) {
    return { ok: false, reason: `배지 ${stockEntry.requiredBadges}개가 필요해요.` };
  }
  const unitPrice = stockEntry?.price ?? item.buyPrice ?? 0;
  if (unitPrice <= 0) {
    return { ok: false, reason: '상점에서 판매하지 않는 도구예요.' };
  }
  const total = unitPrice * count;
  if ((regionState.money || 0) < total) {
    return { ok: false, reason: `돈이 부족해요. (필요: ${total.toLocaleString()}원)` };
  }

  regionState.money -= total;
  addBagItem(regionState, itemSlug, count);

  let bonusQty = 0;
  let bonusItem = null;
  if (itemSlug === 'poke-ball' && count >= 10) {
    bonusQty = Math.floor(count / 10);
    bonusItem = 'premier-ball';
    addBagItem(regionState, 'premier-ball', bonusQty);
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
    return { ok: false, reason: '판매 수량은 1개 이상이어야 해요.' };
  }
  const item = db?.items?.[itemSlug];
  if (!item) {
    return { ok: false, reason: '존재하지 않는 도구예요.' };
  }
  if (item.pocket === 'key') {
    return { ok: false, reason: '중요한 도구는 팔 수 없어요.' };
  }
  const sellPrice = item.sellPrice ?? Math.floor((item.buyPrice || 0) / 2);
  if (sellPrice <= 0) {
    return { ok: false, reason: '팔 수 없는 도구예요.' };
  }
  if (!consumeBagItem(regionState, itemSlug, count)) {
    return { ok: false, reason: '가방에 수량이 부족해요.' };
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

export function useFieldItem(db, regionState, itemSlug, targetMonIdx = 0) {
  const item = db?.items?.[itemSlug];
  if (!item) return { ok: false, msg: '존재하지 않는 도구예요.' };
  if ((regionState?.bag?.[itemSlug] || 0) <= 0) {
    return { ok: false, msg: `${item.nameKo || itemSlug}이(가) 가방에 없어요.` };
  }

  // Repels
  if (item.repelSkips || db?.rules?.repelSkips?.[itemSlug]) {
    return applyRepel(db, regionState, itemSlug);
  }

  const mon = regionState?.party?.[targetMonIdx];
  if (!mon) return { ok: false, msg: '대상 포켓몬을 찾을 수 없어요.' };

  // Evolution stones / items
  if (item.evoItem || getUsableEvoTargets(db, mon, itemSlug).length > 0) {
    const evoRes = applyEvoItem(db, mon, itemSlug);
    if (!evoRes.ok) return { ok: false, msg: evoRes.reason };
    consumeBagItem(regionState, itemSlug, 1);
    markCaught(regionState, evoRes.newKey);
    return {
      ok: true,
      msg: `${evoRes.oldNameKo}이(가) ${evoRes.newNameKo}(으)로 진화했다!`,
      evolution: evoRes,
    };
  }

  // Rare Candy
  if (item.rareCandy) {
    if (mon.level >= 100) return { ok: false, msg: '이미 최고 레벨(Lv.100)이에요!' };
    const species = getSpecies(db, mon.key);
    const oldLevel = mon.level;
    mon.level += 1;
    mon.exp = expForLevel(species?.growthRate || 'medium', mon.level, db.rules);
    const up = applyLevelUpStatsAndMoves(db, mon, oldLevel, mon.level);
    consumeBagItem(regionState, itemSlug, 1);
    return {
      ok: true,
      msg: `${mon.nickname}의 레벨이 ${mon.level}(으)로 올랐다!`,
      oldLevel,
      newLevel: mon.level,
      ...up,
    };
  }

  // Vitamins (+10 EV)
  if (item.vitamin) {
    const stat = item.vitamin;
    if (!mon.evs) mon.evs = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
    const currentStatEv = mon.evs[stat] || 0;
    const totalEv = Object.values(mon.evs).reduce((a, b) => a + (b || 0), 0);
    if (currentStatEv >= MAX_SINGLE_EV || totalEv >= MAX_TOTAL_EV) {
      return { ok: false, msg: '더 이상 노력치를 올릴 수 없어요.' };
    }
    const add = Math.min(10, MAX_SINGLE_EV - currentStatEv, MAX_TOTAL_EV - totalEv);
    mon.evs[stat] = currentStatEv + add;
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
      msg: `${mon.nickname}의 기초 포인트가 올랐다! (${stat.toUpperCase()} +${add})`,
    };
  }

  // Revive / Max Revive
  if (item.revivePct) {
    if (mon.hp > 0) return { ok: false, msg: '쓰러진 포켓몬에게만 사용할 수 있어요.' };
    mon.hp = Math.max(1, Math.floor((mon.maxHp * item.revivePct) / 100));
    mon.status = null;
    mon.sleepTurns = 0;
    mon.toxCounter = 0;
    consumeBagItem(regionState, itemSlug, 1);
    return { ok: true, msg: `${mon.nickname}이(가) 기운을 차렸다!` };
  }

  // Potions / Status cures / Berries
  if (item.healHp || item.healPct || item.cures) {
    if (mon.hp <= 0) return { ok: false, msg: '쓰러진 포켓몬에게는 기력의조각을 사용하세요.' };
    const needsHp = Boolean((item.healHp || item.healPct) && mon.hp < mon.maxHp);
    const needsCure = Boolean(
      item.cures && mon.status && (item.cures.includes('all') || item.cures.includes(mon.status))
    );
    if (!needsHp && !needsCure) return { ok: false, msg: '지금은 사용해도 효과가 없어요.' };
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
      msg = msg ? `${msg} 상태이상도 회복!` : `${mon.nickname}의 상태이상이 회복되었다!`;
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

  return { ok: false, msg: '필드에서 사용할 수 없는 도구예요.' };
}

export function completeHallOfFame(db, regionState) {
  regionState.championCleared = true;
  if (!Array.isArray(regionState.hallOfFame)) regionState.hallOfFame = [];
  const snapshot = {
    date: Date.now(),
    playerName: regionState.playerName || '트레이너',
    badges: Array.isArray(regionState.badges) ? regionState.badges.length : 0,
    battlesWon: regionState.battlesWon || 0,
    party: (regionState.party || []).map((m) => ({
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
