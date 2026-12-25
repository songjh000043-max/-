/**
 * The floor switches of a villains' hideout: a hidden plate wakes a Pokémon, once. Beaten, caught or run from, it is over, and the story
 * never waits for any of it. The plates stepped on stay in the progress of the place (`stageProgress.traps`), which is kept when the player
 * leaves half-way; once the hideout is cleared its alarms are off. Pure ES module, no DOM.
 */
import { createMon } from './pokemon.mjs';
import { regionOf } from './region.mjs';
import { markSeen } from './state.mjs';

export const TRAP_KIND = 'rocket_trap';
/** At most five plates (HeartGold / SoulSilver, B2F). */
export const TRAPS = Object.freeze([
  { id: 'b2f_1', floorKo: 'B2F', key: '109', level: 21 },
  { id: 'b2f_2', floorKo: 'B2F', key: '100', level: 23 },
  { id: 'b2f_3', floorKo: 'B2F', key: '74', level: 21 },
  { id: 'b2f_4', floorKo: 'B2F', key: '109', level: 21 },
  { id: 'b2f_5', floorKo: 'B2F', key: '100', level: 23 },
].map(Object.freeze));

const stageOf = (db, rs) => db?.story?.stages?.find((s) => s.id === rs?.stageId) || null;
/** Is this the kind of place that has them? `stage.traps === true`, or the hideout of the region itself. */
const isTrapped = (db, stage) => stage?.traps === true || (stage?.type === 'rocket' && db?.world?.stageToMapId?.[stage.id] === 'ROCKET_HIDEOUT');

/** Plates of the place the player stands in: `[{ id, floorKo, key, level, done }]`. Empty elsewhere, and after it was cleared. */
export function trapsHere(db, rs) {
  const stage = stageOf(db, rs);
  if (!isTrapped(db, stage) || rs.completedStages?.includes(stage.id)) return [];
  const done = rs.stageProgress?.traps || [];
  return TRAPS.map((t) => ({ ...t, done: done.includes(t.id) }));
}

/**
 * Steps on a plate (`id`, or the next one that is still armed): `{ ok, trap, opts }` with the options for `createBattle`, or why not.
 * It is written down right away, so opening the game again never rings the same alarm twice.
 */
export function springTrap(db, rs, id = null) {
  if (rs?.activeBattle && !rs.activeBattle.outcome) return { ok: false, reason: '배틀 중에는 움직일 수 없어요.' };
  const trap = trapsHere(db, rs).find((t) => !t.done && (id == null || t.id === id));
  if (!trap) return { ok: false, reason: '이제 울리는 바닥이 없어요.' };
  if (!(rs.party || []).some((m) => m && !m.isEgg && m.hp > 0)) return { ok: false, reason: '싸울 수 있는 포켓몬이 없어요.' };
  const stage = stageOf(db, rs);
  rs.stageProgress.traps = [...(rs.stageProgress.traps || []), trap.id];
  const mon = createMon(db, trap.key, trap.level, {
    originRegion: regionOf(db).id, metLocation: stage.locationKo || stage.nameKo, metLevel: trap.level,
  });
  markSeen(rs, trap.key);
  return {
    ok: true,
    trap,
    opts: {
      kind: 'wild', wildMon: mon, catchable: true, spotKind: 'walk', stageId: stage.id,
      bg: stage.bg, enemyGround: stage.enemyGround, playerGround: stage.playerGround,
      special: { kind: TRAP_KIND, trap: trap.id },
    },
  };
}

/** The statue with the camera eyes: the grunts of the place who answer it (`camera: true` in its `trainers`) and still stand, in turn. */
export function cameraGuards(db, rs) {
  const stage = stageOf(db, rs);
  if (!isTrapped(db, stage) || rs.completedStages?.includes(stage.id)) return [];
  const from = rs.stageProgress?.trainerIdx || 0;
  return (stage.trainers || []).map((trainer, trainerIdx) => ({ trainer, trainerIdx })).filter((x) => x.trainer.camera === true && x.trainerIdx >= from).slice(0, 2);
}
