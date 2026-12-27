// Computes fast=true|false by comparing the LIVE deployed.json sha against HEAD (never github.event.before).
// Supports dry testing with DRY_LIVE_SHA and DRY_HEAD (plus optional MSG / GITHUB_EVENT_NAME).
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';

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

const STAMPED = /^public\/v2\/(sw\.js|index\.html|style\.css|app\.mjs)$/;
const stripStamps = (s) =>
  s
    .replace(/dc2-release-\d+-[\w-]+/g, 'R')
    .replace(/(style\.css|app\.mjs)\?v=\d+/g, '$1')
    .replace(/--dc-css-release:\d+/g, 'R')
    .replace(/RELEASE=\d+;/g, 'R;');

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

const eventName = process.env.GITHUB_EVENT_NAME || 'push';
const msg = process.env.MSG || '';
const head = process.env.DRY_HEAD || 'HEAD';
let liveSha = process.env.DRY_LIVE_SHA || '';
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
        liveSha = typeof data?.sha === 'string' ? data.sha : '';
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
