/** One window for the puzzles in the way of the story (engine/kanto_puzzle.mjs): it draws the board, takes taps, arrow and number keys, and tells what happened. */
import { isOpen } from './menu_kit.mjs';
import {
  actPuzzle, brailleLetter, brailleOf, cansBeside, DIRS, dotsKo, isPuzzleSolved, practiceOf, puzzleCfg, puzzleNeedKo, puzzleOf, PUZZLES, resetPuzzle, rockSpot,
  roomPads, skipPuzzle, spinSpot, towerView,
} from '../engine/kanto_puzzle.mjs';
import { itemNameKo } from '../engine/item_sources.mjs';
import { withJosa } from '../engine/josa.mjs';
import { canPay, costTag } from '../engine/points.mjs';
import { gateOpen } from '../engine/town_services.mjs';
import { PUZZLE_CSS } from './dungeon_puzzle_style.mjs';
import { el } from './menus.mjs';
import { facAsk, facModal } from './pt_fac.mjs';
import { ptButton, ptSay } from './pt_kit.mjs';
import { nearestTo } from './radar.mjs';
import { facilityData } from './town_services.mjs';

const ID = 'dungeon_puzzle';
const DIR_KO = { up: '위', left: '왼쪽', down: '아래', right: '오른쪽' };
const DIR_ICON = { up: '▲', left: '◀', down: '▼', right: '▶' };
const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
const ROOMS_KO = ['문 앞', '1F', 'B1F', 'B2F', 'B3F', 'B4F'];
const ROCK_REACH = 20; // a boulder is 24 pixels on a phone: a press this near to its middle still means it
const PX = 16; // a tile of the arrow floor in the numbers of `drawFloor`; the style shows it at 8 to 16

function ensureStyle() {
  if (document.getElementById('pk-puzzle-style')) return;
  const style = document.createElement('style');
  style.id = 'pk-puzzle-style';
  style.textContent = PUZZLE_CSS;
  document.head.appendChild(style);
}

const info = (text) => el('p', { className: 'pk-dp-info', text });
const placeKo = ([x, y]) => `${y + 1}행 ${x + 1}열`;
const sameAt = (a, b) => a[0] === b[0] && a[1] === b[1];

/** One braille cell of six dots. `name` is what a screen reader says. */
const brailleCell = (cell, name = dotsKo(cell)) => el('span', { className: 'pk-dp-cell', role: 'img', 'aria-label': name }, [1, 4, 2, 5, 3, 6].map((n) => el('i', { className: cell.includes(n) ? 'is-on' : '' })));
const brailleSign = (text, { small = false } = {}) => el('div', { className: `pk-dp-sign ${small ? 'is-small' : ''}`, role: 'group', 'aria-label': '벽에 새겨진 점자' }, brailleOf(text)
  .map((cell) => (cell.length ? brailleCell(cell) : el('span', { className: 'pk-dp-gap' }))));

const PART_OF = { 초성: 'first', 모음: 'vowel', 받침: 'last' };
/** The table to read the signs with. It can be folded away. */
const brailleTable = (cfg, open, onToggle) => el('details', { className: 'pk-dp-table', open, onToggle: (ev) => onToggle(ev.currentTarget.open) }, [
  el('summary', { text: '점자표' }),
  ...cfg.table.map(([title, letters]) => el('section', {}, [
    el('h4', { text: title }),
    el('ul', { className: 'pk-dp-letters' }, letters.map((ko) => {
      const cells = brailleLetter(PART_OF[title], ko);
      return el('li', {}, [el('b', { 'aria-hidden': 'true', text: ko }), ...cells.map((cell, i) => brailleCell(cell, i ? dotsKo(cell) : `점자 ${ko}, ${dotsKo(cell)}`))]);
    })),
  ])),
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
      const cost = costNow();
      const poor = !canPay(ctx.api, cost);
      const have = ctx.api?.points?.balance?.();
      const poorKo = Number.isFinite(have) ? `건너뛰기 · ${cost - Math.max(0, Math.floor(have))} P가 모자라요` : `건너뛰기 ${cost} P · 포인트가 모자라요`;
      return [
        game.done ? ptButton('다시 풀어 보기', { dataset: { pkPuzzle: 'again', pkDp: 'again' }, onClick: () => openPuzzle(id, { practice: true }) })
          : ptButton('처음부터', { dataset: { pkPuzzle: 'reset', pkDp: 'reset' }, onClick: async () => {
            game.board = resetPuzzle(rs, id);
            game.local = {};
            if (!free) await saved();
            tell(cfg.lines.start);
            game.paint();
          } }),
        free || game.done ? null : ptButton(poor ? poorKo : `건너뛰기${costTag(cost).replace(' ·', '')}`, { disabled: poor, dataset: { pkPuzzle: 'skip', pkDp: 'skip' }, onClick: () => askSkip(id, cost) }),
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

  /** The way around costs points, so it is asked once. */
  function askSkip(id, cost) {
    const cfg = cfgOf(id);
    let gone = false;
    const { backdrop } = facAsk({
      name: 'dungeon-puzzle-skip', title: '건너뛰기', say: `${cfg.titleKo} 퍼즐을 건너뛸까요?${cost ? ` ${cost} P가 들어요.` : ''}`, onClose: () => openPuzzle(id),
      rows: [
        ['건너뛴다', { dataset: { pkPuzzleSkip: 'yes' }, onClick: async () => {
          if (gone) return;
          gone = true;
          const res = await ctx.payFor({ cost, reasonKo: '포켓몬 퍼즐 건너뛰기', whatKo: '퍼즐을 건너뛰려면', run: (r) => skipPuzzle(r, id) });
          gone = false;
          if (!res) return;
          if (!res.ok) {
            openPuzzle(id, { line: res.reason });
            return;
          }
          await saved();
          leaveWindow();
          ctx.toast(`${cfg.placeKo}의 퍼즐을 건너뛰었어요.`);
        } }],
        ['직접 풀어 본다', { dataset: { pkPuzzleSkip: 'no' }, onClick: () => openPuzzle(id) }],
      ],
    });
    ctx.openModal(backdrop);
  }

  const buttonOf = () => ctx.stageUI.stageEl?.querySelector(':scope > .pk-puzzle-open');

  return {
    kind: 'dungeonPuzzle',
    facilities: [ID],
    opens: (id) => PUZZLES.includes(id) && Boolean(cfgOf(id)?.stages.length),
    open(id) {
      const todo = id === ID ? here(ctx.rs()).find((p) => !isPuzzleSolved(ctx.rs(), p)) : id;
      if (todo) openPuzzle(todo);
    },
    /** A puzzle without a stage of its own is played on the floor of its Gym (ui/gym_puzzle.mjs), not in a window. */
    quick(rs) {
      const town = ctx.townHere(rs)?.id;
      return PUZZLES.filter((id) => cfgOf(id).stages.length && reachable(rs, id) && ((town && cfgOf(id).town === town) || here(rs).includes(id)))
        .map((id) => ({ id, label: cfgOf(id).titleKo, sub: isPuzzleSolved(rs, id) ? '다시 풀어 보기' : '퍼즐' }));
    },
    leave() {
      buttonOf()?.remove();
    },
    /** A story scene has no room for facilities in its panel, so the way to an unsolved puzzle stands on the picture. */
    onView(rs) {
      const old = buttonOf();
      if (rs.activeBattle || !here(rs).some((id) => !isPuzzleSolved(rs, id))) {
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
