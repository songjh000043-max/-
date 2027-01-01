/**
 * Save migrations by region. Each entry: `{ region, config, migrate(merged, raw), needsStory(raw), migrateWithStory(rs, story) }`.
 * `region` / `config` are what the engine goes by until `regions.json` and the world file are read (a save is opened first).
 * A new region adds its file here; it starts at `storyRev: 1` and never runs another region's rules.
 */
import hoenn from './migrate_hoenn.mjs';
import johto from './migrate_johto.mjs';
import kanto from './migrate_kanto.mjs';
import unova from './migrate_unova.mjs';
import first from './migrate_sinnoh.mjs';

const MIGRATIONS = Object.freeze({ [first.region.id]: first, johto, kanto, hoenn, unova });

/** The region every save had before saves knew regions. The first one of the list until `regions.json` says otherwise. */
export const FIRST = first;
/** Where a Pokémon without `originRegion` comes from: they were all born before the field was there. */
export const LEGACY_ORIGIN = first.region.id;

export const migrationOf = (regionId) => (Object.hasOwn(MIGRATIONS, regionId) ? MIGRATIONS[regionId] : null);
