// The stars of a shiny Pokémon as it comes onto the field, as Platinum plays them (its battle particles 27: emitters 0 and 1).
// Seven stars whirl outward from the middle, each with a tail; then small ones twinkle here and there around it.

/** A quarter of the star (32×32, white): the DS mirrors it into the other three. */
const QUARTER = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAABOUlEQVR4nO2WIRCCQBBFjUajkUokGqlGo9FINRqJVqKRaLQajUYrkWi04l9nl9m5uUMdjqMQXn7//+NumDVNMxuTUeVTgCnAFGDMAHNhNDFYEKGkNvmSCNnYlEdESHE7O8tjkIQSa/mS5SuQhmytpyf5GmxCibU8YfkOZKFai1ym34I9yH0HsIm1XLfPQTG0PDLkKZ07ty9AObQ8VnL58KR9CS4+AnTJRZyynM7+AE4kBzef7X+RZ+AIziQHj9DynNtfSQ4qnwG+yWn6gqe/gxo8fZy9rb1LLtNXJAevIdrb5HTupZr+I288tTentzXX8lrkfQN8a56r2a3yfwK4muvW9MLRI7Pnydu77pL/GsDVWoszFss1k9b0tVcu+T8BzD8Z/ayKWM7abN1+cH0DmLNLc5e8vWpdAd6pFHfw/D78QAAAAABJRU5ErkJggg==';
const FRAME_MS = 1000 / 30;
const UNIT = 4096 / 172; // DS pixels in one unit of the particle space
const SIZE = 184; // of the canvas, in DS pixels: the ring at its widest
const SPRITE = 80; // DS pixels of the picture it plays over
const FRAMES = 49;
/** How long the seven stars take: the next line waits for these, the small ones may go on under it. */
export const SHINY_BURST_MS = Math.round(26 * FRAME_MS);

const WHITE = [31, 31, 31];
const RING = { n: 7, radius: 0.37, speed: 0.297, drag: (44 + 384) / 512, push: 40 / 4096, orbit: -1828, life: 26, size: 0.48, mid: [1, 24, 31], end: [18, 25, 31] };
const TWINKLE = { from: 10, until: 34, every: 3, radius: 2.01, speed: 0.056, drag: (40 + 384) / 512, life: 15, size: 0.4, mid: [13, 28, 31], end: WHITE };
const TAIL = { every: 2, life: 6, size: 43 / 64 };

const turn = (idx) => (idx / 65536) * Math.PI * 2;
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
/** A value that goes start → mid → end, `t` 0…1: it stands at `mid` between `rise` and `fall`. */
const curve = ([start, mid, end], t, rise, fall) => (t < rise ? start + (mid - start) * (t / rise) : t < fall ? mid : mid + (end - mid) * ((t - fall) / (1 - fall)));
/** White at first, through the colour of the emitter, to its last one. */
const colour = ({ mid, end }, t) => (t < 0.2 ? WHITE : t < 0.5 ? mix(WHITE, mid, (t - 0.2) / 0.3) : t < 0.8 ? mix(mid, end, (t - 0.5) / 0.3) : end);

let art = null;
const tints = new Map();

function surface(size) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return canvas;
}

/** The whole star, once its quarter is read. */
function loadStar() {
  art ||= (async () => {
    const quarter = new Image();
    quarter.src = QUARTER;
    await quarter.decode();
    const star = surface(64);
    const g = star.getContext('2d');
    for (const [x, y] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      g.setTransform(x, 0, 0, y, x < 0 ? 64 : 0, y < 0 ? 64 : 0);
      g.drawImage(quarter, 0, 0);
    }
    return star;
  })();
  return art;
}

function tinted(star, rgb) {
  const key = rgb.join();
  if (!tints.has(key)) {
    const copy = surface(64);
    const g = copy.getContext('2d');
    g.drawImage(star, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = `rgb(${rgb.map((v) => Math.round((v * 255) / 31)).join(' ')})`;
    g.fillRect(0, 0, 64, 64);
    tints.set(key, copy);
  }
  return tints.get(key);
}

/** Every star of the scene, moved on by one DS frame at a time: `step()` returns what to draw, or null after the last frame. */
export function shinyFrames(random = Math.random) {
  const stars = [];
  const tails = [];
  let frame = 0;
  const add = (kind, dir, extra) => stars.push({ kind, age: 0, x: dir[0] * kind.radius, y: dir[1] * kind.radius, vx: dir[0] * kind.speed, vy: dir[1] * kind.speed, rot: 0, spin: 0, size: kind.size, ...extra });
  return function step() {
    if (frame >= FRAMES) return null;
    if (frame === 0) {
      for (let i = 0; i < RING.n; i += 1) {
        const a = (i / RING.n) * Math.PI * 2;
        add(RING, [Math.sin(a), Math.cos(a)], { spin: turn(-4751 + random() * 243) });
      }
    }
    if (frame >= TWINKLE.from && frame < TWINKLE.until && (frame - TWINKLE.from) % TWINKLE.every === 0) {
      // Anywhere on a ball around the Pokémon, seen from the front.
      const z = random() * 2 - 1;
      const a = random() * Math.PI * 2;
      const flat = Math.sqrt(1 - z * z);
      add(TWINKLE, [Math.cos(a) * flat, Math.sin(a) * flat], { size: TWINKLE.size * (1 + (49 / 256) * (random() * 2 - 1)) });
    }
    frame += 1;
    const drawn = [];
    for (const s of stars) {
      if (s.age > s.kind.life) continue;
      const t = s.age / s.kind.life;
      const ring = s.kind === RING;
      const scale = s.size * curve(ring ? [0.208, 1.636, 0.863] : [0.089, 1.16, 0.089], t, 0.5, 0.5);
      const alpha = ring ? curve([1, 31, 0], t, 0.224, 0.753) / 31 : curve([31, 31, 1], t, 0.5, 0.51) / 31;
      let [ax, ay] = [0, 0];
      if (ring) {
        const [c, n] = [Math.cos(turn(RING.orbit)), Math.sin(turn(RING.orbit))];
        ax = RING.push * (s.x + s.vx);
        ay = RING.push * (s.y + s.vy);
        [s.x, s.y] = [s.x * c - s.y * n, s.x * n + s.y * c];
      }
      s.rot += s.spin;
      s.vx = s.vx * s.kind.drag + ax;
      s.vy = s.vy * s.kind.drag + ay;
      s.x += s.vx;
      s.y += s.vy;
      drawn.push({ x: s.x, y: s.y, rot: s.rot, scale, alpha, rgb: colour(s.kind, t) });
      if (ring && s.age % TAIL.every === 0) tails.push({ age: 0, x: s.x, y: s.y, rot: s.rot, spin: s.spin, scale: scale * TAIL.size, alpha });
      s.age += 1;
    }
    for (const p of tails) {
      if (p.age > TAIL.life) continue;
      const left = 1 - p.age / TAIL.life;
      p.rot += p.spin;
      drawn.push({ x: p.x, y: p.y, rot: p.rot, scale: p.scale * left, alpha: p.alpha * left, rgb: WHITE });
      p.age += 1;
    }
    return drawn;
  };
}

/**
 * Plays the stars over the picture at the bottom middle of `box` (a square of the box's shorter side), once `ready` has
 * resolved. Returns `stop()`; it clears itself away at the end.
 */
export function playShiny(box, ready = Promise.resolve()) {
  let over = false;
  let raf = 0;
  const canvas = surface(SIZE);
  canvas.className = 'pk-shiny-fx';
  canvas.setAttribute('aria-hidden', 'true');
  const stop = () => {
    over = true;
    cancelAnimationFrame(raf);
    canvas.remove();
  };
  Promise.all([loadStar(), ready]).then(([star]) => {
    if (over) return;
    const side = Math.min(box.clientWidth, box.clientHeight);
    canvas.style.width = `${(side * SIZE) / SPRITE}px`;
    canvas.style.bottom = `${side / 2 - (side * SIZE) / SPRITE / 2}px`;
    box.append(canvas);
    const g = canvas.getContext('2d');
    const step = shinyFrames();
    let shown = 0;
    let began = 0;
    const draw = (now) => {
      began ||= now;
      const due = Math.floor((now - began) / FRAME_MS) + 1;
      let drawn;
      for (; shown < due; shown += 1) {
        drawn = step();
        if (!drawn) {
          stop();
          return;
        }
      }
      if (drawn) {
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, SIZE, SIZE);
        for (const p of drawn) {
          const r = p.scale * UNIT;
          g.setTransform(1, 0, 0, 1, SIZE / 2 + p.x * UNIT, SIZE / 2 - p.y * UNIT);
          g.rotate(-p.rot);
          g.globalAlpha = p.alpha;
          g.drawImage(tinted(star, p.rgb), -r, -r, r * 2, r * 2);
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
  }).catch(stop);
  return stop;
}
