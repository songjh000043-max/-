// Decides how a push to main goes out, by comparing the LIVE deployed.json sha against HEAD (never github.event.before). Outputs:
//   fast       true: hosting goes out at once and the browser suites run beside it. false: they run first.
//   pre_kind   the pre-test that already passed on exactly this tree: pre-site, pre-game, pre-region or none.
//   skip_game  true: pre-game.yml ran every game spec on this tree, so the 7 game shards beside the deploy are left out (see skipGame).
// A [fast] push that touches protected files still goes fast when its exact tree already passed pre-site.yml or pre-game.yml (see preTested).
// A push marked [region:<r>] goes fast only when pre-region.yml passed on it and nothing but that region changed (see preTestedRegion).
// Supports dry testing with DRY_LIVE_SHA, DRY_TESTED_SHA, DRY_LIVE_VERIFIED, DRY_PRE_OK (true, false, site, game or region:<r>) and DRY_HEAD
// (plus optional MSG / GITHUB_EVENT_NAME). Every DRY_* variable is ignored on GitHub Actions.
import { appendFileSync } from 'node:fs';
import { GAME_PRE, SITE_PRE, changedFiles, inCi, isAncestor, prePassed, regionPreFor, short, withParents } from './pre.mjs';
import { classifyRegionScope } from './region-scope.mjs';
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

// Saves, sync and what decides how they are read. A release that changed any of these runs the whole game once more beside the deploy.
const NEVER_SKIP_GAME = [
  /^public\/v2\/games\/pokemon\/engine\/(state|cloud|migrate\w*)\.mjs$/,
  /^public\/v2\/games\/pokemon\/data\/regions\.json$/,
  /^public\/v2\/sw\.js$/,
  /^public\/v2\/index\.html$/,
  /^public\/v2\/(game-cloud|games-host|points)\.mjs$/,
  /^firestore\.(rules|indexes\.json)$/,
];

// head must be the release stamp on top of a merge of the pre-tested commit straight into the live commit, and its tree must be that
// commit's. Returns { preSha } or { why }.
const releaseOf = (liveSha, head) => {
  const stamp = withParents(head);
  if (stamp.length !== 2) return { why: 'head is not a single-parent release commit' };
  const merge = withParents(stamp[1]);
  if (merge.length !== 3) return { why: `${short(stamp[1])} is not a two-parent merge` };
  const [, baseMain, preSha] = merge;
  if (baseMain !== liveSha) return { why: `merge base ${short(baseMain)} is not live ${short(liveSha)}` };

  const drift = changedFiles(preSha, head);
  if (drift.length) return { why: `differs from pre-tested ${short(preSha)}: ${drift.slice(0, 5).join(', ')}` };
  return { preSha };
};

// Pre-tested reuse. Returns { preSha, kind, effTested } when every condition holds, otherwise { why }.
const preTested = async (files, liveSha, testedSha, head) => {
  const never = files.filter((f) => NEVER_PRE_FAST.some((re) => re.test(f)));
  if (never.length) return { why: `never pre-fast: ${never.join(', ')}` };

  const { preSha, why } = releaseOf(liveSha, head);
  if (!preSha) return { why };

  const effTested = await effectiveTestedSha(liveSha, testedSha);
  if (!isSha(effTested)) return { why: 'no valid tested sha' };
  if (!isAncestor(effTested, head)) return { why: `tested sha ${short(effTested)} is not an ancestor` };

  // Each pre-test runs only its own side in full, so the whole untested difference must belong to that side.
  const siteOut = findNonSiteFiles(effTested, head).outside;
  const gameOut = findNonGameFiles(effTested, head).outside;
  if (!siteOut.length && gameOut.length) {
    const ok = await prePassed(preSha, SITE_PRE.file, SITE_PRE.ok, SITE_PRE.kind);
    return ok ? { preSha, kind: 'pre-site', effTested } : { why: `no recent pre-site pass for ${short(preSha)}` };
  }
  if (!gameOut.length && siteOut.length) {
    const ok = await prePassed(preSha, GAME_PRE.file, GAME_PRE.ok, GAME_PRE.kind);
    return ok ? { preSha, kind: 'pre-game', effTested } : { why: `no recent pre-game pass for ${short(preSha)}` };
  }
  return { why: `not purely site or game since ${short(effTested)}` };
};

// The same for one region. pre-region.yml runs only that region's specs and a few shared ones, so
// - the live commit itself must be fully tested: a part-tested release never goes on top of another one;
// - everything since then must be that region's own.
// The full suites still run beside the deploy (skip_game stays false), which is what lets this commit count as tested afterwards.
const preTestedRegion = async (region, liveSha, testedSha, head) => {
  const { preSha, why } = releaseOf(liveSha, head);
  if (!preSha) return { why };

  const effTested = await effectiveTestedSha(liveSha, testedSha);
  if (effTested !== liveSha) return { why: `live ${short(liveSha)} is not fully tested yet (tested ${short(effTested)})` };

  const files = changedFiles(effTested, head);
  const blocked = files.filter((f) => PROTECTED.some((re) => re.test(f)));
  if (blocked.length) return { why: `protected files changed: ${blocked.join(', ')}` };
  const scope = classifyRegionScope(files);
  if (scope.region !== region) return { why: scope.region ? `the change is ${scope.region}'s` : scope.why };

  const pre = regionPreFor(region);
  const ok = await prePassed(preSha, pre.file, pre.ok, pre.kind);
  return ok ? { preSha, kind: 'pre-region', effTested } : { why: `no recent pre-region pass of ${region} for ${short(preSha)}` };
};

// The region a message asks for. Anything that looks like the mark but is not exactly one [region:<r>] is refused, never read as a plain [fast].
const regionMark = (text) => {
  const marks = text.match(/[\[［]\s*region[^\]］\n]*[\]］]?/gi) || [];
  if (!marks.length) return null;
  const names = new Set(marks.map((m) => /^\[region:([a-z0-9-]+)\]$/.exec(m)?.[1]));
  const [region] = names;
  return names.size === 1 && region ? { region } : { why: `unclear region mark: ${marks.join(' ')}` };
};

// Only for a pass of pre-game.yml, which runs every game spec. A pre-region or pre-site pass never leaves the game shards out.
const skipGame = (pre, head) =>
  pre.kind === 'pre-game' &&
  !changedFiles(pre.preSha, head).length &&
  !changedFiles(pre.effTested, head).some((f) => NEVER_SKIP_GAME.some((re) => re.test(f)));

const eventName = process.env.GITHUB_EVENT_NAME || 'push';
const msg = process.env.MSG || '';
const head = (!inCi && process.env.DRY_HEAD) || 'HEAD';
let liveSha = (!inCi && process.env.DRY_LIVE_SHA) || '';
let testedSha = (!inCi && process.env.DRY_TESTED_SHA) || '';
let fast = false;
let preKind = 'none';
let skip = false;
let reason = '';
let notReused = '';

// Any doubt reads as "not pre-tested".
const attempt = async (check) => {
  try {
    return await check();
  } catch (err) {
    return { why: `check failed: ${err?.message || err}`.split('\n')[0] };
  }
};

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
    const mark = regionMark(msg);
    const files = changedFiles(liveSha, head);
    const blocked = files.filter((f) => PROTECTED.some((re) => re.test(f)));
    let pre;
    if (mark) {
      pre = mark.region ? await attempt(() => preTestedRegion(mark.region, liveSha, testedSha, head)) : mark;
      fast = !!pre.preSha;
      if (!fast) reason = `region pre-test not reusable (${pre.why})`;
    } else {
      pre = await attempt(() => preTested(files, liveSha, testedSha, head));
      fast = !blocked.length || !!pre.preSha;
      if (!fast) reason = `protected files changed since live ${liveSha.slice(0, 7)}: ${blocked.join(', ')}; pre-test not reusable (${pre.why})`;
    }
    notReused = pre.why || '';
    if (pre.preSha) {
      preKind = pre.kind;
      skip = (await attempt(() => skipGame(pre, head))) === true;
      reason = `pre-tested ${short(pre.preSha)} via ${pre.kind}`;
    }
  }
}

if (!fast && msg.includes('[fast]')) {
  console.log(`::notice::[fast] ignored: ${reason} — running full browser suite before deploy`);
} else {
  console.log(`fast=${fast}${reason ? ` (${reason})` : ''}`);
}
if (fast && notReused) console.log(`pre-test not reused: ${notReused}`);
console.log(`pre_kind=${preKind} skip_game=${skip}`);

if (process.env.GITHUB_OUTPUT) {
  appendFileSync(process.env.GITHUB_OUTPUT, `fast=${fast}\npre_kind=${preKind}\nskip_game=${skip}\n`);
}
