/**
 * The point shop: what study points buy beside the turns. Numbers: `rules.pointCosts.lure`, `.shinyBoost`, `.refresh`, `rules.pointShop`.
 * - Today's Pokémon (`monsToday`): some of those who live where the player has been, to be called to any place (`callWild` of engine/wild.mjs).
 * - The shiny boost, `rs.shinyBoost = { left, uid? }` (missing = off): one of the next `left` wild Pokémon is shiny, each of them as likely
 *   as the other. `uid` = the shiny one it brought. Until that one is caught the next is shiny again, so `left` stays at 1.
 * - Today's items. Both are dealt anew at local midnight and stay the same all day long; `rs.pointShop = { day, bought: { slug: n, 'mon:<key>': n } }`.
 *   `refreshShelf` deals one of the two anew for points: `rs.pointShop.turns = { mons?, goods? }` (missing = 0) counts how often on that day.
 * Pure ES module, no DOM.
 */
import { dayNumber } from './clock.mjs';
import { dexOrderOf, regionOf } from './region.mjs';
import { wildFolk } from './wild.mjs';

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
/* Today's goods and Pokémon                                           */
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

/** What was taken today, by slug. */
const takenToday = (rs, day) => (rs?.pointShop?.day === day ? { ...rs.pointShop.bought } : {});
function take(rs, id, qty, now) {
  const day = shopDay(rs, now);
  const bought = takenToday(rs, day);
  bought[id] = (Number(bought[id]) || 0) + qty;
  const turns = turnsToday(rs, day);
  rs.pointShop = { day, bought, ...(Object.keys(turns).length ? { turns } : {}) };
}

/** How often each shelf was dealt anew today. */
const turnsToday = (rs, day) => (rs?.pointShop?.day === day ? { ...rs.pointShop.turns } : {});
const turnOf = (rs, day, shelf) => Math.max(0, Math.floor(Number(turnsToday(rs, day)[shelf]) || 0));
/** The `n` on the shelf after `turn` refreshes: the next ones of the day's order, round and round, so nobody returns before all were there. */
const shelfOf = (list, n, turn) => (list.length <= n ? list : Array.from({ length: n }, (_, i) => list[(turn * n + i) % list.length]));

/** Today's goods: `[{ slug, cost, max, left, groupKo }]`, `left` = how many can still be had today. */
export function goodsToday(db, rs, now = Date.now()) {
  const day = shopDay(rs, now);
  const bought = takenToday(rs, day);
  const turn = turnOf(rs, day, 'goods');
  return (rulesOf(db).groups || []).flatMap((group) => {
    const seed = `${regionOf(db).id}|${day}|${group.id}`;
    const rows = group.rows.filter((row) => (!row.champion || rs?.championCleared === true) && goodsOf(db, row).length);
    return shelfOf(dealt(rows, seed, (row) => row.slug || row.any), group.pick, turn).map((row) => {
      const [slug] = shelfOf(dealt(goodsOf(db, row), seed, (s) => s), 1, turn);
      return { slug, cost: row.cost, max: row.max, left: Math.max(0, row.max - (Number(bought[slug]) || 0)), groupKo: group.nameKo };
    });
  });
}

/** Room for `slug` in the bag (developer mode keeps every pocket full: always room). */
export const bagRoom = (rs, slug) => (rs?.devMode === true ? BAG_MAX : Math.max(0, BAG_MAX - (Number(rs?.bag?.[slug]) || 0)));

/** Puts `qty` of one of today's goods into the bag. The points are the caller's (`payFor`). */
export function takeGoods(db, rs, slug, qty = 1, now = Date.now()) {
  const row = goodsToday(db, rs, now).find((r) => r.slug === slug);
  if (!row) return { ok: false, gone: true, msg: '진열된 도구가 바뀌었어요. 다시 골라 주세요.' };
  if (!Number.isInteger(qty) || qty < 1) return { ok: false, msg: '바꿀 개수를 정해 주세요.' };
  if (qty > row.left) return { ok: false, msg: row.left ? `오늘은 ${row.left}개까지 바꿀 수 있어요.` : '오늘은 다 바꿨어요. 내일 새 도구가 들어와요.' };
  if (qty > bagRoom(rs, slug)) return { ok: false, msg: '가방에 더 담을 수 없어요.' };
  take(rs, slug, qty, now);
  rs.bag[slug] = Math.min(BAG_MAX, (Number(rs.bag[slug]) || 0) + qty);
  return { ok: true, slug, qty };
}
/** Everything that can turn up some day, for the item Pokédex: `[slug, cost, needs a champion]`. */
export const goodsEver = (db) => (rulesOf(db).groups || []).flatMap((group) => group.rows.flatMap((row) => goodsOf(db, row).map((slug) => [slug, row.cost, row.champion === true])));

/** Where the player has been: the stages of the story up to this one, and the towns. */
const placesSeen = (db, rs, world) => [
  ...(db.story?.stages || []).filter((s) => s.id === rs?.stageId || rs?.completedStages?.includes(s.id)),
  ...(world?.towns || []).filter((t) => rs?.visitedFlyIds?.includes(t.mapId)).map((t) => ({ ...t, locationKo: t.nameKo })),
];

/** Today's Pokémon: rows of `wildFolk` with `left` = how many more times it comes today. A new road can bring somebody new into the round. */
export function monsToday(db, rs, world = db.world, now = Date.now()) {
  const { pick = 6, max = 3 } = rulesOf(db).mons || {};
  const day = shopDay(rs, now);
  const bought = takenToday(rs, day);
  return shelfOf(dealt(wildFolk(db, placesSeen(db, rs, world), rs), `${regionOf(db).id}|${day}|mons`, (row) => row.key), pick, turnOf(rs, day, 'mons'))
    .map((row) => ({ ...row, left: Math.max(0, max - (Number(bought[`mon:${row.key}`]) || 0)) }));
}

/** One of today's Pokémon is on its way. The points are the caller's (`payFor`). */
export function takeMon(db, rs, key, world = db.world, now = Date.now()) {
  const row = monsToday(db, rs, world, now).find((r) => r.key === key);
  if (!row) return { ok: false, msg: '오늘의 포켓몬이 바뀌었어요. 다시 골라 주세요.' };
  if (!row.left) return { ok: false, msg: '오늘은 더 부를 수 없어요. 내일 새 포켓몬이 와요.' };
  take(rs, `mon:${key}`, 1, now);
  return { ok: true, row };
}

const SHELVES = { mons: { mine: (id) => id.startsWith('mon:'), msg: '새 포켓몬들이 왔어요!' }, goods: { mine: (id) => !id.startsWith('mon:'), msg: '새 도구들이 들어왔어요!' } };
/** The save after `shelf` ('mons' | 'goods') was dealt anew: the other shelf keeps what was taken from it, this one is full again. */
function turned(rs, shelf, day) {
  const bought = Object.fromEntries(Object.entries(takenToday(rs, day)).filter(([id]) => !SHELVES[shelf].mine(id)));
  return { day, bought, turns: { ...turnsToday(rs, day), [shelf]: turnOf(rs, day, shelf) + 1 } };
}
const onShelf = (db, rs, shelf, world, now) => (shelf === 'mons' ? monsToday(db, rs, world, now).map((r) => [r.key, r.left]) : goodsToday(db, rs, now).map((r) => [r.slug, r.left]));

/** Is there anything a refresh would change? Not on the first roads, where all who live there are on the shelf already. */
export function canRefresh(db, rs, shelf, world = db.world, now = Date.now()) {
  const next = { ...rs, pointShop: turned(rs, shelf, shopDay(rs, now)) };
  return JSON.stringify(onShelf(db, rs, shelf, world, now)) !== JSON.stringify(onShelf(db, next, shelf, world, now));
}

/** Deals one shelf anew. The points are the caller's (`payFor`). */
export function refreshShelf(db, rs, shelf, world = db.world, now = Date.now()) {
  if (!canRefresh(db, rs, shelf, world, now)) return { ok: false, msg: '지금은 새로 바뀔 것이 없어요.' };
  rs.pointShop = turned(rs, shelf, shopDay(rs, now));
  return { ok: true, msg: SHELVES[shelf].msg };
}
