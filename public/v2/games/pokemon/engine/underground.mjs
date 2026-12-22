export function normalizeUnderground(raw) {
  return { hasKit: false, ...(raw || {}) };
}
