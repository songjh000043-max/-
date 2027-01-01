/**
 * This region's saves, from `storyRev: 1` on. Its own fields get their shape back on every load; no rule of another region runs here.
 * `STORY_REV` and `storyRev` of `regions.json` always change together. `region` / `config` stay empty: only the first region has to be
 * known before the files are read.
 */
import { normalizeUnova, variantOf } from './region_unova.mjs';

const STORY_REV = 1;

function migrate(merged, raw) {
  merged.storyRev = Math.max(STORY_REV, Number(raw.storyRev) || 1); // a save of a newer version keeps its own
  const variant = variantOf(raw.variant);
  if (variant) merged.variant = variant;
  else delete merged.variant; // not written before the story asks
  merged.unova = normalizeUnova(raw.unova);
}

const needsStory = () => false;
const migrateWithStory = () => {};

export default Object.freeze({ region: Object.freeze({}), config: Object.freeze({}), migrate, needsStory, migrateWithStory });
