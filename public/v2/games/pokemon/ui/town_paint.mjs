/**
 * The buildings of the town pictures: more words for the recipes of `road_paint.mjs`, each drawn from the front with its roof tipped towards the
 * viewer, as the towns of the originals show them. `townThings(kit)` gets the brushes of the painter and returns `name → (s, x, y, k, n, ...args)`:
 * `(x, y)` is the middle of the foot, `k` the size there. A building fronts the street, so its colours follow the hour and its windows light up.
 */
const ROOF = {
  red: ['#f07860', '#d84c40', '#943430'], orange: ['#fcb058', '#ee8430', '#a85420'], pink: ['#f8b8c4', '#e88ca0', '#ac5c74'], purple: ['#a478c0', '#7c5098', '#503468'], violet: ['#d0b0f0', '#ac88d8', '#7458a0'],
  blue: ['#74b0f0', '#4884d4', '#2c5494'], navy: ['#5c78c8', '#3c549c', '#263668'], teal: ['#54bca4', '#30907c', '#1e6256'], green: ['#6cbc64', '#449448', '#2c6434'], sky: ['#a8d4e4', '#78b0c8', '#4c7c94'],
  tan: ['#dcbc6c', '#bc9848', '#846830'], brown: ['#b8845c', '#8e6040', '#60402c'], maroon: ['#a85060', '#7c3444', '#50222c'], gray: ['#b8c0cc', '#8c96a4', '#5c6474'], dark: ['#74788c', '#4e5264', '#323444'],
  white: ['#ffffff', '#dce2ea', '#9ca6b4'], olive: ['#c0c088', '#9c9c68', '#6c6c44'], straw: ['#e0c480', '#c09c58', '#88683c'], yellow: ['#fce878', '#ecc83c', '#a88424'], stone: ['#b0a8a0', '#8c847e', '#605a58'],
};
const WALL = {
  cream: ['#fbf3dc', '#ecdfbd', '#bfae88'], white: ['#ffffff', '#e8ecf2', '#b0b8c6'], wood: ['#d8a870', '#bc8850', '#845a34'], stone: ['#c8c4bc', '#aca69e', '#787270'], brick: ['#d49478', '#b87058', '#80483c'], steel: ['#c4ccd8', '#a0aaba', '#6c7688'],
  yellow: ['#f8e070', '#e4c440', '#a88820'], violet: ['#dccbf0', '#b8a0d8', '#7c64a0'], olive: ['#d0d0a0', '#b4b488', '#7c7c58'], dark: ['#74707c', '#565260', '#38343f'], red: ['#d8705c', '#b44c40', '#78302c'], orange: ['#fcc078', '#f09c44', '#b06824'], blue: ['#88b4e8', '#5c8ccc', '#345c94'], green: ['#b4e0b0', '#84c088', '#4c845c'],
};
const GLASS = '#8cd0f0';
const FRAME = '#46546c';

export function townThings({ near, shadow, blob, noise, spike, ROCK, TREES, W }) {
  const roofOf = (tone) => ROOF[tone] || ROOF.red;
  const wallOf = (tone) => WALL[tone] || WALL.cream;
  /** A wall from the front, lit from the left. */
  const box = (s, x, y, w, h, [lit, mid, dark]) => { s.rect(x - w / 2, y - h, w, h, mid); s.rect(x - w / 2, y - h, Math.max(1, w * 0.04), h, lit); s.rect(x + w * 0.38, y - h, w * 0.12, h, dark); s.rect(x - w / 2, y - 2, w, 2, dark); };
  const pane = (s, x, y, w, h) => { s.rect(x, y, w, h, FRAME); s.rect(x + 1, y + 1, w - 2, h - 2, s.dark ? '#ffe08a' : GLASS, s.dark); if (!s.dark && w > 4) s.rect(x + 1, y + 1, Math.max(1, (w - 2) / 3), 1, '#e4f6fd'); };
  const panes = (s, x, y, w, h, cols, rows) => { const [dx, dy] = [w / cols, h / rows]; for (let j = 0; j < rows; j += 1) for (let i = 0; i < cols; i += 1) pane(s, x - w / 2 + (i + 0.18) * dx, y + (j + 0.2) * dy, Math.max(2, dx * 0.64), Math.max(2, dy * 0.6)); };
  const door = (s, x, y, w, h, tone = '#7c5236') => { s.rect(x - w / 2 - 1, y - h - 1, w + 2, h + 1, FRAME); s.rect(x - w / 2, y - h, w, h, tone); };
  /** Glass doors that slide apart. */
  const slide = (s, x, y, w, h) => { door(s, x, y, w, h, s.dark ? '#ffe9a8' : '#b8e8fc'); s.rect(x, y - h, 1, h, FRAME); };
  /** A roof tipped to the viewer: `top` and `low` its widths, ribs running down. */
  const slope = (s, x, y, h, top, low, [lit, mid, dark], ribs = 9) => {
    for (let j = 0; j < h; j += 1) {
      const half = (top + ((low - top) * j) / h) / 2;
      for (let i = Math.round(-half); i < half; i += 1) { const u = ((i / half) * ribs) / 2 + ribs; const f = u - Math.floor(u); s.dot(Math.round(x + i), Math.round(y - h + j), j < 1 || (f < 0.4 && j < h * 0.45) ? lit : ribs && f > 0.82 ? dark : mid); }
    }
    s.rect(x - low / 2, y - 1, low, 2, dark);
  };
  /** The front of a house whose roof comes down on both sides. */
  const gable = (s, x, y, w, h, [lit, mid, dark], wall) => {
    for (let j = 0; j < h; j += 1) { const half = ((j + 1) / h) * (w / 2 + 3); s.rect(x - half, y - h + j, half * 2, 1, mid); s.rect(x - half, y - h + j, Math.max(2, half * 0.4), 1, lit); s.rect(x + half - Math.max(1, half * 0.2), y - h + j, Math.max(1, half * 0.2), 1, dark); if (j > h * 0.42) { const inner = ((j - h * 0.42) / h) * (w / 2); s.rect(x - inner, y - h + j, inner * 2, 1, wall); } }
    for (let j = 0; j < h; j += 5) s.shade(Math.round(x), Math.round(y - h + j), 0.8);
    s.rect(x - w / 2 - 3, y - 1, w + 6, 2, dark);
  };
  /** Tiles on curved eaves, a ridge on top. */
  const eaves = (s, x, y, h, w, [lit, mid, dark]) => { for (let j = 0; j < h; j += 1) { const half = w * 0.36 + w * 0.2 * (j / h) ** 1.8; for (let i = Math.round(-half); i < half; i += 1) s.dot(Math.round(x + i), Math.round(y - h + j), j < 2 ? dark : (i + 400) % 4 === 0 ? dark : j % 5 === 4 ? mid : (i + 400) % 4 === 1 ? lit : mid); } s.rect(x - w * 0.57, y - 1, w * 1.14, 2, dark); s.rect(x - w * 0.4, y - h - 2, w * 0.8, 3, mid); for (const d of [-0.42, 0.38]) s.rect(x + d * w, y - h - 4, w * 0.05, 5, lit); };
  const ball = (s, x, y, r) => { blob(s, x, y, r, ['#ffffff', '#ffffff', '#f4f4f4', '#46546c'], 1); for (let j = Math.round(-r + 1); j < 0; j += 1) { const half = Math.sqrt(r * r - j * j) - 1; s.rect(x - half, y + j, half * 2, 1, '#e8503c'); } s.rect(x - r, y - 0.5, r * 2, 1, '#46546c'); s.rect(x - 1, y - 1, 2, 2, '#ffffff'); };
  const lamps = (s, x, y, w, k) => { for (const d of [-1, 1]) { s.rect(x + d * w, y - 26 * k, 2, 26 * k, '#46546c'); blob(s, x + d * w + 1, y - 28 * k, Math.max(2, 4 * k), ['#ffffff', '#fff4c8', '#f4dc90', '#8c96a4'], 1, s.dark); } };

  const things = {
    home: (s, x, y, k, n, tone = 'red', kind = 'gable', wall = 'cream', size = 1) => {
      const [w, h, walls] = [70 * k * size, 30 * k * size, wallOf(wall)];
      shadow(s, x + 3, y, w * 0.56);
      box(s, x, y, w, h, walls);
      door(s, x - w * 0.12, y, w * 0.17, h * 0.66);
      pane(s, x + w * 0.1, y - h * 0.72, w * 0.24, h * 0.42);
      if (kind === 'gable') { gable(s, x, y - h, w, h * 1.15, roofOf(tone), walls[0]); if (w > 30) pane(s, x - w * 0.07, y - h * 1.4, w * 0.14, h * 0.26); } else if (kind === 'jp') eaves(s, x, y - h, h * 0.85, w, roofOf(tone)); else if (kind === 'flat') { slope(s, x, y - h, h * 0.7, w * 0.96, w * 1.04, roofOf(tone), 0); s.rect(x - w * 0.44, y - h * 1.6, w * 0.88, h * 0.36, roofOf(tone)[0]); } else if (kind === 'straw') { for (let i = 0; i < h * 1.1; i += 1) { const half = w * 0.6 * Math.sin((i / (h * 1.1)) * 1.45) + 3; for (let u = Math.round(-half); u < half; u += 1) s.dot(Math.round(x + u), Math.round(y - h * 2 + i), ROOF.straw[noise(u, i >> 2) > 0.72 ? 2 : u < -half * 0.2 ? 0 : 1]); } } else slope(s, x, y - h, h * 0.95, w * 0.86, w * 1.1, roofOf(tone));
      if (kind === 'hip2') { s.rect(x - w / 2, y - h * 0.98, w, 2, walls[2]); panes(s, x, y - h * 0.95, w * 0.84, h * 0.3, 4, 1); }
    },
    // The house where hurt Pokémon get well: `pt`, `gs`, `gsdark` or `fr`, after the three pairs of games.
    center: (s, x, y, full, n, style = 'pt', size = 1) => {
      const k = full * size;
      const [w, h] = [96 * k, 36 * k];
      shadow(s, x + 3, y, w * 0.54);
      box(s, x, y, w, h, style === 'pt' ? WALL.steel : WALL.white);
      if (style === 'fr') { slope(s, x, y - h, h * 1.05, w * 0.88, w * 1.06, ROOF.red, 12); s.rect(x - w * 0.16, y - h * 1.12, w * 0.32, h * 0.44, '#f4f6fa'); ball(s, x, y - h * 0.98, 7 * k); slide(s, x, y, w * 0.2, h * 0.6); pane(s, x + w * 0.2, y - h * 0.66, w * 0.2, h * 0.34); s.rect(x - w * 0.4, y - h * 0.55, w * 0.18, h * 0.26, '#d84c40'); s.rect(x - w * 0.37, y - h * 0.45, w * 0.12, 1, '#ffffff'); return; }
      const gs = style.startsWith('gs');
      const tone = style === 'gsdark' ? ROOF.maroon : ROOF.orange;
      s.rect(x - w / 2, y - h * 0.3, w, h * 0.3, gs ? '#3c5cac' : '#7c8898');
      panes(s, x, y - h * 0.86, w * 0.92, h * 0.5, 6, 1);
      slope(s, x, y - h, h * 0.95, w * 0.84, w * 1.08, tone, gs ? 14 : 0);
      if (gs) { s.rect(x - w * 0.54, y - h * 1.12, w * 1.08, 3 * k + 1, '#f4f6fa'); blob(s, x, y - h * 0.98, 9 * k, ['#ffffff', '#e8edf2', '#c8d0dc', '#5c6474'], 1); ball(s, x, y - h * 0.98, 6 * k); } else {
        for (let i = Math.round(-w * 0.2); i < w * 0.2; i += 1) s.rect(x + i, y - h * 1.5 - Math.sqrt(1 - (i / (w * 0.2)) ** 2) * h * 0.55, 1, h * 0.5, Math.abs(i) > w * 0.17 ? '#ffe0b0' : '#b8783c');
        for (const d of [-0.36, 0.33]) s.rect(x + d * w, y - h * 1.78, w * 0.03 + 1, h * 0.76, '#ffffff');
        s.rect(x - w * 0.42, y - h * 1.14, w * 0.84, 2, '#ffffff');
        ball(s, x, y - h * 1.12, 8 * k);
      }
      slide(s, x, y, w * 0.26, h * 0.56);
    },
    mart: (s, x, y, full, n, style = 'pt', size = 1) => {
      const k = full * size;
      const [w, h] = [80 * k, 34 * k];
      shadow(s, x + 3, y, w * 0.54);
      box(s, x, y, w, h, WALL.white);
      s.rect(x - w / 2, y - h * 0.24, w, h * 0.24, '#3c6cc0');
      panes(s, x, y - h * 0.84, w * 0.92, h * 0.5, 5, 1);
      slope(s, x, y - h, h * (style === 'fr' ? 1.05 : 0.9), w * 0.84, w * 1.06, ROOF.blue, style === 'fr' ? 11 : 0);
      if (style === 'fr') { s.rect(x - w * 0.18, y - h * 1.14, w * 0.36, h * 0.42, '#f4f6fa'); ball(s, x, y - h * 0.96, 6 * k); } else { slope(s, x, y - h * 1.22, h * 0.5, w * 0.62, w * 0.74, style === 'gs' ? ROOF.dark : ROOF.navy, 0); s.rect(x - w * 0.5, y - h * 1.08, w, 2, '#ffffff'); }
      slide(s, x, y, w * 0.26, h * 0.56);
    },
    gym: (s, x, y, full, n, style = 'pt', tone = 'blue', size = 1) => {
      const k = full * size;
      const [w, h] = [118 * k, 36 * k];
      shadow(s, x + 3, y, w * 0.54);
      box(s, x, y, w, h, WALL.white);
      if (style === 'fr') { slope(s, x, y - h, h * 1.15, w * 0.9, w * 1.04, ROOF.tan, 16); s.rect(x - w * 0.15, y - h * 1.16, w * 0.3, h * 0.46, ROOF.tan[0]); blob(s, x, y - h * 0.96, 7 * k, ['#ffffff', '#fce878', '#ecc83c', '#846830'], 1); panes(s, x, y - h * 0.7, w * 0.88, h * 0.36, 7, 1); slide(s, x, y, w * 0.18, h * 0.6); return; }
      const [ribs, shell] = style === 'gs' ? ['#ee8430', ROOF.brown] : ['#ffffff', ['#e4b478', '#c48c50', '#8c5c34']];
      panes(s, x, y - h * 0.84, w * 0.92, h * 0.46, 8, 1);
      for (let i = Math.round(-w * 0.52); i < w * 0.52; i += 1) { const up = Math.sqrt(1 - (i / (w * 0.53)) ** 2) * h * 1.3; for (let j = 0; j < up; j += 1) s.dot(Math.round(x + i), Math.round(y - h - j), i < -w * 0.22 ? shell[0] : i > w * 0.24 ? shell[2] : shell[1]); }
      for (const d of [-0.4, -0.16, 0.14, 0.38]) { const up = Math.sqrt(1 - (d / 0.53) ** 2) * h * 1.3; s.rect(x + d * w, y - h - up, w * 0.035 + 1, up, ribs); }
      s.rect(x - w * 0.53, y - h - 1, w * 1.06, 3, ribs);
      for (let i = Math.round(-w * 0.15); i < w * 0.15; i += 1) { const up = Math.sqrt(1 - (i / (w * 0.15)) ** 2) * h * 0.62; s.rect(x + i, y - h * 0.62 - up, 1, up, roofOf(tone)[Math.abs(i) > w * 0.11 ? 2 : 1]); }
      s.rect(x - 4 * k, y - h * 0.98, 8 * k, 3 * k, '#ffffff');
      slide(s, x, y, w * 0.24, h * 0.58);
    },
    // Storeys one above the other: offices, flats, a department store. `mark`: what stands on or hangs from it.
    tall: (s, x, y, k, n, floors = 5, wall = 'steel', roof = 'gray', width = 60, mark = '') => {
      const [w, h] = [width * k, (floors * 17 + 6) * k];
      shadow(s, x + 3, y, w * 0.56);
      box(s, x, y, w, h, wallOf(wall));
      panes(s, x, y - h + 3 * k, w * 0.88, (floors - 1) * 17 * k, Math.max(3, Math.round(width / 13)), floors - 1);
      slope(s, x, y - h, 13 * k, w * 0.92, w * 1.04, roofOf(roof), 0);
      s.rect(x - w * 0.4, y - h - 10 * k, w * 0.8, 6 * k, roofOf(roof)[0]);
      s.rect(x - w * 0.42, y - 18 * k, w * 0.84, 4 * k, roofOf(roof)[1]);
      slide(s, x, y, Math.max(6, w * 0.24), 13 * k);
      if (mark === 'screen') { s.rect(x - w * 0.34, y - h + 8 * k, w * 0.68, 26 * k, '#2c3448'); s.rect(x - w * 0.31, y - h + 10 * k, w * 0.62, 22 * k, '#5cc4f0', s.dark); blob(s, x, y - h + 21 * k, 8 * k, ['#fff2b0', '#f8d838', '#e0a030', '#e0a030'], 1, s.dark); }
      if (mark === 'mast' || mark === 'screen') { s.rect(x - 1, y - h - 48 * k, 3, 40 * k, '#d84c40'); for (let j = 0; j < 4; j += 1) s.rect(x - (3 + j * 2) * k, y - h - (44 - j * 9) * k, (6 + j * 4) * k, 2, j % 2 ? '#ffffff' : '#d84c40'); }
      if (mark === 'dish') { for (const d of [-0.28, 0.26]) { s.rect(x + d * w, y - h - 22 * k, 2, 14 * k, '#6c7688'); blob(s, x + d * w, y - h - 24 * k, 8 * k, ['#ffffff', '#dce2ea', '#a0aaba', '#6c7688'], 1); } }
      if (mark === 'spikes') { for (const d of [-0.42, -0.2, 0.2, 0.42]) spike(s, x + d * w, y - h - 6 * k, 22 * k, ['#e8edf2', '#a0aaba', '#5c6474']); s.rect(x - 9 * k, y - h + 5 * k, 18 * k, 16 * k, '#2c3448'); s.rect(x - 6 * k, y - h + 8 * k, 12 * k, 3 * k, '#f8d838'); s.rect(x - 6 * k, y - h + 8 * k, 3 * k, 10 * k, '#f8d838'); s.rect(x - 6 * k, y - h + 16 * k, 12 * k, 3 * k, '#f8d838'); s.rect(x + 3 * k, y - h + 12 * k, 3 * k, 6 * k, '#f8d838'); }
      if (mark === 'awning') for (let i = 0; i < 9; i += 1) s.rect(x - w * 0.5 + (i * w) / 9, y - 19 * k, w / 9, 8 * k, i % 2 ? '#ffffff' : '#4884d4');
      if (mark === 'sign') { s.rect(x - w * 0.36, y - h + 2 * k, w * 0.72, 12 * k, '#d84c40'); for (let i = 0; i < 6; i += 1) s.rect(x - w * 0.3 + i * w * 0.105, y - h + 5 * k, w * 0.06, 6 * k, '#fff4c8', s.dark); }
    },
    // A long hall with a porch: museum, contest hall, laboratory, library.
    hall: (s, x, y, k, n, roof = 'red', wall = 'cream', width = 130, mark = '') => {
      const [w, h] = [width * k, 40 * k];
      shadow(s, x + 3, y, w * 0.53);
      box(s, x, y, w, h, wallOf(wall));
      panes(s, x, y - h * 0.84, w * 0.9, h * 0.5, Math.round(width / 15), 1);
      slope(s, x, y - h, h * 0.9, w * 0.92, w * 1.04, roofOf(roof), 18);
      box(s, x, y, w * 0.28, h * 1.16, wallOf(wall));
      gable(s, x, y - h * 1.16, w * 0.3, h * 0.5, roofOf(roof), wallOf(wall)[0]);
      door(s, x, y, w * 0.14, h * 0.7, '#4c5468');
      for (const d of [-0.11, 0.09]) s.rect(x + d * w, y - h * 0.8, w * 0.022 + 1, h * 0.8, '#ffffff');
      if (mark === 'dome') for (let i = Math.round(-w * 0.17); i < w * 0.17; i += 1) { const up = Math.sqrt(1 - (i / (w * 0.17)) ** 2) * h * 0.9; s.rect(x + i, y - h * 1.8 - up, 1, up + 2, i < 0 ? roofOf(roof)[0] : roofOf(roof)[1]); }
      if (mark === 'ribbon') { blob(s, x, y - h * 1.52, 7 * k, ['#fff4c8', '#f8d838', '#e0a030', '#a87424'], 1); for (const d of [-5, 2]) s.rect(x + d * k, y - h * 1.4, 4 * k, 10 * k, '#e8503c'); }
    },
    castle: (s, x, y, k, n, wall = 'stone', roof = 'dark') => { // the seat of the League
      const c = wallOf(wall);
      const [w, h] = [190 * k, 74 * k];
      shadow(s, x + 3, y, w * 0.52);
      box(s, x, y, w, h, c);
      for (const [d, up, wide] of [[-0.46, 1.42, 0.12], [-0.27, 1.6, 0.13], [0.27, 1.6, 0.13], [0.46, 1.42, 0.12]]) { box(s, x + d * w, y, wide * w, h * up, c); spike(s, x + d * w, y - h * up, h * 0.6, roofOf(roof)); for (let j = 0; j < 3; j += 1) pane(s, x + d * w - 3 * k, y - h * (up - 0.18 - j * 0.34), 6 * k, 15 * k); }
      box(s, x, y, w * 0.36, h * 1.28, c);
      gable(s, x, y - h * 1.28, w * 0.34, h * 0.4, roofOf(roof), c[0]);
      ball(s, x, y - h * 1.08, 10 * k);
      for (let i = Math.round(-w * 0.09); i < w * 0.09; i += 1) { const up = h * 0.42 + Math.sqrt(1 - (i / (w * 0.09)) ** 2) * h * 0.3; s.rect(x + i, y - up, 1, up, '#241d2c'); }
      for (let i = -5; i <= 5; i += 1) if (Math.abs(i) > 1) s.rect(x + i * w * 0.045, y - h * 0.94, 2, h * 0.9, c[2]);
    },
    dome: (s, x, y, k, n, tone = 'blue', trim = 'yellow', width = 150) => { // a sports dome, a round laboratory
      const [w, h, c, t] = [width * k, 46 * k, roofOf(tone), roofOf(trim)];
      shadow(s, x + 3, y, w * 0.52);
      box(s, x, y, w, h * 0.6, WALL.white);
      for (let i = Math.round(-w / 2); i < w / 2; i += 1) { const up = Math.sqrt(1 - (i / (w / 2)) ** 2) * h * 1.25; for (let j = 0; j < up; j += 1) { const u = Math.abs(i) / (Math.sqrt(1 - (j / (h * 1.26)) ** 2) * (w / 2)); s.dot(Math.round(x + i), Math.round(y - h * 0.6 - j), u < 0.2 || (u > 0.52 && u < 0.62) ? t[i < 0 ? 0 : 1] : i < -w * 0.1 ? c[0] : i > w * 0.24 ? c[2] : c[1]); } }
      s.rect(x - w * 0.52, y - h * 0.64, w * 1.04, 3, '#ffffff');
      panes(s, x, y - h * 0.56, w * 0.86, h * 0.34, Math.round(width / 14), 1);
      slide(s, x, y, w * 0.16, h * 0.52);
    },
    temple: (s, x, y, k, n, tone = 'stone', steps = 4) => { const c = ROCK[tone] || ROCK.gray; let foot = y; for (let j = 0; j < steps; j += 1) { const w = (150 - j * 28) * k; const h = 19 * k; s.rect(x - w / 2, foot - h, w, h, c[1]); s.rect(x - w / 2, foot - h, w, 2, c[0]); s.rect(x + w * 0.44, foot - h, w * 0.06, h, c[2]); for (let i = 0; i < 8; i += 1) s.rect(x - w / 2 + ((i + 0.4) * w) / 8, foot - h * 0.6, 1, h * 0.5, c[2]); foot -= h; } s.rect(x - 14 * k, y - 36 * k, 28 * k, 36 * k, c[3]); s.rect(x - 11 * k, y - 32 * k, 22 * k, 32 * k, '#1b1722'); },
    shrine: (s, x, y, k, n, tone = 'red') => { const w = 40 * k; shadow(s, x + 2, y, w * 0.6); s.rect(x - w * 0.6, y - 5 * k, w * 1.2, 5 * k, '#a8a29c'); box(s, x, y - 5 * k, w, 22 * k, WALL.wood); door(s, x, y - 5 * k, w * 0.42, 16 * k, '#5c4030'); gable(s, x, y - 26 * k, w * 1.15, 20 * k, roofOf(tone), WALL.wood[0]); },
    well: (s, x, y, k) => { shadow(s, x + 2, y, 18 * k); blob(s, x, y - 7 * k, 15 * k, ROCK.gray, 1); s.rect(x - 11 * k, y - 14 * k, 22 * k, 5 * k, '#241d2c'); for (const d of [-14, 11]) s.rect(x + d * k, y - 36 * k, 3 * k, 28 * k, '#8a6040'); gable(s, x, y - 34 * k, 38 * k, 14 * k, ROOF.brown, WALL.wood[1]); },
    fountain: (s, x, y, k) => { shadow(s, x + 2, y, 30 * k); for (let j = -9; j < 9; j += 1) { const half = Math.sqrt(1 - (j / 9) ** 2) * 32; s.rect(x - half * k, y + (j - 6) * k, half * 2 * k, 1 + k, Math.abs(j) > 6 ? '#dce2ea' : '#5cb0e6'); } s.rect(x - 32 * k, y - 6 * k, 64 * k, 4 * k, '#b0b8c6'); s.rect(x - 3 * k, y - 26 * k, 6 * k, 20 * k, '#dce2ea'); for (let i = -14; i <= 14; i += 1) s.rect(x + i * k, y - 34 * k + (i * i * k) / 9, 1 + k, 7 * k, i % 3 ? '#b8e8fa' : '#ffffff'); },
    stall: (s, x, y, k, n, tone = 'pink') => { const w = 50 * k; shadow(s, x + 2, y, w * 0.5); s.rect(x - w / 2, y - 14 * k, w, 14 * k, '#bc8850'); for (let i = 0; i < 7; i += 1) blob(s, x - w * 0.4 + i * w * 0.13, y - 15 * k, 3 * k, [['#f8b0a0', '#e8503c', '#b83428', '#782420'], ['#fce878', '#f0b030', '#b87820', '#785018'], TREES.green][i % 3], i); for (const d of [-0.48, 0.44]) s.rect(x + d * w, y - 38 * k, 2 * k, 38 * k, '#845a34'); for (let i = 0; i < 8; i += 1) s.rect(x - w * 0.55 + (i * w * 1.1) / 8, y - 44 * k, (w * 1.1) / 8, 13 * k, i % 2 ? '#ffffff' : roofOf(tone)[0]); },
    parasol: (s, x, y, k, n, tone = 'blue') => { shadow(s, x + 2, y, 18 * k); s.rect(x - 1, y - 34 * k, 2, 34 * k, '#a0aaba'); s.rect(x - 16 * k, y - 9 * k, 32 * k, 5 * k, '#ffffff'); for (let j = 0; j < 15 * k; j += 1) { const half = Math.sqrt(j / (15 * k)) * 26 * k; for (let i = Math.round(-half); i < half; i += 1) s.dot(Math.round(x + i), Math.round(y - 46 * k + j), Math.floor((i / half) * 2.5 + 5) % 2 ? '#ffffff' : roofOf(tone)[1]); } },
    hedge: (s, x, y, k, n, w = 70) => { for (let i = 0; i < w; i += 9 * k) blob(s, x + i, y - 6 * k, 7 * k, TREES.green, i); s.rect(x - 4 * k, y - 1, +w + 4 * k, 1, TREES.green[3]); },
    topiary: (s, x, y, k) => { shadow(s, x + 1, y, 7 * k); s.rect(x - 6 * k, y - 7 * k, 12 * k, 7 * k, '#dce2ea'); blob(s, x, y - 13 * k, 8 * k, TREES.green, x); },
    post: (s, x, y, k) => { s.rect(x - 1, y - 10 * k, 2, 10 * k, '#845a34'); s.rect(x - 5 * k, y - 19 * k, 10 * k, 10 * k, '#e8503c'); s.rect(x - 5 * k, y - 19 * k, 10 * k, 2, '#f8a090'); s.rect(x - 3 * k, y - 14 * k, 6 * k, 1, '#782420'); },
    lamps: (s, x, y, k, n, w = 30) => lamps(s, x, y, w, k),
    barrel: (s, x, y, k, n, tone = 'red') => { const c = roofOf(tone); s.rect(x - 6 * k, y - 19 * k, 12 * k, 19 * k, c[1]); s.rect(x - 6 * k, y - 19 * k, 3 * k, 19 * k, c[0]); s.rect(x + 3 * k, y - 19 * k, 3 * k, 19 * k, c[2]); for (const j of [18, 12, 6]) s.rect(x - 7 * k, y - j * k, 14 * k, Math.max(1, 1.5 * k), '#f4d0c8'); },
    engine: (s, x, y, k, n, tone = 'red') => { const c = roofOf(tone); box(s, x, y, 42 * k, 22 * k, c); box(s, x - 5 * k, y - 22 * k, 26 * k, 13 * k, c); s.rect(x - 15 * k, y - 16 * k, 13 * k, 10 * k, '#46546c'); s.rect(x + 4 * k, y - 14 * k, 9 * k, 3 * k, '#fce878'); s.rect(x + 7 * k, y - 46 * k, 6 * k, 14 * k, '#6c7688'); },
    turbine: (s, x, y, k, n, tone = 'yellow') => { const c = roofOf(tone); box(s, x, y, 34 * k, 10 * k, WALL.steel); for (let j = 0; j < 34 * k; j += 1) { const half = (10 + Math.sin((j / (34 * k)) * Math.PI) * 5) * k; const at = y - 10 * k - j; s.rect(x - half, at, half * 2, 1, c[1]); s.rect(x - half, at, half * 0.7, 1, c[0]); s.rect(x + half * 0.5, at, half * 0.5, 1, c[2]); if (Math.floor(j / (6 * k)) % 2) s.shade(Math.round(x), Math.round(at), 0.8); } s.rect(x - 4 * k, y - 52 * k, 8 * k, 9 * k, '#6c7688'); },
    desk: (s, x, y, k, n, tone = 'red', w = 70) => { const c = roofOf(tone); shadow(s, x + 2, y, w * k * 0.5); s.rect(x - (w * k) / 2, y - 20 * k, w * k, 20 * k, c[1]); s.rect(x - (w * k) / 2, y - 22 * k, w * k, 6 * k, c[0]); s.rect(x - (w * k) / 2, y - 2, w * k, 2, c[2]); s.rect(x - 12 * k, y - 35 * k, 17 * k, 12 * k, '#46546c'); s.rect(x - 10 * k, y - 33 * k, 13 * k, 8 * k, '#8cd0f0', true); s.rect(x + 14 * k, y - 24 * k, 12 * k, 3 * k, '#ffffff'); },
    table: (s, x, y, k, n, tone = 'brown', w = 46) => { const c = roofOf(tone); const wide = w * k; shadow(s, x + 2, y, wide * 0.5); for (const d of [-0.42, 0.36]) s.rect(x + d * wide, y - 12 * k, 3 * k, 12 * k, c[2]); s.rect(x - wide / 2, y - 18 * k, wide, 7 * k, c[0]); s.rect(x - wide / 2, y - 11 * k, wide, 2, c[2]); for (const d of [-0.28, 0.12]) { s.rect(x + d * wide, y - 17 * k, 7 * k, 2, '#ffffff'); s.rect(x + (d + 0.05) * wide, y - 20 * k, 3 * k, 3 * k, '#e8a050'); } },
    shelf: (s, x, y, k, n) => { const [w, h] = [44 * k, 52 * k]; box(s, x, y, w, h, WALL.wood); for (let j = 0; j < 4; j += 1) { s.rect(x - w * 0.44, y - h + (4 + j * 12) * k, w * 0.86, 9 * k, '#5c4030'); for (let i = 0; i < 9; i += 1) s.rect(x - w * 0.42 + i * w * 0.093, y - h + (5 + j * 12 + noise(i, j + n) * 2) * k, w * 0.07, 8 * k, ['#d84c40', '#4884d4', '#449448', '#ecc83c', '#f4f6fa'][Math.floor(noise(i + j * 9, n) * 5)]); } },
    potted: (s, x, y, k) => { s.rect(x - 5 * k, y - 8 * k, 10 * k, 8 * k, '#d8788c'); blob(s, x, y - 14 * k, 8 * k, TREES.deep, 1); blob(s, x, y - 24 * k, 6 * k, TREES.deep, 2); },
    banner: (s, x, y, k, n, tone = 'red') => { const c = roofOf(tone); s.rect(x - 11, y - 58, 22, 58, c[1]); s.rect(x - 11, y - 58, 3, 58, c[2]); s.rect(x + 8, y - 58, 3, 58, c[2]); s.rect(x - 5, y - 38, 10, 2, '#f8d838'); s.rect(x - 5, y - 38, 2, 10, '#f8d838'); s.rect(x - 5, y - 29, 10, 2, '#f8d838'); s.rect(x + 3, y - 33, 2, 5, '#f8d838'); },
    // A bridge that swings up between timber frames, over the canal that runs away from the viewer.
    drawbridge: (s, x, y, k, n) => { const w = 60; for (const d of [-1, 1]) { const px = x + d * w; for (let j = 0; j < 62; j += 1) { s.rect(px - 3 + d * j * 0.2, y - j, 5, 1, '#bc8850'); s.rect(px + 1 + d * j * 0.2, y - j, 2, 1, '#845a34'); } for (let i = 0; i < 40; i += 1) { s.rect(px + d * (12 - i), y - 62 + i * 0.1, 1, 4, '#d8a870'); s.rect(px + d * i, y - 60 + i * 1.4, 2, 2, '#845a34'); if (i % 2) s.dot(Math.round(px - d * i * 0.9), Math.round(y - 58 + i * 1.3), '#dce2ea'); } } s.rect(x - w, y - 8, w * 2, 15, '#bc8850'); for (let i = 0; i < w * 2; i += 6) s.rect(x - w + i, y - 8, 1, 15, '#845a34'); s.rect(x - w, y - 9, w * 2, 2, '#e0b880'); s.rect(x - w, y + 6, w * 2, 3, '#60402c'); for (let i = 0; i <= w * 2; i += 12) s.rect(x - w + i, y - 17, 2, 9, '#6c7688'); s.rect(x - w, y - 17, w * 2, 1, '#a0aaba'); },
    // Walkways of solar panels high over the streets.
    solar: (s, x, y, k, n, w = W) => { for (let i = 18; i < w; i += 58) { s.rect(x + i, y, 8, 30, '#6c7688'); s.rect(x + i, y, 2, 30, '#a0aaba'); } s.rect(x, y - 15, +w, 17, '#28407c'); for (let i = 0; i < w; i += 10) for (let j = 0; j < 2; j += 1) { s.rect(x + i + 1, y - 14 + j * 8, 8, 6, '#3c5cac'); s.rect(x + i + 1, y - 14 + j * 8, 4, 1, '#88b4e8'); } s.rect(x, y - 18, +w, 3, '#30a0d0'); s.rect(x, y + 1, +w, 3, '#1c78a8'); },
    greatpoke: (s, x, y, k, n, tone = 'stone') => { // the bronze dragon on its stand
      const c = tone === 'stone' ? ROCK.gray : ROCK.sand; shadow(s, x + 2, y, 26 * k); s.rect(x - 24 * k, y - 12 * k, 48 * k, 12 * k, c[2]); s.rect(x - 24 * k, y - 12 * k, 48 * k, 2, c[0]); blob(s, x, y - 26 * k, 14 * k, c, 1); blob(s, x + 10 * k, y - 18 * k, 9 * k, c, 2); for (let j = 0; j < 26 * k; j += 1) s.rect(x - 9 * k - j * 0.14, y - 34 * k - j, 8 * k, 1, c[j % 7 ? 1 : 2]); blob(s, x - 13 * k, y - 62 * k, 8 * k, c, 3); spike(s, x - 9 * k, y - 67 * k, 14 * k, c); for (const d of [-9, 2, 12]) s.rect(x + d * k, y - 18 * k, 5 * k, 8 * k, c[1]); for (let i = 0; i < 16 * k; i += 1) s.rect(x + 4 * k + i, y - 38 * k - i * 0.9, 2, i * 0.9 + 4, c[2]); },
    coal: (s, x, y, k, n) => { for (let i = 0; i < 26; i += 1) blob(s, x + (noise(i, n) - 0.5) * (64 - (i >> 2) * 8) * k, y - (4 + (i >> 2) * 5) * k, 7 * k, ['#6c6874', '#4a4652', '#322f3a', '#201d28'], i); },
    lift: (s, x, y, k) => { for (const d of [-16, 14]) { s.rect(x + d * k, y - 86 * k, 4 * k, 86 * k, '#8c5c34'); s.rect(x + d * k, y - 86 * k, 1, 86 * k, '#d8a870'); } for (let j = 0; j < 5; j += 1) { s.rect(x - 16 * k, y - (84 - j * 17) * k, 34 * k, 3 * k, '#a87444'); for (let i = 0; i < 30 * k; i += 1) s.rect(x - 14 * k + i, y - (81 - j * 17) * k + i * 0.45, 2, 1, '#74502f'); } blob(s, x + 1, y - 90 * k, 11 * k, ROOF.gray.concat('#323444'), 1); blob(s, x + 1, y - 90 * k, 5 * k, ROOF.brown.concat('#323444'), 1); },
    billboard: (s, x, y, k) => { for (const d of [-22, 18]) s.rect(x + d * k, y - 16 * k, 4 * k, 16 * k, '#845a34'); s.rect(x - 30 * k, y - 48 * k, 60 * k, 34 * k, '#845a34'); s.rect(x - 27 * k, y - 45 * k, 54 * k, 28 * k, '#a8dc8c'); blob(s, x, y - 26 * k, 11 * k, ['#8cb0e8', '#4c74c0', '#304c88', '#202c50'], 1); for (const d of [-9, 5]) { blob(s, x + d * k, y - 36 * k, 4 * k, ['#ffffff', '#fff4c8', '#f8d838', '#202c50'], 1); } blob(s, x, y - 19 * k, 6 * k, ['#f8b060', '#ee8430', '#b05c20', '#703414'], 1); },
    slow: (s, x, y, k) => { // the drowsy pink one of the well
      const [pink, light, dark, edge] = ['#f498b0', '#fcbccc', '#cc6c88', '#803c54'];
      const oval = (cx, cy, rx, ry, tone, top) => { for (let j = Math.round(-ry); j <= ry; j += 1) { const half = Math.sqrt(Math.max(0, 1 - (j / ry) ** 2)) * rx; s.rect(cx - half - 1, cy + j, half * 2 + 2, 1, edge); s.rect(cx - half, cy + j, half * 2, 1, j < -ry * 0.3 ? top : tone); } };
      shadow(s, x + 1, y, 17 * k);
      for (let i = 0; i < 13 * k; i += 1) s.rect(x + 12 * k + i, y - 8 * k - i * 0.8, 3 * k, 3 * k, i > 10 * k ? '#ffffff' : pink);
      for (const d of [-8, -2, 5, 11]) s.rect(x + d * k, y - 4 * k, 4 * k, 4 * k, dark);
      oval(x + 3 * k, y - 9 * k, 14 * k, 6.5 * k, pink, light);
      oval(x - 11 * k, y - 14 * k, 8.5 * k, 7 * k, pink, light);
      oval(x - 14 * k, y - 11 * k, 5.5 * k, 3.4 * k, '#f8e4c0', '#fff4dc');
      for (const d of [-16, -9]) { s.rect(x + d * k, y - 18 * k, 3 * k, 3 * k, '#ffffff'); s.rect(x + (d + 1) * k, y - 17 * k, Math.max(1, k), Math.max(1, k), '#38343f'); }
      s.rect(x - 6 * k, y - 22 * k, 3 * k, 4 * k, dark);
    },
    trunk: (s, x, y, k) => { shadow(s, x + 3, y, 22 * k); for (let j = 0; j < y; j += 1) { const at = x + Math.sin(j / 30) * 3; s.rect(at - 11, j, 22, 1, '#8c5434'); s.rect(at - 11, j, 5, 1, '#b87848'); s.rect(at + 6, j, 5, 1, '#5c3424'); if (j % 34 < 4) s.rect(at - 12, j, 24, 1, j % 34 ? '#4c4654' : '#a0aaba'); } s.rect(x - 22, y - 3, 44, 5, '#5c3424'); s.rect(x - 22, y - 3, 44, 1, '#b87848'); },
    kiln: (s, x, y, k, n) => { things.home(s, x, y, k, n, 'brown', 'hip', 'wood'); s.rect(x + 18 * k, y - 78 * k, 9 * k, 30 * k, '#8c847e'); for (let i = 0; i < 7; i += 1) blob(s, x + (24 + i * 3) * k, y - (82 + i * 6) * k, (4 + i) * k, ['#f4f6fa', '#dce2ea', '#b8c0cc', '#b8c0cc'], i); for (let i = 0; i < 5; i += 1) s.rect(x - (44 - i * 4) * k, y - (i % 2 ? 9 : 4) * k, 9 * k, 4 * k, i % 2 ? '#d8a870' : '#a87444'); },
    ferry: (s, x, y, k) => { const w = 88 * k; for (const d of [-0.58, 0.5]) for (const j of [6, 26]) s.rect(x + d * w, y - j * k, w * 0.09, 8 * k, '#d84c40'); box(s, x, y, w, 24 * k, WALL.steel); slope(s, x, y - 20 * k, 40 * k, w * 0.94, w * 1.02, ROOF.red, 12); s.rect(x - w * 0.2, y - 14 * k, w * 0.12, 5 * k, '#28407c'); for (let j = 0; j < 7 * k; j += 1) s.rect(x - 6 * k + j * 0.9, y - 14 * k + j, 12 * k - j * 1.8, 1, '#e8503c'); s.rect(x - w * 0.55, y, w * 1.1, 1, '#ffffff'); },
    sail: (s, x, y, k) => { for (let j = 0; j < 11 * k; j += 1) s.rect(x - 26 * k + j, y - 11 * k + j, 52 * k - j * 2, 1, j < 2 ? '#ffffff' : '#a87444'); s.rect(x - 1, y - 64 * k, 2 * k + 1, 54 * k, '#845a34'); for (let j = 0; j < 42 * k; j += 1) { s.rect(x + 2 * k, y - 60 * k + j, j * 0.5, 1, '#ffffff'); s.rect(x - 2 * k - j * 0.36, y - 60 * k + j, j * 0.36, 1, '#dce2ea'); } },
    train: (s, x, y, k, n, w = W) => { for (let i = 10; i < w; i += 44) s.rect(x + i, y, 8, 26, '#8c96a4'); s.rect(x, y - 3, +w, 6, '#b8c0cc'); s.rect(x, y + 2, +w, 1, '#5c6474'); const at = x + w * 0.3; s.rect(at, y - 15, 92, 12, '#f4f6fa'); s.rect(at, y - 8, 92, 2, '#4884d4'); for (let j = 0; j < 12; j += 1) s.rect(at - j * 1.2, y - 15 + j, j * 1.2, 1, j < 5 ? '#46546c' : '#f4f6fa'); for (let i = 6; i < 88; i += 9) s.rect(at + i, y - 13, 6, 3, s.dark ? '#ffe08a' : '#46546c', s.dark); },
    pen: (s, x, y, k, n, w = 70, what = 'grass') => { const h = 22 * k; for (let j = 0; j < h; j += 1) s.rect(x - w / 2, y - h + j, +w, 1, what === 'pool' ? '#5cb0e6' : what === 'sand' ? '#ecd59a' : '#84d05e'); if (what === 'pool') for (let i = 0; i < 8; i += 1) s.rect(x - w * 0.42 + noise(i, n) * w * 0.74, y - h + 5 + noise(i, n + 1) * (h - 8), 6, 1, '#b8e6fa'); s.rect(x - w / 2 - 3, y - h - 5, +w + 6, 5, '#78dc94'); s.rect(x - w / 2 - 3, y - h - 1, +w + 6, 2, '#38945c'); for (const d of [-1, 1]) s.rect(x + (d * w) / 2 - (d < 0 ? 3 : 0), y - h, 3, h, '#4cb474'); for (let i = 0; i <= w; i += 7) s.rect(x - w / 2 + i, y - 7 * k, 2, 7 * k, '#f4f6fa'); s.rect(x - w / 2, y - 5 * k, +w, 1, '#b0b8c6'); },
    tank: (s, x, y, k, n, tone = 'blue') => { const c = roofOf(tone); s.rect(x - 9, y - 34 * k, 18, 34 * k, c[1]); s.rect(x - 9, y - 34 * k, 5, 34 * k, c[0]); s.rect(x - 11, y - 36 * k, 22, 4, '#dce2ea'); s.rect(x - 11, y - 4, 22, 4, '#6c7688'); },
    screen: (s, x, y) => { s.rect(x - 26, y - 34, 52, 34, '#46546c'); s.rect(x - 23, y - 31, 46, 28, '#2c5c7c'); for (let i = 0; i < 5; i += 1) s.rect(x - 19, y - 27 + i * 5, 10 + noise(i, x) * 26, 2, ['#6cf4c0', '#8cd0f0'][i % 2], true); },
    logo: (s, x, y) => { s.rect(x - 12, y - 9, 24, 4, '#f8d838'); s.rect(x - 12, y - 9, 5, 15, '#f8d838'); s.rect(x - 12, y + 3, 24, 4, '#f8d838'); s.rect(x + 7, y - 2, 5, 9, '#f8d838'); s.rect(x, y - 2, 12, 3, '#f8d838'); },
    stump: (s, x, y, k, n, h = 60, tone = 'sand') => { // a broken column
      const c = ROCK[tone] || ROCK.sand; shadow(s, x + 2, y, 13 * k); for (let i = Math.round(-14 * k); i < 14 * k; i += 1) { const up = (h - noise(i >> 1, n) * 16 - (i > 0 ? 8 : 0)) * k; s.rect(x + i, y - up, 1, up, i % 4 === 0 ? c[2] : i < -4 * k ? c[0] : i > 8 * k ? c[2] : c[1]); } s.rect(x - 19 * k, y - 8 * k, 38 * k, 8 * k, c[1]); s.rect(x - 19 * k, y - 8 * k, 38 * k, 1, c[0]); s.rect(x - 19 * k, y - 1, 38 * k, 1, c[3]); },
    // What the fire left: a hole in the floor, charred beams.
    slabhole: (s, x, y, k, n, w = 50) => { for (let j = -14; j < 14; j += 1) { const half = Math.sqrt(1 - (j / 14) ** 2) * w + noise(j, n) * 7; s.rect(x - half, y + j, half * 2, 1, j < -8 ? '#3c302c' : '#1b1722'); } },
    beam: (s, x, y, k, n) => { for (let i = 0; i < 44 * k; i += 1) { s.rect(x - 22 * k + i, y - i * 0.35, 1, 7 * k, noise(i >> 1, n) > 0.6 ? '#5c4030' : '#30241f'); s.rect(x - 22 * k + i, y - i * 0.35, 1, 1, '#8c6448'); } },
    slab: (s, x, y, k, n, w = 40) => { // ground that floats
      for (let i = Math.round(-w); i < w; i += 1) { const edge = Math.sqrt(1 - (i / w) ** 2); const h = 3 + edge * 7; s.rect(x + i, y - h, 1, h * 1.5, noise((x + i) >> 3, n) > 0.5 ? '#a8586c' : '#985064'); s.rect(x + i, y - h, 1, 1, '#d88c98'); const drop = edge * w * 0.4 + noise(i >> 2, n) * w * 0.35; s.rect(x + i, y + h * 0.5, 1, drop, i % 5 ? '#3c2440' : '#50304c'); } },
    thorn: (s, x, y, k, n) => { for (let j = 0; j < 40 * k; j += 1) { s.rect(x + Math.sin(j / 7) * 3, y - j, 3, 1, '#1c3c44'); if (j % 7 === 0) for (const d of [-1, 1]) for (let i = 0; i < 9 * k; i += 1) s.rect(x + d * i, y - j - i * 0.8, 2, 1, '#2c5c5c'); } },
    moon: (s, x = 200, y = 24, k, n, kind = 'full') => { blob(s, x, y, 11, ['#fffbe0', '#fff2b0', '#f4e08c', '#fff2b0'], 1, true); if (kind === 'new') blob(s, x + 4, y - 2, 10, ['#38346c', '#38346c', '#38346c', '#38346c'], 1, true); },
    dots6: (s, x, y) => { s.rect(x - 34, y - 18, 68, 36, '#8c847e'); s.rect(x - 31, y - 15, 62, 30, '#c8c4bc'); for (let c = 0; c < 5; c += 1) for (let i = 0; i < 6; i += 1) if (noise(c * 7 + i, 5) > 0.42) blob(s, x - 25 + c * 12 + (i % 2) * 4, y - 9 + (i >> 1) * 8, 1.8, ['#5c5668', '#5c5668', '#46424f', '#46424f'], 1); },
  };
  const FOOT = { banner: [60, 96], screen: [128, 74], logo: [128, 120], moon: [200, 24], dots6: [128, 60] };
  return Object.fromEntries(Object.entries(things).map(([name, draw]) => [name, (s, n, x = FOOT[name]?.[0] ?? 128, y = FOOT[name]?.[1] ?? 112, ...rest) => draw(s, +x, +y, near(+y), n, ...rest)]));
}
/** Words that hang on a wall or in the sky: they have no foot on the ground. */
export const HANGING = ['banner', 'screen', 'logo', 'moon', 'dots6'];
/** Words that may stand in the water. */
export const WADING = ['slabhole', 'ferry', 'sail', 'train', 'solar', 'drawbridge', 'slab', 'thorn', ...HANGING];
