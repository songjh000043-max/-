/**
 * The point exchange: what study points buy beside the turns. Numbers: `rules.pointCosts.lure`, `rules.pointCosts.shinyBoost`, `rules.pointShop`.
 * - A wild Pokémon called by name: `callable` / `callWild` of engine/wild.mjs.
 * - The shiny boost, `rs.shinyBoost = { left, uid? }` (missing = off): one of the next `left` wild Pokémon is shiny, each of them as likely
 *   as the other. `uid` = the shiny one it brought. Until that one is caught the next is shiny again, so `left` stays at 1.
 * - Today's goods, `rs.pointShop = { day, bought: { slug: n } }`: dealt anew at local midnight, the same ones all day long.
 * Pure ES module, no DOM.
 */
import { dayNumber } from './clock.mjs';
import { dexOrderOf, regionOf } from './region.mjs';

const BAG_MAX = 999;
const rulesOf = (db) => db?.rules?.pointShop || {};

/* ------------------------------------------------------------------ */
/* Shiny boost                                                         */
/* ------------------------------------------------------------------ */

export const boostMeets = (db) => rulesOf(db).boostMeets ?? 5;
/** Wild Pokémon still to come within the boost, 0 = off. */
export const boostLeft = (rs) => (rs?.shinyBoost ? Math.max(1, Math.floor(Number(rs.shinyBoost.left)) || 1) : 0);

export function startBoost(db, rs) {
  const left = boostLeft(rs);
  if (left) return { ok: false, msg: `이로치 부스트가 이미 켜져 있어요. ${boostKo(rs)}` };
  rs.shinyBoost = { left: boostMeets(db) };
  return { ok: true, msg: `이로치 부스트를 켰어요! ${boostKo(rs)}` };
}

/** What the boost still promises, one sentence. */
export function boostKo(rs) {
  const left = boostLeft(rs);
  return left > 1 ? `앞으로 야생 포켓몬을 ${left}번 만나는 동안 이로치가 꼭 나와요.` : left ? '다음에 만나는 야생 포켓몬은 꼭 이로치예요.' : '';
}

/** Battles of their own that are still plain wild Pokémon: a town, the Poké Radar, a honey tree, the pond of the resort. */
const PLAIN_SPECIALS = new Set(['wild', 'radar', 'honey', 'resort']);

/**
 * `mon` steps into a wild battle that is being made (`createBattle`, nowhere else): the boost turns it shiny or counts it.
 * Legends, what the story sends, and places with rules of their own do not count, nor does one that is shiny by itself.
 */
export function boostWild(db, rs, mon, { kind, catchable, special = null }, rng = Math.random) {
  const left = boostLeft(rs);
  if (!left || kind !== 'wild' || !catchable || mon.shiny === true || (special && !PLAIN_SPECIALS.has(special.kind))) return false;
  const species = db.pokedex.species[mon.key];
  if (species?.isLegendary || species?.isMythical || rs.roamers?.[mon.key]?.uid === mon.uid) return false;
  if (rng() * left >= 1) {
    rs.shinyBoost = { left: left - 1 };
    return false;
  }
  mon.shiny = true;
  rs.shinyBoost = { left: 1, uid: mon.uid };
  return true;
}

/** Caught: the boost has kept its word once it is the one it brought. */
export function settleBoost(rs, mon) {
  if (rs?.shinyBoost?.uid && rs.shinyBoost.uid === mon?.uid) delete rs.shinyBoost;
}

/* ------------------------------------------------------------------ */
/* Today's goods                                                       */
/* ------------------------------------------------------------------ */

/** Order of `list` on one day, by a name for each entry. */
function dealt(list, seed, nameOf) {
  const roll = (text) => {
    let h = 2166136261;
    for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0), 16777619) >>> 0;
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0;
    return (h ^ (h >>> 16)) >>> 0;
  };
  return list.map((x) => [roll(`${seed}|${nameOf(x)}`), x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
}

/** Evolution items somebody of the regional Pokédex has a use for. */
function evoItemsOf(db) {
  const { species } = db.pokedex;
  const used = new Set(dexOrderOf(db).flatMap((key) => species[key]?.evolutions || [])
    .filter((e) => species[e.toKey]).flatMap((e) => [e.item, e.heldItem]));
  return Object.values(db.items).filter((item) => item.evoItem && used.has(item.slug)).map((item) => item.slug);
}

/** The items a row of the table stands for: its `slug`, or one `any` of a kind (`mint`, `evoItem`: marks in the item data). */
export const goodsOf = (db, row) => (row.slug ? [row.slug] : row.any === 'evoItem' ? evoItemsOf(db)
  : Object.values(db.items).filter((item) => item[row.any]).map((item) => item.slug)).filter((slug) => db.items[slug]);

/** A stamp farther ahead than this many days was written with a wrong clock, not left behind by one that was set back. */
const CLOCK_BACK_DAYS = 7;
/** The day the goods are of. A clock set back stays on the day something was bought last. */
const shopDay = (rs, now) => {
  const today = dayNumber(now);
  const last = Number(rs?.pointShop?.day) || 0;
  return last <= today + CLOCK_BACK_DAYS ? Math.max(today, last) : today;
};

/** Today's goods: `[{ slug, cost, max, left, groupKo }]`, `left` = how many can still be had today. */
export function goodsToday(db, rs, now = Date.now()) {
  const day = shopDay(rs, now);
  const bought = rs?.pointShop?.day === day ? { ...rs.pointShop.bought } : {};
  return (rulesOf(db).groups || []).flatMap((group) => {
    const seed = `${regionOf(db).id}|${day}|${group.id}`;
    const rows = group.rows.filter((row) => (!row.champion || rs?.championCleared === true) && goodsOf(db, row).length);
    return dealt(rows, seed, (row) => row.slug || row.any).slice(0, group.pick).map((row) => {
      const [slug] = dealt(goodsOf(db, row), seed, (s) => s);
      return { slug, cost: row.cost, max: row.max, left: Math.max(0, row.max - (Number(bought[slug]) || 0)), groupKo: group.nameKo };
    });
  });
}

/** Room for `slug` in the bag (developer mode keeps every pocket full: always room). */
export const bagRoom = (rs, slug) => (rs?.devMode === true ? BAG_MAX : Math.max(0, BAG_MAX - (Number(rs?.bag?.[slug]) || 0)));

/** Puts `qty` of one of today's goods into the bag. The points are the caller's (`payFor`). */
export function takeGoods(db, rs, slug, qty = 1, now = Date.now()) {
  const row = goodsToday(db, rs, now).find((r) => r.slug === slug);
  if (!row) return { ok: false, gone: true, msg: '날이 바뀌어 새 물건이 들어왔어요.' };
  if (!Number.isInteger(qty) || qty < 1) return { ok: false, msg: '바꿀 개수를 정해 주세요.' };
  if (qty > row.left) return { ok: false, msg: row.left ? `오늘은 ${row.left}개까지 바꿀 수 있어요.` : '오늘은 다 바꿨어요. 내일 새 물건이 들어와요.' };
  if (qty > bagRoom(rs, slug)) return { ok: false, msg: '가방에 더 담을 수 없어요.' };
  const day = shopDay(rs, now);
  const bought = rs?.pointShop?.day === day ? { ...rs.pointShop.bought } : {};
  bought[slug] = (Number(bought[slug]) || 0) + qty;
  rs.pointShop = { day, bought };
  rs.bag[slug] = Math.min(BAG_MAX, (Number(rs.bag[slug]) || 0) + qty);
  return { ok: true, slug, qty };
}
/** Everything that can turn up some day, for the item Pokédex: `[slug, cost, needs a champion]`. */
export const goodsEver = (db) => (rulesOf(db).groups || []).flatMap((group) => group.rows.flatMap((row) => goodsOf(db, row).map((slug) => [slug, row.cost, row.champion === true])));
