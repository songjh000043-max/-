/**
 * The Shiny Charm and the Oval Charm, and how full the Pokédex is (what they are handed out for). Pure, no DOM.
 * A charm lies in the bag of the region that gave it (`rs.bag`), and everything here asks the region being played,
 * so it works in that region only.
 */
import { dexGoalOf, regionOf } from './region.mjs';

export const SHINY_CHARM = 'shiny-charm';
export const OVAL_CHARM = 'oval-charm';

export const hasCharm = (rs, slug) => Number(rs?.bag?.[slug]) > 0;

/** Chances out of 4096 of a wild Pokémon or an egg of this region to be shiny: the charm looks twice more. */
export const shinyRolls = (rs) => (hasCharm(rs, SHINY_CHARM) ? 3 : 1);

/** Species met: `'region'` (also the id of the region) = the regional Pokédex, `'national'` = every species of the game but the Mythical ones and those that live in another region. */
export function dexSeen(db, rs, which) {
  const { species, otherRegionKo = {} } = db.pokedex;
  const here = regionOf(db).nameKo;
  const home = (sp) => !otherRegionKo[sp.key] || otherRegionKo[sp.key] === here;
  const ids = which !== 'national' ? dexGoalOf(db).map(Number)
    : [...new Set(Object.values(species).filter((sp) => !sp.isMythical && home(sp)).map((sp) => Number(sp.dexId)))];
  const met = new Set([...(rs?.pokedexSeen || []), ...(rs?.pokedexCaught || [])].map((key) => Number(species[key]?.dexId)));
  const seen = ids.filter((id) => met.has(id)).length;
  return { seen, total: ids.length, full: seen >= ids.length };
}
