/**
 * The floor of a Gym on the stage itself (engine/gym_puzzle.mjs): it owns the screen from the Gym's door to its leader. The player walks with the
 * pad, the keys or by tapping a tile; whoever sees them battles right there and the walk goes on from the same tile. `ui/gym_paint.mjs` draws it.
 */
import {
  actGym, BACK, DIRS, clockStage, GYM_PUZZLE_KO, GYM_SKIP_COST, gymBeaten, gymBoard, gymPuzzleOf, gymPuzzleOpen, moveGym, newBoard, resetGymBoard,
  solveGymPuzzle, thingAt,
} from '../engine/gym_puzzle.mjs';
import { withJosa } from '../engine/josa.mjs';
import { costTag } from '../engine/points.mjs';
import { formatStoryText, trainerScene } from '../engine/story.mjs';
import { el } from './assets.mjs';
import { createGymPainter } from './gym_paint.mjs';
import { GYM_PUZZLE_CSS } from './gym_puzzle_style.mjs';
import { facAsk } from './pt_fac.mjs';
import { ptButton } from './pt_kit.mjs';

const DIR_KO = { u: '위로', l: '왼쪽으로', d: '아래로', r: '오른쪽으로' };
const DIR_ICON = { u: '▲', l: '◀', d: '▼', r: '▶' };
const KEYS = { ArrowUp: 'u', ArrowDown: 'd', ArrowLeft: 'l', ArrowRight: 'r', KeyW: 'u', KeyS: 'd', KeyA: 'l', KeyD: 'r' };
const ACT_KEYS = new Set(['Enter', 'NumpadEnter', 'Space', 'KeyZ']);
/** The view of a DS: so many of the game's pixels across, more or less, so that each is a whole number of the screen's. */
const DS_W = 256;
const STEP_MS = 150;
const HOLD_MS = 230; // a held button walks on after this
const LOOK_MS = 480; // the sign over a trainer's head
const TICK_MS = 520;
const SAVE_MS = 900; // a walk is saved when it rests
const TAP_FAR = 1200; // boards looked at for the way to a tapped tile

const HOW = {
  clock: '트레이너를 이길 때마다 꽃시계 바늘이 돌아가 다리가 되어 준다.',
  dark_doors: '손전등으로 바닥에서 빛나는 무늬를 찾아, 같은 무늬가 그려진 문으로 들어가자.',
  bags_tires: '샌드백을 밀면 레일을 따라 미끄러져 타이어 더미를 무너뜨린다.',
  water_levels: '주황, 초록, 파랑 버튼을 밟아 물 높이를 바꾸고 나무판을 건너자.',
  moving_platforms: '승강기 발판에 올라서면 화살표가 가리키는 쪽으로 움직인다.',
  ice_snowballs: '높은 곳에서 미끄러져 내려와 속도가 붙으면 눈덩이를 부술 수 있다.',
  rotating_gears: '초록과 파랑 스위치는 톱니바퀴를 반의반 바퀴, 빨간 스위치는 반 바퀴 돌린다.',
};
const LEVEL_KO = ['낮아졌다', '중간이 되었다', '높아졌다'];
const LOOK_KO = {
  guide: '이 체육관의 안내원이다. 관장은 가장 안쪽에서 기다리고 있다.',
  statue: '포켓몬 석상이다. 이 체육관에서 이긴 트레이너들의 이름이 새겨져 있다.',
  snowball: '커다란 눈덩이다. 멈춰 선 채로는 꿈쩍도 하지 않는다.',
  tire: '타이어가 높이 쌓여 있다. 샌드백을 부딪히면 무너질 것 같다.',
  nothing: '특별한 것은 없다.',
};
const NO_FIGHTER_KO = '싸울 수 있는 포켓몬이 없어요. 체육관에서 나가 포켓몬을 쉬게 해 주세요.';
const WON_KO = '좋은 승부였어! 관장은 만만치 않으니 조심해.';

function ensureStyle() {
  if (document.getElementById('pk-gym-puzzle-style')) return;
  document.head.appendChild(Object.assign(document.createElement('style'), { id: 'pk-gym-puzzle-style', textContent: GYM_PUZZLE_CSS }));
}

const still = () => Boolean(globalThis.__pkFastAnim) || Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t));

export function createGymPuzzleFeature(ctx) {
  const { db } = ctx;
  let practice = null; // `{ id, board, beaten }`: a Gym already won, played once more. It is nowhere in the save.
  let ui = null; // `{ id, def, painter, frame, canvas, scene }` of the Gym on screen
  let moving = false;
  let queued = '';
  let all = false;
  let line = '';
  let saveTimer = null;
  let tickTimer = null;
  let holdTimer = null;
  let run = 0; // walks begun: one that is not the last any more stops
  const seenClock = new Map(); // how far the hands of a clock were when they were last looked at

  const stageOf = (id) => db.story.stages.find((s) => s.id === id);
  const openId = (rs) => (practice ? practice.id : gymPuzzleOpen(db, rs) ? rs.stageId : '');
  const folkOf = (stage) => [...stage.trainers, ...(stage.extraTrainers || [])];
  const trainerOf = (id) => folkOf(stageOf(ui.id)).find((t) => t.id === id);
  const beatenNow = () => practice?.beaten || gymBeaten(stageOf(ui.id), ctx.rs());
  const boardNow = () => practice?.board || gymBoard(db, ctx.rs(), ui.id);
  const placeKo = (id) => `${stageOf(id).locationKo} 체육관`;

  function saveSoon() {
    if (practice) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, SAVE_MS);
  }
  function saveNow() {
    clearTimeout(saveTimer);
    saveTimer = null;
    return practice ? null : ctx.persist();
  }

  /* ---------------- the picture ---------------- */

  function sceneOf(board, beaten) {
    return { board: structuredClone(board), beaten: new Set(beaten), x: board.x, z: board.z, h: board.h, foot: 0, guideDir: '', tick: 0, female: ctx.rs().playerGender === 'female' };
  }

  function build(id) {
    ensureStyle();
    const def = gymPuzzleOf(db, id);
    const canvas = el('canvas', { className: 'pk-gym-canvas', role: 'img', dataset: { pkGymCanvas: id } });
    const frame = el('div', { className: 'pk-gym-view' }, [canvas]);
    canvas.addEventListener('click', onTap);
    ui?.watch?.disconnect();
    ui = { id, def, painter: createGymPainter(def, { people: db.gym_puzzles.people, onReady: () => draw() }), frame, canvas, scene: null };
    if (globalThis.ResizeObserver) {
      ui.watch = new ResizeObserver(() => fit());
      ui.watch.observe(frame);
    }
  }

  /** The canvas in the pixels of the screen, and how many of them make one of the game's. */
  function fit() {
    if (!ui) return;
    const [w, h] = [ui.frame.clientWidth, ui.frame.clientHeight];
    if (!w || !h) return;
    const dpr = Math.min(3, globalThis.devicePixelRatio || 1);
    const [W, H] = [Math.round(w * dpr), Math.round(h * dpr)];
    if (ui.canvas.width !== W || ui.canvas.height !== H) Object.assign(ui.canvas, { width: W, height: H });
    ui.zoom = Math.max(1, Math.round(W / DS_W));
    draw();
  }
  function draw() {
    if (!ui?.scene || !ui.zoom) return;
    ui.painter.draw(ui.canvas, ui.scene, { all, zoom: ui.zoom });
    const { board } = ui.scene;
    Object.assign(ui.canvas.dataset, { pkRoom: board.room, pkAt: `${board.x},${board.z}`, pkDir: board.dir, pkWalk: moving ? '1' : '', pkCorner: ui.painter.corner().join(',') });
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
    switch (frame.type) {
      case 'step':
      case 'slide':
      case 'back':
      case 'jump': {
        const icy = frame.type === 'slide' || frame.type === 'back';
        ui.odd = !ui.odd;
        const ms = frame.type === 'jump' ? 300 : icy ? [130, 95, 72, 56][frame.speed] ?? 95 : STEP_MS;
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
        return change(after, mine);
      case 'bump':
        if (frame.dir !== s.board.dir) s.board.dir = frame.dir;
        return play(70, () => {}, mine);
      default:
        return true;
    }
  }

  /** Dark, and somewhere else. */
  async function change(after, mine, more = () => {}) {
    const s = ui.scene;
    if (!(await play(170, (t) => { s.fade = t; }, mine))) return false;
    more();
    Object.assign(s, sceneOf(after, s.beaten), { tick: s.tick, fade: 1 });
    const ok = await play(190, (t) => { s.fade = 1 - t; }, mine);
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

  const free = () => Boolean(ui?.scene) && !moving && !ctx.isBusy();

  /** One press of a direction. True = it was used. */
  async function press(dir) {
    if (!ui?.scene || ctx.isBusy()) return;
    if (moving) { queued = dir; return; }
    const board = boardNow();
    const beaten = beatenNow();
    // Whoever steps on the floor is shown where they were until their picture gets there.
    const before = structuredClone(board);
    const res = moveGym(ui.def, board, dir, { beaten });
    await walk(before, board, res);
  }

  async function walk(before, board, res) {
    const mine = (run += 1);
    moving = true;
    const s = ui.scene;
    Object.assign(s, sceneOf(before, s.beaten), { tick: s.tick, bits: [], spray: [] });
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
    if (next) press(next);
  }

  /** What is worth a word after a press. */
  function tell(frames) {
    const last = frames.at(-1);
    if (!last) return;
    if (last.type === 'water') say(`물 높이가 ${LEVEL_KO[last.to]}.`);
    else if (last.type === 'gears') say('톱니바퀴가 돌아가 다리의 방향이 바뀌었다.');
    else if (last.type === 'door' && last.why === 'wrong') say('틀린 문이었다! 처음 방으로 돌아왔다. 바닥의 무늬도 달라졌다.');
    else if (last.type === 'door' && last.why === 'right') say('맞는 문이었다! 다음 방으로 들어왔다.');
    else if (last.type === 'bag' && last.tire != null) say('샌드백이 타이어 더미를 무너뜨렸다!');
    else if (frames.some((f) => f.type === 'break')) say('눈덩이를 부수고 지나갔다!');
    else if (last.type === 'back') say('속도가 모자라 올라가지 못하고 미끄러졌다.');
    else if (last.type === 'bump' && last.id) say(beatenNow().has(last.id) ? `${withJosa(nameOf(last.id), '은', '는')} 이미 이긴 트레이너다.` : '트레이너가 길목을 지키고 있다. 조사/밀기로 말을 걸자.');
    else if (last.type === 'bump' && last.on) say(LOOK_KO[last.on]);
    else if (line !== HOW[ui.def.kind] && ['step', 'slide', 'jump'].includes(last.type)) say(HOW[ui.def.kind]);
  }
  const nameOf = (id) => trainerOf(id)?.nameKo || '트레이너';

  async function act() {
    if (!free()) return;
    const board = boardNow();
    const before = structuredClone(board);
    const res = actGym(ui.def, board, { beaten: beatenNow() });
    if (res.boss) { await reachLeader(); return; }
    if (res.meet) { await meet(res.meet); return; }
    if (res.frames) { await walk(before, board, { frames: res.frames }); return; }
    if (res.look === 'trainer') say(`${nameOf(res.id)}: “${WON_KO}”`);
    else if (res.look === 'clue') say('바닥에서 무늬가 파랗게 빛나고 있다. 같은 무늬의 문을 찾자.');
    else if (res.look === 'nothing' && line !== HOW[ui.def.kind]) say(HOW[ui.def.kind]);
    else say(LOOK_KO[res.look] || LOOK_KO.nothing);
    if (res.look === 'guide') { ui.scene.guideDir = BACK[board.dir]; draw(); } // turns to whoever speaks
  }

  /** A trainer saw the player, or was spoken to: the sign, their steps, their words, the battle. */
  async function meet({ id, dir }) {
    const rs = ctx.rs();
    const trainer = trainerOf(id);
    if (!practice && !(rs.party || []).some((m) => m && !m.isEgg && m.hp > 0)) {
      say(NO_FIGHTER_KO);
      return;
    }
    const mine = (run += 1);
    moving = true;
    const s = ui.scene;
    const { x, z } = ui.def.trainers.map((t) => t.id === id && { ...t, ...(s.board.folk?.[id] ? { x: s.board.folk[id][0], z: s.board.folk[id][1] } : {}) }).find(Boolean);
    s.bang = id;
    s.moved = { [id]: { x, z, dir } };
    ui.canvas.dataset.pkBang = id;
    draw();
    let ok = await play(LOOK_MS, () => {}, mine);
    const [dx, dz] = DIRS[dir];
    const far = Math.abs(s.x - x) + Math.abs(s.z - z) - 1;
    if (ok && far > 0) {
      s.bang = '';
      ok = await play(STEP_MS * far, (t) => { s.moved = { [id]: { x: x + dx * far * t, z: z + dz * far * t, dir, foot: footAt((far * t) % 1, Math.floor(far * t) % 2 === 0) } }; }, mine);
    }
    if (mine !== run) return;
    moving = false;
    queued = '';
    delete ui.canvas.dataset.pkBang;
    s.bang = '';
    s.moved = null;
    draw();
    if (!ok) return;
    if (practice) {
      practice.beaten.add(id);
      say(`${withJosa(trainer.nameKo, '과', '와')} 마주쳤다! 연습이라 배틀 없이 이긴 것으로 친다.`);
      await turnClock();
      return;
    }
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
    say(now >= def.clock.order.length ? '꽃시계가 열두 시를 가리키자 분수가 멈췄다! 관장에게 가는 길이 열렸다.' : '꽃시계 바늘이 돌아가 새로운 길을 이었다!');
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
  }

  async function reachLeader() {
    const { id } = ui;
    const leader = stageOf(id).boss.nameKo;
    if (practice) {
      endPractice();
      ctx.toast(`관장 ${leader} 앞에 도착했어요. 퍼즐을 다시 풀었어요!`);
      return;
    }
    solveGymPuzzle(db, ctx.rs(), id);
    await saveNow();
    ctx.renderCurrentView();
  }

  function endPractice() {
    practice = null;
    run += 1;
    moving = false;
    ctx.renderCurrentView();
  }
  function leave() {
    if (ctx.isBusy()) return;
    if (practice) { endPractice(); return; }
    run += 1;
    moving = false;
    clearTimeout(saveTimer);
    ctx.leaveGym();
  }

  function restart() {
    if (!ui?.scene || ctx.isBusy()) return;
    run += 1;
    moving = false;
    queued = '';
    const board = practice ? (practice.board = newBoard(ui.def)) : resetGymBoard(db, ctx.rs(), ui.id);
    Object.assign(ui.scene, sceneOf(board, beatenNow()), { bits: [], spray: [], bags: null, lift: null, turn: null, level: null, fade: 0, moved: null, bang: '', time: null, clockAt: null });
    draw();
    saveSoon();
    say('입구로 돌아와 처음부터 다시 시작했다. 이긴 트레이너는 그대로다.');
  }

  const skipCost = () => (ctx.devOn() ? 0 : GYM_SKIP_COST);
  let asking = false;
  function askSkip() {
    if (!free() || practice) return;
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

  /* ---------------- a tap on the floor ---------------- */

  const near = (b, x, z) => Object.keys(DIRS).find((d) => b.x + DIRS[d][0] === x && b.z + DIRS[d][1] === z);
  /** The presses that lead to a tile (or beside what stands on it), without anything on the way but steps and slides. */
  function wayTo(x, z) {
    const { def } = ui;
    const beaten = new Set(def.trainers.map((t) => t.id)); // nobody is asked to battle while a way is looked for
    const start = structuredClone(boardNow());
    const solid = thingAt(def, start, x, z);
    const there = (b) => (solid ? Boolean(near(b, x, z)) : b.x === x && b.z === z);
    const key = (b) => `${b.x},${b.z},${b.h},${b.broken ?? ''}`;
    const seen = new Set([key(start)]);
    let row = [{ b: start, way: [] }];
    while (row.length && seen.size < TAP_FAR) {
      const next = [];
      for (const { b, way } of row) {
        for (const dir of Object.keys(DIRS)) {
          const c = structuredClone(b);
          delete c.folk; // those who walk around are elsewhere by then
          const res = moveGym(def, c, dir, { beaten: def.clock ? beatenNow() : beaten, rng: () => 0 });
          if (res.boss || res.leave || !res.frames.length || res.frames[0].type === 'bump' || res.frames[0].type === 'bag') continue;
          const plain = res.frames.every((f) => ['step', 'slide', 'jump'].includes(f.type));
          if (!plain) {
            const f = res.frames.find((g) => g.type === 'step' || g.type === 'slide');
            if (!solid && f && res.frames.filter((g) => g.type === 'step' || g.type === 'slide').at(-1)?.x === x && res.frames.filter((g) => g.type === 'step' || g.type === 'slide').at(-1)?.z === z) return [...way, dir];
            continue;
          }
          if (there(c)) return [...way, dir];
          if (seen.has(key(c))) continue;
          seen.add(key(c));
          next.push({ b: c, way: [...way, dir] });
        }
      }
      row = next;
    }
    return null;
  }

  async function onTap(ev) {
    ev.stopPropagation();
    if (!free()) { queued = ''; return; }
    const box = ui.canvas.getBoundingClientRect();
    const spot = ui.painter.pick(((ev.clientX - box.left) / box.width) * ui.canvas.width, ((ev.clientY - box.top) / box.height) * ui.canvas.height);
    if (!spot) return;
    const board = boardNow();
    // A person is taller than their tile: a tap on the head means them.
    const target = [spot, { x: spot.x, z: spot.z + 1 }].find((p) => ['trainer', 'leader', 'guide'].includes(thingAt(ui.def, board, p.x, p.z)?.kind)) || spot;
    const beside = near(board, target.x, target.z);
    if (beside) { await toward(beside, target); return; }
    if (target.x === board.x && target.z === board.z) { await act(); return; }
    const way = wayTo(target.x, target.z);
    if (!way) { say('그쪽으로는 바로 갈 수 없다.'); return; }
    const token = ui;
    for (const dir of way) {
      const at = `${boardNow().room}`;
      await press(dir);
      const now = ui === token && !moving && !ctx.isBusy() ? boardNow() : null;
      if (!now || now.room !== at || !openId(ctx.rs()) || ui.scene.bang) return;
    }
    const now = boardNow();
    const dir = near(now, target.x, target.z);
    if (dir && thingAt(ui.def, now, target.x, target.z)) await toward(dir, target);
  }
  /** One step to a tile beside, or a word with whoever stands on it. */
  async function toward(dir, { x, z }) {
    const board = boardNow();
    if (['trainer', 'guide', 'leader'].includes(thingAt(ui.def, board, x, z)?.kind)) {
      board.dir = dir;
      ui.scene.board.dir = dir;
      draw();
      await act();
      return;
    }
    await press(dir);
  }

  /* ---------------- the buttons ---------------- */

  const letGo = () => { clearTimeout(holdTimer); holdTimer = null; };
  function hold(dir) {
    letGo();
    press(dir);
    const again = () => {
      holdTimer = setTimeout(() => {
        if (!ui?.frame.clientWidth || ctx.isBusy()) return;
        if (!moving) press(dir);
        again();
      }, moving ? 40 : HOLD_MS / 2);
    };
    holdTimer = setTimeout(again, HOLD_MS);
  }

  function controls() {
    const cost = skipCost();
    const pad = Object.keys(DIR_KO).map((dir) => ptButton(DIR_ICON[dir], {
      cls: `pk-gym-dir is-${dir}`,
      'aria-label': `${DIR_KO[dir]} 가기`,
      dataset: { pkGymDir: dir },
      onPointerdown: (ev) => { if (ev.button > 0) return; ev.currentTarget.setPointerCapture?.(ev.pointerId); hold(dir); },
      onPointerup: letGo,
      onPointercancel: letGo,
      onLostpointercapture: letGo,
      onContextmenu: (ev) => ev.preventDefault(),
      onClick: (ev) => { if (!ev.detail) press(dir); }, // Enter on the button: a finger was heard above already
    }));
    const wide = ptButton(all ? '가까이 보기' : '전체 보기', {
      cls: 'pk-gym-all', 'aria-pressed': String(all), dataset: { pkGymAct: 'all' }, onClick: () => { all = !all; wide.textContent = all ? '가까이 보기' : '전체 보기'; wide.setAttribute('aria-pressed', String(all)); draw(); },
    });
    return el('div', { className: 'pk-gym-ctrl' }, [
      el('div', { className: 'pk-gym-pad', role: 'group', 'aria-label': '움직이기' }, [
        wide, ...pad, ptButton('조사/밀기', { tone: 'main', cls: 'pk-gym-act', dataset: { pkGymAct: 'act' }, onClick: () => act() }),
      ]),
      el('div', { className: 'pk-gym-side' }, [
        ptButton('처음부터', { cls: practice ? 'is-wide' : '', dataset: { pkGymAct: 'reset' }, onClick: restart }),
        practice ? null : ptButton('나가기', { 'aria-label': '체육관 나가기', dataset: { pkGymAct: 'leave' }, onClick: leave }),
        practice
          ? ptButton('연습 그만하기', { cls: 'is-wide', dataset: { pkGymAct: 'leave' }, onClick: leave })
          : ptButton(`퍼즐 건너뛰기${costTag(cost)}`, { cls: 'is-wide', dataset: { pkGymAct: 'skip' }, onClick: askSkip }),
      ]),
    ]);
  }

  function startPractice(id) {
    if (ctx.isBusy()) return;
    const def = gymPuzzleOf(db, id);
    practice = { id, board: newBoard(def), beaten: new Set() };
    line = '';
    seenClock.delete(id);
    ctx.renderCurrentView();
  }

  return {
    kind: 'gym_puzzle',
    ownsView: (rs) => Boolean(openId(rs)),
    renderView() {
      const rs = ctx.rs();
      const id = openId(rs);
      if (!id) return false;
      run += 1;
      moving = false;
      queued = '';
      const fresh = ui?.id !== id;
      if (fresh) build(id);
      if (fresh || !line) line = HOW[ui.def.kind];
      if (ui.def.clock && !seenClock.has(id)) seenClock.set(id, clockStage(ui.def, beatenNow()));
      const turned = ui.def.clock && seenClock.get(id) !== clockStage(ui.def, beatenNow());
      ui.scene = sceneOf(boardNow(), beatenNow());
      if (turned) ui.scene.clockAt = seenClock.get(id);
      ctx.stageUI.setRoadTrainers([], { visible: false });
      ctx.stageUI.showTownScene({ message: line, view: ui.frame });
      ctx.renderControls('custom', { node: controls() });
      ui.canvas.setAttribute('aria-label', `${placeKo(id)} 안`);
      fit();
      tick();
      if (turned) turnClock();
      return true;
    },
    onKey(ev) {
      if (!ui?.scene) return false;
      const dir = KEYS[ev.code] || KEYS[ev.key];
      if (dir) {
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
      if (practice) return '퍼즐을 다시 풀어 보고 있어요. 배틀도 포인트도 없어요';
      const stage = stageOf(id);
      return `${placeKo(id)}의 퍼즐을 풀고 관장 ${stage.boss.nameKo}에게 도전하세요 · 트레이너 ${gymBeaten(stage, rs).size}/${folkOf(stage).length}`;
    },
    blocksSpeed: (rs) => (openId(rs) ? GYM_PUZZLE_KO : ''),
    gymExtra: (gym) => (gymPuzzleOf(db, gym.id) ? { titleKo: '퍼즐 다시 풀어 보기', noteKo: '연습 · 0 P', run: () => startPractice(gym.id) } : null),
    leave() {
      run += 1;
      practice = null;
      letGo();
      clearTimeout(tickTimer);
      clearTimeout(saveTimer);
      ui?.watch?.disconnect();
      ui = null;
    },
  };
}
