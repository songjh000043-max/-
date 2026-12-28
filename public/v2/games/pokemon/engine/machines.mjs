import { learnOrReplaceMove } from './pokemon.mjs';

// A TM (`tm-<move>` in the bag) is a thing for good: teaching does not use it up, and nobody sells a second one.
// Older saves and gifts may hold more than one; that means the same as one. Only moves with a species learnset are sold.
export const TM_PRICE = 2000;
const catalogs = new WeakMap();
export function machineCatalog(db) {
  if (!catalogs.has(db)) {
    const slugs = Object.values(db.pokedex.species).flatMap(sp => sp.tmMoves || []);
    catalogs.set(db, new Set(slugs.filter(slug => db.moves[slug])));
  }
  return catalogs.get(db);
}

export function machineCount(rs, slug) {
  return Number(rs.bag?.['tm-' + slug] || 0);
}

const BAG_MAX = 999;
/** How many of a bag item a counter lets somebody have: one of a TM. */
export const buyLimit = (slug) => (String(slug).startsWith('tm-') ? 1 : BAG_MAX);
/** Why no more of it is sold to somebody who holds that many. */
export const fullKo = (slug) => (buyLimit(slug) === 1 ? '이미 가지고 있는 기술머신이에요' : '더 이상 담을 수 없어요');

export function buyMachine(db, rs, slug) {
  if (!machineCatalog(db).has(slug)) return { ok: false, reason: '판매하지 않는 기술이에요.' };
  if (machineCount(rs, slug) > 0) return { ok: false, reason: `${fullKo(`tm-${slug}`)}.` };
  if (!(rs.money >= TM_PRICE)) return { ok: false, reason: '돈이 모자라요.' };
  rs.money -= TM_PRICE;
  rs.bag ??= {};
  rs.bag['tm-' + slug] = 1;
  return { ok: true };
}

export function machineBlock(db, rs, mon, slug, devMode = false) {
  if (!mon || mon.isEgg) return '배울 수 없어요';
  if (!devMode && rs.activeBattle && !rs.activeBattle.outcome) return '배틀 중에는 사용할 수 없어요';
  if (!devMode && !db.pokedex.species[mon.key]?.tmMoves?.includes(slug)) return '배울 수 없어요';
  if (mon.moves?.some(m => (m.slug || m) === slug)) return '이미 배운 기술';
  return '';
}

export function teachMachine(db, rs, mon, slug, slot, devMode = false) {
  if (!rs.party?.includes(mon)) return { ok: false, reason: '파티에 없는 포켓몬이에요.' };
  const reason = machineBlock(db, rs, mon, slug, devMode);
  if (reason) return { ok: false, reason };
  if (!devMode && !(machineCount(rs, slug) > 0)) return { ok: false, reason: '가방에 기술머신이 없어요.' };
  return learnOrReplaceMove(db, mon, slug, slot);
}
