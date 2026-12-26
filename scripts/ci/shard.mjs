// Weighted LPT bin-packer for tests/browser/games-*.spec.mjs.
// Usage:
//   node scripts/ci/shard.mjs <i> <n>       -> prints space-separated spec filenames for shard i of n
//   node scripts/ci/shard.mjs --verify <n>  -> checks union/duplicates/balance across n shards
import { readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// CI-measured weights (seconds, 2026-12-26). Unknown new specs default to 6s so nothing is ever dropped.
const WEIGHTS = {
  'games-pokemon': 214,
  input: 94,
  leave: 78,
  tidy: 72,
  roads: 65,
  underground: 56,
  uniform: 56,
  ptdetail: 47,
  voltorb: 44,
  'johto-fit': 37,
  ptpc: 36,
  poffin: 34,
  fishing: 30,
  resort: 30,
  walk: 29,
  trainers: 28,
  opening: 27,
  ptbag: 25,
  flow: 24,
  ptmoves: 23,
  frontier: 22,
  items: 21,
  menubar: 21,
  facilities: 21,
  phone: 19,
  split: 18,
  battleground: 18,
  battleui: 18,
  'johto-facilities': 17,
  ptfly: 16,
  helditems: 14,
  people: 14,
  'johto-alph': 14,
  battlezone: 13,
  berries: 13,
  ptparty: 13,
  regions: 12,
  ptscreens: 10,
  finds: 10,
  evolution: 10,
  companions: 10,
  charms: 10,
  'johto-ui': 10,
  // Kanto Wave 5 weights (2026-12-27; tune further after first CI run).
  'kanto-complete': 30,
  'kanto-qa': 25,
  'kanto-fit': 25,
  'kanto-ui': 20,
  'kanto-safari': 15,
  'kanto-tower': 15,
  'kanto-puzzles': 15,
  'kanto-facilities': 12,
  'kanto-data': 12,
  'kanto-world': 12,
};

const testDirUrl = process.env.SHARD_TEST_DIR
  ? pathToFileURL(process.env.SHARD_TEST_DIR.endsWith('/') ? process.env.SHARD_TEST_DIR : `${process.env.SHARD_TEST_DIR}/`)
  : new URL('../../tests/browser/', import.meta.url);

const keyOf = (file) => file.replace(/\.spec\.mjs$/, '').replace(/^games-pokemon-/, '');
const secOf = (file) => WEIGHTS[keyOf(file)] ?? 6;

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
