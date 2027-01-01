// The field moves on the stage (풀베기, 바위깨기, 괴력, 파도타기 …): cut-in → the Pokémon does it → black → the next place.
// The scene is drawn on a small canvas, 160 dots high like the screen of the handheld, and scaled up with it.

import { assetUrl, el } from './menu_kit.mjs';
import { configOf } from '../engine/region.mjs';
import { getPokemonSprite, loadImage } from './assets.mjs';
import { pickFieldMon, playShow, SHOW_MS } from './stage_show.mjs';

const H = 160;
const GROUND = 132; // where feet stand
const SEA = 112; // the water line of whoever swims
const FADE_MS = 200;

const clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(a, n));
/** How far `t` is between `a` and `b`, 0…1. */
const part = (t, a, b) => clamp((t - a) / (b - a));
const ease = (p) => p * p * (3 - 2 * p);
const lerp = (a, b, p) => a + (b - a) * p;
const hop = (p, height) => Math.sin(clamp(p) * Math.PI) * height;
const FOAM = '#f0ffff';
/** The same scatter every time: 0…1 for (i, k). */
const scatter = (i, k = 0) => { const n = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return n - Math.floor(n); };

/** The Pokémon walks in from the left and stands before what blocks the way. Returns its x. */
function stepUp(g, t, until, x) {
  const p = part(t, 0, until);
  return { x: lerp(-40, x, ease(p)), dy: p < 1 ? -Math.abs(Math.sin(p * Math.PI * 4)) * 5 : 0 };
}

/** Dust or splinters thrown up from (x, y): `p` 0…1. */
function burst(g, p, x, y, colors, n = 12, spread = 46, size = 3) {
  if (p <= 0 || p >= 1) return;
  for (let i = 0; i < n; i += 1) {
    const a = (i / (n - 1)) * Math.PI;
    const far = spread * (0.55 + ((i * 37) % 10) / 20) * p;
    g.rect(x + Math.cos(a) * far, y - Math.sin(a) * far * 0.9 + p * p * 26, Math.max(1, size - (p > 0.7 ? 1 : 0)), Math.max(1, size - (p > 0.7 ? 1 : 0)), colors[i % colors.length]);
  }
}
/** Two low puffs beside a foot or a rolling stone. */
function puff(g, p, x, y) {
  if (p <= 0 || p >= 1) return;
  for (const [dx, r] of [[-2, 4], [-8, 3], [5, 3]]) g.rect(x + dx * (1 + p), y - 3 - p * 6 - r / 2, r, r, p < 0.6 ? '#f0e8d8' : '#d0c4ac');
}
/** The flash of a hit: a star of plain bars. */
function star(g, p, x, y) {
  if (p <= 0 || p >= 1) return;
  const r = Math.round(6 + p * 16);
  for (let i = -r; i <= r; i += 2) {
    const w = Math.abs(i) < r / 3 ? 3 : 1;
    g.rect(x + i, y, 2, w, '#fff');
    g.rect(x, y + i, w, 2, '#fff');
    if (Math.abs(i) < r * 0.7) {
      g.rect(x + i, y + i, 2, 2, '#fff8b0');
      g.rect(x + i, y - i, 2, 2, '#fff8b0');
    }
  }
}

/** Drops and lines of the water around a swimmer whose middle is at `x`; `y` = where the body goes under. */
function wake(g, t, x, y) {
  for (let i = -5; i <= 5; i += 1) g.rect(x + i * 6 - 3, y - 3 + Math.abs(i) * 0.5 + Math.sin(i * 2 + t * 40), 6, 4, i % 2 ? FOAM : '#a8e0f8');
  g.pic('splash', x - 32, y - 58, { sy: 32 * (Math.floor(t * 18) % 3), sw: 32, sh: 32, scale: 2 });
  for (let i = 0; i < 14; i += 1) {
    const d = (scatter(i) * 100 + t * 260) % 100;
    g.rect(x - 26 - d, y - 3 + scatter(i, 1) * 10, 12 - (i % 8), 1, i % 3 ? '#c8f0ff' : FOAM);
  }
}

/** The sea (or an underground lake) running by. */
function sea(g, t, dark) {
  g.backdrop();
  for (let i = 0; i < 80; i += 1) {
    const depth = scatter(i) * (H - 70);
    const wide = g.W + 40;
    const x = ((((scatter(i, 1) * wide - t * (60 + depth * 3)) % wide) + wide) % wide) - 20;
    g.rect(x, 70 + depth + Math.sin(i + 13 * t) * 1.5, 4 + (depth / 90) * 12 + (i % 5), depth > 60 ? 2 : 1, i % 3 ? (dark ? '#5878b8' : '#78d0f8') : (dark ? '#a8c0e8' : FOAM));
  }
}

/** Whoever carries the player over the water. The water line hides the feet. */
function swim(g, t, x, line, { tilt = 0 } = {}) {
  const y = line + 14 + Math.sin(t * 18) * 2;
  g.rider(x, y, { below: line + 6, tilt });
  wake(g, t, x, line + 6);
}

const CLIFFS = {
  snow: ['#e8f0f8', '#c0d0e0', '#98acc4', '#7488a4', '#ffffff'],
  cave: ['#8a8078', '#6c625c', '#544c48', '#3c3634', '#a89c90'],
  rock: ['#c89868', '#a87848', '#885c34', '#6c4424', '#e0b888'],
};
/** A wall of rock from edge to edge, running down by `down`: streaks, cracks and ledges. */
function cliff(g, down, look = 'rock') {
  const [mid, dark, darker, line, light] = CLIFFS[look];
  const tall = H + 40;
  const at = (i, k) => ((scatter(i, k) * tall + down) % tall) - 20;
  g.rect(0, 0, g.W, H, mid);
  const n = Math.round(g.W / 3);
  for (let i = 0; i < n; i += 1) g.rect(scatter(i, 1) * (g.W + 40) - 40, at(i, 2), 14 + scatter(i, 3) * 44, 2 + (i % 3), i % 4 ? dark : light);
  for (let i = 0; i < n / 5; i += 1) {
    const x = scatter(i, 4) * g.W;
    const y = at(i, 5);
    for (let k = 0; k < 5; k += 1) g.rect(x + (scatter(i * 5 + k, 6) - 0.5) * 7, y + k * 4, 2, 5, darker);
  }
  for (let i = 0; i < n / 5; i += 1) {
    const w = 26 + scatter(i, 7) * 38;
    const x = scatter(i, 8) * (g.W + 30) - 30;
    const y = at(i, 9);
    g.rect(x, y, w, 3, light);
    g.rect(x + 2, y + 3, w - 3, 4, dark);
    g.rect(x + 5, y + 7, w - 10, 3, darker);
    g.rect(x + 9, y + 10, w - 20, 1, line);
  }
}

/** Hops up a wall and out of the picture; `back` = the same way down. */
function climber(g, t) {
  const p = g.back ? 1 - t : t;
  const hops = 6;
  const at = p * hops;
  const n = Math.min(hops - 1, Math.floor(at));
  const f = ease(at - n);
  const side = (k) => (k % 2 ? 14 : -14);
  const height = (k) => lerp(H + 34, 8, k / hops);
  return { x: g.W / 2 + lerp(side(n), side(n + 1), f), y: lerp(height(n), height(n + 1), f) - hop(f, 8), land: at - n, p };
}

/**
 * One scene a move: `ms` long, `pics` below `assets/ui/move/`, `bg` = the picture behind it (none = that of the place),
 * `draw(g, t)` with `t` 0…1. `cross`: the way is taken with it every time, not only the first.
 */
export const SCENES = Object.freeze({
  cut: {
    ms: 1250,
    pics: ['tree'],
    draw(g, t) {
      g.backdrop();
      const x = Math.round(g.W / 2 + 34);
      const step = stepUp(g, t, 0.28, x - 84);
      const strike = part(t, 0.3, 0.42);
      const cut = part(t, 0.44, 0.86);
      const lunge = hop(part(t, 0.3, 0.52), 34);
      if (g.door) {
        // The door with the raised dots on it: it slides up into the rock once the blade has gone over it.
        g.rect(x - 44, 34, 88, GROUND - 34, '#4c443c');
        g.rect(x - 34, 44, 68, GROUND - 44, '#0c0a0c');
        const h = Math.round((GROUND - 44) * (1 - ease(cut)));
        if (h > 0) {
          g.rect(x - 34, 44, 68, h, '#a89478');
          g.rect(x - 34, 44, 68, 3, '#d0bc9c');
          g.rect(x - 34, 41 + h, 68, 3, '#6c5c48');
          for (let i = 0; i < 18; i += 1) {
            const y = 30 + h - 24 + Math.floor(i / 6) * 9;
            if ((i * 7) % 5 && y > 46) g.rect(x - 24 + (i % 6) * 9, y, 4, 4, '#5c4c38');
          }
        }
      } else {
        // The crown falls over, the stump stays.
        g.pic('tree', x - 64, GROUND - 122, { sy: 23, sh: 9, dy: 92, scale: 4 });
        if (cut < 1) g.pic('tree', x - 64 + ease(cut) * 44, GROUND - 122 + cut * cut * 70, { sh: 23, scale: 4, alpha: cut < 0.7 ? 1 : 0.45, turn: cut * 0.9 });
        if (cut > 0) {
          for (let i = 0; i < 16; i += 1) {
            const p = clamp(cut * 1.2 - (i % 5) * 0.05);
            if (p > 0 && p < 1) g.rect(x + (((i * 29) % 90) - 45) * (0.4 + p), GROUND - 78 + ((i * 13) % 30) + p * 60 + Math.sin(p * 9 + i) * 3, 4, 2, i % 3 ? '#48a048' : '#88d868');
          }
        }
      }
      g.mon(step.x + lunge, GROUND + step.dy);
      if (strike > 0 && t < 0.52) {
        // The cut itself: one bright line from the upper left to the lower right.
        const from = part(t, 0.38, 0.52);
        for (let k = Math.floor(from * 40); k < strike * 40; k += 1) {
          const w = 5 - Math.abs(k - 20) / 5;
          g.rect(x - 46 + k * 2.4, GROUND - 76 + k * 1.5, 4, w + 1, '#fff');
          g.rect(x - 46 + k * 2.4, GROUND - 75 + k * 1.5 + w, 4, 1, '#a8e8f8');
        }
      }
    },
  },
  'rock-smash': {
    ms: 1250,
    pics: ['rock'],
    draw(g, t) {
      g.backdrop();
      const x = Math.round(g.W / 2 + 34);
      const step = stepUp(g, t, 0.26, x - 84);
      const broken = part(t, 0.56, 0.96);
      const hits = [part(t, 0.28, 0.42), part(t, 0.46, 0.62)];
      const shake = t > 0.35 && t < 0.42 ? (Math.floor(t * 100) % 2 ? 2 : -2) : 0;
      if (!broken) {
        g.pic('rock', x - 32 + shake, GROUND - 60, { scale: 4 });
        if (t > 0.36) for (let i = 0; i < 11; i += 1) g.rect(x - 4 + [0, 2, 4, 2, 0, -2, 0, 2, 4, 6, 4][i] + shake, GROUND - 52 + i * 4, 3, 4, '#282014');
      } else {
        // Four quarters and a cloud of splinters.
        for (const [i, [dx, dy]] of [[-1, -1], [1, -1], [-1, 1], [1, 1]].entries()) {
          if (broken < 0.8) {
            g.pic('rock', x - 32 + (i % 2) * 32 + dx * broken * 62, GROUND - 60 + (i > 1 ? 32 : 0) + dy * broken * 10 - hop(broken * 1.1, dy < 0 ? 44 : 14) + broken * broken * 26, {
              sx: (i % 2) * 8, sy: i > 1 ? 8 : 0, sw: 8, sh: 8, scale: 4, alpha: broken < 0.6 ? 1 : 0.5, turn: dx * broken * 2,
            });
          }
        }
        burst(g, broken, x, GROUND - 24, ['#d8b878', '#a08048', '#705828', '#f0e0b8'], 18, 74, 4);
        puff(g, part(t, 0.58, 0.8), x - 20, GROUND);
        puff(g, part(t, 0.6, 0.86), x + 22, GROUND);
      }
      g.mon(step.x + hits.reduce((n, p) => n + hop(p, 32), 0), GROUND + step.dy - hop(hits[1], 10));
      star(g, part(t, 0.34, 0.43), x - 18, GROUND - 34);
      star(g, part(t, 0.53, 0.63), x - 6, GROUND - 34);
    },
  },
  strength: {
    ms: 1400,
    pics: ['boulder'],
    draw(g, t) {
      g.backdrop();
      const from = Math.round(g.W / 2 - 4);
      const step = stepUp(g, t, 0.24, from - 58);
      const push = ease(part(t, 0.34, 0.92));
      const x = from + push * (g.W / 2 + 60);
      const strain = t > 0.26 && t < 0.4 ? (Math.floor(t * 120) % 2 ? 1 : -1) : 0;
      // It rolls by quarter turns: the dots stay square.
      g.pic('boulder', x - 32 + strain, GROUND - 60, { scale: 4, turn: Math.floor(push * 10) * (Math.PI / 2) });
      for (let i = 0; i < 4; i += 1) puff(g, part(t, 0.36 + i * 0.13, 0.56 + i * 0.13), from - 8 + i * (g.W / 9), GROUND);
      const follow = ease(part(t, 0.34, 0.92)) * (g.W * 0.3);
      g.mon(step.x + 8 * part(t, 0.24, 0.3) + follow + strain, GROUND + step.dy - (push > 0 && push < 1 ? Math.abs(Math.sin(t * 34)) * 3 : 0));
    },
  },
  surf: {
    ms: 1500,
    cross: true,
    pics: ['splash'],
    bg: (cave) => (cave ? 'bg/cave_1_day.png' : 'bg/water_day.png'),
    draw(g, t) {
      sea(g, t, g.cave);
      swim(g, t, lerp(-70, g.W + 70, t), SEA);
    },
  },
  dive: {
    ms: 1800,
    cross: true,
    pics: ['splash'],
    bg: (cave) => (cave ? 'bg/cave_1_day.png' : 'bg/water_day.png'),
    draw(g, t) {
      const p = g.back ? 1 - t : t; // coming up again is the same way the other way round
      const x = g.W / 2;
      const top = Math.round(lerp(H, -6, ease(part(p, 0.46, 0.64))));
      if (top > 0) {
        sea(g, t, g.cave);
        const sink = part(p, 0.32, 0.5);
        if (sink <= 0) swim(g, t, lerp(-70, x, ease(part(p, 0, 0.32))), SEA);
        else {
          g.rider(x, SEA + 14 + ease(sink) * 84, { below: SEA + 6 });
          if (sink < 0.8) wake(g, t, x, SEA + 6);
          burst(g, part(p, 0.34, 0.54), x, SEA, [FOAM, '#a8e0f8', '#58b0e0'], 14, 54);
        }
      }
      if (top >= H) return;
      // The picture follows them down: the water line rises out of it.
      const deep = g.cave ? ['#385c98', '#2c4a80', '#223a68', '#182c50'] : ['#3890d0', '#2c78b8', '#205c98', '#184878'];
      deep.forEach((color, i) => g.rect(0, top + (i * H) / 4, g.W, H, color));
      for (let i = 0; i < 5; i += 1) {
        g.alpha(0.12);
        for (let k = 0; k < 9; k += 1) g.rect((i + 0.4) * (g.W / 5) + k * 5 + Math.sin(t * 5 + i) * 6, top + k * 12, 16 + k, 12, '#d8f4ff');
      }
      g.alpha(1);
      for (let i = 0; i < g.W / 6; i += 1) g.rect(i * 6, top - 2 + Math.sin(i * 1.3 + t * 30) * 2, 6, 4, i % 3 ? FOAM : '#a8e0f8');
      const down = part(p, 0.56, 1);
      const y = lerp(-6, H + 64, down);
      g.rider(x + Math.sin(down * 6) * 8, y, { tilt: g.back ? -0.2 : 0.2 });
      for (let i = 0; i < 22; i += 1) {
        const rise = (scatter(i) + t * 1.6) % 1;
        const size = 2 + (i % 3);
        const by = y - 10 - rise * 90;
        if (by > top + 4) g.rect(x + (scatter(i, 1) - 0.5) * 64 + Math.sin(rise * 9 + i) * 3, by, size, size, i % 2 ? '#c8f0ff' : FOAM);
      }
    },
  },
  whirlpool: {
    ms: 1700,
    cross: true,
    pics: ['splash'],
    bg: (cave) => (cave ? 'bg/cave_1_day.png' : 'bg/water_day.png'),
    draw(g, t) {
      sea(g, t, g.cave);
      const calm = part(t, 0.34, 0.62);
      const x = g.W / 2 + 26;
      for (let r = 58; r > 4; r -= 6) {
        const size = r * (1 - ease(calm));
        if (size < 3) continue;
        const n = Math.ceil(size * 1.1);
        for (let i = 0; i < n; i += 1) {
          const a = (i / n) * Math.PI * 2;
          const arm = Math.sin(a * 2 + r * 0.16 - t * 34);
          g.rect(x + Math.cos(a) * size, SEA + 4 + Math.sin(a) * size * 0.42, 4, 2, arm > 0.35 ? FOAM : arm > -0.35 ? '#58b0e0' : '#185890');
        }
      }
      const p = t < 0.3 ? lerp(-70, g.W / 2 - 62, ease(t / 0.3)) : t < 0.58 ? g.W / 2 - 62 : lerp(g.W / 2 - 62, g.W + 70, part(t, 0.58, 1) ** 1.4);
      swim(g, t, p, SEA);
      star(g, part(t, 0.32, 0.42), x - 14, SEA - 6);
      burst(g, part(t, 0.4, 0.68), x, SEA, [FOAM, '#a8e0f8', '#58b0e0'], 14, 60);
    },
  },
  waterfall: {
    ms: 1500,
    cross: true,
    pics: ['splash'],
    draw(g, t) {
      const run = t * 420;
      const w = Math.min(g.W, 150);
      const left = Math.round(g.W / 2 - w / 2);
      cliff(g, 0, g.cliff);
      g.rect(left, 0, w, H, '#4890d8');
      for (let i = 0; i < 90; i += 1) {
        const x = left + ((i * 53) % w);
        const y = ((i * 71 + run * (1 + (i % 3) * 0.25)) % (H + 40)) - 40;
        g.rect(x, y, 2, 14 + (i % 5) * 6, ['#a8e0f8', '#78c0f0', '#f0ffff', '#3070b8'][i % 4]);
      }
      for (const edge of [left - 3, left + w - 2]) for (let y = -10; y < H; y += 10) g.rect(edge, ((y + run) % (H + 10)) - 6, 5, 6, FOAM);
      const p = g.back ? 1 - t : t;
      const y = lerp(H + 50, 6, p);
      const x = g.W / 2 + Math.sin(t * 9) * 6;
      g.rider(x, y, { tilt: g.back ? 0.35 : -0.45 });
      // The water parts around whoever swims against it.
      for (let i = 0; i < 14; i += 1) {
        const d = ((i * 13 + run) % 46);
        g.rect(x + (i % 2 ? 1 : -1) * (24 + d * 0.35), y - 34 + d, 3, 5, i % 3 ? FOAM : '#c8f0ff');
      }
      for (let i = 0; i < g.W / 6; i += 1) g.rect(i * 6 + Math.sin(i + t * 30) * 2, H - 10 - Math.abs(Math.sin(i * 1.7 + t * 24)) * 10, 5, 16, i % 3 ? FOAM : '#a8e0f8');
    },
  },
  'rock-climb': {
    ms: 1500,
    cross: true,
    pics: [],
    draw(g, t) {
      const c = climber(g, t);
      cliff(g, c.p * 60, g.cliff);
      if (c.land < 0.4) {
        puff(g, c.land / 0.4, c.x - 10, c.y + 4);
        burst(g, c.land / 0.4 * 0.9 + 0.05, c.x, c.y + 6, [CLIFFS[g.cliff][0], CLIFFS[g.cliff][2], CLIFFS[g.cliff][4]], 7, 24);
      }
      g.rider(c.x, c.y, { tilt: -0.22 });
    },
  },
  defog: {
    ms: 1500,
    pics: [],
    draw(g, t) {
      g.backdrop();
      const gone = ease(part(t, 0.38, 0.92));
      const fly = part(t, 0, 0.3);
      g.mon(lerp(-46, g.W * 0.3, ease(fly)), GROUND - 14 + Math.sin(t * 26) * 5, { stretch: 1 + Math.sin(t * 40) * (t > 0.3 && t < 0.8 ? 0.08 : 0.03) });
      // Banks of fog, blown away to the right.
      g.alpha(0.6 * (1 - gone));
      g.rect(0, 0, g.W, H, '#e4eaf0');
      for (let i = 0; i < 30; i += 1) {
        const w = 60 + scatter(i) * 70;
        const x = scatter(i, 1) * (g.W + 60) - 60 + gone * (g.W * 0.8 + scatter(i, 2) * 140) + Math.sin(t * 5 + i) * 5;
        const y = scatter(i, 3) * H - 8;
        g.alpha(0.5 * (1 - gone));
        for (const [dx, dy] of [[0, 6], [6, 3], [14, 0]]) g.rect(x + dx, y + dy, w - dx * 2, 18 - dy * 2 + 6, '#f8fafc');
      }
      g.alpha(1);
      if (t > 0.34 && t < 0.86) {
        for (let i = 0; i < 16; i += 1) {
          const x = ((i * 83 + (t - 0.34) * 1500) % (g.W + 160)) - 80;
          g.rect(x, 12 + ((i * 41) % 130), 30 + (i % 4) * 12, i % 3 ? 1 : 2, '#fff');
        }
      }
    },
  },
});

/** Who does it: a party Pokémon that knows the move, else the one everybody takes along for it in this region (`config.fieldMons`). */
export const pickMoveMon = (db, rs, hm) => pickFieldMon(db, rs, hm, String(configOf(db).fieldMons?.[hm] || rs?.party?.[0]?.key || '400'));

/** The rows and columns of a picture that are not empty. */
function boundsOf(img) {
  const { naturalWidth: w, naturalHeight: h } = img;
  const all = { x: 0, y: 0, w, h };
  if (!w || !h) return all;
  const ctx = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  let data;
  try {
    ({ data } = ctx.getImageData(0, 0, w, h));
  } catch {
    return all;
  }
  let [x0, y0, x1, y1] = [w, h, -1, -1];
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 8) continue;
    const x = ((i - 3) / 4) % w;
    const y = Math.floor((i - 3) / 4 / w);
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  return x1 < 0 ? all : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** What the scenes draw with, in dots. `back` turns the whole picture round. */
function painter(canvas, { art, mon, rider, bg, back, cave, cliffLook, door }) {
  const c = canvas.getContext('2d');
  const W = canvas.width;
  c.imageSmoothingEnabled = false;
  const on = (img) => img?.complete && img.naturalWidth > 0;
  const body = on(mon) ? boundsOf(mon) : null;
  const seat = on(rider) ? boundsOf(rider) : null;
  const g = {
    W, back, cave, door, cliff: cliffLook,
    rect(x, y, w, h, color) {
      c.fillStyle = color;
      c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    },
    alpha(n) { c.globalAlpha = clamp(n); },
    backdrop() {
      if (on(bg)) c.drawImage(bg, 0, 0, W, H);
      else g.rect(0, 0, W, H, cave ? '#28406c' : '#70b868');
    },
    /** A piece of `art[name]` with its corner at (x, y), turned about its own middle. */
    pic(name, x, y, { sx = 0, sy = 0, sw, sh, dy = 0, scale = 1, turn = 0, alpha = 1 } = {}) {
      const img = art[name];
      if (!on(img)) return;
      const w = (sw ?? img.naturalWidth);
      const h = (sh ?? img.naturalHeight);
      c.save();
      c.globalAlpha = alpha;
      c.translate(Math.round(x) + (w * scale) / 2, Math.round(y + dy) + (h * scale) / 2);
      c.rotate(turn);
      c.drawImage(img, sx, sy, w, h, (-w * scale) / 2, (-h * scale) / 2, w * scale, h * scale);
      c.restore();
    },
    /** The Pokémon, looking right, its feet at (x, y). */
    mon(x, y, { stretch = 1 } = {}) {
      if (!body) return;
      c.save();
      c.translate(Math.round(x), Math.round(y));
      c.scale(-1, 1);
      c.drawImage(mon, body.x, body.y, body.w, body.h, Math.round(-body.w / 2), Math.round(-body.h * stretch), body.w, Math.round(body.h * stretch));
      c.restore();
    },
    /** The player on its back. `below` = the water line that hides what is under it. */
    rider(x, y, { below = null, tilt = 0 } = {}) {
      c.save();
      if (below != null) {
        c.beginPath();
        c.rect(0, 0, W, Math.round(below));
        c.clip();
      }
      c.translate(Math.round(x), Math.round(y));
      c.rotate(tilt);
      const top = body ? -body.h : -40;
      if (seat) {
        const [w, h] = [seat.w * 1.5, seat.h * 1.5];
        c.drawImage(rider, seat.x, seat.y, seat.w, seat.h, Math.round(-w / 2 - (body?.w || 0) * 0.16), Math.round(top * 0.62 - h), Math.round(w), Math.round(h));
      }
      c.translate(-Math.round(x), -Math.round(y));
      g.mon(x, y);
      c.restore();
    },
  };
  return {
    paint(scene, t) {
      c.setTransform(back ? -1 : 1, 0, 0, 1, back ? W : 0, 0);
      c.globalAlpha = 1;
      scene.draw(g, clamp(t));
    },
  };
}

/**
 * Plays the field move `hm` over `stageEl` (`playShow`). `bg` = the picture of the place it is used at, `ride` = the player sitting,
 * `back` = the way back, `door` = 풀베기 opens a door, `brief` = no cut-in (a way that is known already). `onDark()` puts the next place
 * on the stage, under full black.
 */
export function playFieldMove(stageEl, { hm, mon, species, nameKo = '', moveKo = '', bg = '', ride = '', back = false, door = false, brief = false, short = false, onDark } = {}) {
  const scene = SCENES[hm];
  const cave = /cave|tunnel|chamber|seafoam|mt_moon|victory_road|hole/.test(bg);
  const place = !bg || /indoors|gym/.test(bg) ? 'bg/plain_day.png' : bg; // a way out of a building is still outside
  const canvas = el('canvas', { className: 'pk-move-scene', hidden: true });
  const art = Object.fromEntries((scene?.pics || []).map((name) => [name, loadImage(assetUrl(`ui/move/${name}.png`))]));
  const back0 = loadImage(assetUrl(scene?.bg?.(cave) || place));
  const body = loadImage(species ? getPokemonSprite(species, 'front', mon?.shiny === true) : '');
  const seat = loadImage(assetUrl(ride));

  async function full({ root, cover, band, caption, phase, play, wait, cutIn, goDark, finish, over }) {
    const box = stageEl.getBoundingClientRect();
    canvas.width = Math.round(clamp((H * box.width) / Math.max(1, box.height), 160, 420));
    canvas.height = H;
    const brush = canvas.getContext('2d') && painter(canvas, { art, mon: body, rider: seat, bg: back0, back, cave, cliffLook: /snow/.test(bg) ? 'snow' : cave ? 'cave' : 'rock', door });
    root.dataset.pkMove = hm;
    if (brief) {
      band.hidden = caption.hidden = true;
      play(cover, [{ opacity: 0 }, { opacity: 1 }], SHOW_MS.fade);
      if (!(await wait(SHOW_MS.fade))) return;
    } else {
      if (!(await cutIn(1))) return;
      band.hidden = caption.hidden = true;
    }
    if (brush) {
      phase('act');
      canvas.hidden = false;
      brush.paint(scene, 0);
      play(cover, [{ opacity: 1 }, { opacity: 0 }], FADE_MS);
      const begun = performance.now();
      const frame = (now) => {
        if (over()) return;
        brush.paint(scene, (now - begun) / scene.ms);
        if (now - begun < scene.ms) requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
      if (!(await wait(scene.ms - FADE_MS))) return;
      play(cover, [{ opacity: 0 }, { opacity: 1 }], FADE_MS);
      if (!(await wait(FADE_MS))) return;
    }
    if (!(await goDark())) return;
    canvas.hidden = true;
    phase('out');
    play(cover, [{ opacity: 1 }, { opacity: 0 }], FADE_MS);
    if (await wait(FADE_MS)) finish(true);
  }

  return playShow(stageEl, {
    cls: 'pk-move', mon, species, text: `${nameKo}의 ${moveKo}!`, parts: [canvas], art: [back0, body, seat, ...Object.values(art)], short: short || !scene, onDark, full,
  });
}
