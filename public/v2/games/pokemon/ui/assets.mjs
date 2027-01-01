import { readJson, regionOf } from '../engine/region.mjs';

/**
 * Where the pictures come from: on the live site a CDN of their own (Cloudflare Pages; `deploy.sh game` brings it up to date before a
 * release), everywhere else the `assets/` folder beside the code. No other file may name either place: `assetUrl`, and `loadImage` for a canvas.
 */
const LIVE_HOSTS = new Set(['f-flash.web.app', 'f-flash.firebaseapp.com', 'daily-cards-8fe0b.web.app', 'daily-cards-8fe0b.firebaseapp.com']);
export const CDN_ASSETS_BASE = 'https://flash-game-assets.pages.dev/assets/';
export const LOCAL_ASSETS_BASE = new URL('../assets/', import.meta.url).href;
export const assetsBaseFor = (hostname) => (LIVE_HOSTS.has(hostname) ? CDN_ASSETS_BASE : LOCAL_ASSETS_BASE);
const ASSETS_BASE = assetsBaseFor(globalThis.location?.hostname);

const BALL_SPRITE_MAP = {
  'poke-ball': 'ui/ball_throws/poke_ball.png',
  'great-ball': 'ui/ball_throws/great_ball.png',
  'ultra-ball': 'ui/ball_throws/ultra_ball.png',
  'master-ball': 'ui/ball_throws/master_ball.png',
  'premier-ball': 'ui/ball_throws/premier_ball.png',
  'net-ball': 'ui/ball_throws/net_ball.png',
  'dive-ball': 'ui/ball_throws/dive_ball.png',
  'nest-ball': 'ui/ball_throws/nest_ball.png',
  'repeat-ball': 'ui/ball_throws/repeat_ball.png',
  'timer-ball': 'ui/ball_throws/timer_ball.png',
  'luxury-ball': 'ui/ball_throws/luxury_ball.png',
  'heal-ball': 'ui/ball_throws/heal_ball.png',
  'dusk-ball': 'ui/ball_throws/dusk_ball.png',
  'quick-ball': 'ui/ball_throws/quick_ball.png',
  'level-ball': 'ui/ball_throws/level_ball.png',
  'lure-ball': 'ui/ball_throws/lure_ball.png',
  'moon-ball': 'ui/ball_throws/moon_ball.png',
  'friend-ball': 'ui/ball_throws/friend_ball.png',
  'love-ball': 'ui/ball_throws/love_ball.png',
  'fast-ball': 'ui/ball_throws/fast_ball.png',
  'heavy-ball': 'ui/ball_throws/heavy_ball.png',
  'sport-ball': 'ui/ball_throws/sport_ball.png',
};

export const TYPE_COLORS = {
  normal: '#8a897e',
  fire: '#c86043',
  water: '#4f7fb8',
  electric: '#a88720',
  grass: '#5a9456',
  ice: '#4e8f97',
  fighting: '#a84b44',
  poison: '#8c568e',
  ground: '#b08b55',
  flying: '#7383b8',
  psychic: '#be5b7d',
  bug: '#81913f',
  rock: '#99875e',
  ghost: '#6b5a8e',
  dragon: '#5e5fb0',
  dark: '#625750',
  steel: '#76828e',
  fairy: '#bf7996',
};

export const STATUS_LABELS = {
  par: '마비',
  brn: '화상',
  psn: '독',
  tox: '맹독',
  slp: '잠듦',
  frz: '얼음',
  fnt: '기절',
};

export function assetUrl(rel) {
  if (!rel) return '';
  const str = String(rel);
  if (/^(https?:|data:|blob:)/.test(str)) return str;
  const clean = str.replace(/^\.?\//, '');
  return ASSETS_BASE + clean;
}

/** A picture to be drawn on a canvas: asked for with CORS, or the canvas could not be read once it comes from the CDN. */
export const loadImage = (src) => Object.assign(new Image(), { crossOrigin: 'anonymous', src }); // in this order

// Bundled front/back pairs. Form filenames use underscores instead of dex key hyphens.
const SHINY_SPRITE_KEYS = new Set(`
  castform_rainy castform_snowy castform_sunny cherrim_sunny wormadam_sandy wormadam_trash rotom_fan rotom_frost rotom_heat rotom_mow rotom_wash shaymin_sky
  1 2 3 3_female 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 25 26 27 28 29 30 31 32 33 34 35 36 37 38 39
  40 41 42 43 44 45 46 47 48 49 50 51 52 53 54 55 56 57 58 59
  60 61 62 63 64 65 66 67 68 69 70 71 72 73 74 75 76 77
  78 79 80 81 82 83 84 85 86 87 88 89 90 91 92 93 94 95
  96 97 98 99 100 101 102 103 104 105 106 107 108 109 110 111 112 113
  114 115 116 117 118 119 120 121 122 123 124 125 126 127 128 129 130 131
  132 133 134 135 136 137 138 139 140 141 142 143 144 145 146 147 148 149 150 151
  152 153 154 154_female 155 156 157 158 159 160 161 162 163 164 165 166 167 168
  169 170 171 172 173 174 175 176 177 178 179 180 181 182 183 184 185 186
  187 188 189 190 191 192 193 194 195 196 197 198 199 200 201 202 203 204 205 206
  207 208 209 210 211 212 213 214 215 216 217 218 219 220 221 222 223 224 225 226 227
  228 229 230 231 232 233 234 235 236 237 238 239 240 241 242 243 244 245 246 247 248 249 250 251
  261 262 263 264 265 266 267 268 269 270 271 272 273 274 275 276 277 278 279 280 281 282 283 284
  285 286 287 288 289 290 291 292 293 294 295 296 297 298 299 300 301 302 303 304
  305 306 307 308 309 310 311 312 313 314 315 316 317 318 319 320 321 322
  323 324 325 326 327 328 329 330 331 332 333 334 335 336 337 338 339 340 341 342 343 344 345 346 347 348 349 350 351
  352 353 354 355 356 357 358 359 360 361 362 363 364 365 369 370 371 372
  373 374 375 376 377 378 379 387 388 389 390 391 392 393 394 395 396 397 398 399 400
  401 402 403 404 405 406 407 408 409 410 411 412 413 414 415 416 417 418
  419 420 421 422 423 424 425 426 427 428 429 430 431 432 433 434 435 436
  437 438 439 440 441 442 443 444 445 446 447 448 449 450 451 452 453 454
  455 456 457 458 459 460 461 462 463 464 465 466 467 468 469 470 471 472
  473 474 475 476 477 478 479 480 481 482 483 484 485 486 487 487_origin 488 489
  490 491 492 493
  252 253 254 255 256 257 258 259 260 366 367 368 380 381 382 383 384 385 386
  3_mega 6_mega_x 6_mega_y 9_mega 15_mega 18_mega 65_mega 80_mega 94_mega 115_mega 127_mega 130_mega
  142_mega 150_mega_x 150_mega_y 181_mega 208_mega 212_mega 214_mega 229_mega 248_mega 254_mega 257_mega 260_mega
  282_mega 302_mega 303_mega 306_mega 308_mega 310_mega 319_mega 323_mega 334_mega 354_mega 359_mega 362_mega
  373_mega 376_mega 380_mega 381_mega 382_primal 383_primal 384_mega 428_mega 445_mega 448_mega 460_mega 475_mega
  494 495 496 497 498 499 500 501 502 503 504 505 506 507 508 509 510 511 512 513 514 515 516 517
  518 519 520 521 522 523 524 525 526 527 528 529 530 531 532 533 534 535 536 537 538 539 540 541
  542 543 544 545 546 547 548 549 550 551 552 553 554 555 556 557 558 559 560 561 562 563 564 565
  566 567 568 569 570 571 572 573 574 575 576 577 578 579 580 581 582 583 584 585 586 587 588 589
  590 591 592 593 594 595 596 597 598 599 600 601 602 603 604 605 606 607 608 609 610 611 612 613
  614 615 616 617 618 619 620 621 622 623 624 625 626 627 628 629 630 631 632 633 634 635 636 637
  638 639 640 641 642 643 644 645 646 647 648 649
  550_blue 555_zen 641_therian 642_therian 645_therian 646_black 646_white 647_resolute 648_pirouette
`.trim().split(/\s+/));

function shinySpriteKey(species) {
  return String(species?.key ?? species?.dexId).replace(/^413-/, 'wormadam_').replaceAll('-', '_');
}

export function hasShinySprite(species) {
  return SHINY_SPRITE_KEYS.has(shinySpriteKey(species));
}

const looked = new WeakMap();

/** `species` with the pictures of one of its looks (`engine/looks.mjs`): only those the look has of its own change. */
export function withLook(db, species, look) {
  const own = look && db?.pokedex?.looks?.[species?.key]?.[look];
  if (!own) return species;
  let made = looked.get(species);
  if (!made) {
    made = {};
    looked.set(species, made);
  }
  if (!made[look]) {
    const key = `${shinySpriteKey(species)}_${look}`;
    const sides = [['front', 'f'], ['back', 'b'], ['box', 'x']].filter(([, letter]) => own.includes(letter)).map(([side]) => side);
    made[look] = {
      ...species,
      sprites: { ...species.sprites, ...Object.fromEntries(sides.map((side) => [side, `pokemon/${side}/${key}.png`])) },
      shinyKeys: Object.fromEntries(sides.map((side) => [side, key])),
    };
  }
  return made[look];
}

export function getPokemonSprite(species, side = 'front', shiny = false) {
  if (!species) return '';
  const validSide = side === 'back' || side === 'box' ? side : 'front';
  if (shiny === true && hasShinySprite(species)) {
    const shinySide = validSide === 'back' ? 'back' : 'front';
    return assetUrl(`pokemon/${shinySide}/${species.shinyKeys?.[shinySide] || shinySpriteKey(species)}_shiny.png`);
  }
  const local = species.sprites?.[validSide];
  if (local) return assetUrl(local);
  if (species.sprites?.sdGen5) return species.sprites.sdGen5;
  if (species.sprites?.front) return assetUrl(species.sprites.front);
  return '';
}

export function getItemIcon(item) {
  if (!item) return null;
  if (typeof item === 'object') {
    if (!item.icon) return null;
    return assetUrl(item.icon);
  }
  const str = String(item);
  if (!str) return null;
  if (/^(https?:|data:|blob:)/.test(str)) return str;
  if (str.includes('/')) return assetUrl(str);
  return assetUrl(`items/${str.endsWith('.png') ? str : `${str}.png`}`);
}

export function getBallIcon(ballSlug) {
  const rel = BALL_SPRITE_MAP[ballSlug] || BALL_SPRITE_MAP['poke-ball'];
  return assetUrl(rel);
}

/** `badge`: an entry of the region's `badges` (its own `icon`), or only its number. */
export function getBadgeIcon(badge) {
  if (badge?.icon) return assetUrl(badge.icon);
  const num = Math.trunc(Number(badge?.index ?? badge)) || 1;
  return assetUrl(`ui/badge_${Math.max(1, Math.min(regionOf().totalBadges, num))}.png`);
}

export function getTrainerSprite(rel) {
  if (!rel) return '';
  let str = String(rel);
  if (/^(https?:|data:|blob:)/.test(str)) return str;
  str = str.replace(/^\.?\//, '');
  if (!str.includes('/')) {
    str = `trainers/${str.endsWith('.png') ? str : `${str}.png`}`;
  }
  return assetUrl(str);
}

const DEFAULT_ENEMY_BASE_META = Object.freeze({
  w: 128,
  h: 64,
  centerYRatio: 0.5156,
  opaqueTopRatio: 0.2812,
  opaqueBottomRatio: 0.75,
});

let spriteMetrics = null;
let spriteMetricsPromise = null;

/**
 * Loads `data/sprite_metrics.json` once (bottom trim per sprite + enemy pad geometry).
 * Never rejects: without the file every sprite simply keeps a 0 trim.
 */
export function loadSpriteMetrics() {
  if (spriteMetricsPromise) return spriteMetricsPromise;
  spriteMetricsPromise = (async () => {
    try {
      spriteMetrics = await readJson(new URL('../data/sprite_metrics.json', import.meta.url).href);
    } catch {
      spriteMetrics = null;
      spriteMetricsPromise = null; // allow a retry on the next mount
    }
    return spriteMetrics;
  })();
  return spriteMetricsPromise;
}

/** `https://…/assets/pokemon/front/387.png?v=1` → `pokemon/front/387.png`; `roark` → `trainers/roark.png`. */
export function normalizeAssetRel(relOrUrl) {
  if (!relOrUrl) return '';
  let str = String(relOrUrl).split(/[?#]/)[0];
  const base = [CDN_ASSETS_BASE, LOCAL_ASSETS_BASE].find((b) => str.startsWith(b));
  if (base) str = str.slice(base.length);
  else {
    const at = str.lastIndexOf('/assets/');
    if (at >= 0) str = str.slice(at + '/assets/'.length);
  }
  str = str.replace(/^\.?\//, '');
  if (!str.includes('/')) str = `trainers/${str}`;
  if (!/\.[a-z0-9]+$/i.test(str)) str += '.png';
  return str;
}

/** Transparent rows under the lowest opaque pixel, as a share of the sprite height (0 when unknown). */
export function getSpriteBottomTrim(relPathOrUrl) {
  const table = spriteMetrics?.bottomTrim;
  if (!table) return 0;
  const key = normalizeAssetRel(relPathOrUrl);
  let val = table[key];
  if (val === undefined) val = table[key.replace(/_shiny(\.[a-z0-9]+)$/i, '$1')];
  const num = Number(val);
  return Number.isFinite(num) ? Math.max(0, Math.min(1, num)) : 0;
}

/** Transparent rows above the highest opaque pixel, as a share of the sprite height. Known for the pictures larger than the stage was made for. */
export function getSpriteTopTrim(relPathOrUrl) {
  const key = normalizeAssetRel(relPathOrUrl);
  const table = spriteMetrics?.topTrim;
  const num = Number(table?.[key] ?? table?.[key.replace(/_shiny(\.[a-z0-9]+)$/i, '$1')]);
  return Number.isFinite(num) ? Math.max(0, Math.min(1, num)) : 0;
}

/** Is the picture one of 96 pixels (the fifth generation, Mega Evolution)? Every front one of them has its `topTrim`, and a back one is as large as its front. */
export function isLargeSprite(relPathOrUrl) {
  const key = normalizeAssetRel(relPathOrUrl).replace('pokemon/back/', 'pokemon/front/');
  const table = spriteMetrics?.topTrim || {};
  return key in table || key.replace(/_shiny(\.[a-z0-9]+)$/i, '$1') in table;
}

/**
 * Pt-original float/shadow pose of a sprite: `{ bottomTrim, addlY, floatLift, shadow, shadowX }`.
 * Trainers/unknown → no shadow; front sprites missing from the `pose` map → small shadow, no lift.
 */
export function getSpritePose(relPathOrUrl) {
  const bottomTrim = getSpriteBottomTrim(relPathOrUrl);
  const key = normalizeAssetRel(relPathOrUrl);
  if (!key.startsWith('pokemon/front/')) return { bottomTrim, addlY: 0, floatLift: 0, shadow: 'none', shadowX: 0 };
  const table = spriteMetrics?.pose;
  const hit = table?.[key] || table?.[key.replace(/_shiny(\.[a-z0-9]+)$/i, '$1')];
  if (!hit) return { bottomTrim, addlY: 0, floatLift: 0, shadow: 'small', shadowX: 0 };
  const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const shadow = ['none', 'small', 'medium', 'large'].includes(hit.shadow) ? hit.shadow : 'small';
  return { bottomTrim, addlY: num(hit.addlY), floatLift: num(hit.floatLift), shadow, shadowX: num(hit.shadowX) };
}

/** Geometry of an enemy pad PNG: `{ w, h, centerYRatio, opaqueTopRatio, opaqueBottomRatio, empty? }`. */
export function getEnemyBaseMeta(relPathOrUrl) {
  const key = normalizeAssetRel(relPathOrUrl);
  // The evening and night pads are the day pad in another light.
  const table = spriteMetrics?._meta?.enemyBase;
  const meta = table?.[key] || table?.[key.replace(/_(evening|night)\.png$/, '_day.png')];
  return meta ? { ...DEFAULT_ENEMY_BASE_META, ...meta } : { ...DEFAULT_ENEMY_BASE_META };
}

function appendChildSafe(parent, child) {
  if (child === null || child === undefined || child === false) return;
  if (Array.isArray(child)) {
    for (const item of child) appendChildSafe(parent, item);
    return;
  }
  if (child instanceof Node) {
    parent.appendChild(child);
    return;
  }
  parent.appendChild(document.createTextNode(glueDots(child)));
}

/** `가 · 나`: the dot never starts a line, and a price (`· 1 P`) never stands alone on the next one. */
export const glueDots = (text) => String(text).replace(/ · (\d+) P(?![A-Za-z])/g, '\u00a0·\u00a0$1\u00a0P').replace(/ · /g, '\u00a0· ');

export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  if (attrs && typeof attrs === 'object') {
    for (const [key, val] of Object.entries(attrs)) {
      if (val === null || val === undefined || val === false) continue;
      if (key === 'class' || key === 'className') {
        node.className = String(val);
      } else if (key === 'style') {
        if (typeof val === 'string') {
          node.style.cssText = val;
        } else if (typeof val === 'object') {
          for (const [prop, styleVal] of Object.entries(val)) {
            if (styleVal === null || styleVal === undefined) continue;
            if (prop.startsWith('--')) node.style.setProperty(prop, String(styleVal));
            else node.style[prop] = String(styleVal);
          }
        }
      } else if (key === 'dataset' && typeof val === 'object') {
        for (const [dk, dv] of Object.entries(val)) {
          if (dv === null || dv === undefined) continue;
          node.dataset[dk] = String(dv);
        }
      } else if (key === 'text') {
        node.textContent = glueDots(val);
      } else if (key.startsWith('on') && typeof val === 'function') {
        node.addEventListener(key.slice(2).toLowerCase(), val);
      } else if (
        key === 'disabled' ||
        key === 'hidden' ||
        key === 'checked' ||
        key === 'selected' ||
        key === 'readOnly'
      ) {
        if (val) node[key] = true;
      } else {
        node.setAttribute(key, val === true ? '' : String(val));
      }
    }
  }
  appendChildSafe(node, children);
  return node;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
/** The small padlock of a closed way, a gym and the town map. It fills the box around it and takes the text colour. */
export function createLockSvg(className = '') {
  const shape = (tag, attrs) => {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    return node;
  };
  const svg = shape('svg', { viewBox: '0 0 12 12', 'aria-hidden': 'true', focusable: 'false' });
  if (className) svg.setAttribute('class', className);
  svg.append(
    shape('path', { d: 'M3.6 5.4V3.9a2.4 2.4 0 0 1 4.8 0v1.5', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.3' }),
    shape('rect', { x: '2.3', y: '5.3', width: '7.4', height: '5.2', rx: '1.2', fill: 'currentColor' }),
  );
  return svg;
}
