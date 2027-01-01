/**
 * The menu behind the X button of Platinum, in every region: a window down the right side of the picture, one command per line with its icon.
 * As there: the line under the orange frame alone has its icon in colour; it nods once, and stays in its box. The frame starts on the last
 * command used and goes round from the last line to the first; the trainer card goes by the name of the player. The windows, the frame and
 * five of the icons are those of the original; PC, 지방 and 포인트 상점, which it did not have there, are drawn in its colours.
 */
import { el } from './menu_kit.mjs';
import { openPtMenu } from './pt_kit.mjs';

/** In the order of the original; what it did not have follows before the way out. The number is the place of the icon in the picture. */
const ITEMS = [
  ['pokedex', '도감', 0], ['party', '포켓몬', 1], ['bag', '가방', 2], ['cards', '트레이너 카드', 3],
  ['pc', 'PC', 5], ['regions', '지방', 6], ['points', '포인트 상점', 7], ['close', '닫는다', 8],
];

/** `assets/ui/start_menu/icons.png`: a line of 32×32 dots per command, grey and then coloured. */
const iconOf = (row) => el('i', { className: 'pk-start-icon', 'aria-hidden': 'true', style: `--row: ${row}` });

/** `at`: the command the frame starts on. `onPick(id)` runs once the menu is gone. Returns what `openPtMenu` returns. */
export function openStartMenu({ host, anchor, nameKo = '', at = '', still = false, onPick, onClose }) {
  const menu = openPtMenu({
    host,
    anchor,
    label: '게임 메뉴',
    cls: 'pk-start-menu',
    under: true,
    at: Math.max(0, ITEMS.findIndex(([id]) => id === at)),
    rows: ITEMS.map(([id, label, row]) => [id === 'cards' && nameKo ? nameKo : label, {
      className: 'pk-start-row',
      dataset: { menu: id },
      'aria-label': id === 'cards' && nameKo ? `${label} (${nameKo})` : null,
      onClick: () => { if (id !== 'close') onPick?.(id); },
    }, { icon: iconOf(row) }]),
    onClose,
  });
  const { node } = menu;
  const mark = (row) => {
    if (!row || row.classList.contains('is-at')) return;
    node.querySelector('.is-at')?.classList.remove('is-at');
    row.classList.add('is-at');
  };
  const rowOf = (ev) => ev.target.closest?.('.pk-start-row');
  node.addEventListener('focusin', (ev) => mark(rowOf(ev)));
  // Only a mouse that moves: the menu may open under one that lies still.
  node.addEventListener('pointermove', (ev) => { if (ev.pointerType === 'mouse' && (ev.movementX || ev.movementY)) mark(rowOf(ev)); });
  mark(node.contains(document.activeElement) ? document.activeElement : node.querySelector('.pk-start-row'));
  node.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Tab') ev.stopPropagation(); // the keys are the menu's while it is open, not the talk's behind it
    if (ev.key !== 'Escape' && ev.code !== 'KeyX') return;
    ev.preventDefault();
    menu.close();
  });
  // A window too low for the lines of the original (a phone on its side): smaller ones, all at once.
  const cut = () => node.lastElementChild.getBoundingClientRect().bottom > node.getBoundingClientRect().bottom;
  for (const cls of ['is-tight', 'is-long']) if (cut()) { node.classList.add(cls); menu.place(); }
  if (!still) node.animate?.([{ clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0)' }], { duration: 130, easing: 'ease-out' });
  return menu;
}
