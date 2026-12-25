/**
 * Pokérus, by Platinum's own rules. Pure, no DOM.
 * `mon.pokerus` is the byte of the original: strain × 16 + days left. Days left > 0 = it spreads; 0 days = over it,
 * but immune and still growing twice as fast. Missing = never had it. In the PC the days stand still.
 */
import { dayNumber } from './clock.mjs';

export const hasPokerus = (mon) => mon?.pokerus > 0;
export const isContagious = (mon) => hasPokerus(mon) && (mon.pokerus & 15) > 0;
/** The small face of the summary screen. */
export const isOverPokerus = (mon) => hasPokerus(mon) && !(mon.pokerus & 15);

export function normalizePokerus(raw) {
  const n = Math.floor(Number(raw)) || 0;
  return n > 0 && n < 256 ? n : 0;
}

/** After a battle, once in 256 (the main games: 3 in 65536): one Pokémon of the party catches it, unless it already had it. */
export const POKERUS_ODDS = 1 / 256;

export function catchPokerus(rs, rng = Math.random) {
  if (rng() >= POKERUS_ODDS) return null;
  const able = (rs?.party || []).filter((m) => m && !m.isEgg);
  const mon = able[Math.floor(rng() * able.length)];
  if (!mon || hasPokerus(mon)) return null;
  // One byte whose last three bits are not all zero.
  let n = 1 + Math.floor(rng() * 7) + 8 * Math.floor(rng() * 32);
  if (n & 0xf0) n &= 7;
  mon.pokerus = ((n | (n << 4)) & 0xf3) + 1;
  return mon;
}

/** After a battle, one time in three: it goes over to the Pokémon (or egg) right before and after a sick one. */
export function spreadPokerus(rs, rng = Math.random) {
  const party = rs?.party || [];
  if (!party.some(isContagious) || Math.floor(rng() * 3)) return [];
  const caught = [];
  const give = (to, byte) => {
    if (!to || hasPokerus(to)) return false;
    to.pokerus = byte;
    caught.push(to);
    return true;
  };
  for (let i = 0; i < party.length; i += 1) {
    if (!isContagious(party[i])) continue;
    give(party[i - 1], party[i].pokerus);
    if (give(party[i + 1], party[i].pokerus)) i += 1; // the one that just caught it does not hand it on yet
  }
  return caught;
}

/** Midnight takes a day off every sick Pokémon of the party. `rs.pokerusDay` = the day this was last looked at. */
export function passPokerusDays(rs, now = Date.now()) {
  const sick = (rs?.party || []).filter(isContagious);
  if (!sick.length) {
    if (rs) delete rs.pokerusDay;
    return;
  }
  const today = dayNumber(now);
  const passed = Math.max(0, today - (rs.pokerusDay ?? today));
  rs.pokerusDay = today;
  for (const mon of sick) mon.pokerus = (mon.pokerus & 0xf0) + Math.max(0, (mon.pokerus & 15) - passed) || 16;
}

/** The nurse speaks of it once, the first time she takes care of a Pokémon that has or had it. */
export function nurseFindsPokerus(rs) {
  if (!rs || rs.pokerusTold === true || !(rs.party || []).some(hasPokerus)) return false;
  rs.pokerusTold = true;
  return true;
}
