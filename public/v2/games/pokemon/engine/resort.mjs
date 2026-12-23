/** Resort Area: villa, Ribbon Syndicate and the fishing pond. Pure functions, no DOM; state lives in `rs.resort`. */

/** Always a new, detached object; safe with missing or broken values. */
export function normalizeResort(raw) {
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? structuredClone(raw) : {};
}
