// Decides which Safari checks a push needs. core: always, unless exactly this code already passed them in its pre-test.
// deep: only when the site's code for text, animation, touch, sound, saving or offline use changed since what is live. Any doubt runs both.
// With MAC_WORKFLOW (webkit-macos.yml, after a deploy) only deep counts, and it compares with the last push that passed that workflow.
// Prints and outputs core=true|false, deep=true|false.
// Dry testing: DRY_LIVE_SHA, DRY_HEAD, DRY_PRE_OK, DRY_BASE_SHA (ignored on GitHub Actions).
import { appendFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { GAME_PRE, SITE_PRE, changedFiles, git, inCi, isAncestor, prePassed, short, withParents } from './pre.mjs';
import { isSha } from './scope.mjs';

// Files that are such code as a whole.
const WHOLE = [
  /^public\/(v2\/)?sw\.js$/,
  /^public\/v2\/(storage|account|remote|fast-read|photos|pack|vault|seat|drag|drag-select|back)\.mjs$/,
  /^tests\/webkit\//,
  /^\.github\/workflows\/webkit(-macos)?\.yml$/,
  /^scripts\/ci\/(webkit-scope|pre)\.mjs$/,
  /^package\.json$/,
];
// Words in the changed part of any other site file. One word is enough.
const WORDS = {
  text: /^(font|fonts|font-(size|family|weight|face|feature-settings)|fontSize|line-height|lineHeight|letter-spacing|white-space|whiteSpace|word-break|overflow-wrap|text-(overflow|wrap|align|size-adjust)|line-clamp|-webkit-line-clamp|webkitLineClamp|getClientRects|measureText|scrollWidth|FontFace)$/,
  animation: /^(animation|animation-[a-z-]+|transition|transition-[a-z-]+|keyframes|transform|will-change|animate|getAnimations|requestAnimationFrame|cubic-bezier|content-visibility|contentVisibility|startViewTransition)$/,
  touch: /^(touch[a-z]*|pointer(down|up|move|cancel|leave)|(set|release|has)PointerCapture|touch-action|user-select|-webkit-user-select|-webkit-touch-callout|overscroll-behavior|contextmenu|swipe\w*|hold-press|hover)$/i,
  sound: /^(audio|Audio|AudioContext|video|autoplay|muted|volume|currentTime|playsinline|av-[a-z-]+)$/,
  saving: /^(indexedDB|IDB\w+|localStorage|sessionStorage|QuotaExceededError|transaction|objectStore|persist|navigator\.storage)$/,
  offline: /^(serviceWorker|caches|CacheStorage|onLine|offline|online)$/,
};
const SITE_CODE = /^public\/.*\.(mjs|js|css|html)$/;
// Not the site's own code. The game has its own browser tests; its bridge, public/v2/games-host.mjs, is the site's.
const DATA = /^public\/(v2\/vendor\/|v2\/games\/)/;

// The words a word-diff added or took away.
export const changedWords = (diff) =>
  diff
    .split('\n')
    .filter((l) => /^[+-](?![+-]{2} )/.test(l))
    .flatMap((l) => l.slice(1).match(/-?[A-Za-z_][\w-]*/g) || []);

export const deepReason = (files, wordsOf) => {
  for (const f of files) {
    if (WHOLE.some((re) => re.test(f))) return f;
    if (!SITE_CODE.test(f) || DATA.test(f)) continue;
    const words = new Set(wordsOf(f));
    for (const [kind, re] of Object.entries(WORDS)) for (const w of words) if (re.test(w)) return `${kind}: "${w}" in ${f}`;
  }
  return '';
};

const reasonBetween = (base, head, files) =>
  deepReason(files, (f) =>
    changedWords(git('diff', '--no-renames', '--unified=0', '--word-diff=porcelain', '--word-diff-regex=-?[A-Za-z_][A-Za-z0-9_-]*|[^[:space:]]', base, head, '--', f)),
  );

// The commit of the last push to main that passed this workflow, other than headSha.
// '' when runs exist but none of them passed (the checks must run), null when the workflow has never finished a run.
const lastMacPass = async (workflowFile, headSha) => {
  const token = process.env.GH_TOKEN;
  const repo = process.env.GITHUB_REPOSITORY;
  if (!token || !repo) throw new Error('GH_TOKEN or GITHUB_REPOSITORY missing');
  const res = await fetch(
    `https://api.github.com/repos/${repo}/actions/workflows/${encodeURIComponent(workflowFile)}/runs?branch=main&event=push&status=completed&per_page=10`,
    {
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
      },
      signal: AbortSignal.timeout(20000),
    },
  );
  if (!res.ok) throw new Error(`${workflowFile} runs HTTP ${res.status}`);
  const runs = (await res.json())?.workflow_runs || [];
  return runs.find((run) => run.conclusion === 'success' && isSha(run.head_sha) && run.head_sha !== headSha)?.head_sha || (runs.length ? '' : null);
};

const decideMac = async (workflowFile) => {
  if ((process.env.GITHUB_EVENT_NAME || 'push') !== 'push') return { core: false, deep: true, why: 'not a push' };
  const head = (!inCi && process.env.DRY_HEAD) || 'HEAD';
  let base = (!inCi && process.env.DRY_BASE_SHA) || '';
  if (!base) {
    base = await lastMacPass(workflowFile, git('rev-parse', head).trim());
    if (base === null) {
      try {
        base = git('rev-parse', `${head}~1`).trim();
      } catch {
        // no parent: stays unknown, so the checks run
      }
    }
  }
  if (!isSha(base) || !isAncestor(base, head)) return { core: false, deep: true, why: 'no valid prior macOS pass base' };
  const files = changedFiles(base, head);
  const why = reasonBetween(base, head, files);
  return { core: false, deep: !!why, why: why || `no such code among ${files.length} changed files since ${short(base)}` };
};

const decide = async () => {
  if (process.env.MAC_WORKFLOW) return decideMac(process.env.MAC_WORKFLOW);
  if ((process.env.GITHUB_EVENT_NAME || 'push') !== 'push') return { core: true, deep: true, why: 'not a push' };
  const head = (!inCi && process.env.DRY_HEAD) || 'HEAD';
  let live = (!inCi && process.env.DRY_LIVE_SHA) || '';
  if (!live) {
    const res = await fetch(`https://f-flash.web.app/v2/deployed.json?t=${Date.now()}`, { signal: AbortSignal.timeout(20000) });
    live = res.ok ? (await res.json())?.sha : '';
  }
  if (!isSha(live) || !isAncestor(live, head)) return { core: true, deep: true, why: 'the live release is not known here' };

  // On main: a release stamp on top of a merge of a pre-tested commit whose code is this code. Its pre-test ran these same checks.
  if (process.env.REUSE === 'true') {
    const stamp = withParents(head);
    const merge = stamp.length === 2 ? withParents(stamp[1]) : [];
    if (merge.length === 3 && !changedFiles(merge[2], head).length)
      for (const p of [SITE_PRE, GAME_PRE])
        if (await prePassed(merge[2], p.file, p.ok, p.kind)) return { core: false, deep: false, why: `already passed as ${short(merge[2])} (${p.file})` };
  }
  const files = changedFiles(live, head);
  const why = reasonBetween(live, head, files);
  return { core: true, deep: !!why, why: why || `no such code among ${files.length} changed files since ${short(live)}` };
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  let r;
  try {
    r = await decide();
  } catch (err) {
    r = { core: true, deep: true, why: `check failed: ${err?.message || err}`.split('\n')[0] };
  }
  console.log(`::notice::Safari checks: core=${r.core} deep=${r.deep} (${r.why})`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `core=${r.core}\ndeep=${r.deep}\n`);
}
