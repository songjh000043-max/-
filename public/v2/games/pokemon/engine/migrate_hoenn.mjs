/**
 * This region's saves, from `storyRev: 1` on. Its own fields get their shape back on every load; no rule of another region runs here.
 * `STORY_REV` and `storyRev` of `regions.json` always change together. `region` / `config` stay empty: only the first region has to be
 * known before the files are read.
 */
import { giveKeyItems } from './progress.mjs';
import { normalizeHoenn, variantOf } from './region_hoenn.mjs';

const STORY_REV = 1;

/** What the professor hands out early on, for saves that were past it already (progress.mjs `giveKeyItems`). */
const KEY_GIFTS = { 'exp-share': 'hn01_pokedex' };

function migrate(merged, raw) {
  merged.storyRev = Math.max(STORY_REV, Number(raw.storyRev) || 1); // a save of a newer version keeps its own
  merged.variant = variantOf(raw.variant);
  merged.hoenn = normalizeHoenn(raw.hoenn);
  giveKeyItems(merged, KEY_GIFTS);
  // Made only when needed, so an untouched save stays as small as it was.
  if (raw.leagueStrongWins !== undefined) merged.leagueStrongWins = Math.max(0, Math.floor(Number(raw.leagueStrongWins) || 0));
}

const needsStory = () => false;
const migrateWithStory = () => {};

export default Object.freeze({ region: Object.freeze({}), config: Object.freeze({}), migrate, needsStory, migrateWithStory });
