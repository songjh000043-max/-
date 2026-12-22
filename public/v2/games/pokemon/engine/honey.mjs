export function normalizeHoney(raw) {
  return { munchlaxTreeIds: [], trees: {}, ...(raw || {}) };
}
