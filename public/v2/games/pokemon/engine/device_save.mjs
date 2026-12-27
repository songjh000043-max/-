/**
 * Adventures that lie on the device. Until 2026-12-27 the save was kept in the browser (`dc-game-pokemon`); it only lives on the server now.
 * This file reads what is still there, so that it can move, and takes it away once the server has it. Nothing is written there any more.
 */
const NAME = 'dc-game-pokemon';
const STORE = 'saves';

const asked = (req) => new Promise((resolve, reject) => {
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error || new Error('indexedDB failed'));
});

/** The database, or null when this browser never had one (it is not made either). Rejects when it is there but cannot be opened. */
async function open() {
  if (typeof indexedDB === 'undefined' || !indexedDB) return null;
  let fresh = false;
  const req = indexedDB.open(NAME);
  req.onupgradeneeded = () => {
    fresh = true;
    req.transaction.abort();
  };
  try {
    const db = await asked(req);
    if (db.objectStoreNames.contains(STORE)) return db;
    db.close();
    return null;
  } catch (err) {
    if (fresh) return null;
    throw err;
  }
}

/** `{ save, note }` under `key`: the save as it was written, and `{ rev, dirty }` of the server version it matched. Null = nothing there. */
export async function readDeviceSave(key) {
  const db = await open();
  if (!db) return null;
  try {
    const store = db.transaction(STORE, 'readonly').objectStore(STORE);
    const [save, note] = await Promise.all([asked(store.get(key)), asked(store.get(`${key}:cloud`))]);
    return save ? { save, note: note ? { rev: note.rev ?? null, dirty: note.dirty === true } : null } : null;
  } finally {
    db.close();
  }
}

const markOf = (save) => JSON.stringify([save?.savedBy, save?.savedNo, save?.updatedAt]);
/** Takes `was` (as it was read) under `key` off the device, with everything beside it. What an old tab wrote there since stays. */
export async function dropDeviceSave(key, was) {
  const db = await open();
  if (!db) return;
  try {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const there = store.get(key);
    there.onsuccess = () => {
      if (markOf(there.result) === markOf(was)) for (const name of [key, `${key}:cloud`, `${key}:backup`]) store.delete(name);
    };
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

/** Where the adventure of somebody without an account lies, seen from the key of an account. */
export const guestKeyOf = (key) => (/:v2:account:/.test(key) ? key.replace(/:v2:account:.*$/, ':v2:guest') : null);

/**
 * The adventure of somebody without an account, for as long as this tab is open (sessionStorage): logging in leaves the page on some phones,
 * and the adventure has to be there to move when the player comes back. Gone with the tab.
 */
const trialAt = (key) => `dc-game-pokemon-trial:${key}`;
export function keepTrial(key, save) {
  try {
    if (save) sessionStorage.setItem(trialAt(key), JSON.stringify(save));
    else sessionStorage.removeItem(trialAt(key));
  } catch {} // full or not allowed: then it is only on this page
}
export function readTrial(key) {
  try {
    return JSON.parse(sessionStorage.getItem(trialAt(key)) || 'null');
  } catch {
    return null;
  }
}

/** A name for this device, so that it knows its own last save again. Null when nothing can be kept. */
export function deviceId() {
  try {
    const at = 'dc-game-pokemon-device';
    const id = localStorage.getItem(at) || Math.random().toString(36).slice(2, 12);
    localStorage.setItem(at, id);
    return id;
  } catch {
    return null;
  }
}

/**
 * The one window of this device that plays under `key` holds a lock; the browser lets go of it when the window closes, however it closes.
 * `alone()`: does no other window hold it? null = this browser cannot tell. `take()`: it is this window's now. `leave()`.
 */
export function windowLock(key) {
  const locks = globalThis.navigator?.locks;
  const name = `dc-game-pokemon:${key}`;
  let release = null;
  return {
    async alone() {
      try {
        return release ? true : !(await locks.query()).held.some((lock) => lock.name === name);
      } catch {
        return null;
      }
    },
    take() {
      if (release || !locks) return;
      const held = new Promise((done) => { release = done; });
      locks.request(name, { steal: true }, () => held).catch(() => {}); // another window took it over
    },
    leave() {
      release?.();
      release = null;
    },
  };
}
