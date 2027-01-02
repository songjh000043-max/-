/**
 * The save lives on the server and nowhere else (사용자 2026-12-27): one per account, only the newest. The optional site api is `api.cloud`
 * (BRIDGE.md): `load()` → `{ rev, savedAt, data } | null`, `save(data, baseRev)` → `{ ok, rev } | { ok: false, conflict: true }`.
 * No DOM. What is played is kept in memory and sent a moment later; while the server cannot be reached it waits here and goes up as a whole
 * as soon as it can. A save only ever replaces the version it was based on: two windows at once find out, and one of them is chosen.
 */

/** 1 = `{ save }` as it is (before 2026-12-27). 2 = `{ session, z }`: the save packed, and who wrote it. */
export const CLOUD_FORMAT = 2;
/** So long after its last save a window that did not say goodbye still counts as playing. */
export const ACTIVE_MS = 3 * 60 * 1000;
const PULL_GAP_MS = 60000;
/**
 * From one save to the next. The free writes of the server are shared with the study data, so a turn does not cost one each; `points`: with
 * so many study points spent since the last one it does not wait. A page that is closed can send nothing any more.
 */
const GAPS = Object.freeze({ soon: 1500, calm: 10000, battle: 20000, points: 3, slow: 8000, retry: [3000, 6000, 12000, 30000, 60000], refused: 300000 });

export const hasProgress = (save) => Object.values(save?.regions || {}).some((rs) => rs?.started);

/** What goes to the server: everything except developer mode, whose progress is only there to look around. Shares its parts with `save`. */
export function sharedPart(save) {
  const { updatedAt, devMode, devBackup, ...rest } = save;
  rest.regions = Object.fromEntries(Object.entries(rest.regions || {}).map(([id, rs]) => {
    if (!rs || typeof rs !== 'object') return [id, rs];
    const { devMode: on, devNoWild, ...own } = rs;
    return [id, own];
  }));
  return rest;
}

/** Same content → same text, whatever order the keys were added in. */
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map((v) => canonical(v ?? null)).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).filter((k) => value[k] !== undefined).sort()
      .map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value ?? null);
}
export const sameProgress = (a, b) => canonical(sharedPart(a)) === canonical(sharedPart(b));

const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
const toBase64 = (bytes) => {
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
};
const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

/** The save is copied before anything is waited for: what is played meanwhile is not half in it. */
export async function packSave(save, session) {
  const body = sharedPart(save);
  if (typeof CompressionStream === 'undefined') return JSON.stringify({ format: CLOUD_FORMAT, session, save: body });
  return JSON.stringify({ format: CLOUD_FORMAT, session, z: toBase64(await through(new TextEncoder().encode(JSON.stringify(body)), new CompressionStream('gzip'))) });
}

/** `{ save, session }` of what `cloud.load()` gave. Rejects for what this version cannot read; that is never taken for `no save`. */
export async function unpackSave(data) {
  const body = JSON.parse(data);
  if (!(body?.format <= CLOUD_FORMAT)) throw Object.assign(new Error('더 새로운 버전에서 저장한 모험이에요.'), { name: 'NewerSaveError' });
  if (body.z === undefined) {
    if (!body.save || typeof body.save !== 'object') throw new Error('저장된 모험을 읽지 못했어요.');
    return { save: body.save, session: body.session || null };
  }
  if (typeof DecompressionStream === 'undefined') throw Object.assign(new Error('이 브라우저는 저장된 모험을 읽지 못해요.'), { name: 'OldBrowserError' });
  return { save: JSON.parse(new TextDecoder().decode(await through(fromBase64(body.z), new DecompressionStream('gzip')))), session: body.session || null };
}

/** `{ rev, savedAt, save, session }`, or null when this account never saved. */
export async function readServer(cloud) {
  const got = await cloud.load();
  return got ? { rev: got.rev, savedAt: got.savedAt, ...(await unpackSave(got.data)) } : null;
}

/**
 * Is another window playing on this save right now? `alone`: no other window of this device has the game open (true / false, null = the
 * browser cannot tell). A window that was closed cannot say goodbye any more, so what this device wrote last is only another window's when
 * one is still there. Without knowing, a page of the same tab (it was reloaded) is taken for this one.
 */
export function playedElsewhere(remote, session, alone = null, at = Date.now()) {
  if (!remote?.session?.open || Math.abs(at - (Number(remote.savedAt) || 0)) >= ACTIVE_MS) return false;
  if (alone !== null && remote.session.device && remote.session.device === session.device) return !alone;
  return remote.session.tab !== session.tab;
}

/**
 * Which adventure an opening game goes on with. `own` / `guest` = progress that is only on this device: from before the saves moved to the
 * server, or played without an account. `own.note` = `{ rev, dirty }`, the server version it last matched and whether it went on since.
 * Returns the candidates that are left, newest knowledge first: none = a new game, one = that one, more = the player chooses.
 */
export function startCandidates({ remote = null, own = null, guest = null }) {
  const list = hasProgress(remote?.save) ? [{ id: 'server', save: remote.save, at: remote.savedAt }] : [];
  const isNew = (kept) => hasProgress(kept?.save) && !list.some((c) => sameProgress(c.save, kept.save));
  // The same adventure, further on: also when `further on` is that everything was begun anew.
  if (remote && own?.note?.dirty && own.note.rev === remote.rev) {
    list.length = 0;
    if (!hasProgress(own.save)) list.push({ id: 'own', save: own.save, at: own.save.updatedAt });
  }
  if (isNew(own) && !(remote && own.note && !own.note.dirty)) {
    list.push({ id: 'own', save: own.save, at: own.save.updatedAt });
  }
  if (isNew(guest)) list.push({ id: 'guest', save: guest.save, at: guest.save.updatedAt });
  return list.length > 1 ? list.filter((c) => hasProgress(c.save)) : list;
}

/**
 * Keeps the server in step with the game. `session` = `{ id, … }` of this window; `ours(session)`: an earlier game of this same page, whose
 * last write may arrive late. `spentOf(save)` = the study points spent on it so far.
 * `getSave()` = the save as it was last kept, whole; `blocked()` = nothing may be sent (developer mode); `inBattle()`.
 * `onStatus('saved' | 'saving' | 'offline' | 'elsewhere')`; `onElsewhere(remote)` = another window saved: nothing more is sent from here
 * until `takeOver(rev)` or `begin(…)`.
 */
export function createServerSave({
  cloud, session, getSave, blocked = () => false, inBattle = () => false, ours = () => false, spentOf = () => 0,
  onStatus = () => {}, onElsewhere = () => {}, onSaved = () => {}, now = () => Date.now(), gaps = {},
}) {
  const off = !cloud?.load || !cloud?.save;
  const gap = { ...GAPS, ...gaps };
  let rev = null;
  let dirty = false;
  let changes = 0; // counts up with every change; a save carries the count it was taken at
  let status = 'saved';
  let refused = false; // the server answers, but takes nothing (its limit for the day, a save too large, no right to it)
  let elsewhere = false;
  let wantClose = false;
  let open = false; // the server thinks this window is playing
  let lastAt = -Infinity;
  let lastLook = now();
  let failures = 0;
  let sentSpent = 0;
  let timer = null;
  let due = Infinity;
  let running = null;
  let more = false; // somebody asked for a save while one was on its way: that one may have left without the latest
  let ended = false;
  let halted = false;

  const setStatus = (next) => {
    if (status === next) return;
    status = next;
    onStatus(next);
  };
  const stopTimer = () => {
    clearTimeout(timer);
    timer = null;
    due = Infinity;
  };
  const sendIn = (ms) => {
    const at = now() + ms;
    if (timer && due <= at) return;
    stopTimer();
    due = at;
    timer = setTimeout(() => {
      stopTimer();
      flush();
    }, ms);
  };
  /** The clock of the device may be set back meanwhile: never longer than the gap itself. */
  const schedule = () => {
    const wait = inBattle() ? gap.battle : gap.calm;
    const urgent = spentOf(getSave()) - sentSpent >= gap.points;
    sendIn(urgent ? 0 : Math.max(gap.soon, Math.min(wait, lastAt + wait - now())));
  };

  function failed(err) {
    if (halted) return 'offline';
    if (err?.name === 'NewerSaveError') console.warn('pokemon save', err);
    failures += 1;
    refused = err instanceof RangeError || /permission-denied|resource-exhausted/.test(err?.code || '');
    setStatus('offline');
    stopTimer();
    if (!ended || failures <= gap.retry.length) sendIn(refused ? gap.refused : gap.retry[Math.min(failures, gap.retry.length) - 1]);
    return 'offline';
  }

  async function once() {
    if (halted) return 'idle';
    if (elsewhere) return 'elsewhere';
    if (blocked()) return 'idle';
    const bye = wantClose;
    const news = dirty || (bye && open && now() - lastAt < ACTIVE_MS);
    if (!news || (rev === null && !hasProgress(getSave()) && !getSave()?.currentRegion)) {
      wantClose = false;
      if (!dirty) { // a goodbye that never arrived is not worth another try
        failures = 0;
        setStatus('saved');
      }
      return 'idle';
    }
    wantClose = false;
    const mark = changes;
    const spent = spentOf(getSave());
    // No answer for so long: the player hears of it, and is asked before the page closes. It may still arrive.
    const slow = setTimeout(() => { if (!halted) setStatus('offline'); }, gap.slow);
    try {
      const res = await cloud.save(await packSave(getSave(), { ...session, no: mark, open: !bye }), rev);
      if (res?.ok) {
        rev = res.rev;
        open = !bye;
      } else if (res?.conflict) {
        const remote = await readServer(cloud);
        if (!remote) {
          rev = null; // the account's save was taken away: this is the only one there is
          dirty = true;
          return 'again';
        }
        const same = remote.session?.id === session.id;
        if (!same && !ours(remote.session)) {
          elsewhere = true;
          stopTimer();
          setStatus('elsewhere');
          onElsewhere(remote);
          return 'elsewhere';
        }
        // Ours: it went through although the answer was lost.
        rev = remote.rev;
        open = same && remote.session.open === true;
        if (!same || remote.session.no !== mark) return 'again';
      } else throw new Error('pokemon save: no answer');
    } catch (err) {
      wantClose = wantClose || bye;
      return failed(err);
    } finally {
      clearTimeout(slow);
    }
    lastAt = now();
    sentSpent = spent;
    lastLook = lastAt;
    failures = 0;
    dirty = changes !== mark;
    setStatus(dirty ? 'saving' : 'saved');
    onSaved();
    if (wantClose) return 'again';
    if (dirty) {
      if (bye || more) {
        more = false;
        return 'again';
      }
      schedule();
    }
    return 'saved';
  }

  /** Sends what is not on the server yet; 'saved' = everything up to this call is there. `leaving`: the player goes away; another window may go on without being asked. */
  function flush({ leaving = false } = {}) {
    if (off) return Promise.resolve('off');
    if (leaving) wantClose = true;
    more = Boolean(running);
    running ??= (async () => {
      try {
        stopTimer(); // this is what it waited for
        let res = 'again';
        while (res === 'again') res = await once();
        return res;
      } finally {
        running = null;
        more = false; // asked for while this was on its way: not for the next one
      }
    })();
    return running;
  }
  const onOnline = () => { if (dirty || failures) flush(); };
  if (!off) globalThis.addEventListener?.('online', onOnline);

  return {
    /** The game stands on version `at` of the server (null = none yet); `unsent`: it is already further on. */
    begin({ rev: at = null, unsent = false } = {}) {
      rev = at;
      elsewhere = false;
      failures = 0;
      sentSpent = spentOf(getSave());
      dirty = unsent;
      if (unsent) changes += 1;
      open = false;
      lastLook = now();
      setStatus(unsent ? 'saving' : 'saved');
      if (unsent && !off) sendIn(0);
    },
    changed() {
      changes += 1;
      if (off || elsewhere) return;
      dirty = true;
      if (blocked()) return;
      if (status === 'saved') setStatus('saving');
      // What is on its way makes the next appointment itself when it arrives. A retry that waits already takes this along.
      if (!running && (!failures || !timer)) schedule();
    },
    flush,
    /** The adventure of this window replaces version `at`, which another one saved. */
    takeOver(at) {
      rev = at;
      elsewhere = false;
      dirty = true;
      changes += 1;
      setStatus('saving');
      return flush();
    },
    /** The server's save when another window went on since (null = nothing new, or something here is not sent yet). At most once a minute. */
    async news() {
      if (off || elsewhere || dirty || running || blocked() || Math.abs(now() - lastLook) < PULL_GAP_MS) return null;
      lastLook = now();
      const before = changes;
      const remote = await readServer(cloud).catch(() => null);
      return remote && remote.rev !== rev && remote.session?.id !== session.id && !dirty && !running && changes === before ? remote : null;
    },
    status: () => status,
    refused: () => refused && status === 'offline',
    /** `{ rev, dirty }`: what a game opened again on this page has to know. */
    note: () => ({ rev, dirty }),
    /** Nothing more is sent from here. Settles when what is on its way has arrived or failed. */
    async halt() {
      halted = true;
      stopTimer();
      globalThis.removeEventListener?.('online', onOnline);
      await running;
    },
    /** Nobody went on with it after all: what is left is sent from here again. */
    resume() {
      if (!halted) return;
      halted = false;
      globalThis.addEventListener?.('online', onOnline);
      if (dirty) flush();
    },
    /** The game is closed. What is left is still sent, with a few more tries. */
    close() {
      ended = true;
      return flush({ leaving: true }).then((res) => {
        if (res !== 'offline') globalThis.removeEventListener?.('online', onOnline);
        return res;
      });
    },
  };
}
