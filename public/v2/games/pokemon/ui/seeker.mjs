/** The Vs. Seeker's window: the player holds it up, and who is around answers with `!` or `!!` (rules: engine/trainers.mjs). */
import { SEEKER_CHARGE_MS } from '../engine/trainers.mjs';
import { assetUrl, backInView, el, getPlayerGender, isOpen, makeImg, menuFastAnim } from './menu_kit.mjs';
import { createPtModal, ptButton, ptSay } from './pt_kit.mjs';

const STYLE_ID = 'pk-seeker-style';
const R = '.game-host[data-game="pokemon"]';
/** Platinum's frames of the player holding it up: `[picture on the sheet, ms]`. */
const HOLD_UP = [[0, 133], [1, 133], [2, 100], [3, 500], [4, 133], [5, 133], [6, 133], [7, 133], [8, 133], [9, 133], [10, 133], [11, 133], [12, 133]];
const ANSWER_MS = 220;

const CSS = `
${R} .pk-seek { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
${R} .pk-seek-top { display: grid; grid-template-columns: 68px minmax(0, 1fr); gap: 8px; align-items: stretch; }
${R} .pk-seek-hero { display: grid; place-items: center; border: 2px solid #292929; background: #84c66b; box-shadow: inset 0 0 0 2px #b5e79c; }
${R} .pk-seek-hero i { width: 64px; height: 64px; background: url("${assetUrl('ui/seeker/male.png')}") 0 calc(var(--f, 0) * -64px) / 64px auto no-repeat; image-rendering: pixelated; }
${R} .pk-seek-hero.is-female i { background-image: url("${assetUrl('ui/seeker/female.png')}"); }
${R} .pk-seek .pk-ptp-say { box-sizing: border-box; width: 100%; min-height: 68px; font-size: 15px; line-height: 1.45; word-break: keep-all; }
${R} .pk-seek-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 165px), 1fr)); gap: 6px; }
${R} .pk-seek-row { position: relative; display: grid; grid-template-columns: 40px minmax(0, 1fr); align-items: center; gap: 8px; box-sizing: border-box; min-height: 52px; margin: 0; padding: 4px 10px 4px 6px; border: 2px solid #292929; border-radius: 2px; background: #d6e6ef; box-shadow: inset 2px 2px 0 #fff, inset -2px -2px 0 #94adbd; color: #283038; font: inherit; font-size: 14px; line-height: 1.25; text-align: left; cursor: pointer; }
@container pk-modal (max-width: 480px) { ${R} .pk-modal:has(.pk-seek) .pk-modal-title-wrap { flex-direction: column; align-items: flex-start; gap: 1px; } }
${R} .pk-seek-row:disabled { background: #a8b4bc; box-shadow: inset 2px 2px 0 #bcc6cc, inset -2px -2px 0 #8c989f; opacity: 1; cursor: default; }
${R} .pk-seek-row:focus-visible { outline: 2px solid #f8d830; outline-offset: -1px; }
@media (hover: hover) { ${R} .pk-seek-row:hover:not(:disabled) { filter: brightness(1.06); } }
${R} .pk-seek-row > img { width: 40px; height: 40px; object-fit: contain; image-rendering: pixelated; }
${R} .pk-seek-who { display: grid; min-width: 0; }
${R} .pk-seek-who small { font-size: 12px; font-weight: 600; }
${R} .pk-seek-who > span { display: flex; flex-wrap: wrap; align-items: baseline; column-gap: 7px; }
${R} .pk-seek-who strong { font-weight: 700; overflow-wrap: anywhere; }
${R} .pk-seek-who em { font-size: 12px; font-style: normal; font-weight: 600; white-space: nowrap; }
${R} .pk-seek-mark { position: absolute; top: -5px; left: 25px; z-index: 1; min-width: 20px; box-sizing: border-box; padding: 0 5px; border: 2px solid #292929; background: #fff; color: #d82818; font-size: 14px; font-weight: 900; line-height: 17px; text-align: center; }
${R} .pk-seek-row.is-new .pk-seek-mark { color: #2868c8; }
${R} .pk-seek.is-seeking .pk-seek-row { pointer-events: none; }
${R} .pk-seek-row.is-waiting { background: #d6e6ef; box-shadow: inset 2px 2px 0 #fff, inset -2px -2px 0 #94adbd; }
${R} .pk-seek-row.is-waiting :is(.pk-seek-mark, em) { visibility: hidden; }
${R} .pk-seek-row.is-answering .pk-seek-mark { animation: pk-seek-pop 260ms steps(4, end); }
@keyframes pk-seek-pop { 0% { transform: translateY(8px); } 50% { transform: translateY(-5px); } 100% { transform: none; } }
${R} .pk-seek-again { position: relative; overflow: hidden; width: 100%; }
${R} .pk-seek-again i { position: absolute; left: 0; bottom: 0; width: 100%; height: 4px; background: #f8d030; transform: scaleX(0); transform-origin: 0 50%; }
${R} .pk-seek-again.is-charging i { animation: pk-seek-charge ${SEEKER_CHARGE_MS}ms linear forwards; }
@keyframes pk-seek-charge { to { transform: scaleX(1); } }
@media (prefers-reduced-motion: reduce) { ${R} .pk-seek-row.is-answering .pk-seek-mark { animation: none; } }
`;

let chargedAt = 0;

function lineKo(rows) {
  const again = rows.filter((r) => r.kind === 'ready').length;
  if (!rows.length) return '이 근처에는 겨룰 수 있는 트레이너가 없는 것 같다. 다른 곳에서 써 보자.';
  if (again) return `트레이너 ${again}명이 다시 겨루고 싶어 한다! 누구와 겨룰까?`;
  if (rows.some((r) => r.kind === 'new')) return '아직 겨루지 않은 트레이너가 반응했다!';
  return '지금은 아무도 싸울 마음이 없는 것 같다. 조금 기다렸다가 다시 써 보자.';
}

/**
 * `look()`: who is around as `[{ key, titleKo, nameKo, sprite, kind, noteKo, onPick }]`, `kind` = `ready` (`!!`), `new` (`!`) or `calm`.
 * `seek()` sends the signal out. `found` = there are answers from before on this road: they are shown as they are.
 */
export function openSeekerWindow({ rs, placeKo, look, seek, found, openModal, closeModal }) {
  if (!document.getElementById(STYLE_ID)) document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  let timer = null;
  const pose = el('i', { 'aria-hidden': 'true' });
  const say = ptSay('');
  const list = el('div', { className: 'pk-seek-list', role: 'group', 'aria-label': '근처의 트레이너' });
  const box = el('div', { className: 'pk-seek' }, [
    el('div', { className: 'pk-seek-top' }, [
      el('div', { className: `pk-seek-hero ${getPlayerGender(rs) === 'female' ? 'is-female' : ''}`.trim() }, [pose]), say,
    ]), list,
  ]);
  const again = ptButton('', { tone: 'main', cls: 'pk-seek-again', dataset: { pkSeeker: 'again' }, onClick: () => run() }, [el('span', { text: '' }), el('i', { 'aria-hidden': 'true' })]);
  const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });

  function paint(rows, hidden) {
    list.replaceChildren(...rows.map((r) => el('button', {
      type: 'button',
      className: `pk-seek-row is-${r.kind} ${hidden ? 'is-waiting' : ''}`.trim(),
      disabled: !r.onPick,
      dataset: { pkSeek: r.key, pkMark: r.kind },
      onClick: r.onPick,
    }, [
      makeImg(r.sprite, ''),
      el('span', { className: 'pk-seek-who' }, [r.titleKo ? el('small', { text: r.titleKo }) : null, el('span', {}, [el('strong', { text: r.nameKo }), r.noteKo ? el('em', { text: r.noteKo }) : null])]),
      r.kind === 'calm' ? null : el('span', { className: 'pk-seek-mark', role: 'img', 'aria-label': r.kind === 'ready' ? '다시 겨루고 싶어 한다' : '아직 겨루지 않았다', text: r.kind === 'ready' ? '!!' : '!' }),
    ])));
  }

  function charge() {
    clearTimeout(timer);
    const left = Math.max(0, chargedAt - Date.now());
    again.disabled = left > 0;
    again.classList.toggle('is-charging', left > 0);
    again.firstChild.textContent = left > 0 ? '배터리 충전 중' : '배틀서처를 쓴다';
    if (left > 0) {
      again.lastChild.style.animationDelay = `${left - SEEKER_CHARGE_MS}ms`;
      timer = setTimeout(() => { if (isOpen(again)) charge(); }, left + 20);
    }
  }

  async function run() {
    if (chargedAt > Date.now() || box.classList.contains('is-seeking')) return;
    const around = look();
    if (!around.length) {
      paint([]);
      say.firstChild.textContent = lineKo([]);
      charge();
      return;
    }
    chargedAt = Date.now() + SEEKER_CHARGE_MS;
    seek();
    const rows = look();
    charge();
    if (!menuFastAnim()) {
      box.classList.add('is-seeking');
      paint(rows, true);
      say.firstChild.textContent = '배틀서처를 높이 들었다! 신호가 퍼져 나간다……';
      for (const [f, ms] of HOLD_UP) {
        pose.style.setProperty('--f', f);
        // eslint-disable-next-line no-await-in-loop
        await wait(ms);
        if (!(await backInView(box))) return;
      }
      for (const [i, r] of rows.entries()) {
        if (r.kind === 'calm') continue;
        list.children[i].classList.remove('is-waiting');
        list.children[i].classList.add('is-answering');
        // eslint-disable-next-line no-await-in-loop
        await wait(ANSWER_MS);
        if (!(await backInView(box))) return;
      }
      box.classList.remove('is-seeking');
      pose.style.setProperty('--f', 0);
    }
    paint(rows);
    say.firstChild.textContent = lineKo(rows);
  }

  const { backdrop } = createPtModal({
    name: 'seeker',
    title: '배틀서처',
    subtitle: placeKo,
    size: 'pk-modal-sm',
    cls: 'pk-win',
    onClose: closeModal,
    bodyChildren: [box],
    footChildren: [again],
  });
  openModal(backdrop);
  charge();
  if (found || chargedAt > Date.now()) {
    const rows = look();
    paint(rows);
    say.firstChild.textContent = lineKo(rows);
  } else run();
}
