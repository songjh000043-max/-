/**
 * The order of the bag: what came in last, or by name. No DOM.
 * `rs.bag` is filled from dozens of places, so none of them writes down when: `noteBagOrder` compares the counts with
 * those it saw the last time. `rs.bagOrder` = the slugs in the bag, the newest last; `rs.bagSort` = 'name', else no field.
 */

// Kept by region object: a save just read (loaded, another region, another device) is another object, so nothing in it counts as just got.
const seenCounts = new WeakMap();
const names = new Intl.Collator('ko', { numeric: true });

/** Moves what there is more of than the last time to the end of `rs.bagOrder`. Fewer of something changes nothing. */
export function noteBagOrder(rs) {
  if (!rs?.bag || typeof rs.bag !== 'object') return;
  const counts = new Map(Object.entries(rs.bag).map(([slug, n]) => [slug, Number(n) || 0]).filter(([, n]) => n > 0));
  const seen = seenCounts.get(rs);
  seenCounts.set(rs, counts);
  const old = Array.isArray(rs.bagOrder) ? rs.bagOrder : [];
  const known = new Set(old);
  // A save without the list: its bag as it stands, the first thing got first.
  const grown = [...counts.keys()].filter((slug) => !known.has(slug) || (seen && counts.get(slug) > (seen.get(slug) || 0)));
  const moved = new Set(grown);
  const next = [...[...known].filter((slug) => counts.has(slug) && !moved.has(slug)), ...grown];
  if (next.length !== old.length || next.some((slug, i) => slug !== old[i])) rs.bagOrder = next;
}

export const bagSortOf = (rs) => (rs?.bagSort === 'name' ? 'name' : 'new');

export function setBagSort(rs, sort) {
  if (sort === 'name') rs.bagSort = 'name';
  else delete rs.bagSort;
}

/** A sorted copy of `list`. The developer's bag has no newest thing: it stays as it is unless sorted by name. */
export function sortBag(rs, list, { slugOf, nameOf, devMode = false }) {
  if (bagSortOf(rs) === 'name') return [...list].sort((a, b) => names.compare(nameOf(a), nameOf(b)));
  if (devMode) return [...list];
  const rank = new Map((rs?.bagOrder || []).map((slug, i) => [slug, i]));
  const rankOf = (thing) => rank.get(slugOf(thing)) ?? -1;
  return [...list].sort((a, b) => rankOf(b) - rankOf(a));
}
