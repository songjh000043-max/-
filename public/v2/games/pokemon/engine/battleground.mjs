/** Survival Area: the Battleground café and the advanced move tutor. Pure functions, no DOM; state lives in `rs.battleground`. */

/** Always a new, detached object; safe with missing or broken values. */
export function normalizeBattleground(raw) {
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? structuredClone(raw) : {};
}
