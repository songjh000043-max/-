// Weighted LPT bin-packer for tests/browser/games-*.spec.mjs.
// Usage:
//   node scripts/ci/shard.mjs <i> <n>       -> prints space-separated spec filenames for shard i of n
//   node scripts/ci/shard.mjs --verify <n>  -> checks union/duplicates/balance across n shards
import { readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Seconds on the CI machine, from the log of a full run (Release 497, 2026-12-28): the time between one `[n/m]` line and the next.
// A spec that is not listed counts as 3, what the small ones take on average, so nothing is ever dropped.
const WEIGHTS = {
  'games-pokemon': 159,
  away: 109,
  leave: 107,
  input: 106,
  tidy: 68,
  cloud: 64,
  walk: 62,
  ptdetail: 58,
  uniform: 57,
  ptpc: 48,
  flow: 43,
  trainers: 41,
  'kanto-fit': 39,
  auto: 35,
  poffin: 34,
  battleui: 32,
  exchange: 31,
  fishing: 30,
  'assets-cdn': 8,
  ptfly: 30,
  'johto-fit': 29,
  'store-search': 29,
  battlezone: 28,
  items: 27,
  'kanto-qa': 27,
  resort: 26,
  underground: 25,
  facilities: 24,
  menubar: 24,
  ptmove: 24,
  frontier: 22,
  'kanto-ui': 21,
  opening: 21,
  split: 21,
  ptparty: 19,
  regions: 19,
  'bag-sort': 18,
  battleground: 18,
  evolution: 18,
  phone: 18,
  ptbag: 18,
  handy: 17,
  voltorb: 15,
  berries: 14,
  'johto-alph': 14,
  people: 14,
  roads: 14,
  helditems: 13,
  spend: 13,
  'johto-facilities': 12,
  'kanto-complete': 12,
  charms: 11,
  finds: 10,
  'johto-pokeathlon': 10,
  'kanto-puzzles': 10,
  companions: 9,
  'johto-ui': 9,
  mustwin: 9,
  order: 9,
  radar: 9,
  abilities: 8,
  'kanto-world': 8,
  ptscreens: 8,
  // Hoenn and the Gym floors: no CI log yet. Seconds on the Mac (2027-01-01, Chromium, two workers) × 1.25, as long as the CI takes for the specs
  // of Kanto and Johto measured in both places; never under the 3 of a spec that is not listed.
  'gym-puzzles': 64,
  'kanto-gym-puzzles': 52,
  'hoenn-fit': 41,
  'hoenn-gym-puzzles': 38,
  'johto-gym-puzzles': 32,
  'hoenn-qa': 30,
  'hoenn-ui': 18,
  'hoenn-mega': 8,
  'hoenn-world': 6,
  'hoenn-puzzles': 5,
  'hoenn-facilities': 4,
  'hoenn-data': 3,
  'hoenn-gyms': 3,
  'hoenn-hms': 3,
  'hoenn-league': 3,
  'hoenn-legends': 3,
  'hoenn-opening': 3,
  'hoenn-safari': 3,
  'hoenn-sprites': 3,
  'hoenn-story': 3,
  'hoenn-tower': 3,
  'hoenn-trainers': 3,
  'hoenn-wild': 3,
};

const testDirUrl = process.env.SHARD_TEST_DIR
  ? pathToFileURL(process.env.SHARD_TEST_DIR.endsWith('/') ? process.env.SHARD_TEST_DIR : `${process.env.SHARD_TEST_DIR}/`)
  : new URL('../../tests/browser/', import.meta.url);

const keyOf = (file) => file.replace(/\.spec\.mjs$/, '').replace(/^games-pokemon-/, '');
const secOf = (file) => WEIGHTS[keyOf(file)] ?? 3;

const files = readdirSync(testDirUrl)
  .filter((f) => /^games-.*\.spec\.mjs$/.test(f))
  .sort();

const pack = (n) => {
  if (!(n >= 1 && Number.isInteger(n))) throw new Error(`Invalid shard count: ${n}`);
  const load = Array(n).fill(0);
  const bins = Array.from({ length: n }, () => []);
  const sorted = [...files].sort((a, b) => secOf(b) - secOf(a) || (a < b ? -1 : a > b ? 1 : 0));
  for (const file of sorted) {
    const idx = load.indexOf(Math.min(...load));
    load[idx] += secOf(file);
    bins[idx].push(file);
  }
  return { load, bins };
};

const [arg1, arg2] = process.argv.slice(2);
if (arg1 === '--verify') {
  const n = Number(arg2 || 7);
  const { load, bins } = pack(n);
  const seen = new Map();
  for (let i = 0; i < bins.length; i++) {
    for (const f of bins[i]) seen.set(f, (seen.get(f) || 0) + 1);
  }
  const missing = files.filter((f) => !seen.has(f));
  const dups = [...seen.entries()].filter(([, c]) => c > 1).map(([f]) => f);
  console.log(`Total specs: ${files.length} across ${n} shards | missing=${missing.length} dups=${dups.length}`);
  for (let i = 0; i < n; i++) {
    console.log(`  shard ${i + 1}/${n}: ${String(bins[i].length).padStart(2)} files, ~${load[i]}s (${bins[i].slice(0, 3).join(', ')}${bins[i].length > 3 ? ', ...' : ''})`);
  }
  if (missing.length || dups.length || bins.some((b) => !b.length)) {
    throw new Error(`Shard verification failed: missing=${missing} dups=${dups}`);
  }
} else {
  const i = Number(arg1);
  const n = Number(arg2);
  const { bins } = pack(n);
  if (!(i >= 1 && i <= n) || !bins[i - 1].length) {
    throw new Error(`Empty or invalid shard ${i}/${n}`);
  }
  console.log(bins[i - 1].join(' '));
}
