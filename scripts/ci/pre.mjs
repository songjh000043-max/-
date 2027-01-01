// What check-fast.mjs, webkit-scope.mjs and region-scope.mjs need: which files really changed, and whether a pre-test passed on a commit.
// Nothing runs on import.
import { execFileSync } from 'node:child_process';
import { STAMPED, stripStamps } from './scope.mjs';

export const git = (...args) =>
  execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });

export const isAncestor = (base, head) => {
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

export const changedFiles = (base, head) =>
  git('diff', '--name-only', '--no-renames', '-z', base, head)
    .split('\0')
    .filter(Boolean)
    .filter((file) => {
      if (!STAMPED.test(file)) return true;
      const before = showFile(base, file);
      const after = showFile(head, file);
      return before === null || after === null || stripStamps(before) !== stripStamps(after);
    });

const DAY = 24 * 60 * 60 * 1000;
export const inCi = process.env.GITHUB_ACTIONS === 'true';
export const short = (sha) => String(sha || 'none').slice(0, 7);
export const withParents = (rev) => git('rev-list', '--parents', '-n', '1', rev).trim().split(/\s+/);

// True only when workflowFile passed on exactly this commit, from a push to a branch it accepts, within the last 24 hours.
// DRY_PRE_OK is true, false or the kind that passed: site, game, or region:<r>, which also answers for a pre-test of any region.
export const prePassed = async (preSha, workflowFile, branchOk, dryKind) => {
  const dry = inCi ? '' : process.env.DRY_PRE_OK;
  if (dry) return dry === 'true' || dry === dryKind || (dryKind === 'region' && dry.startsWith('region:'));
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

export const SITE_PRE = { file: 'pre-site.yml', ok: (b) => b === 'pre/site' || b.startsWith('pre/site-'), kind: 'site' };
export const GAME_PRE = { file: 'pre-game.yml', ok: (b) => b === 'pre/game' || b.startsWith('pre/pk-'), kind: 'game' };
// A region's pre-test runs only part of the game (region-scope.mjs), so it has a workflow and branches of its own and never counts as GAME_PRE.
export const REGION_PRE = { file: 'pre-region.yml', ok: (b) => /^pre\/rg-[a-z0-9-]+$/.test(b), kind: 'region' };
export const regionPreFor = (r) => ({ file: 'pre-region.yml', ok: (b) => b === `pre/rg-${r}`, kind: `region:${r}` });
