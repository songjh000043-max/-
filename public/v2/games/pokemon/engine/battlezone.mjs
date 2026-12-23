/** Battle Zone roads: the Meister's house (Route 226) and the ultimate-move house (Route 228). Pure functions, no DOM; state lives in `rs.battlezone`. */

/** Always a new, detached object; safe with missing or broken values. */
export function normalizeBattlezone(raw) {
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? structuredClone(raw) : {};
}
