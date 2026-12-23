// Shared kit of the menu modules (menus.mjs, pt_*.mjs): styles, DOM + icon helpers, modal shell, drag & drop, stat helpers.

import { gracideaBlock } from '../engine/gifts.mjs';
import { evTotal, getLevelUpEvolutionCandidates, getUsableEvoTargets, statNature } from '../engine/pokemon.mjs';
import { withJosa } from '../engine/josa.mjs';
import { isHoldable } from '../engine/state.mjs';
import { getPokemonSprite, hasShinySprite } from './assets.mjs';
import { loadSinnohMapInfo } from './town_map.mjs';
import { PT_FLY_CSS } from './pt_fly_style.mjs';
import { PT_KIT_CSS } from './pt_kit_style.mjs';
import { PT_PARTY_CSS } from './pt_party_style.mjs';
import { PT_BAG_CSS } from './pt_bag_style.mjs';
import { PT_PC_CSS } from './pt_pc_style.mjs';
import { PT_DETAIL_CSS } from './pt_detail_style.mjs';
import { PT_DEX_CSS } from './pt_dex_style.mjs';
import { PT_CARD_CSS } from './pt_card_style.mjs';
import { PT_HUB_CSS } from './pt_hub_style.mjs';

const ASSETS_BASE = new URL('../assets/', import.meta.url).href;
const STYLE_ID = 'pk-menus-style';

export const TYPE_COLORS = {
  normal: '#8a8d82',
  fire: '#cf6736',
  water: '#4f7fc4',
  grass: '#599652',
  electric: '#c59d24',
  ice: '#5da5ad',
  fighting: '#a84f44',
  poison: '#8c5a9c',
  ground: '#b08b4f',
  flying: '#7388c4',
  psychic: '#c45b7d',
  bug: '#7c9436',
  rock: '#948356',
  ghost: '#65598a',
  dragon: '#5d59b8',
  dark: '#5d5249',
  steel: '#768594',
  fairy: '#bd759c',
};

const TYPE_KO_FALLBACK = {
  normal: '노말', fire: '불꽃', water: '물', grass: '풀', electric: '전기',
  ice: '얼음', fighting: '격투', poison: '독', ground: '땅', flying: '비행',
  psychic: '에스퍼', bug: '벌레', rock: '바위', ghost: '고스트', dragon: '드래곤',
  dark: '악', steel: '강철', fairy: '페어리',
};

export const STAT_META = [
  ['hp', 'HP'],
  ['atk', '공격'],
  ['def', '방어'],
  ['spa', '특공'],
  ['spd', '특방'],
  ['spe', '스피드'],
];

const STAT_KO = Object.fromEntries(STAT_META);

export const STATUS_META = {
  psn: { label: '독', color: '#8c5a9c' },
  tox: { label: '맹독', color: '#704182' },
  brn: { label: '화상', color: '#cf6736' },
  par: { label: '마비', color: '#c59d24' },
  slp: { label: '잠듦', color: '#757d84' },
  frz: { label: '얼음', color: '#5da5ad' },
  fnt: { label: '기절', color: '#ab4747' },
};

export const CATEGORY_KO = {
  physical: '물리',
  special: '특수',
  status: '변화',
};

const TRAINER_PATHS = {
  male_front: 'trainers/player_male_front.png',
  male_back: 'trainers/player_male_back.png',
  female_front: 'trainers/player_female_front.png',
  female_back: 'trainers/player_female_back.png',
  clerk: 'trainers/clerk.png',
  nurse: 'trainers/pokemoncenterlady.png',
  rowan: 'trainers/rowan.png',
};

const REGION_NAME_KO = {
  sinnoh: '신오지방',
  kanto: '관동지방',
  johto: '성도지방',
  hoenn: '호연지방',
  unova: '하나지방',
  kalos: '칼로스지방',
  alola: '알로라지방',
  galar: '가라르지방',
  paldea: '팔데아지방',
};

const MENU_CSS = `
.game-host[data-game="pokemon"] .pk-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 70;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 12px;
  background: rgba(16, 22, 18, 0.44);
  backdrop-filter: blur(2px);
  box-sizing: border-box;
}
.game-host[data-game="pokemon"] .pk-modal-backdrop *,
.game-host[data-game="pokemon"] .pk-modal-backdrop *::before,
.game-host[data-game="pokemon"] .pk-modal-backdrop *::after {
  box-sizing: border-box;
}
.game-host[data-game="pokemon"] .pk-modal {
  width: min(860px, 100%);
  max-height: min(88dvh, 780px);
  display: flex;
  flex-direction: column;
  background: var(--surface);
  color: var(--ink);
  border: 1px solid var(--line);
  border-radius: 16px;
  overflow: hidden;
  font-size: 14px;
  line-height: 1.45;
}
.game-host[data-game="pokemon"] .pk-modal.pk-modal-sm { width: min(500px, 100%); }
.game-host[data-game="pokemon"] .pk-modal.pk-modal-md { width: min(680px, 100%); }
.game-host[data-game="pokemon"] .pk-modal.pk-modal-lg { width: min(940px, 100%); }
.game-host[data-game="pokemon"] .pk-modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 14px 16px;
  border-bottom: 1px solid var(--line);
  background: var(--surface);
  flex: none;
}
.game-host[data-game="pokemon"] .pk-modal-title-wrap {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.game-host[data-game="pokemon"] .pk-modal-title {
  margin: 0;
  font-size: 17px;
  font-weight: 700;
  letter-spacing: -0.3px;
  color: var(--ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.game-host[data-game="pokemon"] .pk-modal-sub {
  font-size: 12px;
  color: var(--muted);
  white-space: nowrap;
}
.game-host[data-game="pokemon"] .pk-close-btn {
  width: 34px;
  height: 34px;
  padding: 0;
  flex: none;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  font-size: 20px;
  line-height: 1;
}
.game-host[data-game="pokemon"] .pk-close-btn:hover {
  background: var(--sub);
  color: var(--ink);
}
.game-host[data-game="pokemon"] .pk-modal-body {
  padding: 14px 16px 16px;
  overflow-y: auto;
  overflow-x: hidden;
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.game-host[data-game="pokemon"] .pk-modal-foot {
  padding: 12px 16px;
  border-top: 1px solid var(--line);
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  flex-wrap: wrap;
  flex: none;
  background: var(--surface);
}
.game-host[data-game="pokemon"] .pk-px {
  image-rendering: pixelated;
  image-rendering: crisp-edges;
  user-select: none;
  -webkit-user-drag: none;
}
.game-host[data-game="pokemon"] .pk-item-icon {
  object-fit: contain;
  flex: none;
  user-select: none;
}
.game-host[data-game="pokemon"] .pk-muted { color: var(--muted); }
.game-host[data-game="pokemon"] .pk-small { font-size: 12px; }
.game-host[data-game="pokemon"] .pk-xs { font-size: 11px; }
.game-host[data-game="pokemon"] .pk-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.game-host[data-game="pokemon"] .pk-row-between { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.game-host[data-game="pokemon"] .pk-stack { display: flex; flex-direction: column; gap: 8px; }
.game-host[data-game="pokemon"] .pk-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 36px;
  padding: 7px 12px;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}
.game-host[data-game="pokemon"] .pk-btn:hover:not(:disabled) { background: var(--sub); }
.game-host[data-game="pokemon"] .pk-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.game-host[data-game="pokemon"] .pk-btn-sm { min-height: 30px; padding: 4px 10px; font-size: 12px; border-radius: 8px; }
.game-host[data-game="pokemon"] .pk-btn-primary {
  background: var(--brand);
  border-color: var(--brand);
  color: #fff;
}
.game-host[data-game="pokemon"] .pk-btn-primary:hover:not(:disabled) {
  filter: brightness(1.06);
  background: var(--brand);
}
.game-host[data-game="pokemon"] .pk-btn-danger { color: var(--bad); }
.game-host[data-game="pokemon"] .pk-btn-ghost { background: var(--sub); border-color: transparent; }
.game-host[data-game="pokemon"] .pk-tabs {
  display: flex;
  gap: 6px;
  overflow-x: auto;
  padding-bottom: 2px;
  flex: none;
  scrollbar-width: thin;
}
.game-host[data-game="pokemon"] .pk-tab {
  min-height: 40px;
  padding: 5px 12px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--muted);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  flex: none;
}
.game-host[data-game="pokemon"] .pk-tab:hover { background: var(--sub); color: var(--ink); }
.game-host[data-game="pokemon"] .pk-tab.is-active {
  background: var(--ink);
  border-color: var(--ink);
  color: var(--surface);
}
.game-host[data-game="pokemon"] .pk-card {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 14px;
  padding: 12px;
}
.game-host[data-game="pokemon"] .pk-card-sub {
  background: var(--sub);
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 10px 12px;
}
.game-host[data-game="pokemon"] .pk-note {
  background: var(--sub);
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 10px 12px;
  font-size: 12px;
  color: var(--muted);
  line-height: 1.5;
}
.game-host[data-game="pokemon"] .pk-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 650;
  border: 1px solid var(--line);
  background: var(--sub);
  color: var(--ink);
  white-space: nowrap;
}
.game-host[data-game="pokemon"] .pk-pill-good {
  border-color: color-mix(in srgb, var(--good) 45%, transparent);
  background: color-mix(in srgb, var(--good) 14%, var(--surface));
  color: var(--good);
}
.game-host[data-game="pokemon"] .pk-pill-bad {
  border-color: color-mix(in srgb, var(--bad) 45%, transparent);
  background: color-mix(in srgb, var(--bad) 14%, var(--surface));
  color: var(--bad);
}
.game-host[data-game="pokemon"] .pk-type-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  color: #fff;
  letter-spacing: -0.1px;
  white-space: nowrap;
}
.game-host[data-game="pokemon"] .pk-hp-track,
.game-host[data-game="pokemon"] .pk-bar-track {
  width: 100%;
  height: 7px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--ink) 12%, transparent);
  overflow: hidden;
}
.game-host[data-game="pokemon"] .pk-hp-fill,
.game-host[data-game="pokemon"] .pk-bar-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 160ms ease;
}
.game-host[data-game="pokemon"] .pk-hp-fill.is-high { background: #3b9c65; }
.game-host[data-game="pokemon"] .pk-hp-fill.is-mid { background: #cfa12b; }
.game-host[data-game="pokemon"] .pk-hp-fill.is-low { background: #c94e4e; }
.game-host[data-game="pokemon"] .pk-exp-fill { background: #4f7fc4; }
.game-host[data-game="pokemon"] .pk-empty {
  padding: 26px 14px;
  text-align: center;
  font-size: 13px;
  color: var(--muted);
  border: 1px dashed var(--line);
  border-radius: 12px;
  background: var(--sub);
}
/* Starter Picker */
.game-host[data-game="pokemon"] .pk-gender-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.game-host[data-game="pokemon"] .pk-gender-btn {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 14px;
  border: 1px solid var(--line);
  background: var(--surface);
  cursor: pointer;
  text-align: left;
}
.game-host[data-game="pokemon"] .pk-gender-btn.is-selected {
  border-color: var(--brand);
  background: color-mix(in srgb, var(--brand) 9%, var(--surface));
}
.game-host[data-game="pokemon"] .pk-starter-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
.game-host[data-game="pokemon"] .pk-starter-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 14px 12px;
  border-radius: 14px;
  border: 1px solid var(--line);
  background: var(--surface);
  cursor: pointer;
  text-align: center;
  min-width: 0;
}
.game-host[data-game="pokemon"] .pk-starter-card:hover { background: var(--sub); }
.game-host[data-game="pokemon"] .pk-starter-card.is-selected {
  border-color: var(--brand);
  background: color-mix(in srgb, var(--brand) 9%, var(--surface));
}
.game-host[data-game="pokemon"] .pk-mini-stats {
  width: 100%;
  display: grid;
  gap: 4px;
  text-align: left;
}
.game-host[data-game="pokemon"] .pk-mini-stat-row {
  display: grid;
  grid-template-columns: 32px 1fr 26px;
  gap: 6px;
  align-items: center;
  font-size: 11px;
}
.game-host[data-game="pokemon"] .pk-input {
  width: 100%;
  min-height: 40px;
  padding: 7px 11px;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink);
  font: inherit;
}
/* Full-bleed pixel image inside a positioned frame (badge case) */
.game-host[data-game="pokemon"] .pk-map-img {
  width: 100%;
  height: 100%;
  display: block;
}
/* Bag / Shop Lists */
.game-host[data-game="pokemon"] .pk-item-list {
  display: grid;
  gap: 8px;
}
.game-host[data-game="pokemon"] .pk-item-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: var(--surface);
  min-width: 0;
}
.game-host[data-game="pokemon"] .pk-tm-list .pk-btn { min-height: 40px; padding-inline: 8px; }
.game-host[data-game="pokemon"] .pk-modal .pk-dev-check { min-height: 40px; }
.game-host[data-game="pokemon"] .pk-shop-bonus { color: var(--ink); font-weight: 600; }
.game-host[data-game="pokemon"] .pk-trade-row > .pk-item-info { word-break: keep-all; }
.game-host[data-game="pokemon"] .pk-trade-row .pk-item-actions { flex-wrap: nowrap; }
.game-host[data-game="pokemon"] .pk-trade-row .pk-trade-btn { min-width: 116px; min-height: 40px; }
.game-host[data-game="pokemon"] .pk-item-info {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.game-host[data-game="pokemon"] .pk-item-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: none;
  flex-wrap: wrap;
  justify-content: flex-end;
}
.game-host[data-game="pokemon"] .pk-qty-group {
  display: inline-flex;
  flex: none;
  border: 1px solid var(--line);
  border-radius: 8px;
  overflow: hidden;
}
.game-host[data-game="pokemon"] .pk-qty-input {
  width: 48px;
  min-width: 0;
  height: 40px;
  margin: 0;
  padding: 0 2px;
  border: 0;
  border-right: 1px solid var(--line);
  border-radius: 0;
  background: var(--surface);
  color: var(--ink);
  font: inherit;
  font-size: 16px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  text-align: center;
}
.game-host[data-game="pokemon"] .pk-qty-input:focus { outline: 2px solid var(--ink); outline-offset: -2px; }
.game-host[data-game="pokemon"] .pk-qty-btn:disabled { opacity: 0.4; cursor: default; }
.game-host[data-game="pokemon"] .pk-qty-btn {
  border: 0;
  border-right: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink);
  min-width: 40px;
  min-height: 40px;
  padding: 4px 6px;
  font-size: 13px;
  font-weight: 650;
  cursor: pointer;
  touch-action: manipulation;
}
.game-host[data-game="pokemon"] .pk-qty-btn:last-child { border-right: 0; }
.game-host[data-game="pokemon"] .pk-qty-group > .pk-qty-btn { border-radius: 0; }
@media (hover: hover) { .game-host[data-game="pokemon"] .pk-qty-btn:hover:not(:disabled) { background: var(--sub); } }
.game-host[data-game="pokemon"] .pk-target-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.game-host[data-game="pokemon"] .pk-target-card {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 10px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: var(--surface);
  cursor: pointer;
  text-align: left;
  min-width: 0;
}
.game-host[data-game="pokemon"] .pk-target-card:hover:not(:disabled) { background: var(--sub); }
.game-host[data-game="pokemon"] .pk-target-card:disabled { opacity: 0.5; cursor: not-allowed; }
/* Summary */
.game-host[data-game="pokemon"] .pk-summary-layout {
  display: grid;
  grid-template-columns: 200px minmax(0, 1fr);
  gap: 14px;
  align-items: start;
}
.game-host[data-game="pokemon"] .pk-summary-hero {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 14px;
  border-radius: 14px;
  border: 1px solid var(--line);
  background: var(--sub);
  text-align: center;
}
.game-host[data-game="pokemon"] .pk-stat-row {
  display: grid;
  grid-template-columns: 52px 42px minmax(0, 1fr) 86px;
  gap: 8px;
  align-items: center;
  font-size: 12px;
}
.game-host[data-game="pokemon"] .pk-move-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.game-host[data-game="pokemon"] .pk-move-card {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 10px 12px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: var(--surface);
  text-align: left;
  min-width: 0;
}
.game-host[data-game="pokemon"] .pk-move-card.is-new {
  border-color: var(--brand);
  background: color-mix(in srgb, var(--brand) 8%, var(--surface));
}
.game-host[data-game="pokemon"] .pk-move-card.is-pick { cursor: pointer; }
.game-host[data-game="pokemon"] .pk-move-card.is-pick:hover { background: var(--sub); }
/* Evolution (DS Gen 4 style scene) & HoF */
.game-host[data-game="pokemon"] .pk-evo-stage {
  --pk-evo-step: 300ms;
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 10;
  overflow: hidden;
  border-radius: 14px;
  border: 1px solid var(--line);
  background: linear-gradient(180deg, #6fbdf0 0%, #9fd8f8 48%, #d9f2fd 100%);
  flex: none;
  isolation: isolate;
}
html[data-theme="dark"] .game-host[data-game="pokemon"] .pk-evo-stage {
  filter: brightness(0.9) saturate(0.94);
}
.game-host[data-game="pokemon"] .pk-evo-rays {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 190%;
  aspect-ratio: 1;
  margin: -95% 0 0 -95%;
  background: repeating-conic-gradient(from 0deg, rgba(255, 255, 255, 0.42) 0deg 8deg, rgba(255, 255, 255, 0) 8deg 22.5deg);
  -webkit-mask-image: radial-gradient(circle, #000 0%, rgba(0, 0, 0, 0.75) 26%, transparent 60%);
  mask-image: radial-gradient(circle, #000 0%, rgba(0, 0, 0, 0.75) 26%, transparent 60%);
  animation: pk-evo-spin 18s linear infinite;
}
.game-host[data-game="pokemon"] .pk-evo-glow {
  position: absolute;
  inset: 0;
  background: radial-gradient(circle at 50% 52%, rgba(255, 255, 255, 0.92) 0%, rgba(255, 255, 255, 0.5) 22%, rgba(255, 255, 255, 0) 56%);
}
.game-host[data-game="pokemon"] .pk-evo-star {
  position: absolute;
  width: 5px;
  height: 5px;
  margin: -2.5px 0 0 -2.5px;
  background: #fff;
  border-radius: 1px;
  transform: rotate(45deg);
  opacity: 0.25;
  animation: pk-evo-twinkle 1.9s ease-in-out infinite;
}
.game-host[data-game="pokemon"] .pk-evo-mon {
  position: absolute;
  left: 50%;
  top: 52%;
  margin: -80px 0 0 -80px;
  transform: scale(1);
  transform-origin: 50% 60%;
  opacity: 1;
  transition:
    transform var(--pk-evo-step) ease-in-out,
    opacity var(--pk-evo-step) ease-in-out,
    filter 380ms ease;
  will-change: transform, opacity;
}
.game-host[data-game="pokemon"] .pk-evo-stage[data-show="from"] .pk-evo-to,
.game-host[data-game="pokemon"] .pk-evo-stage[data-show="to"] .pk-evo-from {
  opacity: 0;
  transform: scale(0.46);
}
.game-host[data-game="pokemon"] .pk-evo-stage[data-phase="glow"] .pk-evo-mon,
.game-host[data-game="pokemon"] .pk-evo-stage[data-phase="morph"] .pk-evo-mon,
.game-host[data-game="pokemon"] .pk-evo-stage[data-phase="flash"] .pk-evo-mon {
  filter: brightness(0) invert(1) drop-shadow(0 0 6px rgba(255, 255, 255, 0.9));
}
.game-host[data-game="pokemon"] .pk-evo-stage[data-phase="morph"] .pk-evo-rays,
.game-host[data-game="pokemon"] .pk-evo-stage[data-phase="flash"] .pk-evo-rays {
  animation-duration: 5s;
}
.game-host[data-game="pokemon"] .pk-evo-flash {
  position: absolute;
  inset: 0;
  background: #fff;
  opacity: 0;
  pointer-events: none;
  transition: opacity 620ms ease-out;
}
.game-host[data-game="pokemon"] .pk-evo-stage[data-phase="flash"] .pk-evo-flash {
  opacity: 1;
  transition: opacity 260ms ease-in;
}
.game-host[data-game="pokemon"] .pk-evo-stage[data-phase="done"] .pk-evo-mon {
  transition: none;
}
.game-host[data-game="pokemon"] .pk-evo-msg {
  margin: 0;
  min-height: calc(1.5em * 2);
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.5;
  word-break: keep-all;
}
.game-host[data-game="pokemon"] .pk-evo-action {
  min-width: 112px;
}
@keyframes pk-evo-spin {
  to { transform: rotate(360deg); }
}
@keyframes pk-evo-twinkle {
  0%, 100% { opacity: 0.2; transform: rotate(45deg) scale(0.7); }
  50% { opacity: 0.95; transform: rotate(45deg) scale(1.25); }
}
@media (prefers-reduced-motion: reduce) {
  .game-host[data-game="pokemon"] .pk-evo-rays,
  .game-host[data-game="pokemon"] .pk-evo-star {
    animation: none;
  }
  .game-host[data-game="pokemon"] .pk-evo-mon,
  .game-host[data-game="pokemon"] .pk-evo-flash {
    transition: none;
  }
}
/* Pokémon Center */
.game-host[data-game="pokemon"] .pk-center-nurse {
  display: flex;
  align-items: center;
  gap: 12px;
}
.game-host[data-game="pokemon"] .pk-center-nurse-text {
  flex: 1 1 auto;
  min-width: 0;
}
.game-host[data-game="pokemon"] .pk-center-line {
  font-size: 14px;
  line-height: 1.45;
  min-height: calc(1.45em * 2);
  display: flex;
  align-items: center;
  word-break: keep-all;
}
.game-host[data-game="pokemon"] .pk-center-wallet {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 5px;
  flex: none;
}
/* Same pane height on both tabs, so switching tabs never resizes or moves the modal. */
.game-host[data-game="pokemon"] .pk-center-pane {
  display: flex;
  flex-direction: column;
  gap: 12px;
  height: min(360px, 46dvh);
  flex: none;
  overflow-y: auto;
  overflow-x: hidden;
  scrollbar-width: thin;
}
.game-host[data-game="pokemon"] .pk-center-pane > * {
  flex: none;
}
.game-host[data-game="pokemon"] .pk-center-mon-info .pk-hp-track {
  flex: none;
}
.game-host[data-game="pokemon"] .pk-center-heal {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.game-host[data-game="pokemon"] .pk-center-party {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.game-host[data-game="pokemon"] .pk-center-mon {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: var(--surface);
  min-width: 0;
}
.game-host[data-game="pokemon"] .pk-center-mon-info {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.game-host[data-game="pokemon"] .pk-center-mon-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
}
.game-host[data-game="pokemon"] .pk-center-status {
  flex: none;
  min-height: 18px;
  display: inline-flex;
  align-items: center;
}
.game-host[data-game="pokemon"] .pk-center-party .pk-hp-fill {
  transition: width 520ms ease, background-color 200ms ease;
}
.game-host[data-game="pokemon"] .pk-center-heal-btn {
  align-self: center;
  min-width: 240px;
  min-height: 42px;
}
@media (prefers-reduced-motion: reduce) {
  .game-host[data-game="pokemon"] .pk-center-party .pk-hp-fill { transition: none; }
}
.game-host[data-game="pokemon"] .pk-dev-line.pk-dev-back-line {
  grid-template-columns: auto minmax(0, 1fr);
}
.game-host[data-game="pokemon"] .pk-hof-party {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}
.game-host[data-game="pokemon"] .pk-hof-mon {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  padding: 10px 6px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: var(--sub);
  text-align: center;
}
@media (max-width: 720px) {
  .game-host[data-game="pokemon"] .pk-modal-backdrop { padding: 8px; align-items: flex-end; }
  .game-host[data-game="pokemon"] .pk-modal { max-height: 92dvh; border-radius: 16px; }
  .game-host[data-game="pokemon"] .pk-starter-grid { grid-template-columns: 1fr; }
  .game-host[data-game="pokemon"] .pk-gender-row { grid-template-columns: 1fr; }
  .game-host[data-game="pokemon"] .pk-summary-layout { grid-template-columns: 1fr; }
  .game-host[data-game="pokemon"] .pk-move-grid { grid-template-columns: 1fr; }
  .game-host[data-game="pokemon"] .pk-target-grid { grid-template-columns: 1fr; }
  .game-host[data-game="pokemon"] .pk-stat-row { grid-template-columns: 44px 36px minmax(0, 1fr) 74px; gap: 6px; }
  .game-host[data-game="pokemon"] .pk-hof-party { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .game-host[data-game="pokemon"] .pk-item-row { flex-wrap: wrap; }
  .game-host[data-game="pokemon"] .pk-item-actions { width: 100%; justify-content: flex-end; }
  .game-host[data-game="pokemon"] .pk-trade-row > .pk-item-info { flex-basis: calc(100% - 60px); }
  .game-host[data-game="pokemon"] .pk-trade-row .pk-item-actions { flex-wrap: wrap; }
  .game-host[data-game="pokemon"] .pk-trade-row .pk-trade-btn { flex: 1 1 96px; min-width: 96px; padding-inline: 6px; }
  .game-host[data-game="pokemon"] .pk-trade-row .pk-qty-group { flex: 1 1 auto; }
  .game-host[data-game="pokemon"] .pk-trade-row .pk-qty-input { flex: 1 1 0; }
  .game-host[data-game="pokemon"] .pk-center-party { grid-template-columns: 1fr; }
  .game-host[data-game="pokemon"] .pk-center-nurse { flex-wrap: wrap; }
  .game-host[data-game="pokemon"] .pk-center-wallet { flex-direction: row; width: 100%; justify-content: flex-end; }
  .game-host[data-game="pokemon"] .pk-center-heal-btn { align-self: stretch; min-width: 0; }
}
.game-host[data-game="pokemon"] .pk-ribbon {
  display: inline-block; flex: none; width: 21px; height: 24px; background: url("${ASSETS_BASE}ui/resort/ribbons.png") 0 0 / 105px 24px no-repeat;
}
.game-host[data-game="pokemon"] .pk-ribbons { display: flex; flex-wrap: wrap; gap: 5px; min-width: 0; }
`;

export function ensureMenuStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = [MENU_CSS, PT_KIT_CSS, PT_PARTY_CSS, PT_BAG_CSS, PT_PC_CSS, PT_DETAIL_CSS, PT_DEX_CSS, PT_CARD_CSS, PT_HUB_CSS, PT_FLY_CSS].join('\n');
  document.head.appendChild(style);
  // Warm the town map data at game mount so the first map open renders in one frame.
  if (typeof fetch === 'function') loadSinnohMapInfo().catch(() => {});
}

export function removeMenuStyles() {
  if (typeof document === 'undefined') return;
  document.getElementById(STYLE_ID)?.remove();
}

// ---------------------------------------------------------------------------
// DOM & asset helpers (strictly safe textContent / createElementNS only)
// ---------------------------------------------------------------------------

export function assetUrl(rel) {
  if (!rel) return '';
  if (/^https?:\/\//i.test(rel)) return rel;
  return new URL(String(rel).replace(/^\/+/, ''), ASSETS_BASE).href;
}

export function el(tag, props, children) {
  const node = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'className' || k === 'class') node.className = String(v);
      else if (k === 'text') node.textContent = String(v);
      else if (k === 'dataset' && typeof v === 'object') {
        for (const [dk, dv] of Object.entries(v)) {
          if (dv !== undefined && dv !== null) node.dataset[dk] = String(dv);
        }
      } else if (k === 'style' && typeof v === 'object') {
        Object.assign(node.style, v);
      } else if (k.startsWith('on') && typeof v === 'function') {
        node.addEventListener(k.slice(2).toLowerCase(), v);
      } else if (v === true) {
        node.setAttribute(k, '');
      } else {
        node.setAttribute(k, String(v));
      }
    }
  }
  const append = (c) => {
    if (c === undefined || c === null || c === false) return;
    if (Array.isArray(c)) c.forEach(append);
    else if (c instanceof Node) node.appendChild(c);
    else node.appendChild(document.createTextNode(String(c)));
  };
  append(children);
  return node;
}

/** Like `scrollIntoView({ block: 'nearest' })`, but only ever moves `container` — never the page. */
export function scrollChildIntoView(container, child) {
  if (!container || !child || !container.contains(child)) return;
  const box = container.getBoundingClientRect();
  const row = child.getBoundingClientRect();
  const top = row.top - box.top - container.clientTop;
  const bottom = top + row.height;
  if (top < 0) container.scrollTop += top;
  else if (bottom > container.clientHeight) container.scrollTop += Math.min(top, bottom - container.clientHeight);
}

export function svgEl(paths, size = 16, cls = '') {
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('width', String(size));
  s.setAttribute('height', String(size));
  s.setAttribute('fill', 'none');
  s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', '2');
  s.setAttribute('stroke-linecap', 'round');
  s.setAttribute('stroke-linejoin', 'round');
  s.setAttribute('aria-hidden', 'true');
  if (cls) s.setAttribute('class', cls);
  for (const d of paths) {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', d);
    s.appendChild(p);
  }
  return s;
}

export const iconLock = (size = 15) =>
  svgEl(['M7 11V7a5 5 0 0 1 10 0v4', 'M5 11h14v10H5z'], size);

export const iconBagPlaceholder = (size = 24) =>
  svgEl(['M6 7h12l1 13H5L6 7z', 'M9 7a3 3 0 0 1 6 0'], size);

const iconArrowRight = (size = 20) =>
  svgEl(['M5 12h14', 'M13 6l6 6-6 6'], size);

const iconBack = (size = 16) =>
  svgEl(['M15 18l-6-6 6-6'], size);

export function makeImg(rel, alt, { size, cls = '', pixel = true, fallbackRel = null } = {}) {
  if (!rel) return el('span', { className: 'pk-muted pk-xs', text: '?' });
  const img = document.createElement('img');
  img.src = assetUrl(rel);
  img.alt = alt || '';
  img.decoding = 'async';
  img.draggable = false;
  if (cls) img.className = cls;
  if (pixel) img.classList.add('pk-px');
  if (size) {
    img.style.width = `${size}px`;
    img.style.height = `${size}px`;
    img.style.objectFit = 'contain';
  }
  if (fallbackRel) {
    img.addEventListener('error', () => {
      if (img.dataset.pkFallbackDone) return;
      img.dataset.pkFallbackDone = '1';
      img.src = assetUrl(fallbackRel);
    });
  }
  return img;
}

export function trainerImg(key, alt, size = 72) {
  const path = TRAINER_PATHS[key] || TRAINER_PATHS.male_front;
  const fallback = path.endsWith('.png.png') ? path.slice(0, -4) : null;
  return makeImg(path, alt, { size, pixel: true, fallbackRel: fallback });
}

// Items whose own picture lies in ui/bag/items (their data has no `icon`).
const ITEM_ART = new Set(['bicycle', 'town-map', 'old-rod', 'good-rod', 'super-rod', 'vs-seeker', 'oaks-letter', 'lunar-wing',
  'member-card', 'azure-flute', 'linking-cord', 'regi-ice-piece', 'regi-steel-piece', 'regi-rock-piece']);

export function itemImg(item, size = 32) {
  const icon = item?.icon || (ITEM_ART.has(item?.slug) ? `ui/bag/items/${item.slug}.png` : '');
  if (!icon) {
    return el('span', {
      className: 'pk-item-icon pk-muted',
      style: {
        width: `${size}px`,
        height: `${size}px`,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: '8px',
        background: 'var(--sub)',
        border: '1px solid var(--line)',
      },
    }, iconBagPlaceholder(Math.round(size * 0.6)));
  }
  const img = makeImg(icon, item.nameKo || item.slug || '', { size, pixel: false, cls: 'pk-item-icon' });
  // The 30px originals stay hard-edged; the 160px ones are scaled down smoothly.
  img.addEventListener('load', () => img.classList.toggle('pk-px', img.naturalWidth <= 32));
  img.addEventListener('error', () => {
    if (img.dataset.pkIconErr) return;
    img.dataset.pkIconErr = '1';
    img.replaceWith(iconBagPlaceholder(Math.round(size * 0.65)));
  });
  return img;
}

// ---------------------------------------------------------------------------
// Data accessors (defensive across exact engine object shapes)
// ---------------------------------------------------------------------------

export function getSpeciesMap(db) {
  return db?.pokedex?.species || db?.species || db?.pokedex || {};
}

export function getSpecies(db, key) {
  if (!key) return null;
  const map = getSpeciesMap(db);
  return map[key] || map[String(key)] || null;
}

export function getSinnohOrder(db) {
  return db?.pokedex?.sinnohOrder || db?.sinnohOrder || [];
}

export function getMove(db, slug) {
  if (!slug) return null;
  return db?.moves?.[slug] || null;
}

export function getItem(db, slug) {
  if (!slug) return null;
  return db?.items?.[slug] || null;
}

export function getAbility(db, slug) {
  if (!slug) return null;
  return db?.abilities?.[slug] || null;
}

export function getRules(db) {
  return db?.rules || {};
}

export function getTypeKo(db, type) {
  return getRules(db).typesKo?.[type] || TYPE_KO_FALLBACK[type] || type;
}

export function typePill(db, type) {
  return el('span', {
    className: 'pk-type-pill',
    text: getTypeKo(db, type),
    style: { backgroundColor: TYPE_COLORS[type] || '#777' },
  });
}

export function statusPill(status) {
  if (!status) return null;
  const key = String(status).toLowerCase();
  const meta = STATUS_META[key];
  if (!meta) return null;
  return el('span', {
    className: 'pk-type-pill',
    text: meta.label,
    style: { backgroundColor: meta.color },
  });
}

export function genderBadge(gender) {
  if (!gender) return null;
  const g = String(gender).toLowerCase();
  if (g === 'm' || g === 'male') {
    return el('span', { text: '♂', style: { color: '#4f7fc4', fontWeight: '700' }, 'aria-label': '수컷' });
  }
  if (g === 'f' || g === 'female') {
    return el('span', { text: '♀', style: { color: '#c45b7d', fontWeight: '700' }, 'aria-label': '암컷' });
  }
  return null;
}

export function monKey(mon) {
  return String(mon?.speciesKey || mon?.key || mon?.dexId || '');
}

export function monName(db, mon) {
  if (mon?.nickname) return mon.nickname;
  return getSpecies(db, monKey(mon))?.nameKo || mon?.nameKo || '포켓몬';
}

export function monHp(mon) {
  const max = Math.max(1, Number(mon?.maxHp ?? mon?.stats?.hp ?? 1));
  const cur = Math.max(0, Math.min(max, Number(mon?.currentHp ?? mon?.hp ?? max)));
  return { cur, max, pct: Math.round((cur / max) * 100) };
}

export function hpFillClass(pct) {
  if (pct > 50) return 'is-high';
  if (pct > 20) return 'is-mid';
  return 'is-low';
}

export function hpBar(mon) {
  const { cur, max, pct } = monHp(mon);
  return el('div', { className: 'pk-stack', style: { gap: '3px', width: '100%' } }, [
    el('div', { className: 'pk-hp-track' }, [
      el('div', { className: `pk-hp-fill ${hpFillClass(pct)}`, style: { width: `${pct}%` } }),
    ]),
    el('div', { className: 'pk-row-between pk-xs pk-muted' }, [
      el('span', { text: 'HP' }),
      el('span', { text: `${cur} / ${max}` }),
    ]),
  ]);
}

/** Golden ★ next to a shiny Pokémon's name (null when not shiny). */
export function shinyStar(mon) {
  if (mon?.shiny !== true) return null;
  return el('span', { className: 'pk-shiny-star', title: '이로치', 'aria-label': '이로치', text: '★' });
}

/** Eggs (`mon.isEgg`) carry only `speciesKey`: they are always drawn as the egg art, never the species. */
export function isEggMon(mon) {
  return mon?.isEgg === true;
}

/** Platinum-style hatch hint from the steps left. */
export function eggHatchLine(mon) {
  const max = Math.max(1, Number(mon?.eggStepsMax) || Number(mon?.eggStepsLeft) || 1);
  const left = Math.max(0, Number(mon?.eggStepsLeft) || 0);
  const ratio = left / max;
  if (ratio <= 0.2) return '안에서 소리가 들린다! 곧 태어날 것 같다!';
  if (ratio <= 0.5) return '가끔 안에서 움직이는 것 같다. 태어날 날이 머지않았다.';
  return '이 알에서는 무엇이 태어날까? 아직 시간이 걸릴 것 같다.';
}

/** `Lv.12`, or `알` for an egg. */
export function lvText(mon) {
  return isEggMon(mon) ? '알' : `Lv.${mon?.level || 1}`;
}

export function monSprite(db, mon, variant = 'box', size = 40) {
  if (isEggMon(mon)) {
    return makeImg(variant === 'front' ? 'eggs/egg_front.png' : 'eggs/egg_icon.png', '알', { size, pixel: true });
  }
  const sp = getSpecies(db, monKey(mon));
  if (mon?.shiny === true && hasShinySprite(sp)) {
    // Bundled shiny art exists only as the battle sprite; it scales down cleanly for box-size slots.
    return makeImg(getPokemonSprite(sp, 'front', true), monName(db, mon), {
      size,
      pixel: true,
      fallbackRel: sp?.sprites?.front || null,
    });
  }
  const rel = variant === 'front'
    ? (sp?.sprites?.front || `pokemon/front/${monKey(mon).replace('-', '_')}.png`)
    : (sp?.sprites?.box || `pokemon/box/${monKey(mon).replace('-', '_')}.png`);
  return makeImg(rel, monName(db, mon), { size, pixel: true });
}

export function getNatureObj(db, nature) {
  if (!nature && nature !== 0) return null;
  if (typeof nature === 'object' && (nature.name_ko || nature.nameKo)) return nature;
  const natures = getRules(db).natures || {};
  if (natures[String(nature)]) return natures[String(nature)];
  const list = Object.values(natures);
  return list.find((n) => n.slug === nature || n.name_ko === nature || n.name_en === nature) || null;
}

export function formatNature(db, nature) {
  const n = getNatureObj(db, nature);
  if (!n) return '-';
  const name = n.name_ko || n.nameKo || n.slug;
  if (n.boost && n.drop && n.boost !== n.drop) {
    return `${name} (${STAT_KO[n.boost] || n.boost}↑ / ${STAT_KO[n.drop] || n.drop}↓)`;
  }
  return `${name} (보정 없음)`;
}

export function normalizeMoves(db, mon) {
  const raw = Array.isArray(mon?.moves) ? mon.moves : [];
  return raw.map((entry) => {
    const slug = typeof entry === 'string' ? entry : entry?.slug;
    const info = getMove(db, slug);
    const maxPp = Number(entry?.maxPp ?? info?.pp ?? 0);
    const pp = Number(entry?.pp ?? maxPp);
    return { slug, pp, maxPp, info };
  }).filter((m) => m.slug);
}

export function calcExpProgress(db, mon) {
  const sp = getSpecies(db, monKey(mon));
  const lv = Math.max(1, Number(mon?.level || 1));
  if (lv >= 100) return { cur: 0, need: 0, pct: 100, isMax: true };
  if (mon?.expToNext != null && mon?.expInLevel != null) {
    const need = Math.max(1, Number(mon.expInLevel) + Number(mon.expToNext));
    return { cur: Number(mon.expInLevel), need, pct: Math.max(0, Math.min(100, Math.round((Number(mon.expInLevel) / need) * 100))), isMax: false };
  }
  const table = getRules(db).expTables?.[sp?.growthRate || 'medium'] || null;
  if (!Array.isArray(table)) return { cur: 0, need: 0, pct: 0, isMax: false };
  const curThreshold = Number(table[lv - 1] ?? 0);
  const nextThreshold = Number(table[lv] ?? table[table.length - 1] ?? curThreshold + 1);
  const exp = Number(mon?.exp ?? curThreshold);
  const need = Math.max(1, nextThreshold - curThreshold);
  const cur = Math.max(0, Math.min(need, exp - curThreshold));
  return { cur, need, pct: Math.round((cur / need) * 100), isMax: false };
}

export function toSet(val) {
  if (!val) return new Set();
  if (val instanceof Set) return val;
  if (Array.isArray(val)) return new Set(val.map(String));
  if (typeof val === 'object') {
    return new Set(Object.entries(val).filter(([, v]) => Boolean(v)).map(([k]) => String(k)));
  }
  return new Set();
}

export function getBadgeCount(regionState) {
  const b = regionState?.badges;
  if (typeof b === 'number') return b;
  if (b instanceof Set) return b.size;
  if (Array.isArray(b)) return b.length;
  if (b && typeof b === 'object') return Object.values(b).filter(Boolean).length;
  return 0;
}

export function hasBadge(regionState, badge) {
  const b = regionState?.badges;
  if (typeof b === 'number') return b >= badge.index;
  const set = toSet(b);
  return set.has(String(badge.id)) || set.has(String(badge.index)) || set.has(String(badge.leaderId));
}

export function isHmUnlocked(regionState, hm) {
  const explicit = toSet(regionState?.unlockedHms || regionState?.hms);
  if (explicit.has(hm.id) || explicit.has(hm.code)) return true;
  const cleared = toSet(regionState?.clearedStages || regionState?.completedStages);
  if (hm.unlockStageId && cleared.has(hm.unlockStageId)) return true;
  if (hm.unlockBadge && getBadgeCount(regionState) >= hm.unlockBadge) return true;
  return false;
}

export function getDexSets(regionState) {
  const seen = toSet(regionState?.pokedexSeen || regionState?.pokedex?.seen || regionState?.dexSeen);
  const caught = toSet(regionState?.pokedexCaught || regionState?.pokedex?.caught || regionState?.dexCaught);
  for (const k of caught) seen.add(k);
  return { seen, caught };
}

export function getWonBattles(regionState) {
  return Number(regionState?.stats?.battlesWon ?? regionState?.battlesWon ?? 0);
}

export function getTotalTurns(regionState) {
  return Number(regionState?.playTurns ?? regionState?.stats?.totalTurns ?? regionState?.totalTurns ?? 0);
}

export function getPointsSpent(regionState) {
  return Number(regionState?.stats?.pointsSpent ?? regionState?.pointsSpent ?? 0);
}

export function getMoney(regionState) {
  return Number(regionState?.money ?? 0);
}

export function formatMoney(n) {
  return `${Number(n || 0).toLocaleString('ko-KR')}원`;
}

export function getParty(regionState) {
  return Array.isArray(regionState?.party) ? regionState.party : [];
}

export function getBank(saveState) {
  if (Array.isArray(saveState?.crossRegionBank)) return saveState.crossRegionBank;
  if (Array.isArray(saveState?.bank)) return saveState.bank;
  return [];
}

export function getPlayerGender(regionState) {
  const g = String(regionState?.playerGender || regionState?.gender || 'male').toLowerCase();
  return g === 'f' || g === 'female' ? 'female' : 'male';
}

export function getPlayerName(regionState) {
  return regionState?.playerName || regionState?.name || (getPlayerGender(regionState) === 'female' ? '빛나' : '광휘');
}

export function regionNameKo(id) {
  return REGION_NAME_KO[id] || id || '신오지방';
}

export function isEvolutionItem(db, slug) {
  const item = getItem(db, slug);
  if (!item) return false;
  if (!item.evoItem) return false;
  const species = Object.values(getSpeciesMap(db));
  return species.some((sp) => (sp.evolutions || []).some((ev) => ev.trigger === 'use-item' && ev.item === slug));
}

export function isTargetedItem(db, item) {
  if (!item) return false;
  if (item.slug === 'gracidea') return true;
  if (item.pocket === 'medicine' || item.pocket === 'berries') return true;
  if (isEvolutionItem(db, item.slug)) return true;
  return false;
}

export function isUsableItem(db, item) {
  if (!item) return false;
  if (item.slug === 'gracidea') return true;
  if (item.pocket === 'medicine' || item.pocket === 'berries') return true;
  if (isEvolutionItem(db, item.slug)) return true;
  if (item.slug === 'repel' || item.slug === 'super-repel' || item.slug === 'max-repel') return true;
  if (item.slug === 'escape-rope' || item.slug === 'explorer-kit' || item.slug === 'town-map') return true;
  return false;
}

/** Item search by name; `aliasKo` = other names an item is known by. */
export function itemMatches(item, query) {
  const flat = (s) => String(s || '').toLowerCase().replace(/\s+/g, '');
  const q = flat(query);
  return !q || [item?.nameKo, item?.nameEn, ...(item?.aliasKo || [])].some((name) => flat(name).includes(q));
}

export const QTY_MAX = 999;

/**
 * The one amount picker of every shop: `− [number] ＋ | ＋10 | 최대`. `max()` = how many can be bought or sold now
 * (kept within 1…999). The box is never rebuilt while typing: it corrects itself and calls `onChange(qty)`.
 * Returns `{ node, qty(), sync(), reset() }`; call `sync()` when money or stock changed.
 */
export function qtyPicker({ max, allLabel = '최대', label = '개수', onChange }) {
  let qty = 1;
  const top = () => Math.min(QTY_MAX, Math.max(1, Math.floor(Number(max()) || 0)));
  const input = el('input', {
    type: 'text',
    inputmode: 'numeric',
    pattern: '[0-9]*',
    maxlength: 6,
    autocomplete: 'off',
    className: 'pk-qty-input',
    'aria-label': label,
    dataset: { pkQty: 'input' },
    onFocus: () => input.select(),
    onInput: () => {
      const digits = input.value.replace(/[^0-9]/g, '');
      const n = Number(digits);
      set(n || 1);
      // An empty box or a leading 0 may still become a number: it is put right on leaving.
      const text = !n ? digits.slice(0, 1) : String(qty);
      if (input.value !== text) input.value = text;
    },
    onBlur: () => { input.value = String(qty); },
    onKeyDown: (e) => {
      const step = { ArrowUp: 1, ArrowDown: -1 }[e.key];
      if (step) {
        e.preventDefault();
        put(qty + step);
      }
      if (e.key === 'Enter') input.blur();
      if (e.key !== 'Escape' && e.key !== 'Tab') e.stopPropagation();
    },
  });
  const key = (id, text, name, onClick) => el('button', { type: 'button', className: 'pk-qty-btn', text, 'aria-label': name, dataset: { pkQty: id }, onClick });
  const less = key('less', '−', '하나 줄이기', () => put(qty - 1));
  const more = key('more', '＋', '하나 늘리기', () => put(qty + 1));
  const ten = key('ten', '＋10', '열 개 늘리기', () => put(qty + 10));
  const all = key('all', allLabel, `${allLabel} 개수`, () => put(QTY_MAX));
  const node = el('div', { className: 'pk-qty-group', role: 'group', 'aria-label': label }, [less, input, more, ten, all]);

  function set(n) {
    qty = Math.min(top(), Math.max(1, Math.floor(n)));
    less.disabled = qty <= 1;
    for (const btn of [more, ten, all]) btn.disabled = qty >= top();
    onChange?.(qty);
  }
  function put(n) {
    set(n);
    input.value = String(qty);
  }
  function sync() {
    const before = qty;
    set(qty);
    if (qty !== before || document.activeElement !== input) input.value = String(qty);
  }
  put(1);
  return { node, qty: () => qty, sync, reset: () => put(1) };
}

export function getTargetHint(db, mon, item, regionState) {
  if (isEggMon(mon)) return { ok: false, label: '알에게는 쓸 수 없어요' };
  if (item.evReset) {
    const total = evTotal(mon);
    return total ? { ok: true, label: `노력치 ${total} → 0` } : { ok: false, label: '노력치가 이미 0이에요' };
  }
  if (item.mint) {
    const name = (slug) => getNatureObj(db, slug)?.name_ko || '노력';
    const now = statNature(mon);
    return now === item.mint ? { ok: false, label: '이미 같은 성격이에요' } : { ok: true, label: `${name(now)} → ${name(item.mint)}` };
  }
  const { cur, max } = monHp(mon);
  const slug = item.slug;
  if (slug === 'gracidea') {
    const block = gracideaBlock(mon);
    return { ok: !block, label: block || (mon.key === 'shaymin-sky' ? '랜드폼이 돼요' : '스카이폼이 돼요') };
  }
  if (isEvolutionItem(db, slug)) {
    const evs = getUsableEvoTargets(db, mon, slug, regionState);
    if (evs.length > 0) {
      const toSp = getSpecies(db, evs[0].toKey);
      return { ok: true, label: `${withJosa(toSp?.nameKo || evs[0].toKey, '으로', '로')} 진화해요` };
    }
    return { ok: false, label: '효과가 없어요' };
  }
  if (slug === 'rare-candy' && mon.level >= 100 && getLevelUpEvolutionCandidates(db, mon, regionState).length) {
    return { ok: true, label: '진화할 수 있어요' };
  }
  if (slug === 'rare-candy') return { ok: Number(mon.level || 1) < 100, label: Number(mon.level || 1) < 100 ? `Lv.${mon.level || 1} → Lv.${Number(mon.level || 1) + 1}` : '이미 최고 레벨이에요' };
  const cat = String(item.category || '');
  if (cat.includes('기절 회복')) {
    return cur === 0 ? { ok: true, label: '되살릴 수 있어요' } : { ok: false, label: '기절하지 않았어요' };
  }
  if (cat.includes('체력 회복')) {
    if (cur === 0) return { ok: false, label: '기절했어요' };
    return cur < max ? { ok: true, label: `HP ${cur}/${max}` } : { ok: false, label: 'HP가 가득해요' };
  }
  if (cat.includes('상태이상')) {
    if (cur === 0) return { ok: false, label: '기절했어요' };
    return mon.status ? { ok: true, label: '나을 수 있어요' } : { ok: false, label: '아픈 곳이 없어요' };
  }
  if (cat.includes('PP')) {
    const needs = normalizeMoves(db, mon).some((m) => m.pp < m.maxPp);
    return needs ? { ok: true, label: 'PP를 채울 수 있어요' } : { ok: false, label: 'PP가 가득해요' };
  }
  return { ok: cur > 0, label: cur > 0 ? '쓸 수 있어요' : '기절했어요' };
}

// ---------------------------------------------------------------------------
// Modal Shell
// ---------------------------------------------------------------------------

export function createModal({ name, title, subtitle, size = '', allowClose = true, onClose, bodyChildren = [], footChildren = [] }) {
  ensureMenuStyles();
  let closed = false;
  const close = () => {
    if (closed || !allowClose) return;
    closed = true;
    if (typeof onClose === 'function') onClose();
    else backdrop.remove();
  };

  const closeBtn = allowClose
    ? el('button', {
        type: 'button',
        className: 'pk-close-btn',
        'aria-label': '닫기',
        dataset: { pkClose: '1' },
        text: '×',
        onClick: close,
      })
    : null;

  const head = el('div', { className: 'pk-modal-head' }, [
    el('div', { className: 'pk-modal-title-wrap' }, [
      el('h2', { className: 'pk-modal-title', text: title }),
      subtitle ? el('span', { className: 'pk-modal-sub', text: subtitle }) : null,
    ]),
    closeBtn,
  ]);

  const body = el('div', { className: 'pk-modal-body' }, bodyChildren);
  const foot = footChildren.length ? el('div', { className: 'pk-modal-foot' }, footChildren) : null;

  const panel = el('div', {
    className: `pk-modal ${size}`.trim(),
    role: 'dialog',
    'aria-modal': 'true',
    'aria-label': title,
    onClick: (e) => e.stopPropagation(),
  }, [head, body, foot]);

  const backdrop = el('div', {
    className: 'pk-modal-backdrop',
    dataset: { pkModal: name },
    onClick: (e) => {
      if (e.target === backdrop && allowClose) close();
    },
  }, [panel]);

  return { backdrop, panel, head, body, foot, close };
}

// ---------------------------------------------------------------------------
// Pointer drag & drop (shared by the party modal and the PC)
// ---------------------------------------------------------------------------

const DRAG_THRESHOLD = 6;
const DRAG_EDGE = 40;

export function menuFastAnim() {
  if (globalThis.__pkFastAnim) return true;
  return Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
}

/** One short left-right shake on a refused slot. */
export function shakeNode(node) {
  if (!node || menuFastAnim()) return;
  node.animate?.(
    [0, -5, 5, -3, 3, 0].map((x) => ({ transform: `translateX(${x}px)` })),
    { duration: 260, easing: 'ease-out' },
  );
}

/**
 * Mouse + touch drag for every `[data-pk-drag]` element below `root`.
 * - A press that moves less than 6px stays a normal click/tap.
 * - Touch starts only where the browser does not scroll (`touch-action: none`): the element itself,
 *   or its `[data-pk-grip]` part when it has one.
 * - `begin(node)` → `{ data, ghost }` or null; `accepts(data, area)` only decides the highlight;
 *   `drop(data, area, node)` does the work and returns false when the move was refused.
 * Returns `{ cancel }`; `cancel()` is true when a drag was in progress.
 */
export function attachDrag(root, { begin, accepts, drop, scroller }) {
  let press = null;
  let drag = null;
  let raf = 0;

  const place = (x, y) => {
    const box = root.getBoundingClientRect();
    drag.ghost.style.transform = `translate(${x - box.left}px, ${y - box.top}px) translate(-50%, -58%)`;
  };

  const areaAt = (x, y) => {
    const hit = document.elementFromPoint(x, y)?.closest?.('[data-pk-drop-area]');
    return hit && root.contains(hit) ? hit : null;
  };

  function setArea(area) {
    if (drag.area === area) return;
    drag.area?.classList.remove('is-drop', 'is-nodrop');
    drag.area = area;
    if (area && area !== drag.node) area.classList.add(accepts(drag.data, area) ? 'is-drop' : 'is-nodrop');
  }

  function tick() {
    raf = 0;
    if (!drag) return;
    const pane = scroller?.();
    if (pane) {
      const box = pane.getBoundingClientRect();
      const up = box.top + DRAG_EDGE - drag.y;
      const down = drag.y - (box.bottom - DRAG_EDGE);
      const before = pane.scrollTop;
      if (up > 0) pane.scrollTop -= Math.min(12, up / 3);
      else if (down > 0) pane.scrollTop += Math.min(12, down / 3);
      if (pane.scrollTop !== before) setArea(areaAt(drag.x, drag.y));
    }
    raf = requestAnimationFrame(tick);
  }

  function release() {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onCancel);
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    press = null;
  }

  /** Ends the drag; a refused one glides back to where it came from. */
  function finish(goBack) {
    const { ghost, node, area } = drag;
    const rect = goBack && node.isConnected ? node.getBoundingClientRect() : null;
    area?.classList.remove('is-drop', 'is-nodrop');
    node.classList.remove('is-dragging');
    root.classList.remove('is-dnd');
    drag = null;
    release();
    if (!rect || menuFastAnim() || !ghost.animate) {
      ghost.remove();
      return;
    }
    const box = root.getBoundingClientRect();
    const home = `translate(${rect.left + rect.width / 2 - box.left}px, ${rect.top + rect.height / 2 - box.top}px) translate(-50%, -50%)`;
    const anim = ghost.animate([{ transform: ghost.style.transform }, { transform: home, opacity: 0.4 }], { duration: 150, easing: 'ease-out' });
    anim.onfinish = () => ghost.remove();
    anim.oncancel = () => ghost.remove();
  }

  function onMove(ev) {
    if (!press || ev.pointerId !== press.id) return;
    if (!root.isConnected) {
      onCancel(ev);
      return;
    }
    if (!drag) {
      if (Math.hypot(ev.clientX - press.x, ev.clientY - press.y) < DRAG_THRESHOLD) return;
      const started = press.node.isConnected ? begin(press.node) : null;
      if (!started) {
        release();
        return;
      }
      const ghost = el('div', { className: 'pk-drag-ghost', 'aria-hidden': 'true' }, started.ghost);
      drag = { node: press.node, data: started.data, ghost, area: null, x: 0, y: 0 };
      root.classList.add('is-dnd');
      press.node.classList.add('is-dragging');
      root.appendChild(ghost);
      globalThis.getSelection?.()?.removeAllRanges?.();
      raf = requestAnimationFrame(tick);
    }
    ev.preventDefault();
    drag.x = ev.clientX;
    drag.y = ev.clientY;
    place(drag.x, drag.y);
    setArea(areaAt(drag.x, drag.y));
  }

  function onUp(ev) {
    if (!press || ev.pointerId !== press.id) return;
    if (!drag) {
      release();
      return;
    }
    // The click that follows a drag must neither select a slot nor close the modal via its backdrop.
    const eat = (e) => {
      e.stopPropagation();
      e.preventDefault();
    };
    window.addEventListener('click', eat, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', eat, { capture: true }), 0);
    const area = areaAt(ev.clientX, ev.clientY);
    const { data, node } = drag;
    let ok = false;
    try {
      ok = Boolean(area) && area !== node && drop(data, area, node) !== false;
    } finally {
      finish(!ok);
    }
  }

  function onCancel(ev) {
    if (ev && press && ev.pointerId !== press.id) return;
    if (drag) finish(true);
    else release();
  }

  root.addEventListener('pointerdown', (ev) => {
    if (press || ev.button !== 0 || ev.isPrimary === false) return;
    const node = ev.target.closest?.('[data-pk-drag]');
    if (!node || !root.contains(node)) return;
    const control = ev.target.closest('button, input, select, a');
    if (control && control !== node && node.contains(control)) return;
    if (ev.pointerType === 'touch' && node.querySelector('[data-pk-grip]') && !ev.target.closest('[data-pk-grip]')) return;
    press = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, node };
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
  });

  return {
    cancel() {
      const active = Boolean(drag);
      onCancel();
      return active;
    },
  };
}

/** Short message inside the modal itself (the site toast sits behind the modal's dimmed backdrop). */
export function createNotice(panel) {
  let timer = 0;
  const node = el('div', { className: 'pk-notice', role: 'status', 'aria-live': 'polite' });
  const dismiss = () => {
    clearTimeout(timer);
    node.classList.remove('is-on');
  };
  node.addEventListener('click', ev => {
    ev.stopPropagation();
    dismiss();
  });
  panel.appendChild(node);
  return (text, bad = false) => {
    if (!text) return;
    node.textContent = text;
    node.classList.toggle('is-bad', bad);
    node.classList.add('is-on');
    if (bad) shakeNode(node.firstChild && node);
    clearTimeout(timer);
    timer = setTimeout(dismiss, Math.max(2400, 1200 + Array.from(text).length * 70));
  };
}

export const MARK_GLYPHS = ['●', '▲', '■', '♥\uFE0E', '★', '◆'];
export const MARK_KO = ['동그라미', '세모', '네모', '하트', '별', '다이아'];

/** Only the markings that are on (null when there are none). */
export function markBadge(mon) {
  const on = MARK_GLYPHS.filter((_, i) => mon?.markings?.[i] === true);
  if (!on.length) return null;
  return el('span', { className: 'pk-marks-on', 'aria-label': '마킹', text: on.join('') });
}

export function heldItemOf(db, mon) {
  const slug = mon?.heldItem || mon?.item || null;
  return slug ? getItem(db, slug) || { slug, nameKo: slug } : null;
}

const HOLD_ORDER = ['held', 'berries', 'medicine', 'balls', 'battle'];
const holdRank = (item) => (HOLD_ORDER.indexOf(item.pocket) + 9) % 9;

/** Bag entries a Pokémon can hold: every pocket but the key items, what is made to be held first. */
export function holdableBagItems(db, regionState) {
  return Object.entries(regionState?.bag || {})
    .filter(([, cnt]) => Number(cnt) > 0)
    .map(([slug, cnt]) => ({ slug, cnt: Number(cnt), item: getItem(db, slug) }))
    .filter((e) => isHoldable(e.item))
    .sort((a, b) => holdRank(a.item) - holdRank(b.item));
}

// ---------------------------------------------------------------------------
// Shared: Champions-style stats (IV / EV) + move list with drag reordering
// ---------------------------------------------------------------------------

export const STAT_FULL_KO = { hp: 'HP', atk: '공격', def: '방어', spa: '특수공격', spd: '특수방어', spe: '스피드' };
const STAT_ICON_PATHS = {
  hp: ['M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z'],
  atk: ['M12 3v5', 'M12 16v5', 'M3 12h5', 'M16 12h5', 'M5.6 5.6l3.2 3.2', 'M15.2 15.2l3.2 3.2', 'M18.4 5.6l-3.2 3.2', 'M8.8 15.2l-3.2 3.2'],
  def: ['M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6l7-3z'],
  spa: ['M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z', 'M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8z'],
  spd: ['M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6l7-3z', 'M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6z'],
  spe: ['M4 6l6 6-6 6', 'M12 6l6 6-6 6'],
};

export function statIcon(key, size = 14) {
  return svgEl(STAT_ICON_PATHS[key] || [], size, 'pk-stat-ico');
}

/** 'up' / 'down' / null for one stat under a nature. */
export function natureMark(nature, key) {
  if (!nature || nature.boost === nature.drop) return null;
  if (nature.boost === key) return 'up';
  if (nature.drop === key) return 'down';
  return null;
}

export function natureArrow(mark) {
  if (!mark) return null;
  return el('span', {
    className: `pk-nat is-${mark}`,
    title: mark === 'up' ? '성격 보정 상승' : '성격 보정 하락',
    'aria-label': mark === 'up' ? '성격 상승' : '성격 하락',
    text: mark === 'up' ? '▲' : '▼',
  });
}

export const clampInt = (v, max) => Math.min(max, Math.max(0, Math.floor(Number(v) || 0)));
export const statValue = (mon, key) => Number(mon?.stats?.[key] ?? (key === 'hp' ? monHp(mon).max : 0));

/** Small square in the type's color with its first letter (불, 물 …). */
export function typeIcon(db, type) {
  return el('span', {
    className: 'pk-typeico',
    'aria-hidden': 'true',
    style: { backgroundColor: TYPE_COLORS[type] || '#8a8d82' },
    text: type ? getTypeKo(db, type).slice(0, 1) : '?',
  });
}

/** Dark slate rounded type pill with a colored icon badge. */
export function typeBadge(db, type) {
  return el('span', { className: 'pk-typebadge', dataset: { pkType: type } }, [
    typeIcon(db, type),
    el('span', { className: 'pk-typebadge-name', text: getTypeKo(db, type) }),
  ]);
}

/** Let a fixed-size sprite <img> fill its parent instead (size comes from CSS). */
export function fluidSprite(node, cls) {
  if (node instanceof HTMLImageElement) {
    node.style.width = '';
    node.style.height = '';
    node.classList.add(cls);
  }
  return node;
}
