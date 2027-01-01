// Decides which browser suites must pass BEFORE a deploy, from what changed since the last fully tested release.
//   site -> all 8 site shards + 3 bridge shards of the game; the 7 full game shards run after the deploy (game_after)
//   game -> 1 bridge shard of the site + all game specs on 14 shards; the 8 full site shards run after it (site_after)
//   full -> 8 site shards + 7 game shards first (mixed changes, saves, CI, service worker logic, or any doubt)
// Supports dry testing with DRY_BASE, DRY_HEAD, DRY_FAST and DRY_LIVE_VERIFIED (plus optional GITHUB_EVENT_NAME).
// Every DRY_* variable is ignored on GitHub Actions.
// check-fast.mjs imports the helpers; nothing below them runs on import.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const git = (...args) =>
  execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });

const SITE = [
  /^public\/v2\/(?!sw\.|games?-|points\.|account\.|remote\.|storage\.|shared\.|fast-read\.)[a-z0-9-]+\.(mjs|css)$/,
  /^tests\/(browser\/v2\.spec|v2\.test)\.mjs$/,
  /^tests\/webkit\//,
  /\.md$/,
  /^dev\//,
];

const GAME = [/^public\/v2\/games\//, /^tests\/browser\/games-[a-z0-9-]+\.(?:spec\.mjs|mjs|json(?:\.gz)?)$/, /\.md$/];

// Files every release rewrites with its number, and their text without those stamps.
export const STAMPED = /^public\/v2\/(sw\.js|index\.html|style\.css|app\.mjs)$/;
export const stripStamps = (s) =>
  s
    .replace(/dc2-release-\d+-[\w-]+/g, 'R')
    .replace(/(style\.css|app\.mjs)\?v=\d+/g, '$1')
    .replace(/--dc-css-release:\d+/g, 'R')
    .replace(/\bRELEASE=\d+;/g, 'R;');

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

// Files changed between base and head, and those among them that are not purely the game's (release stamps do not count).
export function findNonGameFiles(base, head) {
  const files = git('diff', '--name-only', '--no-renames', '-z', base, head).split('\0').filter(Boolean);
  const outside = files.filter((f) => {
    if (!STAMPED.test(f)) return !GAME.some((re) => re.test(f));
    const before = show(base, f);
    const after = show(head, f);
    return before === null || after === null || stripStamps(before) !== stripStamps(after);
  });
  return { files, outside };
}

// [fast] and bridge deploys leave testedSha behind. Once the live commit's own run on main has finished with every job green,
// the live commit counts as tested. Anything short of that proof falls back to testedSha.
export async function effectiveTestedSha(liveSha, testedSha) {
  const inCi = process.env.GITHUB_ACTIONS === 'true';
  const fallback = isSha(testedSha) ? testedSha : '';
  if (!isSha(liveSha)) return fallback;
  if (liveSha === testedSha) return liveSha;
  if (!inCi && process.env.DRY_LIVE_VERIFIED) return process.env.DRY_LIVE_VERIFIED === 'true' ? liveSha : fallback;

  const token = process.env.GH_TOKEN;
  const repo = process.env.GITHUB_REPOSITORY;
  if (!token || !repo) return fallback;
  try {
    const res = await fetch(
      `https://api.github.com/repos/${repo}/actions/workflows/firebase-hosting-merge.yml/runs?head_sha=${liveSha}&event=push&status=completed&per_page=10`,
      {
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${token}`,
          'X-GitHub-Api-Version': '2022-11-28',
        },
        signal: AbortSignal.timeout(15000),
      },
    );
    if (!res.ok) return fallback;
    const data = await res.json();
    const passed = (data?.workflow_runs || []).some(
      (r) => r.head_sha === liveSha && r.conclusion === 'success' && r.event === 'push' && r.head_branch === 'main',
    );
    return passed ? liveSha : fallback;
  } catch {
    return fallback;
  }
}

const decide = async () => {
  const inCi = process.env.GITHUB_ACTIONS === 'true';
  const dry = (name) => (inCi ? undefined : process.env[name]);
  if ((dry('DRY_FAST') ?? process.env.FAST ?? 'false') === 'true') return ['full', 'fast push'];
  const eventName = process.env.GITHUB_EVENT_NAME || 'push';
  if (eventName !== 'push') return ['full', `event is ${eventName}`];

  const head = dry('DRY_HEAD') || 'HEAD';
  let base = dry('DRY_BASE') || '';
  if (!base) {
    const res = await fetch(`https://f-flash.web.app/v2/deployed.json?t=${Date.now()}`, {
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) return ['full', `deployed.json HTTP ${res.status}`];
    const live = await res.json();
    base = await effectiveTestedSha(live?.sha, live?.testedSha);
  }
  if (!isSha(base)) return ['full', 'no valid tested sha'];
  const since = base.slice(0, 7);
  try {
    git('merge-base', '--is-ancestor', base, head);
  } catch {
    return ['full', `tested sha ${since} is not an ancestor of ${head}`];
  }

  const site = findNonSiteFiles(base, head);
  const game = findNonGameFiles(base, head);
  if (!site.outside.length && !game.outside.length) return ['full', `no non-stamp changes since ${since}`];
  if (!site.outside.length) return ['site', `site-only since ${since} (${site.files.length} files)`];
  if (!game.outside.length) return ['game', `game-only since ${since} (${game.files.length} files)`];

  // Name the files that stand in the way of the closer of the two.
  const [kind, outside] = game.outside.length < site.outside.length ? ['game', game.outside] : ['site', site.outside];
  const more = outside.length > 5 ? ` +${outside.length - 5} more` : '';
  return ['full', `not purely site or game since ${since}: not ${kind}: ${outside.slice(0, 5).join(', ')}${more}`];
};

const PLANS = {
  site: { siteMode: 'full', siteTotal: 8, gameMode: 'bridge', gameTotal: 3 },
  game: { siteMode: 'bridge', siteTotal: 1, gameMode: 'game', gameTotal: 14 },
  full: { siteMode: 'full', siteTotal: 8, gameMode: 'full', gameTotal: 7 },
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  let scope = 'full';
  let reason = '';
  try {
    [scope, reason] = await decide();
  } catch (err) {
    reason = `scope check failed: ${err?.message || err}`.split('\n')[0];
  }

  const { siteMode, siteTotal, gameMode, gameTotal } = PLANS[scope];
  const shards = (total) => JSON.stringify(Array.from({ length: total }, (_, i) => i + 1));
  console.log(`scope=${scope} site=${siteMode} game=${gameMode} ${reason}`);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      `scope=${scope}\n` +
        `site_mode=${siteMode}\nsite_shards=${shards(siteTotal)}\nsite_total=${siteTotal}\n` +
        `game_mode=${gameMode}\ngame_shards=${shards(gameTotal)}\ngame_total=${gameTotal}\n`,
    );
  }
}
