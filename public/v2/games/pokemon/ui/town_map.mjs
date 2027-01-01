// Town map of the region (Fly) — DS-style map with city/town marker overlays.
// Picture, crop and geometry come from data/<region>_map_info.json (`loadMapInfo`).
// Pure DOM (textContent only); the map itself is styled in style.css, what stands around it in pt_windows_style.mjs.

import { costTag } from '../engine/points.mjs';
import { assetOf, configOf, loadMapInfo, pageOf, playerArt, regionOf, textOf } from '../engine/region.mjs';
import { assetUrl, createLockSvg } from './assets.mjs';
import { scrollChildIntoView } from './menu_kit.mjs';
import { ptTabs } from './pt_fac.mjs';
import { fallbackFlyKey } from './pt_fly.mjs';


const KIND_KO = {
  route: '도로',
  lake: '호수',
  mountain: '산',
  forest: '숲',
  facility: '시설',
  cave: '동굴',
  island: '섬',
  marsh: '습지',
};
const COLOR_KO = { red: '도시', blue: '마을', green: '명소' };

/** Maps already read, by region id: a scene drawn again has its marker in the same frame. */
const maps = new Map();

/** Town map of the region of `db` (without `db`: of the one being played). A failed load is tried again the next time. */
export async function loadTownMap(db = null) {
  const { id } = regionOf(db);
  const info = await loadMapInfo(id);
  maps.set(id, info);
  if (db) db.mapInfo ??= info;
  return info;
}

/** The same one if it is there already, or null while it is still loading. */
export const getTownMap = (db = null) => db?.mapInfo || maps.get(regionOf(db).id) || null;
// The name the browser specs ask for.
export { getTownMap as getSinnohMapInfo };

/** The sea around the picture (`seaColor` of the map info), as `--pk-sea` of `node`; without one style.css has its own blue. */
export function paintSea(node, info) {
  if (info?.seaColor) node.style.setProperty('--pk-sea', info.seaColor);
  else node.style.removeProperty('--pk-sea');
}

/** Shows the window `image.view` of the map picture in `frame`; `canvas` keeps the coordinates of the whole picture. */
export function cropTownMap(frame, canvas, { width, height, view }) {
  const [vx, vy, vw, vh] = view || [0, 0, width, height];
  frame.style.aspectRatio = `${vw} / ${vh}`;
  Object.assign(canvas.style, { width: pct(width, vw), height: pct(height, vh), left: pct(-vx, vw), top: pct(-vy, vh) });
}

function h(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

const pct = (v, total) => `${((v / total) * 100).toFixed(4)}%`;

function bboxOf(rects) {
  const x0 = Math.min(...rects.map((r) => r[0]));
  const y0 = Math.min(...rects.map((r) => r[1]));
  const x1 = Math.max(...rects.map((r) => r[0] + r[2]));
  const y1 = Math.max(...rects.map((r) => r[1] + r[3]));
  return [x0, y0, x1 - x0, y1 - y0];
}

/** Centre of the entry's area: its single rect, or the piece nearest the middle of a bent road. */
function centerOf(entry) {
  const bb = bboxOf(entry.rects);
  const cx = bb[0] + bb[2] / 2;
  const cy = bb[1] + bb[3] / 2;
  let best = null;
  let bestD = Infinity;
  for (const r of entry.rects) {
    const rx = r[0] + r[2] / 2;
    const ry = r[1] + r[3] / 2;
    const d = (rx - cx) ** 2 + (ry - cy) ** 2;
    if (d < bestD) {
      bestD = d;
      best = [rx, ry];
    }
  }
  return best || [cx, cy];
}

const inside = ([x, y, w, ht], r) => x >= r[0] && y >= r[1] && x + w <= r[0] + r[2] && y + ht <= r[1] + r[3];
/** The town whose marker lies right over a terrain entry (a tower inside its city), or null. */
const coverOf = (info, entry) => (entry.flyable ? null : info.places.find((p) => p.rects.some((r) => entry.rects.every((e) => inside(e, r)))) || null);

/**
 * Where map id `id` (a town or a terrain entry) sits on the whole map image, in % of the image:
 * `{ id, nameKo, flyable, box: { left, top, width, height }, center: { left, top }, headWidth }`, or null.
 * `box` is the marker with its 1px rim (towns), `headWidth` a 16px head. Used by the town scene on the stage.
 * On a map of several pages all of it belongs to the page of `id`, whose picture comes along (`image`).
 */
export function locateOnMap(info, id) {
  const key = String(id || '');
  if (!info || !key) return null;
  const entry = info.places.find((e) => e.id === key) || info.terrain.find((e) => e.id === key)
    || info.places.find((e) => e.flyId === key);
  if (!entry) return null;
  const { image } = pageOf(info, key);
  const { width, height } = image;
  const pad = entry.flyable ? 1 : 0;
  const bb = bboxOf(entry.rects);
  const [x, y] = centerOf(entry);
  return {
    ...(info.pages ? { image } : {}),
    id: entry.id,
    nameKo: entry.nameKo || '',
    flyable: entry.flyable,
    box: {
      left: pct(bb[0] - pad, width),
      top: pct(bb[1] - pad, height),
      width: pct(bb[2] + pad * 2, width),
      height: pct(bb[3] + pad * 2, height),
    },
    center: { left: pct(x, width), top: pct(y, height) },
    headWidth: pct(16, width),
  };
}

/** Places on the page of `hereId` that can be flown to and are not in `visited` (a Set of fly ids). */
export function unseenOnMap(info, visited, hereId = '') {
  return pageOf(info, hereId).places.filter((e) => e.flyable && !visited.has(e.flyId) && e.id !== hereId);
}

/**
 * The places nobody has been to yet, grey: `show(image, places)` lays a colourless copy of the map picture over it, cut to their markers.
 * One picture that stands still. (A `backdrop-filter` on every marker is worked out anew for each frame of anything that moves on the page.)
 */
export function createUnseen() {
  const img = document.createElement('img');
  img.alt = '';
  img.draggable = false;
  const node = h('div', 'pk-map-unseen');
  node.setAttribute('aria-hidden', 'true');
  node.append(img);
  return {
    node,
    show(image, places) {
      node.hidden = !places.length;
      node.dataset.pkUnseen = places.map((e) => e.id).join(' ');
      if (!places.length) return;
      const src = assetUrl(image.src);
      if (img.src !== src) img.src = src;
      // One pixel over the edge: a cell of the map seldom ends on a whole pixel, and a red line stayed. Back to 0 0 after each: one shape of many.
      const at = (v, total, px) => `calc(${pct(v, total)} ${px} 1px)`;
      const corners = places.flatMap((e) => e.rects).map(([x, y, w, ht]) => {
        const [l, r] = [at(x, image.width, '-'), at(x + w, image.width, '+')];
        const [t, b] = [at(y, image.height, '-'), at(y + ht, image.height, '+')];
        return `0 0, ${l} ${t}, ${r} ${t}, ${r} ${b}, ${l} ${b}, ${l} ${t}`;
      });
      node.style.clipPath = `polygon(${corners.join(', ')}, 0 0)`;
    },
  };
}

const MARK_GAP = 19; // two 16px marks with their 1.5px rims, side by side

/**
 * How far a mark at `at` has to step aside, `[dx, dy]` in px: every one of `others` at least 19px away, off the box `head`
 * (`{ left, top, right, bottom }` or null) and inside `size` (`[width, height]`). The nearest free place up to 28px away, the right side
 * first; `[0, 0]` when nothing is in the way or no place is free.
 */
export function stepAside(at, others, head, size) {
  const clear = (x, y) => others.every(([ox, oy]) => Math.hypot(ox - x, oy - y) >= MARK_GAP);
  if (clear(...at)) return [0, 0];
  const half = MARK_GAP / 2;
  const offHead = (x, y) => !head || x + half <= head.left || x - half >= head.right || y + half <= head.top || y - half >= head.bottom;
  for (let r = 2; r <= 28; r += 2) {
    for (let i = 0; i < 16; i += 1) {
      const [dx, dy] = [Math.cos, Math.sin].map((f) => Math.round(r * f((i * Math.PI) / 8) * 100) / 100);
      const [x, y] = [at[0] + dx, at[1] + dy];
      if (x >= 9 && y >= 9 && x <= size[0] - 9 && y <= size[1] - 9 && clear(x, y) && offHead(x, y)) return [dx, dy];
    }
  }
  return [0, 0];
}

/** Small copy of a town marker. */
function swatch(color) {
  const node = h('span', `pk-tmap-swatch is-${color}`);
  node.setAttribute('aria-hidden', 'true');
  return node;
}

/**
 * Pages of a town map that have a tab: those without a `gate`, those whose gate is open (`isOpen(gate)`), and those the player
 * has been to (`visited` = fly ids, `hereId` = where they stand). Pages behind the same gate open together. A map of one picture has none.
 */
export function openPages(info, { visited = new Set(), hereId = '', isOpen = null } = {}) {
  const pages = info?.pages || [];
  const reached = (page) => page.places.some((e) => visited.has(e.flyId))
    || Boolean(hereId) && [...page.places, ...page.terrain].some((e) => e.id === hereId || e.flyId === hereId);
  return pages.filter((page) => !page.gate || isOpen?.(page.gate) === true || pages.some((other) => other.gate === page.gate && reached(other)));
}

const headLine = (...parts) => {
  const bar = h('div', 'pk-win-bar');
  bar.append(...parts);
  return bar;
};

function lockIcon(className = 'pk-tmap-lock-ico') {
  const span = h('span', className);
  span.setAttribute('aria-hidden', 'true');
  span.append(createLockSvg());
  return span;
}

/**
 * Build the map view.
 * @param {object} opts
 * @param {object} opts.db             the region whose map it is
 * @param {Set<string>} opts.visited   fly ids the player has reached
 * @param {string} opts.currentId      fly id of the current location ('' when unknown)
 * @param {string} [opts.currentMapId] map id of where the player stands — a town or a terrain entry
 *                                     (road, lake, mountain…); draws the player's head there
 * @param {'male'|'female'} [opts.playerGender]
 * @param {boolean} opts.flyUnlocked   HM Fly unlocked
 * @param {number} [opts.flyCost]      study points of a flight, told on its button
 * @param {boolean} [opts.devMode]     allow every map marker, including terrain
 * @param {(flyId: string) => void} [opts.onFly]
 * @param {Array} [opts.leads]         post-game leads (`getLegendLeads`): `?` marks and the rumour list
 * @param {string} [opts.currentStageId]
 * @param {(gate: string) => boolean} [opts.pageOpen] is the `gate` of a page of the map open? (`regionRule`) Pages the player has been to are open anyway.
 * @param {(mapId: string, flyThere: (() => void) | null) => void} [opts.onLead]
 * @param {{ node: HTMLElement, finds: () => Map<string, { ko: string }>, onTurn: (() => void) | null } | null} [opts.seasons] the row of the seasons
 *                                     (ui/seasons.mjs) where a region has them, and the places with something only this season has
 * @param {() => void} [opts.onInfo]   the map file is there (`db.mapInfo`) and is about to be drawn
 * @returns {HTMLElement}
 */
export function createTownMapView({
  db,
  visited,
  currentId = '',
  currentMapId = '',
  playerGender = 'male',
  flyUnlocked = false,
  flyCost = 0,
  devMode = false,
  onFly,
  leads = [],
  swarm = null,
  currentStageId = '',
  onLead,
  pageOpen = null,
  onInfo = null,
  seasons = null,
} = {}) {
  const visitedSet = visited instanceof Set ? visited : new Set(visited || []);
  const canAct = typeof onFly === 'function';

  // Rumours that wait (`region.legendsAfterStageId`) are not told one by one: a single line stands for all of them.
  const waiting = leads.some((l) => l.quiet);
  const told = leads.filter((l) => !l.quiet);
  const openLeads = new Set(told.filter((l) => l.state === 'open').map((l) => l.mapId));

  const locked = !flyUnlocked;
  const root = h('div', `pk-tmap ${locked ? 'is-fly-locked' : 'is-fly-open'}`);
  root.dataset.pkFly = locked ? 'locked' : 'open';

  // One line above the map: where 공중날기 comes from, or how to use it.
  const banner = h('div', `pk-tmap-banner ${locked ? 'is-locked' : 'is-open'}`);
  banner.setAttribute('role', 'status');
  banner.dataset.pkFlyBanner = locked ? 'locked' : 'open';
  if (locked) {
    banner.append(lockIcon('pk-tmap-banner-ico'), h('span', '', textOf(db, 'flyLockKo')));
  } else {
    // The Pokémon that carries you: the same small icon as in the party.
    const ico = h('span', 'pk-tmap-banner-ico');
    ico.setAttribute('aria-hidden', 'true');
    const bird = document.createElement('img');
    bird.src = assetUrl(`pokemon/box/${fallbackFlyKey(db)}.png`);
    bird.alt = '';
    ico.append(bird);
    banner.append(ico, h('span', '', devMode
      ? '아직 안 가 본 곳과 도로, 호수, 동굴에도 날아갈 수 있어요.'
      : openLeads.size ? '?가 있는 곳을 누르면 이야기가 시작돼요.' : '가 본 곳을 누르면 바로 날아가요.'));
  }

  const frame = h('div', `pk-tmap-frame${locked ? ' is-fly-locked' : ''}`);
  const canvas = h('div', 'pk-tmap-canvas');
  const img = document.createElement('img');
  img.className = 'pk-tmap-img pk-px';
  img.alt = `${regionOf(db).nameKo} 타운맵`;
  img.decoding = 'async';
  img.draggable = false;
  const zonesEl = h('div', 'pk-tmap-zones');
  // Player head marker: its own layer above the zones, never a tap target.
  const playerEl = h('div', 'pk-tmap-player');
  playerEl.hidden = true;
  const headImg = document.createElement('img');
  headImg.className = 'pk-tmap-player-head pk-px';
  headImg.alt = '현재 위치';
  headImg.decoding = 'async';
  headImg.draggable = false;
  const ringEl = h('span', 'pk-tmap-player-ring');
  ringEl.setAttribute('aria-hidden', 'true');
  playerEl.append(ringEl, headImg);
  const unseen = createUnseen();
  canvas.append(img, unseen.node, zonesEl, playerEl);
  frame.appendChild(canvas);
  if (locked) {
    // Corner badge on the map itself; the map stays fully visible and browsable.
    const corner = h('div', 'pk-tmap-lockbadge');
    corner.dataset.pkFlyBadge = 'locked';
    corner.append(lockIcon(), h('span', '', '공중날기 잠김'));
    frame.appendChild(corner);
  }

  const infoEl = h('div', 'pk-tmap-info pk-win-box');
  infoEl.setAttribute('aria-live', 'polite');
  const leadRows = new Map();
  const side = h('div', 'pk-tmap-side');
  side.append(infoEl);
  if (leads.length || swarm) side.append(renderLeads());
  if (!devMode) side.append(renderLegend());
  root.append(banner, frame, side);
  if (seasons) {
    root.classList.add('has-season');
    banner.after(seasons.node);
    seasons.onTurn = markSeason;
  }

  /** A dot on every place with something only this season has; its own window says what (`renderInfo`). */
  function markSeason() {
    const finds = seasons?.finds();
    for (const [entry, zone] of zoneByEntry) {
      zone.querySelector('.pk-season-dot')?.remove();
      zone.removeAttribute('aria-description');
      const found = finds?.get(entry.id);
      if (!found) continue;
      zone.setAttribute('aria-description', found.ko);
      zone.append(h('span', 'pk-season-dot'));
    }
    if (seasons) renderInfo(selected);
  }

  function renderLegend() {
    const box = h('div', 'pk-tmap-legend');
    for (const [colors, label] of [[['red', 'blue'], '가 본 곳'], [['green'], '명소'], [['locked'], '아직 안 가 본 곳']]) {
      box.append(...colors.map((c) => swatch(c)), h('span', '', label));
    }
    return box;
  }

  /** A line of the rumours: pressed, it shows its place on the map (the `?` there leads on). */
  function leadRow(className, mapId, title, text, tail = null) {
    const row = h('button', className);
    row.type = 'button';
    const words = h('span', 'pk-tmap-lead-text');
    words.append(h('strong', '', title), h('span', '', text));
    row.append(words);
    if (tail) row.append(tail);
    row.addEventListener('click', () => {
      const entryHere = () => [...zoneByEntry.keys()].find((e) => e.id === mapId);
      if (!entryHere() && tabs) {
        const page = pageOf(whole, mapId);
        if (openTabs.includes(page)) showPage(page.id);
      }
      const entry = entryHere();
      if (!entry) return;
      select(entry);
      scrollChildIntoView(root.closest('.pk-modal-body'), frame);
    });
    if (!leadRows.has(mapId)) leadRows.set(mapId, []);
    leadRows.get(mapId).push(row);
    return row;
  }

  /** `○○의 소문`: what can be followed right now first, then what still needs something. */
  function renderLeads() {
    const box = h('section', 'pk-tmap-leads pk-win-box');
    const title = textOf(db, 'rumourTitleKo');
    box.setAttribute('aria-label', title);
    box.append(headLine(h('h3', '', title)));
    if (swarm) {
      const row = leadRow('pk-tmap-lead', swarm.mapId, '오늘의 대량발생', swarm.textKo,
        swarm.here ? h('span', 'pk-tmap-lead-here', '지금 있는 곳') : null);
      row.dataset.pkSwarm = swarm.key;
      box.append(row);
    }
    const rank = { open: 0, roaming: 1, locked: 2 };
    for (const lead of [...told].sort((a, b) => rank[a.state] - rank[b.state])) {
      const row = leadRow(`pk-tmap-lead is-${lead.state}`, lead.mapId,
        lead.state === 'roaming' ? '떠도는 포켓몬' : lead.titleKo,
        lead.state === 'locked' ? lead.lockReasonKo : lead.hintKo,
        lead.state === 'locked' ? lockIcon()
          : lead.stageId === currentStageId ? h('span', 'pk-tmap-lead-here', '지금 있는 곳') : null);
      row.dataset.pkLead = lead.stageId;
      row.dataset.pkLeadState = lead.state;
      box.append(row);
    }
    if (waiting) {
      const line = h('p', 'pk-tmap-lead is-waiting', `${String(configOf(db).legendsLockKo || '').replace(/열려요$/, '')}전설의 포켓몬 소문이 들려와요`);
      line.dataset.pkLeadWaiting = '1';
      box.append(line);
    }
    return box;
  }

  function layout(image) {
    cropTownMap(frame, canvas, image);
    const src = assetUrl(image.src);
    if (img.src !== src) img.src = src;
  }

  let whole = null; // the map of the region
  let shown = null; // the page of it in the frame (a map of one picture is its own page)
  let openTabs = []; // pages with a tab
  let tabs = null;
  let selected = null;
  let standing = null; // the entry under the player's head
  let lastPointerType = 'mouse';
  let tapInProgress = false;
  let selectedBeforeTap = null;
  const zoneByEntry = new Map();

  const destinationId = (entry) => devMode ? entry.id : entry.flyId;
  const stateOf = (entry) => {
    if (devMode) return entry.id === currentId ? 'current' : 'available';
    if (!entry.flyable) return 'terrain';
    if (entry.flyId === currentId) return 'current';
    return visitedSet.has(entry.flyId) ? 'visited' : 'locked';
  };
  const canFly = (entry) => canAct && flyUnlocked && stateOf(entry) === (devMode ? 'available' : 'visited');

  function renderInfo(entry) {
    infoEl.replaceChildren();
    if (!entry) return;
    const state = stateOf(entry);

    infoEl.appendChild(headLine(
      ...(entry.flyable ? [swatch(state === 'locked' ? 'locked' : entry.color || 'red')] : []),
      h('h3', 'pk-tmap-name', entry.nameKo),
      h('span', '', entry.flyable ? (COLOR_KO[entry.color] || '도시') : (KIND_KO[entry.kind] || '지형')),
    ));

    const body = h('div', 'pk-tmap-info-in');
    const here = state === 'current' || (entry === standing && ['terrain', 'locked'].includes(state));
    body.appendChild(h('strong', `pk-tmap-state is-${here ? 'current' : state}`, here ? '지금 있는 곳' : {
      available: '날아갈 수 있는 곳',
      visited: '가 본 곳',
      locked: '아직 안 가 본 곳',
    }[state] || '걸어서 가는 곳'));
    // Places inside this town have no spot of their own to press on the map: their names lead to them, and back.
    const cover = shown && coverOf(shown, entry);
    const inner = shown?.terrain.filter((t) => coverOf(shown, t) === entry) || [];
    const names = [...entry.buildings, ...inner.map((t) => t.nameKo).filter((ko) => !entry.buildings.includes(ko)), ...(cover ? [cover.nameKo] : [])];
    if (names.length) {
      const tags = h('div', 'pk-tmap-tags');
      for (const ko of names) {
        const to = inner.find((t) => t.nameKo === ko) || (cover?.nameKo === ko ? cover : null);
        const tag = h(to ? 'button' : 'span', 'pk-tmap-tag', ko);
        if (to) {
          tag.type = 'button';
          tag.dataset.pkMapInner = to.id;
          Object.assign(tag.style, { cursor: 'pointer', color: 'inherit', fontFamily: 'inherit', borderRadius: '0', textDecoration: 'underline', textUnderlineOffset: '2px' });
          tag.addEventListener('click', () => {
            select(to);
            infoEl.querySelector('[data-pk-map-inner]')?.focus({ preventScroll: true });
          });
        }
        tags.appendChild(tag);
      }
      body.appendChild(tags);
    }
    body.appendChild(h('p', '', entry.summaryKo || ''));
    const found = seasons?.finds().get(entry.id);
    if (found) body.appendChild(h('p', 'pk-season-here', found.ko));
    infoEl.appendChild(body);

    // Nothing to press where you stand, nor where you have never been.
    if (state === 'visited' || state === 'available') {
      const ok = canFly(entry);
      const btn = h('button', `pk-pt-btn pk-tmap-fly${ok ? ' is-main' : ' is-fly-locked'}`);
      btn.type = 'button';
      btn.disabled = !ok;
      if (ok) {
        btn.textContent = `공중날기${costTag(flyCost)}`;
        btn.addEventListener('click', () => onFly(destinationId(entry)));
      } else {
        btn.dataset.pkFlyLocked = '1';
        btn.append(lockIcon(), h('span', '', '공중날기 잠김'));
      }
      body.appendChild(btn);
    }
  }

  function select(entry) {
    if (selected === entry) return;
    if (selected) zoneByEntry.get(selected)?.classList.remove('is-active');
    for (const [id, rows] of leadRows) for (const row of rows) row.classList.toggle('is-here', id === entry?.id);
    selected = entry;
    if (entry) zoneByEntry.get(entry)?.classList.add('is-active');
    renderInfo(entry);
  }

  function buildZone(entry, image) {
    const state = stateOf(entry);
    // Markers carry a 1px white rim on the map, so the DS cursor sits one pixel outside the colour.
    const pad = entry.flyable ? 1 : 0;
    const bb = bboxOf(entry.rects);
    const box = [bb[0] - pad, bb[1] - pad, bb[2] + pad * 2, bb[3] + pad * 2];
    const cover = shown && coverOf(shown, entry);

    const zone = h('button', `pk-tmap-zone is-${state}${devMode && !entry.flyable ? ' is-terrain' : ''}${entry.rects.length > 1 ? ' is-multi' : ''}`);
    zone.type = 'button';
    zone.dataset.pkMapZone = entry.id;
    zone.setAttribute('aria-label', `${entry.nameKo}${state === 'locked' ? ' (아직 안 가 봤어요)' : ''}`);
    if (state === 'locked' && !openLeads.has(entry.id)) zone.setAttribute('aria-disabled', 'true');
    zone.style.left = pct(box[0], image.width);
    zone.style.top = pct(box[1], image.height);
    zone.style.width = pct(box[2], image.width);
    zone.style.height = pct(box[3], image.height);

    for (const r of entry.rects) {
      const piece = h('span', 'pk-tmap-piece');
      piece.style.left = pct(r[0] - box[0], box[2]);
      piece.style.top = pct(r[1] - box[1], box[3]);
      piece.style.width = pct(r[2], box[2]);
      piece.style.height = pct(r[3], box[3]);
      piece.addEventListener('pointerenter', (e) => {
        if (e.pointerType === 'mouse' || !e.pointerType) select(entry);
      });
      zone.appendChild(piece);
    }
    if (entry.flyable) zone.appendChild(h('span', 'pk-tmap-cursor'));
    if (openLeads.has(entry.id)) {
      zone.setAttribute('aria-label', `${entry.nameKo} · 소문이 있는 곳`);
      const mark = h('span', 'pk-tmap-mark', '?');
      if (devMode) mark.style.pointerEvents = 'none';
      mark.setAttribute('aria-hidden', 'true');
      zone.appendChild(mark);
      // Under the marker of a town: the `?` alone comes out on top, the rest of the marker stays the town's.
      if (cover) {
        zone.style.zIndex = '2';
        for (const piece of zone.querySelectorAll('.pk-tmap-piece')) piece.style.pointerEvents = 'none';
      }
    }

    if (swarm?.mapId === entry.id && !openLeads.has(entry.id)) {
      zone.setAttribute('aria-label', `${entry.nameKo} · 대량발생`);
      const mark = h('span', 'pk-tmap-mark is-swarm', '!');
      mark.style.pointerEvents = 'none';
      mark.setAttribute('aria-hidden', 'true');
      zone.appendChild(mark);
    }

    const markTapStart = (pointerType) => {
      lastPointerType = pointerType || 'mouse';
      if (!tapInProgress) {
        selectedBeforeTap = selected;
        tapInProgress = true;
      }
    };
    const clearTap = () => {
      tapInProgress = false;
      selectedBeforeTap = null;
    };
    zone.addEventListener('touchstart', () => markTapStart('touch'), { passive: true });
    zone.addEventListener('pointerdown', (e) => markTapStart(e.pointerType || 'mouse'));
    zone.addEventListener('pointercancel', clearTap);
    zone.addEventListener('touchcancel', clearTap, { passive: true });
    zone.addEventListener('focus', () => select(entry));
    zone.addEventListener('click', (e) => {
      const isTouch = e.detail > 0 && lastPointerType === 'touch';
      const wasSelected = isTouch ? selectedBeforeTap === entry : selected === entry;
      clearTap();
      select(entry);
      if (!devMode && openLeads.has(entry.id)) {
        // A town with a rumour can still simply be flown to.
        const port = [entry, cover].find((e) => e && canFly(e));
        onLead?.(entry.id, port ? () => onFly(destinationId(port)) : null);
        return;
      }
      if (!canFly(entry)) return;
      // Touch has no hover: the first tap shows the place, the second tap flies.
      if (isTouch && !wasSelected) return;
      onFly(destinationId(entry));
    });
    zoneByEntry.set(entry, zone);
    return zone;
  }

  function placePlayer(info) {
    const id = String(currentMapId || '');
    const entry = id
      ? (info.places.find((e) => e.id === id) || info.terrain.find((e) => e.id === id)
        || info.places.find((e) => e.flyId === id))
      : null;
    standing = entry || null;
    playerEl.hidden = !entry;
    root.classList.toggle('has-player', Boolean(entry));
    if (!entry) return;
    const [x, y] = centerOf(entry);
    const gender = playerGender === 'female' ? 'female' : 'male';
    const src = assetUrl(playerArt(db, gender, 'head'));
    if (headImg.src !== src) headImg.src = src;
    playerEl.dataset.pkMapPlayer = entry.id;
    playerEl.dataset.gender = gender;
    playerEl.style.left = pct(x, info.image.width);
    playerEl.style.top = pct(y, info.image.height);
    // 16px head in map pixels, so it scales with the map like every marker.
    playerEl.style.width = pct(16, info.image.width);
    zoneByEntry.get(entry)?.classList.add('has-player');
  }

  /** Roaming Pokémon with a road of their own (`leads[].roamKey`): their small picture on it, side by side when they share one. */
  function placeRoamers(info) {
    for (const node of canvas.querySelectorAll('[data-pk-map-roam]')) node.remove();
    const running = told.filter((l) => l.roamKey && assetOf(db, `roam${l.roamKey}`));
    for (const lead of running) {
      const entry = info.terrain.find((e) => e.id === lead.mapId);
      if (!entry) continue;
      const [x, y] = centerOf(entry);
      const mates = running.filter((l) => l.mapId === lead.mapId);
      const node = document.createElement('img');
      node.className = 'pk-px';
      node.src = assetUrl(assetOf(db, `roam${lead.roamKey}`));
      node.alt = lead.hintKo;
      node.decoding = 'async';
      node.draggable = false;
      node.dataset.pkMapRoam = lead.roamKey;
      Object.assign(node.style, {
        position: 'absolute', transform: 'translate(-50%, -50%)', pointerEvents: 'none', zIndex: '2',
        width: pct(16, info.image.width), left: pct(x + (mates.indexOf(lead) - (mates.length - 1) / 2) * 12, info.image.width), top: pct(y, info.image.height),
      });
      canvas.insertBefore(node, playerEl);
    }
  }

  let swarmWatch = null;
  /** The marks keep their 16px while the map shrinks with the window: the `!` steps aside for a `?`, which is a place to press and stays. */
  function spreadSwarm() {
    const mark = zonesEl.querySelector('.pk-tmap-mark.is-swarm');
    if (!mark) return;
    if (!swarmWatch && typeof ResizeObserver === 'function') {
      swarmWatch = new ResizeObserver(spreadSwarm);
      swarmWatch.observe(frame);
    }
    mark.style.transform = '';
    if (!frame.clientWidth) return; // not on the page yet
    const map = frame.getBoundingClientRect();
    const [left, top] = [map.left + frame.clientLeft, map.top + frame.clientTop];
    const boxOf = (node) => {
      const r = node.getBoundingClientRect();
      return { left: r.left - left, top: r.top - top, right: r.right - left, bottom: r.bottom - top };
    };
    const centre = (node) => { const b = boxOf(node); return [(b.left + b.right) / 2, (b.top + b.bottom) / 2]; };
    const rumours = [...zonesEl.querySelectorAll('.pk-tmap-mark:not(.is-swarm)')].map(centre);
    const head = playerEl.hidden || standing?.id === swarm.mapId ? null : boxOf(playerEl);
    const [dx, dy] = stepAside(centre(mark), rumours, head, [frame.clientWidth, frame.clientHeight]);
    if (dx || dy) mark.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  function apply(info) {
    shown = info;
    layout(info.image);
    zonesEl.replaceChildren();
    zoneByEntry.clear();
    const area = (e) => e.rect[2] * e.rect[3];
    // Larger terrain first so small pieces (and all towns) stay on top and reachable.
    const terrain = [...info.terrain].sort((a, b) => area(b) - area(a));
    for (const e of terrain) zonesEl.appendChild(buildZone(e, info.image));
    for (const e of info.places) zonesEl.appendChild(buildZone(e, info.image));
    unseen.show(info.image, info.places.filter((e) => stateOf(e) === 'locked'));
    placePlayer(info);
    placeRoamers(info);

    const places = info.places;
    const initial = (devMode && [...places, ...info.terrain].find((p) => p.id === (currentId || currentMapId)))
      || standing
      || places.find((p) => p.flyId === currentId && p.id === p.flyId)
      || places.find((p) => p.flyId === currentId)
      || places.find((p) => visitedSet.has(p.flyId))
      || places[0]
      || null;
    selected = null;
    select(initial);
    if (seasons) markSeason();
    spreadSwarm();
  }

  const hereId = String(currentMapId || currentId || '');

  /** The first page to open is where the player stands. Tabs only where there is a page to turn to. */
  function open(info) {
    onInfo?.();
    whole = info;
    paintSea(frame, info);
    openTabs = openPages(info, { visited: visitedSet, hereId, isOpen: devMode ? () => true : pageOpen });
    const page = pageOf(info, hereId);
    if (openTabs.length > 1 && !tabs) {
      tabs = ptTabs('지도', openTabs.map((p) => [p.id, p.labelKo]), page.id, showPage, { data: 'pkMapPage' });
      // Four in a row, two by two where that gets too narrow for a finger.
      Object.assign(tabs.node.style, {
        display: 'grid', gridColumn: '1 / -1', gap: '6px', alignSelf: 'stretch',
        gridTemplateColumns: 'repeat(auto-fit, minmax(clamp(84px, (354px - 100%) * 999, 50% - 3px), 1fr))',
      });
      for (const btn of tabs.node.children) Object.assign(btn.style, { minWidth: '0', padding: '0 4px' });
      tabs.node.addEventListener('keydown', turnByKey);
      root.insertBefore(tabs.node, frame);
    }
    // A rumour of an island nobody has a ship to yet: it is told, but there is no page to show it on.
    if (info.pages) for (const [id, rows] of leadRows) if (!openTabs.includes(pageOf(info, id))) rows.forEach((row) => row.setAttribute('aria-disabled', 'true'));
    apply(page);
    markTabs();
  }

  function showPage(id) {
    const page = openTabs.find((p) => p.id === id);
    if (!page || page === shown) return;
    const body = root.closest('.pk-modal-body');
    const top = body?.scrollTop;
    tabs.set(id);
    apply(page);
    markTabs();
    if (body) body.scrollTop = top;
  }

  function turnByKey(event) {
    const buttons = [...tabs.node.children];
    const now = openTabs.indexOf(shown);
    const to = { ArrowLeft: now - 1, ArrowRight: now + 1, Home: 0, End: buttons.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    const next = (to + buttons.length) % buttons.length;
    showPage(openTabs[next].id);
    buttons[next].focus({ preventScroll: true });
  }

  /** What waits on the other pages: where the player stands, rumours to follow, an outbreak. */
  function markTabs() {
    if (!tabs) return;
    const holds = (page, id) => Boolean(id) && [...page.places, ...page.terrain].some((e) => e.id === id || e.flyId === id);
    openTabs.forEach((page, i) => {
      const btn = tabs.node.children[i];
      const marks = page === shown ? [] : [
        holds(page, hereId) && ['●', '지금 있는 곳', 'here'],
        [...openLeads].some((id) => holds(page, id)) && ['?', '소문이 있는 곳', 'lead'],
        holds(page, swarm?.mapId) && ['!', '대량발생', 'swarm'],
      ].filter(Boolean);
      btn.replaceChildren(page.labelKo, ...marks.map(([sign, , kind]) => {
        const mark = h('span', '', sign);
        mark.dataset.pkMapPageMark = kind;
        mark.setAttribute('aria-hidden', 'true');
        if (kind === 'here') mark.style.fontSize = '8px';
        return mark;
      }));
      if (marks.length) btn.setAttribute('aria-label', [page.labelKo, ...marks.map(([, ko]) => ko)].join(' · '));
      else btn.removeAttribute('aria-label');
    });
  }

  const ready = getTownMap(db);
  if (ready) {
    open(ready);
  } else {
    infoEl.appendChild(h('p', 'pk-tmap-info-in', '지도를 펼치고 있어요…'));
    loadTownMap(db).then(
      (info) => {
        if (root.isConnected || !zonesEl.childElementCount) open(info);
      },
      () => {
        infoEl.replaceChildren(h('p', 'pk-tmap-info-in', '지도를 불러오지 못했어요. 타운맵을 다시 열어 주세요.'));
      },
    );
  }

  return root;
}
