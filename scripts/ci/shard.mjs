// Weighted LPT bin-packer for tests/browser/games-*.spec.mjs. The seconds per spec are in tests/browser/games-weights.mjs.
// Usage:
//   node scripts/ci/shard.mjs <i> <n>                  -> prints space-separated spec filenames for shard i of n
//   node scripts/ci/shard.mjs --verify <n>             -> checks union/duplicates/balance across n shards
//   node scripts/ci/shard.mjs --recommend [targetSec]  -> prints how many shards keep each one near targetSec (190)
// region-scope.mjs imports the helpers; nothing is printed on import.
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { WEIGHTS } from '../../tests/browser/games-weights.mjs';

const testDirUrl = process.env.SHARD_TEST_DIR
  ? pathToFileURL(process.env.SHARD_TEST_DIR.endsWith('/') ? process.env.SHARD_TEST_DIR : `${process.env.SHARD_TEST_DIR}/`)
  : new URL('../../tests/browser/', import.meta.url);

const keyOf = (file) => file.replace(/\.spec\.mjs$/, '').replace(/^games-pokemon-/, '');
export const secOf = (file) => WEIGHTS[keyOf(file)] ?? 3;

export const files = readdirSync(testDirUrl)
  .filter((f) => /^games-.*\.spec\.mjs$/.test(f))
  .sort();

export const pack = (n, allFiles = files) => {
  if (!(n >= 1 && Number.isInteger(n))) throw new Error(`Invalid shard count: ${n}`);
  const load = Array(n).fill(0);
  const bins = Array.from({ length: n }, () => []);
  const sorted = [...allFiles].sort((a, b) => secOf(b) - secOf(a) || (a < b ? -1 : a > b ? 1 : 0));
  for (const file of sorted) {
    const idx = load.indexOf(Math.min(...load));
    load[idx] += secOf(file);
    bins[idx].push(file);
  }
  return { load, bins };
};

// Prints how the files fall over n shards; throws when one is missing, doubled, or a shard is empty.
export const verify = (n, allFiles = files) => {
  const { load, bins } = pack(n, allFiles);
  const seen = new Map();
  for (const f of bins.flat()) seen.set(f, (seen.get(f) || 0) + 1);
  const missing = allFiles.filter((f) => !seen.has(f));
  const dups = [...seen.entries()].filter(([, c]) => c > 1).map(([f]) => f);
  console.log(`Total specs: ${allFiles.length} across ${n} shards | missing=${missing.length} dups=${dups.length}`);
  for (let i = 0; i < n; i++) {
    console.log(`  shard ${i + 1}/${n}: ${String(bins[i].length).padStart(2)} files, ~${load[i]}s (${bins[i].slice(0, 3).join(', ')}${bins[i].length > 3 ? ', ...' : ''})`);
  }
  const total = load.reduce((a, b) => a + b, 0);
  console.log(`  total ~${total}s, longest ~${Math.max(...load)}s, longest/average ${(Math.max(...load) / (total / n)).toFixed(2)}`);
  if (missing.length || dups.length || bins.some((b) => !b.length)) {
    throw new Error(`Shard verification failed: missing=${missing} dups=${dups}`);
  }
};

// The file names of shard i of n, for the command line of Playwright.
export const shardFiles = (i, n, allFiles = files) => {
  const { bins } = pack(n, allFiles);
  if (!(Number.isInteger(i) && i >= 1 && i <= n) || !bins[i - 1].length) throw new Error(`Empty or invalid shard ${i}/${n}`);
  return bins[i - 1];
};

// Never under the 7 of today, never over 16: GitHub runs about 20 jobs at a time and the other checks need theirs.
export const recommendShards = (targetSec = 190, allFiles = files) => {
  if (!(targetSec > 0)) throw new Error(`Invalid target: ${targetSec}`);
  const total = allFiles.reduce((sum, f) => sum + secOf(f), 0);
  return Math.min(16, Math.max(7, Math.ceil(total / targetSec)));
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const [arg1, arg2] = process.argv.slice(2);
  if (arg1 === '--verify') verify(Number(arg2 || 7));
  else if (arg1 === '--recommend') console.log(recommendShards(arg2 === undefined ? undefined : Number(arg2)));
  else console.log(shardFiles(Number(arg1), Number(arg2)).join(' '));
}
