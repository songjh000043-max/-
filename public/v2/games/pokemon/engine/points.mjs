/** Study points paid for something in the game (`api.points`, prices in `db.rules.pointCosts`). Pure, no DOM. */

/** `whatKo` ends in …려면. */
export const needPointsKo = (whatKo, cost) => `${whatKo} 학습 포인트 ${cost} P가 있어야 해요.`;

/**
 * Takes `cost` points: `{ ok, cost, msg }`, `msg` says what is missing. Nothing is taken in developer mode.
 * `reasonKo` is the line in the site's own list of points; `whatKo` (…려면) opens the refusal.
 */
export async function payPoints(rs, api, cost, { reasonKo, whatKo, devMode = false }) {
  if (devMode || !(cost > 0)) return { ok: true, cost: 0, msg: '' };
  let ok = false;
  try {
    const res = await api?.points?.spend?.(cost, reasonKo);
    ok = res !== undefined && res !== false && !(res && typeof res === 'object' && res.ok === false);
  } catch { /* refused */ }
  if (!ok) return { ok: false, cost, msg: needPointsKo(whatKo, cost) };
  rs.pointsSpent = (rs.pointsSpent || 0) + cost;
  return { ok: true, cost, msg: '' };
}

/**
 * A deed that costs points: tried on a copy of the save, then paid, then done. A deed that would fail costs nothing, and one that
 * is not paid changes nothing. `run(rs)` does it and returns `{ ok, … }`; `cost` is a number, or a function of what the try returned.
 * Without `run` there is only the payment. Not paid: `{ ok: false, unpaid: true, msg, reason }`.
 */
export async function payThenDo(rs, api, { cost, run = () => ({ ok: true }), reasonKo, whatKo, devMode = false }) {
  if (devMode || (typeof cost !== 'function' && !(cost > 0))) return run(rs);
  const tried = run(structuredClone(rs));
  if (!tried?.ok) return tried;
  const paid = await payPoints(rs, api, typeof cost === 'function' ? cost(tried) : cost, { reasonKo, whatKo });
  return paid.ok ? run(rs) : { ok: false, unpaid: true, msg: paid.msg, reason: paid.msg };
}

/** Is there enough for `cost`? Asked before a scene that plays ahead of its payment. */
export const canPay = (api, cost) => !(cost > 0) || !(Number(api?.points?.balance?.() ?? 0) < cost);

/** ` · 1 P` for the end of a button, nothing when it is free. */
export const costTag = (cost) => (cost > 0 ? ` · ${cost} P` : '');

const priceOf = (db, key) => db?.rules?.pointCosts?.[key] ?? 0;

/** Price of the way from one stage to another: the doors inside a town, or inside one place of the map, are free. */
export function gateCost(db, world, from, to) {
  const same = (map) => map?.[from] != null && map[from] === map[to];
  return from === to || same(world?.stageToTownId) || same(world?.stageToMapId) ? 0 : priceOf(db, 'gate');
}

/** What a Heart Scale is used for is not written in its data. */
const REMINDS = 'heart-scale';

/**
 * Price of using an item for good outside a battle (`tm-<move>` too): whatever changes a Pokémon itself. Medicine, sprays, flutes,
 * EVs and held items are free, and so is everything in a battle, whose turn is paid already.
 */
export function itemUseCost(db, slug) {
  const item = db?.items?.[slug];
  const lasting = item
    ? item.evoItem || item.rareCandy || item.ability || item.mint || item.bottleCap || item.ppUp || slug === REMINDS
    : String(slug).startsWith('tm-') && db?.moves?.[String(slug).slice(3)];
  return lasting ? priceOf(db, 'item') : 0;
}
