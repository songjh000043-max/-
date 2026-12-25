// The professor's questions in the opening: boy or girl, the player's name, the rival's name.
// The stage above shows who is asked about; this is the panel below it (parts: pt_kit.mjs).
import { textOf } from '../engine/region.mjs';
import { el } from './menu_kit.mjs';
import { ptMenu, ptRound } from './pt_kit.mjs';
import { INTRO_CSS } from './pt_intro_style.mjs';

const STYLE_ID = 'pk-intro-style';
const fieldLabel = (db, ask) => (ask === 'playerName' ? '내 이름' : textOf(db, 'introRivalLabelKo'));

function ensureStyle() {
  if (document.getElementById(STYLE_ID)) return;
  document.head.append(el('style', { id: STYLE_ID, text: INTRO_CSS }));
}

/** Moves the page just enough to keep `node` above the phone's keyboard. */
function keepVisible(node) {
  const view = window.visualViewport;
  const top = view?.offsetTop || 0;
  const bottom = top + (view?.height || window.innerHeight);
  const box = node.getBoundingClientRect();
  if (box.bottom > bottom - 8) window.scrollBy(0, box.bottom - bottom + 8);
  else if (box.top < top + 8) window.scrollBy(0, box.top - top - 8);
}

function nameForm(ask, value, { db, busy, onAnswer }) {
  const label = fieldLabel(db, ask);
  const input = el('input', {
    type: 'text', className: 'pk-intro-name', value, maxlength: 12, 'aria-label': label,
    autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'done',
  });
  const send = () => onAnswer?.(input.value);
  input.addEventListener('keydown', (ev) => {
    // The Enter that ends a Hangul syllable belongs to the keyboard, not to the form.
    if (ev.key !== 'Enter' || ev.isComposing || ev.keyCode === 229) return;
    ev.preventDefault();
    if (!ev.repeat) send();
  });
  const form = el('div', { className: 'pk-intro-form pk-pt-win' }, [
    el('label', { className: 'pk-intro-field' }, [el('span', { text: label }), input]),
    ptRound('결정', { disabled: Boolean(busy), dataset: { pkAction: 'answer' }, onClick: send }),
  ]);
  const follow = () => { if (input.isConnected && document.activeElement === input) keepVisible(form); };
  input.addEventListener('focus', () => {
    input.select();
    window.visualViewport?.addEventListener('resize', follow);
    setTimeout(follow, 250);
  });
  input.addEventListener('blur', () => window.visualViewport?.removeEventListener('resize', follow));
  // With a real keyboard the field is ready at once; on a phone the keyboard waits for a tap.
  if (window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) {
    requestAnimationFrame(() => { if (input.isConnected) input.focus({ preventScroll: true }); });
  }
  return form;
}

/** `ctx.ask`: `{ kind: 'gender' | 'playerName' | 'rivalName', value }`, or `ctx.confirm`: labels answering a check. */
export function renderAskControls(ctx, devRow = null) {
  ensureStyle();
  const { ask, choices } = ctx;
  const body = !ask
    ? ptMenu('대답 고르기', choices.map((label, i) => [label, { disabled: Boolean(ctx.busy), onClick: () => ctx.onChoice?.(i) }]))
    : ask.kind === 'gender'
      ? ptMenu('남자아이 / 여자아이', [['male', '남자아이'], ['female', '여자아이']].map(([key, label]) => [label, {
        dataset: { pkGender: key }, disabled: Boolean(ctx.busy), onClick: () => ctx.onAnswer?.(key),
      }]))
      : nameForm(ask.kind, ask.value, ctx);
  return el('div', { className: 'pk-ctrl-panel pk-intro' }, [body, devRow]);
}
