/**
 * Route 206, looking up at the Cycling Road: the cliff, the bridge with its pillars, and a cave nobody sees from above.
 *
 * Three painted layers on the 256×160 grid of the backdrops: `rock` (sky, cliff, ground and the cave mouth), `bridge` (deck,
 * pillars, the shade they cast) and `grass`. Looking under the bridge lifts the bridge layer out of the way (`reveal`).
 * The picture answers wherever it is touched; the shade that hides the cave is the only real button.
 */
import { el } from './assets.mjs';

const W = 256;
const H = 160;
const DECK = 34; // top of the road's side
const UNDER = 58; // where the shade under the deck begins
const GROUND = 116;
const PILLARS = [12, 78, 144, 226];
const LOOK_MS = 1700;
const CAVE = { x: 166, y: 74, w: 48, h: 43 };

/** Daylight, dusk and night: the same colours seen through the light of the hour, like the timed backdrops. */
const SKY = {
  day: ['#7cc4f0', '#9ad6f6', '#bfe8fa', '#dff5fb'],
  evening: ['#e8803e', '#f29a52', '#f8b66c', '#fcd394'],
  night: ['#26316a', '#2e3b7a', '#3b4a8c', '#4c5da0'],
};
const LIGHT = { day: [1, 1, 1], evening: [1.04, 0.8, 0.62], night: [0.42, 0.45, 0.72] };

function painter(canvas, sky, { over = false } = {}) {
  const ctx = canvas.getContext('2d');
  const light = LIGHT[sky] || LIGHT.day;
  const seen = new Map();
  const tone = (hex) => {
    if (!seen.has(hex)) {
      const n = parseInt(hex.slice(1), 16);
      seen.set(hex, `rgb(${[n >> 16, (n >> 8) & 255, n & 255].map((v, i) => Math.min(255, Math.round(v * light[i]))).join(' ')})`);
    }
    return seen.get(hex);
  };
  if (!over) ctx.clearRect(0, 0, canvas.width, canvas.height);
  return (x, y, w, h, hex, lit = false) => {
    ctx.fillStyle = lit ? hex : tone(hex);
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };
}

/** The same "random" numbers every time, so the rocks never move between two visits. */
const noise = (n) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};

function paintRock(px, found, sky) {
  [[0, 14], [14, 12], [26, 10], [36, 12]].forEach(([y, h], i) => px(0, y, W, h, (SKY[sky] || SKY.day)[i], true));
  for (const [x, y, w] of [[24, 9, 34], [120, 16, 44], [206, 7, 30]]) {
    px(x, y, w, 4, '#ffffff');
    px(x + 6, y - 3, w * 0.5, 3, '#ffffff');
    px(x - 4, y + 4, w + 6, 2, '#e4f4fb');
  }
  // The cliff the road runs along, in courses of rock.
  px(0, 44, W, GROUND - 44, '#a67c5b');
  for (let x = 0; x < W; x += 4) px(x, 44 - Math.round(noise(x) * 5 + 3 * Math.sin(x / 19)), 4, 10, '#a67c5b');
  for (let i = 0; i < 74; i += 1) {
    const x = Math.floor(noise(i) * 66) * 4 - 4;
    const y = 46 + Math.floor(noise(i + 80) * 17) * 4;
    const w = 6 + Math.floor(noise(i + 160) * 5) * 3;
    px(x, y, w, 1, '#c79c74');
    px(x, y + 1, w - 2, 1, '#b78c67');
    px(x + 1, y + 3, w, 1, '#7d5b45');
    px(x + w, y + 1, 1, 3, '#7d5b45');
  }
  if (found) paintCave(px);
  // The path at its foot, then the meadow.
  px(0, GROUND, W, H - GROUND, '#d9bd87');
  px(0, GROUND, W, 2, '#8d6a4d');
  px(0, GROUND + 2, W, 2, '#c2a26f');
  for (let i = 0; i < 46; i += 1) px(noise(i + 300) * W, GROUND + 6 + noise(i + 360) * 20, 3 + noise(i) * 4, 1, i % 3 ? '#c9aa75' : '#ead6a6');
}

function paintCave(px) {
  const { x, y, w, h } = CAVE;
  const rim = (i) => Math.round(Math.sqrt(1 - ((i - w / 2) / (w / 2)) ** 2) * h);
  for (let i = 1; i < w; i += 1) {
    const top = GROUND - rim(i);
    px(x + i, top - 3, 1, 4, i < w / 2 ? '#d3a980' : '#8d6a4d');
    px(x + i, top, 1, GROUND - top, '#2a2130');
  }
  for (let i = 9; i < w - 8; i += 1) px(x + i, GROUND - rim(i) + 9, 1, Math.max(0, rim(i) - 9), '#15111c');
  px(x + 8, GROUND - 3, w - 16, 3, '#4a3b45');
  for (const [dx, s] of [[-7, 9], [-1, 6], [w - 7, 8], [w - 1, 6]]) {
    px(x + dx, GROUND - s + 2, s + 2, s, '#8b6a51');
    px(x + dx, GROUND - s + 2, s, 2, '#d3a980');
    px(x + dx + 1, GROUND + 1, s + 1, 1, '#6a4f3e');
  }
}

/** Ordered dither (4×4), so the shade thins out in even dots as on the DS. */
const DITHER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((n) => (n + 0.5) / 16);

function paintBridge(px, found) {
  // Shade under the deck: solid at the top, thinning out toward the ground. One bay stays darker, as long as nobody looked into it.
  for (let y = UNDER; y < GROUND; y += 1) {
    const deep = (y - UNDER) / (GROUND - UNDER);
    for (let x = 0; x < W; x += 1) {
      const middle = found ? 0 : 1 - Math.min(1, Math.abs(x - CAVE.x - CAVE.w / 2) / 40);
      const dark = Math.max(1 - deep * 1.25, Math.min(1, middle * 1.7) * (1.04 - deep * 0.3));
      if (dark > DITHER[(x % 4) + (y % 4) * 4]) px(x, y, 1, 1, '#4a3a40');
    }
  }
  for (const x of PILLARS) {
    px(x, UNDER - 8, 18, GROUND + 6 - UNDER + 8, '#b9b4ae');
    px(x, UNDER - 8, 3, GROUND + 6 - UNDER + 8, '#dcd8d0');
    px(x + 13, UNDER - 8, 5, GROUND + 6 - UNDER + 8, '#8a8690');
    px(x, UNDER, 18, 7, '#6d6975');
    for (let y = 74; y < GROUND; y += 14) px(x + 2, y, 14, 1, '#9b96a0');
    px(x - 3, GROUND + 2, 24, 6, '#a39e9e');
    px(x - 3, GROUND + 2, 24, 1, '#dcd8d0');
    px(x - 3, GROUND + 8, 24, 2, '#7a6350');
  }
  // Girder, the road's side and its railing.
  px(0, UNDER - 10, W, 10, '#7b7885');
  for (let x = 0; x < W; x += 12) {
    for (let i = 0; i < 6; i += 1) {
      px(x + i, UNDER - 9 + i, 1, 2, '#a6a3ad');
      px(x + 11 - i, UNDER - 9 + i, 1, 2, '#a6a3ad');
    }
  }
  px(0, UNDER - 2, W, 2, '#514e5d');
  px(0, DECK, W, 14, '#e4ded0');
  px(0, DECK, W, 2, '#fbf7ea');
  px(0, DECK + 11, W, 3, '#b4ab9c');
  for (let x = 20; x < W; x += 40) px(x, DECK + 2, 1, 10, '#c4bbab');
  px(0, DECK + 5, W, 2, '#d4684f');
  px(0, 23, W, 2, '#f3efe3');
  px(0, 25, W, 1, '#aaa496');
  px(0, 29, W, 1, '#d8d2c4');
  for (let x = 6; x < W; x += 16) {
    px(x, 21, 3, DECK - 21, '#f3efe3');
    px(x + 2, 21, 1, DECK - 21, '#aaa496');
  }
}

function paintGrass(px) {
  px(0, 140, W, 20, '#6cc24a');
  px(0, 140, W, 1, '#4a9a3a');
  for (let i = 0; i < 90; i += 1) px(noise(i + 500) * W, 143 + noise(i + 600) * 16, 2, 1, i % 2 ? '#8fdc62' : '#57ad41');
  // Tall grass in tufts, two rows deep.
  for (const [base, shift] of [[147, 0], [157, 7]]) {
    for (let x = -4 + shift; x < W; x += 14) {
      if (noise(x + base) < 0.28) continue;
      for (const [dx, h, hex] of [[0, 7, '#2f8a3b'], [2, 11, '#3fa848'], [4, 9, '#57c254'], [6, 12, '#3fa848'], [8, 8, '#2f8a3b']]) {
        px(x + dx, base - h, 2, h, hex);
        px(x + dx, base - h, 1, 2, '#a5ec7c');
      }
      px(x - 1, base, 12, 1, '#2b7434');
    }
  }
}

const RIDER = ['.....rr.....', '....rrrr....', '....kff.....', '...bbbb.....', '..bbbbbff...', '..bb...ks...', '...pp...s...', '.kk.pp.sskk.', 'k..kpsss.k.k', 'k..ksss.k..k', 'k..k...k..k.', '.kk.....kk..'];
const RIDER_HEX = { r: '#e0483c', k: '#2c2a38', f: '#f2b98c', b: '#f08a24', p: '#3b4a86', s: '#6b7080' };

function paintRider(px) {
  RIDER.forEach((row, y) => [...row].forEach((c, x) => c !== '.' && px(x, y, 1, 1, RIDER_HEX[c])));
}

const layer = (name, w = W, h = H) => el('canvas', { class: `pk-bridge-${name}`, width: w, height: h, 'aria-hidden': 'true' });

/**
 * `onPoke(part)`: `shade` (the cave, hidden or found), `pillar`, `road`, `wall` or `grass`.
 * `{ el, update({ found, sky, sign }), reveal() }`; `sign`: the wind out of the shade is stronger, `sky` as in `clock.mjs`.
 */
export function createBridgeScene({ onPoke } = {}) {
  const rock = layer('rock');
  const bridge = layer('deck');
  const grass = layer('grass');
  const rider = layer('rider', 12, 12);
  const shade = el('button', {
    type: 'button', class: 'pk-bridge-shade',
    onMousedown: (ev) => ev.preventDefault(),
    onClick: (ev) => { ev.stopPropagation(); onPoke?.('shade'); },
  });
  const wind = el('span', { class: 'pk-bridge-wind', 'aria-hidden': 'true' }, [el('i'), el('i'), el('i')]);
  const lifted = el('div', { class: 'pk-bridge-lift' }, [rider, bridge]);
  const root = el('div', {
    class: 'pk-bridge',
    onClick: (ev) => {
      const box = root.getBoundingClientRect();
      const scale = Math.max(box.width / W, box.height / H);
      const x = (ev.clientX - box.left - box.width / 2) / scale + W / 2;
      const y = (ev.clientY - box.top - box.height / 2) / scale + H / 2;
      onPoke?.(y < UNDER ? 'road' : y > GROUND + 12 ? 'grass' : PILLARS.some((p) => x >= p - 2 && x < p + 20) ? 'pillar' : 'wall');
    },
  }, [el('div', { class: 'pk-bridge-view' }, [rock, lifted, wind, grass, shade])]);

  let shown = '';
  return {
    el: root,
    update({ found = false, sky = 'day', sign = false } = {}) {
      root.classList.toggle('is-found', found);
      root.classList.toggle('has-sign', sign && !found);
      shade.setAttribute('aria-label', found ? '미혹의동굴로 들어가기' : '다리 그늘 살펴보기');
      const key = `${found}|${sky}`;
      if (key === shown) return;
      shown = key;
      paintRock(painter(rock, sky), found, sky);
      paintBridge(painter(bridge, sky), found);
      paintGrass(painter(grass, sky));
      paintRider(painter(rider, sky));
    },
    /** Stooping under the bridge: it slides up out of the way and the mouth of the cave stands in the light. */
    async reveal(sky = 'day', wait = LOOK_MS) {
      paintCave(painter(rock, sky, { over: true }));
      root.classList.add('is-looking');
      await new Promise((done) => setTimeout(done, wait));
      root.classList.remove('is-looking');
    },
  };
}
