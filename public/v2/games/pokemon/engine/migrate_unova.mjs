/**
 * This region's saves, from `storyRev: 1` on. Its own fields get their shape back on every load; no rule of another region runs here.
 * `STORY_REV` and `storyRev` of `regions.json` always change together. `region` / `config` stay empty: only the first region has to be
 * known before the files are read.
 */
import { giveKeyItems } from './progress.mjs';
import { normalizeUnova, variantOf } from './region_unova.mjs';

const STORY_REV = 1;

/** Two saves of two devices can leave one half of a fused Kyurem. Which dragon is in which, by key: no species data is read yet. */
const DRAGON_IN = Object.freeze({ '646-white': '643', '646-black': '644' });
const BOXES = 18;
const SLOTS = 30;

/** What waits inside Kyurem is one of the two dragons, with a level and moves. Anything else is a broken save. */
const isDragon = (mon) => Object.values(DRAGON_IN).includes(String(mon?.key)) && Number(mon.level) > 0 && Array.isArray(mon.moves);

/** Every list of the save somebody can be in, as it was read. */
const everyone = (merged, raw) => [
  merged.party, ...(merged.boxes || []), raw.pcOverflow || merged.pcOverflow, (merged.daycare?.slots || []).map((slot) => slot?.mon), [merged.daycareSolo?.mon],
].flatMap((list) => (Array.isArray(list) ? list : [])).filter((mon) => mon && !mon.isEgg);

/**
 * A dragon without its Kyurem goes to the first free place of the PC; with none free it stays where it is, and the next load tries again.
 * A Kyurem without its dragon is only marked here: `settleFusion` (form_change.mjs) knows the numbers it goes back to.
 */
function matchFusion(merged, raw) {
  if (!isDragon(merged.unova.fusion)) merged.unova.fusion = null;
  const { fusion } = merged.unova;
  const fused = everyone(merged, raw).filter((mon) => DRAGON_IN[mon.key]);
  const paired = Boolean(fusion) && fused.some((mon) => DRAGON_IN[mon.key] === String(fusion.key));
  if (fused.length > (paired ? 1 : 0)) merged.unova.fusionDirty = true;
  if (!fusion || paired) return;
  const boxes = merged.boxes || [];
  if (boxes.length !== BOXES || boxes.some((box) => !Array.isArray(box) || box.length !== SLOTS)) return;
  const box = boxes.find((list) => list.some((cell) => !cell));
  if (!box) return;
  box[box.findIndex((cell) => !cell)] = fusion;
  merged.unova.fusion = null;
}

/** What the professor hands out early on, for saves that were past it already (progress.mjs `giveKeyItems`). */
const KEY_GIFTS = { 'exp-share': 'un01_bianca_starter' };

function migrate(merged, raw) {
  merged.storyRev = Math.max(STORY_REV, Number(raw.storyRev) || 1); // a save of a newer version keeps its own
  const variant = variantOf(raw.variant);
  if (variant) merged.variant = variant;
  else delete merged.variant; // not written before the story asks
  merged.unova = normalizeUnova(raw.unova);
  giveKeyItems(merged, KEY_GIFTS);
  matchFusion(merged, raw);
}

const needsStory = () => false;
const migrateWithStory = () => {};
/** A new save has the region's corner from the first day, not only after it was read once. */
const corner = (rs) => { rs.unova = normalizeUnova(); };

export default Object.freeze({ region: Object.freeze({}), config: Object.freeze({}), migrate, needsStory, migrateWithStory, corner });
