/**
 * What stands before the game: the newest adventure has to be here before anything starts (사용자 2026-12-27). It reads the server's save, asks
 * where two windows or two adventures meet, and puts the chosen one where the game finds it (`holdSave`).
 */
import { playedElsewhere, readServer, startCandidates } from '../engine/cloud.mjs';
import { dropDeviceSave, guestKeyOf, keepTrial, readDeviceSave, readTrial } from '../engine/device_save.mjs';
import { firstRegionId, loadRegion, loadShared, regionIdOf } from '../engine/region.mjs';
import { disableDevMode, getStoreKey, heldSave, holdSave, readSave } from '../engine/state.mjs';
import { el } from './menu_kit.mjs';
import { ptButton } from './pt_kit.mjs';
import { renderSaveChoiceModal } from './pt_windows.mjs';

const RETRY_MS = 5000;
const under = (key) => ({ store: { key } });

/** Games closed on this page whose last part may not be on the server yet: store key → their `createServerSave`. */
const closing = new Map();
/** The browser asks before the page of a closed game goes that could not send its last part. */
const onLeavePage = (ev) => { if ([...closing.values()].some((sync) => sync.note().dirty)) ev.preventDefault(); };
export function closeSave(api, sync) {
  const key = getStoreKey(api);
  closing.set(key, sync);
  return sync.close().then((res) => {
    if (closing.get(key) !== sync) return;
    if (!sync.note().dirty) closing.delete(key);
    else if (res === 'offline') globalThis.addEventListener?.('beforeunload', onLeavePage);
  });
}

/** What an older version left on the device. One that cannot be read stays where it is and keeps nobody from playing. */
const onDevice = (key) => readDeviceSave(key).catch((err) => {
  console.warn('pokemon save', err);
  return null;
});

/** In the current shape, without developer mode: nobody moves in with it. */
async function brought(raw) {
  const save = await readSave(raw, async (id) => (await loadRegion(id)).story);
  if (save.devMode === true || save.devBackup) disableDevMode(save);
  return save;
}

/**
 * Opens the save of `api` on `host`. `onReady({ rev, unsent, moved })` once it lies ready; `moved()` clears what the device still kept and is
 * called when the server has everything. It answers with a promise: when that rejects (a file of the game did not come) the player can try
 * again. Returns `{ first, close }`: `first` settles when the game stands or has to wait for something.
 */
export function openSaveGate(host, api, session, onReady) {
  let closed = false;
  let started = false;
  let timer = null;
  let settle = () => {};
  const first = new Promise((resolve) => { settle = resolve; });

  const box = el('div', { className: 'pk-gate-box', role: 'status', 'aria-live': 'polite' });
  const show = (state, title, lines, buttons = []) => {
    if (closed) return;
    host.dataset.game = 'pokemon';
    box.replaceChildren(...[
      el('strong', { text: title }), ...lines.flatMap((text) => text.split('\n')).map((text) => el('p', { text })), buttons.length ? el('div', { className: 'pk-gate-acts' }, buttons) : null,
    ].filter(Boolean));
    const node = el('div', { className: 'pk-gate-screen', dataset: { pkGate: state } }, [box]);
    host.replaceChildren(node);
  };
  const retry = () => {
    clearTimeout(timer);
    globalThis.removeEventListener?.('online', retry);
    if (!closed) open();
  };
  const waitForNet = () => {
    globalThis.addEventListener?.('online', retry);
    timer = setTimeout(retry, RETRY_MS);
  };

  async function ready(result) {
    if (closed) return;
    try {
      await onReady(result);
      started = true;
      closing.delete(getStoreKey(api));
    } catch (err) {
      console.error('pokemon', err);
      failed('게임을 여는 데 필요한 파일을 받지 못했어요.');
    }
    settle();
  }

  const failed = (text) => show('failed', '모험을 불러오지 못했어요', [text], [
    ptButton('다시 시도', { tone: 'main', dataset: { pkGateRetry: '1' }, onClick: retry }),
  ]);

  /** Two adventures of the same account: only one goes on. */
  function choose(db, list) {
    return new Promise((resolve) => {
      const NAMES = { server: '서버의 모험', own: '이 기기에 있던 모험', guest: '로그인하지 않고 하던 모험' };
      const modal = renderSaveChoiceModal(db, list.map((c) => ({ ...c, titleKo: NAMES[c.id] })), {
        sayKo: '모험이 하나보다 많아요. 어느 쪽으로 계속할까요?',
        onPick: (id) => {
          modal.remove();
          resolve(list.find((c) => c.id === id));
        },
      });
      host.appendChild(modal);
      settle();
    });
  }

  async function start(remote, here) {
    const key = getStoreKey(api);
    const guestKey = guestKeyOf(key);
    const [ownOld, guestOld] = await Promise.all([onDevice(key), guestKey ? onDevice(guestKey) : null]);
    const last = closing.get(key)?.note();
    const ownRaw = last?.dirty && heldSave(api) ? { save: heldSave(api), note: last } : ownOld;
    const trial = guestKey && (heldSave(under(guestKey)) || readTrial(guestKey));
    const guestRaw = trial ? { save: trial } : guestOld;
    await loadShared();
    const own = ownRaw && { save: await brought(ownRaw.save), note: ownRaw.note };
    const guest = guestRaw && { save: await brought(guestRaw.save) };
    const server = remote && { ...remote, save: own || guest ? await brought(remote.save) : remote.save };
    const list = startCandidates({ remote: server, own, guest });
    const db = list.length > 1 ? await loadRegion(regionIdOf(list[0].save) || firstRegionId()) : null;
    if (closed) return;
    const pick = list.length > 1 ? await choose(db, list) : list[0] || null;
    if (closed) return;
    holdSave(api, pick ? pick.save : remote?.save || null);
    await ready({
      rev: remote?.rev ?? null,
      unsent: here || (Boolean(pick) && pick.id !== 'server'), // `here`: the other window learns of it
      moved: async () => {
        if (guestKey) {
          holdSave(under(guestKey), null);
          keepTrial(guestKey, null);
        }
        await Promise.all([ownOld && dropDeviceSave(key, ownOld.save), guestOld && dropDeviceSave(guestKey, guestOld.save)]);
        api.store?.set?.(null); // the short summary older versions kept beside it
      },
    });
  }

  async function open({ here = false } = {}) {
    show('loading', '모험을 불러오는 중', ['서버에 저장된 최신 모험을 받고 있어요.']);
    try {
      await closing.get(getStoreKey(api))?.halt(); // the last game of this page sends nothing more: this one goes on with it
      const remote = await readServer(api.cloud);
      if (closed) return;
      if (!here && playedElsewhere(remote, session)) {
        askWhere();
        return;
      }
      await start(remote, here);
    } catch (err) {
      if (closed) return;
      console.warn('pokemon save', err);
      const final = { NewerSaveError: '더 새로운 버전에서 저장한 모험이에요.\n페이지를 새로고침해 주세요.', OldBrowserError: '이 브라우저는 저장된 모험을 읽지 못해요.\n브라우저를 최신으로 바꿔 주세요.' }[err?.name];
      failed(final || '최신 모험을 받아야 시작할 수 있어요.\n연결되면 저절로 이어져요.');
      if (!final) waitForNet();
      settle();
    }
  }

  /** The account is being played on somewhere else. Starting here takes it over; the other window is told with its next save. */
  function askWhere(stay = false) {
    const buttons = [ptButton('여기서 하기', { tone: 'main', dataset: { pkGateHere: '1' }, onClick: () => open({ here: true }) })];
    if (!stay) buttons.push(ptButton('그쪽에서 계속하기', { dataset: { pkGateThere: '1' }, onClick: () => askWhere(true) }));
    show('elsewhere', stay ? '이 창은 저장되지 않아요' : '다른 곳에서 모험하는 중이에요', [
      stay ? '다른 곳에서 모험을 계속하고 있어요.\n여기서 이어 하려면 아래를 눌러 주세요.' : '한 번에 한 곳에서만 저장돼요.\n어디서 계속할까요?',
    ], buttons);
    settle();
  }

  open();
  return {
    first,
    close() {
      closed = true;
      clearTimeout(timer);
      globalThis.removeEventListener?.('online', retry);
      if (!started) closing.get(getStoreKey(api))?.resume(); // nobody went on with the last game: it sends the rest itself
      settle();
    },
  };
}

/** Somebody without an account: the adventure is only on this page. One an older version left on the device is where it starts from. */
export async function openTrial(api) {
  if (heldSave(api)) return;
  const kept = readTrial(getStoreKey(api)) || (await onDevice(getStoreKey(api)))?.save;
  if (kept) holdSave(api, kept);
}
