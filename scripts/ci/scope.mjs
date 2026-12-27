// Decides how much of the game suite must pass BEFORE a deploy.
//   full   -> all 7 game shards first (anything that could touch the game, CI, saves or the service worker logic)
//   bridge -> only the 3 specs where site and game meet; the 7 full shards run after the deploy (game_after)
// Compares the last fully tested release (LIVE deployed.json testedSha) against HEAD. Any doubt means full.
// Supports dry testing with DRY_BASE, DRY_HEAD and DRY_FAST (plus optional GITHUB_EVENT_NAME).
// check-fast.mjs imports isSha and findNonSiteFiles; nothing below the helpers runs on import.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const git = (...args) =>
  execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });

const SITE = [
  /^public\/v2\/(?!sw\.|games?-|points\.|account\.|remote\.|storage\.|shared\.|fast-read\.)[a-z0-9-]+\.(mjs|css)$/,
  /^tests\/(browser\/v2\.spec|v2\.test)\.mjs$/,
  /\.md$/,
  /^dev\//,
];

const SW = 'public/v2/sw.js';
const INDEX = 'public/v2/index.html';

// What is left of a file once the parts every site release changes are taken out.
const plain = (f, s) =>
  f === SW
    ? s
        .replace(/dc2-release-\d+-[\w-]+/g, 'R')
        // Only a plain list of quoted paths, on one line or several; anything else in it stays and counts as a change.
        .replace(/\bAPP\s*=\s*\[\s*(?:'[^'\\\n]*'[\s,]*|"[^"\\\n]*"[\s,]*)*\]/, (m) =>
          'APP=[' +
          (m.match(/'[^']*'|"[^"]*"/g) || [])
            .map((q) => q.slice(1, -1))
            .filter((p) => !/^\.\/(?!games?-|points\.)[a-z0-9-]+\.(mjs|css)$/.test(p))
            .join(',') +
          ']')
    : s
        .replace(/\?v=\d+/g, '')
        .replace(/<link rel="modulepreload" href="\.\/[a-z0-9-]+\.mjs">[ \t]*\n?/g, '');

const show = (rev, file) => {
  try {
    return git('show', `${rev}:${file}`);
  } catch {
    return null;
  }
};

export const isSha = (s) => typeof s === 'string' && /^[0-9a-f]{40}$/.test(s);

// Files changed between base and head, and those among them that are not purely the site's.
export function findNonSiteFiles(base, head) {
  const files = git('diff', '--name-only', '--no-renames', '-z', base, head).split('\0').filter(Boolean);
  const outside = files.filter((f) => {
    if (f !== SW && f !== INDEX) return !SITE.some((re) => re.test(f));
    const before = show(base, f);
    const after = show(head, f);
    return before === null || after === null || plain(f, before) !== plain(f, after);
  });
  return { files, outside };
}

const decide = async () => {
  if ((process.env.DRY_FAST ?? process.env.FAST ?? 'false') === 'true') return ['full', 'fast push'];
  const eventName = process.env.GITHUB_EVENT_NAME || 'push';
  const head = process.env.DRY_HEAD || 'HEAD';
  if (eventName !== 'push') return ['full', `event is ${eventName}`];

  let base = process.env.DRY_BASE || '';
  if (!base) {
    const res = await fetch(`https://daily-cards-8fe0b.web.app/v2/deployed.json?t=${Date.now()}`, {
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) return ['full', `deployed.json HTTP ${res.status}`];
    base = (await res.json())?.testedSha;
  }
  if (!isSha(base)) return ['full', 'no valid tested sha'];
  try {
    git('merge-base', '--is-ancestor', base, head);
  } catch {
    return ['full', `tested sha ${base.slice(0, 7)} is not an ancestor of ${head}`];
  }

  const { files, outside } = findNonSiteFiles(base, head);
  if (outside.length) {
    const more = outside.length > 5 ? ` +${outside.length - 5} more` : '';
    return ['full', `not site-only since ${base.slice(0, 7)}: ${outside.slice(0, 5).join(', ')}${more}`];
  }
  return ['bridge', `site-only since ${base.slice(0, 7)} (${files.length} files)`];
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  let mode = 'full';
  let reason = '';
  try {
    [mode, reason] = await decide();
  } catch (err) {
    reason = `scope check failed: ${err?.message || err}`.split('\n')[0];
  }

  const total = mode === 'bridge' ? 3 : 7;
  const shards = JSON.stringify(Array.from({ length: total }, (_, i) => i + 1));
  console.log(`game=${mode} ${reason}`);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `mode=${mode}\nshards=${shards}\ntotal=${total}\n`);
  }
}
