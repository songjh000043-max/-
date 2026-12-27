/**
 * Shared progress between devices through the optional site api `api.cloud` (REQUESTS.md, 2026-12-22):
 * `load()` → `{ rev, savedAt, data } | null`, `save(data, baseRev)` → `{ ok, rev } | { ok: false, conflict: true }`.
 * No DOM. The save on this device stays the working copy; the shared one is read on opening and written on
 * stage clears, on leaving and every few minutes. Without `api.cloud` every call does nothing.
 */

export const CLOUD_FORMAT = 1;
const PULL_GAP_MS = 60000;

/** Same content → same text, whatever order the keys were added in. */
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map((v) => canonical(v ?? null)).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).filter((k) => value[k] !== undefined).sort()
      .map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value ?? null);
}

/** What is shared: everything except developer mode, the speed switch (per device) and the save time. */
export function sharedPart(save) {
  const { updatedAt, devMode, devBackup, speedMode, ...rest } = JSON.parse(JSON.stringify(save));
  for (const rs of Object.values(rest.regions || {})) {
    delete rs.speedMode;
    delete rs.devMode;
    delete rs.devNoWild;
  }
  return rest;
}

export const hasProgress = (save) => Object.values(save?.regions || {}).some((rs) => rs?.started);

/**
 * `meta` = `{ rev, dirty }` kept on this device: the shared version it last matched, and whether it moved on since.
 * `prepare(save)` reads what the shared progress needs before anything is decided. `apply(save, swapped)` puts it on this device and calls
 * `swapped()` the moment it is in place: what is done after that, while it is still being saved, is new progress; `choose({ remote, savedAt })` → `'local' | 'remote' | null`
 * (null = later) is only asked when both devices moved on separately; `backup(which, save)` keeps the other one.
 * `settled()` = false while the save is half way through a battle's end: it is not sent then.
 * `fresh()` → false when the save on this device went on without this window: it neither sends nor takes anything then.
 */
export function createCloudSync({ cloud, getSave, normalize, readMeta, writeMeta, blocked, prepare = async () => {}, settled = () => true, fresh = async () => true, idle, apply, choose, backup, now = Date.now }) {
  const off = !cloud?.load || !cloud?.save;
  let meta = { rev: null, dirty: false };
  let baseline = '';
  let held = false;
  let leaving = false;
  let lastPull = 0;
  let round = 0; // `start` was called again: the save is another one, and what is still under way speaks of the old one
  let queue = Promise.resolve();

  const text = (save) => canonical(sharedPart(save));
  const setMeta = (rev, dirty) => {
    meta = { rev, dirty };
    baseline = dirty ? '' : text(getSave());
    return writeMeta(meta);
  };
  const enqueue = (job) => {
    queue = queue.then(job).catch(() => 'offline');
    return queue;
  };

  async function push() {
    const mine = round;
    const nothing = () => held || !meta.dirty || blocked() || !settled() || !hasProgress(getSave()) || mine !== round;
    if (nothing() || !(await fresh()) || nothing()) return 'idle';
    const sent = sharedPart(getSave());
    const res = await cloud.save(JSON.stringify({ format: CLOUD_FORMAT, save: sent }), meta.rev);
    if (mine !== round) return 'idle';
    if (res?.ok) {
      await setMeta(res.rev, canonical(sent) !== text(getSave()));
      return 'saved';
    }
    return res?.conflict ? pull() : 'offline';
  }

  async function pull() {
    const mine = round;
    if (held || blocked() || !(await fresh()) || blocked() || mine !== round) return 'idle';
    lastPull = now();
    const remote = await cloud.load();
    if (mine !== round || blocked()) return 'idle';
    if (!remote) {
      if (hasProgress(getSave())) await setMeta(null, true);
      return push();
    }
    if (remote.rev === meta.rev) return push();
    const body = JSON.parse(remote.data);
    if (body.format > CLOUD_FORMAT) {
      held = true; // written by a newer game version: never touch it from here
      return 'newer';
    }
    const theirs = normalize(body.save);
    await prepare(theirs);
    // Never swap the progress in the middle of a move.
    while (!leaving && mine === round && !idle()) await new Promise((resolve) => { setTimeout(resolve, 200); });
    if (leaving || mine !== round || blocked()) return 'idle';
    if (text(theirs) === text(normalize(getSave()))) {
      await setMeta(remote.rev, false);
      return 'same';
    }
    let pick = 'remote';
    if (meta.dirty) {
      pick = await choose({ remote: theirs, savedAt: remote.savedAt });
      if (!pick) {
        held = true;
        return 'later';
      }
      await backup(pick === 'remote' ? 'local' : 'remote', pick === 'remote' ? getSave() : theirs);
    }
    if (pick === 'local') {
      await setMeta(remote.rev, true);
      return push();
    }
    let mark = null;
    await apply(theirs, () => { mark = text(getSave()); });
    await setMeta(remote.rev, mark !== null && text(getSave()) !== mark);
    return 'loaded';
  }

  return {
    /** First look at the shared progress, and again for a save read anew from this device; the caller may stop waiting for it (offline). */
    async start() {
      if (off) return 'off';
      round += 1;
      meta = { rev: null, dirty: false };
      baseline = '';
      const opened = text(getSave());
      const saved = await readMeta();
      meta = saved ? { rev: saved.rev ?? null, dirty: saved.dirty === true } : { rev: null, dirty: hasProgress(getSave()) };
      if (!meta.dirty) {
        baseline = opened;
        this.changed(); // played on while the note was read
      }
      return enqueue(pull);
    },
    /** After each save on this device. Only the first change since the last match costs a comparison. */
    changed() {
      if (off || meta.dirty || blocked() || !baseline || text(getSave()) === baseline) return;
      meta = { ...meta, dirty: true };
      writeMeta(meta);
    },
    flush: () => (off ? Promise.resolve('off') : enqueue(push)),
    /** Coming back to the game: look for progress made elsewhere, at most once a minute. */
    refresh() {
      if (off || now() - lastPull < PULL_GAP_MS) return Promise.resolve('off');
      return enqueue(pull);
    },
    /** Leaving: send what is left, take nothing in any more. */
    close() {
      leaving = true;
      return this.flush();
    },
  };
}
