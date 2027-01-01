/**
 * One window for the puzzles in the way of the story (engine/kanto_puzzle.mjs): it draws the board, takes taps, arrow and number keys, and tells what
 * happened. The house of trick rooms (engine/trick_rooms.mjs), the ship of the evil team (engine/frigate.mjs) and the ruins under the sea
 * (engine/sunken_ruins.mjs) are played in the same window.
 */
import { isOpen, itemImg, tapOnce } from './menu_kit.mjs';
import {
  actPuzzle, brailleLetter, brailleOf, cansBeside, DIRS, dotsKo, isPuzzleSolved, practiceOf, puzzleCfg, puzzleNeedKo, puzzleOf, PUZZLES, resetPuzzle, rockSpot,
  roomPads, skipPuzzle, spinSpot, towerView,
} from '../engine/kanto_puzzle.mjs';
import { enterFrigate, frigateData, hintsHeard, isFrigateSolved, pathFrigate, passwordsOf, placeOf, resetFrigate, skipFrigate, tileOf, typePassword, visitHere, walkFrigate } from '../engine/frigate.mjs';
import { itemNameKo } from '../engine/item_sources.mjs';
import { withJosa } from '../engine/josa.mjs';
import { canPay, costTag } from '../engine/points.mjs';
import { actRuins, CORNERS, diveIn, meaningOf, ruinsData, ruinsHere, ruinsLock, ruinsOf, ruinsView, skipRuins, STEPS, swimOut, WALLS } from '../engine/sunken_ruins.mjs';
import { gateOpen } from '../engine/town_services.mjs';
import { actRoom, codeOf, isLit, isRoomSolved, newRoom, nextRoom, numbersFound, questionOf, roomDef, roomLock, roomNeedKo, rowsNow, skipRoom, solveRoom, tileNow, trickHouse } from '../engine/trick_rooms.mjs';
import { PUZZLE_CSS } from './dungeon_puzzle_style.mjs';
import { el, getItem } from './menus.mjs';
import { facAsk, facCounter, facGot, facModal } from './pt_fac.mjs';
import { ptButton, ptSay } from './pt_kit.mjs';
import { nearestTo } from './radar.mjs';
import { facilityData } from './town_services.mjs';

const ID = 'dungeon_puzzle';
const HOUSE = 'trick_house';
const SHIP = 'plasma_frigate';
const RUINS = 'abyssal_ruins';
const DIR_KO = { up: '위', left: '왼쪽', down: '아래', right: '오른쪽' };
const DIR_ICON = { up: '▲', left: '◀', down: '▼', right: '▶' };
const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
const ROOMS_KO = ['문 앞', '1F', 'B1F', 'B2F', 'B3F', 'B4F'];
const ROCK_REACH = 20; // a boulder is 24 pixels on a phone: a press this near to its middle still means it
const PX = 16; // a tile of the arrow floor in the numbers of `drawFloor`; the style shows it at 8 to 16

/** What stands on a tile of a trick room: its class, and its name for a screen reader. */
const TILE = {
  '#': ['is-wall', '벽'], T: ['is-tree', '가는 나무'], t: ['is-tree is-thick', '굵은 나무'], B: ['is-crack', '금 간 바위'], R: ['is-boulder', '바위'], O: ['is-pit', '구멍'],
  L: ['is-lamp', '등불'], Q: ['is-doll', '꼭두각시인형'], K: ['is-scroll', '두루마리'], G: ['is-door', '문'], '!': ['is-lever', '스위치'], o: ['is-stop', '멈추는 자리'],
  '<': ['is-arrow', '왼쪽 화살표'], '>': ['is-arrow', '오른쪽 화살표'], '^': ['is-arrow', '위쪽 화살표'], v: ['is-arrow', '아래쪽 화살표'],
};
const TILE_ICON = { '<': '◀', '>': '▶', '^': '▲', v: '▼', '!': '●', Q: '?', G: '문', K: '≡', O: '' };
const ROOM_CSS = String.raw`
R .pk-dp-room-board { cursor: pointer; }
R .pk-dp-room-board > .pk-dp-tile { display: grid; place-items: center; }
R .pk-dp-room-board > .pk-dp-tile > b { font-size: 11px; }
R .pk-dp-tile.is-tree::before, R .pk-dp-tile.is-lamp::before, R .pk-dp-tile.is-doll::before { content: ""; position: absolute; }
R .pk-dp-tile.is-tree::before { inset: 3px 4px 5px; border: 2px solid #1c5024; border-radius: 50% 50% 30% 30%; background: #6cc05c; }
R .pk-dp-tile.is-tree::after { content: ""; position: absolute; right: 42%; bottom: 1px; left: 42%; height: 6px; background: #6a4424; }
R .pk-dp-tile.is-tree.is-thick::before { inset: 1px 1px 4px; background: #1f6a34; }
R .pk-dp-tile.is-tree.is-thick::after { right: 28%; left: 28%; }
R .pk-dp-tile.is-crack { background: linear-gradient(45deg, transparent 46%, #3c342c 46% 54%, transparent 54%), linear-gradient(135deg, #c8b4a0 40%, #927a62 40%); box-shadow: inset 0 0 0 2px #3c342c; }
R .pk-dp-tile.is-boulder::before { content: ""; position: absolute; inset: 2px; border: 2px solid #3c342c; border-radius: 45% 45% 38% 38%; background: linear-gradient(135deg, #c8c0b4 40%, #928a7e 40%); }
R .pk-dp-tile.is-pit { background: #181008; box-shadow: inset 0 0 0 3px #6a5638; }
R .pk-dp-tile.is-lamp::before { inset: 4px 6px; border: 2px solid #3c342c; background: #6a7078; }
R .pk-dp-tile.is-lamp.is-lit::before { background: #ffe070; box-shadow: 0 0 0 3px #f0a030; }
R .pk-dp-tile.is-doll::before { inset: 2px 4px; border: 2px solid #5c2020; border-radius: 40% 40% 10% 10%; background: #f0b0a0; }
R .pk-dp-tile.is-scroll { background: #fff0c0; box-shadow: inset 0 0 0 3px #b06020; }
R .pk-dp-tile.is-door { background: #2c7c44; box-shadow: inset 0 0 0 2px #0c3c1c; }
R .pk-dp-tile.is-door > b { color: #fff; }
R .pk-dp-tile.is-lever { background: #d8c89c; box-shadow: inset 0 0 0 3px #b04848; }
R .pk-dp-tile.is-lever > b { color: #b02020; }
R .pk-dp-tile.is-stop { box-shadow: inset 0 0 0 4px #b04848; }
R .pk-dp-tile.is-arrow { background: #2c6c8c; box-shadow: none; }
R .pk-dp-tile.is-arrow > b { color: #fff; }
R .pk-dp-tile.is-dark { background: #14121c; box-shadow: none; }
R .pk-dp-keys { display: grid; grid-template-columns: repeat(5, 44px); gap: 4px; }
R .pk-dp-keys > button { width: 44px; min-width: 0; height: 44px; padding: 0; }
R .pk-dp-code { margin: 0; color: #fff; font-size: 20px; font-weight: 800; letter-spacing: 6px; text-shadow: 1px 1px 0 #292929; }
R .pk-dp-asked { width: 100%; }
R .pk-dp-tile.is-high { background: #b8c4cc; box-shadow: inset 0 0 0 1px #98a8b4; }
R .pk-dp-tile.is-bridge { background: #c09048; box-shadow: inset 0 0 0 2px #6a4820; }
R .pk-dp-tile.is-light { background: #58c8f0; box-shadow: inset 0 0 0 3px #fff; }
R .pk-dp-tile.is-pad { background: #7048b0; box-shadow: inset 0 0 0 3px #d0b8f0; }
R .pk-dp-tile.is-device { background: #283038; box-shadow: inset 0 0 0 3px #50d070; }
R .pk-dp-tile.is-shut { background: #6a7078; box-shadow: inset 0 0 0 2px #3c342c; }
R .pk-dp-tile.is-shut > b { color: #fff; }
R .pk-dp-tile.is-one::before { content: ""; position: absolute; inset: 3px 5px; border: 2px solid #181c28; border-radius: 45% 45% 20% 20%; background: #6078a0; }
R .pk-dp-tile.rail-N { border-top: 3px solid #3c342c; }
R .pk-dp-tile.rail-S { border-bottom: 3px solid #3c342c; }
R .pk-dp-tile.rail-W { border-left: 3px solid #3c342c; }
R .pk-dp-tile.rail-E { border-right: 3px solid #3c342c; }
R .pk-dp-heard { width: 100%; margin: 0; padding: 0; list-style: none; color: #fff; font-size: 12px; font-weight: 600; line-height: 1.4; text-shadow: 1px 1px 0 #292929; word-break: keep-all; }
R .pk-dp-carved { display: grid; gap: 4px; width: 100%; box-sizing: border-box; padding: 6px 10px; border: 2px solid #6a5638; background: #d8c89c; color: #241c14; font-size: 14px; font-weight: 700; line-height: 1.4; }
R .pk-dp-carved > p { margin: 0; overflow-wrap: anywhere; }
R .pk-dp-carved > .is-read { color: #7c1c1c; }
R .pk-dp-carved > button { justify-self: end; }
`.replaceAll('R .', '.game-host[data-game="pokemon"] .');

/** The style of the window, for the other screens with braille on the wall (ui/regi_seal.mjs). */
export function ensureStyle() {
  if (document.getElementById('pk-puzzle-style')) return;
  const style = document.createElement('style');
  style.id = 'pk-puzzle-style';
  style.textContent = PUZZLE_CSS + ROOM_CSS;
  document.head.appendChild(style);
}

const info = (text) => el('p', { className: 'pk-dp-info', text });
const placeKo = ([x, y]) => `${y + 1}행 ${x + 1}열`;
const sameAt = (a, b) => a[0] === b[0] && a[1] === b[1];

/** One braille cell of six dots. `name` is what a screen reader says. */
const brailleCell = (cell, name = dotsKo(cell)) => el('span', { className: 'pk-dp-cell', role: 'img', 'aria-label': name }, [1, 4, 2, 5, 3, 6].map((n) => el('i', { className: cell.includes(n) ? 'is-on' : '' })));
export const brailleSign = (text, { small = false } = {}) => el('div', { className: `pk-dp-sign ${small ? 'is-small' : ''}`, role: 'group', 'aria-label': '벽에 새겨진 점자' }, brailleOf(text)
  .map((cell) => (cell.length ? brailleCell(cell) : el('span', { className: 'pk-dp-gap' }))));

const PART_OF = { 초성: 'first', 첫소리: 'first', 모음: 'vowel', 홀소리: 'vowel', 받침: 'last' };
/** The letters with their cells, part by part: `[[title, letters], …]`. */
export const brailleLetters = (table) => table.map(([title, letters]) => el('section', {}, [
  el('h4', { text: title }),
  el('ul', { className: 'pk-dp-letters' }, letters.map((ko) => {
    const cells = brailleLetter(PART_OF[title], ko);
    return el('li', {}, [el('b', { 'aria-hidden': 'true', text: ko }), ...cells.map((cell, i) => brailleCell(cell, i ? dotsKo(cell) : `점자 ${ko}, ${dotsKo(cell)}`))]);
  })),
]));
/** The table to read the signs with. It can be folded away. */
const brailleTable = (cfg, open, onToggle) => el('details', { className: 'pk-dp-table', open, onToggle: (ev) => onToggle(ev.currentTarget.open) }, [
  el('summary', { text: '점자표' }),
  ...brailleLetters(cfg.table),
]);

/** The arrow floor as a picture: walls, arrows, stops, the stairs and the walker. */
function drawFloor(canvas, { rows, goal }, at) {
  const g = canvas.getContext?.('2d');
  if (!g) return;
  // As many dots as the screen shows, so no line of an arrow comes out thicker than another.
  const dots = Math.round((canvas.clientHeight / rows.length) * (window.devicePixelRatio || 1)) || PX;
  canvas.width = rows[0].length * dots;
  canvas.height = rows.length * dots;
  g.scale(dots / PX, dots / PX);
  const box = (x, y, color, pad = 0) => { g.fillStyle = color; g.fillRect(x * PX + pad, y * PX + pad, PX - pad * 2, PX - pad * 2); };
  const shape = (x, y, color, points) => {
    g.fillStyle = color;
    g.beginPath();
    points.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo']((x + a) * PX, (y + b) * PX));
    g.fill();
  };
  const TIP = { '^': [[0.5, 0.15], [0.9, 0.8], [0.1, 0.8]], v: [[0.5, 0.85], [0.9, 0.2], [0.1, 0.2]], '<': [[0.15, 0.5], [0.8, 0.1], [0.8, 0.9]], '>': [[0.85, 0.5], [0.2, 0.1], [0.2, 0.9]] };
  rows.forEach((row, y) => [...row].forEach((tile, x) => {
    box(x, y, tile === '#' ? '#55504a' : '#e4dcc4');
    if (TIP[tile]) {
      box(x, y, '#2c6c8c');
      shape(x, y, '#ffffff', TIP[tile]);
    } else if (tile === 'o') {
      box(x, y, '#b04848', 1);
      box(x, y, '#e4dcc4', 5);
    }
  }));
  box(goal[0], goal[1], '#1c7c34');
  for (let i = 0; i < 4; i += 1) { g.fillStyle = '#c8f0c8'; g.fillRect(goal[0] * PX + 2 + i * 3, goal[1] * PX + 3 + i * 3, PX - 4 - i * 3, 1); }
  g.fillStyle = '#ffffff';
  g.fillRect(at[0] * PX, at[1] * PX, PX, PX);
  box(at[0], at[1], '#d01818', 2);
}

export function createDungeonPuzzleFeature(ctx) {
  const { db } = ctx;
  const cfgOf = (id) => (facilityData(ctx) ? puzzleCfg(db, id) : null);
  const costNow = () => (ctx.devOn() ? 0 : facilityData(ctx).puzzles.skipCost);
  const reachable = (rs, id) => { const cfg = cfgOf(id); return Boolean(cfg) && gateOpen(facilityData(ctx), rs, cfg.gate); };
  /** Puzzles of the place the player stands at. */
  const here = (rs) => (rs.currentFlyId ? [] : PUZZLES.filter((id) => reachable(rs, id) && cfgOf(id).stages.includes(rs.stageId)));
  const saved = async () => {
    await ctx.persist();
    ctx.updateHeader();
  };
  const leaveWindow = () => {
    ctx.closeModal();
    if (!ctx.isBusy()) ctx.renderCurrentView({ instant: true });
  };

  /* ---------------- one drawer for each puzzle: `(game)` → nodes ---------------- */

  const pads = (game, label) => el('div', { className: 'pk-dp-pad', role: 'group', 'aria-label': label }, Object.keys(DIR_KO).map((dir) => ptButton(DIR_ICON[dir], {
    'aria-label': DIR_KO[dir], dataset: { pkDir: dir, pkDp: `dir-${dir}` }, onClick: () => game.go(dir),
  })));

  const DRAW = {
    vermilion_trash(game) {
      const { cfg, board, local } = game;
      local.empty ??= new Set();
      const near = board.firstOpen ? cansBeside(board.first) : [];
      return [el('div', { className: 'pk-dp-cans', role: 'group', 'aria-label': '쓰레기통' }, Array.from({ length: cfg.cols * cfg.rows }, (_, can) => {
        const found = game.done ? can === board.second || can === board.first : board.firstOpen && can === board.first;
        const state = found ? '스위치가 켜져 있음' : local.empty.has(can) ? '비어 있음' : near.includes(can) ? '첫 번째 스위치 옆' : '';
        return el('button', {
          type: 'button', disabled: game.done,
          className: `pk-dp-can ${found ? 'is-found' : local.empty.has(can) ? 'is-empty' : near.includes(can) ? 'is-near' : ''}`,
          'aria-label': `${Math.floor(can / cfg.cols) + 1}행 ${(can % cfg.cols) + 1}열 쓰레기통${state ? `, ${state}` : ''}`,
          dataset: { pkCan: can, pkDp: `can-${can}`, pkPick: '1' },
          onClick: async () => {
            const wasOpen = board.firstOpen;
            await game.act({ can }, () => {
              if (wasOpen && !game.board.firstOpen) local.empty.clear(); // both hidden anew
              else if (!game.done && !(game.board.firstOpen && can === game.board.first)) local.empty.add(can);
              else if (!wasOpen) local.empty.clear();
            });
          },
        }, [el('i', { 'aria-hidden': 'true' })]);
      }))];
    },

    hideout_spin(game) {
      const { cfg, board, local } = game;
      const { i, floor, at } = spinSpot(cfg, board);
      const spot = game.done ? floor.goal : at;
      const [cols, rows] = [floor.rows[0].length, floor.rows.length];
      const open = Object.keys(DIRS).filter((d) => (floor.rows[spot[1] + DIRS[d][1]]?.[spot[0] + DIRS[d][0]] ?? '#') !== '#').map((d) => DIR_KO[d]);
      const canvas = el('canvas', { className: 'pk-dp-floor', role: 'img', style: `--cols:${cols};--rows:${rows}`,
        'aria-label': `${floor.id}. 지금 ${placeKo(spot)}, 계단은 ${placeKo(floor.goal)}. 갈 수 있는 쪽: ${open.join(', ')}` });
      const view = el('div', { className: 'pk-dp-view' }, [canvas]);
      // The part of the floor around the walker, where the window shows only a part.
      game.after = () => {
        drawFloor(canvas, floor, spot);
        const cell = canvas.clientHeight / rows;
        view.scrollTop = (spot[1] + 0.5) * cell - view.clientHeight / 2;
        view.scrollLeft = (spot[0] + 0.5) * cell - view.clientWidth / 2;
      };
      return [
        info(`${floor.id} · ${i + 1}/${cfg.floors.length} · 빨간\u00a0칸이\u00a0나, 초록\u00a0칸이\u00a0계단`), view,
        game.done ? null : pads(game, '걷기'),
        game.done ? null : ptButton(local.one ? '한 칸씩 걷기' : '성큼 걷기', { 'aria-pressed': String(!local.one), dataset: { pkStride: local.one ? 'one' : 'far', pkDp: 'stride' }, onClick: () => { local.one = !local.one; game.paint(); } }),
      ];
    },

    silph_warp(game) {
      const { cfg, board, rs } = game;
      const view = towerView(cfg, rs, board);
      const way = (key, name, note, props) => el('button', { type: 'button', className: 'pk-dp-way', ...props, disabled: game.done || props.disabled, dataset: { pkDp: key, pkPick: '1', ...props.dataset } }, [el('strong', { text: name }), note ? el('small', { text: note }) : null]);
      return [el('div', { className: 'pk-dp-tower' }, [
        info(`지금 ${view.floor} · ${itemNameKo(db, cfg.key)} ${view.hasKey ? '있음' : '없음'}`),
        view.lift ? el('div', { className: 'pk-dp-lift', role: 'group', 'aria-label': '엘리베이터' }, cfg.floors.map((id) => ptButton(id, {
          'aria-current': String(id === view.floor), disabled: game.done, dataset: { pkLift: id, pkDp: `lift-${id}` }, onClick: () => game.act({ lift: id }),
        }))) : info('이 구역에는 엘리베이터가 없다.'),
        el('div', { className: 'pk-dp-ways', role: 'group', 'aria-label': '문과 워프 패널' }, [
          view.keyHere ? way('key', `${withJosa(itemNameKo(db, cfg.key), '을', '를')} 줍는다`, '바닥에 떨어져 있다', { dataset: { pkTake: '1' }, onClick: () => game.act({ take: true }) }) : null,
          ...view.doors.map((d) => way(`door-${d.i}`, `문 ${d.i + 1}`, d.open ? '열려 있다' : view.hasKey ? `${withJosa(itemNameKo(db, cfg.key), '으로', '로')} 연다` : '잠겨 있다', { disabled: d.open, dataset: { pkDoor: d.i }, onClick: () => game.act({ door: d.i }) })),
          ...view.warps.map((w) => way(`warp-${w.id}`, `워프 패널 ${w.no}`, board.seen.includes(w.id) || board.seen.includes(w.id ^ 1) ? `${withJosa(w.to[0], '으로', '로')} 이어진다` : '아직 밟지 않았다', { dataset: { pkWarp: w.id }, onClick: () => game.act({ warp: w.id }) })),
        ]),
      ])];
    },

    saffron_warp(game) {
      const { cfg, board } = game;
      const all = roomPads(cfg);
      const now = board.room ?? cfg.start;
      const trail = [...board.trail, now];
      return [
        info(`지금 ${now}번 방${board.trail.length ? ` · 지나온 길 ${trail.slice(-8).join(' → ')}` : ''}`),
        el('div', { className: 'pk-dp-rooms' }, Array.from({ length: cfg.cols.length * cfg.rows.length }, (_, n) => {
          const room = n + 1;
          const isHere = room === now;
          const mine = all.filter((p) => p.room === room);
          return el('div', { className: `pk-dp-room ${isHere ? 'is-here' : ''} ${room === cfg.goal ? 'is-goal' : ''}`, role: 'group', dataset: { pkRoom: room }, 'aria-label': `방 ${room}${room === cfg.goal ? ', 관장의 방' : ''}${isHere ? ', 지금 여기' : ''}` }, [
            ...mine.map((p) => {
              if (!isHere || game.done) return el('i', { 'aria-hidden': 'true' });
              const known = board.seen.includes(p.id) || board.seen.includes(p.id ^ 1);
              return el('button', { type: 'button', 'aria-label': `워프 패널 ${mine.indexOf(p) + 1}, ${known ? `방 ${p.to}` : '어디로 갈지 모름'}`, dataset: { pkPad: p.id, pkDp: `pad-${p.id}`, pkPick: '1' }, text: known ? String(p.to) : '?', onClick: () => game.act({ pad: p.id }) });
            }),
            isHere && !game.done ? null : el('b', { 'aria-hidden': 'true', text: room === cfg.goal ? '관장' : String(room) }),
          ]);
        })),
      ];
    },

    dotted_hole(game) {
      const { cfg, board, local } = game;
      const table = () => brailleTable(cfg, local.table !== false, (open) => { local.table = open; });
      if (game.done) return [notebook(cfg, true)];
      if (board.depth === 0) {
        return [
          brailleSign(cfg.sign),
          el('div', { className: 'pk-dp-ways', style: 'width:100%', role: 'group', 'aria-label': '점자의 뜻' }, cfg.words.map(([word, ko]) => el('button', {
            type: 'button', className: 'pk-dp-way', dataset: { pkWord: word, pkDp: `word-${word}`, pkPick: '1' }, onClick: () => game.act({ word }),
          }, [el('strong', { text: ko })]))),
          table(), notebook(cfg),
        ];
      }
      const first = board.depth === 1;
      return [
        info(`지금 ${ROOMS_KO[board.depth]}`),
        first ? null : brailleSign(cfg.signs[board.depth - 2]),
        el('div', { className: 'pk-dp-cross', role: 'group', 'aria-label': '바닥의 구멍' }, (first ? ['center'] : Object.keys(DIR_KO)).map((hole) => el('button', {
          type: 'button', className: 'pk-dp-hole', 'aria-label': `${DIR_KO[hole] || '가운데'} 구멍`, text: DIR_ICON[hole] || '●', dataset: { pkHole: hole, pkDp: `hole-${hole}` }, onClick: () => game.act({ hole }),
        }))),
        first ? null : table(),
      ];
    },

    tanoby_key(game) {
      const { cfg, board, local } = game;
      const { at, rocks } = rockSpot(cfg, board);
      const [ox, oy] = cfg.origin;
      const needKo = puzzleNeedKo(db, game.rs, cfg);
      const fitted = cfg.plates.filter((p) => rocks.some((r) => sameAt(r, p))).length;
      const tiles = cfg.rows.flatMap((row, y) => [...row].map((tile, x) => {
        const spot = [x + ox, y + oy];
        const rock = rocks.findIndex((r) => sameAt(r, spot));
        const plate = cfg.plates.some((p) => sameAt(p, spot));
        const cls = `pk-dp-tile ${tile === '#' ? 'is-wall' : ''} ${plate ? 'is-plate' : ''}`;
        if (rock < 0) return el('span', { className: `${cls} ${!game.done && sameAt(at, spot) ? 'is-me' : ''}`, role: 'img', 'aria-label': `${placeKo([x, y])}, ${sameAt(at, spot) ? '나' : tile === '#' ? '벽' : plate ? '움푹한 자리' : '바닥'}` });
        return el('button', {
          type: 'button', className: `${cls} is-rock`, disabled: game.done, 'aria-pressed': String(local.rock === rock),
          'aria-label': `바위 ${rock + 1}, ${placeKo([x, y])}${plate ? ', 움푹한 자리에 들어맞음' : ''}`,
          dataset: { pkRock: rock, pkDp: `rock-${rock}`, pkPick: '1' }, onClick: () => { local.rock = local.rock === rock ? null : rock; game.paint(); },
        }, [el('b', { 'aria-hidden': 'true', text: plate ? '✓' : String(rock + 1) })]);
      }));
      return [
        info(needKo || `들어맞은 바위 ${fitted}/${cfg.plates.length}${game.done ? '' : ` · ${local.rock == null ? '바위를 고르거나 방향으로 걷는다' : `바위 ${local.rock + 1}번을 밀 방향을 고른다`}`}`),
        el('div', { className: 'pk-dp-rocks', role: 'group', 'aria-label': '바위가 있는 방', style: `--cols:${cfg.rows[0].length}`,
          // Beside a boulder: the nearest one, which stays chosen if it is. On a boulder, or by a key, its own button does it.
          onClick: (ev) => {
            if (!(ev.detail > 0) || game.done || ev.target.closest('[data-pk-rock]')) return;
            const near = nearestTo(ev.currentTarget.querySelectorAll('[data-pk-rock]'), ev, ROCK_REACH);
            if (near && Number(near.dataset.pkRock) !== local.rock) near.click();
          } }, tiles),
        game.done ? null : pads(game, '밀기와 걷기'),
        game.done ? null : ptButton(`되돌리기 ${board.past.length}`, { disabled: !board.past.length, dataset: { pkUndo: '1', pkDp: 'undo' }, onClick: () => game.act({ undo: true }) }),
      ];
    },
  };

  /** What was read on the walls so far, with its meaning. The last room belongs to those who have been there. */
  const notebook = (cfg, done = false) => el('details', { className: 'pk-dp-table', open: done, dataset: { pkBrailleNote: '1' } }, [
    el('summary', { text: '점자 노트' }),
    ...cfg.passages.filter((p) => done || !p.solved).map((p) => el('section', {}, [
      el('h4', { text: p.titleKo }),
      ...p.lines.map((line) => el('p', { className: 'pk-dp-note-line' }, [brailleSign(line, { small: true }), el('span', { text: line })])),
    ])),
  ]);

  /* ---------------- the window ---------------- */

  /** What a press of an arrow does in the puzzles that are walked. */
  const WALK = {
    hideout_spin: (game, dir) => game.act({ dir, one: Boolean(game.local.one) }),
    tanoby_key: (game, dir) => game.act(game.local.rock == null ? { dir } : { rock: game.local.rock, dir }),
    dotted_hole: (game, dir) => (game.board.depth > 1 ? game.act({ hole: dir }) : null),
  };

  /** `practice` = a board of its own that leaves nothing in the save. */
  async function openPuzzle(id, { practice = false, line = '' } = {}) {
    const cfg = cfgOf(id);
    if (!cfg || ctx.isBusy()) return;
    ensureStyle();
    const free = practice || isPuzzleSolved(ctx.rs(), id);
    const rs = free ? practiceOf(ctx.rs()) : ctx.rs();
    const fresh = !rs.kantoPuzzle?.boards?.[id];
    const game = { id, cfg, rs, local: {}, done: false, board: puzzleOf(rs, id), after: null };
    if (!free && fresh) await ctx.persist(); // what was drawn is kept before it is seen
    const say = ptSay(line || cfg.lines.start, { dataset: { pkPuzzleSay: '1' }, 'aria-live': 'polite' });
    const stage = el('div', { className: 'pk-dp-stage' });
    const acts = el('div', { className: 'pk-dp-acts' });
    const tell = (text) => { if (text) say.firstChild.textContent = text; };
    const { backdrop, panel } = facModal({
      cls: 'pk-dp', name: 'dungeon-puzzle', title: cfg.titleKo, subtitle: `${cfg.placeKo}${free ? ' · 연습' : ''}`, size: 'pk-modal-md', onClose: leaveWindow,
      bodyChildren: [el('div', { className: 'pk-dp-stack' }, [say, stage, acts])],
    });
    panel.dataset.pkPuzzle = id;

    game.paint = () => {
      const key = panel.contains(document.activeElement) ? document.activeElement.dataset.pkDp : null;
      game.after = null;
      stage.replaceChildren(...DRAW[id](game).filter(Boolean));
      stage.classList.toggle('has-board', Boolean(stage.querySelector(':scope > :is(.pk-dp-rocks, .pk-dp-view)')));
      acts.replaceChildren(...footer().filter(Boolean));
      game.after?.();
      if (key) (panel.querySelector(`[data-pk-dp="${key}"]:not(:disabled)`) || panel.querySelector('[data-pk-close]'))?.focus({ preventScroll: true });
    };
    let acting = false;
    game.act = async (move, then = null) => {
      if (acting || game.done) return;
      acting = true;
      const res = actPuzzle(db, rs, id, move);
      game.done = res.solved;
      if (res.state) game.board = res.state;
      if (res.ok && !free) await saved(); // kept before it is told
      acting = false;
      then?.();
      tell(res.textKo);
      if (isOpen(panel)) game.paint();
    };
    game.go = (dir) => WALK[id]?.(game, dir);

    const footer = () => {
      return [
        game.done ? ptButton('다시 풀어 보기', { dataset: { pkPuzzle: 'again', pkDp: 'again' }, onClick: () => openPuzzle(id, { practice: true }) })
          : ptButton('처음부터', { dataset: { pkPuzzle: 'reset', pkDp: 'reset' }, onClick: async () => {
            game.board = resetPuzzle(rs, id);
            game.local = {};
            if (!free) await saved();
            tell(cfg.lines.start);
            game.paint();
          } }),
        free || game.done ? null : skipButton((cost) => askSkip(id, cost)),
        ptButton('나가기', { dataset: { pkPuzzle: 'leave', pkDp: 'leave' }, onClick: leaveWindow }),
      ];
    };

    panel.addEventListener('keydown', (ev) => {
      if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
      const dir = KEYS[ev.key];
      const nth = /^[1-9]$/.test(ev.key) ? stage.querySelector(`[data-pk-rock="${ev.key - 1}"]`) || stage.querySelectorAll('[data-pk-pick]:not(:disabled)')[ev.key - 1] : null;
      if (!(dir && WALK[id]) && !nth) return;
      ev.preventDefault();
      ev.stopPropagation();
      if (nth) nth.click();
      else game.go(dir);
    });
    ctx.openModal(backdrop);
    game.paint();
    // The arrow keys go to the window, not to the button behind it.
    panel.tabIndex = -1;
    panel.focus({ preventScroll: true });
  }

  /** The way around costs points, so it is asked once. `back(line)` = the puzzle again, `run(rs)` = what the points buy, `done(res)` after it is saved. */
  function askWayAround({ titleKo, cost, back, run, done }) {
    let gone = false;
    const { backdrop } = facAsk({
      name: 'dungeon-puzzle-skip', title: '건너뛰기', say: `${titleKo} 퍼즐을 건너뛸까요?${cost ? ` ${cost} P가 들어요.` : ''}`, onClose: () => back(),
      rows: [
        ['건너뛴다', { dataset: { pkPuzzleSkip: 'yes' }, onClick: async () => {
          if (gone) return;
          gone = true;
          const res = await ctx.payFor({ cost, reasonKo: '포켓몬 퍼즐 건너뛰기', whatKo: '퍼즐을 건너뛰려면', run });
          gone = false;
          if (!res) return;
          if (!res.ok) {
            back(res.reason);
            return;
          }
          await saved();
          done(res);
        } }],
        ['직접 풀어 본다', { dataset: { pkPuzzleSkip: 'no' }, onClick: () => back() }],
      ],
    });
    ctx.openModal(backdrop);
  }
  const askSkip = (id, cost) => askWayAround({
    titleKo: cfgOf(id).titleKo, cost, back: (line) => openPuzzle(id, { line }), run: (r) => skipPuzzle(r, id),
    done: () => {
      leaveWindow();
      ctx.toast(`${cfgOf(id).placeKo}의 퍼즐을 건너뛰었어요.`);
    },
  });
  /** What stands on the button to the way around: the price, or how much is missing. */
  function skipButton(ask) {
    const cost = costNow();
    const poor = !canPay(ctx.api, cost);
    const have = ctx.api?.points?.balance?.();
    const poorKo = Number.isFinite(have) ? `건너뛰기 · ${cost - Math.max(0, Math.floor(have))} P가 모자라요` : `건너뛰기 ${cost} P · 포인트가 모자라요`;
    return ptButton(poor ? poorKo : `건너뛰기${costTag(cost).replace(' ·', '')}`, { disabled: poor, dataset: { pkPuzzle: 'skip', pkDp: 'skip' }, onClick: () => ask(cost) });
  }

  /* ---------------- the house of trick rooms ---------------- */

  /** Boards left half-way: they wait as long as the page is open. */
  const boards = new Map();
  const house = () => (facilityData(ctx) ? trickHouse(db) : null);
  const inHouse = (rs) => Boolean(house()) && !rs.currentFlyId && rs.stageId === house().stage;

  function openHouse(line = '') {
    const cfg = house();
    if (!cfg || ctx.isBusy()) return;
    ensureStyle();
    const rs = ctx.rs();
    const all = cfg.rooms.every((room) => isRoomSolved(db, rs, room.id));
    const counter = facCounter({ sprite: cfg.sprite, name: cfg.hostKo, line: line || (all ? cfg.allKo : cfg.helloKo).join(' ') });
    const { backdrop } = facModal({
      cls: 'pk-dp', name: 'dungeon-puzzle-house', title: cfg.titleKo, subtitle: `푼 방 ${cfg.rooms.filter((room) => isRoomSolved(db, rs, room.id)).length}/${cfg.rooms.length}`, size: 'pk-modal-md', onClose: leaveWindow,
      bodyChildren: [el('div', { className: 'pk-dp-stack' }, [counter.node, el('div', { className: 'pk-dp-ways', role: 'group', 'aria-label': '방 고르기' }, cfg.rooms.map((room) => {
        const done = isRoomSolved(db, rs, room.id);
        const lock = roomLock(db, rs, room.id, ctx.devOn());
        return el('button', {
          type: 'button', className: 'pk-dp-way', disabled: Boolean(lock), dataset: { pkRoomOpen: room.id }, onClick: () => openRoom(room.id),
        }, [el('strong', { text: `${room.nameKo} · ${room.titleKo}` }), el('small', { text: lock || (done ? '풀었어요 · 다시 풀어 보기' : boards.has(room.id) ? '풀던 방이에요' : '들어갈 수 있어요') })]);
      }))])],
    });
    ctx.openModal(backdrop);
  }

  /** The prize is handed over: what it is, what the host says to it, and where to go on. */
  function showPrize(room, res, skipped) {
    const cfg = house();
    const next = nextRoom(db, ctx.rs(), ctx.devOn());
    const names = res.prizes.map(([slug, n]) => `${itemNameKo(db, slug)}${n > 1 ? ` ${n}개` : ''}`);
    const { backdrop } = facModal({
      cls: 'pk-dp', name: 'dungeon-puzzle-prize', title: `${room.nameKo} · ${room.titleKo}`, size: 'pk-modal-sm', onClose: () => openHouse(),
      bodyChildren: [el('div', { className: 'pk-dp-stack' }, [
        facCounter({ sprite: cfg.sprite, name: cfg.hostKo, line: skipped ? cfg.giftKo : [...room.hostKo, cfg.giftKo].join(' ') }).node,
        facGot(res.prizes.map(([slug]) => (getItem(db, slug) ? itemImg(getItem(db, slug), 32) : null)), `${withJosa(names.join(', '), '을', '를')} 받았다!`, { dataset: { pkRoomPrize: room.id } }),
        el('div', { className: 'pk-dp-acts' }, [
          next ? ptButton('다음 방으로 간다', { tone: 'main', dataset: { pkRoomNext: next.id }, onClick: tapOnce(() => openRoom(next.id)) }) : null,
          ptButton('방 고르기', { dataset: { pkRoomList: '1' }, onClick: tapOnce(() => openHouse()) }),
        ]),
      ])],
    });
    ctx.openModal(backdrop);
  }

  /** The board as tiles. A press on one walks there; the arrow keys and the pad go one step. */
  function drawRoom(game) {
    const { room, board } = game;
    const rows = rowsNow(room, board);
    const doors = numbersFound(room, board);
    const tiles = rows.flatMap((row, y) => [...row].map((_, x) => {
      const at = [x, y];
      const lit = isLit(room, board, at);
      const tile = tileNow(room, board, at);
      const me = sameAt(board.at, at);
      const [cls, nameKo] = TILE[tile] || ['', '바닥'];
      const burns = tile === 'L' && board.lit.includes(String(at));
      return el('span', { className: `pk-dp-tile ${lit ? cls : 'is-dark'} ${burns ? 'is-lit' : ''} ${me ? 'is-me' : ''}`, title: lit && cls ? nameKo : null, dataset: { pkSpot: `${x},${y}` } },
        lit && !me && TILE_ICON[tile] ? [el('b', { text: TILE_ICON[tile] })] : []);
    }));
    const around = Object.entries(DIR_KO).map(([dir, ko]) => {
      const at = [board.at[0] + DIRS[dir][0], board.at[1] + DIRS[dir][1]];
      return `${ko} ${isLit(room, board, at) ? (TILE[tileNow(room, board, at)] || ['', '바닥'])[1] : '어둠'}`;
    });
    const question = questionOf(room, board);
    return [
      info([board.scroll ? `암호 “${room.password}”` : '두루마리를 찾자',
        room.kind === 'numbers' ? `찾은 숫자 ${doors.map((n) => n ?? '?').join(' ')}` : '',
        room.kind === 'dark' ? `켠 등불 ${board.lit.length}/${room.rows.join('').split('L').length - 1}` : '',
        room.kind === 'rocks' ? `메운 구멍 ${board.filled.length}/${room.rows.join('').split('O').length - 1}` : '',
        room.kind === 'quiz' ? `맞힌 문제 ${board.met}/${room.quiz.length}` : ''].filter(Boolean).join(' · ')),
      el('div', { className: 'pk-dp-rocks pk-dp-room-board', role: 'img', style: `--cols:${rows[0].length}`, 'aria-label': `${room.titleKo}. 지금 ${placeKo(board.at)}. ${around.join(', ')}`,
        onClick: (ev) => {
          const spot = ev.target.closest('[data-pk-spot]')?.dataset.pkSpot.split(',').map(Number);
          if (spot && !game.done && !question && !board.coding) game.act({ to: spot });
        } }, tiles),
      question ? el('div', { className: 'pk-dp-ways pk-dp-asked', role: 'group', 'aria-label': question.askKo }, question.options.map((text, i) => el('button', {
        type: 'button', className: 'pk-dp-way', dataset: { pkAnswer: i, pkDp: `answer-${i}`, pkPick: '1' }, onClick: tapOnce(() => game.act({ answer: i })),
      }, [el('strong', { text })]))) : null,
      board.coding && !game.done ? el('p', { className: 'pk-dp-code', role: 'status', text: game.typed.padEnd(codeOf(room).length, '_') }) : null,
      board.coding && !game.done ? el('div', { className: 'pk-dp-keys', role: 'group', 'aria-label': '숫자' }, [...'1234567890'].map((n) => ptButton(n, {
        dataset: { pkNumber: n, pkDp: `number-${n}`, pkPick: '1' }, onClick: () => game.type(n),
      }))) : null,
      game.done || question || board.coding ? null : pads(game, '걷기'),
      room.kind === 'rocks' && !game.done ? ptButton(`되돌리기 ${board.past.length}`, { disabled: !board.past.length, dataset: { pkUndo: '1', pkDp: 'undo' }, onClick: () => game.act({ undo: true }) }) : null,
    ];
  }

  function openRoom(id, line = '') {
    const cfg = house();
    const room = roomDef(db, id);
    if (!room || ctx.isBusy()) return;
    ensureStyle();
    const rs = ctx.rs();
    const free = isRoomSolved(db, rs, id);
    if (free || !boards.has(id)) boards.set(id, newRoom(room));
    const game = { room, board: boards.get(id), done: false, typed: '' };
    const say = ptSay(line || roomNeedKo(db, rs, room) || room.hintKo, { dataset: { pkPuzzleSay: '1' }, 'aria-live': 'polite' });
    const stage = el('div', { className: 'pk-dp-stage has-board' });
    const acts = el('div', { className: 'pk-dp-acts' });
    const { backdrop, panel } = facModal({
      cls: 'pk-dp', name: 'dungeon-puzzle', title: `${room.nameKo} · ${room.titleKo}`, subtitle: `${cfg.titleKo}${free ? ' · 연습' : ''}`, size: 'pk-modal-md', onClose: () => openHouse(),
      bodyChildren: [el('div', { className: 'pk-dp-stack' }, [say, stage, acts])],
    });
    panel.dataset.pkPuzzle = id;
    const again = () => { boards.set(id, newRoom(room)); openRoom(id); };
    const paint = () => {
      const key = panel.contains(document.activeElement) ? document.activeElement.dataset.pkDp : null;
      stage.replaceChildren(...drawRoom(game).filter(Boolean));
      acts.replaceChildren(...[
        ptButton('처음부터', { dataset: { pkPuzzle: 'reset', pkDp: 'reset' }, onClick: again }),
        free || game.done ? null : skipButton((cost) => askWayAround({
          titleKo: `${cfg.titleKo} ${room.nameKo}`, cost, back: (text) => openRoom(id, text), run: (r) => skipRoom(db, r, id, ctx.devOn()),
          done: (res) => { boards.delete(id); showPrize(room, res, true); },
        })),
        ptButton('나가기', { dataset: { pkPuzzle: 'leave', pkDp: 'leave' }, onClick: () => openHouse() }),
      ].filter(Boolean));
      if (key) (panel.querySelector(`[data-pk-dp="${key}"]:not(:disabled)`) || panel).focus({ preventScroll: true });
    };
    game.act = async (move) => {
      if (game.done) return;
      const res = actRoom(db, rs, room, game.board, move);
      game.done = res.done;
      if (!game.board.coding || move.code !== undefined) game.typed = '';
      const question = questionOf(room, game.board);
      const text = question ? question.askKo : res.textKo;
      if (text) say.firstChild.textContent = text;
      if (!res.done || free) {
        if (isOpen(panel)) paint();
        return;
      }
      const prize = solveRoom(db, rs, id, game.board);
      boards.delete(id);
      await saved(); // kept before it is told
      if (isOpen(panel) && prize.ok) showPrize(room, prize, false);
    };
    game.type = (n) => {
      game.typed += n;
      if (game.typed.length >= codeOf(room).length) game.act({ code: game.typed });
      else paint();
    };
    game.go = (dir) => game.act({ dir });
    panel.addEventListener('keydown', (ev) => {
      if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
      const dir = KEYS[ev.key];
      const nth = /^[0-9]$/.test(ev.key) ? [...stage.querySelectorAll('[data-pk-pick]:not(:disabled)')].at(Number(ev.key) - 1) : null;
      if (!dir && !nth) return;
      ev.preventDefault();
      ev.stopPropagation();
      if (nth) nth.click();
      else if (!questionOf(room, game.board) && !game.board.coding) game.go(dir);
    });
    ctx.openModal(backdrop);
    paint();
    panel.tabIndex = -1;
    panel.focus({ preventScroll: true });
  }

  /* ---------------- the ship, and the ruins under the sea ---------------- */

  /** The window of both: `draw()` → nodes, `footer()` → buttons, `go(dir)` for the arrow keys. */
  function openWalk({ name, id, title, subtitle, line, draw, footer, go = null }) {
    ensureStyle();
    const say = ptSay(line, { dataset: { pkPuzzleSay: '1' }, 'aria-live': 'polite' });
    const stage = el('div', { className: 'pk-dp-stage' });
    const acts = el('div', { className: 'pk-dp-acts' });
    const { backdrop, panel } = facModal({
      cls: 'pk-dp', name, title, subtitle, size: 'pk-modal-md', onClose: leaveWindow, bodyChildren: [el('div', { className: 'pk-dp-stack' }, [say, stage, acts])],
    });
    panel.dataset.pkPuzzle = id;
    const paint = (text = '') => {
      if (text) say.firstChild.textContent = text;
      if (!isOpen(panel)) return;
      const key = panel.contains(document.activeElement) ? document.activeElement.dataset.pkDp : null;
      stage.replaceChildren(...draw().filter(Boolean));
      stage.classList.toggle('has-board', Boolean(stage.querySelector(':scope > .pk-dp-rocks')));
      acts.replaceChildren(...footer().filter(Boolean), ptButton('나가기', { dataset: { pkPuzzle: 'leave', pkDp: 'leave' }, onClick: leaveWindow }));
      if (key) (panel.querySelector(`[data-pk-dp="${key}"]:not(:disabled)`) || panel).focus({ preventScroll: true });
    };
    panel.addEventListener('keydown', (ev) => {
      if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
      const dir = go && KEYS[ev.key];
      const nth = /^[1-9]$/.test(ev.key) ? stage.querySelectorAll('[data-pk-pick]:not(:disabled)')[ev.key - 1] : null;
      if (!dir && !nth) return;
      ev.preventDefault();
      ev.stopPropagation();
      if (nth) nth.click();
      else go(dir);
    });
    ctx.openModal(backdrop);
    paint();
    panel.tabIndex = -1;
    panel.focus({ preventScroll: true });
    return paint;
  }
  const wayButton = (key, name, note, onClick, props = {}) => el('button', { type: 'button', className: 'pk-dp-way', ...props, dataset: { pkDp: key, pkPick: '1', ...props.dataset }, onClick: tapOnce(onClick) }, [
    el('strong', { text: name }), note ? el('small', { text: note }) : null,
  ]);
  const waysOf = (label, ways) => el('div', { className: 'pk-dp-ways pk-dp-asked', role: 'group', 'aria-label': label }, ways.filter(Boolean));

  const shipVisit = (rs) => (facilityData(ctx) && frigateData(db) ? visitHere(db, rs, ctx.devOn()) : null);

  /** What is drawn on a tile of the ship: class, name, letter. */
  function shipTile(tile, place) {
    if (tile.person) return ['is-one', '사람', ''];
    if (tile.device) return ['is-device', '장치', ''];
    if (tile.warp) {
      if (!tile.warp.to) return place.outside ? ['is-door', '나가는 문', '문'] : ['is-shut', '닫힌 문', '×'];
      const to = place.nameOf(tile.warp.to[0]);
      return ['is-door', `${to.nameKo}${withJosa(to.nameKo, '으로', '로').slice(to.nameKo.length)} 가는 문`, to.mark];
    }
    if (tile.ch === '#' || tile.ch === 'P') return ['is-wall', '벽', ''];
    if (tile.barrier) return ['is-light', '빛의 벽', ''];
    if (tile.sw) return ['is-lever', '스위치', '●'];
    if (tile.pad) return ['is-pad', '워프 패널', ''];
    const rail = 'NSEW'.includes(tile.ch) ? ` rail-${tile.ch}` : '';
    if (tile.panel) return [`is-bridge${rail}`, tile.panel.up ? '올라간 다리' : '내려간 다리', ''];
    return [`${tile.h >= 3 ? 'is-high' : ''}${rail}`, tile.h >= 3 ? '높은 바닥' : '바닥', ''];
  }

  const SHIP_VIEW = [5, 4]; // tiles shown on each side of the player

  function openShip(visit, line = '') {
    if (!visit || ctx.isBusy()) return;
    const rs = ctx.rs();
    const data = frigateData(db);
    const solved = isFrigateSolved(db, rs, visit);
    enterFrigate(db, rs, visit);
    let over = false;
    let asking = false;
    let acting = false;
    let paint = null;
    const told = async (res) => {
      if (res.kind === 'device') asking = true;
      if (res.kind === 'solved') over = true;
      await saved(); // kept before it is told
      paint(res.textKo || (res.kind === 'room' ? `${placeOf(db, rs).nameKo}에 들어왔다.` : ''));
    };
    /** One after another until something happens. */
    const walk = async (dirs) => {
      if (acting || over || asking || !dirs.length) return;
      acting = true;
      let res = null;
      for (const dir of dirs) {
        res = walkFrigate(db, rs, dir);
        if (!res.ok || res.kind !== 'step') break;
      }
      await told(res);
      acting = false;
    };
    const go = (dir) => walk([dir]);

    const draw = () => {
      if (over) return [];
      const { run } = rs[db.region.id].frigate;
      const place = placeOf(db, rs);
      const [cols, rows] = SHIP_VIEW.map((n) => n * 2 + 1);
      const spots = Array.from({ length: cols * rows }, (_, i) => [run.x - SHIP_VIEW[0] + (i % cols), run.z - SHIP_VIEW[1] + Math.floor(i / cols)]);
      const nameAt = ([x, z]) => shipTile(tileOf(db, rs, x, z), place)[1];
      const heard = hintsHeard(db, rs);
      const around = Object.entries(DIRS).map(([dir, [dx, dy]]) => `${DIR_KO[dir]} ${nameAt([run.x + dx, run.z + dy])}`);
      return [
        info(`지금 ${place.nameKo}${place.left ? ` · 남은 빛의 벽 ${place.left}` : ''}${place.card ? ` · ${itemNameKo(db, data.card)} 있음` : ''}`),
        heard.length ? el('ul', { className: 'pk-dp-heard', 'aria-label': '들은 이야기' }, heard.map((text) => el('li', { text }))) : null,
        el('div', { className: 'pk-dp-rocks pk-dp-room-board', role: 'img', style: `--cols:${cols}`, dataset: { pkShip: place.id }, 'aria-label': `${place.nameKo}. ${around.join(', ')}`,
          onClick: (ev) => {
            const spot = ev.target.closest('[data-pk-spot]')?.dataset.pkSpot.split(',').map(Number);
            if (spot) walk(pathFrigate(db, rs, spot));
          } }, spots.map(([x, z]) => {
          const me = x === run.x && z === run.z;
          const [cls, nameKo, mark] = shipTile(tileOf(db, rs, x, z), place);
          return el('span', { className: `pk-dp-tile ${cls} ${me ? 'is-me' : ''}`, title: nameKo, dataset: { pkSpot: `${x},${z}` } }, mark && !me ? [el('b', { text: mark })] : []);
        })),
        asking ? waysOf('패스워드', [
          ...passwordsOf(db).map((word, i) => wayButton(`word-${i}`, word, '', async () => {
            const res = typePassword(db, rs, word);
            if (!res.ok || res.right) asking = false;
            await saved();
            paint(res.textKo || res.reason);
          }, { dataset: { pkWord: word } })),
          wayButton('word-no', '그만둔다', '', () => { asking = false; paint('장치에서 물러났다.'); }),
        ]) : pads({ go }, '걷기'),
      ];
    };
    const footer = () => (over ? [] : [
      ptButton('처음부터', { dataset: { pkPuzzle: 'reset', pkDp: 'reset' }, onClick: async () => {
        resetFrigate(db, rs);
        asking = false;
        await saved();
        paint('처음 자리로 돌아왔다.');
      } }),
      solved ? null : skipButton((cost) => askWayAround({
        titleKo: data.titleKo, cost, back: (text) => openShip(visit, text), run: (r) => skipFrigate(db, r, visit),
        done: () => { leaveWindow(); ctx.toast(`${data.titleKo}의 퍼즐을 건너뛰었어요.`); },
      })),
    ]);
    paint = openWalk({ name: 'dungeon-puzzle-ship', id: SHIP, title: data.titleKo, subtitle: '배의 안쪽', line: line || '배의 안쪽으로 가는 길을 찾자. 칸을 누르면 그곳까지 걷는다.', draw, footer, go });
  }

  const ruinsDone = (rs) => { const { floors } = ruinsData(db); return ruinsOf(db, rs).floors.includes(floors.at(-1).id); };
  const atRuins = (rs) => Boolean(facilityData(ctx) && ruinsData(db)) && ruinsHere(db, rs);
  const ruinsOpen = (rs) => atRuins(rs) && !ruinsLock(db, rs, ctx.devOn());

  function openRuins(line = '') {
    if (ctx.isBusy()) return;
    const rs = ctx.rs();
    const data = ruinsData(db);
    const lock = ruinsLock(db, rs, ctx.devOn());
    const meant = new Set(); // the lines whose meaning is shown
    let paint = null;
    const act = async (move, arg) => {
      const res = actRuins(db, rs, move, arg);
      if (!res.ok) {
        paint(res.reason);
        return;
      }
      if (res.kind === 'floor' || res.kind === 'out') meant.clear();
      await saved(); // kept before it is told
      const told = res.kind === 'read' ? '벽에 글이 새겨져 있다.' : res.textKo;
      paint([told, res.noticeKo, res.kind === 'out' ? '물살에 밀려 유적 밖으로 나왔다.' : ''].filter(Boolean).join(' '));
    };
    const steps = (n) => `${n}걸음`;

    const signOf = ({ i, heard, raw, read }) => (heard ? el('div', { className: 'pk-dp-carved', dataset: { pkSign: i } }, [
      ...raw.map((text) => el('p', { text })),
      ...(meant.has(i) ? read.map((text) => el('p', { className: 'is-read', text })) : [ptButton('뜻 보기', { dataset: { pkMean: i, pkDp: `mean-${i}` }, onClick: async () => {
        const res = meaningOf(db, rs, i);
        if (!res) return;
        meant.add(i);
        if (res.first) await saved();
        paint(res.first ? '글을 끝에서부터 거꾸로 읽으면 뜻이 통한다!' : '거꾸로 읽어 보았다.');
      } })]),
    ]) : wayButton(`sign-${i}`, `벽의 글 ${i + 1}`, `읽는다 · ${steps(STEPS.read)}`, () => act('read', i), { dataset: { pkRead: i } }));

    const draw = () => {
      const view = ruinsView(db, rs);
      if (!view) {
        return [
          info(lock || `안에서 ${data.limit}걸음을 걸으면 물살에 밀려나요.`),
          waysOf('입구 고르기', data.entrances.map(({ id, labelKo }, i) => wayButton(`in-${i}`, labelKo, '', async () => {
            const res = diveIn(db, rs, i, { devMode: ctx.devOn() });
            if (res.ok) await saved();
            paint(res.ok ? res.textKo : res.reason);
          }, { disabled: Boolean(lock), dataset: { pkEntrance: id } }))),
        ];
      }
      const { lap, kind } = view;
      const count = info(`${view.floor + 1}층 · 걸음 ${view.steps}/${view.limit}${view.left ? ` · 떨어진 도구 ${view.left}개` : ''}`);
      if (lap) {
        return [count, info(`모퉁이 ${lap.corner}/${CORNERS}`), waysOf('모퉁이', [
          wayButton('turn', '모퉁이를 돈다', '', () => act('corner', true), { dataset: { pkTurn: '1' } }),
          wayButton('straight', '돌지 않고 지나간다', '', () => act('corner', false), { dataset: { pkTurn: '0' } }),
        ])];
      }
      return [count, waysOf('할 일', [
        view.open ? wayButton('down', '아래층으로 내려간다', steps(STEPS.down), () => act('down')) : null,
        !view.open && kind === 'corners' ? wayButton('lap', '모퉁이가 여덟인 길을 걷는다', `모퉁이마다 ${steps(STEPS.leg)}`, () => act('lap')) : null,
        ...(!view.open && kind === 'strength' && !view.rock ? WALLS.map(([id, ko]) => wayButton(`wall-${id}`, `${withJosa(ko, '을', '를')} 따라간다`, view.looked.includes(id) ? '살펴보았다' : steps(STEPS.search), () => act('search', id), { dataset: { pkWall: id } })) : []),
        view.rock && !view.open ? wayButton('push', '바위를 괴력으로 민다', steps(STEPS.push), () => act('push')) : null,
        view.crown ? wayButton('crown', '가운데를 살펴본다', '', () => act('crown')) : null,
        view.left ? wayButton('pick', '떨어진 도구를 줍는다', steps(STEPS.pick), () => act('pick')) : null,
      ]), waysOf('벽의 글', view.signs.map(signOf))];
    };
    const askUp = () => {
      const { backdrop } = facAsk({
        name: 'dungeon-puzzle-up', title: data.titleKo, say: '물 위로 올라갈까요? 주운 도구는 그대로지만, 움직인 벽은 처음으로 돌아가요.', onClose: () => openRuins(),
        rows: [
          ['올라간다', { dataset: { pkUp: 'yes' }, onClick: tapOnce(async () => { swimOut(db, rs); await saved(); leaveWindow(); }) }],
          ['더 둘러본다', { dataset: { pkUp: 'no' }, onClick: () => openRuins() }],
        ],
      });
      ctx.openModal(backdrop);
    };
    const footer = () => {
      const view = ruinsView(db, rs);
      if (!view) return [];
      return [
        view.open || view.kind === 'crown' ? null : skipButton((cost) => askWayAround({
          titleKo: `${data.titleKo} ${view.floor + 1}층`, cost, back: openRuins, run: (r) => skipRuins(db, r), done: () => openRuins(data.openKo),
        })),
        ptButton('물 위로', { dataset: { pkPuzzle: 'up', pkDp: 'up' }, onClick: askUp }),
      ];
    };
    const inside = Boolean(ruinsView(db, rs));
    paint = openWalk({ name: 'dungeon-puzzle-ruins', id: RUINS, title: data.titleKo, subtitle: '바다 밑', line: line || (inside ? '유적 안이다. 아까 있던 자리에서 이어진다.' : '바다 밑에 유적이 잠들어 있다. 어디로 들어갈까?'), draw, footer });
  }

  /** What the two places say about themselves: `[id, label, sub, is there something left]`. */
  const placesHere = (rs) => {
    const visit = shipVisit(rs);
    return [
      visit && { id: SHIP, label: frigateData(db).titleKo, todo: !isFrigateSolved(db, rs, visit), sub: isFrigateSolved(db, rs, visit) ? '다시 걸어 보기' : '안쪽으로 가는 길 찾기' },
      atRuins(rs) && { id: RUINS, label: ruinsData(db).titleKo, todo: ruinsOpen(rs) && !ruinsDone(rs), sub: ruinsLock(db, rs, ctx.devOn()) || (ruinsDone(rs) ? '다시 들어가 보기' : '유적 살펴보기') },
    ].filter(Boolean);
  };

  const buttonOf = () => ctx.stageUI.stageEl?.querySelector(`:scope > .pk-puzzle-open[data-pk-facility="${ID}"]`);

  return {
    kind: 'dungeonPuzzle',
    facilities: [ID],
    opens: (id) => (id === HOUSE ? Boolean(house()) : id === SHIP || id === RUINS ? placesHere(ctx.rs()).some((p) => p.id === id) : PUZZLES.includes(id) && Boolean(cfgOf(id)?.stages.length)),
    open(id) {
      if (id === HOUSE || (id === ID && inHouse(ctx.rs()))) {
        openHouse();
        return;
      }
      const place = placesHere(ctx.rs()).find((p) => (id === ID ? p.todo : p.id === id));
      if (place) {
        if (place.id === SHIP) openShip(shipVisit(ctx.rs()));
        else openRuins();
        return;
      }
      const todo = id === ID ? here(ctx.rs()).find((p) => !isPuzzleSolved(ctx.rs(), p)) : id;
      if (todo) openPuzzle(todo);
    },
    /** A puzzle without a stage of its own is played on the floor of its Gym (ui/gym_puzzle.mjs), not in a window. */
    quick(rs) {
      const town = ctx.townHere(rs)?.id;
      if (inHouse(rs)) return [{ id: HOUSE, label: house().titleKo, sub: nextRoom(db, rs, ctx.devOn()) ? '숨겨진 장치 풀기' : '방 다시 보기' }];
      return [...placesHere(rs).map(({ id, label, sub }) => ({ id, label, sub })), ...PUZZLES.filter((id) => cfgOf(id)?.stages.length && reachable(rs, id) && ((town && cfgOf(id).town === town) || here(rs).includes(id)))
        .map((id) => ({ id, label: cfgOf(id).titleKo, sub: isPuzzleSolved(rs, id) ? '다시 풀어 보기' : '퍼즐' }))];
    },
    leave() {
      buttonOf()?.remove();
    },
    /** A story scene has no room for facilities in its panel, so the way to an unsolved puzzle stands on the picture. */
    onView(rs) {
      const old = buttonOf();
      if (rs.activeBattle || !(inHouse(rs) ? nextRoom(db, rs, ctx.devOn()) : here(rs).some((id) => !isPuzzleSolved(rs, id)) || placesHere(rs).some((p) => p.todo))) {
        old?.remove();
        return;
      }
      if (old) return;
      ensureStyle();
      ctx.stageUI.stageEl.append(el('button', {
        type: 'button', className: 'pk-puzzle-open', dataset: { pkFacility: ID }, text: '퍼즐 풀기', onClick: (ev) => { ev.stopPropagation(); this.open(ID); },
      }));
    },
    blocksSpeed: () => (document.querySelector('[data-pk-modal^="dungeon-puzzle"]') ? '풀던 퍼즐을 마치면 이어서 나아가요' : ''),
  };
}
