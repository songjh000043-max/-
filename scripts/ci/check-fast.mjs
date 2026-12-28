// Computes fast=true|false by comparing the LIVE deployed.json sha against HEAD (never github.event.before).
// A [fast] push that touches protected files still goes fast when its exact tree already passed pre-site.yml or pre-game.yml (see preTested).
// Supports dry testing with DRY_LIVE_SHA, DRY_TESTED_SHA, DRY_LIVE_VERIFIED, DRY_PRE_OK (true, false, site or game) and DRY_HEAD
// (plus optional MSG / GITHUB_EVENT_NAME). Every DRY_* variable is ignored on GitHub Actions.
import { appendFileSync } from 'node:fs';
import { GAME_PRE, SITE_PRE, changedFiles, inCi, isAncestor, prePassed, short, withParents } from './pre.mjs';
import { effectiveTestedSha, findNonGameFiles, findNonSiteFiles, isSha } from './scope.mjs';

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
    const ok = await prePassed(preSha, SITE_PRE.file, SITE_PRE.ok, SITE_PRE.kind);
    return ok ? { preSha, kind: 'pre-site' } : { why: `no recent pre-site pass for ${short(preSha)}` };
  }
  if (!gameOut.length && siteOut.length) {
    const ok = await prePassed(preSha, GAME_PRE.file, GAME_PRE.ok, GAME_PRE.kind);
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
      const res = await fetch(`https://f-flash.web.app/v2/deployed.json?t=${Date.now()}`, {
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
