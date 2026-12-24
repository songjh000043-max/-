/**
 * The Poké Radar (Platinum's own rules): four patches of grass shake, one on each ring of the 9x9 tiles around the player.
 * The first patch entered starts a chain; the same species again and again makes it longer, and a long chain makes
 * shining patches (a shiny Pokémon of the chain) more likely, up to 1 in 200 for every patch at a chain of 40.
 * State: `rs.radar = { stageId, spot, key, level, count, hard, patches: [{ x, y, hard, go, shiny }] }`. `patches[0]` is
 * the outermost ring. Pure ES module, no DOM.
 */
import { chosenSpot, drawPatch, wildMon, wildSpots } from './wild.mjs';

export const POKE_RADAR = 'poke-radar';
export const RADAR_SIZE = 9;
/** Seconds the battery needs before the grass can be searched again (50 steps in Platinum). */
export const RADAR_CHARGE_MS = 4000;
const RINGS = 4;
/** % that a patch holds the chain, outermost ring first; ten more after a catch. */
const GO_ON = [88, 68, 48, 28];
const CAUGHT_BONUS = 10;
const CHAIN_MAX = 999;

const dice = (rng, n) => Math.floor(rng() * n);

export const hasRadar = (rs) => Number(rs?.bag?.[POKE_RADAR]) > 0;

/** Grass spots of a place where the radar works now. */
export const radarSpots = (db, place, rs) => (place?.encounters?.radar
  ? wildSpots(db, place, rs).filter((s) => s.open && place.encounters.radar[s.id]) : []);

/** The spot the radar searches here: the chosen one, the only one, or null = ask. */
export function radarSpot(db, place, rs) {
  const spots = radarSpots(db, place, rs);
  const at = chosenSpot(db, place, rs)?.id;
  return spots.find((s) => s.id === rs.radar?.spot && rs.radar.stageId === place.id) || spots.find((s) => s.id === at) || (spots.length === 1 ? spots[0] : null);
}

/** 1 in this many for each patch that holds the chain. */
export const radarShinyOdds = (count) => Math.max(200, 8200 - Math.max(0, count) * 200);

function ringTile(ring, rng) {
  const side = RADAR_SIZE - ring * 2;
  const n = dice(rng, (side - 1) * 4);
  const row = Math.floor(n / side);
  if (row < 2) return { x: ring + (n % side), y: row === 0 ? ring : ring + side - 1 };
  const rest = n - side * 2;
  return { x: rest % 2 === 0 ? ring : ring + side - 1, y: ring + Math.floor(rest / 2) + 1 };
}

/** The tile right behind the player's head would hide its patch. */
function openTile(ring, rng) {
  const mid = (RADAR_SIZE - 1) / 2;
  for (;;) {
    const at = ringTile(ring, rng);
    if (at.x !== mid || at.y !== mid - 1) return at;
  }
}

/** New shaking patches. `caught`: the last Pokémon of the chain was caught, not beaten. */
export function shakePatches(rs, { caught = false, rng = Math.random } = {}) {
  const r = rs.radar;
  r.patches = Array.from({ length: RINGS }, (_, ring) => {
    const go = r.count > 0 && dice(rng, 100) < GO_ON[ring] + (caught ? CAUGHT_BONUS : 0);
    return {
      ...openTile(ring, rng),
      hard: go ? r.hard : dice(rng, 100) >= 50,
      go,
      shiny: go && dice(rng, radarShinyOdds(r.count)) === 0,
    };
  });
  return r.patches;
}

/** Turns the radar on at `spot`; a chain that is on there goes on with the patches it has. True when it is a new search. */
export function startRadar(rs, place, spot, rng = Math.random) {
  if (rs.radar?.stageId === place.id && rs.radar.spot === spot.id && rs.radar.patches?.length) return false;
  rs.radar = { stageId: place.id, spot: spot.id, key: null, level: 0, count: 0, hard: false, patches: [] };
  shakePatches(rs, { rng });
  return true;
}

/**
 * The player walks into a shaking patch: `{ mon, spot, count, broke }`. `broke` = another species than the chain's: the
 * radar falls silent after this battle.
 */
export function enterPatch(db, place, rs, ring, rng = Math.random) {
  const r = rs.radar;
  const patch = r?.patches?.[ring];
  const spot = patch && radarSpots(db, place, rs).find((s) => s.id === r.spot);
  if (!spot) return null;
  const first = !r.count;
  let shiny = false;
  let broke = 0;
  let { key, level } = r;
  if (!first && patch.go) shiny = patch.shiny;
  else {
    r.hard = patch.hard;
    const found = drawPatch(db, place, rs, spot.id, patch.hard, rng);
    if (first || found.key !== r.key) ({ key, level } = found);
    if (!first && found.key !== r.key) broke = r.count;
  }
  if (!broke) Object.assign(r, { key, level, count: Math.min(CHAIN_MAX, r.count + 1) });
  r.patches = [];
  return { mon: wildMon(db, place, rs, spot, key, level, shiny ? { shiny: true } : {}), spot, count: r.count, broke };
}

/** After the battle: the grass shakes again, or the chain is over. True while it goes on. */
export function settleRadar(rs, outcome, broke = 0, rng = Math.random) {
  if (!rs.radar) return false;
  if (broke || (outcome !== 'win' && outcome !== 'caught')) {
    delete rs.radar;
    return false;
  }
  shakePatches(rs, { caught: outcome === 'caught', rng });
  return true;
}

/** The chain is lost with the place it was made in. */
export function dropRadarElsewhere(rs) {
  if (rs?.radar && (rs.currentFlyId || rs.stageId !== rs.radar.stageId)) delete rs.radar;
}

export function normalizeRadar(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.stageId !== 'string' || !Array.isArray(raw.patches)) return undefined;
  return raw;
}
