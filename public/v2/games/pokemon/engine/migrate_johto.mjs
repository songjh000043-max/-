/**
 * This region's saves, from `storyRev: 1` on. Its own fields get their shape back on every load; no rule of another region runs here.
 * `region` / `config` stay empty: only the first region has to be known before the files are read.
 */
import { normalizeJohto, normalizeRematch } from './region_johto.mjs';

const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const strings = (v) => (Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === 'string' && x))] : []);

function migrate(merged, raw) {
  merged.johto = normalizeJohto(raw.johto);
  if (raw.rematch !== undefined) merged.rematch = normalizeRematch(raw.rematch);
  // Made only when needed, so an untouched save stays as small as it was.
  if (raw.fieldMoves !== undefined) merged.fieldMoves = strings(raw.fieldMoves);
  if (typeof raw.radio !== 'string' || !raw.radio) delete merged.radio;
  if (raw.headbutt !== undefined) {
    merged.headbutt = !isObject(raw.headbutt) ? {} : Object.fromEntries(Object.entries(raw.headbutt)
      .map(([id, list]) => [id, Array.isArray(list) ? [...new Set(list.filter((n) => Number.isInteger(n) && n >= 0))] : []]));
  }
  if (raw.roamers !== undefined) {
    // A copy of its own: they change with every step. One without a road finds one on the next move.
    merged.roamers = !isObject(raw.roamers) ? {} : Object.fromEntries(Object.entries(raw.roamers).filter(([, mon]) => isObject(mon) && mon.uid)
      .map(([key, mon]) => [key, structuredClone(mon)]));
  }
}

const needsStory = () => false;
const migrateWithStory = () => {};

export default Object.freeze({ region: Object.freeze({}), config: Object.freeze({}), migrate, needsStory, migrateWithStory });
