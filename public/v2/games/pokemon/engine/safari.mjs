export function normalizeSafari(raw) {
  return { active: false, ...(raw || {}) };
}
