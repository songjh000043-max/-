// "1, 2, 3… 짠!": the lines shown when a Pokémon forgets a move and / or learns a new one. One scene for every
// place that does it (level up, TMs, tutors, move reminder and deleter, the detail view in the party and the PC).
import { withJosa } from '../engine/josa.mjs';
import { el, getMove, monName, monSprite } from './menu_kit.mjs';
import { ptSay } from './pt_kit.mjs';

const R = '.game-host[data-game="pokemon"]';
const STYLE_ID = 'pk-learn-style';
const CSS = `
${R} .pk-learn { position: absolute; inset: 0; z-index: 30; display: grid; grid-template-rows: minmax(0, 1fr) auto; box-sizing: border-box; padding: 12px; cursor: pointer; outline: 0; }
${R} .pk-learn-mon { align-self: center; justify-self: center; width: min(192px, 60%); height: auto; max-height: 100%; object-fit: contain; image-rendering: pixelated; }
${R} .pk-learn .pk-ptp-say { position: relative; min-height: 92px; }
${R} .pk-learn .pk-ptp-say > span { white-space: pre-line; }
${R} .pk-learn .pk-ptp-say::after { content: '▼'; position: absolute; right: -10px; bottom: 0; font-size: 12px; visibility: hidden; }
${R} .pk-learn.is-ready .pk-ptp-say::after { visibility: visible; }
`;

/** Pages of `[text, pause after it (ms)]` beats. */
export function learnPages(db, mon, { forgot = null, learned = null } = {}) {
  const who = withJosa(monName(db, mon), '은', '는');
  const move = (slug) => getMove(db, slug)?.nameKo || slug;
  const pages = [];
  if (forgot) pages.push([['1, ', 380], ['2, ', 380], ['3… ', 560], ['짠!', 480], [`\n${who} ${move(forgot)}의 사용법을 깨끗이 잊었다!`, 0]]);
  if (learned) {
    const line = `${withJosa(move(learned), '을', '를')} 배웠다!`;
    pages.push(forgot ? [['그리고…', 620], [`\n${who} 새로 ${line}`, 0]] : [[`${who} 새로 ${line}`, 0]]);
  }
  return pages;
}

/**
 * Plays the scene over `host` (a modal panel or layer). Resolves when the last line was tapped away, or at once when the
 * window is closed under it. A tap finishes the page that is coming up, then moves on.
 */
export function playLearn(host, db, mon, moves) {
  const pages = learnPages(db, mon, moves);
  if (!host || !pages.length) return Promise.resolve();
  if (!document.getElementById(STYLE_ID)) document.head.append(el('style', { id: STYLE_ID, text: CSS }));
  const fast = Boolean(globalThis.window?.__pkFastAnim); // test hook: whole pages, and they leave by themselves
  const still = fast || Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  return new Promise((resolve) => {
    const say = ptSay('');
    const text = say.firstElementChild;
    const sprite = monSprite(db, mon, 'front', 192);
    sprite.classList.add('pk-learn-mon');
    let page = -1;
    let beat = 0;
    let timer = null;
    const node = el('div', {
      className: 'pk-learn pk-pt pk-pt-slate', role: 'button', tabindex: '0', 'aria-label': '다음', dataset: { pkLearn: '1' },
      onClick: (ev) => { ev.stopPropagation(); next(); },
      onKeydown: (ev) => {
        if (!['Enter', ' ', 'ArrowDown', 'ArrowRight', 'z', 'Z'].includes(ev.key)) return;
        ev.preventDefault();
        ev.stopPropagation();
        if (!ev.repeat) next();
      },
    }, [sprite, say]);
    const closed = new MutationObserver(() => { if (!node.isConnected) done(); });
    function done() {
      clearTimeout(timer);
      closed.disconnect();
      node.remove();
      resolve();
    }
    function whole() {
      clearTimeout(timer);
      beat = pages[page].length;
      text.textContent = pages[page].map(([t]) => t).join('');
      node.classList.add('is-ready');
      if (fast) timer = setTimeout(next, 120);
    }
    function step() {
      const [t, pause] = pages[page][beat];
      beat += 1;
      text.textContent += t;
      if (beat >= pages[page].length) whole();
      else timer = setTimeout(step, pause);
    }
    function next() {
      if (page >= 0 && beat < pages[page].length) {
        whole();
        return;
      }
      page += 1;
      if (page >= pages.length) {
        done();
        return;
      }
      beat = 0;
      text.textContent = '';
      node.classList.remove('is-ready');
      if (still) whole();
      else step();
    }
    host.append(node);
    closed.observe(document.body, { childList: true, subtree: true });
    next();
    node.focus({ preventScroll: true });
  });
}
