/**
 * 낚시, the one window for every water: which rod, the cast, the `!` that has to be answered in time, and again.
 * Rules live in `engine/fishing.mjs`. The scene is a small canvas of whole pixels, scaled up by CSS.
 */
import { castRod } from '../engine/fishing.mjs';
import { timedArt } from '../engine/clock.mjs';
import { costTag } from '../engine/points.mjs';
import { assetUrl, loadImage } from './assets.mjs';
import { backInView, createNotice, el, getItem, isOpen, itemImg, nextFrame } from './menu_kit.mjs';
import { facModal } from './pt_fac.mjs';
import { ptButton, ptSay } from './pt_kit.mjs';

const SHEET = assetUrl('ui/resort/pond.png');
const STYLE_ID = 'pk-fishing-style';
const G = '.game-host[data-game="pokemon"]';
/** The anglers' row of the sheet, 32 × 32 each: rod out, rod down, half up, up. */
const ANGLER_Y = 176;
const LANDING_MS = 620;
/** A press meant for the `!` must not start the next cast. */
const GUARD_MS = 400;
const LINES = Object.freeze({
  ask: '어느 낚싯대로 낚시할까요?',
  cast: '낚싯줄을 던졌어요.',
  wait: '찌를 바라보며 기다려요…',
  bite: '지금이에요!',
  hook: '걸렸어요! 힘껏 끌어 올려요!',
  early: '너무 일찍 당겼어요. 아직 아무것도 물지 않았어요.',
  late: '한발 늦었어요. 포켓몬이 달아나 버렸어요.',
  none: '입질이 없네요. 아무것도 물지 않았어요.',
});

const CSS = `
${G} .pk-fish { display: flex; flex-direction: column; gap: 8px; min-width: 0; outline: none; touch-action: manipulation; user-select: none; -webkit-user-select: none; }
${G} .pk-fx .pk-fish:focus-visible { outline: 0; }
${G} .pk-fish-view { position: relative; align-self: center; width: min(100%, calc(46dvh * var(--ratio))); }
${G} .pk-fish-scene { display: block; width: 100%; height: auto; border-radius: 0; image-rendering: pixelated; background: #56aee0; }
${G} .pk-fish-rod { position: absolute; left: 6px; top: 6px; display: flex; align-items: center; gap: 4px; padding: 2px 8px 2px 4px; border: 2px solid #314a62; background: #fff; color: #283038; font-size: 13px; font-weight: 700; }
${G} .pk-fish-rod[hidden] { display: none; }
${G} .pk-fish .pk-ptp-say { --px: 1; min-height: 60px; font-size: 16px; }
${G} .pk-fish-acts { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 8px; }
${G} .pk-fish-acts > .pk-pt-btn { min-height: 96px; padding: 6px; font-size: 16px; }
${G} .pk-fish-acts > .pk-fish-pick { flex-direction: column; gap: 0; font-size: 14px; }
${G} .pk-fish-pick small { font-size: 12px; font-weight: 600; }
${G} .pk-fish-acts > .pk-fish-pull { font-size: 22px; touch-action: none; }
${G} .pk-fish-acts > .pk-fish-pull.is-now { --f: #d83020; --h: #f8a090; --d: #902010; text-shadow: 1px 1px 0 #902010; }
${G} .pk-fish-more { display: flex; justify-content: center; }
${G} .pk-fish-more:empty { display: none; }
@container pk-modal (max-width: 400px) { ${G} .pk-fish-acts { gap: 6px; } }
`;

const ensureStyle = () => { if (!document.getElementById(STYLE_ID)) document.head.appendChild(el('style', { id: STYLE_ID, text: CSS })); };

let sheetLoad = null;
/** The pond and the anglers, loaded once (a failed load is tried again next time). */
function loadSheet() {
  if (!sheetLoad) {
    const img = loadImage(SHEET);
    sheetLoad = img.decode().then(() => img).catch((err) => { sheetLoad = null; throw err; });
  }
  return sheetLoad;
}

/* ------------------------------------------------------------------ */
/* Pictures                                                            */
/* ------------------------------------------------------------------ */

const LAND = {
  grass: { top: '#a0e088', face: '#7cc868', dark: '#58a850', edge: '#e4e8f0', stone: '#9098a8' },
  sand: { top: '#f8ecc0', face: '#ecd898', dark: '#c8ac68', edge: '#fff8dc', stone: '#c0a470' },
  snow: { top: '#ffffff', face: '#e8f0f8', dark: '#b8cce0', edge: '#ffffff', stone: '#94aac4' },
  rock: { top: '#9c8c80', face: '#80706a', dark: '#5c4e4c', edge: '#b4a498', stone: '#4c4240' },
};
const OUTSIDE = { deep: '#3f94d0', water: '#56aee0', glint: '#d4f2fc' };
const CAVE = { deep: '#24507c', water: '#34689c', glint: '#8cc0e0' };
const DUSK = { evening: 'rgba(248, 120, 56, 0.26)', night: 'rgba(28, 20, 104, 0.46)' };

/** The water's edge of a place, by its backdrop: grass, sand, snow or the rock of a cave; a wooden pier on the sea and in towns. */
export function shoreScene(bg = '') {
  const w = 240;
  const h = 132;
  const cave = /cave/.test(bg);
  const land = LAND[cave ? 'rock' : /snow/.test(bg) ? 'snow' : /desert|water/.test(bg) ? 'sand' : 'grass'];
  const sea = cave ? CAVE : OUTSIDE;
  const pier = !bg || /water|city/.test(bg);
  const angler = pier ? [92, 76] : [92, 84];
  return {
    w,
    h,
    angler,
    float: [170, 58],
    paint(g, sheet, beat) {
      g.fillStyle = sea.water;
      g.fillRect(0, 0, w, h);
      // Open water to the horizon, or the other bank: a hedge, a snowfield, the wall of the cave.
      const far = pier ? 0 : 22;
      if (far) {
        g.fillStyle = land.face;
        g.fillRect(0, 0, w, far - 4);
        g.fillStyle = cave ? land.stone : land.dark;
        for (let i = 0; i < 22; i += 1) g.fillRect((i * 47) % w, (i * 5) % (far - 7), 6 + (i % 3) * 4, 2);
        if (sheet && land === LAND.grass) g.drawImage(sheet, 0, 0, w, far - 4, 0, 0, w, far - 4);
        g.fillStyle = land.stone;
        g.fillRect(0, far - 4, w, 4);
      }
      g.fillStyle = sea.deep;
      g.fillRect(0, far, w, far ? 6 : 14);
      for (let x = 0; x < w; x += 12) g.fillRect(x + (beat % 2) * 3, far ? 28 : 14, 7, 2);
      g.fillStyle = sea.glint;
      for (let i = 0; i < 26; i += 1) {
        // Short glints in uneven rows, drifting a pixel or two with every beat.
        const x = (i * 71 + ((beat + i) % 4) * 2) % (w + 10) - 10;
        const y = (far ? 34 : 20) + ((i * 37) % (far ? 58 : 73));
        g.fillRect(x, y, 5 + (i % 3) * 2, 1);
        if (i % 3 === 0) g.fillRect(x + 3, y + 1, 5, 1);
      }
      if (sheet && land === LAND.grass && !pier) {
        g.drawImage(sheet, 60, 76, 22, 13, 24, 42, 22, 13);
        g.drawImage(sheet, 82, 85, 22, 12, 198, 76, 22, 12);
      }
      const top = pier ? 104 : 100;
      g.fillStyle = sea.deep;
      g.fillRect(0, top - 5, w, 5);
      g.fillStyle = land.edge;
      g.fillRect(0, top, w, 3);
      g.fillStyle = land.stone;
      g.fillRect(0, top + 3, w, 3);
      g.fillStyle = land.face;
      g.fillRect(0, top + 6, w, h - top - 6);
      g.fillStyle = land.dark;
      for (let i = 0; i < 14; i += 1) g.fillRect((i * 53) % w, top + 11 + ((i * 7) % 16), 3, 1);
      g.fillStyle = land.top;
      for (let i = 0; i < 14; i += 1) g.fillRect((i * 41 + 11) % w, top + 10 + ((i * 11) % 17), 2, 1);
      if (sheet && pier) g.drawImage(sheet, 140, 130, 40, 46, angler[0] - 4, h - 46, 40, 46);
    },
    /** The light of the hour, over everything but the bubbles. */
    shade(g) {
      const sky = cave ? '' : /_(evening|night)\./.exec(timedArt(/_(evening|night)\./.test(bg) ? bg : 'bg/water_day.png'))?.[1];
      if (!sky) return;
      g.fillStyle = DUSK[sky];
      g.fillRect(0, 0, w, h);
    },
  };
}

/** A white speech bubble with its tail, its middle at `x`, its tail down to `y`. */
function bubble(g, x, y, w, h) {
  const l = Math.round(x - w / 2);
  const t = y - h - 4;
  g.fillStyle = '#26202e';
  g.fillRect(l + 1, t, w - 2, h);
  g.fillRect(l, t + 1, w, h - 2);
  g.fillRect(x - 3, t + h, 6, 2);
  g.fillRect(x - 2, t + h + 2, 4, 2);
  g.fillStyle = '#ffffff';
  g.fillRect(l + 2, t + 1, w - 4, h - 2);
  g.fillRect(l + 1, t + 2, w - 2, h - 4);
  g.fillRect(x - 2, t + h - 1, 4, 2);
  g.fillRect(x - 1, t + h + 1, 2, 2);
  return [l, t];
}

/**
 * The player, the line and the float. `frame` 0–3 = rod out, down, half up, up; `float` = where the float is (null:
 * the line is in); `tight` = something pulls; `sign` = '' | 'dots' (1–3 in `dots`) | '!'.
 */
function drawAngler(g, sheet, scene, { girl, frame, float, tight, sign, dots }) {
  const [x, y] = scene.angler;
  if (float) {
    const [fx, fy] = float;
    g.fillStyle = 'rgba(255, 255, 255, 0.8)';
    const x0 = x + 30;
    const y0 = y + 14;
    for (let i = 0; i <= 28; i += 1) {
      const t = i / 28;
      g.fillRect(Math.round(x0 + (fx - x0) * t), Math.round(y0 + (fy - y0) * t + Math.sin(t * Math.PI) * (tight ? 0 : 5)), 1, 1);
    }
    g.fillStyle = 'rgba(212, 242, 252, 0.9)';
    g.fillRect(fx - 5, fy + 4, 11, 1);
    if (tight) {
      g.fillRect(fx - 9, fy + 1, 3, 1);
      g.fillRect(fx + 7, fy + 1, 3, 1);
      g.fillRect(fx - 7, fy + 6, 15, 1);
    }
    g.fillStyle = '#26202e';
    g.fillRect(fx - 2, fy - 3, 5, 7);
    g.fillStyle = '#e8504c';
    g.fillRect(fx - 1, fy - 2, 3, 3);
    g.fillStyle = '#ffffff';
    g.fillRect(fx - 1, fy + 1, 3, 2);
  }
  if (sheet) g.drawImage(sheet, frame * 32, ANGLER_Y + (girl ? 32 : 0), 32, 32, x, y, 32, 32);
  scene.shade?.(g);
  if (sign === 'dots') {
    const [l, t] = bubble(g, x + 15, y + 1, 25, 13);
    g.fillStyle = '#586470';
    for (let i = 0; i < dots; i += 1) g.fillRect(l + 5 + i * 6, t + 7, 3, 3);
  } else if (sign === '!') {
    const [l, t] = bubble(g, x + 15, y + 1, 21, 27);
    g.fillStyle = '#d82818';
    g.fillRect(l + 7, t + 4, 7, 7);
    g.fillRect(l + 8, t + 11, 5, 5);
    g.fillRect(l + 8, t + 18, 5, 5);
  }
}

/* ------------------------------------------------------------------ */
/* The window                                                          */
/* ------------------------------------------------------------------ */

/** Name of a button that opens the window: with one rod it throws the line, so it tells the price. */
export const fishLabel = (ctx, rods) => `낚시${rods.length === 1 ? costTag(ctx.priceOf('fish')) : ''}`;

export function createFishing(ctx) {
  const { db } = ctx;
  let current = null; // the window that is open

  /**
   * `rods`: `[{ id, nameKo, item, noteKo? }]`, asked for first; the only one is thrown at once, unless `alwaysAsk` (its button tells the
   * price then: `fishLabel`). Every cast costs points (`pointCosts.fish`).
   * `land(rodId)` = after the press in time: starts the battle (the window is closed first).
   * Optional: `scene` (see `shoreScene`), `lineKo` over the question, `secure(rodId)` runs before the Pokémon is pulled out
   * and may return the line to say, `waiting` = something already hangs on the hook (one button, then `land(null)`),
   * `more` = a node under the buttons, `cls`.
   */
  function open({ name = 'fishing', title = '낚시', placeKo = '', rods, scene = shoreScene(), lineKo = '', secure, land, waiting = '', more = null, cls = '', alwaysAsk = false }) {
    if (current && isOpen(current)) return; // pressed twice: the line that is out is paid for
    ensureStyle();
    const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches === true;
    const fast = Boolean(globalThis.__pkFastAnim);
    const girl = ['f', 'female'].includes(String(ctx.rs().playerGender || '').toLowerCase());
    const node = el('canvas', { className: 'pk-fish-scene', width: scene.w, height: scene.h, role: 'img', 'aria-label': `${placeKo || title}에서 낚시하는 모습` });
    const g = node.getContext('2d');
    g.imageSmoothingEnabled = false;
    const chip = el('span', { className: 'pk-fish-rod', hidden: true });
    const say = ptSay('');
    const acts = el('div', { className: 'pk-fish-acts' });
    const moreBox = el('div', { className: 'pk-fish-more' }, [more]);
    const root = el('div', { className: `pk-fish ${cls}`.trim(), tabindex: '-1', dataset: { pkFish: 'ask' } }, [
      el('div', { className: 'pk-fish-view' }, [node, chip]), say, acts, moreBox,
    ]);
    root.firstChild.style.setProperty('--ratio', String(scene.w / scene.h));
    const { backdrop, panel } = facModal({ name, title, subtitle: placeKo, size: 'pk-modal-md', onClose: ctx.closeModal, bodyChildren: [root] });
    const notice = createNotice(panel);

    let sheet = null;
    let rod = null;
    let line = null; // the cast that is out
    let drawnAt = false; // the `!` is on the canvas, not yet known to be on the screen
    let endedAt = -1e9;
    let landing = 0; // since when the catch is being pulled out
    let done = false;
    let painted = '';

    const tell = (text) => { if (say.firstChild.textContent !== text) say.firstChild.textContent = text; };
    const mode = (id) => { root.dataset.pkFish = id; };

    /* --- buttons --- */

    const quiet = (ev) => ev.timeStamp - endedAt < GUARD_MS && performance.now() - endedAt < GUARD_MS;
    const cost = ctx.priceOf('fish');
    const act = (id, label, onClick, props = {}) => ptButton(label, {
      ...props, dataset: { pkFishAct: id }, onClick: (ev) => { if (!done && !quiet(ev)) onClick(); },
    });
    function buttons(...nodes) {
      acts.replaceChildren(...nodes.filter(Boolean));
      moreBox.hidden = Boolean(line) || landing > 0;
      // The keys go to the window whatever was pressed last.
      if (backdrop.isConnected) (acts.querySelector('.is-main') || root).focus({ preventScroll: true });
    }

    function ask() {
      line = null;
      rod = null;
      chip.hidden = true;
      if (waiting) {
        mode('waiting');
        tell(waiting);
        buttons(act('land', '낚아 올린다', () => pullOut(), { tone: 'main', cls: 'pk-fish-pull' }));
        return;
      }
      mode('ask');
      tell(lineKo || LINES.ask);
      lineKo = '';
      buttons(...rods.map((r) => {
        const notes = [r.noteKo, cost ? `${cost} P` : ''].filter(Boolean);
        return ptButton('', {
          cls: 'pk-fish-pick',
          'aria-label': [r.nameKo, ...notes].join(', '),
          dataset: { pkFishRod: r.id },
          onClick: () => { if (!done) cast(r); },
        }, [itemImg(getItem(db, r.item), 60), el('span', { text: r.nameKo }), notes.length ? el('small', { text: notes.join(' · ') }) : null]);
      }));
    }

    async function cast(next = rod) {
      if (line) return;
      const paid = await ctx.payFor({ cost, reasonKo: '포켓몬 낚시', whatKo: '낚싯줄을 던지려면' });
      if (!paid) return;
      if (!paid.ok) {
        tell(paid.msg);
        return;
      }
      if (cost) {
        ctx.persist();
        ctx.updateHeader();
      }
      if (done || !backdrop.isConnected) return; // closed meanwhile
      rod = next;
      chip.replaceChildren(itemImg(getItem(db, rod.item), 24), rod.nameKo);
      chip.hidden = false;
      drawnAt = false;
      line = castRod({ rod: rod.id, lead: ctx.rs().party?.[0], pace: fast ? 0.08 : 1 });
      mode('cast');
      tell(LINES.cast);
      buttons(ptButton('당긴다', { tone: 'main', cls: 'pk-fish-pull', dataset: { pkFishAct: 'pull' } }));
    }

    function finish(phase) {
      line = null;
      endedAt = performance.now();
      mode(phase);
      tell(LINES[phase]);
      buttons(
        act('again', `다시 던진다${costTag(cost)}`, () => cast(), { tone: 'main' }),
        rods.length > 1 ? act('rods', '다른 낚싯대', ask) : null,
        act('stop', '그만두다', ctx.closeModal),
      );
    }

    /** Settled: the Pokémon comes out of the water, then the battle. */
    async function pullOut() {
      const id = rod?.id ?? null;
      line = null;
      landing = performance.now();
      mode('hook');
      buttons(ptButton('당긴다', { tone: 'main', cls: 'pk-fish-pull', disabled: true }));
      tell((await secure?.(id)) || LINES.hook);
      await new Promise((resolve) => { setTimeout(resolve, fast ? 0 : LANDING_MS); });
      // Closed meanwhile (or the game was left): nothing comes of it.
      if (done || !(await backInView(backdrop))) return;
      done = true;
      ctx.closeModal();
      if (!ctx.isBusy()) land(id);
    }

    /* --- the press: its own time counts, not the time it is dealt with --- */

    function pull(ev) {
      if (!line || done) return;
      const now = performance.now();
      const res = line.pull(Math.abs(now - ev.timeStamp) < 1000 ? ev.timeStamp : now);
      if (res === 'hook') pullOut();
      else if (line.over) finish(res);
    }
    panel.addEventListener('pointerdown', (ev) => {
      if (!line || ev.button > 0 || ev.target.closest('.pk-modal-head')) return;
      ev.preventDefault();
      pull(ev);
    });
    // A press without a pointer (screen readers) has only the click.
    acts.addEventListener('click', (ev) => { if (ev.detail === 0 && ev.target.closest('[data-pk-fish-act="pull"]')) pull(ev); });
    backdrop.addEventListener('keydown', (ev) => {
      if (!line || (ev.key !== ' ' && ev.key !== 'Enter') || ev.target.closest?.('.pk-modal-head')) return;
      ev.preventDefault();
      if (!ev.repeat) pull(ev);
    });

    /* --- every frame, for as long as the window is there --- */

    function pose(now) {
      const [fx, fy] = scene.float;
      if (landing) {
        const t = Math.min(1, (now - landing) / LANDING_MS);
        return { frame: t < 0.6 ? 1 : 3, float: t < 0.6 ? [fx, fy + (reduced || Math.floor(t * 12) % 2 ? 2 : 4)] : null, tight: true, sign: '' };
      }
      if (waiting) return { frame: 0, float: [fx, fy + 2], tight: true, sign: '' };
      if (!line) return { frame: 3, float: null, sign: '' };
      if (line.phase === 'cast') {
        const t = reduced ? 1 : Math.min(1, (now - line.start) / (line.waitFrom - line.start));
        const k = Math.max(0, (t - 0.45) / 0.55);
        const from = scene.angler[0] + 36;
        return { frame: t < 0.35 ? 3 : t < 0.6 ? 2 : 0, float: t < 0.45 ? null : [Math.round(from + (fx - from) * k), Math.round(fy + (1 - k) * 20 - Math.sin(k * Math.PI) * 26)], sign: '' };
      }
      if (line.phase === 'bite') return { frame: 1, float: [fx, fy + 3], tight: true, sign: '!' };
      const beat = Math.floor((now - line.waitFrom) / 340);
      return { frame: 0, float: [fx, fy + (reduced ? 0 : beat % 2)], sign: 'dots', dots: 1 + (beat % 3) };
    }

    function draw(now) {
      const p = pose(now);
      const beat = reduced || fast ? 0 : Math.floor(now / 420);
      const key = JSON.stringify([p, beat, Boolean(sheet)]);
      if (key === painted) return;
      painted = key;
      scene.paint(g, sheet, beat);
      drawAngler(g, sheet, scene, { girl, ...p });
    }

    function frame(now) {
      if (!isOpen(node)) return; // closed: the last frame, and with it everything that was timed
      if (line && !node.getClientRects().length) finish('late'); // the game was left while the line was out
      if (line) {
        if (drawnAt) {
          line.shown(now); // one frame after the `!` was drawn, it is on the screen
          drawnAt = false;
        }
        const before = line.phase;
        const phase = line.tick(now);
        if (line.over) finish(phase);
        else if (phase !== before) {
          mode(phase);
          tell(LINES[phase]);
          if (phase === 'bite') {
            drawnAt = true;
            acts.firstChild.classList.add('is-now');
          }
        }
      }
      draw(now);
      nextFrame(node, frame);
    }

    ctx.openModal(backdrop);
    current = backdrop;
    ask();
    if (rods.length === 1 && !waiting && !alwaysAsk) cast(rods[0]); // not paid for: the question is still there
    draw(performance.now());
    requestAnimationFrame(frame);
    loadSheet().then((img) => {
      sheet = img;
      node.dataset.ready = '1';
    }).catch(() => notice('낚시하는 그림을 불러오지 못했어요.', true));
  }

  return { open };
}
