// Computes fast=true|false by comparing the LIVE deployed.json sha against HEAD (never github.event.before).
// A [fast] push that touches protected files still goes fast when its exact tree already passed pre-site.yml or pre-game.yml (see preTested).
// Supports dry testing with DRY_LIVE_SHA, DRY_TESTED_SHA, DRY_LIVE_VERIFIED, DRY_PRE_OK (true, false, site or game) and DRY_HEAD
// (plus optional MSG / GITHUB_EVENT_NAME). Every DRY_* variable is ignored on GitHub Actions.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { STAMPED, effectiveTestedSha, findNonGameFiles, findNonSiteFiles, isSha, stripStamps } from './scope.mjs';

const git = (...args) =>
  execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });

const isAncestor = (base, head) => {
  try {
    git('merge-base', '--is-ancestor', base, head);
    return true;
  } catch {
    return false;
  }
};

const showFile = (rev, file) => {
  try {
    return git('show', `${rev}:${file}`);
  } catch {
    return null;
  }
};

const changedFiles = (base, head) =>
  git('diff', '--name-only', '--no-renames', '-z', base, head)
    .split('\0')
    .filter(Boolean)
    .filter((file) => {
      if (!STAMPED.test(file)) return true;
      const before = showFile(base, file);
      const after = showFile(head, file);
      return before === null || after === null || stripStamps(before) !== stripStamps(after);
    });

const PROTECTED = [
  /^firestore\.(rules|indexes\.json)$/,
  /^\.github\//,
  /^scripts\//,
  /^firebase\.json$/,
  /^package\.json$/,
  /^playwright\.config\./,
  /^public\/v2\/sw\.js$/,
  /^public\/v2\/index\.html$/,
  /^public\/v2\/(model|account|remote|storage|shared|game-cloud|games-host|points|vault|photos|pack|fast-read)\.mjs$/,
  /^public\/v2\/games\/pokemon\/engine\/(state|cloud|migrate\w*)\.mjs$/,
  /^public\/v2\/games\/pokemon\/data\/regions\.json$/,
];

// Never skipped by a pre-test: rules, CI itself, hosting config and dependencies always take the full path.
const NEVER_PRE_FAST = [
  /^firestore\.(rules|indexes\.json)$/,
  /^\.github\//,
  /^scripts\//,
  /^firebase\.json$/,
  /^package\.json$/,
  /^playwright\.config\./,
];

const DAY = 24 * 60 * 60 * 1000;
const inCi = process.env.GITHUB_ACTIONS === 'true';
const short = (sha) => String(sha || 'none').slice(0, 7);
const withParents = (rev) => git('rev-list', '--parents', '-n', '1', rev).trim().split(/\s+/);

// True only when workflowFile passed on exactly this commit, from a push to a branch it accepts, within the last 24 hours.
const prePassed = async (preSha, workflowFile, branchOk, dryKind) => {
  const dry = inCi ? '' : process.env.DRY_PRE_OK;
  if (dry) return dry === 'true' || dry === dryKind;
  const token = process.env.GH_TOKEN;
  const repo = process.env.GITHUB_REPOSITORY;
  if (!token || !repo) throw new Error('GH_TOKEN or GITHUB_REPOSITORY missing');
  const res = await fetch(
    `https://api.github.com/repos/${repo}/actions/workflows/${workflowFile}/runs?head_sha=${preSha}&event=push&status=completed&per_page=10`,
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
  const data = await res.json();
  return (data?.workflow_runs || []).some((run) => {
    const age = Date.now() - Date.parse(run.updated_at);
    return (
      run.head_sha === preSha &&
      run.conclusion === 'success' &&
      run.event === 'push' &&
      typeof run.head_branch === 'string' &&
      branchOk(run.head_branch) &&
      age >= -5 * 60 * 1000 &&
      age <= DAY
    );
  });
};

// Pre-tested reuse. Returns { preSha, kind } when every condition holds, otherwise { why }.
const preTested = async (files, liveSha, testedSha, head) => {
  const never = files.filter((f) => NEVER_PRE_FAST.some((re) => re.test(f)));
  if (never.length) return { why: `never pre-fast: ${never.join(', ')}` };

  // head must be the release stamp on top of a merge of the pre-tested commit straight into the live commit.
  const stamp = withParents(head);
  if (stamp.length !== 2) return { why: 'head is not a single-parent release commit' };
  const merge = withParents(stamp[1]);
  if (merge.length !== 3) return { why: `${short(stamp[1])} is not a two-parent merge` };
  const [, baseMain, preSha] = merge;
  if (baseMain !== liveSha) return { why: `merge base ${short(baseMain)} is not live ${short(liveSha)}` };

  const drift = changedFiles(preSha, head);
  if (drift.length) return { why: `differs from pre-tested ${short(preSha)}: ${drift.slice(0, 5).join(', ')}` };

  const effTested = await effectiveTestedSha(liveSha, testedSha);
  if (!isSha(effTested)) return { why: 'no valid tested sha' };
  if (!isAncestor(effTested, head)) return { why: `tested sha ${short(effTested)} is not an ancestor` };

  // Each pre-test runs only its own side in full, so the whole untested difference must belong to that side.
  const siteOut = findNonSiteFiles(effTested, head).outside;
  const gameOut = findNonGameFiles(effTested, head).outside;
  if (!siteOut.length && gameOut.length) {
    const ok = await prePassed(preSha, 'pre-site.yml', (b) => b === 'pre/site' || b.startsWith('pre/site-'), 'site');
    return ok ? { preSha, kind: 'pre-site' } : { why: `no recent pre-site pass for ${short(preSha)}` };
  }
  if (!gameOut.length && siteOut.length) {
    const ok = await prePassed(preSha, 'pre-game.yml', (b) => b === 'pre/game' || b.startsWith('pre/pk-'), 'game');
    return ok ? { preSha, kind: 'pre-game' } : { why: `no recent pre-game pass for ${short(preSha)}` };
  }
  return { why: `not purely site or game since ${short(effTested)}` };
};

const eventName = process.env.GITHUB_EVENT_NAME || 'push';
const msg = process.env.MSG || '';
const head = (!inCi && process.env.DRY_HEAD) || 'HEAD';
let liveSha = (!inCi && process.env.DRY_LIVE_SHA) || '';
let testedSha = (!inCi && process.env.DRY_TESTED_SHA) || '';
let fast = false;
let reason = '';

if (eventName !== 'push') {
  reason = `event is ${eventName}`;
} else if (!msg.includes('[fast]')) {
  reason = 'commit message has no [fast]';
} else {
  if (!liveSha) {
    try {
      const res = await fetch(`https://daily-cards-8fe0b.web.app/v2/deployed.json?t=${Date.now()}`, {
        signal: AbortSignal.timeout(20000),
      });
      if (res.ok) {
        const data = await res.json();
        liveSha = isSha(data?.sha) ? data.sha : '';
        if (!testedSha) testedSha = isSha(data?.testedSha) ? data.testedSha : '';
      } else {
        reason = `deployed.json HTTP ${res.status}`;
      }
    } catch (err) {
      reason = `deployed.json fetch failed: ${err?.message || err}`;
    }
  }
  if (!liveSha) {
    if (!reason) reason = 'no live sha available';
  } else if (!isAncestor(liveSha, head)) {
    reason = `live sha ${liveSha.slice(0, 7)} is not an ancestor of ${head}`;
  } else {
    const files = changedFiles(liveSha, head);
    const blocked = files.filter((f) => PROTECTED.some((re) => re.test(f)));
    if (blocked.length) {
      reason = `protected files changed since live ${liveSha.slice(0, 7)}: ${blocked.join(', ')}`;
      let pre;
      try {
        pre = await preTested(files, liveSha, testedSha, head);
      } catch (err) {
        pre = { why: `check failed: ${err?.message || err}`.split('\n')[0] };
      }
      if (pre.preSha) {
        fast = true;
        reason = `pre-tested ${short(pre.preSha)} via ${pre.kind}`;
      } else {
        reason += `; pre-test not reusable (${pre.why})`;
      }
    } else {
      fast = true;
    }
  }
}

if (!fast && msg.includes('[fast]')) {
  console.log(`::notice::[fast] ignored: ${reason} — running full browser suite before deploy`);
} else {
  console.log(`fast=${fast}${reason ? ` (${reason})` : ''}`);
}

if (process.env.GITHUB_OUTPUT) {
  appendFileSync(process.env.GITHUB_OUTPUT, `fast=${fast}\n`);
}
