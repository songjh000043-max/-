/** Study points paid for something in the game (`api.points`, prices in `db.rules.pointCosts`). Pure, no DOM. */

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
  if (!ok) return { ok: false, cost, msg: `${whatKo} 학습 포인트 ${cost} P가 있어야 해요.` };
  rs.pointsSpent = (rs.pointsSpent || 0) + cost;
  return { ok: true, cost, msg: '' };
}
