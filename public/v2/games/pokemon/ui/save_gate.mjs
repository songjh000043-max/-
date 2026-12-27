/**
 * What stands before the game: the newest adventure has to be here before anything starts (사용자 2026-12-27). It reads the server's save, asks
 * where two windows or two adventures meet, and puts the chosen one where the game finds it (`holdSave`).
 */
import { playedElsewhere, readServer, startCandidates } from '../engine/cloud.mjs';
import { dropDeviceSave, guestKeyOf, keepTrial, readDeviceSave, readTrial, windowLock } from '../engine/device_save.mjs';
import { firstRegionId, loadRegion, loadShared, regionIdOf } from '../engine/region.mjs';
import { disableDevMode, getStoreKey, heldSave, holdSave, readSave } from '../engine/state.mjs';
import { el } from './menu_kit.mjs';
import { ptButton } from './pt_kit.mjs';
import { renderSaveChoiceModal } from './pt_windows.mjs';

const RETRY_MS = 5000;
const SHOW_MS = 300; // a quick answer needs no screen of its own
const SLOW_MS = 5000;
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
 * again. `early`: the answer of `cloud.load()`, asked for before this file was here. Returns `{ first, close }`: `first` settles when the
 * game stands or has to wait for something.
 */
export function openSaveGate(host, api, session, onReady, early = null) {
  const lock = windowLock(getStoreKey(api));
  host.dataset.game = 'pokemon'; // the styles ask for it, also when the first screen is a question
  let closed = false;
  let started = false;
  let timer = null;
  let settle = () => {};
  const first = new Promise((resolve) => { settle = resolve; });

  const box = el('div', { className: 'pk-gate-box', role: 'status', 'aria-live': 'polite' });
  let shown = '';
  let late = [];
  /** The keyboard goes to the question, unless the player is writing somewhere else on the page. */
  const lookAt = (node) => {
    const at = document.activeElement;
    if (at && at !== document.body && !host.contains(at)) return;
    node.tabIndex = -1;
    node.focus({ preventScroll: true });
  };
  const hush = () => {
    late.forEach(clearTimeout);
    late = [];
  };
  const show = (state, title, lines, buttons = []) => {
    if (closed) return;
    hush();
    const again = shown === state;
    shown = state;
    box.replaceChildren(...[
      el('strong', { text: title }), ...lines.flatMap((text) => text.split('\n')).map((text) => el('p', { text })), buttons.length ? el('div', { className: 'pk-gate-acts' }, buttons) : null,
    ].filter(Boolean));
    const node = el('div', { className: 'pk-gate-screen', dataset: { pkGate: state } }, [box]);
    host.replaceChildren(node);
    if (buttons.length && !again) lookAt(box);
  };
  const retry = () => {
    clearTimeout(timer);
    globalThis.removeEventListener?.('online', retry);
    if (!closed) open({ quiet: true });
  };
  const waitForNet = () => {
    globalThis.addEventListener?.('online', retry);
    timer = setTimeout(retry, RETRY_MS);
  };

  async function ready(result) {
    if (closed) return;
    try {
      lock.take();
      await onReady(result);
      hush();
      started = true;
      closing.delete(getStoreKey(api));
    } catch (err) {
      console.error('pokemon', err);
      failed('게임을 열지 못했어요', '게임 파일을 받지 못했어요. 저장된 모험은 그대로 있어요.');
    }
    settle();
  }

  const again = () => ptButton('다시 시도', { tone: 'main', dataset: { pkGateRetry: '1' }, onClick: () => {
    clearTimeout(timer);
    globalThis.removeEventListener?.('online', retry);
    open();
  } });
  const failed = (title, text, button = again()) => show('failed', title, [text], button ? [button] : []);

  /** Two adventures of the same account: only one goes on. */
  function choose(db, list) {
    return new Promise((resolve) => {
      const NAMES = { server: '저장된 모험', own: '이 기기에 있던 모험', guest: '로그인하지 않고 하던 모험' };
      const modal = renderSaveChoiceModal(db, list.map((c) => ({ ...c, titleKo: NAMES[c.id] })), {
        sayKo: `모험이 ${list.length > 2 ? '세' : '두'} 개 있어요. 어느 쪽으로 계속할까요?`,
        onPick: (id) => {
          modal.remove();
          resolve(list.find((c) => c.id === id));
        },
      });
      hush();
      host.replaceChildren(modal);
      lookAt(modal.querySelector('.pk-modal'));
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

  /** `quiet`: it tries again by itself. What stands on the screen, and the button under the player's finger, stay until something changes. */
  async function open({ here = false, quiet = false } = {}) {
    if (!quiet) {
      const loading = (...more) => host.querySelector('.pk-root') || show('loading', '모험을 불러오는 중', ['저장된 최신 모험을 받고 있어요.', ...more]);
      late.push(setTimeout(() => {
        loading();
        late.push(setTimeout(() => loading('조금 오래 걸리고 있어요. 저장된 모험은 그대로 있어요.'), SLOW_MS));
      }, shown ? 0 : SHOW_MS));
    }
    try {
      await closing.get(getStoreKey(api))?.halt(); // the last game of this page sends nothing more: this one goes on with it
      const asked = early;
      early = null; // good for one look
      const remote = await readServer(asked ? { load: () => asked } : api.cloud);
      const alone = remote?.session?.open ? await lock.alone() : null;
      if (closed) return;
      if (!here && playedElsewhere(remote, session, alone)) {
        askWhere(remote.session);
        return;
      }
      await start(remote, here);
    } catch (err) {
      if (closed) return;
      console.warn('pokemon save', err);
      if (err?.name === 'NewerSaveError') failed('게임이 새로워졌어요', '페이지를 새로고침하면 저장된 모험을 이어서 할 수 있어요.', ptButton('새로고침', { tone: 'main', dataset: { pkGateReload: '1' }, onClick: () => location.reload() }));
      else if (err?.name === 'OldBrowserError') failed('이 브라우저에서는 할 수 없어요', '저장된 모험은 그대로 있어요.\n브라우저를 최신으로 바꿔 주세요.', null);
      else {
        failed('서버에 연결하지 못했어요', '저장된 모험은 그대로 있어요.\n연결되면 저절로 이어져요.');
        waitForNet();
      }
      settle();
    }
  }

  /** The account is being played on somewhere else. Starting here takes it over; the other window is told with its next save. */
  function askWhere(other, stay = false) {
    const buttons = [ptButton('여기서 하기', { tone: 'main', dataset: { pkGateHere: '1' }, onClick: () => open({ here: true }) })];
    if (!stay) buttons.push(ptButton('그쪽에서 계속하기', { dataset: { pkGateThere: '1' }, onClick: () => askWhere(other, true) }));
    const where = other?.on && other.on !== session.on ? other.on : '다른 창이나 기기';
    show(stay ? 'stay' : 'elsewhere', stay ? '이 창은 저장되지 않아요' : `${where}에서 모험하는 중이에요`, [
      stay ? '다른 곳에서 모험을 계속하고 있어요.\n여기서 이어 하려면 아래를 눌러 주세요.' : '한 번에 한 곳에서만 저장돼요.\n여기서 하면 마지막으로 저장된 데부터 이어지고, 그쪽은 저장이 멈춰요.',
    ], buttons);
    settle();
  }

  open();
  return {
    first,
    close() {
      closed = true;
      lock.leave();
      clearTimeout(timer);
      globalThis.removeEventListener?.('online', retry);
      hush();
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
