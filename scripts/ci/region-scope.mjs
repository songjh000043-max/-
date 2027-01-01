// Is a change the business of one Pokémon region only, and which game specs does that region need before it goes out?
// The one source for pre-region.yml, check-fast.mjs and the local tools. Default deny: a file that is not listed below is never a region's.
// Usage:
//   node scripts/ci/region-scope.mjs --check <base> <head> [--expect-region <r>]  -> one line of JSON; exit 1 when refused
//   node scripts/ci/region-scope.mjs --branch <ref_name>                          -> pre/rg-<r> against origin/main; GITHUB_OUTPUT ok, region; exit 1 when refused
//   node scripts/ci/region-scope.mjs --shard <i> <n> --region <r>                 -> prints space-separated spec filenames for shard i of n
//   node scripts/ci/region-scope.mjs --verify <n> --region <r>                    -> checks union/duplicates/balance across n shards
// Nothing runs on import.
import { appendFileSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { changedFiles, git, isAncestor, short } from './pre.mjs';
import { STAMPED, stripStamps } from './scope.mjs';
import { files as SPECS, pack, secOf, shardFiles, verify } from './shard.mjs';

const GAME_DIR = 'public/v2/games/pokemon/';

// The regions that can go alone. Sinnoh never can: it is the region the shared specs play in, and no spec carries its name.
export const scopedRegions = (json = readFileSync(new URL(`../../${GAME_DIR}data/regions.json`, import.meta.url), 'utf8')) => {
  const list = JSON.parse(json);
  return (Array.isArray(list) ? list : list.regions).filter((r) => r.startStageId && r.id !== 'sinnoh').map((r) => r.id);
};

// Pictures in a region's folder that another region shows too. Kanto's story, facilities and world use these hundreds of times.
const SHARED_ART = [/^public\/v2\/games\/pokemon\/assets\/trainers\/johto\//];

// Nothing that runs or styles a page may come in with a region's pictures.
const ART = /.+\.(png|webp|gif|jpe?g|svg)$/i;

// Not listed on purpose: engine/region_<r>.mjs and migrate_<r>.mjs are loaded by every region (and saves cannot be taken back).
const ownerOf = (file, regions) => {
  if (SHARED_ART.some((re) => re.test(file)) || file.split('/').includes('..')) return null;
  return (
    regions.find(
      (r) =>
        new RegExp(`^${GAME_DIR}data/${r}_[a-z0-9_]+\\.json$`).test(file) ||
        (new RegExp(`^${GAME_DIR}assets/[a-z0-9_-]+/${r}/.+$`).test(file) && ART.test(path.posix.basename(file))) ||
        new RegExp(`^tests/browser/games-pokemon-${r}-[a-z0-9-]+\\.spec\\.mjs$`).test(file),
    ) ?? null
  );
};

// Allowed beside a region's files, never enough on their own. Notes under .github/ and scripts/ are protected in check-fast.mjs, so not here either.
const COMPANION = [/^tests\/browser\/games-weights\.mjs$/, /^(?!\.github\/|scripts\/).*\.md$/];

// options.regions: ids instead of those in regions.json. options.contents(file) -> [before, after]: lets through a file whose release stamp alone
// changed (changedFiles has already taken those out). Returns { region, unsafe, regions, why }; region is null unless every file is fine.
export const classifyRegionScope = (files, { regions: allowed = scopedRegions(), contents } = {}) => {
  const regions = new Set();
  const unsafe = [];
  for (const file of files) {
    const owner = ownerOf(file, allowed);
    if (owner) regions.add(owner);
    else if (COMPANION.some((re) => re.test(file))) continue;
    else {
      const [before, after] = (STAMPED.test(file) && contents?.(file)) || [];
      if (typeof before !== 'string' || typeof after !== 'string' || stripStamps(before) !== stripStamps(after)) unsafe.push(file);
    }
  }
  const found = [...regions].sort();
  const no = (why) => ({ region: null, unsafe, regions: found, why });
  if (!files.length) return no('no changed files');
  if (unsafe.length) return no(`not one region's own: ${unsafe.slice(0, 5).join(', ')}${unsafe.length > 5 ? ` +${unsafe.length - 5} more` : ''}`);
  if (found.length > 1) return no(`more than one region: ${found.join(', ')}`);
  if (!found.length) return no('no file of a region');
  return { region: found[0], unsafe, regions: found, why: `${found[0]} only (${files.length} files)` };
};

// The shared specs that caught what the specs of one region did not (27 of 28 failed runs). One that is gone stops everything.
export const SAFETY_NET = ['', '-terms', '-tidy', '-flow', '-regions', '-menubar', '-phone', '-order', '-walk', '-mustwin'].map(
  (name) => `games-pokemon${name}.spec.mjs`,
);

export const regionSpecs = (regionId, allFiles = SPECS) => {
  if (!scopedRegions().includes(regionId)) throw new Error(`Not a region that can go alone: ${regionId}`);
  const gone = SAFETY_NET.filter((f) => !allFiles.includes(f));
  if (gone.length) throw new Error(`Shared specs missing: ${gone.join(', ')}`);
  const own = allFiles.filter((f) => f.startsWith(`games-pokemon-${regionId}-`) && f.endsWith('.spec.mjs'));
  if (!own.length) throw new Error(`No specs of ${regionId}`);
  return [...new Set([...SAFETY_NET, ...own])].sort();
};

export const regionShards = (regionId, n = 4, allFiles = SPECS) => pack(n, regionSpecs(regionId, allFiles));

const checkRange = (base, head, expect) => {
  const files = changedFiles(base, head);
  const r = classifyRegionScope(files);
  if (r.region && expect && r.region !== expect) return { ...r, ok: false, region: null, why: `${r.region}, not the expected ${expect}`, files: files.length };
  return { ok: !!r.region, ...r, files: files.length };
};

const checkBranch = (ref) => {
  const region = /^(?:refs\/heads\/)?pre\/rg-([a-z0-9-]+)$/.exec(ref || '')?.[1];
  if (!region) return { ok: false, region: null, why: `not a pre/rg-<region> branch: ${ref}` };
  const main = git('rev-parse', 'origin/main').trim();
  // check-fast.mjs wants a merge that changes nothing, so a branch behind main could never be used anyway.
  if (!isAncestor(main, 'HEAD')) return { ok: false, region: null, why: `origin/main ${short(main)} is not in this branch` };
  return checkRange(main, 'HEAD', region);
};

const main = (argv) => {
  const flag = (name) => {
    const i = argv.indexOf(name);
    if (i < 0) return undefined;
    const value = argv[i + 1];
    if (!value || value.startsWith('--')) throw new Error(`${name} needs a value`);
    return value;
  };
  const [mode, a, b] = argv;
  if (mode === '--check') {
    if (!a || !b || a.startsWith('--') || b.startsWith('--')) throw new Error('--check needs <base> <head>');
    const r = checkRange(a, b, flag('--expect-region'));
    console.log(JSON.stringify(r));
    if (!r.ok) process.exitCode = 1;
  } else if (mode === '--branch') {
    let r;
    try {
      r = checkBranch(a);
    } catch (err) {
      r = { ok: false, region: null, why: `check failed: ${err?.message || err}`.split('\n')[0] };
    }
    console.log(r.ok ? `region=${r.region} (${r.why})` : `::error::Not a change of one region: ${r.why}`);
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `ok=${r.ok}\nregion=${r.ok ? r.region : ''}\n`);
    if (!r.ok) process.exitCode = 1;
  } else if (mode === '--shard') {
    console.log(shardFiles(Number(a), Number(b), regionSpecs(flag('--region'))).join(' '));
  } else if (mode === '--verify') {
    const n = Number(a);
    const specs = regionSpecs(flag('--region'));
    verify(n, specs);
    // Nothing is shorter than the longest spec or the average; a third over that means the packing is broken.
    const { load } = pack(n, specs);
    const floor = Math.max(...specs.map(secOf), load.reduce((x, y) => x + y, 0) / n);
    if (Math.max(...load) > (floor * 4) / 3) throw new Error(`Unbalanced: ~${Math.max(...load)}s where ~${Math.ceil(floor)}s is possible`);
  } else {
    throw new Error('Usage: --check <base> <head> [--expect-region <r>] | --branch <ref> | --shard <i> <n> --region <r> | --verify <n> --region <r>');
  }
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main(process.argv.slice(2));
