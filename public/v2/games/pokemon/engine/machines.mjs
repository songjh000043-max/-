import { learnOrReplaceMove } from './pokemon.mjs';

// One-use TMs share the existing bag; only moves with a species learnset are sold.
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

export const MACHINE_MAX = 999;

export function buyMachine(db, rs, slug, count = 1) {
  if (!machineCatalog(db).has(slug)) return { ok: false, reason: '판매하지 않는 기술이에요.' };
  if (!Number.isInteger(count) || count < 1) return { ok: false, reason: '구매 수량은 1개 이상이어야 해요.' };
  if (!(rs.money >= TM_PRICE * count)) return { ok: false, reason: '돈이 부족해요.' };
  const qty = machineCount(rs, slug);
  if (qty + count > MACHINE_MAX) return { ok: false, reason: '더 이상 담을 수 없어요.' };
  rs.money -= TM_PRICE * count;
  rs.bag ??= {};
  rs.bag['tm-' + slug] = qty + count;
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
  const qty = machineCount(rs, slug);
  if (!devMode && !(qty > 0)) return { ok: false, reason: '가방에 기술머신이 없어요.' };
  const result = learnOrReplaceMove(db, mon, slug, slot);
  if (result.ok && !devMode) {
    if (qty > 1) rs.bag['tm-' + slug] = qty - 1;
    else delete rs.bag['tm-' + slug];
  }
  return result;
}
