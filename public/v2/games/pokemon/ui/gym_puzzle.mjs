/**
 * The floor of a Gym on the stage itself (engine/gym_puzzle.mjs): it owns the screen from the Gym's door to its leader. The whole floor is in
 * sight, fingers and the wheel zoom it (`watchView`); a Gym already won is open for a visit: whoever is spoken to only talks (`talkKo`). A tap says where to go or what to use (engine/gym_route.mjs finds the way), and what can be done from here is on the buttons below as
 * well. On ice one tap is one slide. Whoever sees the player battles right there. `ui/gym_paint.mjs` draws it. The keys walk tile by tile.
 */
import {
  actGym, BACK, DIRS, clockStage, freshBoard, GYM_PUZZLE_KO, GYM_SKIP_COST, gymBeaten, gymBoard, gymPuzzleOf, gymPuzzleOpen, leaveGymBoard, moveGym, newBoard,
  pairAgain, personAt, resetGymBoard, roomOf, solveGymPuzzle, thingAt, tileAt,
} from '../engine/gym_puzzle.mjs';
import { arrowAt, iceAt, iceLeft, isFenced, isFloorKind, shutTone } from '../engine/gym_floors.mjs';
import { answerQuiz, besideCan, isGateOpen } from '../engine/gym_locks.mjs';
import { isStuck } from '../engine/gym_machines.mjs';
import { gymKindOf } from '../engine/gym_registry.mjs';
import { besideTile, floodGym, litAt, nearestTile, pathToTile, reachableTargets, slidesFrom, stepToward } from '../engine/gym_route.mjs';
import { withJosa } from '../engine/josa.mjs';
import { costTag } from '../engine/points.mjs';
import { formatStoryText, trainerScene } from '../engine/story.mjs';
import { el } from './assets.mjs';
import { ARROW_FAR, createGymPainter } from './gym_paint.mjs';
import { GYM_PUZZLE_CSS } from './gym_puzzle_style.mjs';
// the kinds with pictures of their own: each registers itself
import './gym_kind_directed_rides.mjs';
import './gym_kind_lily_pads.mjs';
import './gym_kind_wind_gusts.mjs';
import { facAsk } from './pt_fac.mjs';

const DIR_KO = { u: '위로', l: '왼쪽으로', d: '아래로', r: '오른쪽으로' };
const SIDE_KO = { u: '위쪽', l: '왼쪽', d: '아래쪽', r: '오른쪽' };
const SIDE_SIGN = { 위쪽: '▲', 왼쪽: '◀', 아래쪽: '▼', 오른쪽: '▶' };
const KEYS = { ArrowUp: 'u', ArrowDown: 'd', ArrowLeft: 'l', ArrowRight: 'r', KeyW: 'u', KeyS: 'd', KeyA: 'l', KeyD: 'r' };
const ACT_KEYS = new Set(['Enter', 'NumpadEnter', 'Space', 'KeyZ']);
/** The view of a DS: so many of the game's pixels across, more or less, so that each is a whole number of the screen's. */
const DS_W = 256;
const STEP_MS = 150;
const ROUTE_MS = 95; // a step on the way to a tapped tile
const CART_MS = 62; // a cart over one tile
const RIPPLE_MS = 340;
const LOOK_MS = 480; // the sign over a trainer's head
const TICK_MS = 520;
const SAVE_MS = 900; // a walk is saved when it rests
/** A finger may miss what it means by so much (page pixels); on floor that can be walked on itself, by little more than a tile. */
const FINGER = 22;
const GOALS = 4;
const GLIDE_MS = 90; // a tile on the arrows of light, all of a long way in no more than so much:
const GLIDE_MOST_MS = 900;
const GATE_MS = 200; // a turnstile by a quarter: what is pressed meanwhile is dropped
/** Narrower than this a floor of many tiles begins close by (`near` of the data). */
const NARROW = 600;
/** So far (page pixels) a mouse or a finger goes before it is no tap any more but moves the view. */
const DRAG = { mouse: 6, touch: 8 };
const WHEEL_ZOOM = 0.01; // for a unit of a pinch on a trackpad
const WHEEL_MOST = 30; // a notch of a mouse wheel is a large one
const LINE_PX = 16; // wheels that count in lines
const GRIP_MS = 400; // a pinch that rests longer begins anew
const LATCH_MS = 250; // the wheel that came to the edge of the floor does not run on into the page

const HOW = {
  clock: '트레이너를 누르면 걸어가 승부한다. 이길 때마다 꽃시계 바늘이 돌아 다리가 된다.',
  dark_doors: '바닥을 눌러 손전등으로 둘러보자. 빛나는 무늬와 같은 무늬의 문으로 들어가면 된다.',
  bags_tires: '샌드백을 누르면 걸어가서 민다. 레일을 따라 미끄러져 타이어 더미를 무너뜨린다.',
  water_levels: '주황, 초록, 파랑 버튼을 누르면 걸어가 밟는다. 물 높이를 바꿔 나무판을 건너자.',
  moving_platforms: '승강기를 누르면 걸어가 올라탄다. 화살표가 가리키는 쪽으로 움직인다.',
  ice_snowballs: '빛나는 얼음길을 누르면 한 번 미끄러진다. 내리막에서 속도가 붙으면 눈덩이도 부순다.',
  rotating_gears: '스위치를 누르면 걸어가 밟는다. 초록과 파랑은 반의반 바퀴, 빨강은 반 바퀴 돈다.',
  web_carts: '거미 카트를 누르면 걸어가 올라탄다. 레버를 당기면 카트가 지나갈 줄이 바뀐다.',
  invisible_floor: '바닥이 보이지 않는다. 어두운 곳을 누르면 그쪽으로 한 걸음씩 조심스레 나아간다.',
  waterfall_winch: '거센 폭포 소리가 울린다. 맨 위에 있는 손잡이를 돌리면 폭포를 멈출 수 있다.',
  ice_blocks: '빛나는 얼음길을 누르면 한 번 미끄러진다. 미끄러져 부딪힌 얼음은 그쪽으로 밀려난다.',
  lava_platforms: '발판의 화살표를 밟으면 그쪽으로 움직이고, 가운데 단추를 밟으면 반의반 바퀴 돈다.',
  trash_cans: '쓰레기통을 누르면 걸어가 뒤져 본다. 나란히 있는 두 통에 숨은 스위치를 찾자.',
  cut_trees: '길을 막은 작은 나무를 누르면 걸어가 벤다. 어디로 들어갈지 골라 보자.',
  warp_rooms: '워프 패널을 누르면 걸어가 올라탄다. 패널은 둘씩 이어져 있어 되돌아올 수도 있다.',
  invisible_walls: '보이지 않는 벽이 길을 막고 있다. 부딪힌 벽은 표시되니 하나씩 찾아가자.',
  quiz_doors: '퀴즈 머신을 누르면 문제가 나온다. 맞히면 문이 열리고, 틀리면 트레이너와 싸운다.',
  spin_tiles: '화살표 바닥을 누르면 걸어가 밟는다. 노란 바닥에 닿을 때까지 빙글빙글 돌며 간다.',
  museum_paths: '전시대 사이의 길을 골라 관장에게 가자. 트레이너의 눈길을 피하면 그냥 지나갈 수 있다.',
  lit_floor: '스위치를 누르면 걸어가 밟는다. 밟고 있는 동안 통로가 밝고, 이긴 트레이너 둘레도 밝아진다.',
  colour_fences: '스위치를 누르면 걸어가 밟는다. 밟을 때마다 닫힌 울타리와 열린 울타리가 서로 바뀐다.',
  floor_holes: '구멍을 누르면 걸어가 아래층으로 내려간다. 김이 세게 솟는 곳에 서면 위층으로 올라간다.',
  ability_doors: '이 방의 트레이너를 이기면 문이 열린다. 문패를 보고 다음 방을 골라 보자.',
  turnstiles: '회전문을 누르면 걸어가 민다. 노란 화살표가 가리키는 쪽으로 반의반 바퀴 돈다.',
  arrow_switches: '화살표를 누르면 별빛을 타고 끝까지 흘러간다. 별 스위치는 화살표의 방향을 바꾼다.',
  thin_ice: '얇은 얼음을 모두 한 번씩만 밟으면 계단이 열린다. 금 간 얼음을 또 밟으면 떨어진다.',
  runway: '런웨이를 따라 걸어가자. 모델을 이길 때마다 그다음 조명이 켜진다.', // by the theme, where a place is played in a way of its own
};
/** The very first floor of somebody says how it is walked on at all. */
const FIRST_KO = '맵의 바닥을 누르면 그리로 걸어가요. 전시대 사이의 길을 골라 관장에게 가 보세요.';
/** What the row of goals says while there is none. */
const NONE_KO = { ice_snowballs: '눈밭 끝에 서면 미끄러질 얼음길이 빛나요', slides: '빛나는 얼음길을 누르면 한 번 미끄러져요', dark_doors: '맵에서 가 볼 곳을 눌러요', ice_blocks: '얼음 앞에 서면 미끄러질 얼음길이 빛나요', invisible_floor: '어두운 곳을 누르면 그쪽으로 한 걸음 내디뎌요',
  lit_floor: '어두운 바닥도 누르면 걸어갈 수 있어요', runway: '런웨이를 누르면 그리로 걸어가요', thin_ice: '얼음을 누르면 한 번에 세 칸까지 걸어가요' };
/** Why the way does not lead there, by the kind of the floor. */
const NO_WAY_KO = { spin_tiles: '한 번에 가기에는 멀다. 화살표를 살피며 조금씩 나아가 보자.', turnstiles: '회전문 너머다. 회전문을 하나씩 밀어 길을 내 보자.', arrow_switches: '그쪽으로는 별빛이 흐르지 않는다. 다른 화살표를 타 보자.',
  thin_ice: '한 번에 얇은 얼음 세 칸까지만 갈 수 있다. 금 간 얼음을 피해 조금씩 나아가 보자.', colour_fences: '울타리가 길을 막고 있다. 스위치를 밟으면 열린다.' };
const FENCE_KO = { r: '빨간 울타리', b: '파란 울타리' };
const WATER_KO = ['주황 버튼 (낮음)', '초록 버튼 (중간)', '파랑 버튼 (높음)'];
const SWITCH_KO = { g: '초록 스위치', b: '파란 스위치', r: '빨간 스위치' };
const LEADER_KO = '관장';
const LEVER_KO = ['파란 레버', '빨간 레버'];
const MARK_KO = { circle: '동그라미', square: '네모', triangle: '세모', sun: '해', donut: '도넛', moon: '달', star: '별', heart: '하트' };
const LEVEL_KO = ['낮아졌다', '중간이 되었다', '높아졌다'];
const LOOK_KO = {
  guide: '이 체육관의 안내원이다. 관장은 가장 안쪽에서 기다리고 있다.',
  statue: '포켓몬 석상이다. 이 체육관에서 이긴 트레이너들의 이름이 새겨져 있다.',
  snowball: '커다란 눈덩이다. 멈춰 선 채로는 꿈쩍도 하지 않는다.',
  tire: '타이어가 높이 쌓여 있다. 샌드백을 부딪히면 무너질 것 같다.',
  block: '커다란 얼음덩이다. 미끄러져 와서 부딪히면 밀릴 것 같다.',
  stuck: '얼음덩이가 단단히 얼어붙어 꿈쩍도 하지 않는다.',
  lever: '줄의 갈림길을 바꾸는 레버다.',
  winch: '폭포를 여닫는 손잡이다. 이미 끝까지 돌아가 있다.',
  deaf: '폭포 소리가 너무 커서 말이 들리지 않는 것 같다.',
  can: '쓰레기뿐이다. 다른 통을 뒤져 보자.',
  tree: '작은 나무가 길을 막고 있다. 바로 앞까지 가면 벨 수 있다.',
  quiz: '퀴즈 머신이다. 이미 문이 열려 있다.',
  glass: '여기에는 보이지 않는 벽이 있다.',
  arm: '회전문이 벽에 걸려 그쪽으로는 돌지 않는다.',
  star: '화살표의 방향을 바꾸는 별 스위치다. 바로 앞까지 가면 누를 수 있다.',
  nothing: '특별한 것은 없다.',
};
/** The rooms of a floor of three by three, and the corners of one. */
const ROOM_KO = ['왼쪽 위', '가운데 위', '오른쪽 위', '왼쪽', '한가운데', '오른쪽', '왼쪽 아래', '가운데 아래', '오른쪽 아래'];
const NO_FIGHTER_KO = '싸울 수 있는 포켓몬이 없어요. 체육관에서 나가 포켓몬을 쉬게 해 주세요.';
/** In a Gym already won nobody battles: what is said of battles there, and what instead. */
const VISIT_KO = [['걸어가 승부한다. 이길 때마다', '걸어가 말을 건다. 한 명씩 만날 때마다'], ['트레이너를 이기면', '트레이너에게 말을 걸면'], ['이긴 트레이너 둘레', '말을 건 트레이너 둘레'], ['모델을 이길 때마다', '모델에게 말을 걸 때마다'],
  ['맞히면 문이 열리고, 틀리면 트레이너와 싸운다', '맞히거나 트레이너에게 말을 걸면 문이 열린다'], ['트레이너의 눈길을 피하면 그냥 지나갈 수 있다', '트레이너에게 말을 걸어 볼 수도 있다'], ['누르면 승부할 수', '누르면 말을 걸 수']];

function ensureStyle() {
  if (document.getElementById('pk-gym-puzzle-style')) return;
  document.head.appendChild(Object.assign(document.createElement('style'), { id: 'pk-gym-puzzle-style', textContent: GYM_PUZZLE_CSS }));
}

const still = () => Boolean(globalThis.__pkFastAnim) || Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

/**
 * Fingers, the wheel and the mouse on the picture. `move({ x, y, dx, dy, f })` = the point now at `x`, `y` came by `dx`, `dy` and everything is `f` times as
 * large round it; `canMove(dx, dy)` = whether the view can go there (any way without them); `dragged()` = this was no tap. Ends with `signal`.
 */
function watchView(canvas, { move, canMove, dragged, signal }) {
  const on = (type, run, passive = true) => canvas.addEventListener(type, run, { passive, signal });
  const point = ({ clientX, clientY }) => { const box = canvas.getBoundingClientRect(); return { x: clientX - box.left, y: clientY - box.top }; };
  const spread = ([a, b]) => { const [p, q] = [point(a), point(b)]; return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, far: Math.max(1, Math.hypot(p.x - q.x, p.y - q.y)) }; };
  const stop = (ev) => { if (ev.cancelable) ev.preventDefault(); };
  let sum = null; // what came since the last picture
  const soon = (more) => {
    if (sum) { sum = { ...more, dx: sum.dx + more.dx, dy: sum.dy + more.dy, f: sum.f * more.f }; return; }
    sum = more;
    requestAnimationFrame(() => { const all = sum; sum = null; if (!signal.aborted) move(all); });
  };
  let one = null; // the finger or the mouse that may drag: where it was last
  let two = null; // the two that pinch
  let wheeled = -LATCH_MS;
  let scale = 0; // of Safari's own pinch on a trackpad
  /** One of them went on: past the first few pixels the view goes along. True = it did. */
  const drag = (at, least) => {
    const [dx, dy] = [at.x - one.x, at.y - one.y];
    if (!one.far) {
      if (Math.hypot(dx, dy) < least || !canMove()) return false;
      one = { ...at, far: true };
      dragged();
      return true;
    }
    one = { ...at, far: true };
    soon({ ...at, dx, dy, f: 1 });
    return true;
  };
  on('pointerdown', (ev) => {
    if (!ev.isPrimary) return;
    dragged(false);
    if (ev.pointerType === 'mouse') one = ev.button === 0 ? point(ev) : null;
  });
  on('pointermove', (ev) => {
    if (ev.pointerType !== 'mouse' || !one || !(ev.buttons & 1)) return;
    if (drag(point(ev), DRAG.mouse) && !canvas.hasPointerCapture(ev.pointerId)) canvas.setPointerCapture(ev.pointerId);
  });
  for (const type of ['pointerup', 'pointercancel']) on(type, (ev) => { if (ev.pointerType === 'mouse') one = null; });
  on('touchstart', (ev) => {
    const touches = ev.targetTouches;
    one = touches.length === 1 ? point(touches[0]) : null;
    two = touches.length === 2 ? spread(touches) : null;
    if (!two) return;
    dragged();
    stop(ev);
  }, false);
  on('touchmove', (ev) => {
    const touches = ev.targetTouches;
    if (two && touches.length === 2) {
      const now = spread(touches);
      soon({ x: now.x, y: now.y, dx: now.x - two.x, dy: now.y - two.y, f: now.far / two.far });
      two = now;
      stop(ev);
    } else if (one && touches.length === 1 && drag(point(touches[0]), DRAG.touch)) stop(ev);
  }, false);
  for (const type of ['touchend', 'touchcancel']) {
    on(type, (ev) => {
      const touches = ev.targetTouches;
      if (two || one?.far) stop(ev); // no click of it
      two = null;
      one = touches.length === 1 ? { ...point(touches[0]), far: true } : null; // the finger that is left goes on moving the view
    }, false);
  }
  on('wheel', (ev) => {
    const unit = ev.deltaMode === 1 ? LINE_PX : ev.deltaMode === 2 ? canvas.clientHeight : 1;
    if (ev.ctrlKey) { // a pinch on a trackpad
      stop(ev);
      if (!scale) soon({ ...point(ev), dx: 0, dy: 0, f: Math.exp(-Math.max(-WHEEL_MOST, Math.min(WHEEL_MOST, ev.deltaY * unit)) * WHEEL_ZOOM) });
      return;
    }
    const [dx, dy] = [-ev.deltaX * unit, -ev.deltaY * unit];
    const moves = canMove(dx, dy);
    if (!moves && ev.timeStamp - wheeled > LATCH_MS) return; // the page scrolls
    wheeled = ev.timeStamp;
    stop(ev);
    if (moves) soon({ ...point(ev), dx, dy, f: 1 });
  }, false);
  on('gesturestart', (ev) => { stop(ev); scale = 1; }, false);
  on('gesturechange', (ev) => {
    stop(ev);
    if (!two && scale) soon({ ...point(ev), dx: 0, dy: 0, f: ev.scale / scale });
    scale = ev.scale;
  }, false);
  on('gestureend', (ev) => { stop(ev); scale = 0; }, false);
}
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t));

export function createGymPuzzleFeature(ctx) {
  const { db } = ctx;
  let visit = null; // `{ id, at, board, beaten }`: inside a Gym already won, `beaten` = who was spoken to. It is nowhere in the save.
  let ui = null; // `{ id, def, painter, frame, canvas, scene }` of the Gym on screen
  let moving = false;
  let queued = '';
  let scale = 0; // how close the view is: 0 = the whole floor, else so many times `ui.zoom`
  let look = null; // where on the floor the view was moved to, null = it goes with the player
  let held = false; // fingers moved it since the last picture
  let grip = null; // the point of the floor under the fingers of the pinch: `{ x, y, spot, time }`
  let line = '';
  let saveTimer = null;
  let tickTimer = null;
  let route = 0; // ways begun: a new one ends the one before
  let routing = false;
  let tapped = null; // where the player tapped while still on the way
  let choice = null; // the bag that can be pushed more than one way: its target
  let quiz = -1; // the machine that waits for an answer
  let found = { key: '', doors: new Set(), clue: false }; // what the torch fell on in this dark room
  let rippleRun = 0;
  let run = 0; // walks begun: one that is not the last any more stops
  const seenClock = new Map(); // how far the hands of a clock were when they were last looked at
  const seenWon = new Map(); // who had been beaten when a floor of candles was last looked at

  const stageOf = (id) => db.story.stages.find((s) => s.id === id);
  const placeNow = (rs) => `${rs.stageId}|${rs.currentFlyId || ''}`;
  const openId = (rs) => {
    if (visit && visit.at !== placeNow(rs)) visit = null; // flew away meanwhile
    return visit ? visit.id : gymPuzzleOpen(db, rs) ? rs.stageId : '';
  };
  const folkOf = (stage) => [...stage.trainers, ...(stage.extraTrainers || [])];
  const trainerOf = (id) => folkOf(stageOf(ui.id)).find((t) => t.id === id);
  const beatenNow = () => visit?.beaten || gymBeaten(stageOf(ui.id), ctx.rs());
  const boardNow = () => visit?.board || gymBoard(db, ctx.rs(), ui.id);
  /** Words about the floor; in a Gym already won without the battles. */
  const calmKo = (text) => (visit && text ? VISIT_KO.reduce((t, [a, b]) => t.replace(a, b), text) : text);
  /** What somebody says who is not out for a battle (any more). */
  const talkOf = (person) => formatStoryText(person.talkKo, ctx.rs(), db);
  /** What a kind with a handler of its own (engine/gym_registry.mjs) says here, '' = nothing: the shared words follow. */
  const ownKo = (method) => calmKo(gymKindOf(ui.def.kind)?.[method]?.(ui.def, boardNow()) || '');
  /** How the floor on screen is played; where fences are, what the next press on a switch does. */
  const howKo = () => ownKo('howKo') || (ui.def.fences ? `스위치를 밟으면 ${withJosa(FENCE_KO[shutTone(boardNow())], '이', '가')} 열리고 ${withJosa(FENCE_KO[shutTone({ flip: boardNow().flip ? 0 : 1 })], '이', '가')} 닫혀요.` : calmKo(HOW[ui.def.theme] || HOW[ui.def.kind]));
  const placeKo = (id) => `${stageOf(id).locationKo} 체육관`;

  function saveSoon() {
    if (visit) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, SAVE_MS);
  }
  function saveNow() {
    clearTimeout(saveTimer);
    saveTimer = null;
    return visit ? null : ctx.persist();
  }

  /* ---------------- the picture ---------------- */

  function sceneOf(board, beaten) {
    return { board: structuredClone(board), beaten: new Set(beaten), x: board.x, z: board.z, h: board.h, foot: 0, calm: Boolean(visit), guideDir: '', tick: 0, female: ctx.rs().playerGender === 'female' };
  }

  function build(id) {
    ensureStyle();
    const def = gymPuzzleOf(db, id);
    const canvas = el('canvas', { className: 'pk-gym-canvas', role: 'img', dataset: { pkGymCanvas: id } });
    const frame = el('div', { className: 'pk-gym-view' }, [canvas]);
    dropView();
    const off = new AbortController();
    const { signal } = off;
    canvas.addEventListener('click', onTap, { signal });
    canvas.addEventListener('pointermove', onHover, { signal });
    canvas.addEventListener('pointerleave', () => hover(null), { signal });
    watchView(canvas, { move: moveView, canMove, dragged: (yes = true) => { ui.dragged = yes; }, signal });
    ui = { id, def, painter: createGymPainter(def, { people: db.gym_puzzles.people, onReady: () => draw() }), frame, canvas, scene: null, goals: null, sight: null, past: [], undo: null, off, dragged: false };
    if (globalThis.ResizeObserver) {
      ui.watch = new ResizeObserver(() => fit());
      ui.watch.observe(frame);
    }
  }

  /** Nothing listens to the picture any more. */
  function dropView() {
    ui?.watch?.disconnect();
    ui?.off.abort();
  }

  /** The canvas in the pixels of the screen, and how many of them make one of the game's. */
  function fit() {
    if (!ui) return;
    const [w, h] = [ui.frame.clientWidth, ui.frame.clientHeight];
    if (!w || !h) return;
    const dpr = Math.min(3, globalThis.devicePixelRatio || 1);
    const [W, H] = [Math.round(w * dpr), Math.round(h * dpr)];
    if (ui.canvas.width !== W || ui.canvas.height !== H) Object.assign(ui.canvas, { width: W, height: H });
    ui.zoom = Math.max(1, Math.round(W / DS_W), isFloorKind(ui.def.kind) ? Math.ceil(1.5 * dpr) : 1); // close by a tile of the halls is as large as a finger
    ui.dpr = W / w;
    draw();
  }
  function draw() {
    if (!ui?.scene || !ui.zoom) return;
    ui.painter.draw(ui.canvas, ui.scene, { close: scale * ui.zoom, look, held, zoom: ui.zoom, unit: ui.dpr, still: still() });
    held = false;
    const { free: room, k } = ui.painter.view;
    const [across, along] = [room[0] + room[1] >= 1, room[2] + room[3] >= 1];
    const touch = across ? (along ? 'none' : 'pan-y') : along ? 'pan-x' : 'pan-x pan-y'; // what the view does not need itself scrolls the page
    if (ui.canvas.style.touchAction !== touch) ui.canvas.style.touchAction = touch;
    if (ui.painter.panning && !moving) requestAnimationFrame(() => { if (!moving) draw(); });
    const { board } = ui.scene;
    Object.assign(ui.canvas.dataset, { pkView: scale ? 'near' : 'all', pkZoom: (k / ui.zoom).toFixed(3), pkRoom: board.room, pkAt: `${board.x},${board.z}`, pkDir: board.dir, pkWalk: moving ? '1' : '', pkBand: ui.painter.band || 0, pkPan: ui.painter.panning ? '1' : '', pkPeek: ui.painter.peek ?? '', pkLeft: ui.def.ice ? iceLeft(ui.def, board) : '', pkCorner: ui.painter.corner().join(',') });
  }
  /** Whether the view can go by `dx`, `dy`; without them, whether it can go anywhere. */
  function canMove(dx, dy) {
    const room = ui?.painter.view?.free;
    if (!room) return false;
    const [right, left, down, up] = room.map((n) => n >= 1); // less than a pixel is the edge
    if (dx == null) return right || left || down || up;
    return (dx > 0 && right) || (dx < 0 && left) || (dy > 0 && down) || (dy < 0 && up);
  }
  /** Fingers or the wheel (`watchView`): what lies under them stays there. Out far enough it is the whole floor again. */
  function moveView({ x, y, dx, dy, f }) {
    const v = ui?.painter.view;
    if (!ui?.scene || !v) return;
    const k = Math.max(v.least, Math.min(v.most, v.k * f));
    const whole = !v.split && f <= 1 && k <= v.least * 1.01;
    if (whole && !scale && ui.painter.peek == null && !ui.scene.wide) return;
    // What the pinch began on is its middle all along, also where the edge of the floor held the view off it for a while.
    const now = performance.now();
    const on = grip && now - grip.time < GRIP_MS && Math.hypot(x - dx - grip.x, y - dy - grip.y) < 2;
    const spot = on ? grip.spot : [(x - dx) * ui.dpr - v.ox, (y - dy) * ui.dpr - v.oy].map((n) => n / v.k);
    grip = f === 1 ? null : { x, y, spot, time: now };
    look = whole ? null : [spot[0] + (v.V / 2 - x * ui.dpr) / k, spot[1] + (v.H / 2 - y * ui.dpr) / k];
    scale = whole ? 0 : k / ui.zoom;
    held = true;
    ui.painter.peek = null;
    Object.assign(ui.scene, { wide: false, hover: null });
    draw();
  }
  /** Water, eyes and crowns move a little while nobody walks. Out of sight nothing is drawn. */
  function tick() {
    clearTimeout(tickTimer);
    if (still()) return;
    tickTimer = setTimeout(() => {
      if (!ui?.scene || !ui.frame.clientWidth) return;
      ui.scene.tick += 1;
      if (!moving && !document.hidden) draw();
      tick();
    }, TICK_MS);
  }

  function say(text) {
    line = text;
    ctx.stageUI.showTownScene({ message: line, view: ui.frame });
  }

  /** Calls `step(0…1)` for `ms`; at once where nothing should move. False = the walk was given up meanwhile. */
  function play(ms, step, mine) {
    if (still() || ms <= 0) {
      step(1);
      return Promise.resolve(mine === run);
    }
    return new Promise((resolve) => {
      let begun = null;
      const next = (now) => {
        if (mine !== run || !ui?.frame.clientWidth) { resolve(false); return; }
        begun ??= now;
        const t = Math.min(1, (now - begun) / ms);
        step(t);
        draw();
        if (t < 1) requestAnimationFrame(next);
        else resolve(true);
      };
      requestAnimationFrame(next);
    });
  }

  const slide = (from, to, t) => from + (to - from) * t;
  /** The picture of somebody on their way over a tile, as on the DS: they stand for half of it, then put a foot forward, in turns. */
  const footAt = (t, odd) => (t < 0.5 || t >= 1 ? 0 : odd ? 1 : 2);
  /** Shows one thing that happened. `after` = the board as it is at the end of the press. */
  async function show(frame, after, mine) {
    const s = ui.scene;
    const go = (ms, to, more = () => {}) => {
      const [x, z, h] = [s.x, s.z, s.h];
      return play(ms, (t) => { s.x = slide(x, to.x, t); s.z = slide(z, to.z, t); s.h = slide(h, to.h ?? h, t); more(t); }, mine);
    };
    const own = gymKindOf(ui.def.kind)?.showFrame?.(frame, {
      def: ui.def, scene: s, after, go, play: (ms, step) => play(ms, step, mine), change: (more, ms) => change(after, mine, more, ms), burst: (x, z, tones) => burst(x, z, tones, mine),
    });
    if (own != null) return own;
    switch (frame.type) {
      case 'step':
      case 'slide':
      case 'back':
      case 'jump': {
        const icy = frame.type === 'slide' || frame.type === 'back';
        ui.odd = !ui.odd;
        const ms = frame.type === 'jump' ? 300 : icy ? [130, 95, 72, 56][frame.speed] ?? 95 : routing ? ROUTE_MS : STEP_MS;
        const ok = await go(ms, frame, (t) => {
          s.foot = icy ? 0 : footAt(t, ui.odd);
          s.hop = frame.type === 'jump' ? Math.sin(t * Math.PI) * 14 : 0;
          if (icy && frame.speed > 1) s.spray = [...(s.spray || []).slice(-10), { x: s.x * 16 + 4 + Math.random() * 8, z: s.z * 16 + 13, h: s.h, size: 2, tone: '#f4fcff' }];
        });
        Object.assign(s.board, { x: frame.x, z: frame.z, h: frame.h });
        s.hop = 0;
        return ok;
      }
      case 'break':
      case 'bag': {
        const [x, z] = frame.type === 'break' ? [frame.x, frame.z] : frame.to;
        if (frame.type === 'bag') {
          const { i, from, to } = frame;
          const far = Math.abs(to[0] - from[0]) + Math.abs(to[1] - from[1]);
          const [dx, dz] = DIRS[frame.dir];
          const swing = (t) => Math.sin(t * Math.PI) * 0.18;
          const ok = await play(far ? 90 * far : 180, (t) => { s.bags = { [i]: far ? [slide(from[0], to[0], ease(t)), slide(from[1], to[1], ease(t))] : [from[0] + dx * swing(t), from[1] + dz * swing(t)] }; }, mine);
          s.bags = null;
          s.board.bags[i] = [...to];
          if (!ok || frame.tire == null) return ok;
          s.board.gone |= 1 << frame.tire;
          return burst(x + DIRS[frame.dir][0], z + DIRS[frame.dir][1], ['#24242c', '#44444e', '#5c5c68'], mine);
        }
        s.board.broken |= 1 << frame.i;
        burst(x, z, ['#ffffff', '#dcf0ff', '#b0d8f4'], mine); // the player goes on through it
        return mine === run;
      }
      case 'water': {
        const { levels } = ui.def.water;
        const h = s.h;
        const ok = await play(620, (t) => { s.level = slide(levels[frame.from], levels[frame.to], ease(t)); s.h = slide(h, frame.h, ease(t)); }, mine);
        s.level = null;
        s.board.level = frame.to;
        return ok;
      }
      case 'gears': {
        const ok = await play(Math.abs(frame.turn) * 460, (t) => { s.turn = { from: frame.from, by: frame.turn, t: ease(t) }; }, mine);
        s.turn = null;
        s.board.rot = frame.to;
        return ok;
      }
      case 'lift': {
        const { from, to, i } = frame;
        if (from[0] === to[0]) {
          const far = Math.abs(to[1] - from[1]) + Math.abs(to[2] - from[2]);
          const ok = await go(Math.min(1100, 90 * far), { x: to[1], z: to[2] }, () => { s.lift = { i, at: [from[0], s.x, s.z] }; });
          s.lift = null;
          Object.assign(s.board, { x: to[1], z: to[2], lifts: s.board.lifts ^ (1 << i) });
          return ok;
        }
        return change(after, mine, () => { s.board.lifts ^= 1 << i; });
      }
      case 'door':
        return change(after, mine, () => {}, ['hole', 'geyser', 'drop', 'way'].includes(frame.why) ? 125 : 170);
      case 'glide': {
        s.board.dir = frame.dir;
        s.foot = 0;
        const ok = await go(Math.min(GLIDE_MS, GLIDE_MOST_MS / frame.of), frame);
        Object.assign(s.board, { x: frame.x, z: frame.z });
        return ok;
      }
      case 'turnstile': {
        const { i, from, by, to } = frame;
        const ok = await play(GATE_MS, (t) => { s.turnstile = { i, at: from + by * ease(t) }; }, mine);
        s.turnstile = null;
        s.board.turns += (to - from) * 4 ** i;
        return ok;
      }
      case 'fence': {
        const ok = await play(260, (t) => { s.fence = t; }, mine);
        s.fence = null;
        s.board.flip = frame.to;
        return ok;
      }
      case 'star':
        s.board.flip = frame.to;
        return play(200, () => {}, mine);
      case 'crack':
        s.board.cracks.push(frame.z * 128 + frame.x);
        return mine === run;
      case 'freeze':
        s.board.cracks = [];
        return play(160, () => {}, mine);
      case 'stairs': {
        Object.assign(s.board, { open: s.board.open | (1 << frame.no), cracks: [] });
        const ok = await play(520, (t) => { s.stairs = { no: frame.no, t }; }, mine);
        s.stairs = null;
        return ok;
      }
      case 'ride': {
        const { cart, path, dir } = frame;
        const on = dir === 'u' ? 0 : 1; // the tile of the cart the player stands on
        s.cart = { i: cart, at: [...path[0]] };
        let ok = await go(STEP_MS, { x: path[0][0], z: path[0][1] + on }, (t) => { s.foot = footAt(t, true); });
        for (let i = 1; ok && i < path.length; i += 1) {
          const [[ax, az], [bx, bz]] = [path[i - 1], path[i]];
          ok = await play(CART_MS * Math.hypot(bx - ax, bz - az), (t) => { s.cart.at = [slide(ax, bx, t), slide(az, bz, t)]; [s.x, s.z] = [s.cart.at[0], s.cart.at[1] + on]; }, mine);
        }
        s.board.carts[cart] = frame.to;
        s.cart = null;
        ok = ok && await go(STEP_MS, frame, (t) => { s.foot = footAt(t, false); });
        Object.assign(s.board, { x: frame.x, z: frame.z });
        return ok;
      }
      case 'raft': {
        const { i, from, to, act, far, bonk } = frame;
        const [x, z] = [s.x, s.z];
        const [dx, dz] = DIRS[frame.dir] || [0, 0];
        const at = (k) => {
          s.raft = { i, at: act === 'turn' ? [from[0], from[1], from[2] + k] : [from[0] + dx * k, from[1] + dz * k, from[2]] };
          if (act === 'drive') [s.x, s.z] = [x + dx * k, z + dz * k];
        };
        const most = act === 'turn' ? far / 64 : far;
        const ms = act === 'turn' ? 520 * most : 120 * most;
        // Against something it goes as far as it can and all the way back; with no room at all it only trembles.
        const ok = bonk
          ? (most ? await play(ms, (t) => at(most * t), mine) && await play(ms, (t) => at(most * (1 - t)), mine) : await play(220, (t) => at(Math.sin(t * Math.PI * 4) * 0.03), mine))
          : await play(ms, (t) => at(most * t), mine);
        s.raft = null;
        s.board.rafts[i] = [...to];
        [s.x, s.z] = [frame.x, frame.z];
        Object.assign(s.board, { x: frame.x, z: frame.z });
        return ok;
      }
      case 'push': {
        const { i, from, to, lock, mate } = frame;
        const far = Math.abs(to[0] - from[0]) + Math.abs(to[1] - from[1]);
        const ok = await play(far ? 80 * far : 120, (t) => { s.blocks = { [i]: far ? [slide(from[0], to[0], t), slide(from[1], to[1], t)] : [from[0] + Math.sin(t * Math.PI) * 0.08 * frame.dir[0], from[1] + Math.sin(t * Math.PI) * 0.08 * frame.dir[1]] }; }, mine);
        s.blocks = null;
        s.board.blocks[i] = [...to];
        if (!ok || !lock) return ok;
        for (const no of [i, mate]) if (no != null) s.board.stuck |= 1 << no;
        return burst(...to, ['#ffffff', '#dcf4ff', '#a4e0fc'], mine);
      }
      case 'lever':
        s.board.flip = frame.to;
        return play(200, () => {}, mine);
      case 'winch': {
        const ok = await play(1100, (t) => { s.wheel = ease(t) * 2; s.stop = Math.max(0, t * 1.6 - 0.6); }, mine);
        Object.assign(s, { wheel: 0, stop: null });
        s.board.winch = 1;
        return ok;
      }
      case 'gate': {
        const ok = await play(520, (t) => { s.gate = { i: frame.i, t: ease(t) }; }, mine);
        s.gate = null;
        s.board.open |= 1 << frame.i;
        return ok;
      }
      case 'switch': {
        s.beam = { i: frame.n - 1, t: 0 };
        const ok = await play(620, (t) => { s.beam.t = t < 0.6 ? (Math.floor(t * 20) % 2) * 0.7 : t; }, mine);
        s.beam = null;
        Object.assign(s.board, { locks: after.locks, tried: after.tried });
        return ok;
      }
      case 'relock':
        return burst(...ui.def.cans[frame.i], ['#fff6a4', '#20b4e6', '#e6ffff'], mine);
      case 'cut': {
        const ok = await play(420, (t) => { s.cutting = { i: frame.i, t }; }, mine);
        s.cutting = null;
        s.board.cut |= 1 << frame.i;
        return ok;
      }
      case 'spin': {
        const turns = 'dlur';
        const ok = await go(72, frame, (t) => { s.board.dir = turns[(turns.indexOf(frame.dir) + Math.floor((s.x + s.z) * 2) + (t < 1 ? 0 : 1)) % 4]; s.foot = 0; });
        Object.assign(s.board, { x: frame.x, z: frame.z, dir: frame.dir });
        return ok;
      }
      case 'fall': // round and round on the spot, and gone
        if (!(await play(460, (t) => { s.board.dir = 'dlur'[Math.floor(t * 11.99) % 4]; }, mine))) return false;
        return change(after, mine);
      case 'bump':
        if (frame.dir !== s.board.dir) s.board.dir = frame.dir;
        if (frame.on !== 'glass') return play(70, () => {}, mine);
        s.board.seen = [...after.seen];
        return play(frame.fresh ? 460 : 200, (t) => { s.glass = { x: frame.x, z: frame.z, t: frame.fresh ? t : 0.5 + t / 2 }; }, mine).then((ok) => { s.glass = null; return ok; });
      default:
        return true;
    }
  }

  /** Dark, and somewhere else. */
  async function change(after, mine, more = () => {}, ms = 170) {
    const s = ui.scene;
    if (!(await play(ms, (t) => { s.fade = t; }, mine))) return false;
    more();
    Object.assign(s, sceneOf(after, s.beaten), { tick: s.tick, fade: 1 });
    const ok = await play(ms + 20, (t) => { s.fade = 1 - t; }, mine);
    s.fade = 0;
    return ok;
  }

  /** Pieces fly from a tile. */
  function burst(x, z, tones, mine) {
    const s = ui.scene;
    const bits = Array.from({ length: 16 }, (_, i) => ({ a: (i * Math.PI) / 8, v: 6 + (i % 4) * 4, size: i % 3 ? 2 : 3, tone: tones[i % tones.length] }));
    const h = s.h;
    return play(300, (t) => {
      s.bits = t >= 1 ? [] : bits.map((b) => ({ x: x * 16 + 7 + Math.cos(b.a) * b.v * t * 1.6, z: z * 16 + 10 + Math.sin(b.a) * b.v * t, h: h + Math.sin(t * Math.PI) * 4, size: b.size, tone: b.tone }));
    }, mine).then(() => mine === run);
  }

  /* ---------------- what the player does ---------------- */

  /** Is the floor of this Gym still what is on screen? A board that is solved or left is not looked at again: that would begin a new one. */
  const here = () => Boolean(ui?.scene) && openId(ctx.rs()) === ui.id;
  const free = () => here() && !moving && !ctx.isBusy();

  /** One press of a direction. */
  async function press(dir) {
    if (!here() || ctx.isBusy()) return;
    if (moving) { if (!ui.scene.turnstile) queued = dir; return; }
    choice = null;
    quiz = -1;
    const board = boardNow();
    const beaten = beatenNow();
    // Whoever steps on the floor is shown where they were until their picture gets there.
    const before = structuredClone(board);
    const res = moveGym(ui.def, board, dir, { beaten });
    remember(before, res);
    await walk(before, board, res);
    survey();
  }

  /** Keeps the board as it was before something moved that can be taken back (`undo` of a frame), the last one on top. */
  function remember(before, res) {
    if (ui.def.undo && res.frames?.some((f) => f.undo)) ui.past.push(before);
  }
  /** Takes the last of those back, for nothing. Who was beaten stays beaten. */
  function undo() {
    if (!free() || !ui.past.length) return;
    stopRoute();
    const board = ui.past.pop();
    if (visit) visit.board = board; else ctx.rs().gymPuzzle.boards[ui.id] = board;
    Object.assign(ui.scene, sceneOf(board, beatenNow()), { tick: ui.scene.tick, wide: false });
    ui.painter.peek = null;
    saveSoon();
    say('한 번 되돌렸다.');
    survey();
  }

  async function walk(before, board, res) {
    const mine = (run += 1);
    moving = true;
    const s = ui.scene;
    ui.painter.peek = null;
    look = null;
    Object.assign(s, sceneOf(before, s.beaten), { tick: s.tick, bits: [], spray: [], marks: null, moved: null, wide: false });
    Object.assign(s.board, { dir: board.dir, n: board.n, ...(board.room === before.room && board.folk ? { folk: structuredClone(board.folk) } : {}) });
    draw();
    let ok = true;
    for (const f of res.frames) { ok = ok && await show(f, board, mine); if (!ok) break; }
    if (mine !== run) return;
    moving = false;
    if (!ui?.scene) return;
    Object.assign(ui.scene, sceneOf(board, beatenNow()), { tick: ui.scene.tick, spray: [] });
    draw();
    saveSoon();
    if (!ok) return; // another screen came up: the board is where the walk ends
    const next = queued;
    queued = '';
    if (res.boss) { await reachLeader(); return; }
    if (res.leave) { leave(); return; }
    if (res.meet) { await meet(res.meet); return; }
    tell(res.frames);
    lookRound(board);
    if (next) press(next);
  }

  /** What is worth a word after a press. */
  function tell(frames) {
    const last = frames.at(-1);
    if (!last) return;
    const floor = floorKo(last, frames);
    if (floor) say(floor);
    else if (last.type === 'water') say(`물 높이가 ${LEVEL_KO[last.to]}.`);
    else if (last.type === 'gears') say('톱니바퀴가 돌아가 다리의 방향이 바뀌었다.');
    else if (last.type === 'door' && last.why === 'wrong') say('틀린 문이었다! 처음 방으로 돌아왔다. 바닥의 무늬도 달라졌다.');
    else if (last.type === 'door' && last.why === 'right') say('맞는 문이었다! 다음 방으로 들어왔다.');
    else if (last.type === 'bag' && last.tire != null) say('샌드백이 타이어 더미를 무너뜨렸다!');
    else if (frames.some((f) => f.type === 'break')) say('눈덩이를 부수고 지나갔다!');
    else if (last.type === 'back') say('속도가 모자라 올라가지 못하고 미끄러졌다.');
    else if (last.type === 'ride') say('거미 카트가 줄을 타고 건너편에 닿았다.');
    else if (last.type === 'lever') say(`${withJosa(LEVER_KO[last.i], '을', '를')} 당겼다! ${['파란', '주황'][last.i]} 줄이 ${(last.to >> last.i) & 1 ? '풀렸다' : '이어졌다'}.`);
    else if (last.type === 'winch') say('손잡이를 돌리자 폭포가 멈췄다! 이제 관장에게 말이 들릴 것 같다.');
    else if (last.type === 'raft') say(last.bonk ? '쿵! 발판이 무언가에 부딪혀 제자리로 돌아왔다.' : last.act === 'turn' ? '발판이 반의반 바퀴 돌았다. 화살표의 방향도 바뀌었다.' : `발판이 ${DIR_KO[last.dir]} 움직였다.`);
    else if (last.type === 'push') say(last.lock ? `얼음덩이가 부딪혀 ${last.mate == null ? '그 자리에' : '함께'} 얼어붙었다! 이제 밀리지 않는다.` : `${last.from}` === `${last.to}` ? '얼음덩이는 막혀서 더 밀리지 않는다.' : '얼음덩이가 미끄러져 갔다.');
    else if (last.type === 'switch') say(last.n === 1 ? '스위치를 찾았다! 전기 장벽 하나가 꺼졌다. 다른 하나는 바로 옆 통에 있다.' : '두 번째 스위치다! 전기 장벽이 모두 꺼져 관장에게 가는 길이 열렸다.');
    else if (last.type === 'relock') say('여기는 쓰레기뿐이다. 앗, 장벽이 다시 켜지고 스위치 자리도 바뀌었다!');
    else if (last.type === 'gate') say('정답! 문이 열렸다.');
    else if (last.type === 'cut') say('작은 나무를 베어 냈다! 길이 열렸다.');
    else if (last.type === 'spin') say('화살표를 따라 빙글빙글 돌며 옮겨졌다.');
    else if (last.type === 'fall' && last.why === 'warp') say(`워프 패널이 ${ROOM_KO[roomNo(last)]} 방으로 이어졌다.`);
    else if (last.type === 'fall') say(last.why === 'pad' ? '워프 패드를 밟고 입구 앞으로 돌아왔다.' : '발밑이 푹 꺼졌다! 어느새 입구 앞으로 돌아와 있다.');
    else if (last.type === 'bump' && last.id) say(visit ? `${nameOf(last.id)}에게 말을 걸어 보자.` : beatenNow().has(last.id) ? `${withJosa(nameOf(last.id), '은', '는')} 이미 이긴 트레이너다.` : '트레이너가 길목을 지키고 있다. 트레이너를 누르면 말을 건다.');
    else if (last.type === 'bump' && last.fresh) say('쿵! 보이지 않는 벽에 부딪혔다. 벽이 있는 자리를 표시해 두었다.');
    else if (last.type === 'bump' && last.on) say(LOOK_KO[last.on]);
    else if (line !== howKo() && ['step', 'slide', 'jump'].includes(last.type) && !found.clue) say(howKo());
  }
  /** The same for the eight halls (engine/gym_floors.mjs), '' = nothing. */
  function floorKo(last, frames) {
    const { def } = ui;
    const board = boardNow();
    const own = gymKindOf(def.kind)?.tellKo?.(last, frames, def, board);
    if (own) return own;
    if (last.type === 'fence') return `${withJosa(FENCE_KO[shutTone({ flip: last.to ? 0 : 1 })], '이', '가')} 열리고 ${withJosa(FENCE_KO[shutTone({ flip: last.to })], '이', '가')} 닫혔다.`;
    if (last.type === 'star') return starKo(last.i, board);
    if (last.type === 'glide') return '별빛을 타고 끝까지 흘러왔다.';
    if (last.type === 'freeze') return '얼음 방에서 나오자 금 간 얼음이 다시 얼어붙었다.';
    if (last.type === 'stairs') return '얼음을 모두 밟았다! 위로 가는 계단이 열렸다.';
    if (last.type === 'fall' && last.why === 'pad' && def.turns) return '별자리 문을 지나 입구 옆으로 왔다.';
    if (last.type === 'door') {
      const name = last.signKo || roomOf(def, board.room).nameKo;
      return { hole: '구멍에 쏙 빠져 아래층으로 내려왔다.', geyser: '뜨거운 김에 밀려 위층으로 올라왔다.', drop: '쨍그랑! 얼음이 깨져 아래층으로 떨어졌다. 그 방의 얼음은 다시 얼어붙는다.' }[last.why]
        || (def.ice && last.why === 'next' ? (board.room === def.under ? '사다리를 타고 아래층으로 내려왔다.' : '사다리를 타고 위층으로 올라왔다.') : name ? `${withJosa(name, '으로', '로')} 들어왔다.` : '');
    }
    return frames.some((f) => f.type === 'turnstile') ? '회전문이 빙그르르 돌았다.' : '';
  }
  /** Where the light runs now on the arrow a switch turns. */
  const starKo = (i, board) => `별빛이 ${DIR_KO[arrowAt(ui.def, board, roomOf(ui.def, board.room), ui.def.turns[i][0], ui.def.turns[i][1])]} 흘러요.`;
  /** In which room of a floor of many a tile lies, by its place in the data. */
  const roomNo = ({ x, z }) => (ui.def.rooms[0].sections || []).findIndex(([x0, z0, x1, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1);
  const nameOf = (id) => trainerOf(id)?.nameKo || '트레이너';

  /** In the dark: which doors and which mark the torch has fallen on since the player came into this room. */
  function lookRound(board) {
    const room = ui.def.rooms.find((r) => r.id === board.room);
    const key = room.doors ? `${ui.id}|${board.room}|${board.clue}|${board.door}` : '';
    if (found.key !== key) found = { key, doors: new Set(), clue: false };
    if (!key) return;
    room.doors.forEach(([, x, z], i) => { if ([z, z + 1, z + 2].some((v) => litAt(ui.def, board, x, v))) found.doors.add(i); });
    if (found.clue || !litAt(ui.def, board, ...board.clue)) return;
    found.clue = true;
    say(`바닥에서 ${MARK_KO[room.doors[board.door][0]]} 무늬가 파랗게 빛나고 있다! 같은 무늬의 문을 찾자.`);
  }

  async function act() {
    if (!free()) return;
    const board = boardNow();
    const before = structuredClone(board);
    const res = actGym(ui.def, board, { beaten: beatenNow() });
    if (res.boss) { await reachLeader(); return; }
    if (res.meet && !res.frames) { await meet(res.meet); return; }
    remember(before, res);
    if (res.frames) { await walk(before, board, { frames: res.frames, ...(res.meet ? { meet: res.meet } : {}) }); survey(); return; }
    if (res.quiz != null) { ask(res.quiz); return; }
    const own = gymKindOf(ui.def.kind)?.lookKo?.(res, ui.def, board);
    if (own) { say(calmKo(own)); saveSoon(); survey(); return; }
    if (res.look === 'photo') { say(ui.def.photo.lookKo); return; }
    if (res.look === 'exhibit') { say(ui.def.exhibits[res.i].textKo); return; }
    if (res.look === 'chat') { say(`“${ui.def.chats[res.i].sayKo}”`); return; }
    if (res.look === 'can' && board.locks === 2) { say('장벽은 이미 모두 꺼졌다. 더 뒤질 필요가 없다.'); return; }
    if (res.look === 'can') { ui.scene.board.tried = board.tried; saveSoon(); survey(); }
    if (res.look === 'trainer') await talk(res.id, board);
    else if (res.look === 'clue') say(`바닥에서 ${MARK_KO[res.mark]} 무늬가 파랗게 빛나고 있다. 같은 무늬의 문을 찾자.`);
    else if (res.look === 'nothing' && line !== howKo()) say(howKo());
    else say(LOOK_KO[res.look] || LOOK_KO.nothing);
    if (res.look === 'guide') { ui.scene.guideDir = BACK[board.dir]; draw(); } // turns to whoever speaks
  }

  /** A machine asks: the buttons turn into its answers. */
  function ask(i) {
    quiz = i;
    say(`퀴즈! ${ui.def.quiz[i].askKo}`);
    survey();
  }
  /** Right: the door goes up. Wrong: the trainer of the room comes for a battle, and it goes up after that. */
  async function answer(yes) {
    if (!free() || quiz < 0) return;
    const board = boardNow();
    const before = structuredClone(board);
    const res = answerQuiz(ui.def, board, quiz, yes);
    quiz = -1;
    if (res.right) { await walk(before, board, res); survey(); return; }
    if (visit) { say('땡! 틀렸다. 다시 한번 생각해 보자.'); survey(); return; }
    say(`땡! 틀렸다. ${withJosa(nameOf(res.meet.id), '이', '가')} 승부하러 다가온다!`);
    await meet(res.meet);
  }

  /** Somebody who does not battle (any more) turns to the player and says a word. In a Gym already won that counts like a battle for what waits for one. */
  async function talk(id, board) {
    const [x, z] = [board.x + DIRS[board.dir][0], board.z + DIRS[board.dir][1]];
    const no = ui.def.trainers.findIndex((t) => { const at = t.id === id && personAt(ui.def, board, t); return at && at.x === x && at.z === z; });
    if (no >= 0) ui.scene.moved = { [no]: { x, z, dir: BACK[board.dir] } };
    say(`${nameOf(id)}: “${talkOf(trainerOf(id))}”`);
    if (!visit || visit.beaten.has(id)) { draw(); return; }
    visit.beaten.add(id);
    await turnClock();
    await blowOut();
    survey();
  }

  /** A trainer saw the player, or was spoken to: the sign, their steps, their words, the battle. `come` = their steps where they are not straight on. */
  async function meet({ id, dir, x, z, come }) {
    if (visit) { await talk(id, boardNow()); return; }
    const rs = ctx.rs();
    const trainer = trainerOf(id);
    if (!(rs.party || []).some((m) => m && !m.isEgg && m.hp > 0)) {
      say(NO_FIGHTER_KO);
      return;
    }
    const mine = (run += 1);
    moving = true;
    const s = ui.scene;
    s.marks = null;
    // Two who battle together have one name: it is the one of them who saw the player.
    const no = ui.def.trainers.findIndex((t) => { const at = t.id === id && personAt(ui.def, s.board, t); return at && at.x === x && at.z === z; });
    s.bang = no;
    s.moved = { [no]: { x, z, dir } };
    ui.canvas.dataset.pkBang = id;
    draw();
    let ok = await play(LOOK_MS, () => {}, mine);
    const steps = come ?? dir.repeat(Math.max(0, Math.abs(s.x - x) + Math.abs(s.z - z) - 1));
    if (ok && steps) {
      s.bang = -1;
      ok = await play(STEP_MS * steps.length, (t) => {
        const far = steps.length * t;
        const no1 = Math.min(steps.length - 1, Math.floor(far));
        const at = { x, z, dir: steps[no1], foot: footAt(far - no1, no1 % 2 === 0) };
        [...steps].forEach((step, i) => { const k = Math.max(0, Math.min(1, far - i)); at.x += DIRS[step][0] * k; at.z += DIRS[step][1] * k; });
        s.moved = { [no]: at };
      }, mine);
    }
    if (mine !== run) return;
    moving = false;
    queued = '';
    delete ui.canvas.dataset.pkBang;
    s.bang = -1;
    s.moved = null;
    draw();
    if (!ok) return;
    saveNow();
    const stage = stageOf(ui.id);
    const idx = stage.trainers.indexOf(trainer);
    await ctx.startBattle({
      kind: 'trainer', enemyTrainer: trainer, ...trainerScene(stage, trainer), stageId: stage.id, ...(idx >= 0 ? { trainerIdx: idx } : {}),
      gymPuzzle: { stageId: stage.id, trainerId: id },
    }, { word: formatStoryText(trainer.intro || '눈이 마주쳤으니 승부다!', rs, db) });
  }

  /** The hands of the clock go round when one more of its trainers is beaten. */
  async function turnClock() {
    const { def, id, scene } = ui;
    if (!def.clock) return;
    const now = clockStage(def, beatenNow());
    const was = seenClock.get(id) ?? now;
    seenClock.set(id, now);
    if (was === now) { scene.beaten = new Set(beatenNow()); return; }
    scene.marks = null;
    if (!visit) say(now >= def.clock.order.length ? '꽃시계가 열두 시를 가리키자 분수가 멈췄다! 관장에게 가는 길이 열렸다.' : '꽃시계 바늘이 돌아가 새로운 길을 이었다!');
    const mine = (run += 1);
    moving = true;
    const [a, b] = [def.clock.times[was], def.clock.times[now]];
    // On the way the minute hand goes round once more, the hour hand takes the short way.
    const [m0, m1] = [a[1], b[1] + 60];
    const h0 = a[0] + a[1] / 60;
    const h1 = b[0] + b[1] / 60 + (b[0] + b[1] / 60 < h0 ? 12 : 0);
    scene.beaten = new Set(beatenNow());
    scene.clockAt = was;
    await play(1300, (t) => { const k = ease(t); const h = slide(h0, h1, k); const m = slide(m0, m1, k); scene.time = [h - m / 60, m]; }, mine);
    scene.time = null;
    scene.clockAt = null;
    if (mine !== run) return;
    moving = false;
    draw();
    survey();
  }

  /** Who was beaten since the floor was last looked at, where they hold candles or keep a door. */
  function goneOut() {
    if (!ui.def.falls && !ui.def.quiz) return -1;
    const now = beatenNow();
    const before = new Set([...(seenWon.get(ui.id) || [])].filter((id) => now.has(id)));
    seenWon.set(ui.id, before);
    return ui.def.trainers.findIndex((t) => now.has(t.id) && !before.has(t.id));
  }
  /** The candle of a trainer who was beaten goes out, the door they kept goes up. */
  async function blowOut() {
    const no = goneOut();
    if (no < 0) return;
    const { id, scene, def } = ui;
    const door = def.quiz ? def.quiz.findIndex((q) => q.id === def.trainers[no].id) : -1;
    if (def.quiz && (door < 0 || (boardNow().open >> door) & 1)) { seenWon.set(id, new Set(beatenNow())); return; }
    const mine = (run += 1);
    moving = true;
    scene.marks = null;
    scene.beaten = new Set([...beatenNow()].filter((b) => b !== def.trainers[no].id));
    if (door < 0) scene.dying = no;
    if (!visit) say(door < 0 ? `${nameOf(def.trainers[no].id)}의 촛불이 꺼졌다. 주위가 더 어두워졌다.` : `${withJosa(nameOf(def.trainers[no].id), '을', '를')} 이기자 문이 열렸다!`);
    await play(900, (t) => { if (door < 0) scene.dim = Math.max(0, t * 1.5 - 0.5); else scene.gate = { i: door, t: ease(t) }; }, mine);
    Object.assign(scene, { dying: null, dim: 0, gate: null, beaten: new Set(beatenNow()) });
    seenWon.set(id, new Set(beatenNow()));
    if (mine !== run) return;
    moving = false;
    draw();
    survey();
  }

  async function reachLeader() {
    const { id } = ui;
    if (visit) { // two who battle together both have a word
      const { boss, trainers } = stageOf(id);
      say([...(ui.def.partner ? [trainers.at(-1)] : []), boss].map((p) => `${p.nameKo}: “${talkOf(p)}”`).join('\n'));
      survey();
      return;
    }
    solveGymPuzzle(db, ctx.rs(), id);
    await saveNow();
    ctx.renderCurrentView();
  }

  function endVisit() {
    visit = null;
    run += 1;
    moving = false;
    ctx.renderCurrentView();
  }
  function leave() {
    if (ctx.isBusy()) return;
    if (visit) { endVisit(); return; }
    run += 1;
    moving = false;
    clearTimeout(saveTimer);
    leaveGymBoard(db, ctx.rs(), ui.id);
    ctx.leaveGym();
  }

  function restart() {
    if (!ui?.scene || ctx.isBusy()) return;
    run += 1;
    stopRoute();
    moving = false;
    queued = '';
    quiz = -1;
    if (visit) newVisit(ui.id, freshBoard(ui.def, visit.board));
    const board = visit ? visit.board : resetGymBoard(db, ctx.rs(), ui.id);
    ui.past = [];
    look = null;
    Object.assign(ui.scene, sceneOf(board, beatenNow()), {
      bits: [], spray: [], bags: null, lift: null, turn: null, level: null, fade: 0, moved: null, bang: -1, time: null, clockAt: null, cart: null, raft: null, blocks: null, wheel: 0, stop: null, dying: null, dim: 0,
      gate: null, beam: null, glass: null, cutting: null, turnstile: null, fence: null, stairs: null, ride: null, wind: null, pads: null, wide: false,
    });
    ui.painter.peek = null;
    draw();
    saveSoon();
    say(ui.def.kind === 'ice_blocks' ? '이 방의 입구로 돌아왔다. 얼음덩이도 처음 자리로 돌아갔다.' : `입구로 돌아와 처음부터 다시 시작했다.${visit ? '' : ' 이긴 트레이너는 그대로다.'}`);
    lookRound(board);
    survey();
  }

  const skipCost = () => (ctx.devOn() ? 0 : GYM_SKIP_COST);
  let asking = false;
  function askSkip() {
    if (!free() || visit) return;
    const { id } = ui;
    const cost = skipCost();
    const back = () => { ctx.closeModal(); };
    const { backdrop } = facAsk({
      name: 'gym-puzzle-skip',
      title: '퍼즐 건너뛰기',
      say: `${placeKo(id)}의 퍼즐을 건너뛸까요?${cost ? ` ${cost} P가 들어요.` : ''} 아직 이기지 않은 트레이너는 차례대로 만나요.`,
      onClose: back,
      rows: [
        ['건너뛴다', { dataset: { pkGymSkip: 'yes' }, onClick: async () => {
          if (asking) return;
          asking = true;
          const res = await ctx.payFor({ cost, reasonKo: '체육관 퍼즐 건너뛰기', whatKo: '퍼즐을 건너뛰려면', run: (rs) => { solveGymPuzzle(db, rs, id, { skipped: true }); return { ok: true }; } });
          asking = false;
          if (!res) return;
          ctx.closeModal();
          if (!res.ok) { ctx.toast(res.reason); return; }
          await saveNow();
          ctx.updateHeader();
          ctx.renderCurrentView();
        } }],
        ['그만둔다', { dataset: { pkGymSkip: 'no' }, onClick: back }],
      ],
    });
    ctx.openModal(backdrop);
  }

  /* ---------------- what is in reach ---------------- */

  const PEOPLE = new Set(['trainer', 'leader', 'deaf', 'guide']);
  /** Who and what can be used from the board as it is, those who are only worth a word too. */
  function targetsOf(board, flood) {
    const { def } = ui;
    const out = reachableTargets(def, board, { beaten: beatenNow() }, flood);
    const words = [...(def.guide?.room === board.room ? [{ ...def.guide, kind: 'guide' }] : []), ...def.statues.filter((s) => s.room === board.room).map((s) => ({ ...s, kind: 'statue' })),
      ...def.trainers.filter((t) => t.room === board.room && beatenNow().has(t.id)).map((t) => ({ ...personAt(def, board, t), kind: 'won' }))];
    for (const { kind, x, z } of words) {
      const beside = besideTile(flood, x, z);
      if (beside) out.push({ key: `${kind}:${x},${z}`, kind, x, z, word: true, ...beside });
    }
    return out;
  }
  /** Looks round after a walk: what the map shows as usable and what stands on the buttons. */
  function survey() {
    if (!here() || moving || routing) return;
    const { def } = ui;
    const board = boardNow();
    const flood = floodGym(def, board, { beaten: beatenNow() });
    const list = targetsOf(board, flood);
    if (quiz >= 0 && isGateOpen(def, board, quiz, beatenNow())) quiz = -1;
    if (choice) choice = list.find((t) => t.key === choice.key && t.pushes?.length > 1) || null;
    // In the dark only what the torch has shown.
    const dark = Boolean(def.lights || def.glow);
    const known = (t) => (dark ? t.kind !== 'trainer' || litAt(def, board, t.x, t.z, beatenNow()) : !found.key || (t.kind === 'door' ? found.doors.has(t.i) : litAt(def, board, t.x, t.z)));
    if (dark) for (let i = list.length - 1; i >= 0; i -= 1) if (!known(list[i])) list.splice(i, 1); // who stands in the dark is a surprise
    const room = roomOf(def, board.room);
    const thin = def.ice ? [...flood.rest.values()].filter((o) => o.back && iceAt(def, board, room, o.x, o.z) === 'thin') : [];
    const near = def.cans && board.locks === 1 ? besideCan(def, board.cans[0]) : null;
    for (const t of list) t.quiet = ['photo', 'exhibit', 'chat', 'view'].includes(t.kind) || (t.kind === 'crack' && thin.length > 0) || (t.kind === 'exit' && def.ice && board.room !== def.under) || (t.kind === 'can' && (near ? !near.includes(t.i) : Boolean((board.tried >> t.i) & 1)));
    const targets = list.filter((t) => !t.word && known(t) && !(t.kind === 'crack' && t.quiet)); // nobody means to fall while there is another way
    ui.sight = { flood, list, targets, slides: slidesFrom(def, board) };
    const asked = quiz >= 0 && targets.filter((t) => t.kind === 'quiz' && t.i === quiz);
    ui.scene.marks = asked ? { targets: asked, slides: [] } : choice ? { targets: [choice], slides: [], choice } : { targets, slides: ui.sight.slides, steps: thin };
    if (ui.undo) ui.undo.disabled = !ui.past.length;
    fillGoals();
    draw();
  }

  /* ---------------- the way there ---------------- */

  function stopRoute() { route += 1; routing = false; tapped = null; choice = null; quiz = -1; }
  /** Walks step by step to what `find(board)` says is wanted (`{ way, dir }`, looked for anew after every step: people move). At its end `finish(dir)`. */
  async function follow(find, finish = null) {
    const mine = (route += 1);
    const home = ui;
    const { room } = boardNow();
    routing = true;
    choice = null;
    quiz = -1;
    ui.scene.marks = null;
    let stuck = 0;
    while (mine === route) {
      const board = boardNow();
      const goal = find(board);
      if (!goal) break;
      if (!goal.way.length) {
        if (finish && goal.dir) { routing = false; await finish(goal.dir); }
        break;
      }
      const last = goal.way.length === 1 && !goal.dir;
      const was = `${board.x},${board.z}`;
      const before = structuredClone(board);
      const res = moveGym(ui.def, board, goal.way[0], { beaten: beatenNow() });
      remember(before, res);
      await walk(before, board, res);
      if (mine !== route || ui !== home || !ui?.scene || moving || ctx.isBusy() || !here() || last || res.meet || res.boss) break;
      const now = boardNow();
      if (now.room !== room || res.frames.some((f) => f.on === 'glass' || f.stop)) break; // the way round a wall is for the player to find; whoever was carried off looks round first
      stuck = `${now.x},${now.z}` === was ? stuck + 1 : 0;
      if (stuck > 5) { say('누가 길을 막고 있다. 잠시 뒤에 다시 가 보자.'); break; }
    }
    if (mine !== route) return;
    routing = false;
    const next = tapped;
    tapped = null;
    if (ui !== home || !free()) return;
    survey();
    if (next) aim(next);
  }
  const goTo = (x, z) => follow((b) => { const way = pathToTile(ui.def, b, x, z, { beaten: beatenNow() }); return way && { way }; });
  /** To a target and what is done there; `push` = the way a bag is to go. */
  async function use(target, push = '') {
    if (target.kind === 'bag' && target.pushes.length > 1 && !push) {
      choice = target;
      say('샌드백을 어느 쪽으로 밀까?');
      survey();
      return;
    }
    await follow((b) => {
      const t = targetsOf(b, floodGym(ui.def, b, { beaten: beatenNow() })).find((o) => o.key === target.key);
      return t && push ? t.pushes.find((p) => p.dir === push) : t;
    }, async (dir) => {
      if (['leader', 'bag', 'back'].includes(target.kind)) { await press(dir); return; }
      Object.assign(boardNow(), { dir });
      ui.scene.board.dir = dir;
      draw();
      await act();
    });
  }

  /* ---------------- a tap on the floor ---------------- */

  /** A point of the page on the picture: the tile there, and where that is in the pixels of the floor (`css` = page pixels for one of them). */
  function pointAt(ev) {
    const box = ui.canvas.getBoundingClientRect();
    const spot = box.width && ui.painter.view ? ui.painter.at(((ev.clientX - box.left) / box.width) * ui.canvas.width, ((ev.clientY - box.top) / box.height) * ui.canvas.height) : null;
    return spot && { ...spot, css: (spot.k * box.width) / ui.canvas.width, mouse: ev.pointerType === 'mouse' };
  }
  /** What to say of a door, a fence or stairs that are shut, '' = none is there. */
  function shutKo(board, { x, z }) {
    const { def } = ui;
    const own = gymKindOf(def.kind)?.shutKo?.(def, board, { x, z });
    if (own) return calmKo(own);
    const room = roomOf(def, board.room);
    const way = room.ways?.find((w) => w.x === x && z <= w.z);
    if (way) return `${withJosa(way.signKo, '으로', '로')} 가는 문이다. 이 방의 트레이너${visit ? '에게 말을 걸면' : '를 이기면'} 열린다.`;
    if (def.fences && isFenced(def, board, x, z)) return `${withJosa(FENCE_KO[shutTone(board)], '이', '가')} 길을 막고 있다. 스위치를 밟으면 열린다.`;
    return def.ice && tileAt(room, x, z) === 'y' ? '얼음이 계단을 막고 있다. 아래쪽 방의 얼음을 모두 한 번씩만 밟으면 열린다.' : '';
  }
  /** What a tap means: `{ target }`, `{ push }`, `{ slide }`, `{ step }`, `{ tile }`, `{ self }`, or `{ no }` = what to say instead. */
  function meaning(tap) {
    const noWay = ownKo('noWayKo') || NO_WAY_KO[ui.def.kind] || '아직 그쪽으로 이어진 길이 없다.';
    const { def, sight } = ui;
    const board = boardNow();
    const at = (o, dz = 0) => o.x === tap.x && o.z === tap.z + dz;
    if (choice) { // its arrows lie over whatever is there
      const [mx, my] = ui.painter.middle(choice.x, choice.z);
      const far = Math.max(16, ARROW_FAR / tap.css);
      const side = choice.pushes.map(({ dir }) => ({ dir, d: Math.hypot(tap.px - mx - DIRS[dir][0] * far, tap.py - my - DIRS[dir][1] * far) })).sort((a, b) => a.d - b.d)[0];
      if (side.d <= Math.max(8, (tap.mouse ? 10 : 16) / tap.css)) return { push: side.dir };
    }
    const dark = Boolean(found.key || def.lights || def.glow);
    const { slides, flood } = sight;
    const rest = tap.x != null && flood.rest.has(`${tap.x},${tap.z}`);
    // An arm beside the player is pushed; where the floor behind it is in reach another way, that is what is meant.
    const arms = sight.list.filter((t) => t.kind === 'turnstile' && at(t)).sort((a, b) => a.way.length - b.way.length);
    if (arms.length && (arms[0].way.length === 1 || !rest)) return { target: arms[0] };
    const list = arms.length || rest ? sight.list.filter((t) => t.kind !== 'turnstile') : sight.list;
    // What stands on the tile, then whose head is there: people are taller than their tile.
    const dim = Boolean(def.falls); // nothing may tell where the floor goes on, and every step counts: a head is no person there
    const hit = list.find((t) => (at(t) || (t.kind === 'quiz' && def.quiz[t.i].x.includes(tap.x) && (tap.z === t.z || tap.z === t.z - 1))) && t.kind !== 'back') || (dim ? null : list.find((t) => at(t, 1) && (PEOPLE.has(t.kind) || t.kind === 'bag' || t.kind === 'won')));
    if (hit) return { target: hit };
    const lane = slides.find((l) => [...l.tiles, ...l.breaks].some(([x, z]) => at({ x, z })));
    if (lane) return { slide: lane.dir };
    if (at(board)) return { self: true };
    // A finger that missed: the nearest thing, on floor that can be walked on only what is all but touched.
    const exact = isFloorKind(def.kind); // so many things lie side by side there that a tap in the middle of a tile means that tile
    const most = (rest ? (tap.mouse ? 0 : exact ? 10 * tap.css : Math.min(FINGER, 20 * tap.css)) : dim ? 10 : FINGER) / tap.css;
    const off = ([x, y]) => Math.hypot(tap.px - x, tap.py - y);
    const close = [
      ...list.filter((t) => !t.word && t.kind !== 'back' && t.kind !== 'crack').map((t) => ({ target: t, d: Math.min(off(ui.painter.middle(t.x, t.z)), !dim && (PEOPLE.has(t.kind) || t.kind === 'bag') ? off(ui.painter.middle(t.x, t.z - 1)) : Infinity) })),
      ...slides.map((l) => ({ slide: l.dir, d: Math.min(...[...l.tiles, ...l.breaks].map(([x, z]) => off(ui.painter.middle(x, z)))) })),
    ].filter((o) => o.d <= most).sort((a, b) => a.d - b.d)[0];
    if (close) return close;
    const wide = roomOf(def, board.room).backs?.find((b) => b.z === tap.z && b.xs.includes(tap.x)); // a mat two tiles wide
    const mat = list.find((t) => t.kind === 'back' && (at(t) || (wide && t.z === wide.z && wide.xs.includes(t.x))));
    if (mat) return { target: mat };
    if (rest) return { tile: tap };
    if (dim) return { step: stepToward(board, Math.floor(tap.px / 16), tap.z ?? (tap.py < 0 ? 0 : board.z + 9)) };
    if (tap.x == null) return {};
    const shut = shutKo(board, tap);
    if (shut) return { no: shut };
    const thing = thingAt(def, board, tap.x, tap.z);
    if (thing?.kind === 'bag') return { no: '이 샌드백은 지금 밀 수 없다. 다른 샌드백부터 밀어 보자.' };
    if (thing?.kind === 'block' && isStuck(board, thing.i)) return { no: LOOK_KO.stuck };
    if (thing?.kind === 'winch' && !board.winch) return { no: noWay };
    if (thing && !dark && LOOK_KO[thing.kind] && thing.kind !== 'guide') return { no: LOOK_KO[thing.kind] };
    if (thing && !dark) return { no: noWay };
    const near = nearestTile(flood, tap.x, tap.z, dark ? Infinity : 2.3);
    if (near && (near.x !== board.x || near.z !== board.z)) return { tile: near };
    return { no: def.snowballs || def.kind === 'ice_blocks' ? '얼음 위에서는 빛나는 길로만 미끄러질 수 있다.' : noWay };
  }
  function aim(tap) {
    if (!free() || !ui.sight) return;
    if (quiz >= 0) { quiz = -1; say(howKo()); survey(); } // somewhere else is no answer
    const m = meaning(tap);
    if (m.push) use(choice, m.push);
    else if (m.target) use(m.target);
    else if (m.slide) press(m.slide);
    else if (m.step) press(m.step);
    else if (m.tile) goTo(m.tile.x, m.tile.z);
    else if (m.self) act();
    else {
      if (choice) { choice = null; survey(); }
      if (m.no) say(m.no);
    }
  }
  function onTap(ev) {
    ev.stopPropagation();
    if (!ui?.scene || ui.dragged || ctx.isBusy()) return;
    const tap = pointAt(ev);
    if (!tap || ui.scene.turnstile) return;
    if (tap.part != null) { // the chart shows another part of the floor; the player stays where they are
      if (moving || routing) return;
      ui.painter.peek = ui.painter.peek === tap.part ? null : tap.part;
      draw();
      return;
    }
    if (tap.x != null) ripple(tap);
    if (moving || routing) { // somewhere else after this step
      if (routing) tapped = tap;
      route += routing ? 1 : 0;
      if (routing) resume(ui);
      return;
    }
    aim(tap);
  }
  /** The way that was given up ends with the step it is on; then the new one begins. */
  async function resume(home) {
    const mine = route;
    while (moving) await new Promise((done) => { setTimeout(done, 16); });
    if (mine !== route || ui !== home) return;
    routing = false;
    const next = tapped;
    tapped = null;
    if (!free()) return;
    survey();
    if (next) aim(next);
  }
  function ripple({ x, z }) {
    if (still()) return;
    const mine = (rippleRun += 1);
    const home = ui;
    const begun = performance.now();
    const next = (now) => {
      if (mine !== rippleRun || ui !== home || !ui.scene) return;
      const t = Math.max(0, (now - begun) / RIPPLE_MS);
      ui.scene.ripple = t < 1 ? { x, z, t } : null;
      if (!moving) draw();
      if (t < 1) requestAnimationFrame(next);
    };
    next(begun);
  }

  /** The mouse over the floor, or over a button of a goal. */
  function hover(spot) {
    if (!ui?.scene) return;
    const was = ui.scene.hover;
    if (was?.x === spot?.x && was?.z === spot?.z) return;
    ui.scene.hover = spot ? { x: spot.x, z: spot.z, kind: spot.kind || '' } : null;
    if (!moving) draw();
  }
  function onHover(ev) {
    if (ev.pointerType !== 'mouse' || ev.buttons || !free() || !ui.sight) return;
    const tap = pointAt(ev);
    const m = tap && tap.part == null ? meaning(tap) : {};
    const board = boardNow();
    if (tap?.part != null) { ui.canvas.style.cursor = 'pointer'; hover(null); return; }
    const spot = m.target || m.tile || (m.step && { x: board.x + DIRS[m.step][0], z: board.z + DIRS[m.step][1] }) || (m.slide || m.push || (m.self && tap) ? tap : null);
    ui.canvas.style.cursor = spot ? 'pointer' : 'default';
    hover(spot);
  }

  /* ---------------- the buttons ---------------- */

  /** A narrow button breaks its line before a `·`, never after it. */
  const whole = (text) => text.replace(/ · (.*)$/, (tail) => ` ${tail.trim().replaceAll(' ', '\u00a0')}`);
  /**
   * Arrows and the switches that turn them stand four in a row, often of one name: two lines of a narrow button hold this much of it.
   * Read out, the button keeps its whole name.
   */
  const brief = (kind, name) => (kind === 'spin' ? name.replace(/^(\S+) 화살표 밟기/, (_, side) => `${SIDE_SIGN[side]} 화살표`).replace(/에서 (\d번째)$/, ' $1')
    : kind === 'star' ? name.replace(' 돌리기', '') : name);
  /** The leader, or the two who stand side by side: the first of them is the last trainer of the story. */
  function bossKo() {
    const { boss, trainers } = stageOf(ui.id);
    return ui.def.partner ? `${withJosa(trainers.at(-1).nameKo, '과', '와')} ${boss.nameKo}` : boss.nameKo;
  }
  /** Where the arrow of a switch will point once it is pressed. */
  const starTo = (i) => { const board = boardNow(); return arrowAt(ui.def, { ...board, flip: board.flip ^ (1 << i) }, roomOf(ui.def, board.room), ui.def.turns[i][0], ui.def.turns[i][1]); };
  /** What a goal is called on its button. */
  function nameGoal(t) {
    const { def } = ui;
    const own = gymKindOf(def.kind)?.nameGoal?.(t, def, boardNow());
    if (own) return own;
    if (t.kind === 'leader') return `${LEADER_KO} ${bossKo()}에게 ${visit ? '말 걸기' : '도전'}`;
    if (t.kind === 'light') return '스위치 밟기';
    if (t.kind === 'fence') return `${FENCE_KO[t.opens]} 열기`;
    if (t.kind === 'hole') return t.known ? `${t.i + 1}번 ${t.up ? '김으로 올라가기' : '구멍으로 내려가기'}` : t.up ? '위층으로 올라가기' : '아래층으로 내려가기';
    if (t.kind === 'turnstile') return `회전문 ${DIR_KO[t.to]} 밀기`;
    if (t.kind === 'star') return `별빛을 ${DIR_KO[starTo(t.i)]} 돌리기`;
    if (t.kind === 'crack') return '금 간 얼음 밟기';
    if (t.kind === 'exhibit') return '전시대 보기';
    if (t.kind === 'chat') return '손님에게 말 걸기';
    if (t.signKo) return withJosa(t.signKo, '으로', '로');
    if (t.kind === 'exit' && roomOf(def, boardNow().room).exit.nameKo) return roomOf(def, boardNow().room).exit.nameKo;
    if (t.kind === 'pad' && def.turns) return '별자리 문으로 들어가기';
    if (t.kind === 'trainer') return `${nameOf(t.id)}에게 말 걸기`;
    if (t.kind === 'deaf') return `${stageOf(ui.id).boss.nameKo}에게 말 걸기`;
    if (t.kind === 'cart') return '거미 카트 타기';
    if (t.kind === 'lever') return `${LEVER_KO[t.i]} 당기기`;
    if (t.kind === 'winch') return '폭포 손잡이 돌리기';
    if (t.kind === 'turn') return '발판 돌리기';
    if (t.kind === 'drive') return `발판 ${DIR_KO[t.to]}`;
    if (t.kind === 'pad') return '입구로 워프하기';
    if (t.kind === 'bag') return '샌드백 밀기';
    if (t.kind === 'can') {
      const rows = [...new Set(def.cans.map(([, z]) => z))];
      return `${rows.indexOf(t.z) + 1}줄 ${def.cans.filter(([x, z]) => z === t.z && x <= t.x).length}번 쓰레기통`;
    }
    if (t.kind === 'tree') return '작은 나무 베기';
    if (t.kind === 'quiz') return '퀴즈 풀기';
    if (t.kind === 'photo') return '사진 보기';
    if (t.kind === 'spin') return `${SIDE_KO[t.arrow]} 화살표 밟기`;
    if (t.kind === 'warp') {
      const [x0, z0, x1, z1] = def.rooms[0].sections[roomNo(t)];
      return `${t.x < (x0 + x1) / 2 ? '왼쪽' : '오른쪽'} ${t.z < (z0 + z1 + 3) / 2 ? '위' : '아래'} 워프${t.known ? ' · 가 본 곳' : ''}`;
    }
    if (t.kind === 'water') return WATER_KO[t.level];
    if (t.kind === 'gears') return SWITCH_KO[t.tone];
    if (t.kind === 'door') return `${MARK_KO[t.mark]} 문으로 들어가기`;
    if (t.kind === 'lift') {
      if (t.from[0] !== t.to[0]) return `${def.rooms.findIndex((r) => r.id === t.to[0]) + 1}층 승강기`;
      const [dx, dz] = [t.to[1] - t.from[1], t.to[2] - t.from[2]];
      return `${SIDE_KO[Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'r' : 'l') : dz > 0 ? 'd' : 'u']} 승강기`;
    }
    return t.kind === 'exit' ? '다음 방으로' : '앞 방으로';
  }
  /** The goals nearest to the player, the leader before all; two of one name are told apart by where they are. */
  function goalsNow() {
    const board = boardNow();
    const rank = (t) => (t.kind === 'leader' ? 0 : t.quiet ? 6 : t.kind === 'quiz' || (t.kind === 'can' && board.locks) ? 1 : t.kind === 'exit' || t.kind === 'door' || t.kind === 'way' || t.kind === 'fence' || t.kind === 'light' ? 1 : t.kind === 'winch' ? 1 : t.kind === 'pad' || t.kind === 'deaf' || t.kind === 'cannon' ? 5 : t.kind === 'back' ? 4 : t.x === board.x && t.z === board.z ? 3 : 2);
    const nearest = (t) => (t.kind === 'crack' ? !ui.sight.targets.some((o) => o.kind === 'crack' && (o.way.length < t.way.length || (o.way.length === t.way.length && o.key < t.key))) : !t.id || !ui.sight.targets.some((o) => o !== t && o.id === t.id && (o.way.length < t.way.length || (o.way.length === t.way.length && o.key < t.key))));
    const list = ui.sight.targets.filter(nearest).map((t) => ({ t, name: nameGoal(t) })).sort((a, b) => rank(a.t) - rank(b.t) || a.t.way.length - b.t.way.length).slice(0, GOALS);
    for (const o of list) {
      const twins = list.filter((p) => nameGoal(p.t) === nameGoal(o.t));
      o.first = list.indexOf(twins[0]);
      o.place = 0;
      if (twins.length < 2) continue;
      const wide = (key) => Math.max(...twins.map((p) => p.t[key])) - Math.min(...twins.map((p) => p.t[key]));
      const key = wide('x') >= wide('z') ? 'x' : 'z';
      const place = twins.map((p) => p.t).sort((a, b) => a[key] - b[key]).indexOf(o.t);
      o.place = place;
      const ends = key === 'x' ? ['왼쪽', '오른쪽'] : ['위쪽', '아래쪽'];
      o.name += ` · ${place === 0 ? ends[0] : place === twins.length - 1 ? ends[1] : twins.length === 3 ? '가운데' : `${ends[0]}에서 ${place + 1}번째`}`;
    }
    return list.sort((a, b) => a.first - b.first || a.place - b.place); // those of one name stand as they lie on the map
  }
  function fillGoals() {
    if (!ui.goals) return;
    const row = quiz >= 0 ? [['yes', '예 (O)', true], ['no', '아니오 (X)', false]].map(([no, name, yes]) => ({ key: `answer:${no}`, kind: 'answer', name, spot: null, run: () => answer(yes) })) : choice
      ? [...choice.pushes.map(({ dir }) => ({ key: `push:${dir}`, kind: 'push', name: `${DIR_KO[dir]} 민다`, spot: { x: choice.x + DIRS[dir][0], z: choice.z + DIRS[dir][1] }, run: () => use(choice, dir) })),
        ...(choice.pushes.length < GOALS ? [{ key: 'push:no', kind: 'stop', name: '그만두기', run: () => { choice = null; say(howKo()); survey(); } }] : [])]
      : goalsNow().map(({ t, name }) => ({ key: t.key, kind: t.kind, name, spot: t, run: () => use(t) }));
    const none = ownKo('noneKo') || NONE_KO[ui.sight.slides.length ? 'slides' : ui.def.theme] || NONE_KO[ui.def.kind] || '맵에서 갈 곳을 눌러요';
    const now = JSON.stringify([none, ...row.map((r) => [r.key, r.name])]);
    ui.runs = new Map(row.map((r) => [r.key, r]));
    if (ui.goals.dataset.pkGoals === now) return;
    ui.goals.dataset.pkGoals = now;
    ui.goals.replaceChildren(...(row.length ? row.map(({ key, kind, name }) => el('button', {
      type: 'button',
      className: 'pk-btn',
      dataset: { pkGymGoal: key, pkGymKind: kind },
      ...(kind === 'fence' ? { 'aria-label': `${name}. ${howKo()}` } : kind === 'leader' || brief(kind, name) !== name ? { 'aria-label': name } : {}),
      onClick: () => { if (free() && !routing) { hover(null); ui.runs.get(key)?.run(); } },
      onPointerenter: (ev) => { if (ev.pointerType === 'mouse') hover(ui.runs.get(key)?.spot); },
      onPointerleave: () => hover(null),
      // One of four on a phone, the button is too narrow for the job as well: its colour tells it.
    }, kind === 'leader' ? [el('span', { className: 'pk-gym-job', text: `${LEADER_KO} ` }), whole(name.slice(LEADER_KO.length + 1))] : [whole(brief(kind, name))])) : [el('p', { className: 'pk-ctrl-hint', text: none })]));
  }

  function controls() {
    const tool = (name, text, onClick, more = {}) => el('button', { type: 'button', className: 'pk-btn', text, dataset: { pkGymAct: name }, onClick, ...more });
    ui.undo = ui.def.undo ? tool('undo', '되돌리기', undo, { disabled: !ui.past.length, 'aria-label': '마지막 움직임 되돌리기' }) : null;
    ui.goals = el('div', { className: 'pk-gym-row pk-gym-goals', role: 'group', 'aria-label': '지금 할 수 있는 것' });
    return el('div', { className: 'pk-ctrl-panel pk-gym-ctrl' }, [
      ui.goals,
      el('div', { className: 'pk-gym-row pk-gym-tools', role: 'group', 'aria-label': '체육관 메뉴' }, [
        ui.undo,
        tool('reset', '처음부터', restart),
        visit ? null : tool('skip', whole(`건너뛰기${costTag(skipCost())}`), askSkip, { 'aria-label': `퍼즐 건너뛰기${costTag(skipCost())}` }),
        tool('leave', '나가기', leave, { 'aria-label': '체육관 나가기' }),
      ]),
    ]);
  }

  /** Inside a Gym already won, with the puzzle as on the first day. Nobody looks out for the player (`calm`). */
  function newVisit(id, board) {
    visit = { id, at: placeNow(ctx.rs()), board, beaten: Object.assign(new Set(), { calm: true }) };
    seenClock.set(id, 0);
    seenWon.set(id, new Set());
    quiz = -1;
  }
  function visitGym({ id }) {
    const def = gymPuzzleOf(db, id);
    if (!def) return false;
    if (ui?.id === id) { dropView(); ui = null; } // as on coming in
    newVisit(id, newBoard(def));
    line = '';
    ctx.renderCurrentView();
    return true;
  }

  return {
    kind: 'gym_puzzle',
    ownsView: (rs) => Boolean(openId(rs)),
    renderView() {
      const rs = ctx.rs();
      const id = openId(rs);
      if (!id) return false;
      run += 1;
      stopRoute();
      moving = false;
      queued = '';
      const fresh = ui?.id !== id;
      if (fresh) build(id);
      if (fresh) scale = ui.def.near && globalThis.innerWidth < NARROW ? 1 : 0;
      look = null;
      if (fresh || !line) line = ui.def.kind === 'museum_paths' && !visit && !boardNow().n ? FIRST_KO : howKo();
      if (ui.def.clock && !seenClock.has(id)) seenClock.set(id, clockStage(ui.def, beatenNow()));
      if ((ui.def.falls || ui.def.quiz) && !seenWon.has(id)) seenWon.set(id, new Set(beatenNow()));
      const turned = ui.def.clock && seenClock.get(id) !== clockStage(ui.def, beatenNow());
      ui.scene = sceneOf(boardNow(), beatenNow());
      if (turned) ui.scene.clockAt = seenClock.get(id);
      ctx.stageUI.setRoadTrainers([], { visible: false });
      ctx.stageUI.showTownScene({ message: line, view: ui.frame });
      ctx.renderControls('custom', { node: controls() });
      lookRound(boardNow());
      ui.canvas.setAttribute('aria-label', `${placeKo(id)} 안`);
      fit();
      tick();
      survey();
      if (turned) turnClock();
      if (goneOut() >= 0) blowOut();
      return true;
    },
    onKey(ev) {
      if (!ui?.scene) return false;
      const dir = KEYS[ev.code] || KEYS[ev.key];
      if (quiz >= 0 && (ev.code === 'KeyO' || ev.code === 'KeyX')) { answer(ev.code === 'KeyO'); return true; }
      if (dir) {
        if (routing) stopRoute();
        if (!ev.repeat || !moving) press(dir);
        return true;
      }
      if (ev.repeat) return ACT_KEYS.has(ev.code);
      if (ACT_KEYS.has(ev.code)) { act(); return true; }
      if (ev.code === 'KeyR') { restart(); return true; }
      return false;
    },
    locationKo: (rs) => { const id = openId(rs); return id ? placeKo(id) : ''; },
    guideKo(rs) {
      const id = openId(rs);
      if (!id) return '';
      if (visit) return '체육관 안을 둘러보고 있어요. 트레이너나 관장에게 말을 걸어 보세요';
      const stage = stageOf(id);
      const { partner } = gymPuzzleOf(db, id);
      const bossKo = partner ? `${withJosa(stage.trainers.at(-1).nameKo, '과', '와')} ${stage.boss.nameKo}` : stage.boss.nameKo;
      return `${placeKo(id)}의 퍼즐을 풀고 관장 ${bossKo}에게 도전하세요 · 트레이너 ${gymBeaten(stage, rs).size}/${folkOf(stage).length}`;
    },
    onView: (rs) => { if (!visit) pairAgain(db, rs); },
    blocksSpeed: (rs) => (openId(rs) ? GYM_PUZZLE_KO : ''),
    visitGym,
    leave() {
      run += 1;
      stopRoute();
      visit = null;
      clearTimeout(tickTimer);
      clearTimeout(saveTimer);
      dropView();
      ui = null;
    },
  };
}
