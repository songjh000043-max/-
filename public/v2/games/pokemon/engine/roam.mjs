/**
 * Roaming Pokémon: set free by a stage (`roamer` / `roamers`), kept in `rs.roamers` by species with HP, PP and status, gone once caught.
 * A region without roads for them (`roamOf(db)` = null) meets one now and then on any walk. With `roam.roamMaps` each of them is on
 * one road (`rs.roamers[key].at`, its number), runs on whenever the player goes to another place, and is met only there.
 * Pure ES module, no DOM.
 */
import { withJosa } from './josa.mjs';
import { createMon } from './pokemon.mjs';
import { regionOf, roamOf, roamOfOrigin, textOf } from './region.mjs';
import { markSeen } from './state.mjs';

const ROAMER_RATE = 0.08;
const ROAMER_FLEE_RATE = 0.35;

const isCompleted = (rs, stageId) => Boolean(rs?.completedStages?.includes(stageId));
const isCaught = (rs, key) => Boolean(rs?.pokedexCaught?.includes(String(key)));
const pick = (list, rng) => list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
/** Numbers of the roads they run on. */
const roadsOf = (roam) => Object.keys(roam?.roamMaps || {}).map(Number);

/** Pokémon a stage sets free on the roads: `roamer` (one) or `roamers` (several at once). */
export const roamersOf = (stage) => stage?.roamers || (stage?.roamer ? [stage.roamer] : []);

export function startRoamer(db, rs, { key, level }, rng = Math.random) {
  if (!rs.roamers || typeof rs.roamers !== 'object') rs.roamers = {};
  if (rs.roamers[key] || isCaught(rs, key)) return;
  rs.roamers[key] = createMon(db, key, level, {
    originRegion: regionOf(db).id,
    metLocation: textOf(db, 'roamPlaceKo'),
    metLevel: level,
  });
  const roads = roadsOf(roamOf(db));
  if (roads.length) rs.roamers[key].at = pick(roads, rng);
  markSeen(rs, key);
}

/** Those still out there: met from `roamAfterStageId` on, which may be before the region's Champion. */
export function freeRoamers(db, rs) {
  if (!rs?.roamers || !(rs.championCleared || isCompleted(rs, regionOf(db).roamAfterStageId))) return [];
  return Object.keys(rs.roamers).filter((key) => rs.roamers[key] && !isCaught(rs, key));
}

/** The player went to another place: each of them runs on by itself, to a neighbouring road or, rarely, to any. */
export function moveRoamers(db, rs, rng = Math.random) {
  const roam = roamOf(db);
  const roads = roadsOf(roam);
  if (!roads.length) return;
  for (const key of freeRoamers(db, rs)) {
    const mon = rs.roamers[key];
    const next = (roam.roamMaps[mon.at] || []).filter((n) => roads.includes(n));
    if (!next.length || rng() < roam.jumpRate) mon.at = pick(roads, rng);
    // A dead end: it may as well stay.
    else mon.at = pick(next.length > 1 ? next : [...next, mon.at], rng);
  }
}

const roadNumber = (db, stageId) => Number(db.world?.stageToMapId?.[stageId]?.match(/^ROUTE_(\d+)$/)?.[1]);

/**
 * The roaming Pokémon that steps out instead of a wild one at `stageId`, or null. One at a time, also when two are on the same road.
 * `sprayed`: a spray is on, only a lead as strong as they are still meets them.
 */
export function rollRoamer(db, rs, rng, { stageId = rs?.stageId, sprayed = false } = {}) {
  let free = freeRoamers(db, rs);
  const roam = roamOf(db);
  if (!roam?.roamMaps) {
    if (sprayed || free.length === 0 || rng() >= ROAMER_RATE) return null;
    return rs.roamers[free[Math.floor(rng() * free.length)]];
  }
  const here = roadNumber(db, stageId);
  const lead = rs.party?.find((m) => m && !m.isEgg);
  free = free.filter((key) => rs.roamers[key].at === here && (!sprayed || (lead?.level || 0) >= rs.roamers[key].level));
  if (free.length === 0 || rng() >= roam.sameMapRate) return null;
  const { at, ...mon } = rs.roamers[pick(free, rng)];
  void at; // stays behind: a caught one is nowhere on the roads
  return mon;
}

/** Where they are right now, for the town map: `[{ stageId, mapId, state: 'roaming', roamKey, titleKo, hintKo, … }]`. */
export function roamerNews(db, world, rs) {
  if (!roamOf(db)?.roamMaps || !world?.stageToMapId) return [];
  return freeRoamers(db, rs).filter((key) => rs.pokedexSeen?.includes(key)).flatMap((key) => {
    const mapId = `ROUTE_${rs.roamers[key].at}`;
    const stage = db.story.stages.find((s) => world.stageToMapId[s.id] === mapId && !world.sceneOf?.[s.id]);
    const nameKo = db.pokedex.species[key].nameKo;
    return stage ? [{
      stageId: stage.id, mapId, roamKey: key, titleKo: nameKo, kind: 'roamer', state: 'roaming', lockReasonKo: '',
      hintKo: `${withJosa(nameKo, '이', '가')} ${stage.locationKo} 근처를 달리고 있어요.`,
    }] : [];
  });
}

/**
 * Call after every battle step. A roaming Pokémon keeps its HP, PP and status between meetings, may flee at the
 * end of a turn (not while asleep, frozen or trapped), recovers fully when knocked out, and is gone once caught.
 * Returns the flee event (the battle is over, `outcome: 'ran'`) or null.
 */
export function settleRoamerTurn(rs, battle, { invalid = false, rng = Math.random } = {}) {
  const foe = battle?.enemySide?.team?.[battle.enemySide.activeIdx];
  const kept = battle?.kind === 'wild' ? rs?.roamers?.[foe?.key] : null;
  if (!kept || kept.uid !== foe.uid || invalid) return null;
  if (battle.outcome === 'caught') {
    delete rs.roamers[foe.key];
    return null;
  }
  const roam = roamOfOrigin(foe.originRegion);
  kept.hp = foe.hp > 0 ? foe.hp : kept.maxHp;
  kept.status = foe.hp > 0 ? foe.status : null;
  kept.sleepTurns = foe.hp > 0 ? foe.sleepTurns || 0 : 0;
  if (foe.hp > 0 && Array.isArray(foe.moves)) kept.moves = foe.moves.map((m) => ({ ...m }));
  else if (roam) kept.moves = kept.moves.map((m) => ({ ...m, pp: m.maxPp }));
  const held = battle.enemySide.volatile || {};
  if (battle.outcome || battle.forcedSwitch || foe.hp <= 0 || foe.status === 'slp' || foe.status === 'frz'
    || held.cantEscape || held.bound > 0 || rng() >= (roam?.fleeRate ?? ROAMER_FLEE_RATE)) return null;
  battle.outcome = 'ran';
  rs.activeBattle = null;
  const text = `${withJosa(foe.nickname, '은', '는')} ${roam?.fleeKo || '어디론가 날아가 버렸다!'}`;
  battle.log.push(text);
  return { type: 'ran', text };
}
