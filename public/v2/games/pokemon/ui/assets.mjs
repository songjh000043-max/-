const ASSETS_BASE = new URL('../assets/', import.meta.url).href;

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

export const TYPE_LABELS = {
  normal: '노말',
  fire: '불꽃',
  water: '물',
  electric: '전기',
  grass: '풀',
  ice: '얼음',
  fighting: '격투',
  poison: '독',
  ground: '땅',
  flying: '비행',
  psychic: '에스퍼',
  bug: '벌레',
  rock: '바위',
  ghost: '고스트',
  dragon: '드래곤',
  dark: '악',
  steel: '강철',
  fairy: '페어리',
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

/** Only species with a bundled shiny sprite; every other shiny keeps its normal sprite (+ a ★ badge). */
const SHINY_SPRITE_KEYS = new Set(['493']);

export function hasShinySprite(species) {
  if (!species) return false;
  return SHINY_SPRITE_KEYS.has(String(species.key)) || SHINY_SPRITE_KEYS.has(String(species.dexId));
}

export function getPokemonSprite(species, side = 'front', shiny = false) {
  if (!species) return '';
  const validSide = side === 'back' || side === 'box' ? side : 'front';
  if (shiny === true && hasShinySprite(species)) {
    const key = SHINY_SPRITE_KEYS.has(String(species.key)) ? String(species.key) : String(species.dexId);
    return assetUrl(`pokemon/${validSide === 'back' ? 'back' : 'front'}/${key}_shiny.png`);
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

export function getBadgeIcon(index) {
  const num = Number(index);
  const clamped = Number.isFinite(num) ? Math.max(1, Math.min(8, Math.trunc(num))) : 1;
  return assetUrl(`ui/badge_${clamped}.png`);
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
  parent.appendChild(document.createTextNode(String(child)));
}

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
        node.textContent = String(val);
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
